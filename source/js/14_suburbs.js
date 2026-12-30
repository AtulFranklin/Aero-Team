// suburbs: street plan of runs and arcs, gentle hills, lots
const SUB = {
  kerb: 0.25, // ramp of the low kerb
  verge: 1.9, // grass strip with the street trees ends here
  walk: 3.4, // far side of the sidewalk, lots start behind it
  rise: 0.1, // verge and walk above the asphalt
  ease: 26, // ground follows the street this far out
  flare: 6, // corner radius where two streets meet
  bulb: 9.5, // turning circle radius
  drive: 0.1, // climb of a driveway
};
const SUB_GAP = ROAD_HW[RK.SUBURB] + SUB.flare; // half length of a junction along the through street
const SUBURBS = [
  ['Fernhill', -760, -1930, 100, -1070],
  ['Maple Ridge', 60, -2110, 1800, -1500],
];
// rotated hillside suburb outside South Highway's southwest bend
const SW_SUB = (() => {
  const cx = -1520,
    cz = 1175,
    hu = 300,
    hv = 290,
    a = (-26.5 * PI) / 180,
    ux = Math.cos(a),
    uz = Math.sin(a),
    vx = -uz,
    vz = ux;
  const pt = (u, v, r) => (r === undefined ? [cx + u * ux + v * vx, cz + u * uz + v * vz] : [cx + u * ux + v * vx, cz + u * uz + v * vz, r]),
    poly = [pt(hu, -hv), pt(-hu, -hv), pt(-hu, hv), pt(hu, hv)],
    box = [Math.min(...poly.map(p => p[0])), Math.min(...poly.map(p => p[1])), Math.max(...poly.map(p => p[0])), Math.max(...poly.map(p => p[1]))];
  return { name: 'Briarwood', cx, cz, hu, hv, ux, uz, vx, vz, pt, poly, box };
})();
const swPt = SW_SUB.pt;
// [name, start, end, [x, z, bend radius]...]. ends: city = rim of the city, on = meets another street, cul = turning circle
const SUB_STREETS = [
  [
    'FERN HILL RD',
    'city',
    'city',
    [180, -1110],
    [-130, -1110, 130],
    [-300, -1200, 130],
    [-655, -1200, 120],
    [-700, -1500, 150],
    [-620, -1870, 130],
    [-150, -1870, 110],
    [-150, -1330, 110],
    [180, -1330],
  ],
  [
    'NORTH LOOP',
    'on',
    'on',
    [120, -1680],
    [120, -2060, 130],
    [1010, -2060, 180],
    [1190, -2000, 180],
    [1740, -2000, 130],
    [1740, -1580, 80],
    [1500, -1580],
  ],
  ['MAPLE RIDGE RD', 'on', 'on', [-150, -1680], [600, -1680, 150], [740, -1760, 150], [1150, -1760, 150], [1340, -1670, 150], [1740, -1670]],
  ['GRAND AVE N', 'city', 'on', [420, -1460], [420, -1680]],
  ['EASTGATE AVE N', 'city', 'on', [940, -1460], [940, -1760]],
  ['TANNER ST N', 'city', 'on', [1500, -1460], [1500, -1670]],
  // Fernhill
  ['ALDER CRESCENT', 'on', 'on', [-400, -1200], [-400, -1320, 80], [-480, -1430, 80], [-480, -1640, 90], [-390, -1750, 80], [-390, -1870]],
  ['CLOVER ST', 'on', 'on', [-480, -1530], [-370, -1530, 70], [-300, -1600, 70], [-150, -1600]],
  ['LINNET CT', 'on', 'cul', [-480, -1530], [-560, -1530, 60], [-600, -1580, 60], [-600, -1650]],
  ['SORREL CT', 'on', 'cul', [-270, -1870], [-270, -1740]],
  ['THRUSH CT', 'on', 'cul', [-20, -1110], [-20, -1195, 45], [-75, -1240]],
  ['HAWTHORN CT', 'on', 'cul', [-150, -1450], [-270, -1450, 60], [-320, -1390, 60], [-320, -1330]],
  // Maple Ridge
  ['WILLOW WAY', 'on', 'on', [420, -1680], [420, -2060]],
  ['BIRCH LN', 'on', 'on', [940, -1760], [940, -1840, 70], [860, -1910, 70], [860, -2060]],
  ['CHESTNUT ST', 'on', 'on', [120, -1850], [230, -1850, 80], [300, -1890, 80], [420, -1890]],
  ['CHESTNUT ST', 'on', 'on', [420, -1890], [590, -1890, 90], [700, -1975, 90], [860, -1975]],
  ['HAZEL CRESCENT', 'on', 'on', [1060, -1760], [1060, -1880, 70], [1420, -1880, 70], [1420, -1670]],
  ['SPRUCE LN', 'on', 'on', [1260, -1880], [1260, -2000]],
  ['ROWAN ST', 'on', 'on', [1420, -1780], [1560, -1780, 70], [1640, -1850, 70], [1740, -1850]],
  ['FINCH CT', 'on', 'cul', [420, -1785], [550, -1785, 55], [610, -1810]],
  ['WREN CT', 'on', 'cul', [420, -1785], [280, -1785]],
  ['ROBIN CT', 'on', 'cul', [790, -1760], [790, -1830, 50], [750, -1880]],
  ['HERON CT', 'on', 'cul', [120, -1912], [15, -1912, 45], [-35, -1955]],
  ['PLOVER CT', 'on', 'cul', [1540, -2000], [1540, -1900]],
  // Briarwood
  ['BRIARWOOD RD', 'on', 'on', swPt(-185, -55), swPt(-185, -230, 95), swPt(220, -230, 90), swPt(220, 230, 90), swPt(-185, 230, 95), swPt(-185, 125)],
  ['SUNCREST DR', 'on', 'on', swPt(220, -55), swPt(-260, -55, 45), swPt(-260, 125, 45), swPt(220, 125)],
  ['RIDGEWAY AVE', 'on', 'on', swPt(25, -230), swPt(25, -55)],
  ['RIDGEWAY AVE', 'on', 'on', swPt(25, -55), swPt(25, 125)],
  ['RIDGEWAY AVE', 'on', 'on', swPt(25, 125), swPt(25, 230)],
  ['CEDAR CRESCENT', 'on', 'on', swPt(-80, -230), swPt(-80, -140, 50), swPt(25, -140)],
  ['WILLOWBRAE LN', 'on', 'on', swPt(25, 35), swPt(220, 35)],
  ['MOSSWOOD CT', 'on', 'cul', swPt(125, -230), swPt(125, -135)],
  ['THISTLE CT', 'on', 'cul', swPt(-85, 125), swPt(-85, 30)],
];
const SUB_LINED = ['FERN HILL RD', 'NORTH LOOP', 'MAPLE RIDGE RD', 'GRAND AVE N', 'EASTGATE AVE N', 'TANNER ST N', 'BRIARWOOD RD', 'SUNCREST DR', 'RIDGEWAY AVE']; // through streets keep a centre line
// quiet forest road from the suburb down to the west road
const SUB_LINK = {
  from: [-505, -1200],
  ctrl: [
    [-505, -1085],
    [-560, -985],
    [-640, -910],
  ],
  road: 3,
  to: [-612, -776],
};
const SW_LINKS = [
  { from: swPt(220, 75), ctrl: [swPt(295, 76), [-1185, 1118]], exit: 0 },
  { from: swPt(220, -105), ctrl: [[-1290, 946]], exit: 1 },
];

