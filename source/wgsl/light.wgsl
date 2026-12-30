// Passe de iluminação diferida: sol + lua + faróis do jogador + sombras + ambiente (SH + cubemap) + SSR + céu + névoa.
#include fsq
#include util
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var gA: texture_2d<f32>;
@group(0) @binding(2) var gB: texture_2d<f32>;
@group(0) @binding(3) var gC: texture_2d<f32>;
@group(0) @binding(4) var gD: texture_depth_2d;
@group(0) @binding(5) var tShadow: texture_depth_2d_array;
@group(0) @binding(6) var tShadowS: texture_depth_2d;
@group(0) @binding(7) var sCmp: sampler_comparison;
@group(0) @binding(8) var tHalf: texture_2d<f32>;
@group(0) @binding(9) var tEnv: texture_cube<f32>;
@group(0) @binding(10) var tSky: texture_2d<f32>;
@group(0) @binding(11) var sClamp: sampler;
@group(0) @binding(12) var sSky: sampler;
@group(0) @binding(13) var tHist: texture_2d<f32>;
@group(0) @binding(14) var tAtm: texture_2d<f32>;
@group(0) @binding(15) var tNoise: texture_2d<f32>;
@group(0) @binding(16) var sLin: sampler;
#include brdf
#include shadow
#include fog
#include skyfn

