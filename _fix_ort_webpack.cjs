const fs = require('fs');
const path = require('path');

const wp = 'webpack.config.js';
let c = fs.readFileSync(wp, 'utf8');

// 1) resolve.alias: force the BROWSER bundle for 'onnxruntime-web' so webpack never
//    picks the node entry (dist/ort.node.min.js, which uses fs/path and breaks in the
//    extension). The wasm entry attaches the `ort` runtime to globalThis when evaluated.
if (!/alias:\s*\{/.test(c)) {
  c = c.replace(
    /resolve:\s*\{/,
    `resolve: {\n      alias: {\n        'onnxruntime-web': path.join(__dirname, 'node_modules/onnxruntime-web/dist/ort.wasm.min.js'),\n      },`
  );
} else {
  c = c.replace(
    /alias:\s*\{/,
    `alias: {\n        'onnxruntime-web': path.join(__dirname, 'node_modules/onnxruntime-web/dist/ort.wasm.min.js'),`
  );
}

// 2) ProvidePlugin: any bare reference to `ort` gets auto-required from the browser bundle.
if (!/new webpack\.ProvidePlugin/.test(c)) {
  c = c.replace(
    /plugins:\s*\[/,
    `plugins: [\n      new webpack.ProvidePlugin({ ort: ['onnxruntime-web/dist/ort.wasm.min.js', 'default'] }),`
  );
}

fs.writeFileSync(wp, c);
console.log('webpack.config.js: aliased onnxruntime-web to browser wasm bundle + ProvidePlugin(ort)');