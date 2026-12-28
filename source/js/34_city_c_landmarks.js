// landmarks: work sheds, arena, observation tower, market clock
const AMBER = [1, 0.8, 0.52],
  DARK_STEEL = [0.09, 0.1, 0.11];

// industrial hall, front to the south. roof 0 = row of gables, 1 = saw teeth with north light, 2 = flat with skylights
class Shed extends House {
  build() {
    const l = this.lot,
      s = this.s,
      R = this.rnd,
      { w, d, h } = l,
      brick = l.roof === 1 || R() < 0.35;
    this.st = HOUSE_STYLES[4];
    this.seed = Math.max(0.01, R());
    this.wall = brick ? WALL.BRICK : WALL.METAL;
    this.col = this.pick(
      brick
        ? HOUSE_STYLES[4].cols
        : [
            [0.34, 0.36, 0.37],
            [0.13, 0.2, 0.26],
            [0.3, 0.27, 0.2],
            [0.16, 0.22, 0.17],
            [0.33, 0.12, 0.08],
          ],
    );
    s.push(m4at(l.x, ROADS.city.curbY, l.z, 1, 0, 0, 1));
    this.sides(w, d, (len, k) => this.wallSide(len, h, k));
    [this.gables, this.sawTeeth, this.flatRoof][l.roof].call(this, w, d, h);
    s.pop();
  }
  // runs fn(length, side) in the frame of each wall: front, right, back, left
  sides(w, d, fn) {
    [
      [0, 0, 1, 0, 0, 1, w],
      [w, 0, 0, -1, 1, 0, d],
      [w, -d, -1, 0, 0, -1, w],
      [0, -d, 0, 1, -1, 0, d],
    ].forEach(([x, z, ax, az, nx, nz, len], k) => {
      this.s.push(m4at(x, 0, z, ax, az, nx, nz));
      fn(len, k);
      this.s.pop();
    });
  }
  wallSide(len, h, k) {
    const s = this.s,
      n = Math.max(2, Math.round(len / 9)),
      bay = len / n;
    this.wallQuad(0, len, 1, h, 0, this.wall);
    this.wallQuad(0, len, 0, 1, 0.06, WALL.CONCRETE, [0.27, 0.265, 0.25]);
    // tall windows up high, brick halls get piers between them
    this.mat(s, CTM.FACADE, this.col, this.wall | (WIN.LOFT << 3), Math.round(bay * 20), 72, this.seed);
    s.quad(0, h - 4.2, 0.02, len, h - 4.2, 0.02, len, h - 0.6, 0.02, 0, h - 0.6, 0.02, 0, 0, n, 1);
    this.mat(
      s,
      CTM.STONE,
      this.col.map(v => v * 0.8),
    );
    if (this.wall === WALL.BRICK)
      for (let i = 0; i <= n; i++) this.slab(s, clamp(i * bay - 0.35, 0, len - 0.7), clamp(i * bay + 0.35, 0.7, len), 0, h, 0, 0.22);
    this.mat(s, CTM.PAINT, DARK_STEEL, 120, 120);
    this.slab(s, -0.1, len + 0.1, h - 0.25, h + 0.15, 0, 0.25);
    if (k % 2) return;
    // loading doors with a canopy, one bay carries the name
    const tint = this.pick([
      [0.42, 0.43, 0.42],
      [0.12, 0.2, 0.3],
      [0.45, 0.3, 0.08],
    ]);
    for (let i = 0; i < n; i++) {
      if ((i + k) % 3 === 2) continue;
      const x = (i + 0.5) * bay;
      this.mat(s, CTM.SHUTTER, tint);
      s.quad(x - 2.1, 0, 0.08, x + 2.1, 0, 0.08, x + 2.1, 4, 0.08, x - 2.1, 4, 0.08, 0, 0, 4.2, 4);
      this.mat(s, CTM.PAINT, [0.5, 0.4, 0.06], 110);
      this.slab(s, x - 2.35, x - 2.1, 0, 4.25, 0, 0.16);
      this.slab(s, x + 2.1, x + 2.35, 0, 4.25, 0, 0.16);
      this.slab(s, x - 2.35, x + 2.35, 4, 4.25, 0, 0.16);
    }
    this.mat(s, CTM.PAINT, DARK_STEEL, 120, 120);
    this.slab(s, 1, len - 1, 4.55, 4.75, 0, 2.3);
    const r = CITY.reg['w' + Math.floor(this.seed * 6)] || [0, 0, 1, 1],
      w = Math.min(len * 0.6, 16),
      y = Math.min(h - 1.9, 5.3);
    this.mat(s, CTM.SIGN, this.col, 30, 0);
    s.quad(
      len / 2 - w / 2,
      y,
      0.3,
      len / 2 + w / 2,
      y,
      0.3,
      len / 2 + w / 2,
      y + w * 0.082,
      0.3,
      len / 2 - w / 2,
      y + w * 0.082,
      0.3,
      r[0],
      r[3],
      r[2],
      r[1],
    );
  }
  roofMat(variant) {
    this.mat(this.s, CTM.ROOF, this.wall === WALL.BRICK ? [0.13, 0.13, 0.135] : [0.3, 0.31, 0.31], variant === undefined ? ROOF.METAL : variant);
  }
  gables(w, d, h) {
    const s = this.s,
      n = Math.max(1, Math.round(w / 19)),
      b = w / n,
      r = b * 0.17,
      len = Math.hypot(b / 2, r);
    for (let i = 0; i < n; i++) {
      const x = i * b,
        m = x + b / 2;
      this.roofMat();
      s.quad(x, h, -d, x, h, 0, m, h + r, 0, m, h + r, -d, 0, 0, d, len);
      s.quad(x + b, h, 0, x + b, h, -d, m, h + r, -d, m, h + r, 0, 0, 0, d, len);
      this.mat(s, CTM.WALL, this.col, this.wall, 0, 0, this.seed);
      s.tri(s.v(x, h, 0, 0, 0, 1, x, h), s.v(x + b, h, 0, 0, 0, 1, x + b, h), s.v(m, h + r, 0, 0, 0, 1, m, h + r));
      s.tri(s.v(x + b, h, -d, 0, 0, -1, x, h), s.v(x, h, -d, 0, 0, -1, x + b, h), s.v(m, h + r, -d, 0, 0, -1, m, h + r));
      this.mat(s, CTM.PAINT, [0.4, 0.41, 0.41], 110, 140);
      for (let k = 0; k < 3; k++) s.cyl(m, h + r - 0.2, (-(k + 0.5) * d) / 3, 0.45, h + r + 0.9, 0.45, 10, false, true);
    }
  }
  sawTeeth(w, d, h) {
    const s = this.s,
      n = Math.max(3, Math.round(d / 8.5)),
      t = d / n,
      r = 3.1;
    for (let i = 0; i < n; i++) {
      const z = -i * t,
        zb = z - t;
      this.roofMat();
      s.quad(0, h, z, w, h, z, w, h + r, zb, 0, h + r, zb, 0, 0, w, Math.hypot(t, r));
      this.mat(s, CTM.CURTAIN, [0.32, 0.4, 0.44], 0, 32, 40, this.seed);
      s.quad(w, h, zb, 0, h, zb, 0, h + r, zb, w, h + r, zb, 0, 0, w, r);
      this.mat(s, CTM.WALL, this.col, this.wall, 0, 0, this.seed);
      s.tri(s.v(0, h, zb, -1, 0, 0, zb, h), s.v(0, h, z, -1, 0, 0, z, h), s.v(0, h + r, zb, -1, 0, 0, zb, h + r));
      s.tri(s.v(w, h, z, 1, 0, 0, z, h), s.v(w, h, zb, 1, 0, 0, zb, h), s.v(w, h + r, zb, 1, 0, 0, zb, h + r));
    }
    // brick stack at the back corner
    this.mat(s, CTM.WALL, [0.22, 0.1, 0.07], WALL.BRICK, 0, 0, this.seed);
    s.cyl(w - 3, h, -d + 3, 1.5, h + 21, 1.05, 14, false, true);
  }
  flatRoof(w, d, h) {
    const s = this.s,
      R = this.rnd;
    this.mat(s, CTM.GROUND, [0.22, 0.22, 0.215], 3);
    s.quad(0, h, 0, w, h, 0, w, h, -d, 0, h, -d);
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 3; k++) {
        const x = ((i + 0.5) * w) / 4,
          z = (-(k + 0.5) * d) / 3;
        this.mat(s, CTM.PAINT, [0.4, 0.4, 0.39], 120);
        if (R() < 0.3) this.box(s, x - 1.8, x + 1.8, h, h + 1.6, z - 1.2, z + 1.2);
        else {
          this.box(s, x - 2.4, x + 2.4, h, h + 0.35, z - 1.1, z + 1.1);
          this.mat(s, CTM.GLASS, [0.3, 0.38, 0.4]);
          s.quad(x - 2.2, h + 0.37, z + 0.9, x + 2.2, h + 0.37, z + 0.9, x + 2.2, h + 0.37, z - 0.9, x - 2.2, h + 0.37, z - 0.9);
        }
      }
  }
}