fn worldAt(uv: vec2f, d: f32) -> vec3f { let p = F.invViewProjJ * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, d, 1.0); return p.xyz / p.w; }
fn carAO(wp: vec3f, n: vec3f) -> f32 {
  let axle = F.car.w;
  let lp = (F.carInv * vec4f(wp, 1.0)).xyz;
  let ln = (F.carInv * vec4f(n, 0.0)).xyz;
  if (ln.y < 0.3 || lp.y > 0.2 || lp.y < -0.6 || abs(lp.x) > 4.8 || abs(lp.z) > 3.8) { return 1.0; }
  let q = vec2f(abs(lp.x - 0.05) - (axle + 0.80), abs(lp.z) - 0.88);
  let dOut = length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0);
  let h = max(0.18 - lp.y, 0.03);
  let occ = sat(1.0 - (dOut + 0.03) / (h * 3.0 + 0.3));
  let dw = length(vec2f((abs(lp.x) - axle) * 0.8, abs(lp.z) - 0.80));
  let wo = sat(1.0 - dw / 0.56);
  return 1.0 - max(occ * occ * 0.94, wo * wo * 0.92) * sat(1.5 - h * 1.2);
}
fn directBRDF(Lcol: vec3f, L: vec3f, N: vec3f, V: vec3f, diffC: vec3f, f0: vec3f, rough: f32, metal: f32, coat: f32, ao: f32) -> vec3f {
  let nl = sat(dot(N, L));
  if (nl <= 0.0) { return vec3f(0.0); }
  let nv = max(dot(N, V), 1e-3);
  let H = normalize(L + V);
  let nh = sat(dot(N, H)); let vh = sat(dot(V, H));
  let al = rough * rough;
  var spec = fSchlick(f0, vh) * (dGGX(nh, al) * vSmith(nv, nl, al));
  spec *= mix(1.0, 0.3 * ao, smoothstep(0.78, 0.92, rough) * (1.0 - metal));
  var out = vec3f(0.0);
  var coatAtt = 1.0;
  if (coat > 0.0) {
    let fc = fSchlick1(0.045, vh) * coat; coatAtt = 1.0 - fc;
    let ac = 0.0028;
    out += Lcol * nl * fc * min(dGGX(nh, ac) * vSmith(nv, nl, ac), 90.0);
  }
  out += Lcol * nl * (diffC / PI + spec) * coatAtt;
  return out;
}
// Dual player car dipped headlights + tail/brake/reverse pools
fn playerCarLights(wp: vec3f, N: vec3f, V: vec3f, diffC: vec3f, f0: vec3f, rough: f32, metal: f32, coat: f32, ao: f32) -> vec3f {
  let headOn = F.wb.w; let brk = F.car.x; let rev = F.sunDir.w;
  if (headOn < 0.01 && brk < 0.05 && rev < 0.05) { return vec3f(0.0); }
  let lp = (F.carInv * vec4f(wp, 1.0)).xyz;
  if (lp.x > 138.0 || lp.x < -22.0 || lp.y < -7.0 || lp.y > 14.0 || abs(lp.z) > 65.0) { return vec3f(0.0); }
  var acc = vec3f(0.0);
  if (headOn > 0.01 && lp.x > 1.5 && abs(lp.z) < lp.x * 0.72 + 4.5) {
    for (var i = 0; i < 2; i++) {
      let sg = select(-1.0, 1.0, i == 1);
      let el = vec3f(1.92, 0.64, sg * 0.66);
      let dl = lp - el; let r = length(dl);
      if (r > 0.12 && r < 135.0) {
        let u = dl / r;
        let aim = normalize(vec3f(1.0, -0.052, sg * 0.018));
        let dc = dot(u, aim);
        if (dc > 0.62) {
          let stepUp = select(0.0, max(u.z, 0.0) * 0.09, u.z > 0.0);
          let cut = (1.0 - smoothstep(-0.025, 0.032, u.y - stepUp)) + 0.06 * (1.0 - smoothstep(0.032, 0.14, u.y));
          let cone = pow(sat(dc), 24.0) * 1.15 + pow(sat(dc), 5.0) * 0.32;
          let att = (1.0 / (1.0 + 0.016 * r + 0.0045 * r * r)) * (1.0 - smoothstep(78.0, 132.0, r)) * smoothstep(0.15, 0.65, r);
          let Lw = normalize((F.carMat * vec4f(-u, 0.0)).xyz);
          let lCol = vec3f(1.0, 0.96, 0.90) * (headOn * 96.0 * cut * cone * att);
          acc += directBRDF(lCol, Lw, N, V, diffC, f0, rough, metal, coat, ao);
        }
      }
    }
  }
  if (lp.x < -1.8 && lp.x > -20.0 && abs(lp.z) < 7.5 && (headOn > 0.05 || brk > 0.05 || rev > 0.05)) {
    for (var i = 0; i < 2; i++) {
      let sg = select(-1.0, 1.0, i == 1);
      let el = vec3f(-2.05, 0.66, sg * 0.66);
      let dl = lp - el; let r = length(dl);
      if (r > 0.1 && r < 18.0) {
        let u = dl / r;
        let cb = sat(-u.x * 0.98 - u.y * 0.18);
        let att = (1.0 / (1.0 + 0.28 * r * r)) * (1.0 - smoothstep(5.5, 17.0, r)) * pow(cb, 2.5);
        let Lw = normalize((F.carMat * vec4f(-u, 0.0)).xyz);
        let tI = 0.28 * headOn + 1.15 * brk;
        let lCol = vec3f(1.0, 0.055, 0.025) * (tI * 6.5 * att) + vec3f(0.92, 0.95, 1.0) * (rev * 11.0 * att);
        acc += directBRDF(lCol, Lw, N, V, diffC, f0, rough, metal, coat, ao);
      }
    }
  }
  return acc;
}
fn halfSample(uv: vec2f, z: f32) -> vec2f {
  let hs = F.screen.xy * 0.5; let p = uv * hs - 0.5; let b = floor(p); let f = p - b;
  var acc = vec2f(0.0); var wsum = 0.0;
  for (var i = 0; i < 4; i++) {
    let o = vec2f(f32(i & 1), f32(i >> 1));
    let t = textureLoad(tHalf, clamp(vec2i(b + o), vec2i(0), vec2i(hs) - 1), 0);
    let wb = mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y);
    let w = wb / (1e-3 + abs(t.b - z) / (0.02 * z + 0.02)) + 1e-5;
    acc += t.rg * w; wsum += w;
  }
  return acc / wsum;
}
#ifdef SSR
fn ssr(wp: vec3f, R: vec3f, px: vec2f, dist: f32) -> vec4f {
  let noise = ign(px, F.misc.y + 3.0);
  var stepLen = 0.03 + dist * 0.008; var t = stepLen * (0.4 + noise); var tPrev = 0.0;
  var hit = false; var hp = wp;
  for (var i = 0; i < 48; i++) {
    let p = wp + R * t; let c = F.viewProjJ * vec4f(p, 1.0);
    if (c.w <= 0.01) { break; }
    let uv = c.xy / c.w * vec2f(0.5, -0.5) + 0.5;
    if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) { break; }
    let zs = F.camFwd.w / max(textureLoad(gD, vec2i(uv * F.screen.xy), 0), 1e-6);
    if (c.w > zs + 0.03) {
      if (c.w < zs + 0.6 + stepLen * 2.5) {
        var a = tPrev; var b = t;
        for (var k = 0; k < 5; k++) {
          let m = (a + b) * 0.5; let q = wp + R * m; let cq = F.viewProjJ * vec4f(q, 1.0); let uq = cq.xy / cq.w * vec2f(0.5, -0.5) + 0.5;
          let zq = F.camFwd.w / max(textureLoad(gD, vec2i(uq * F.screen.xy), 0), 1e-6);
          if (cq.w > zq + 0.03) { b = m; } else { a = m; }
        }
        hp = wp + R * b; hit = true;
      }
      break;
    }
    tPrev = t; stepLen *= 1.1; t += stepLen;
  }
  if (!hit) { return vec4f(0.0); }
  let pc = F.prevViewProj * vec4f(hp, 1.0); let huv = pc.xy / pc.w * vec2f(0.5, -0.5) + 0.5;
  let e = min(min(huv.x, huv.y), min(1.0 - huv.x, 1.0 - huv.y));
  let fade = smoothstep(0.0, 0.06, e);
  let c = textureSampleLevel(tHist, sClamp, huv, 0.0).rgb;
  return vec4f(min(c, vec3f(40.0)), fade);
}
#endif
struct LOut { @location(0) col: vec4f }
@fragment fn fs(in: FsV) -> LOut {
  let px = vec2i(in.pos.xy);
  let d = textureLoad(gD, px, 0);
  let wpFar = worldAt(in.uv, max(d, 1e-6));
  let V = normalize(F.camPos.xyz - wpFar);
  var o: LOut;
  if (d <= 0.0) {
    var c = skyColor(-V);
    let hs = textureSampleLevel(tHalf, sClamp, in.uv, 0.0);
    let Tn = exp(-fogOD(F.camPos.xyz, -V, VOL_DIST));
    c = c * mix(1.0, Tn, 0.0) - fogSunCol(-V) * (1.0 - Tn) * (1.0 - hs.g) * 0.85;
    o.col = vec4f(max(c, vec3f(0.0)), 1.0); return o;
  }
  let a = textureLoad(gA, px, 0); let b = textureLoad(gB, px, 0); let m = textureLoad(gC, px, 0);
  let wp = wpFar; let N = octDec(b.xy);
  let albedo = a.rgb; let rough = max(b.z, 0.035); let metal = b.w; let coat = m.x; let sss = m.y; let wet = m.w;
  let isMoon = F.sunDir.y < -0.015;
  let shL = select(F.sunDir.xyz, F.moonDir.xyz, isMoon);
  let shNl = dot(N, shL);
  let dist = distance(F.camPos.xyz, wp);
  var sh = 1.0;
  if (shNl > -0.3 || sss > 0.0) { sh = sunShadowK(wp, N * select(1.0, 0.25, sss > 0.0), in.pos.xy, shNl, select(1.0, 0.0, coat > 0.5)); }
  let cao = carAO(wp, N);
  let f0 = mix(vec3f(0.04), albedo, metal); let diffC = albedo * (1.0 - metal);
  let nv = max(dot(N, V), 1e-3);
  var col = vec3f(0.0);
  // Direct Sun
  if (lum(F.sunCol.rgb) > 1e-4) {
    let L = F.sunDir.xyz;
    let sun = F.sunCol.rgb * select(sh, 1.0, isMoon) * mix(1.0, cao, 0.7);
    col += directBRDF(sun, L, N, V, diffC, f0, rough, metal, coat, a.a);
    if (sss > 0.0) {
      let nl = dot(N, L);
      let back = sat(dot(-N, L)) * 0.6 + sat(dot(V, -L)) * sat(-nl + 0.3) * 0.5;
      col += sun * diffC * sss * (back * 0.75 + sat(nl * 0.5 + 0.5) * 0.12) / PI * 2.0;
    }
  }
  // Direct Moon (night / late twilight)
  if (F.moonCol.w > 0.01) {
    let msh = mix(1.0, select(1.0, sh, isMoon), F.moonCol.w);
    let moon = F.moonCol.rgb * msh * mix(1.0, cao, 0.7);
    col += directBRDF(moon, F.moonDir.xyz, N, V, diffC, f0, rough, metal, coat, a.a);
    if (sss > 0.0) {
      let nl = dot(N, F.moonDir.xyz);
      col += moon * diffC * sss * sat(nl * 0.5 + 0.5) * 0.16 / PI * 2.0;
    }
  }
  // Player headlights & rear lamps
  if (dist < 145.0) {
    col += playerCarLights(wp, N, V, diffC, f0, rough, metal, coat, a.a);
  }
  // Environment diffuse (SH) + specular cubemap + SSR
  var hv = halfSample(in.uv, dist * dot(-V, F.camFwd.xyz)); hv.g = mix(1.0, hv.g, 0.7);
  let aoS = hv.r;
  let ao = min(a.a, aoS) * cao;
  let irrTint = pow(max(vec3f(1.0) / max(F.wb.rgb, vec3f(0.2)), vec3f(0.2)), vec3f(0.84));
  var irr = shIrr(N); irr = mix(vec3f(lum(irr)), irr, mix(0.42, 0.15, F.tod.y)) * mix(1.4, 1.75, F.tod.y) * irrTint;
  let coatAttEnv = 1.0 - fSchlick1(0.045, nv) * coat;
  col += diffC * irr * ao * coatAttEnv;
  let R = reflect(-V, N);
  let specOcc = sat(pow(nv + ao, exp2(-16.0 * rough - 1.0)) - 1.0 + ao);
  var env = textureSampleLevel(tEnv, sClamp, R, envMip(rough)).rgb;
  env = mix(env, vec3f(lum(env)), sat(rough * 1.2 - 0.25) * 0.7);
  var envC = textureSampleLevel(tEnv, sClamp, R, 0.9).rgb;
#ifdef SSR
  if (wet > 0.03 && dist < 160.0) {
    let r = ssr(wp, R, in.pos.xy, dist);
    env = mix(env, r.rgb, r.a * sat(wet * 1.15)); envC = env;
  }
#endif
  col += env * envBRDF(f0, rough, nv) * specOcc * coatAttEnv * mix(1.0, cao, 0.7);
  if (coat > 0.0) { envC = mix(vec3f(lum(envC)), envC, 0.6); col += envC * min(fSchlick1(0.08, nv), 0.26) * coat * mix(specOcc, 1.0, 0.5) * 1.4; }
  // Self-emission
  col += albedo * (m.z * m.z) * 16.0;
  // Aerial perspective fog
  let dir = -V; let od = fogOD(F.camPos.xyz, dir, dist); let T = exp(-od);
  let nearD = min(dist, VOL_DIST); let Tn = exp(-fogOD(F.camPos.xyz, dir, nearD));
  let sunIn = fogSunCol(dir) * max(0.0, (1.0 - T) - (1.0 - Tn) * (1.0 - hv.g));
  col = col * T + fogAmbCol(dir) * (1.0 - T) + sunIn;
  o.col = vec4f(col, 1.0);
  return o;
}
