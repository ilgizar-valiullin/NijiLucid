const fs = require('fs');

function seal(file, pairs) {
  let c = fs.readFileSync(file, 'utf8');
  let ch = false;
  for (const [from, to] of pairs) {
    if (!c.includes(from)) continue;
    const rep = c.split(from).join(to);
    if (rep !== c) { c = rep; ch = true; }
  }
  if (ch) fs.writeFileSync(file, c);
  return ch;
}

// --- onboarding.ts ---
seal('src/ui/onboarding/onboarding.ts', [
  ["import type { BenchmarkProgress } from '../../core/gpu-benchmark';\n", ""],
  ["import type { BenchmarkRunState, PerformanceTier, RecommendedPresetModeId } from '../../types';", "import type { PerformanceTier, RecommendedPresetModeId } from '../../types';"],
  ["type OnboardingStep = 'benchmark' | 'tier' | 'mode' | 'complete';", "type OnboardingStep = 'tier' | 'mode' | 'complete';"],
  ["  'benchmark',\n", ""],
  ["  ? ['benchmark', 'tier', 'mode', 'complete']", "  ? ['tier', 'mode', 'complete']"],
  ["const completedBenchmark = await runGPUBenchmark((progress: BenchmarkProgress) => {", "// benchmark removed (fixture kept); fallback tier"],
  ["tierSelectionSource = 'benchmark';", "tierSelectionSource = 'default';"],
  ["keepTierHint.hidden = !isUpgradeMode || step !== 'benchmark';", "keepTierHint.hidden = true; // benchmark removed"],
  ["if (localSettings.benchmarkRunState?.status === 'interrupted') {", "if (false) { // benchmark removed"],
  ["case 'benchmark':", "case 'tier': // benchmark removed"],
  ["'Failed to save onboarding benchmark result.'", "'Failed to save onboarding result.'"],
  ["'Failed to save upgrade benchmark failure state.'", "'Failed to save upgrade state.'"],
]);

// --- general-section.ts (exact literals, no brace surgery) ---
const gf = 'src/ui/options/modules/general-section.ts';
let gc = fs.readFileSync(gf, 'utf8');
gc = gc.replace("import type { GPUBenchmarkResult, PerformanceMonitorMode, PerformanceTier } from '../../../types';", "import type { PerformanceMonitorMode, PerformanceTier } from '../../../types';");
gc = gc.replace(/const \{ runGPUBenchmark \} = await import\('\.\.\/\.\.\/core\/gpu-benchmark'\);\n/g, '');
gc = gc.replace("  setBenchmarkResult(result: GPUBenchmarkResult): void;\n", "  setBenchmarkResult(): void; // no-op (benchmark removed)\n");
gc = gc.replace("      gpuBenchmarkResult: result,\n", "");
// whole listener body between the two EXACT markers (inclusive span) collapses to one inert line
const markerA = "requiredRunBenchmarkBtn.addEventListener('click', async () => {";
const markerB = "requiredRunBenchmarkBtn.disabled = false;\n      requiredRunBenchmarkBtn.textContent = chrome.i18n.getMessage('runTest');";
const a = gc.indexOf(markerA), b = gc.indexOf(markerB);
if (a >= 0 && b >= 0 && b > a) {
  gc = gc.slice(0, a) + "      // benchmark removed from extension run path (disk fixture kept)\n      requiredRunBenchmarkBtn.textContent = chrome.i18n.getMessage('runTest');" + gc.slice(b + markerB.length);
}
gc = gc.replace("    requiredRunBenchmarkBtn.disabled = true;\n", "");
gc = gc.replace("    requiredRunBenchmarkBtn.textContent = chrome.i18n.getMessage('testing');\n", "");
fs.writeFileSync(gf, gc);

// --- options.ts remnants ---
let oc = fs.readFileSync('src/ui/options/options.ts', 'utf8');
oc = oc.replace(/\n\s*if \(localSettings\.benchmarkRunState\.status === 'interrupted'\) \{[\s\S]*?\n\s*\}\n/, '\n');
oc = oc.replace(/\n\s*setBenchmarkResult: result => \{[\s\S]*?\n\s*\},\n/, '\n');
oc = oc.replace(/\n\s*gpuBenchmarkResult: result,\n/, '\n');
fs.writeFileSync('src/ui/options/options.ts', oc);

// --- popup.ts remnant ---
let pc = fs.readFileSync('src/ui/popup/popup.ts', 'utf8');
pc = pc.replace(/^import type \{ GPUBenchmarkResult[^\n]*\n/gm, '');
fs.writeFileSync('src/ui/popup/popup.ts', pc);

// --- storage/migration/snapshot/service keys elided (literals) ---
for (const f of ['src/features/settings/storage.ts', 'src/utils/migration.ts', 'src/utils/settings-snapshot.ts', 'src/features/settings/settings-service.ts']) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  c = c.replace(/\n\s*gpuBenchmarkResult:\s*null,\n/g, '\n');
  c = c.replace(/\n\s*benchmarkRunState:\s*\{[\s\S]*?\},\n/g, '\n');
  c = c.replace(/gpuBenchmarkResult:\s*null,/g, '');
  c = c.replace(/benchmarkRunState\s*=\s*\{[\s\S]*?\};/g, 'benchmarkRunState = undefined;');
  fs.writeFileSync(f, c);
}
console.log('benchmark sealed (exact-literal passes; tsc check below)');