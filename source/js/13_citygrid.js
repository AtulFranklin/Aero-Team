// city streets from a plan: junctions, blocks, kerbs, land use, kerb mask
const CITY_R = 6; // kerb corner radius
const CITY_SW = 4.6; // sidewalk width
const CURB_H = 0.15;
const MASK_CELL = 0.25;
const MK_ROAD = 0,
  MK_PAVE = 1,
  MK_LAWN = 2;
const CITY_TYPES = {
  A: { kind: RK.AVENUE, hw: ROAD_HW[RK.AVENUE], sw: CITY_SW },
  S: { kind: RK.SIDE, hw: ROAD_HW[RK.SIDE], sw: CITY_SW },
  L: { kind: RK.SIDE, hw: 4.2, sw: 2.4, lanes: [1.9], lane: true }, // brick lane of the old town, no parking bays
};
// ---- plan ----
// north-south streets: [x, north end, south end, type, name]
const CITY_NS = [
  [180, -1460, -340, 'A', 'HARBOUR AVE'],
  [300, -860, -600, 'S', 'ORCHARD ST'],
  [420, -1460, -340, 'A', 'GRAND AVE'],
  [550, -860, -340, 'S', 'FOUNDRY ST'],
  [680, -1460, -340, 'A', 'MERIDIAN AVE'],
  [810, -1285, -985, 'S', 'WILLOW ST'],
  [810, -860, -600, 'S', 'WILLOW ST'],
  [810, -470, -340, 'S', 'WILLOW ST'],
  [940, -1460, -985, 'A', 'EASTGATE AVE'],
  [940, -860, -340, 'A', 'EASTGATE AVE'],
  [1070, -1285, -985, 'S', 'ALBION ST'],
  [1070, -860, -470, 'S', 'ALBION ST'],
  [1200, -1460, -340, 'A', 'PARK WEST'],
  [1320, -1460, -340, 'A', 'PARK EAST'],
  [1500, -1460, -1110, 'S', 'TANNER ST'],
  [1630, -1110, -860, 'S', 'LARCH ST'],
  [1550, -860, -340, 'S', 'ANVIL ST'],
  [1780, -1460, -340, 'A', 'RAILWAY AVE'],
  // old town
  [265, -1460, -1330, 'L', 'NEEDLE LN'],
  [345, -1330, -1200, 'L', 'FERRY LN'],
  [240, -1200, -1110, 'L', 'CANDLE LN'],
  [290, -1110, -985, 'L', 'COPPER LN'],
  [360, -985, -860, 'L', 'BAKERS LN'],
  [480, -1460, -1240, 'L', 'THIMBLE LN'],
  [590, -1350, -1240, 'L', 'BELL LN'],
  [545, -1240, -1110, 'L', 'QUILL LN'],
  [590, -1110, -950, 'L', 'SALT LN'],
  [505, -950, -860, 'L', 'ROPE LN'],
];
// east-west streets: [z, west end, east end, type, name]
const CITY_EW = [
  [-340, 180, 1780, 'A', 'CIRCUIT BLVD'],
  [-470, 180, 1200, 'S', 'MILL ST'],
  [-470, 1320, 1550, 'S', 'MILL ST'],
  [-600, 180, 1780, 'A', 'CENTRAL BLVD'],
  [-730, 180, 1200, 'S', 'LANTERN ST'],
  [-735, 1550, 1780, 'S', 'KILN ST'],
  [-860, 180, 1780, 'A', 'NORTH BLVD'],
  [-985, 680, 1200, 'S', 'CIVIC ST'],
  [-985, 1320, 1630, 'S', 'POPLAR ST'],
  [-1110, 180, 1780, 'A', 'SUMMIT BLVD'],
  [-1285, 680, 1200, 'S', 'COLLEGE ST'],
  [-1290, 1500, 1780, 'S', 'ASPEN ST'],
  [-1460, 180, 1780, 'A', 'RIDGE BLVD'],
  // old town
  [-985, 180, 420, 'L', 'MARKET LN'],
  [-1200, 180, 420, 'L', 'WEAVERS LN'],
  [-1330, 180, 420, 'L', 'CHAPEL LN'],
  [-950, 420, 680, 'L', 'LOOM LN'],
  [-1035, 420, 590, 'L', 'COOPERS LN'],
  [-1240, 420, 680, 'L', 'TOWER LN'],
  [-1350, 480, 680, 'L', 'MINT LN'],
];
// roads that come in over the rim: [x, z of the outer junction, side, road list index or -1 for a suburb street]
const CITY_DOORS = [
  [420, -340, 'S', 0],
  [940, -340, 'S', 1],
  [180, -600, 'W', 2],
  [180, -860, 'W', 4],
  [180, -1110, 'W', -1],
  [180, -1330, 'W', -1],
  [420, -1460, 'N', -1],
  [940, -1460, 'N', -1],
  [1500, -1460, 'N', -1],
  [1780, -860, 'E', 5],
];
// looks of the city by area, first match wins: [name, kind, x0, z0, x1, z1]
const DISTRICTS = [
  ['Old Town', 'city', 140, -1500, 680, -860],
  ['Westgate', 'city', 140, -860, 680, -600],
  ['Westgate', 'city', 140, -600, 420, -300],
  ['Northside', 'city', 680, -1500, 1200, -1110],
  ['Downtown', 'city', 680, -1110, 1200, -600],
  ['Grand Avenue', 'city', 420, -600, 1320, -300],
  ['Meridian Park', 'city', 1200, -1500, 1320, -600],
  ['Foundry Quarter', 'city', 1320, -860, 1820, -300],
  ['Eastgate Heights', 'city', 1320, -1500, 1820, -860],
];
// blocks that are not a plain street wall: [x, z inside the block, use]
const CITY_LAND = [
  [240, -795, 'lot'],
  [360, -665, 'park'],
  [610, -665, 'petrol'],
  [535, -1295, 'market'],
  [810, -535, 'mall'],
  [1070, -405, 'cinema'],
  [875, -1050, 'plaza'],
  [940, -920, 'civic'],
  [1260, -730, 'garden'],
  [1260, -985, 'garden'],
  [1260, -1285, 'garden'],
  [1435, -730, 'arena'],
  [1435, -535, 'works'],
  [1435, -405, 'works'],
  [1665, -800, 'works'],
  [1665, -665, 'works'],
  [1665, -470, 'works'],
  [1410, -1285, 'estate'],
  [1640, -1375, 'estate'],
  [1640, -1200, 'estate'],
  [1455, -1050, 'estate'],
  [1455, -920, 'estate'],
  [1685, -985, 'estate'],
];

