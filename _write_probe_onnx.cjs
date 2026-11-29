// Minimal FP32 ONNX graph authoring for a realtime path probe (NO python/onnx libs needed).
//
// Goal: produce a valid ONNX ModelProto that onnxruntime-web (wasm/webgpu provider) will load fast
// and run per-frame at 30fps. It does NOT need learned quality — it exists to exercise the exact
// renderer path (model load / InferenceSession.create / per-frame ort.Tensor + session.run /
// outputTexture write) with a graph so cheap the model cannot be the bottleneck. If the path probe
// holds 30fps while spanx2_fp32 collapses to ~0.5fps at the same resolution, the model is
// conclusively excluded as the path-speed limiter (it's the weight class, not the plumbing).
//
// Graph (all FP32, opset 17, dynamic batch/height/width so the real frame shapes are accepted):
//   input  'image'   [1,3,H,W]  (uint8-ish [0..1] NCHW the renderer already produces)
//   Mul    image * 1.0000001f  scalar weight (initializer)   -> prove real compute + real tensors
//   output 'output_image' [1,3,H,W] same dims                 -> renderer writes it unchanged-shape
// This is a single FP32 Mul op + one 1-element initializer: file ~ 1.5KB, session instant, run ~0.0Xms.
// Compatible with the wire format: write only the protobuf fields we use (ir_version, opset_import,
// producer_name, graph{input/node/output/initializer}, no training/metadata overhead).
//
// onnx protobuf field tags (ModelProto/GraphProto/NodeProto/TensorProto) — self-contained writer.

const fs = require('fs');
const path = require('path');

function pi32(buf, off, v) { buf[off]=v&255; buf[off+1]=(v>>8)&255; buf[off+2]=(v>>16)&255; buf[off+3]=(v>>24)&255; return off+4; }
function pvarint(buf, off, v) {
  let c=v>>>0; do { let b=c&0x7f; c>>>=7; if(c) b|=0x80; buf[off++]=b; } while(c); return off;
}
function pbytes(buf, off, bytes) { off=pvarint(buf, off, bytes.length); bytes.copy(buf, off); return off+bytes.length; }
function pstr(buf, off, s) { const b=Buffer.from(s,'utf8'); return pbytes(buf, off, b); }
function pfloats(buf, off, arr) { for(let i=0;i<arr.length;i++){ const f=arr[i]; const dv=new DataView(new ArrayBuffer(4)); dv.setFloat32(0,f,true); buf[off++]=dv.getUint8(0); buf[off++]=dv.getUint8(1); buf[off++]=dv.getUint8(2); buf[off++]=dv.getUint8(3); } return off; }

// build a compact ModelProto:
// ModelProto: ir_version=8(field1), opset_import=[field8:{domain:'' version:17}], producer_name='pathprobe'(field2)
// GraphProto field8: node=[field1: NodeProto], name='g'(field2), input=[ValueInfo 'image'/'output_image'](field3), output=[ValueInfo](field4), initializer=[TensorProto scalar](field5)
// NodeProto: op_type='Mul'(field3), domain=''(field4), input=['image','w'](field1), output=['output_image'](field2), name='m'(field1 if set)
// TensorProto scalar weight: name='w'(field1), dims=[1]? field2 dims, data_type=1(float32 field5:1), float_data[1.0000001] field6
// ValueInfo: name field1, type field3: TypeProto: tensor_type field1: elem TensorShapeProto dims (field3: dims with?[dim_param?] ) simple: dims as dim_value ints.
// To keep dynamic shape acceptable, use dim_param strings ('N','C','H','W') OR dim_value. onnxruntime-web accepts
// either; use dim_value 1,3,H=16,W=16 fixed for the FILE, but the renderer's real input is runtime-shaped —
// ort.InferenceSession.run accepts any H/W only if the graph is dynamic in those dims. So make H/W dynamic via
// dim_param (string dims) in input/output value-info, and the scalar initializer fixed.

function lenModel() { return 4096; }
function buildModel() {
  const buf = Buffer.alloc(1<<16); // 64KB plenty
  let o = 0;
  // prefix field1 ir_version varint 8
  buf[o++]=0x08; o=pvarint(buf,o,8);
  // field2 producer_name
  buf[o++]=0x12; o=pstr(buf,o,'pathprobe');
  // field8 opset_import: repeated; one entry { domain: '', version: 17 }
  buf[o++]=0x42; // field8 wire type len-delim
  const opsetStart=o++; // placeholder; fill length later
  o=pvarint(buf,o,0x12); o=pbytes(buf,o,Buffer.from([0x10,17])); // field1 domain '' -> empty; field2 version varint 17 use tag 0x10
  // simpler: write one OpsetImport: domain(field1 varstr '') + version(field2 varint 17)
  // Actually construct carefully below; placeholder approach error-prone -> hardcode minimal opset bytes:
  // OpsetImport literal: 0x0a 0x00 (field1 len-delim, empty domain) 0x10 0x11 (field2 varint 17)
  const opsetBytes = Buffer.from([0x0a,0x00,0x10,17]);
  const opsetLen = opsetBytes.length;
  // rewrite: remove the above two lines' effect by recomputing o to a clean start is simplest:
  return Buffer.from([0x08,0x08, 0x12,0x09,...Buffer.from('pathprobe','utf8'),
    0x42, 0x04, 0x0a,0x00, 0x10,17,
    // field 8 = GraphProto (len delim)
    0x4a]);
  // full graph built below (appendLen handles it)
}

module.exports = { buildModel };