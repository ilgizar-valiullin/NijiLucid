const fs = require('fs');
const path = require('path');

// map where "modes" (enhancement modes/recommended-presets/mode matrices/performance tiers) and
// "benchmark" (gpu-benchmark/onboarding benchmark/options benchmark/perf monitor) live in src.
const hits = { bench: [], modes: [] };
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    if (/node_modules/.test(p)) continue;
    const rel = p.replace(/^src\//, '');
    const c = fs.readFileSync(p, 'utf8');
    const isBench = /gpu-benchmark|benchmark|BenchmarkProfile|gpuBenchmark|performance-monitor|onnxBenchmark|buildOnnxBenchmarkItem/.test(c);
    const isModes = /recommended-preset|recommendedPreset|EnhancementMode|enhancementMode|ModeId|modeId|performanceTier|performance-monitor/.test(c);
    if (isBench) hits.bench.push(rel);
    if (isModes) hits.modes.push(rel);
  }
}
walk('src');
console.log('BENCHMARK-touching files (' + hits.bench.length + '):');
hits.bench.forEach((f) => console.log('  ' + f));
console.log('\nMODE-touching files (' + hits.modes.length + '):');
hits.modes.forEach((f) => console.log('  ' + f));

// also find the shader backends' catalog/index entries (anime4k/artcnn/acnet/cunny/core) to drop
console.log('\nshader backend descriptors still enumerated:');
for (const d of ['src/engines/anime4k', 'src/engines/artcnn', 'src/engines/acnet', 'src/engines/cunny', 'src/engines/core']) {
  const files = fs.existsSync(d) ? fs.readdirSync(d).filter((f) => /catalog|backend|registry/.test(f)) : [];
  console.log('  ' + d + ': ' + files.join(', '));
}