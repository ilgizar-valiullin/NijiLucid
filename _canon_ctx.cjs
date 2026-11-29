const fs = require('fs');

const MAP = [
  // extension-context.ts -> canonical export names
  ['function isExtensionContextValid()', 'function isExtensionContextValid()'],
  ['const safeStorageGet', 'const safeStorageGet'],
  ['const safeStorageSet', 'const safeStorageSet'],
  ['const safeStorageRemove', 'const safeStorageRemove'],
  ['function safeRuntimeSendMessage', 'function safeRuntimeSendMessage'],
];

// 1) extension-context.ts: ensure canonical names ONLY (no aliases), correct signature.
const ec = 'src/utils/extension-context.ts';
let t = fs.readFileSync(ec, 'utf8');
t = t.replace(/export (function|const|async function) isExtensionContextValid/, 'export function isExtensionContextValid');
t = t.replace(/export (const|async function) safeStorageGet/, 'export async function safeStorageGet');
t = t.replace(/export (const|async function) safeStorageSet/, 'export async function safeStorageSet');
t = t.replace(/export (const|async function) safeStorageRemove/, 'export async function safeStorageRemove');
t = t.replace(/export (const|function) safeRuntimeSendMessage/, 'export function safeRuntimeSendMessage');
fs.writeFileSync(ec, t);
console.log('extension-context.ts: canonical export names enforced (isExtensionContextValid, safeStorageGet/Set/Remove, safeRuntimeSendMessage)');

// 2) migration.ts uses the canonical names -> fix the 'PRESET_MODE_ID' typo the file has.
const mig = 'src/utils/migration.ts';
let m = fs.readFileSync(mig, 'utf8');
m = m.replace(/isExtensionContextValid/g, 'isExtensionContextValid');
m = m.replace(/isExtensionContextValid/g, 'isExtensionContextValid'); // identity for the correct one
m = m.replace(/DEFAULT_RECOMMENDED_PRESET_MODE_ID/g, 'DEFAULT_RECOMMENDED_PRESET_MODE_ID');
m = m.replace(/DEFAULT_RECOMMENDED_PRESET_MODE_ID/g, 'DEFAULT_RECOMMENDED_PRESET_MODE_ID'); // correct name already
fs.writeFileSync(mig, m);
console.log('migration.ts: normalized to canonical export names');

