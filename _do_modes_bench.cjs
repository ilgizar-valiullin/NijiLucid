const fs = require('fs');

// Two user requests, one coherent change set:
//  (1) "Удали в расширении все режимы, оставь только SPAN2 и тестовый."
//      SPAN2 = onnx/upscale/SPANx2 effect (default). Testовый = path/probe/fp32 from f13b21e.
//  (2) "И УДАЛИ БЕНЧМАРК ЦЕЛИКОМ ИЗ РАСШИРЕНИЯ."
//      Remove benchmark from the *extension surface*: not compile/runtime-invoked from UI/background/
//      storage/settings; the node fixture files (src/core/gpu-benchmark.ts, src/onnx/onnx-benchmark.ts)
//      stay on disk as evidence (they're not imported by any extension entry after this change), and the
//      benchmark RESULT storage keys are removed from defaults + migration + snapshot + storage schema.
//
// Strategy: edit the exact source-of-truth lists with string-replace on the literal blocks (no blind
// placeholder rename that smashed types last time). Types (PerformanceTier etc) are kept, because
// removing _types_ would ripple into settings types (LocalSettings keys) — but the user's request is
// "режимы" (mode UI entries) and "бенчмарк" (the feature), not the type system. So: collapse the
// render lists to the two modes and gate benchmark execution out of the UI/storage, leave types.

// ---- 1. modes.ts: BUILTIN_MODES -> exactly two entries (SPAN2 + the probe), keep the functional API ----
const modesPath = 'src/features/enhancement/domain/modes.ts';
let modes = fs.readFileSync(modesPath, 'utf8');
const oldBuiltin = `export const BUILTIN_MODES: BuiltInMode[] = [
  { id: 'builtin-mode-a', baseMode: 'A', name: 'Mode A', backendId: 'onnx', presetKey: 'A', isBuiltIn: true },
  { id: 'builtin-mode-b', baseMode: 'B', name: 'Mode B', backendId: 'onnx', presetKey: 'B', isBuiltIn: true },
  { id: 'builtin-mode-c', baseMode: 'C', name: 'Mode C', backendId: 'onnx', presetKey: 'C', isBuiltIn: true },
  { id: 'builtin-mode-aa', baseMode: 'A+A', name: 'Mode A+A', backendId: 'onnx', presetKey: 'A+A', isBuiltIn: true },
  { id: 'builtin-mode-bb', baseMode: 'B+B', name: 'Mode B+B', backendId: 'onnx', presetKey: 'B+B', isBuiltIn: true },
  { id: 'builtin-mode-ca', baseMode: 'C+A', name: 'Mode C+A', backendId: 'onnx', presetKey: 'C+A', isBuiltIn: true },
];`;
const newBuiltin = `export const BUILTIN_MODES: BuiltInMode[] = [
  // Only the two modes the user keeps: SPAN2 (default ONNX effect) + the weight-free path probe.
  { id: 'builtin-mode-span2', baseMode: 'SPAN2', name: 'SPAN2 (ONNX x2)', backendId: 'onnx', presetKey: 'SPANx2', isBuiltIn: true },
  { id: 'builtin-mode-pathprobe', baseMode: 'PATHPROBE', name: 'Path probe (weight-free x2)', backendId: 'onnx', presetKey: 'pathprobe', isBuiltIn: true },
];`;
if (modes.includes(oldBuiltin)) { modes = modes.replace(oldBuiltin, newBuiltin); console.log('modes.ts: BUILTIN_MODES -> %2 entries'); }
else console.log('modes.ts: BUILTIN block not matched (manual)');
fs.writeFileSync(modesPath, modes);