// oval bowl: glass foot, leaning louvres, a white roof ring around an open pitch
class Arena extends House {
  build() {
    const l = this.lot,
      s = this.s,
      n = 56,
      a = l.w / 2,
      b = l.d / 2;
    this.seed = 0.5;
    s.push(m4at(l.x + a, ROADS.city.curbY, l.z - b, 1, 0, 0, 1));
    const ring = (k, y) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const t = (i / n) * TAU;
        return [Math.cos(t) * a * k, y, Math.sin(t) * b * k];
      });
    // band between two rings, flip = seen from inside
    const band = (p, q, flip, v) => {
      for (let i = 0; i < n; i++) {
        const [c, d, e, f] = flip ? [p[i], p[i + 1], q[i + 1], q[i]] : [p[i + 1], p[i], q[i], q[i + 1]],
          u = i * 7;
        s.quad(...c, ...d, ...e, ...f, u, 0, u + 7, v || 1);
      }
    };
    this.mat(s, CTM.CURTAIN, [0.26, 0.33, 0.38], 1, 35, 60, this.seed);
    band(ring(0.93, 0), ring(0.93, 6), false, 6);
    this.mat(s, CTM.STONE, [0.42, 0.41, 0.39]);
    band(ring(0.93, 6), ring(1, 6.4));
    this.mat(s, CTM.SHUTTER, [0.42, 0.44, 0.46]);
    band(ring(1, 6.4), ring(1.05, 21), false, 14.6);
    this.mat(s, CTM.GLOW, AMBER, 110);
    band(ring(1.052, 21), ring(1.052, 21.5));
    this.mat(s, CTM.PAINT, [0.5, 0.51, 0.52], 90, 60);
    band(ring(1.05, 21.5), ring(1.03, 24));
    band(ring(1.03, 24), ring(0.66, 27.5));
    band(ring(0.66, 27.5), ring(0.655, 26.3));
    this.mat(s, CTM.PAINT, [0.16, 0.17, 0.18], 130);
    band(ring(0.9, 20), ring(0.66, 26.3), true);
    // seats step down to the pitch
    for (let k = 0; k < 6; k++) {
      this.mat(s, CTM.PAINT, k % 2 ? [0.1, 0.17, 0.3] : [0.33, 0.33, 0.33], 150);
      band(ring(lerp(0.44, 0.9, k / 6), 1.4 + k * 3), ring(lerp(0.44, 0.9, (k + 1) / 6), 1.4 + (k + 1) * 3), true);
    }
    this.mat(s, CTM.HEDGE, [0.1, 0.19, 0.05]);
    const c = s.v(0, 1.4, 0, 0, 1, 0, 0, 0),
      e = s.nv;
    for (const p of ring(0.44, 1.4)) s.v(p[0], p[1], p[2], 0, 1, 0, p[0], p[2]);
    for (let i = 0; i < n; i++) s.tri(c, e + i + 1, e + i);
    // roof masts with cables
    this.mat(s, CTM.PAINT, [0.55, 0.56, 0.57], 80, 150);
    for (let i = 0; i < 8; i++) {
      const t = ((i + 0.5) / 8) * TAU,
        x = Math.cos(t) * a * 1.08,
        z = Math.sin(t) * b * 1.08;
      s.tube(
        [
          [x, 0, z],
          [x * 1.03, 40, z * 1.03],
        ],
        0.55,
        8,
      );
      for (const k of [0.7, 0.86])
        s.tube(
          [
            [x * 1.03, 39.6, z * 1.03],
            [(x / 1.08) * k, 26.6, (z / 1.08) * k],
          ],
          0.09,
          4,
        );
    }
    s.pop();
  }
}

