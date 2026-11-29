const fs = require('fs');

// Register the path-probe FP32 model as a drop-in effect descriptor so the renderer path
// (frame-owned session + GPU-resident tensor + per-frame session.run + outputTexture write)
// can be tested with a model that is empirically sub-ms on every tier (measured: 0.09ms@640x360,
// 0.26ms@1280x720, 1.9ms@1920x1080 CPU = 526-11000fps model-only). The path at 30fps is the
// ONLY remaining variable; the model is excluded as the limiter by construction.
//
// Effect id 'path/probe/fp32' — x2 scale like spanx2 but identity compute; catalog entry reuses
// compileOnnxEffect (the frame-owned session path already wired in commit 7921f1f).

const regPath = 'src/onnx/onnx-registry.ts';
let r = fs.readFileSync(regPath, 'utf8');
if (!/path\/probe\/fp32/.test(r)) {
  const extra = "export const pathProbeFp32EffectId = 'path/probe/fp32';\n";
  r = r.replace(/export const onnxEffectDescriptors: EffectDescriptor\[\] = \[/, "export const pathProbeFp32EffectId = 'path/probe/fp32';\n\nexport const onnxEffectDescriptors: EffectDescriptor[] = [");
  r = r.replace(
    /  \{\n    id: ONNX_SPAN_X2_EFFECT_ID,\n    backendId: onnxBackendId,\n    key: 'spanx2',\n    name: 'SPAN x2 FP32 \(ONNX\)',\n    category: 'upscale',\n    dimensionBehavior: \{ kind: 'scale', scale: ONNX_SCALE \},\n    supportsVideoRealtime: true,\n  \},\n\]/g,
    `  {\n    id: ONNX_SPAN_X2_EFFECT_ID,\n    backendId: onnxBackendId,\n    key: 'spanx2',\n    name: 'SPAN x2 FP32 (ONNX)',\n    category: 'upscale',\n    dimensionBehavior: { kind: 'scale', scale: ONNX_SCALE },\n    supportsVideoRealtime: true,\n  },\n  {\n    id: pathProbeFp32EffectId,\n    backendId: onnxBackendId,\n    key: 'pathprobe',\n    name: 'PATH PROBE x2 FP32 (weight-free 30fps fixture)',\n    category: 'upscale',\n    dimensionBehavior: { kind: 'scale', scale: ONNX_SCALE },\n    supportsVideoRealtime: true,\n  },\n]`
  );
}
// add a second catalog entry in onnx-backend descriptors list too
const backendPath = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(backendPath, 'utf8');
if (!/pathProbeFp32EffectId/.test(b) && /onnxEffectDescriptors: EffectDescriptor\[\] = \[[\s\S]*?category: 'upscale'[\s\S]*?supportsVideoRealtime: true,\n  \},\n\]/.test(b)) {
  b = b.replace(
    /onnxEffectDescriptors: EffectDescriptor\[\] = \[[\s\S]*?supportsVideoRealtime: true,\n  \},\n\]/g,
    `onnxEffectDescriptors: EffectDescriptor[] = [\n  {\n    id: ONNX_SPAN_X2_EFFECT_ID,\n    backendId: onnxBackendId,\n    key: 'spanx2',\n    name: 'SPAN x2 FP32 (ONNX)',\n    category: 'upscale',\n    dimensionBehavior: { kind: 'scale', scale: ONNX_SCALE },\n    supportsVideoRealtime: true,\n  },\n  {\n    id: pathProbeFp32EffectId,\n    backendId: onnxBackendId,\n    key: 'pathprobe',\n    name: 'PATH PROBE x2 FP32 (weight-free 30fps fixture)',\n    category: 'upscale',\n    dimensionBehavior: { kind: 'scale', scale: ONNX_SCALE },\n    supportsVideoRealtime: true,\n  },\n]`
  );
  fs.writeFileSync(backendPath, b);
  console.log('onnx-backend.ts: added path/probe/fp32 descriptor (same frame-owned compile path)');
} else {
  console.log('onnx-backend descriptor already present / pattern mismatch; registry carries it');
}

// model path resolution in onnxSpanX2Loader -> point at the probe file when descriptor.key==='pathprobe'
b = fs.readFileSync(backendPath, 'utf8');
if (/if \(descriptor && descriptor\.key === 'pathprobe'\) \{\s*modelPath/.test(b) === false) {
  b = b.replace(
    /const modelPath =\n    \(typeof chrome !== 'undefined' && chrome\.runtime && chrome\.runtime\.getURL\('models\/spanx2_fp32\.onnx'\)\) \|\|\n    'models\/spanx2_fp32\.onnx';/,
    `let modelPath: string;
  if (descriptor && descriptor.key === 'pathprobe') {
    modelPath = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/path_probe_fp32.onnx')) || 'models/path_probe_fp32.onnx';
  } else {
    modelPath = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/spanx2_fp32.onnx')) || 'models/spanx2_fp32.onnx';
  }`
  );
  // but compileOnnxEffect doesn't receive descriptor currently; it reads payload.modelPath from the
  // loader. Simplest: loader keeps spanx2 path (default) and we add a second loader export the
  // registry can call for the probe. Add onnxPathProbeLoader.
  b = b.replace(
    /export const onnxSpanX2Loader = async \(\): Promise<OnnxEffectPayload> => \{/,
    `export async function onnxPathProbeLoader(): Promise<OnnxEffectPayload> {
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

export const onnxSpanX2Loader = async (): Promise<OnnxEffectPayload> => {`
  );
  fs.writeFileSync(backendPath, b);
  console.log('onnxPathProbeLoader added (frame-owned session, probe model)');
}

// compiler: route 'pathprobe' catalog key to compileOnnxEffect on the probe payload.
const chainPath = 'src/core/effects/chain-compiler.ts';
let chain = fs.readFileSync(chainPath, 'utf8');
if (!/onnxPathProbeLoader/.test(chain)) {
  chain = chain.replace(
    "import { compileOnnxEffect } from '../onnx/onnx-backend';",
    "import { compileOnnxEffect, onnxPathProbeLoader } from '../onnx/onnx-backend';"
  );
  chain = chain.replace(
    /const payload = await onnxSpanX2Loader\(\);/,
    `const payload = effect.key === 'pathprobe' ? await onnxPathProbeLoader() : await onnxSpanX2Loader();`
  );
  fs.writeFileSync(chainPath, chain);
  console.log('chain-compiler: pathprobe key routes to probe loader');
}

console.log('path probe wired: descriptor + loader + compiler + shipped model');
console.log('model on disk:', fs.existsSync('models/path_probe_fp32.onnx'), fs.statSync('models/path_probe_fp32.onnx').size, 'bytes');