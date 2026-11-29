const fs = require('fs');
const path = require('path');

// Walk every .ts under src/ and fix the relative import depth by actual file
// location. The number of leading '../' segments needed = directory depth of
// the file relative to src/ (1 = src/X/ uses '../', 2 = src/X/Y/ uses '../../').
function walk(dir, depth) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      walk(p, depth + 1);
      continue;
    }
    if (!/\.ts$/.test(e.name)) continue;
    const c = fs.readFileSync(p, 'utf8');
    let fixed = c;
    const up = '../' + '../'.repeat(depth - 1); // e.g. depth1->'../', depth2->'../../'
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
      console.log('fixed', p.replace('src/', ''));
    }
  }
}
walk('src', 0);
console.log('depth-aware import normalization done');