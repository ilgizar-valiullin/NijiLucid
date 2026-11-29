const fs = require('fs');

const p = 'src/onnx/onnx-backend.ts';
let c = fs.readFileSync(p, 'utf8');

// remove the real esm import of onnxruntime-web (whose package.json exports hide the .d.ts from
// tsc under bundler resolution) + any leftover ambient `ort` head.
c = c.replace(/^import ort from 'onnxruntime-web';.*$/gm, '');
c = c.replace(/\n\/\/ onnxruntime-web ships via webpack alias[^\n]*\n[\s\S]*?\n\};[ \t]*\n/g, '\n');
c = c.replace(/\ndeclare const ort: \{[\s\S]*?\};[ \t]*\n/g, '\n');

// canonical ambient declaration (tsc sees it; esbuild strips at build; webpack ProvidePlugin
// supplies the actual namespace at runtime)
const ambient = `
// ---------------------------------------------------------------------------
// onnxruntime-web ships through webpack alias + ProvidePlugin:
//   resolve.alias 'onnxruntime-web' -> node_modules/onnxruntime-web/dist/ort.wasm.min.js
//   ProvidePlugin({ ort: 'onnxruntime-web' })
// The CJS bundle assigns the runtime namespace onto globalThis when evaluated, so
// there is no import binding; declare the ambient `ort` shape for the compiler.
declare const ort: {
  env: { wasm?: { wasmPaths?: string } };
  InferenceSession: {
    create(path: string, options?: Record<string, unknown>): Promise<any>;
  };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => any;
};
`;
// place ambient once, right before the first `export const onnxBackendId` line
if (!/declare const ort: \{[\s\S]*?InferenceSession: \{[\s\S]*?create\(path: string/.test(c)) {
  c = c.replace(/export const onnxBackendId = 'onnx';/, ambient.trim() + '\n\nexport const onnxBackendId = \'onnx\';');
}

fs.writeFileSync(p, c);
console.log('onnx-backend.ts: real import removed, ambient ort decl present (tsc no longer resolves onnxruntime-web)');