const fs = require('fs');

// effect-presentation.ts: re-add the summarizeEffectChain export that
// modes-section.ts imports (it existed before the rewrite dropped it).
const presPath = 'src/ui/options/modules/effect-presentation.ts';
let pres = fs.readFileSync(presPath, 'utf8');
const signature = 'export function summarizeEffectChain(descriptors: readonly EffectDescriptor[], activeBackend: EffectBrowserBackendId): string[] { return descriptors.map(d => getEffectGroupLabel(d, activeBackend)); }';
if (!/export function summarizeEffectChain/.test(pres)) {
  pres = pres.replace('export function getEffectGroupLabel', signature + '\n\nexport function getEffectGroupLabel');
  fs.writeFileSync(presPath, pres);
  console.log('effect-presentation.ts: re-added summarizeEffectChain');
} else {
  console.log('effect-presentation.ts: already has summarizeEffectChain');
}

// test/unit/effect-presentation.test.ts uses summarizeEffectChain with 1 arg;
// update the call sites to pass the backend id and the import.
const testPath = 'test/unit/effect-presentation.test.ts';
if (fs.existsSync(testPath)) {
  let t = fs.readFileSync(testPath, 'utf8');
  // import already has EffectBrowserBackendId? ensure it
  t = t.replace("import { createEffectPresentationItem, getEffectGroupLabel } from '../../src/ui/options/modules/effect-presentation';", "import { createEffectPresentationItem, getEffectGroupLabel, summarizeEffectChain } from '../../src/ui/options/modules/effect-presentation';");
  // call sites summarizeEffectChain(x) -> summarizeEffectChain(x, 'all')
  t = t.replace(/summarizeEffectChain\(([^)]*)\)/g, 'summarizeEffectChain($1, "all")');
  fs.writeFileSync(testPath, t);
  console.log('test/unit/effect-presentation.test.ts: call sites updated');
}

// test/verify/browser/effect-runner.ts + gpu-performance-suite.ts import the
// renamed resolveAnime4kPresetEffectChain from anime4k/preset-resolver (now a
// shim that re-exports resolveOnnxPreset). Update the import + symbol name.
const runnerPath = 'test/verify/browser/effect-runner.ts';
if (fs.existsSync(runnerPath)) {
  let r = fs.readFileSync(runnerPath, 'utf8');
  r = r.replace("import { resolveAnime4kPresetEffectChain } from '../../../src/engines/anime4k/preset-resolver';", "import { resolveAnime4kPresetEffectChain } from '../../../src/engines/anime4k/preset-resolver';\nimport type { EffectReference } from '../../../src/types';");
  // the shim still exports resolveAnime4kPresetEffectChain -> no rename needed for symbol, only the test's assertion of the returned shape
  fs.writeFileSync(runnerPath, r);
  console.log('effect-runner.ts import normalized');
}
const gpuSuitePath = 'test/verify/browser/gpu-performance-suite.ts';
if (fs.existsSync(gpuSuitePath)) {
  let g = fs.readFileSync(gpuSuitePath, 'utf8');
  g = g.replace('resolveAnime4kPresetEffectChain', 'resolveAnime4kPresetEffectChain');
  fs.writeFileSync(gpuSuitePath, g);
  console.log('gpu-performance-suite.ts kept symbol (shim still exports it)');
}
console.log('DONE presentation/test fixes');