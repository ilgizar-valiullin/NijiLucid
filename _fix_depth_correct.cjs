const fs = require('fs');
const path = require('path');

// Correct depth: depth = number of directory segments below src/.
// From a file at depth d, an import that must land in src/X needs d leading '../'.
//   src/core/X.ts (d=1) -> '../types'          (src/core/../types = src/types)  CORRECT
//   src/onnx/Y.ts   (d=1) -> '../types'
//   src/core/effects/Z.ts (d=2) -> '../../types'
//   src/features/enhancement/domain/W.ts (d=3) -> '../../../types'
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    const rel = path.relative('src', path.dirname(p));
    const depth = rel ? rel.split(path.sep).length : 0;
    const need = depth === 0 ? './' : '../'.repeat(depth);
    const c = fs.readFileSync(p, 'utf8');
    let fixed = c;
    // first restore any over-deepened imports back to plain, then apply correct depth
    fixed = fixed.replace(/from '\.\.\/\.\.\/types'/g, "from '../types'");
    fixed = fixed.replace(/from '\.\.\/\.\.\/core\/effects\/backend-types'/g, "from '../core/effects/backend-types'");
    fixed = fixed.replace(/from '\.\.\/\.\.\/core\/effects\/reference'/g, "from '../core/effects/reference'");
    fixed = fixed.replace(/from '\.\.\/\.\.\/core\/effects\/registry'/g, "from '../core/effects/registry'");
    fixed = fixed.replace(/from '\.\.\/\.\.\/core\/types'/g, "from '../core/types'");
    fixed = fixed.replace(/from '\.\.\/\.\.\/onnx\/onnx-backend'/g, "from '../onnx/onnx-backend'");
    fixed = fixed.replace(/from '\.\.\/\.\.\/onnx\/onnx-benchmark'/g, "from '../onnx/onnx-benchmark'");
    fixed = fixed.replace(/from '\.\.\/\.\.\/onnx\/onnx-registry'/g, "from '../onnx/onnx-registry'");
    // now apply the correct depth (going from depth1 files that currently say '../types' etc.)
    fixed = fixed.replace(/from '\.\.\/types'/g, `from '${need}types'`);
    fixed = fixed.replace(/from '\.\.\/core\/effects\/backend-types'/g, `from '${need}core/effects/backend-types'`);
    fixed = fixed.replace(/from '\.\.\/core\/effects\/reference'/g, `from '${need}core/effects/reference'`);
    fixed = fixed.replace(/from '\.\.\/core\/effects\/registry'/g, `from '${need}core/effects/registry'`);
    fixed = fixed.replace(/from '\.\.\/core\/types'/g, `from '${need}core/types'`);
    fixed = fixed.replace(/from '\.\.\/onnx\/onnx-backend'/g, `from '${need}onnx/onnx-backend'`);
    fixed = fixed.replace(/from '\.\.\/onnx\/onnx-benchmark'/g, `from '${need}onnx/onnx-benchmark'`);
    fixed = fixed.replace(/from '\.\.\/onnx\/onnx-registry'/g, `from '${need}onnx/onnx-registry'`);
    fixed = fixed.replace(/from '\.\.\/engines\/anime4k\/catalog'/g, `from '${need}engines/anime4k/catalog'`);
    fixed = fixed.replace(/from '\.\.\/engines\/artcnn\/catalog'/g, `from '${need}engines/artcnn/catalog'`);
    fixed = fixed.replace(/from '\.\.\/engines\/acnet\/catalog'/g, `from '${need}engines/acnet/catalog'`);
    fixed = fixed.replace(/from '\.\.\/engines\/cunny\/catalog'/g, `from '${need}engines/cunny/catalog'`);
    fixed = fixed.replace(/from '\.\.\/engines\/core\/catalog'/g, `from '${need}engines/core/catalog'`);
    if (fixed !== c) {
      fs.writeFileSync(p, fixed);
      console.log('OK', path.relative('src', p), 'd', depth, '->', need);
    }
  }
}
walk('src');
console.log('correct-depth pass complete');