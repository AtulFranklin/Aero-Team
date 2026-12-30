// street furniture, traffic lights, park, plaza, petrol station and roadside signs
const IRON = [0.025, 0.028, 0.03],
  STEEL = [0.36, 0.37, 0.38],
  WOOD = [0.2, 0.11, 0.055],
  LEAF = [0.07, 0.13, 0.035],
  SIGNAL_BLACK = [0.012, 0.014, 0.013];

// what stands on every sidewalk: { x, z, tx, tz, item, ri }, tx tz point along the kerb with the road on the left of -n
function cityItems() {
  const C = ROADS.city;
  if (C.items) return C.items;
  const out = (C.items = []),
    rnd = mkRng(5150);
  const fill = ['bench', 'bin', 'hydrant', 'planter', 'meter', 'rack', 'post', 'news', 'bin', 'planter', 'phone', 'meter'];
  ROADS.list.forEach((r, ri) => {
    if (!isStreet(r)) return;
    const p = r.pts[0],
      av = r.kind === RK.AVENUE;
    for (const side of [-1, 1]) {
      const put = (s, off, item) => {
        const d = side * (r.hw + off),
          x = p[0] + p[3] * s - p[4] * d,
          z = p[2] + p[4] * s + p[3] * d;
        if (cityMaskAt(x, z) === MK_PAVE) out.push({ x, z, tx: p[3] * side, tz: p[4] * side, item, ri });
      };
      const n = Math.floor((r.L - 14) / 4.6),
        s0 = (r.L - (n - 1) * 4.6) / 2,
        busAt = av ? (side > 0 ? n - 3 : 2) : -9;
      if (r.lane) {
        for (let s = 5 + (side > 0 ? 9 : 0); s < r.L - 4; s += 18) put(s, 0.45, 'lantern');
        for (let s = 9; s < r.L - 6; s += 9 + rnd() * 9) if (rnd() < 0.45) put(s, 0.5, rnd() < 0.7 ? 'tub' : 'bollard');
        continue;
      }
      for (let k = 0; k < n; k++) {
        const s = s0 + k * 4.6,
          q = k + (side > 0 ? 2 : 0);
        if (Math.abs(k - busAt) < 1) {
          put(s, 1.6, 'shelter');
          continue;
        }
        if (Math.abs(k - busAt) < 2) continue;
        if (q % 6 === 0) put(s, 0.55, av ? 'lamp' : 'lantern');
        else if (q % 2 === 1) put(s, 0.95, 'tree');
        else if (rnd() < 0.8) put(s, 0.75, fill[Math.floor(rnd() * fill.length)]);
      }
      for (const s of [1.2, 2.6, r.L - 2.6, r.L - 1.2]) if (av) put(s, 0.4, 'bollard');
    }
  });
  return out;
}
// trees on the lawns by land use: tries per 1000 m2, distance between trunks, size spread, share of the big species
const GROVES = {
  park: { tries: 11, gap: 7.5, big: 0.5, tall: 0.25 },
  mixed: { tries: 1.8, gap: 6, big: 0.4, tall: 0 },
  garden: { tries: 9, gap: 8, big: 0.35, tall: 0.1 },
  civic: { tries: 3, gap: 9, big: 0.3, tall: 0 },
  estate: { tries: 4, gap: 9, big: 0.5, tall: 0.3 },
};
// tree positions for the vegetation system: [x, z, scale, archetype]
function cityTrees() {
  const out = [],
    rnd = mkRng(31337),
    C = ROADS.city;
  for (const q of cityItems()) if (q.item === 'tree') out.push([q.x, q.z, 0.72 + rnd() * 0.22, rnd() < 0.8 ? 1 : 4]);
  const boxes = C.lots.map(l => lotBox(l, 4)),
    clear = (x, z, gap) => out.every(t => Math.abs(t[0] - x) > gap || Math.abs(t[1] - z) > gap || Math.hypot(t[0] - x, t[1] - z) > gap),
    onLawn = (x, z, e) => [0, e, -e].every(d => cityMaskAt(x + d, z) === MK_LAWN && cityMaskAt(x, z + d) === MK_LAWN);
  C.uses.forEach((u, i) => {
    const b = C.blocks[i],
      grove = GROVES[u.use],
      near = boxes.filter(q => q[2] > b[0] && q[0] < b[2] && q[3] > b[1] && q[1] < b[3]),
      area = (b[2] - b[0]) * (b[3] - b[1]);
    if (u.use === 'plaza') for (const [x, z] of plazaTrees(b)) out.push([x, z, 0.8 + rnd() * 0.15, 1]);
    if (!grove) return;
    const own = out.length;
    for (let k = 0; k < (area / 1000) * grove.tries; k++) {
      const x = lerp(b[0] + 8, b[2] - 8, rnd()),
        z = lerp(b[1] + 8, b[3] - 8, rnd());
      if (
        onLawn(x, z, 1.6) &&
        !near.some(q => x > q[0] && x < q[2] && z > q[1] && z < q[3]) &&
        out.slice(own).every(t => Math.hypot(t[0] - x, t[1] - z) > grove.gap)
      )
        out.push([x, z, 0.8 + rnd() * grove.big, rnd() < grove.tall ? 0 : 1]);
    }
  });
  // loose trees in the gaps of the rim
  const B = ROADS.cityBox;
  for (let k = 0; k < 900; k++) {
    const s = rnd() * 4,
      u = rnd(),
      v = 4 + rnd() * 20,
      x = s < 1 ? B[0] + v : s < 2 ? B[2] - v : lerp(B[0], B[2], u),
      z = s < 1 || s < 2 ? lerp(B[1], B[3], u) : s < 3 ? B[1] + v : B[3] - v;
    if (onLawn(x, z, 2) && !boxes.some(b => x > b[0] && x < b[2] && z > b[1] && z < b[3]) && clear(x, z, 6))
      out.push([x, z, 0.8 + rnd() * 0.5, rnd() < 0.3 ? 0 : 1]);
  }
  return out;
}
// two avenues of trees along the open sides, one in each bed corner
function plazaTrees(b) {
  const out = [];
  for (let k = 0; k < 8; k++) for (const u of [9, 16]) out.push([b[0] + u, b[3] - 13 - k * 8.6]);
  for (let k = 1; k < 9; k++) out.push([b[0] + 16 + k * 8.6, b[3] - 9]);
  for (const q of plazaBeds(b))
    for (const [u, v] of [
      [0.25, 0.25],
      [0.75, 0.75],
    ])
      out.push([lerp(q[0], q[2], u), lerp(q[1], q[3], v), 1]);
  return out;
}

