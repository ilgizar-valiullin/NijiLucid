const fs = require('fs');

// extension-context.ts REALLY exports these (verified by grep above):
//   isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage
// Consumers still use the near-miss names. Fix each file with plain literal .split().join().
const W2R = {
  'isExtensionContextValid': 'isExtensionContextValid',
  'isExtensionContextValid': 'isExtensionContextValid',
  'safeStorageGet': 'safeStorageGet',
  'safeStorageSet': 'safeStorageSet',
  'safeStorageRemove': 'safeStorageRemove',
  'safeStorageGet': 'safeStorageGet',
  'safeStorageSet': 'safeStorageSet',
  'safeStorageRemove': 'safeStorageRemove',
  'safeRuntimeSendMessage': 'safeRuntimeSendMessage',
  'safeRuntimeSendMessage': 'safeRuntimeSendMessage',
};
const FILES = [
  'src/ui/theme-manager.ts',
  'src/core/video-enhancer/error-notifier.ts',
  'src/ui/options/options.ts',
  'src/utils/settings-snapshot.ts',
  'src/ui/popup/popup.ts',
  'src/ui/options/modules/general-section.ts',
  'src/features/settings/storage.ts',
  'src/utils/migration.ts',
  'src/core/gpu-benchmark.ts',
  'src/core/renderer/index.ts',
];
let fixed = 0;
for (const f of FILES) {
  if (!fs.existsSync(f)) { console.log('missing', f); continue; }
  let c = fs.readFileSync(f, 'utf8');
  let ch = false;
  for (const [wrong, right] of Object.entries(W2R)) {
    if (wrong === right) continue;
    const cnt = c.split(wrong).length - 1;
    if (cnt > 0) {
      // important: replace longest keys first so `safeRuntimeSendMessage` is not partially matched; sort handled by map order
      c = c.split(wrong).join(right);
      ch = true;
      console.log('  ' + f.replace('src/', '') + '  ' + wrong + ' x' + cnt + ' -> ' + right);
    }
  }
  if (ch) { fs.writeFileSync(f, c); fixed++; }
}
console.log('literal rename pass fixed', fixed, 'files');

// add the import where a canonical symbol is now used but not imported
const CANONICAL_IMPORT = "import { isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage } from '../../utils/extension-context';";
const SHALLOW = "import { isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage } from '../utils/extension-context';";
const DEEP = "import { isExtensionContextValid, safeStorageGet, safeStorageSet, safeStorageRemove, safeRuntimeSendMessage } from '../../../utils/extension-context';";
for (const f of FILES) {
  if (!fs.existsSync(f)) continue;
  let c = fs.readFileSync(f, 'utf8');
  const depth = f.split('/').filter(Boolean).length - 1; // src/X =>1
  const want = depth <= 2 ? SHALLOW : DEEP;
  if (/isExtensionContextValid|safeStorageGet|safeRuntimeSendMessage/.test(c) && !/from '\.\.[^']*extension-context';/.test(c) && !c.includes(want)) {
    c = c.replace(/import \{ createLogger \} from '\.\.[^']*logger';/, (m) => m + '\n' + want);
    fs.writeFileSync(f, c);
    console.log('import added to', f.replace('src/', ''));
  }
}
console.log('import-ensure pass done');