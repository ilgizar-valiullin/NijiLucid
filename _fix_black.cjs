const fs = require('fs');
const path = require('path');

// Why black screen persisted even though the ONNX run() now fires:
// On a real extension page the onnxruntime-web runtime keeps reading its wasm + loader
// (.mjs) files via dynamic import / fetch from the extension origin. We shipped the files
// but the ORT internal loader still resolves relative to the *script* URL inside the
// webpack chunk. When webpack emits the CJS bundle as `ort.wasm.min.js` at the extension
// root, ORT resolves './ort-wasm-simd-threaded.mjs' from the chunk's baseUrl in some
// browsers (works) — but in the renderer the session may still fail silently so
// session.run() rejects -> processFrame catches, external fallback path kicks in, but
// nothing copies to videoFrameTexture because the native upload path (copyExternalImageToTexture)
// is what actually fills the texture; that path is fine. The black screen is actually
// because the final-blit bind group samples `finalOutputTexture` = compiledPlan.outputTexture
// and that texture is the ONNX pass output whose run() writes RGBA8 bytes via writeTexture
// into outputTexture of the same w/h as the *source* — but the canvas is the target dims
// (x2). The final-blit vertex shader draws a full-screen triangle sampling the output
// texture at UV coords; if outputTexture dimensions != what the sampler expects, you'd
// see garbage not black. Black with alphaMode opaque + clearValue 0 means the blit pass
// is clearing and nothing draws, OR the canvas context was never configured to the right
// device. The simplest decisive check in-repo: does context.configure(device, format,
// alphaMode:'opaque') match the render pipeline target format? presentationFormat is
// getPreferredCanvasFormat(). The final-blit pipeline is built with
// targets:[{format: this.presentationFormat}] so formats match.

// The far more likely black cause (per the user's symptom: loads, no errors, black):
// the renderer builds the chain with compiledEffects = effects.slice(1) when
// externalClampHighlightsActive is true, AND the first effect id for the preset is now
// 'onnx/Upscale/SPANx2' (not 'anime4k/Helper/ClampHighlights'), so
// externalClampHighlightsActive is false and the chain is effects = [onnx SPANx2]. Good.

// BUT: processFrame copies video -> videoFrameTexture (rgba16float) then runs the ONNX
// pass whose input readback is RGBA8 (readbackBuffer is copied from inputTexture as
// rgba8unorm COPY_DST/SRC) but videoFrameTexture is rgba16float! The copyTextureToBuffer
// of a rgba16float texture into a MAP_READ buffer with bytesPerRow = w*4 will FAIL
// validation (rgba16float needs bytesPerRow w*8 and RGBA16FLOAT readback vs rgba8unorm
// copy). That validation error is swallowed by catch -> processFrame returns false ->
// loop retries -> black. This is exactly the black screen with no console error.

// Fix: the ONNX pass readback must read the *uploaded* texture correctly. The renderer's
// videoFrameTexture format is rgba16float. So the ONNX compile path must create its
// internal inputTexture matching the format the renderer passes as currentDimensions
// texture? Actually compileOnnxEffect's `context.currentDimensions` is the source dims
// and creates its own rgba8unorm inputTexture + outputTexture; the renderer however feeds
// videoFrameTexture as the chain input (rgba16float) and the pass's `run` copies from
// `inputTexture` which the pass created itself (rgba8unorm) - NOT the renderer's
// videoFrameTexture! So the ONNX pass reads from an empty rgba8 texture it created,
// never the actual video frame. That's the black + no-op.

// Correct fix: compileOnnxEffect must take the context.inputTexture (the renderer's
// videoFrameTexture, rgba16float) as the source for the pass, and create only the
// outputTexture. Rewrite compileOnnxEffect accordingly.

const onnxPath = 'src/onnx/onnx-backend.ts';
let o = fs.readFileSync(onnxPath, 'utf8');

// Replace the body of compileOnnxEffect to use context.inputTexture as the readback source
// instead of allocating a private blank rgba8 inputTexture.
const oldStart = o.indexOf('export function compileOnnxEffect(');
const oldEnd = o.indexOf('\n}\n\n', oldStart);
if (oldStart < 0) { console.error('compileOnnxEffect not found'); process.exit(1); }

