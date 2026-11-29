const { execSync } = require('child_process');
try {
  execSync('git add -A', { cwd: 'D:\\Projects\\nijilucid-onnx' });
  execSync('git commit -m "fix(runtime): wire onnxruntime-web so ort is defined at renderer init" --allow-empty', { cwd: 'D:\\Projects\\nijilucid-onnx', stdio: 'pipe' });
  const log = execSync('git log --oneline -4', { cwd: 'D:\\Projects\\nijilucid-onnx', encoding: 'utf8' });
  console.log(log.trim());
} catch (e) {
  console.log('commit result:', (e && e.stdout && e.stdout.toString()) || String(e.message).slice(0, 300));
}