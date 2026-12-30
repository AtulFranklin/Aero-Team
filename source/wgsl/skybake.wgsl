// Pre-bakes directional cumulus cloud lighting basis (East, Zenith, West) and transmittance (a) once at boot.
#include fsq
#include util
struct SB { sun: vec4f, p: vec4f }   // p.x = coverage
@group(0) @binding(0) var<uniform> U: SB;
@group(0) @binding(1) var tN3: texture_3d<f32>;
@group(0) @binding(2) var tN2: texture_2d<f32>;
@group(0) @binding(3) var sRep: sampler;
const RP = 6360e3;
const CB = 1700.0; const CT = 3500.0;
const LE = vec3f(0.9225, 0.3409, -0.1805);
const LN = vec3f(0.0, 0.8820, -0.4712);
const LW = vec3f(-0.9225, 0.3409, -0.1805);
fn raySph(o: vec3f, d: vec3f, r: f32) -> vec2f { let b = dot(o, d); let c = dot(o, o) - r * r; let h = b * b - c; if (h < 0.0) { return vec2f(1e20, -1e20); } let s = sqrt(h); return vec2f(-b - s, -b + s); }
fn skyDirFromUV(uv: vec2f) -> vec3f {
  let t = 1.0 - uv.y; let el = SKY_EL0 + SKY_ELR * pow(max(t, 0.0), 1.5); let az = uv.x * 2.0 * PI;
  return vec3f(cos(el) * cos(az), sin(el), cos(el) * sin(az));
}
fn coverage(p: vec3f) -> f32 {
  let q = p.xz + vec2f(31000.0, -17000.0);
  let a = textureSampleLevel(tN2, sRep, q / 61000.0, 0.0).r;
  let b = textureSampleLevel(tN2, sRep, vec2f(q.x * 0.8 - q.y * 0.6, q.x * 0.6 + q.y * 0.8) / 23000.0 + 0.37, 0.0).g;
  var c = a * 0.62 + b * 0.38;
  c -= 0.05 * (1.0 - smoothstep(1500.0, 8000.0, length(p.xz)));
  return c;
}
fn cloudDens(p: vec3f, h: f32, fine: bool) -> f32 {
  let hn = (h - CB) / (CT - CB);
  if (hn <= 0.0 || hn >= 1.0) { return 0.0; }
  let cov = coverage(p);
  let thr = 1.0 - U.p.x;
  let cv = sat((cov - thr) / 0.16);
  if (cv <= 0.0) { return 0.0; }
  let top = mix(0.35, 1.0, cv);
  let prof = sat(hn / 0.07) * sat((top - hn) / (top * 0.55));
  let base = textureSampleLevel(tN3, sRep, p / vec3f(6100.0, 4700.0, 6100.0) + vec3f(0.13, 0.0, 0.71), 0.0);
  var d = sat((base.r * 0.75 + base.g * 0.25) * prof - (1.0 - cv) * 0.62) / (1.0 - (1.0 - cv) * 0.62 + 1e-3);
  d = sat(d * 1.9);
  if (d <= 0.0) { return 0.0; }
  if (fine) {
    let wq = p + (base.gba - 0.5) * 520.0;
    let det = textureSampleLevel(tN3, sRep, wq / 1250.0 + vec3f(0.3, 0.6, 0.1), 0.0);
    let det2 = textureSampleLevel(tN3, sRep, wq / 410.0 + vec3f(0.7, 0.2, 0.5), 0.0);
    let e = (det.b * 0.55 + det.g * 0.45) * 0.44 + (det2.b * 0.6 + det2.a * 0.4) * 0.2;
    let k = e * (1.0 - d * 0.55) * mix(1.0, 0.7, sat(hn * 2.0 - 0.2));
    d = sat((d - k) / (1.0 - k + 1e-3));
    d = d * d * (3.0 - 2.0 * d);
  }
  return d;
}
fn altOf(p: vec3f) -> f32 { return length(p + vec3f(0.0, RP, 0.0)) - RP; }
fn lightShade(od: f32, sig: f32) -> f32 {
  let e = od * 0.02;
  let pw = mix(0.55, 1.0, 1.0 - exp(-e * 2.0 - sig * 60.0));
  return (exp(-e) + 0.48 * exp(-e * 0.28) + 0.18 * exp(-e * 0.09)) * pw;
}
@fragment fn fs(in: FsV) -> @location(0) vec4f {
  let d = skyDirFromUV(in.uv);
  var S = vec3f(0.0); var Tc = 1.0;
  if (d.y > 0.002) {
    let o = vec3f(0.0, RP + 40.0, 0.0);
    let t0 = raySph(o, d, RP + CB).y; let t1 = min(raySph(o, d, RP + CT).y, 90000.0);
    if (t1 > t0) {
      const NS = 96; let dt = (t1 - t0) / f32(NS);
      let jit = hash21(in.pos.xy);
      for (var i = 0; i < NS; i++) {
        if (Tc < 0.01) { break; }
        let t = t0 + (f32(i) + jit) * dt; let p = d * t; let h = altOf(p);
        let dn = cloudDens(p, h, true);
        if (dn > 0.0) {
          var odE = 0.0; var odN = 0.0; var odW = 0.0;
          var ls = 85.0; var pE = p; var pN = p; var pW = p;
          for (var k = 0; k < 4; k++) {
            pE += LE * ls; pN += LN * ls; pW += LW * ls;
            odE += cloudDens(pE, altOf(pE), false) * ls;
            odN += cloudDens(pN, altOf(pN), false) * ls;
            odW += cloudDens(pW, altOf(pW), false) * ls;
            ls *= 1.85;
          }
          let sig = dn * 0.02;
          let sh = vec3f(lightShade(odE, sig), lightShade(odN, sig), lightShade(odW, sig));
          let a = 1.0 - exp(-sig * dt);
          S += Tc * a * sh; Tc *= 1.0 - a;
        }
      }
    }
  }
  return vec4f(S, Tc);
}
