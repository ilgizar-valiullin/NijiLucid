const fs = require('fs');

const backend = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(backend, 'utf8');

// The runtime error is onnxruntime-web trying a dynamic import() of the WORKER loader
// `ort-wasm-simd-threaded.mjs` (the threaded wasm path). Chrome MV3 blocks that dynamic
// import inside the renderer worker, so force the SINGLE-THREADED wasm execution path
// (numThreads = 1). With one thread the runtime loads the wasm binary via read of the
// paths we already emit (ort-wasm-simd-threaded.wasm, already copied to dist root) and
// never dynamic-imports the .mjs loader, which is the exact failing fetch.
const loaderOld = `export const onnxSpanX2Loader = async (): Promise<OnnxEffectPayload> => {
  if (ort.env && ort.env.wasm) {
    ort.env.wasm.wasmPaths =
      (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('')) || './';
  }
  const modelPath =
    (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/spanx2_fp32.onnx')) ||
    'models/spanx2_fp32.onnx';
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });`;

const loaderNew = `export const onnxSpanX2Loader = async (): Promise<OnnxEffectPayload> => {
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
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });`;

if (loaderOld.trim() !== loaderNew.trim() && b.includes(loaderOld)) {
  b = b.replace(loaderOld, loaderNew);
  console.log('loader: numThreads=1 forced (matches exact block)');
} else {
  // robust fallback: insert numThreads line after the wasmPaths assignment wherever it is
  if (!/ort\.env\.wasm\.numThreads\s*=\s*1;/.test(b)) {
    b = b.replace(
      /ort\.env\.wasm\.wasmPaths\s*=\s*(typeof chrome !== 'undefined'[\s\S]*?getURL\(''\)\) \|\| '\.\/';)/,
      `ort.env.wasm.numThreads = 1;\n    ort.env.wasm.wasmPaths = $1`
    );
    console.log('loader: numThreads=1 inserted via fallback regex');
  } else {
    console.log('loader: numThreads=1 already present');
  }
}
fs.writeFileSync(backend, b);
console.log('onnx-backend loader: single-threaded wasm forced');