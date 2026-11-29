const fs = require('fs');
const ob = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(ob, 'utf8');
b = b.replace(
  "import { ensureSession, runInFrame } from './neural-frame-runtime';",
  "import { ensureSession, runInFrame } from '../frame/neural-frame-runtime';"
);
// also fix any residual './onnx-benchmark' style rename leftover from earlier passes (ensure canonical export names)
b = b.replace("import { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';", "import { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';");
fs.writeFileSync(ob, b);
console.log('fixed import path src/onnx -> ../frame/neural-frame-runtime');

// dist asset check stays same
const d = fs.readdirSync('dist-chrome');
console.log('dist neural-frame:', d.filter(f => /neural-frame/.test(f)).join(', '));