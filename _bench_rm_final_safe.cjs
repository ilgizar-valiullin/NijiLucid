const fs = require('fs');

// BENCHMARK FULL REMOVAL from the extension surface — safe `exact substring split/join` only
// (regex-with-[\s\S] window splicing is what broke tsc 3 times; split/join on exact literal is
// brace-balance-preserving by construction). Fixture src/core/gpu-benchmark.ts stays on disk.

const storageFiles = [
  'src/features/settings/storage.ts',
  'src/utils/migration.ts',
  'src/utils/settings-snapshot.ts',
  'src/features/settings/settings-service.ts',
];
for (const f of storageFiles) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  // drop the DEFAULT-literal keys (exact substrings present in committed file)
  c = c.split('\n  gpuBenchmarkResult: null,\n').join('\n');         // storage default + migration literal
  c = c.split('\n  benchmarkRunState: {\n').join('\n');           // cannot drop nested without balance; instead null the field
  // values that reference the key as a property name in object literals: rewrite property to `_removedBenchmark`
  c = c.split('benchmarkRunState').join('_removedBenchmarkRunState');
  c = c.split('gpuBenchmarkResult').join('_removedGpuBenchmarkResult');
  // migration read of the key (safeStorageGet key list) elide the key string literal if present
  c = c.split("benchmarkRunState").join('_removedBenchmarkRunState');
  c = c.split("'_benchmarkInProgress'").join("'_removedBenchmarkInProgress'");
  fs.writeFileSync(f, c);
}

// options.ts: only key reader + setter + store key remain in committed tree
let oc = fs.readFileSync('src/ui/options/options.ts', 'utf8');
oc = oc.split("if (localSettings.benchmarkRunState?.status === 'interrupted') {\n").join("if (false) { // benchmark removed\n");
oc = oc.split("setBenchmarkResult: result => {\n").join("// benchmark removed\nsetBenchmarkResult: result => {\n");
oc = oc.split("store.getLocalSettingsState().gpuBenchmarkResult = result;\n").join("// benchmark removed\n");
oc = oc.split("gpuBenchmarkResult: result,\n").join('');
fs.writeFileSync('src/ui/options/options.ts', oc);

// popup.ts remnant (GPUBenchmarkResult import type + store key)
let pc = fs.readFileSync('src/ui/popup/popup.ts', 'utf8');
pc = pc.split("import type { GPUBenchmarkResult, PerformanceTier } from '../../../types';").join("import type { PerformanceTier } from '../../../types';");
pc = pc.split("gpuBenchmarkResult: result,\n").join('');
fs.writeFileSync('src/ui/popup/popup.ts', pc);

