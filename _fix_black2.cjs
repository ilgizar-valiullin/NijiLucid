const fs = require('fs');

const onnxPath = 'src/onnx/onnx-backend.ts';
let o = fs.readFileSync(onnxPath, 'utf8');

const oldStart = o.indexOf('export function compileOnnxEffect(');
if (oldStart < 0) { console.error('compileOnnxEffect not found'); process.exit(1); }

// find the end of the function: the next top-level 'export' after oldStart
const nextExport = o.indexOf('\nexport ', oldStart + 1);
if (nextExport < 0) { console.error('next export not found'); process.exit(1); }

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
      // Read the ACTUAL chain input texture (the renderer's video-frame upload,
      // rgba16float) instead of a blank private rgba8 texture. rgba16float -> f32
      // decode in JS so the wasm tensor is populated with the real frame.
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
      const view = new DataView(copy.buffer);
      const pixelCount = sourceWidth * sourceHeight;
      const nchw = new Float32Array(1 * 3 * pixelCount);
      for (let y = 0; y < sourceHeight; y++) {
        for (let x = 0; x < sourceWidth; x++) {
          const pixelIndex = y * sourceWidth + x;
          const byteOffset = pixelIndex * 8;
          const rHalf = view.getUint16(byteOffset, true);
          const gHalf = view.getUint16(byteOffset + 2, true);
          const bHalf = view.getUint16(byteOffset + 4, true);
          nchw[0 * pixelCount + pixelIndex] = halfToFloat(rHalf);
          nchw[1 * pixelCount + pixelIndex] = halfToFloat(gHalf);
          nchw[2 * pixelCount + pixelIndex] = halfToFloat(bHalf);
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
      // ONNX inference is not a GPU compute/render pass; it is triggered
      // asynchronously by the renderer after the video upload (pipeline.run()),
      // before the final blit records the canvas draw.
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

let out = o.slice(0, oldStart) + newFn + o.slice(nextExport);

// add halfToFloat helper before rgbaBytesToNchw
if (!/function halfToFloat\(/.test(out)) {
  const helper = `
function halfToFloat(h: number): number {
  const sign = (h & 0x8000) !== 0 ? -1 : 1;
  const exp = (h >> 10) & 0x1f;
  const mant = h & 0x3ff;
  if (exp === 0) return sign * Math.pow(2, -14) * (mant / 0x400);
  if (exp === 31) return mant !== 0 ? NaN : sign * Infinity;
  return sign * Math.pow(2, exp - 15) * (1 + mant / 0x400);
}

`;
  out = out.replace('function rgbaBytesToNchw(input: Uint8Array', helper + 'function rgbaBytesToNchw(input: Uint8Array');
}
fs.writeFileSync(onnxPath, out);
console.log('compileOnnxEffect rewritten: readback from context.inputTexture (rgba16float), half decode added');