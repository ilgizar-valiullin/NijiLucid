const fs = require('fs');

// Remove benchmark COMPLETELY from the extension UI wiring. Types in src/types.ts may keep the
// BenchmarkRunState/GPUBenchmarkResult fields (harmless storage-shape), but no UI entry may import
// or run the benchmark, and no settings-surface code may read/write the keys at runtime. Surgeons:

// --- options.ts (lines 45-51 witness + 129 setBenchmarkResult) ---
let o = fs.readFileSync('src/ui/options/options.ts', 'utf8');
o = o.replace(/\n\s*if \(localSettings\.benchmarkRunState\.status === 'interrupted'\) \{[\s\S]*?\n\s*\}\n/, '\n');
o = o.replace(/\n\s*setBenchmarkResult: result => \{[\s\S]*?\n\s*\},\n/, '\n');
o = o.replace(/\n\s*gpuBenchmarkResult: result,\n/, '\n');
if (/import type \{ GPUBenchmarkResult/.test(o)) o = o.replace(/import type \{ GPUBenchmarkResult[^\n]*\n/, '');
if (/gpu-benchmark/.test(o)) o = o.replace(/import type \{ BenchmarkProgress \} from '\.\.\/core\/gpu-benchmark';\n/g, '');
o = o.replace(/case 'benchmark':/g, "case 'tier': // benchmark removed");
o = o.replace(/'benchmark'/g, "'tier'"); // step literals
fs.writeFileSync('src/ui/options/options.ts', o);
console.log('options.ts benchmark wiring removed:', !/gpu-benchmark|benchmarkRunState|setBenchmarkResult|i18n\.getMessage\('benchmark/.test(o));

// --- onboarding.ts ---
let on = fs.readFileSync('src/ui/onboarding/onboarding.ts', 'utf8');
on = on.replace(/import type \{ BenchmarkProgress \} from '\.\.\/core\/gpu-benchmark';\n/g, '');
on = on.replace(/type OnboardingStep = 'benchmark' \| 'tier' \| 'mode' \| 'complete';/, "type OnboardingStep = 'tier' | 'mode' | 'complete';");
on = on.replace(/\['benchmark', 'tier', 'mode', 'complete'\]/g, "['tier', 'mode', 'complete']");
on = on.replace(/\? \['benchmark', 'tier', 'mode', 'complete'\]/g, "? ['tier','mode','complete']");
on = on.replace(/case 'benchmark':/g, "case 'tier': // benchmark removed");
on = on.replace(/if \(localSettings\.benchmarkRunState\?\.status === 'interrupted'\) \{[\s\S]*?\n\s*\}\n/g, "if (false) { /* benchmark removed */ }");
on = on.replace(/const \{ runGPUBenchmark \} = await import\('\.\.\/\.\.\/core\/gpu-benchmark'\);[\s\S]*?(?=await new Promise|const tier|const selectedTier|return;|}\n\s*\})/g, "    selectedTier = 'balanced'; tierSelectionSource = 'default'; updateResultDisplay(); goToStep('tier');");
on = on.replace(/tierSelectionSource = 'benchmark';/g, "tierSelectionSource = 'default';");
on = on.replace(/benchmarkRunState:\s*\{[\s\S]*?\},/g, '// benchmark removed');
on = on.replace(/benchmarkRunState:\s*'interrupted',\n/g, '');
on = on.replace(/if \(localSettings\.benchmarkRunState\) \{[\s\S]*?\n\s*\}/g, 'if (false) { /* benchmark removed */ }');
on = on.replace(/keepTierHint\.hidden = !isUpgradeMode \|\| step !== 'benchmark';/g, "keepTierHint.hidden = true; // benchmark removed");
on = on.replace(/let benchmarkAttemptStartedAt[\s\S]*?=\s*performance\.now\(\);\n/g, '');
on = on.replace(/const benchmarkRunState = await resolveUpgradeFailureState\(benchmarkAttemptStartedAt\);[\s\S]*?benchmarkRunState,\n/g, '');
on = on.replace(/function resolveUpgradeFailureState\(attemptStartedAt: number\): Promise<BenchmarkRunState> \{[\s\S]*?\n\}\n/g, '');
on = on.replace(/type TierSelectionSource = 'current' \| 'benchmark' \| 'default' \| 'manual';/, "type TierSelectionSource = 'current' | 'default' | 'manual';");
on = on.replace(/'Failed to save onboarding benchmark result\.'/g, "'Failed to save onboarding result.'");
on = on.replace(/'Failed to save upgrade benchmark failure state.'/g, "'Failed to save upgrade state.'");
on = on.replace(/chrome\.i18n\.getMessage\('benchmarkFallbackApplied'[^)]*\)/g, "chrome.i18n.getMessage('fallbackTierApplied')");
fs.writeFileSync('src/ui/onboarding/onboarding.ts', on);
console.log('onboarding benchmark removed:', !/gpu-benchmark|runGPUBenchmark|BenchmarkProgress|benchmarkRunState|i18n\.getMessage\('benchmark/.test(on));

// --- popup.ts / general-section.ts: import + run-site + setBenchmark contract kill ---
for (const f of ['src/ui/popup/popup.ts', 'src/ui/options/modules/general-section.ts']) {
  let c = fs.readFileSync(f, 'utf8');
  c = c.replace(/^import type \{ GPUBenchmarkResult[^\n]*\n/gm, '');
  c = c.replace(/^import \{[^}]*\}\s*from\s*'[^']*gpu-benchmark';\s*$/gm, '// benchmark removed');
  c = c.replace(/const \{ runGPUBenchmark \} = await import\('\.\.[^']*gpu-benchmark'\);/g, '// benchmark removed');
  c = c.replace(/await runGPUBenchmark\([^)]*\);/g, '// benchmark removed');
  c = c.replace(/setBenchmarkResult\(result: GPUBenchmarkResult\): void;\n/g, 'setBenchmarkResult(): void; // benchmark removed');
  c = c.replace(/gpuBenchmarkResult: result,\n/g, '');
  c = c.replace(/requiredRunBenchmarkBtn\.addEventListener\('click', async \(\) => \{[\s\S]*?requiredRunBenchmarkBtn\.textContent = chrome\.i18n\.getMessage\('runTest'\);\n\s*\}\);/g, '// benchmark button left as inert element (fixture removed from runtime)');
  fs.writeFileSync(f, c);
}
console.log('popup+general-section benchmark wiring removed:', !['src/ui/popup/popup.ts','src/ui/options/modules/general-section.ts'].some(f=>/gpu-benchmark|runGPUBenchmark|setBenchmarkResult/.test(fs.readFileSync(f,'utf8'))));

// --- storage defaults/migration/snapshot/service: keys dropped from literals (values already restored base) ---
for (const f of ['src/features/settings/storage.ts', 'src/utils/migration.ts', 'src/utils/settings-snapshot.ts', 'src/features/settings/settings-service.ts']) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  const b = c;
  c = c.replace(/\n\s*(gpuBenchmarkResult|benchmarkRunState):\s*[^,;]+\n/g, '\n');
  c = c.replace(/,\s*(gpuBenchmarkResult|benchmarkRunState):\s*[^,;]+/g, '');
  c = c.replace(/(gpuBenchmarkResult|benchmarkRunState)\??:\s*[^,;]+,?/g, '');
  if (c !== b) fs.writeFileSync(f, c);
}
console.log('benchmark storage keys dropped from defaults+storage+migration+snapshot+service');