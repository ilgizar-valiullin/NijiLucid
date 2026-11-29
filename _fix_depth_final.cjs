const fs = require('fs');
const p = 'src/core/gpu-benchmark.ts';
let c = fs.readFileSync(p, 'utf8');
c = c.replace(/from '\.\.\/\.\.\/onnx\/onnx-backend';/, "from '../onnx/onnx-backend';");
fs.writeFileSync(p, c);
console.log('gpu-benchmark.ts import -> ../onnx/onnx-backend (correct, depth1)');