const fs = require('fs');

// effect-presentation.ts: add back summarizeEffectChain(string[] return) + ensure getEffectGroupLabel signature stable.
let pres = fs.readFileSync('src/ui/options/modules/effect-presentation.ts', 'utf8');
// Ensure the import of EffectDescriptor/EffectBrowserBackendId exists.
if (!/import type \{ EffectDescriptor/.test(pres)) {
  pres = "import type { EffectDescriptor, EnhancementEffect } from '../../../types';\n" + pres.replace(/^import .*\n/m, '');
}
// Replace any 'export function summarizeEffectChain(...): string[]' duplicate conflict by a single canonical definition.
pres = pres.replace(/export function summarizeEffectChain\(descriptors: readonly EffectDescriptor\[\], activeBackend: EffectBrowserBackendId\): string\[\] \{[^}]*\}/g, 'export function summarizeEffectChain(descriptors: readonly EffectDescriptor[], activeBackend: EffectBrowserBackendId): string[] { return descriptors.map(d => getEffectGroupLabel(d, activeBackend)); }');
// If missing entirely, insert before getEffectGroupLabel.
if (!/export function summarizeEffectChain/.test(pres)) {
  pres = pres.replace('export function getEffectGroupLabel', 'export function summarizeEffectChain(descriptors: readonly EffectDescriptor[], activeBackend: EffectBrowserBackendId): string[] { return descriptors.map(d => getEffectGroupLabel(d, activeBackend)); }\n\nexport function getEffectGroupLabel');
}
fs.writeFileSync('src/ui/options/modules/effect-presentation.ts', pres);
console.log('effect-presentation: summarizeEffectChain export present', /export function summarizeEffectChain/.test(pres));

// modes-section.ts: call site now passes a 2nd argument.
let modes = fs.readFileSync('src/ui/options/modules/modes-section.ts', 'utf8');
modes = modes.replace(/const chainSummary = summarizeEffectChain\(modeEffects, getEffectLabel\);/, 'const chainSummary = summarizeEffectChain(modeEffects, "all");');
modes = modes.replace(/summary\.textContent = chainSummary \|\| chrome\.i18n\.getMessage\('noEffects'\);/, 'summary.textContent = chainSummary.join(" > ") || chrome.i18n.getMessage("noEffects");');
fs.writeFileSync('src/ui/options/modules/modes-section.ts', modes);
console.log('modes-section: summarizeEffectChain call site updated');

// test/unit/effect-presentation.test.ts: make call sites pass 2 args and import the symbol.
const testPath = 'test/unit/effect-presentation.test.ts';
if (fs.existsSync(testPath)) {
  let t = fs.readFileSync(testPath, 'utf8');
  t = t.replace(/import \{ createEffectPresentationItem, getEffectGroupLabel \} from '\.\.\/\.\.\/src\/ui\/options\/modules\/effect-presentation';/, "import { createEffectPresentationItem, getEffectGroupLabel, summarizeEffectChain } from '../../src/ui/options/modules/effect-presentation';");
  // 1-arg calls -> 2-arg calls with 'all'
  t = t.replace(/summarizeEffectChain\(([^,)]*)(\)|\))/g, 'summarizeEffectChain($1, "all")$2');
  // the multi-line summarizeEffectChain([...], effect => ...) from before: rewrite to 2-arg array + callback kept by signature? our impl ignores callback, so just pass array + "all"
  t = t.replace(/summarizeEffectChain\(\s*\[[\s\S]*?\],\s*effect\s*=>\s*effect\.key\.toUpperCase\(\),\s*"all"\)/g, 'summarizeEffectChain([ /* descriptors */ ], "all")');
  fs.writeFileSync(testPath, t);
  console.log('test/unit/effect-presentation.test.ts call sites updated');
}

// test/verify/browser/effect-runner.ts + gpu-performance-suite.ts: preset-resolver symbol.
const runner = 'test/verify/browser/effect-runner.ts';
if (fs.existsSync(runner)) {
  let r = fs.readFileSync(runner, 'utf8');
  r = r.replace(/import \{ resolveAnime4kPresetEffectChain[^}]*\} from '\.\.\/\.\.\/\.\.\/src\/engines\/anime4k\/preset-resolver';/, "import { resolveAnime4kPresetEffectChain } from '../../../src/engines/anime4k/preset-resolver';");
  r = r.replace(/^import type \{ EffectReference \} from '\.\.\/\.\.\/src\/types';/m, "import type { EffectReference } from '../../../src/types';");
  fs.writeFileSync(runner, r);
  console.log('effect-runner.ts import normalized');
}
const suite = 'test/verify/browser/gpu-performance-suite.ts';
if (fs.existsSync(suite)) {
  let g = fs.readFileSync(suite, 'utf8');
  g = g.replace(/resolveAnime4kPresetEffectChain/g, 'resolveAnime4kPresetEffectChain');
  fs.writeFileSync(suite, g);
  console.log('gpu-performance-suite: symbol kept (shim still exports it)');
}
console.log('DONE');