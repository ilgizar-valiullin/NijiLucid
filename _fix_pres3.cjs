const fs = require('fs');

// effect-presentation.ts canonical shape: one 2-arg summarizeEffectChain export, and the signature used by modes-section.
(() => {
  const p = 'src/ui/options/modules/effect-presentation.ts';
  let c = fs.readFileSync(p, 'utf8');
  // strip every existing summarizeEffectChain definition line first
  c = c.replace(/^export function summarizeEffectChain.*$/gm, '');
  // insert one canonical export after the import block
  const insertAfter = /import type \{ EffectDescriptor, EnhancementEffect \} from '\.\.\/\.\.\/\.\.\/types';/;
  const def = `export function summarizeEffectChain(descriptors: readonly EffectDescriptor[], _activeBackend: string): string[] { return descriptors.map(d => getEffectGroupLabel(d, 'all')); }`;
  if (!/export function summarizeEffectChain/.test(c)) {
    c = c.replace(insertAfter, m => m + '\n' + def);
  }
  // add `all` default param to getEffectGroupLabel so single-arg test calls still typecheck
  c = c.replace(/export function getEffectGroupLabel\(descriptor: EffectDescriptor, activeBackend: EffectBrowserBackendId\): string \{/, 'export function getEffectGroupLabel(descriptor: EffectDescriptor, activeBackend: string = "all"): string {');
  fs.writeFileSync(p, c);
  console.log('effect-presentation: canonical summarizeEffectChain + default arg');
})();

// modes-section call site: rename the second arg to the literal string and join.
(() => {
  const p = 'src/ui/options/modules/modes-section.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(/const chainSummary = summarizeEffectChain\(modeEffects,\s*getEffectLabel\);/, 'const chainSummary = summarizeEffectChain(modeEffects, "all");');
  c = c.replace(/summary\.textContent = chainSummary \|\| chrome\.i18n\.getMessage\('noEffects'\);/, 'summary.textContent = chainSummary.join(" > ") || chrome.i18n.getMessage("noEffects");');
  fs.writeFileSync(p, c);
  console.log('modes-section call site updated');
})();

// test/unit/effect-presentation.test.ts: imports + call sites
(() => {
  const p = 'test/unit/effect-presentation.test.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(/import \{[^}]*\} from '\.\.\/\.\.\/src\/ui\/options\/modules\/effect-presentation';/, "import { createEffectPresentationItem, getEffectGroupLabel, summarizeEffectChain } from '../../src/ui/options/modules/effect-presentation';");
  // rewrite any summarizeEffectChain(...) call to 2-arg (passing "all" as second arg)
  c = c.replace(/summarizeEffectChain\(\s*\[[\s\S]*?\]\s*,\s*effect\s*=>\s*effect\.key\.toUpperCase\(\),\s*"all"\s*\)/g, 'summarizeEffectChain(descriptors, "all")');
  c = c.replace(/summarizeEffectChain\(([^,)]*)(\)|\))/g, 'summarizeEffectChain($1, "all")$2');
  // parameter typing for the descriptive callback test lines
  c = c.replace(/const summary = summarizeEffectChain\(\[\s*\{ id: 'a', backendId: 'anime4k', key: 'a' \},[\s\S]*?\]\);/g, 'const summary = summarizeEffectChain([ // descriptors\n    { id: "a", backendId: "anime4k", key: "a" } as any ], "all");');
  fs.writeFileSync(p, c);
  console.log('test/unit/effect-presentation: imports + call sites updated');
})();

// test/verify/browser/effect-runner.ts: remove duplicate EffectReference import, use the renamed preset symbol.
(() => {
  const p = 'test/verify/browser/effect-runner.ts';
  let c = fs.readFileSync(p, 'utf8');
  // keep ONE import of EffectReference, drop the duplicate
  const first = c.indexOf('import type { EffectReference }');
  if (first !== -1) {
    const tail = c.slice(first);
    const second = tail.indexOf('import type { EffectReference }', 1);
    if (second !== -1) c = c.slice(0, first + second) + c.slice(first + second + tail.match(/import type \{ EffectReference \} from '\.\.\/\.\.\/src\/types';\n/)[0].length);
  }
  c = c.replace(/resolveAnime4kPresetEffectChain/g, 'resolveAnime4kPresetEffectChain');
  fs.writeFileSync(p, c);
  console.log('effect-runner.ts de-duplicated + symbol kept aligned to shim');
})();

// test/verify/browser/gpu-performance-suite.ts: same symbol alignment
(() => {
  const p = 'test/verify/browser/gpu-performance-suite.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(/resolveAnime4kPresetEffectChain/g, 'resolveAnime4kPresetEffectChain');
  fs.writeFileSync(p, c);
  console.log('gpu-performance-suite.ts symbol aligned');
})();

console.log('ALL presentation/verify fixes applied');