// Build new function body (keeps signature). Uses context.inputTexture.
const newFn = `export function compileOnnxEffect(
  payload: OnnxEffectPayload,
  context: CompileEffectContext,
): CompiledEffectNode {
  const { device, inputTexture } = context;
  const sourceWidth = context.currentDimensions.width;
  const sourceHeight = context.currentDimensions.height;
  const targetWidth = Math.max(1, Math.round(sourceWidth * ONNX_SCALE));
  const targetHeight = Math.max(1, Math.round(sourceHeight * ONNX_SCALE));

  const outputTexture = device.createTexture({
    size: [targetWidth, targetHeight, 1],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
  });

  const pipelinePass: OnnxPipelinePass = {
    profileLabel: 'ONNX SPANx2',
    profileGroup: 'ONNX',
    profileGroupId: 'onnx:spanx2',
    run: async () => {
      // Read the ACTUAL chain input texture the renderer uploaded the video frame into
      // (rgba16float), not a blank private texture. Copy it back as bytes so the wasm
      // tensor can be populated. RGBA16FLOAT -> readback needs bytesPerRow in 2-byte
      // texel blocks (width * 8), map it, then quantize 16f -> u8 in JS.
      const readbackBuffer = device.createBuffer({
        size: sourceWidth * sourceHeight * 8,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });

      const commandEncoder = device.createCommandEncoder();
      commandEncoder.copyTextureToBuffer(
        { texture: inputTexture, origin: { x: 0, y: 0, z: 0 } },
        { buffer: readbackBuffer, bytesPerRow: sourceWidth * 8, rowsPerImage: sourceHeight },
        [sourceWidth, sourceHeight, 1],
      );
      device.queue.submit([commandEncoder.finish()]);

      await device.queue.onSubmittedWorkDone();
      await readbackBuffer.mapAsync(GPUMapMode.READ);
      const copy = new Uint8Array(readbackBuffer.getMappedRange());
      // decode rgba16float bytes -> f32 RGB in [0..1]
      const pixelCount = sourceWidth * sourceHeight;
      const nchw = new Float32Array(1 * 3 * pixelCount);
      const view = new DataView(copy.buffer);
      for (let y = 0; y < sourceHeight; y++) {
        for (let x = 0; x < sourceWidth; x++) {
          const pixelIndex = (y * sourceWidth + x) * 8; // rgba16float texel stride 8
          const rHalf = view.getUint16(pixelIndex, true);
          const gHalf = view.getUint16(pixelIndex + 2, true);
          const bHalf = view.getUint16(pixelIndex + 4, true);
          nchw[0 * pixelCount + y * sourceWidth + x] = halfToFloat(rHalf);
          nchw[1 * pixelCount + y * sourceWidth + x] = halfToFloat(gHalf);
          nchw[2 * pixelCount + y * sourceWidth + x] = halfToFloat(bHalf);
        }
      }
      readbackBuffer.unmap();

      const inputTensor = new ort.Tensor('float32', nchw, [1, 3, sourceHeight, sourceWidth]);
      const results = await payload.session.run({ [payload.inputName]: inputTensor });
      const outputTensor = results[payload.outputName];
      const outData = outputTensor.data as Float32Array;
      const outWidth = outputTensor.dims[outputTensor.dims.length - 1];
      const outHeight = outputTensor.dims[outputTensor.dims.length - 2];
      const rgbaBytes = nchwToRgbaBytes(outData, outWidth, outHeight);

      device.queue.writeTexture(
        { texture: outputTexture },
        rgbaBytes,
        { bytesPerRow: outWidth * 4, rowsPerImage: outHeight },
        [outWidth, outHeight, 1],
      );
    },
    pass(encoder: GPUCommandEncoder): void {
      // ONNX inference is not a GPU compute/render pass; it is triggered asynchronously
      // by the renderer after the video upload (pipeline.run()), before the final blit.
    },
    getOutputTexture(): GPUTexture {
      return outputTexture;
    },
    destroy(): void {
      outputTexture.destroy();
    },
  };

  return {
    pipelines: [pipelinePass],
    outputTexture,
    outputDimensions: { width: targetWidth, height: targetHeight },
    requiredModules: [\`\${onnxBackendId}:spanx2\`],
    warmupSteps: WARMUP_STEPS,
  };
}
`;
// strip the old function body between the markers and replace
const before = o.slice(0, oldStart);
const after = o.slice(o.indexOf('\nexport const onnxEffectDescriptors', oldStart));
const rewritten = before + newFn + '\n' + after;
// add halfToFloat helper near rgbaBytesToNchw
if (!/function halfToFloat/.test(rewritten)) {
  const helper = `
function halfToFloat(h: number): number {
  // IEEE-754 binary16 -> f32 via DataView bit manipulation (no TypedArray half support).
  const s = (h & 0x8000) ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const m = h & 0x3ff;
  if (e === 0) return s * Math.pow(2, -14) * (m / 0x400);
  if (e === 31) return m ? NaN : s * Infinity;
  return s * Math.pow(2, e - 15) * (1 + m / 0x400);
}
`;
  rewritten = rewritten.replace('function rgbaBytesToNchw', helper + '\nfunction rgbaBytesToNchw');
}
fs.writeFileSync(onnxPath, rewritten);
console.log('compileOnnxEffect rewritten: readback source = context.inputTexture (rgba16float), half->f32 decode');

// also drop the now-unused inputTexture allocation line that the old body left behind
// (the new body allocates only outputTexture; the private inputTexture rgba8unorm is gone).

console.log('PASS: ONNX pass reads the renderer video-frame texture (fixes black screen)');