function inCityBox(x, z, pad) {
  const B = ROADS.cityBox,
    p = pad || 0;
  return x >= B[0] - p && x <= B[2] + p && z >= B[1] - p && z <= B[3] + p;
}
// distance outside the city box, 0 inside
function cityDist(x, z) {
  const B = ROADS.cityBox;
  return Math.hypot(Math.max(B[0] - x, 0, x - B[2]), Math.max(B[1] - z, 0, z - B[3]));
}

// ---- streets ----
function cityGridBuild() {
  const C = (ROADS.city = {
    blocks: [],
    uses: [], // same order as blocks: { use, district, sw: sidewalk widths north, east, south, west, sides: street types }
    sidewalk: CITY_SW,
    curbY: ROADS.cy + CURB_H,
    crosswalks: [],
    parking: [],
    kerbs: [],
    lawns: [],
    floors: [],
    lots: [],
    mask: null,
    mw: 0,
    mh: 0,
  });
  ROADS.districts = DISTRICTS.map(([name, kind, ...box]) => ({ name, kind, box }));
  const NS = CITY_NS.map(q => cityLine(q, false)),
    EW = CITY_EW.map(q => cityLine(q, true));
  for (const v of NS)
    for (const h of EW)
      if (v.at >= h.a && v.at <= h.b && h.at >= v.a && h.at <= v.b) {
        const j = junctionAdd(v.at, h.at, ROADS.cy, 'cross', Math.max(v.hw, h.hw), { city: true });
        v.stops.push({ s: h.at, j, hw: h.hw });
        h.stops.push({ s: v.at, j, hw: v.hw });
      }
  for (const l of [...EW, ...NS]) cityStreets(l);
  cityDoors();
  cityBlocks(NS, EW);
  cityOutlines();
  cityMaskBuild();
  cityStreetData();
  C.lots = cityLots();
  for (const l of C.lots) ROADS.aabbs.push(...lotSolids(l));
}
// one plan entry: at = fixed coordinate, a..b = extent along the other axis
const cityLine = ([at, a, b, type, name], ew) => ({ at, a, b, ew, name, ...CITY_TYPES[type], stops: [] });
// straight streets between neighbouring junctions of a line, trimmed to the pad edges
function cityStreets(l) {
  l.stops.sort((p, q) => p.s - q.s);
  for (let k = 0; k + 1 < l.stops.length; k++) {
    const p = l.stops[k],
      q = l.stops[k + 1],
      s0 = p.s + p.hw + CITY_R,
      s1 = q.s - q.hw - CITY_R,
      n = Math.max(1, Math.round((s1 - s0) / 10)),
      pts = [];
    for (let i = 0; i <= n; i++) pts.push(l.ew ? [lerp(s0, s1, i / n), l.at] : [l.at, lerp(s0, s1, i / n)]);
    const own = { name: l.name, sw: l.sw };
    if (l.lane) Object.assign(own, { hw: l.hw, lanes: l.lanes, lane: true });
    const ri = roadAdd(l.kind, roadPts(pts, ROADS.cy), own);
    roadArm(p.j, ri, 0);
    roadArm(q.j, ri, 1);
  }
}
const cityJunction = (x, z) => ROADS.junctions.findIndex(q => q.city && q.x === x && q.z === z);
// hooks country roads onto the rim, lights where four arms meet
function cityDoors() {
  for (const [x, z, , ri] of CITY_DOORS) if (ri >= 0) roadArm(cityJunction(x, z), ri, ri === 0);
  for (const q of ROADS.junctions) {
    const door = CITY_DOORS.some(d => d[0] === q.x && d[1] === q.z),
      n = q.arms.length + (door && !q.arms.some(a => !isStreet(ROADS.list[a.ri])) ? 1 : 0),
      lit = q.arms.filter(a => !ROADS.list[a.ri].lane).length > 2;
    q.kind = door ? 'entry' : n > 3 ? 'cross' : 'tee';
    if (n > 3 && lit) q.sig = (Math.round(q.x / 28) + Math.round(-q.z / 22)) % 24; // rough green wave
  }
}
// every block is a rectangle with its north-west corner on a junction
function cityBlocks(NS, EW) {
  const C = ROADS.city,
    west = (x, z) => NS.find(l => l.at === x && z > l.a && z < l.b),
    north = (x, z) => EW.find(l => l.at === z && x > l.a && x < l.b),
    next = (L, at, across) => L.filter(l => l.at > at && across > l.a && across < l.b).sort((p, q) => p.at - q.at)[0];
  for (const { x, z } of ROADS.junctions) {
    const W = west(x, z + 1),
      N = north(x + 1, z);
    if (!W || !N) continue;
    const E = next(NS, x, z + 1),
      S = next(EW, z, x + 1);
    if (!E || !S) continue;
    const b = [x + W.hw, z + N.hw, E.at - E.hw, S.at - S.hw],
      land = CITY_LAND.find(q => q[0] > b[0] && q[0] < b[2] && q[1] > b[1] && q[1] < b[3]),
      sides = [N, E, S, W];
    C.blocks.push(b);
    C.uses.push({ use: land ? land[2] : 'mixed', district: districtAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2).name, sw: sides.map(l => l.sw), sides });
  }
}
// unit vector out of the junction along an arm, plus the point on the pad edge
function armFrame(a) {
  const r = ROADS.list[a.ri],
    p = a.dir > 0 ? r.pts[0] : r.pts[r.pts.length - 1];
  return { x: p[0], z: p[2], tx: p[3] * a.dir, tz: p[4] * a.dir, hw: r.hw, r };
}
// chance per bay that a run of parked cars starts
const KERB_CARS = {
  'Old Town': 0.1,
  Westgate: 0.12,
  Northside: 0.1,
  Downtown: 0.12,
  'Grand Avenue': 0.14,
  'Meridian Park': 0.06,
  'Foundry Quarter': 0.05,
  'Eastgate Heights': 0.09,
};
// crosswalks and kerbside parking bays
function cityStreetData() {
  const C = ROADS.city,
    rnd = mkRng(77);
  ROADS.junctions.forEach((J, j) => {
    if (!J.city) return;
    for (const a of J.arms) {
      const f = armFrame(a),
        d = 2.3;
      if (f.r.lane) continue;
      C.crosswalks.push({ x: f.x + f.tx * d, z: f.z + f.tz * d, tx: -f.tz, tz: f.tx, len: f.hw * 2, j, w: 3 });
    }
  });
  for (const r of ROADS.list) {
    if (!isStreet(r) || r.lane) continue;
    const busy = KERB_CARS[districtAt(r.pts[0][0], r.pts[0][2]).name];
    const p = r.pts[0],
      n = 2 * Math.floor((r.L - 48) / 12.8),
      s0 = (r.L - n * 6.4) / 2; // even count keeps the bay ticks centred
    for (const side of [-1, 1]) {
      let run = 0;
      for (let k = 0; k < n; k++) {
        const s = s0 + (k + 0.5) * 6.4,
          kerb = side * (r.hw + 1.2),
          at = d => [p[0] + p[3] * s - p[4] * d, p[2] + p[4] * s + p[3] * d],
          q = at(side * (r.hw - 1.22)),
          g = at(kerb);
        if (rnd() < busy) run = 1 + Math.floor(rnd() * 3); // clusters, not an even sprinkle
        if (run-- <= 0 || rnd() > 0.8 || !cityMaskAt(g[0], g[1]) || (r.kind === RK.AVENUE && k > n - 3)) continue; // last avenue bays are the bus stop
        C.parking.push({ x: q[0], y: ROADS.cy, z: q[1], yaw: Math.atan2(p[4] * side, p[3] * side), seed: Math.floor(rnd() * 1e6) });
      }
    }
  }
  for (const f of C.floors)
    if (f.stalls)
      for (const q of f.stalls)
        if (rnd() < (f.use === 'lot' ? 0.6 : 0.28))
          C.parking.push({ x: q[0], y: ROADS.cy, z: q[1], yaw: q[2] + (rnd() < 0.3 ? PI : 0), seed: Math.floor(rnd() * 1e6) });
  C.home = homeBay(C.parking);
}
// kerbside bay downtown where the player starts, taken out of the parked cars together with the ones right in front
const HOME = [870, -600];
function homeBay(L) {
  const far = q => Math.hypot(q.x - HOME[0], q.z - HOME[1]),
    h = L.reduce((m, q) => (far(q) < far(m) ? q : m)),
    c = Math.cos(h.yaw),
    s = Math.sin(h.yaw);
  for (let i = L.length - 1; i >= 0; i--) {
    const dx = L[i].x - h.x,
      dz = L[i].z - h.z,
      ahead = dx * c + dz * s;
    if (ahead > -0.1 && ahead < 15 && Math.abs(dz * c - dx * s) < 1) L.splice(i, 1);
  }
  return h;
}

