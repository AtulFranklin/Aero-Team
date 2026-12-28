// school with its field, the row of village shops and the greens
class School extends Villa {
  build() {
    const s = this.s,
      l = this.lot;
    this.seed = 0.42;
    this.wall = WALL.BRICK;
    this.col = BRICKS[1];
    this.trim = TRIM_WHITE;
    this.door = DOORS[1];
    const M = m4at(l.x, l.y, l.z, 1, 0, 0, 1);
    this.push(M);
    const wing = (x0, x1, z0, z1, rows, h) => {
      this.body(x0, x1, z0, z1, 0.15, rows, h);
      const y = 0.15 + rows.length * h;
      this.mat(s, CTM.PAINT, [0.5, 0.5, 0.48], 120);
      this.box(s, x0 - 0.5, x1 + 0.5, y, y + 0.5, z0 - 0.5, z1 + 0.5);
      this.mat(s, CTM.GROUND, [0.2, 0.2, 0.2], 3);
      s.quad(x0 - 0.4, y + 0.51, z1 + 0.4, x1 + 0.4, y + 0.51, z1 + 0.4, x1 + 0.4, y + 0.51, z0 - 0.4, x0 - 0.4, y + 0.51, z0 - 0.4);
    };
    const long = 'WWW.'.repeat(8),
      wide = 'WWW.'.repeat(3),
      end = 'WW.WW';
    wing(
      -52,
      52,
      -9,
      9,
      [0, 1].map(() => [long, end, long, end]),
      3.6,
    );
    wing(-52, -36, 9, 42, [[end, wide, end, wide]], 3.8);
    wing(
      28,
      52,
      9,
      40,
      [
        ['.', '.', '.', '.'],
        [wide, wide, wide, wide],
      ],
      4,
    ); // gym with high windows
    // entrance hall on the street side
    this.both(m4at(0, 0, -9, -1, 0, 0, -1), () => {
      this.mat(s, CTM.CURTAIN, [0.34, 0.42, 0.45], 1, 36, 70, this.seed);
      s.quad(-6, 0.1, 0.1, 6, 0.1, 0.1, 6, 7, 0.1, -6, 7, 0.1, 0, 0, 12, 7);
      this.mat(s, CTM.PAINT, [0.05, 0.14, 0.3], 90);
      this.slab(s, -8, 8, 3.2, 3.6, 0, 5);
      for (const x of [-7.4, 7.4]) s.cyl(x, 0, 4.4, 0.16, 3.2, 0.16, 10, false, false);
      this.mat(s, CTM.STONE, TRIM_WHITE, CLEAN);
      this.slab(s, -6.6, 6.6, 7, 8.6, 0, 0.4);
    });
    this.pop();
  }
}
LOT_KINDS.school = School;
const siteAsphalt = (b, x0, z0, x1, z1, y) => {
  b.mat(CTM.GROUND, 2);
  b.color(1, 1, 1);
  b.quad(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0, -1, 0, -1, 1);
};
// car park along the street: asphalt, painted bays, two entrances over the verge
function siteCarPark(b, q) {
  const [x0, z0, x1] = q.box,
    [ox, oz, n] = SITE_BAYS[q.kind],
    y = q.y + 0.03,
    bays = x0 + ox;
  siteAsphalt(b, x0 + 2, z0 + 2.5, x1 - 2, z0 + 22, y);
  // bay lines run along z here, so they are plain paint
  b.mat(CTM.PAINT, 180);
  b.color(0.5, 0.5, 0.48);
  for (let k = 0; k <= n; k++) {
    const x = bays + k * BAY_W;
    b.quad(x - 0.05, y + 0.015, z0 + oz + BAY_L, x + 0.05, y + 0.015, z0 + oz + BAY_L, x + 0.05, y + 0.015, z0 + oz, x - 0.05, y + 0.015, z0 + oz);
  }
  for (const x of [x0 + 7, x1 - 9]) {
    const e = roadEdgeFrom(x, z0);
    if (!e) continue;
    siteApron(b, x - 3.4, x + 3.4, e, z0 + 2.6, y);
  }
}
const _sq = new Float64Array(6);
// edge of the street straight north of a point: [z, height of the asphalt]
function roadEdgeFrom(x, z) {
  for (let d = 0; d < 16; d += 0.1) if (roadSampleQ(x, z - d, _sq) && _sq[0] <= _sq[2]) return [z - d, _sq[1]];
  return null;
}
function siteApron(b, x0, x1, [ze, ye], z1, y1) {
  const rows = [
    [ze - 0.25, ye + 0.006],
    [ze + 0.1, ye + SUB.rise + 0.025],
    [ze + SUB.walk + 0.2, ye + SUB.rise + 0.03],
    [z1, y1 + 0.004],
  ];
  b.mat(CTM.GROUND, 4);
  b.color(0.27, 0.265, 0.25);
  for (let i = 0; i < 3; i++) {
    const [a, c] = [rows[i], rows[i + 1]];
    b.quad(x0, c[1], c[0], x1, c[1], c[0], x1, a[1], a[0], x0, a[1], a[0]);
  }
}
const SITES = {
  school(q, S, shell, lot) {
    const [x0, z0, x1, z1] = q.box,
      y = q.y,
      b = S.b,
      cx = (x0 + x1) / 2;
    siteCarPark(b, q);
    lot({ kind: 'school', x: cx, z: z0 + 38, y: y - 0.05, nx: 0, nz: 1, w: 104, d: 18 });
    for (const [a, c, d, e] of [
      [-52, 52, -9, 9],
      [-52, -36, 9, 42],
      [28, 52, 9, 40],
    ])
      ROADS.aabbs.push([cx + a, z0 + 38 + d, cx + c, z0 + 38 + e]);
    S.at(cx - 10, y, z0 + 25.5, 1, 0, () => S.flag(0));
    // yard and playground between the wings
    b.mat(CTM.GROUND, 4);
    b.color(0.2, 0.2, 0.2);
    b.quad(cx - 34, y + 0.03, z0 + 78, cx + 26, y + 0.03, z0 + 78, cx + 26, y + 0.03, z0 + 48, cx - 34, y + 0.03, z0 + 48);
    S.at(cx - 14, y + 0.02, z0 + 66, 1, 0, () => S.playground());
    S.at(cx - 4, y, z1 - 48, 1, 0, () => S.pitch(96, 60));
    for (const s of [-1, 1]) S.at(cx - 4 + s * 53, y, z1 - 48, 0, -s, () => S.bleachers());
  },
  // two-storey row facing the street, parking in front
  shops(q, S, shell, lot) {
    const [x0, z0, x1] = q.box,
      widths = [22, 17, 24, 18, 21],
      looks = [6, 0, 9, 1, 6];
    siteCarPark(S.b, q);
    let x = x1 - 16;
    widths.forEach((w, k) => {
      lot({
        x,
        z: z0 + 27,
        y: q.y + 0.12,
        nx: 0,
        nz: -1,
        w,
        d: 14,
        floors: 1 + (k % 2),
        faces: [F_SHOP, k === 4 ? F_SHOP : F_PARTY, F_BACK, k === 0 ? F_SHOP : F_PARTY],
        seed: 0.13 + k * 0.171,
        tall: 0,
        looks: [looks[k]],
      });
      ROADS.aabbs.push([x - w, z0 + 27, x, z0 + 41]);
      x -= w;
    });
    S.b.mat(CTM.GROUND, 0);
    S.b.color(0.34, 0.33, 0.31);
    S.b.box((x + x1 - 16) / 2, q.y - 0.14, z0 + 24.6, x1 - 16 - x, 0.52, 4.8);
    for (let k = 0; k < 6; k++) S.at(x0 + 18 + k * 17, q.y + 0.12, z0 + 23, 1, 0, () => (k % 2 ? S.bench() : S.planter()));
  },
  green(q, S) {
    const [x0, z0, x1, z1] = q.box,
      y = q.y,
      cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    S.at(cx, y + 0.02, cz - 14, 1, 0, () => S.playground());
    S.at(cx + 6, y, cz + 24, 1, 0, () => S.bandstand());
    ROADS.aabbs.push([cx + 1.8, cz + 19.8, cx + 10.2, cz + 28.2]);
    S.b.mat(CTM.GROUND, 7);
    S.b.color(0.36, 0.31, 0.23);
    S.b.quad(cx - 1.2, y + 0.025, z1 - 3, cx + 1.2, y + 0.025, z1 - 3, cx + 1.2, y + 0.025, z0 + 3, cx - 1.2, y + 0.025, z0 + 3);
    every(z0 + 10, z1 - 10, 15, (z, i) => S.at(cx - 2.2, y, z, 0, 1, () => (i % 2 ? S.lantern() : S.bench())));
  },
};
function suburbSites(shell, yards, skip) {
  const S = new Street(yards.b);
  for (const q of ROADS.suburb.sites) {
    SITES[q.kind](q, S, shell, l => {
      skip.nv = skip.ni = 0;
      lotBuild(shell.b, skip, l);
      shell.done(1500);
      ROADS.suburb.halls.push(l);
    });
    yards.done(700);
  }
}
Object.assign(Street.prototype, {
  // football pitch, painted lines and two goals. w along x
  pitch(w, d) {
    const b = this.b,
      line = (x0, x1, z0, z1) => b.quad(x0, 0.03, z1, x1, 0.03, z1, x1, 0.03, z0, x0, 0.03, z0);
    this.mat(CTM.PAINT, [0.5, 0.5, 0.48], 200);
    for (const s of [-1, 1]) {
      line(-w / 2, w / 2, (s * d) / 2 - 0.09, (s * d) / 2 + 0.09);
      line((s * w) / 2 - 0.09, (s * w) / 2 + 0.09, -d / 2, d / 2);
      const a = s * (w / 2 - 14);
      line(a - 0.06, a + 0.06, -16, 16);
      for (const z of [-16, 16]) line(Math.min(a, (s * w) / 2), Math.max(a, (s * w) / 2), z - 0.06, z + 0.06);
    }
    line(-0.06, 0.06, -d / 2, d / 2);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU,
        c = ((i + 1) / 32) * TAU,
        p = (t, r) => [Math.cos(t) * r, 0.03, Math.sin(t) * r];
      b.quad(...p(c, 9.1), ...p(a, 9.1), ...p(a, 8.98), ...p(c, 8.98));
    }
    this.mat(CTM.PAINT, [0.58, 0.58, 0.56], 90);
    for (const s of [-1, 1]) {
      const x = (s * w) / 2;
      for (const z of [-3.6, 3.6]) this.cyl(x, z, 0, 2.44, 0.06, 0.06, 8);
      b.tube(
        [
          [x, 2.44, -3.66],
          [x, 2.44, 3.66],
        ],
        0.06,
        8,
      );
      for (const z of [-3.6, 3.6])
        b.tube(
          [
            [x, 2.44, z],
            [x + s * 1.6, 0, z],
          ],
          0.035,
          5,
        );
    }
  },
  bleachers() {
    this.mat(CTM.PAINT, STEEL, 100, 150);
    for (let k = 0; k < 4; k++) this.box(-9, 9, 0.35 + k * 0.4, 0.42 + k * 0.4, k * 0.8, k * 0.8 + 0.4);
    for (const x of [-8.6, 0, 8.6])
      this.b.tube(
        [
          [x, 0, 0],
          [x, 1.6, 3.2],
          [x, 0, 3.2],
        ],
        0.05,
        4,
      );
  },
});
