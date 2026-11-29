const fs = require('fs');

const wp = 'webpack.config.js';
let w = fs.readFileSync(wp, 'utf8');

// 1) the alias must map the package ROOT (string 'onnxruntime-web') to ONE real file webpack can
//    load. Real file names on disk + package exports are:
//      ort.webgpu.min.mjs   (webgpu provider, ESM)   <- our primary, flux parity
//      ort.webgpu.min.js    (webgpu provider, CJS)
//      ort.wasm.min.js / ort.wasm.min.mjs (wasm provider CJS/ESM fallback)
//    Resolve 'onnxruntime-web' -> the CJS webgpu bundle (ProvidePlugin target + import target,
//    CJS so it executes in webpack's CJS context and sets globalThis.ort). ESM .mjs siblings are
//    emitted as copied assets (the runtime dynamic-imports them), NOT alias targets.
w = w.replace(
  /['"]onnxruntime-web['"]:\s*path\.join\(__dirname,\s*'node_modules\/onnxruntime-web\/dist\/[^']+'\),\s*/g,
  "'onnxruntime-web': path.join(__dirname, 'node_modules/onnxruntime-web/dist/ort.webgpu.min.js'),\n      "
);
// collapse any doubled alias line to exactly one
const aliasLines = [...w.matchAll(/['"]onnxruntime-web['"]:\s*path\.join\(__dirname,[^)]+\)/g)];
if (aliasLines.length > 1) {
  // keep the first, blank out the rest
  let count = 0;
  w = w.replace(/['"]onnxruntime-web['"]:\s*path\.join\(__dirname,[^)]+\)/g, (m) => { count++; return count === 1 ? m : ''; });
}
// ProvidePlugin: single, referencing the CJS webgpu bundle file the alias maps to
w = w.replace(/new webpack\.ProvidePlugin\(\{ ort: '[^']+' \}\),?\n?/g, '');
w = w.replace(/plugins:\s*\[/, "plugins: [\n      new webpack.ProvidePlugin({ ort: 'onnxruntime-web' }),");

// 2) cut the duplicated/slashed copy block and emit exactly one canonical ort asset set.
const copyOpen = w.indexOf("patterns: [");
const copyClose = w.indexOf('],', copyOpen);
const before = w.slice(0, copyOpen);
const after = w.slice(copyClose);
const modelCopy = "{ from: 'models', to: 'models' },";
const ortCopies = [
  "// flux-fidelity ONNX runtime asset layout: providers as real files at extension root.",
  "// webgpu PROVIDER bundle is primary (ort.webgpu.min.js/.mjs) - imported via the alias/ProvidePlugin.",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.webgpu.min.js', to: 'ort.webgpu.min.js' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.webgpu.min.mjs', to: 'ort.webgpu.min.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.webgpu.mjs', to: 'ort.webgpu.mjs' },",
  "// wasm PROVIDER bundle is the no-WebGPU fallback (ort.wasm.min.js/.mjs) + wasm ESM loader pair + binaries.",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.js', to: 'ort.wasm.min.js' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.mjs', to: 'ort.wasm.min.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.mjs', to: 'ort.wasm.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.js', to: 'ort.wasm.js' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', to: 'ort-wasm-simd-threaded.wasm' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm', to: 'ort-wasm-simd-threaded.jsep.wasm' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', to: 'ort-wasm-simd-threaded.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs', to: 'ort-wasm-simd-threaded.jsep.mjs' },",
].join('\n          ');
w = before + "patterns: [\n          " + modelCopy + '\n          ' + ortCopies + after;

fs.writeFileSync(wp, w);
console.log('webpack.config.js rebuilt: one onnxruntime-web alias (CJS webgpu bundle), one ProvidePlugin, one canonical copy block');

let a = fs.readFileSync(wp, 'utf8');
console.log('alias count:', (a.match(/'onnxruntime-web': path\.join/g) || []).length);
console.log('ProvidePlugin:', (a.match(/ProvidePlugin\(\{ ort: 'onnxruntime-web' \}\)/g) || []).length);
console.log('ort copy lines:', (a.match(/from: 'node_modules\/onnxruntime-web\/dist\//g) || []).length);
console.log('ort.webgpu.min.js emitted:', /from: 'node_modules\/onnxruntime-web\/dist\/ort\.webgpu\.min\.js', to: 'ort\.webgpu\.min\.js'/.test(a));
console.log('ort.wasm.min.js emitted:', /to: 'ort\.wasm\.min\.js'/.test(a));
console.log('models emitted:', /from: 'models', to: 'models'/.test(a));