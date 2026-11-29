// src/onnx/shaders/rgba16f_to_nchw.wgsl
// Packs the renderer's rgba16float video-frame upload texture into an NCHW float32 staging
// buffer the ONNX webgpu provider can bind as the 'image' tensor source. Runs entirely on GPU:
// the CPU never touches the per-frame bytes (this is what removes the 1.85s/frame JS readback).
//
// input: texture_2d<f16>  (rgba16float upload, actual frame)
// output: buffer<array<f32>>  NCHW layout: [R-plane..., G-plane..., B-plane...], pixel layout
//   width*height per channel, channel-major, matching the model's [1,3,h,w] input.
// The alpha channel is dropped (the upscaler consumes RGB only), exactly as the old JS path did.

struct Dims { width: u32, height: u32, _pad0: u32, _pad1: u32 }

@group(0) @binding(0) var inputTex: texture_2d<f16>;
@group(0) @binding(1) var<storage, read_write> output: array<f32>;
@group(0) @binding(2) var<uniform> dims: Dims;

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let x = gid.x;
  let y = gid.y;
  if (x >= dims.width || y >= dims.height) { return; }
  let pixelIdx = y * dims.width + x;
  let packed = textureLoad(inputTex, vec2i(x, y), 0);
  // NCHW: channel 0 (R) starts at 0, channel 1 (G) at width*height, channel 2 (B) at 2*width*height
  output[pixelIdx] = f32(packed.r);               // plane R
  output[pixelIdx + dims.width * dims.height] = f32(packed.g);  // plane G
  output[pixelIdx + 2u * dims.width * dims.height] = f32(packed.b); // plane B
}