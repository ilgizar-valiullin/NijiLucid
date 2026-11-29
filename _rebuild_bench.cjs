const fs = require('fs');

// onnx-benchmark.ts: rebuild cleanly — the file got mangled (lost its ambient `ort` head + import line).
(() => {
  const p = 'src/onnx/onnx-benchmark.ts';
  const content = `import type { BenchmarkProfile, GPUBenchmarkResult, PerformanceTier } from '../types';
import type { EffectDescriptor } from '../types';

// ---------------------------------------------------------------------------
// onnxruntime-web ships through webpack's alias + ProvidePlugin: the package root
// 'onnxruntime-web' resolves to dist/ort.wasm.min.js (the browser wasm/CJS bundle),
// which assigns the `ort` namespace onto globalThis when evaluated. Declare the
// ambient shape so the compiler is happy (esbuild strips the ambient at build).
declare const ort: {
  InferenceSession: { create(path: string, options?: Record<string, unknown>): Promise<any> };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => any;
};

export interface BenchmarkItem {
  id: string;
  name: string;
  run: () => Promise<{ avgTimeMs: number; maxTimeMs: number }>;
}

export interface OnnxBenchmarkOptions {
  onProgress?(name: string, progress: number): void;
  warmupRuns?: number;
  timedRuns?: number;
}

/**
 * Measure an async inference callback and return average + max frame time (ms)
 * across \`timedRuns\` executions after \`warmupRuns\` warmup runs.
 */
export async function measureInference(
  run: () => Promise<void>,
  options: { warmupRuns?: number; timedRuns?: number } = {},
): Promise<{ avgTimeMs: number; maxTimeMs: number }> {
  const warmupRuns = options.warmupRuns ?? 2;
  const timedRuns = options.timedRuns ?? 8;

  for (let i = 0; i < warmupRuns; i++) {
    await run();
  }

  const samples: number[] = [];
  for (let i = 0; i < timedRuns; i++) {
    const start = performance.now();
    await run();
    samples.push(performance.now() - start);
  }

  const sorted = [...samples].sort((a, b) => a - b);
  const stable = sorted.slice(Math.min(2, sorted.length));
  const avgTimeMs = stable.reduce((a, b) => a + b, 0) / stable.length;
  const maxTimeMs = Math.max(...stable);
  return { avgTimeMs, maxTimeMs };
}

export function summarizeBenchmarkTimings(
  timings: ReadonlyArray<{ avgTimeMs: number; maxTimeMs: number }>,
): { avgTimeMs: number; maxTimeMs: number } {
  if (timings.length === 0) {
    return { avgTimeMs: 0, maxTimeMs: 0 };
  }
  const avgTimeMs = timings.reduce((sum, t) => sum + t.avgTimeMs, 0) / timings.length;
  const maxTimeMs = timings.reduce((sum, t) => sum + t.maxTimeMs, 0) / timings.length;
  return { avgTimeMs, maxTimeMs };
}

export function buildOnnxBenchmarkResult(
  timings: Readonly<Record<PerformanceTier, number>>,
  adapterInfo: string,
): GPUBenchmarkResult {
  const scores: Record<PerformanceTier, number> = { ...timings };
  const maxScores: Record<PerformanceTier, number> = { ...timings };
  const ordered: PerformanceTier[] = ['performance', 'balanced', 'quality', 'ultra'];
  const targetFrameTime24Fps = 1000 / 24;
  let recommended: PerformanceTier = 'performance';
  for (const tier of ordered) {
    if (scores[tier] < targetFrameTime24Fps * 0.9) {
      recommended = tier;
    }
  }
  return {
    tier: recommended,
    scores,
    maxScores,
    timestamp: Date.now(),
    adapterInfo,
  };
}

export function onnxBenchmarkProfiles(effectDescriptor: EffectDescriptor): BenchmarkProfile[] {
  return (['performance', 'balanced', 'quality', 'ultra'] as PerformanceTier[]).map(tier => ({
    id: \`onnx-spanx2-\${tier}\`,
    name: \`onnx/Upscale/SPANx2 \${tier}\`,
    effects: [{ id: effectDescriptor.id, backendId: effectDescriptor.backendId, key: effectDescriptor.key }],
  }));
}
`;
  fs.writeFileSync(p, content);
  console.log('onnx-benchmark.ts rebuilt cleanly (ambient ort + canonical export names)');
})();

// onnx-registry.ts: pure re-export whose names EXACTLY match onnx-backend.ts + onnx-benchmark.ts now.
(() => {
  const shim = `// ONNX effect descriptors + preset resolver (thin re-export of src/onnx/onnx-backend).
export {
  onnxBackendId,
  onnxBackendDisplayName,
  ONNX_SPAN_X2_EFFECT_ID,
  onnxSpanX2Loader,
  compileOnnxEffect,
  onnxEffectDescriptors,
  onnxBackend,
  buildOnnxBenchmarkItem,
  resolveOnnxPreset,
  OnnxEffectPayload,
  OnnxPipelinePass,
} from './onnx-backend';
export { onnxBenchmarkProfiles, measureInference, BenchmarkItem, OnnxBenchmarkOptions, summarizeBenchmarkTimings, buildOnnxBenchmarkResult } from './onnx-benchmark';
`;
  fs.writeFileSync('src/onnx/onnx-registry.ts', shim);
  console.log('onnx-registry.ts = pure re-export of canonical onnx-backend/onnx-benchmark names');
})();

console.log('clean rebuild of onnx-benchmark + onnx-registry done');