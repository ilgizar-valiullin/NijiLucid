const fs = require('fs');

// Normalize the import string to the real file name `ort.wasm.min.js` everywhere.
const files = ['src/onnx/onnx-backend.ts', 'src/onnx/onnx-benchmark.ts', 'webpack.config.js'];
for (const f of files) {
  let c = fs.readFileSync(f, 'utf8');
  const before = c;
  // fix the typo'd module specifier to the real artifact name
  c = c.replace(/onnxruntime-web\/dist\/ort\.wasm\.min\.js/g, 'onnxruntime-web/dist/ort.wasm.min.js');
  // webpack alias must also point at the real file
  c = c.replace(/node_modules\/onnxruntime-web\/dist\/ort\.wasm\.min\.js/g, 'node_modules/onnxruntime-web/dist/ort.wasm.min.js');
  if (c !== before) fs.writeFileSync(f, c);
}
console.log('module specifier normalized to ort.wasm.min.js in', files.length, 'files');

// onnx-backend.ts: `runtime` is inferred inside the loader's closure but TS can't see it
// in the branch because the guard is `if (runtime && runtime.env...)`; bind an explicit const.
(() => {
  const p = 'src/onnx/onnx-backend.ts';
  let c = fs.readFileSync(p, 'utf8');
  // explicit `const runtimeOrt = ...` hoisted before use, and replace every residual
  // bare `ort.` inside the loader body with `runtimeOrt.`
  c = c.replace(
    /const runtime = \(typeof ort !== 'undefined' && ort\) \|\| \(typeof window !== 'undefined' && \(window as any\)\.ort\) \|\| \(globalThis as any\)\.ort;\n  if \(runtime && runtime\.env && runtime\.env\.wasm\) \{/,
    `const runtimeOrt = (typeof ort !== 'undefined' && ort) || (typeof window !== 'undefined' && (window as any).ort) || (globalThis as any).ort;
  const runtime = runtimeOrt;
  if (runtime && runtime.env && runtime.env.wasm) {`
  );
  c = c.replace(/const session = await runtime\.InferenceSession\.create\(modelPath, \{/g, 'const session = await runtimeOrt.InferenceSession.create(modelPath, {');
  c = c.replace(/new runtime\.Tensor\('float32', nchw, \[1, 3, sourceHeight, sourceWidth\]\);/g, "new runtimeOrt.Tensor('float32', nchw, [1, 3, sourceHeight, sourceWidth]);");
  c = c.replace(/new runtime\.Tensor\('float32', inputNchw, \[1, 3, resolution\.height, resolution\.width\]\);/g, "new runtimeOrt.Tensor('float32', inputNchw, [1, 3, resolution.height, resolution.width]);");
  fs.writeFileSync(p, c);
  console.log('onnx-backend.ts: runtimeOrt hoisted + uses rebound');
})();

console.log('done');