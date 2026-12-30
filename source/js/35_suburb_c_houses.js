// suburb houses: patterned walls, roofs with eaves, porches, garages
const CLEAN = 64; // variant bit: no street soot
const V_BASE = 0.4,
  V_FLOOR = 2.8; // floor above the lawn, storey height
const SIDINGS = [
  [0.5, 0.5, 0.48],
  [0.42, 0.42, 0.4],
  [0.31, 0.34, 0.35],
  [0.36, 0.38, 0.31],
  [0.45, 0.4, 0.31],
  [0.2, 0.25, 0.3],
  [0.4, 0.31, 0.24],
  [0.27, 0.32, 0.28],
  [0.48, 0.44, 0.34],
];
const BRICKS = [
  [0.25, 0.12, 0.085],
  [0.3, 0.19, 0.14],
  [0.21, 0.13, 0.11],
];
const SHINGLES = [
  [0.075, 0.075, 0.08],
  [0.11, 0.1, 0.095],
  [0.13, 0.1, 0.075],
  [0.09, 0.105, 0.115],
  [0.15, 0.085, 0.065],
];
const DOORS = [
  [0.28, 0.04, 0.03],
  [0.04, 0.1, 0.13],
  [0.05, 0.12, 0.07],
  [0.36, 0.24, 0.07],
  [0.14, 0.075, 0.04],
  [0.05, 0.05, 0.055],
];
const TRIM_WHITE = [0.6, 0.6, 0.57];
// cells of a wall pattern: w window, W wide window, s small window, d door, p patio doors, . plain wall
const CELL_WIN = { w: WIN.SASH, W: WIN.WIDE, s: WIN.SMALL, p: WIN.FRENCH };

