// gardens: fences, hedges, mailboxes, bins, pools, sheds and play sets
const FENCE_WOOD = [
  [0.24, 0.16, 0.1],
  [0.3, 0.24, 0.18],
  [0.17, 0.13, 0.1],
];
const PANEL = 2.4;
class Yard extends Street {
  constructor(b, l) {
    super(b);
    this.l = l;
    this.rnd = mkRng(Math.floor(l.seed * 7e8) + 3);
  }
  // runs fn at a lot position on the ground, turn = heading
  spot(x, z, turn, fn, solid) {
    const l = this.l,
      p = lotPoint(l, x, z),
      c = Math.cos(turn),
      s = Math.sin(turn),
      ax = l.nz * c + l.nx * s,
      az = -l.nx * c + l.nz * s,
      v0 = this.b.nv;
    this.at(p[0], hfAt(p[0], p[1]), p[1], ax, az, fn);
    if (solid) solidAdd(p[0], p[1], solid.r, solid.soft ? SOLID_SOFT : SOLID_FIRM, solid.soft ? { v0, v1: this.b.nv, set: YARDS } : null);
  }
  // run of fence panels, each follows the ground and breaks alone
  run(x0, z0, x1, z1, kind) {
    const len = Math.hypot(x1 - x0, z1 - z0),
      n = Math.max(1, Math.round(len / PANEL)),
      P = t => lotPoint(this.l, lerp(x0, x1, t), lerp(z0, z1, t));
    for (let i = 0; i < n; i++) {
      const a = P(i / n),
        c = P((i + 1) / n),
        m = P((i + 0.5) / n);
      if (subMaskAt(m[0], m[1]) === SM_PAVED || subMaskAt(m[0], m[1]) === SM_ROAD) continue;
      const w = Math.hypot(c[0] - a[0], c[1] - a[1]),
        ya = hfAt(a[0], a[1]),
        dy = hfAt(c[0], c[1]) - ya,
        v0 = this.b.nv,
        M = m4at(a[0], ya, a[1], (c[0] - a[0]) / w, (c[1] - a[1]) / w, -(c[1] - a[1]) / w, (c[0] - a[0]) / w);
      M[1] = dy / w; // shear along the slope
      this.b.push(M);
      this[kind](w);
      this.b.pop();
      if (kind !== 'hedgeRow') solidAdd(m[0], m[1], 0.55, SOLID_SOFT, { v0, v1: this.b.nv, set: YARDS });
      else solidAdd(m[0], m[1], 0.5, SOLID_FIRM);
    }
  }
  sheet(x0, x1, y0, y1, z) {
    this.b.quad(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z, x0, y0, x1, y1);
    this.b.quad(x1, y0, z - 0.03, x0, y0, z - 0.03, x0, y1, z - 0.03, x1, y1, z - 0.03, x1, y0, x0, y1);
  }
  boards(w) {
    this.b.mat(CTM.WALL, WALL.BATTEN | CLEAN);
    this.b.color(...this.wood, 0.4);
    this.sheet(0, w, -0.15, 1.72, 0.015);
    this.mat(
      CTM.PAINT,
      this.wood.map(v => v * 0.85),
      170,
    );
    this.b.quad(0, 1.72, 0.05, w, 1.72, 0.05, w, 1.72, -0.06, 0, 1.72, -0.06);
    this.post(0.06, 1.86);
  }
  // square fence post at the start of a panel
  post(r, h) {
    const b = this.b;
    b.quad(-r, -0.2, r, r, -0.2, r, r, h, r, -r, h, r);
    b.quad(r, -0.2, -r, -r, -0.2, -r, -r, h, -r, r, h, -r);
    b.quad(-r, h, r, r, h, r, r, h, -r, -r, h, -r);
  }
  // rounded shrub, base at y = 0
  shrub(x, z, rad, h) {
    const b = this.b,
      n = 7,
      i0 = b.nv,
      rings = [
        [0.72, 0],
        [1, 0.42],
        [0.66, 0.85],
      ];
    for (const [k, y] of rings)
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU + y,
          c = Math.cos(a),
          s = Math.sin(a);
        b.v(x + c * rad * k, y * h, z + s * rad * k, c, y * 1.4, s, 0, 0);
      }
    const top = b.v(x, h, z, 0, 1, 0, 0, 0);
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < n; i++) {
        const q = i0 + j * (n + 1) + i;
        b.quadI(q, q + n + 1, q + n + 2, q + 1);
      }
    for (let i = 0; i < n; i++) b.tri(i0 + 2 * (n + 1) + i, top, i0 + 2 * (n + 1) + i + 1);
  }
  picket(w) {
    this.mat(CTM.PAINT, [0.6, 0.6, 0.57], 130);
    const n = Math.round(w / 0.24);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) * w) / n;
      this.sheet(x - 0.055, x + 0.055, 0.06, 0.86 + 0.05 * (i & 1), 0.03);
    }
    for (const y of [0.24, 0.66]) this.sheet(0, w, y, y + 0.07, 0.0);
    this.post(0.05, 1.04);
  }
  hedgeRow(w) {
    this.mat(
      CTM.HEDGE,
      LEAF.map(v => v * 0.6),
    );
    const b = this.b,
      n = 4,
      i0 = b.nv,
      prof = [
        [-0.4, -0.1, -1, 0],
        [-0.42, 0.8, -1, 0.3],
        [-0.26, 1.12, -0.5, 1],
        [0.26, 1.12, 0.5, 1],
        [0.42, 0.8, 1, 0.3],
        [0.4, -0.1, 1, 0],
      ];
    // lumpy profile, neighbours overlap a little
    for (let i = 0; i <= n; i++)
      for (const [z, y, nz, ny] of prof) b.v(lerp(-0.06, w + 0.06, i / n), y * (0.96 + 0.08 * ((i * 7) % 3) * 0.5), z, 0, ny, nz, 0, 0);
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 5; k++) {
        const q = i0 + i * 6 + k;
        b.quadI(q, q + 1, q + 7, q + 6);
      }
  }
  build() {
    const l = this.l,
      R = this.rnd,
      P = PLANS[l.plan],
      [f, , back] = l.half,
      D = l.depth,
      at = z => lerp(f, back, -z / D) - 0.25; // half width of the lot at local z
    this.wood = FENCE_WOOD[Math.floor(R() * 3)];
    // back garden
    const zf = -(l.set + P.d * 0.55),
      zb = -D + 0.4,
      kind = R() < 0.62 ? 'boards' : R() < 0.5 ? 'hedgeRow' : null,
      x0 = Math.min(l.bx - P.w / 2, l.gx - P.gw / 2),
      x1 = Math.max(l.bx + P.w / 2, l.gx + P.gw / 2);
    if (kind) {
      this.run(-at(zb), zb, at(zb), zb, kind);
      this.run(-at(zf), zf, -at(zb), zb, kind);
      this.run(at(zb), zb, at(zf), zf, kind);
      if (at(zf) + x0 > 0.8) this.run(-at(zf), zf, x0, zf, 'boards');
      if (at(zf) - x1 > 0.8) this.run(x1, zf, at(zf), zf, 'boards');
    }
    // front garden
    const u = R();
    if (u < 0.34) {
      const low = u < 0.2 ? 'picket' : 'hedgeRow';
      this.run(-at(-0.5), -0.5, at(-0.5), -0.5, low);
      this.run(-at(-0.5), -0.5, -at(zf), zf, low);
      this.run(at(zf), zf, at(-0.5), -0.5, low);
    }
    this.backyard(zb, zf - P.d * 0.45, at);
    // mailbox beside the drive, bins by the garage
    const m = l.gx + (l.gx > 0 ? -1 : 1) * (l.drive / 2 + 0.7);
    this.spot(m, SUB.walk - 0.55, 0, () => this.mailbox(), { r: 0.22, soft: true });
    if (R() < 0.7) {
      const bx = l.g > 0 ? x1 + 0.7 : x0 - 0.7;
      if (Math.abs(bx) < at(-l.set - 2) - 0.4) this.spot(bx, -l.set - 2, 0, () => this.bins(), { r: 0.4, soft: true });
    }
    // planting along the front of the house
    for (let x = l.bx - P.w / 2 + 0.8; x < l.bx + P.w / 2 - 0.5; x += 1.5 + R()) {
      if (Math.abs(x - l.bx) < 2 || R() < 0.35) continue;
      const h = 0.5 + R() * 0.5;
      this.spot(x, -l.set + 0.75, 0, () => {
        this.mat(
          CTM.HEDGE,
          LEAF.map((v, k) => v * (0.5 + 0.5 * R()) + (k === 0 && R() < 0.2 ? 0.08 : 0)),
        );
        this.shrub(0, 0, 0.45 + R() * 0.2, h);
      });
    }
  }
  backyard(zb, zf, at) {
    const R = this.rnd,
      deep = zf - zb,
      zm = (zf + zb) / 2,
      u = R();
    if (deep < 6) return;
    if (u < 0.16 && deep > 8.5) this.spot(0, zm, 0, () => this.pool(), { r: 2.6 });
    else if (u < 0.3) this.spot(at(zm) * 0.3, zm, R() * 3, () => this.trampoline(), { r: 1.6 });
    else if (u < 0.44) this.spot(-at(zm) * 0.3, zm, R() < 0.5 ? 0 : 1.57, () => this.swing(), { r: 0.4 });
    if (R() < 0.45) this.spot(at(zb + 2) - 2, zb + 2, 0, () => this.shed(), { r: 1.5 });
    if (R() < 0.5)
      this.spot(this.l.bx + 1.5, zf - 1.8, 0, () => this.table(0, 0, R() < 0.6, [0.2 + 0.3 * R(), 0.12 + 0.2 * R(), 0.1]), { r: 0.6, soft: true });
  }
  mailbox() {
    this.mat(CTM.PAINT, this.wood, 150);
    this.box(-0.05, 0.05, -0.2, 1.02, -0.05, 0.05);
    this.mat(CTM.PAINT, this.l.seed < 0.5 ? [0.03, 0.03, 0.035] : [0.45, 0.45, 0.44], 80, 80);
    this.box(-0.11, 0.11, 1.02, 1.2, -0.25, 0.25);
    this.box(-0.08, 0.08, 1.2, 1.26, -0.25, 0.25);
    this.mat(CTM.PAINT, [0.5, 0.05, 0.03], 100);
    this.box(0.11, 0.13, 1.12, 1.34, -0.1, -0.04);
  }
  bins() {
    [
      [0.04, 0.09, 0.06],
      [0.04, 0.08, 0.16],
    ].forEach((c, k) => {
      this.mat(CTM.PAINT, c, 150);
      this.box(-0.3, 0.3, 0.05, 0.98, k * 0.75 - 0.3, k * 0.75 + 0.3);
      this.box(-0.33, 0.33, 0.98, 1.06, k * 0.75 - 0.34, k * 0.75 + 0.32);
    });
  }
  pool() {
    this.mat(CTM.GROUND, [0.38, 0.37, 0.34], 4);
    this.box(-4.6, 4.6, -0.3, 0.1, -3.1, 3.1);
    this.mat(CTM.PAINT, [0.55, 0.55, 0.52], 100);
    this.box(-3.7, 3.7, 0.1, 0.16, -2.2, 2.2);
    this.mat(CTM.WATER, [0.05, 0.25, 0.3]);
    this.b.quad(-3.4, 0.17, 1.9, 3.4, 0.17, 1.9, 3.4, 0.17, -1.9, -3.4, 0.17, -1.9);
    this.mat(CTM.PAINT, [0.5, 0.47, 0.4], 150);
    for (const x of [-2.4, -1]) this.box(x - 0.3, x + 0.3, 0.32, 0.4, 2.35, 4.1);
  }
  trampoline() {
    this.mat(CTM.PAINT, [0.05, 0.12, 0.3], 120);
    this.cyl(0, 0, 0.75, 0.85, 1.7, 1.7, 16);
    this.mat(CTM.PAINT, [0.02, 0.02, 0.02], 160);
    this.cyl(0, 0, 0.85, 0.87, 1.4, 1.4, 16);
    this.mat(CTM.PAINT, STEEL, 90, 180);
    for (let k = 0; k < 5; k++) this.cyl(Math.cos(k * 1.257) * 1.6, Math.sin(k * 1.257) * 1.6, -0.1, 2.3, 0.03, 0.03, 5);
  }
  swing() {
    this.mat(CTM.PAINT, [0.4, 0.07, 0.04], 110);
    for (const x of [-1.7, 1.7])
      for (const z of [-1, 1])
        this.b.tube(
          [
            [x, -0.1, z],
            [x * 0.95, 2.1, 0],
          ],
          0.04,
          5,
        );
    this.b.tube(
      [
        [-1.7, 2.1, 0],
        [1.7, 2.1, 0],
      ],
      0.045,
      5,
    );
    for (const x of [-0.7, 0.7]) {
      this.mat(CTM.PAINT, IRON, 120);
      for (const u of [-0.2, 0.2]) this.box(x + u - 0.01, x + u + 0.01, 0.5, 2.1, -0.01, 0.01);
      this.mat(CTM.PAINT, [0.05, 0.1, 0.2], 140);
      this.box(x - 0.24, x + 0.24, 0.46, 0.5, -0.1, 0.1);
    }
  }
  shed() {
    this.b.mat(CTM.WALL, WALL.BATTEN | CLEAN);
    this.b.color(...this.wood, 0.5);
    this.box(-1.4, 1.4, -0.2, 2, -1.1, 1.1);
    this.mat(CTM.ROOF, SHINGLES[1], ROOF.SHINGLE);
    this.b.quad(-1.6, 1.9, 1.35, 1.6, 1.9, 1.35, 1.6, 2.7, 0, -1.6, 2.7, 0, 0, 0, 3.2, 1.6);
    this.b.quad(1.6, 1.9, -1.35, -1.6, 1.9, -1.35, -1.6, 2.7, 0, 1.6, 2.7, 0, 0, 0, 3.2, 1.6);
    this.mat(CTM.PAINT, this.wood, 150);
    for (const x of [-1.4, 1.4]) {
      const k = Math.sign(x),
        v = [this.b.v(x, 2, 1.1, k, 0, 0, 0, 0), this.b.v(x, 2, -1.1, k, 0, 0, 0, 0), this.b.v(x, 2.65, 0, k, 0, 0, 0, 0)];
      if (k > 0) this.b.tri(...v);
      else this.b.tri(v[1], v[0], v[2]);
    }
    this.mat(CTM.PAINT, [0.3, 0.29, 0.26], 130);
    this.box(-0.45, 0.45, 0, 1.8, 1.1, 1.13);
  }
}
