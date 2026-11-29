const fs = require('fs');

// VERIFIED actual misspellings in the tree (from the audit just now):
//   isExtensionContextValid   -> isExtensionContextValid  (canonical)
//   isExtensionContextValid   -> isExtensionContextValid
//   safeStorageGet / safeStorageSet / safeStorageRemove -> safeStorageGet/Set/Remove
//   safeRuntimeSendMessage   -> safeRuntimeSendMessage
const W2R = [
  ['isExtensionContextValid', 'isExtensionContextValid'],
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
// dedupe to the shortest wrong-form list that actually covers the tree
const SUBS = [
  ['isExtensionContextValid', 'isExtensionContextValid'],
  ['isExtensionContextValid', 'isExtensionContextValid'],
  ['safeStorageGet', 'safeStorageGet'],
  ['safeStorageSet', 'safeStorageSet'],
  ['safeStorageRemove', 'safeStorageRemove'],
  ['safeRuntimeSendMessage', 'safeRuntimeSendMessage'],
];

const FILES = [
  'src/ui/theme-manager.ts',
  'src/core/video-enhancer/error-notifier.ts',
  'src/ui/options/options.ts',
  'src/utils/settings-snapshot.ts',
  'src/ui/popup/popup.ts',
  'src/ui/options/modules/general-section.ts',
  'src/features/settings/storage.ts',
  'src/utils/migration.ts',
  'src/core/gpu-benchmark.ts',
  'src/core/renderer/index.ts',
  'src/utils/extension-context.ts', // keep canonical-only (should not be touched)
];

let fixed = 0;
for (const f of FILES) {
  if (!fs.existsSync(f)) { console.log('missing', f); continue; }
  let c = fs.readFileSync(f, 'utf8');
  let ch = false;
  for (const [wrong, right] of SUBS) {
    const cnt = c.split(wrong).length - 1;
    if (cnt > 0) { c = c.split(wrong).join(right); ch = true; console.log('  ' + f.replace('src/', '') + '  ' + wrong + ' x' + cnt + ' -> ' + right); }
  }
  if (ch) { fs.writeFileSync(f, c); fixed++; }
}
console.log('literal rename pass 2 fixed', fixed, 'files');

// Add the correct canonical import where the canonical symbols are now used but un-imported.
const SHALLOW = "import { isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage } from '../utils/extension-context';";
const DEEP = "import { isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage } from '../../utils/extension-context';";
const DEEPER = "import { isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage } from '../../../utils/extension-context';";
for (const f of FILES) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  const usesCanonical = /isExtensionContextValid|safeStorageGet|safeRuntimeSendMessage/.test(c);
  const hasAnyExtImport = /extension-context'/.test(c);
  if (!usesCanonical || hasAnyExtImport) continue;
  const depth = f.split('/').filter(Boolean).length - 1;
  const want = depth <= 2 ? SHALLOW : (depth === 3 ? DEEP : DEEPER);
  const anchorRe = /import \{ createLogger \} from '\.\.[^']*logger';/;
  const anchor = c.match(anchorRe);
  if (anchor) {
    c = c.replace(anchorRe, anchor[0] + '\n' + want);
    fs.writeFileSync(f, c);
    console.log('import added ->', f.replace('src/', ''));
  } else {
    // fallback: insert before first top-level import
    c = c.replace(/^import /m, want + '\nimport ');
    fs.writeFileSync(f, c);
    console.log('import inserted (fallback) ->', f.replace('src/', ''));
  }
}
console.log('import-ensure pass 2 done');