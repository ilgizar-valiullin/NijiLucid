const fs = require('fs');
const path = require('path');

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    const depth = path.relative('src', path.dirname(p)).split(path.sep).filter(Boolean).length; // 0..N
    // files in src/X/ need one level up ('../types'), src/X/Y/ need two ('../../types') etc.
    const up = depth === 0 ? './' : '../'.repeat(depth);
    const c = fs.readFileSync(p, 'utf8');
    let fixed = c;
    fixed = fixed.replace(/from '\.\.\/\.\.\/types'/g, `from '${up}types'`);
    fixed = fixed.replace(/from '\.\.\/types'/g, `from '${up}types'`);
    fixed = fixed.replace(/from '\.\.\/\.\.\/core\/effects\/backend-types'/g, `from '${up}core/effects/backend-types'`);
    fixed = fixed.replace(/from '\.\.\/core\/effects\/backend-types'/g, `from '${up}core/effects/backend-types'`);
    fixed = fixed.replace(/from '\.\.\/\.\.\/core\/effects\/reference'/g, `from '${up}core/effects/reference'`);
    fixed = fixed.replace(/from '\.\.\/core\/effects\/reference'/g, `from '${up}core/effects/reference'`);
    fixed = fixed.replace(/from '\.\.\/\.\.\/core\/effects\/registry'/g, `from '${up}core/effects/registry'`);
    fixed = fixed.replace(/from '\.\.\/core\/effects\/registry'/g, `from '${up}core/effects/registry'`);
    fixed = fixed.replace(/from '\.\.\/\.\.\/core\/types'/g, `from '${up}core/types'`);
    fixed = fixed.replace(/from '\.\.\/core\/types'/g, `from '${up}core/types'`);
    fixed = fixed.replace(/from '\.\.\/\.\.\/onnx\/onnx-backend'/g, `from '${up}onnx/onnx-backend'`);
    fixed = fixed.replace(/from '\.\.\/onnx\/onnx-backend'/g, `from '${up}onnx/onnx-backend'`);
    fixed = fixed.replace(/from '\.\.\/\.\.\/onnx\/onnx-benchmark'/g, `from '${up}onnx/onnx-benchmark'`);
    fixed = fixed.replace(/from '\.\.\/onnx\/onnx-benchmark'/g, `from '${up}onnx/onnx-benchmark'`);
    fixed = fixed.replace(/from '\.\.\/\.\.\/onnx\/onnx-registry'/g, `from '${up}onnx/onnx-registry'`);
    fixed = fixed.replace(/from '\.\.\/onnx\/onnx-registry'/g, `from '${up}onnx/onnx-registry'`);
    if (fixed !== c) { fs.writeFileSync(p, fixed); console.log('depth-fixed', path.relative('src', p), 'depth', depth, 'up', up); }
  }
}
walk('src');