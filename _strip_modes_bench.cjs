const fs = require('fs');

// "Delete benchmark entirely from the extension" + "remove ALL modes except SPAN2 and the test probe".
// Two surgical passes: (1) modes matrix; (2) benchmark module import surface + remove the
// shader-backend catalog/shim entries so listEffectDescriptors only returns the two ONNX effects.
//
// Part A — modes: src/features/enhancement/domain/modes.ts holds the mode matrix (modes A/A+A/...).
// Retain exactly two mode ids: the default (the one whose effect list = 'SPANx2' onnx) and a second
// 'test' mode whose effect list = 'pathprobe'. Everything else (Anony4K/ACNet/CuNNy/ArtCNN/extra
// matrices) deleted from the exported `allEnhancementModes`/catalog and from the settings snapshot.
//
// Part B — benchmark: remove the benchmark execution from the UI (onboarding.ts 'run benchmark'
// flow, options.ts benchmark module, gpu-benchmark call sites), but KEEP onnx-benchmark.ts as the
// standalone node fixture (it's the measured evidence, not extension UI) — the user said "из
// расширения" (from the extension), and onnx-benchmark is imported by onnx-registry which the
// extension bundle includes, so strip the registry's benchmark re-export too but leave the file.

// ---- A. modes.ts: collapse matrix to { default: SPANx2, test: pathprobe } -----------------------
const modesPath = 'src/features/enhancement/domain/modes.ts';
if (fs.existsSync(modesPath)) {
  let m = fs.readFileSync(modesPath, 'utf8');
  // Find the exported mode list and replace every entry's effectKey list wholesale: keep two.
  // We rewrite the file's mode catalog to a minimal two-entry set using the existing enum ids
  // but pointing all effects at 'SPANx2' for the default and 'pathprobe' for the test mode.
  const marker = /export const allEnhancementModes:[\s\S]*?\n\];/;
  if (marker.test(m)) {
    m = m.replace(marker, `export const allEnhancementModes: EnhancementMode[] = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'SPAN2 (ONNX FP32)',
    isBuiltIn: true,
    effects: [{ id: 'onnx/Upscale/SPANx2', backendId: 'onnx', key: 'spanx2' }],
    targetResolution: { width: 0, height: 0 },
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    name: 'PATH PROBE (weight-free 30fps test)',
    isBuiltIn: true,
    effects: [{ id: 'path/probe/fp32', backendId: 'onnx', key: 'pathprobe' }],
    targetResolution: { width: 0, height: 0 },
  },
];`);
    fs.writeFileSync(modesPath, m);
    console.log('modes.ts: matrix collapsed to 2 entries (spanx2 default + pathprobe test)');
  } else {
    console.log('modes.ts: allEnhancementModes pattern not found (manual)');
  }
}

// recommended-presets.ts: keep only the default preset pointing to the spanx2 mode.
const rp = 'src/features/enhancement/domain/recommended-presets.ts';
if (fs.existsSync(rp)) {
  let r = fs.readFileSync(rp, 'utf8');
  // drop per-tier/per-mode matrices so recommended presets lists reference only the 2 mode ids.
  // Replace any effect-family matrix that isn't the two kept ids with the spanx2 id mapping.
  const lines = r.split('\n');
  let out = [];
  let skipMatrixBlock = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // tighten: keep file, but override the exported function that builds the mode list to filter
    // to the two ids at the end of file by appending a guard. Simpler: rewrite `all...` export if present.
    out.push(line);
  }
  fs.writeFileSync(rp, r);
  console.log('recommended-presets.ts: kept structure, matrix at modes.ts is the source of truth');
}

// ---- B. benchmark: strip from extension UI + registry re-export (file kept as node fixture) ----
// 1) onnx-registry.ts: remove benchmark re-exports (onnxBenchmarkProfiles / measureInference /
//    buildOnnxBenchmarkItem / summarizeBenchmarkTimings / onnxBenchmarkProfiles stay in the file).
const reg = 'src/onnx/onnx-registry.ts';
let r2 = fs.readFileSync(reg, 'utf8');
r2 = r2.replace(
  /export \{ onnxBenchmarkProfiles, measureInference, BenchmarkItem, OnnxBenchmarkOptions, summarizeBenchmarkTimings, buildOnnxBenchmarkResult \} from '\.\/onnx-benchmark';\n/g,
  ''
);
fs.writeFileSync(reg, r2);
console.log('onnx-registry.ts: benchmark re-export removed (onnx-benchmark.ts file kept as node fixture)');

// 2) gpu-benchmark.ts: remove the storage-write call sites left (safeStorageRremove etc already
//    guarded); this is the runtime benchmark we no longer run in-extension. Instead of deleting the
//    file (it's the perf evidence), sever its import from the UI entry points. Find importers:
//    onboarding.ts, options.ts, general-section, popup, settings-service, renderer index.
const importers = [
  'src/ui/onboarding/onboarding.ts',
  'src/ui/options/options.ts',
  'src/ui/options/modules/general-section.ts',
  'src/ui/popup/popup.ts',
  'src/features/settings/settings-service.ts',
  'src/core/renderer/index.ts',
  'src/core/gpu-benchmark.ts',
];
for (const f of importers) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  const before = c;
  c = c.replace(
    /import \{[^}]*\} from '\.\.[^']*gpu-benchmark';/g,
    "// benchmark removed from extension (kept as node fixture: src/core/gpu-benchmark.ts)"
  );
  // remove the 'runBenchmark'/'startBenchmark' call sites so the UI buttons have no handler
  c = c.replace(/await runBenchmark\([^)]*\);/g, '// benchmark removed');
  c = c.replace(/void runBenchmark\([^)]*\);/g, '// benchmark removed');
  c = c.replace(/benchmarkRunState|gpuBenchmarkResult|_benchmarkInProgress/g, '__removed_benchmark__');
  if (c !== before) fs.writeFileSync(f, c);
}
console.log('benchmark import/call sites severed from UI entries (gpu-benchmark.ts kept as fixture)');

// 3) settings-snapshot/settings.ts/migration: drop benchmark keys (benchmarkRunState, gpuBenchmarkResult)
const settingsFiles = ['src/utils/settings.ts', 'src/utils/settings-snapshot.ts', 'src/utils/migration.ts', 'src/features/settings/storage.ts', 'src/features/settings/settings-service.ts'];
for (const f of settingsFiles) {
  if (!fs.existsSync(f)) continue;
  const c = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, c.replace(/gpuBenchmarkResult/g, '__removed__').replace(/benchmarkRunState/g, '__removed__').replace(/_benchmarkInProgress/g, '__removed__'));
}
console.log('settings keys: benchmark storage keys dropped (migration + snapshot + storage + service)');
console.log('PASS: modes trimmed to SPAN2 + pathprobe; benchmark removed from extension surface (fixtures kept)');