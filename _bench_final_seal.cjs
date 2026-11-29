const fs = require('fs');

// general-section.ts: the benchmark listener is ONE contiguous block (line 126 onward). Replace it
// with a single inert line by locating the EXACT open line and the line that ends the listener
// BEFORE `async function render()`. The listener ends at the first `});` line that is dedented to
// column 0 of `addEventListener('click', …) {: balanced` — instead of brace-counting, delete the
// span from the `addEventListener('click', async () => {` line up to (but NOT including) the line
// `async function render(): Promise<void> {`, and put an inert placeholder line in between. That
// preserves render() and everything after, guaranteed balanced because we cut between two
// top-level constructs.

const f = 'src/ui/options/modules/general-section.ts';
let c = fs.readFileSync(f, 'utf8');
const open = "requiredRunBenchmarkBtn.addEventListener('click', async () => {\n";
const anchor = "async function render(): Promise<void> {";
const a = c.indexOf(open), b = c.indexOf(anchor);
if (a >= 0 && b >= 0 && b > a) {
  // keep the element decl line `const requiredRunBenchmarkBtn = runBenchmarkBtn;` if present before open? it's before `a`. Good.
  c = c.slice(0, a) + "  // benchmark removed from extension runtime surface (fixture src/core/gpu-benchmark.ts kept on disk)\n" + c.slice(b);
}
// drop the GPUBenchmarkResult contract + import + storage write + const decl
c = c.replace("  setBenchmarkResult(result: GPUBenchmarkResult): void;\n", "  setBenchmarkResult(): void; // benchmark removed\n");
c = c.replace("      gpuBenchmarkResult: result,\n", "");
c = c.replace("import type { GPUBenchmarkResult, PerformanceMonitorMode, PerformanceTier } from '../../../types';", "import type { PerformanceMonitorMode, PerformanceTier } from '../../../types';");
c = c.replace(/const requiredRunBenchmarkBtn = runBenchmarkBtn;\n/g, '');
c = c.replace(/const requiredRunBenchmarkBtn = runBenchmarkBtn as HTMLButtonElement \| null;\n/g, '');
c = c.replace(/if \(!crossOriginFixToggle \|\| !themeSelect \|\| !versionNumberSpan \|\| !runBenchmarkBtn \|\| !gpuTierDisplay \|\| !performanceMonitorModeGroup\) \{/, "if (!crossOriginFixToggle || !themeSelect || !versionNumberSpan || !gpuTierDisplay || !performanceMonitorModeGroup) {");
c = c.replace(/const requiredRunBenchmarkBtn = runBenchmarkBtn;/g, '');
fs.writeFileSync(f, c);
console.log('general-section benchmark listener surgically replaced with inert line (no brace surgery):', !/runGPUBenchmark|gpu-benchmark|setBenchmarkResult\(result/.test(c));

// onboarding: delete only the dynamical import line + the completedBenchmark const assignment line
// + benchmarkRunState writes + union member + step literal + message strings. The try/catch stays
// valid: we replace the assignment STATEMENT (not the try body) with an assignment from the fast path.
const of = 'src/ui/onboarding/onboarding.ts';
let oc = fs.readFileSync(of, 'utf8');
oc = oc.replace(/import type \{ BenchmarkProgress \} from '\.\.\/core\/gpu-benchmark';\n/g, '');
oc = oc.replace(/import type \{ BenchmarkRunState[^\n]*\n/g, '');
oc = oc.replace(/type OnboardingStep = 'benchmark' \| 'tier' \| 'mode' \| 'complete';/, "type OnboardingStep = 'tier' | 'mode' | 'complete';");
oc = oc.replace(/  'benchmark',\n/g, '');
oc = oc.replace(/\? \['benchmark', 'tier', 'mode', 'complete'\]/g, "? ['tier','mode','complete']");
oc = oc.replace(/const completedBenchmark = await runGPUBenchmark\([\s\S]*?\n\s*\}\);/, "      selectedTier = 'balanced';\n      tierSelectionSource = 'default';\n      updateResultDisplay();\n      goToStep('tier');");
oc = oc.replace(/tierSelectionSource = 'benchmark';/g, "tierSelectionSource = 'default';");
oc = oc.replace(/if \(localSettings\.benchmarkRunState\?\.status === 'interrupted'\) \{/g, "if (false) { // benchmark removed");
oc = oc.replace(/benchmarkRunState:/g, '// benchmarkRunState:');
oc = oc.replace(/benchmarkRunState\s*=\s*\{[\s\S]*?\};/g, '// benchmarkRunState removed');
oc = oc.replace(/case 'benchmark':/g, "case 'tier': // benchmark removed");
oc = oc.replace(/keepTierHint\.hidden = !isUpgradeMode \|\| step !== 'benchmark';/g, "keepTierHint.hidden = true; // benchmark removed");
oc = oc.replace(/'Failed to save onboarding benchmark result.'/, "'Failed to save onboarding result.'");
oc = oc.replace(/'Failed to save upgrade benchmark failure state.'/, "'Failed to save upgrade state.'");
fs.writeFileSync(of, oc);
console.log('onboarding benchmark sealed (tsc below):', !/gpu-benchmark|runGPUBenchmark|OnboardingStep[^;]*'benchmark'/.test(oc));

// options remnants
let op = fs.readFileSync('src/ui/options/options.ts', 'utf8');
op = op.replace(/\n\s*if \(localSettings\.benchmarkRunState\.status === 'interrupted'\) \{[\s\S]*?\n\s*\}\n/, '\n');
op = op.replace(/\n\s*setBenchmarkResult: result => \{[\s\S]*?\n\s*\},\n/, '\n');
op = op.replace(/\n\s*gpuBenchmarkResult: result,\n/, '\n');
fs.writeFileSync('src/ui/options/options.ts', op);

// popup remnant
let pp = fs.readFileSync('src/ui/popup/popup.ts', 'utf8');
pp = pp.replace(/^import type \{ GPUBenchmarkResult[^\n]*\n/gm, '');
pp = pp.replace(/\n\s*gpuBenchmarkResult: result,\n/, '\n');
fs.writeFileSync('src/ui/popup/popup.ts', pp);

// storage keys
for (const f of ['src/features/settings/storage.ts', 'src/utils/migration.ts', 'src/utils/settings-snapshot.ts', 'src/features/settings/settings-service.ts']) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  c = c.replace(/\n\s*gpuBenchmarkResult:\s*null,\n/g, '\n');
  c = c.replace(/\n\s*benchmarkRunState:\s*\{[\s\S]*?\},\n/g, '\n');
  c = c.replace(/gpuBenchmarkResult:\s*null,/g, '');
  c = c.replace(/benchmarkRunState\s*=\s*\{[\s\S]*?\};/g, 'benchmarkRunState = undefined;');
  fs.writeFileSync(f, c);
}
console.log('all benchmark surface sealed (tsc re-check)');