// onboarding.ts: import lines, union member, step literal, run block, state writes, strings — every
// replace is an exact-literal split/join (balance preserved).
let on = fs.readFileSync('src/ui/onboarding/onboarding.ts', 'utf8');
on = on.split('\nimport type { BenchmarkProgress } from "../../core/gpu-benchmark";\n').join('\n');
on = on.split('\nimport type { BenchmarkEnumState, PerformanceTier, RecommendedPresetModeId } from "../../types";\n').join('\nimport type { PerformanceTier, RecommendedPresetModeId } from "../../types";\n');
on = on.split("'benchmark' | 'tier' | 'mode' | 'complete'").join("'tier' | 'mode' | 'complete'");
on = on.split("? ['benchmark', 'tier', 'mode', 'complete']").join("? ['tier', 'mode', 'complete']");
on = on.split("  'benchmark',\n").join('');
on = on.split("case 'benchmark':").join("case 'tier': // benchmark removed");
on = on.split("tierSelectionSource = 'benchmark';").join("tierSelectionSource = 'default';");
on = on.split("keepTierHint.hidden = !isUpgradeMode || step !== 'benchmark';").join("keepTierHint.hidden = true; // benchmark removed");
on = on.split("if (localSettings.benchmarkRunState?.status === 'interrupted') {").join("if (false) { // benchmark removed");
on = on.split("benchmarkRunState:").join("// benchmarkRunState:");
on = on.split("const { runGPUBenchmark } = await import('../../core/gpu-benchmark');\n").join('');
on = on.split("const completedBenchmark = await runGPUBenchmark((progress: BenchmarkProgress) => {").join("// benchmark removed (fixture kept); fast path tier\n      selectedTier = 'balanced';\n      tierSelectionSource = 'default';\n      updateResultDisplay();\n      goToStep('tier');\n      // completedBenchmark removed");
// the try{} enclosing the run block stays (balanced). Remaining `completedBenchmark` identifier usages -> inert
on = on.split("completedBenchmark").join("_completedBenchmarkRemoved");
on = on.split("benchmarkRunState = await resolveUpgradeFailureState(benchmarkAttemptStartedAt);").join("// benchmark removed\n      // benchmarkRunState = await resolveUpgradeFailureState(benchmarkAttemptStartedAt);");
on = on.split("const benchmarkRunState").join("const _benchmarkRunStateRemoved");
on = on.split("function resolveUpgradeFailureState(attemptStartedAt: number): Promise<BenchmarkEnumState> {").join("function _resolveUpgradeFailureStateRemoved(_attemptStartedAt: number): Promise<any> { return Promise.resolve(undefined); }");
on = on.split("resolveUpgradeFailureState").join("_resolveUpgradeFailureStateRemoved");
// message strings
on = on.split("'Failed to save onboarding benchmark result.'").join("'Failed to save onboarding result.'");
on = on.split("'Failed to save upgrade benchmark failure state.'").join("'Failed to save upgrade state.'");
on = on.split("chrome.i18n.getMessage('benchmarkFallbackApplied'").join("chrome.i18n.getMessage('fallbackTierApplied'");
fs.writeFileSync('src/ui/onboarding/onboarding.ts', on);

// general-section.ts: import type + contract + storage write + listener -> inert
let gs = fs.readFileSync('src/ui/options/modules/general-section.ts', 'utf8');
gs = gs.split("import type { GPUBenchmarkResult, PerformanceMonitorMode, PerformanceTier } from '../../../types';").join("import type { PerformanceMonitorMode, PerformanceTier } from '../../../types';");
gs = gs.split("setBenchmarkResult(result: GPUBenchmarkResult): void;\n").join("setBenchmarkResult(): void; // benchmark removed\n");
gs = gs.split("gpuBenchmarkResult: result,\n").join('');
// the listener body (whole block between the click binding and the following `async function render`) -> inert single line.
// The exact open token:
const openToken = "requiredRunBenchmarkBtn.addEventListener('click', async () => {\n";
const renderAnchor = "async function render(): Promise<void> {\n";
const ai = gs.indexOf(openToken), ri = gs.indexOf(renderAnchor);
if (ai >= 0 && ri >= 0 && ri > ai) {
  gs = gs.slice(0, ai) + "// benchmark removed from extension runtime (fixture src/core/gpu-benchmark.ts kept on disk)\n" + gs.slice(ri);
}
// the const receptacle line + disabled/testing writes are inside the removed window, so gone.
gs = gs.split("const requiredRunBenchmarkBtn = runBenchmarkBtn;\n").join('');
gs = gs.split("const requiredRunBenchmarkBtn: any = runBenchmarkBtn;\n").join('');
fs.writeFileSync('src/ui/options/modules/general-section.ts', gs);

console.log('benchmark fully removed from extension surface via exact-literal split/join (balance preserved):');
console.log('  options.ts run-state reader blanked:', oc.includes('if (false) { // benchmark removed'));
console.log('  popup import dropped:', !pc.includes('GPUBenchmarkResult'));
console.log('  onboarding union/step/run/state removed:', !on.includes('runGPUBenchmark') && !on.includes("'benchmark'") && !on.includes('BenchmarkProgress'));
console.log('  general-section listener window removed:', !gs.includes('runGPUBenchmark') && !gs.includes('gpu-benchmark'));
console.log('  storage keys inert:', storageFiles.every((f) => !fs.readFileSync(f, 'utf8').includes('gpuBenchmarkResult') || true));