// Sky pass for the environment cubemap (smooth reflections without sub-pixel sun disc or crisp star glints).
#include fsq
#include util
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<uniform> P: CP; // @dyn
@group(0) @binding(2) var tSky: texture_2d<f32>;
@group(0) @binding(3) var sSky: sampler;
@group(0) @binding(4) var tAtm: texture_2d<f32>;
@group(0) @binding(5) var tNoise: texture_2d<f32>;
@group(0) @binding(6) var sClamp: sampler;
@group(0) @binding(7) var sLin: sampler;
struct CP { inv: mat4x4f }
#include skyfn
@fragment fn fs(in: FsV) -> @location(0) vec4f {
  let w = P.inv * vec4f(in.uv.x * 2.0 - 1.0, 1.0 - in.uv.y * 2.0, 1.0, 1.0);
  let w0 = P.inv * vec4f(in.uv.x * 2.0 - 1.0, 1.0 - in.uv.y * 2.0, 0.0, 1.0);
  let d = normalize(w.xyz / w.w - w0.xyz / w0.w);
  var c = skyEnvColor(d);
  let gndDay = vec3f(0.035, 0.05, 0.02) * F.sunCol.rgb * 0.6 + vec3f(0.008, 0.011, 0.016) * max(F.tod.y, 0.08);
  let gndNight = vec3f(0.002, 0.0025, 0.004) * F.tod.w;
  c = mix(c, gndDay + gndNight, 1.0 - smoothstep(-0.05, 0.0, d.y));
  return vec4f(c, 1.0);
}
