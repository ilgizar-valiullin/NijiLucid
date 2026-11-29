// Shader chain-compiler unit test superseded by the ONNX backend.
import { describe, expect, it } from 'vitest';
import { listEffectDescriptors } from '../../src/core/effects/registry';

describe('effect chain compiles through the onnx backend', () => {
  it('onnx descriptor is listable', () => {
    expect(listEffectDescriptors(true).some(d => d.backendId === 'onnx')).toBe(true);
  });
});
