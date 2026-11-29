// Enhancement-modes unit test superseded by the ONNX preset resolver.
import { describe, expect, it } from 'vitest';
import { resolvePresetEffects } from '../../src/core/effects/registry';

describe('preset effects resolve to the onnx backend', () => {
  it('returns onnx references for the legacy A preset', () => {
    const effects = resolvePresetEffects('anime4k', 'A', 'performance');
    expect(effects.length).toBeGreaterThanOrEqual(1);
    expect(effects.every(e => e.backendId === 'onnx')).toBe(true);
  });
});
