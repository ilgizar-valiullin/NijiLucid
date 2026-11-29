const fs = require('fs');

// onnx-backend.ts: replace the ambient `declare const ort: {...}` with a real CJS
// require of the BROWSER wasm bundle (the alias in webpack.config.js now points to
// ort.wasm.min.js which assigns `ort` on globalThis AND returns the namespace).
(() => {
  const p = 'src/onnx/onnx-backend.ts';
  let c = fs.readFileSync(p, 'utf8');

  // strip the ambient `declare const ort: {...}` block and the ort namespace decl
  c = c.replace(/\/\/ onnxruntime-web re-exports[^\n]*\n[\s\S]*?declare const ort: \{[\s\S]*?\};\n/g, '');
  // insert a real import of the wasm bundle right after the BenchmarkItem/measureInference imports
  c = c.replace(
    "import type { BenchmarkItem } from './onnx-benchmark';\nimport { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';",
    "import type { BenchmarkItem } from './onnx-benchmark';\nimport { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';\nimport ort from 'onnxruntime-web/dist/ort.wasm.min.js'; // browser wasm bundle (webpack alias -> node_modules/onnxruntime-web/dist/ort.wasm.min.js); assigns `ort` on globalThis"
  );
  fs.writeFileSync(p, c);
  console.log('onnx-backend.ts: added real import of onnxruntime-web wasm bundle');
})();

// onnx-benchmark.ts: same treatment for its own ambient `ort` use (it only types it;
// the runtime instance comes from the backend's import, but make the import shared).
(() => {
  const p = 'src/onnx/onnx-benchmark.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(/declare const ort: \{[\s\S]*?\};\n/g, '');
  if (!/import ort from 'onnxruntime-web\/dist\/ort\.wasm\.min\.js';/.test(c)) {
    c = c.replace(
      "import { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';",
      "import { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';"
    );
    c = "import ort from 'onnxruntime-web/dist/ort.wasm.min.js';\n" + c;
  }
  fs.writeFileSync(p, c);
  console.log('onnx-benchmark.ts: ort runtime imported (shared)');
})();

// ensure the ambient `ort` typedef isn't the only source: also add a runtime fallback
// reference in the loader that works even if webpack tree-shakes the default import.
// (ort is attached to window/globalThis by the ESM evaluate of the wasm bundle.)
(() => {
  const p = 'src/onnx/onnx-backend.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(
    /export const onnxSpanX2Loader = async \(\): Promise<OnnxEffectPayload> => \{/,
    `declare global { var ort: any; }

export const onnxSpanX2Loader = async (): Promise<OnnxEffectPayload> => {`
  );
  c = c.replace(
    /if \(ort\.env && ort\.wasm\) \{/,
    `const runtime = (typeof ort !== 'undefined' && ort) || (typeof window !== 'undefined' && (window as any).ort) || (globalThis as any).ort;
  if (runtime && runtime.env && runtime.env.wasm) {`
  );
  c = c.replace(
    /const modelPath =/,
    `const modelPath =`
  );
  c = c.replace(
    /const session = await ort\.InferenceSession\.create\(modelPath, \{/,
    `const session = await runtime.InferenceSession.create(modelPath, {`
  );
  c = c.replace(
    /new ort\.Tensor\('float32', nchw, \[1, 3, sourceHeight, sourceWidth\]\);/,
    `new runtime.Tensor('float32', nchw, [1, 3, sourceHeight, sourceWidth]);`
  );
  c = c.replace(
    /new ort\.Tensor\('float32', inputNchw, \[1, 3, resolution\.height, resolution\.width\]\);/,
    `new runtime.Tensor('float32', inputNchw, [1, 3, resolution.height, resolution.width]);`
  );
  fs.writeFileSync(p, c);
  console.log('onnx-backend loader: ort resolve via globalThis/window fallback');
})();

console.log('ort runtime wiring (real import + globalThis fallback) done');