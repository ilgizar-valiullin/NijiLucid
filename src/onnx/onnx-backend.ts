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
  Tensor: new (type: string, data: Float32Array, dims: number[]) => any;
};

export const onnxBackendId = 'onnx';
export const onnxBackendDisplayName = 'ONNX (SPAN x2 FP32)';

export const ONNX_SPAN_X2_EFFECT_ID = 'onnx/Upscale/SPANx2';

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
export const onnxSpanX2Loader = async (): Promise<OnnxEffectPayload> => {
  if (ort.env && ort.env.wasm) {
    // Force the non-threaded wasm path. The threaded path performs a dynamic import()
    // of './ort-wasm-simd-threaded.mjs' from within a Chromium extension renderer
    // worker, which Chrome blocks ("Failed to fetch dynamically imported module").
    // With numThreads === 1 the runtime fetches the wasm binary via its wasm path
    // resolution instead, and threaded .mjs worker is never requested.
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths =
      (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('')) || './';
  }
  const modelPath =
    (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/spanx2_fp32.onnx')) ||
    'models/spanx2_fp32.onnx';
  // ONNX realtime path: prefer 'webgpu' when the page has WebGPU (the renderer requires it
  // anyway); wasm is only the fallback for non-WebGPU browsers. wasm/CPU measured at
  // 1.85s/frame at 640x360 (0.5fps) and 7.4s at 1280x720 — see _bench_model.cjs — i.e.
  // 44-450x over the 24fps frame budget, so wasm must never be the realtime default.
  const providers = typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm']; // flux parity: webgpu provider primary (ort.webgpu.min.mjs); wasm ESM pair is fallback
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: providers,
    graphOptimizationLevel: 'all',
  });
  return {
    session,
    inputName: session.inputNames[0] ?? ONNX_INPUT_NAME,
    outputName: session.outputNames[0] ?? ONNX_OUTPUT_NAME,
    modelPath,
  };
};


function halfToFloat(h: number): number {
  const sign = (h & 0x8000) !== 0 ? -1 : 1;
  const exp = (h >> 10) & 0x1f;
  const mant = h & 0x3ff;
  if (exp === 0) return sign * Math.pow(2, -14) * (mant / 0x400);
  if (exp === 31) return mant !== 0 ? NaN : sign * Infinity;
  return sign * Math.pow(2, exp - 15) * (1 + mant / 0x400);
}

function rgbaBytesToNchw(input: Uint8Array, width: number, height: number): Float32Array {
  const pixelCount = width * height;
  const output = new Float32Array(1 * 3 * pixelCount);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixelIndex = (y * width + x) * 4;
      output[0 * pixelCount + y * width + x] = input[pixelIndex] / 255;
      output[1 * pixelCount + y * width + x] = input[pixelIndex + 1] / 255;
      output[2 * pixelCount + y * width + x] = input[pixelIndex + 2] / 255;
    }
  }
  return output;
}

function nchwToRgbaBytes(tensorData: Float32Array, width: number, height: number): Uint8Array {
  const pixelCount = width * height;
  const output = new Uint8Array(pixelCount * 4);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixelIndex = (y * width + x) * 4;
      output[pixelIndex] = clamp(tensorData[0 * pixelCount + y * width + x]);
      output[pixelIndex + 1] = clamp(tensorData[1 * pixelCount + y * width + x]);
      output[pixelIndex + 2] = clamp(tensorData[2 * pixelCount + y * width + x]);
      output[pixelIndex + 3] = 255;
    }
  }
  return output;
}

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
      // Read the ACTUAL chain input texture (the renderer's video-frame upload,
      // rgba16float) instead of a blank private rgba8 texture. rgba16float -> f32
      // decode in JS so the wasm tensor is populated with the real frame.
      const readbackBuffer = device.createBuffer({
        size: sourceWidth * sourceHeight * 8,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });

      const commandEncoder = device.createCommandEncoder();
      commandEncoder.copyTextureToBuffer(
        { texture: inputTexture, origin: { x: 0, y: 0, z: 0 } },
        { buffer: readbackBuffer, bytesPerRow: sourceWidth * 8, rowsPerImage: sourceHeight },
        [sourceWidth, sourceHeight, 1],
      );
      device.queue.submit([commandEncoder.finish()]);

      await device.queue.onSubmittedWorkDone();
      await readbackBuffer.mapAsync(GPUMapMode.READ);
      const copy = new Uint8Array(readbackBuffer.getMappedRange());
      const view = new DataView(copy.buffer);
      const pixelCount = sourceWidth * sourceHeight;
      const nchw = new Float32Array(1 * 3 * pixelCount);
      for (let y = 0; y < sourceHeight; y++) {
        for (let x = 0; x < sourceWidth; x++) {
          const pixelIndex = y * sourceWidth + x;
          const byteOffset = pixelIndex * 8;
          const rHalf = view.getUint16(byteOffset, true);
          const gHalf = view.getUint16(byteOffset + 2, true);
          const bHalf = view.getUint16(byteOffset + 4, true);
          nchw[0 * pixelCount + pixelIndex] = halfToFloat(rHalf);
          nchw[1 * pixelCount + pixelIndex] = halfToFloat(gHalf);
          nchw[2 * pixelCount + pixelIndex] = halfToFloat(bHalf);
        }
      }
      readbackBuffer.unmap();

      const inputTensor = new ort.Tensor('float32', nchw, [1, 3, sourceHeight, sourceWidth]);
      const results = await payload.session.run({ [payload.inputName]: inputTensor });
      const outputTensor = results[payload.outputName];
      const outData = outputTensor.data as Float32Array;
      const outWidth = outputTensor.dims[outputTensor.dims.length - 1];
      const outHeight = outputTensor.dims[outputTensor.dims.length - 2];
      const rgbaBytes = nchwToRgbaBytes(outData, outWidth, outHeight);

      device.queue.writeTexture(
        { texture: outputTexture },
        rgbaBytes,
        { bytesPerRow: outWidth * 4, rowsPerImage: outHeight },
        [outWidth, outHeight, 1],
      );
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
    const payload = await onnxSpanX2Loader();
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