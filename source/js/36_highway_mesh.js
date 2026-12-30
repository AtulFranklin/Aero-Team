// what stands on the highway: median barrier, rails, lamps, sign gantries, the river and the bridge over it
const CONCRETE = [0.4, 0.39, 0.36],
  PYLON = [0.62, 0.61, 0.57],
  CABLE = [0.7, 0.7, 0.68];
const HW_LAMP = 15; // points between two lamps
// [share of the highway, direction, panels from the median outwards]
const HW_SIGNS = [
  [0.1, 1, ['hwBridge']],
  [0.26, 1, ['hwBridge', 'hwExitR']],
  [0.45, 1, ['gTrack']],
  [0.67, 1, ['hwSouthL', 'hwBridge']],
  [0.78, -1, ['hwBridge', 'hwSouthR']],
  [0.4, -1, ['hwExitL', 'hwMaple']],
];
const SHW_SIGNS = [
  [0.14, 1, ['hwSouth']],
  [0.52, 1, ['hwSouth', 'gTrack']],
  [0.85, 1, ['hwForest']],
  [0.82, -1, ['hwBridge']],
  [0.46, -1, ['hwSouthR', 'hwBridge']],
  [0.12, -1, ['hwBridge', 'hwExitR']],
];
const PYL = { at: 0.25, top: 64, base: 15.8, foot: 14, head: 2.4, stays: 10, first: 16 }; // share of the span, metres over the deck, half spreads

// edge rows of a highway line, k = 1 right side, -1 left, n points away from the middle
function hwyRows(P, i0, i1, k, step) {
  const out = [];
  for (let i = i0; i < i1; i += step) out.push(P[i]);
  out.push(P[i1]);
  return out.map(p => [p[0], p[1], p[2], -p[4] * k, p[3] * k]);
}
// calls fn(i0, i1) for every run of points with these look bits, in pieces short enough to cull
function hwyRuns(P, test, fn) {
  for (let i = 0; i < P.length - 1; i++) {
    let e = i;
    while (e < P.length - 1 && e - i < 40 && test(P[e][7]) && test(P[e + 1][7])) e++;
    if (e > i) {
      fn(i, e);
      i = e - 1;
    }
  }
}
// strips through a cross profile [offset, height]...
function profile(b, rows, pts) {
  for (let q = 0; q + 1 < pts.length; q++) edgeStrip(b, rows, pts[q], pts[q + 1]);
}
function hwyBarriers(S, done) {
  const b = S.b,
    out = HW.hw + HW.rail;
  for (const h of [ROADS.hwy, ROADS.hwySouth]) {
    if (!h) continue;
    const P = h.pts;
    hwyRuns(
      P,
      l => l & HW_MEDIAN,
      (i0, i1) => {
        S.mat(CTM.WALL, CONCRETE, WALL.CONCRETE | CLEAN);
        for (const k of [1, -1])
          profile(b, hwyRows(P, i0, i1, k, 2), [
            [0, 0.92],
            [0.09, 0.92],
            [0.14, 0.34],
            [0.3, 0.12],
            [0.3, -0.05],
          ]);
        for (let i = i0 + ((HW_LAMP - (i0 % HW_LAMP)) % HW_LAMP); i < i1; i += HW_LAMP) hwyLamp(S, P[i]);
        done(1100, 3);
      },
    );
    hwyRuns(
      P,
      l => (l & (HW_RAIL | HW_DECK)) === HW_RAIL,
      (i0, i1) => {
        for (const k of [1, -1]) {
          const R = hwyRows(P, i0, i1, k, 1);
          S.mat(CTM.PAINT, STEEL, 100, 170);
          for (const s of [1, -1]) {
            const back = R.map(r => [r[0] + r[3] * out, r[1], r[2] + r[4] * out, r[3] * -s, r[4] * -s]);
            profile(b, back, [
              [0, 0.8],
              [0.06, 0.72],
              [0.01, 0.62],
              [0.06, 0.52],
              [0, 0.44],
            ]);
          }
          for (const r of R) S.at(r[0] + r[3] * out, r[1], r[2] + r[4] * out, r[3], r[4], () => S.box(0.03, 0.13, -0.6, 0.76, -0.05, 0.05));
        }
        done(500, 3);
      },
    );
  }
}
// lamp in the median with an arm over each carriageway
function hwyLamp(S, p) {
  S.at(p[0], p[1], p[2], p[3], p[4], () => {
    S.mat(CTM.PAINT, STEEL, 110, 150);
    S.cyl(0, 0, 0.9, 10.4, 0.11, 0.07);
    S.box(-0.05, 0.05, 10.3, 10.42, -3, 3);
    for (const k of [-1, 1]) S.box(-0.17, 0.17, 10.3, 10.42, k * 3 - 0.55, k * 3 + 0.55);
    S.mat(CTM.GLOW, [1, 0.86, 0.64], 190);
    for (const k of [-1, 1]) S.box(-0.13, 0.13, 10.26, 10.3, k * 3 - 0.5, k * 3 + 0.5);
    worldLight(S.b, 0, 10.0, 0, 32, 120, 102, 74, 2, 0, -1, 0, 0);
  });
}
// post on the outside, arm over one carriageway, x runs to the right of travel, panels face the traffic
function hwyGantries(S, done) {
  const emit = (P, signs) => {
    for (const [u, dir, names] of signs) {
      const p = P[Math.round(u * (P.length - 1))],
        post = HW.hw + 1.1;
      S.at(p[0], p[1], p[2], -p[4] * dir, p[3] * dir, () => {
        S.mat(CTM.PAINT, STEEL, 110, 150);
        S.cyl(post, 0, -1.5, 8.7, 0.22, 0.17, 10);
        for (const y of [7.1, 8.4]) S.box(1.6, post, y - 0.09, y + 0.09, -0.09, 0.09);
        for (let x = 1.7; x < post; x += 1.6) S.box(x - 0.04, x + 0.04, 7.1, 8.4, -0.05, 0.05);
        names.forEach((n, k) => {
          const x = names.length > 1 ? 4 + k * 5.2 : 5.6;
          S.mat(CTM.PAINT, [0.3, 0.31, 0.32], 110, 150);
          S.box(x - 2.5, x + 2.5, 6.9, 8.6, 0.1, 0.15);
          S.sign(n, x, 6.9, 0.17, 5, 1.7, 34);
        });
      });
      solidAdd(p[0] - p[4] * dir * post, p[2] + p[3] * dir * post, 0.3, SOLID_FIRM);
      done(900, 3);
    }
  };
  emit(ROADS.hwy.pts, HW_SIGNS);
  if (ROADS.hwySouth) emit(ROADS.hwySouth.pts, SHW_SIGNS);
}

