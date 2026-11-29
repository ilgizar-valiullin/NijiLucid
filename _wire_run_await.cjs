const fs = require('fs');
const path = require('path');

// 1) PipelinePass interface gains an optional async `run()` — the shader backends do their
//    GPU dispatch inside pass() (synchronous encoder recording), but the ONNX backend's
//    inference is async (device.queue + ort.InferenceSession.run) and cannot be encoded in
//    pass(). Making run() an optional step the renderer awaits after upload lets the ONNX
//    pass write its outputTexture BEFORE the final-blit pass samples it in the same frame.
const btPath = 'src/core/effects/backend-types.ts';
let bt = fs.readFileSync(btPath, 'utf8');
if (!/run\s*\(\)\s*:\s*Promise<void>\??/.test(bt)) {
  bt = bt.replace(
    /export interface PipelinePass \{/,
    `export interface PipelinePass {\n  /** Optional async frame step (ONNX inference) run after upload, before encode. */\n  run?(): Promise<void>;`
  );
  fs.writeFileSync(btPath, bt);
  console.log('backend-types.ts: added optional run?(): Promise<void> to PipelinePass');
} else {
  console.log('backend-types.ts: run? already present');
}

// 2) renderer processFrame: await pipeline.run() after the upload, before encoding passes.
//    Insert right after `if (upload) { await upload; }` completes (the upload block).
const rendPath = 'src/core/renderer/index.ts';
let rend = fs.readFileSync(rendPath, 'utf8');
const uploadAnchor = `if (upload) {
        await upload;
      }
      const uploadMs = performance.now() - uploadStartedAt;`;
if (/await this\.runAsyncPipelines\(\);/.test(rend)) {
  console.log('renderer: runAsyncPipelines call already present');
} else if (rend.includes(uploadAnchor)) {
  rend = rend.replace(
    uploadAnchor,
    uploadAnchor + '\n\n      // Async per-frame passes (ONNX inference must write outputTexture before encode).\n      for (const pipeline of this.pipelines) {\n        if (typeof pipeline.run === \'function\') {\n          await pipeline.run();\n        }\n      }'
  );
  fs.writeFileSync(rendPath, rend);
  console.log('renderer/index.ts: added `await pipeline.run()` after upload');
} else {
  console.log('renderer: upload anchor not matched — manual patch needed');
}

// 3) onnx-backend: ensure run() is exported as part of the node and pass() stays no-op.
//    (run already exists; just make sure the returned PipelinePass carries it.)
const onnxPath = 'src/onnx/onnx-backend.ts';
let onnx = fs.readFileSync(onnxPath, 'utf8');
if (!/run: async \(\).*device\.queue\.onSubmittedWorkDone/.test(onnx)) {
  console.log('onnx-backend: run() body missing/gone — check file');
} else {
  console.log('onnx-backend: run() body intact (async inference)');
}

// 4) chain-compiler: when compiling the ONNX effect, the returned pipelines come from
//    compileOnnxEffect; no change needed there (it already returns pipelines:[pipelinePass]
//    which now carries run()).

console.log('run()-await wiring pass complete');