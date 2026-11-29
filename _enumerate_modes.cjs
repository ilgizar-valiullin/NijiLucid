const fs = require('fs');
const path = require('path');

// enumerate every effect id / descriptor / catalog and ALL "modes" (preset matrices, option lists,
// onboarding choices) so we can keep exactly two: SPAN2 (default) + the path probe (weight-free).
// "mode" in this app = enhancement mode (recommended-presets / modes.ts) + the effect-family catalog
// per backend (anime4k/artcnn/acnet/cunny/core shaders + onnx). The user wants: keep only the ONNX
// SPAN2 effect and the path-probe effect in the catalog, and keep exactly two selectable MODE
// entries (their resolution/matrix identical), everything else (Anime4K/ArtCNN/ACNet/CuNNy/core
// shader ids, FSRCNNX/RIFE, extra matrix variants A/A+A/B+B/C+A) removed from the mode lists.

const idPat = /id:\s*'([^']+)'/g;
const keyPat = /key:\s*'([^']+)'/g;
const backendIdPat = /backendId:\s*'([^']+)'/g;

const byFile = {};
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    const rel = p.replace(/^src\//, '');
    const c = fs.readFileSync(p, 'utf8');
    const ids = [...new Set([...c.matchAll(idPat)].map((m) => m[1]).filter((x) => x && x.includes('/')))];
    const keys = [...new Set([...c.matchAll(keyPat)].map((m) => m[1]).filter((x) => x !== 'onnx' && x !== 'probe' && !/^spanx/.test(x)))];
    if (ids.length || keys.length) byFile[rel] = { ids: [...new Set(ids)], keys: [...new Set(keys)] };
  }
}
walk('src');

for (const [f, v] of Object.entries(byFile)) {
  console.log(f + '  ids:' + (v.ids.slice(0, 10).join(',') || '(none)') + '  keys:' + (v.keys.slice(0, 10).join(',') || '(none)'));
}

console.log('\n--- ALL distinct effect ids (containing /) across src/ ---');
const allIds = [...new Set(Object.values(byFile).flatMap((v) => v.ids))].sort();
allIds.forEach((x) => console.log('  ' + x));
console.log('\n--- ALL distinct descriptor keys (non-onnx, non-probe) across src/ ---');
const allKeys = [...new Set(Object.values(byFile).flatMap((v) => v.keys))].sort();
allKeys.forEach((x) => console.log('  ' + x));