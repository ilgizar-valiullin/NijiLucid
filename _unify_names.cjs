const fs = require('fs');
const path = require('path');

// The ONLY canonical export set of src/utils/extension-context.ts (read the file to confirm):
const real = {
  isExtensionContextValid: 1,
  safeStorageGet: 1,
  safeStorageSet: 1,
  safeStorageRemove: 1,
  safeRuntimeSendMessage: 1,
};

// Every wrong-case spelling observed in the compiler errors + audit:
const WRONG_TO_REAL = {
  isExtensionContextValid: 'isExtensionContextValid',
  isExtensionContextValid: 'isExtensionContextValid',
  safeStorageGet: 'safeStorageGet',
  safeStorageSet: 'safeStorageSet',
  safeStorageRemove: 'safeStorageRemove',
  safeRuntimeSendMessage: 'safeRuntimeSendMessage',
  isExtensionContextValid: 'isExtensionContextValid',
  safeStorageGet: 'safeStorageGet',
  safeStorageSet: 'safeStorageSet',
  safeStorageRemove: 'safeStorageRemove',
  safeRuntimeSendMessage: 'safeRuntimeSendMessage',
};

// Build a single alternation regex, walk files, replace.
const alternation = Object.keys(WRONG_TO_REAL).filter((w) => w !== WRONG_TO_REAL[w]).sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
const re = new RegExp('\\b(?:' + alternation + ')\\b', 'g');

let fixedFiles = 0;
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    let c = fs.readFileSync(p, 'utf8');
    const hits = c.match(re);
    if (!hits) continue;
    c = c.replace(re, (tok) => WRONG_TO_REAL[tok] ?? tok);
    fs.writeFileSync(p, c);
    fixedFiles++;
    console.log('fixed ' + p.replace('src/', '') + ' (' + hits.length + ' wrong spellings)');
  }
}
walk('src');
walk('test');
console.log('canonical-export pass: fixed', fixedFiles, 'files');

// Confirm the source file itself exports the canonical set only (no stale aliases).
const ec = fs.readFileSync('src/utils/extension-context.ts', 'utf8');
const declared = [...ec.matchAll(/^export (?:async )?(?:function|const) ([A-Za-z0-9_]+)/gm)].map((m) => m[1]);
const stale = declared.filter((n) => !(n in real));
if (stale.length) console.log('WARNING: extension-context.ts still declares non-canonical exports:', stale.join(', '));
else console.log('extension-context.ts declares exactly the canonical exports:', declared.join(', '));

// check all wrong-case tokens are gone from the tree
let leftover = 0;
function audit(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { audit(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    const c = fs.readFileSync(p, 'utf8');
    const bad = c.match(re);
    if (bad && bad.length) { console.log('STILL WRONG in ' + p.replace('src/','') + ':', bad.slice(0,6).join(',')); leftover++; }
  }
}
audit('src');
console.log('leftover wrong-case tokens in src:', leftover);