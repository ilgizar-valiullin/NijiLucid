/**
 * 配置迁移模块
 * 将旧版 effect 结构迁移到 backend-aware effect references。
 *
 * Every chrome.storage / runtime call site routes through src/utils/extension-context
 * guards so an in-flight callback that resolves after the owning page or service
 * worker context was invalidated never throws "Extension context invalidated"
 * into the caller (needsMigration / migrateToLatest / ensureLatestConfig are all
 * invoked from both the options page and the background service worker).
 */

import type { CustomMode, EnhancementEffect, LocalSettings, PerformanceTier, SyncedSettings } from '../types';
import { normalizeEffectReference } from '../core/effects/registry';
import {
  DEFAULT_RECOMMENDED_PRESET_MODE_ID,
  isKnownEnhancementModeId,
} from '../features/enhancement/domain/modes';
import { createLogger } from './logger';
import {
  isExtensionContextValid,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from './extension-context';

interface LegacyEnhancementMode {
  id: string;
  name: string;
  isBuiltIn: boolean;
  effects: unknown[];
}

interface MigrationSyncStorage extends Partial<SyncedSettings> {
  _configVersion?: number;
  enhancementModes?: LegacyEnhancementMode[];
}

type MigrationLocalStorage = Partial<LocalSettings>;

const CURRENT_CONFIG_VERSION = 4;
const logger = createLogger('migration');

function normalizeCustomModes(modes: unknown): CustomMode[] {
  if (!Array.isArray(modes)) {
    return [];
  }

  return modes.flatMap((mode): CustomMode[] => {
    if (!mode || typeof mode !== 'object') {
      return [];
    }

    const candidate = mode as Partial<CustomMode> & { effects?: unknown[] };
    if (typeof candidate.id !== 'string' || typeof candidate.name !== 'string') {
      return [];
    }

    const effects = (candidate.effects ?? [])
      .map((effect) => normalizeEffectReference(effect))
      .filter((effect): effect is EnhancementEffect => Boolean(effect));

    return [{
      id: candidate.id,
      name: candidate.name,
      isBuiltIn: false,
      effects,
    }];
  });
}

const SYNC_KEYS = [
  '_configVersion',
  'enhancementModes',
  'customModes',
  'selectedModeId',
  'targetResolutionSetting',
  'whitelistEnabled',
  'whitelist',
  'enableCrossOriginFix',
] as const;

const LOCAL_KEYS = [
  'performanceTier',
  'gpuBenchmarkResult',
  'hasCompletedOnboarding',
  'benchmarkRunState',
  'performanceMonitorMode',
  'performanceMonitorHudCollapsed',
  'performanceMonitorHudPosition',
  'performanceMonitorHudWidth',
] as const;

export async function needsMigration(): Promise<boolean> {
  if (!isExtensionContextValid()) {
    return false; // context already dead; no migration possible (and no throw)
  }
  const result = await safeStorageGet<MigrationSyncStorage>('sync', [...SYNC_KEYS]);
  if (!result.ok) {
    return false; // storage unavailable or context invalidated mid-flight
  }
  const data = result.value ?? {};
  const customModes = normalizeCustomModes(data.customModes);
  return (data._configVersion ?? 0) < CURRENT_CONFIG_VERSION
    || Boolean(data.enhancementModes)
    || !isKnownEnhancementModeId(data.selectedModeId, customModes);
}

function resolveSelectedModeId(value: unknown, customModes: CustomMode[]): string {
  return isKnownEnhancementModeId(value, customModes)
    ? (value as string)
    : DEFAULT_RECOMMENDED_PRESET_MODE_ID;
}

export async function migrateToLatest(): Promise<void> {
  if (!isExtensionContextValid()) {
    logger.info('Skipping migration: extension context invalidated.');
    return;
  }
  logger.info('Migrating configuration to v4.');

  const syncResult = await safeStorageGet<MigrationSyncStorage>('sync', [...SYNC_KEYS]);
  const syncData = syncResult.ok ? (syncResult.value ?? {}) : {};

  const legacyModes = syncData.enhancementModes as LegacyEnhancementMode[] | undefined;
  const customModes = legacyModes
    ? normalizeCustomModes(legacyModes.filter((mode) => !mode.isBuiltIn))
    : normalizeCustomModes(syncData.customModes);

  await safeStorageSet('sync', {
    customModes,
    selectedModeId: resolveSelectedModeId(syncData.selectedModeId, customModes),
    targetResolutionSetting: syncData.targetResolutionSetting || 'x2',
    whitelistEnabled: syncData.whitelistEnabled ?? false,
    whitelist: syncData.whitelist || [],
    enableCrossOriginFix: syncData.enableCrossOriginFix ?? false,
    _configVersion: CURRENT_CONFIG_VERSION,
  });

  await safeStorageRemove('sync', 'enhancementModes');

  const localResult = await safeStorageGet<MigrationLocalStorage>('local', [...LOCAL_KEYS]);
  const localData = localResult.ok ? (localResult.value ?? {}) : {};
  await safeStorageSet('local', {
    performanceTier: (localData.performanceTier || 'balanced') as PerformanceTier,
    gpuBenchmarkResult: localData.gpuBenchmarkResult ?? null,
    hasCompletedOnboarding: localData.hasCompletedOnboarding ?? false,
    benchmarkRunState: localData.benchmarkRunState ?? {
      status: 'idle',
      fallbackTierApplied: null,
    },
    performanceMonitorMode: localData.performanceMonitorMode ?? 'off',
    performanceMonitorHudCollapsed: localData.performanceMonitorHudCollapsed ?? false,
    performanceMonitorHudPosition: localData.performanceMonitorHudPosition ?? 'top-left',
    performanceMonitorHudWidth: localData.performanceMonitorHudWidth ?? null,
  });
  await safeStorageRemove('local', '_benchmarkInProgress');

  logger.info(`Migrated ${customModes.length} custom modes.`);
}

export async function ensureLatestConfig(): Promise<void> {
  if (!isExtensionContextValid()) {
    return;
  }
  if (await needsMigration()) {
    await migrateToLatest();
    return;
  }

  const syncResult = await safeStorageGet<MigrationSyncStorage>('sync', ['_configVersion']);
  const syncData = syncResult.ok ? (syncResult.value ?? {}) : {};
  if (!syncData._configVersion) {
    await safeStorageSet('sync', {
      customModes: [],
      selectedModeId: DEFAULT_RECOMMENDED_PRESET_MODE_ID,
      targetResolutionSetting: 'x2',
      whitelistEnabled: false,
      whitelist: [],
      enableCrossOriginFix: false,
      _configVersion: CURRENT_CONFIG_VERSION,
    });

    await safeStorageSet('local', {
      performanceTier: 'balanced' as PerformanceTier,
      gpuBenchmarkResult: null,
      hasCompletedOnboarding: false,
      benchmarkRunState: {
        status: 'idle',
        fallbackTierApplied: null,
      },
      performanceMonitorMode: 'off',
      performanceMonitorHudCollapsed: false,
      performanceMonitorHudPosition: 'top-left',
      performanceMonitorHudWidth: null,
    });

    logger.info('Initialized new config with defaults.');
  }
}