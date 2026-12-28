// low kerbs, verges and sidewalks along the suburb streets, driveways, signs and lamps
// edges of the asphalt as rows [x, y, z, nx, nz], n points away from the road
function subEdges() {
  const out = [],
    outside = p => cityDist(p[0], p[2]) > 0,
    side = (pts, hw, k) => pts.map(p => [p[0] - p[4] * k * hw, p[1], p[2] + p[3] * k * hw, -p[4] * k, p[3] * k]);
  for (const r of ROADS.list)
    if (r.kind === RK.SUBURB) {
      const pts = r.pts.filter(outside);
      if (pts.length > 1) for (const k of [-1, 1]) out.push(side(pts, r.hw, k));
    }
  const mouths = ROADS.flares.filter(f => f.len === SUB.flare);
  // through street: closed where no side street comes in
  for (const p of ROADS.pads)
    if (p.kind === RK.SUBURB) {
      const m = p.pts[p.pts.length >> 1];
      for (const k of [-1, 1])
        if (!mouths.some(f => Math.hypot(f.b[0] - m[0] + m[4] * k * p.hw, f.b[2] - m[2] - m[3] * k * p.hw) < 3)) out.push(side(p.pts, p.hw, k));
    }
  // rounded corners of the side streets
  for (const f of mouths)
    for (const k of [-1, 1]) {
      const R = f.len,
        lx = -f.tz * k,
        lz = f.tx * k,
        cx = f.a[0] + lx * (f.hwA + R),
        cz = f.a[2] + lz * (f.hwA + R);
      out.push(
        Array.from({ length: 9 }, (_, i) => {
          const a = (i / 8) * (PI / 2),
            nx = lx * Math.cos(a) - f.tx * Math.sin(a),
            nz = lz * Math.cos(a) - f.tz * Math.sin(a);
          return [cx - nx * R, f.a[1], cz - nz * R, nx, nz];
        }),
      );
    }
  for (const J of ROADS.junctions)
    if (J.kind === 'end') {
      const f = armFrame(J.arms[0]),
        a0 = Math.atan2(f.z - J.z, f.x - J.x),
        e = Math.asin(f.hw / J.hw);
      out.push(
        Array.from({ length: 27 }, (_, i) => {
          const a = a0 + lerp(e, TAU - e, i / 26),
            c = Math.cos(a),
            s = Math.sin(a);
          return [J.x + c * J.hw, J.y, J.z + s * J.hw, c, s];
        }),
      );
    }
  return out;
}
// surface strip between two offsets from the edge: from, to = [offset, height over the asphalt]
function edgeStrip(b, rows, from, to, up) {
  const i0 = b.nv,
    n = rows.length,
    a = rows[0],
    c = rows[1],
    left = (c[0] - a[0]) * a[4] - (c[2] - a[2]) * a[3] > 0,
    len = Math.hypot(to[0] - from[0], to[1] - from[1]),
    out = -(to[1] - from[1]) / len, // normal of the sloped strip
    ny = up === undefined ? (to[0] - from[0]) / len : up;
  let s = 0;
  rows.forEach((r, i) => {
    if (i) s += Math.hypot(r[0] - rows[i - 1][0], r[2] - rows[i - 1][2]);
    for (const [d, h] of [from, to]) b.v(r[0] + r[3] * d, r[1] + h, r[2] + r[4] * d, r[3] * out, ny, r[4] * out, s, d);
  });
  for (let i = 0; i < n - 1; i++) {
    const q = i0 + i * 2;
    if (left) b.quadI(q, q + 1, q + 3, q + 2); // faces up on both sides of the road
    else b.quadI(q, q + 2, q + 3, q + 1);
  }
}
// b = city material, lawn = ground material so the verge matches the gardens
function subStreetEdges(b, done, lawn, lawnDone) {
  const { kerb, verge, walk, rise } = SUB;
  for (const all of subEdges())
    for (let k = 0; k < all.length - 1; k += 30) {
      const rows = all.slice(k, k + 31);
      b.mat(CTM.GROUND, 5);
      b.color(0.3, 0.295, 0.28);
      edgeStrip(b, rows, [0, -0.1], [0.05, rise - 0.01]);
      edgeStrip(b, rows, [0.05, rise - 0.01], [kerb, rise + 0.005]);
      b.mat(CTM.GROUND, 0);
      b.color(0.35, 0.34, 0.32);
      edgeStrip(b, rows, [verge, rise + 0.012], [walk, rise + 0.012]);
      done(900);
      lawn.mat(4); // grass right up to the kerb
      lawn.color(0, 0, 0, 0);
      edgeStrip(lawn, rows, [kerb, rise], [verge, rise], 1);
      edgeStrip(lawn, rows, [walk, rise + 0.004], [walk + 1.5, rise - 0.03], 1);
      edgeStrip(lawn, rows, [walk + 1.5, rise - 0.03], [walk + 2.3, rise - 0.3], 1);
      lawnDone();
    }
}
// driveway from the asphalt to the garage, follows the ground
const _dq = new Float64Array(6);
function driveMesh(b, l) {
  const P = PLANS[l.plan],
    hw = l.drive / 2,
    back = P.gw ? -garageFront(l) : -(l.set + P.d - 0.4),
    at = z => lotPoint(l, l.gx, z),
    road = z => {
      const p = at(z);
      roadSampleQ(p[0], p[1], _dq);
      return _dq[1];
    },
    ry = road(SUB.walk),
    Z = [SUB.walk + 0.3, SUB.walk - 0.05, 1.5, 0.05],
    n = Math.max(2, Math.ceil(-back / 1.6));
  for (let i = 1; i <= n; i++) Z.push((back * i) / n);
  const tone = 0.27 + 0.1 * l.seed,
    i0 = b.nv;
  if (l.seed < 0.3) {
    b.mat(CTM.GROUND, 2);
    b.color(1, 1, 1);
  } else {
    b.mat(CTM.GROUND, 4);
    b.color(tone, tone * 0.98, tone * 0.93);
  }
  Z.forEach((z, i) => {
    const w = hw + (i < 2 ? 0.5 : 0);
    for (const u of [-1, 1]) {
      const p = lotPoint(l, l.gx + u * w, z),
        y = i === 0 ? ry + 0.006 : i < 4 ? ry + SUB.rise + 0.022 : hfAt(p[0], p[1]) + 0.035;
      b.v(p[0], y, p[1], 0, 1, 0, -1, z);
    }
  });
  for (let i = 0; i < Z.length - 1; i++) b.quadI(i0 + i * 2, i0 + i * 2 + 1, i0 + i * 2 + 3, i0 + i * 2 + 2);
}
// stepping stones from the sidewalk to the front door
function pathMesh(b, l) {
  const x = { ranch: l.bx, twostorey: l.bx, colonial: l.bx, craftsman: l.bx - 1.1, modern: l.bx, cottage: l.bx }[l.plan],
    z1 = -l.set + 2.4,
    n = Math.floor(-z1 / 0.95);
  b.mat(CTM.GROUND, 4);
  b.color(0.33, 0.32, 0.3);
  for (let i = 0; i < n; i++) {
    const z = -0.5 - i * 0.95,
      P = lotRect(l, x - 0.55, x + 0.55, z - 0.38, z + 0.38),
      i0 = b.nv;
    for (const p of P) b.v(p[0], hfAt(p[0], p[1]) + 0.035, p[1], 0, 1, 0, p[0], p[1]);
    b.quadI(i0, i0 + 3, i0 + 2, i0 + 1);
  }
}

