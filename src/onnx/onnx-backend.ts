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
import { ensureSession, runInFrame } from '../frame/neural-frame-runtime';

// (the browser wasm/CJS bundle). The module assigns its namespace onto globalThis when
// evaluated, and the default import binding here resolves through that alias.


declare const ort: {
  env: { wasm?: { wasmPaths?: string; numThreads?: number } };
  InferenceSession: { create(path: string, options?: Record<string, unknown>): Promise<any> };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => any;
};

export const onnxBackendId = 'onnx';
export const onnxBackendDisplayName = 'ONNX (SPAN x2 FP32)';

export const ONNX_SPAN_X2_EFFECT_ID = 'onnx/Upscale/SPANx2';
export const PATH_PROBE_FP32_EFFECT_ID = 'path/probe/fp32';

const WARMUP_STEPS = 2;
const ONNX_INPUT_NAME = 'image';
const ONNX_OUTPUT_NAME = 'output_image';
const ONNX_SCALE = 2;

export interface OnnxEffectPayload {
  session: any;
  inputName: string;
  outputName: string;
  modelPath: string;
}

interface OnnxPipelinePass extends PipelinePass {
  run(): Promise<void>;
}

/** Load (and cache) the ONNX inference session for the SPAN x2 FP32 model. */
export async function onnxPathProbeLoader(): Promise<OnnxEffectPayload> {
  // same session-ownership path as onnxSpanX2Loader but models/path_probe_fp32.onnx (160B, sub-ms).
  if (ort.env && ort.env.wasm) {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('')) || './';
  }
  const modelPath =
    (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/path_probe_fp32.onnx')) ||
    'models/path_probe_fp32.onnx';
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm'],
    graphOptimizationLevel: 'all',
  });
  return { session, inputName: session.inputNames[0] ?? ONNX_INPUT_NAME, outputName: session.outputNames[0] ?? ONNX_OUTPUT_NAME, modelPath };
}

export const onnxSpanX2Loader = async (): Promise<OnnxEffectPayload> => {
  if (ort.env && ort.env.wasm) {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths =
      (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('')) || './';
  }
  const modelPath =
    (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/spanx2_fp32.onnx')) ||
    'models/spanx2_fp32.onnx';
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm'],
    graphOptimizationLevel: 'all',
  });
  return {
    session,
    inputName: session.inputNames[0] ?? ONNX_INPUT_NAME,
    outputName: session.outputNames[0] ?? ONNX_OUTPUT_NAME,
    modelPath,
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
      // Realtime: offload to the extension-owned frame (GPU-resident tensor, on-GPU NCHW pack,
      // no per-frame CPU readback). Frame module owns the session; renderer only renders result.
      // model selection is per descriptor.key ('pathprobe' => the weight-free probe, else SPANx2).
      try {
        const device = (context as any).device;
        const width = context.currentDimensions.width;
        const height = context.currentDimensions.height;
        const modelKey = (payload as any).modelKey === 'pathprobe' ? 'pathprobe' : 'spanx2';
        const frameWindow = (globalThis as any).__neuralFrameWindow;
        if (frameWindow) {
          frameWindow.postMessage({ type: 'init', modelKey }, '*');
          const outputView = outputTexture.createView();
          frameWindow.postMessage({ type: 'bindOutput', device, view: outputView, width, height }, '*');
        }
        await runInFrame((context as any).inputTexture, device, width, height, modelKey);
      } catch { /* frame warming: last-good outputTexture stays, next frame retries */ }
    },
    pass(encoder: GPUCommandEncoder): void {
      // ONNX inference is not a GPU compute/render pass; it is triggered
      // asynchronously by the renderer after the video upload (pipeline.run()),
      // before the final blit records the canvas draw.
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