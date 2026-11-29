const fs = require('fs');

// onnx files live in src/onnx/ — '../types' would be src/onnx/../types (wrong).
// They must import from '../../types' and '../../core/...' (two levels up).
const onnxFiles = ['src/onnx/onnx-backend.ts', 'src/onnx/onnx-benchmark.ts', 'src/onnx/onnx-registry.ts'];
for (const f of onnxFiles) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  // collapse any '../types' / '../core' leftovers to the correct two-level path
  c = c.replace(/from '\.\.\/types'/g, "from '../../types'");
  c = c.replace(/from '\.\.\/core\/effects\/backend-types'/g, "from '../../core/effects/backend-types'");
  c = c.replace(/from '\.\.\/core\/effects\/reference'/g, "from '../../core/effects/reference'");
  c = c.replace(/from '\.\.\/effects\/backend-types'/g, "from '../../core/effects/backend-types'");
  c = c.replace(/from '\.\.\/effects\/reference'/g, "from '../../core/effects/reference'");
  c = c.replace(/from '\.\.\/core\/types'/g, "from '../../types'");
  fs.writeFileSync(f, c);
  console.log('pathfixed', f);
}

// engines/core/catalog.ts: drop the broken circular re-export; keep the alias,
// and re-export internalResizeEffectReference from its real home.
const coreCatalog = 'src/engines/core/catalog.ts';
const coreCatalogShim = `// Shader catalog superseded by the ONNX Runtime Web backend.
export { onnxEffectDescriptors } from '../../onnx/onnx-backend';
export { internalResizeEffectReference } from '../core/catalog';
`;
fs.writeFileSync(coreCatalogPath, coreCatalogShim);
console.log('rewrote', coreCatalogPath);