// ---- things on the verge ----
// stop signs, name plates and lamps, faces look at oncoming traffic
function subSigns(b, done) {
  const S = new Street(b),
    post = (x, z, ax, az, r, fn) => {
      S.at(x, hfAt(x, z), z, ax, az, fn);
      solidAdd(x, z, r, SOLID_FIRM);
    };
  for (const f of ROADS.flares) {
    if (f.len !== SUB.flare) continue;
    // traffic leaves the side street along f.t, its right hand side is (-tz, tx)
    const x = f.a[0] - f.tx * 2.2 - f.tz * (f.hwA + 0.9),
      z = f.a[2] - f.tz * 2.2 + f.tx * (f.hwA + 0.9),
      side = ROADS.list.find(
        r =>
          r.kind === RK.SUBURB &&
          (r.pts[0][0] === f.a[0] ? r.pts[0][2] === f.a[2] : r.pts[r.pts.length - 1][0] === f.a[0] && r.pts[r.pts.length - 1][2] === f.a[2]),
      );
    post(x, z, -f.tz, f.tx, 0.06, () => {
      S.mat(CTM.PAINT, STEEL, 100, 170);
      S.cyl(0, 0, -0.3, 2.9, 0.035, 0.035, 6);
      S.plate('stop', 2.25, 0.045, 0.38, 8, PI / 8);
      if (side) for (const back of [false, true]) S.sign('st:' + side.name, 0, 2.72, back ? -0.02 : 0.02, 1.5, 0.25, 0, back);
    });
  }
  done(260);
  let odd = 0;
  for (const r of ROADS.list) {
    if (r.kind !== RK.SUBURB) continue;
    for (let s = 14; s < r.L - 8; s += 38) {
      const p = roadAt(r, s),
        k = odd++ & 1 ? 1 : -1,
        d = k * (r.hw + 0.75),
        x = p[0] - p[4] * d,
        z = p[2] + p[3] * d;
      if (cityDist(x, z) < 2 || driveAt(x, z)) continue;
      post(x, z, p[3] * k, p[4] * k, 0.12, () => S.streetLamp());
    }
    done(420);
  }
}
// a driveway crosses the verge here
const driveAt = (x, z) =>
  ROADS.suburb.lots.some(
    l => Math.abs(l.x - x) < 24 && Math.abs(l.z - z) < 24 && Math.abs((x - l.x) * l.nz - (z - l.z) * l.nx - l.gx) < l.drive / 2 + 1.2,
  );
