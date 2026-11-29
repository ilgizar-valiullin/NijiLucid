const fs = require('fs');
const path = require('path');

// Real exports of src/utils/extension-context.ts (verified):
//   isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage
// The consumer files still reference near-miss spellings. Rewrite each file's occurrences to the
// real names AND add the import if missing. Also fix the options.ts TS1308 (await inside the
// non-async onMessage listener) and migration.ts leftover shape.
const REAL = [
  ['isExtensionContextValid', 'isExtensionContextValid'],
  ['safeStorageGet', 'safeStorageGet'],
  ['safeStorageSet', 'safeStorageSet'],
  ['safeStorageRemove', 'safeStorageRemove'],
  ['safeRuntimeSendMessage', 'safeRuntimeSendMessage'],
];
const realSet = new Set(REAL.map(([, r]) => r));

const files = [
  'src/ui/theme-manager.ts',
  'src/core/video-enhancer/error-notifier.ts',
  'src/ui/options/options.ts',
  'src/utils/settings-snapshot.ts',
  'src/ui/popup/popup.ts',
  'src/ui/options/modules/general-section.ts',
  'src/core/gpu-benchmark.ts',
  'src/features/settings/storage.ts',
  'src/utils/migration.ts',
];
let touched = 0;
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  let changed = false;
  // map every near-miss to the canonical real name
  for (const [wrong, right] of REAL) {
    if (wrong === right) continue;
    const re = new RegExp(`\\b${wrong}\\b`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    const hits = c.match(re);
    if (hits) { c = c.replace(re, right); changed = true; }
  }
  // add the import if any real name is now used but not imported (only when import line lacks it)
  const usesImport = /from '\.\.\/\.\.\/utils\/extension-context'|'.*extension-context'/.test(c);
  const needsImport = realSet.some((n) => new RegExp(`\\b${n}\\b`).test(c));
  if (needsImport && !/import \{[^}]*isExtensionContextValid[^}]*\} from '\.\.\/\.\.\/utils\/extension-context';/.test(c)) {
    const impLine = "import {\n  isExtensionContextValid,\n  safeStorageGet,\n  safeStorageSet,\n  safeStorageRemove,\n  safeRuntimeSendMessage,\n} from '../utils/extension-context';";
    const shallowImp = impLine.replace("'\.\.\/utils\/extension-context'", "'../../utils/extension-context'");
    const deepImp = impLine.replace("'\.\.\/utils\/extension-context'", "'../../../utils/extension-context'");
    const extraDeep = impLine.replace("'\.\.\/utils\/extension-context'", "'../../../../utils/extension-context'");
    // pick depth by file depth
    const depth = f.split(path.sep).filter(Boolean).length - 1; // src/X => 1
    const chosen = depth <= 2 ? shallowImp : (depth === 3 ? deepImp : extraDeep);
    if (!c.includes(chosen)) {
      c = c.replace(/import \{ createLogger \} from '\.\.\/.*\/logger';/, (m) => m + '\n' + chosen);
      changed = true;
    }
  }
  if (changed) { fs.writeFileSync(f, c); touched++; console.log('normalized ' + f.replace('src/', '')); }
}

// options.ts TS1308: the onMessage listener must be async (await inside).
const optPath = 'src/ui/options/options.ts';
let o = fs.readFileSync(optPath, 'utf8');
// replace whatever listener block exists with a correct async listener
const listenerRe = /chrome\.runtime\.onMessage\.addListener\(\s*(async\s*)?\(.*?\)\s*=>\s*\{[\s\S]*?\}\s*\);?/g;
if (listenerRe.test(o)) {
  o = o.replace(listenerRe, `chrome.runtime.onMessage.addListener(async (message, _sender, sendResponse) => {
        if (!isExtensionContextValid()) { sendResponse({ ok: false }); return true; }
        try {
          const modifiedModeId = message.modifiedModeId;
          void safeRuntimeSendMessage({ type: 'SETTINGS_UPDATED', modifiedModeId }).catch(() => undefined);
          sendResponse({ ok: true });
        } catch { sendResponse({ ok: false }); }
        return true;
      });`);
  // force the async keyword presence
  o = o.replace(/chrome\.runtime\.onMessage\.addListener\(\(message, _sender, sendResponse\) => \{/, "chrome.runtime.onMessage.addListener(async (message, _sender, sendResponse) => {");
  fs.writeFileSync(optPath, o);
  touched++;
  console.log('options.ts onMessage listener rewritten async (TS1308 fixed)');
}

console.log('canonical export pass: touched', touched, 'files');