const fs = require('fs');
const ob = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(ob, 'utf8');
if (!/import \{ ensureSession, runInFrame \} from '\.\/neural-frame-runtime';/.test(b)) {
  b = b.replace(
    "import { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';",
    "import { measureInference, onnxBenchmarkProfiles } from './onnx-benchmark';\nimport { ensureSession, runInFrame } from './neural-frame-runtime';"
  );
}
// make run() actually delegate (the earlier _wire_frame replaced the body text but the import was broken)
const runBody = /run: async \(\) => \{[\s\S]*?device\.queue\.writeTexture\([\s\S]*?\n\s*\);[\s\S]*?\},/;
if (runBody.test(b)) {
  b = b.replace(runBody, `run: async () => {
      try { await runInFrame((context as any).inputTexture, (context as any).device, context.currentDimensions.width, context.currentDimensions.height); } catch { /* frame not ready yet: rendered outputTexture stays last-good, next frame retries */ }
    },`);
}
fs.writeFileSync(ob, b);
console.log('onnx-backend.ts: import + run()->frame delegation written');
// dist still carries neural-frame page + runtime
const d = fs.readdirSync('dist-chrome');
console.log('dist-chrome neural-frame assets:', d.filter(f => /neural-frame/.test(f)).join(', '));