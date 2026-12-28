// city assembly: ground, buildings, street level
// polygon with holes left out: ear clipping, fine for kerb outlines of a few dozen points
function earClip(P) {
  const n = P.length,
    area = P.reduce((s, p, i) => s + p[0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * p[1], 0),
    id = P.map((_, i) => (area > 0 ? i : n - 1 - i)),
    out = [],
    cr = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
  let guard = 0;
  while (id.length > 3 && guard++ < 4000) {
    let done = false;
    for (let i = 0; i < id.length && !done; i++) {
      const a = id[(i + id.length - 1) % id.length],
        b = id[i],
        c = id[(i + 1) % id.length];
      if (cr(a, b, c) <= 1e-9) continue;
      if (id.some(k => k !== a && k !== b && k !== c && cr(a, b, k) > 1e-9 && cr(b, c, k) > 1e-9 && cr(c, a, k) > 1e-9)) continue;
      out.push(a, b, c);
      id.splice(i, 1);
      done = true;
    }
    if (!done) id.splice(0, 1);
  }
  if (id.length === 3) out.push(...id);
  return out; // counter-clockwise in (x, z), so facing down: callers flip
}
function flatPoly(b, P, y) {
  const T = earClip(P),
    i0 = b.nv;
  for (const p of P) b.v(p[0], y, p[1], 0, 1, 0, p[0], p[1]);
  for (let i = 0; i < T.length; i += 3) b.tri(i0 + T[i], i0 + T[i + 2], i0 + T[i + 1]);
}
// kerb stones along an outline, then the slab behind them
const CURB_W = 0.32;
function kerbMesh(b, K) {
  const L = K.line,
    n = L.length,
    y = ROADS.city.curbY,
    cy = ROADS.cy,
    m = K.closed ? n + 1 : n;
  let area = 0;
  for (let i = 0; i < K.fill.length; i++) {
    const a = K.fill[i],
      c = K.fill[(i + 1) % K.fill.length];
    area += a[0] * c[1] - c[0] * a[1];
  }
  const sg = area > 0 ? 1 : -1;
  b.mat(CTM.GROUND, 5);
  b.color(0.33, 0.32, 0.3);
  const i0 = b.nv;
  let s = 0;
  const inner = [];
  for (let i = 0; i < m; i++) {
    const p = L[i % n],
      a = K.closed ? L[(i - 1 + n) % n] : L[Math.max(0, i - 1)],
      c = K.closed ? L[(i + 1) % n] : L[Math.min(n - 1, i + 1)],
      l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1,
      nx = (sg * (c[1] - a[1])) / l,
      nz = (-sg * (c[0] - a[0])) / l;
    if (i) s += Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]);
    // mitre keeps the width constant around square corners
    const la = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1,
      k =
        (i && i < m - 1) || K.closed
          ? Math.min(1.5, 1 / Math.max(0.6, Math.abs(((p[0] - a[0]) * (c[0] - a[0]) + (p[1] - a[1]) * (c[1] - a[1])) / (la * l))))
          : 1,
      wx = nx * CURB_W * k,
      wz = nz * CURB_W * k;
    b.v(p[0], cy - 0.12, p[1], nx, 0, nz, s, 0);
    b.v(p[0], y - 0.02, p[1], nx, 0.25, nz, s, 0.15);
    b.v(p[0] - nx * 0.02, y, p[1] - nz * 0.02, nx * 0.3, 1, nz * 0.3, s, 0.17);
    b.v(p[0] - wx, y, p[1] - wz, 0, 1, 0, s, 0.4);
    if (i < n) inner.push([p[0] - wx * 0.9, p[1] - wz * 0.9]);
  }
  for (let i = 0; i < m - 1; i++)
    for (let q = 0; q < 3; q++) {
      const a = i0 + i * 4 + q;
      if (sg > 0) b.quadI(a, a + 1, a + 5, a + 4);
      else b.quadI(a, a + 4, a + 5, a + 1);
    }
  b.mat(CTM.GROUND, 0);
  b.color(0.33, 0.32, 0.3);
  flatPoly(b, K.closed ? inner : inner.concat(K.fill.slice(n)), y - 0.004);
}
function cityGround(b, done) {
  const C = ROADS.city;
  for (const k of C.kerbs) {
    kerbMesh(b, k);
    done(1600);
  }
  // tactile strips at both ends of every crosswalk
  b.mat(CTM.GROUND, 6);
  b.color(0.42, 0.33, 0.12);
  const y = C.curbY + 0.006;
  for (const c of C.crosswalks)
    for (const s of [-1, 1]) {
      const x = c.x + c.tx * s * (c.len / 2 + 0.75),
        z = c.z + c.tz * s * (c.len / 2 + 0.75),
        hx = Math.abs(c.tx) * 0.4 + Math.abs(c.tz) * 1.5,
        hz = Math.abs(c.tz) * 0.4 + Math.abs(c.tx) * 1.5;
      b.quad(x - hx, y, z + hz, x + hx, y, z + hz, x + hx, y, z - hz, x - hx, y, z - hz);
    }
  // manhole covers in the lanes
  const rnd = mkRng(8);
  b.mat(CTM.PAINT, 170, 120);
  b.color(0.05, 0.05, 0.052);
  for (const r of ROADS.list)
    if (isStreet(r) && !r.lane && r.L > 44)
      for (let k = 0; k < 2; k++) {
        const p = r.pts[0],
          s = lerp(20, r.L - 20, rnd()),
          d = (rnd() < 0.5 ? -1 : 1) * (r.lanes[0] + 0.2);
        b.cyl(p[0] + p[3] * s - p[4] * d, ROADS.cy, p[2] + p[4] * s + p[3] * d, 0.33, ROADS.cy + 0.006, 0.32, 18, false, true);
      }
  done(300);
}
// ---- close detail ----
// sills, rails and mullions near the camera, built and dropped by block
const NEAR = { tiles: [], fam: null, bg: null, x: 1e9, z: 1e9, spare: null, slice: 2.2 };
const NEAR_DRAW = 195; // fine parts dissolve before this distance
function nearTiles() {
  const map = new Map();
  for (const l of [...ROADS.city.lots, ...ROADS.suburb.lots, ...ROADS.suburb.halls]) {
    const k = Math.round(l.x / 90) + ':' + Math.round(l.z / 90);
    (map.get(k) || map.set(k, []).get(k)).push(l);
  }
  NEAR.tiles = [...map.values()].map(L => {
    const B = L.map(l =>
        l.quad
          ? [
              Math.min(...l.quad.map(p => p[0])),
              Math.min(...l.quad.map(p => p[1])),
              Math.max(...l.quad.map(p => p[0])),
              Math.max(...l.quad.map(p => p[1])),
            ]
          : lotBox(l),
      ),
      x0 = Math.min(...B.map(b => b[0])),
      z0 = Math.min(...B.map(b => b[1])),
      x1 = Math.max(...B.map(b => b[2])),
      z1 = Math.max(...B.map(b => b[3]));
    return { lots: L, x: (x0 + x1) / 2, z: (z0 + z1) / 2, rad: Math.hypot(x1 - x0, z1 - z0) / 2, at: 0, b: null, i0: 0, rs: null };
  });
}
// one more house into the mesh of a tile, uploads after the last one
function nearStep(t) {
  const N = NEAR;
  if (!t.b) {
    t.b = new MeshBuilder(1 << 15);
    t.set = new RangeSet(N.fam, N.bg);
  }
  const skip = N.spare,
    i0 = t.b.ni;
  skip.nv = skip.ni = 0;
  lotBuild(skip, t.b, t.lots[t.at++]);
  t.set.add(t.b, i0, 1, NEAR_DRAW);
  if (t.at < t.lots.length) return;
  t.set.upload(t.b);
  t.rs = t.set;
  t.b = t.set = null;
}
function nearDrop(t) {
  if (t.rs) {
    t.rs.vb.destroy();
    t.rs.ib.destroy();
  }
  t.rs = t.b = t.set = null;
  t.at = 0;
}
// a camera jump fills everything at once, driving spreads the work
function nearAt(x, z) {
  const N = NEAR,
    jump = Math.hypot(x - N.x, z - N.z) > 60,
    t0 = performance.now();
  N.x = x;
  N.z = z;
  for (;;) {
    let best = null,
      bd = NEAR_DRAW + 70;
    for (const t of N.tiles) {
      const d = Math.hypot(t.x - x, t.z - z) - t.rad;
      if (d > NEAR_DRAW + 130) t.at && nearDrop(t);
      else if (!t.rs && d < bd) {
        bd = d;
        best = t;
      }
    }
    if (!best) return;
    nearStep(best);
    if (!jump && performance.now() - t0 > N.slice) return;
  }
}
const nearDraw = (pass, ctx) => {
  if (ctx.kind === KIND.GBUF) for (const t of NEAR.tiles) if (t.rs) t.rs.draw(pass, ctx);
};
// mid and terraces stay out when only the detail is wanted
function lotBuild(s, t, lot, mid, terraces) {
  new (LOT_KINDS[lot.kind] || House)(s, t, lot, mid, terraces).build();
}

