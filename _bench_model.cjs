#!/usr/bin/env node
// Benchmark the SPAN x2 FP32 ONNX model the same way the extension's onnx-backend does:
//   - create InferenceSession with wasm provider + graphOptimizationLevel all, numThreads 1
//   - warmup 2 runs, then timed runs (8) at the 4 tier resolutions the extension uses:
//       performance 640x360, balanced 1280x720, quality 1920x1080, ultra 2560x1440
//   - input is NCHW float32 [0..1] tensor with random data (same shape/layout the renderer feeds)
// Report avg + max ms per tier, effective FPS (1000/avg), and the 41.67ms/24fps budget.

const ort = require('onnxruntime-web');

const MODEL = 'models/spanx2_fp32.onnx';
const WARMUP = 2;
const TIMED = 8;
const TIERS = {
  performance: [640, 360],
  balanced: [1280, 720],
  quality: [1920, 1080],
  ultra: [2560, 1440],
};

function makeTensor(w, h) {
  const n = 1 * 3 * h * w;
  const data = new Float32Array(n);
  // fill with PRNG values so the graph isn't a no-op fast-path on zeros
  let s = 12345;
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    data[i] = s / 0x7fffffff; // [0..1]
  }
  return new ort.Tensor('float32', data, [1, 3, h, w]);
}

async function measure(session, tensor) {
  const run = async () => {
    const t0 = performance.now();
    await session.run({ image: tensor });
    return performance.now() - t0;
  };
  for (let i = 0; i < WARMUP; i++) await run();
  const samples = [];
  for (let i = 0; i < TIMED; i++) samples.push(await run());
  samples.sort((a, b) => a - b);
  const stable = samples.slice(2);
  const avg = stable.reduce((a, b) => a + b, 0) / stable.length;
  const max = Math.max(...stable);
  return { avg, max, samples: stable };
}

(async () => {
  console.log('loading session', MODEL, '... (first load includes wasm compile; measuring separately)');
  const tLoad0 = performance.now();
  const session = await ort.InferenceSession.create(MODEL, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });
  const loadMs = performance.now() - tLoad0;
  console.log('session created in', Math.round(loadMs), 'ms');
  console.log('input names:', session.inputNames, '| output names:', session.outputNames);

  const budget = 1000 / 24;
  let rows = [];
  for (const [tier, [w, h]] of Object.entries(TIERS)) {
    const tensor = makeTensor(w, h);
    const { avg, max, samples } = await measure(session, tensor);
    rows.push({ tier, w, h, avg, max, fps: 1000 / avg, pass: avg <= budget });
    // yield thread between tiers so Node doesn't block (same as renderer's setTimeout(0))
    await new Promise((r) => setTimeout(r, 0));
  }

  console.log('\ntier            res        avg ms   max ms   fps    vs 24fps budget');
  for (const r of rows) {
    console.log(
      String(r.tier).padEnd(12),
      `${r.w}x${r.h}`.padEnd(10),
      String(Math.round(r.avg)).padEnd(7),
      String(Math.round(r.max)).padEnd(7),
      `${r.fps.toFixed(1)}`.padEnd(6),
      r.pass ? 'OK' : 'OVER BUDGET',
    );
  }
  console.log('\nbudget per frame at 24fps =', Math.round(budget * 100) / 100, 'ms');
  process.exit(0);
})().catch((e) => {
  console.error('benchmark failed:', e && e.message);
  process.exit(2);
});