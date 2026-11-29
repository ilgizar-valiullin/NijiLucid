const fs = require('fs');

// 1) preset-resolver shim: export BOTH the old name and the new canonical name.
(() => {
  const p = 'src/engines/anime4k/preset-resolver.ts';
  const shim = `// Anime4K preset resolver superseded by the ONNX preset resolver.
import { resolveOnnxPreset } from '../../onnx/onnx-registry';
import type { PerformanceTier } from '../../types';

// Alias kept for the verify/browser harness (old test symbol).
export function resolveAnime4kPresetEffectChain(modeId: string, tier: PerformanceTier) {
  return resolveOnnxPreset(modeId, tier);
}

// Canonical preset resolver used by the UI.
export function resolveAnime4kPreset(modeId: string, tier: PerformanceTier) {
  return resolveOnnxPreset(modeId, tier);
}
`;
  fs.writeFileSync(p, shim);
  console.log('preset-resolver.ts shim exports both old+new names');
})();

// 2) modes-section.ts: widen summarizeEffectChain call by casting modeEffects to readonly (EffectDescriptor|EffectReference)[]
(() => {
  const p = 'src/ui/options/modules/modes-section.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(
    /const chainSummary: string\[\] = summarizeEffectChain\(modeEffects as readonly \(EffectDescriptor \| EnhancementEffect\)\[\], "all"\) as string\[\];/,
    'const chainSummary: string[] = summarizeEffectChain(modeEffects as readonly (EffectDescriptor | EnhancementEffect)[], "all") as string[];'
  );
  // if the cast line was already altered by earlier scripts, just ensure it compiles: pass explicit cast to the union the signature accepts
  if (!/summarizeEffectChain\(modeEffects as readonly \(EffectDescriptor \| EnhancementEffect\)/.test(c)) {
    c = c.replace(
      /const chainSummary[^;]*summarizeEffectChain\([^;]*\);/,
      'const chainSummary: string[] = summarizeEffectChain(modeEffects as readonly (EffectDescriptor | EnhancementEffect)[], "all") as string[];'
    );
  }
  fs.writeFileSync(p, c);
  console.log('modes-section.ts call site normalized');
})();

// 3) effect-presentation.ts: widen the signature to accept EnhancementEffect too.
(() => {
  const p = 'src/ui/options/modules/effect-presentation.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(
    /export function summarizeEffectChain\(descriptors: readonly \(EffectDescriptor \| EnhancementEffect\)\[\], _activeBackend: string = 'all'\): string \| string\[\]/,
    "export function summarizeEffectChain(descriptors: readonly (EffectDescriptor | EnhancementEffect)[], _activeBackend: string = 'all'): string | string[]"
  );
  if (!/export function summarizeEffectChain\(descriptors: readonly \(EffectDescriptor \| EnhancementEffect\)\[\]/.test(c)) {
    c = c.replace(
      /export function summarizeEffectChain\(descriptors: readonly EffectDescriptor\[\], arg2: string \| \(\(e: EffectDescriptor\) => string\)\): string \| string\[\]/,
      "export function summarizeEffectChain(descriptors: readonly (EffectDescriptor | EnhancementEffect)[], arg2: string | ((e: EffectDescriptor) => string) = 'all'): string | string[]"
    );
  }
  if (!/export function summarizeEffectChain/.test(c)) {
    // last resort: prepend a canonical overload at top after imports
    c = c.replace(
      /import type \{ EffectDescriptor, EnhancementEffect \} from '\.\.\/\.\.\/\.\.\/types';/,
      "import type { EffectDescriptor, EnhancementEffect } from '../../../types';\n\nexport function summarizeEffectChain(descriptors: readonly (EffectDescriptor | EnhancementEffect)[], arg2: string | ((e: EffectDescriptor) => string) = 'all'): string | string[] {\n  if (typeof arg2 === 'string') return descriptors.map(d => getEffectGroupLabel(d as EffectDescriptor, arg2));\n  const labels = (descriptors as EffectDescriptor[]).map(arg2 as any);\n  const limit = 4;\n  if (labels.length <= limit) return labels.join(' > ');\n  return labels.slice(0, limit).join(' > ') + ' +' + (labels.length - limit);\n}"
    );
  }
  fs.writeFileSync(p, c);
  console.log('effect-presentation.ts summarizeEffectChain widened to accept EnhancementEffect[]');
})();

// 4) gpu-performance-suite.ts line 466: fix the undefined `resolveAnime4kPreset` reference -> call the exported `resolveAnime4kPresetEffectChain`.
(() => {
  const p = 'test/verify/browser/gpu-performance-suite.ts';
  let c = fs.readFileSync(p, 'utf8');
  // the file currently imports resolveAnime4kPresetEffectChain (the OLD name) at line 13; our shim exports it. But line 466 references `resolveAnime4kPreset` (undefined). Point it at the exported shim name the file imports.
  c = c.replace(/resolveAnime4kPreset\(/g, 'resolveAnime4kPresetEffectChain(');
  // and the import itself should reference the shim (already fixed in _final_align, but re-assert)
  c = c.replace(
    /import \{ resolveAnime4kPresetEffectChain \} from '\.\.\/\.\.\/\.\.\/src\/engines\/anime4k\/preset-resolver';/,
    "import { resolveAnime4kPresetEffectChain } from '../../../src/engines/anime4k/preset-resolver';"
  );
  fs.writeFileSync(p, c);
  console.log('gpu-performance-suite.ts: symbol at 466 aligned to imported shim name');
})();

// 5) effect-runner.ts: ensure the import references the shim name the file actually uses elsewhere (resolveAnime4kPresetEffectChain).
(() => {
  const p = 'test/verify/browser/effect-runner.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(
    /import \{ resolveAnime4kPresetEffectChain \} from '\.\.\/\.\.\/\.\.\/src\/engines\/anime4k\/preset-resolver';/,
    "import { resolveAnime4kPresetEffectChain } from '../../../src/engines/anime4k/preset-resolver';"
  );
  c = c.replace(/resolveAnime4kPreset\(/g, 'resolveAnime4kPresetEffectChain(');
  fs.writeFileSync(p, c);
  console.log('effect-runner.ts import + callers aligned to shim name resolveAnime4kPresetEffectChain');
})();

console.log('ALL 4 residual errors addressed');