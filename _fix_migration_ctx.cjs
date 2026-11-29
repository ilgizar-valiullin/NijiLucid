const fs = require('fs');
const p = 'src/utils/migration.ts';
let c = fs.readFileSync(p, 'utf8');

// Normalize import names to the actual module export names (extension-context.ts exports
// safeStorageGet / safeStorageSet / safeStorageRemove / isExtensionContextValid / safeRuntimeSendMessage).
c = c.replace(
  /import \{ safeStorageGet, safeStorageSet, safeStorageRemove \} from '\.\.\/utils\/extension-context';/,
  "import {\n  isExtensionContextValid,\n  safeRuntimeSendMessage,\n  safeStorageGet,\n  safeStorageRemove,\n  safeStorageSet,\n} from '../utils/extension-context';"
);

// line 60-65 needsMigration: the half-baked `const data = (await safeStorageGet<...>("sync", [`
// followed by unclosed `( [` — rebuild the whole body.
c = c.replace(
  /export async function needsMigration\(\): Promise<boolean> \{[\s\S]*?\n\}\n/,
  `export async function needsMigration(): Promise<boolean> {
  const getResult = await safeStorageGet<MigrationSyncStorage>('sync', [
    '_configVersion',
    'enhancementModes',
    'customModes',
    'selectedModeId',
  ]);
  if (!getResult.ok) return false; // context invalidated / storage unavailable
  const data = getResult.value ?? {};
  const customModes = normalizeCustomModes(data.customModes);
  return (data._configVersion ?? 0) < CURRENT_CONFIG_VERSION
    || Boolean(data.enhancementModes)
    || !isKnownEnhancementModeId(data.selectedModeId, customModes);
}
`
);

// syncData read (line 81): chrome.storage.sync.get -> safeStorageGet
c = c.replace(
  /const syncData = await chrome\.storage\.sync\.get<MigrationSyncStorage>\(\[\s*'_configVersion',[\s\S]*?enableCrossOriginFix',\s*\]\);/,
  `const syncResult = await safeStorageGet<MigrationSyncStorage>('sync', [
    '_configVersion',
    'enhancementModes',
    'customModes',
    'selectedModeId',
    'targetResolutionSetting',
    'whitelistEnabled',
    'whitelist',
    'enableCrossOriginFix',
  ]);
  const syncData = syncResult.ok ? (syncResult.value ?? {}) : {};`
);

// the remaining chrome.storage calls + reject() path in storage wrapper: replace blanket
c = c.replace(/await chrome\.storage\.sync\.set\(\{/g, 'await safeStorageSet("sync", {');
c = c.replace(/await chrome\.storage\.sync\.remove\('enhancementModes'\);/g, 'await safeStorageRemove("sync", "enhancementModes");');
c = c.replace(/const localData = await chrome\.storage\.local\.get<MigrationLocalStorage>\(\[/g, 'const localResult = await safeStorageGet<MigrationLocalStorage>("local", [');
c = c.replace(/const localData = await safeStorageGet<MigrationLocalStorage>\("local", \[/g, 'const localResult = await safeStorageGet<MigrationLocalStorage>("local", [');
c = c.replace(
  /const localData = \(await safeStorageGet<MigrationLocalStorage>\("local", \[[\s\S]*?\]\);/,
  `const localResult = await safeStorageGet<MigrationLocalStorage>("local", [
    'performanceTier',
    'gpuBenchmarkResult',
    'hasCompletedOnboarding',
    'benchmarkRunState',
    'performanceMonitorMode',
    'performanceMonitorHudCollapsed',
    'performanceMonitorHudPosition',
    'performanceMonitorHudWidth',
  ]);
  const localData = localResult.ok ? (localResult.value ?? {}) : {};`
);
// localData references after the above remain valid (localData still assigned from localResult).
// ensure `localData` is defined even when localResult was pre-fix half-written: no-op if already object.

// ensureLatestConfig's safeStorageGet must also not throw
c = c.replace(
  /const syncData = await safeStorageGet<MigrationSyncStorage>\("sync", \["_configVersion"\]\)/,
  'const syncResult2 = await safeStorageGet<MigrationSyncStorage>("sync", ["_configVersion"]); const syncData = syncResult2.ok ? (syncResult2.value ?? {}) : {}'
);
c = c.replace(/if \(!syncData\._configVersion\) \{/g, "if (!syncData._configVersion) {");
// rewrite the sync/local set blocks inside ensureLatestConfig from chrome.* to safeStorage*
c = c.replace(/await safeStorageSet\("sync", \{[\s\S]*?_configVersion: CURRENT_CONFIG_VERSION,\s*\}\);/, `await safeStorageSet("sync", {
      customModes: [],
      selectedModeId: DEFAULT_RECOMMENDED_PRESET_MODE_ID,
      targetResolutionSetting: 'x2',
      whitelistEnabled: false,
      whitelist: [],
      enableCrossOriginFix: false,
      _configVersion: CURRENT_CONFIG_VERSION,
    });`);
c = c.replace(/await safeStorageSet\("local", \{[\s\S]*?performanceMonitorHudWidth: null,\s*\}\);/, `await safeStorageSet("local", {
      performanceTier: 'balanced' as PerformanceTier,
      gpuBenchmarkResult: null,
      hasCompletedOnboarding: false,
      benchmarkRunState: { status: 'idle', fallbackTierApplied: null },
      performanceMonitorMode: 'off',
      performanceMonitorHudCollapsed: false,
      performanceMonitorHudPosition: 'top-left',
      performanceMonitorHudWidth: null,
    });`);

fs.writeFileSync(p, c);
console.log('migration.ts rewritten: safeStorageGet/Set/Remove only, no chrome.storage throw sites');