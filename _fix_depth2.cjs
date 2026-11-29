const fs = require('fs');
const path = require('path');

// Every .ts file under src/. Compute depth = number of directory levels below src/.
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      walk(p);
      continue;
    }
    if (!/\.ts$/.test(e.name)) continue;
    // depth = count of path separators from src/ to the file's directory
    const rel = path.relative('src', path.dirname(p));
    const depth = rel ? rel.split(path.sep).length : 0; // 0 = file is directly in src/
    const up = depth === 0 ? '../' : '../'.repeat(depth + 1);
    const c = fs.readFileSync(p, 'utf8');
    let fixed = c;
    fixed = fixed.replace(/from '\.\.\/types'/g, `from '${up}types'`);
    fixed = fixed.replace(/from '\.\.\/core\/effects\/backend-types'/g, `from '${up}core/effects/backend-types'`);
    fixed = fixed.replace(/from '\.\.\/core\/effects\/reference'/g, `from '${up}core/effects/reference'`);
    fixed = fixed.replace(/from '\.\.\/core\/effects\/registry'/g, `from '${up}core/effects/registry'`);
    fixed = fixed.replace(/from '\.\.\/core\/types'/g, `from '${up}core/types'`);
    fixed = fixed.replace(/from '\.\.\/onnx\/onnx-backend'/g, `from '${up}onnx/onnx-backend'`);
    fixed = fixed.replace(/from '\.\.\/onnx\/onnx-benchmark'/g, `from '${up}onnx/onnx-benchmark'`);
    fixed = fixed.replace(/from '\.\.\/onnx\/onnx-registry'/g, `from '${up}onnx/onnx-registry'`);
    fixed = fixed.replace(/from '\.\.\/engines\/anime4k\/catalog'/g, `from '${up}engines/anime4k/catalog'`);
    fixed = fixed.replace(/from '\.\.\/engines\/artcnn\/catalog'/g, `from '${up}engines/artcnn/catalog'`);
    fixed = fixed.replace(/from '\.\.\/engines\/acnet\/catalog'/g, `from '${up}engines/acnet/catalog'`);
    fixed = fixed.replace(/from '\.\.\/engines\/cunny\/catalog'/g, `from '${up}engines/cunny/catalog'`);
    fixed = fixed.replace(/from '\.\.\/engines\/core\/catalog'/g, `from '${up}engines/core/catalog'`);
    if (fixed !== c) {
      fs.writeFileSync(p, fixed);
      console.log('depth-fixed', p.replace('src/', ''), 'depth', depth, 'up', up);
    }
  }
}
walk('src');
console.log('depth-aware import pass complete');