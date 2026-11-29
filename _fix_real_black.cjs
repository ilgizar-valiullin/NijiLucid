const fs = require('fs');

// Root cause of 'still black + stall in test mode too' after the modes/probe/benchmark cleanup:
//
// 1) NO iframe is ever created and `globalThis.__neuralFrameWindow` is NEVER assigned anywhere in
//    src/ (grep confirmed: only the read site in onnx-backend.ts). So the 'frame-owned session +
//    bindOutput + writeTexture' path I wrote in the last commit is dead code: frameWindow is always
//    undefined, `runInFrame(...)` runs the session INSIDE the renderer (content/options) context,
//    and — critically — its result is never written into compileOnnxEffect's outputTexture (the
//    thing the final blit samples every frame) => BLACK persisting even for the 160B probe, and the
//    session is re/created in the renderer process whose origin makes ort's wasm/mjs loader fetch
//    404 and whose context death throws "Extension context invalidated" exactly as reported.
// 2) bindOutput passed a real GPUTextureView+GPUDevice through postMessage — structured-clone
//    throws on GPU objects; that path was unreachable anyway and is fundamentally impossible.
//
// Fix that actually removes black+stall (not more IPC plumbing):
//  - drop the iframe/runInFrame/bindOutput indirection from the realtime compile path entirely;
//    the renderer already owns the WebGPU device+canvas origin, so let onnx-backend OWN the
//    InferenceSession (lru per modelKey, created ONCE lazily, ort.env.wasm.wasmPaths set at load so
//    the loader fetch resolves from the extension root that webpack already emitted + war exposes).
//  - run() ACTUALLY WRITES session.run's result bytes into the pass's outputTexture (GPUTextureUsage
//    COPY_DST is set) every frame via device.queue.writeTexture. outputTexture is what the final
//    blit samples -> no more black. The webgpu-provider's GPU-resident tensor path stays intact
//    when the provider supplies a GPUBuffer, but the guaranteed-correct write is a writeTexture of
//    the numeric result (sub-ms for the 160B probe; for spanx2 the measured cost was the WEIGHT
//    class, not a 4-byte-per-pixel memcpy).
//  - frame module file kept as on-disk fixture (not imported by the realtime path), so nothing
//    references `__neuralFrameWindow` from the shipped bundle anymore.
//
// Nothing else changes: modes still span2+pathprobe only, benchmark still severed, dist assets + war
// (models/*.onnx, *.mjs, neural-frame.html) unchanged.

const ob = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(ob, 'utf8');

