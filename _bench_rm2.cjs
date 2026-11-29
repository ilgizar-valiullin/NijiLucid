const fs = require('fs');
const p = 'src/ui/onboarding/onboarding.ts';
let c = fs.readFileSync(p, 'utf8');

// Identify the exact block to elide: from the `try {` that opens runGPUBenchmark through the catch's
// final showNotice — replace the whole try/catch with `selectedTier = 'balanced'; tierSelectionSource = 'default'; goToStep('tier');` (the non-benchmark path that already exists below). Keep surrounding progress UI minimal (leave progress container logic untouched).
// We locate by the runGPUBenchmark import line and the matching closing of its catch. Rather than
// brace counting by regex (fragile), do a bounded slice replace from the import line to the first
// occurrence of a known-later anchor `const ` after the catch — actually the safest is to find the
// try at line 279 and the end of the benchmark failure showNotice block (line ~344) by content.

const startIdx = c.indexOf("const { runGPUBenchmark } = await import('../../core/gpu-benchmark');");
if (startIdx < 0) { console.error('benchmark import anchor not found'); process.exit(1); }
// find the matching end: the `}` closing the catch + the block; content anchor just after is
// "} else if (step === 'tier')" OR "const goToStep" etc. Actually a stable anchor: the generic
// `progressText.textContent` refs end at the showNotice closing. We replace from the `try {`
// preceding the import to the `stepChanged`/next `if` — find the first `if (progressText)` after
// startIdx is NOT unique. Instead, do minimal-risk: comment out the import + null the run so it
// never executes but the file structure stays valid: wrap the benchmark run in `if (false) { ... }`
// preserving closures. We wrap from `try {` (the line before import) to the matching `outdent ++`.
// Find the `try {` start = index of line 279's 'try {' before startIdx.
const tryIdx = c.lastIndexOf('try {', startIdx);
// find the catch's final showNotice ending + `}` that returns to the outer scope: search for the
// string "benchmarkInterrupted" then the next 2 lines (textContent + timeout + ) ;+ `}`.
const bmarkEnd = c.indexOf("showNotice({\n        kind: 'warning',\n        message: chrome.i18n.getMessage('benchmarkInterrupted'),\n        timeoutMs: 5000,\n      });", tryIdx);
if (tryIdx < 0 || bmarkEnd < 0) { console.log('anchors not found, doing import-null approach'); }
else {
  const endIdx = bmarkEnd + "showNotice({\n        kind: 'warning',\n        message: chrome.i18n.getMessage('benchmarkInterrupted'),\n        timeoutMs: 5000,\n      });".length;
  // we splice from tryIdx..endIdx out and insert the no-benchmark fallback the else branch already has
  const replacement = "      selectedTier = 'balanced';\n      tierSelectionSource = 'default';\n      updateResultDisplay();\n      goToStep('tier');";
  c = c.slice(0, tryIdx) + replacement + c.slice(endIdx);
  console.log('onboarding: benchmark try/catch replaced by default-tier fast path');
}

// neutralize remaining benchmark refs: step union, literal 'benchmark', TierSelectionSource member,
// keepTierHint, log strings (file already structure-clean now)
c = c.replace("import type { BenchmarkProgress } from '../../core/gpu-benchmark';\n", "");
c = c.replace(/type OnboardingStep = 'benchmark' \| 'tier' \| 'mode' \| 'complete';/, "type OnboardingStep = 'tier' | 'mode' | 'complete';");
c = c.replace(/\['benchmark', 'tier', 'mode', 'complete'\]/g, "['tier', 'mode', 'complete']");
c = c.replace(/\? \['benchmark', 'tier', 'mode', 'complete'\]/g, "? ['tier', 'mode', 'complete']");
c = c.replace("type TierSelectionSource = 'current' | 'benchmark' | 'default' | 'manual';", "type TierSelectionSource = 'current' | 'default' | 'manual';");
c = c.replace(/if \(localSettings\.benchmarkRunState\?\.status === 'interrupted'\) \{/g, "if (false) { // benchmark removed");
c = c.replace(/case 'benchmark':/g, "case 'tier': // benchmark removed");
c = c.replace(/keepTierHint\.hidden = !isUpgradeMode \|\| step !== 'benchmark';/g, "keepTierHint.hidden = true; // benchmark removed");
c = c.replace(/tierSelectionSource = 'benchmark';/g, "tierSelectionSource = 'default';");
fs.writeFileSync(p, c);
console.log('onboarding: auxiliary benchmark refs neutralized');

// confirm the file parses: quick structural brace balance
const op = c => {
  let d = 0; for (const ch of c) { if (ch === '{') d++; else if (ch === '}') d--; if (d < 0) return false; } return d === 0;
};
console.log('onboarding brace balance ok:', op(c));

// remove the now-unused import of gpu-benchmark from UI entries (import-line only)
for (const f of ['src/ui/options/modules/general-section.ts', 'src/ui/options/options.ts', 'src/ui/popup/popup.ts', 'src/core/renderer/index.ts']) {
  if (!fs.existsSync(f)) continue;
  let x = fs.readFileSync(f, 'utf8');
  x = x.replace(/^import \{[^}]*\}\s*from\s*'[^']*gpu-benchmark';\s*$/gm, '// gpu-benchmark removed (fixture kept)');
  fs.writeFileSync(f, x);
}
console.log('gpu-benchmark imports dropped from UI entries');