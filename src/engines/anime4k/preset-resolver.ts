// Anime4K preset resolver superseded by the ONNX preset resolver.
import { resolveOnnxPreset } from '../../onnx/onnx-registry';
import type { PerformanceTier } from '../../types';

// Alias kept for the verify/browser harness (old test symbol).
export function resolveAnime4kPresetEffectChain(modeId: string, tier: PerformanceTier) {
  return resolveOnnxPreset(modeId, tier);
}

// Canonical preset resolver used by the UI.
export function resolveAnime4kPreset(modeId: string, tier: PerformanceTier) {
  return resolveOnnxPreset(modeId, tier);
}
