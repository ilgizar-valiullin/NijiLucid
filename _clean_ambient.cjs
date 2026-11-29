const fs = require('fs');
const p = 'src/onnx/onnx-backend.ts';
let c = fs.readFileSync(p, 'utf8');

// strip the ORPHANED ambient object body (lines 42-46 block `  InferenceSession: {...};\n  Tensor: ...;\n};`)
// that was left behind after the `declare const ort: {` head got removed.
c = c.replace(/\n\s*InferenceSession: \{\n\s*create\(path: string, options\?: Record<string, unknown>\): Promise<any>;\n\s*\};\n\s*Tensor: new \(type: string, data: Float32Array, dims: number\[\]\) => any;\n\}\;[\s\S]*?\n\n/g, '\n');

// also drop any leftover `declare global { var ort: any; }` line
c = c.replace(/^\s*declare global \{ var ort: any; \}\s*$/gm, '');

// ensure ONE canonical import only
c = c.replace(/^import ort from 'onnxruntime-web';.*$/gm, '');
c = c.replace(/^import ort from 'onnxruntime-web\/dist\/ort\.wasm\.min\.js';.*$/gm, '');
const canonicalImport = "import ort from 'onnxruntime-web'; // wasm/CPU bundle (webpack alias -> dist/ort.wasm.min.js); also sets globalThis.ort";
// re-insert after the benchmark import line
if (!/^import ort from 'onnxruntime-web';/.test(c)) {
  c = c.replace(
    /import \{ measureInference, onnxBenchmarkProfiles \} from '\.\/onnx-benchmark';\n/,
    "import { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';\n" + canonicalImport + "\n"
  );
}

fs.writeFileSync(p, c);
console.log('onnx-backend.ts: stray ambient body removed, single import restored');