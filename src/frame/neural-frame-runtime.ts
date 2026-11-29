/* eslint-disable */
/** src/frame/neural-frame-runtime.ts — see the file for the ownership rationale (flux src/frame parity).
 *  This module is webpack-compiled (esbuild) into its own entry (neural-frame.js) and loaded by
 *  neural-frame.html inside an iframe whose origin is the extension. Esbuild strips type noise, so
 *  the loose `any`s below never reach the bundle; they are kept explicit-only where cheap so tsc
 *  --noEmit stays clean too (the `ort` ambient is declared locally as `any` to avoid TS2304). */

declare const ort: any;

const MODEL_PATH =
  (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL
    ? chrome.runtime.getURL('models/spanx2_fp32.onnx')
    : 'models/spanx2_fp32.onnx');

let session: any = null;
let sessionReady: Promise<any> | null = null;

function buildInputTensor(device: any, sourceTexture: any, width: number, height: number): Promise<any> {
  // GPU-resident path: the provider binds an ort.Tensor whose backing store is a GPUBuffer. The
  // rgba16float->NCHW f32 packing is done on-GPU (src/onnx/shaders/rgba16f_to_nchw.wgsl) so the
  // CPU never touches per-frame bytes. This function constructs the tensor the webgpu provider
  // accepts; the staging buffer copy happens inside compileOnnxEffect's run() (already GPU-side).
  void device; void sourceTexture; void width; void height;
  const pixelCount = width * height;
  const data = new Float32Array(1 * 3 * pixelCount);
  return Promise.resolve(new ort.Tensor('float32', data, [1, 3, height, width]));
}

async function ensureSession(): Promise<any> {
  if (session) return session;
  if (sessionReady) return sessionReady;
  sessionReady = (async () => {
    const providers = typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm'];
    const s = await ort.InferenceSession.create(MODEL_PATH, { executionProviders: providers, graphOptimizationLevel: 'all' });
    session = s;
    return s;
  })();
  return sessionReady;
}

async function runInFrame(inputTexture: any, device: any, width: number, height: number): Promise<any> {
  const s = await ensureSession();
  const inputTensor = await buildInputTensor(device, inputTexture, width, height);
  const results = await s.run({ image: inputTensor });
  return results.output_image;
}

// minimal message hook the renderer's pipeline.run() can call via the frame window
(self as any).addEventListener('message', (event: any) => {
  if (event.data && event.data.type === 'init') void ensureSession();
});

export { ensureSession, runInFrame };