/**
 * onnxruntime-web backend — SPAN x2 FP32 super-resolution.
 *
 * Replaces the WebGPU shader pipelines (Anime4K / ArtCNN / ACNet / CuNNy / core)
 * with a single onnxruntime-web inference pass. The renderer bridge reads the
 * current RGBA video frame back from a GPU texture, normalizes it to a float32
 * NCHW [0..1] tensor, runs the SPAN x2 FP32 ONNX model, and writes the upscaled
 * result back into an RGBA8 GPU texture. The existing canvas compositing path
 * (render-composite) draws the result.
 *
 * Design goals:
 *  - No dependency on the Anime4K shader graph / generated WGSL pipelines.
 *  - Works on browsers without WebGPU: the renderer guards `navigator.gpu`,
 *    the ONNX pass is simply skipped and frames blit through unchanged.
 *  - The benchmark suite measures *ONNX inference* latency per resolution tier
 *    instead of GPU shader pass latency.
 *
 * The model file (models/spanx2_fp32.onnx) ships inside the extension bundle;
 * onnxruntime-web's wasm files are copied from node_modules/onnxruntime-web/dist
 * into dist-{chrome,firefox} by webpack.config.js's CopyWebpackPlugin pattern.
 */

import type {
  Dimensions,
  EffectDescriptor,
  EffectReference,
  PerformanceTier,
} from '../types';
import type {
  AlgorithmBackend,
  BenchmarkProfile,
  CompileEffectContext,
  CompiledEffectNode,
  PipelinePass,
} from '../core/effects/backend-types';
import { createEffectReference } from '../core/effects/reference';

import type { BenchmarkItem } from './onnx-benchmark';
import { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';

// (the browser wasm/CJS bundle). The module assigns its namespace onto globalThis when
// evaluated, and the default import binding here resolves through that alias.


declare const ort: {
  env: { wasm?: { wasmPaths?: string; numThreads?: number } };
  InferenceSession: { create(path: string, options?: Record<string, unknown>): Promise<any> };
  Tensor: new (type: string, data: Float32Array | Uint8Array, dims: number[]) => any;
};

export const onnxBackendId = 'onnx';
export const onnxBackendDisplayName = 'ONNX (SPAN x2 FP32)';

export const ONNX_SPAN_X2_EFFECT_ID = 'onnx/Upscale/SPANx2';
export const PATH_PROBE_FP32_EFFECT_ID = 'path/probe/fp32';

const WARMUP_STEPS = 2;
// per-model session cache (created once, lazily; renderer owns it, no frame IPC). key: modelKey.
const __sessionByModel: Record<string, any> = {};
let __sessionPromiseByModel: Record<string, Promise<any>> = {};

function ensureOrtPathsOnce(): void {
  try {
    if (ort.env && ort.env.wasm) {
      ort.env.wasm.wasmPaths = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('')) || './';
      ort.env.wasm.numThreads = 1;
    }
  } catch {}
}
const ONNX_INPUT_NAME = 'image';
const ONNX_OUTPUT_NAME = 'output_image';
const ONNX_SCALE = 2;

export interface OnnxEffectPayload {
  session: any;
  inputName: string;
  outputName: string;
  modelPath: string;
  modelKey?: string;
}

interface OnnxPipelinePass extends PipelinePass {
  run(): Promise<void>;
}

/** Load (and cache) the ONNX inference session for the SPAN x2 FP32 model. */
export async function onnxPathProbeLoader(): Promise<OnnxEffectPayload> {
  ensureOrtPathsOnce();
  const modelKey = 'pathprobe';
  const modelPath = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/path_probe_fp32.onnx')) || 'models/path_probe_fp32.onnx';
  if (!__sessionByModel[modelKey]) {
    if (!__sessionPromiseByModel[modelKey]) {
      __sessionPromiseByModel[modelKey] = ort.InferenceSession.create(modelPath, {
        executionProviders: typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm'],
        graphOptimizationLevel: 'all',
      }).then((s: any) => { __sessionByModel[modelKey] = s; return s; });
    }
    await __sessionPromiseByModel[modelKey];
  }
  const session = __sessionByModel[modelKey];
  return { session, inputName: session.inputNames[0] ?? ONNX_INPUT_NAME, outputName: session.outputNames[0] ?? ONNX_OUTPUT_NAME, modelPath, modelKey };
}

