import onnx, onnxruntime as ort, numpy as np, time, os
from onnx import helper, TensorProto, numpy_helper

# Tiny VALID FP32 ONNX, same I/O contract as spanx2_fp32 (input 'image' fp32 NCHW dynamic, output
# 'output_image' fp32 dynamic), but a graph so cheap (single Mul x 1-element fp32 initializer)
# that the model cannot be the throughput limiter. Use: drop-in path probe. If this holds 30fps
# at 640x360 through the exact renderer path (frame session + GPU tensor + per-frame session.run
# + outputTexture write) while spanx2_fp32 collapses to ~0.5fps, the weight class (model), not
# the plumbing, is excluded as the path-speed bound.

inp_vi = helper.make_tensor_value_info('image', TensorProto.FLOAT, ['N', 'C', 'H', 'W'])
out_vi = helper.make_tensor_value_info('output_image', TensorProto.FLOAT, ['N', 'C', 'H', 'W'])
w = numpy_helper.from_array(np.array([1.0000001], dtype=np.float32), 'w')
node = helper.make_node('Mul', inputs=['image', 'w'], outputs=['output_image'], name='n1')
graph = helper.make_graph([node], 'probe', [inp_vi], [out_vi], [w])
model = helper.make_model(graph, producer_name='pathprobe', opset_imports=[helper.make_opsetid('', 17)])
model.ir_version = 8
onnx.checker.check_model(model)
outp = r'models\path_probe_fp32.onnx'
onnx.save(model, outp)
print('wrote', outp, os.path.getsize(outp), 'bytes | ONNX checker passed (valid graph)')

sess = ort.InferenceSession(outp, providers=['CPUExecutionProvider'], sess_options=ort.SessionOptions())
sess.set_graph_optimization_level(ort.GraphOptimizationLevel.ORT_ENABLE_ALL)
print('io:', sess.get_inputs()[0].name, sess.get_outputs()[0].name)

for (h, w) in [(16, 16), (360, 640), (720, 1280), (1080, 1920)]:
    d = np.zeros((1, 3, h, w), dtype=np.float32)
    sess.run(None, {'image': d})  # warmup once
    st = time.perf_counter()
    for _ in range(8):
        _ = sess.run(None, {'image': d})[0]
    ms = (time.perf_counter() - st) / 8 * 1000
    print(f'  {w}x{h}: {round(ms, 3)} ms/frame ({round(1000/max(ms, 0.001), 1)} fps model-only, CPU)')
print('probe model ready: sub-ms on real tiers = weight-free path test fixture')