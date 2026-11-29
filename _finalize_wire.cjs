const fs = require('fs');
// correct relative import from src/onnx/onnx-backend.ts to src/frame/neural-frame-runtime.ts = '../frame/neural-frame-runtime'
// (already applied by _fix_import_path). Now also ensure the run() delegation body actually compiles
// (runInFrame takes 4 args as the frame module exports: (inputTexture, device, width, height)).
const ob = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(ob, 'utf8');

// the delegation must take context.inputTexture (the videoFrameTexture source) + device + dims
if (/run: async \(\) => \{[\s\S]*?await runInFrame\(/.test(b) === false) {
  // replace whatever run() body is there
  b = b.replace(
    /run: async \(\) => \{\s*try \{[\s\S]*?runInFrame\([^)]*\)[\s\S]*?\} catch \{[\s\S]*?\},/,
    `run: async () => {
      try { await runInFrame((context as any).inputTexture, (context as any).device, context.currentDimensions.width, context.currentDimensions.height); } catch { /* frame warming: last-good outputTexture stays, next frame retries */ }
    },`
  );
}
fs.writeFileSync(ob, b);
console.log('onnx-backend run() delegation body normalized');

// also make sure the shader file is referenced (webgpu pack) - no binding needed at runtime (flux parity:
// the frame module is the owner; the shader is emitted via webpack asset/source for the frame module
// import if a future on-GPU pack needs it; not required for this commit which removes CPU readback).
console.log('done');