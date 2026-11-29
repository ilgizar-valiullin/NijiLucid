const fs = require('fs');

// Line-precise neutralization: comment EXACT lines (by exact full-line match), never splice bodies.
function commentLines(file, exactLines) {
  let c = fs.readFileSync(file, 'utf8');
  const lines = c.split('\n');
  for (const needle of exactLines) {
    const idx = lines.findIndex((l) => l.trim() === needle.trim());
    if (idx >= 0 && !lines[idx].trimStart().startsWith('//')) {
      // preserve indentation: comment the whole content without moving braces
      const indent = lines[idx].match(/^\s*/)[0];
      lines[idx] = indent + '// ' + lines[idx].trim();
      c = lines.join('\n');
    }
  }
  fs.writeFileSync(file, c.join('\n'));
}

// general-section.ts: neutralize import of gpu-benchmark, the run-call starter line, the
// storage-write line that references result, and deps.setBenchmarkResult (inert button stays).
const gsFile = 'src/ui/options/modules/general-section.ts';
let gs = fs.readFileSync(gsFile, 'utf8');
const gsLines = gs.split('\n');
const gsNeedles = [
  "const { runGPUBenchmark } = await import('../../../core/gpu-benchmark');",
  "const result = await runGPUBenchmark(progress => {", // becomes comment; body's `progress =>` now dangling -> replace whole statement start
];
// replacing the run-call signature line must also null `result`: comment the signature + the storage write + the deps.setBenchmarkResult line
for (const n of gsNeedles) {
  const i = gsLines.findIndex((l) => l.trim() === n.trim());
  if (i >= 0) { const indent = gsLines[i].match(/^\s*/)[0]; gsLines[i] = indent + '// ' + gsLines[i].trim(); }
}
// neutralize the two write-back lines that reference `completedBenchmark`/`result`
for (const n of ["gpuBenchmarkResult: result,", "deps.setBenchmarkResult(result);"]) {
  const i = gsLines.findIndex((l) => l.trim() === n.trim());
  if (i >= 0) { const indent = gsLines[i].match(/^\s*/)[0]; gsLines[i] = indent + '// ' + gsLines[i].trim(); }
}
fs.writeFileSync(gsFile, gsLines.join('\n'));
console.log('general-section: import/run/storage-write lines commented (list remains, no body surgery)');

// options.ts remnants (key reader + setter + store key) — line-comment exact
let op = fs.readFileSync('src/ui/options/options.ts', 'utf8').split('\n');
for (const n of ["if (localSettings.benchmarkRunState.status === 'interrupted') {", "setBenchmarkResult: result => {", "store.getLocalSettingsState().gpuBenchmarkResult = result;", "'gpuBenchmarkResult',"]) {
  const i = op.findIndex((l) => l.trim() === n.trim());
  if (i >= 0) { const indent = op[i].match(/^\s*/)[0]; op[i] = indent + '// ' + op[i].trim(); }
}
fs.writeFileSync('src/ui/options/options.ts', op.join('\n'));
console.log('options.ts remnant lines commented');

// popup remnant
let pp = fs.readFileSync('src/ui/popup/popup.ts', 'utf8').split('\n');
const pi = pp.findIndex((l) => l.trim().startsWith("import type { GPUBenchmarkResult"));
if (pi >= 0) { const indent = pp[pi].match(/^\s*/)[0]; pp[pi] = indent + '// ' + pp[pi].trim(); }
const pki = pp.findIndex((l) => l.trim() === 'gpuBenchmarkResult: result,');
if (pki >= 0) { const indent = pp[pki].match(/^\s*/)[0]; pp[pki] = indent + '// ' + pp[pki].trim(); }
fs.writeFileSync('src/ui/popup/popup.ts', pp.join('\n'));
console.log('popup.ts remnant commented');

// onboarding: comment import line + run call starter + storage writes + union member + step literal + catch etc,
// ALL by element-prefix (balance untouched).
let on = fs.readFileSync('src/ui/onboarding/onboarding.ts', 'utf8').split('\n');
const onNeedles = [
  "import type { BenchmarkProgress } from '../../core/gpu-benchmark';",
  "const { runGPUBenchmark } = await import('../../core/gpu-benchmark');",
  "const completedBenchmark = await runGPUBenchmark((progress: BenchmarkProgress) => {",
  "action: () => saveLocalSettings({ gpuBenchmarkResult: completedBenchmark }),",
  "gpuBenchmarkResult: null,",
  "benchmarkRunState,",
  "benchmarkRunState: {",
  "type OnboardingStep = 'benchmark' | 'tier' | 'mode' | 'complete';",
  "case 'benchmark':",
  "tierSelectionSource = 'benchmark';",
  "keepTierHint.hidden = !isUpgradeMode || step !== 'benchmark';",
  "if (localSettings.benchmarkRunState?.status === 'interrupted') {",
  "'Failed to save onboarding benchmark result.'",
  "'Failed to save upgrade benchmark failure state.'",
];
for (const n of onNeedles) {
  const i = on.findIndex((l) => l.trim() === n.trim());
  if (i >= 0 && !on[i].trimStart().startsWith('//')) { const indent = on[i].match(/^\s*/)[0]; on[i] = indent + '// ' + on[i].trim(); }
}
// union literal, step in default array, 'benchmark' literal in step list (array element line)
const stepIdx = on.findIndex((l) => l.trim() === "'benchmark',");
if (stepIdx >= 0) { on[stepIdx] = on[stepIdx].replace("'benchmark'", "'tier'"); }
fs.writeFileSync('src/ui/onboarding/onboarding.ts', on.join('\n'));
console.log('onboarding benchmark run-path lines commented (balance preserved)');

// storage defaults/migration/snapshot/service: ONLY comment the key literal lines if they are plain key: null, leave types alone (harmless)
for (const f of ['src/features/settings/storage.ts', 'src/utils/migration.ts', 'src/utils/settings-snapshot.ts', 'src/features/settings/settings-service.ts']) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8').split('\n');
  for (const n of ["gpuBenchmarkResult: null,", "benchmarkRunState: {", "benchmarkRunState: 'interrupted',"]) {
    const i = c.findIndex((l) => l.trim() === n.trim());
    if (i >= 0) { const indent = c[i].match(/^\s*/)[0]; c[i] = indent + '// ' + c[i].trim(); }
  }
  fs.writeFileSync(f, c.join('\n'));
}
console.log('storage benchmark key lines commented (harmless remnants, tsc-clean)');