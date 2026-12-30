// Dynamic sky lookup combining atmospheric LUT, directional clouds, sun, moon, and stars. Requires tSky, tAtm, tNoise, sSky, sClamp, sLin, F.
fn skyUV(d: vec3f) -> vec2f {
  let el = asin(clamp(d.y, -1.0, 1.0)); let az = atan2(d.z, d.x);
  let t = pow(sat((el - SKY_EL0) / SKY_ELR), 1.0 / 1.5);
  return vec2f(az / (2.0 * PI), 1.0 - t);
}
fn skyBasisWeights(l: vec3f) -> vec3f {
  let up = sat(l.y);
  let w = vec3f(max(l.x, 0.0) * (1.0 - up * 0.65), up * 1.15 + 0.05, max(-l.x, 0.0) * (1.0 - up * 0.65));
  return w / max(w.x + w.y + w.z, 1e-4);
}
fn skyPhaseM(c: f32, g: f32) -> f32 {
  let g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5));
}
fn skyStars(d: vec3f, detail: f32) -> vec3f {
  if (d.y <= 0.0 || F.tod.w <= 0.005 || detail < 0.5) { return vec3f(0.0); }
  let hor = smoothstep(0.015, 0.28, d.y);
  // two crisp 3D grid star layers (no cube seam artifacts)
  var acc = vec3f(0.0);
  let p1 = d * 155.0; let id1 = floor(p1); let f1 = fract(p1); let h1v = hash33(id1);
  let off1 = h1v * 0.56 + 0.22; let d1 = length(f1 - off1);
  let m1 = smoothstep(0.76, 1.0, hash31(id1 + 19.3));
  let s1 = (1.0 - smoothstep(0.01, 0.075, d1)) * m1 * pow(max(h1v.x, 0.01), 3.0);
  let tint1 = mix(vec3f(1.0, 0.82, 0.66), vec3f(0.76, 0.88, 1.0), h1v.y);
  acc += tint1 * s1 * 1.65;
  let p2 = d * 320.0 + vec3f(11.3, 4.7, 29.1); let id2 = floor(p2); let f2 = fract(p2); let h2v = hash33(id2);
  let off2 = h2v * 0.56 + 0.22; let d2 = length(f2 - off2);
  let m2 = smoothstep(0.68, 1.0, hash31(id2 + 73.1));
  let s2 = (1.0 - smoothstep(0.015, 0.085, d2)) * m2 * pow(max(h2v.z, 0.01), 4.0);
  let tint2 = mix(vec3f(0.95, 0.88, 0.78), vec3f(0.72, 0.84, 1.0), h2v.x);
  acc += tint2 * s2 * 0.75;
  // faint tilted Milky Way glow
  let gal = 1.0 - smoothstep(0.08, 0.52, abs(dot(d, vec3f(-0.46, 0.72, 0.52))));
  let gn = textureSampleLevel(tNoise, sLin, vec2f(atan2(d.z, d.x) * 0.9, d.y * 1.8), 0.0).r;
  let mw = vec3f(0.0024, 0.0032, 0.0055) * gal * (0.4 + 0.9 * gn);
  return (acc + mw) * hor * F.tod.w;
}
fn skySample(d: vec3f, detail: f32) -> vec3f {
  let uv = skyUV(d);
  let s = textureSampleLevel(tSky, sSky, uv, 0.0);
  let Tc = s.a;
  let sun = F.sunDir.xyz;
  let sl = length(sun.xz); let dl = length(d.xz);
  let sunH = select(vec2f(-1.0, 0.0), sun.xz / max(sl, 1e-4), sl > 1e-4);
  let dH = select(vec2f(1.0, 0.0), d.xz / max(dl, 1e-4), dl > 1e-4);
  let uAtm = clamp(acos(clamp(dot(dH, sunH), -1.0, 1.0)) / PI, 0.5 / 256.0, 255.5 / 256.0);
  let vSky = clamp(uv.y, 0.002, 0.998);
  let skyInf = textureSampleLevel(tAtm, sClamp, vec2f(uAtm, vSky * 0.5), 0.0);
  let skyNear = textureSampleLevel(tAtm, sClamp, vec2f(uAtm, 0.5 + vSky * 0.5), 0.0);
  // Subtle night sky airglow + twilight persistence
  let zFade = smoothstep(-0.08, 0.65, d.y);
  let nightBase = mix(vec3f(0.0045, 0.0068, 0.0135), vec3f(0.0014, 0.0026, 0.0065), zFade) * F.tod.w;
  var c = skyInf.rgb + nightBase;
  // Crisp solar disc + corona
  let cs = dot(d, sun);
  let sunVis = smoothstep(-0.03, 0.04, sun.y);
  if (sunVis > 0.0) {
    let disc = smoothstep(0.99987, 0.99993, cs) * detail;
    c += F.sunCol.rgb * (disc * 420.0 + pow(sat(cs), 900.0) * 6.0 * detail + pow(sat(cs), 90.0) * 0.45) * skyInf.a * sunVis;
  }
  // Stars and lunar disc (behind clouds)
  c += skyStars(d, detail) * skyInf.a;
  let md = F.moonDir.xyz;
  let cm = dot(d, md);
  let moonVis = smoothstep(-0.02, 0.06, md.y) * sat(F.tod.w * 1.15 + 0.25 * (1.0 - F.tod.y));
  if (moonVis > 0.0 && F.moonCol.w > 0.0) {
    let halo = (pow(sat(cm), 360.0) * 0.35 + pow(sat(cm), 24.0) * 0.035) * moonVis * vec3f(0.18, 0.24, 0.38);
    if (cm > 0.9997 && detail > 0.5 && d.y > 0.0) {
      let disc = smoothstep(0.99985, 0.99990, cm);
      let mr = normalize(cross(vec3f(0.0, 1.0, 0.0), md));
      let mu = cross(md, mr);
      let muv = vec2f(dot(d, mr), dot(d, mu)) * 45.0 + 0.5;
      let tex = textureSampleLevel(tNoise, sLin, muv, 0.0).r;
      let dark = smoothstep(-0.014, 0.012, dot(d - md, normalize(vec3f(sun.x, 0.35, sun.z) - md)));
      let face = vec3f(0.92, 0.96, 1.05) * (0.68 + 0.48 * tex) * mix(0.28, 1.0, dark) * 3.8 * moonVis;
      c = mix(c, face, disc);
    }
    c += halo;
  }
  // High cirrus wisps + cumulus composite
  if (d.y > 0.004) {
    let tci = 9500.0 / max(d.y, 0.04); let pc = d * tci;
    let ci1 = textureSampleLevel(tNoise, sLin, vec2f(pc.x * 0.92 + pc.z * 0.39, (-pc.x * 0.39 + pc.z * 0.92) * 2.1) / 70000.0, 0.0).r;
    let ci2 = textureSampleLevel(tNoise, sLin, pc.xz / 210000.0 + 0.5, 0.0).g;
    let ci = smoothstep(0.56, 0.9, ci1 * 0.7 + ci2 * 0.55) * 0.22 * smoothstep(0.0, 0.14, d.y);
    let cph = skyPhaseM(cs, 0.6) * 2.0 + 0.12;
    let cCol = F.sunCol.rgb * cph * smoothstep(-0.12, 0.04, sun.y) + vec3f(0.012, 0.018, 0.032) * F.moonCol.w + vec3f(0.006, 0.004, 0.004) * F.tod.z;
    c = mix(c, skyNear.rgb + skyNear.a * cCol, ci * 0.75);
    if (Tc < 0.999) {
      let csCloud = normalize(vec3f(sun.x, sun.y + 0.045, sun.z));
      let ph = mix(skyPhaseM(cs, 0.82), skyPhaseM(cs, -0.25), 0.3);
      let sSh = dot(s.rgb, skyBasisWeights(csCloud));
      let hiVis = smoothstep(-0.11, 0.06, sun.y);
      let cSunCol = mix(F.sunCol.rgb, vec3f(18.0, 6.5, 2.2), smoothstep(-0.08, 0.04, -sun.y) * 0.65) * hiVis;
      let lSun = cSunCol * sSh * ph * 2.15;
      let skyAmb = mix(vec3f(0.01, 0.014, 0.025), max(F.sh[0].rgb + F.sh[1].rgb * 0.4, vec3f(0.015)), F.tod.y) * (1.0 - Tc) * 0.42;
      let mSh = dot(s.rgb, skyBasisWeights(md));
      let lMoon = F.moonCol.rgb * mSh * (skyPhaseM(cm, 0.55) * 1.4 + 0.25) * 2.6;
      // Warm sodium glow reflected under cloud bellies over city/suburbs at night
      let cityGlow = (1.0 - Tc) * (1.0 - sat(s.g * 1.15)) * vec3f(0.016, 0.0075, 0.0025) * F.tod.z * (1.0 - smoothstep(0.05, 0.55, d.y));
      c = c * Tc + skyNear.rgb * (1.0 - Tc) + skyNear.a * (lSun + skyAmb + lMoon + cityGlow);
    }
  }
  return max(c, vec3f(0.0));
}
fn skyColor(d: vec3f) -> vec3f { return skySample(d, 1.0); }
fn skyEnvColor(d: vec3f) -> vec3f { return skySample(d, 0.0); }
