const fs = require('fs');
const p = 'src/ui/options/modules/modes-section.ts';
let c = fs.readFileSync(p, 'utf8');
// Replace the broken import block with a clean one.
c = c.replace(
  /import type \{[^}]*\} from '\.\.\/\.\.\/\.\.\/types';/,
  "import type { CustomMode, EffectDescriptor, EnhancementEffect, EnhancementMode, NijiLucidSettings, PerformanceTier } from '../../../types';"
);
fs.writeFileSync(p, c);
console.log('modes-section.ts import block rebuilt');