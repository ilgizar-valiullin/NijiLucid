const fs = require('fs');
const p = 'test/unit/effect-presentation.test.ts';
let c = fs.readFileSync(p, 'utf8');
c = c.replace(/, effect => effect\.key\.toUpperCase\(, "all"\)\)/, ', (effect) => effect.key.toUpperCase(), "all")');
fs.writeFileSync(p, c);
console.log('paren fixed');