// draws with a builder b, everything in local axes: x along the kerb, z away from the road
class Street {
  constructor(b) {
    this.b = b;
  }
  mat(id, c, a, bb, cc) {
    this.b.mat(id, a, bb, cc);
    this.b.color(c[0], c[1], c[2], 1);
    return this.b;
  }
  box(x0, x1, y0, y1, z0, z1) {
    this.b.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0);
  }
  cyl(x, z, y0, y1, r0, r1, n) {
    this.b.cyl(x, y0, z, r0, y1, r1 === undefined ? r0 : r1, n || 8, false, true);
  }
  at(x, y, z, tx, tz, fn) {
    this.b.push(m4at(x, y, z, tx, tz, -tz, tx));
    fn();
    this.b.pop();
  }
  sign(name, x, y, z, w, h, glow, back) {
    const r = CITY.reg[name] || [0, 0, 1, 1],
      b = this.b;
    this.mat(CTM.SIGN, [0.2, 0.2, 0.2], glow || 0);
    if (back) b.quad(x + w / 2, y, z, x - w / 2, y, z, x - w / 2, y + h, z, x + w / 2, y + h, z, r[0], r[3], r[2], r[1]);
    else b.quad(x - w / 2, y, z, x + w / 2, y, z, x + w / 2, y + h, z, x - w / 2, y + h, z, r[0], r[3], r[2], r[1]);
  }
  // flat plate with n corners, picture on the front (+z), grey back
  plate(name, y, z, rad, n, rot) {
    const b = this.b,
      r = CITY.reg[name] || [0, 0, 1, 1],
      ring = (nz, zz) => {
        const c = b.v(0, y, zz, 0, 0, nz, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2),
          i0 = b.nv;
        for (let k = 0; k <= n; k++) {
          const a = rot + (k / n) * TAU,
            u = Math.cos(a),
            v = Math.sin(a);
          b.v(u * rad, y + v * rad, zz, 0, 0, nz, lerp(r[0], r[2], 0.5 + u * 0.485), lerp(r[3], r[1], 0.5 + v * 0.485));
        }
        for (let k = 0; k < n; k++) nz > 0 ? b.tri(c, i0 + k, i0 + k + 1) : b.tri(c, i0 + k + 1, i0 + k);
      };
    this.mat(CTM.SIGN, [0.3, 0.3, 0.3], 0);
    ring(1, z + 0.012);
    this.mat(CTM.PAINT, [0.3, 0.31, 0.32], 110, 150);
    ring(-1, z);
  }
  // ---- items, origin on the sidewalk ----
  lamp() {
    this.mat(CTM.PAINT, IRON, 100, 90);
    this.cyl(0, 0, 0, 0.5, 0.17, 0.13);
    this.cyl(0, 0, 0.5, 8.4, 0.095, 0.065);
    this.b.tube(
      [
        [0, 8.3, 0],
        [0, 8.75, -0.7],
        [0, 8.85, -2.3],
      ],
      0.045,
      6,
    );
    this.b.tube(
      [
        [0, 5, 0],
        [0, 5.2, 0.5],
        [0, 5.1, 0.9],
      ],
      0.03,
      5,
    );
    this.box(-0.16, 0.16, 8.78, 8.9, -3.0, -2.2);
    this.box(-0.13, 0.13, 5.0, 5.12, 0.8, 1.25);
    this.mat(CTM.GLOW, [1, 0.84, 0.6], 190);
    this.box(-0.12, 0.12, 8.73, 8.78, -2.95, -2.25);
    this.box(-0.1, 0.1, 4.96, 5.0, 0.84, 1.2);
    worldLight(this.b, 0, 8.55, -2.55, 28, 95, 76, 48, 2, 0, -1, 0, 0);
  }
  // slim post of the suburbs, arm over the road
  streetLamp() {
    this.mat(CTM.PAINT, [0.16, 0.17, 0.17], 100, 120);
    this.cyl(0, 0, -0.4, 0.4, 0.12, 0.1);
    this.cyl(0, 0, 0.4, 5.6, 0.065, 0.045);
    this.b.tube(
      [
        [0, 5.5, 0],
        [0, 5.8, -0.4],
        [0, 5.85, -1.5],
      ],
      0.032,
      5,
    );
    this.box(-0.12, 0.12, 5.78, 5.88, -2.0, -1.4);
    this.mat(CTM.GLOW, [1, 0.84, 0.6], 170);
    this.box(-0.09, 0.09, 5.75, 5.78, -1.95, -1.45);
    worldLight(this.b, 0, 5.60, -1.70, 22, 65, 53, 35, 2, 0, -1, 0, 0);
  }
  lantern() {
    this.mat(CTM.PAINT, IRON, 100, 90);
    this.cyl(0, 0, 0, 0.7, 0.16, 0.09);
    this.cyl(0, 0, 0.7, 3.9, 0.06, 0.045);
    this.cyl(0, 0, 3.9, 4.0, 0.05, 0.2);
    this.cyl(0, 0, 4.55, 4.85, 0.27, 0.03);
    this.mat(CTM.GLOW, [1, 0.8, 0.52], 125);
    this.cyl(0, 0, 4.0, 4.55, 0.16, 0.23);
    worldLight(this.b, 0, 4.25, 0, 17, 42, 33, 20, 0, 0, -1, 0, 0);
  }
  tree() {
    this.mat(CTM.PAINT, [0.05, 0.045, 0.04], 200, 30);
    this.box(-0.75, 0.75, 0, 0.02, -0.75, 0.75);
    this.mat(CTM.HEDGE, [0.05, 0.04, 0.025]);
    this.box(-0.42, 0.42, 0, 0.05, -0.42, 0.42);
  }
  bench() {
    const b = this.b;
    this.mat(CTM.PAINT, WOOD, 150);
    for (let k = 0; k < 4; k++) this.box(-0.9, 0.9, 0.44, 0.475, -0.28 + k * 0.13, -0.18 + k * 0.13);
    for (let k = 0; k < 3; k++)
      (b.quad(
        -0.9,
        0.58 + k * 0.13,
        0.27 + k * 0.03,
        0.9,
        0.58 + k * 0.13,
        0.27 + k * 0.03,
        0.9,
        0.68 + k * 0.13,
        0.295 + k * 0.03,
        -0.9,
        0.68 + k * 0.13,
        0.295 + k * 0.03,
      ),
        this.box(-0.9, 0.9, 0.58 + k * 0.13, 0.68 + k * 0.13, 0.22 + k * 0.03, 0.25 + k * 0.03));
    this.mat(CTM.PAINT, IRON, 100, 90);
    for (const x of [-0.75, 0.75]) {
      this.box(x - 0.03, x + 0.03, 0, 0.44, -0.25, -0.2);
      this.box(x - 0.03, x + 0.03, 0, 0.95, 0.24, 0.29);
      this.box(x - 0.03, x + 0.03, 0.62, 0.66, -0.27, 0.27);
    }
  }
  bin() {
    this.mat(CTM.PAINT, [0.03, 0.07, 0.05], 120, 40);
    this.cyl(0, 0, 0, 0.92, 0.23, 0.27, 12);
    this.mat(CTM.PAINT, [0.02, 0.02, 0.02], 120);
    this.cyl(0, 0, 0.92, 1.05, 0.28, 0.16, 12);
  }
  hydrant() {
    this.mat(CTM.PAINT, [0.42, 0.05, 0.02], 110);
    this.cyl(0, 0, 0, 0.08, 0.17, 0.17, 10);
    this.cyl(0, 0, 0.08, 0.6, 0.11, 0.11, 10);
    this.cyl(0, 0, 0.6, 0.76, 0.13, 0.03, 10);
    this.box(-0.22, 0.22, 0.4, 0.52, -0.05, 0.05);
    this.box(-0.06, 0.06, 0.36, 0.5, -0.2, 0);
  }
  planter() {
    this.mat(CTM.STONE, [0.3, 0.29, 0.27]);
    this.box(-0.8, 0.8, 0, 0.5, -0.32, 0.32);
    this.mat(CTM.HEDGE, LEAF);
    this.b.rbox(0, 0.68, 0, 1.45, 0.62, 0.52, 0.2, 1);
  }
  tub() {
    this.mat(CTM.PAINT, WOOD, 160);
    this.cyl(0, 0, 0, 0.42, 0.3, 0.36, 10);
    this.mat(CTM.HEDGE, LEAF);
    this.b.rbox(0, 0.66, 0, 0.62, 0.56, 0.62, 0.24, 1);
  }
  meter() {
    this.mat(CTM.PAINT, [0.2, 0.21, 0.22], 100, 180);
    this.cyl(0, 0, 0, 1.15, 0.035, 0.035, 6);
    this.mat(CTM.PAINT, [0.05, 0.09, 0.14], 90);
    this.b.rbox(0, 1.32, 0, 0.2, 0.36, 0.14, 0.06, 1);
  }
  rack() {
    this.mat(CTM.PAINT, STEEL, 80, 220);
    for (const x of [-0.8, 0, 0.8])
      this.b.tube(
        [
          [x, 0, -0.3],
          [x, 0.75, -0.3],
          [x, 0.85, 0],
          [x, 0.75, 0.3],
          [x, 0, 0.3],
        ],
        0.025,
        5,
      );
  }
  post() {
    this.mat(CTM.PAINT, [0.03, 0.08, 0.22], 90);
    this.box(-0.27, 0.27, 0.12, 1.12, -0.25, 0.25);
    this.box(-0.27, 0.27, 1.12, 1.22, -0.2, 0.2);
    this.box(-0.24, 0.24, 1.22, 1.29, -0.12, 0.12);
    this.mat(CTM.PAINT, [0.02, 0.02, 0.02], 120);
    this.box(-0.2, 0.2, 0.92, 0.97, 0.25, 0.262);
    this.box(-0.22, 0.22, 0, 0.12, -0.2, 0.2);
  }
  news() {
    for (const [x, c] of [
      [-0.55, [0.35, 0.04, 0.03]],
      [0, [0.04, 0.12, 0.28]],
      [0.55, [0.38, 0.25, 0.03]],
    ]) {
      this.mat(CTM.PAINT, c, 100);
      this.box(x - 0.23, x + 0.23, 0.3, 1.15, -0.2, 0.2);
      this.mat(CTM.PAINT, IRON, 100, 60);
      this.box(x - 0.19, x + 0.19, 0, 0.3, -0.16, 0.16);
      this.mat(CTM.GLASS, [0.12, 0.13, 0.14]);
      this.box(x - 0.18, x + 0.18, 0.62, 1.05, 0.2, 0.21);
    }
  }
  phone() {
    this.mat(CTM.PAINT, [0.3, 0.32, 0.33], 90, 150);
    this.cyl(0, 0, 0, 2.2, 0.05, 0.05, 6);
    this.box(-0.4, 0.4, 2.2, 2.32, -0.35, 0.35);
    this.mat(CTM.GLASS, [0.2, 0.26, 0.28]);
    for (const x of [-0.39, 0.37]) this.box(x, x + 0.02, 0.8, 2.2, -0.3, 0.3);
    this.mat(CTM.PAINT, [0.02, 0.02, 0.025], 80);
    this.box(-0.15, 0.15, 1.05, 1.6, -0.06, 0.16);
    this.sign('po' + 5, 0, 1.62, 0.3, 0.38, 0.5, 20);
  }
  bollard() {
    this.mat(CTM.PAINT, IRON, 100, 90);
    this.cyl(0, 0, 0, 0.95, 0.075, 0.065, 8);
    this.mat(CTM.PAINT, [0.5, 0.5, 0.47], 90);
    this.cyl(0, 0, 0.78, 0.84, 0.076, 0.075, 8);
  }
  shelter() {
    this.mat(CTM.PAINT, [0.05, 0.055, 0.06], 90, 150);
    for (const x of [-2, 2]) for (const z of [-0.55, 0.65]) this.box(x - 0.04, x + 0.04, 0, 2.45, z - 0.04, z + 0.04);
    this.box(-2.25, 2.25, 2.45, 2.57, -0.95, 0.85);
    this.mat(CTM.GLASS, [0.17, 0.22, 0.23]);
    this.box(-1.96, 1.96, 0.25, 2.3, 0.64, 0.66);
    this.box(-2.01, -1.99, 0.25, 2.3, -0.5, 0.6);
    this.mat(CTM.PAINT, WOOD, 140);
    this.box(-1.5, 0.9, 0.44, 0.5, 0.15, 0.52);
    this.mat(CTM.PAINT, IRON, 100, 90);
    this.box(-1.2, -1.14, 0, 0.44, 0.2, 0.48);
    this.box(0.5, 0.56, 0, 0.44, 0.2, 0.48);
    this.mat(CTM.PAINT, [0.05, 0.055, 0.06], 90, 150);
    this.box(1.94, 2.06, 0.3, 2.2, -0.55, 0.62);
    const r = CITY.reg['po2'] || [0, 0, 1, 1];
    this.mat(CTM.SIGN, [0, 0, 0], 60);
    this.b.quad(1.93, 0.4, -0.5, 1.93, 0.4, 0.57, 1.93, 2.1, 0.57, 1.93, 2.1, -0.5, r[0], r[3], r[2], r[1]);
    this.b.quad(2.07, 0.4, 0.57, 2.07, 0.4, -0.5, 2.07, 2.1, -0.5, 2.07, 2.1, 0.57, r[0], r[3], r[2], r[1]);
    this.mat(CTM.GLOW, [0.95, 0.97, 1], 110);
    this.box(-1.9, 1.9, 2.42, 2.45, -0.1, 0.1);
    worldLight(this.b, 0, 2.32, 0, 11, 18, 19, 20, 2, 0, -1, 0, 0);
    this.mat(CTM.PAINT, STEEL, 90, 180);
    this.cyl(-2.9, -0.8, 0, 2.9, 0.035, 0.035, 6);
    this.b.push(m4at(-2.9, 0, -0.8, 0, 1, -1, 0));
    this.sign('bus', 0, 2.35, 0.04, 0.5, 0.5);
    this.sign('bus', 0, 2.35, -0.04, 0.5, 0.5, 0, true);
    this.b.pop();
  }
  // ---- traffic lights ----
  // housing with three lamps, faces +z, axis = travel axis it controls, sig = cycle offset
  head(axis, sig) {
    const b = this.b;
    this.mat(CTM.PAINT, SIGNAL_BLACK, 225);
    this.box(-0.19, 0.19, -0.56, 0.56, -0.12, 0.12);
    this.box(-0.28, 0.28, -0.65, 0.65, -0.14, -0.12);
    for (let k = 0; k < 3; k++) {
      const y = 0.36 - k * 0.36;
      b.mat(CTM.SIGNAL, k, axis * 255, sig);
      b.quad(-0.15, y - 0.15, 0.125, 0.15, y - 0.15, 0.125, 0.15, y + 0.15, 0.125, -0.15, y + 0.15, 0.125);
      this.mat(CTM.PAINT, SIGNAL_BLACK, 225);
      this.box(-0.17, 0.17, y + 0.155, y + 0.175, 0.12, 0.34);
      for (const s of [-1, 1]) this.box(s * 0.165 - 0.01, s * 0.165 + 0.01, y - 0.02, y + 0.17, 0.12, 0.3);
    }
  }
  walkHead(axis, sig) {
    const b = this.b;
    this.mat(CTM.PAINT, SIGNAL_BLACK, 225);
    this.box(-0.17, 0.17, -0.34, 0.34, -0.1, 0.1);
    [4, 3].forEach((k, i) => {
      const y = 0.165 - i * 0.33;
      b.mat(CTM.SIGNAL, k, axis * 255, sig);
      b.quad(-0.14, y - 0.14, 0.105, 0.14, y - 0.14, 0.105, 0.14, y + 0.14, 0.105, -0.14, y + 0.14, 0.105);
    });
  }
  // mast on the far right corner of one approach: z looks back at the traffic, the arm reaches out along -x
  mast(hw, lanes, axis, sig, street) {
    const L = hw + 2.4 - lanes[0] + 0.5;
    this.mat(CTM.PAINT, IRON, 100, 90);
    this.cyl(0, 0, 0, 0.6, 0.2, 0.16, 10);
    this.cyl(0, 0, 0.6, 7.2, 0.14, 0.1, 10);
    this.b.tube(
      [
        [0, 6.2, 0],
        [-L * 0.4, 6.45, 0],
        [-L, 6.5, 0],
      ],
      0.065,
      6,
    );
    for (const q of lanes) {
      this.b.push(m4at(q - hw - 2.4, 5.75, 0.16, 1, 0, 0, 1));
      this.head(axis, sig);
      this.b.pop();
    }
    this.b.push(m4at(0, 3.4, 0.28, 1, 0, 0, 1));
    this.head(axis, sig);
    this.b.pop();
    if (street) {
      this.mat(CTM.PAINT, [0.1, 0.1, 0.1], 90);
      this.box(-3.2, -1.0, 5.62, 6.02, -0.02, 0.02);
      this.sign(street, -2.1, 5.64, 0.03, 2.14, 0.36);
      this.sign(street, -2.1, 5.64, -0.03, 2.14, 0.36, 0, true);
    }
  }
  // ---- cafe terrace, origin at the shop front ----
  table(x, z, umb, col) {
    const seat = [
      [0.13, 0.075, 0.04],
      [0.035, 0.035, 0.038],
      [0.32, 0.3, 0.26],
    ][Math.floor(col[1] * 97) % 3];
    this.mat(CTM.PAINT, [0.12, 0.11, 0.1], 70, 120);
    this.cyl(x, z, 0, 0.03, 0.22, 0.2, 8);
    this.cyl(x, z, 0.03, 0.72, 0.03, 0.03, 5);
    this.mat(CTM.PAINT, WOOD, 90);
    this.cyl(x, z, 0.72, 0.75, 0.34, 0.34, 10);
    for (const s of [-1, 1]) {
      const u = x + s * 0.62;
      this.mat(CTM.PAINT, seat, 120);
      this.box(u - 0.2, u + 0.2, 0.43, 0.46, z - 0.2, z + 0.2);
      this.box(u + s * 0.18 - 0.015, u + s * 0.18 + 0.015, 0.46, 0.86, z - 0.19, z + 0.19);
      this.mat(CTM.PAINT, IRON, 100, 100);
      for (const [a, c] of [
        [-0.17, -0.17],
        [0.17, -0.17],
        [-0.17, 0.17],
        [0.17, 0.17],
      ])
        this.cyl(u + a, z + c, 0, 0.43, 0.014, 0.014, 3);
    }
    if (umb) {
      this.mat(CTM.PAINT, WOOD, 120);
      this.cyl(x, z, 0.75, 2.5, 0.025, 0.025, 6);
      this.mat(
        CTM.AWNING,
        col.map(v => v * 0.7 + 0.05),
        0,
      );
      const b = this.b,
        n = 8,
        R = 1.35,
        tip = b.v(x, 2.75, z, 0, 1, 0, 0, 0),
        i0 = b.nv;
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * TAU;
        b.v(x + Math.cos(a) * R, 2.25, z + Math.sin(a) * R, Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4, k, 1);
      }
      for (let k = 0; k < n; k++) {
        b.tri(tip, i0 + k + 1, i0 + k);
        b.tri(tip, i0 + k, i0 + k + 1);
      }
    }
  }
  terrace(q) {
    const n = Math.floor((q.W - 0.6) / 1.9);
    for (let k = 0; k < n; k++) this.table(q.x + 0.3 + ((k + 0.5) * (q.W - 0.6)) / n, 1.05, k % 2 === 0, q.col);
  }
  // ---- big pieces ----
  fountain(r, tiers) {
    const b = this.b;
    this.mat(CTM.STONE, [0.42, 0.4, 0.36]);
    const ring = (ra, rb, y0, y1, n) => {
      b.cyl(0, y0, 0, ra, y1, ra, n, false, false);
      const i0 = b.nv;
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * TAU,
          c = Math.cos(a),
          s = Math.sin(a);
        b.v(c * ra, y1, s * ra, 0, 1, 0, 0, 0);
        b.v(c * rb, y1, s * rb, 0, 1, 0, 0, 0);
        b.v(c * rb, y1, s * rb, -c, 0, -s, 0, 0);
        b.v(c * rb, y0, s * rb, -c, 0, -s, 0, 0);
      }
      for (let k = 0; k < n; k++) {
        const i = i0 + k * 4;
        b.quadI(i, i + 1, i + 5, i + 4);
        b.quadI(i + 2, i + 3, i + 7, i + 6);
      }
    };
    ring(r, r - 0.45, 0, 0.55, 40);
    if (tiers) {
      b.cyl(0, 0, 0, 0.9, 1.5, 0.35, 16, false, false);
      b.cyl(0, 1.5, 0, 0.4, 1.75, 1.9, 20, false, true);
      ring(1.95, 1.7, 1.7, 1.95, 24);
      b.cyl(0, 1.7, 0, 0.3, 3, 0.18, 12, false, true);
      b.cyl(0, 3, 0, 0.2, 3.2, 0.8, 16, false, true);
    }
    this.mat(CTM.WATER, [0.03, 0.06, 0.065]);
    b.cyl(0, 0.3, 0, r - 0.45, 0.4, r - 0.45, 40, false, true);
    if (tiers) {
      b.cyl(0, 1.8, 0, 1.72, 1.88, 1.72, 24, false, true);
      this.mat(CTM.PAINT, [0.6, 0.66, 0.68], 60);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU,
          c = Math.cos(a),
          s = Math.sin(a);
        b.tube(
          [
            [c * 1.9, 1.9, s * 1.9],
            [c * 2.25, 1.6, s * 2.25],
            [c * 2.4, 0.4, s * 2.4],
          ],
          0.02,
          4,
        );
      }
    }
  }
  hedge(x0, x1, z0, z1, h) {
    this.mat(CTM.HEDGE, LEAF);
    this.b.rbox((x0 + x1) / 2, h / 2, (z0 + z1) / 2, x1 - x0, h, z1 - z0, 0.18, 1);
  }
  bandstand() {
    const b = this.b;
    this.mat(CTM.STONE, [0.4, 0.38, 0.34]);
    b.cyl(0, 0, 0, 4.2, 0.6, 4.2, 8, false, true);
    b.cyl(0, 0, 0, 4.9, 0.3, 4.9, 8, false, true);
    this.mat(CTM.PAINT, [0.55, 0.55, 0.5], 110);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      this.cyl(Math.cos(a) * 3.8, Math.sin(a) * 3.8, 0.6, 3.6, 0.09, 0.08, 8);
    }
    b.cyl(0, 3.6, 0, 4.4, 3.8, 4.4, 8, true, true);
    this.mat(CTM.PAINT, [0.07, 0.17, 0.14], 130, 60);
    b.cyl(0, 3.8, 0, 4.7, 5.6, 0.3, 8, true, true);
    b.cyl(0, 5.6, 0, 0.12, 6.5, 0.02, 6, false, true);
  }
  // market stall: striped canopy over a table with crates of fruit
  stall(k) {
    const b = this.b;
    this.mat(CTM.PAINT, [0.3, 0.3, 0.29], 110, 120);
    for (const x of [-1.5, 1.5]) for (const z of [-1, 1]) this.box(x - 0.025, x + 0.025, 0, z > 0 ? 2.2 : 2.6, z - 0.025, z + 0.025);
    this.mat(
      CTM.AWNING,
      [
        [0.3, 0.05, 0.04],
        [0.05, 0.14, 0.1],
        [0.06, 0.1, 0.2],
        [0.38, 0.24, 0.05],
      ][k % 4],
      40,
    );
    b.quad(-1.65, 2.15, 1.35, 1.65, 2.15, 1.35, 1.65, 2.65, -1.1, -1.65, 2.65, -1.1, 0, 0, 3.3, 2.5);
    b.quad(1.65, 2.15, 1.35, -1.65, 2.15, 1.35, -1.65, 2.65, -1.1, 1.65, 2.65, -1.1, 0, 0, 3.3, 2.5);
    b.quad(-1.65, 1.93, 1.36, 1.65, 1.93, 1.36, 1.65, 2.15, 1.36, -1.65, 2.15, 1.36, 0, 0, 3.3, 0.2);
    this.mat(CTM.PAINT, WOOD, 150);
    this.box(-1.5, 1.5, 0.72, 0.78, -0.5, 0.9);
    this.box(-1.45, 1.45, 0.1, 0.72, 0.82, 0.86);
    for (let i = 0; i < 6; i++) {
      const x = -1.22 + (i % 3) * 1.22,
        z = i > 2 ? 0.02 : 0.52;
      this.mat(CTM.PAINT, [0.3, 0.2, 0.11], 160);
      this.box(x - 0.5, x + 0.5, 0.78, 0.94, z - 0.23, z + 0.23);
      this.mat(
        CTM.HEDGE,
        [
          [0.42, 0.07, 0.03],
          [0.45, 0.25, 0.03],
          [0.14, 0.24, 0.05],
          [0.3, 0.05, 0.12],
          [0.4, 0.34, 0.1],
          [0.08, 0.16, 0.05],
        ][(i + k) % 6],
      );
      b.rbox(x, 0.95, z, 0.92, 0.16, 0.4, 0.07, 1);
    }
  }
  kiosk() {
    this.mat(CTM.PAINT, [0.05, 0.13, 0.11], 110);
    this.box(-1.8, 1.8, 0, 0.95, -1.2, 1.2);
    this.box(-1.8, 1.8, 2.4, 2.75, -1.2, 1.2);
    for (const x of [-1.8, 1.65]) this.box(x, x + 0.15, 0.95, 2.4, -1.2, 1.2);
    this.mat(CTM.GLOW, [1, 0.72, 0.42], 11);
    this.box(-1.6, 1.6, 0.95, 2.4, -0.3, -0.2);
    this.mat(CTM.PAINT, WOOD, 120);
    for (const y of [1.3, 1.75]) this.box(-1.6, 1.6, y, y + 0.04, -0.55, 0.05);
    this.mat(CTM.AWNING, [0.45, 0.06, 0.04], 40);
    for (const s of [1, -1]) {
      const b = this.b;
      b.quad(-2, 2.35, s * 2.1, 2, 2.35, s * 2.1, 2, 2.78, s * 1.2, -2, 2.78, s * 1.2, 0, 0, 4, 1);
      b.quad(2, 2.35, s * 2.1, -2, 2.35, s * 2.1, -2, 2.78, s * 1.2, 2, 2.78, s * 1.2, 4, 0, 0, 1);
    }
    this.sign('news', 0.6, 1.0, 1.21, 1.9, 1.05, 30);
  }
}

