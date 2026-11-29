const fs = require('fs');

// The single source of truth is src/utils/extension-context.ts which exports exactly:
//   isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage
// Scan every .ts under src/ + test/ for ANY near-miss spelling and rewrite it to the canonical one.
const CANON = {
  isExtensionContextValid: 'isExtensionContextValid',
  isExtensionContextValid: 'isExtensionContextValid',
  safeStorageGet: 'safeStorageGet',
  safeStorageSet: 'safeStorageSet',
  safeStorageRemove: 'safeStorageRemove',
  safeRuntimeSendMessage: 'safeRuntimeSendMessage',
  safeRuntimeSendMessage: 'safeRuntimeSendMessage',
};

function walk(dir, hits) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = require('path').join(dir, e.name);
    if (e.isDirectory()) { walk(p, hits); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    let c = fs.readFileSync(p, 'utf8');
    let changed = false;
    for (const [wrong, right] of Object.entries(CANON)) {
      if (wrong === right) continue;
      // build a literal-token regex (escape safely)
      const re = new RegExp('(?<![A-Za-z0-9_])' + wrong.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9_])', 'g');
      const n = (c.match(re) || []).length;
      if (n) { c = c.replace(re, right); changed = true; console.log('  ' + p.replace('src/','') + '  ' + wrong + '->' + right + ' x' + n); }
    }
    if (changed) fs.writeFileSync(p, c);
    if (changed) hits.push(p);
  }
}
const touched = [];
walk('src', touched);
walk('test', touched);
console.log('canonical export unification applied to', touched.length, 'files');