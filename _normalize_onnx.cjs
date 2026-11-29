const fs = require('fs');
const f = 'src/onnx/onnx-backend.ts';
const c = fs.readFileSync(f, 'utf8');

// Fix ALL relative imports from src/onnx/ by rewriting any remaining '../types',
// '../core/effects/...' to the TWO-level-up forms, and intra-onnx imports to './...'.
let fixed = c
  .replace(/from '\.\.\/types'/g, "from '../../types'")
  .replace(/from '\.\.\/core\/effects\/backend-types'/g, "from '../../core/effects/backend-types'")
  .replace(/from '\.\.\/core\/effects\/reference'/g, "from '../../core/effects/reference'")
  .replace(/from '\.\.\/core\/effects\/registry'/g, "from '../../core/effects/registry'")
  .replace(/from '\.\.\/onnx-backend'/g, "from './onnx-backend'")
  .replace(/from '\.\.\/onnx-benchmark'/g, "from './onnx-benchmark'")
  .replace(/from '\.\.\/onnx-registry'/g, "from './onnx-registry'")
  // clean up any accidental triple-dot leftovers from the earlier mangle passes
  .replace(/from '\.\.\/\.\.\/\.\.\/types'/g, "from '../../types'")
  .replace(/from '\.\.\/\.\.\/\.\.\/core\/effects\/backend-types'/g, "from '../../core/effects/backend-types'")
  .replace(/from '\.\.\/\.\.\/\.\.\/core\/effects\/reference'/g, "from '../../core/effects/reference'")
  .replace(/from '\.\.\/\.\.\/types'/g, "from '../../types'")
  .replace(/from '\.\.\/\.\.\/core\/effects\/backend-types'/g, "from '../../core/effects/backend-types'")
  .replace(/from '\.\.\/\.\.\/core\/effects\/reference'/g, "from '../../core/effects/reference'");
fs.writeFileSync(f, fixed);
console.log('rewrote', f);

// normalize the identifier spellings it actually exports now (single canonical set)
const norm = fs.readFileSync(f, 'utf8')
  .replace(/onnxBackendId/g, 'onnxBackendId')
  .replace(/onnxBackendDisplayName|onnxBackendDisplayName/g, 'onnxBackendDisplayName')
  .replace(/ONNX_SPAN_X2_EFFECT_ID/g, 'ONNX_SPAN_X2_EFFECT_ID')
  .replace(/onnxSpanX2Loader|onnxSpanX2Loader/g, 'onnxSpanX2Loader')
  .replace(/compileOnnxEffect|compileOnnxEffect/g, 'compileOnnxEffect')
  .replace(/OnnxEffectPayload|OnnxEffectPayload/g, 'OnnxEffectPayload')
  .replace(/OnnxPipelinePass|OnnxPipelinePass/g, 'OnnxPipelinePass')
  .replace(/onnxEffectDescriptors|onnxEffectDescriptors/g, 'onnxEffectDescriptors')
  .replace(/onnxBackend: AlgorithmBackend/g, 'onnxBackend: AlgorithmBackend')
  .replace(/buildOnnxBenchmarkItem|buildOnnxBenchmarkItem/g, 'buildOnnxBenchmarkItem')
  .replace(/onnxBenchmarkProfiles|onnxBenchmarkProfiles/g, 'onnxBenchmarkProfiles')
  .replace(/resolveOnnxPreset|resolveOnnxPreset/g, 'resolveOnnxPreset')
  .replace(/onnxPresetTemplates|onnxPresetTemplates/g, 'onnxPresetTemplates')
  .replace(/createEffectReference|createEffectReference/g, 'createEffectReference')
  .replace(/EffectReference|EffectReference/g, 'EffectReference');
fs.writeFileSync(f, norm);
console.log('normalized', f);

// Rewrite onnx-registry.ts to just re-export, no local colliding const.
const regPath = 'src/onnx/onnx-registry.ts';
let reg = fs.readFileSync(regPath, 'utf8');
reg = `// ONNX effect descriptors + preset resolver (thin re-export of onnx-backend).
export { onnxEffectDescriptors, resolveOnnxPreset, onnxBackendId, ONNX_SPAN_X2_EFFECT_ID } from './onnx-backend';
`;
fs.writeFileSync(regPath, reg);
console.log('rewrote', regPath, 'to pure re-export');

// Rewrite engines/core/catalog.ts shim to match the real exported names.
const catShim = `// Shader catalog superseded by the ONNX Runtime Web backend.
export { onnxEffectDescriptors, onnxBackend } from '../../onnx/onnx-backend';
`;
fs.writeFileSync('src/engines/core/catalog.ts', catShim);
console.log('rewrote engines/core/catalog.ts');

// registry.ts: ensure internalResizeEffectReference export exists.
let registry = fs.readFileSync('src/core/effects/registry.ts', 'utf8');
if (!/export (const|let|var) internalResizeEffectReference/.test(registry)) {
  registry = registry.replace(
    /const descriptors: EffectDescriptor\[\] = \[\.\.\.onnxEffectDescriptors\];/,
    'export const internalResizeEffectReference = onnxEffectDescriptors[0];\n\nconst descriptors: EffectDescriptor[] = [...onnxEffectDescriptors];',
  );
  fs.writeFileSync('src/core/effects/registry.ts', registry);
  console.log('registry: added internalResizeEffectReference export');
} else {
  console.log('registry: internalResizeEffectReference already exported');
}