const CITY_MID = 620; // cornices, shop signs and roof gear end here
function cityBuild() {
  const C = ROADS.city,
    fam = mkFamily('city', { src: 'mat_city' }),
    tex = cityAtlasBuild(),
    bg = G.dev.createBindGroup({ layout: fam.bgl3, entries: [{ binding: 0, resource: tex.createView() }] }),
    cafes = [];
  Object.assign(CITY, { fam, bg });
  const set = (cap, flags) => {
    const rs = new RangeSet(fam, bg),
      b = new MeshBuilder(cap);
    let i0 = 0;
    return {
      rs,
      b,
      done: (dist, f) => {
        rs.add(b, i0, f || flags, dist);
        i0 = b.ni;
      },
    };
  };
  const ground = set(1 << 16, 5),
    shell = set(1 << 21, 7),
    mid = set(1 << 20, 3),
    street = set(1 << 20, 3),
    skip = new MeshBuilder(1 << 15);
  cityGround(ground.b, ground.done);
  for (const l of C.lots) {
    skip.nv = skip.ni = 0;
    lotBuild(shell.b, skip, l, mid.b, cafes);
    shell.done(l.tall || l.kind === 'spire' ? 4200 : 2400);
    mid.done(CITY_MID);
  }
  Object.assign(NEAR, { fam, bg, spare: new MeshBuilder(1 << 15) });
  R.preFrame.push(() => nearAt(R.cam.pos[0], R.cam.pos[2]));
  R.drawables.push({ draw: nearDraw });
  streetFurniture(street.b, street.done, cafes);
  trafficLights(street.b, street.done);
  cityParkBuild(street.b, street.done);
  roadsideBuild(street.b, street.done);
  const T = WORLD.stats.tris;
  T.cityGround = ground.b.ni / 3;
  T.cityShell = shell.b.ni / 3;
  T.cityMid = mid.b.ni / 3;
  T.cityStreet = street.b.ni / 3;
  for (const q of [ground, shell, mid, street]) {
    q.rs.upload(q.b);
    R.drawables.push(q.rs);
  }
  CITY.streetVB = street.rs.vb;
  // lawns share the terrain material, so the grass system grows on them
  const lawn = new MeshBuilder(1 << 12),
    lr = new RangeSet(R.families.track);
  lawn.mat(2);
  lawn.color(0, 0, 0, 0);
  for (const P of C.lawns) {
    const i0 = lawn.ni;
    flatPoly(lawn, P, C.curbY + 0.04);
    lr.add(lawn, i0, 5, 900);
  }
  lr.upload(lawn);
  R.drawables.push(lr);
}
if (WORLD.active)
  queueMicrotask(() =>
    BUILD.push(async () => {
      cityBuild();
    }),
  );
