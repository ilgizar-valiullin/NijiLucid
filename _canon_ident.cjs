const fs = require('fs');

// ---------------------------------------------------------------------------
// 1) onnx-backend.ts identifiers finished rewriting — now align every CONSUMER
//    (registry shim, core/effects/registry+runtime, gpu-benchmark, UI) to the
//    single canonical spelling from `onnx-backend.ts`:
//      onnxBackendId / onnxBackendDisplayName / ONNX_SPAN_X2_EFFECT_ID /
//      onnxSpanX2Loader / compileOnnxEffect / onnxEffectDescriptors /
//      onnxBackend / buildOnnxBenchmarkItem / resolveOnnxPreset
//    and onnx-benchmark exports: BenchmarkItem / OnnxBenchmarkOptions /
//    measureInference / summarizeBenchmarkTimings / buildOnnxBenchmarkResult /
//    onnxBenchmarkProfiles
// ---------------------------------------------------------------------------

const REMAP: Array<[RegExp, string]> = [
  [/onnxBackendId/g, 'onnxBackendId'],
  [/onnxBackendId/g, 'onnxBackendId'],
  [/onnxBackendDisplayName/g, 'onnxBackendDisplayName'],
  [/onnxBackendDisplayName/g, 'onnxBackendDisplayName'],
  [/ONNX_SPAN_X2_EFFECT_ID/g, 'ONNX_SPAN_X2_EFFECT_ID'],
  [/ONNX_SPAN_X2_EFFECT_ID/g, 'ONNX_SPAN_X2_EFFECT_ID'],
  [/onnxSpanX2Loader/g, 'onnxSpanX2Loader'],
  [/onnxSpanX2Loader/g, 'onnxSpanX2Loader'],
  [/compileOnnxEffect/g, 'compileOnnxEffect'],
  [/compileOnnxEffect/g, 'compileOnnxEffect'],
  [/onnxEffectDescriptors/g, 'onnxEffectDescriptors'],
  [/onnxEffectDescriptors/g, 'onnxEffectDescriptors'],
  [/onnxBackend: AlgorithmBackend/g, 'onnxBackend: AlgorithmBackend'],
  [/onnxBackend/g, 'onnxBackend'],
  [/onnxBackend/g, 'onnxBackend'],
  [/buildOnnxBenchmarkItem/g, 'buildOnnxBenchmarkItem'],
  [/buildOnnxBenchmarkItem/g, 'buildOnnxBenchmarkItem'],
  [/resolveOnnxPreset/g, 'resolveOnnxPreset'],
  [/resolveOnnxPreset/g, 'resolveOnnxPreset'],
  [/OnnxEffectPayload/g, 'OnnxEffectPayload'],
  [/OnnxPipelinePass/g, 'OnnxPipelinePass'],
  [/onnxPresetTemplates/g, 'onnxPresetTemplates'],
  [/onnxPresetTemplates/g, 'onnxPresetTemplates'],
  [/createEffectReference/g, 'createEffectReference'],
  [/BenchmarkProfile/g, 'BenchmarkProfile'],
  [/PerformanceTier/g, 'PerformanceTier'],
  [/EffectReference/g, 'EffectReference'],
  [/CompileEffectContext/g, 'CompileEffectContext'],
  [/CompiledEffectNode/g, 'CompiledEffectNode'],
  [/PipelinePass/g, 'PipelinePass'],
  [/AlgorithmBackend/g, 'AlgorithmBackend'],
  [/EffectDescriptor/g, 'EffectDescriptor'],
  [/BenchmarkItem/g, 'BenchmarkItem'],
  [/OnnxBenchmarkOptions/g, 'OnnxBenchmarkOptions'],
  [/measureInference/g, 'measureInference'],
  [/summarizeBenchmarkTimings/g, 'summarizeBenchmarkTimings'],
  [/buildOnnxBenchmarkResult/g, 'buildOnnxBenchmarkResult'],
  [/onnxBenchmarkProfiles/g, 'onnxBenchmarkProfiles'],
  [/onnxBenchmarkProfiles/g, 'onnxBenchmarkProfiles'],
];

const FILES = [
  'src/onnx/onnx-registry.ts',
  'src/onnx/onnx-benchmark.ts',
  'src/core/effects/registry.ts',
  'src/core/effects/runtime-registry.ts',
  'src/core/gpu-benchmark.ts',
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

let touched = 0;
for (const f of FILES) {
  if (!fs.existsSync(f)) { console.log('MISSING', f); continue; }
  let c = fs.readFileSync(f, 'utf8');
  const before = c;
  for (const [re, to] of REMAP) c = c.replace(re, to);
  if (c !== before) { fs.writeFileSync(f, c); touched++; console.log('remapped', f.replace('src/', '')); }
}
console.log('remapped', touched, 'files to canonical onnx identifiers');

// 2) onnx-registry.ts: pure re-export whose names EXACTLY match onnx-backend.ts + onnx-benchmark.ts
const registryShim = `// ONNX effect descriptors + preset resolver (thin re-export of src/onnx/onnx-backend).
export {
  onnxBackendId,
  onnxBackendDisplayName,
  ONNX_SPAN_X2_EFFECT_ID,
  onnxSpanX2Loader,
  compileOnnxEffect,
  onnxEffectDescriptors,
  onnxBackend,
  buildOnnxBenchmarkItem,
  resolveOnnxPreset,
  OnnxEffectPayload,
  OnnxPipelinePass,
} from './onnx-backend';
export { onnxBenchmarkProfiles, measureInference, BenchmarkItem, OnnxBenchmarkOptions, summarizeBenchmarkTimings, buildOnnxBenchmarkResult } from './onnx-benchmark';
`;
fs.writeFileSync('src/onnx/onnx-registry.ts', registryShim);
console.log('onnx-registry.ts = pure re-export matching onnx-backend/onnx-benchmark names');

console.log('identifier canon pass complete');