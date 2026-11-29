import type {
  Dimensions,
  EnhancementEffect,
  EnhancementMode,
  PerformanceTier,
  RecommendedPresetId,
  RecommendedPresetMode,
} from '../../../types';
import { normalizeEffectReference } from '../../../core/effects/registry';

export const PERFORMANCE_TIERS: readonly PerformanceTier[] = [
  'performance',
  'balanced',
  'quality',
  'ultra',
];

export const DEFAULT_RECOMMENDED_PRESET_MODE_ID = 'recommended-detail-preserving' as const;

/**
 * Recommended preset modes now all resolve to the single ONNX SPAN x2 effect.
 * The labels are kept only for backward-compatible UI display; effectFamily is
 * informational.
 */
export const RECOMMENDED_PRESET_MODES: readonly RecommendedPresetMode[] = [
  {
    id: 'recommended-detail-preserving',
    presetId: 'detail-preserving',
    name: 'Detail Preserving',
    nameKey: 'recommendedDetailPreserving',
    effectFamily: 'ONNX SPANx2',
    isBuiltIn: true,
    isRecommended: true,
  },
  {
    id: 'recommended-compression-cleanup',
    presetId: 'compression-cleanup',
    name: 'Compression Cleanup',
    nameKey: 'recommendedCompressionCleanup',
    effectFamily: 'ONNX SPANx2',
    isBuiltIn: true,
    isRecommended: true,
  },
  {
    id: 'recommended-soft-style',
    presetId: 'soft-style',
    name: 'Soft Style',
    nameKey: 'recommendedSoftStyle',
    effectFamily: 'ONNX SPANx2',
    isBuiltIn: true,
    isRecommended: true,
  },
];

/** Every tier resolves to the single onnx SPAN x2 effect ID. */
export const RECOMMENDED_PRESET_MATRIX: Readonly<Record<RecommendedPresetId, Readonly<Record<PerformanceTier, string>>>> = {
  'detail-preserving': {
    performance: 'onnx/Upscale/SPANx2',
    balanced: 'onnx/Upscale/SPANx2',
    quality: 'onnx/Upscale/SPANx2',
    ultra: 'onnx/Upscale/SPANx2',
  },
  'compression-cleanup': {
    performance: 'onnx/Upscale/SPANx2',
    balanced: 'onnx/Upscale/SPANx2',
    quality: 'onnx/Upscale/SPANx2',
    ultra: 'onnx/Upscale/SPANx2',
  },
  'soft-style': {
    performance: 'onnx/Upscale/SPANx2',
    balanced: 'onnx/Upscale/SPANx2',
    quality: 'onnx/Upscale/SPANx2',
    ultra: 'onnx/Upscale/SPANx2',
  },
};

export interface RecommendedPresetResolutionContext {
  targetResolutionSetting: string;
  sourceDimensions?: Dimensions;
  targetDimensions?: Dimensions;
}

const EXPLICIT_RESOLUTION_STAGE_COUNTS: Readonly<Record<string, number>> = {
  x2: 1,
  x4: 2,
  x8: 3,
};
const MAX_RECOMMENDED_PRESET_STAGES = 3;

export function isRecommendedPresetMode(mode: EnhancementMode): mode is RecommendedPresetMode {
  return 'isRecommended' in mode && mode.isRecommended === true;
}

export function isRecommendedPresetModeId(value: unknown): value is RecommendedPresetMode['id'] {
  return typeof value === 'string'
    && RECOMMENDED_PRESET_MODES.some(mode => mode.id === value);
}

export function getRecommendedPresetEffectId(
  presetId: RecommendedPresetId,
  tier: PerformanceTier,
): string {
  return RECOMMENDED_PRESET_MATRIX[presetId][tier];
}

export function resolveRecommendedPresetStageCount(
  context?: RecommendedPresetResolutionContext,
): number {
  if (!context) {
    return 1;
  }

  const explicitStageCount = EXPLICIT_RESOLUTION_STAGE_COUNTS[context.targetResolutionSetting];
  if (typeof explicitStageCount === 'number') {
    return explicitStageCount;
  }

  const { sourceDimensions, targetDimensions } = context;
  if (!sourceDimensions || !targetDimensions) {
    return 1;
  }

  const dimensions = [
    sourceDimensions.width,
    sourceDimensions.height,
    targetDimensions.width,
    targetDimensions.height,
  ];
  if (dimensions.some(dimension => !Number.isFinite(dimension) || dimension <= 0)) {
    return 1;
  }

  const actualScale = Math.max(
    targetDimensions.width / sourceDimensions.width,
    targetDimensions.height / sourceDimensions.height,
    1,
  );
  const stageCount = Math.ceil(Math.log2(actualScale));
  return Math.min(MAX_RECOMMENDED_PRESET_STAGES, Math.max(1, stageCount));
}

export function resolveRecommendedPresetEffects(
  presetId: RecommendedPresetId,
  tier: PerformanceTier,
  resolutionContext?: RecommendedPresetResolutionContext,
): EnhancementEffect[] {
  const effectId = getRecommendedPresetEffectId(presetId, tier);
  // SPAN x2 is a single x2 stage; remaining stage count is clamped to 1 for
  // the ONNX backend (no shader multi-stage cascade exists anymore).
  const stageCount = 1;

  return Array.from({ length: stageCount }, () => {
    const effect = normalizeEffectReference({ id: effectId });
    if (!effect) {
      throw new Error(`Recommended preset effect is not registered: ${effectId}`);
    }
    return effect;
  });
}