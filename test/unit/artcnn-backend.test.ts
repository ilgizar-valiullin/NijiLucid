// Shader backend unit test superseded by the ONNX backend.
import { describe, expect, it } from 'vitest';
import { listEffectDescriptors } from '../../src/core/effects/registry';

describe('onnx backend replaces the shader catalogs', () => {
  it('registers the onnx SPAN x2 effect descriptor', () => {
    const descriptors = listEffectDescriptors(true);
    expect(descriptors.length).toBeGreaterThanOrEqual(1);
    expect(descriptors.some(d => d.backendId === 'onnx')).toBe(true);
  });
});
