const fs = require('fs');
const c = fs.readFileSync('src/core/renderer/index.ts', 'utf8');

// find where the ONNX-compiled output texture format is decided and where the
// final-blit source texture binds (the chain output -> canvas blit path).
const hits = [];
const lines = c.split('\n');
lines.forEach((l, i) => {
  if (/rgba16float|rgba8unorm|presentationFormat|finalOutputTexture|outputTexture|compileEffectChain|getOutputTexture|canvas|context\.configure|alphaMode/.test(l)) {
    hits.push((i + 1) + ': ' + l.trim().slice(0, 170));
  }
});
console.log(hits.join('\n'));

console.log('\n--- number of rgba16float mentions:', (c.match(/rgba16float/g) || []).length);
console.log('--- number of rgba8unorm mentions:', (c.match(/rgba8unorm/g) || []).length);