// ---- placement ----
// what a car hits on the sidewalk: radius, breaks off or not, offsets along the kerb. trees come with the vegetation
const ITEM_SOLID = {
  lamp: { r: 0.15 },
  lantern: { r: 0.13 },
  hydrant: { r: 0.18 },
  bollard: { r: 0.1 },
  post: { r: 0.3 },
  planter: { r: 0.34, at: [-0.45, 0.45] },
  shelter: { r: 0.3, at: [-1.7, -0.6, 0.6, 1.7] },
  phone: { r: 0.4 },
  tub: { r: 0.32 },
  bench: { r: 0.4, soft: true, at: [-0.5, 0.5] },
  bin: { r: 0.27, soft: true },
  meter: { r: 0.1, soft: true },
  rack: { r: 0.35, soft: true, at: [-0.5, 0.5] },
  news: { r: 0.3, soft: true, at: [-0.5, 0.5] },
};
function itemSolid(q, v0, v1) {
  const I = ITEM_SOLID[q.item];
  if (!I) return;
  for (const u of I.at || [0]) solidAdd(q.x + q.tx * u, q.z + q.tz * u, I.r, I.soft ? SOLID_SOFT : SOLID_FIRM, { v0, v1 });
}
function streetFurniture(b, done, cafes) {
  const S = new Street(b),
    y = ROADS.city.curbY,
    byRoad = new Map();
  for (const q of cityItems()) (byRoad.get(q.ri) || byRoad.set(q.ri, []).get(q.ri)).push(q);
  for (const L of byRoad.values()) {
    for (const q of L) {
      const v0 = b.nv;
      S.at(q.x, y, q.z, q.tx, q.tz, () => S[q.item]());
      itemSolid(q, v0, b.nv);
    }
    done(250);
  }
  for (const q of cafes) {
    b.push(q.m);
    S.terrace(q);
    b.pop();
    done(170);
  }
}
function trafficLights(b, done) {
  const S = new Street(b),
    y = ROADS.city.curbY;
  ROADS.junctions.forEach((J, j) => {
    if (!J.city) return;
    for (const a of J.arms) {
      const f = armFrame(a),
        px = Math.abs(f.tx) > 0.5,
        cross = J.arms.map(armFrame).filter(q => Math.abs(q.tx * f.tx + q.tz * f.tz) < 0.5),
        perp = Math.max(...cross.map(q => q.hw)),
        axis = px ? 0 : 1,
        rx = f.tz,
        rz = -f.tx; // right of the traffic coming in
      if (J.sig >= 0) {
        const d = f.hw + 2.4,
          e = perp + 2.4;
        solidAdd(J.x + rx * d - f.tx * e, J.z + rz * d - f.tz * e, 0.18, SOLID_FIRM);
        S.at(J.x + rx * d - f.tx * e, y, J.z + rz * d - f.tz * e, rx, rz, () => S.mast(f.hw, f.r.lanes, axis, J.sig, 'st:' + cross[0].r.name));
        for (const s of [-1, 1]) {
          const u = 2.3 + 1.9,
            x = f.x + f.tx * u - f.tz * s * (f.hw + 0.7),
            z = f.z + f.tz * u + f.tx * s * (f.hw + 0.7);
          solidAdd(x, z, 0.08, SOLID_FIRM);
          S.at(x, y, z, -f.tx * s, -f.tz * s, () => {
            S.mat(CTM.PAINT, IRON, 100, 90);
            S.cyl(0, 0, 0, 3, 0.06, 0.05, 8);
            b.push(m4at(0, 2.5, 0.16, 1, 0, 0, 1));
            S.walkHead(1 - axis, J.sig);
            b.pop();
          });
        }
      } else if (
        J.arms.length > 2 &&
        isStreet(f.r) &&
        f.hw < perp + 1 &&
        !J.arms.some(q => q !== a && Math.abs(armFrame(q).tx * f.tx + armFrame(q).tz * f.tz) > 0.9)
      )
        S.at(f.x + f.tx * 5.4 + rx * (f.hw + 0.6), y, f.z + f.tz * 5.4 + rz * (f.hw + 0.6), rx, rz, () => {
          S.mat(CTM.PAINT, STEEL, 100, 170);
          S.cyl(0, 0, 0, 2.9, 0.035, 0.035, 6);
          S.plate('stop', 2.6, 0.045, 0.38, 8, PI / 8);
        });
    }
    done(420);
  });
}
function cityParkBuild(b, done) {
  const S = new Street(b),
    y = ROADS.city.curbY;
  ROADS.city.uses.forEach((u, i) => {
    const q = ROADS.city.blocks[i],
      cx = (q[0] + q[2]) / 2,
      cz = (q[1] + q[3]) / 2,
      hx = (q[2] - q[0]) / 2 - CITY_SW - 0.9,
      hz = (q[3] - q[1]) / 2 - CITY_SW - 0.9;
    if (u.use === 'park') {
      S.at(cx, y, cz, 1, 0, () => S.fountain(6.5, true));
      ROADS.aabbs.push([cx - 5.2, cz - 5.2, cx + 5.2, cz + 5.2]);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          S.at(cx, y, cz, 1, 0, () => {
            const a = sx > 0 ? 4 : -hx,
              c = sx > 0 ? hx : sz > 0 ? -11.4 : -4, // gap for the kiosk
              d = sz > 0 ? 4 : -hz,
              e = sz > 0 ? hz : -4;
            S.hedge(a, c, sz * hz - 0.35, sz * hz + 0.35, 0.95);
            S.hedge(sx * hx - 0.35, sx * hx + 0.35, d, e, 0.95);
          });
      for (let k = 0; k < 12; k++) {
        const t = ((k + 0.5) / 12) * TAU,
          r = PARK_RING - 1.4;
        if (k % 3 === 1) continue;
        S.at(cx + Math.cos(t) * r, y, cz + Math.sin(t) * r, Math.sin(t), -Math.cos(t), () => (k % 3 ? S.bench() : S.lantern()));
      }
      for (const [x, z] of [
        [2.6, 26],
        [-2.6, 38],
        [2.6, 48],
        [-2.6, -26],
        [2.6, -38],
        [-2.6, -48],
      ]) {
        S.at(cx + x, y, cz + z, 0, Math.sign(-x), () => S.bench());
        S.at(cx - x, y, cz + z + 3, 0, Math.sign(x), () => S.lantern());
        S.at(cx + z * 0.95, y, cz + x, Math.sign(x), 0, () => S.bench());
        S.at(cx + z * 0.95 + 3, y, cz - x, Math.sign(-x), 0, () => S.lantern());
      }
      S.at(cx + 30, y, cz - 32, 1, 0, () => S.bandstand());
      ROADS.aabbs.push([cx + 25.4, cz - 36.6, cx + 34.6, cz - 27.4]);
      S.at(cx - 7.7, y, cz + hz - 0.4, 1, 0, () => S.kiosk());
      ROADS.aabbs.push([cx - 9.5, cz + hz - 1.6, cx - 5.9, cz + hz + 0.8]);
      done(380);
    }
    if (u.use === 'plaza') {
      plazaBuild(b, S, q);
      done(380);
    }
    if (BLOCK_PROPS[u.use]) BLOCK_PROPS[u.use](S, q, done);
  });
  for (const f of ROADS.city.floors)
    if (f.use === 'petrol') petrolStation(b, S, f, done);
    else parkingLot(b, S, f, done);
}
function plazaBuild(b, S, q) {
  const y = ROADS.city.curbY,
    px = q[0] + PLAZA.cx,
    pz = q[3] - PLAZA.cz,
    cut = 23,
    solid = (x, z, a, c) => ROADS.aabbs.push([x - a, z - c, x + a, z + c]);
  b.mat(CTM.GROUND, 1);
  b.color(0.36, 0.34, 0.31);
  b.quad(q[0] + 5, y + 0.004, q[3] - 5, q[2] - cut, y + 0.004, q[3] - 5, q[2] - cut, y + 0.004, q[1] + cut, q[0] + 5, y + 0.004, q[1] + cut);
  // round fountain on two steps with a bronze ribbon
  S.at(px, y, pz, 1, 0, () => {
    S.mat(CTM.STONE, [0.4, 0.38, 0.34]);
    b.cyl(0, 0, 0, 10.4, 0.16, 10.4, 48, false, true);
    b.cyl(0, 0.16, 0, 9.4, 0.32, 9.4, 48, false, true);
    b.push(m4at(0, 0.32, 0, 1, 0, 0, 1));
    S.fountain(8, false);
    b.pop();
    S.mat(CTM.STONE, [0.3, 0.3, 0.31]);
    S.box(-1.1, 1.1, 0, 1.7, -1.1, 1.1);
    S.mat(CTM.PAINT, [0.45, 0.2, 0.06], 40, 235);
    const P = [];
    for (let k = 0; k <= 40; k++) {
      const t = k / 40;
      P.push([Math.cos(t * TAU * 1.5) * (1.7 - t * 0.9), 1.7 + t * 6.2, Math.sin(t * TAU * 1.5) * (1.7 - t * 0.9)]);
    }
    b.tube(P, 0.22, 10);
  });
  solid(px, pz, 6.6, 6.6);
  // low walls to sit on around the beds, open towards the fountain
  for (const [x0, z0, x1, z1] of plazaBeds(q)) {
    S.at(0, y, 0, 1, 0, () => {
      const zi = Math.abs(z0 - pz) > Math.abs(z1 - pz) ? z0 : z1,
        xi = Math.abs(x0 - px) > Math.abs(x1 - px) ? x0 : x1;
      S.mat(CTM.STONE, [0.38, 0.36, 0.33]);
      S.box(x0, x1, 0, 0.46, zi - 0.25, zi + 0.25);
      S.box(xi - 0.25, xi + 0.25, 0, 0.46, z0, z1);
      const zo = zi === z0 ? 1 : -1,
        xo = xi === x0 ? 1 : -1;
      S.hedge(x0 + 0.6, x1 - 0.6, Math.min(zi + zo * 0.4, zi + zo * 1.2), Math.max(zi + zo * 0.4, zi + zo * 1.2), 0.8);
      S.hedge(Math.min(xi + xo * 0.4, xi + xo * 1.2), Math.max(xi + xo * 0.4, xi + xo * 1.2), z0 + 1.4, z1 - 1.4, 0.8);
    });
  }
  for (const [x, z, bed] of plazaTrees(q)) if (!bed) S.at(x, y, z, 1, 0, () => S.tree());
  for (let k = 0; k < 12; k++) {
    const t = ((k + 0.5) / 12) * TAU;
    if (k % 3 !== 1) S.at(px + Math.cos(t) * 12.6, y, pz + Math.sin(t) * 12.6, Math.sin(t), -Math.cos(t), () => (k % 3 ? S.bench() : S.lantern()));
  }
  for (let k = 0; k < 7; k++) S.at(q[0] + 12.5, y, q[3] - 17.3 - k * 8.6, 0, k & 1 ? 1 : -1, () => S.bench());
  // market stalls along the east shops, terrace under the north shops
  for (let k = 0; k < 8; k++) {
    const x = q[2] - cut - 9,
      z = q[3] - 14 - k * 7.4;
    S.at(x, y, z, 0, 1, () => S.stall(k));
    solid(x, z, 1.2, 1.7);
  }
  for (const [x, z] of [
    [q[0] + 27, q[1] + cut + 11],
    [q[2] - 40, q[1] + cut + 11],
  ]) {
    S.at(x, y, z, 1, 0, () => S.kiosk());
    solid(x, z, 1.8, 1.2);
  }
  for (let k = 0; k < 20; k++) {
    const x = q[0] + 14 + (k % 10) * 6.6 + (k > 9 ? 2 : 0),
      z = q[1] + cut + (k > 9 ? 6.4 : 3);
    S.at(x, y, z, 1, 0, () =>
      S.table(
        0,
        0,
        k % 3 !== 0,
        [
          [0.42, 0.36, 0.24],
          [0.24, 0.05, 0.04],
          [0.05, 0.12, 0.1],
        ][k % 3],
      ),
    );
  }
  for (let k = 0; k < 3; k++) S.at(q[0] + 30 + k * 7, y, q[3] - 4.2, 1, 0, () => S.flag(k));
}
function petrolStation(b, S, f, done) {
  const cy = ROADS.cy,
    w = f.x1 - f.x0,
    d = f.z1 - f.z0,
    cx = f.x0 + w * 0.5 - 1,
    cz = f.z0 + 18.5;
  b.mat(CTM.GROUND, 4);
  b.color(0.27, 0.265, 0.25);
  flatPoly(b, floorShape(f), cy + 0.012);
  S.at(cx, cy, cz, 1, 0, () => {
    const red = [0.42, 0.03, 0.02];
    S.mat(CTM.PAINT, [0.55, 0.55, 0.54], 90, 40);
    S.box(-12, 12, 5.1, 5.35, -6, 6);
    S.mat(CTM.PAINT, red, 60);
    S.box(-12.1, 12.1, 5.2, 6.15, 5.95, 6.1);
    S.box(-12.1, 12.1, 5.2, 6.15, -6.1, -5.95);
    S.box(-12.1, -11.95, 5.2, 6.15, -6, 6);
    S.box(11.95, 12.1, 5.2, 6.15, -6, 6);
    for (const s of [1, -1])
      S.at(0, 0, 0, s, 0, () => {
        S.sign('fuel', -9.5, 5.24, 6.12, 0.86, 0.86, 80);
        S.mat(CTM.GLOW, [1, 0.96, 0.9], 150);
        S.box(-8.4, 11.6, 5.3, 5.38, 6.1, 6.13);
      });
    S.mat(CTM.GLOW, [1, 0.97, 0.92], 185);
    for (const x of [-8, -2.7, 2.7, 8]) for (const z of [-3, 3]) S.box(x - 0.6, x + 0.6, 5.06, 5.1, z - 0.6, z + 0.6);
    worldLight(b, -5.5, 4.88, 0, 24, 68, 71, 74, 2, 0, -1, 0, 0);
    worldLight(b, 5.5, 4.88, 0, 24, 68, 71, 74, 2, 0, -1, 0, 0);
    for (const x of [-6, 6]) {
      S.mat(CTM.STONE, [0.4, 0.39, 0.36]);
      S.box(x - 0.7, x + 0.7, 0, 0.18, -4.6, 4.6);
      S.mat(CTM.PAINT, [0.5, 0.5, 0.5], 90, 100);
      for (const z of [-4, 4]) S.box(x - 0.16, x + 0.16, 0, 5.1, z - 0.16, z + 0.16);
      for (const z of [-1.8, 1.8]) {
        S.mat(CTM.PAINT, [0.5, 0.5, 0.49], 80);
        S.box(x - 0.36, x + 0.36, 0.18, 1.0, z - 0.55, z + 0.55);
        S.mat(CTM.PAINT, red, 70);
        S.box(x - 0.38, x + 0.38, 1.0, 1.95, z - 0.57, z + 0.57);
        for (const s of [-1, 1]) {
          S.mat(CTM.GLOW, [0.5, 0.75, 0.9], 60);
          S.box(x + s * 0.385 - 0.005, x + s * 0.385 + 0.005, 1.35, 1.8, z - 0.35, z + 0.35);
          S.mat(CTM.PAINT, [0.015, 0.015, 0.015], 140);
          b.tube(
            [
              [x + s * 0.4, 1.2, z + 0.5],
              [x + s * 0.55, 0.5, z + 0.62],
              [x + s * 0.42, 0.85, z + 0.35],
            ],
            0.022,
            5,
          );
        }
      }
      ROADS.aabbs.push([cx + x - 0.7, cz - 4.6, cx + x + 0.7, cz + 4.6]);
    }
  });
  // cashier shop at the back
  const lot = { x: f.x0 + 7, z: f.z0 + 8, nx: 0, nz: 1, w: 24, d: 7.4 };
  S.at(lot.x, cy, lot.z, 1, 0, () => {
    S.mat(CTM.PAINT, [0.5, 0.5, 0.48], 110);
    S.box(0, 24, 3.4, 4.3, -7.4, 0.1);
    S.box(0, 0.5, 0, 3.4, -7.4, 0);
    S.box(23.5, 24, 0, 3.4, -7.4, 0);
    S.mat(CTM.PAINT, [0.42, 0.03, 0.02], 60);
    S.box(-0.05, 24.05, 3.55, 3.9, 0.1, 0.16);
    for (const [a, w2] of [
      [0.5, 11.5],
      [12, 11.5],
    ]) {
      b.mat(CTM.SHOP, ST_GROCERY, 115, 90 + a);
      b.color(1, 1, 1);
      b.quad(a, 0.2, 0, a + w2, 0.2, 0, a + w2, 3.2, 0, a, 3.2, 0, 0, 0.2, w2, 3.2);
    }
    S.mat(CTM.PAINT, [0.05, 0.05, 0.05], 90, 120);
    for (let k = 0; k <= 10; k++) S.box(0.5 + k * 2.3 - 0.03, 0.5 + k * 2.3 + 0.03, 0, 3.4, 0, 0.07);
    S.box(0.5, 23.5, 0, 0.2, 0, 0.08);
    S.box(0.5, 23.5, 3.2, 3.4, 0, 0.08);
    S.mat(CTM.WALL, [0.5, 0.48, 0.44], WALL.STUCCO);
    b.quad(24, 0, -7.4, 0, 0, -7.4, 0, 3.4, -7.4, 24, 3.4, -7.4, 0, 0, 24, 3.4);
  });
  ROADS.aabbs.push(lotBox(lot));
  S.at(f.x1 - 1.6, ROADS.city.curbY, f.z1 - 3.2 - 6, 0, -1, () => {
    S.mat(CTM.PAINT, [0.42, 0.03, 0.02], 70);
    S.box(-0.8, 0.8, 0, 6.4, -0.16, 0.16);
    for (const s of [1, -1])
      S.at(0, 0, 0, s, 0, () => {
        S.sign('fuel', 0, 4.7, 0.17, 1.4, 1.4, 70);
        S.sign('prices', 0, 2.9, 0.17, 1.4, 1.6, 90);
      });
  });
  done(420);
}
const floorShape = f =>
  roundChain(
    [
      [f.x0, f.z0, 0],
      [f.x1, f.z0, 0],
      [f.x1, f.z1, CITY_R],
      [f.x0, f.z1, 0],
    ],
    true,
    0,
    7,
  );
