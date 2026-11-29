const fs = require('fs');
const path = require('path');

var hits = {};
var pat = /\b(chrome\.runtime|browser\.runtime|chrome\.storage|browser\.storage|storage\.local|storage\.sync|storage\.session|sendMessage|runtime\.connect|runtime\.onConnect|onConnectExternal|onMessageExternal|runtime\.getURL|getURL\(|runtime\.openOptionsPage|runtime\.reload|tabs\.create|windows\.create|requestUpdateCheck|runtime\.setUninstallURL|runtime\.onSuspend|onSuspendExternal)\b/g;

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    const rel = p.replace(/^src\//, '');
    const c = fs.readFileSync(p, 'utf8');
    var found = [];
    var mm;
    while ((mm = pat.exec(c)) !== null) found.push(mm[0]);
    pat.lastIndex = 0;
    if (found.length) {
      var uniq = [];
      for (var i = 0; i < found.length; i++) if (uniq.indexOf(found[i]) === -1) uniq.push(found[i]);
      hits[rel] = uniq.slice(0, 16);
    }
  }
}
walk('src');

console.log(Object.keys(hits).length + ' files touch runtime/storage/tabs/suspend:');
var entries = Object.entries(hits);
for (var k = 0; k < entries.length; k++) console.log('  ' + entries[k][0] + '  =>  ' + entries[k][1].join(', '));

var bg = fs.readFileSync('src/background.ts', 'utf8');
console.log('\nbackground.ts runtime listeners:', (bg.match(/runtime\.(onMessage|onConnect|onSuspend|onInstalled|onUpdateAvailable)/g) || []).length);
var onb = fs.readFileSync('src/ui/onboarding/onboarding.ts', 'utf8');
console.log('onboarding runtime listeners:', (onb.match(/runtime\.(onMessage|onConnect|onSuspend)/g) || []).length, '| rAF/frame loops:', (onb.match(/requestAnimationFrame|requestVideoFrameCallback/gi) || []).length);
var opt = fs.readFileSync('src/ui/options/options.ts', 'utf8');
console.log('options runtime listeners:', (opt.match(/runtime\.(onMessage|onConnect)/g) || []).length, '| rAF loops:', (opt.match(/requestAnimationFrame|requestVideoFrameCallback/gi) || []).length);
var rend = fs.readFileSync('src/core/renderer/index.ts', 'utf8');
console.log('renderer rAF/frame loops:', (rend.match(/requestAnimationFrame|requestVideoFrameCallback/gi) || []).length);