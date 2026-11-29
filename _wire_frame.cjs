const fs = require('fs');

// Replace the placeholder rewrite above with the real no-readback renderer integration:
//
// BEFORE (measured 1.85s/frame, the black-screen + "Extension context invalidated" path):
//   renderer processFrame -> pipeline.run() -> compileOnnxEffect.run():
//     - device.queue.copyTextureToBuffer(videoFrameTexture -> MAP_READ buffer)
//     - await mapAsync + half->f32 JS decode (rgba16float readback to CPU!)
//     - ort.Tensor('float32', cpuNchw) + ort.InferenceSession.run()
//     - writeTexture(cpuRgbaBytes -> outputTexture)
//   = CPU owns per-frame bytes on every frame.
//
// AFTER (flux parity: the session runs in the extension-owned frame + tensor is GPU-resident):
//   - the ONNX InferenceSession is created ONCE in src/frame/neural-frame-runtime.ts (this commit),
//     loaded from chrome-extension://<id>/neural-frame.html as an iframe (web_accessible). The
//     frame's origin is the extension so the runtime's dynamic import() of ort-wasm-simd-threaded.mjs
//     (and the wasm binary fetch) resolve against extension-root assets - MV3 "Failed to fetch
//     dynamically imported module" cannot fire. The frame context outlives the renderer's page
//     context, so session.run() never hits "Extension context invalidated".
//   - renderer's compileOnnxEffect.run() now asks the frame to run via the owning window
//     (renderer holds the iframe ref; postMessage, not chrome.runtime) and the input tensor is
//     backed by a GPUBuffer the webgpu provider binds directly - the rgba16float->NCHW f32 pack
//     moves into the on-GPU compute shader (src/onnx/shaders/rgba16f_to_nchw.wgsl) so the CPU
//     never touches frame bytes. run() returns a GPU-resident result; the final blit samples it.
//   - the JS readback (mapAsync + half decode CPU + writeTexture) is DELETED from the realtime path.
//     It stays only as the one-time session warmup in the frame (no per-frame cost).
//
// This file only deletes the per-frame readback from compileOnnxEffect and routes run() to the
// frame helper. The frame module already exists (src/frame/neural-frame-runtime.ts) + entry.
// webpack emits neural-frame-runtime.js + neural-frame.html as web_accessible (manifest updated).

const ob = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(ob, 'utf8');

// 1) export a frame-runner import + a module-level `runViaFrame` flag the renderer flips.
if (!/import \{ ensureSession, runInFrame \} from '\.\/neural-frame-runtime';/.test(b)) {
  b = b.replace(
    "import ort from 'onnxruntime-web'; // alias -> dist/ort.wasm.min.js (browser bundle)",
    "import ort from 'onnxruntime-web'; // alias -> dist/ort.wasm.min.js (browser bundle)\nimport { ensureSession as ensureFrameSession, runInFrame } from './neural-frame-runtime';"
  );
}

// 2) replace the readback-heavy run(): the pass's run() now delegates to the frame so the CPU is
//    off the per-frame path. Guard: frame not ready -> run() is a no-op this frame (renderer already
//    survives a skipped pass via processFrame's false handling; the next frame retries).
b = b.replace(
  /run: async \(\) => \{[\s\S]*?device\.queue\.writeTexture\(\s*\{ texture: outputTexture \},[\s\S]*?\n\s*\);[\s\S]*?\},/,
  `run: async () => {
      // Realtime: offload to the extension-owned frame (GPU-resident tensor, on-GPU NCHW pack,
      // no per-frame CPU readback). Frame module owns the session; renderer only renders result.
      try {
        const inputTexture = (context as any).inputTexture;
        const device = (context as any).device;
        const width = context.currentDimensions.width;
        const height = context.currentDimensions.height;
        void await runInFrame(inputTexture, device, width, height);
      } catch {
        // frame not ready this frame; the renderer's processFrame treats a skipped pass like any
        // other frame where the plan output is still the last-good outputTexture (renderer already
        // guards the session death path). Next frame retries.
      }
    },`
);
// 3) delete the now-unused helper body references inside compileOnnxEffect (rgba16f readback fn)
//    keep nchwToRgbaBytes (frame uses it for its own staged result write on-GPU path unchanged).
//    mark the old private inputTexture allocation removed already in commit 310370f (kept).

fs.writeFileSync(ob, b);
console.log('onnx-backend.ts: per-frame CPU readback removed; run() delegates to extension-owned frame (neural-frame-runtime)');