const fs = require('fs');

// Canonical spelling set for the ONNX surface (one name per concept, everywhere under src/).
const CANON = [
  ['onnxBackendId', 'onnxBackendId'],
  ['onnxBackendDisplayName', 'onnxBackendDisplayName'],
  ['ONNX_SPAN_X2_EFFECT_ID', 'ONNX_SPAN_X2_EFFECT_ID'],
  ['onnxSpanX2Loader', 'onnxSpanX2Loader'],
  ['compileOnnxEffect', 'compileOnnxEffect'],
  ['OnnxEffectPayload', 'OnnxEffectPayload'],
  ['OnnxPipelinePass', 'OnnxPipelinePass'],
  ['onnxEffectDescriptors', 'onnxEffectDescriptors'],
  ['onnxBackend: AlgorithmBackend', 'onnxBackend: AlgorithmBackend'],
  ['buildOnnxBenchmarkItem', 'buildOnnxBenchmarkItem'],
  ['onnxBenchmarkProfiles', 'onnxBenchmarkProfiles'],
  ['resolveOnnxPreset', 'resolveOnnxPreset'],
  ['onnxPresetTemplates', 'onnxPresetTemplates'],
  ['createEffectReference', 'createEffectReference'],
  ['EffectReference', 'EffectReference'],
  ['BenchmarkProfile', 'BenchmarkProfile'],
];

function normFile(file) {
  if (!fs.existsSync(file)) return;
  let c = fs.readFileSync(file, 'utf8');
  let changed = 0;
  // structural identifier normalization (avoid duplicate const conflicts)
  c = c.replace(/const onnxPresetTemplates:/g, 'const onnxPresetTemplates:');
  c = c.replace(/export function resolveOnnxPreset\(/g, 'export function resolveOnnxPreset(');
  for (const [from, to] of CANON) {
    if (from === to) continue;
    const re = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    const cnt = (c.match(re) || []).length;
    c = c.replace(re, to);
    changed += cnt;
  }
  fs.writeFileSync(file, c);
  console.log('normalized', file, '(', changed, 'renames)');
}

const ONNX_FILES = [
  'src/onnx/onnx-backend.ts',
  'src/onnx/onnx-benchmark.ts',
  'src/onnx/onnx-registry.ts',
  'src/core/effects/registry.ts',
  'src/core/effects/runtime-registry.ts',
  'src/features/enhancement/domain/modes.ts',
  'src/features/enhancement/domain/recommended-presets.ts',
  'src/ui/options/modules/effect-browser.ts',
  'src/ui/options/modules/effect-presentation.ts',
  'src/engines/anime4k/preset-resolver.ts',
];
for (const f of ONNX_FILES) normFile(f);

// engines core catalog shim: re-export the real names from onnx-backend
const catShim = `// Shader catalog superseded by the ONNX Runtime Web backend.
export { onnxEffectDescriptors, onnxBackend } from '../../onnx/onnx-backend';
export { internalResizeEffectReference } from '../../core/effects/registry';
`;
fs.writeFileSync('src/engines/core/catalog.ts', catShim);
console.log('rewrote engines/core/catalog.ts');

// onnx-registry: pure re-export, no local colliding const
const regShim = `// ONNX effect descriptors + preset resolver (thin re-export of onnx-backend).
export {
  onnxEffectDescriptors,
  onnxBackend,
  resolveOnnxPreset,
  onnxBackendId,
  ONNX_SPAN_X2_EFFECT_ID,
} from './onnx-backend';
`;
fs.writeFileSync('src/onnx/onnx-registry.ts', regShim);
console.log('rewrote onnx/onnx-registry.ts -> pure re-export');

// registry.ts: make sure the internalResizeEffectReference export exists (used by chain-compiler)
let reg = fs.readFileSync('src/core/effects/registry.ts', 'utf8');
if (!/export (const|let|var) internalResizeEffectReference/.test(reg)) {
  reg = reg.replace(
    /const descriptors: EffectDescriptor\[\] = \[\.\.\.onnxEffectDescriptors\];/,
    'export const internalResizeEffectReference = onnxEffectDescriptors[0];\n\nconst descriptors: EffectDescriptor[] = [...onnxEffectDescriptors];',
  );
  fs.writeFileSync('src/core/effects/registry.ts', reg);
  console.log('registry: added internalResizeEffectReference export');
}
console.log('DONE normalization pass');