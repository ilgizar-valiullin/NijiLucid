const fs = require('fs');

// 1) Replace every ambient `declare const ort: {...}` + `declare const ort` with a single
//    real ESM import of the root package (`onnxruntime-web`), whose CJS/min bundle both
//    a) exports the runtime namespace (`module.exports = ort`) and
//    b) sets `globalThis.ort` on script-eval.
//    Using the import binding (not a bare global) is what makes webpack link the already-bundled
//    `ort.js` chunk to the module scope instead of leaving `ort` undefined at runtime.
const backend = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(backend, 'utf8');

// remove every ambient ort declaration block
b = b.replace(/\ndeclare const ort: \{[\s\S]*?\};/g, '');
b = b.replace(/\ndeclare global \{ var ort: any; \}/g, '');
b = b.replace(/\/\/ onnxruntime-web re-exports[^\n]*\n/g, '');

// insert the namespace import right after the benchmark import line
const ortImport = `import ort from 'onnxruntime-web'; // wasm/CPU bundle (webpack alias -> dist/ort.wasm.min.js); also sets globalThis.ort`;
if (!/^import ort from 'onnxruntime-web';/m.test(b)) {
  b = b.replace(
    "import type { BenchmarkItem } from './onnx-benchmark';\nimport { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';",
    "import type { BenchmarkItem } from './onnx-benchmark';\nimport { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';\n" + ortImport
  );
}

// replace every bare `ort.` reference with the imported binding `ort.` (they already are `ort.` — keep),
// and rewrite the loader's "runtime" hoisting to just use the imported `ort`.
b = b.replace(
  /const runtimeOrt = \(typeof ort !== 'undefined' && ort\) \|\| \(typeof window !== 'undefined' && \(window as any\)\.ort\) \|\| \(globalThis as any\)\.ort;\n  const runtime = runtimeOrt;\n  if \(runtime && runtime\.env && runtime\.env\.wasm\) \{/,
  `if (ort && ort.env && ort.env.wasm) {`
);
b = b.replace(/const session = await runtimeOrt\.InferenceSession\.create\(modelPath, \{/g, 'const session = await ort.InferenceSession.create(modelPath, {');
b = b.replace(/new runtimeOrt\.Tensor\('float32', nchw, \[1, 3, sourceHeight, sourceWidth\]\);/g, "new ort.Tensor('float32', nchw, [1, 3, sourceHeight, sourceWidth]);");
b = b.replace(/new runtimeOrt\.Tensor\('float32', inputNchw, \[1, 3, resolution\.height, resolution\.width\]\);/g, "new ort.Tensor('float32', inputNchw, [1, 3, resolution.height, resolution.width]);");
b = b.replace(/const runtime = \(typeof ort !== 'undefined' && ort\) \|\|[\s\S]*?;\n/g, '');
// remove any leftover `runtime`-only guard fragments
b = b.replace(/if \(runtime && runtime\.env && runtime\.env\.wasm\) \{/g, 'if (ort && ort.env && ort.env.wasm) {');
fs.writeFileSync(backend, b);
console.log('onnx-backend.ts: real `import ort from onnxruntime-web`; all ort refs bound, `runtime` hoisting removed');

// benchmark file: same
const bench = 'src/onnx/onnx-benchmark.ts';
let bn = fs.readFileSync(bench, 'utf8');
bn = bn.replace(/\ndeclare const ort: \{[\s\S]*?\};/g, '');
bn = bn.replace(/\/\/ onnxruntime-web re-exports[^\n]*\n/g, '');
if (!/^import ort from 'onnxruntime-web';/m.test(bn)) {
  bn = "import ort from 'onnxruntime-web';\n" + bn;
}
fs.writeFileSync(bench, bn);
console.log('onnx-benchmark.ts: `import ort from onnxruntime-web`');

// webpack.config alias: point onnxruntime-web at the CJS min bundle that exports the
// namespace AND sets global.ort (webpack already emitted this file as dist/ort.js).
const wp = 'webpack.config.js';
let w = fs.readFileSync(wp, 'utf8');
w = w.replace(/'onnxruntime-web': path\.join\(__dirname, '[^']*'\)/g, "'onnxruntime-web': path.join(__dirname, 'node_modules/onnxruntime-web/dist/ort.wasm.min.js')");
if (!/'onnxruntime-web': path\.join/.test(w)) {
  w = w.replace(/alias: \{\n\s+'onnxruntime-web': path\.join\(__dirname, '[^']*'\)?,/, "'onnxruntime-web': path.join(__dirname, 'node_modules/onnxruntime-web/dist/ort.wasm.min.js'),");
}
fs.writeFileSync(wp, w);
console.log('webpack.config.js alias onnxruntime-web -> dist/ort.wasm.min.js (CJS namespace bundle; already emitted as ort.js)');

console.log('DONE ort wiring: import binding, not bare global');