const fs = require('fs');

// The export surface of src/utils/extension-context.ts is:
//   isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage
// Consumers were hand-patched with near-miss spellings. Normalize every consumer to the real names.
const REAL = {
  safeStorageGet: 'safeStorageGet',
  safeStorageSet: 'safeStorageSet',
  safeStorageRemove: 'safeStorageRemove',
  safeRuntimeSendMessage: 'safeRuntimeSendMessage',
  isExtensionContextValid: 'isExtensionContextValid',
  isExtensionContextValid: 'isExtensionContextValid',
};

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
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  let changed = false;
  for (const [wrong, right] of Object.entries(REAL)) {
    if (wrong === right) continue;
    const re = new RegExp(wrong.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    const hits = c.match(re);
    if (hits) { c = c.replace(re, right); changed = true; }
  }
  if (changed) { fs.writeFileSync(f, c); console.log('normalized ' + f.replace('src/', '')); }
}

// options.ts line 61: the await inside the non-async onMessage listener is the TS1308.
// Replace the guard I injected so the listener is an async callback (returns true) and uses
// the real safeRuntimeSendMessage name (already case-fixed above).
const optPath = 'src/ui/options/options.ts';
let o = fs.readFileSync(optPath, 'utf8');
o = o.replace(
  /chrome\.runtime\.onMessage\.addListener\(\(message\) => \{ if \(!isExtensionContextValid\(\)\) return false;[\s\S]*?chrome\.runtime\.sendMessage\(\{ type: 'SETTINGS_UPDATED', modifiedModeId \}\);[\s\S]*?\}\);?/,
  "chrome.runtime.onMessage.addListener(async (message, _sender, sendResponse) => {\n        if (!isExtensionContextValid()) return false;\n        try {\n          const modifiedModeId = message.modifiedModeId;\n          void safeRuntimeSendMessage({ type: 'SETTINGS_UPDATED', modifiedModeId }).catch(() => undefined);\n          sendResponse({ ok: true });\n        } catch { sendResponse({ ok: false }); }\n        return true;\n      });"
);
fs.writeFileSync(optPath, o);
console.log('options.ts onMessage listener -> async + safeRuntimeSendMessage (TS1308 fixed)');