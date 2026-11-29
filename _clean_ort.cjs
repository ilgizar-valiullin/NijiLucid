const fs = require('fs');

// Clean up onnx-backend.ts: keep exactly ONE import, remove the broken ambient block.
(() => {
  const p = 'src/onnx/onnx-backend.ts';
  let c = fs.readFileSync(p, 'utf8');

  // 1) drop every existing import line for ort (both spellings) + the whole ambient `ort` block body
  const lines = c.split('\n');
  const out = [];
  let inOrtAmbient = false;
  for (const line of lines) {
    if (/^import ort from 'onnxruntime-web';/.test(line)) continue;   // drop first spelling
    if (/^import ort from 'onnxruntime-web\/dist\/ort\.wasm\.min\.js';/.test(line)) continue; // drop second spelling
    if (/^\/\/ onnxruntime-web re-exports/.test(line)) continue;
    if (/^declare const ort: \{/.test(line.trim())) { inOrtAmbient = true; continue; }
    if (inOrtAmbient) {
      // skip until the closing `};` of the ambient object literal
      if (/^\s*\};/.test(line)) { inOrtAmbient = false; continue; }
      continue;
    }
    if (/^declare global \{ var ort: any; \}/.test(line.trim())) continue;
    out.push(line);
  }
  c = out.join('\n');

  // 2) insert the single canonical import after the benchmark import block
  const canonical = "import ort from 'onnxruntime-web'; // wasm/CPU bundle (webpack alias -> dist/ort.wasm.min.js); also sets globalThis.ort";
  if (!/^import ort from 'onnxruntime-web';/.test(c)) {
    c = c.replace(
      /import \{ measureInference, onnxBenchmarkProfiles \} from '\.\/onnx-benchmark';/,
      "import { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';\n" + canonical
    );
  }

  // 3) ensure the loader doesn't reference a now-undefined `runtime` variable: rewrite guard to plain ort
  c = c.replace(/if \(ort && ort\.env && ort\.env\.wasm\) \{/g, 'if (ort && ort.env && ort.env.wasm) {');
  c = c.replace(/const session = await ort\.InferenceSession\.create\(modelPath, \{/g, 'const session = await ort.InferenceSession.create(modelPath, {');
  c = c.replace(/new ort\.Tensor\('float32', nchw, \[1, 3, sourceHeight, sourceWidth\]\);/g, "new ort.Tensor('float32', nchw, [1, 3, sourceHeight, sourceWidth]);");
  c = c.replace(/new ort\.Tensor\('float32', inputNchw, \[1, 3, resolution\.height, resolution\.width\]\);/g, "new ort.Tensor('float32', inputNchw, [1, 3, resolution.height, resolution.width]);");

  fs.writeFileSync(p, c);
  console.log('onnx-backend.ts cleaned (single import, ambient ort block removed, loader uses imported ort)');
})();

// same cleanup for onnx-benchmark.ts (only the import; no ambient body to strip)
(() => {
  const p = 'src/onnx/onnx-benchmark.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(/^import ort from 'onnxruntime-web';/m, '');
  c = c.replace(/^import ort from 'onnxruntime-web\/dist\/ort\.wasm\.min\.js';/m, '');
  c = "import ort from 'onnxruntime-web';\n" + c;
  fs.writeFileSync(p, c);
  console.log('onnx-benchmark.ts: single import ort from onnxruntime-web');
})();

console.log('ort import cleanup done');