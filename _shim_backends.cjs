const fs = require('fs');

const engineBackends = [
  ['src/engines/anime4k/backend.ts', 'anime4kBackend'],
  ['src/engines/artcnn/backend.ts', 'artcnnBackend'],
  ['src/engines/acnet/backend.ts', 'acnetBackend'],
  ['src/engines/cunny/backend.ts', 'cunnyBackend'],
  ['src/engines/core/backend.ts', 'coreBackend'],
];

for (const [file, exportName] of engineBackends) {
  if (!fs.existsSync(file)) {
    console.log('MISSING', file);
    continue;
  }
  const shim = `// Shader backend '${file}' is superseded by the ONNX Runtime Web backend.\n// Retained as a thin alias so residual type imports keep compiling.\nimport { onnxBackend } from '../../onnx/onnx-backend';\n\nexport const ${exportName} = onnxBackend;\n`;
  fs.writeFileSync(file, shim);
  console.log('shimmed backend', file);
}

const catalogShims = [
  ['src/engines/anime4k/catalog.ts', 'anime4kEffectDescriptors'],
  ['src/engines/artcnn/catalog.ts', 'artcnnEffectDescriptors'],
  ['src/engines/acnet/catalog.ts', 'acnetEffectDescriptors'],
  ['src/engines/cunny/catalog.ts', 'cunnyEffectDescriptors'],
  ['src/engines/core/catalog.ts', 'coreEffectDescriptors'],
];
for (const [file, exportName] of catalogShims) {
  if (!fs.existsSync(file)) {
    console.log('MISSING catalog', file);
    continue;
  }
  const shim = `// Shader catalog '${file}' is superseded by the ONNX Runtime Web backend.\nimport { onnxEffectDescriptors } from '../../onnx/onnx-registry';\n\nexport const ${exportName} = onnxEffectDescriptors;\n`;
  fs.writeFileSync(file, shim);
  console.log('shimmed catalog', file);
}

const presetResolverPath = 'src/engines/anime4k/preset-resolver.ts';
if (fs.existsSync(presetResolverPath)) {
  const shim = `// Anime4K preset resolver superseded by the ONNX preset resolver.\nimport { resolveOnnxPreset } from '../../onnx/onnx-registry';\nimport type { PerformanceTier } from '../../types';\n\nexport function resolveAnime4kPreset(_modeId: string, tier: PerformanceTier) {\n  return resolveOnnxPreset('A', tier);\n}\n`;
  fs.writeFileSync(presetResolverPath, shim);
  console.log('shimmed preset-resolver');
}

console.log('DONE shim shader backends');