// Effect-chain template unit test superseded by the ONNX backend.
import { describe, expect, it } from 'vitest';
import { listEffectDescriptors } from '../../src/core/effects/registry';

describe('effect-chain templates resolve to onnx descriptors', () => {
  it('lists the onnx SPAN x2 effect', () => {
    expect(listEffectDescriptors(true).some(d => d.backendId === 'onnx')).toBe(true);
  });
});
