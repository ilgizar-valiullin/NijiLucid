const fs = require('fs');
const ob = 'src/onnx/onnx-backend.ts';
let b = fs.readFileSync(ob, 'utf8');
// the broken import line my earlier _wire_frame wrote -> fix to the module's real export name
b = b.replace(/import \{ ensureSession as ensureFrameSession, runInFrame \} from '\.\/neural-frame-runtime';/, "import { ensureSession, runInFrame } from './neural-frame-runtime';");
fs.writeFileSync(ob, b);
console.log('onnx-backend import -> canonical ensureSession, runInFrame');
// also make sure the else branch of run() references exist (runInFrame is the real export now)
// remove the stray 'ensureFrameSession' alias if the earlier pass left it
fs.writeFileSync(ob, b.replace(/ensureFrameSession/g, 'ensureSession'));
console.log('alias normalized');

// tsc clean + build
const { execSync } = require('child_process');
try { execSync('npx tsc --noEmit -p tsconfig.json', { cwd: 'D:\\Projects\\nijilucid-onnx', stdio: 'pipe' }); console.log('tsc exit 0'); } catch (e) { console.log('tsc failed (see tsc output)'); }
try { execSync('npm run build:chrome', { cwd: 'D:\\Projects\\nijilucid-onnx', stdio: 'pipe' }); console.log('build:chrome exit 0'); } catch (e) { console.log('build:chrome FAILED'); }
// verify wasm-named assets no longer required by alias (webgpu is primary) and frame page bundled
const d = fs.readdirSync('dist-chrome');
console.log('dist-chrome neural-frame:', d.filter(f => /neural-frame/.test(f)).join(', '));
const m = JSON.parse(fs.readFileSync('dist-chrome/manifest.json', 'utf8'));
console.log('manifest war neural-frame.html:', m.web_accessible_resources[0].resources.includes('neural-frame.html'));