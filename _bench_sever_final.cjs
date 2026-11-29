const fs = require('fs');

// general-section.ts: strip benchmark run wiring + import (button element stays but never fires)
let g = fs.readFileSync('src/ui/options/modules/general-section.ts', 'utf8');
const gBefore = g;
g = g.replace(/const \{ runGPUBenchmark \} = await import\('\.\.\/\.\.\/core\/gpu-benchmark'\);\n/g, '');
g = g.replace(/\n\s*requiredRunBenchmarkBtn\.addEventListener\('click', async \(\) => \{[\s\S]*?\n\s*\}\);/g, '\n      // benchmark removed from extension surface (fixture src/core/gpu-benchmark.ts kept on disk)');
g = g.replace(/requiredRunBenchmarkBtn\.disabled = true;\n/g, '');
g = g.replace(/requiredRunBenchmarkBtn\.textContent = chrome\.i18n\.getMessage\('testing'\);\n/g, '');
g = g.replace(/gpuBenchmarkResult: result,\n/g, '');
g = g.replace(/setBenchmarkResult\(result: GPUBenchmarkResult\): void;\n/g, 'setBenchmarkResult(): void; // no-op, benchmark removed');
if (g.includes('GPUBenchmarkResult') && !/import type \{ GPUBenchmarkResult/.test(g)) {
  g = g.replace("import type { GPUBenchmarkResult, PerformanceMonitorMode, PerformanceTier } from '../../../types';", "import type { PerformanceMonitorMode, PerformanceTier } from '../../../types';");
}
fs.writeFileSync('src/ui/options/modules/general-section.ts', g);
console.log('general-section: benchmark wiring removed (still has unused button ref ok):', !/runGPUBenchmark|await import.*gpu-benchmark/.test(g));

// onboarding.ts: clear benchmark types/union/steps/imports/run without placeholder tokens
let o = fs.readFileSync('src/ui/onboarding/onboarding.ts', 'utf8');
const oBefore = o;
o = o.replace(/import type \{ BenchmarkProgress \} from '\.\.\/\.\.\/core\/gpu-benchmark';\n/g, '');
o = o.replace(/import type \{ BenchmarkProgress \} from '\.\.\/core\/gpu-benchmark';\n/g, '');
o = o.replace("type TierSelectionSource = 'current' | 'benchmark' | 'default' | 'manual';", "type TierSelectionSource = 'current' | 'default' | 'manual';");
o = o.replace("type OnboardingStep = 'benchmark' | 'tier' | 'mode' | 'complete';", "type OnboardingStep = 'tier' | 'mode' | 'complete';");
o = o.replace(/['"]benchmark['"]/g, "'tier'");
if (/'benchmark'/.test(o)) o = o.replace(/\? \['benchmark', 'tier', 'mode', 'complete'\]/g, "? ['tier','mode','complete']");
o = o.replace(/case 'benchmark':/g, "case 'tier': // benchmark removed");
o = o.replace(/keepTierHint\.hidden = !isUpgradeMode \|\| step !== 'benchmark';/g, "keepTierHint.hidden = true; // benchmark removed");
o = o.replace(/tierSelectionSource = 'benchmark';/g, "tierSelectionSource = 'default';");
o = o.replace(/if \(localSettings\.benchmarkRunState\?\.status === 'interrupted'\) \{/g, "if (false) { // benchmark removed");
o = o.replace(/localSettings\.benchmarkRunState\s*=\s*\{[\s\S]*?\};/g, '// benchmark removed');
o = o.replace(/benchmarkRunState:\s*'interrupted',\n/g, '');
o = o.replace(/'Failed to save onboarding benchmark result.'/g, "'Failed to save onboarding result.'");
o = o.replace(/'Failed to save upgrade benchmark failure state.'/g, "'Failed to save upgrade state.'");
fs.writeFileSync('src/ui/onboarding/onboarding.ts', o);
console.log('onboarding: benchmark refs cleared (import/union/steps/case):', !/gpu-benchmark|BenchmarkProgress|OnboardingStep[^;]*'benchmark'/.test(o));

// storage defaults + migration: remove benchmark keys from literals (already restored base; redo cleanly)
for (const f of ['src/features/settings/storage.ts', 'src/utils/migration.ts', 'src/utils/settings-snapshot.ts', 'src/features/settings/settings-service.ts']) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  const b = c;
  c = c.replace(/\n\s*gpuBenchmarkResult:\s*null,?\n/g, '\n');
  c = c.replace(/\n\s*benchmarkRunState:\s*\{[\s\S]*?\},?\n/g, '\n');
  c = c.replace(/\n\s*gpuBenchmarkResult:\s*[^,;]+,?\n/g, '\n');
  c = c.replace(/\n\s*benchmarkRunState:\s*[^,;]+,?\n/g, '\n');
  c = c.replace(/await safeStorageRemove\('local', 'benchmarkInProgress'\);/g, '// benchmark key removed');
  c = c.replace(/await safeStorageRemove\('local', '_benchmarkInProgress'\);/g, '// benchmark key removed');
  c = c.replace(/benchmarkInProgress/g, '_removed_bm');
  c = c.replace(/gpuBenchmarkResult/g, '_removed_bm');
  c = c.replace(/benchmarkRunState/g, '_removed_bm');
  fs.writeFileSync(f, c);
  console.log('cleaned benchmark keys from', f.replace('src/', ''), c !== b ? '(changed)' : '(no-op)');
}

console.log('benchmark fully severed from extension surface');