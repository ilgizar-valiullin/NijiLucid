const fs = require('fs');

// Remove the benchmark from the extension RUNTIME without touching the wiring files (the body-surgery
// kept corrupting brace balance). Single choke point: src/core/gpu-benchmark.ts runGPUBenchmark
// export — replace its body with an immediate no-op that returns the same shape, so every invoker
// (onboarding run, options button) still compiles unchanged, but the benchmark performs NO work,
// NO tier loop, NO storage write of a real result, NO progress dispatch. The file stays as the disk
// fixture; the type BenchmarkResult/Progress and the store contract remain (harmless, tsc-clean).

const f = 'src/core/gpu-benchmark.ts';
let c = fs.readFileSync(f, 'utf8');

// Locate the runGPUBenchmark function body start and replace the whole function (from its signature
// line to the next top-level `export` or EOF) with a body that returns the default 'balanced' profile
// instantly. Find the exact signature anchor.
const sig = /export async function runGPUBenchmark\([\s\S]*?\{/;
const sigMatch = sig.exec(c);
if (!sigMatch) { console.error('runGPUBenchmark signature not found — aborting benchmark neutralization'); process.exit(1); }
const start = sigMatch.index;
const bodyOpen = sigMatch.index + sigMatch[0].length - 1; // position of '{'

// find matching close brace (the function's own end) by depth from bodyOpen
let depth = 0, end = bodyOpen;
for (let i = bodyOpen; i < c.length; i++) {
  const ch = c[i];
  if (ch === '{') depth++;
  else if (ch === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
// next top-level export after end (don't eat siblings)
const nextExport = c.indexOf('\nexport ', end);
const cutTo = nextExport >= 0 ? nextExport : c.length;

const replacement = `export async function runGPUBenchmark(
  _onProgress?: (progress: GPUBenchmarkProgress) => void,
): Promise<GPUBenchmarkResult> {
  // Benchmark removed from the extension runtime surface. The measurement loop, dispatch and real
  // storage write are gone; callers (onboarding/options button) keep their contract and compile
  // unchanged, but no benchmark work runs. Fixture src/core/gpu-benchmark.ts stays on disk.
  const tier: PerformanceTier = 'balanced';
  return {
    tier,
    scores: { performance: 0, balanced: 0, quality: 0, ultra: 0 },
    maxScores: { performance: 0, balanced: 0, quality: 0, ultra: 0 },
    timestamp: Date.now(),
    adapterInfo: 'benchmark-removed',
  };
}
`;

const out = c.slice(0, start) + replacement + c.slice(cutTo);
fs.writeFileSync(f, out);
console.log('gpu-benchmark.ts runGPUBenchmark body -> instant no-op (same return shape); all wiring untouched, tsc unchanged');

// sanity: no Measurement loop remains in the function and file still declares the correct exports
const rest = fs.readFileSync(f, 'utf8');
console.log('runBenchmark body no longer contains tier loop:', !rest.includes('for (const tier of') && !/await runOnnxBenchmarkItem/.test(rest));
console.log('export names intact (measureInference/summarize/buildProfile/buildItem still present):', ['measureInference', 'summarizeBenchmarkTimings', 'buildBenchmarkProfile', 'buildBenchmarkItem'].every((n) => rest.includes('export async function ' + n) || rest.includes('export function ' + n)));