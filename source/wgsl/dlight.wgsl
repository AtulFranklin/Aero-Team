// Instanced deferred point/spot lights (streetlights, traffic headlights/brakes, floodlights, petrol canopy).
#include util
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var gA: texture_2d<f32>;
@group(0) @binding(2) var gB: texture_2d<f32>;
@group(0) @binding(3) var gC: texture_2d<f32>;
@group(0) @binding(4) var gD: texture_depth_2d;
#include brdf

struct VIn {
  @builtin(vertex_index) vi: u32,
  @location(0) p0: vec4f,   // xyz pos, w radius
  @location(1) p1: vec4f,   // rgb col * intensity, w kind (0 omni, 1 spot, 2 street downward)
  @location(2) p2: vec4f,   // xyz dir, w cosOuter
}
struct LV2F {
  @builtin(position) pos: vec4f,
  @location(0) @interpolate(flat) p0: vec4f,
  @location(1) @interpolate(flat) p1: vec4f,
  @location(2) @interpolate(flat) p2: vec4f,
}
const ICO_V = array<vec3f, 12>(
  vec3f(-0.525731, 0.850651, 0.0), vec3f(0.525731, 0.850651, 0.0), vec3f(-0.525731, -0.850651, 0.0), vec3f(0.525731, -0.850651, 0.0),
  vec3f(0.0, -0.525731, 0.850651), vec3f(0.0, 0.525731, 0.850651), vec3f(0.0, -0.525731, -0.850651), vec3f(0.0, 0.525731, -0.850651),
  vec3f(0.850651, 0.0, -0.525731), vec3f(0.850651, 0.0, 0.525731), vec3f(-0.850651, 0.0, -0.525731), vec3f(-0.850651, 0.0, 0.525731)
);
const ICO_I = array<u32, 60>(
  0u,11u,5u, 0u,5u,1u, 0u,1u,7u, 0u,7u,10u, 0u,10u,11u,
  1u,5u,9u, 5u,11u,4u, 11u,10u,2u, 10u,7u,6u, 7u,1u,8u,
  3u,9u,4u, 3u,4u,2u, 3u,2u,6u, 3u,6u,8u, 3u,8u,9u,
  4u,9u,5u, 2u,4u,11u, 6u,2u,10u, 8u,6u,7u, 9u,8u,1u
);
@vertex fn vs(in: VIn) -> LV2F {
  var o: LV2F;
  o.p0 = in.p0; o.p1 = in.p1; o.p2 = in.p2;
  let dCam = distance(F.camPos.xyz, in.p0.xyz);
  if (dCam < in.p0.w * 1.32) {
    // Camera near/inside light volume: CW fullscreen triangle (passes cullMode: front) at minimal positive Z
    if (in.vi < 3u) {
      let fx = select(-1.0, 3.0, in.vi == 2u);
      let fy = select(-1.0, 3.0, in.vi == 1u);
      o.pos = vec4f(fx, fy, 1e-6, 1.0);
    } else {
      o.pos = vec4f(0.0, 0.0, 2.0, 1.0);
    }
    return o;
  }
  let v = ICO_V[ICO_I[in.vi]];
  let wp = in.p0.xyz + v * (in.p0.w * 1.28);
  o.pos = F.viewProjJ * vec4f(wp, 1.0);
  return o;
}
@fragment fn fs(in: LV2F) -> @location(0) vec4f {
  let px = vec2i(in.pos.xy);
  let d = textureLoad(gD, px, 0);
  if (d <= 0.0) { discard; }
  let uv = (in.pos.xy) * F.screen.zw;
  let wpp = F.invViewProjJ * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, d, 1.0);
  let wp = wpp.xyz / wpp.w;
  let toL = in.p0.xyz - wp;
  let dist2 = dot(toL, toL);
  let rmax = in.p0.w;
  if (dist2 >= rmax * rmax) { discard; }
  let dist = sqrt(max(dist2, 1e-6));
  let L = toL / dist;
  let kind = in.p1.w;
  var dirAtt = 1.0;
  if (kind > 1.5) {
    dirAtt = smoothstep(-0.22, 0.35, dot(-L, in.p2.xyz));
    if (dirAtt <= 0.001) { discard; }
  } else if (kind > 0.5) {
    let aim = dot(-L, in.p2.xyz);
    let co = in.p2.w;
    if (aim <= co) { discard; }
    dirAtt = pow(sat((aim - co) / max(1.0 - co, 0.05)), 1.6);
  }
  let q = dist / rmax;
  let q2 = q * q;
  let win = sat(1.0 - q2 * q2);
  let core = select(3.5, 14.0, rmax > 40.0);
  let att = (win * win) / (dist2 + core) * dirAtt;
  let a = textureLoad(gA, px, 0);
  let b = textureLoad(gB, px, 0);
  let m = textureLoad(gC, px, 0);
  let N = octDec(b.xy);
  let sss = m.y;
  let nlRaw = dot(N, L);
  let nl = sat(nlRaw);
  let nlW = nl + sss * 0.25 * sat(-nlRaw);
  if (nlW <= 0.001) { discard; }
  let albedo = a.rgb; let rough = max(b.z, 0.04); let metal = b.w; let coat = m.x;
  let V = normalize(F.camPos.xyz - wp);
  let nv = max(dot(N, V), 1e-3);
  let H = normalize(L + V);
  let nh = sat(dot(N, H)); let vh = sat(dot(V, H));
  let f0 = mix(vec3f(0.04), albedo, metal);
  let diffC = albedo * (1.0 - metal);
  let al = rough * rough;
  var spec = fSchlick(f0, vh) * (dGGX(nh, al) * vSmith(nv, nl, al));
  spec *= mix(1.0, 0.3 * a.a, smoothstep(0.78, 0.92, rough) * (1.0 - metal));
  var out = vec3f(0.0);
  var coatAtt = 1.0;
  let Lcol = in.p1.rgb * att;
  if (coat > 0.0) {
    let fc = fSchlick1(0.045, vh) * coat; coatAtt = 1.0 - fc;
    let ac = 0.0028;
    out += Lcol * nl * fc * min(dGGX(nh, ac) * vSmith(nv, nl, ac), 90.0);
  }
  out += Lcol * (diffC / PI * nlW + spec * nl) * coatAtt;
  return vec4f(out * (0.45 + 0.55 * a.a), 0.0);
}