function parkingLot(b, S, f, done) {
  const cy = ROADS.cy,
    q = (x0, x1, z0, z1, u0, u1, v0, v1, dy) => {
      b.mat(CTM.GROUND, 2);
      b.color(1, 1, 1);
      b.quad(x0, cy + dy, z1, x1, cy + dy, z1, x1, cy + dy, z0, x0, cy + dy, z0, u0, v1, u1, v0);
    };
  b.mat(CTM.GROUND, 4);
  b.color(0.13, 0.13, 0.13);
  flatPoly(b, floorShape(f), cy + 0.008);
  for (const [x, , k0, n] of f.rows) {
    const z0 = f.z0 + 0.65 + k0 * BAY_W;
    q(f.x0 + x, f.x0 + x + BAY_L, z0, z0 + n * BAY_W, 0, BAY_L, 0, n * BAY_W, 0.014);
  }
  S.at(f.x0 + 30, cy, f.z1 - 1.6, 1, 0, () => {
    S.mat(CTM.PAINT, STEEL, 100, 170);
    S.cyl(0, 0, 0, 3.4, 0.05, 0.05, 6);
    S.sign('park', 0, 2.5, 0.06, 0.9, 0.9, 40);
    S.sign('park', 0, 2.5, -0.06, 0.9, 0.9, 40, true);
  });
  for (const [x] of f.rows.filter((_, k) => k % 2)) S.at(f.x0 + x + BAY_L + 0.1, cy, f.z0 + 20, 1, 0, () => S.lamp());
  done(320);
}
// ---- country roads: lamps on the city ramp, bend markers, rails, gantries ----
function roadsideBuild(b, done) {
  const S = new Street(b),
    side = (p, d, fn, back) => S.at(p[0] - p[4] * d, p[1], p[2] + p[3] * d, back ? -p[3] : p[3], back ? -p[4] : p[4], fn),
    L = ROADS.list,
    free = p => cityDist(p[0], p[2]) > 1 && trackFarDist(p[0], p[2]) > 14;
  const facing = (p, d, dir, fn) => S.at(p[0] - p[4] * d, p[1], p[2] + p[3] * d, -p[4] * dir, p[3] * dir, fn); // +z of the sign looks at traffic heading along dir
  L.slice(0, 5).forEach(r => {
    const pts = r.pts;
    let rail = null;
    const flush = () => {
      if (rail && rail.path.length > 6) {
        S.mat(CTM.PAINT, [0.42, 0.43, 0.43], 90, 190);
        for (const y of [0.62, 0.78])
          b.sweep(
            rail.path.map(q => [q[0], q[1] + y, q[2]]),
            [
              [0.03, -0.07],
              [-0.03, 0],
              [0.03, 0.07],
            ],
            {},
          );
        b.sweep(
          rail.path.map(q => [q[0], q[1] + 0.7, q[2]]).reverse(),
          [
            [0.02, -0.15],
            [0.02, 0.15],
          ],
          {},
        );
        rail.path.forEach((q, i) => {
          if (i % 2 === 0) S.box(q[0] - 0.05, q[0] + 0.05, q[1] - 0.3, q[1] + 0.86, q[2] - 0.05, q[2] + 0.05);
        });
        done(420);
      }
      rail = null;
    };
    for (let i = 3; i < pts.length - 3; i++) {
      const p = pts[i],
        a = pts[i - 3],
        c = pts[i + 3],
        k = (a[3] * c[4] - a[4] * c[3]) / (c[5] - a[5]),
        out = k > 0 ? -1 : 1,
        d = out * (r.hw + 1.5);
      if (!free(p)) {
        flush();
        continue;
      }
      if (Math.abs(k) > 0.0065) {
        if (rail && rail.out !== out) flush();
        rail = rail || { out, path: [] };
        rail.path.push([p[0] - p[4] * d, p[1] - 0.05, p[2] + p[3] * d]);
      } else flush();
      if (r.kind === RK.RAMP) {
        if (i % 9 === 0) side(p, i % 18 ? r.hw + 1 : -(r.hw + 1), () => S.lamp(), !(i % 18));
      } else {
        if (Math.abs(k) > 0.0095 && i % 5 === 0)
          for (const dir of [1, -1])
            facing(p, out * (r.hw + 2.3), dir, () => {
              S.mat(CTM.PAINT, STEEL, 100, 170);
              S.cyl(0, -0.03, -0.3, 1.9, 0.04, 0.04, 6);
              S.b.push(m4at(0, 0, 0, k > 0 === dir > 0 ? 1 : -1, 0, 0, k > 0 === dir > 0 ? 1 : -1));
              S.sign('chev', 0, 1.15, k > 0 === dir > 0 ? 0.02 : -0.02, 0.75, 0.75, 0, k > 0 !== dir > 0);
              S.b.pop();
            });
        if (i % 12 === 0)
          for (const s of [-1, 1])
            side(p, s * (r.hw + 1.1), () => {
              S.mat(CTM.PAINT, [0.55, 0.55, 0.53], 130);
              S.box(-0.05, 0.05, -0.3, 0.95, -0.03, 0.03);
              S.mat(CTM.PAINT, [0.02, 0.02, 0.02], 130);
              S.box(-0.052, 0.052, 0.66, 0.86, -0.032, 0.032);
              S.mat(CTM.GLOW, [1, 0.3, 0.05], 30);
              S.box(-0.053, 0.053, 0.72, 0.8, -0.02, 0.02);
            });
      }
      if (i % 40 === 0) done(300);
    }
    flush();
    done(300);
  });
  const gantry = (r, i, dir, name) => {
    const p = L[r].pts[i],
      w = L[r].hw + 1.7;
    facing([p[0], p[1], p[2], p[3], p[4]], 0, dir, () => {
      S.mat(CTM.PAINT, STEEL, 100, 180);
      for (const x of [-w, w]) S.cyl(x, 0, -0.5, 7.4, 0.17, 0.14, 10);
      S.box(-w, w, 6.9, 7.15, -0.12, 0.12);
      S.box(-w, w, 5.3, 5.5, -0.12, 0.12);
      S.mat(CTM.PAINT, [0.2, 0.21, 0.22], 110, 120);
      S.box(-3.35, 3.35, 5.15, 7.4, 0.12, 0.2);
      S.sign(name, 0, 5.2, 0.22, 6.5, 2.16, 32);
    });
    done(900);
  };
  gantry(0, 34, 1, 'gCity');
  gantry(0, 60, -1, 'gTrack');
  gantry(1, 30, 1, 'gForest');
  gantry(1, L[1].pts.length - 30, 1, 'gTrack');
  gantry(2, 30, 1, 'gForest');
  gantry(3, L[3].pts.length - 30, 1, 'gTrack');
  gantry(2, 22, -1, 'gWelcome');
  gantry(1, 22, -1, 'gWelcome');
  const plate = (r, i, dir, name) =>
    facing(L[r].pts[i], dir * (L[r].hw + 1.3), dir, () => {
      S.mat(CTM.PAINT, STEEL, 100, 170);
      S.cyl(0, 0, -0.3, 2.7, 0.04, 0.04, 6);
      if (name === 'stop') S.plate(name, 2.4, 0.045, 0.4, 8, PI / 8);
      else S.plate(name, 2.4, 0.045, 0.38, 24, 0);
    });
  plate(4, L[4].pts.length - 3, 1, 'stop');
  for (const r of [1, 2, 4]) {
    plate(r, 26, 1, 's80');
    plate(r, 26, -1, 's50');
  }
  plate(0, L[0].pts.length - 26, 1, 's50');
  done(300);
}
