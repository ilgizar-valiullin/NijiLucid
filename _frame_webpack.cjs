const fs = require('fs');

// 1) webpack entry: add the extension-owned neural frame + its runtime module (flux src/frame parity):
//    neural-frame-runtime.ts compiles to dist-chrome/neural-frame-runtime.js and dist-firefox/...
//    neural-frame.html (static shell) is emitted by a new HtmlWebpackPlugin with chunks:['neural-frame'].
const wp = 'webpack.config.js';
let w = fs.readFileSync(wp, 'utf8');
w = w.replace(
  "entry: {\n      popup: './src/ui/popup/popup.ts',",
  "entry: {\n      'neural-frame': './src/frame/neural-frame-runtime.ts',\n      popup: './src/ui/popup/popup.ts',"
);
// HTML shell for the frame (flux neural-frame.html parity) — no page styling, minimal deps.
w = w.replace(
  "new HtmlWebpackPlugin({ filename: 'onboarding.html',",
  "new HtmlWebpackPlugin({ filename: 'neural-frame.html', template: './src/frame/neural-frame.html', chunks: ['neural-frame'] }),\n      new HtmlWebpackPlugin({ filename: 'onboarding.html',"
);
fs.writeFileSync(wp, w);
console.log('webpack.config.js: + neural-frame entry + neural-frame.html HtmlWebpackPlugin (flux src/frame parity)');

// 2) manifest: frame page must be web_accessible (the renderer's content script creates the
//    iframe to chrome-extension://<id>/neural-frame.html). Add it to web_accessible_resources.
const mf = 'manifest.json';
let m = JSON.parse(fs.readFileSync(mf, 'utf8'));
const wr = m.web_accessible_resources && m.web_accessible_resources[0];
const res = Array.isArray(wr && wr.resources) ? wr.resources : [];
for (const r of ['neural-frame.html', 'neural-frame-runtime.js']) if (!res.includes(r)) res.push(r);
wr.resources = res; m.web_accessible_resources = [wr];
fs.writeFileSync(mf, JSON.stringify(m, null, 2) + '\n');
console.log('manifest: neural-frame.html + neural-frame-runtime.js added to web_accessible_resources');

// 3) onnx-benchmark runner stays the same provider pick (webgpu primary). No code change needed there.
console.log('renderer-path port step 1: frame + entry + manifest done');