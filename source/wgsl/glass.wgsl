// Car glass and lamp covers, drawn twice:
//   GLASS_MUL multiplies the background by the tint, GLASS_ADD adds the sky reflection and the sun glint.
// mat id 0 = window (green tinted safety glass), 1 = lamp cover (vertex colour is the tint)
#include mesh_vert
#include fwd_common
fn shade(in: V2F, ff: bool) -> vec4f {
  var N = normalize(in.nrm); if (!ff) { N = -N; }
  let V = normalize(F.camPos.xyz - in.wpos); let nv = max(dot(N, V), 1e-3); let lamp = matId(in.mat) == 1u;
  let screen = smoothstep(0.3, 0.6, abs(normalize((vec4f(N, 0.0) * O.model).xyz).x));   // 1 on the wind and rear screen
  let fr = min(fSchlick1(select(mix(0.07, 0.10, screen), 0.05, lamp), nv), 0.55);
#ifdef GLASS_MUL
  var tint = in.col.rgb;
  if (!lamp) { tint = mix(vec3f(0.60, 0.635, 0.62), vec3f(0.66, 0.705, 0.685), screen); }
  return vec4f(tint * (1.0 - fr), 1.0);
#else
  let R = reflect(-V, N);
  var env = textureSampleLevel(tEnv, sClamp, R, select(0.8, 0.3, lamp)).rgb; env = mix(vec3f(lum(env)), env, 0.7);
  if (!lamp) { env = max(env, shIrr(normalize(R + vec3f(0.0, 0.5, 0.0))) * mix(0.15, 0.6, sat(R.y * 0.5 + 0.5))); }
  let L = F.sunDir.xyz; let H = normalize(L + V); let nl = sat(dot(N, L));
  var spec = F.sunCol.rgb * nl * sunShadow(in.wpos, N, in.pos.xy, nl) * fr * min(dGGX(sat(dot(N, H)), 0.003) * vSmith(nv, nl, 0.003), 14.0);
  let mL = F.moonDir.xyz; let mnl = sat(dot(N, mL));
  if (F.moonCol.w > 0.01 && mnl > 0.0) {
    let mH = normalize(mL + V);
    spec += F.moonCol.rgb * mnl * fr * min(dGGX(sat(dot(N, mH)), 0.004) * vSmith(nv, mnl, 0.004), 10.0);
  }
  return vec4f((env * fr + spec) * select(0.35, 1.0, ff), 0.0);
#endif
}
