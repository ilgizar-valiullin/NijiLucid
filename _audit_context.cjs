const fs = require('fs');
const path = require('path');

// Find every place the extension could throw 'Extension context invalidated':
//  - chrome.runtime.sendMessage / connect / onMessage / onConnect / onSuspend ports
//  - storage.local/sync/session writes after context death
//  - runtime.getURL on a dead context (rare)
//  - any await of an async chrome.* API whose callback never fires because the page died
// And, more likely for THIS app: the renderer/onboarding process holds a port/message
// listener registered at load that fires after the extension reload replaces the context,
// OR a long-lived VideoFrameCallback / rAF loop continues after the options/onboarding
// page is closed (the page teardown does not stop the loop, and the next frame submit
// touches the GPU device whose owning context was invalidated).
const hits = {};
const pat = /\b(chrome\.runtime|browser\.runtime|chrome\.storage|browser\.storage|runtime\.onSuspend|\.onSuspend\b|storage\.local|storage\.sync|storage\.session|sendMessage|runtime\.connect|runtime\.onConnect|onConnectExternal|onMessageExternal|runtime\.getURL|getURL\(|runtime\.openOptionsPage|runtime\.reload|tabs\.create|windows\.create|requestUpdateCheck|runtime\.setUninstallURL)\b/g;

function walk(dir: string) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!/\.ts$/.test(e.name)) continue;
    const rel = p.replace(/^src\//, '');
    const c = fs.readFileSync(p, 'utf8');
    const found = [...c.matchAll(pat)].map(m => m[0]).filter((v, i, a) => a.indexOf(v) === i);
    if (found.length) hits[rel] = found.slice(0, 14);
  }
}
walk('src');

console.log(Object.keys(hits).length + ' files touch chrome.runtime/storage/tabs/suspend:');
for (const [k, v] of Object.entries(hits)) console.log('  ' + k + '  =>  ' + v.join(', '));

// specifically: anything that keeps a persistent listener/loop that survives page teardown
console.log('\n-- persistent background / ports / message handlers --');
const bg = fs.readFileSync('src/background.ts', 'utf8');
console.log('background.ts lines w/ runtime listeners:', (bg.match(/runtime\.(onMessage|onConnect|onSuspend|onInstalled|onUpdateAvailable)/g) || []).length);
const onb = fs.readFileSync('src/ui/onboarding/onboarding.ts', 'utf8');
console.log('onboarding.ts runtime listeners:', (onb.match(/runtime\.(onMessage|onConnect|onSuspend)/g) || []).length, '| rAF/videoFrameCallback loops:', (onb.match(/requestAnimationFrame|requestVideoFrameCallback/gi) || []).length);
const opt = fs.readFileSync('src/ui/options/options.ts', 'utf8');
console.log('options.ts runtime listeners:', (opt.match(/runtime\.(onMessage|onConnect)/g) || []).length, '| rAF/videoFrameCallback loops:', (opt.match(/requestAnimationFrame|requestVideoFrameCallback/gi) || []).length);
const rend = fs.readFileSync('src/core/renderer/index.ts', 'utf8');
console.log('renderer index rAF/frame loops:', (rend.match(/requestAnimationFrame|requestVideoFrameCallback/gi) || []).length);
