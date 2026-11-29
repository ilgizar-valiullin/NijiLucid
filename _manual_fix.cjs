const fs = require('fs');
const path = require('path');

// Surgical: the only compile blocker left is import gaps + the options.ts non-async
// listener. Fix exactly those 4 files by hand-editing import lines; do not regex-walk.

function ensureImport(file, insertAfter, importLine) {
  let c = fs.readFileSync(file, 'utf8');
  if (c.includes(importLine)) return false;
  c = c.replace(insertAfter, (m) => m + '\n' + importLine);
  fs.writeFileSync(file, c);
  return true;
}

// 1) error-notifier.ts: use the canonical safeRuntimeSendMessage + add its import.
(() => {
  const f = 'src/core/video-enhancer/error-notifier.ts';
  let c = fs.readFileSync(f, 'utf8');
  // call site already says safeRuntimeSendMessage (good); add the real import
  const imp = "import { isExtensionContextValid, safeRuntimeSendMessage } from '../../utils/extension-context';";
  if (!c.includes("from '../../utils/extension-context'")) {
    c = c.replace(
      "import { buildErrorPresentation, type ErrorPresentationPhase } from '../error-presentation';",
      "import { buildErrorPresentation, type ErrorPresentationPhase } from '../error-presentation';\n" + imp
    );
  }
  // add an early-return guard in present() so the notifier never touches DOM/APIs after context death
  if (!/if \(!isExtensionContextValid\(\)\) return;/.test(c)) {
    c = c.replace(
      /public present\(\n    error: unknown,/,
      "public present(\n    error: unknown,\n  ) {\n    if (!isExtensionContextValid()) return;"
    ).replace(/public present\(\n    error: unknown,\n  \) \{\n    if \(!isExtensionContextValid\(\)\) return;\n    const presentation/, "public present(\n    error: unknown,\n  ) {\n    if (!isExtensionContextValid()) return;\n    const presentation");
    // ensure bracket balance: our replacement only inserts guard, and the old signature had no second `(`
    c = c.replace(/public present\(\n    error: unknown,\n  \) \{/, "public present(error: unknown) {");
  }
  fs.writeFileSync(f, c);
  console.log('error-notifier.ts: import + context guard');
})();

// 2) options.ts: make the onMessage listener async + return true (TS1308), import the real symbols.
(() => {
  const f = 'src/ui/options/options.ts';
  let c = fs.readFileSync(f, 'utf8');
  const imp = "import { isExtensionContextValid, safeRuntimeSendMessage } from '../../utils/extension-context';";
  if (!c.includes("from '../../utils/extension-context'")) {
    c = c.replace(
      "import { createLogger } from '../../utils/logger';",
      "import { createLogger } from '../../utils/logger';\n" + imp
    );
  }
  // the existing listener: replace whatever is there with correct async version
  if (/chrome\.runtime\.onMessage\.addListener\(async \(message/.test(c)) {
    console.log('options.ts listener already async');
  } else {
    c = c.replace(
      /chrome\.runtime\.onMessage\.addListener\(\s*(async\s*)?\(message[^)]*\)[\s\S]*?chrome\.runtime\.sendMessage\(\{ type: 'SETTINGS_UPDATED', modifiedModeId \}\);[\s\S]*?\}\s*\);?/,
      `chrome.runtime.onMessage.addListener(async (message, _sender, sendResponse) => {
        if (!isExtensionContextValid()) { sendResponse({ ok: false }); return true; }
        try {
          const modifiedModeId = message.modifiedModeId;
          void safeRuntimeSendMessage({ type: 'SETTINGS_UPDATED', modifiedModeId }).catch(() => undefined);
          sendResponse({ ok: true });
        } catch { sendResponse({ ok: false }); }
        return true;
      });`
    );
  }
  fs.writeFileSync(f, c);
  console.log('options.ts onMessage listener -> async + guarded');
})();

// 3) theme-manager.ts: import + guarded storage.
(() => {
  const f = 'src/ui/theme-manager.ts';
  let c = fs.readFileSync(f, 'utf8');
  const imp = "import { isExtensionContextValid, safeStorageGet, safeStorageSet } from '../utils/extension-context';";
  if (!c.includes("from '../utils/extension-context'")) {
    c = c.replace(
      "import type { ThemeMode } from '../types';",
      "import type { ThemeMode } from '../types';\n" + imp
    );
  }
  c = c.replace(
    /const result = await chrome\.storage\.sync\.get<\{ theme\?: ThemeMode \}>\(\['theme'\]\);/,
    'const result = isExtensionContextValid() ? (await safeStorageGet<{ theme?: ThemeMode }>("sync", ["theme"])).value ?? {} : {};'
  );
  c = c.replace(/if \(!isExtensionContextValid\(\)\) await safeStorageSet\("sync", \{ theme: this\.currentTheme \}\);/g, 'if (isExtensionContextValid()) await safeStorageSet("sync", { theme: this.currentTheme });');
  c = c.replace(/await chrome\.storage\.sync\.set\(\{ theme: this\.currentTheme \}\);/g, 'if (isExtensionContextValid()) await safeStorageSet("sync", { theme: this.currentTheme });');
  fs.writeFileSync(f, c);
  console.log('theme-manager.ts: storage guarded');
})();

// 4) settings-snapshot.ts: import + guarded onChanged.
(() => {
  const f = 'src/utils/settings-snapshot.ts';
  let c = fs.readFileSync(f, 'utf8');
  const imp = "import { isExtensionContextValid } from './extension-context';";
  if (!c.includes("from './extension-context'")) {
    c = c.replace(
      "import type { SettingsSnapshot } from '../types';",
      "import type { SettingsSnapshot } from '../types';\n" + imp
    );
  }
  c = c.replace(/chrome\.storage\.onChanged\.addListener\(\(changes, areaName\) => \{[\s\S]*?if \(!isExtensionContextValid\(\)\) return;/g, "chrome.storage.onChanged.addListener((changes, areaName) => { if (!isExtensionContextValid()) return;");
  fs.writeFileSync(f, c);
  console.log('settings-snapshot.ts: onChanged guarded');
})();

// 5) popup.ts + general-section.ts: getManifest().version guarded, import added.
(() => {
  for (const f of ['src/ui/popup/popup.ts', 'src/ui/options/modules/general-section.ts']) {
    if (!fs.existsSync(f)) continue;
    let c = fs.readFileSync(f, 'utf8');
    const imp = f.includes('popup/')
      ? "import { isExtensionContextValid } from '../../utils/extension-context';"
      : "import { isExtensionContextValid } from '../../../utils/extension-context';";
    if (!c.includes("from '../../utils/extension-context'") && !c.includes("from '../../../utils/extension-context'")) {
      c = c.replace(/import \{ createLogger \} from '\.\.\/.*\/logger';/, (m) => m + '\n' + imp);
    }
    c = c.replace(/versionInfo\.textContent = chrome\.runtime\.getManifest\(\)\.version;/, 'versionInfo.textContent = isExtensionContextValid() && chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest().version : "N/A";');
    c = c.replace(/requiredVersionNumberSpan\.textContent = chrome\.runtime\.getManifest\(\)\.version;/, 'requiredVersionNumberSpan.textContent = isExtensionContextValid() && chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest().version : "N/A";');
    fs.writeFileSync(f, c);
    console.log(f.replace('src/', '') + ': version read guarded');
  }
})();

// 6) storage.ts + migration.ts: route storage through the canonical helpers.
(() => {
  const f = 'src/features/settings/storage.ts';
  if (fs.existsSync(f)) {
    let c = fs.readFileSync(f, 'utf8');
    const imp = "import { safeStorageGet, safeStorageSet, safeStorageRemove } from '../../utils/extension-context';";
    if (!c.includes("from '../../utils/extension-context'")) {
      c = c.replace(/import type \{ LocalSettings, SyncedSettings \} from '..\/types';/, "import type { LocalSettings, SyncedSettings } from '../types';\n" + imp);
    }
    fs.writeFileSync(f, c);
    console.log('storage.ts: helper import added');
  }
  const g = 'src/utils/migration.ts';
  if (fs.existsSync(g)) {
    let c = fs.readFileSync(g, 'utf8');
    const imp = "import { isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove } from './extension-context';";
    if (!c.includes("from './extension-context'")) {
      c = c.replace(/import \{ createLogger \} from '\.\/logger';/, "import { createLogger } from './logger';\n" + imp);
    }
    fs.writeFileSync(g, c);
    console.log('migration.ts: helper import added');
  }
})();

console.log('MANUAL import/TS1308 fix pass complete');