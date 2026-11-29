const fs = require('fs');

const rendPath = 'src/core/renderer/index.ts';
let rend = fs.readFileSync(rendPath, 'utf8');

// The videoFrameTexture is the source of the ONNX pass's copyTextureToBuffer readback
// (rgba16float -> MAP_READ for the wasm tensor). copyTextureToBuffer requires
// GPUTextureUsage.COPY_SRC on the source texture, which the original flags lacked:
//   GPUTextureUsage.TEXTURE_BINDING | COPY_DST | RENDER_ATTACHMENT
// Add COPY_SRC so the ONNX backend's readback validates on every adapter.
const oldUsage = `GPUTextureUsage.TEXTURE_BINDING | // можно как шейдерный вход
        GPUTextureUsage.COPY_DST |        // можно как копируемое место назначения
        GPUTextureUsage.RENDER_ATTACHMENT, // можно как цель рендеринга`;
const newUsage = `GPUTextureUsage.TEXTURE_BINDING | // шейдерный вход цепочки эффектов + семпл блюпа
        GPUTextureUsage.COPY_DST |        // аплоад кадра (copyExternalImageToTexture / external pass)
        GPUTextureUsage.COPY_SRC |        // ONNX readback: copyTextureToBuffer(видео-кадр -> MAP_READ)
        GPUTextureUsage.RENDER_ATTACHMENT, // external-texture fused Clamp pass target`;

if (rend.includes(oldUsage)) {
  rend = rend.replace(oldUsage, newUsage);
  console.log('renderer videoFrameTexture usage: COPY_SRC added (exact block match)');
} else if (/videoFrameTexture = this\.device\.createTexture\(\{[\s\S]*?GPUTextureUsage\.TEXTURE_BINDING/.test(rend)) {
  // fallback: insert COPY_SRC line right after the COPY_DST line inside createResources videoFrameTexture
  rend = rend.replace(
    /(this\.videoFrameTexture = this\.device\.createTexture\(\{[\s\S]*?GPUTextureUsage\.COPY_DST \| \/\/[^\\n]*\n)/,
    (_, m) => m.replace('GPUTextureUsage.COPY_DST |', "GPUTextureUsage.COPY_DST |\n        GPUTextureUsage.COPY_SRC | // ONNX readback source")
  );
  console.log('renderer videoFrameTexture usage: COPY_SRC inserted via fallback regex');
} else {
  console.error('videoFrameTexture usage block not found');
  process.exit(1);
}

fs.writeFileSync(rendPath, rend);

// Defensive belt: the ONNX pass itself should not silently skip if COPY_SRC ever
// disappears again — but the validator message is enough; no code change needed there.
// Also add COPY_SRC to the compiled-plan outputTexture usage in case a downstream pass
// ever copies from it (chain-compiler creates it with COPY_DST|TEXTURE_BINDING|RENDER_ATTACHMENT).
const chainPath = 'src/core/effects/chain-compiler.ts';
let chain = fs.readFileSync(chainPath, 'utf8');
const oldOutUsage = /usage:\s*GPUTextureUsage\.COPY_DST \| GPUTextureUsage\.TEXTURE_BINDING \| GPUTextureUsage\.RENDER_ATTACHMENT/;
if (oldOutUsage.test(chain) && !/COPY_SRC/.test(chain)) {
  const i = chain.search(oldOutUsage);
  chain = chain.slice(0, i) + 'usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT' + chain.slice(i + chain.slice(i).split('\n')[0].length);
  fs.writeFileSync(chainPath, chain);
  console.log('chain-compiler outputTexture usage: COPY_SRC added (defensive)');
} else {
  console.log('chain-compiler: outputTexture already has COPY_SRC or pattern differs');
}
console.log('COPY_SRC fix applied');