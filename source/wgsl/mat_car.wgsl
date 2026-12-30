// Car materials, shared by the player cars, traffic and parked cars.
// O.p0: x = brake light (wheels: |angular speed|), y = reverse, z = headlights. O.p1: paint rgb, w = 1 when set.
// O.p2: traffic hub x, y, z and wheel turn, O.p3.x = steer. O.p0.w, O.p3.yzw = crash damage. Mat byte b = 1..4 marks a baked traffic wheel.
struct Obj { model: mat4x4f, prevModel: mat4x4f, p0: vec4f, p1: vec4f, p2: vec4f, p3: vec4f }
@group(2) @binding(0) var<uniform> O: Obj; // @dyn
@group(3) @binding(0) var tAtlas: texture_2d<f32>;
#include car_dent
#ifdef PARKED
// parked cars: one mesh per type, place = xyz + heading, look = slope + paint
struct VIn { @location(0) pos: vec3f, @location(1) nrm: vec4f, @location(2) uv: vec2f, @location(3) mat: vec4u, @location(4) col: vec4f, @location(5) place: vec4f, @location(6) look: vec4f }
fn parkTurn(v: vec3f, place: vec4f, slope: f32) -> vec3f {
  let sp = sin(slope); let cp = cos(slope); let sy = sin(place.w); let cy = cos(place.w);
  let q = vec3f(v.x * cp - v.y * sp, v.x * sp + v.y * cp, v.z);
  return vec3f(q.x * cy - q.z * sy, q.y, q.x * sy + q.z * cy);
}
fn vert(in: VIn) -> VSOut {
  var o: VSOut; let paint = in.mat.x == 1u;
  o.wpos = parkTurn(in.pos, in.place, in.look.x) + in.place.xyz; o.pwpos = o.wpos; o.nrm = parkTurn(in.nrm.xyz, in.place, in.look.x);
  o.uv = in.uv; o.mat = in.mat.x | (select(in.mat.y, 254u, paint) << 8u) | (in.mat.w << 24u);
  o.col = select(in.col, vec4f(in.look.yzw, in.col.a), paint); o.ext = vec4f(in.pos, in.nrm.w);
  return o;
}
#else
struct VIn { @location(0) pos: vec3f, @location(1) nrm: vec4f, @location(2) uv: vec2f, @location(3) mat: vec4u, @location(4) col: vec4f }
fn vert(in: VIn) -> VSOut {
  var o: VSOut; var p = in.pos; var n = in.nrm.xyz;
  if (in.mat.z > 0u && in.mat.z < 5u && O.p2.y > 0.0) {   // baked wheels roll and steer here
    let front = in.mat.z < 3u; let hub = vec3f(select(-O.p2.x, O.p2.x, front), O.p2.y, select(O.p2.z, -O.p2.z, (in.mat.z & 1u) == 1u));
    let c = cos(O.p2.w); let s = sin(O.p2.w); let a = select(0.0, -O.p3.x, front); let ca = cos(a); let sa = sin(a);
    p -= hub; p = vec3f(p.x * c + p.y * s, p.y * c - p.x * s, p.z); n = vec3f(n.x * c + n.y * s, n.y * c - n.x * s, n.z);
    p = vec3f(p.x * ca + p.z * sa, p.y, p.z * ca - p.x * sa) + hub; n = vec3f(n.x * ca + n.z * sa, n.y, n.z * ca - n.x * sa);
  } else {
    let hurt = dentAmount(p); if (hurt > 0.002) { n = dentNormal(p, n, hurt); p += dentMove(p, hurt); if (in.mat.x == 12u) { p.x += sign(p.x) * 0.055 * hurt; } }   // plates stay on top
  }
  o.wpos = (O.model * vec4f(p, 1.0)).xyz; o.pwpos = (O.prevModel * vec4f(p, 1.0)).xyz; o.nrm = (O.model * vec4f(n, 0.0)).xyz;
  o.uv = in.uv; o.mat = in.mat.x | (in.mat.y << 8u) | (in.mat.z << 16u) | (in.mat.w << 24u); o.col = in.col; o.ext = vec4f(in.pos, in.nrm.w);
  return o;
}
#endif

