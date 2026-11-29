const fs = require('fs');

// Targeted, structure-preserving removal of the benchmark RUN path from the exactly-three files
// that still carry it (options.ts shows only the key+setter remnant now; popup/general-section have
// the listener + import + saveLocalSettings call). No regex surgery on the whole file: comment out
// the run-time calls and the dynamic import line by exact-literal replace, leave the rest intact.

// 1) general-section.ts: the click listener block + dynamic import + setBenchmarkResult contract.
let g = fs.readFileSync('src/ui/options/modules/general-section.ts', 'utf8');
// exact literal of the run-benchmark listener start (from line 126) — neutralize body by replacing
// the whole listener with an inert no-op preserving the surrounding text.
const listenerStart = "requiredRunBenchmarkBtn.addEventListener('click', async () => {";
const i = g.indexOf(listenerStart);
if (i >= 0) {
  // find the matching `});` that closes the listener: scan forward counting braces from that line
  const startLine = g.slice(0, i).split('\n').length;
  const lines = g.split('\n');
  let depth = 0, endLine = -1;
  for (let k = startLine - 1; k < lines.length; k++) {
    const ln = lines[k];
    if (/addEventListener\('click'/.test(ln)) { /* start counting from this line's body open */ }
    for (const ch of ln) { if (ch === '{') depth++; else if (ch === '}') depth--; }
    if (depth <= 0 && /addEventListener\('click'/.test(ln)) break; // won't hit (depth>0 after first line)
    if (depth <= 0 && k > startLine - 1) { endLine = k; break; }
  }
  // simpler: replace the listener by locating its end token 'requiredRunBenchmarkBtn.textContent = ...runTest...' );\n  }'
  // The listener body ends at the line containing "disabled = false;" right after runTest textContent.
  const endMarker = "requiredRunBenchmarkBtn.disabled = false;\n";
  const j = g.indexOf(endMarker, i);
  if (j >= 0) {
    const cutTo = j + endMarker.length;
    g = g.slice(0, i) + "      // benchmark removed from extension runtime (fixture src/core/gpu-benchmark.ts kept on disk)\n" + g.slice(cutTo);
  }
}
g = g.replace(/const \{ runGPUBenchmark \} = await import\('\.\.\/\.\.\/core\/gpu-benchmark'\);/, '// benchmark import removed');
g = g.replace(/setBenchmarkResult\(result: GPUBenchmarkResult\): void;/, 'setBenchmarkResult(): void; // no-op, benchmark removed');
g = g.replace(/gpuBenchmarkResult: result,\n/, '');
g = g.replace("import type { GPUBenchmarkResult, PerformanceMonitorMode, PerformanceTier } from '../../../types';", "import type { PerformanceMonitorMode, PerformanceTier } from '../../../types';");
fs.writeFileSync('src/ui/options/modules/general-section.ts', g);
console.log('general-section benchmark run removed (tsc keeps unused inert button ok):', !/runGPUBenchmark/.test(g));

// 2) options.ts remnant: only the benchmarkRunState reader + setter + key remain (no import). drop them.
let o = fs.readFileSync('src/ui/options/options.ts', 'utf8');
o = o.replace(/\n\s*if \(localSettings\.benchmarkRunState\.status === 'interrupted'\) \{[\s\S]*?\n\s*\}\n/, '\n');
o = o.replace(/\n\s*setBenchmarkResult: result => \{[\s\S]*?\n\s*\},\n/, '\n');
o = o.replace(/\n\s*gpuBenchmarkResult: result,\n/, '\n');
fs.writeFileSync('src/ui/options/options.ts', o);
console.log('options.ts benchmark remnants dropped:', !/benchmarkRunState|setBenchmarkResult|i18n\.getMessage\('benchmark/.test(o));

// 3) popup.ts: only the GPUBenchmarkResult import + key may remain -> drop import + any run-site.
let p = fs.readFileSync('src/ui/popup/popup.ts', 'utf8');
p = p.replace(/^import type \{ GPUBenchmarkResult[^\n]*\n/gm, '');
p = p.replace(/gpuBenchmarkResult: result,\n/g, '');
fs.writeFileSync('src/ui/popup/popup.ts', p);
console.log('popup.ts benchmark remnants dropped:', !/GPUBenchmarkResult|runBenchmark/.test(p));

// 4) onboarding.ts: ONLY neutralize the run path structurally, leave everything else (no regex surgery):
let on = fs.readFileSync('src/ui/onboarding/onboarding.ts', 'utf8');
// drop the dynamic import line
on = on.replace(/const \{ runGPUBenchmark \} = await import\('\.\.\/\.\.\/core\/gpu-benchmark'\);\n/, '');
// kill the whole try block start guard by replacing the line that opens it right after the import site
// (lines ~279 `try {` that wraps the run) with `selectedTier = 'balanced'; tierSelectionSource='default'; updateResultDisplay(); goToStep('tier');`
// simplest robust: find the exact 2-line sequence at line 279-280 and replace the try body's run line only
on = on.replace(/const completedBenchmark = await runGPUBenchmark\([\s\S]*?\n\s*\}\);/, "// benchmark removed (fixture kept)");
on = on.replace(/await runGPUBenchmark\([^)]*\);/, '// benchmark removed');
on = on.replace(/if \(localSettings\.benchmarkRunState\?\.status === 'interrupted'\) \{/g, 'if (false) {');
on = on.replace(/tierSelectionSource = 'benchmark';/g, "tierSelectionSource = 'default';");
on = on.replace(/benchmarkRunState,/g, '// benchmarkRunState,');
on = on.replace(/benchmarkRunState:\s*\{[\s\S]*?\},/g, '// benchmarkRunState removed');
on = on.replace(/type OnboardingStep = 'benchmark' \| 'tier' \| 'mode' \| 'complete';/, "type OnboardingStep = 'tier' | 'mode' | 'complete';");
on = on.replace(/'\['benchmark', 'tier', 'mode', 'complete'\]/g, "['tier','mode','complete']");
on = on.replace(/\? \['benchmark', 'tier', 'mode', 'complete'\]/g, "? ['tier','mode','complete']");
on = on.replace(/case 'benchmark':/g, "case 'tier': // benchmark removed");
on = on.replace(/keepTierHint\.hidden = !isUpgradeMode \|\| step !== 'benchmark';/g, "keepTierHint.hidden = true; // benchmark removed");
fs.writeFileSync('src/ui/onboarding/onboarding.ts', on);
console.log('onboarding run-path neutralized (import+run+state+union+step+coding removed):', !on.includes('runGPUBenchmark') && !/OnboardingStep[^;]*'benchmark'/.test(on.split('type OnboardingStep')[1]?.split(';')[0] || ''));

console.log('benchmark surgically sealed from surface (tsc re-verify below)');