const fs = require('fs');
const path = require('path');

// IMPORTANT: depth = number of directory segments the file lives below src/.
// A file at src/core/X.ts has depth 1 and needs ONE level of '../' (=> '../types',
// '../onnx/onnx-backend') NOT two. Only files at src/X/Y/Z.ts (depth 2+) need
// '../../types' etc. The previous pass incorrectly used depth+1 for everything.
const RULES_FROM = [
  [/from '\.\.\/\.\.\/\.\.\/types'/g, 'types'],
  [/from '\.\.\/\.\.\/\.\.\/core\/effects\/backend-types'/g, 'core/effects/backend-types'],
  [/from '\.\.\/\.\.\/\.\.\/core\/effects\/reference'/g, 'core/effects/reference'],
  [/from '\.\.\/\.\.\/\.\.\/core\/effects\/registry'/g, 'core/effects/registry'],
  [/from '\.\.\/\.\.\/\.\.\/core\/types'/g, 'core/types'],
  [/from '\.\.\/\.\.\/\.\.\/onnx\/onnx-backend'/g, 'onnx/onnx-backend'],
  [/from '\.\.\/\.\.\/\.\.\/onnx\/onnx-benchmark'/g, 'onnx/onnx-benchmark'],
  [/from '\.\.\/\.\.\/\.\.\/onnx\/onnx-registry'/g, 'onnx/onnx-registry'],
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
let fixedCount = 0;
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    // compute the CORRECT depth from the file location
    const rel = path.relative('src', path.dirname(p));
    const depth = rel ? rel.split(path.sep).filter(Boolean).length : 0;
    const up = depth === 0 ? './' : '../'.repeat(depth); // depth0 none expected; depth1 '../'; depth2 '../../'
    let c = fs.readFileSync(p, 'utf8');
    let fixed = c;
    for (const [re, target] of RULES_FROM) {
      fixed = fixed.replace(re, "from '" + up + target + "'");
    }
    if (fixed !== c) {
      fs.writeFileSync(p, fixed);
      fixedCount++;
      console.log('corrected ' + path.relative('src', p) + ' depth=' + depth + ' -> ' + up);
    }
  }
}
walk('src');
console.log('correct-depth rewrite touched ' + fixedCount + ' files');

// audit leftovers
const leftover = [];
function audit(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { audit(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    const c = fs.readFileSync(p, 'utf8');
    const bad = [...c.matchAll(/from '\.\.\/(types|core|onnx|engines|features|ui|utils)'/g)].map(m => m[0]);
    if (bad.length) leftover.push(path.relative('src', p) + '  ' + [...new Set(bad)].join(' '));
  }
}
audit('src');
console.log('leftover shallow-import violations: ' + leftover.length);
leftover.slice(0, 40).forEach(f => console.log('   ' + f));