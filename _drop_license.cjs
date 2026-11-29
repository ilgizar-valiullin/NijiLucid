const fs = require('fs');
const wp = 'webpack.config.js';
let w = fs.readFileSync(wp, 'utf8');

// The .LICENSE.txt files don't exist in onnxruntime-web/dist — drop those two copy rules.
w = w.replace(/\n\s+\{ from: 'node_modules\/onnxruntime-web\/dist\/ort\.wasm\.js\.LICENSE\.txt', to: 'ort\.wasm\.js\.LICENSE\.txt' \},/g, '');
w = w.replace(/\n\s+\{ from: 'node_modules\/onnxruntime-web\/dist\/ort\.wasm\.min\.js\.LICENSE\.txt', to: 'ort\.wasm\.min\.js\.LICENSE\.txt' \},/g, '');

fs.writeFileSync(wp, w);
console.log('dropped non-existent LICENSE copy rules');

// verify the remaining ort copy entries are all real files
const src = 'node_modules/onnxruntime-web/dist';
const real = fs.readdirSync(src);
const entries = (w.match(/from: 'node_modules\/onnxruntime-web\/dist\/[^']*'/g) || []).map(s => s.replace(/from: 'node_modules\/onnxruntime-web\/dist\//, '').replace(/'$/, ''));
let missing = 0;
for (const e of entries) {
  if (!real.includes(e)) { console.log('MISSING dist file:', e); missing++; }
}
console.log('ort copy entries check:', entries.length, 'patterns,', missing, 'missing');