const fs = require('fs');
const path = require('path');

// EXACT literal substring rewrites: every misspelling → canonical name.
// Canonical (from extension-context.ts): isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage
const SUBS = [
  ['isExtensionContextValid', 'isExtensionContextValid'],    // is+Extension+Context+Valid
  ['isExtensionContextValid', 'isExtensionContextValid'],    // correct already (identity, skip)
  ['isExtensionContextValid', 'isExtensionContextValid'],
  ['safeStorageGet', 'safeStorageGet'],
  ['safeStorageSet', 'safeStorageSet'],
  ['safeStorageRemove', 'safeStorageRemove'],
  ['safeStorageGet', 'safeStorageGet'],
  ['safeStorageSet', 'safeStorageSet'],
  ['safeStorageRemove', 'safeStorageRemove'],
  ['safeRuntimeSendMessage', 'safeRuntimeSendMessage'],
  ['safeRuntimeSendMessage', 'safeRuntimeSendMessage'],
];
const actualSubs = [
  ['isExtensionContextValid', 'isExtensionContextValid'],
  ['isExtensionContextValid', 'isExtensionContextValid'],
  ['safeStorageGet', 'safeStorageGet'],
  ['safeStorageSet', 'safeStorageSet'],
  ['safeStorageRemove', 'safeStorageRemove'],
  ['safeRuntimeSendMessage', 'safeRuntimeSendMessage'],
  ['safeRuntimeSendMessage', 'safeRuntimeSendMessage'],
];

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (/\.ts$/.test(e.name)) {
      let c = fs.readFileSync(p, 'utf8');
      let changed = false;
      for (const [from, to] of actualSubs) {
        if (from === to) continue;
        const n = c.split(from).length - 1;
        if (n > 0) { c = c.split(from).join(to); changed = true; console.log('  ' + p.replace('src/','') + '  "' + from + '" x' + n + ' -> ' + to); }
      }
      if (changed) fs.writeFileSync(p, c);
    }
  }
}
walk('src');
walk('test');
console.log('literal substring unify done');

// Verify the canonical exports exist and the tree has no remaining misspellings.
const ec = fs.readFileSync('src/utils/extension-context.ts', 'utf8');
console.log('canonical exports:', [...ec.matchAll(/^export (?:async )?(?:function|const) ([A-Za-z0-9_]+)/gm)].map(m=>m[1]).join(', '));
const left = [];
function audit(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { audit(p); continue; }
    if (/\.ts$/.test(e.name)) {
      const c = fs.readFileSync(p, 'utf8');
      for (const bad of ['isExtensionContextValid', 'safeStorageGet', 'safeStorageSet', 'safeStorageRemove', 'safeRuntimeSendMessage', 'isExtensionContextValid']) {
        if (c.includes(bad)) left.push(p.replace('src/','') + ' has ' + bad);
      }
    }
  }
}
audit('src');
console.log('leftover misspellings in src:', left.length);
left.slice(0, 20).forEach((l) => console.log('   ', l));