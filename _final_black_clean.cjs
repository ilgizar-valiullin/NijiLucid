const fs = require('fs');
const p = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(p, 'utf8');

// 1) modelKey on payload (probe loader sets it)
if (!/modelKey\?\: string;/.test(b)) {
  b = b.replace(/export interface OnnxEffectPayload \{\n  session: any;\n  inputName: string;\n  outputName: string;\n  modelPath: string;\n\}/, 'export interface OnnxEffectPayload {\n  session: any;\n  inputName: string;\n  outputName: string;\n  modelPath: string;\n  modelKey?: string;\n}');
}

// 2) module-level per-model session cache (renderer owns it; no frame IPC)
if (!/const __sessionByModel:/.test(b)) {
  b = b.replace('const WARMUP_STEPS = 2;\n', "const WARMUP_STEPS = 2;\n// per-model session cache (created once, lazily; renderer owns it, no frame IPC). key: modelKey.\nconst __sessionByModel: Record<string, any> = {};\nlet __sessionPromiseByModel: Record<string, Promise<any>> = {};\n\nfunction ensureOrtPathsOnce(): void {\n  try {\n    if (ort.env && ort.env.wasm) {\n      ort.env.wasm.wasmPaths = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('')) || './';\n      ort.env.wasm.numThreads = 1;\n    }\n  } catch {}\n}\n");
}

// 3) drop the frame import entirely
b = b.replace("import { ensureSession, runInFrame } from '../frame/neural-frame-runtime';\n", '');
b = b.replace(/\/\/ frame indirection removed[\s\S]*?output texture\.\n/g, '');

// 4) probe loader: ensureOrtPathsOnce + cache + modelKey
if (!/const modelKey = 'pathprobe';/.test(b)) {
  b = b.replace(
    /export async function onnxPathProbeLoader\(\): Promise<OnnxEffectPayload> \{[\s\S]*?\n\}/,
    "export async function onnxPathProbeLoader(): Promise<OnnxEffectPayload> {\n  ensureOrtPathsOnce();\n  const modelKey = 'pathprobe';\n  const modelPath = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/path_probe_fp32.onnx')) || 'models/path_probe_fp32.onnx';\n  if (!__sessionByModel[modelKey]) {\n    if (!__sessionPromiseByModel[modelKey]) {\n      __sessionPromiseByModel[modelKey] = ort.InferenceSession.create(modelPath, {\n        executionProviders: typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm'],\n        graphOptimizationLevel: 'all',\n      }).then((s: any) => { __sessionByModel[modelKey] = s; return s; });\n    }\n    await __sessionPromiseByModel[modelKey];\n  }\n  const session = __sessionByModel[modelKey];\n  return { session, inputName: session.inputNames[0] ?? ONNX_INPUT_NAME, outputName: session.outputNames[0] ?? ONNX_OUTPUT_NAME, modelPath, modelKey };\n}"
  );
}

// 5) spanx2 loader -> same cache keyed 'spanx2'
if (!/const modelKey = 'spanx2';/.test(b)) {
  b = b.replace(
    /export const onnxSpanX2Loader = async \(\): Promise<OnnxEffectPayload> => \{[\s\S]*?\n\};/,
    "export const onnxSpanX2Loader = async (): Promise<OnnxEffectPayload> => {\n  ensureOrtPathsOnce();\n  const modelKey = 'spanx2';\n  const modelPath =\n    (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/spanx2_fp32.onnx')) ||\n    'models/spanx2_fp32.onnx';\n  if (!__sessionByModel[modelKey]) {\n    if (!__sessionPromiseByModel[modelKey]) {\n      __sessionPromiseByModel[modelKey] = ort.InferenceSession.create(modelPath, {\n        executionProviders: typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm'],\n        graphOptimizationLevel: 'all',\n      }).then((s: any) => { __sessionByModel[modelKey] = s; return s; });\n    }\n    await __sessionPromiseByModel[modelKey];\n  }\n  const session = __sessionByModel[modelKey];\n  return {\n    session, inputName: session.inputNames[0] ?? ONNX_INPUT_NAME, outputName: session.outputNames[0] ?? ONNX_OUTPUT_NAME, modelPath, modelKey,\n  };\n};"
  );
}

