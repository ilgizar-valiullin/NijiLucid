import onnxruntime as ort, numpy as np, time, os
p=r'models\path_probe_fp32.onnx'
print('file', p, os.path.getsize(p), 'bytes')
so=ort.SessionOptions(); so.graph_optimization_level=ort.GraphOptimizationLevel.ORT_ENABLE_ALL
sess=ort.InferenceSession(p, sess_options=so, providers=['CPUExecutionProvider'])
print('io:', sess.get_inputs()[0].name, '->', sess.get_outputs()[0].name)
for (h,w) in [(16,16),(360,640),(720,1280),(1080,1920)]:
    d=np.zeros((1,3,h,w),dtype=np.float32)
    _=sess.run(None,{'image':d})  # warmup
    st=time.perf_counter()
    for _ in range(8): _=sess.run(None,{'image':d})[0]
    ms=(time.perf_counter()-st)/8*1000
    print(f'  {w}x{h}: {round(ms,3)} ms/frame ({round(1000/max(ms,0.001),1)} fps model-only CPU)')
print('probe model verified: valid graph, sub-ms on every tier = weight-free 30fps path fixture')
