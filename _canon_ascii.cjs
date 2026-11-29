const fs = require('fs');

// onnx-backend.ts lives at src/onnx/onnx-backend.ts. Its imports from the src
// root (types.ts, core/effects/...) must go TWO levels up: '../../types',
// '../../core/effects/backend-types', '../../core/effects/reference'.
// The `write` tool emitted '.../types' with a smart typographic quote in some
// earlier passes (PuHRFnE need a plain ASCII apostrophe.
const file = 'src/onnx/onnx-backend.ts';
let c = fs.readFileSync(file, 'utf8');

// 1) normalize every import line to plain ASCII single quotes + correct depth
c = c.replace(/from ['\u2018\u2019](\.\.\/)+types['\u2018\u2019]/g, "from '../../types'");
c = c.replace(/from ['\u2018\u2019](\.\.\/)+core\/effects\/backend-types['\u2018\u2019]/g, "from '../../core/effects/backend-types'");
c = c.replace(/from ['\u2018\u2019](\.\.\/)+core\/effects\/reference['\u2018\u2019]/g, "from '../../core/effects/reference'");
c = c.replace(/from ['\u2018\u2019](\.\.\/)+core\/effects\/registry['\u2018\u2019]/g, "from '../../core/effects/registry'");
c = c.replace(/from ['\u2018\u2019](\.\.\/)+onnx-backend['\u2018\u2019]/g, "from './onnx-backend'");
c = c.replace(/from ['\u2018\u2019](\.\.\/)+onnx-benchmark['\u2018\u2019]/g, "from './onnx-benchmark'");
c = c.replace(/from ['\u2018\u2019](\.\.\/)+onnx-registry['\u2018\u2019]/g, "from './onnx-registry'");

// 2) unify identifier spellings across the whole repo (canonical set)
const canon = [
  ['onnxBackendId', 'onnxBackendId'],
  ['onnxBackendDisplayName', 'onnxBackendDisplayName'],
  ['ONNX_SPAN_X2_EFFECT_ID', 'ONNX_SPAN_X2_EFFECT_ID'],
  ['onnxSpanX2Loader', 'onnxSpanX2Loader'],
  ['compileOnnxEffect', 'compileOnnxEffect'],
  ['OnnxEffectPayload', 'OnnxEffectPayload'],
  ['OnnxPipelinePass', 'OnnxPipelinePass'],
  ['onnxEffectDescriptors', 'onnxEffectDescriptors'],
  ['buildOnnxBenchmarkItem', 'buildOnnxBenchmarkItem'],
  ['onnxBenchmarkProfiles', 'onnxBenchmarkProfiles'],
  ['resolveOnnxPreset', 'resolveOnnxPreset'],
  ['onnxPresetTemplates', 'onnxPresetTemplates'],
  ['createEffectReference', 'createEffectReference'],
];
for (const [from, to] of canon) {
  if (from === to) continue;
  const re = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
  c = c.replace(re, to);
}
fs.writeFileSync(file, c);
console.log('canon + ascii-quote applied to', file);

// 3) the same canonical pass for the other onnx files + shims
const others = [
  'src/onnx/onnx-benchmark.ts',
  'src/onnx/onnx-registry.ts',
  'src/core/effects/registry.ts',
  'src/core/effects/runtime-registry.ts',
  'src/features/enhancement/domain/modes.ts',
  'src/features/enhancement/domain/recommended-presets.ts',
  'src/ui/options/modules/effect-browser.ts',
  'src/ui/options/modules/effect-presentation.ts',
  'src/engines/anime4k/preset-resolver.ts',
  'src/engines/core/catalog.ts',
  'src/engines/artcnn/catalog.ts',
  'src/engines/acnet/catalog.ts',
  'src/engines/cunny/catalog.ts',
];
for (const f of others) {
  if (!fs.existsSync(f)) continue;
  let t = fs.readFileSync(f, 'utf8');
  // ascii-quote normalization
  t = t.replace(/from ['\u2018\u2019](\.\.\/)+types['\u2018\u2019]/g, "from '../../types'");
  t = t.replace(/from ['\u2018\u2019](\.\.\/)+core\/effects\/backend-types['\u2018\u2019]/g, "from '../../core/effects/backend-types'");
  t = t.replace(/from ['\u2018\u2019](\.\.\/)+core\/effects\/reference['\u2018\u2019]/g, "from '../../core/effects/reference'");
  t = t.replace(/from ['\u2018\u2019](\.\.\/)+core\/effects\/registry['\u2018\u2019]/g, "from '../../core/effects/registry'");
  for (const [from, to] of canon) {
    if (from === to) continue;
    const re = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    t = t.replace(re, to);
  }
  fs.writeFileSync(f, t);
  console.log('canon applied to', f);
}
console.log('DONE');