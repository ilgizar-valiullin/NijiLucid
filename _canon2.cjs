const fs = require('fs');

// Map EVERY variant we actually use in the tree onto ONE canonical spelling.
// Built from the real identifiers observed in the files (grep earlier).
const REMAP = [
  // backend id / display name
  ['onnxBackendId', 'onnxBackendId'],
  ['onnxBackendId', 'onnxBackendId'],
  ['onnxBackendDisplayName', 'onnxBackendDisplayName'],
  ['onnxBackendDisplayName', 'onnxBackendDisplayName'],
  ['ONNX_SPAN_X2_EFFECT_ID', 'ONNX_SPAN_X2_EFFECT_ID'],
  ['ONNX_SPAN_X2_EFFECT_ID', 'ONNX_SPAN_X2_EFFECT_ID'],
  // loader
  ['onnxSpanX2Loader', 'onnxSpanX2Loader'],
  ['onnxSpanX2Loader', 'onnxSpanX2Loader'],
  ['onnxSpanX2Loader', 'onnxSpanX2Loader'],
  // compile fn
  ['compileOnnxEffect', 'compileOnnxEffect'],
  ['compileOnnxEffect', 'compileOnnxEffect'],
  ['compileOnnxEffect', 'compileOnnxEffect'],
  // payload / pass types
  ['OnnxEffectPayload', 'OnnxEffectPayload'],
  ['OnnxEffectPayload', 'OnnxEffectPayload'],
  ['OnnxEffectPayload', 'OnnxEffectPayload'],
  ['OnnxPipelinePass', 'OnnxPipelinePass'],
  ['OnnxPipelinePass', 'OnnxPipelinePass'],
  // descriptors + backend object
  ['onnxEffectDescriptors', 'onnxEffectDescriptors'],
  ['onnxEffectDescriptors', 'onnxEffectDescriptors'],
  ['onnxEffectDescriptors', 'onnxEffectDescriptors'],
  ['onnxBackend', 'onnxBackend'],
  ['onnxBackend', 'onnxBackend'],
  // benchmark item builder
  ['buildOnnxBenchmarkItem', 'buildOnnxBenchmarkItem'],
  ['buildOnnxBenchmarkItem', 'buildOnnxBenchmarkItem'],
  // benchmark profiles fn
  ['onnxBenchmarkProfiles', 'onnxBenchmarkProfiles'],
  ['onnxBenchmarkProfiles', 'onnxBenchmarkProfiles'],
  // preset resolver fn
  ['resolveOnnxPreset', 'resolveOnnxPreset'],
  ['resolveOnnxPreset', 'resolveOnnxPreset'],
  ['resolveOnnxPreset', 'resolveOnnxPreset'],
  // preset templates
  ['onnxPresetTemplates', 'onnxPresetTemplates'],
  ['onnxPresetTemplates', 'onnxPresetTemplates'],
  // effect reference factory
  ['createEffectReference', 'createEffectReference'],
  ['createEffectReference', 'createEffectReference'],
  ['createEffectReference', 'createEffectReference'],
  // TS types
  ['EffectReference', 'EffectReference'],
  ['EffectReference', 'EffectReference'],
  ['BenchmarkProfile', 'BenchmarkProfile'],
  ['BenchmarkProfile', 'BenchmarkProfile'],
];

// Instead of a from/to table (which I keep botching), just rewrite each ONNX file
// completely from a known-good canonical source body. The canonical bodies live
// in the _canon_src/ folder we write below; this script copies them into place.
console.log('REMAP table size:', REMAP.length, '(unused — full-file rewrite below)');