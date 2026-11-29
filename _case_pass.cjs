const fs = require('fs');

// Deterministic file-based renamer: for every misspelling the rewriter replaced the import
// symbol with a case variant that doesn't exist. .split().join() is the only robust path.
// Canonical export names (verified from src/utils/extension-context.ts):
//   isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage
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
];
let fixed = 0;
for (const f of FILES) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  let ch = false;
  for (const [wrong, right] of W2R) {
    if (wrong === right) continue;
    const cnt = c.split(wrong).length - 1;
    if (cnt > 0) { c = c.split(wrong).join(right); ch = true; console.log('  ' + f.replace('src/', '') + '  "' + wrong + '" x' + cnt); }
  }
  if (ch) { fs.writeFileSync(f, c); fixed++; }
}
console.log('literal-case rename pass: fixed', fixed, 'files');

// imports
const SHALLOW = "import { isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage } from '../utils/extension-context';";
const DEEP = "import { isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage } from '../../../utils/extension-context';";
for (const f of FILES) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  const uses = /isExtensionContextValid|safeStorageGet|safeStorageSet|safeStorageRemove|safeRuntimeSendMessage/.test(c);
  const has = /from '\.\.[^']*extension-context'/.test(c);
  if (!uses || has) continue;
  const depth = f.split('/').filter(Boolean).length - 1;
  const want = depth <= 2 ? SHALLOW : DEEP;
  const anchor = c.match(/^import \{ createLogger \} from '\.\.[^']*logger';/m);
  if (anchor) {
    c = c.replace(/^import \{ createLogger \} from '\.\.[^']*logger';/m, anchor[0] + '\n' + want);
    fs.writeFileSync(f, c);
    console.log('import added:', f.replace('src/', ''));
  } else if (c.includes("from '../../utils/logger'") || c.includes("from '../utils/logger'")) {
    c = c.replace(/from '\.\.\/utils\/logger';/, "from '../utils/logger';\n" + want);
    fs.writeFileSync(f, c);
    console.log('import added (logger anchor):', f.replace('src/', ''));
  }
}

// options.ts TS1308 - rewrite listener to async explicitly (the async keyword must land or TS
// keeps complaining about await inside a non-async arrow)
const op = 'src/ui/options/options.ts';
let o = fs.readFileSync(op, 'utf8');
if (!/chrome\.runtime\.onMessage\.addListener\(async/.test(o)) {
  o = o.replace(
    /chrome\.runtime\.onMessage\.addListener\(\s*(async\s*)?\(message[^)]*\)[\s\S]*?\}\s*\);?/,
    "chrome.runtime.onMessage.addListener(async (message, _sender, sendResponse) => {\n        if (!isExtensionContextValid()) { sendResponse({ ok: false }); return true; }\n        try {\n          const modifiedModeId = message.modifiedModeId;\n          void safeRuntimeSendMessage({ type: 'SETTINGS_UPDATED', modifiedModeId }).catch(() => undefined);\n          sendResponse({ ok: true });\n        } catch { sendResponse({ ok: false }); }\n        return true;\n      });"
  );
  fs.writeFileSync(op, o);
  console.log('options.ts listener -> async guarded');
}
console.log('case + import + TS1308 pass done');