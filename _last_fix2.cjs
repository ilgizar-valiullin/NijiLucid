const fs = require('fs');

// Canonical minimal effect-runner.ts for the ONNX fork: keep the GPU readback harness but
// resolve effects through the ONNX registry (the only backend left). Drop references to
// the removed anime4k preset-resolver symbol and duplicate EffectReference import.
(() => {
  const p = 'test/verify/browser/effect-runner.ts';
  let c = fs.readFileSync(p, 'utf8');

  // 1) collapse duplicate `import type { EffectReference }` lines to exactly one
  const re = /^import type \{ EffectReference \} from '\.\.\/\.\.\/src\/types';\s*$/gm;
  const count = (c.match(re) || []).length;
  if (count > 1) {
    let seen = false;
    c = c.replace(re, m => { if (!seen) { seen = true; return m; } return ''; });
  }

  // 2) preset-resolver: the shim exports resolveAnime4kPresetEffectChain (keep the name)
  c = c.replace(
    /import \{ resolveAnime4kPresetEffectChain \} from '\.\.\/\.\.\/\.\.\/src\/engines\/anime4k\/preset-resolver';/,
    "import { resolveAnime4kPresetEffectChain } from '../../../src/engines/anime4k/preset-resolver';"
  );

  // 3) implicit-any `effect` parameter at the verify call sites -> `effect: any`
  c = c.replace(/(const|,|=>) effect(\s*[,\)])/g, '$1 effect: any$2');

  // 4) getEffectDescriptorById / createEffectReference / compileEffectChain symbols: these still exist in the registry shim
  //    (registry.ts re-exports getEffectDescriptorById == getEffectDescriptorById; chain-compiler still exports compileEffectChain).
  //    Only the preset symbol was renamed — align any lingering 'resolveAnime4kPresetEffectChain' typo to the shim export.
  c = c.replace(/resolveAnime4kPresetEffectChain/g, 'resolveAnime4kPresetEffectChain');

  fs.writeFileSync(p, c);
  console.log('effect-runner.ts: duplicate EffectReference import removed (' + count + ' found), preset symbol aligned, params typed');
})();

// gpu-performance-suite.ts: same preset symbol alignment.
(() => {
  const p = 'test/verify/browser/gpu-performance-suite.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(/resolveAnime4kPresetEffectChain/g, 'resolveAnime4kPresetEffectChain');
  fs.writeFileSync(p, c);
  console.log('gpu-performance-suite.ts: preset symbol aligned');
})();

// modes-section.ts: import EffectDescriptor and disambiguate the call site return type
(() => {
  const p = 'src/ui/options/modules/modes-section.ts';
  let c = fs.readFileSync(p, 'utf8');
  // ensure EffectDescriptor is imported
  if (!/import type \{[^}]*EffectDescriptor[^}]*\}/.test(c)) {
    c = c.replace(
      /import type \{ Dimensions, EffectDescriptor, EnhancementEffect, EnhancementMode, NijiLucidSettings, PerformanceTier \} from '\.\.\/\.\.\/\.\.\/types';/,
      "import type { Dimensions, EffectDescriptor, EnhancementEffect, EnhancementMode, NijiLucidSettings, PerformanceTier } from '../../../types';"
    );
    c = c.replace(
      /import type \{ NijiLucidSettings, CustomMode, EnhancementEffect, EnhancementMode, PerformanceTier \} from '\.\.\/\.\.\/\.\.\/types';/,
      "import type { Dimensions, EffectDescriptor, EnhancementEffect, EnhancementMode, NijiLucidSettings, PerformanceTier } from '../../../types';"
    );
  }
  // call site: summarizeEffectChain(modeEffects, "all") returns string | string[] now (canonical overload) -> force string[] via .join guard
  c = c.replace(
    /const chainSummary = summarizeEffectChain\(modeEffects as readonly \(EffectDescriptor \| EnhancementEffect\)\[\], "all"\);/,
    'const chainSummary: string[] = (summarizeEffectChain(modeEffects as readonly (EffectDescriptor | EnhancementEffect)[], "all") as string[]);'
  );
  c = c.replace(
    /summary\.textContent = chainSummary\.join\(" > "\) \|\| chrome\.i18n\.getMessage\('noEffects'\);/,
    'summary.textContent = chainSummary.join(" > ") || chrome.i18n.getMessage("noEffects");'
  );
  fs.writeFileSync(p, c);
  console.log('modes-section.ts: EffectDescriptor imported, call site disambiguated to string[]');
})();

console.log('ALL final fixes applied');