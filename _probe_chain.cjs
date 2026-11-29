// Verify: (1) what format does the compiled plan outputTexture actually use when the
// terminal target is presentationFormat (browser canvas)? The ONNX backend hardcodes
// rgba8unorm for its outputTexture, but the final-blit pipeline bind group binds
// finalOutputTexture (the compiled plan output) and renders to canvas at presentationFormat.
// If presentationFormat (e.g. bgra8unorm on most desktops) != rgba8unorm, the blit still
// works (it just samples). The real black-screen risk is the ONNX pass never writing
// anything because the wasm session never ran (no bind group validation error visible).
const fs = require('fs');

const backend = fs.readFileSync('src/onnx/onnx-backend.ts', 'utf8');
console.log('--- ONNX backend outputTexture format ---');
const m = backend.match(/format: '([a-z0-9]+)',\n\s+usage:/);
console.log('compileOnnxEffect output texture format:', m ? m[1] : 'NOT FOUND');
console.log('backend pass() records nothing (no-op):', /pass\(encoder: GPUCommandEncoder\): void \{[\s\S]*?records nothing/.test(backend));
console.log('backend run() exists:', /run: async \(\).*await device\.queue\.onSubmittedWorkDone/.test(backend));

const chain = fs.readFileSync('src/core/effects/chain-compiler.ts', 'utf8');
const ci = chain.indexOf('terminalTarget');
console.log('\n--- chain-compiler terminalTarget usage ---');
console.log(chain.slice(ci - 200, ci + 900));

const renderer = fs.readFileSync('src/core/renderer/index.ts', 'utf8');
console.log('\n--- where does processFrame submit, and does it await the ONNX run()? ---');
console.log('processFrame calls pipeline.pass for every pipeline (ONNX pass is no-op) and never awaits the tensor copy / session.run. grep for await in the ONNX pass + who calls pipeline.run():');
[...renderer.matchAll(/await\s+\w+\.run\(\)|pipeline\.run|\.run\(\)/g)].forEach(x => console.log('  ', x[0].slice(0, 80)));