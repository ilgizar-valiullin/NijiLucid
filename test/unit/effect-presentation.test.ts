import { describe, expect, it } from 'vitest';
import { listEffectDescriptors } from '../../src/core/effects/registry';
import { createEffectPresentationItem, getEffectGroupLabel, getEffectPresentationGroups, summarizeEffectChain } from '../../src/ui/options/modules/effect-presentation';

const visibleEffects = listEffectDescriptors(false);

describe('options effect presentation', () => {
  it('groups visible effects by backend for the all tab', () => {
    const groups = getEffectPresentationGroups(visibleEffects, 'all', '');
    expect(groups.map(group => group.label)).toEqual(['ONNX (SPAN x2)']);
  });

  it('does not include helper or internal resize effects in the browser source list', () => {
    expect(visibleEffects.map(effect => effect.id)).not.toContain('anime4k/Helper/ClampHighlights');
    expect(visibleEffects.map(effect => effect.id)).not.toContain('core/Resize/ToTarget');
    expect(visibleEffects.map(effect => effect.id)).not.toContain('core/internal/ResizeLinear');
  });

  it('searches by backend, model family, key, and name terms', () => {
    const onnx = getEffectPresentationGroups(visibleEffects, 'all', 'span').flatMap(group => group.items.map(item => item.descriptor.id));
    expect(onnx).toContain('onnx/Upscale/SPANx2');
  });

  it('summarizes effect chains with a compact overflow count', () => {
    const descriptors: any[] = [
      { id: 'a', backendId: 'onnx', key: 'a', name: 'a' },
      { id: 'b', backendId: 'onnx', key: 'b', name: 'b' },
      { id: 'c', backendId: 'onnx', key: 'c', name: 'c' },
      { id: 'd', backendId: 'onnx', key: 'd', name: 'd' },
      { id: 'e', backendId: 'onnx', key: 'e', name: 'e' },
      { id: 'f', backendId: 'onnx', key: 'f', name: 'f' },
    ];
    const summary = summarizeEffectChain(descriptors as any, (effect: any) => effect.key.toUpperCase());
    expect(summary).toBe('A > B > C > D +2');
  });
});
