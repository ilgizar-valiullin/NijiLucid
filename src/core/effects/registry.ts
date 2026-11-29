import type { EffectDescriptor, EffectReference, PerformanceTier } from '../../types';
import { createEffectReference } from './reference';
import {
  onnxEffectDescriptors,
  onnxBackend,
  resolveOnnxPreset,
} from '../../onnx/onnx-registry';

/**
 * The shader backends (Anime4K / ArtCNN / ACNet / CuNNy / core) are superseded
 * by the ONNX Runtime Web backend (SPAN x2 FP32). Only the onnx effect is
 * registered. Legacy effect IDs from saved settings are remapped to the single
 * onnx SPAN x2 effect so existing custom modes keep resolving.
 */

const descriptors: EffectDescriptor[] = [...onnxEffectDescriptors];
const descriptorById = new Map(descriptors.map(d => [d.id, d]));
const descriptorByBackendKey = new Map(descriptors.map(d => [`${d.backendId}:${d.key}`, d]));

export const internalResizeEffectReference: EffectReference = createEffectReference(onnxEffectDescriptors[0]);

const legacyIdRemap: Readonly<Record<string, EffectDescriptor>> = (() => {
  const onnxDescriptor = onnxEffectDescriptors[0];
  const map: Record<string, EffectDescriptor> = {};
  const legacyIds = [
    'anime4k/Deblur/DoG',
    'anime4k/Denoise/BilateralMean',
    'anime4k/Restore/CNNM',
    'anime4k/Restore/CNNS',
    'anime4k/Restore/CNNL',
    'anime4k/Restore/CNNSoftM',
    'anime4k/Restore/CNNSoftVL',
    'anime4k/Restore/CNNVL',
    'anime4k/Restore/CNNUL',
    'anime4k/Restore/GANUUL',
    'anime4k/Upscale/CNNx2M',
    'anime4k/Upscale/CNNx2S',
    'anime4k/Upscale/CNNx2L',
    'anime4k/Upscale/CNNx2VL',
    'anime4k/Upscale/DenoiseCNNx2VL',
    'anime4k/Upscale/CNNx2UL',
    'anime4k/Upscale/GANx3L',
    'anime4k/Upscale/GANx4UUL',
    'anime4k/Helper/ClampHighlights',
    'artcnn/Upscale/C4F16',
    'artcnn/Upscale/C4F16_DS',
    'artcnn/Upscale/C4F16_DN',
    'artcnn/Upscale/C4F32',
    'artcnn/Upscale/C4F32_DS',
    'artcnn/Upscale/C4F32_DN',
    'acnet/Upscale/ARNet/F8B8_BOX_HDN',
    'acnet/Upscale/ARNet/F8B8',
    'acnet/Upscale/ARNet/F8B16_BOX_HDN',
    'acnet/Upscale/ARNet/F8B16',
    'acnet/Upscale/ARNet/F8B32_BOX_HDN',
    'acnet/Upscale/ARNet/F8B32',
    'acnet/Upscale/ARNet/F8B64_BOX_HDN',
    'acnet/Upscale/ARNet/F8B64',
    'acnet/Upscale/ARNet/LegacyGAN',
    'cunny/Upscale/DS/2x12',
    'cunny/Upscale/DS/3x12',
    'cunny/Upscale/DS/4x12',
    'cunny/Upscale/DS/4x16',
    'cunny/Upscale/DS/4x24',
    'cunny/Upscale/DS/4x32',
    'cunny/Upscale/DS/8x32',
    'cunny/Upscale/DS/Faster',
    'cunny/Upscale/DS/Fast',
    'cunny/Upscale/Soft/2x12',
    'cunny/Upscale/Soft/3x12',
    'cunny/Upscale/Soft/4x12',
    'cunny/Upscale/Soft/4x16',
    'cunny/Upscale/Soft/4x24',
    'cunny/Upscale/Soft/4x32',
    'cunny/Upscale/Soft/8x32',
    'cunny/Upscale/Soft/Faster',
    'cunny/Upscale/Soft/Fast',
  ];
  for (const id of legacyIds) {
    map[id] = onnxDescriptor;
  }
  return map;
})();

export function listEffectDescriptors(includeHidden = false): EffectDescriptor[] {
  return descriptors.filter(d => includeHidden || !d.hidden);
}

export function getEffectDescriptorById(id: string): EffectDescriptor | undefined {
  return descriptorById.get(id) ?? (legacyIdRemap as Record<string, EffectDescriptor>)[id];
}

export function getEffectDescriptor(effect: Pick<EffectReference, 'id' | 'backendId' | 'key'>): EffectDescriptor | undefined {
  return getEffectDescriptorById(effect.id) ?? descriptorByBackendKey.get(`${effect.backendId}:${effect.key}`);
}

export function normalizeEffectReference(effect: unknown): EffectReference | null {
  if (!effect || typeof effect !== 'object') {
    return null;
  }
  const candidate = effect as Partial<EffectReference> & { className?: string };
  const descriptor =
    (typeof candidate.id === 'string' ? getEffectDescriptorById(candidate.id) : undefined)
    ?? (typeof candidate.backendId === 'string' && typeof candidate.key === 'string'
      ? descriptorByBackendKey.get(`${candidate.backendId}:${candidate.key}`)
      : undefined)
    ?? (typeof candidate.className === 'string'
      ? descriptorByBackendKey.get(`onnx:${candidate.className}`)
      : undefined);
  return descriptor ? createEffectReference(descriptor, candidate.params) : null;
}

export function resolvePresetEffects(backendId: string, modeId: string, tier: PerformanceTier): EffectReference[] {
  if (backendId === 'onnx') {
    return resolveOnnxPreset(modeId, tier);
  }
  return resolveOnnxPreset('A', tier);
}

export function validateEffectChain(effects: readonly EffectReference[]): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  effects.forEach((effect, index) => {
    const descriptor = getEffectDescriptor(effect);
    if (!descriptor) {
      errors.push(`Effect ${index + 1} is not registered.`);
      return;
    }
    if (!descriptor.supportsVideoRealtime) {
      errors.push(`${descriptor.name} does not support realtime video processing.`);
    }
  });
  return { valid: errors.length === 0, errors };
}