// anti-aliased line of half width hw at d = 0
fn aaLine(d: f32, hw: f32, w: f32) -> f32 { return sat((hw - abs(d)) / w + 0.5) * min(1.0, 2.6 * hw / w); }
// panel gap: uv holds signed distances to two seam sets, edges are rolled by bending the normal
struct Gap { line: f32, n: vec3f }
fn panelGap(d: f32, n: vec3f, T: vec3f, B: vec3f) -> Gap {
  var g: Gap; g.line = 0.0; g.n = n;
  let dx = dpdx(d); let dy = dpdy(d); let w = max(abs(dx) + abs(dy), 1e-5);
  let r1 = cross(B, n); let r2 = cross(n, T); let det = dot(T, r1);
  let grad = (r1 * dx + r2 * dy) / select(det, 1e-9, abs(det) < 1e-9);
  if (length(grad) > 2.0 || abs(d) > 0.02) { return g; }   // jump between two seams, not a gap
  g.line = aaLine(d, 0.0021, w);
  g.n = normalize(n - grad * sign(d) * 0.75 * (1.0 - smoothstep(0.0015, 0.0075, abs(d))) * sat(1.7 - w / 0.0025));
  return g;
}
// hexagon cells: distance to the cell edge, 0 at the wall and 0.5 in the middle
fn hexEdge(p: vec2f) -> f32 {
  let s = vec2f(1.0, 1.7320508); let a = abs(fract(p / s) * s - s * 0.5); let b = abs(fract(p / s + 0.5) * s - s * 0.5);
  let q = select(b, a, dot(a, a) < dot(b, b)); return 0.5 - max(dot(q, s * 0.5), q.x);
}