// ---- outlines ----
// rounds the inner vertices of a chain, vertex = [x, z, radius]
function roundChain(P, closed, R, seg) {
  const n = P.length,
    out = [];
  for (let i = 0; i < n; i++) {
    const p = P[i];
    if (!closed && (i === 0 || i === n - 1)) {
      out.push([p[0], p[1]]);
      continue;
    }
    const a = P[(i - 1 + n) % n],
      b = P[(i + 1) % n],
      la = Math.hypot(a[0] - p[0], a[1] - p[1]),
      lb = Math.hypot(b[0] - p[0], b[1] - p[1]),
      r = Math.min(p[2] === undefined ? R : p[2], la * 0.5, lb * 0.5);
    const ax = (a[0] - p[0]) / la,
      az = (a[1] - p[1]) / la,
      bx = (b[0] - p[0]) / lb,
      bz = (b[1] - p[1]) / lb;
    if (r < 0.05) {
      out.push([p[0], p[1]]);
      continue;
    }
    for (let k = 0; k <= seg; k++) {
      const t = ((k / seg) * PI) / 2,
        u = r * (1 - Math.sin(t)),
        v = r * (1 - Math.cos(t));
      out.push([p[0] + ax * u + bx * v, p[1] + az * u + bz * v]);
    }
  }
  return out;
}
const rectPts = (x0, z0, x1, z1) => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];
// kerbs: { line, closed, fill } with the road on the left of the line, fill = polygon of the raised area
function cityOutlines() {
  const C = ROADS.city,
    closed = P => {
      const line = roundChain(P, true, CITY_R, 7);
      C.kerbs.push({ line, closed: true, fill: line });
    };
  C.uses.forEach(({ use, sides }, n) => {
    const b = C.blocks[n],
      [N, E, S, W] = sides,
      r = (p, q) => (p.lane && q.lane ? 3 : CITY_R),
      P = rectPts(...b).map((p, k) => [...p, [r(N, W), r(N, E), r(S, E), r(S, W)][k]]),
      bed = CITY_BEDS[use];
    if (NOTCH[use]) cityNotch(b, use, closed);
    else closed(P);
    if (bed) for (const q of bed(b)) C.lawns.push(q);
  });
  cityRim();
}
const roundRect = (b, r) => roundChain(rectPts(...b), true, r, 4),
  inset = (b, d) => [b[0] + d, b[1] + d, b[2] - d, b[3] - d];
