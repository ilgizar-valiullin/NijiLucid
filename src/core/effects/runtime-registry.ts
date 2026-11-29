import type { AlgorithmBackend } from './backend-types';

const runtimeBackendLoaders: Record<string, () => Promise<AlgorithmBackend>> = {
  onnx: async () => (await import('../../onnx/onnx-backend')).onnxBackend,
};

const runtimeBackendCache = new Map<string, Promise<AlgorithmBackend>>();

export async function getRuntimeBackend(backendId: string): Promise<AlgorithmBackend> {
  const loader = runtimeBackendLoaders[backendId];
  if (!loader) {
    throw new Error(`Unknown runtime backend: ${backendId}`);
  }
  let backendPromise = runtimeBackendCache.get(backendId);
  if (!backendPromise) {
    backendPromise = loader();
    runtimeBackendCache.set(backendId, backendPromise);
  }
  return backendPromise;
}