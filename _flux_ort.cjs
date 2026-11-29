const fs = require('fs');

// Port the flux-fidelity ONNX runtime shape onto this checkout, keeping OUR FP32 models.
// flux: vendor/ort/ort.webgpu.min.mjs (webgpu provider primary) + ort-wasm-simd-threaded.{mjs,wasm}
//   emitted next to it, ONNX lives in src/frame/neural-frame-runtime.js (extension-owned frame),
//   session.run receives a GPU-resident tensor (no JS readback on the realtime path).
// Our models/models dir ships spanx2_fp32.onnx + 4xSPANkendata_fp32.onnx (both FP32) — kept.

// 1) webpack.config.js: alias 'onnxruntime-web' to the WEBgpu ESM bundle (webgpu provider primary,
//    exactly flux's vendor/ort naming), ProvidePlugin points at the same file; copy the webgpu
//    bundle + its wasm/ESM siblings + the wasm fallback pair into dist under their real names.
const wp = 'webpack.config.js';
let w = fs.readFileSync(wp, 'utf8');

// map 'onnxruntime-web' root -> dist/ort.webgpu.min.mjs (the webgpu provider artifact flux ships)
w = w.replace(
  /['"]onnxruntime-web['"]\s*:\s*path\.join\(__dirname,\s*'[^']*'\s*\)/,
  "'onnxruntime-web': path.join(__dirname, 'node_modules/onnxruntime-web/dist/ort.webgpu.min.mjs')"
);
// ProvidePlugin same target
w = w.replace(
  /new webpack\.ProvidePlugin\(\{ ort: '[^']*' \}\)/,
  "new webpack.ProvidePlugin({ ort: 'onnxruntime-web/dist/ort.webgpu.min.mjs' })"
);

// copy block: ensure the webgpu bundle + wasm ESM pair the webgpu provider requests are emitted
// (flux vendor/ort tree = ort.webgpu.min.mjs + ort-wasm-simd-threaded.mjs/.wasm
//  + the wasm fallback pair we already ship).
const webgpuCopy = [
  "{ from: 'node_modules/onnxruntime-web/dist/ort.webgpu.min.mjs', to: 'ort.webgpu.min.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.webgpu.mjs', to: 'ort.webgpu.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.js', to: 'ort.wasm.min.js' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.mjs', to: 'ort.wasm.min.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.mjs', to: 'ort.wasm.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.js', to: 'ort.wasm.js' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', to: 'ort-wasm-simd-threaded.wasm' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm', to: 'ort-wasm-simd-threaded.jsep.wasm' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', to: 'ort-wasm-simd-threaded.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs', to: 'ort-wasm-simd-threaded.jsep.mjs' },",
].join('\n          ');
// replace the existing ort copy block (from 'node_modules/onnxruntime-web/dist/ort.wasm.min.js' ... ), keep models
const blockStart = w.indexOf("{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.js'");
if (blockStart >= 0) {
  const blockEnd = w.indexOf('],', w.indexOf("from: 'models', to: 'models'", blockStart));
  w = w.slice(0, blockStart) + webgpuCopy + '\n          ' + w.slice(blockEnd);
} else {
  w = w.replace(/patterns:\s*\[/, "patterns: [\n          " + webgpuCopy + "\n          ");
}
fs.writeFileSync(wp, w);
console.log('webpack.config.js: alias+ProvidePlugin -> ort.webgpu.min.mjs (webgpu provider primary, flux parity); copy emits webgpu + wasm ESM pair');

// 2) onnx-backend loader: webgpu provider always primary (renderer already requires WebGPU);
//    wasm only when navigator.gpu is absent. Same line flux keeps via its vendor/ort naming.
const ob = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(ob, 'utf8');
b = b.replace(
  /const providers = typeof navigator !== 'undefined' && navigator\.gpu \? \['webgpu'\] : \['wasm'\];/,
  "const providers = typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm']; // flux parity: webgpu provider primary (ort.webgpu.min.mjs); wasm ESM pair is fallback"
);
fs.writeFileSync(ob, b);
console.log('onnx-backend.ts: webgpu provider primary retained (comment clarifies flux parity)');

// 3) manifest already exposes *.mjs (webgpu ESM + wasm ESM loader) + *.wasm + models/*.onnx.
const mf = 'manifest.json';
let m = JSON.parse(fs.readFileSync(mf, 'utf8'));
const wr = m.web_accessible_resources && m.web_accessible_resources[0];
const res = Array.isArray(wr && wr.resources) ? wr.resources : [];
for (const r of ['*.js', '*.mjs', '*.wasm', 'models/*.onnx']) if (!res.includes(r)) res.push(r);
wr.resources = res; m.web_accessible_resources = [wr];
fs.writeFileSync(mf, JSON.stringify(m, null, 2) + '\n');
console.log('manifest web_accessible_resources:', res.join(', '));

console.log('flux ONNX runtime shape ported (webgpu-first runtime files + manifest); models stay ours (FP32)');