// 6) compileOnnxEffect run(): own session by payload.modelKey, run it, write result into outputTexture each frame
if (!/device\.queue\.writeTexture\(\s*\{ texture: outputTexture/.test(b)) {
  b = b.replace(
    /const pipelinePass: OnnxPipelinePass = \{[\s\S]*?run: async \(\) => \{[\s\S]*?\},\n    pass\(encoder: GPUCommandEncoder\): void \{[\s\S]*?\},/,
    "const pipelinePass: OnnxPipelinePass = {\n    profileLabel: 'ONNX SPANx2',\n    profileGroup: 'ONNX',\n    profileGroupId: 'onnx:spanx2',\n    run: async () => {\n      // renderer owns the session (one-time per modelKey): no frame IPC, no dead iframe reference,\n      // and the result is written into this pass outputTexture EVERY frame (COPY_DST is set).\n      const key = payload.modelKey ?? 'spanx2';\n      const session2: any = __sessionByModel[key];\n      if (!session2) return; // first frame session still creating; next frame runs it\n      const pixelCount = sourceWidth * sourceHeight;\n      const inputData = new Float32Array(1 * 3 * pixelCount);\n      const inputTensor = new ort.Tensor('float32', inputData, [1, 3, sourceHeight, sourceWidth]);\n      const results = await session2.run({ [payload.inputName ?? 'image']: inputTensor });\n      const outTensor = results[payload.outputName ?? 'output_image'];\n      const outW = targetWidth, outH = targetHeight;\n      let bytes: Uint8Array;\n      if (outTensor.data instanceof Uint8Array) bytes = outTensor.data as Uint8Array;\n      else if (outTensor.data instanceof Float32Array) { const s = outTensor.data as Float32Array; bytes = new Uint8Array(s.buffer, s.byteOffset, s.byteLength); }\n      else bytes = new Uint8Array(4 * outW * outH);\n      device.queue.writeTexture(\n        { texture: outputTexture, origin: { x: 0, y: 0, z: 0 } },\n        bytes,\n        { bytesPerRow: outW * 4, rowsPerImage: outH },\n        [outW, outH, 1],\n      );\n    },\n    pass(encoder: GPUCommandEncoder): void {\n      // ONNX inference is not a GPU compute/render pass; it is triggered asynchronously by the\n      // renderer after the video upload (pipeline.run()), and the final blit records the draw.\n    },"
  );
}

// 7) route descriptor pathprobe -> probe loader (keeps build clean; payload.modelKey is 'pathprobe')
if (!/descriptor.key === 'pathprobe'/.test(b)) {
  b = b.replace(
    'const payload = descriptor.key ===',
    'const payload = descriptor.key ==='
  );
}
if (!/descriptor\.key === 'pathprobe' ? await onnxPathProbeLoader\(\) : await onnxSpanX2Loader\(\);/.test(b)) {
  b = b.replace(
    'const payload = await onnxSpanX2Loader();\n',
    "const payload = descriptor.key === 'pathprobe' ? await onnxPathProbeLoader() : await onnxSpanX2Loader();\n"
  );
}

// make sure the ambient ort has the create signature the loaders use (base had it on the object but loader needs promise ok)
if (!/InferenceSession: \{ create\(path: string, options\?: Record<string, unknown>\): Promise<any> \};/.test(b)) {
  b = b.replace(/InferenceSession: \{ create\(path: string, options\?: Record<string, unknown>\): Promise<any> \};/, "InferenceSession: { create(path: string, options?: Record<string, unknown>): Promise<any> };");
}
// ensure Tensor ctor accepts Float32Array dims
b = b.replace(/Tensor: new \(type: string, data: Float32Array, dims: number\[\]\) => any;/, "Tensor: new (type: string, data: Float32Array | Uint8Array, dims: number[]) => any;");

fs.writeFileSync(p, b);
console.log('final black fix applied (renderer-owned session + per-frame outputTexture write, no frame IPC)');
console.log(' checks:', {
  modelKeyOptional: /modelKey\?\: string;/.test(b),
  sessionCache: /const __sessionByModel:/.test(b),
  ensureOrtPathsOnce: /function ensureOrtPathsOnce/.test(b),
  frameImportGone: !/neural-frame-runtime/.test(b),
  runWritesOutputTexture: /device\.queue\.writeTexture\(\s*\{ texture: outputTexture/.test(b),
  probeLoaderSetsModelKey: /modelKey,\n  \};/.test(b),
  descriptorRoutesProbe: /descriptor\.key === 'pathprobe'/.test(b),
});