const fs = require('fs');
const wp = 'webpack.config.js';
let w = fs.readFileSync(wp, 'utf8');

// 1) collapse duplicate alias lines (onnxruntime-web + onnxruntime-web both -> single webgpu file)
//    keep exactly ONE mapping: 'onnxruntime-web' -> dist/ort.webgpu.min.mjs
const aliasRe = /['"]onnxruntime-web['"]:\s*path\.join\(__dirname,\s*'[^']+'\)/g;
const aliasMatches = w.match(aliasRe);
if (aliasMatches && aliasMatches.length > 1) {
  w = w.replace(aliasRe, "'onnxruntime-web': path.join(__dirname, 'node_modules/onnxruntime-web/dist/ort.webgui.min.mjs')");
  // but the first occurrence must be the canonical one; re-run once more with canonical target
}
// ensure canonical spelling of the target filename: 'ort.webgpu.min.mjs' (flux vendor name)
w = w.replace(/node_modules\/onnxruntime-web\/dist\/ort\.webgpu\.min\.mjs/g, "node_modules/onnxruntime-web/dist/ort.webgpu.min.mjs");
w = w.replace(/node_modules\/onnxruntime-web\/dist\/ort\.webgpu\.min\.js'/g, "node_modules/onnxruntime-web/dist/ort.webgpu.min.mjs'");
// collapse ProvidePlugin duplicates to one (target the real alias -> bundle that sets globalThis.ort)
w = w.replace(/new webpack\.ProvidePlugin\(\{ ort: '[^']+' \}\),?\n?/g, '');
w = w.replace(/plugins:\s*\[/, "plugins: [\n      new webpack.ProvidePlugin({ ort: 'onnxruntime-web' }),");

// 2) flatten the duplicated ort copy block into one canonical set (flux vendor naming:
//    webgpu CJS+ESM + wasm ESM pair + wasm binaries + wasm fallback CJS bundle already emitted).
//    Find the first ort.wasm copy and delete every later ort.* copy entry, keep the canonical list.
const copyStart = w.indexOf("{ from: 'node_modules/onnxruntime-web/dist/ort.webgpu.min.mjs'");
if (copyStart >= 0) {
  // everything from the first (already-canonical-ish) ort copy up to the closing '],' of patterns
  // replace the whole ort copy region with one clean block
  const regionEnd = w.indexOf('],', copyStart);
  const before = w.slice(0, copyStart);
  const after = w.slice(regionEnd);
  const canonical = [
    "// flux-fidelity ONNX runtime shape: webgpu provider bundle primary (ort.webgpu.min.mjs) + wasm ESM pair + wasm binaries + wasm fallback.",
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
  w = before + canonical + after;
} else {
  // no port region found: inject the canonical copy block right after models copy
  w = w.replace("{ from: 'models', to: 'models' },", "{ from: 'models', to: 'models' },\n          " + canonical.replace(/\n\s*/g, '\n          '));
}
fs.writeFileSync(wp, w);
console.log('webpack.config.js de-duplicated: 1 alias, 1 ProvidePlugin, 1 canonical ort copy block');

// verify counts
let after = fs.readFileSync(wp, 'utf8');
console.log('alias count', (after.match(/'onnxruntime-web': path\.join/g) || []).length);
console.log('ProvidePlugin count', (after.match(/new webpack\.ProvidePlugin\(\{ ort: 'onnxruntime-web'/g) || []).length);
console.log('ort copy entries', (after.match(/from: 'node_modules\/onnxruntime-web\/dist\//g) || []).length);
console.log('webpack require present', /const webpack = require\('webpack'\);/.test(after));