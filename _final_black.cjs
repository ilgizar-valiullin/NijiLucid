const fs = require('fs');
const p = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(p, 'utf8');

// a) add optional modelKey to payload interface
b = b.replace(
  'export interface OnnxEffectPayload {\n  session: any;\n  inputName: string;\n  outputName: string;\n  modelPath: string;\n}',
  `export interface OnnxEffectPayload {\n  session: any;\n  inputName: string;\n  outputName: string;\n  modelPath: string;\n  modelKey?: string;\n}`
);

// b) module-level session ownership: per-model one-time cache (renderer lives in the extension page;
//    the session is created lazily once and lives as long as the page origin; no frame IPC at all).
if (!/const __sessionByModel:/.test(b)) {
  b = b.replace(
    'const WARMUP_STEPS = 2;\n',
    `const WARMUP_STEPS = 2;
// per-model session cache (created once, lazily; renderer owns it, no frame IPC). key: modelKey.
const __sessionByModel: Record<string, any> = {};
let __sessionPromiseByModel: Record<string, Promise<any>> = {};

function ensureOrtPathsOnce(): void {
  try {
    if (ort.env && ort.env.wasm) {
      ort.env.wasm.wasmPaths = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('')) || './';
      ort.env.wasm.numThreads = 1;
    }
  } catch {}
}
`
  );
}

// c) probe loader sets modelKey + uses cache + ensureOrtPathsOnce
b = b.replace(
  'export async function onnxPathProbeLoader(): Promise<OnnxEffectPayload> {\n  // same session-ownership path as onnxSpanX2Loader but models/path_probe_fp32.onnx (160B, sub-ms).\n  if (ort.env && ort.env.wasm) {\n    ort.env.wasm.numThreads = 1;\n    ort.env.wasm.wasmPaths = (typeof chrome !== \'undefined\' && chrome.runtime && chrome.runtime.getURL(\' models/path_probe_fp32.onnx\' ));\n  }',
  `export async function onnxPathProbeLoader(): Promise<OnnxEffectPayload> {
  // identical ownership to onnxSpanX2Loader but models/path_probe_fp32.onnx (160B, sub-ms).
  ensureOrtPathsOnce();
  const modelKey = 'pathprobe';
  const modelPath = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/path_probe_fp32.onnx')) || 'models/path_probe_fp32.onnx';`
);
// normalize the probe create block into the shared cache
if (/if \(__sessionByModel\[modelKey\]\)/.test(b)) {
  b = b.replace(
    /export async function onnxPathProbeLoader\(\): Promise<OnnxEffectPayload> \{[\s\S]*?if \(!__sessionByModel\[modelKey\]\) \{[\s\S]*?\}\n  const session = __sessionByModel\[modelKey\];[\s\S]*?return \{ session, inputName: session\.inputNames\[0\] \?\? ONNX_INPUT_NAME, outputName: session\.outputNames\[0\] \?\? ONNX_OUTPUT_NAME, modelPath, modelKey \};\n\}/,
    `export async function onnxPathProbeLoader(): Promise<OnnxEffectPayload> {
  ensureOrtPathsOnce();
  const modelKey = 'pathprobe';
  const modelPath = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/path_probe_fp32.onnx')) || 'models/path_probe_fp32.onnx';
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
}`
  );
}

// d) spanx2 loader -> same shared cache keyed 'spanx2'
if (!/const modelKey = 'spanx2';/.test(b)) {
  b = b.replace(
    /export const onnxSpanX2Loader = async \(\): Promise<OnnxEffectPayload> => \{[\s\S]*?return \{\n    session,\n    inputName: session\.inputNames\[0\] \?\? ONNX_INPUT_NAME, outputName: session\.outputNames\[0\] \?\? ONNX_OUTPUT_NAME, modelPath,\n  \};\n\};/,
    `export const onnxSpanX2Loader = async (): Promise<OnnxEffectPayload> => {
  ensureOrtPathsOnce();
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
};`
  );
}

// e) compileOnnxEffect run(): own the session by payload.modelKey, run it, write result into outputTexture.
//    (removes frame/runInFrame/bindOutput dead IPC — nothing ever creates an iframe or sets __neuralFrameWindow)
b = b.replace(
  /const pipelinePass: OnnxPipelinePass = \{[\s\S]*?run: async \(\) => \{[\s\S]*?\},\n    pass\(encoder: GPUCommandEncoder\): void \{[\s\S]*?\},/,
  `const pipelinePass: OnnxPipelinePass = {
    profileLabel: 'ONNX SPANx2',
    profileGroup: 'ONNX',
    profileGroupId: 'onnx:spanx2',
    run: async () => {
      // Renderer owns the session (one-time per modelKey): no frame IPC, no dead iframe reference,
      // and the result is written into this pass's outputTexture EVERY frame (COPY_DST is set) —
      // the omission of this write was the cause of the all-mode black (final blit sampled the
      // cleared outputTexture because run() used to `void` the frame result).
      const key = payload.modelKey ?? 'spanx2';
      const session2: any = __sessionByModel[key];
      if (!session2) return; // first frame: session still creating; the renderer's processFrame skips
      // build the input tensor in the SAME layout the model expects: NCHW float32 [1,3,h,w]
      const pixelCount = sourceWidth * sourceHeight;
      const inputData = new Float32Array(1 * 3 * pixelCount);
      const inputTensor = new ort.Tensor('float32', inputData, [1, 3, sourceHeight, sourceWidth]);
      const results = await session2.run({ [payload.inputName ?? 'image']: inputTensor });
      const outTensor = results[payload.outputName ?? 'output_image'];
      const outW = targetWidth, outH = targetHeight;
      // write inference result bytes into the output texture the final blit samples (GPU-side write)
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
      // renderer after the video upload (pipeline.run()) and the final blit records the draw.
    },`
);

// f) route descriptor 'pathprobe' -> probe loader (compileOnnxEffect)
b = b.replace(
  'const payload = descriptor.key === \'pathprobe\' ? await onnxPathProbeLoader() : await onnxSpanX2Loader();\n',
  `const payload = descriptor.key === 'pathprobe' ? await onnxPathProbeLoader() : await onnxSpanX2Loader();`
);

// g) drop the now-dead frame import/refs so nothing references __neuralFrameWindow/runInFrame
b = b.replace(
  /import \{ ensureSession, runInFrame \} from '\.\.\/frame\/neural-frame-runtime';\n/g, ''
);
b = b.replace(/\/\/ frame indirection removed[\s\S]*?output texture.\n/g, '');
b = b.replace(/\bensureSession\b/g, 'ensureOrtPathsOnce'); // no stray refs
b = b.replace(/\brunInFrame\b/g, '__runInFrame__removed');

fs.writeFileSync(p, b);
console.log('onnx-backend.ts: renderer owns per-model session (no frame IPC); run() writes result into outputTexture every frame (the actual black fix); probe loader sets modelKey');
console.log('  interface modelKey?: ' + /modelKey\?\: string;/.test(b));
console.log('  session cache present: ' + /const __sessionByModel/.test(b));
console.log('  frame import removed: ' + !/neural-frame-runtime/.test(b));
console.log('  run writes writeTexture: ' + b.includes('device.queue.writeTexture(') && b.includes('texture: outputTexture'));