// ---- hills ----
const SUB_BELT = 160; // natural ground takes over this far outside
const boxDist = (x, z, x0, z0, x1, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
// long low waves from the city rim, sinking west with the valley
function suburbH(x, z) {
  const cd = cityDist(x, z),
    base = ROADS.cy + CURB_H - 0.02;
  if (cd <= 10) return base;
  const west = Math.max(0, 100 - x),
    wave = 4.4 + 3.4 * Math.sin(x * 0.0061 + 0.8) * Math.cos(z * 0.0052 - 0.4) + 1.3 * Math.sin(x * 0.0113 - z * 0.0067);
  return base + smooth(10, 330, cd) * wave - (0.045 * west * west) / (west + 170);
}
function southSubH(x, z) {
  const { cx, cz, ux, uz, vx, vz } = SW_SUB,
    dx = x - cx,
    dz = z - cz,
    u = dx * ux + dz * uz,
    v = dx * vx + dz * vz;
  return -9.0 - 0.032 * u + 0.018 * v + 1.2 * Math.sin(u * 0.009 + 0.5) * Math.cos(v * 0.008 - 0.3);
}
const areaH = (x, z) => (z > 200 ? southSubH(x, z) : suburbH(x, z));
function rotDist(x, z) {
  const { cx, cz, hu, hv, ux, uz, vx, vz } = SW_SUB,
    dx = x - cx,
    dz = z - cz;
  return Math.hypot(Math.max(0, Math.abs(dx * ux + dz * uz) - hu), Math.max(0, Math.abs(dx * vx + dz * vz) - hv));
}
// distance outside the city and the suburbs, 0 inside
const builtDist = (x, z) => Math.min(rotDist(x, z), SUBURBS.reduce((m, [, ...b]) => Math.min(m, boxDist(x, z, ...b)), cityDist(x, z)));
// natural ground eased into the built-up land, the big hills start further out
const landH = (x, z) => riverCut(landRaw(x, z), x, z);
function landRaw(x, z) {
  const cd = cityDist(x, z);
  let far = cd,
    wn = smooth(5, lerp(110, 420, smooth(970, 1230, x)), cd); // the hill south-east of the city needs a longer slope
  for (const [, ...b] of SUBURBS) {
    const d = boxDist(x, z, ...b);
    far = Math.min(far, d);
    wn *= smooth(5, SUB_BELT, d);
  }
  const ds = rotDist(x, z),
    ws = smooth(5, 240, ds);
  far = Math.min(far, ds);
  if (wn === 0) return suburbH(x, z);
  if (ws === 0) return southSubH(x, z);
  const n = naturalH(x, z, smooth(0, 900, far));
  return ws < 1 ? lerp(southSubH(x, z), n, ws) : wn < 1 ? lerp(suburbH(x, z), n, wn) : n;
}

// ---- street geometry ----
// straight runs and arcs through the corner points: [{ s, L, x, z, tx, tz, k }], k = signed curvature
function subPath(V) {
  const out = [];
  let s = 0,
    [x, z] = V[0];
  const add = (L, tx, tz, k) => {
    if (L < 0.01) return;
    out.push({ s, L, x, z, tx, tz, k });
    s += L;
    const e = subAt(out, s);
    x = e[0];
    z = e[1];
  };
  for (let i = 1; i < V.length; i++) {
    const p = V[i],
      l = Math.hypot(p[0] - x, p[1] - z),
      tx = (p[0] - x) / l,
      tz = (p[1] - z) / l,
      q = V[i + 1];
    if (!q) {
      add(l, tx, tz, 0);
      break;
    }
    const m = Math.hypot(q[0] - p[0], q[1] - p[1]),
      ux = (q[0] - p[0]) / m,
      uz = (q[1] - p[1]) / m,
      a = Math.atan2(tx * uz - tz * ux, tx * ux + tz * uz),
      cut = p[2] * Math.tan(Math.abs(a) / 2);
    add(l - cut, tx, tz, 0);
    add(p[2] * Math.abs(a), tx, tz, Math.sign(a) / p[2]);
  }
  out.L = s;
  return out;
}
// point and heading at arc position s: [x, z, tx, tz]
function subAt(path, s) {
  const g = path.find(q => s <= q.s + q.L) || path[path.length - 1],
    d = s - g.s;
  if (!g.k) return [g.x + g.tx * d, g.z + g.tz * d, g.tx, g.tz];
  const a = d * g.k,
    c = Math.cos(a),
    n = Math.sin(a),
    u = n / g.k,
    v = (1 - c) / g.k;
  return [g.x + g.tx * u - g.tz * v, g.z + g.tz * u + g.tx * v, g.tx * c - g.tz * n, g.tz * c + g.tx * n];
}
// foot of a point on the straight run that passes near a spot: { st, s, x, z }
function subFoot(streets, self, from, near) {
  let best = null,
    bd = 9;
  for (const st of streets)
    for (const g of st === self ? [] : st.path) {
      if (g.k) continue;
      const t = (from[0] - g.x) * g.tx + (from[1] - g.z) * g.tz,
        x = g.x + g.tx * t,
        z = g.z + g.tz * t,
        d = Math.hypot(x - near[0], z - near[1]);
      if (t > 0 && t < g.L && d < bd) {
        bd = d;
        best = { st, s: g.s + t, x, z };
      }
    }
  return best;
}

// ---- roads ----
function suburbRoadsBuild() {
  const streets = SUB_STREETS.map(([name, a, b, ...V]) => ({ name, V: V.map(p => p.slice()), ends: [a, b], cuts: [], meets: [] }));
  for (const st of streets) st.path = subPath(st.V);
  // ends move square onto what they meet, then the lengths settle
  for (const st of streets) for (const e of [0, 1]) subSnap(streets, st, e);
  for (const st of streets) st.path = subPath(st.V);
  for (const st of streets) for (const e of [0, 1]) if (st.ends[e] === 'on') st.meets[e] = subCut(subFoot(streets, st, ...subEnd(st, e)));
  const link = subCut(subFoot(streets, null, SUB_LINK.ctrl[0], SUB_LINK.from)),
    hwy = subCut(subFoot(streets, null, [HW.from[0] + 60, HW.from[1]], HW.from)),
    swCuts = SW_LINKS.map(L => subCut(subFoot(streets, null, L.ctrl[0], L.from)));
  hwy.gap = HW.slimHw + SUB.flare;
  for (const st of streets)
    for (const c of st.cuts)
      c.j = junctionAdd(c.x, c.z, areaH(c.x, c.z) - SUB.rise, c.n > 1 ? 'cross' : 'tee', ROAD_HW[RK.SUBURB], { suburb: true });
  for (const st of streets) subStreet(st);
  suburbLink(link);
  hwyBuild(hwy.j);
  SW_LINKS.forEach((L, i) => swLinkBuild(swCuts[i], L));
  suburbLots();
  ROADS.districts.push(
    ...SUBURBS.map(([name, ...box]) => ({ name, kind: 'suburb', box })),
    { name: SW_SUB.name, kind: 'suburb', box: SW_SUB.box, rot: [SW_SUB.cx, SW_SUB.cz, SW_SUB.ux, SW_SUB.uz, SW_SUB.hu, SW_SUB.hv], poly: SW_SUB.poly },
    { name: 'Forest Loop', kind: 'country', box: [-950, -1070, 140, -20] },
    { name: 'Lakeside', kind: 'country', box: [-950, -300, 1300, 1300] },
    { name: 'East Highway', kind: 'country', box: [1740, -1900, 2300, -330] },
    { name: 'River Bend', kind: 'country', box: [1120, -330, 2300, 800] },
    { name: 'South Highway', kind: 'country', box: [-1380, -620, -950, 1650] },
    { name: 'South Highway', kind: 'country', box: [-950, 1300, 1850, 1650] },
    { name: 'South Highway', kind: 'country', box: [1300, 500, 1850, 1300] },
  );
}
// [corner before the end, end point]
const subEnd = (st, e) => (e ? [st.V[st.V.length - 2], st.V[st.V.length - 1]] : [st.V[1], st.V[0]]);
function subSnap(streets, st, e) {
  const [next, end] = subEnd(st, e);
  if (st.ends[e] === 'on') {
    const f = subFoot(streets, st, next, end);
    end[0] = f.x;
    end[1] = f.z;
  } else if (st.ends[e] === 'city') {
    const d = CITY_DOORS.find(q => q[0] === end[0] && q[1] === end[1]);
    st.meets[e] = { j: cityJunction(d[0], d[1]) };
    end[d[2] === 'N' ? 1 : 0] -= ROAD_HW[RK.AVENUE] + CITY_R;
  }
}
// junction on the through street, two arms that face each other share it
function subCut(f) {
  let c = f.st.cuts.find(q => Math.abs(q.s - f.s) < 3);
  if (!c) f.st.cuts.push((c = { st: f.st, s: f.s, x: f.x, z: f.z, n: 0 }));
  c.n++;
  return c;
}
// road pieces between junctions, plus the strips across them
function subStreet(st) {
  const J = ROADS.junctions,
    stops = st.cuts.sort((p, q) => p.s - q.s).map(c => ({ s: c.s, trim: c.gap || SUB_GAP, j: c.j }));
  [0, 1].forEach(e => {
    const s = e ? st.path.L : 0,
      on = st.ends[e] === 'on',
      stop = st.ends[e] === 'cul' ? subBulb(st, s) : { s, trim: on ? SUB_GAP : 0, j: st.meets[e].j, flare: on };
    e ? stops.push(stop) : stops.unshift(stop);
  });
  for (const c of st.cuts) {
    const pts = subPts(st, c.s - (c.gap || SUB_GAP), c.s + (c.gap || SUB_GAP));
    for (const p of pts) p[1] = J[c.j].y;
    ROADS.pads.push({ kind: RK.SUBURB, hw: ROAD_HW[RK.SUBURB], pts });
  }
  for (let i = 0; i + 1 < stops.length; i++) {
    const a = stops[i],
      b = stops[i + 1],
      pts = subPts(st, a.s + a.trim, b.s - b.trim),
      ri = roadAdd(RK.SUBURB, pts, { name: st.name });
    subHeights(ROADS.list[ri], J[a.j].y, J[b.j].y);
    roadArm(a.j, ri, 0);
    roadArm(b.j, ri, 1);
    if (a.flare) flareAdd(pts[0], -1, SUB.flare, RK.SUBURB, false);
    if (b.flare) flareAdd(pts[pts.length - 1], 1, SUB.flare, RK.SUBURB, false);
  }
}
function subBulb(st, s) {
  const p = subAt(st.path, s),
    hw = ROAD_HW[RK.SUBURB];
  return {
    s,
    trim: Math.sqrt(SUB.bulb * SUB.bulb - hw * hw),
    j: junctionAdd(p[0], p[1], areaH(p[0], p[1]) - SUB.rise, 'end', SUB.bulb, { suburb: true }),
  };
}
function subPts(st, s0, s1) {
  const n = Math.max(2, Math.round((s1 - s0) / 3)),
    pts = [];
  for (let i = 0; i <= n; i++) {
    const s = lerp(s0, s1, i / n),
      p = subAt(st.path, s);
    pts.push([p[0], 0, p[1], p[2], p[3], s - s0]);
  }
  return pts;
}
// follows the hills, level at both junctions
function subHeights(r, y0, y1) {
  const flat = Math.min(4, r.L * 0.15),
    far = Math.min(75, r.L);
  for (const p of r.pts) {
    const y = lerp(y0, areaH(p[0], p[2]) - SUB.rise, smooth(flat, far, p[5]));
    p[1] = lerp(y1, y, smooth(flat, far, r.L - p[5]));
  }
}
// country road from the suburb to the uncut west road
function suburbLink(c) {
  const { ctrl, road, to } = SUB_LINK,
    west = ROADS.list[road],
    hw = ROAD_HW[RK.COUNTRY],
    g = ROAD_HW[RK.SUBURB] + SUB.flare,
    reach = hw + TEE_R,
    a = subAt(c.st.path, c.s),
    side = Math.sign((ctrl[0][0] - c.x) * -a[3] + (ctrl[0][1] - c.z) * a[2]),
    k = west.pts.reduce(
      (m, p, i) => (Math.hypot(p[0] - to[0], p[2] - to[1]) < Math.hypot(west.pts[m][0] - to[0], west.pts[m][2] - to[1]) ? i : m),
      0,
    ),
    T = west.pts[k];
  const path = roadPath([
    ...[g, g + 18, g + 36].map(d => [c.x - a[3] * side * d, c.z + a[2] * side * d]),
    ...ctrl,
    ...[60, 36, 18, 0].map(d => [T[0] - T[4] * (reach + d), T[2] + T[3] * (reach + d)]), // right of westbound travel = north
  ]);
  const ri = roadAdd(RK.COUNTRY, roadPts(path)),
    r = ROADS.list[ri],
    end = r.pts[r.pts.length - 1],
    j = junctionAdd(T[0], T[2], T[1], 'tee', hw, { mid: road });
  roadDrape(
    r,
    [
      [0, ROADS.junctions[c.j].y, TEE_FLAT],
      [r.L, T[1], TEE_FLAT],
    ],
    landH,
  );
  roadArm(c.j, ri, 0);
  roadArm(j, ri, 1);
  ROADS.junctions[j].arms.push({ ri: road, s: T[5] - reach, dir: -1 }, { ri: road, s: T[5] + reach, dir: 1 });
  flareAdd(r.pts[0], -1, SUB.flare, RK.SUBURB, false, hw);
  flareAdd(end, 1, TEE_R, RK.COUNTRY, false);
  flareLean(west, k, end);
}
function swLinkBuild(c, L) {
  const { pts: sPts, exitJ } = ROADS.hwySouth,
    { j, k } = exitJ[L.exit],
    T = sPts[k],
    hw = ROAD_HW[RK.COUNTRY],
    g = ROAD_HW[RK.SUBURB] + SUB.flare,
    reach = HW.hw + TEE_R,
    a = subAt(c.st.path, c.s),
    side = Math.sign((L.ctrl[0][0] - c.x) * -a[3] + (L.ctrl[0][1] - c.z) * a[2]);
  const path = roadPath([
    ...[g, g + 18, g + 36].map(d => [c.x - a[3] * side * d, c.z + a[2] * side * d]),
    ...L.ctrl,
    ...[42, 24, 12, 0].map(d => [T[0] + T[4] * (reach + d), T[2] - T[3] * (reach + d)]),
  ]);
  const ri = roadAdd(RK.COUNTRY, roadPts(path)),
    r = ROADS.list[ri],
    end = r.pts[r.pts.length - 1];
  roadDrape(
    r,
    [
      [0, ROADS.junctions[c.j].y, TEE_FLAT],
      [r.L, T[1], TEE_FLAT],
    ],
    landH,
  );
  roadArm(c.j, ri, 0);
  roadArm(j, ri, 1);
  flareAdd(r.pts[0], -1, SUB.flare, RK.SUBURB, false, hw);
  flareAdd(end, 1, TEE_R, RK.COUNTRY, false);
  flareLean(ROADS.hwySouth, k, end);
}

// ---- ground around the streets ----
// ground follows the street first, then eases into the hills
function streetGround(h, ry, e) {
  return lerp(h, ry + SUB.rise - 0.03, 1 - smooth(4, SUB.ease, e)) - 0.4 * (1 - smooth(0.2, 2, e));
}
// height next to the asphalt, e = distance past the edge
const streetEdgeY = (ry, e) => ry + SUB.rise * Math.min(1, e / SUB.kerb);

// ---- lots ----
// 2 m raster of what the land is used for
const SM_ROAD = 1,
  SM_LOT = 2,
  SM_GREEN = 3,
  SM_PAVED = 4;
const SUBM = { x0: -830, z0: -2180, cell: 2, w: 1350, h: 600, d: null };
const SUB_MASKS = [SUBM, { x0: -2000, z0: 700, cell: 2, w: 500, h: 500, d: null }];
function subMaskAt(x, z) {
  const M = z > 650 ? SUB_MASKS[1] : SUBM,
    i = Math.floor((x - M.x0) / M.cell),
    j = Math.floor((z - M.z0) / M.cell);
  return i < 0 || j < 0 || i >= M.w || j >= M.h ? 0 : M.d[j * M.w + i];
}
const subMaskNear = (x, z) => subMaskAt(x, z) || subMaskAt(x + 3, z) || subMaskAt(x - 3, z) || subMaskAt(x, z + 3) || subMaskAt(x, z - 3);
// runs fn(mask, cell) over a convex polygon, stops when it returns true
function subCells(P, fn) {
  const xs = P.map(p => p[0]),
    zs = P.map(p => p[1]),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    z0 = Math.min(...zs),
    z1 = Math.max(...zs),
    turn = Math.sign((P[1][0] - P[0][0]) * (P[2][1] - P[1][1]) - (P[1][1] - P[0][1]) * (P[2][0] - P[1][0]));
  for (const M of SUB_MASKS) {
    const c = M.cell;
    if (x1 < M.x0 || z1 < M.z0 || x0 > M.x0 + M.w * c || z0 > M.z0 + M.h * c) continue;
    for (let j = Math.floor((z0 - M.z0) / c); j <= (z1 - M.z0) / c; j++)
      for (let i = Math.floor((x0 - M.x0) / c); i <= (x1 - M.x0) / c; i++) {
        if (i < 0 || j < 0 || i >= M.w || j >= M.h) continue;
        const x = M.x0 + (i + 0.5) * c,
          z = M.z0 + (j + 0.5) * c;
        if (P.every((a, k) => ((P[(k + 1) % P.length][0] - a[0]) * (z - a[1]) - (P[(k + 1) % P.length][1] - a[1]) * (x - a[0])) * turn >= 0) && fn(M, j * M.w + i))
          return true;
      }
  }
  return false;
}
const subFill = (P, v) => subCells(P, (M, k) => ((M.d[k] = v), false));
const subFree = P => !subCells(P, (M, k) => M.d[k] !== 0);

// house plans: body w x d, garage w x d (0 = none), storeys, setback, lot width it needs
const PLANS = {
  ranch: { w: 14.5, d: 10, gw: 6.4, gd: 7.5, floors: 1, set: 8.5, need: 25 },
  twostorey: { w: 11, d: 9.6, gw: 6.2, gd: 7, floors: 2, set: 8, need: 21.5 },
  colonial: { w: 13.4, d: 9.2, gw: 6.2, gd: 7, floors: 2, set: 9.5, need: 24 },
  craftsman: { w: 9.8, d: 12.4, gw: 0, gd: 0, floors: 1.5, set: 7, need: 17.5 },
  modern: { w: 12.2, d: 10.5, gw: 6.6, gd: 8, floors: 2, set: 8.5, need: 23.5 },
  cottage: { w: 9.2, d: 9.4, gw: 0, gd: 0, floors: 1, set: 6.5, need: 16 },
};
// how often each plan comes up and the lot widths, by area
const SUB_MIX = {
  Fernhill: { width: [25, 9], plans: ['colonial', 'colonial', 'craftsman', 'twostorey', 'twostorey', 'cottage', 'ranch'] },
  'Maple Ridge': { width: [23, 10], plans: ['ranch', 'ranch', 'twostorey', 'twostorey', 'modern', 'craftsman', 'colonial', 'cottage'] },
  Briarwood: { width: [22, 10], plans: ['craftsman', 'ranch', 'twostorey', 'modern', 'colonial', 'cottage'] },
};
// school, shops and greens claim their ground first: [kind, x0, z0, x1, z1]
const SUB_SITES = [
  ['school', 972, -1744, 1172, -1560],
  ['shops', 432, -1668, 566, -1604],
  ['green', 1196, -1868, 1296, -1762],
  ['green', -288, -1392, -172, -1262],
];
function suburbLots() {
  const M = SUBM,
    S = (ROADS.suburb = { lots: [], halls: [], sites: SUB_SITES.map(([kind, ...box]) => ({ kind, box, y: 0 })) }),
    rnd = mkRng(2024),
    disc = (x, z, rad) =>
      subFill(
        Array.from({ length: 12 }, (_, k) => [x + Math.cos((k * TAU) / 12) * rad, z + Math.sin((k * TAU) / 12) * rad]),
        SM_ROAD,
      );
  for (const M of SUB_MASKS) M.d = new Uint8Array(M.w * M.h);
  const streets = ROADS.list.filter(r => r.kind === RK.SUBURB);
  for (const r of [...ROADS.list.filter(r => r.kind === RK.COUNTRY || r.kind === RK.HIGHWAY), ...ROADS.pads.slice(1), ...streets]) for (const p of r.pts) disc(p[0], p[2], r.hw + SUB.walk - 0.4);
  const ends = ROADS.junctions.filter(J => J.kind === 'end');
  for (const J of ends) disc(J.x, J.z, J.hw + SUB.walk - 0.2);
  subFill(rectPts(...inset(ROADS.cityBox, -4)), SM_ROAD);
  for (const { box } of S.sites) subFill(rectPts(...box), SM_GREEN);
  for (const { kind, box } of S.sites) if (SITE_BAYS[kind]) subFill(rectPts(box[0] + 2, box[1] + 1, box[2] - 2, box[1] + 22), SM_PAVED);
  for (const J of ends) for (const a of [-1.1, 0, 1.1]) endLot(J, a, rnd);
  for (const r of streets) for (const side of [-1, 1]) sideLots(r, side, rnd);
}
const roadAt = (r, s) => {
  const f = (clamp(s, 0, r.L) / r.L) * (r.pts.length - 1),
    i = Math.min(r.pts.length - 2, Math.floor(f)),
    a = r.pts[i],
    b = r.pts[i + 1];
  return a.map((v, k) => lerp(v, b[k], f - i));
};
// lots one after the other along a street, side lines square to it
function sideLots(r, side, rnd) {
  const mix = SUB_MIX[districtAt(r.pts[0][0], r.pts[0][2])?.name] || SUB_MIX['Maple Ridge'],
    off = r.hw + SUB.walk,
    at = (s, d) => {
      const p = roadAt(r, s);
      return [p[0] - p[4] * side * d, p[2] + p[3] * side * d];
    };
  for (let s = 1; s < r.L - 16;) {
    const w = mix.width[0] + rnd() * mix.width[1],
      green = rnd() < 0.1,
      quad = (d, d0 = 0) => [at(s, off + d0), at(s + w, off + d0), at(s + w, off + d), at(s, off + d)],
      depth = s + w < r.L - 1 && [40, 36, 32, 28, 25].find(d => subFree(quad(d, 1.5)));
    if (!depth) {
      s += 3;
      continue;
    }
    const Q = quad(depth),
      p = roadAt(r, s + w / 2);
    if (green) subFill(Q, SM_GREEN);
    else lotAdd({ quad: Q, x: p[0] - p[4] * side * off, z: p[2] + p[3] * side * off, nx: p[4] * side, nz: -p[3] * side, depth, mix }, rnd);
    s += w + 0.1;
  }
}
// pie-shaped lots around a turning circle
function endLot(J, turn, rnd) {
  const r = ROADS.list[J.arms[0].ri],
    p = r.pts[r.pts.length - 1],
    a = Math.atan2(p[4], p[3]) + turn,
    e = J.hw + SUB.walk + 0.2,
    at = (d, side) => [J.x + Math.cos(a) * d - Math.sin(a) * side * d * 0.55, J.z + Math.sin(a) * d + Math.cos(a) * side * d * 0.55],
    depth = [34, 30, 26].find(d => subFree([at(e + 1, -1), at(e + 1, 1), at(e + d, 1), at(e + d, -1)]));
  if (!depth) return;
  const quad = [at(e, -1), at(e, 1), at(e + depth, 1), at(e + depth, -1)];
  lotAdd({ quad, x: J.x + Math.cos(a) * e, z: J.z + Math.sin(a) * e, nx: -Math.cos(a), nz: -Math.sin(a), depth, mix: SUB_MIX[districtAt(J.x, J.z)?.name] || SUB_MIX['Maple Ridge'] }, rnd);
}
// picks a house that fits, x right along the street, z towards it
function lotAdd(l, rnd) {
  const local = l.quad.map(q => [(q[0] - l.x) * l.nz - (q[1] - l.z) * l.nx, (q[0] - l.x) * l.nx + (q[1] - l.z) * l.nz]).sort((p, q) => p[0] - q[0]),
    // free width between the side lines over the depth of a house
    half = z => {
      const side = (a, b) => lerp(a[0], b[0], (z - a[1]) / (b[1] - a[1] || 1));
      return Math.min(-side(...local.slice(0, 2)), side(...local.slice(2)));
    },
    fits = Object.keys(PLANS).filter(
      k => Math.min(half(-PLANS[k].set), half(-PLANS[k].set - PLANS[k].d)) * 2 >= PLANS[k].need && l.depth > PLANS[k].set + PLANS[k].d + 5,
    ),
    liked = l.mix.plans.filter(k => fits.includes(k));
  subFill(l.quad, SM_LOT);
  if (!fits.length) return;
  const plan = liked.length ? liked[Math.floor(rnd() * liked.length)] : fits[0],
    P = PLANS[plan],
    g = rnd() < 0.5 ? -1 : 1, // garage or drive on the right or on the left
    set = P.set + rnd() * Math.min(3, l.depth - P.set - P.d - 5),
    drive = P.gw ? 5.2 : 3,
    total = P.w + (P.gw || drive + 0.6),
    bx = (-g * (total - P.w)) / 2,
    gx = bx + g * (P.w / 2 + (P.gw || drive + 0.6) / 2);
  const lot = { ...l, kind: 'villa', plan, g, set, bx, gx, drive, seed: rnd(), half: [half(0), half(-set), half(-l.depth)], y: 0 };
  delete lot.mix;
  ROADS.suburb.lots.push(lot);
  subFill(lotRect(lot, gx - drive / 2, gx + drive / 2, -(P.gw ? set + 1 : set + P.d), 0), SM_PAVED);
}
const lotPoint = (l, x, z) => [l.x + l.nz * x + l.nx * z, l.z - l.nx * x + l.nz * z];
const lotRect = (l, x0, x1, z0, z1) => [lotPoint(l, x0, z0), lotPoint(l, x1, z0), lotPoint(l, x1, z1), lotPoint(l, x0, z1)];

// ---- grading ----
// level pads under houses and sites, cut into the finished height field
function suburbGrade() {
  for (const q of ROADS.suburb.sites) {
    const [x0, z0, x1, z1] = q.box;
    q.y = hfMean([
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
      [(x0 + x1) / 2, (z0 + z1) / 2],
    ]);
    hfLevel({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, nx: 0, nz: 1 }, -(x1 - x0) / 2, (x1 - x0) / 2, -(z1 - z0) / 2, (z1 - z0) / 2, q.y, 12, true);
  }
  for (const l of ROADS.suburb.lots) {
    const P = PLANS[l.plan],
      x0 = Math.min(l.bx - P.w / 2, l.gx - P.gw / 2) - 0.6,
      x1 = Math.max(l.bx + P.w / 2, l.gx + P.gw / 2) + 0.6,
      z0 = -l.set - P.d - 0.6;
    // the drive must stay easy to climb, so the house follows the street
    const street = hfAt(...lotPoint(l, l.gx, 0)),
      rise = garageFront(l) * SUB.drive;
    l.y = clamp(hfMean(lotRect(l, x0, x1, z0, -l.set)) + 0.05, street - rise, street + rise);
    hfLevel(l, x0, x1, z0, -l.set + 0.6, l.y, 3.2, false, l.set - 1);
  }
  suburbParking();
}
// parked cars of the suburbs, needs the graded ground
function suburbParking() {
  const rnd = mkRng(5),
    add = (x, z, yaw, pitch) => ROADS.city.parking.push({ x, y: hfAt(x, z) + 0.03, z, yaw, pitch, seed: Math.floor(rnd() * 1e6) });
  for (const l of ROADS.suburb.lots) {
    if (rnd() > 0.24) continue;
    const z = -garageFront(l) + 2.9,
      a = lotPoint(l, l.gx, z + 1.4),
      b = lotPoint(l, l.gx, z - 1.4),
      nose = rnd() < 0.7 ? -1 : 1; // most drive in nose first
    add(...lotPoint(l, l.gx, z), Math.atan2(l.nz * nose, l.nx * nose), Math.atan2((hfAt(...a) - hfAt(...b)) * nose, 2.8));
  }
  for (const q of ROADS.suburb.sites) for (const [x, z, yaw] of siteStalls(q)) if (rnd() < 0.5) add(x, z, yaw, 0);
}
// lot line to garage doors, or to the end of the drive
const garageFront = l => ({ ranch: l.set - 1.2, twostorey: l.set - 0.6, colonial: l.set + 2.2, modern: l.set + 0.4 })[l.plan] || l.set + 1;
// parking bays of a site: [x, z, heading]
const SITE_BAYS = { school: [30, 9, 34], shops: [6, 5, 44] }; // offset from the west side, from the street, bays
function siteStalls({ kind, box }) {
  const q = SITE_BAYS[kind];
  return q ? Array.from({ length: q[2] }, (_, k) => [box[0] + q[0] + (k + 0.5) * BAY_W, box[1] + q[1] + BAY_L / 2, PI / 2]) : [];
}
const hfMean = pts => pts.reduce((s, p) => s + hfAt(p[0], p[1]), 0) / pts.length;
// levels a box to height y with a soft edge, byStreet = spares the sidewalk, front = edge width toward the street
function hfLevel(f, x0, x1, z0, z1, y, ease, byStreet, front = ease) {
  const q = new Float64Array(6);
  const C = [
      [x0 - ease, z0 - ease],
      [x1 + ease, z0 - ease],
      [x1 + ease, z1 + front],
      [x0 - ease, z1 + front],
    ].map(p => lotPoint(f, ...p)),
    xs = C.map(p => p[0]),
    zs = C.map(p => p[1]);
  for (let j = Math.floor(Math.min(...zs)) - HF.z0; j <= Math.max(...zs) - HF.z0; j++)
    for (let i = Math.floor(Math.min(...xs)) - HF.x0; i <= Math.max(...xs) - HF.x0; i++) {
      const dx = HF.x0 + i - f.x,
        dz = HF.z0 + j - f.z,
        u = dx * f.nz - dz * f.nx,
        v = dx * f.nx + dz * f.nz,
        d = Math.hypot(Math.max(x0 - u, 0, u - x1) / ease, Math.max((z0 - v) / ease, 0, (v - z1) / front)),
        k = j * HF.w + i;
      if (d >= 1) continue;
      let w = 1 - smooth(0, 1, d);
      if (byStreet && roadSampleQ(HF.x0 + i, HF.z0 + j, q)) w *= smooth(SUB.walk + 0.6, SUB.walk + 6, q[0] - q[2]);
      HF.d[k] = lerp(HF.d[k], y, w);
    }
}
