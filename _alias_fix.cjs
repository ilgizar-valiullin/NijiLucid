const fs = require('fs');

// Canonical names in src/utils/extension-context.ts:
//   isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage
const REAL = {
  'isExtensionContextValid': 'isExtensionContextValid',
  'safeStorageGet': 'safeStorageGet',
  'safeStorageSet': 'safeStorageSet',
  'safeStorageRemove': 'safeStorageRemove',
  'safeRuntimeSendMessage': 'safeRuntimeSendMessage',
};
const ALIASES = [
  ['isExtensionContextValid', 'isExtensionContextValid'],
  ['isExtensionContextValid', 'isExtensionContextValid'],
  ['safeStorageGet', 'safeStorageGet'],
  ['safeStorageGet', 'safeStorageGet'],
  ['safeStorageSet', 'safeStorageSet'],
  ['safeStorageSet', 'safeStorageSet'],
  ['safeStorageRemove', 'safeStorageRemove'],
  ['safeRuntimeSendMessage', 'safeRuntimeSendMessage'],
  ['safeRuntimeSendMessage', 'safeRuntimeSendMessage'],
];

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
  'src/core/renderer/index.ts',
  'src/core/gpu-benchmark.ts',
];
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  let changed = false;
  // correct-case names are already fine; only near-miss wrong spellings need rewrite.
  for (const [wrong, right] of ALIASES) {
    if (wrong === right) continue;
    const re = new RegExp(wrong.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    if (c.match(re)) { c = c.replace(re, right); changed = true; console.log('   ' + f.replace('src/', '') + ' ' + wrong + ' -> ' + right); }
  }
  if (changed) fs.writeFileSync(f, c);
}

// options.ts TS1308: the onMessage listener was inserted synchronously and contains an `await`
// from the old text. Rewrite it to a plain async listener that returns true and uses the
// canonical safeRuntimeSendMessage (already imported via the case pass? ensure import).
(async () => {
  const p = 'src/ui/options/options.ts';
  let c = fs.readFileSync(p, 'utf8');
  // ensure import
  if (!/import \{ isExtensionContextValid/.test(c)) {
    c = c.replace(
      "import { createLogger } from '../../utils/logger';",
      "import { createLogger } from '../../utils/logger';\nimport { isExtensionContextValid, safeRuntimeSendMessage } from '../../utils/extension-context';"
    );
  }
  // replace the whole listener block (whatever shape) with a correct async one
  c = c.replace(
    /chrome\.runtime\.onMessage\.addListener\(\s*(async\s*)?\(message[\s\S]*?\}\s*\)[;,]?\s*\)/g,
    "chrome.runtime.onMessage.addListener(async (message, _sender, sendResponse) => {\n        if (!isExtensionContextValid()) { sendResponse({ ok: false }); return true; }\n        try {\n          const modifiedModeId = message.modifiedModeId;\n          void safeRuntimeSendMessage({ type: 'SETTINGS_UPDATED', modifiedModeId }).catch(() => undefined);\n          sendResponse({ ok: true });\n        } catch { sendResponse({ ok: false }); }\n        return true;\n      });"
  );
  // storage.onChanged guard uses the canonical name
  c = c.replace(/if \(!isExtensionContextValid\(\)\) return;/g, 'if (!isExtensionContextValid()) return;');
  fs.writeFileSync(p, c);
  console.log('options.ts onMessage listener rewritten (async, returns true, safeRuntimeSendMessage)');
})();

console.log('ALIAS/CANON pass applied');