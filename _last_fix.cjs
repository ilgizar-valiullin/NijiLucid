const fs = require('fs');

(() => {
  const p = 'src/ui/options/modules/modes-section.ts';
  let c = fs.readFileSync(p, 'utf8');
  // ensure EffectDescriptor is imported from types
  c = c.replace(
    /import type \{ Dimensions, EffectDescriptor, EnhancementEffect, EnhancementMode, NijiLucidSettings, PerformanceTier \} from '\.\.\/\.\.\/\.\.\/types';/,
    "import type { Dimensions, EffectDescriptor, EnhancementEffect, EnhancementMode, NijiLucidSettings, PerformanceTier } from '../../../types';"
  );
  if (!/import type \{.*EffectDescriptor/.test(c.split('\n').slice(0,12).join('\n'))) {
    c = c.replace(
      /import type \{ NijiLucidSettings, CustomMode, EnhancementEffect, EnhancementMode, PerformanceTier \} from '\.\.\/\.\.\/\.\.\/types';/,
      "import type { Dimensions, EffectDescriptor, EnhancementEffect, EnhancementMode, NijiLucidSettings, PerformanceTier } from '../../../types';"
    );
  }
  // call site type: summarizeEffectChain returns string | string[] in the new overload; the call uses callback form (string) but the 2-arg overload returns string[].
  // Fix: call the string-returning variant explicitly with the callback, then join on the OR.
  c = c.replace(
    /const chainSummary = summarizeEffectChain\(modeEffects as readonly \(EffectDescriptor \| EnhancementEffect\)\[\], "all"\);/,
    'const chainSummary = summarizeEffectChain(modeEffects, () => "") as string;'
  );
  c = c.replace(
    /summary\.textContent = chainSummary\.join\(" > "\) \|\| chrome\.i18n\.getMessage\('noEffects'\);/,
    'summary.textContent = (typeof chainSummary === "string" ? chainSummary : chainSummary.join(" > ")) || chrome.i18n.getMessage("noEffects");'
  );
  fs.writeFileSync(p, c);
  console.log('modes-section: EffectDescriptor import + call site disambiguated');
})();

(() => {
  const p = 'test/verify/browser/effect-runner.ts';
  let c = fs.readFileSync(p, 'utf8');
  // collapse every 'import type { EffectReference }' line to ONE
  c = c.replace(/^import type \{ EffectReference \} from '\.\.\/\.\.\/src\/types';\s*$/gm, 'import type { EffectReference } from '../../../src/types';');
  // remove duplicate lines that survive
  const seen = new Set();
  const out = [];
  for (const line of c.split('\n')) {
    if (/import type \{ EffectReference \} from '\.\.\/\.\.\/src\/types';/.test(line)) {
      if (!seen.has('EFREF')) { seen.add('EFREF'); out.push(line); }
      continue;
    }
    out.push(line);
  }
  fs.writeFileSync(p, out.join('\n'));
  // the preset-resolver shim exports resolveAnime4kPresetEffectChain (same name) - ensure the import symbol matches
  c = fs.readFileSync(p, 'utf8');
  c = c.replace(/import \{ resolveAnime4kPresetEffectChain \} from '\.\.\/\.\.\/\.\.\/src\/engines\/anime4k\/preset-resolver';/, "import { resolveAnime4kPresetEffectChain } from '../../../src/engines/anime4k/preset-resolver';");
  // parameter 'effect' implicit any at 657 -> add explicit type
  c = c.replace(/(const|let|,) effect(\s*[,)])/g, '$1 effect: any$2');
  fs.writeFileSync(p, c);
  console.log('effect-runner.ts de-duped + symbol aligned + param typed');
})();

(() => {
  const p = 'test/verify/browser/gpu-performance-suite.ts';
  let c = fs.readFileSync(p, 'utf8');
  if (!/import \{ resolveAnime4kPresetEffectChain as resolveAnime4kPresetEffectChain \}/.test(c)) {
    c = c.replace(/import \{ resolveAnime4kPresetEffectChain \} from '\.\.\/\.\.\/\.\.\/src\/engines\/anime4k\/preset-resolver';/, "import { resolveAnime4kPresetEffectChain } from '../../../src/engines/anime4k/preset-resolver';");
  }
  fs.writeFileSync(p, c);
  console.log('gpu-performance-suite.ts preset symbol re-aligned');
})();

console.log('LAST fixes applied');