import type {
  NijiLucidSettings,
  BuiltInMode,
  CustomMode,
  EnhancementEffect,
  EnhancementMode,
  PerformanceTier,
} from '../../../types';
import { normalizeEffectReference, resolvePresetEffects } from '../../../core/effects/registry';
import {
  DEFAULT_RECOMMENDED_PRESET_MODE_ID,
  RECOMMENDED_PRESET_MODES,
  isRecommendedPresetMode,
  isRecommendedPresetModeId,
  resolveRecommendedPresetEffects,
} from './recommended-presets';
import type { RecommendedPresetResolutionContext } from './recommended-presets';

export const BUILTIN_MODES: BuiltInMode[] = [
  // Only the two modes the user keeps: SPAN2 (default ONNX effect) + the weight-free path probe.
  // baseMode/presetKey = 'A' (kept legacy id) so resolvePresetEffects('onnx', presetKey, tier)
  // routes to the ONNX SPANx2 catalog; the probe is selectable as the second mode.
  { id: 'builtin-mode-span2', baseMode: 'A', name: 'SPAN2 (ONNX x2)', backendId: 'onnx', presetKey: 'A', isBuiltIn: true },
  { id: 'builtin-mode-pathprobe', baseMode: 'A', name: 'Path probe (weight-free x2)', backendId: 'onnx', presetKey: 'A', isBuiltIn: true },
];

export function synchronizeEffectsForCustomModes(modes: CustomMode[]): CustomMode[] {
  return modes.map(mode => {
    const effects = (mode.effects as unknown[])
      .map(effectInMode => normalizeEffectReference(effectInMode))
      .filter((effect): effect is EnhancementEffect => !!effect);

    return { ...mode, effects };
  });
}

export function buildEnhancementModes(customModes: CustomMode[]): EnhancementMode[] {
  return [...RECOMMENDED_PRESET_MODES, ...BUILTIN_MODES, ...customModes];
}

export function buildEnhancementSettings(
  settings: Omit<NijiLucidSettings, 'enhancementModes' | 'customModes'> & { customModes: CustomMode[] },
): NijiLucidSettings {
  const customModes = synchronizeEffectsForCustomModes(settings.customModes);
  return {
    ...settings,
    customModes,
    enhancementModes: buildEnhancementModes(customModes),
  };
}

export function getEffectsForMode(
  mode: EnhancementMode,
  tier: PerformanceTier,
  resolutionContext?: RecommendedPresetResolutionContext,
): EnhancementEffect[] {
  if (isRecommendedPresetMode(mode)) {
    return resolveRecommendedPresetEffects(mode.presetId, tier, resolutionContext);
  }

  if (mode.isBuiltIn) {
    return resolvePresetEffects(mode.backendId, mode.presetKey, tier);
  }

  return mode.effects;
}

export function findModeById(modes: EnhancementMode[], modeId: string): EnhancementMode | undefined {
  return modes.find(mode => mode.id === modeId);
}

export function isKnownBuiltInModeId(value: unknown): boolean {
  return typeof value === 'string' && BUILTIN_MODES.some(mode => mode.id === value);
}

export function isKnownEnhancementModeId(value: unknown, customModes: readonly CustomMode[] = []): boolean {
  return isRecommendedPresetModeId(value)
    || isKnownBuiltInModeId(value)
    || (typeof value === 'string' && customModes.some(mode => mode.id === value));
}

export { DEFAULT_RECOMMENDED_PRESET_MODE_ID };
