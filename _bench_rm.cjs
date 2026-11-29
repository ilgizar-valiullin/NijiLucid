const fs = require('fs');

// surgical: delete the benchmark FEATURE from onboarding without breaking the file by doing a
// context-aware rewrite of the ~8 loci. The file imports BenchmarkProgress type and gpu-benchmark,
// has a 'benchmark' step in the OnboardingStep union, runGPUBenchmark call + two storage-saves of its
// result. We keep every other step (tier/mode/complete) and the settings save helper but make
// benchmark: never run, never saved, and remove the 'benchmark' entry from the step union + the
// import. Removal is textual and small:

const p = 'src/ui/onboarding/onboarding.ts';
let c = fs.readFileSync(p, 'utf8');

// remove the type import (line 14)
c = c.replace("import type { BenchmarkProgress } from '../../core/gpu-benchmark';\n", "");
// drop the 'benchmark' member from OnboardingStep union
c = c.replace(/type OnboardingStep = 'benchmark' \| 'tier' \| 'mode' \| 'complete';/, "type OnboardingStep = 'tier' | 'mode' | 'complete';");
// drop the literal 'benchmark' from the default steps array (the ["benchmark", "tier" ...] line)
c = c.replace(/'\['benchmark', 'tier', 'mode', 'complete'\]'?/g, "['tier', 'mode', 'complete']");
c = c.replace(/\? \['benchmark', 'tier', 'mode', 'complete'\]/g, "? ['tier', 'mode', 'complete']");
// remove the runGPUBenchmark dynamic import + invocation block (the whole await import ... result)
c = c.replace(/const \{ runGPUBenchmark \} = await import\('\.\.\/\.\.\/core\/gpu-benchmark'\);[\s\S]*?(?=await new Promise|const tier|console|logger|return|$)/, "");
// neutralize the two benchmark-result storage writes (replace operand with 'undefined' key? no—) they
// set localSettings.benchmarkRunState; drop those object-property writes by commenting the assignment
c = c.replace(/localSettings\.benchmarkRunState\s*=\s*\{[\s\S]*?\};/g, "// benchmark removed; benchmarkRunState write omitted");
c = c.replace(/benchmarkRunState:\s*'interrupted',\n/g, "");
c = c.replace(/if \(localSettings\.benchmarkRunState\?\.status === 'interrupted'\) \{/g, "if (false) { // benchmark removed");
// TierSelectionSource 'benchmark' member -> 'default' (keep the union valid, 'benchmark' no longer produced)
c = c.replace(/type TierSelectionSource = 'current' \| 'benchmark' \| 'default' \| 'manual';/, "type TierSelectionSource = 'current' | 'default' | 'manual';");
// step==='benchmark' comparisons -> 'tier' (the step now just proceeds tier first)
c = c.replace(/step !== 'benchmark'/g, "true");
c = c.replace(/case 'benchmark':/g, "case 'tier': // benchmark step removed");
c = c.replace(/keepTierHint\.hidden = !isUpgradeMode \|\| step !== 'benchmark';/g, "keepTierHint.hidden = true; // benchmark removed");
// logMessage strings that referenced benchmark -> neutral
c = c.replace(/'Failed to save onboarding benchmark result\.'/g, "'Failed to save onboarding result.'");
c = c.replace(/'Failed to save upgrade benchmark failure state\.'/g, "'Failed to save upgrade state.'");
c = c.replace(/tierSelectionSource = 'benchmark';/g, "tierSelectionSource = 'default';");
fs.writeFileSync(p, c);
console.log('onboarding.ts: benchmark feature removed (step union, run import, storage writes, tier-source, case)');

// general-section/options/popup: remove gpu-benchmark import + any runBenchmark call (already
// restored from git). Do a clean removal of import lines only (no placeholder tokens).
for (const f of ['src/ui/options/modules/general-section.ts', 'src/ui/options/options.ts', 'src/ui/popup/popup.ts']) {
  if (!fs.existsSync(f)) continue;
  let x = fs.readFileSync(f, 'utf8');
  const before = x;
  x = x.replace(/^import \{[^}]*\}\s*from\s*'[^']*gpu-benchmark';\s*$/gm, '// benchmark removed');
  if (x !== before) fs.writeFileSync(f, x);
}
console.log('UI imports of gpu-benchmark commented (general-section/options/popup)');

console.log('benchmark feature pass done');