// observation tower on the civic square, seen from the whole map
class Spire extends House {
  build() {
    const l = this.lot,
      s = this.s,
      y0 = ROADS.city.curbY;
    this.seed = 0.37;
    s.push(m4at(l.x + l.w / 2, y0, l.z - l.d / 2, 1, 0, 0, 1));
    const drum = (r0, y1, r1, y2, id, c, ...m) => {
      this.mat(s, id, c, ...m);
      s.cyl(0, y1, 0, r0, y2, r1, 32, false, false);
    };
    // round hall
    this.mat(s, CTM.STONE, [0.36, 0.35, 0.33]);
    s.cyl(0, 0, 0, 17, 0.9, 17, 32, false, true);
    this.mat(s, CTM.CURTAIN, [0.3, 0.39, 0.44], 1, 40, 80, this.seed);
    this.turn(15, 0.9, 9.5);
    drum(17.4, 9.5, 17.4, 10.6, CTM.PAINT, [0.5, 0.5, 0.49], 100, 60);
    this.mat(s, CTM.GROUND, [0.3, 0.3, 0.3], 3);
    s.cyl(0, 10.5, 0, 17.4, 10.6, 17.4, 32, false, true);
    // three tapering fins around a slim core
    drum(4.6, 9, 3, 214, CTM.CURTAIN, [0.34, 0.42, 0.47], 0, 34, 70, this.seed);
    this.mat(s, CTM.PAINT, [0.5, 0.5, 0.485], 120);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + 0.5;
      s.push(m4at(0, 0, 0, Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)));
      this.fin(12.5, 4.6, 166);
      s.pop();
    }
    // pod: bowl, two lit decks, roof
    drum(4.5, 160, 13.5, 169, CTM.PAINT, [0.46, 0.46, 0.45], 80, 90);
    drum(13.5, 169, 14.6, 170, CTM.PAINT, [0.4, 0.4, 0.4], 80, 120);
    drum(14.2, 170, 14.8, 174.4, CTM.GLOW, [0.85, 0.78, 0.6], 34);
    drum(15.6, 174.4, 15.6, 175.6, CTM.PAINT, [0.5, 0.5, 0.49], 80, 120);
    drum(14.6, 175.6, 13.4, 180, CTM.GLOW, [0.85, 0.78, 0.6], 26);
    this.mat(s, CTM.PAINT, [0.05, 0.05, 0.055], 90, 160);
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * TAU,
        c = Math.cos(a),
        q = Math.sin(a);
      s.tube(
        [
          [c * 14.4, 170, q * 14.4],
          [c * 15, 174.4, q * 15],
        ],
        0.09,
        3,
      );
      s.tube(
        [
          [c * 14.8, 175.6, q * 14.8],
          [c * 13.5, 180, q * 13.5],
        ],
        0.09,
        3,
      );
    }
    drum(14.2, 180, 4, 187, CTM.PAINT, [0.44, 0.45, 0.45], 70, 120);
    drum(5.4, 206, 5.4, 209, CTM.GLOW, [0.85, 0.78, 0.6], 40);
    this.mat(s, CTM.PAINT, [0.5, 0.5, 0.49], 80, 120);
    s.cyl(0, 209, 0, 6, 210, 2, 24, true, true);
    this.spire(0, 210, 0, 48);
    s.pop();
  }
  // tower mullion wall around a circle
  turn(r, y0, y1) {
    const n = 32;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        b = ((i + 1) / n) * TAU,
        w = (r * TAU) / n;
      this.s.quad(
        Math.cos(b) * r,
        y0,
        Math.sin(b) * r,
        Math.cos(a) * r,
        y0,
        Math.sin(a) * r,
        Math.cos(a) * r,
        y1,
        Math.sin(a) * r,
        Math.cos(b) * r,
        y1,
        Math.sin(b) * r,
        i * w,
        0,
        (i + 1) * w,
        y1 - y0,
      );
    }
  }
  // wedge that leans on the core: r0 at the ground, r1 at the top
  fin(r0, r1, h) {
    const s = this.s,
      t = 0.9,
      n = 10,
      r = u => r1 + (r0 - r1) * Math.pow(1 - u, 2.2);
    for (let i = 0; i < n; i++) {
      const a = i / n,
        b = (i + 1) / n,
        [ra, rb, ya, yb] = [r(a), r(b), a * h, b * h];
      s.quad(ra, ya, t, ra, ya, -t, rb, yb, -t, rb, yb, t);
      s.quad(0, ya, t, ra, ya, t, rb, yb, t, 0, yb, t);
      s.quad(ra, ya, -t, 0, ya, -t, 0, yb, -t, rb, yb, -t);
    }
  }
}

