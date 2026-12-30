// city surfaces. ids: 1 facade with windows | 2 shop front | 3 curtain wall | 4 ground (a = variant) | 5 stone and trim | 6 paint and metal
//   7 sign from the atlas | 8 signal lamp | 9 glow | 10 awning | 11 plain wall | 12 hedge | 13 water | 14 ribbed shutter | 15 clear glass panel | 16 pitched roof (a = 0 shingle, 1 clay tile, 2 metal)
#include mesh_vert
#include palette
@group(3) @binding(0) var tAtlas: texture_2d<f32>;
const GLOW = 0.44;                                          // brightness of lit rooms against the street
fn camAt() -> vec3f {
#ifdef PASS_CUBE
  return P.camPos.xyz;
#else
  return F.camPos.xyz;
#endif
}
fn h1(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn ln(x: f32, half: f32, aa: f32) -> f32 { return 1.0 - smoothstep(half - aa * 0.5, half + aa * 0.5 + 1e-4, abs(x)); }
// one seed per mesh: rounding undoes the interpolation jitter that would reshuffle hashes per pixel
fn seedOf(a: f32) -> f32 { return floor(a * 255.0 + 0.5) / 255.0; }
// soot and splash near the pavement, open sky higher up: x = tint, y = occlusion
// bit 6 of the variant byte keeps suburb houses clean
fn streetGrime(y: f32, n: f32, mat: u32) -> vec2f { if ((mat & 0x4000u) != 0u) { return vec2f(1.0, 0.94); } let h = max(y - 10.15, 0.0);
  return vec2f(1.0 - 0.42 * exp(-h * 1.6) * (0.6 + 0.8 * n), mix(0.62, 1.0, smoothstep(0.0, 1.3, h)) * mix(0.8, 1.0, smoothstep(0.0, 14.0, h))); }
fn boxd(p: vec2f, c: vec2f, h: vec2f) -> f32 { let q = abs(p - c) - h; return max(q.x, q.y); }
// self-lit colour: c is what the room should look like, whatever the sun does outside
fn glow(s: ptr<function, Surface>, c: vec3f, k: f32) {
  let m = max(max(c.r, max(c.g, c.b)), 0.004); let a = c / m * 0.24;
  (*s).albedo = a; (*s).emissive = sat(m * k * GLOW / (0.24 * 16.0));
}
// ---- walls: 0 brick | 1 stucco | 2 ashlar stone | 3 concrete panels | 4 painted brick | 5 lap siding | 6 board and batten | 7 profiled metal ----
struct Wall { alb: vec3f, rough: f32, g: vec2f, ao: f32 }
fn wallTex(kind: u32, m: vec2f, col: vec3f, seed: f32, fw: f32, near: f32) -> Wall {
  var w: Wall; w.g = vec2f(0.0); w.ao = 1.0; w.rough = 0.88;
  let n1 = textureSample(tNoise, sLin, m * 0.11 + seed * 7.0); let n2 = textureSample(tNoise, sLin, m * 1.3 + seed * 3.0);
  var c = col * (0.86 + 0.28 * n1.r);
  if (kind == 0u || kind == 4u) {
    let row = floor(m.y / 0.075); let off = fract(row * 0.5); let q = vec2f(m.x / 0.225 + off, m.y / 0.075); let id = floor(q); let f = fract(q);
    let t = h1(id + seed * 91.0); let k = 1.0 - smoothstep(0.012, 0.05, fw);
    let jx = min(f.x, 1.0 - f.x) * 0.225; let jy = min(f.y, 1.0 - f.y) * 0.075; let j = (1.0 - smoothstep(0.004, 0.008 + fw, min(jx, jy))) * k;
    let amp = select(1.0, 0.25, kind == 4u);
    c *= 1.0 + (t - 0.5) * 0.62 * amp * (0.35 + 0.65 * k); c = mix(c, c * vec3f(0.55, 0.5, 0.55), step(0.93, t) * k * amp);
    c = mix(c, select(vec3f(0.34, 0.32, 0.29), col * 0.72, kind == 4u) * (0.7 + 0.5 * n2.r), j * 0.75);
    w.g = vec2f(select(-1.0, 1.0, f.x > 0.5) * step(jx, 0.012), select(-1.0, 1.0, f.y > 0.5) * step(jy, 0.012)) * 0.35 * k * near; w.ao = 1.0 - 0.35 * j;
  } else if (kind == 2u) {
    let row = floor(m.y / 0.42); let q = vec2f(m.x / 0.84 + fract(row * 0.5), m.y / 0.42); let id = floor(q); let f = fract(q);
    let j = (1.0 - smoothstep(0.007, 0.014 + fw, min(min(f.x, 1.0 - f.x) * 0.84, min(f.y, 1.0 - f.y) * 0.42))) * (1.0 - smoothstep(0.05, 0.2, fw));
    c *= 0.9 + 0.2 * h1(id + seed * 37.0); c = mix(c, c * 0.45, j * 0.7); w.ao = 1.0 - 0.3 * j; w.rough = 0.8;
  } else if (kind == 3u) {
    let q = m / vec2f(2.4, 1.65); let id = floor(q); let f = fract(q);
    let j = (1.0 - smoothstep(0.008, 0.016 + fw, min(min(f.x, 1.0 - f.x) * 2.4, min(f.y, 1.0 - f.y) * 1.65))) * (1.0 - smoothstep(0.08, 0.3, fw));
    let hole = 1.0 - smoothstep(0.022, 0.03 + fw, length((abs(f - 0.5) - vec2f(0.33, 0.3)) * vec2f(2.4, 1.65)));
    c *= 0.88 + 0.22 * h1(id + seed * 53.0); c = mix(c, c * 0.55, max(j, hole * near) * 0.7); w.ao = 1.0 - 0.2 * j;
  } else if (kind == 5u) {
    let f = fract(m.y / 0.16); let k = 1.0 - smoothstep(0.03, 0.14, fw); c *= 0.95 + 0.1 * h1(vec2f(floor(m.y / 0.16), floor(m.x / 3.6 + h1(vec2f(floor(m.y / 0.16), 2.0)))));
    c *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.16, 1.0 - f)) * k; w.g = vec2f(0.0, -0.22) * k * step(f, 0.86) + vec2f(0.0, 0.5) * k * step(0.93, f); w.rough = 0.7; w.ao = 1.0 - 0.2 * step(0.9, f) * k;
  } else if (kind == 6u) {
    let f = abs(fract(m.x / 0.4) - 0.5) * 0.4; let k = 1.0 - smoothstep(0.05, 0.16, fw); let b = 1.0 - smoothstep(0.022, 0.028 + fw, f);
    c *= 0.95 + 0.1 * h1(vec2f(floor(m.x / 0.4 + 0.5), 4.0)); c *= 1.0 - 0.3 * k * (1.0 - smoothstep(0.0, 0.012 + fw, abs(f - 0.03))); c *= 1.0 + 0.06 * b; w.rough = 0.75;
  } else if (kind == 7u) {
    let k = 1.0 - smoothstep(0.06, 0.2, fw); let a = m.x * 6.2832 / 0.3; c *= 1.0 + 0.16 * sin(a) * k; c *= 1.0 - 0.35 * (1.0 - smoothstep(0.02, 0.03 + fw, abs(fract(m.y / 3.0) * 3.0 - 0.02))) * k; w.g = vec2f(cos(a) * 0.45 * k, 0.0); w.rough = 0.5;
  } else { c *= 0.94 + 0.12 * n2.r; w.g = (n2.rg - 0.5) * 0.12 * near; }
  // rain streaks and soot, heavier near the ground
  let st = textureSample(tNoise, sLin, vec2f(m.x * 0.8 + seed * 11.0, m.y * 0.05)).g;
  c *= 0.8 + 0.3 * st; c = mix(c, c * 0.62, smoothstep(0.6, 0.85, n1.b * 0.6 + n2.g * 0.45) * 0.5);
  w.alb = c * (0.95 + 0.1 * n2.b); return w;
}
// ---- rooms behind glass ----
struct Hit { p: vec3f, t: f32, face: u32 }                  // face: 0 back, 1 side, 2 floor, 3 ceiling
fn roomHit(o: vec3f, r: vec3f, dim: vec3f) -> Hit {
  let tx = select(-o.x, dim.x - o.x, r.x > 0.0) / select(r.x, 1e-4, abs(r.x) < 1e-4); let ty = select(-o.y, dim.y - o.y, r.y > 0.0) / select(r.y, 1e-4, abs(r.y) < 1e-4); let tz = (dim.z - o.z) / max(r.z, 1e-3);
  var h: Hit; h.t = min(max(tx, 0.0), min(max(ty, 0.0), tz)); h.p = o + r * h.t;
  h.face = select(select(select(3u, 2u, r.y < 0.0), 1u, tx < ty), 0u, tz <= min(tx, ty)); return h;
}
// muted shop colours: cream, oxblood, bottle green, navy, mustard, kraft, slate, brick
fn ware(t: f32) -> vec3f {
  let c = array<vec3f, 8>(vec3f(0.62, 0.56, 0.44), vec3f(0.26, 0.06, 0.05), vec3f(0.07, 0.16, 0.1), vec3f(0.06, 0.1, 0.2), vec3f(0.48, 0.3, 0.07), vec3f(0.36, 0.25, 0.15), vec3f(0.2, 0.22, 0.24), vec3f(0.4, 0.15, 0.09))[u32(t * 7.99)];
  return mix(vec3f(lum(c)), c, 0.66);
}
// shelf wall. pal: 0 jars and boxes | 1 book spines | 2 white clinical packs | 3 clothes on a rail
fn goods(q: vec2f, row: f32, wid: f32, pal: u32, seed: f32, fw: f32) -> vec3f {
  let r = floor(q.y / row); let f = fract(q.y / row) * row; let sx = q.x / wid + h1(vec2f(r, seed)) * 7.0; let id = floor(sx); let fx = fract(sx);
  let grp = h1(vec2f(floor(id / select(5.0, 3.0, pal == 1u)) + 3.0, r + seed * 17.0)); let t = h1(vec2f(id, r + seed * 17.0)); let t2 = h1(vec2f(id + 31.0, r));   // same product in small runs
  var c = ware(fract(grp + 0.25 * t * step(0.6, t2))) * (0.75 + 0.5 * t2); var hgt = row * (0.55 + 0.3 * h1(vec2f(floor(id / 5.0), r + 9.0)));
  if (pal == 1u) { c = ware(t) * (0.6 + 0.6 * t2); hgt = row * (0.6 + 0.26 * t2); c = mix(c, vec3f(0.5, 0.42, 0.24), step(0.4, fract(f / row * 3.0)) * step(fract(f / row * 3.0), 0.5) * 0.6); }
  if (pal == 2u) { c = mix(vec3f(0.62, 0.63, 0.62), ware(grp), 0.25 + 0.5 * step(0.5, fract(f / hgt * 1.5))); }
  if (pal == 3u) { c = mix(ware(grp), vec3f(0.08, 0.085, 0.1), 0.45 * t2) * (0.45 + 0.7 * fx); hgt = row * (0.7 + 0.2 * t); }
  let edge = smoothstep(0.0, 0.16, min(fx, 1.0 - fx)); let on = step(f, hgt) * step(0.08, t2) * step(0.02, f);
  var o = mix(vec3f(0.07, 0.055, 0.042) * (0.6 + 0.6 * f / row), c * (0.5 + 0.5 * edge) * (0.65 + 0.45 * f / row), on);
  o = mix(o, vec3f(0.3, 0.24, 0.17), step(row - 0.028, f));
  return mix(o, select(vec3f(0.2, 0.15, 0.11), vec3f(0.42, 0.42, 0.4), pal == 2u), smoothstep(wid * 0.4, wid * 1.8, fw));
}
fn person(q: vec2f, seed: f32) -> f32 {                     // standing figure, feet at y = 0
  let head = length((q - vec2f(0.0, 1.62)) * vec2f(1.15, 1.0)) - 0.11; let sh = 1.0 - smoothstep(1.38, 1.5, q.y);
  let body = max(abs(q.x) - mix(0.07, 0.21 + 0.03 * seed, sh) * mix(0.72, 1.0, smoothstep(0.7, 1.3, q.y)), max(q.y - 1.5, -q.y));
  return min(head, body);
}
// type: 0 cafe | 1 books | 2 grocery | 3 fashion | 4 pharmacy | 5 salon | 6 gym | 7 office | 8 records | 9 flowers
fn shopRoom(o: vec3f, r: vec3f, W: f32, typ: u32, seed: f32, fw: f32) -> vec3f {
  let H = 3.25; let D = 7.0 + 3.0 * seed; let shelf = typ == 1u || typ == 2u || typ == 4u || typ == 8u; let h = roomHit(o, r, vec3f(W, H, D)); let p = h.p;
  let warm = typ == 0u || typ == 1u || typ == 9u || typ == 5u; let lamp = select(vec3f(0.98, 1.0, 0.98), vec3f(1.12, 0.94, 0.74), warm);
  var wall = select(vec3f(0.5, 0.49, 0.46), vec3f(0.36, 0.31, 0.25), warm); let deep = ware(fract(seed * 5.7)) * 0.9 + 0.03;
  if (typ == 7u) { wall = vec3f(0.42, 0.45, 0.48); } if (typ == 9u) { wall = vec3f(0.3, 0.38, 0.27); }
  wall = mix(wall, deep, step(0.45, fract(seed * 3.9)) * 0.75);
  let pal = select(select(0u, 1u, typ == 1u || typ == 8u), select(3u, 2u, typ == 4u), typ == 4u || typ == 3u); let row = select(0.36, 0.46, typ == 2u); let wid = select(0.17, 0.055, typ == 1u);
  var c = wall; let fwd = fw * (1.0 + h.t * 0.15);
  if (h.face == 0u) {
    c = wall * 0.9; if (shelf && p.y < 2.35) { c = goods(p.xy, row, wid, pal, seed, fwd); }
    if (typ == 0u) { let sp = boxd(p.xy, vec2f(W * 0.5, 1.75), vec2f(W * 0.32, 0.5));
      if (sp < 0.0) { c = goods(p.xy, 0.33, 0.1, 1u, seed, fwd) * 1.2; } let menu = boxd(p.xy, vec2f(W * 0.5, 2.62), vec2f(W * 0.3, 0.26));
      if (menu < 0.0) { c = vec3f(0.05) + 0.5 * step(0.62, h1(floor(p.xy * vec2f(9.0, 14.0)))) * step(0.4, fract(p.y * 14.0)); } }
    if (typ == 7u) { let lg = abs(length(p.xy - vec2f(W * 0.5, 1.9)) - 0.38); c = mix(c, vec3f(0.95, 0.85, 0.6), 1.0 - smoothstep(0.05, 0.08, lg)); }
    if (typ == 9u) { c = mix(vec3f(0.08, 0.2, 0.06), vec3f(0.7, 0.25, 0.3), step(0.7, h1(floor(p.xy * 9.0)))) * (0.5 + 0.6 * h1(floor(p.xy * 9.0) + 5.0)); }
  } else if (h.face == 1u) {
    c = wall * 0.7;
    if (!shelf && typ != 3u) { let fr = abs(vec2f(fract(p.z / 1.4) - 0.5, (p.y - 1.75) / 1.4)) * 1.4; if (max(fr.x, fr.y) < 0.36) { c = select(ware(h1(vec2f(floor(p.z / 1.4), seed))), vec3f(0.04), max(fr.x, fr.y) > 0.31); } } if ((shelf || typ == 3u) && p.y < 2.2) { c = goods(p.zy, select(row, 1.05, typ == 3u), select(wid, 0.07, typ == 3u), pal, seed + 2.0, fwd) * 0.85; }
    if (typ == 5u || typ == 6u) { let mz = abs(fract(p.z / 1.5) - 0.5) * 1.5; if (mz < 0.45 && p.y > 0.9 && p.y < 2.1) { c = vec3f(0.34, 0.38, 0.4); } }
  } else if (h.face == 2u) {
    let tl = floor(p.xz / vec2f(0.6, 0.6)); let wood = vec3f(0.3, 0.19, 0.11) * (0.75 + 0.5 * h1(vec2f(floor(p.x / 0.14), floor(p.z / 1.4 + h1(vec2f(floor(p.x / 0.14), 1.0))))));
    c = select(vec3f(0.36, 0.35, 0.33) * (0.88 + 0.2 * h1(tl)), wood, warm);
  } else {
    let q = vec2f(fract(p.x / 1.9) - 0.5, fract(p.z / 2.2) - 0.5); c = vec3f(0.42, 0.41, 0.39); if (abs(q.x) < 0.31 && abs(q.y) < 0.09) { c = vec3f(3.2) * lamp; }
  }
  // wood panelling on the lower wall, corners sink into shade, light fades with depth
  if (h.face < 2u && warm && !shelf && p.y < 1.05) { c = vec3f(0.15, 0.1, 0.066) * (0.75 + 0.35 * step(0.08, fract(select(p.x, p.z, h.face == 1u) / 0.55))); }
  let ed = min(min(p.y, H - p.y), select(min(p.x, W - p.x), D - p.z, h.face == 1u));
  var lit = (1.2 - 0.85 * p.z / D) * (0.55 + 0.45 * smoothstep(0.0, 0.8, ed)) * (0.8 + 0.35 * exp(-sq(fract(p.x / 1.9) - 0.5) * 9.0)); if (h.face == 3u) { lit = 1.0 - 0.4 * p.z / D; }
  c *= lit;
#ifndef PASS_CUBE
  // standing layers from back to front: aisles or counter, tables, people, the window display
  for (var i = 4; i >= 0; i--) {
    let z = select(select(D * (0.18 + 0.17 * f32(i)), D - 1.4, i == 4), 0.55, i == 0); let t = (z - o.z) / max(r.z, 1e-3); if (t < 0.0 || t > h.t) { continue; }
    let q = o.xy + r.xy * t; if (q.y < 0.0 || q.y > H || q.x < 0.0 || q.x > W) { continue; } let sd = seed * 13.0 + f32(i) * 3.7; let dim = 1.15 - 0.7 * z / D;
    if (i == 4) {
      if (typ != 3u && typ != 6u && q.y < 1.08 && q.x > W * 0.2 && q.x < W * 0.85) { c = mix(deep * (0.8 + 0.3 * step(0.06, fract(q.x / 0.7))), vec3f(0.42, 0.36, 0.28), step(1.0, q.y)) * dim; }
      let px = q.x - W * (0.3 + 0.4 * h1(vec2f(sd, 1.0))); if (q.y > 1.08 && person(vec2f(px, q.y), 0.3) < 0.0) { c = mix(vec3f(0.08, 0.09, 0.12), vec3f(0.55, 0.38, 0.28), step(1.5, q.y)) * dim; }
      continue;
    }
    if (i > 0) {
      if (shelf) { let bay = fract(q.x / 2.6 + h1(vec2f(sd, 2.0))); if (i < 3 && q.y < 1.45 && bay > 0.12 && bay < 0.66) { c = goods(q, 0.36, wid, pal, sd, fwd) * dim; } }
      if (typ == 0u || typ == 5u) {
        let cx = (fract(q.x / 1.9 + h1(vec2f(sd, 4.0))) - 0.5) * 1.9; let top = boxd(vec2f(cx, q.y), vec2f(0.0, 0.74), vec2f(0.38, 0.025)); let leg = boxd(vec2f(cx, q.y), vec2f(0.0, 0.36), vec2f(0.03, 0.36));
        let ch = min(boxd(vec2f(abs(cx), q.y), vec2f(0.62, 0.45), vec2f(0.19, 0.03)), boxd(vec2f(abs(cx), q.y), vec2f(0.79, 0.45), vec2f(0.025, 0.45)));
        if (min(top, min(leg, ch)) < 0.0) { c = vec3f(0.16, 0.1, 0.06) * dim; }
        let lm = length(vec2f(cx, q.y - 2.25)); if (lm < 0.13) { c = vec3f(3.0, 2.2, 1.2); } else if (abs(cx) < 0.012 && q.y > 2.25) { c = vec3f(0.05); }
      }
      if (typ == 3u) { let cx = fract(q.x / 1.7 + h1(vec2f(sd, 5.0)));
        if (cx > 0.15 && cx < 0.8 && q.y < 1.4) { let k = h1(vec2f(floor(q.x / 0.06), sd)); c = select(vec3f(0.05), ware(k) * (0.6 + 0.5 * fract(q.x / 0.06)), q.y > 0.35 + 0.35 * h1(vec2f(floor(cx * 4.0), sd))); } }
      if (typ == 6u) { let cx = abs(fract(q.x / 1.6) - 0.5) * 1.6;
        if (min(boxd(vec2f(cx, q.y), vec2f(0.1, 0.25), vec2f(0.5, 0.12)), boxd(vec2f(cx, q.y), vec2f(0.45, 0.75), vec2f(0.03, 0.6))) < 0.0) { c = vec3f(0.05, 0.05, 0.06); } }
      for (var k = 0; k < 2; k++) { let hx = h1(vec2f(sd, 7.0 + f32(k) * 3.0));
        if (hx > 0.45) { let px = q.x - W * fract(hx * 9.3); if (abs(px) < 0.3 && person(vec2f(px, q.y), hx) < 0.0) { let cl = h1(vec2f(sd, 9.0 + f32(k))); c = select(mix(vec3f(0.07, 0.08, 0.11), vec3f(0.4, 0.16, 0.12), cl), vec3f(0.06, 0.06, 0.08), q.y < 0.85); if (q.y > 1.5) { c = select(vec3f(0.4, 0.26, 0.19), vec3f(0.05, 0.035, 0.025), q.y > 1.67); } c *= dim * (0.5 + 0.6 * sqrt(max(1.0 - sq((px + 0.05) / 0.3), 0.0))); } } }
      continue;
    }
    // window display on a low plinth
    if (q.y < 0.42) { c = wall * 0.8; continue; }
    let slot = 0.55 + 0.35 * seed; let id = floor(q.x / slot); let cx = (fract(q.x / slot) - 0.5) * slot; let k = h1(vec2f(id, sd));
    if (typ == 3u) { if (k > 0.35 && person(vec2f(cx, q.y - 0.42), k) < 0.0) { c = mix(vec3f(0.6, 0.55, 0.5), ware(fract(k * 3.7)), step(0.95, q.y) * step(q.y, 1.95)) * (0.45 + 0.7 * sqrt(max(1.0 - sq((cx + 0.05) / 0.27), 0.0))); } continue;
      }
    let hh = 0.12 + 0.4 * h1(vec2f(id, sd + 3.0)); let wd = slot * (0.2 + 0.22 * k);
    if (typ == 9u) { let rr = length(vec2f(cx, (q.y - 0.86) * 0.9));
      if (rr < 0.26) { c = mix(vec3f(0.1, 0.32, 0.08), 0.5 + 0.5 * cos(6.28 * (k + vec3f(0.0, 0.1, 0.4))), step(0.5, h1(floor(q * 24.0)))) * 0.9; } else if (abs(cx) < 0.1 && q.y < 0.65) { c = vec3f(0.45, 0.24, 0.14); } continue;
      }
    if (k > 0.25 && abs(cx) < wd && q.y < 0.42 + hh) { let v = (q.y - 0.42) / hh;
      if (typ == 0u) { let leaf = length(vec2f(cx, q.y - 0.5 - hh * 0.8)) - 0.17 * (0.7 + 0.5 * h1(floor(q * 34.0))); if (leaf < 0.0) { c = vec3f(0.06, 0.14, 0.04) * (0.6 + 0.9 * h1(floor(q * 34.0) + 3.0)); } else if (v < 0.4 && abs(cx) < 0.09) { c = vec3f(0.34, 0.17, 0.1); } } else { let split = step(0.5, fract(v * 2.0)) * 0.3; c = ware(fract(k * 5.3 + split)) * (0.75 + 0.6 * smoothstep(-wd, wd, cx)); } }
  }
#endif
  return mix(vec3f(lum(c)), c, 0.78) * lamp;
}
// ---- facade with windows cut into it, uv = (bays, floors) ----
struct Win { x0: f32, x1: f32, y0: f32, y1: f32, arch: f32, mx: f32, my: f32, bar: f32 }
fn winShape(k: u32, bay: f32, fl: f32) -> Win {
  let c = bay * 0.5; let head = fl - 0.62;
  if (k == 1u) { let w = min(1.05, c - 0.3); return Win(c - w, c + w, 0.85, head, 0.0, 3.0, 1.0, 0.045); }
  if (k == 2u) { let w = min(0.62, c - 0.3); return Win(c - w, c + w, 0.72, fl - 0.45, 1.0, 2.0, 2.0, 0.04); }
  if (k == 3u) { let w = c - 0.36; return Win(c - w, c + w, 0.75, fl - 0.42, 0.0, max(3.0, floor(w * 2.0 / 0.6)), 4.0, 0.022); }
  if (k == 4u) { let w = min(0.68, c - 0.3); return Win(c - w, c + w, 0.1, head + 0.05, 0.0, 2.0, 1.0, 0.05); }
  if (k == 5u) { return Win(0.04, bay - 0.04, 0.95, fl - 0.55, 0.0, 2.0, 1.0, 0.035); }
  if (k == 6u) { let w = min(0.95, c - 0.3); return Win(c - w, c + w, 0.6, head + 0.1, 0.0, 1.0, 1.0, 0.05); }
  if (k == 7u) { let w = min(0.5, c - 0.25); return Win(c - w, c + w, 1.0, head - 0.05, 0.0, 1.0, 2.0, 0.045); }
  let w = min(0.56, c - 0.3); return Win(c - w, c + w, 0.82, head, 0.0, 1.0, 2.0, 0.05);
}
fn winDist(w: Win, q: vec2f) -> f32 {                       // negative inside the opening
  let c = vec2f((w.x0 + w.x1) * 0.5, (w.y0 + w.y1) * 0.5); let d = boxd(q, c, vec2f(w.x1 - w.x0, w.y1 - w.y0) * 0.5);
  if (w.arch < 0.5) { return d; } let r = (w.x1 - w.x0) * 0.5; let top = w.y1 - r; if (q.y < top) { return d; } return length(q - vec2f(c.x, top)) - r;
}
fn facadeSurf(in: V2F, N: vec3f, T: vec3f, ray: vec3f, dist: f32, near: f32) -> Surface {
  var s = surfDefault(N); let a = (in.mat >> 8u) & 255u; let kind = a & 7u; let wk = (a >> 3u) & 7u; let size = vec2f(matB(in.mat), matC(in.mat)) * 12.75; let seed = seedOf(in.col.a);
  let m = in.uv * size; let fw = max(length(vec2f(fwidth(m.x), fwidth(m.y))) * 0.7, 1e-3); let cell = floor(in.uv); let p = fract(in.uv) * size; let hs = h1(cell + seed * 71.0);
  let w = winShape(wk, size.x, size.y); let wl = wallTex(kind, m, in.col.rgb, seed, fw, near);
  let trim = mix(select(vec3f(0.62, 0.6, 0.55), vec3f(0.07, 0.075, 0.08), fract(seed * 7.7) > 0.5), vec3f(0.08, 0.16, 0.12), step(0.85, fract(seed * 3.3)));
  let d = winDist(w, p); let cover = sat(0.5 - d / fw);
  // stone surround: lintel, sill and jamb lines painted on the wall, near buildings add real ones
  let sur = (1.0 - smoothstep(0.13, 0.13 + fw, d)) * step(0.0, d) * select(1.0, 0.35, wk == 3u || wk == 5u || wk == 7u);
  var alb = mix(wl.alb, mix(wl.alb, vec3f(0.42, 0.4, 0.36), 0.55) * 1.05, sur); alb *= 1.0 - 0.3 * exp(-max(w.y0 - p.y, 0.0) * 4.0) * step(p.y, w.y0) * step(w.x0 - 0.1, p.x) * step(p.x, w.x1 + 0.1);
  let gr = streetGrime(in.wpos.y, 0.5, in.mat); alb *= gr.x;
  s.albedo = alb; s.rough = wl.rough; s.ao = wl.ao * gr.y; s.normal = normalize(N + T * wl.g.x + vec3f(0.0, wl.g.y, 0.0));
  if (cover <= 0.0) { return s; }
  // the opening: reveal, then frame and glass 0.2 m in
  let dep = select(0.2, 0.1, wk == 5u); let q = p + ray.xy / max(ray.z, 0.05) * dep; let dq = winDist(w, q); var g = surfDefault(N);
  let lod = smoothstep(0.35, 0.9, fw);
  if (dq > 0.0 && fw < 0.25) {
    let side = abs(q.x - clamp(q.x, w.x0, w.x1)) > abs(q.y - clamp(q.y, w.y0, w.y1)); g.albedo = wl.alb * 0.8; g.rough = 0.9; g.ao = 0.55;
    g.normal = select(vec3f(0.0, select(-1.0, 1.0, q.y < w.y0), 0.0), T * select(1.0, -1.0, q.x > w.x1), side);
  } else {
    let rel = (q - vec2f(w.x0, w.y0)) / vec2f(w.x1 - w.x0, w.y1 - w.y0); let gx = abs(fract(rel.x * w.mx + 0.5) - 0.5) / w.mx * (w.x1 - w.x0);
    let gy = abs(fract(rel.y * w.my + 0.5) - 0.5) / w.my * (w.y1 - w.y0);
    let bar = sat((w.bar - min(min(gx, gy), -dq * 0.8)) / fw + 0.5) * (1.0 - lod * 0.7);
    // room behind the pane: progressively illuminated from dusk into night with warm/cool variety
    let winThr = mix(0.99, 0.44, F.tod.z);
    let lit = step(winThr, hs); let h = roomHit(vec3f(q, 0.02), ray, vec3f(size.x, size.y - 0.25, 4.5)); let dimm = 1.0 - 0.6 * h.p.z / 4.5;
    let rc = mix(vec3f(0.4, 0.37, 0.33), vec3f(0.34, 0.24, 0.17), fract(hs * 13.0)); var room = rc * dimm;
    if (h.face == 3u) { room = rc * 1.3; } if (h.face == 0u && boxd(h.p.xy, vec2f(size.x * (0.3 + 0.4 * fract(hs * 31.0)), 1.6), vec2f(0.45, 0.35)) < 0.0) { room *= 0.4; }
    let drop = (0.12 + 0.75 * fract(hs * 5.3)) * step(0.42, fract(hs * 9.1)); let blind = step(1.0 - drop, rel.y); let swag = step(0.55, fract(hs * 3.7)) * step(0.5 - 0.24 * fract(hs * 17.0), abs(rel.x - 0.5));
    let cloth = mix(vec3f(0.55, 0.52, 0.46), vec3f(0.3, 0.33, 0.37), fract(hs * 21.0)) * (0.86 + 0.14 * sin(select(q.x * 34.0, q.y * 105.0, blind > 0.5)) * (1.0 - smoothstep(0.006, select(0.05, 0.02, blind > 0.5), fw)));
    let cov = max(blind, swag);
    let tint = mix(vec3f(1.15, 0.80, 0.46), select(vec3f(1.05, 0.88, 0.62), vec3f(0.74, 0.88, 1.15), fract(hs * 29.0) > 0.72), fract(hs * 11.3));
    let dark = mix(room * mix(0.04, 0.16, F.tod.y), cloth * mix(0.15, 0.5, F.tod.y), cov); let lamp = tint * mix(room * 1.75, cloth * 0.88, cov);
    if (lit > 0.5) { glow(&g, lamp, mix(0.45, 0.68, F.tod.z) * F.tod.z); } else { g.albedo = mix(dark, mix(vec3f(0.012, 0.016, 0.022), vec3f(0.05, 0.065, 0.08), F.tod.y), lod * 0.6); }
    g.rough = 0.05 + 0.04 * fract(hs * 7.0); g.coat = 1.0 - bar; g.ao = 0.85; g.normal = normalize(N + (T * (fract(hs * 41.0) - 0.5) + vec3f(0.0, fract(hs * 23.0) - 0.5, 0.0)) * 0.025);
    g.albedo = mix(g.albedo, trim * (0.85 + 0.2 * hs), bar); g.emissive *= 1.0 - bar; g.rough = mix(g.rough, 0.5, bar);
    // shade thrown by the lintel
    g.albedo *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.35, w.y1 - q.y)) * (1.0 - lit);
  }
  s.albedo = mix(s.albedo, g.albedo, cover); s.rough = mix(s.rough, g.rough, cover); s.ao = mix(s.ao, g.ao, cover); s.emissive = g.emissive * cover; s.coat = g.coat * step(0.5, cover);
  s.normal = normalize(mix(s.normal, g.normal, cover)); return s;
}
// ---- glass towers, uv in metres, a = grid style ----
fn curtainSurf(in: V2F, N: vec3f, T: vec3f, ray: vec3f, dist: f32) -> Surface {
  var s = surfDefault(N); let sty = (in.mat >> 8u) & 255u; let md = vec2f(matB(in.mat), matC(in.mat)) * 12.75; let q = in.uv / md; let id = floor(q); let f = fract(q) * md;
  let seed = seedOf(in.col.a); let hs = h1(id + seed * 57.0);
  let aa = max(fwidth(in.uv.x) + fwidth(in.uv.y), 0.003); let fx = min(f.x, md.x - f.x); let far = smoothstep(0.5, 1.6, aa);
  let span = 1.0 - smoothstep(0.95 - aa, 0.95 + aa, f.y); let big = select(4.0, 1.0, sty == 1u); let gx = in.uv.x / (md.x * big);
  let col = 1.0 - smoothstep(0.32, 0.32 + aa, abs(fract(gx + 0.5) - 0.5) * md.x * big);
  var fr = max(1.0 - smoothstep(0.035, 0.035 + aa, fx), (1.0 - smoothstep(0.03, 0.03 + aa, min(f.y, abs(f.y - 0.95)))) * select(1.0, 0.4, sty == 2u)) * (1.0 - far * 0.6); if (sty == 1u) { fr = max(fr, col); }
  let sky = in.col.rgb * mix(0.24, 1.0, F.tod.y); var g = sky * vec3f(0.92, 0.96, 1.08) * (0.5 + 0.35 * hs); let blind = step(0.72, fract(hs * 7.1)) * step(md.y - (0.3 + 1.6 * fract(hs * 3.1)), f.y);
  g = mix(g, vec3f(0.42, 0.41, 0.38) * mix(0.2, 1.0, F.tod.y), blind * 0.6);
  let h = roomHit(vec3f(f, 0.02), ray, vec3f(md.x, md.y, 6.0));
  let flH = h1(vec2f(id.y, seed * 31.0)); let suite = mix(hs, flH, 0.36);
  let lit = step(mix(0.99, 0.55, F.tod.z), suite) * (1.0 - span);
  s.albedo = mix(g, sky * 0.34, span * 0.85); s.metal = mix(0.6, 0.4, span) * (1.0 - blind * 0.6); s.rough = mix(0.05 + 0.05 * fract(hs * 11.0), 0.22, span); s.coat = 0.6 * (1.0 - span);
  if (lit > 0.5) {
    let offC = mix(vec3f(1.06, 0.86, 0.60), vec3f(0.76, 0.90, 1.08), fract(hs * 13.7));
    var g2 = s; glow(&g2, offC * select(0.55, 1.55, h.face == 3u) * (1.0 - 0.5 * h.p.z / 6.0), mix(0.4, 0.62, F.tod.z) * F.tod.z);
    s.albedo = g2.albedo; s.emissive = g2.emissive; s.metal = 0.1;
  }
  let rim = select(vec3f(0.3, 0.31, 0.33), mix(vec3f(0.45, 0.43, 0.39), vec3f(0.16, 0.17, 0.19), step(0.5, fract(seed * 5.0))), sty == 1u);
  s.albedo = mix(s.albedo, rim, fr); s.metal = mix(s.metal, select(0.6, 0.0, sty == 1u), fr); s.rough = mix(s.rough, 0.45, fr); s.emissive *= 1.0 - fr; s.coat *= 1.0 - fr;
  s.normal = normalize(N + (T * (hs - 0.5) + vec3f(0.0, fract(hs * 3.7) - 0.5, 0.0)) * 0.014 * (1.0 - fr)); s.ao = 1.0 - 0.2 * fr; return s;
}
// ---- ground: 0 sidewalk slabs | 1 plaza granite | 2 asphalt lot | 3 flat roof | 4 poured concrete | 5 kerb stone | 6 tactile paving | 7 gravel ----
fn groundCity(in: V2F, N: vec3f, near: f32) -> Surface {
  var s = surfDefault(N); let v = (in.mat >> 8u) & 255u; let xz = in.wpos.xz; let fw = max(length(vec2f(fwidth(xz.x), fwidth(xz.y))), 1e-3);
  let n1 = textureSample(tNoise, sLin, xz * 0.061); let n2 = textureSample(tNoise, sLin, xz * 0.47); let n3 = textureSample(tNoise, sLin, xz * 3.9);
  var c = in.col.rgb * (0.8 + 0.4 * n1.r) * (0.88 + 0.24 * n2.r) * (0.94 + 0.12 * n3.b); var j = 0.0; s.rough = 0.86; var grad = (n3.rg - 0.5) * 0.18 * near;
  if (v == 0u || v == 1u) {
    // sidewalk: 1.5 m poured flags with a broomed face. plaza: 0.6 m granite, every eighth row darker
    let sz = select(1.5, 0.6, v == 1u); let q = xz / sz; let id = floor(q); let f = abs(fract(q) - 0.5); let e = (0.5 - max(f.x, f.y)) * sz; let hv = select(0.0045, 0.003, v == 1u);
    j = (1.0 - smoothstep(hv, hv + 0.003 + fw, e)) * hv / max(hv, fw * 0.6) * 0.7; c *= 0.92 + 0.16 * h1(id);
    if (v == 1u) { let band = max(step(fract(id.x / 8.0), 0.1), step(fract(id.y / 8.0), 0.1)); c *= 1.0 - 0.34 * band; s.rough = 0.66; } else { c *= 1.0 - 0.07 * (1.0 - smoothstep(0.03, 0.07, e)) * near; }
    // chewing gum, stains, darker walking line
    let gum = step(0.985, h1(floor(xz * 3.1))) * (1.0 - smoothstep(0.02, 0.035 + fw, length(fract(xz * 3.1) - 0.5) / 3.1)); c *= 1.0 - 0.4 * gum * near;
    c = mix(c, c * 0.62, smoothstep(0.56, 0.8, n1.b * 0.5 + n2.g * 0.5) * 0.6);
  } else if (v == 2u) {
    c = vec3f(0.075, 0.075, 0.077) * (0.7 + 0.6 * n1.r) * (0.8 + 0.4 * n2.r) * (0.85 + 0.3 * n3.b); let p = in.uv; let aa = fw;     // uv = metres inside the stall grid, x < 0 = no paint
    let ln2 = select(0.0, ln((fract(p.y / 2.7 + 0.5) - 0.5) * 2.7, 0.05, aa) * step(0.0, p.x) * step(p.x, 5.2), p.x > -0.05 && p.x < 5.25); c = mix(c, vec3f(0.55), ln2 * (0.5 + 0.5 * n3.g));
    c *= 1.0 - 0.4 * smoothstep(0.55, 0.72, n2.b) * n1.g;
  } else if (v == 3u) {
    j = ln((fract(xz.x / 2.1) - 0.5) * 2.1, 0.015, fw) * 0.6; c *= 0.7 + 0.5 * n1.g; c = mix(c, c * 0.6, smoothstep(0.55, 0.75, n1.b)); s.rough = 0.93;
  } else if (v == 4u) {
    let f = fract(xz / 3.2); j = (1.0 - smoothstep(0.006, 0.012 + fw, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * 3.2)) * (1.0 - smoothstep(0.1, 0.4, fw));
    c = mix(c, c * 0.55, smoothstep(0.5, 0.75, n2.b * 0.6 + n1.g * 0.4) * 0.7);
  } else if (v == 5u) {
    let f = fract(in.uv.x / 0.92); j = (1.0 - smoothstep(0.006, 0.012 + fw, min(f, 1.0 - f) * 0.92)) * (1.0 - smoothstep(0.08, 0.3, fw));
    c *= 0.85 + 0.3 * h1(vec2f(floor(in.uv.x / 0.92), 3.0)); c *= 0.94 + 0.16 * n3.a; s.rough = 0.72; grad *= 0.6;
    c = mix(c, c * 0.35, smoothstep(0.55, 0.8, n2.g + 0.25 * n3.r) * step(N.y, 0.5) * 0.7);        // rubber and dirt on the face
  } else if (v == 6u) {
    let f = fract(xz / 0.06) - 0.5; let d = length(f); let k = 1.0 - smoothstep(0.02, 0.05, fw); c *= 1.0 + 0.25 * (1.0 - smoothstep(0.22, 0.32, d)) * k - 0.1; j = ln(fract(xz.x / 0.4) - 0.5, 0.008, fw) * 0.6;
  } else { c *= (0.6 + 0.7 * n3.b) * (0.8 + 0.4 * textureSample(tNoise, sLin, xz * 9.3).b); grad *= 4.0; s.rough = 0.95; }
  s.albedo = mix(c, c * 0.3, j * 0.75); s.ao = in.col.a * (1.0 - 0.35 * j); s.normal = bumpXZ(N, grad); return s;
}
// ---- traffic lights: 24 s cycle, axis 0 east-west, axis 1 north-south ----
fn signalOn(lamp: u32, axis: f32, off: f32) -> f32 {
  let t = (F.camPos.w + off + 24.0 - 12.0 * axis) % 24.0; let blink = step(0.5, fract(F.camPos.w * 1.25));
  if (lamp == 2u) { return step(t, 9.0); } if (lamp == 1u) { return step(9.0, t) * step(t, 11.0); } if (lamp == 0u) { return step(11.0, t); }
  if (lamp == 3u) { return step(t, 6.0); } return max(step(9.5, t), step(6.0, t) * blink);
}
fn surf(in: V2F, ff: bool) -> Surface {
  let N = normalize(in.nrm) * select(-1.0, 1.0, ff); let wp = in.wpos; let id = matId(in.mat); let toP = wp - camAt(); let dist = length(toP); let V = toP / max(dist, 1e-3);
  let near = 1.0 - smoothstep(8.0, 60.0, dist);
  let T = normalize(cross(vec3f(0.0, 1.0, 0.0), N) + vec3f(1e-5, 0.0, 0.0)); let ray = vec3f(dot(V, T), V.y, max(-dot(V, N), 0.02));
#ifdef PASS_GBUF
  // fine parts dissolve before their range is dropped: weight holds the start distance / 400 m
  if (in.ext.w > 0.004 && smoothstep(in.ext.w * 400.0, in.ext.w * 480.0, dist) > ign(in.pos.xy, F.misc.y) * 0.98 + 0.01) { discard; }
#endif
  if (id == 1u) { return facadeSurf(in, N, T, ray, dist, near); }
  if (id == 3u) { return curtainSurf(in, N, T, ray, dist); }
  if (id == 4u) { return groundCity(in, N, near); }
  var s = surfDefault(N); s.ao = in.col.a;
  let pu = wp.xz + wp.yy * vec2f(0.71, -0.53); let n1 = textureSample(tNoise, sLin, pu * 0.21); let n2 = textureSample(tNoise, sLin, pu * 2.1);
  if (id == 2u) {
    let W = matB(in.mat) * 25.5; let typ = (in.mat >> 8u) & 255u; let seed = matC(in.mat); let fw = max(length(vec2f(fwidth(in.uv.x), fwidth(in.uv.y))), 1e-3);
    let shut = mix(1.0, 0.28, step(0.88, seed) * F.tod.w);
    glow(&s, shopRoom(vec3f(clamp(in.uv.x, 0.01, W - 0.01), clamp(in.uv.y, 0.01, 3.24), 0.02), ray, W, typ, seed, fw), mix(0.75, 1.15, F.tod.z) * shut);
    s.rough = 0.045; s.coat = 1.0; s.ao = 0.9;
    let sm = smoothstep(0.55, 0.8, n1.b); s.rough += 0.05 * sm; return s;
  }
  if (id == 5u) {
    let st = textureSample(tNoise, sLin, vec2f(pu.x * 0.9, wp.y * 0.08)).g; let gr = streetGrime(wp.y, n1.g, in.mat);
    s.albedo = in.col.rgb * (0.8 + 0.35 * n1.r) * (0.9 + 0.2 * n2.r) * (0.74 + 0.36 * st) * gr.x; s.ao *= gr.y; s.rough = 0.82;
    s.normal = normalize(N + (n2.rgb - 0.5) * 0.08 * near); return s;
  }
  if (id == 6u) {
    let chip = smoothstep(0.72, 0.85, n2.b * 0.6 + n1.g * 0.5) * near; s.albedo = mix(in.col.rgb * (0.86 + 0.22 * n1.r) * (0.95 + 0.1 * n2.g), in.col.rgb * 0.5 + 0.02, chip * 0.5);
    s.rough = 0.12 + matA(in.mat) * 0.8 + 0.08 * n2.r; s.metal = matB(in.mat); s.coat = matC(in.mat); return s;
  }
  if (id == 7u) {
    let t = textureSampleBias(tAtlas, sLin, in.uv, -0.7); s.albedo = mix(in.col.rgb * (0.88 + 0.2 * n1.r), t.rgb, t.a); s.emissive = mix(matB(in.mat), matA(in.mat), t.a) * mix(0.12, 1.15, F.tod.z) * F.tod.z; s.rough = 0.4; s.ao = 1.0; return s;
  }
  if (id == 8u) {
    let lamp = (in.mat >> 8u) & 255u; let on = signalOn(lamp, step(0.5, matB(in.mat)), f32(in.mat >> 24u)); let q = in.uv * 2.0 - 1.0; let r = length(q);
    var c = array<vec3f, 5>(vec3f(1.0, 0.04, 0.02), vec3f(1.0, 0.42, 0.02), vec3f(0.04, 0.95, 0.38), vec3f(0.85, 0.95, 1.0), vec3f(1.0, 0.25, 0.03))[lamp]; var mask = 1.0 - smoothstep(0.86, 0.95, r);
    if (lamp == 3u) { let f = vec2f(q.x, q.y * 0.95 + 0.85); mask = step(min(person(vec2f(f.x * 0.55, f.y), 0.2), 9.0), 0.0); let legs = step(f.y, 0.72);
      mask = mix(mask, step(abs(abs(q.x) - (0.72 - f.y) * 0.45), 0.09), legs); }
    if (lamp == 4u) { mask = max(step(boxd(q, vec2f(0.0, -0.3), vec2f(0.34, 0.36)), 0.0), step(abs(fract((q.x + 0.36) / 0.18) - 0.5), 0.36) * step(abs(q.x), 0.36) * step(-0.1, q.y) * step(q.y, 0.72 - abs(q.x) * 0.6));
      }
    s.albedo = mix(vec3f(0.012), c * mix(0.07, 1.0, on), mask); s.emissive = mask * on * mix(0.75, 0.5, r) * mix(0.9, 1.3, F.tod.z); s.rough = 0.25; s.coat = 0.6; return s;
  }
  if (id == 9u) {
    let beacon = step(0.65, in.col.r) * step(in.col.g, 0.22) * step(in.col.b, 0.15) * step(18.0, wp.y);
    let pulse = 0.2 + 0.8 * pow(0.5 + 0.5 * sin(F.camPos.w * 2.5 + wp.x * 0.11 + wp.z * 0.07), 3.0);
    let k = F.tod.z * select(1.0, pulse, beacon > 0.5);
    let offCol = mix(vec3f(0.24, 0.25, 0.27), vec3f(0.25, 0.04, 0.03), beacon);
    s.albedo = mix(offCol, in.col.rgb, sat(k * 1.4));
    s.emissive = matA(in.mat) * k * mix(1.0, 1.25, F.tod.w);
    s.rough = mix(0.15, 0.4, F.tod.z);
    return s;
  }
  if (id == 10u) {
    let band = matA(in.mat) * 2.55; let f = fract(in.uv.x / max(band, 0.02)); let aa = fwidth(in.uv.x / max(band, 0.02)); let k = select(0.0, smoothstep(0.25 - aa, 0.25 + aa, abs(f - 0.5)), band > 0.05);
    s.albedo = mix(in.col.rgb, vec3f(0.68, 0.65, 0.58), k) * (0.8 + 0.25 * n1.r) * (0.9 + 0.2 * n2.r); s.rough = 0.92; s.sss = 0.35; s.ao = in.col.a; return s;
  }
  if (id == 11u) { let fw = max(length(vec2f(fwidth(in.uv.x), fwidth(in.uv.y))) * 0.7, 1e-3); let w = wallTex((in.mat >> 8u) & 7u, in.uv, in.col.rgb, seedOf(in.col.a), fw, near);
    let gr = streetGrime(wp.y, n1.g, in.mat); s.albedo = w.alb * gr.x; s.rough = w.rough; s.ao = w.ao * gr.y; s.normal = normalize(N + T * w.g.x + vec3f(0.0, w.g.y, 0.0)); return s; }
  if (id == 12u) {
    let a = textureSample(tNoise, sLin, pu * 1.7); let b = textureSample(tNoise, sLin, (wp.xy + wp.zx * 0.7) * 3.3); let lf = smoothstep(0.3, 0.75, a.b * 0.5 + b.b * 0.6);
    s.albedo = in.col.rgb * (0.35 + 1.1 * lf) * (0.8 + 0.4 * n1.r); s.normal = normalize(N + (vec3f(a.r, b.g, a.g) - 0.5) * 1.7); s.rough = 0.72; s.sss = 0.5; s.ao = in.col.a * (0.35 + 0.65 * lf); return s;
  }
  if (id == 13u && matA(in.mat) > 0.5) {
    // river: slow swell plus ripples that calm down far away, tinted by depth, a pale rim on the shore
    let t = F.camPos.w; let calm = 1.0 - smoothstep(80.0, 700.0, dist); let depth = select(6.0, wp.y - wmHeight(wp.xz), wmIn(wp.xz));
    let a = textureSample(tNoise, sLin, wp.xz * 0.031 + vec2f(-t * 0.006, t * 0.004)).rg + textureSample(tNoise, sLin, wp.xz * 0.083 - vec2f(t * 0.012, t * 0.007)).gr - 1.0;
    let b = textureSample(tNoise, sLin, wp.xz * 0.37 + vec2f(-t * 0.04, t * 0.02)).rg + textureSample(tNoise, sLin, wp.xz * 0.71 + vec2f(t * 0.03, -t * 0.05)).gr - 1.0;
    let foam = (1.0 - smoothstep(0.02, 0.3, depth + b.x * 0.25)) * 0.5;
    s.albedo = mix(mix(vec3f(0.075, 0.085, 0.055), vec3f(0.012, 0.032, 0.036), smoothstep(0.0, 3.0, depth)), vec3f(0.5, 0.52, 0.5), foam);
    let g = a * 0.09 + b * 0.13 * calm; s.normal = normalize(N + vec3f(g.x, 0.0, g.y)); s.rough = mix(0.14, 0.05, calm) + foam * 0.5; s.coat = 1.0 - foam; s.wet = 0.7 * (1.0 - foam); return s;
  }
  if (id == 13u) {
    let t = F.camPos.w; let a = textureSampleLevel(tNoise, sLin, wp.xz * 0.21 + vec2f(t * 0.03, t * 0.021), 0.0).rg + textureSampleLevel(tNoise, sLin, wp.xz * 0.53 - vec2f(t * 0.05, t * 0.034), 0.0).gr - 1.0;
    s.albedo = in.col.rgb; s.rough = 0.05; s.coat = 1.0; s.wet = 0.7; s.normal = normalize(N + vec3f(a.x, 0.0, a.y) * 0.14); return s;
  }
  if (id == 14u) { let k = 1.0 - smoothstep(0.02, 0.07, fwidth(in.uv.y)); s.albedo = in.col.rgb * (0.8 + 0.3 * n1.r) * (1.0 + 0.12 * sin(in.uv.y * 62.8) * k);
    s.normal = normalize(N + vec3f(0.0, cos(in.uv.y * 62.8) * 0.4 * k, 0.0)); s.rough = 0.5; s.metal = 0.4; return s; }
  if (id == 16u) {
    // uv = metres along the eave and up the slope
    let v = matA(in.mat) * 255.0; let q0 = in.uv; let fw = max(length(vec2f(fwidth(q0.x), fwidth(q0.y))), 1e-3); let U = normalize(cross(N, vec3f(0.0, 1.0, 0.0)) + vec3f(1e-5, 0.0, 0.0)); let up = cross(U, N);
    let st = textureSample(tNoise, sLin, vec2f(q0.x * 0.7, q0.y * 0.07) + in.col.rg * 9.0).g; var c = in.col.rgb * (0.75 + 0.5 * n1.r) * (0.8 + 0.36 * st);
    if (v < 1.5) {
      let sz = select(vec2f(0.3, 0.14), vec2f(0.2, 0.28), v > 0.5); let row = floor(q0.y / sz.y); let q = vec2f(q0.x / sz.x + fract(row * 0.5) + 0.3 * h1(vec2f(row, 1.0)) * step(v, 0.5), q0.y / sz.y); let f = fract(q); let k = 1.0 - smoothstep(0.05, 0.22, fw);
      let edge = 1.0 - smoothstep(0.0, 0.2, f.y); let gap = 1.0 - smoothstep(0.02, 0.06 + fw / sz.x, min(f.x, 1.0 - f.x)); c *= mix(1.0, 0.72 + 0.56 * h1(floor(q) + 7.0), 0.35 + 0.65 * k); c *= 1.0 - (0.42 * edge + 0.25 * gap) * k;
      var g = up * (-0.24) * k; if (v > 0.5) { g += U * (f.x - 0.5) * 1.3 * k; } s.normal = normalize(N + g * (0.4 + 0.6 * near)); s.rough = select(0.92, 0.78, v > 0.5); s.ao = 1.0 - 0.25 * edge * k;
    } else {
      let f = abs(fract(q0.x / 0.45) - 0.5) * 0.45; let k = 1.0 - smoothstep(0.05, 0.25, fw); let rib = smoothstep(0.195, 0.215, f); c *= 1.0 - 0.3 * k * rib; s.normal = normalize(N + U * sign(fract(q0.x / 0.45) - 0.5) * rib * 0.6 * k); s.rough = 0.42; s.metal = 0.35;
    }
    c = mix(c, vec3f(0.07, 0.085, 0.045), smoothstep(0.62, 0.8, n1.g * 0.6 + n2.r * 0.4) * 0.35 * step(v, 1.5)); s.albedo = c; return s;
  }
  s.albedo = in.col.rgb * (0.9 + 0.2 * n1.r); s.rough = 0.06; s.coat = 1.0; return s;
}
