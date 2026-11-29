const fs = require('fs');

const wp = 'webpack.config.js';
let w = fs.readFileSync(wp, 'utf8');

// Replace the existing ort copy patterns (which only copy the CJS bundle + 2 wasm files)
// with ALL runtime assets the onnxruntime-web bundle can request dynamically:
//   - ort.wasm.min.js        (the CJS bundle our alias/ProvidePlugin targets)
//   - ort.wasm.js            (the ES loader variant, also referenced)
//   - ort.wasm.min.mjs       (ESM wasm-loader bundle, the thing chrome tries to import)
//   - ort-wasm-simd-threaded.mjs + .jsep.mjs  (the dynamic-import targets)
//   - ort-wasm-simd-threaded.wasm + .jsep.wasm (the actual wasm binaries)
// The runtime resolves these relative to the bundle origin at the extension root,
// so they must physically exist in dist-chrome/dist-firefox for fetch to succeed.
const newPatterns = [
  "{ from: '*.png', context: 'public/icons', to: 'icons' },",
  "{ from: 'public/_locales', to: '_locales' },",
  "{ from: 'rules.json' },",
  "{ from: 'LICENSE' },",
  "{ from: 'licenses', to: 'licenses' },",
  "{ from: 'THIRD_PARTY_NOTICES.md' },",
  "{ from: 'models', to: 'models' },",
  "// onnxruntime-web runtime: CJS wasm bundle (alias + ProvidePlugin target) plus the ESM wasm-loader",
  "// siblings and the threaded wasm binaries. The bundle performs a dynamic import of",
  "// './ort-wasm-simd-threaded.mjs' relative to its own URL, so the .mjs + .wasm files must be",
  "// emitted next to it or Chrome reports Failed to fetch dynamically imported module.",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.js', to: 'ort.wasm.min.js' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.js', to: 'ort.wasm.js' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.mjs', to: 'ort.wasm.min.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.mjs', to: 'ort.wasm.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', to: 'ort-wasm-simd-threaded.wasm' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm', to: 'ort-wasm-simd-threaded.jsep.wasm' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', to: 'ort-wasm-simd-threaded.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs', to: 'ort-wasm-simd-threaded.jsep.mjs' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.js.LICENSE.txt', to: 'ort.wasm.js.LICENSE.txt' },",
  "{ from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.js.LICENSE.txt', to: 'ort.wasm.min.js.LICENSE.txt' },",
].join('\n          ');

// find the patterns array open and the closing `],` of CopyWebpackPlugin's patterns
const startMarker = "patterns: [";
const si = w.indexOf(startMarker);
if (si === -1) {
  console.error('patterns: [ not found');
  process.exit(1);
}
const innerStart = si + startMarker.length;
const close = w.indexOf('],', innerStart);
if (close === -1) {
  console.error('closing ], of patterns not found');
  process.exit(1);
}
w = w.slice(0, innerStart) + '\n          ' + newPatterns + w.slice(close);

// also make sure `const webpack = require('webpack')` exists (ProvidePlugin needs it)
if (!/const webpack = require\('webpack'\);/.test(w)) {
  w = w.replace(/^const path = require\('path'\);/m, "const path = require('path');\nconst webpack = require('webpack');");
}

fs.writeFileSync(wp, w);
console.log('webpack.config.js: CopyWebpackPlugin patterns replaced with full onnxruntime runtime asset set');

// manifest.json: web_accessible_resources must include *.mjs (Chrome does NOT match .mjs with *.js pattern)
const mf = 'manifest.json';
let mText = fs.readFileSync(mf, 'utf8');
try {
  const m = JSON.parse(mText);
  const arr = Array.isArray(m.web_accessible_resources) ? m.web_accessible_resources : [];
  let first = arr.length > 0 && typeof arr[0] === 'object' && !Array.isArray(arr[0]) ? arr[0] : null;
  if (!first) {
    first = { resources: [], matches: ['<all_urls>'] };
    arr[0] = first;
  }
  const resources = Array.isArray(first.resources) ? first.resources : [];
  for (const r of ['*.mjs', '*.wasm', 'models/*.onnx']) {
    if (!resources.includes(r)) resources.push(r);
  }
  first.resources = resources;
  if (!Array.isArray(first.matches) || first.matches.length === 0) first.matches = ['<all_urls>'];
  m.web_accessible_resources = arr;
  fs.writeFileSync(mf, JSON.stringify(m, null, 2) + '\n');
  console.log('manifest.json web_accessible_resources.resources =', resources.join(', '));
} catch (e) {
  console.error('manifest rewrite failed:', e && e.message);
}

console.log('ORT runtime asset wiring pass done');