// brick tower of the market square with a clock on every side
class ClockTower extends House {
  build() {
    const l = this.lot,
      s = this.s,
      w = 7.6,
      brick = [0.24, 0.115, 0.075],
      stone = [0.42, 0.39, 0.32];
    this.st = HOUSE_STYLES[1];
    this.seed = 0.61;
    s.push(m4at(l.x + l.w / 2, ROADS.city.curbY, l.z - l.d / 2, 1, 0, 0, 1));
    this.mat(s, CTM.STONE, stone);
    this.box(s, -5, 5, 0, 0.6, -5, 5);
    this.box(s, -4.4, 4.4, 0.6, 5.2, -4.4, 4.4);
    for (let k = 0; k < 4; k++) {
      const a = (k * PI) / 2;
      s.push(m4at(Math.sin(a) * (w / 2), 0, Math.cos(a) * (w / 2), Math.cos(a), -Math.sin(a), Math.sin(a), Math.cos(a)));
      this.face(w, brick, stone);
      s.pop();
    }
    this.mat(s, CTM.STONE, stone);
    for (const y of [5.2, 25.6, 33.4, 41.2]) this.box(s, -w / 2 - 0.5, w / 2 + 0.5, y, y + 0.6, -w / 2 - 0.5, w / 2 + 0.5);
    this.mat(s, CTM.ROOF, [0.09, 0.19, 0.16], ROOF.METAL);
    const e = w / 2 + 0.3,
      top = 54;
    for (let k = 0; k < 4; k++) {
      const a = (k * PI) / 2,
        c = Math.cos(a),
        q = Math.sin(a),
        P = [
          [-e, 41.8, e],
          [e, 41.8, e],
          [0, top, 0],
        ].map(([x, y, z]) => s.v(x * c + z * q, y, -x * q + z * c, q, 0.35, c, x, y - 41.8));
      s.tri(...P);
    }
    this.mat(s, CTM.PAINT, [0.5, 0.36, 0.1], 60, 220);
    s.cyl(0, top - 0.4, 0, 0.12, top + 3.4, 0.03, 6, false, true);
    s.cyl(0, top + 0.6, 0, 0.35, top + 1.2, 0.35, 8, true, true);
    s.pop();
  }
  face(w, brick, stone) {
    const s = this.s,
      h = w / 2;
    this.wallQuad(-h, h, 5.8, 41.2, 0, WALL.BRICK, brick);
    this.mat(s, CTM.STONE, stone);
    for (const u of [-1, 1]) this.slab(s, u * (h - 0.45) - 0.45, u * (h - 0.45) + 0.45, 5.8, 41.2, 0, 0.16);
    // door, slit windows, clock, bell openings
    this.mat(s, CTM.PAINT, [0.09, 0.05, 0.03], 120);
    this.slab(s, -1, 1, 0.6, 3.6, 0.6, 0.66);
    this.mat(s, CTM.GLASS, [0.04, 0.05, 0.06]);
    for (const y of [9, 14.5, 20]) s.quad(-0.35, y, 0.03, 0.35, y, 0.03, 0.35, y + 2.6, 0.03, -0.35, y + 2.6, 0.03);
    for (const u of [-1.4, 1.4]) s.quad(u - 0.75, 34.8, 0.03, u + 0.75, 34.8, 0.03, u + 0.75, 40, 0.03, u - 0.75, 40, 0.03);
    this.dial(0, 29.8, 0.2);
  }
  dial(x, y, z) {
    const s = this.s,
      disc = (r, dz) => {
        const c = s.v(x, y, z + dz, 0, 0, 1, 0, 0),
          i0 = s.nv;
        for (let k = 0; k <= 32; k++) s.v(x + Math.cos((k / 32) * TAU) * r, y + Math.sin((k / 32) * TAU) * r, z + dz, 0, 0, 1, 0, 0);
        for (let k = 0; k < 32; k++) s.tri(c, i0 + k, i0 + k + 1);
      },
      bar = (a, r0, r1, half) => {
        const c = Math.sin(a),
          q = Math.cos(a),
          p = (r, u) => [x + c * r + q * u, y + q * r - c * u, z + 0.09];
        s.quad(...p(r0, half), ...p(r1, half), ...p(r1, -half), ...p(r0, -half));
        s.quad(...p(r0, -half), ...p(r1, -half), ...p(r1, half), ...p(r0, half));
      };
    this.mat(s, CTM.PAINT, [0.03, 0.03, 0.032], 80, 120);
    disc(2.75, 0);
    this.mat(s, CTM.GLOW, [0.95, 0.9, 0.76], 60);
    disc(2.5, 0.05);
    this.mat(s, CTM.PAINT, [0.02, 0.02, 0.022], 90);
    for (let k = 0; k < 12; k++) bar((k / 12) * TAU, k % 3 ? 2.1 : 1.85, 2.35, k % 3 ? 0.05 : 0.09);
    bar(4.95, -0.3, 1.45, 0.11);
    bar(1.05, -0.4, 2.1, 0.07);
  }
}
const LOT_KINDS = { shed: Shed, arena: Arena, spire: Spire, clock: ClockTower };
