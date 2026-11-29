// Author a tiny valid FP32 ONNX (Mul x1) with the same I/O contract as spanx2_fp32, using a
// rigorous hand-rolled protobuf encoder, and VERIFY it loads + runs in onnxruntime-web Node
// (wasm provider) in the same process. Only ship to models/ once ort.InferenceSession.create
// succeeds with this exact byte string.

const fs = require('fs');

function vint(n) {
  n = n >>> 0;
  const out = [];
  do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n);
  return Buffer.from(out);
}
// field header: (field_number << 3) | wire_type, then value
function fld(tag, wire, valueBytes) { return Buffer.concat([vint((tag << 3) | wire), valueBytes]); }
function fvar(tag, n) { return fld(tag, 0, vint(n)); }
function fstr(tag, s) { const b = Buffer.from(s, 'utf8'); return fld(tag, 2, Buffer.concat([vint(b.length), b])); }
function fbytes(tag, bytes) { return fld(tag, 2, Buffer.concat([vint(bytes.length), bytes])); }
function ffloats(tag, arr) {
  const buf = Buffer.alloc(arr.length * 4);
  const dv = new DataView(buf.buffer);
  for (let i = 0; i < arr.length; i++) dv.setFloat32(i * 4, arr[i], true);
  return fld(tag, 2, Buffer.concat([vint(buf.length), buf]));
}
// tensor data_type: FLOAT=1
function tensorProto(name, dims, floatArr) {
  let b = fstr(1, name);                          // name (field1)
  dims.forEach((d) => { b = Buffer.concat([b, fvar(2, d)]); }); // dims (field2 dim_value)
  b = Buffer.concat([b, fvar(5, 1)]);              // data_type FLOAT (field5 = 1)
  b = Buffer.concat([b, ffloats(6, floatArr)]);     // float_data (field6) — raw payload, no raw_data
  return fbytes(5, b); // GraphProto.initializer is field5 (repeated)
}
// ValueInfoProto: name field1, type field3 (TypeProto tensor_type field1 -> elem + shape)
function valueInfo(name, dims, isInput) {
  // TypeProto: 0x0a (field1, len-delim) => TensorTypeProto { elem_type: field1 varint, shape field3 }
  const elem = Buffer.concat([vint((1 << 3) | 0), vint(1)]); // tensor_type.elem_type field1 = FLOAT(1)
  const shapeEnc = Buffer.concat([vint((3 << 3) | 2), vint(dims.length), ...dims.map((d) => {
    // Dimension: dim_value field2 OR dim_param field3. Use dim_param strings so model is dynamic (any W/H bind).
    const b = Buffer.concat([vint((3 << 3) | 2), vint(Buffer.byteLength(d)), Buffer.from(d, 'utf8')]); // field3 dim_param
    return b;
  })]);
  const typeProto = Buffer.concat([vint((1 << 3) | 2), vint(elem.length + shapeEnc.length), elem, shapeEnc]); // TypeProto field1 wrap
  return fbytes(3, Buffer.concat([fstr(1, name), typeProto])); // field3 input/output list of ValueInfo
}
// NodeProto: op_type field3, domain field4, input field1 (repeated), output field2 (repeated), name field1 (set)
function nodeProto(name, opType, domain, inputs, outputs) {
  let b = fstr(1, name);               // name field1
  b = Buffer.concat([b, fstr(3, opType)]); // op_type field3
  b = Buffer.concat([b, fstr(4, domain)]); // domain field4
  inputs.forEach((inp) => { b = Buffer.concat([b, fstr(1, inp)]); });
  outputs.forEach((out) => { b = Buffer.concat([b, fstr(2, out)]); });
  return fbytes(1, b); // GraphProto.node field1 repeated
}

function buildProbeModel() {
  const parts = [];
  parts.push(fvar(1, 8));               // ModelProto.ir_version field1 = 8 (support required)
  parts.push(fstr(2, 'pathprobe'));     // producer_name
  // opset_import field8 repeated: one { domain '' field1, version field2 = 17 }
  const opset = Buffer.concat([fstr(1, ''), fvar(2, 17)]);
  parts.push(fbytes(8, opset));

  // GraphProto field8
  const graph = [];
  // node: Mul(image, w) -> output_image
  graph.push(nodeProto('n1', 'Mul', '', ['image', 'w'], ['output_image']));
  graph.push(fstr(2, 'g'));             // graph name field2
  graph.push(valueInfo('image', ['N', 'C', 'H', 'W']));       // field3 input
  graph.push(valueInfo('output_image', ['N', 'C', 'H', 'W'])); // field4 output
  graph.push(tensorProto('w', [1], [1.0000001]));              // initializer field5 (scalar FP32 weight)
  parts.push(fbytes(8, Buffer.concat(graph)));

  return Buffer.concat(parts);
}

(async () => {
  try {
    const ort = require('onnxruntime-web');
    const model = buildProbeModel();
    fs.writeFileSync('models/spanx2_path_probe_fp32.onnx', model);
    console.log('wrote models/spanx2_path_probe_fp32.onnx', model.length, 'bytes');
    const session = await ort.InferenceSession.create('models/spanx2_path_probe_fp32.onnx', {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    const H = 16, W = 16;
    const data = new Float32Array(1 * 3 * H * W);
    for (let i = 0; i < data.length; i++) data[i] = 0.5;
    const tensor = new ort.Tensor('float32', data, [1, 3, H, W]);
    const t0 = performance.now();
    const res = await session.run({ image: tensor });
    const dt = performance.now() - t0;
    console.log('PROBE LOADED+RAN OK: output key', Object.keys(res)[0], '| dims', res.output_image.dims, '| run', Math.round(dt), 'ms');
    // scale dims up to real frame size to prove dynamic binding works (renderer needs H/W any)
    const hh = 360, ww = 640;
    const big = new Float32Array(1 * 3 * hh * ww);
    const bigt = new ort.Tensor('float32', big, [1, 3, hh, ww]);
    const r2 = await session.run({ image: bigt });
    console.log('dynamic-shape bind 640x360 OK dims:', r2.output_image.dims);
  } catch (e) {
    console.error('PROBE FAIL (do not ship this file):', e && e.message);
    console.error(e && e.stack);
    process.exit(1);
  }
})();