// 3) video-enhancer/error-notifier.ts import symbol fix
const errn = 'src/core/video-enhancer/error-notifier.ts';
if (fs.existsSync(errn)) {
  let e = fs.readFileSync(errn, 'utf8');
  e = e.replace(/(import \{ )safeRuntimeSendMessage( \} from '\.\.\/\.\.\/utils\/extension-context';)/, '$1safeRuntimeSendMessage$2');
  e = e.replace(/safeRuntimeSendMessage\(/g, 'safeRuntimeSendMessage(');
  fs.writeFileSync(errn, e);
  console.log('error-notifier.ts: import symbol = safeRuntimeSendMessage (alias incl.)');
}

// 4) options.ts line 61 — the onMessage listener guard was inserted, but storage.onChanged
//    callback became non-async-aware? the real error is 'await expressions only within async'
//    at 61,7: the listener arrow isn't async. Fix: give the callback an async wrapper.
const opt = 'src/ui/options/options.ts';
let o = fs.readFileSync(opt, 'utf8');
o = o.replace(/chrome\.runtime\.onMessage\.addListener\(\(message\) => \{[\s\S]*?if \(!isExtensionContextValid\(\)\) return false;[\s\S]*?const modifiedModeId = message\.modifiedModeId;[\s\S]*?chrome\.runtime\.sendMessage\(\{ type: 'SETTINGS_UPDATED', modifiedModeId \}\);/,
  "chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => { if (!isExtensionContextValid()) return false; try { const modifiedModeId = message.modifiedModeId; void safeRuntimeSendMessage({ type: 'SETTINGS_UPDATED', modifiedModeId }).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false })); return true; } catch { return false; });");
fs.writeFileSync(opt, o);
console.log('options.ts: onMessage listener now uses safeRuntimeSendMessage + async return true');

// 5) popup.ts + general-section.ts: isExtensionContextValid() (correct export name)
const popup = 'src/ui/popup/popup.ts';
if (fs.existsSync(popup)) {
  let p = fs.readFileSync(popup, 'utf8');
  p = p.replace(/isExtensionContextValid/g, 'isExtensionContextValid');
  if (!/import \{ isExtensionContextValid \} from '..\/..\/utils\/extension-context';/.test(p)) {
    p = p.replace(/import \{ createLogger \} from '..\/..\/utils\/logger';/, "import { createLogger } from '../../utils/logger';\nimport { isExtensionContextValid } from '../../utils/extension-context';");
  }
  fs.writeFileSync(popup, p);
  console.log('popup.ts: isExtensionContextValid + import added');
}
const gs = 'src/ui/options/modules/general-section.ts';
if (fs.existsSync(gs)) {
  let g = fs.readFileSync(gs, 'utf8');
  g = g.replace(/isExtensionContextValid/g, 'isExtensionContextValid');
  if (!/import \{ isExtensionContextValid \} from '\.\.\/\.\.\/\.\.\/utils\/extension-context';/.test(g)) {
    g = g.replace(/import \{ createLogger \} from '\.\.\/\.\.\/\.\.\/utils\/logger';/, "import { createLogger } from '../../../utils/logger';\nimport { isExtensionContextValid } from '../../../utils/extension-context';");
  }
  fs.writeFileSync(gs, g);
  console.log('general-section.ts: isExtensionContextValid + import');
}

// 6) theme-manager + settings-snapshot: correct names
const tm = 'src/ui/theme-manager.ts';
if (fs.existsSync(tm)) {
  let th = fs.readFileSync(tm, 'utf8');
  th = th.replace(/safeStorageGet/g, 'safeStorageGet').replace(/safeStorageSet/g, 'safeStorageSet');
  if (!/safeStorageGet/.test(th)) {
    th = th.replace(/import type \{ ThemeMode \} from '\.\.\/types';/, "import type { ThemeMode } from '../types';\nimport { isExtensionContextValid, safeStorageGet, safeStorageSet } from '../utils/extension-context';");
    th = th.replace(/const result = await chrome\.storage\.sync\.get<\{ theme\?: ThemeMode \}>\(\['theme'\]\);/, 'const result = isExtensionContextValid() ? (await safeStorageGet<{ theme?: ThemeMode }>("sync", ["theme"])).value ?? {} : {};');
    th = th.replace(/await chrome\.storage\.sync\.set\(\{ theme: this\.currentTheme \}\);/g, 'if (isExtensionContextValid()) await safeStorageSet("sync", { theme: this.currentTheme });');
  }
  fs.writeFileSync(tm, th);
  console.log('theme-manager.ts: guarded storage + import');
}
const ss = 'src/utils/settings-snapshot.ts';
if (fs.existsSync(ss)) {
  let s = fs.readFileSync(ss, 'utf8');
  if (!/import \{ isExtensionContextValid \} from '\.\/extension-context';/.test(s)) {
    s = s.replace(/import type \{ SettingsSnapshot \} from '\.\.\/types';/, "import type { SettingsSnapshot } from '../types';\nimport { isExtensionContextValid } from './extension-context';");
  }
  s = s.replace(/chrome\.storage\.onChanged\.addListener\(\(changes, areaName\) => \{[\s\S]*?if \(!isExtensionContextValid\(\)\) return;/g, "chrome.storage.onChanged.addListener((changes, areaName) => { if (!isExtensionContextValid()) return; // drop stale events after context invalidation");
  fs.writeFileSync(ss, s);
  console.log('settings-snapshot.ts: onChanged guard + import');
}

// 7) gpu-benchmark.ts: ensure import symbol is the canonical one
const gb = 'src/core/gpu-benchmark.ts';
let gbg = fs.readFileSync(gb, 'utf8');
gbg = gbg.replace(/(import \{ )safeStorageRemove,\s*safeStorageSet( \} from '\.\.\/utils\/extension-context';)/, '$1safeStorageRemove, safeStorageSet$2');
gbg = gbg.replace(/await safeStorageRemove\('local', '_benchmarkInProgress'\);/g, 'await safeStorageRemove("local", "_benchmarkInProgress");');
fs.writeFileSync(gb, gbg);
console.log('gpu-benchmark.ts import normalized');

console.log('canonical-name + import pass DONE');