// board on two posts right of the road where the highway begins
function hwyBoards(S, done) {
  const P = ROADS.hwy.pts,
    link = ROADS.list[HW.link],
    board = (p, dir, off, name) => {
      const x = p[0] - p[4] * dir * off,
        z = p[2] + p[3] * dir * off;
      S.at(x, hfAt(x, z), z, -p[4] * dir, p[3] * dir, () => {
        S.mat(CTM.PAINT, STEEL, 110, 150);
        for (const k of [-1, 1]) S.cyl(k * 1.3, 0, -0.5, 3.4, 0.05, 0.05, 6);
        S.box(-1.95, 1.95, 2.05, 3.4, 0.05, 0.09);
        S.sign(name, 0, 2.08, 0.1, 3.86, 1.29);
        for (const k of [-1, 1]) solidAdd(x - p[4] * dir * k * 1.3, z + p[3] * dir * k * 1.3, 0.07, SOLID_FIRM);
      });
      done(500, 3);
    };
  board(P[12], 1, HW.slimHw + 3.2, 'hwBridge');
  board(P[P.length - 13], -1, HW.slimHw + 3.2, 'hwBridge');
  board(roadAt(link, 40), 1, link.hw + 3.2, 'hwBridge');
  if (ROADS.hwySouth) {
    const Q = ROADS.hwySouth.pts;
    board(Q[12], 1, HW.slimHw + 3.2, 'hwSouth');
    board(Q[Q.length - 13], -1, HW.slimHw + 3.2, 'hwSouthR');
  }
}

