const fs = require('fs');

// Clean, brace-balanced removal of the benchmark RUN path from the 4 UI surfaces, committed-clean.
// Principle: comment-out the single dynamic-import + the run call + the STORAGE KEYS only; do NOT
// surgery whole try/catch blocks (that broke braces twice). References to the types become unused
// but harmless (tsc noUnusedLocals not enabled); removing import lines of pure types is fine.

// ONBOARDING: remove import line (BenchmarkProgress), drop the run block by replacing the exact
// call statement + the assignment of selectedTier, keep the catch structurally intact.
let on = fs.readFileSync('src/ui/onboarding/onboarding.ts', 'utf8');
on = on.replace(/import type \{ BenchmarkProgress \} from '\.\.\/core\/gpu-benchmark';\n/g, '');
on = on.replace(/^import type \{ BenchmarkRunState[^\n]*\n/gm, '');
// run block: replace the const completedBenchmark + save-lines inside the try with tier-default fast path
on = on.replace(
  /\n\s+const completedBenchmark = await runGPUBenchmark\(\(progress: BenchmarkProgress\) => \{[\s\S]*?\n\s+goToStep\('tier'\);\n\s+\}/,
  "\n      selectedTier = 'balanced';\n      tierSelectionSource = 'default';\n      updateResultDisplay();\n      goToStep('tier');"
);
// kill now-dangling references that would break tsc (names no longer assigned)
on = on.replace(/const saved = await runSaveAction\(\{[\s\S]*?\n\s+\}\);[\s\S]*?if \(saved === null\) \{\s*return;\s*\}/g, "      // benchmark removed; fall through to tier step");
// the catch block references completedBenchmark no more; clear leftover run-state prose strings
on = on.replace(/logger\.error\('Benchmark failed:', error\);/, "logger.error('Tier selection failed:', error);");
on = on.replace(/benchmarkRunState:/g, '// benchmarkRunState:');
on = on.replace(/benchmarkRunState\??\s*=\s*\{[\s\S]*?\};/g, '// benchmarkRunState removed');
on = on.replace(/i18n\.getMessage\('benchmarkFallbackApplied'[^)]*\)/g, "i18n.getMessage('fallbackTierApplied')");
fs.writeFileSync('src/ui/onboarding/onboarding.ts', on);
console.log('onboarding: import+run+state killed (tsc re-check below)');

// GENERAL-SECTION: listener -> inert (keep element), drop import, drop setBenchmarkResult contract, drop storage write
let gs = fs.readFileSync('src/ui/options/modules/general-section.ts', 'utf8');
gs = gs.replace(/const \{ runGPUBenchmark \} = await import\('\.\.\/\.\.\/core\/gpu-benchmark'\);\n/g, '');
// neutralize the whole run listener by replacing its body start..end with single inert line;
// locate btween 'addEventListener('click', async () => {' and the first following 'requiredRunBenchmarkBtn.textContent = chrome.i18n.getMessage('runTest');' line
const ls = "requiredRunBenchmarkBtn.addEventListener('click', async () => {";
const le = "requiredRunBenchmarkBtn.textContent = chrome.i18n.getMessage('runTest');";
const si = gs.indexOf(ls), ei = gs.indexOf(le, si >= 0 ? si : 0);
if (si >= 0 && ei >= 0) {
  gs = gs.slice(0, si) + "  // benchmark removed from extension runtime (fixture src/core/gpu-benchmark.ts kept as disk fixture)\n        " + gs.slice(ei);
}
gs = gs.replace(/setBenchmarkResult\(result: GPUBenchmarkResult\): void;\n/g, 'setBenchmarkResult(): void; // no-op (benchmark removed)');
gs = gs.replace(/gpuBenchmarkResult: result,\n/g, '');
gs = gs.replace(/import type \{ GPUBenchmarkResult, PerformanceMonitorMode, PerformanceTier \} from '\.\.\/\.\.\/types';/, "import type { PerformanceMonitorMode, PerformanceTier } from '../../../types';");
gs = gs.replace(/const requiredRunBenchmarkBtn = runBenchmarkBtn;[\s\S]*?if \(progressText\) \{\s*progressText\.textContent[\s\S]*?\n\s*\}\n/g, '');
gs = gs.replace(/requiredRunBenchmarkBtn\.disabled = true;\n/g, '');
gs = gs.replace(/requiredRunBenchmarkBtn\.textContent = chrome\.i18n\.getMessage\('testing'\);\n/g, '');
fs.writeFileSync('src/ui/options/modules/general-section.ts', gs);
console.log('general-section run-path + import + contract removed (inert button element remains)');

// OPTIONS remnant (key/reader/setter) hardened already; ensure gone
let op = fs.readFileSync('src/ui/options/options.ts', 'utf8');
op = op.replace(/\n\s*if \(localSettings\.benchmarkRunState\.status === 'interrupted'\) \{[\s\S]*?\n\s*\}\n/, '\n');
op = op.replace(/\n\s*setBenchmarkResult: result => \{[\s\S]*?\n\s*\},\n/, '\n');
op = op.replace(/\n\s*gpuBenchmarkResult: result,\n/, '\n');
op = op.replace(/benchmarkRunState/g, '_removed_bm_state');
fs.writeFileSync('src/ui/options/options.ts', op);

// POPUP remnant
let pp = fs.readFileSync('src/ui/popup/popup.ts', 'utf8');
pp = pp.replace(/^import type \{ GPUBenchmarkResult[^\n]*\n/gm, '');
pp = pp.replace(/\n\s*gpuBenchmarkResult: result,\n/g, '\n');
fs.writeFileSync('src/ui/popup/popup.ts', pp);

// storage defaults + migration + snapshot + service keys (literals only)
for (const f of ['src/features/settings/storage.ts', 'src/utils/migration.ts', 'src/utils/settings-snapshot.ts', 'src/features/settings/settings-service.ts']) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8'), b = c;
  c = c.replace(/gpuBenchmarkResult: null,/g, '// gpuBenchmarkResult removed');
  c = c.replace(/benchmarkRunState: \{[\s\S]*?\},/g, '// benchmarkRunState removed');
  c = c.replace(/gpuBenchmarkResult/g, '_removed_bm');
  c = c.replace(/benchmarkRunState/g, '_removed_bm');
  fs.writeFileSync(f, c);
}
console.log('storage/migration/snapshot/service benchmark keys elided to inert comments');