// planted ground by land use
const CITY_BEDS = {
  park: parkLawns,
  plaza: b => plazaBeds(b).map(q => roundRect(q, 1.2)),
  mixed: b => (Math.min(b[2] - b[0], b[3] - b[1]) > 78 ? [roundRect(inset(b, 27), 4)] : []), // courtyard gardens
  garden: gardenLawns,
  civic: civicLawns,
  estate: b => [roundRect(inset(b, CITY_SW + 0.4), 3)],
};
// outer walkway, one open kerb chain between two city exits
function cityRim() {
  const B = ROADS.cityBox,
    av = ROAD_HW[RK.AVENUE],
    e = av + CITY_SW + 1,
    R = [B[0] + 40, B[1] + 40, B[2] - 40, B[3] - 40],
    at = d => rimPos({ N: [d[0], R[1]], E: [R[2], d[1]], S: [d[0], R[3]], W: [R[0], d[1]] }[d[2]], R),
    doors = CITY_DOORS.map(d => ({ u: at(d), hw: d[3] < 0 ? ROAD_HW[RK.SUBURB] : ROADS.list[d[3]].hw })).sort((p, q) => p.u - q.u),
    len = 2 * (R[2] - R[0] + R[3] - R[1]);
  doors.forEach((d, i) => {
    const n = doors[(i + 1) % doors.length],
      u0 = d.u + d.hw,
      u1 = n.u - n.hw + (i + 1 < doors.length ? 0 : len),
      corners = rimCorners(R, len, u0, u1),
      side = (off, lawn) => {
        const a = lawn ? u0 + 4 : u0,
          b = lawn ? u1 - 4 : u1;
        return [rimPoint(R, len, a, off), ...corners.map(k => rimCorner(R, k, off)), rimPoint(R, len, b, off)];
      },
      outer = side(40),
      inner = side(av),
      line = [outer[0], ...inner.map((p, k) => (k && k < inner.length - 1 ? [...p, 2] : p)), outer[outer.length - 1]]; // tight outer corners
    const round = roundChain(line, false, CITY_R, 7);
    ROADS.city.kerbs.push({ line: round, closed: false, fill: round.concat(outer.slice(1, -1).reverse()) });
    ROADS.city.lawns.push(side(e, true).concat(side(40, true).reverse()));
  });
}
// position around the outer avenue, clockwise from its north-west corner
function rimPos([x, z], R) {
  const w = R[2] - R[0],
    h = R[3] - R[1];
  if (z === R[1]) return x - R[0];
  if (x === R[2]) return w + z - R[1];
  return z === R[3] ? w + h + R[2] - x : 2 * w + h + R[3] - z;
}
function rimPoint(R, len, u, off) {
  const w = R[2] - R[0],
    h = R[3] - R[1];
  u = (u + len) % len;
  if (u < w) return [R[0] + u, R[1] - off];
  if (u < w + h) return [R[2] + off, R[1] + u - w];
  return u < 2 * w + h ? [R[2] - (u - w - h), R[3] + off] : [R[0] - off, R[3] - (u - 2 * w - h)];
}
const rimCorner = (R, k, off) => [k === 0 || k === 3 ? R[0] - off : R[2] + off, k < 2 ? R[1] - off : R[3] + off];
// corners passed between two positions, 0 = north-west, clockwise
function rimCorners(R, len, u0, u1) {
  const w = R[2] - R[0],
    h = R[3] - R[1],
    out = [];
  for (let t = 0; t < 2; t++) [0, w, w + h, 2 * w + h].forEach((u, k) => u + t * len > u0 && u + t * len < u1 && out.push(k));
  return out;
}
// planted beds around the plaza fountain
const PLAZA = { cx: 47, cz: 46, bed: 15 }; // fountain centre from the south-west corner
function plazaBeds(b) {
  const x = b[0] + PLAZA.cx,
    z = b[3] - PLAZA.cz,
    o = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const a = x + sx * 13,
        c = z + sz * 13;
      o.push([Math.min(a, a + sx * PLAZA.bed), Math.min(c, c + sz * PLAZA.bed), Math.max(a, a + sx * PLAZA.bed), Math.max(c, c + sz * PLAZA.bed)]);
    }
  return o;
}
// corner of a block cut down to street level, open to both streets through driveways
// rows of the car park: [x of the bays, heading 0 = nose east or PI, first bay, bays]
const BAY_W = 2.7,
  BAY_L = 5.2;
