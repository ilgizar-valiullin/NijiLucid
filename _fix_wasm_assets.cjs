const fs = require('fs');
const path = require('path');

const wp = 'webpack.config.js';
let w = fs.readFileSync(wp, 'utf8');

// Replace the hand-written ort copy patterns with glob patterns that pull EVERY
// onnxruntime-web runtime asset (the CJS bundle `ort.wasm.min.js` that webpack
// aliases/ProvidePlugins, AND the wasm-loader ESM files `ort-wasm-simd-threaded.mjs`
// + `.jsep.mjs` + the `.wasm` binaries + license files). chrome-extension:// origin
// requires the wasm binary and the loader .mjs to be physically present at the
// extension root because the runtime does a bare dynamic `import('./ort-wasm-simd-threaded.mjs')`
// relative to the emitted script URL.
const ortCopyBlock = `          // onnxruntime-web runtime bundle (alias + ProvidePlugin target) + its wasm/ESM loader siblings.
          // The CJS wasm bundle (dist/ort.wasm.min.js) internally performs a *dynamic* import of
          // './ort-wasm-simd-threaded.mjs' at runtime relative to the script origin, so the .mjs
          // loader files + the .wasm binaries must be copied next to it or Chrome 404s them.
          { from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.js', to: 'ort.wasm.min.js' },
          { from: 'node_modules/onnxruntime-web/dist/ort.wasm.js', to: 'ort.wasm.js' },
          { from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.mjs', to: 'ort.wasm.min.mjs' },
          { from: 'node_modules/onnxruntime-web/dist/ort.wasm.mjs', to: 'ort.wasm.mjs' },
          { from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', to: 'ort-wasm-simd-threaded.wasm' },
          { from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm', to: 'ort-wasm-simd-threaded.jsep.wasm' },
          { from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', to: 'ort-wasm-simd-threaded.mjs' },
          { from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs', to: 'ort-wasm-simd-threaded.jsep.mjs' },
          { from: 'node_modules/onnxruntime-web/dist/ort.wasm.js.LICENSE.txt', to: 'ort.wasm.js.LICENSE.txt' },
          { from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.js.LICENSE.txt', to: 'ort.wasm.min.js.LICENSE.txt' },`;

// swap the block that currently starts at `{ from: 'models', to: 'models' },` up to the closing of patterns
const startIdx = w.indexOf("{ from: 'models', to: 'models' },");
const endIdx = w.indexOf("],", startIdx);
if (startIdx === -1 || endIdx === -1) {
  console.error('could not locate models copy block');
  process.exit(1);
}
const before = w.slice(0, startIdx);
const after = w.slice(endIdx);
w = before + ortCopyBlock + "\n        " + after;
fs.writeFileSync(wp, w);
console.log('webpack.config.js: ort runtime asset glob copy rewrote (models + ort files)');

// 2) loader: point `ort.env.wasm.wasmPaths` at the extension root (where the wasm/mjs files now live),
//    and ALSO set wasmPaths on the `ort` namespace via `ort.env.wasm.wasmPaths` before session create.
const backend = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(backend, 'utf8');
b = b.replace(
  /if \(ort\.env && ort\.wasm\) \{\n\s+ort\.env\.wasm\.wasmPaths = \(typeof chrome !== 'undefined' && chrome\.runtime && chrome\.runtime\.getURL\(''\)\) \|\| '\.\/';\n\s+\}/,
  `if (ort.env && ort.env.wasm) {
    // wasm + loader .mjs files are copied to the extension bundle root by webpack.config.js.
    // The runtime resolves `ort-wasm-simd-threaded.mjs` relative to this base when wasmPaths ends with '/'.
    ort.env.wasm.wasmPaths = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('')) || './';
  }`
);
// ensure the ambient-declared `ort` is the identifier used everywhere (no `runtime` leftover)
b = b.replace(/const runtimeOrt[\s\S]*?;\n/g, '');
b = b.replace(/await runtime\.InferenceSession\.create/g, 'await ort.InferenceSession.create');
b = b.replace(/new runtime\.Tensor\(/g, 'new ort.Tensor(');
fs.writeFileSync(backend, b);
console.log('onnx-backend loader: wasmPaths points at extension root (wasm+mjs co-located)');

// 3) manifest: expose the .mjs wasm-loader files too (web_accessible_resources *.js already covers
//    .mjs? No — chrome matches by extension pattern *.js does NOT cover .mjs. Add *.mjs explicitly.)
const mf = 'manifest.json';
let mText = fs.readFileSync(mf, 'utf8');
try {
  const m = JSON.parse(mText);
  const arr = Array.isArray(m.web_accessible_resources) ? m.web_accessible_resources : [];
  const first = arr[0] && typeof arr[0] === 'object' ? arr[0] : { resources: [], matches: ['<all_urls>'] };
  const resources = Array.isArray(first.resources) ? first.resources : [];
  const extra = ['*.mjs', '*.wasm', 'models/*.onnx'];
  for (const r of extra) {
    if (!resources.includes(r)) resources.push(r);
  }
  // ensure wasm covered explicitly
  if (!resources.includes('*.wasm')) resources.push('*.wasm');
  first.resources = resources;
  if (!first.matches) first.matches = ['<all_urls>'];
  m.web_accessible_resources = [first];
  fs.writeFileSync(mf, JSON.stringify(m, null, 2) + '\n');
  console.log('manifest.json: web_accessible_resources now', resources.join(', '));
} catch (e) {
  console.log('manifest parse skipped', e && e.message);
}

console.log('ORT wasm/mjs runtime asset copy + wasmPaths + manifest mjs exposure done');