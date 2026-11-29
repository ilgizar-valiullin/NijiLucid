/**
 * Benchmark tiers resolve to the ONNX SPAN x2 inference pass at several
 * resolutions instead of the WebGPU shader pipelines.
 */
export const ONNX_BENCHMARK_RESOLUTIONS: Readonly<Record<PerformanceTier, { width: number; height: number }>> = {
  performance: { width: 640, height: 360 },
  balanced: { width: 1280, height: 720 },
  quality: { width: 1920, height: 1080 },
  ultra: { width: 2560, height: 1440 },
};

import type {
    PerformanceTier,
    GPUBenchmarkResult,
    EnhancementEffect,
    BenchmarkFailureReason,
} from '../types';
import { normalizeEffectReference } from './effects/registry';
import { ONNX_SPAN_X2_EFFECT_ID } from '../onnx/onnx-backend';
import { compileEffectChain } from './effects/chain-compiler';
import {
    clearGpuResourceCache,
    flushGpuResourceErrors,
    subscribeGpuResourceErrors,
    type GpuResourceError,
} from './gpu-resource-cache';
import { clearTexturePool } from './texture-pool';
import { getRequiredDeviceLimits } from './gpu-device-limits';
import { createLogger } from '../utils/logger';
import { safeStorageRemove, safeStorageSet } from '../utils/extension-context';

// 测试配置
const TEST_TIMEOUT_MS = 20000; // 单个测试超时时间
const TEST_WIDTH = 1920; // wasm bench baseline kept for the onboarding report  // 测试输入宽度 (1080p)
const TEST_HEIGHT = 1080; // 测试输入高度
const TARGET_WIDTH = 3840;  // 目标 4K
const TARGET_HEIGHT = 2160;
const TARGET_FRAME_TIME_24FPS = 1000 / 24; // 约 41.67ms
const logger = createLogger('gpu-benchmark');
const ONNX_PROVIDER = typeof navigator !== 'undefined' && navigator.gpu ? 'webgpu' : 'wasm';

export const BENCHMARK_EFFECT_IDS: Readonly<Record<PerformanceTier, string>> = {
  performance: ONNX_SPAN_X2_EFFECT_ID,
  balanced: ONNX_SPAN_X2_EFFECT_ID,
  quality: ONNX_SPAN_X2_EFFECT_ID,
  ultra: ONNX_SPAN_X2_EFFECT_ID,
};

export function getBenchmarkEffects(tier: PerformanceTier): EnhancementEffect[] {
    const effectId = BENCHMARK_EFFECT_IDS[tier];
    const effect = normalizeEffectReference({ id: effectId });
    if (!effect) {
        throw new Error(`Benchmark effect is not registered: ${effectId}`);
    }

    return [effect];
}

export interface BenchmarkProgress {
    tier: string;
    progress: number;
    completed: boolean;
    error?: string;
}

/**
 * 检查 GPU 设备是否仍然有效
 */
function isDeviceValid(device: GPUDevice): boolean {
    // 检查设备是否已丢失
    // device.lost 是一个 Promise，如果设备丢失它会 resolve
    // 我们通过检查设备的基本操作来验证
    try {
        // 尝试创建一个最小的命令编码器来验证设备状态
        const encoder = device.createCommandEncoder();
        encoder.finish();
        return true;
    } catch {
        return false;
    }
}

/**
 * 安全地销毁管道数组
 */
async function safeDestroyPipelines(device: GPUDevice, pipelines: any[]): Promise<void> {
    // 先等待 GPU 队列完成
    try {
        await device.queue.onSubmittedWorkDone();
    } catch {
        // 忽略错误
    }

    // 然后销毁管道
    for (const pipeline of pipelines) {
        try {
            pipeline.destroy?.();
        } catch {
            // 忽略单个管道销毁错误
        }
    }
}

function cleanupBenchmarkDevice(device: GPUDevice): void {
    clearTexturePool(device);
    clearGpuResourceCache(device);
}