class Villa extends House {
  build() {
    const l = this.lot,
      R = this.rnd,
      P = (this.P = PLANS[l.plan]);
    this.seed = Math.max(0.01, R());
    this.col = this.pick(SIDINGS).map(v => v * (0.92 + 0.16 * R()));
    this.wall = R() < 0.7 ? WALL.SIDING : R() < 0.5 ? WALL.BRICK : WALL.STUCCO;
    if (this.wall === WALL.BRICK) this.col = this.pick(BRICKS);
    this.accent = this.pick(SIDINGS);
    this.tiles = this.pick(SHINGLES);
    this.door = this.pick(DOORS);
    this.trim = this.wall === WALL.STUCCO && R() < 0.4 ? [0.12, 0.12, 0.125] : TRIM_WHITE;
    this.shutters = R() < 0.45 ? this.pick(DOORS) : null;
    const M = m4at(l.x, l.y, l.z, l.nz, -l.nx, l.nx, l.nz);
    this.push(M);
    this[l.plan](l.bx, -l.set, P);
    this.pop();
  }
  both(M, fn) {
    this.push(M);
    fn();
    this.pop();
  }
  // ---- walls ----
  // one storey of wall drawn from a pattern such as 'w.dwW'
  storey(len, y, cells, h, kind, col) {
    const s = this.s,
      n = cells.length,
      bay = len / n,
      wk = kind === undefined ? this.wall : kind,
      c = col || this.col;
    for (let i = 0; i < n;) {
      let k = i + 1;
      while (k < n && cells[k] === cells[i]) k++;
      const x0 = i * bay,
        x1 = k * bay,
        q = cells[i];
      if (CELL_WIN[q] === undefined) this.plain(x0, x1, y, y + h, 0, wk, c);
      else {
        this.mat(s, CTM.FACADE, c, wk | (CELL_WIN[q] << 3) | CLEAN, Math.round(bay * 20), Math.round(h * 20), this.seed);
        s.quad(x0, y, 0, x1, y, 0, x1, y + h, 0, x0, y + h, 0, i, Math.round(y / h), k, Math.round(y / h) + 1);
        for (let j = i; j < k; j++) this.casing((j + 0.5) * bay, y, q, bay, h);
      }
      if (q === 'd') this.entry((i + 0.5) * bay, y);
      i = k;
    }
  }
  plain(x0, x1, y0, y1, z, wk, c) {
    this.mat(this.s, CTM.WALL, c || this.col, wk | CLEAN, 0, 0, this.seed).quad(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z, x0, y0, x1, y1);
  }
  // window boards close up: sill, head and sides, sometimes shutters
  casing(x, y, q, bay, h) {
    const t = this.t,
      w = { w: 0.56, W: 1.05, s: 0.5, p: 0.68 }[q],
      half = Math.min(w, bay / 2 - 0.3) + 0.06,
      y0 = y + { w: 0.82, W: 0.85, s: 1, p: 0.1 }[q],
      y1 = y + h - (q === 'p' ? 0.57 : 0.62) - (q === 's' ? 0.05 : 0);
    t.weight(0.4);
    this.mat(t, CTM.STONE, this.trim, CLEAN);
    this.nub(x - half - 0.1, x + half + 0.1, y1, y1 + 0.13, 0.06);
    if (q !== 'p') this.nub(x - half - 0.12, x + half + 0.12, y0 - 0.1, y0, 0.09);
    this.stile(x - half - 0.08, x - half + 0.02, y0, y1, 0, 0.045);
    this.stile(x + half - 0.02, x + half + 0.08, y0, y1, 0, 0.045);
    if (this.shutters && q === 'w' && bay > 1.9) {
      this.mat(t, CTM.SHUTTER, this.shutters);
      for (const u of [-1, 1]) this.stile(x + u * (half + 0.3) - 0.19, x + u * (half + 0.3) + 0.19, y0 - 0.04, y1 + 0.04, 0, 0.05);
    }
    t.weight(0);
  }
  entry(x, y) {
    const s = this.s,
      t = this.t;
    this.mat(s, CTM.STONE, this.trim, CLEAN);
    this.slab(s, x - 0.66, x + 0.66, y, y + 2.24, 0, 0.05);
    this.mat(s, CTM.PAINT, this.door, 70, 0, 130);
    s.quad(x - 0.48, y + 0.04, 0.06, x + 0.48, y + 0.04, 0.06, x + 0.48, y + 2.08, 0.06, x - 0.48, y + 2.08, 0.06);
    this.mat(t, CTM.GLASS, [0.16, 0.17, 0.16]);
    t.weight(0.3);
    for (const u of [-0.2, 0.2])
      t.quad(x + u - 0.13, y + 1.35, 0.07, x + u + 0.13, y + 1.35, 0.07, x + u + 0.13, y + 1.92, 0.07, x + u - 0.13, y + 1.92, 0.07);
    this.mat(t, CTM.PAINT, [0.5, 0.4, 0.2], 60, 220);
    this.box(t, x + 0.36, x + 0.4, y + 0.95, y + 1.1, 0.06, 0.12);
    this.mat(t, CTM.GLOW, AMBER, 90);
    this.box(t, x + 0.78, x + 0.9, y + 1.75, y + 1.98, 0, 0.12);
    if (this.seed > 0.35) worldLight(t, x + 0.84, y + 1.85, 0.35, 9.5, 15, 11, 6, 0, 0, -1, 0, 0);
    t.weight(0);
  }
  // box with four patterned walls per storey: rows = [[front, right, back, left] per floor]
  body(x0, x1, z0, z1, y, rows, h, kinds, cols) {
    const w = x1 - x0,
      d = z1 - z0;
    [
      [x0, z1, 1, 0, 0, 1, w],
      [x1, z1, 0, -1, 1, 0, d],
      [x1, z0, -1, 0, 0, -1, w],
      [x0, z0, 0, 1, -1, 0, d],
    ].forEach(([x, z, ax, az, nx, nz, len], k) =>
      this.both(m4at(x, 0, z, ax, az, nx, nz), () => {
        this.plain(0, len, -0.9, y, 0.03, WALL.CONCRETE, [0.3, 0.295, 0.28]);
        rows.forEach((r, f) => this.storey(len, y + f * h, r[k], h, kinds && kinds[f], cols && cols[f]));
        // corner boards
        this.mat(this.t, CTM.STONE, this.trim, CLEAN);
        this.t.weight(0.4);
        if (this.wall !== WALL.BRICK) for (const u of [0, len - 0.12]) this.stile(u, u + 0.12, y, y + rows.length * h, 0, 0.03);
        this.t.weight(0);
      }),
    );
  }
  // ---- roofs ----
  // gable roof over a box, ridge along x. turn = ridge towards the street
  gable(x0, x1, z0, z1, y, rise, turn, own) {
    if (turn) {
      const cx = (x0 + x1) / 2,
        cz = (z0 + z1) / 2,
        a = (z1 - z0) / 2,
        b = (x1 - x0) / 2;
      this.both(m4at(cx, 0, cz, 0, 1, -1, 0), () => this.gable(-a, a, -b, b, y, rise, false, own));
      return;
    }
    const { e = 0.5, side = 0.4, wall = this.wall, col = this.col } = own || {},
      s = this.s,
      m = (z0 + z1) / 2,
      half = (z1 - z0) / 2,
      slope = rise / half,
      ye = y - slope * e,
      T = 0.17,
      xa = x0 - side,
      xb = x1 + side,
      len = Math.hypot(half + e, rise + slope * e);
    this.mat(s, CTM.ROOF, this.tiles, ROOF.SHINGLE);
    s.quad(xa, ye + T, z1 + e, xb, ye + T, z1 + e, xb, y + rise + T, m, xa, y + rise + T, m, 0, 0, xb - xa, len);
    s.quad(xb, ye + T, z0 - e, xa, ye + T, z0 - e, xa, y + rise + T, m, xb, y + rise + T, m, 0, 0, xb - xa, len);
    // fascia, soffit, barge boards
    this.mat(s, CTM.STONE, this.trim, CLEAN);
    for (const k of [1, -1]) {
      const a = k > 0 ? xa : xb,
        b = k > 0 ? xb : xa,
        z = k > 0 ? z1 + e : z0 - e,
        zi = k > 0 ? z1 : z0;
      s.quad(a, ye - 0.04, z, b, ye - 0.04, z, b, ye + T, z, a, ye + T, z);
      s.quad(a, ye - 0.04, zi, b, ye - 0.04, zi, b, ye - 0.04, z, a, ye - 0.04, z);
      for (const x of [xa, xb]) {
        const p = x === xb ? 1 : -1,
          lo = [x, ye - 0.04, z],
          hi = [x, y + rise - 0.06, m],
          up = [x, y + rise + T, m],
          eave = [x, ye + T, z];
        if (p * k > 0) s.quad(...lo, ...hi, ...up, ...eave);
        else s.quad(...hi, ...lo, ...eave, ...up);
        // underside of the overhang at the gable end
        const xi = x === xb ? x1 : x0,
          li = [xi, ye - 0.04, z],
          hii = [xi, y + rise - 0.06, m];
        if (p * k > 0) s.quad(...li, ...hii, ...hi, ...lo);
        else s.quad(...hii, ...li, ...lo, ...hi);
      }
    }
    this.mat(s, CTM.WALL, col, wall | CLEAN, 0, 0, this.seed);
    s.tri(s.v(x1, y, z1, 1, 0, 0, z0, y), s.v(x1, y, z0, 1, 0, 0, z1, y), s.v(x1, y + rise, m, 1, 0, 0, m, y + rise));
    s.tri(s.v(x0, y, z0, -1, 0, 0, z0, y), s.v(x0, y, z1, -1, 0, 0, z1, y), s.v(x0, y + rise, m, -1, 0, 0, m, y + rise));
    this.gutter(xa, xb, ye, z1 + e, z0 - e);
    // louvred vent high in the gables
    this.t.weight(0.4);
    this.mat(this.t, CTM.SHUTTER, this.trim);
    if (rise > 1.6)
      for (const k of [1, -1]) {
        const x = (k > 0 ? x1 : x0) + k * 0.03,
          v = y + rise * 0.5;
        if (k > 0) this.t.quad(x, v, m + 0.3, x, v, m - 0.3, x, v + 0.7, m - 0.3, x, v + 0.7, m + 0.3);
        else this.t.quad(x, v, m - 0.3, x, v, m + 0.3, x, v + 0.7, m + 0.3, x, v + 0.7, m - 0.3);
      }
    this.t.weight(0);
  }
  // hipped roof with a ridge along x
  hip(x0, x1, z0, z1, y, rise) {
    const s = this.s,
      e = 0.55,
      a = x0 - e,
      b = x1 + e,
      c = z0 - e,
      d = z1 + e,
      m = (z0 + z1) / 2,
      half = (d - c) / 2,
      T = 0.17,
      ra = Math.min(a + half, (a + b) / 2),
      rb = Math.max(b - half, (a + b) / 2),
      ye = y - 0.05,
      yt = y + rise,
      len = Math.hypot(half, rise),
      up = (px, pz) => {
        // uv from the slope the corner belongs to
        return Math.min(Math.abs(pz - c), Math.abs(d - pz), Math.abs(px - a), Math.abs(b - px)) * (len / half);
      },
      face = (pts, nx, nz) => {
        const v = pts.map(p => s.v(p[0], p[1] + T, p[2], nx * rise, half, nz * rise, nx ? p[2] : p[0], up(p[0], p[2])));
        s.tri(v[0], v[1], v[2]);
        if (v[3] !== undefined) s.tri(v[0], v[2], v[3]);
      };
    this.mat(s, CTM.ROOF, this.tiles, ROOF.SHINGLE);
    face(
      [
        [a, ye, d],
        [b, ye, d],
        [rb, yt, m],
        [ra, yt, m],
      ],
      0,
      1,
    );
    face(
      [
        [b, ye, c],
        [a, ye, c],
        [ra, yt, m],
        [rb, yt, m],
      ],
      0,
      -1,
    );
    face(
      [
        [b, ye, d],
        [b, ye, c],
        [rb, yt, m],
      ],
      1,
      0,
    );
    face(
      [
        [a, ye, c],
        [a, ye, d],
        [ra, yt, m],
      ],
      -1,
      0,
    );
    this.mat(s, CTM.STONE, this.trim, CLEAN);
    this.box(s, a, b, ye - 0.05, ye + T, d - 0.06, d);
    this.box(s, a, b, ye - 0.05, ye + T, c, c + 0.06);
    this.box(s, a, a + 0.06, ye - 0.05, ye + T, c, d);
    this.box(s, b - 0.06, b, ye - 0.05, ye + T, c, d);
    s.quad(a, ye - 0.04, c, b, ye - 0.04, c, b, ye - 0.04, d, a, ye - 0.04, d);
    this.gutter(a, b, ye, d, c);
  }
  gutter(x0, x1, y, zf, zb) {
    const t = this.t;
    t.weight(0.35);
    this.mat(t, CTM.PAINT, this.trim, 90, 60);
    for (const [z, k] of [
      [zf, 1],
      [zb, -1],
    ]) {
      this.box(t, x0, x1, y + 0.02, y + 0.12, z, z + k * 0.11);
      this.box(t, x1 - 0.1, x1, y - 0.55, y + 0.02, z, z + k * 0.07);
    }
    t.weight(0);
  }
  chimney(x, z, y) {
    const s = this.s,
      c = this.wall === WALL.BRICK ? this.col : BRICKS[0];
    this.mat(s, CTM.WALL, c, WALL.BRICK | CLEAN, 0, 0, this.seed);
    this.box(s, x - 0.45, x + 0.45, -0.6, y, z - 0.7, z + 0.7);
    this.mat(s, CTM.STONE, [0.34, 0.33, 0.31], CLEAN);
    this.box(s, x - 0.55, x + 0.55, y, y + 0.14, z - 0.8, z + 0.8);
    this.mat(s, CTM.PAINT, [0.2, 0.1, 0.07], 160);
    for (const u of [-0.3, 0.3]) s.cyl(x, y + 0.14, z + u, 0.14, y + 0.55, 0.11, 8, false, true);
  }
  // ---- parts ----
  // deck with posts, rail and a low roof. x0..x1 along the front, wall at z, sticks out by d
  porch(x0, x1, z, d, door, y1, posts) {
    const s = this.s,
      t = this.t,
      n = posts || Math.max(2, Math.round((x1 - x0) / 2.6) + 1),
      zf = z + d,
      top = y1 || V_BASE + 2.55;
    this.mat(s, CTM.STONE, [0.33, 0.31, 0.28], CLEAN);
    this.box(s, x0, x1, -0.6, V_BASE - 0.03, z, zf);
    this.steps(door, zf);
    this.mat(s, CTM.PAINT, this.trim, 130);
    for (let i = 0; i < n; i++) {
      const x = lerp(x0 + 0.14, x1 - 0.14, i / (n - 1));
      this.box(s, x - 0.09, x + 0.09, V_BASE, top, zf - 0.27, zf - 0.09);
      this.box(s, x - 0.14, x + 0.14, V_BASE, V_BASE + 0.7, zf - 0.32, zf - 0.04);
    }
    this.box(s, x0, x1, top - 0.02, top + 0.2, zf - 0.3, zf - 0.06);
    // lean-to roof
    const e = 0.35,
      rise = d * 0.34;
    this.mat(s, CTM.ROOF, this.tiles, ROOF.SHINGLE);
    s.quad(
      x0 - e,
      top + 0.12,
      zf + e,
      x1 + e,
      top + 0.12,
      zf + e,
      x1 + e,
      top + 0.2 + rise,
      z,
      x0 - e,
      top + 0.2 + rise,
      z,
      0,
      0,
      x1 - x0 + 2 * e,
      Math.hypot(d + e, rise),
    );
    this.mat(s, CTM.STONE, this.trim, CLEAN);
    s.quad(x0 - e, top, zf + e, x1 + e, top, zf + e, x1 + e, top + 0.12, zf + e, x0 - e, top + 0.12, zf + e);
    s.quad(x0 - e, top, z, x1 + e, top, z, x1 + e, top, zf + e, x0 - e, top, zf + e);
    for (const x of [x0 - e, x1 + e]) {
      const k = x > x0 ? 1 : -1,
        v = [
          s.v(x, top, zf + e, k, 0, 0, 0, 0),
          s.v(x, top, z, k, 0, 0, 0, 0),
          s.v(x, top + 0.2 + rise, z, k, 0, 0, 0, 0),
          s.v(x, top + 0.12, zf + e, k, 0, 0, 0, 0),
        ];
      if (k > 0) s.quadI(...v);
      else s.quadI(v[3], v[2], v[1], v[0]);
    }
    // rail between the posts, open at the steps
    t.weight(0.35);
    this.mat(t, CTM.PAINT, this.trim, 130);
    for (const [a, b] of [
      [x0 + 0.2, door - 0.8],
      [door + 0.8, x1 - 0.2],
    ]) {
      if (b - a < 0.6) continue;
      this.box(t, a, b, V_BASE + 0.82, V_BASE + 0.88, zf - 0.22, zf - 0.15);
      this.box(t, a, b, V_BASE + 0.1, V_BASE + 0.15, zf - 0.21, zf - 0.16);
      for (let k = 0, m = Math.round((b - a) / 0.16); k <= m; k++) {
        const x = lerp(a + 0.02, b - 0.02, k / m);
        this.stile(x - 0.018, x + 0.018, V_BASE + 0.12, V_BASE + 0.84, zf - 0.21, zf - 0.17);
      }
    }
    t.weight(0);
  }
  steps(x, z) {
    this.mat(this.s, CTM.STONE, [0.36, 0.35, 0.33], CLEAN);
    for (let k = 0; k < 3; k++) this.box(this.s, x - 0.85, x + 0.85, -0.5, V_BASE - 0.06 - k * 0.14, z + k * 0.3, z + (k + 1) * 0.3);
  }
  garage(x0, x1, z0, z1, h, doors, roof) {
    this.body(x0, x1, z0, z1, 0.02, [['.', '.', '.', '.']], h);
    this.both(m4at(x0, 0, z1, 1, 0, 0, 1), () => this.garageDoors(x1 - x0, doors));
    if (roof === 'gable') this.gable(x0, x1, z0, z1, h + 0.02, (x1 - x0) * 0.27, true);
    else if (roof === 'side') this.gable(x0, x1, z0, z1, h + 0.02, (z1 - z0) * 0.24, false);
  }
  garageDoors(w, n) {
    const s = this.s,
      t = this.t,
      dw = n === 1 ? Math.min(4.8, w - 1) : (w - 1.3) / 2,
      c = this.trim === TRIM_WHITE ? [0.5, 0.5, 0.48] : [0.16, 0.13, 0.11];
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? w / 2 : 0.45 + dw / 2 + i * (dw + 0.4);
      this.mat(s, CTM.STONE, this.trim, CLEAN);
      this.slab(s, x - dw / 2 - 0.12, x + dw / 2 + 0.12, 0.02, 2.4, 0, 0.04);
      this.mat(s, CTM.PAINT, c, 110);
      s.quad(x - dw / 2, 0.04, 0.05, x + dw / 2, 0.04, 0.05, x + dw / 2, 2.25, 0.05, x - dw / 2, 2.25, 0.05);
      // pressed panels and a row of panes
      t.weight(0.4);
      const m = Math.round(dw / 0.6);
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < m; k++) {
          const a = x - dw / 2 + ((k + 0.12) * dw) / m,
            b = x - dw / 2 + ((k + 0.88) * dw) / m;
          if (r === 3) this.mat(t, CTM.GLASS, [0.05, 0.06, 0.07]);
          else
            this.mat(
              t,
              CTM.PAINT,
              c.map(v => v * 0.86),
              110,
            );
          t.quad(a, 0.12 + r * 0.55, 0.062, b, 0.12 + r * 0.55, 0.062, b, 0.5 + r * 0.55, 0.062, a, 0.5 + r * 0.55, 0.062);
        }
      t.weight(0);
    }
  }
  // ---- plans: x = middle of the body, z = front wall ----
  ranch(x, z, P) {
    const { w, d, gw, gd } = P,
      g = this.lot.g,
      x0 = x - w / 2,
      x1 = x + w / 2,
      gx = this.lot.gx,
      top = V_BASE + V_FLOOR,
      front = this.pick(['W.dw', 'w.dW', 'Wwd.', '.dwW']),
      cell = w / front.length,
      door = x0 + (front.indexOf('d') + 0.5) * cell;
    this.body(x0, x1, z - d, z, V_BASE, [[front, 's.w', 'wpsw', 'w.s']], V_FLOOR);
    if (this.rnd() < 0.5) this.hip(x0, x1, z - d, z, top, 2.3);
    else this.gable(x0, x1, z - d, z, top, 2.2, false);
    this.garage(gx - gw / 2, gx + gw / 2, z - gd + 1.2, z + 1.2, 2.75, 1, 'gable');
    if (this.rnd() < 0.6) this.porch(Math.max(x0, door - 2.6), Math.min(x1, door + 2.6), z, 1.7, door, V_BASE + 2.32);
    else this.stoop(door, z);
    this.chimney(x - g * (w / 2 + 0.4), z - d * 0.55, top + 2.7);
  }
  twostorey(x, z, P) {
    const { w, d, gw, gd } = P,
      x0 = x - w / 2,
      x1 = x + w / 2,
      gx = this.lot.gx,
      top = V_BASE + 2 * V_FLOOR,
      left = this.lot.g < 0,
      two = this.rnd() < 0.4;
    this.body(
      x0,
      x1,
      z - d,
      z,
      V_BASE,
      [
        [left ? 'wdW' : 'Wdw', 's.s', 'wpW', 's.s'],
        ['www', 'w.w', 'wsw', 'w.w'],
      ],
      V_FLOOR,
      two ? [WALL.BRICK, WALL.SIDING] : null,
      two ? [BRICKS[1], this.accent] : null,
    );
    // gable over one half of the front, the main ridge behind it
    this.gable(x0, x1, z - d, z, top, 2.7, false, { wall: WALL.SIDING, col: two ? this.accent : this.col });
    const a = left ? x + 0.6 : x0,
      b = left ? x1 : x - 0.6;
    this.body(
      a,
      b,
      z - 0.2,
      z + 1.1,
      V_BASE,
      [
        ['W', '.', '.', '.'],
        ['W', '.', '.', '.'],
      ],
      V_FLOOR,
      two ? [WALL.BRICK, WALL.BATTEN] : [this.wall, WALL.BATTEN],
      two ? [BRICKS[1], this.accent] : [this.col, this.accent],
    );
    this.gable(a, b, z - 3.4, z + 1.1, top, 2.1, true, { e: 0.35, side: 0.3, wall: WALL.BATTEN, col: this.accent });
    this.garage(gx - gw / 2, gx + gw / 2, z - gd + 0.6, z + 0.6, 2.75, 1, 'gable');
    this.porch(left ? x0 : x - 0.5, left ? x + 0.5 : x1, z, 1.5, x, V_BASE + 2.4, 2);
    if (this.rnd() < 0.5) this.chimney(x - this.lot.g * (w / 2 + 0.4), z - d * 0.5, top + 3.4);
  }
  colonial(x, z, P) {
    const { w, d, gw, gd } = P,
      x0 = x - w / 2,
      x1 = x + w / 2,
      gx = this.lot.gx,
      top = V_BASE + 2 * V_FLOOR;
    this.shutters = this.shutters || DOORS[5];
    this.body(
      x0,
      x1,
      z - d,
      z,
      V_BASE,
      [
        ['wwdww', 'w.w', 'wpwsw', 'w.w'],
        ['wwwww', 'w.w', 'wwsww', 'w.w'],
      ],
      V_FLOOR,
    );
    this.gable(x0, x1, z - d, z, top, 2.9, false);
    this.garage(gx - gw / 2, gx + gw / 2, z - d, z - d + gd, 2.75, 2, 'side');
    // portico on two columns
    const s = this.s;
    this.mat(s, CTM.STONE, [0.35, 0.34, 0.32], CLEAN);
    this.box(s, x - 1.5, x + 1.5, -0.6, V_BASE - 0.03, z, z + 1.5);
    this.steps(x, z + 1.5);
    this.mat(s, CTM.PAINT, TRIM_WHITE, 120);
    for (const u of [-1.2, 1.2]) s.cyl(x + u, V_BASE, z + 1.2, 0.15, V_BASE + 2.55, 0.12, 10, false, false);
    this.box(s, x - 1.45, x + 1.45, V_BASE + 2.55, V_BASE + 2.8, z, z + 1.42);
    this.gable(x - 1.45, x + 1.45, z - 0.1, z + 1.42, V_BASE + 2.8, 0.75, true, { e: 0.15, side: 0.12, wall: WALL.STUCCO, col: TRIM_WHITE });
    for (const u of [-1, 1])
      this.chimney(x + u * (w / 2 + 0.4) * (u === this.lot.g ? 0 : 1) + (u === this.lot.g ? u * (w / 2 - 1.2) : 0), z - d / 2, top + 3.7);
  }
  craftsman(x, z, P) {
    const { w, d } = P,
      x0 = x - w / 2,
      x1 = x + w / 2,
      top = V_BASE + V_FLOOR,
      door = x - 1.1;
    this.body(x0, x1, z - d, z, V_BASE, [['wdW', 'w.ws', 'wpw', 'sw.w']], V_FLOOR);
    // broad gable to the street with a window in it, porch right across
    this.gable(x0, x1, z - d, z, top, 3.6, true, { e: 0.7, side: 0.6, wall: WALL.BATTEN, col: this.accent });
    this.both(m4at(x - 1.6, 0, z + 0.03, 1, 0, 0, 1), () => this.storey(3.2, top + 0.15, 'ww', 2.3, WALL.BATTEN, this.accent));
    this.porch(x0, x1, z, 2.4, door, V_BASE + 2.3);
    this.chimney(x + this.lot.g * -1 * (w / 2 + 0.4), z - d * 0.6, top + 3.6);
    // garage at the end of the drive
    const gx = this.lot.gx,
      back = z - d + 1;
    if (this.lot.depth > this.lot.set + d + 8) this.garage(gx - 1.9, gx + 1.9, back - 6.4, back - 0.6, 2.4, 1, 'gable');
  }
  modern(x, z, P) {
    const { w, d, gw, gd } = P,
      x0 = x - w / 2,
      x1 = x + w / 2,
      gx = this.lot.gx,
      g = this.lot.g,
      top = V_BASE + 2 * 2.95,
      wood = [0.17, 0.1, 0.055],
      dark = [0.12, 0.12, 0.125];
    this.shutters = null;
    this.trim = dark;
    this.wall = WALL.STUCCO;
    this.col = [0.47, 0.465, 0.45];
    this.body(x0, x1, z - d, z, V_BASE, [['pdW', '.w.', 'ppp', '.w.']], 2.95, [WALL.BATTEN], [wood]);
    // upper box slides out over the garage side
    const a = g > 0 ? x0 + 1.2 : x0 - 2.6,
      b = g > 0 ? x1 + 2.6 : x1 - 1.2;
    this.body(a, b, z - d + 1, z + 0.9, V_BASE + 2.95, [['WW.W', 'w', 'WWW', 'w']], 2.95);
    this.mat(this.s, CTM.PAINT, dark, 110);
    this.box(this.s, a - 0.5, b + 0.5, top, top + 0.28, z - d + 0.6, z + 1.6);
    this.box(this.s, a, b, V_BASE + 2.75, V_BASE + 2.95, z - d + 1, z + 0.9);
    this.garage(gx - gw / 2, gx + gw / 2, z - gd, z - 0.4, 2.9, 1, null);
    this.mat(this.s, CTM.PAINT, dark, 110);
    this.box(this.s, gx - gw / 2 - 0.2, gx + gw / 2 + 0.2, 2.9, 3.12, z - gd - 0.2, z - 0.1);
    this.box(this.s, x0 - 0.15, x1 + 0.15, V_BASE + 2.95, V_BASE + 3.1, z - d - 0.15, z + 0.15);
    this.stoop(x, z);
  }
  cottage(x, z, P) {
    const { w, d } = P,
      x0 = x - w / 2,
      x1 = x + w / 2,
      top = V_BASE + V_FLOOR;
    this.body(x0, x1, z - d, z, V_BASE, [['wdw', 'w.s', 'wpw', 's.w']], V_FLOOR);
    this.gable(x0, x1, z - d, z, top, 3.1, false);
    for (const u of [-0.25, 0.25]) this.eyebrow(x + u * w, top, z, 3.1 / (d / 2));
    if (this.rnd() < 0.6) this.porch(x - 1.6, x + 1.6, z, 1.5, x, V_BASE + 2.3, 2);
    else this.stoop(x, z);
    this.chimney(x - this.lot.g * (w / 2 + 0.4), z - d / 2, top + 3.8);
  }
  // roof window with its own little gable
  eyebrow(x, y, z, slope) {
    this.both(m4at(x, 0, z, 1, 0, 0, 1), () => this.dormer(0, y + 0.15, slope, this.tiles));
  }
  dormerWall() {
    return this.wall | CLEAN;
  }
  // plain landing with a small canopy
  stoop(x, z) {
    const s = this.s;
    this.mat(s, CTM.STONE, [0.35, 0.34, 0.32], CLEAN);
    this.box(s, x - 1, x + 1, -0.6, V_BASE - 0.03, z, z + 1.1);
    this.steps(x, z + 1.1);
    this.mat(s, CTM.PAINT, this.trim, 120);
    this.box(s, x - 1.05, x + 1.05, V_BASE + 2.36, V_BASE + 2.5, z, z + 1.1);
  }
}
LOT_KINDS.villa = Villa;
