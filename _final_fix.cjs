const fs = require('fs');

/** Fix every src/onnx/ file: its imports must go TWO levels up (src/onnx → src → root),
 *  i.e. '../../types' (NOT '../types'). Also fix intra-onnx imports ('./onnx-backend'). */
const onnxFiles = ['src/onnx/onnx-backend.ts', 'src/onnx/onnx-benchmark.ts', 'src/onnx/onnx-registry.ts'];
for (const f of onnxFiles) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  const reps = [
    [/from '\.\.\/\.\.\/types'/g, "from '../../types'"],
    [/from '\.\.\/types'/g, "from '../../types'"],
    [/from '\.\.\/\.\.\/core\/effects\/backend-types'/g, "from '../../core/effects/backend-types'"],
    [/from '\.\.\/core\/effects\/backend-types'/g, "from '../../core/effects/backend-types'"],
    [/from '\.\.\/\.\.\/core\/effects\/reference'/g, "from '../../core/effects/reference'"],
    [/from '\.\.\/core\/effects\/reference'/g, "from '../../core/effects/reference'"],
    [/from '\.\.\/\.\.\/core\/effects\/registry'/g, "from '../../core/effects/registry'"],
    [/from '\.\.\/core\/effects\/registry'/g, "from '../../core/effects/registry'"],
    [/from '\.\.\/onnx-backend'/g, "from './onnx-backend'"],
    [/from '\.\.\/onnx-benchmark'/g, "from './onnx-benchmark'"],
    [/from '\.\.\/onnx-registry'/g, "from './onnx-registry'"],
  ];
  for (const [re, to] of reps) c = c.replace(re, to);
  fs.writeFileSync(f, c);
  console.log('fixed', f);
}

// engines/core/catalog.ts shim — must reference the EXACT exported names from onnx-backend.
const catShim = `// Shader catalog superseded by the ONNX Runtime Web backend.
export { onnxEffectDescriptors, onnxBackend } from '../../onnx/onnx-backend';
export { internalResizeEffectReference } from '../../core/effects/registry';
`;
fs.writeFileSync('src/engines/core/catalog.ts', catShim);
console.log('rewrote src/engines/core/catalog.ts');

// chain-compiler: the internal-resize reference is now exported by registry.ts
let cc = fs.readFileSync('src/core/effects/chain-compiler.ts', 'utf8');
cc = cc.replace("import { internalResizeEffectReference } from '../../engines/core/catalog';", "import { internalResizeEffectReference } from './registry';");
fs.writeFileSync('src/core/effects/chain-compiler.ts', cc);
console.log('patched chain-compiler import');

// onnx-registry: the local `onnxEffectDescriptors` collides with the imported one; alias and re-export cleanly
let orr = fs.readFileSync('src/onnx/onnx-registry.ts', 'utf8');
orr = orr.replace("import { onnxBackendId, ONNX_SPAN_X2_EFFECT_ID, onnxEffectDescriptors as onnxEffectDescriptorsFromBackend } from './onnx-backend';", "import { onnxBackendId, ONNX_SPAN_X2_EFFECT_ID, onnxEffectDescriptors as onnxEffectDescriptorsFromBackend } from './onnx-backend';");
orr = orr.replace(/export const onnxEffectDescriptors: EffectDescriptor\[\] = onnxEffectDescriptorsFromBackend;/, "export const onnxEffectDescriptors: EffectDescriptor[] = onnxEffectDescriptorsFromBackend;");
fs.writeFileSync('src/onnx/onnx-registry.ts', orr);
console.log('normalized onnx-registry');

// registry.ts must export internalResizeEffectReference (used by chain-compiler).
let reg = fs.readFileSync('src/core/effects/registry.ts', 'utf8');
if (!/export \{ internalResizeEffectReference }/.test(reg) && !/export const internalResizeEffectReference/.test(reg)) {
  reg = reg.replace(/const descriptors: EffectDescriptor\[\] = \[\.\.\.onnxEffectDescriptors\];/, "export const internalResizeEffectReference: EffectReference = createEffectReference(onnxEffectDescriptors[0]);\n\nconst descriptors: EffectDescriptor[] = [...onnxEffectDescriptors];");
  fs.writeFileSync('src/core/effects/registry.ts', reg);
  console.log('registry: added internalResizeEffectReference export');
} else {
  console.log('registry: internalResizeEffectReference already exported');
}