fn surf(in: V2F, ff: bool) -> Surface {
  var s = surfDefault(normalize(in.nrm));
  let id = matId(in.mat); let a = u32(matA(in.mat) * 255.0 + 0.5); let lp = in.ext.xyz; let col = in.col.rgb;
  let T = dpdx(in.wpos); let B = dpdy(in.wpos); let nO = normalize((vec4f(s.normal, 0.0) * O.model).xyz);
  s.albedo = col;
  switch (id) {
    case 1u: {   // metallic paint under clear coat
      var p = F.car2.yzw; if (a == 254u) { p = col; } if (O.p1.w > 0.5) { p = O.p1.xyz; }
      let isAur=(in.mat>>24u)>0u;
#ifdef PARKED
      let hasTop=false;
#else
      let hasTop=O.p1.w>0.5&&O.p2.w<-1.0;
#endif
      if(hasTop||isAur){
        let sill=mix(1.128,1.150,sat((1.0-lp.x)*0.38))-0.036*sat((-1.45-lp.x)*1.4);
        let cab=(1.0-smoothstep(0.85,0.87,abs(lp.z)))*smoothstep(sill-0.006,sill+0.006,lp.y)*smoothstep(-2.145,-2.132,lp.x)*step(lp.x,1.38);
        let hood=step(0.88,lp.x)*step(0.95,lp.y)*step(abs(lp.z),0.84)*(1.0-smoothstep(-0.001,0.0015,in.uv.y));
        var topC=select(vec3f(0.57,0.59,0.62),vec3f(0.10,0.11,0.13),p.r+p.g>0.5);
#ifndef PARKED
        if(hasTop){topC=O.p2.xyz;}
#endif
        p=mix(p,topC,max(cab,hood));
      }
      let an = abs(nO); var fuv = lp.xy; if (an.y > an.x && an.y > an.z) { fuv = lp.xz; } else if (an.x > an.z) { fuv = lp.zy; }
      let fine = sat(1.4 - length(fwidth(fuv)) * 1400.0);   // flakes only up close
      let fl = (textureSample(tNoise, sLin, fuv * 3.1).a - 0.5) * fine;
      let nv = sat(dot(s.normal, normalize(F.camPos.xyz - in.wpos)));
      s.albedo = p * (1.0 + 0.35 * fl) * mix(0.88, 1.0, smoothstep(0.0, 0.5, nv));
      s.metal = 0.28; s.rough = 0.38; s.coat = 1.0;
      let g1 = panelGap(in.uv.x, s.normal, T, B); let g2 = panelGap(in.uv.y, g1.n, T, B); let gap = max(g1.line, g2.line);
      s.normal = g2.n; s.albedo = mix(s.albedo, vec3f(0.006), gap); s.coat *= 1.0 - gap; s.metal *= 1.0 - gap; s.rough = mix(s.rough, 0.95, gap); s.ao = 1.0 - 0.8 * gap;
      let hurt = dentAmount(lp);
      if (hurt > 0.01) {   // grime over the folds, thin scratches along the body that bite down to primer
        let along = select(lp.z, lp.x, an.z > 0.6); let h = sat(hurt * 1.15);
        let patchy = textureSample(tNoise, sLin, vec2f(along * 0.55, lp.y * 0.9) + 0.37).g;
        let fine = textureSample(tNoise, sLin, vec2f(along * 0.42 + lp.y * 0.25, lp.y * 7.5 + an.y * lp.x * 5.0)).r;
        let grit = textureSample(tNoise, sLin, fuv * 6.0).a;
        let zone = smoothstep(0.62 - 0.30 * h, 0.95 - 0.30 * h, patchy); let cut = 0.70 - 0.10 * h;
        let bare = smoothstep(cut, cut + 0.05, fine + 0.10 * (grit - 0.5)) * zone * h;
        s.albedo = mix(s.albedo * (1.0 - 0.45 * zone * h), mix(vec3f(0.10), vec3f(0.30, 0.30, 0.31), grit), bare);
        s.coat *= 1.0 - max(bare, 0.65 * zone * h); s.rough = mix(s.rough, 0.62, max(bare, 0.5 * zone * h));
      }
    }
    case 2u: { if (a == 1u) { s.rough = 0.20; s.coat = 0.5; } else { s.rough = 0.62; s.ao = 0.8; } }   // gloss / satin black trim
    case 3u: { s.rough = 0.82; s.ao = 0.7; }
    case 4u: {   // tyre: uv = (turn, 0..1 up the sidewall) or (turn, -1..1 across the tread)
      let still = 1.0 - sat(O.p0.x / 30.0); s.rough = 0.86; s.ao = 0.75;
      if (a == 0u) {
        let c = vec2f(in.uv.x * 70.0 + abs(in.uv.y) * 2.2 + floor(in.uv.y * 3.0) * 0.4, in.uv.y); let w = fwidth(c.x);
        let sipe = aaLine(abs(fract(c.x) - 0.5), 0.05, w) * still * sat(1.3 - w * 1.5) * smoothstep(0.52, 0.60, abs(in.uv.y));
        s.albedo = col * (1.0 - 0.6 * sipe); s.ao = 0.75 - 0.4 * sipe; s.rough = 0.93;
      } else {
        let t = textureSample(tAtlas, sLin, vec2f(fract(-in.uv.x * 2.0) * 0.74, mix(0.4925, 0.445, sat((in.uv.y - 0.30) / 0.30)))).a * still;
        let w = fwidth(in.uv.y); let rib = aaLine(in.uv.y - 0.22, 0.012, w) + aaLine(in.uv.y - 0.72, 0.010, w);
        s.albedo = col * (1.0 + 2.6 * t + 0.9 * rib); s.rough = 0.78 - 0.15 * t;
      }
    }
    case 5u: {   // wheels: 0 satin, 1 spinning blur disc, 2 lacquer (calipers, caps), 3 machined face
      s.metal = 0.75; s.rough = 0.34; s.coat = 0.25;
      if (a == 1u) {
        if (ign(in.pos.xy, F.misc.y) >= smoothstep(11.0, 38.0, O.p0.x)) { discard; }
        let r = in.uv.y; s.albedo = col * mix(0.35, 0.85, smoothstep(0.55, 0.98, r) + (1.0 - smoothstep(0.15, 0.35, r))); s.rough = 0.45;
      } else if (a == 2u) { s.metal = 0.1; s.rough = 0.35; s.coat = 0.8; }
      else if (a == 3u) { s.metal = 0.9; s.rough = 0.26; s.coat = 0.4; }
    }
    case 6u: {   // cross drilled rotor, uv = (turn, radius)
      let k = vec2f(in.uv.x * 40.0, in.uv.y / 0.011); let c = vec2f(fract(k.x + 0.33 * floor(k.y)) - 0.5, fract(k.y) - 0.5) * vec2f(in.uv.y * 6.2831853 / 40.0, 0.011);
      let w = max(length(fwidth(in.uv * vec2f(1.0, 1.0))), 1e-5); let hole = (1.0 - smoothstep(0.0022, 0.0030, length(c))) * sat(1.4 - w * 350.0) * (1.0 - sat(O.p0.x / 20.0));
      s.albedo = col * (1.0 - 0.9 * hole); s.metal = 0.8; s.rough = 0.36; s.ao = 1.0 - 0.6 * hole;
    }
    case 7u: { s.metal = 0.95; s.rough = select(0.12, 0.30, a == 1u); }
    case 8u: {   // cabin: 0 lining, 2 cloth, 3 soft touch, 4 leather
      s.rough = select(0.88, 0.60, a == 3u || a == 4u); s.ao = 0.45;
    }
    case 9u: {   // lamps: 1 tail / brake, 2 daytime guide, 3 reverse, 4 indicator / amber marker
      s.rough = 0.25; s.coat = 0.8;
#ifndef PARKED
      let hOn = max(O.p0.z * F.wb.w, sat(O.p0.z - 1.0));
      if (a == 1u) { s.emissive = 0.20 * sat(hOn) + 0.88 * O.p0.x; }
      else if (a == 2u) { s.emissive = 0.22 * sat(O.p0.z) + 0.55 * min(hOn, 1.6); }
      else if (a == 3u) { s.emissive = 0.62 * O.p0.y; }
      else if (a == 4u) { s.emissive = 0.24 * sat(hOn); }
      s.emissive *= 1.0 - smoothstep(0.42, 0.5, dentAmount(lp));   // smashed lamps go dark
#endif
    }
    case 10u: { s.metal = 0.85; s.rough = 0.36; }
    case 11u: {   // twill carbon, weave fades out before it can shimmer
      let q = select(select(lp.xy, lp.zy, abs(nO.x) > 0.6), lp.xz, abs(nO.y) > 0.6) / 0.010; let w = max(fwidth(q.x), fwidth(q.y));
      let tw = step(0.5, fract((floor(q.x * 2.0) + floor(q.y * 2.0)) * 0.25)); let f = sat(1.2 - w * 1.6);
      s.albedo = col * mix(1.0, mix(0.65, 1.45, tw), f); s.metal = 0.15; s.rough = 0.42; s.coat = 0.45;
    }
    case 12u: {   // atlas decals: 0 plate, 1 cut-out script or badge, 2 lit taxi sign
      let t = textureSample(tAtlas, sLin, in.uv); if (a == 1u && t.a < 0.5) { discard; }
      s.albedo = t.rgb * 0.8; s.rough = 0.4; s.coat = 0.3; if (a == 1u) { s.metal = 0.7; s.rough = 0.28; }
#ifndef PARKED
      if (a == 2u) { s.emissive = mix(0.05, 0.45, F.tod.z); }
#endif
    }
    case 13u: { s.rough = 0.96; s.ao = 0.35; }
    case 14u: {
      s.metal = 0.25; s.rough = 0.14; s.coat = 0.8;
#ifndef PARKED
      let hOn = max(O.p0.z * F.wb.w, sat(O.p0.z - 1.0));
      s.emissive = 0.01 + 0.65 * min(hOn, 1.8);
#endif
    }   // projector lens
    case 15u: { s.metal = 0.95; s.rough = 0.05; }
    case 16u: {   // grille: 0 honeycomb, 1 horizontal bars, 2 vertical bars
      let q = select(lp.xy, lp.zy, abs(nO.x) > abs(nO.z)); var bar = 0.0; var f = 0.0;
      if (a == 0u) { let h = q / 0.017; f = sat(1.3 - fwidth(h.y) * 1.4); bar = 1.0 - smoothstep(0.07, 0.13, hexEdge(h)); }
      else if (a == 1u) { let h = q.y / 0.020; f = sat(1.3 - fwidth(h) * 1.4); bar = smoothstep(0.22, 0.32, abs(fract(h) - 0.5)); }
      else { let h = q.x / 0.028; f = sat(1.3 - fwidth(h) * 1.4); bar = smoothstep(0.20, 0.30, abs(fract(h) - 0.5)); s.metal = 0.85 * bar; }
      s.albedo = col * mix(0.45, mix(0.08, 1.5, bar), f); s.rough = select(0.55, 0.18, a == 2u && bar > 0.5); s.ao = mix(0.5, mix(0.12, 0.9, bar), f);
    }
    case 17u: { s.rough = select(0.30, 0.10, a == 1u); s.coat = 0.7; }   // helmet, dark glass
    default: {}
  }
  return s;
}
