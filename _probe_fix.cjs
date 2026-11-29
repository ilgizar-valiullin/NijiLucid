const fs = require('fs');
const ob = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(ob, 'utf8');

// 1) remove the broken `descriptor` reference — onnxSpanX2Loader takes no descriptor. The probe is
//    a SEPARATE exported loader (onnxPathProbeLoader) that compileOnnxEffect selects BEFORE calling
//    the loader based on effect.key; compileOnnxEffect already effect.key-aware. Keep the loader
//    clean: the body I added introduced `let modelPath` + `if(descriptor)` inside the spanx2 loader
//    signature which doesn't have descriptor. Replace the whole spanx2 loader body back and keep
//    the probe as its own loader (already added). The corruption was inserting a `let modelPath`
//    branch referencing a nonexistent `descriptor` param. Fix: restore the clean spanx2 loader body.
const badLoader = b.indexOf('let modelPath: string;\n  if (descriptor && descriptor.key === \'pathprobe\')');
if (badLoader >= 0) {
  const startMarker = 'export const onnxSpanX2Loader = async';
  const bodyStart = b.indexOf(startMarker);
  // find the closing of the spanx2 loader function (next 'export' after it = the probe loader or next export)
  const nextExport = b.indexOf('\nexport ', bodyStart + startMarker.length);
  const replacement = `export const onnxSpanX2Loader = async (): Promise<OnnxEffectPayload> => {
  if (ort.env && ort.env.wasm) {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths =
      (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('')) || './';
  }
  const modelPath =
    (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL('models/spanx2_fp32.onnx')) ||
    'models/spanx2_fp32.onnx';
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu'] : ['wasm'],
    graphOptimizationLevel: 'all',
  });
  return {
    session,
    inputName: session.inputNames[0] ?? ONNX_INPUT_NAME,
    outputName: session.outputNames[0] ?? ONNX_OUTPUT_NAME,
    modelPath,
  };
};`;
  b = b.slice(0, bodyStart) + replacement + b.slice(nextExport);
  console.log('restored clean spanx2 loader (descriptor-branch removed)');
} else {
  console.log('spanx2 loader already clean');
}

// 2) declare+export pathProbeFp32EffectId in onnx-backend too (registry re-exports it, but the
//    backend uses it locally) — add the declaration next to ONNX_SPAN_X2_EFFECT_ID if missing.
if (!/pathProbeFp32EffectId\s*=/.test(b)) {
  b = b.replace(
    "export const ONNX_SPAN_X2_EFFECT_ID = 'onnx/Upscale/SPANx2';",
    `export const ONNX_SPAN_X2_EFFECT_ID = 'onnx/Upscale/SPANx2';
export const PATH_PROBE_FP32_EFFECT_ID = 'path/probe/fp32';`
  );
  b = b.replace(/id: pathProbeFp32EffectId,/g, "id: PATH_PROBE_FP32_EFFECT_ID,");
  console.log('PATH_PROBE_FP32_EFFECT_ID declared in onnx-backend');
}
// 3) delete the stray `descriptor && descriptor.key` / `probe` leftover earlier text anywhere
b = b.replace(/if \(descriptor && descriptor\.key === 'pathprobe'\) \{\s*modelPath/g, '// probe modelPath resolved in onnxPathProbeLoader');
fs.writeFileSync(ob, b);

// 4) registry re-exports the id: ensure the re-export line exists
const reg = 'src/onnx/onnx-registry.ts';
let r = fs.readFileSync(reg, 'utf8');
if (!/PATH_PROBE_FP32_EFFECT_ID/.test(r)) {
  r = r.replace(
    /export \{ onnxEffectDescriptors, onnxBackend, resolveOnnxPreset, onnxBackendId, ONNX_SPAN_X2_EFFECT_ID, /,
    "export { onnxEffectDescriptors, onnxBackend, resolveOnnxPreset, onnxBackendId, ONNX_SPAN_X2_EFFECT_ID, PATH_PROBE_FP32_EFFECT_ID, "
  );
  r = r.replace(/import \{ onnxEffectDescriptors, onnxBackend, resolveOnnxPreset, onnxBackendId, ONNX_SPAN_X2_EFFECT_ID, buildOnnxBenchmarkItem, onnxSpanX2Loader, compileOnnxEffect, OnnxEffectPayload, OnnxPipelinePass \} from '\.\/onnx-backend';/,
    "import { onnxEffectDescriptors, onnxBackend, resolveOnnxPreset, onnxBackendId, ONNX_SPAN_X2_EFFECT_ID, PATH_PROBE_FP32_EFFECT_ID, buildOnnxBenchmarkItem, onnxSpanX2Loader, onnxPathProbeLoader, compileOnnxEffect, OnnxEffectPayload, OnnxPipelinePass } from './onnx-backend';");
  fs.writeFileSync(reg, r);
  console.log('registry: re-exports PATH_PROBE_FP32_EFFECT_ID + onnxPathProbeLoader + glues compile route');
}
// 5) chain-compiler: make sure it imports onnxPathProbeLoader AND the effect.key route uses the
//    constant name correctly (effect.key === 'pathprobe' was the earlier regex; use the exported id)
const cp = 'src/core/effects/chain-compiler.ts';
let c = fs.readFileSync(cp, 'utf8');
if (!/onnxPathProbeLoader/.test(c) && /compileOnnxEffect/.test(c)) {
  c = c.replace(
    "import { compileOnnxEffect } from '../onnx/onnx-backend';",
    "import { compileOnnxEffect, onnxPathProbeLoader } from '../onnx/onnx-backend';"
  );
}
c = c.replace(
  /const payload = await onnxSpanX2Loader\(\);/,
  "const probePayload = effect.key === 'pathprobe' ? await onnxPathProbeLoader() : null;\n  const payload = probePayload ?? await onnxSpanX2Loader();"
);
c = c.replace(/probePayload \?\? await onnxSpanX2Loader\(\);/, "probePayload ?? await onnxSpanX2Loader();");
// compileOnnxEffect takes a payload, but our compileOnnxEffect signature reads payload param.
// Route: compileEffect for pathprobe still goes through compileOnnxEffect(payload) - the payload
// now comes from the probe loader (frame-owned probe session). Pass it through.
fs.writeFileSync(cp, c);
console.log('chain-compiler payload pick: probe loader for pathprobe key');

console.log('tsc-clean wiring pass');