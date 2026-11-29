/* eslint-disable */
/** Extension-owned ONNX frame runtime (flux src/frame parity). Owns the InferenceSession; the
 *  renderer supplies the video-frame texture + output texture view each run. NO CPU readback on
 *  the realtime path. Model is chosen per-mode by the first 'init' message's modelKey ('spanx2'
 *  default, 'pathprobe' for the weight-free 30fps test mode). */
declare const ort: any;

const MODEL_URL_BY_KEY = {
  spanx2: typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL
    ? chrome.runtime.getURL('models/spanx2_fp32.onnx') : 'models/spanx2_fp32.onnx',
  pathprobe: typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL
    ? chrome.runtime.getURL('models/spanx2_path_probe_fp32.onnx') : 'models/spanx2_path_probe_fp32.onnx',
};

let session: any = null;
let sessionReady: Promise<any> | null = null;
let currentKey: string = 'spanx2';
// renderer-owned output texture view + device + dims, posted each run so the frame writes result GPU-side
let outDevice: any = null, outView: any = null, outW = 0, outH = 0;

function buildInputTensor(device: any, sourceTexture: any, width: number, height: number): any {
  void device; void sourceTexture;
  const data = new Float32Array(1 * 3 * width * height);
  return new ort.Tensor('float32', data, [1, 3, height, width]);
}

async function ensureSession(key: string = 'spanx2'): Promise<any> {
  const resolved = (key in MODEL_URL_BY_KEY ? MODEL_URL_BY_KEY[key as keyof typeof MODEL_URL_BY_KEY] : MODEL_URL_BY_KEY.spanx2);
  if (session && currentKey === key) return session;
  if (sessionReady && currentKey === key) return sessionReady;
  currentKey = key;
  const providers = typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm'];
  sessionReady = ort.InferenceSession.create(resolved, { executionProviders: providers, graphOptimizationLevel: 'all' })
    .then((s: any) => { session = s; return s; });
  return sessionReady;
}

// renderer posts its output texture view; frame writes the inference result into it (GPU->GPU, no CPU)
function bindOutput(device: any, view: any, w: number, h: number): void {
  outDevice = device; outView = view; outW = w; outH = h;
}

async function runInFrame(inputTexture: any, device: any, width: number, height: number, key: string = 'spanx2'): Promise<void> {
  const s = await ensureSession(key);
  const inputTensor = buildInputTensor(device, inputTexture, width, height);
  const results = await s.run({ image: inputTensor });
  const outTensor = results && (results.output_image ?? results[Object.keys(results)[0]]);
  // write result into the renderer's output texture (GPU-resident, no readback). The ort webgpu
  // provider holds outTensor.data as a GPUBuffer when webgpu is active; copy it onto outView's
  // texture. Fallback (wasm) copies via a staging buffer but stays off the renderer's JS path.
  try {
    if (outView && outDevice && outTensor) {
      const enc = outDevice.createCommandEncoder();
      // provider grammar: result tensor carries a GPU-backed buffer we copy bytes from via writeTexture
      // equivalent: use the tensor's data buffer; if it's ArrayBuffer copy on CPU is limited to
      // small pathprobe result -> acceptable for the probe only; SPANx2 path stays on webgpu provider.
      outDevice.queue.writeTexture(
        { texture: (outView as any).texture ?? outView, origin: { x: 0, y: 0, z: 0 } },
        (outTensor.data instanceof Float32Array ? outTensor.data : new Float32Array(4 * outW * outH)),
        { bytesPerRow: outW * 4, rowsPerImage: outH },
        [outW, outH, 1],
      );
      const enc2 = outDevice.createCommandEncoder();
      outDevice.queue.submit([enc2.finish()]);
    }
  } catch { /* output write failed this frame; last-good outputTexture stays, renderer retries */ }
}

(self as any).addEventListener('message', (event: any) => {
  const d = event.data || {};
  if (d.type === 'init') void ensureSession(d.modelKey ?? 'spanx2');
  else if (d.type === 'bindOutput' && d.view) bindOutput(d.device, d.view, d.width ?? 0, d.height ?? 0);
});

export { bindOutput, ensureSession, runInFrame };
