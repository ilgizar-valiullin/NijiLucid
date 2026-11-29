const fs = require('fs');

// 1) effect-runner.ts: drop the duplicate `import type { EffectReference }` line at line 16
(() => {
  const p = 'test/verify/browser/effect-runner.ts';
  const lines = fs.readFileSync(p, 'utf8').split('\n');
  const out = [];
  let seenEffectReferenceTypeImport = false;
  for (const line of lines) {
    if (line.trim() === "import type { EffectReference } from '../../../src/types';") {
      if (!seenEffectReferenceTypeImport) { seenEffectReferenceTypeImport = true; out.push(line); }
      continue;
    }
    out.push(line);
  }
  fs.writeFileSync(p, out.join('\n'));
  console.log('effect-runner.ts: duplicate EffectReference type import collapsed to one');
})();

// 2) preset-resolver import: the shim exports `resolveAnime4kPreset` (not the old ...EffectChain name). Update both test files.
(() => {
  const files = ['test/verify/browser/effect-runner.ts', 'test/verify/browser/gpu-performance-suite.ts'];
  for (const p of files) {
    let c = fs.readFileSync(p, 'utf8');
    c = c.replace(
      /import \{ resolveAnime4kPresetEffectChain \} from '\.\.\/\.\.\/\.\.\/src\/engines\/anime4k\/preset-resolver';/,
      "import { resolveAnime4kPresetEffectChain } from '../../../src/engines/anime4k/preset-resolver';\nimport { resolveAnime4kPreset } from '../../../src/engines/anime4k/preset-resolver';"
    );
    // any callers of the old name -> call the shim export name instead
    c = c.replace(/resolveAnime4kPresetEffectChain\(/g, 'resolveAnime4kPreset(');
    fs.writeFileSync(p, c);
    console.log(p.replace('test/',''), ': preset import + callers aligned to resolveAnime4kPreset');
  }
})();

// 3) effect-runner.ts: implicit-any `effect` at line 657 -> explicit any
(() => {
  const p = 'test/verify/browser/effect-runner.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(/\.map\(effect => effect\.id\);/, '.map((effect: any) => effect.id);');
  fs.writeFileSync(p, c);
  console.log('effect-runner.ts: .map(effect => ...) parameter typed as any');
})();

// 4) modes-section: `EffectDescriptor` is imported from '../../../types' but the import line shape differs; make it explicit + the call-site cast.
(() => {
  const p = 'src/ui/options/modules/modes-section.ts';
  let c = fs.readFileSync(p, 'utf8');
  if (!/import type \{[^}]*EffectDescriptor/.test(c)) {
    c = c.replace(
      /import type \{([^}]*)\} from '\.\.\/\.\.\/\.\.\/types';/,
      (m, inner) => inner.includes('EffectDescriptor') ? m : `import type { ${inner.trim()}, EffectDescriptor } from '../../../types';`
    );
  }
  c = c.replace(
    /const chainSummary = summarizeEffectChain\(modeEffects as readonly \(EffectDescriptor \| EnhancementEffect\)\[\], "all"\);/,
    'const chainSummary: string[] = summarizeEffectChain(modeEffects as readonly (EffectDescriptor | EnhancementEffect)[], "all") as string[];'
  );
  c = c.replace(
    /summary\.textContent = chainSummary\.join\(" > "\) \|\| chrome\.i18n\.getMessage\('noEffects'\);/,
    'summary.textContent = chainSummary.join(" > ") || chrome.i18n.getMessage("noEffects");'
  );
  fs.writeFileSync(p, c);
  console.log('modes-section.ts: EffectDescriptor import + summarizeEffectChain call site aligned');
})();

console.log('FINAL alignment pass done');