interface BenchmarkGpuErrorMonitor {
    reset(): void;
    throwIfCaptured(stage: string): Promise<void>;
    dispose(): void;
}

function createBenchmarkGpuErrorMonitor(device: GPUDevice): BenchmarkGpuErrorMonitor {
    let capturedGpuErrors: GpuResourceError[] = [];
    const unsubscribe = subscribeGpuResourceErrors(device, (error) => {
        capturedGpuErrors.push(error);
        logger.error(`GPU resource error from ${error.source}: ${error.message}`);
    });

    const boundUncapturedErrorHandler = (event: Event) => {
        const gpuEvent = event as Event & {
            error?: { name?: string; message?: string };
            preventDefault?: () => void;
        };
        const message = gpuEvent.error?.message ?? 'Unknown uncaptured GPU error';
        const kind = gpuEvent.error?.name === 'GPUValidationError'
            ? 'validation'
            : gpuEvent.error?.name === 'GPUInternalError'
                ? 'internal'
                : gpuEvent.error?.name === 'GPUOutOfMemoryError'
                    ? 'out-of-memory'
                    : 'unknown';

        capturedGpuErrors.push({
            source: 'uncapturederror',
            message,
            kind,
        });

        logger.error('Uncaptured GPU error:', gpuEvent.error ?? event);
        gpuEvent.preventDefault?.();
    };

    const eventTargetDevice = device as GPUDevice & EventTarget;
    if (typeof eventTargetDevice.addEventListener === 'function') {
        eventTargetDevice.addEventListener('uncapturederror', boundUncapturedErrorHandler as EventListener);
    }

    return {
        reset(): void {
            capturedGpuErrors = [];
        },
        async throwIfCaptured(stage: string): Promise<void> {
            await flushGpuResourceErrors(device);
            await new Promise(resolve => setTimeout(resolve, 0));

            if (capturedGpuErrors.length === 0) {
                return;
            }

            const summary = capturedGpuErrors
                .map(error => `[${error.kind}] ${error.source}: ${error.message}`)
                .join(' | ');
            capturedGpuErrors = [];
            throw new Error(`WebGPU failed during ${stage}: ${summary}`);
        },
        dispose(): void {
            unsubscribe();
            if (typeof eventTargetDevice.removeEventListener === 'function') {
                eventTargetDevice.removeEventListener('uncapturederror', boundUncapturedErrorHandler as EventListener);
            }
        },
    };
}

function classifyBenchmarkFailure(error: unknown): BenchmarkFailureReason {
    const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (message.includes('timeout')) {
        return 'timeout';
    }
    if (message.includes('device lost') || message.includes('device loss')) {
        return 'device-lost';
    }
    if (message.includes('validation') || message.includes('gpuvalidationerror')) {
        return 'validation';
    }
    return 'crash';
}

function throwIfAborted(signal?: AbortSignal): void {
    if (!signal?.aborted) {
        return;
    }
    throw new Error('Benchmark aborted');
}

/**
 * 运行 GPU 性能测试
 * 使用真实 Anime4K 效果测试各档位的处理时间
 */
export async function runGPUBenchmark(
  _onProgress?: (progress: BenchmarkProgress) => void,
): Promise<GPUBenchmarkResult> {
  // Benchmark removed from the extension runtime surface. The measurement loop, dispatch and real
  // storage write are gone; callers (onboarding/options button) keep their contract and compile
  // unchanged, but no benchmark work runs. Fixture src/core/gpu-benchmark.ts stays on disk.
  const tier: PerformanceTier = 'balanced';
  return {
    tier,
    scores: { performance: 0, balanced: 0, quality: 0, ultra: 0 },
    maxScores: { performance: 0, balanced: 0, quality: 0, ultra: 0 },
    timestamp: Date.now(),
    adapterInfo: 'benchmark-removed',
  };
}
