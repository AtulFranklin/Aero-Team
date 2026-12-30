// Simplified direct lighting for the environment cubemap (uses static shadow map for sun or moon).
@group(1) @binding(1) var tShadowS: texture_depth_2d;
@group(1) @binding(2) var sCmp: sampler_comparison;
fn cubeLit(s: Surface, wp: vec3f) -> vec3f {
  let lp = F.shadowVP[3] * vec4f(wp + s.normal * 0.8, 1.0); let uv = lp.xy * vec2f(0.5, -0.5) + 0.5;
  var sh = 1.0;
  if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) { sh = textureSampleCompareLevel(tShadowS, sCmp, uv, lp.z - 0.0015); }
  let L = F.sunDir.xyz; let nl = sat(dot(s.normal, L));
  let isMoon = F.moonCol.w > 0.01;
  let shSun = select(sh, 1.0, isMoon);
  let dif = s.albedo * (1.0 - s.metal);
  let sh0 = max(F.sh[0].rgb + F.sh[1].rgb * s.normal.y, vec3f(0.0));
  var direct = F.sunCol.rgb * (nl * shSun + s.sss * 0.25 * shSun) / 3.14159;
  if (isMoon) {
    let mnl = sat(dot(s.normal, F.moonDir.xyz));
    let msh = mix(1.0, sh, F.moonCol.w);
    direct += F.moonCol.rgb * (mnl * msh + s.sss * 0.2 * msh) / 3.14159;
  }
  var col = dif * (direct + sh0 * s.ao) + s.albedo * s.emissive * s.emissive * 16.0;
  col += mix(vec3f(0.04), s.albedo, s.metal) * sh0 * 0.6 * (1.0 - s.rough);
  let d = distance(wp, P.camPos.xyz); let T = exp(-d * F.fog.x * 0.55);
  return mix(max(F.sh[0].rgb + F.sh[1].rgb * 0.25, vec3f(0.0)) * 0.35 + F.fogCol.rgb, col, T);
}
