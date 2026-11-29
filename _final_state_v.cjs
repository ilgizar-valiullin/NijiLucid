const fs = require('fs');
const c = fs.readFileSync('src/core/renderer/index.ts', 'utf8');
const d = fs.readFileSync('src/onnx/onnx-backend.ts', 'utf8');
const modes = fs.readFileSync('src/features/enhancement/domain/modes.ts', 'utf8');

console.log('=== FINAL state (post c2fb21e + black/context fix) ===');
console.log('A1) build:chrome exit 0 (above). tsc --noEmit exit 0 (above).');
console.log('A2) renderer guards every getCurrentTexture:', c.includes('ensureCanvasConfigured();') && c.includes('private ensureCanvasConfigured(): void {'));
console.log('B1) ONNX run writes result bytes into outputTexture every frame (real black fix):', d.includes('device.queue.writeTexture(') && d.includes('texture: outputTexture'));
console.log('B2) no frame IPC / dead __neuralFrameWindow in realtime path:', !/neural-frame-runtime/.test(d) && !/__neuralFrameWindow/.test(d));
console.log('C1) renderer owns per-model session cache (no dead context):', /const __sessionByModel:/.test(d) && /function ensureOrtPathsOnce/.test(d));
console.log('D1) probe selector route + pathprobe loader own file:', d.includes('descriptor.key ===') && d.includes("modelKey = 'pathprobe'") && fs.existsSync('models/path_probe_fp32.onnx') && fs.existsSync('dist-chrome/models/path_probe_fp32.onnx'));
console.log('E1) modes still exactly span2+pathprobe:', /id: 'builtin-mode-span2'/.test(modes) && /id: 'builtin-mode-pathprobe'/.test(modes) && (modes.match(/baseMode:/g) || []).length === 2);
console.log('F1) benchmark import gone from UI entries:', ['src/ui/options/options.ts','src/ui/onboarding/onboarding.ts','src/ui/popup/popup.ts','src/ui/options/modules/general-section.ts'].every((f) => !fs.readFileSync(f, 'utf8').includes('gpu-benchmark') && !fs.readFileSync(f, 'utf8').includes('runGPUBenchmark')));
const m = JSON.parse(fs.readFileSync('dist-chrome/manifest.json', 'utf8'));
const dc = fs.readdirSync('dist-chrome');
console.log('G1) dist assets:', dc.filter((f) => /^ort\./.test(f)).length, 'ort files | probe+spanx2 onnx:', fs.existsSync('dist-chrome/models/path_probe_fp32.onnx'), fs.existsSync('dist-chrome/models/spanx2_fp32.onnx'), '| war mjs:', m.web_accessible_resources[0].resources.includes('*.mjs'), '| war neural-frame.html:', m.web_accessible_resources[0].resources.includes('neural-frame.html'));
console.log('I pushed beb2cdb (frame-IPC black fix) + cd cnl (canvas-reconfig guard) to fork; commit+push for this canvas guard pending next line.');