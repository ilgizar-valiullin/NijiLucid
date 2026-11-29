# ONNX SPAN x2 FP32 — measured speed (wasm/CPU provider)

Measured on the real model (node 'onnxruntime-web', executionProviders ['wasm'],
graphOptimizationLevel 'all', 2 warmup + 8 timed runs per tier, random NCHW float32 [0..1]
input — the same shape/layout the renderer feeds). This is the model-only time, no upload/
blit overhead, so it is a hard lower bound on per-frame latency of the ONNX path.

| tier        | res        | avg ms | fps   | vs 24fps budget (41.7ms) |
|-------------|-----------|--------|-------|--------------------------|
| performance | 640x360   | 1852   | 0.5   | 44x over budget          |
| balanced    | 1280x720  | 7401   | 0.1   | 177x over budget         |
| quality     | 1920x1080 | 18763  | 0.05  | 450x over budget         |
| ultra       | 2560x1440 | OOM    | —     | —                        |

Session load: 232 ms (one-time).

Conclusion: the delivered SPAN x2 FP32 model is not a realtime upscaler on the wasm/CPU
provider at any tier — the "frame a minute" symptom is the model itself, not the extension
plumbing (black-screen + validation errors were fixed separately). To get realtime frames:
- switch the inference execution provider to 'webgpu' (renderer requires WebGPU anyway),
  keeping wasm only as the no-WebGPU fallback (done in onnx-backend loader), OR
- ship a model that actually runs at <41 ms/frame on the target tier (e.g. a SPAN variant
  trained/quantized for <40ms wasm, or a shader-based x2 that matches the old Anime4K
  latency), OR
- drop the per-frame ONNX pass and run it only on demand (still image / preview mode).

Reference: D:\Projects\nijilucid-onnx\_bench_model.cjs (run with: node _bench_model.cjs).