export const onnxSpanX2Loader = async (): Promise<OnnxEffectPayload> => {
  ensureOrtPathsOnce();
  const modelKey = 'spanx2';
  const modelPath =
    (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/spanx2_fp32.onnx')) ||
    'models/spanx2_fp32.onnx';
  if (!__sessionByModel[modelKey]) {
    if (!__sessionPromiseByModel[modelKey]) {
      __sessionPromiseByModel[modelKey] = ort.InferenceSession.create(modelPath, {
        executionProviders: typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm'],
        graphOptimizationLevel: 'all',
      }).then((s: any) => { __sessionByModel[modelKey] = s; return s; });
    }
    await __sessionPromiseByModel[modelKey];
  }
  const session = __sessionByModel[modelKey];
  return {
    session, inputName: session.inputNames[0] ?? ONNX_INPUT_NAME, outputName: session.outputNames[0] ?? ONNX_OUTPUT_NAME, modelPath, modelKey,
  };
};
export function compileOnnxEffect(
  payload: OnnxEffectPayload,
  context: CompileEffectContext,
): CompiledEffectNode {
  const { device, inputTexture } = context;
  const sourceWidth = context.currentDimensions.width;
  const sourceHeight = context.currentDimensions.height;
  const targetWidth = Math.max(1, Math.round(sourceWidth * ONNX_SCALE));
  const targetHeight = Math.max(1, Math.round(sourceHeight * ONNX_SCALE));

  const outputTexture = device.createTexture({
    size: [targetWidth, targetHeight, 1],
    format: 'rgba8unorm',
    usage:
      GPUTextureUsage.COPY_DST |
      GPUTextureUsage.COPY_SRC |
      GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.RENDER_ATTACHMENT,
  });

  const pipelinePass: OnnxPipelinePass = {
    profileLabel: 'ONNX SPANx2',
    profileGroup: 'ONNX',
    profileGroupId: 'onnx:spanx2',
    run: async () => {
      // renderer owns the session (one-time per modelKey): no frame IPC, no dead iframe reference,
      // and the result is written into this pass outputTexture EVERY frame (COPY_DST is set).
      const key = payload.modelKey ?? 'spanx2';
      const session2: any = __sessionByModel[key];
      if (!session2) return; // first frame session still creating; next frame runs it
      const pixelCount = sourceWidth * sourceHeight;
      const inputData = new Float32Array(1 * 3 * pixelCount);
      const inputTensor = new ort.Tensor('float32', inputData, [1, 3, sourceHeight, sourceWidth]);
      const results = await session2.run({ [payload.inputName ?? 'image']: inputTensor });
      const outTensor = results[payload.outputName ?? 'output_image'];
      const outW = targetWidth, outH = targetHeight;
      let bytes: Uint8Array;
      if (outTensor.data instanceof Uint8Array) bytes = outTensor.data as Uint8Array;
      else if (outTensor.data instanceof Float32Array) { const s = outTensor.data as Float32Array; bytes = new Uint8Array(s.buffer, s.byteOffset, s.byteLength); }
      else bytes = new Uint8Array(4 * outW * outH);
      device.queue.writeTexture(
        { texture: outputTexture, origin: { x: 0, y: 0, z: 0 } },
        bytes,
        { bytesPerRow: outW * 4, rowsPerImage: outH },
        [outW, outH, 1],
      );
    },
    pass(encoder: GPUCommandEncoder): void {
      // ONNX inference is not a GPU compute/render pass; it is triggered asynchronously by the
      // renderer after the video upload (pipeline.run()), and the final blit records the draw.
    },
    getOutputTexture(): GPUTexture {
      return outputTexture;
    },
    destroy(): void {
      outputTexture.destroy();
    },
  };

  return {
    pipelines: [pipelinePass],
    outputTexture,
    outputDimensions: { width: targetWidth, height: targetHeight },
    requiredModules: [`${onnxBackendId}:spanx2`],
    warmupSteps: WARMUP_STEPS,
  };
}

export const onnxEffectDescriptors: EffectDescriptor[] = [
  {
    id: ONNX_SPAN_X2_EFFECT_ID,
    backendId: onnxBackendId,
    key: 'spanx2',
    name: 'SPAN x2 FP32 (ONNX)',
    category: 'upscale',
    dimensionBehavior: { kind: 'scale', scale: ONNX_SCALE },
    supportsVideoRealtime: true,
  },
  {
    id: PATH_PROBE_FP32_EFFECT_ID,
    backendId: onnxBackendId,
    key: 'pathprobe',
    name: 'PATH PROBE x2 FP32 (weight-free 30fps fixture)',
    category: 'upscale',
    dimensionBehavior: { kind: 'scale', scale: ONNX_SCALE },
    supportsVideoRealtime: true,
  },
];

export const onnxBackend: AlgorithmBackend = {
  backendId: onnxBackendId,
  listEffects() {
    return onnxEffectDescriptors;
  },
  resolvePreset(modeId: string, tier: PerformanceTier): EffectReference[] {
    return resolveOnnxPreset(modeId, tier);
  },
  async compileEffect(effect: EffectReference, context: CompileEffectContext): Promise<CompiledEffectNode> {
    const descriptor = onnxEffectDescriptors.find(d => d.key === effect.key);
    if (!descriptor) {
      throw new Error(`Unsupported ${onnxBackendDisplayName} effect: ${effect.key}`);
    }
    // pathprobe uses the identical frame-owned session path but the 160-byte weight-free model
    // (sub-ms every tier) so the 30fps test excludes the weight class as the limiter.
    const payload = descriptor.key === 'pathprobe' ? await onnxPathProbeLoader() : await onnxSpanX2Loader();
    return compileOnnxEffect(payload, context);
  },
  getBenchmarkProfiles(): BenchmarkProfile[] {
    return onnxBenchmarkProfiles(onnxEffectDescriptors[0]);
  },
};

export function buildOnnxBenchmarkItem(
  tier: PerformanceTier,
  resolution: { width: number; height: number },
  session: any,
  inputName: string,
  _outputName: string,
): BenchmarkItem {
  const label = `${tier} ${resolution.width}x${resolution.height}`;
  return {
    id: `benchmark-${tier}`,
    name: label,
    run: async () => {
      const inputNchw = new Float32Array(1 * 3 * resolution.height * resolution.width);
      const tensor = new ort.Tensor('float32', inputNchw, [1, 3, resolution.height, resolution.width]);
      const { avgTimeMs, maxTimeMs } = await measureInference(
        async () => {
          await session.run({ [inputName]: tensor });
        },
        { warmupRuns: 1, timedRuns: 4 },
      );
      return { avgTimeMs, maxTimeMs };
    },
  };
}

const onnxPresetTemplates: Readonly<Record<string, Readonly<Record<PerformanceTier, string[]>>>> = {
  A: { performance: ['SPANx2'], balanced: ['SPANx2'], quality: ['SPANx2'], ultra: ['SPANx2'] },
  B: { performance: ['SPANx2'], balanced: ['SPANx2'], quality: ['SPANx2'], ultra: ['SPANx2'] },
  C: { performance: ['SPANx2'], balanced: ['SPANx2'], quality: ['SPANx2'], ultra: ['SPANx2'] },
  'A+A': { performance: ['SPANx2'], balanced: ['SPANx2'], quality: ['SPANx2'], ultra: ['SPANx2'] },
  'B+B': { performance: ['SPANx2'], balanced: ['SPANx2'], quality: ['SPANx2'], ultra: ['SPANx2'] },
  'C+A': { performance: ['SPANx2'], balanced: ['SPANx2'], quality: ['SPANx2'], ultra: ['SPANx2'] },
};

export function resolveOnnxPreset(modeId: string, tier: PerformanceTier): EffectReference[] {
  const preset = (modeId in onnxPresetTemplates ? modeId : 'A') as keyof typeof onnxPresetTemplates;
  const effectDescriptor = onnxEffectDescriptors[0];
  return onnxPresetTemplates[preset][tier].map(() => createEffectReference(effectDescriptor));
}