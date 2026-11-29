const fs = require('fs');
const files = [
  'src/onnx/onnx-backend.ts',
  'src/onnx/onnx-benchmark.ts',
  'src/onnx/onnx-registry.ts',
];
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  // every relative import from src/onnx/ needs TWO levels up: '../../types', '../../core/...'
  c = c.replace(/from '\.\.\/types'/g, "from '../../types'");
  c = c.replace(/from '\.\.\/core\/types'/g, "from '../../types'");
  c = c.replace(/from '\.\.\/effects\/backend-types'/g, "from '../../core/effects/backend-types'");
  c = c.replace(/from '\.\.\/effects\/reference'/g, "from '../../core/effects/reference'");
  c = c.replace(/from '\.\.\/core\/effects\/backend-types'/g, "from '../../core/effects/backend-types'");
  c = c.replace(/from '\.\.\/core\/effects\/reference'/g, "from '../../core/effects/reference'");
  c = c.replace(/from '\.\.\/core\/effects\/registry'/g, "from '../../core/effects/registry'");
  c = c.replace(/from '\.\.\/onnx-registry'/g, "from './onnx-registry'");
  c = c.replace(/from '\.\.\/onnx-backend'/g, "from './onnx-backend'");
  c = c.replace(/from '\.\.\/onnx-benchmark'/g, "from './onnx-benchmark'");
  // purge leftover triple-dot mangling
  c = c.replace(/from '\.\.\/\.\.\/types'/g, "from '../../types'");
  c = c.replace(/from '\.\.\/\.\.\/core\/effects\/backend-types'/g, "from '../../core/effects/backend-types'");
  c = c.replace(/from '\.\.\/\.\.\/core\/effects\/reference'/g, "from '../../core/effects/reference'");
  fs.writeFileSync(f, c);
  console.log('normalized', f);
}

// engines/core/catalog.ts — drop the self-circular import; re-export onnx descriptors.
const coreCatalogPath = 'src/engines/core/catalog.ts';
const coreCatalogShim = `// Shader catalog superseded by the ONNX Runtime Web backend.
export { onnxEffectDescriptors } from '../../onnx/onnx-backend';
export { internalResizeEffectReference } from '../../core/effects/registry';
`;
fs.writeFileSync(coreCatalogPath, coreCatalogShim);
console.log('rewrote', coreCatalogPath);