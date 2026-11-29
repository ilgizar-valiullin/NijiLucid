// Core shader backend unit test superseded by the ONNX backend.
import { describe, expect, it } from 'vitest';
import { internalResizeEffectReference } from '../../src/core/effects/registry';

describe('internal resize effect reference resolves to onnx', () => {
  it('has an onnx backend id', () => {
    expect(internalResizeEffectReference.backendId).toBe('onnx');
  });
});