const NOTCH = {
  petrol: { w: 40, d: 34, gap: 10 },
  lot: {
    w: 52,
    d: 46,
    gap: 8,
    rows: [
      [0.6, 0, 0, 15],
      [16.4, PI, 0, 15],
      [21.8, 0, 0, 15],
      [38.9, PI, 3, 12],
    ],
  },
  cinema: {
    w: 124,
    d: 82,
    gap: 10,
    rows: [
      [0.6, 0, 0, 25],
      [16.4, PI, 0, 25],
      [21.8, 0, 0, 25],
      [38, PI, 0, 25],
      [43.4, 0, 0, 25],
      [59.6, PI, 0, 25],
      [65, 0, 0, 25],
      [81.2, PI, 0, 25],
      [86.6, 0, 0, 25],
      [102.8, PI, 0, 25],
    ],
  },
};
function cityNotch(b, use, closed) {
  const [x0, z0, x1, z1] = b,
    { w, d, gap, rows } = NOTCH[use],
    t = 3.2;
  closed([
    [x0, z0],
    [x1, z0],
    [x1, z1 - d],
    [x1 - w, z1 - d, 2],
    [x1 - w, z1],
    [x0, z1],
  ]);
  closed([
    [x1 - t, z1 - d + gap, 1.5],
    [x1, z1 - d + gap, 1.5],
    [x1, z1],
    [x1 - w + gap, z1, 1.5],
    [x1 - w + gap, z1 - t, 1.5],
    [x1 - t, z1 - t, 1],
  ]);
  const f = { use, x0: x1 - w, z0: z1 - d, x1, z1, rows, stalls: null };
  if (rows)
    f.stalls = rows.flatMap(([x, yaw, k0, n]) => Array.from({ length: n }, (_, k) => [f.x0 + x + BAY_L / 2, f.z0 + 2 + (k0 + k) * BAY_W, yaw]));
  ROADS.city.floors.push(f);
}
// four lawns around a round centre, split by crossing paths
const PARK_RING = 17;
function parkLawns(b) {
  const cx = (b[0] + b[2]) / 2,
    cz = (b[1] + b[3]) / 2,
    hx = (b[2] - b[0]) / 2 - CITY_SW - 0.6,
    hz = (b[3] - b[1]) / 2 - CITY_SW - 0.6,
    p = 2,
    R = PARK_RING,
    u = Math.sqrt(R * R - p * p),
    arc = [],
    out = [];
  const a0 = Math.asin(p / R);
  for (let k = 0; k <= 10; k++) {
    const t = lerp(PI / 2 - a0, a0, k / 10);
    arc.push([Math.cos(t) * R, Math.sin(t) * R, 0]);
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const P = [[p, hz, 3], [p, u, 0], ...arc.slice(1, -1), [u, p, 0], [hx, p, 3], [hx, hz, 5]].map(q => [cx + q[0] * sx, cz + q[1] * sz, q[2]]);
      out.push(roundChain(P, true, 0, 5));
    }
  return out;
}
// long garden: stone basin down the middle, lawns beside it
const BASIN = { hw: 11, end: 26 }; // half width of the water, distance of its ends from the block edge
function gardenLawns(b) {
  const cx = (b[0] + b[2]) / 2,
    e = CITY_SW + 0.6,
    z0 = b[1] + BASIN.end,
    z1 = b[3] - BASIN.end,
    n = Math.max(2, Math.round((z1 - z0) / 62)),
    out = [];
  for (let k = 0; k < n; k++)
    for (const s of [-1, 1]) {
      const x = [cx + s * (BASIN.hw + 5), cx + s * ((b[2] - b[0]) / 2 - e)].sort((p, q) => p - q);
      out.push(roundRect([x[0], lerp(z0, z1, k / n) + 1.5, x[1], lerp(z0, z1, (k + 1) / n) - 1.5], 2.5));
    }
  return out;
}
// four lawns around the tower on the civic square
function civicLawns(b) {
  const cx = (b[0] + b[2]) / 2,
    out = [];
  for (const s of [-1, 1]) {
    const x = [cx + s * 46, cx + s * ((b[2] - b[0]) / 2 - 12)].sort((p, q) => p - q);
    out.push(roundRect([x[0], b[1] + 12, x[1], (b[1] + b[3]) / 2 - 3], 3), roundRect([x[0], (b[1] + b[3]) / 2 + 3, x[1], b[3] - 12], 3));
  }
  return out;
}

