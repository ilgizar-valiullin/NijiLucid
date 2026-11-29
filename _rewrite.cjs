const fs = require('fs');

/** Modes: replace anime4k backendId with onnx, and preset keys resolve to onnx SPANx2 anyway. */
const modesPath = 'src/features/enhancement/domain/modes.ts';
let modes = fs.readFileSync(modesPath, 'utf8');
modes = modes.replace(/backendId: 'anime4k'/g, "backendId: 'onnx'");
modes = modes.replace(/presetKey: 'A'\+A|presetKey: 'B'\+B|presetKey: 'C'\+A/g, (m) => m);
fs.writeFileSync(modesPath, modes);
console.log('modes.ts anime4k refs left:', (modes.match(/anime4k/g) || []).length);

/** Registry: already rewritten (imports onnx-registry). No-op guard. */

/** UI effect browser / presentation / recommended presets / chain-compiler / runtime-registry */
const uiFiles = [
  'src/ui/options/modules/effect-browser.ts',
  'src/ui/options/modules/effect-presentation.ts',
  'src/features/enhancement/domain/recommended-presets.ts',
  'src/core/effects/chain-compiler.ts',
];
for (const f of uiFiles) {
  if (!fs.existsSync(f)) {
    console.log('MISSING', f);
    continue;
  }
  let c = fs.readFileSync(f, 'utf8');
  c = c.replace(/anime4kBackendId/g, 'onnxBackendId');
  c = c.replace(/anime4kEffectDescriptors/g, 'onnxEffectDescriptors');
  c = c.replace(/artcnnEffectDescriptors/g, 'onnxEffectDescriptors');
  c = c.replace(/acnetEffectDescriptors/g, 'onnxEffectDescriptors');
  c = c.replace(/cunnyEffectDescriptors/g, 'onnxEffectDescriptors');
  c = c.replace(/coreEffectDescriptors/g, 'onnxEffectDescriptors');
  c = c.replace(/anime4kBackend/g, 'onnxBackend');
  c = c.replace(/artcnnBackend/g, 'onnxBackend');
  c = c.replace(/acnetBackend/g, 'onnxBackend');
  c = c.replace(/cunnyBackend/g, 'onnxBackend');
  c = c.replace(/coreBackend/g, 'onnxBackend');
  c = c.replace(/resolveAnime4kPreset/g, 'resolveOnnxPreset');
  c = c.replace(/'anime4k'/g, "'onnx'");
  c = c.replace(/'acnet'/g, "'onnx'");
  c = c.replace(/'artcnn'/g, "'onnx'");
  c = c.replace(/'cunny'/g, "'onnx'");
  c = c.replace(/'core'/g, "'onnx'");
  fs.writeFileSync(f, c);
  console.log('patched', f, '-> anime4k refs:', (c.match(/anime4k/g) || []).length, 'acnet:', (c.match(/acnet/g) || []).length, 'artcnn:', (c.match(/artcnn/g) || []).length, 'cunny:', (c.match(/cunny/g) || []).length);
}

/** runtime-registry.ts — keep a single onnx loader, drop the shader backend loaders. */
const rrPath = 'src/core/effects/runtime-registry.ts';
let rr = fs.readFileSync(rrPath, 'utf8');
const loaderBlock = `const runtimeBackendLoaders: Record<string, () => Promise<AlgorithmBackend>> = {\n  onnx: async () => (await import('../../onnx/onnx-backend')).onnxBackend,\n};`;
const start = rr.indexOf('const runtimeBackendLoaders');
const end = rr.indexOf('};', start) + 2;
rr = rr.slice(0, start) + loaderBlock + rr.slice(end);
rr = rr.replace(/import type { AlgorithmBackend } from '\.\/backend-types';/, "import type { AlgorithmBackend } from './backend-types';");
fs.writeFileSync(rrPath, rr);
console.log('runtime-registry patched; anime4k refs:', (rr.match(/anime4k/g) || []).length);

console.log('DONE');