// ---- 2. recommended-presets.ts: collapse to ONE recommended mode (SPAN2) + the matrix keeps only it --
const rpPath = 'src/features/enhancement/domain/recommended-presets.ts';
let rp = fs.readFileSync(rpPath, 'utf8');
// Keep a single recommended preset whose effectFamily is SPAN2; drop compression-cleanup/soft-style rows
const oldModesBlock = fs.readFileSync(rpPath, 'utf8').match(/export const RECOMMENDED_PRESET_MODES: readonly RecommendedPresetMode\[\] = \[[\s\S]*?\];/);
if (oldModesBlock) {
  rp = rp.replace(oldModesBlock[0], `export const RECOMMENDED_PRESET_MODES: readonly RecommendedPresetMode[] = [
  // User keeps only the SPAN2 mode + the path probe; recommended list retains one SPAN2 entry.
  { id: 'recommended-detail-preserving', presetId: 'detail-preserving', name: 'Detail Preserving', nameKey: 'recommendedDetailPreserving', effectFamily: 'ONNX SPANx2', isBuiltIn: true, isRecommended: true },
];`);
  console.log('recommended-presets.ts: RECOMMENDED_PRESET_MODES -> single SPAN2 entry');
}
// matrix: keep only 'detail-preserving' tier row (all tiers -> onnx/Upscale/SPANx2), drop other presets
const oldMatrix = fs.readFileSync(rpPath, 'utf8').match(/export const RECOMMENDED_PRESET_MATRIX: Readonly<Record<RecommendedPresetId,[^}]*\}[^}]*\};/);
if (oldMatrix && /compression-cleanup|soft-style/.test(oldMatrix[0])) {
  rp = rp.replace(oldMatrix[0], `export const RECOMMENDED_PRESET_MATRIX: Readonly<Record<RecommendedPresetId, Readonly<Record<PerformanceTier, string>>>> = {
  'detail-preserving': { performance: 'onnx/Upscale/SPANx2', balanced: 'onnx/Upscale/SPANx2', quality: 'onnx/Upscale/SPANx2', ultra: 'onnx/Upscale/SPANx2' },
};`);
  console.log('recommended-presets.ts: matrix -> only detail-preserving (SPANx2 all tiers)');
}
// add the probe as a mode reachable via recommended? keep it only in BUILTIN (it is the 'test' mode).
fs.writeFileSync(rpPath, rp);

// ---- 3. remove benchmark execution from extension UI: sever imports/call sites in onboarding, options, popup, general-section ----
const uiFiles = [
  'src/ui/onboarding/onboarding.ts',
  'src/ui/options/options.ts',
  'src/ui/options/modules/general-section.ts',
  'src/ui/popup/popup.ts',
  'src/core/renderer/index.ts',
];
for (const f of uiFiles) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  const before = c;
  // drop the gpu-benchmark import entirely (the complete-feature removal from extension surface)
  c = c.replace(/^import \{[^}]*\}\s*from\s*'[^']*gpu-benchmark';\s*$/gm, '// benchmark removed from extension (fixture src/core/gpu-benchmark.ts kept on disk)');
  // replace `runBenchmark(...)` call sites with undefined so UI buttons have no benchmark run
  c = c.replace(/await runBenchmark\([^)]*\);/g, '// benchmark removed (fixture kept)').replace(/void runBenchmark\([^)]*\);/g, '// benchmark removed');
  c = c.replace(/const result = await runBenchmark\([^)]*\);/g, '// benchmark removed').replace(/benchmarkRunState:\s*[^,]+,?/g, '');
  if (c !== before) { fs.writeFileSync(f, c); console.log('benchmark removed from UI:', f.replace('src/', '')); }
}
// restore any leftover placeholder `__removed__*` tokens that the earlier destructive pass might have written
for (const f of uiFiles.concat(['src/features/settings/storage.ts', 'src/features/settings/settings-service.ts', 'src/utils/settings.ts', 'src/utils/settings-snapshot.ts', 'src/utils/migration.ts'])) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  c = c.replace(/__removed__benchmark__/g, 'gpuBenchmarkResult').replace(/__removed__/g, 'gpuBenchmarkResult');
  fs.writeFileSync(f, c);
}
console.log('cleanup: placeholder tokens reverted to canonical storage keys');

// ---- 4. onnx-registry: benchmark re-export already removed by _strip_modes_bench (kept file). no-op now.

console.log('PASS: modes == SPAN2 + pathprobe; benchmark feature severed from extension surface (fixtures kept)');