// ---- kerb mask ----
// scanline fill of a polygon into the mask
function maskFill(P, v) {
  const C = ROADS.city,
    B = ROADS.cityBox,
    c = MASK_CELL,
    n = P.length,
    xs = [];
  let z0 = 1e9,
    z1 = -1e9;
  for (const p of P) {
    z0 = Math.min(z0, p[1]);
    z1 = Math.max(z1, p[1]);
  }
  for (let j = Math.max(0, Math.ceil((z0 - B[1]) / c - 0.5)); j < C.mh && B[1] + (j + 0.5) * c < z1; j++) {
    const z = B[1] + (j + 0.5) * c;
    xs.length = 0;
    for (let i = 0; i < n; i++) {
      const a = P[i],
        b = P[(i + 1) % n];
      if (a[1] <= z !== b[1] <= z) xs.push(a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2)
      C.mask.fill(
        v,
        j * C.mw + clamp(Math.ceil((xs[k] - B[0]) / c - 0.5), 0, C.mw),
        j * C.mw + clamp(Math.ceil((xs[k + 1] - B[0]) / c - 0.5), 0, C.mw),
      );
  }
}
function cityMaskBuild() {
  const C = ROADS.city,
    B = ROADS.cityBox;
  C.mw = (B[2] - B[0]) / MASK_CELL;
  C.mh = (B[3] - B[1]) / MASK_CELL;
  C.mask = new Uint8Array(C.mw * C.mh);
  for (const k of C.kerbs) maskFill(k.fill, MK_PAVE);
  for (const P of C.lawns) maskFill(P, MK_LAWN);
}
function cityMaskAt(x, z) {
  const C = ROADS.city,
    B = ROADS.cityBox,
    i = Math.floor((x - B[0]) / MASK_CELL),
    j = Math.floor((z - B[1]) / MASK_CELL);
  return C.mask[(j < 0 ? 0 : j >= C.mh ? C.mh - 1 : j) * C.mw + (i < 0 ? 0 : i >= C.mw ? C.mw - 1 : i)];
}
// surface height inside the city box, kerbs ramp over one mask cell. q[0], q[1] = x, z in, q[2] = y out
const _cq = new Float64Array(3);
function cityFloorQ(q) {
  const C = ROADS.city,
    B = ROADS.cityBox,
    m = C.mask,
    w = C.mw,
    h = C.mh;
  let u = (q[0] - B[0]) / MASK_CELL - 0.5,
    v = (q[1] - B[1]) / MASK_CELL - 0.5;
  u = u < 0 ? 0 : u > w - 1.001 ? w - 1.001 : u;
  v = v < 0 ? 0 : v > h - 1.001 ? h - 1.001 : v;
  const i = u | 0,
    j = v | 0,
    k = j * w + i,
    fu = u - i,
    fv = v - j,
    a = m[k] ? 1 : 0,
    b = m[k + 1] ? 1 : 0,
    c = m[k + w] ? 1 : 0,
    d = m[k + w + 1] ? 1 : 0;
  q[2] = ROADS.cy + CURB_H * ((a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv);
}
function cityFloor(x, z) {
  _cq[0] = x;
  _cq[1] = z;
  cityFloorQ(_cq);
  return _cq[2];
}
