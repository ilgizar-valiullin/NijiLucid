const fs = require('fs');

// onnx-backend.ts: replace the real import (no .d.ts for 'onnxruntime-web' => TS7016) with an ambient
// declaration; webpack ProvidePlugin aliases 'onnxruntime-web' to dist/ort.wasm.min.js and evaluates
// it (CJS) -> sets globalThis.ort. The ambient declaration gives TS the shape so the bundle compiles.
const p = 'src/onnx/onnx-backend.ts';
let c = fs.readFileSync(p, 'utf8');

// drop the real import line (both spellings) — the ambient decl below provides `ort`
c = c.replace(/^import ort from 'onnxruntime-web';.*$/gm, '');
c = c.replace(/^import ort from 'onnxruntime-web\/dist\/ort\.wasm\.min\.js';.*$/gm, '');
c = c.replace(/^import ort from 'onnxruntime-web\/dist\/ort\.wasm\.bundle\.min\.js';.*$/gm, '');

// ensure ambient `ort` declaration exists once, after imports
const ambient = `// ---------------------------------------------------------------------------
// onnxruntime-web ships via webpack alias -> dist/ort.wasm.min.js (CJS bundle). It
// assigns the runtime namespace onto globalThis when evaluated, so no ES import
// binding is used; declare the ambient shape for the compiler.
declare const ort: {
  env: { wasm?: { wasmPaths?: string } };
  InferenceSession: {
    create(path: string, options?: Record<string, unknown>): Promise<any>;
  };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => any;
};
`;
if (!/declare const ort: \{[\s\S]*?InferenceSession: \{[\s\S]*?create\(path: string/.test(c)) {
  // insert right before the first `export const onnxBackendId`
  c = c.replace(/export const onnxBackendId = 'onnx';/, ambient + "\nexport const onnxBackendId = 'onnx';");
}
fs.writeFileSync(p, c);
console.log('onnx-backend.ts: ambient ort declaration restored, real import removed');

// onnx-benchmark.ts: same (it only references `ort` inside buildOnnxBenchmarkItem via new ort.Tensor
// inside the module — but the actual `ort.Tensor` usage there is param-only; still declare ambient)
const bp = 'src/onnx/onnx-benchmark.ts';
let b = fs.readFileSync(bp, 'utf8');
b = b.replace(/^import ort from 'onnxruntime-web';.*$/gm, '');
b = b.replace(/^import ort from 'onnxruntime-web\/dist\/ort\.wasm\.min\.js';.*$/gm, '');
b = b.replace(/^import ort from 'onnxruntime-web\/dist\/ort\.wasm\.bundle\.min\.js';.*$/gm, '');
if (!/declare const ort: \{[\s\S]*?InferenceSession/.test(b)) {
  b = "// onnxruntime-web runtime (ambient; webpack ProvidePlugin injects dist/ort.wasm.min.js -> globalThis.ort)\ndeclare const ort: {\n  InferenceSession: { create(path: string, options?: Record<string, unknown>): Promise<any> };\n  Tensor: new (type: string, data: Float32Array, dims: number[]) => any;\n};\n" + b;
}
fs.writeFileSync(bp, b);
console.log('onnx-benchmark.ts: ambient ort decl, import removed');

// webpack.config.js: keep the ProvidePlugin so the CJS bundle's `ort` namespace is available.
const wp = 'webpack.config.js';
let w = fs.readFileSync(wp, 'utf8');
if (!/new webpack\.ProvidePlugin\(\{ ort:/.test(w)) {
  w = w.replace(/plugins:\s*\[/, "plugins: [\n      new webpack.ProvidePlugin({ ort: 'onnxruntime-web/dist/ort.wasm.min.js' }),");
}
// alias must point at the file that webpack actually emits (the CJS bundle => ort.js in dist)
w = w.replace(/'onnxruntime-web': path\.join\(__dirname, '[^']*'\)/g, "'onnxruntime-web': path.join(__dirname, 'node_modules/onnxruntime-web/dist/ort.wasm.min.js')");
fs.writeFileSync(wp, w);
console.log('webpack.config.js: ProvidePlugin(ort) + alias ort.wasm.min.js ensured');

// manifest.json: already exposes *.wasm + models/*.onnx; ensure ort.js too
const mf = 'manifest.json';
let m = fs.readFileSync(mf, 'utf8');
try {
  const j = JSON.parse(m);
  const res = (j.web_accessible_resources && j.web_accessible_resources[0] && j.web_accessible_resources[0].resources) || [];
  const needed = ['*.js', '*.wasm', 'models/*.onnx'];
  for (const n of needed) { if (!res.includes(n)) res.push(n); }
  j.web_accessible_resources[0].resources = res;
  fs.writeFileSync(mf, JSON.stringify(j, null, 2) + '\n');
  console.log('manifest.json resources:', res.join(', '));
} catch { console.log('manifest parse skipped'); }

console.log('ORT ambient-decl + ProvidePlugin pass done');