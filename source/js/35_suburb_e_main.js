// suburb assembly: streets, houses with their gardens, school, shops and greens
const YARDS = { rs: null }; // mesh that holds everything breakable in the gardens
function suburbBuild() {
  const S = ROADS.suburb,
    set = (cap, flags, fam) => {
      const rs = new RangeSet(fam || CITY.fam, fam ? null : CITY.bg),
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
    },
    ground = set(1 << 18, 5),
    verge = set(1 << 16, 5, R.families.track),
    shell = set(1 << 20, 7),
    yards = set(1 << 20, 3),
    skip = new MeshBuilder(1 << 15);
  subStreetEdges(ground.b, ground.done, verge.b, () => verge.done(1100));
  for (const l of S.lots) {
    driveMesh(ground.b, l);
    pathMesh(ground.b, l);
    ground.done(600);
    skip.nv = skip.ni = 0;
    lotBuild(shell.b, skip, l);
    shell.done(1500);
    new Yard(yards.b, l).build();
    yards.done(230);
    houseSolids(l);
  }
  suburbSites(shell, yards, skip);
  subSigns(yards.b, yards.done);
  YARDS.rs = yards.rs;
  nearTiles();
  const T = WORLD.stats.tris;
  T.subGround = ground.b.ni / 3;
  T.subVerge = verge.b.ni / 3;
  T.subShell = shell.b.ni / 3;
  T.subYards = yards.b.ni / 3;
  for (const q of [ground, verge, shell, yards]) {
    q.rs.upload(q.b);
    R.drawables.push(q.rs);
  }
}
// house colliders: a box when square, core box plus circles when turned
function houseSolids(l) {
  const P = PLANS[l.plan],
    parts = [[l.bx - P.w / 2, l.bx + P.w / 2, -l.set - P.d, -l.set]];
  if (P.gw) parts.push([l.gx - P.gw / 2, l.gx + P.gw / 2, -garageFront(l) - P.gd, -garageFront(l)]);
  for (const [x0, x1, z0, z1] of parts) {
    const Q = lotRect(l, x0, x1, z0, z1),
      xs = Q.map(p => p[0]),
      zs = Q.map(p => p[1]);
    if (Math.min(Math.abs(l.nx), Math.abs(l.nz)) < 0.02) {
      ROADS.aabbs.push([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]);
      continue;
    }
    const c = Math.abs(l.nz),
      s = Math.abs(l.nx),
      a = (x1 - x0) / 2,
      b = (z1 - z0) / 2,
      h = Math.min(a, b) / (c + s), // half side of the square that fits inside
      cx = (xs[0] + xs[2]) / 2,
      cz = (zs[0] + zs[2]) / 2,
      r = 1.3;
    ROADS.aabbs.push([cx - h, cz - h, cx + h, cz + h]);
    const ring = (n, p, q) => {
      for (let i = 0; i < n; i++) solidAdd(...lotPoint(l, lerp(p[0], q[0], i / n), lerp(p[1], q[1], i / n)), r, SOLID_FIRM);
    };
    const C = [
      [x0 + r, z0 + r],
      [x1 - r, z0 + r],
      [x1 - r, z1 - r],
      [x0 + r, z1 - r],
    ];
    C.forEach((p, k) => ring(Math.ceil(Math.hypot(C[(k + 1) & 3][0] - p[0], C[(k + 1) & 3][1] - p[1]) / 1.2), p, C[(k + 1) & 3]));
  }
}
if (WORLD.active)
  queueMicrotask(() =>
    BUILD.push(async () => {
      suburbBuild();
    }),
  );
