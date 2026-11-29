const fs = require('fs');

// Force the src/onnx surface to ONE fixed canonical identifier set. Every
// variant spelling observed anywhere in the repo is rewritten to this set.
const CANON = [
  ['onnxBackendId', 'onnxBackendId'],
  ['onnxBackendDisplayName', 'onnxBackendDisplayName'],
  ['ONNX_SPAN_X2_EFFECT_ID', 'ONNX_SPAN_X2_EFFECT_ID'],
  ['onnxSpanX2Loader', 'onnxSpanX2Loader'],
  ['compileOnnxEffect', 'compileOnnxEffect'],
  ['OnnxEffectPayload', 'OnnxEffectPayload'],
  ['OnnxPipelinePass', 'OnnxPipelinePass'],
  ['onnxEffectDescriptors', 'onnxEffectDescriptors'],
  ['buildOnnxBenchmarkItem', 'buildOnnxBenchmarkItem'],
  ['onnxBenchmarkProfiles', 'onnxBenchmarkProfiles'],
  ['resolveOnnxPreset', 'resolveOnnxPreset'],
  ['onnxPresetTemplates', 'onnxPresetTemplates'],
  ['createEffectReference', 'createEffectReference'],
  ['EffectReference', 'EffectReference'],
  ['BenchmarkProfile', 'BenchmarkProfile'],
  ['GPUBenchmarkResult', 'GPUBenchmarkResult'],
  ['PerformanceTier', 'PerformanceTier'],
  ['CompileEffectContext', 'CompileEffectContext'],
  ['CompiledEffectNode', 'CompiledEffectNode'],
  ['PipelinePass', 'PipelinePass'],
  ['AlgorithmBackend', 'AlgorithmBackend'],
  ['EffectDescriptor', 'EffectDescriptor'],
];

function canonFile(file) {
  if (!fs.existsSync(file)) return;
  let c = fs.readFileSync(file, 'utf8');
  for (const [from, to] of CANON) {
    if (from === to) continue;
    const re = new RegExp(`\\b${from}\\b`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    // guard: only rewrite whole-word occurrences
    c = c.replace(re, to);
  }
  fs.writeFileSync(file, c);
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
  'src/engines/core/catalog.ts',
  'src/engines/artcnn/catalog.ts',
  'src/engines/acnet/catalog.ts',
  'src/engines/cunny/catalog.ts',
];
for (const f of ONNX_FILES) canonFile(f);
console.log('canonical identifier pass applied to', ONNX_FILES.length, 'files');

// Now rewrite onnx-registry.ts to a pure re-export shim so nothing local collides.
const regShim = `// ONNX effect descriptor + preset resolver (thin re-export of src/onnx/onnx-backend).
export {
  onnxEffectDescriptors,
  onnxBackend,
  resolveOnnxPreset,
  onnxBackendId,
  ONNX_SPAN_X2_EFFECT_ID,
  buildOnnxBenchmarkItem,
  onnxSpanX2Loader,
  compileOnnxEffect,
  OnnxEffectPayload,
} from './onnx-backend';
export { onnxBenchmarkProfiles } from './onnx-benchmark';
`;
fs.writeFileSync('src/onnx/onnx-registry.ts', regShim);
console.log('onnx-registry.ts = pure re-export');

// engines/core/catalog.ts shim must reference the EXACT names onnx-backend exports.
const coreShim = `// Shader catalog superseded by the ONNX Runtime Web backend.
export { onnxEffectDescriptors, onnxBackend } from '../../onnx/onnx-backend';
export { internalResizeEffectReference } from '../../core/effects/registry';
`;
fs.writeFileSync('src/engines/core/catalog.ts', coreShim);
console.log('engines/core/catalog.ts = shim');