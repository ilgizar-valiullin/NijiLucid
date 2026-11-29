const fs = require('fs');

// --- onnx-backend.ts & onnx-benchmark.ts: use the CJS import string the alias actually maps.
//    webpack aliases 'onnxruntime-web' -> node_modules/onnxruntime-web/dist/ort.wasm.min.js
//    (the small browser wasm bundle that assigns `ort` onto globalThis when it runs).
//    Import the package ROOT string so the alias intercepts it (a deep dist path can't be
//    aliased because webpack appends the sub-path after the mapped directory instead of
//    treating the whole string as one file). No ambient decl is needed because the
//    namespace comes from the CJS module binding (not a bare global).
//
//    webpack's ProvidePlugin is kept as a fallback: any late `ort` reference resolves to
//    the same CJS bundle.
const backend = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(backend, 'utf8');
// remove any ambient decl + stale imports
b = b.replace(/\n\/\*[\s\S]*?onnxruntime-web ships via webpack alias[\s\S]*?\n\};[ \t]*\n/g, '');
b = b.replace(/declare const ort: \{[\s\S]*?\};[ \t]*\n/g, '');
b = b.replace(/^import ort from 'onnxruntime-web';.*$/gm, '');
b = b.replace(/^import ort from 'onnxruntime-web\/dist\/ort\.wasm\.min\.js';.*$/gm, '');
b = b.replace(/^import ort from 'onnxruntime-web\/dist\/ort\.wasm\.min\.js';.*$/gm, '');
// single canonical import whose request string the alias intercepts
const imp = "import ort from 'onnxruntime-web'; // webpack alias -> dist/ort.wasm.min.js (browser wasm/CJS bundle); sets globalThis.ort";
if (!/^import ort from 'onnxruntime-web';/.test(b)) {
  b = b.replace(
    /import \{ measureInference, onnxBenchmarkProfiles \} from '\.\/onnx-benchmark';/,
    "import { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';\n" + imp
  );
}
fs.writeFileSync(backend, b);
console.log('onnx-backend.ts: `import ort from onnxruntime-web` (alias-intercepted, ambient removed)');

const bench = 'src/onnx/onnx-benchmark.ts';
let bn = fs.readFileSync(bench, 'utf8');
bn = bn.replace(/^import ort from 'onnxruntime-web';.*$/gm, '');
bn = bn.replace(/^import ort from 'onnxruntime-web\/dist\/ort\.wasm\.min\.js';.*$/gm, '');
bn = bn.replace(/declare const ort: \{[\s\S]*?\};/g, '');
if (!/^import ort from 'onnxruntime-web';/.test(bn)) bn = "import ort from 'onnxruntime-web'; // alias -> dist/ort.wasm.min.js (browser bundle)\n" + bn;
fs.writeFileSync(bench, bn);
console.log('onnx-benchmark.ts: `import ort from onnxruntime-web`');

// webpack.config.js: alias must map the package root ('onnxruntime-web') to the exact FILE that
// exports the CJS namespace and sets global.ort — the same file ProvidePlugin already emits.
const wp = 'webpack.config.js';
let w = fs.readFileSync(wp, 'utf8');
const aliasRe = /['"]onnxruntime-web['"]\s*:\s*path\.join\(__dirname,\s*'[^']*'\s*\)/g;
if (!aliasRe.test(w)) {
  // insert alias mapping for the package root
  w = w.replace(/resolve:\s*\{[\s\S]*?alias:\s*\{/, `resolve: {\n      alias: {\n        'onnxruntime-web': path.join(__dirname, 'node_modules/onnxruntime-web/dist/ort.wasm.min.js'),`);
} else {
  w = w.replace(aliasRe, "'onnxruntime-web': path.join(__dirname, 'node_modules/onnxruntime-web/dist/ort.wasm.min.js')");
}
// ProvidePlugin fallback: any bare `ort` turns into require of the same CJS file
w = w.replace(/new webpack\.ProvidePlugin\(\{[\s\S]*?\}\),?/g, '');
w = w.replace(/plugins:\s*\[/, "plugins: [\n      new webpack.ProvidePlugin({ ort: 'onnxruntime-web' }),");
// copy the exact wasm/CJS runtime fileswebpack emits under their real names
const copyBlockRe = /patterns:\s*\[[\s\S]*?\],/;
const copyBlock = `patterns: [
          { from: '*.png', context: 'public/icons', to: 'icons' },
          { from: 'public/_locales', to: '_locales' },
          { from: 'rules.json' },
          { from: 'LICENSE' },
          { from: 'licenses', to: 'licenses' },
          { from: 'THIRD_PARTY_NOTICES.md' },
          { from: 'models', to: 'models' },
          { from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.js', to: 'ort.wasm.min.js' },
          { from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', to: 'ort-wasm-simd-threaded.wasm' },
          { from: 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm', to: 'ort-wasm-simd-threaded.jsep.wasm' },
          { from: 'node_modules/onnxruntime-web/dist/ort.wasm.js', to: 'ort.wasm.js' },
          { from: 'node_modules/onnxruntime-web/dist/ort.wasm.min.js', to: 'ort.wasm.min.js' },
        ],`;
w = w.replace(copyBlockRe, copyBlock);
fs.writeFileSync(wp, w);
console.log('webpack.config.js: package-root alias -> dist/ort.wasm.min.js + ProvidePlugin(ort: onnxruntime-web) + copy ort.wasm.min.js');

console.log('ORT interception wired the right way (root-package import + file-level alias + ProvidePlugin fallback)');