// ---- water ----
function riverMesh(S, done) {
  const b = S.b,
    over = 10, // reaches under the banks past shoreline noise
    p0 = RIVER_ARM[0],
    lead = p0[4] + over;
  S.mat(CTM.WATER, [0.02, 0.04, 0.045], 255);
  for (const e of [-1, 1])
    b.v(p0[0] - p0[2] * lead - p0[3] * e * lead, RIVER.y, p0[1] - p0[3] * lead + p0[2] * e * lead, 0, 1, 0, p0[0], e);
  let last = 0;
  for (let k = 0; k < RIVER_ARM.length - 1; k++) {
    const [ax, az, tx, tz, w] = RIVER_ARM[k],
      i = b.nv;
    for (const e of [-1, 1]) b.v(ax - tz * e * (w + over), RIVER.y, az + tx * e * (w + over), 0, 1, 0, ax, e);
    b.quadI(last, last + 1, i + 1, i);
    last = i;
  }
  for (let x = 1660, dx = 20; x < RIVER.x1; x += dx) {
    riverLineQ(x, _rv);
    const [z, , w] = _rv,
      i = b.nv;
    for (const e of [-1, 1]) b.v(x, RIVER.y, z + e * (w + 40), 0, 1, 0, x, e);
    b.quadI(last, last + 1, i + 1, i);
    last = i;
    if (x > 2600) dx = 60;
  }
  done(1e9, 5);
}

