// props of the bigger blocks: garden, squares, market, estates, yards
const solidBox = (x, z, a, c) => ROADS.aabbs.push([x - a, z - c, x + a, z + c]);
// calls fn(position) at even steps between two values
const every = (a, b, step, fn) => {
  const n = Math.max(1, Math.round((b - a) / step));
  for (let i = 0; i <= n; i++) fn(lerp(a, b, i / n), i);
};
// lift = above the slab, paths over a lawn need more
const paving = (b, x0, z0, x1, z1, variant, c, lift = 0.004) => {
  const y = ROADS.city.curbY + lift;
  b.mat(CTM.GROUND, variant);
  b.color(...c);
  b.quad(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0);
};
const BLOCK_PROPS = {
  // stone basins with jets and benches, one carries the big wheel
  garden(S, q, done) {
    const y = ROADS.city.curbY,
      cx = (q[0] + q[2]) / 2,
      z0 = q[1] + BASIN.end,
      z1 = q[3] - BASIN.end,
      n = Math.max(2, Math.round((z1 - z0) / 80)),
      hw = BASIN.hw;
    paving(S.b, cx - hw - 5, q[1] + CITY_SW, cx + hw + 5, q[3] - CITY_SW, 1, [0.36, 0.34, 0.31]);
    for (let k = 0; k < n; k++) {
      const a = lerp(z0, z1, k / n) + 4,
        c = lerp(z0, z1, (k + 1) / n) - 4,
        m = (a + c) / 2;
      S.at(cx, y, m, 1, 0, () => S.basin(hw, (c - a) / 2));
      solidBox(cx, m, hw + 0.4, (c - a) / 2 + 0.4);
      every(a + 5, c - 5, 13, (z, i) => {
        for (const s of [-1, 1]) {
          S.at(cx + s * (hw + 2.4), y, z, 0, -s, () => (i % 2 ? S.lantern() : S.bench()));
          if (i % 2 === 0) S.at(cx + s * (hw + 2.4), y, z + 2.2, 0, -s, () => S.bin());
        }
      });
      if (k === 0 && q[3] - q[1] > 300) {
        done(420);
        S.at(cx, y, m, 0, 1, () => S.wheel(hw + 2));
        for (const s of [-1, 1]) for (const t of [-1, 1]) solidAdd(cx + s * (hw + 2), m + t * 10, 0.6, SOLID_FIRM);
        done(3200, 7);
      }
    }
    done(420);
  },
  civic(S, q, done) {
    const y = ROADS.city.curbY,
      cx = (q[0] + q[2]) / 2,
      cz = (q[1] + q[3]) / 2;
    paving(S.b, q[0] + CITY_SW, q[1] + CITY_SW, q[2] - CITY_SW, q[3] - CITY_SW, 1, [0.37, 0.355, 0.33]);
    for (let k = 0; k < 16; k++) {
      const a = ((k + 0.5) / 16) * TAU,
        R = 30;
      S.at(cx + Math.cos(a) * R, y, cz + Math.sin(a) * R, Math.sin(a), -Math.cos(a), () =>
        k % 4 === 1 ? S.lantern() : k % 4 === 3 ? S.planter() : S.bench(),
      );
    }
    for (const s of [-1, 1]) {
      S.at(cx + s * 40, y, cz, 1, 0, () => S.fountain(4.5, true));
      solidBox(cx + s * 40, cz, 3.8, 3.8);
      for (let k = 0; k < 4; k++) S.at(cx + s * (18 + k * 5), y, q[3] - 9, 1, 0, () => S.flag(k));
    }
    done(520);
  },
  market(S, q, done) {
    const y = ROADS.city.curbY,
      cx = (q[0] + q[2]) / 2,
      cz = (q[1] + q[3]) / 2,
      e = 3;
    paving(S.b, q[0] + e, q[1] + e, q[2] - e, q[3] - e, 1, [0.27, 0.2, 0.165]);
    let k = 0;
    for (const x of [-30, -20, 20, 30])
      for (const z of [-27, -19, -11, 11, 19, 27]) {
        if ((k * 7) % 11 === 3) {
          k++;
          continue;
        }
        S.at(cx + x, y, cz + z, 0, x > 0 ? 1 : -1, () => S.stall(k));
        solidBox(cx + x, cz + z, 1.2, 1.7);
        k++;
      }
    for (const s of [-1, 1]) {
      S.at(cx + s * 11, y, cz, 0, s, () => S.bench());
      S.at(cx, y, cz + s * 11, s, 0, () => S.bench());
      for (const t of [-1, 1]) {
        S.at(cx + s * 12, y, cz + t * 12, 1, 0, () => S.lantern());
        S.at(cx + s * 41, y, cz + t * 41, 1, 0, () => S.lantern());
        for (let i = 0; i < 4; i++)
          S.at(cx + s * (8 + i * 3.2), y, cz + t * 38, 1, 0, () =>
            S.table(
              0,
              0,
              i % 2 === 0,
              [
                [0.42, 0.36, 0.24],
                [0.24, 0.05, 0.04],
                [0.05, 0.12, 0.1],
                [0.4, 0.38, 0.33],
              ][i],
            ),
          );
      }
    }
    done(420);
  },
  arena(S, q, done) {
    const y = ROADS.city.curbY,
      cx = (q[0] + q[2]) / 2,
      cz = (q[1] + q[3]) / 2;
    every(q[0] + 14, q[2] - 14, 15, (x, i) => {
      for (const z of [q[1] + 9, q[3] - 9]) S.at(x, y, z, 1, 0, () => (i % 3 ? S.planter() : S.lamp()));
    });
    for (let k = 0; k < 6; k++) S.at(cx - 12 + k * 4.8, y, q[3] - 22, 1, 0, () => S.flag(k % 3));
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        S.at(cx + s * 78, y, cz + t * 70, 1, 0, () => S.kiosk());
        solidBox(cx + s * 78, cz + t * 70, 1.8, 1.2);
      }
    done(420);
  },
  // containers stacked in the yards between the sheds
  works(S, q, done) {
    const y = ROADS.city.curbY,
      rnd = mkRng(Math.round(q[0] * 7 - q[1])),
      sheds = ROADS.city.lots.filter(l => l.kind === 'shed' && l.x > q[0] && l.x < q[2] && l.z > q[1] && l.z < q[3]);
    for (const l of sheds) {
      const x = l.x + l.w + 6;
      if (x > q[2] - 12) continue;
      for (let z = l.z - l.d + 9; z < l.z - 8; z += 14) {
        if (rnd() < 0.35) continue;
        const n = rnd() < 0.4 ? 2 : 1,
          long = rnd() < 0.6 ? 6 : 3;
        S.at(x, y, z, 0, 1, () => {
          for (let k = 0; k < n; k++) S.container(k * 2.6, long, Math.floor(rnd() * 5));
        });
        solidBox(x, z, 1.25, long + 0.05);
      }
      done(420);
    }
  },
  // paths along the slabs, benches and a play corner
  estate(S, q, done) {
    const y = ROADS.city.curbY,
      slabs = ROADS.city.lots.filter(l => l.x > q[0] && l.x < q[2] && l.z > q[1] && l.z < q[3]);
    for (const l of slabs) {
      paving(S.b, l.x - 2, l.z + 1.6, l.x + l.w + 2, l.z + 4, 4, [0.33, 0.325, 0.31], 0.05);
      paving(S.b, l.x - 4.2, l.z - l.d - 3, l.x - 2, l.z + 4, 4, [0.33, 0.325, 0.31], 0.05);
      every(l.x + 6, l.x + l.w - 6, 13, (x, i) => S.at(x, y, l.z + 5, -1, 0, () => (i % 3 === 1 ? S.lantern() : i % 3 ? S.bin() : S.bench())));
    }
    const l = slabs[slabs.length >> 1],
      px = l.x + l.w / 2,
      pz = l.z + 13;
    if (pz + 6 < q[3] - CITY_SW) S.at(px, y, pz, 1, 0, () => S.playground());
    done(320);
  },
};
Object.assign(Street.prototype, {
  // long pool with a stone rim and a line of jets, origin in the middle, z = long axis
  basin(hw, hl) {
    const b = this.b;
    this.mat(CTM.STONE, [0.4, 0.385, 0.35]);
    for (const s of [-1, 1]) {
      this.box(s * hw - 0.3, s * hw + 0.3, 0, 0.5, -hl - 0.3, hl + 0.3);
      this.box(-hw, hw, 0, 0.5, s * hl - 0.3, s * hl + 0.3);
    }
    this.mat(CTM.WATER, [0.03, 0.06, 0.065]);
    b.quad(-hw, 0.34, hl, hw, 0.34, hl, hw, 0.34, -hl, -hw, 0.34, -hl);
    every(-hl + 7, hl - 7, 9, z => {
      this.mat(CTM.STONE, [0.36, 0.35, 0.33]);
      this.cyl(0, z, 0.1, 0.55, 0.7, 0.5, 10);
      this.mat(CTM.PAINT, [0.6, 0.66, 0.68], 60);
      this.cyl(0, z, 0.5, 3.6, 0.1, 0.03, 5);
      for (let k = 0; k < 5; k++) {
        const c = Math.cos(k * 1.257),
          s = Math.sin(k * 1.257);
        b.tube(
          [
            [0, 3.5, z],
            [c * 0.6, 3, z + s * 0.6],
            [c * 1.1, 0.4, z + s * 1.1],
          ],
          0.025,
          4,
        );
      }
    });
  },
  // observation wheel, turns in the local x-y plane, legs stand clear of the water
  wheel(leg) {
    const b = this.b,
      R = 27,
      y = 31,
      n = 24,
      ring = (r, z) =>
        Array.from({ length: 49 }, (_, i) => {
          const a = (i / 48) * TAU;
          return [Math.cos(a) * r, y + Math.sin(a) * r, z];
        });
    this.mat(CTM.PAINT, [0.55, 0.56, 0.57], 80, 120);
    for (const z of [-1.3, 1.3]) {
      b.tube(ring(R, z), 0.22, 6);
      b.tube(ring(R - 2.2, z), 0.12, 5);
      for (const x of [-10, 10])
        b.tube(
          [
            [x, 0, Math.sign(z) * leg],
            [0, y, z * 1.5],
          ],
          0.5,
          8,
        );
    }
    b.push(m4at(0, y, 0, 1, 0, 0, 1));
    b.tube(
      [
        [0, 0, -3],
        [0, 0, 3],
      ],
      0.9,
      12,
    );
    b.pop();
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU,
        c = Math.cos(a),
        s = Math.sin(a);
      this.mat(CTM.PAINT, [0.5, 0.51, 0.52], 80, 160);
      for (const z of [-1.3, 1.3])
        b.tube(
          [
            [0, y, z * 0.9],
            [c * R, y + s * R, z],
          ],
          0.045,
          4,
        );
      const x = c * (R + 0.6),
        h = y + s * (R + 0.6) - 1.5;
      this.mat(
        CTM.PAINT,
        [
          [0.45, 0.07, 0.05],
          [0.06, 0.16, 0.3],
          [0.5, 0.36, 0.06],
        ][k % 3],
        70,
      );
      b.rbox(x, h - 0.75, 0, 1.9, 0.9, 1.9, 0.25, 1);
      b.rbox(x, h + 1.05, 0, 1.9, 0.35, 1.9, 0.15, 1);
      this.mat(CTM.GLASS, [0.16, 0.22, 0.25]);
      this.box(x - 0.85, x + 0.85, h - 0.3, h + 0.9, -0.85, 0.85);
      this.mat(CTM.GLOW, [1, 0.82, 0.45], 155);
      this.box(x - 0.25, x + 0.25, h + 0.92, h + 1.04, -0.25, 0.25);
    }
  },
  flag(k) {
    const b = this.b;
    this.mat(CTM.PAINT, [0.5, 0.52, 0.53], 60, 200);
    this.cyl(0, 0, 0, 9, 0.07, 0.04, 8);
    this.mat(
      CTM.AWNING,
      [
        [0.05, 0.12, 0.26],
        [0.42, 0.4, 0.36],
        [0.3, 0.05, 0.04],
      ][k % 3],
    );
    const w = [
      [0, 0],
      [0.9, 0.12],
      [1.8, -0.08],
      [2.5, 0.06],
    ];
    for (let i = 0; i < 3; i++) {
      const [a, c] = [w[i], w[i + 1]];
      b.quad(a[0], 7.3, a[1] + 0.004, c[0], 7.25, c[1] + 0.004, c[0], 8.75, c[1] + 0.004, a[0], 8.8, a[1] + 0.004);
      b.quad(c[0], 7.25, c[1] - 0.004, a[0], 7.3, a[1] - 0.004, a[0], 8.8, a[1] - 0.004, c[0], 8.75, c[1] - 0.004);
    }
  },
  // ribbed steel box, long axis x
  container(y, half, k) {
    this.b.mat(CTM.WALL, WALL.METAL);
    this.b.color(
      ...[
        [0.3, 0.07, 0.04],
        [0.05, 0.13, 0.24],
        [0.08, 0.2, 0.14],
        [0.4, 0.38, 0.34],
        [0.4, 0.22, 0.04],
      ][k],
      0.5,
    );
    this.box(-half, half, y + 0.05, y + 2.55, -1.2, 1.2);
    this.mat(CTM.PAINT, [0.16, 0.16, 0.17], 130, 60);
    for (const x of [-half, half]) for (const z of [-1.2, 1.2]) this.box(x - 0.07, x + 0.07, y, y + 2.6, z - 0.07, z + 0.07);
  },
  // climbing tower with slide, swings and a sand pit
  playground() {
    const b = this.b,
      RED = [0.42, 0.06, 0.04],
      BLUE = [0.05, 0.14, 0.32],
      GOLD = [0.5, 0.32, 0.05];
    this.mat(CTM.GROUND, [0.42, 0.35, 0.24], 7);
    b.quad(-9, 0.02, 6, 9, 0.02, 6, 9, 0.02, -6, -9, 0.02, -6);
    this.mat(CTM.PAINT, WOOD, 150);
    for (const z of [-6, 6]) this.box(-9.1, 9.1, 0, 0.22, z - 0.1, z + 0.1);
    for (const x of [-9, 9]) this.box(x - 0.1, x + 0.1, 0, 0.22, -6, 6);
    for (const x of [-6, -4]) for (const z of [-1, 1]) this.box(x - 0.07, x + 0.07, 0, 3.4, z - 0.07, z + 0.07);
    this.mat(CTM.PAINT, GOLD, 110);
    this.box(-6.1, -3.9, 1.5, 1.6, -1.1, 1.1);
    this.mat(CTM.PAINT, RED, 100);
    b.quad(-6.4, 3.3, 1.4, -3.6, 3.3, 1.4, -3.6, 4.2, 0, -6.4, 4.2, 0);
    b.quad(-3.6, 3.3, -1.4, -6.4, 3.3, -1.4, -6.4, 4.2, 0, -3.6, 4.2, 0);
    // slide with raised edges
    this.mat(CTM.PAINT, BLUE, 60, 60);
    b.quad(-3.9, 1.55, 0.35, -0.9, 0.25, 0.35, -0.9, 0.25, -0.35, -3.9, 1.55, -0.35);
    for (const z of [-0.38, 0.38])
      b.tube(
        [
          [-3.9, 1.65, z],
          [-0.9, 0.35, z],
          [-0.4, 0.3, z],
        ],
        0.05,
        5,
      );
    this.mat(CTM.PAINT, GOLD, 90);
    for (const z of [-0.4, 0.4])
      b.tube(
        [
          [-6.1, 1.6, z],
          [-7.1, 0, z],
        ],
        0.04,
        5,
      );
    for (let k = 1; k < 5; k++)
      b.tube(
        [
          [-6.1 - k * 0.2, 1.6 - k * 0.32, -0.4],
          [-6.1 - k * 0.2, 1.6 - k * 0.32, 0.4],
        ],
        0.03,
        4,
      );
    // swings
    this.mat(CTM.PAINT, RED, 100);
    for (const x of [2, 7])
      for (const z of [-1.3, 1.3])
        b.tube(
          [
            [x, 0, z],
            [x, 2.6, 0],
          ],
          0.05,
          6,
        );
    b.tube(
      [
        [2, 2.6, 0],
        [7, 2.6, 0],
      ],
      0.05,
      6,
    );
    for (const x of [3.2, 4.5, 5.8]) {
      this.mat(CTM.PAINT, IRON, 120);
      for (const u of [-0.22, 0.22]) this.box(x + u - 0.012, x + u + 0.012, 0.55, 2.6, -0.012, 0.012);
      this.box(x - 0.26, x + 0.26, 0.5, 0.55, -0.12, 0.12);
    }
    // spring riders
    for (const [x, z, c] of [
      [2.5, 4, BLUE],
      [5, 4.2, GOLD],
    ]) {
      this.mat(CTM.PAINT, IRON, 120);
      this.cyl(x, z, 0, 0.45, 0.1, 0.1, 8);
      this.mat(CTM.PAINT, c, 90);
      b.rbox(x, 0.68, z, 0.9, 0.42, 0.3, 0.12, 1);
    }
  },
});
