const fs = require('fs');
const path = require('path');

const RULES = [
  [/from '\.\.\/\.\.\/types'/g, 'types'],
  [/from '\.\.\/\.\.\/core\/effects\/backend-types'/g, 'core/effects/backend-types'],
  [/from '\.\.\/\.\.\/core\/effects\/reference'/g, 'core/effects/reference'],
  [/from '\.\.\/\.\.\/core\/effects\/registry'/g, 'core/effects/registry'],
  [/from '\.\.\/\.\.\/core\/types'/g, 'core/types'],
  [/from '\.\.\/\.\.\/onnx\/onnx-backend'/g, 'onnx/onnx-backend'],
  [/from '\.\.\/\.\.\/onnx\/onnx-benchmark'/g, 'onnx/onnx-benchmark'],
  [/from '\.\.\/\.\.\/onnx\/onnx-registry'/g, 'onnx/onnx-registry'],
  [/from '\.\.\/types'/g, 'types'],
  [/from '\.\.\/core\/effects\/backend-types'/g, 'core/effects/backend-types'],
  [/from '\.\.\/core\/effects\/reference'/g, 'core/effects/reference'],
  [/from '\.\.\/core\/effects\/registry'/g, 'core/effects/registry'],
  [/from '\.\.\/core\/types'/g, 'core/types'],
  [/from '\.\.\/onnx\/onnx-backend'/g, 'onnx/onnx-backend'],
  [/from '\.\.\/onnx\/onnx-benchmark'/g, 'onnx/onnx-benchmark'],
  [/from '\.\.\/onnx\/onnx-registry'/g, 'onnx/onnx-registry'],
];

let touched = 0;
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    const rel = path.relative('src', path.dirname(p));
    const depth = rel ? rel.split(path.sep).length : 0;
    const up = depth === 0 ? './' : '../'.repeat(depth + 1);
    const c = fs.readFileSync(p, 'utf8');
    let fixed = c;
    for (const [re, target] of RULES) {
      fixed = fixed.replace(re, "from '" + up + target + "'");
    }
    if (fixed !== c) {
      fs.writeFileSync(p, fixed);
      touched++;
      console.log('depth-set ' + path.relative('src', p) + ' -> ' + up);
    }
  }
}
walk('src');
console.log('depth pass touched ' + touched + ' files');

const remaining = [];
function audit(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { audit(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    const c = fs.readFileSync(p, 'utf8');
    const bad = [...c.matchAll(/from '\.\.\/(types|core|onnx|engines|features|ui|utils)'/g)].map(m => m[0]);
    if (bad.length) remaining.push(path.relative('src', p) + '  ' + [...new Set(bad)].join(' '));
  }
}
audit('src');
console.log('remaining shallow-import violations: ' + remaining.length);
remaining.slice(0, 40).forEach(f => console.log('   ' + f));