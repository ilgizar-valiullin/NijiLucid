// ONNX effect descriptor + preset resolver (thin re-export of src/onnx/onnx-backend).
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
