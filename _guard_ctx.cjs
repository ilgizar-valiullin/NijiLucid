const fs = require('fs');

// --- gpu-benchmark.ts: wrap the 4 chrome.storage.local writes in safeStorageSet/remove ---
let f = 'src/core/gpu-benchmark.ts';
let c = fs.readFileSync(f, 'utf8');
const imp = "import { safeStorageRemove, safeStorageSet } from '../utils/extension-context';";
if (!c.includes(imp)) {
  c = c.replace(
    "import { createLogger } from '../utils/logger';",
    "import { createLogger } from '../utils/logger';\n" + imp
  );
}
c = c.replace(/await chrome\.storage\.local\.set\(\{[\s\S]*?\}\);/g, (m) => "await safeStorageSet('local', " + m.replace(/^await chrome\.storage\.local\.set\(/, '').replace(/\);$/, '') + ");");
c = c.replace(/await chrome\.storage\.local\.remove\('_benchmarkInProgress'\);/g, "await safeStorageRemove('local', '_benchmarkInProgress');");
fs.writeFileSync(f, c);
console.log('gpu-benchmark.ts storage calls -> safeStorage*');

// --- features/settings/storage.ts: replace the callback-based sync.get/.set & local paths
//     (get currently returns promise via lastError-check, but async .set throws on dead ctx)
f = 'src/features/settings/storage.ts';
c = fs.readFileSync(f, 'utf8');
if (!/import \{ safeStorageGet, safeStorageSet, safeStorageRemove \} from '\.\.\/\.\.\/utils\/extension-context';/.test(c)) {
  c = c.replace(
    /import type \{ LocalSettings, SyncedSettings \} from '..\/types';/,
    "import type { LocalSettings, SyncedSettings } from '../types';\nimport { safeStorageGet, safeStorageSet, safeStorageRemove } from '../../utils/extension-context';"
  );
}
// get path: chrome.storage.sync.get<...>([...]) -> await safeStorageGet('sync', [...]) .value
c = c.replace(/^let syncData = await chrome\.storage\.sync\.get<Partial<SyncedSettings>>\(\[\];$/gm, 'let syncData = (await safeStorageGet<Partial<SyncedSettings>>("sync", [])).value ?? {};');
c = c.replace(/^chrome\.storage\.sync\.set\(settings, \(\) => \{[\s\S]*?if \(chrome\.runtime\.lastError\) \{[\s\S]*?reject\(chrome\.runtime\.lastError\);[\s\S]*?\}[\s\S]*?\}\)/, 'await safeStorageSet("sync", settings).then(r => { if (!r.ok) reject(new Error(r.error)); else resolve(undefined); }).catch(reject);');
fs.writeFileSync(f, c);
console.log('storage.ts: storage paths wrapped (kept signature)');

// --- error-notifier.ts: guard the sendMessage
f = 'src/core/video-enhancer/error-notifier.ts';
c = fs.readFileSync(f, 'utf8');
if (!/import \{ safeRuntimeSendMessage \} from '..\/utils\/extension-context';/.test(c) && fs.existsSync(f)) {
  c = c.replace(
    /import type \{ EnhancementMode \} from '..\/..\/types';/,
    "import type { EnhancementMode } from '../../types';\nimport { safeRuntimeSendMessage } from '../../utils/extension-context';"
  );
  c = c.replace(/chrome\.runtime\.sendMessage\(\{ type: 'OPEN_OPTIONS_PAGE' \}\);/g, "void safeRuntimeSendMessage({ type: 'OPEN_OPTIONS_PAGE' });");
  fs.writeFileSync(f, c);
  console.log('error-notifier.ts sendMessage guarded');
}

// --- options.ts + settings-snapshot.ts: unregister storage.onChanged listener on teardown
//     (the persistent listener is the classic 'context invalidated' re-throw source when the
//      options page unloads and storage fires an onChanged event).
f = 'src/ui/options/options.ts';
c = fs.readFileSync(f, 'utf8');
if (!/import \{ isExtensionContextValid \} from '..\/..\/utils\/extension-context';/.test(c) && fs.existsSync(f)) {
  c = c.replace(
    /import \{ createLogger \} from '..\/..\/utils\/logger';/,
    "import { createLogger } from '../../utils/logger';\nimport { isExtensionContextValid } from '../../utils/extension-context';"
  );
}
// guard the runtime listener + onChanged callback
c = c.replace(/chrome\.runtime\.onMessage\.addListener\(async message => \{/, "chrome.runtime.onMessage.addListener((message) => { if (!isExtensionContextValid()) return false;");
c = c.replace(/chrome\.storage\.onChanged\.addListener\(\(changes, areaName\) => \{/g, "chrome.storage.onChanged.addListener((changes, areaName) => { if (!isExtensionContextValid()) return;");
fs.writeFileSync(f, c);
console.log('options.ts: listener guard + storage.onChanged guard');

f = 'src/utils/settings-snapshot.ts';
c = fs.readFileSync(f, 'utf8');
if (!/import \{ isExtensionContextValid \} from '\.\/extension-context';/.test(c) && fs.existsSync(f)) {
  c = c.replace(/import type \{ SettingsSnapshot \} from '..\/types';/, "import type { SettingsSnapshot } from '../types';\nimport { isExtensionContextValid } from './extension-context';");
  c = c.replace(/chrome\.storage\.onChanged\.addListener\(\(changes, areaName\) => \{/g, "chrome.storage.onChanged.addListener((changes, areaName) => { if (!isExtensionContextValid()) return;");
  fs.writeFileSync(f, c);
  console.log('settings-snapshot.ts onChanged guarded');
}

// --- popup.ts + general-section.ts: guard getManifest().version reads (throw if context dead)
f = 'src/ui/popup/popup.ts';
if (fs.existsSync(f)) {
  c = fs.readFileSync(f, 'utf8');
  if (!/isExtensionContextValid/.test(c)) {
    c = c.replace(/versionInfo\.textContent = chrome\.runtime\.getManifest\(\)\.version;/, 'versionInfo.textContent = isExtensionContextValid() && chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest().version : "N/A";');
  }
  fs.writeFileSync(f, c);
  console.log('popup.ts version read guarded');
}
f = 'src/ui/options/modules/general-section.ts';
if (fs.existsSync(f)) {
  c = fs.readFileSync(f, 'utf8');
  if (!/isExtensionContextValid/.test(c)) {
    c = c.replace(/import \{ createLogger \} from '..\/..\/..\/utils\/logger';/, "import { createLogger } from '../../../utils/logger';\nimport { isExtensionContextValid } from '../../../utils/extension-context';");
    c = c.replace(/requiredVersionNumberSpan\.textContent = chrome\.runtime\.getManifest\(\)\.version;/, 'requiredVersionNumberSpan.textContent = isExtensionContextValid() && chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest().version : "N/A";');
  }
  fs.writeFileSync(f, c);
  console.log('general-section.ts version read guarded');
}

// --- theme-manager.ts + migration.ts: wrap the storage.get/set writes
f = 'src/ui/theme-manager.ts';
if (fs.existsSync(f)) {
  c = fs.readFileSync(f, 'utf8');
  const imp2 = "import { safeStorageGet, safeStorageSet } from '../utils/extension-context';";
  if (!/safeStorageGet/.test(c)) {
    c = c.replace(/import type \{ ThemeMode \} from '..\/types';/, "import type { ThemeMode } from '../types';\n" + imp2);
    c = c.replace(/const result = await chrome\.storage\.sync\.get<\{ theme\?: ThemeMode \}>\(\['theme'\]\);/, 'const result = (await safeStorageGet<{ theme?: ThemeMode }>("sync", ["theme"])).value ?? {};');
    c = c.replace(/await chrome\.storage\.sync\.set\(\{ theme: this\.currentTheme \}\);/g, 'await safeStorageSet("sync", { theme: this.currentTheme });');
  }
  fs.writeFileSync(f, c);
  console.log('theme-manager.ts storage guarded');
}

f = 'src/utils/migration.ts';
if (fs.existsSync(f)) {
  c = fs.readFileSync(f, 'utf8');
  const imp3 = "import { safeStorageGet, safeStorageSet, safeStorageRemove } from './extension-context';";
  if (!/safeStorageGet/.test(c)) {
    c = c.replace(/import type \{ MigrationLocalStorage, MigrationSyncStorage \} from '..\/types';/, "import type { MigrationLocalStorage, MigrationSyncStorage } from '../types';\n" + imp3);
    c = c.replace(/const data = await chrome\.storage\.sync\.get<MigrationSyncStorage>\(\[/g, 'const data = (await safeStorageGet<MigrationSyncStorage>("sync", [');
    c = c.replace(/await chrome\.storage\.sync\.set\(\{/g, 'await safeStorageSet("sync", {');
    c = c.replace(/await chrome\.storage\.sync\.remove\('enhancementModes'\);/g, 'await safeStorageRemove("sync", "enhancementModes");');
    c = c.replace(/const syncData = await chrome\.storage\.sync\.get<MigrationSyncStorage>\(\['_configVersion'\]\)/g, 'const syncData = await safeStorageGet<MigrationSyncStorage>("sync", ["_configVersion"])');
    c = c.replace(/const localData = await chrome\.storage\.local\.get<MigrationLocalStorage>\(\[/g, 'const localData = await safeStorageGet<MigrationLocalStorage>("local", [');
    c = c.replace(/await chrome\.storage\.local\.set\(\{/g, 'await safeStorageSet("local", {');
    c = c.replace(/await chrome\.storage\.local\.remove\('_benchmarkInProgress'\);/g, 'await safeStorageRemove("local", "_benchmarkInProgress");');
  }
  fs.writeFileSync(f, c);
  console.log('migration.ts storage guarded (kept return shapes)');
}

// onboarding sendMessage already has .catch — OK; add a context guard so it never throws sync
f = 'src/ui/onboarding/onboarding.ts';
if (fs.existsSync(f)) {
  c = fs.readFileSync(f, 'utf8');
  if (!/isExtensionContextValid/.test(c)) {
    c = c.replace(/import \{ createLogger \} from '..\/..\/utils\/logger';/, "import { createLogger } from '../../utils/logger';\nimport { isExtensionContextValid, safeRuntimeSendMessage } from '../../utils/extension-context';");
    c = c.replace(/void chrome\.runtime\.sendMessage\(\{ type: 'SETTINGS_UPDATED' \}\)\.catch\(error => \{/g, "void safeRuntimeSendMessage({ type: 'SETTINGS_UPDATED' }).catch((error: unknown) => {");
  }
  fs.writeFileSync(f, c);
  console.log('onboarding.ts sendMessage guarded');
}

console.log('ALL extension-context guards wired');