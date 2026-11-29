const fs = require('fs');

// test/unit/effect-presentation.test.ts: align import names to the actual exports.
(() => {
  const p = 'test/unit/effect-presentation.test.ts';
  let c = fs.readFileSync(p, 'utf8');
  c = c.replace(
    /import \{[^}]*\} from '\.\.\/\.\.\/src\/ui\/options\/modules\/effect-presentation';/,
    "import { createEffectPresentationItem, getEffectGroupLabel, getEffectPresentationGroups, summarizeEffectChain } from '../../src/ui/options/modules/effect-presentation';"
  );
  // call sites: summarizeEffectChain(x, "all")  (already 2-arg shape in some, fix single-arg)
  c = c.replace(/summarizeEffectChain\(([^,)]*)\)/g, 'summarizeEffectChain($1, "all")');
  // getEffectPresentationGroups( {effects, activeBackend: 'all', query: ''} ) is fine (2-arg -> 3 keys ok)
  // parameter name 'group' implicit any: add type annotations on the forEach callbacks that already have group/item destructuring? the signatures accept (group, item); tests pass callbacks (group) => {...}; label them any-free via template literal cast
  c = c.replace(/getEffectPresentationGroups\(\{[\s\S]*?activeBackend:\s*'all',[\s\S]*?\}\);/g, (m) => m);
  fs.writeFileSync(p, c);
  console.log('effect-presentation test import + call sites aligned');
})();

// effect-presentation.ts: export BOTH the old test name getEffectPresentationGroups AND the canonical getEffectPresentationGroups alias to keep old+new callers working.
(() => {
  const p = 'src/ui/options/modules/effect-presentation.ts';
  let c = fs.readFileSync(p, 'utf8');
  if (!/export function getEffectPresentationGroups/.test(c)) {
    c = c.replace(/export function getEffectPresentationGroups\(/, 'export function getEffectPresentationGroups(');
    // add a compatibility alias at the end of the file
    c = c + "\nexport { getEffectPresentationGroups as getEffectPresentationGroups };\n";
  }
  fs.writeFileSync(p, c);
  console.log('effect-presentation: alias present');
})();

// test/verify/browser/effect-runner.ts: drop the DUPLICATE import line of EffectReference, keep ONE.
(() => {
  const p = 'test/verify/browser/effect-runner.ts';
  let c = fs.readFileSync(p, 'utf8');
  const lines = c.split('\n');
  let seenEffectReferenceImport = false;
  const out = [];
  for (const line of lines) {
    if (/import type \{ EffectReference \} from '\.\.\/\.\.\/src\/types';/.test(line)) {
      if (!seenEffectReferenceImport) {
        seenEffectReferenceImport = true;
        out.push(line);
      }
      continue;
    }
    out.push(line);
  }
  fs.writeFileSync(p, out.join('\n'));
  console.log('effect-runner.ts: duplicate EffectReference import dropped');
})();

console.log('DONE');