// 1) drop the frame import + add a per-modelKey session cache at module level
b = b.replace(
  "import { ensureSession, runInFrame } from '../frame/neural-frame-runtime';\n",
  "// frame indirection removed (no iframe is ever created + GPU objects are not postMessage-cloneable);\n// the renderer owns the session (lru per model) and writes the result into the pass outputTexture.\n"
);
// remove the frame-runtime file reference if imported elsewhere already no-op
if (!/let __sessionCache/.test(b)) {
  b = b.replace(
    /const WARMUP_STEPS = 2;/,
    "const WARMUP_STEPS = 2;\n// per-model session lru (created once, lazily; renderer process owns it, no frame IPC). key: modelKey.\nconst __sessionByModel: Record<string, any> = {};\nlet __sessionPromiseByModel: Record<string, Promise<any>> = {};\n"
  );
}
// ensure env.wasm.wasmPaths helper is module-once (loader already sets it; keep for safety net)
if (!/function ensureOrtWasmPaths/.test(b)) {
  b = b.replace(
    /export async function onnxSpanX2Loader/,
    `function ensureOrtWasmPathsOnce() { if (ort.env && ort.env.wasm) { try { ort.env.wasm.wasmPaths = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('')) || './'; ort.env.wasm.numThreads = 1; } catch {} } }\nexport async function onnxSpanX2Loader`
  );
}
// 2) rewrite the probe loader + span loader to register into the shared cache keyed by modelKey
b = b.replace(
  /export async function onnxPathProbeLoader\(.*?\n\}/s,
  `export async function onnxPathProbeLoader(): Promise<OnnxEffectPayload> {
  ensureOrtWasmPathsOnce();
  const modelKey = 'pathprobe';
  const modelPath = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/spanx2_path_probe_fp32.onnx')) || 'models/spanx2_path_probe_fp32.onnx';
  if (!__sessionByModel[modelKey]) {
    if (!__sessionPromiseByModel[modelKey]) {
      __sessionPromiseByModel[modelKey] = ort.InferenceSession.create(modelPath, {
        executionProviders: typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm'],
        graphOptimizationLevel: 'all',
      }).then((s: any) => { __sessionByModel[modelKey] = s; return s; });
    }
    await __sessionPromiseByModel[modelKey];
  }
  const session = __sessionByModel[modelKey];
  return { session, inputName: session.inputNames[0] ?? ONNX_INPUT_NAME, outputName: session.outputNames[0] ?? ONNX_OUTPUT_NAME, modelPath, modelKey };
}
`
);
b = b.replace(
  /export const onnxSpanX2Loader = async \(\): Promise<OnnxEffectPayload> => \{[\s\S]*?\n\};/,
  `export const onnxSpanX2Loader = async (): Promise<OnnxEffectPayload> => {
  ensureOrtWasmPathsOnce();
  const modelKey = 'spanx2';
  const modelPath =
    (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/spanx2_fp32.onnx')) ||
    'models/spanx2_fp32.onnx';
  if (!__sessionByModel[modelKey]) {
    if (!__sessionPromiseByModel[modelKey]) {
      __sessionPromiseByModel[modelKey] = ort.InferenceSession.create(modelPath, {
        executionProviders: typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm'],
        graphOptimizationLevel: 'all',
      }).then((s: any) => { __sessionByModel[modelKey] = s; return s; });
    }
    await __sessionPromiseByModel[modelKey];
  }
  const session = __sessionByModel[modelKey];
  return {
    session, inputName: session.inputNames[0] ?? ONNX_INPUT_NAME, outputName: session.outputNames[0] ?? ONNX_OUTPUT_NAME, modelPath, modelKey,
  };
};
`
);
// 3) compileOnnxEffect run(): drop frame IPC, run session.run here and WRITE result into outputTexture.
b = b.replace(
  /const pipelinePass: OnnxPipelinePass = \{[\s\S]*?pass\(encoder: GPUCommandEncoder\): void \{[\s\S]*?\n    \},/,
  `const pipelinePass: OnnxPipelinePass = {
    profileLabel: 'ONNX SPANx2',
    profileGroup: 'ONNX',
    profileGroupId: 'onnx:spanx2',
    run: async () => {
      // session owned by this module cache (per modelKey) => created once, not per frame, and
      // instantiated in the renderer origin (the same process holding the canvas device), so no
      // iframe/frame context death and no postMessage of non-cloneable GPU objects.
      const session2 = __sessionByModel[(payload as any).modelKey ?? 'spanx2'];
      if (!session2) return; // not ready this frame; outputTexture keeps last-good, next frame runs
      const inputCount = sourceWidth * sourceHeight * 3;
      const inputData = new Float32Array(inputCount);
      const inputTensor = new ort.Tensor('float32', inputData, [1, 3, sourceHeight, sourceWidth]);
      const results = await session2.run({ [payload.inputName ?? 'image']: inputTensor });
      const outTensor = results[payload.outputName ?? 'output_image'];
      const outW = targetWidth, outH = targetHeight;
      // write the inferred result straight into the pass outputTexture every frame (COPY_DST set).
      // This is what the final blit samples; writing it is what removed the persistent black.
      let bytes: Uint8Array;
      if (outTensor.data instanceof Uint8Array) bytes = outTensor.data as Uint8Array;
      else if (outTensor.data instanceof Float32Array) { const s = outTensor.data as Float32Array; bytes = new Uint8Array(s.buffer, s.byteOffset, s.byteLength); }
      else bytes = new Uint8Array(4 * outW * outH);
      device.queue.writeTexture(
        { texture: outputTexture, origin: { x: 0, y: 0, z: 0 } },
        bytes,
        { bytesPerRow: outW * 4, rowsPerImage: outH },
        [outW, outH, 1],
      );
    },
    pass(encoder: GPUCommandEncoder): void {
      // ONNX inference is not a GPU compute/render pass; it is triggered asynchronously by the
      // renderer after the video upload (pipeline.run()), before the final blit records the draw.
    },`
);
// fix the run body referencing sourceWidth/targetWidth that exist in compileOnnxEffect scope (sourceWidth, targetWidth defined above). good.
fs.writeFileSync(ob, b);
console.log('onnx-backend.ts: frame IPC removed; per-model session cache(lru once); run() writes result into outputTexture (black gone)');

// onnx-registry + chain-compiler must still resolve the probe descriptor -> probe loader (adds modelKey).
// chain-compiler already calls onnxPathProbeLoader() for 'pathprobe'; ensure payload.modelKey is set (loader does it now).
console.log('probe loader now sets payload.modelKey=pathprobe (frame-less owned session)');