// ---- bridge ----
// four-sided post between two points [x, y, z] with half sizes [along x, along z]
function taperPost(b, p, q, a, c) {
  const at = (o, h, sx, sz) => [o[0] + h[0] * sx, o[1], o[2] + h[1] * sz],
    ring = [
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ];
  ring.forEach((s, k) => {
    const n = ring[(k + 1) & 3];
    b.quad(...at(p, a, ...n), ...at(p, a, ...s), ...at(q, c, ...s), ...at(q, c, ...n), 0, 0, Math.hypot(a[0], a[1]) * 1.4, q[1] - p[1]);
  });
  b.quad(...at(q, c, 1, 1), ...at(q, c, 1, -1), ...at(q, c, -1, -1), ...at(q, c, -1, 1));
}
// deck height u metres into a bridge
const deckYAt = (B, i0, i1, u) => {
  const P = ROADS.hwy.pts,
    f = clamp((u / B.L) * (i1 - i0), 0, i1 - i0),
    k = Math.min(i1 - i0 - 1, Math.floor(f));
  return lerp(P[i0 + k][1], P[i0 + k + 1][1], f - k);
};
const deckY = u => deckYAt(BRIDGE, ROADS.hwy.i0, ROADS.hwy.i1, u);
function bridgeDeck(S, done) {
  const b = S.b,
    w = HW.hw,
    { i0, i1, j0, j1 } = ROADS.hwy;
  for (const [a, z, B] of [
    [i0, i1, BRIDGE],
    [j0, j1, BRIDGE2],
  ]) {
    for (let i = a; i < z; i += 40) {
      const e = Math.min(z, i + 40);
      for (const k of [1, -1]) {
        const R = hwyRows(ROADS.hwy.pts, i, e, k, 2);
        S.mat(CTM.WALL, CONCRETE, WALL.CONCRETE | CLEAN);
        profile(b, R, [
          [w, -0.02],
          [w + 0.33, 0.04],
          [w + 0.38, 0.8],
          [w + 0.62, 0.8],
          [w + 0.7, -0.1],
          [w + 0.95, -0.12],
          [w + 0.95, -0.95],
          [6, -2.7],
          [0, -2.7],
        ]);
        S.mat(CTM.PAINT, STEEL, 90, 190);
        b.tube(
          R.map(r => [r[0] + r[3] * (w + 0.5), r[1] + 1.15, r[2] + r[4] * (w + 0.5)]),
          0.05,
          6,
        );
        for (const r of R) S.at(r[0] + r[3] * (w + 0.5), r[1], r[2] + r[4] * (w + 0.5), r[3], r[4], () => S.box(-0.03, 0.03, 0.78, 1.15, -0.03, 0.03));
      }
      done(3500, 7);
    }
    // walls that close the embankment, a steel joint across the lanes
    for (const u of [0, B.L])
      S.at(B.x + B.tx * u, deckYAt(B, a, z, u), B.z + B.tz * u, B.tx, B.tz, () => {
        const k = u ? -1 : 1;
        S.mat(CTM.WALL, CONCRETE, WALL.CONCRETE | CLEAN);
        S.box(Math.min(-2 * k, 4 * k), Math.max(-2 * k, 4 * k), -15, -0.45, -w - 1.1, w + 1.1);
        S.mat(CTM.PAINT, IRON, 110, 170);
        S.box(-0.16, 0.16, -0.1, 0.012, -w, w);
      });
    done(3500, 7);
  }
}
// local axes at u metres into the bridge: x along it, z to the right
const bridgeAt = (S, u, fn) => S.at(BRIDGE.x + BRIDGE.tx * u, deckY(u), BRIDGE.z + BRIDGE.tz * u, BRIDGE.tx, BRIDGE.tz, fn);
function bridgePylon(S, u) {
  const b = S.b,
    y0 = deckY(u),
    q = PYL,
    spread = h => lerp(q.foot, q.head, h / q.top),
    edge = HW.hw + 0.75;
  bridgeAt(S, u, () => {
    for (const k of [-1, 1]) {
      const x = BRIDGE.x + BRIDGE.tx * u - BRIDGE.tz * k * q.base,
        z = BRIDGE.z + BRIDGE.tz * u + BRIDGE.tx * k * q.base,
        ground = Math.min(hfAt(x, z), RIVER.y + 6) - y0 - 4;
      S.mat(CTM.WALL, PYLON, WALL.CONCRETE | CLEAN);
      taperPost(b, [0, ground, k * q.base], [0, -1, k * (q.foot + 0.2)], [2.7, 1.9], [2.1, 1.35]);
      taperPost(b, [0, -1, k * (q.foot + 0.2)], [0, q.top, k * q.head], [2.1, 1.35], [1.5, 1.1]);
      solidAdd(x, z, 1.9, SOLID_FIRM);
      // stays, the highest ones reach furthest
      S.mat(CTM.PAINT, CABLE, 90, 40);
      for (let s = 0; s < q.stays; s++)
        for (const way of [-1, 1]) {
          const f = s / (q.stays - 1),
            d = way * lerp(q.first, BRIDGE.L * q.at - 5, f),
            h = lerp(0.56, 0.95, f) * q.top;
          b.tube(
            [
              [0, h, k * spread(h)],
              [d, deckY(u + d) - y0 - 0.3, k * edge],
            ],
            0.11,
            5,
          );
        }
    }
    S.mat(CTM.WALL, PYLON, WALL.CONCRETE | CLEAN);
    S.box(-1.6, 1.6, -5.4, -2.7, -q.foot - 0.6, q.foot + 0.6);
    const h = q.top * 0.5;
    S.box(-1.2, 1.2, h - 2.2, h, -spread(h), spread(h));
    S.box(-1.5, 1.5, q.top - 9, q.top + 1.5, -q.head - 0.9, q.head + 0.9);
    S.mat(CTM.GLOW, [1, 0.08, 0.05], 230);
    for (const k of [-1, 1]) S.box(-0.25, 0.25, q.top + 1.5, q.top + 2.1, k * 2 - 0.25, k * 2 + 0.25);
  });
}
function bridgePier(S, B, a, z, u) {
  const b = S.b,
    y0 = deckYAt(B, a, z, u),
    off = HW.hw + 2.2;
  S.at(B.x + B.tx * u, y0, B.z + B.tz * u, B.tx, B.tz, () => {
    S.mat(CTM.WALL, PYLON, WALL.CONCRETE | CLEAN);
    for (const k of [-1, 1]) {
      const x = B.x + B.tx * u - B.tz * k * off,
        z = B.z + B.tz * u + B.tx * k * off,
        ground = Math.min(hfAt(x, z), RIVER.y + 6) - y0 - 4;
      taperPost(b, [0, ground, k * off], [0, -3.2, k * (off - 0.8)], [1.8, 1.5], [1.4, 1.2]);
      solidAdd(x, z, 1.5, SOLID_FIRM);
    }
    S.box(-1.5, 1.5, -5.2, -2.6, -off - 1.3, off + 1.3);
  });
}
function highwayBuild() {
  const rs = new RangeSet(CITY.fam, CITY.bg),
    S = new Street(new MeshBuilder(1 << 17));
  let i0 = 0;
  const done = (dist, flags) => {
    rs.add(S.b, i0, flags, dist);
    i0 = S.b.ni;
  };
  hwyBarriers(S, done);
  hwyGantries(S, done);
  hwyBoards(S, done);
  riverMesh(S, done);
  bridgeDeck(S, done);
  for (const f of [PYL.at, 1 - PYL.at]) {
    bridgePylon(S, BRIDGE.L * f);
    done(6000, 7);
  }
  for (const f of [0.2, 0.39, 0.61, 0.8]) {
    bridgePier(S, BRIDGE2, ROADS.hwy.j0, ROADS.hwy.j1, BRIDGE2.L * f);
    done(6000, 7);
  }
  WORLD.stats.tris.highway = S.b.ni / 3;
  rs.upload(S.b);
  R.drawables.push(rs);
}
if (WORLD.active)
  queueMicrotask(() =>
    BUILD.push(async () => {
      highwayBuild();
    }),
  );
