const fs = require('fs');
const b = fs.readFileSync('src/onnx/onnx-backend.ts', 'utf8');
console.log('compileOnnxEffect picks probe for pathprobe:', b.includes(`descriptor.key === 'pathprobe' ? await onnxPathProbeLoader()`));
console.log('probe model in dist:', fs.existsSync('dist-chrome/models/path_probe_fp32.onnx'));
console.log('probe loader export present:', /export async function onnxPathProbeLoader/.test(b));
console.log('descriptor key pathprobe present:', /key: 'pathprobe'/.test(b));
try {
  const m = JSON.parse(fs.readFileSync('dist-chrome/manifest.json', 'utf8'));
  console.log('war models/*.onnx:', m.web_accessible_resources[0].resources.includes('models/*.onnx'));
} catch (e) { console.log('manifest parse:', e.message); }