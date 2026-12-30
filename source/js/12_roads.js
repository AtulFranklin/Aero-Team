// open-world road network: country roads, city streets, junction pads and the surface lookup
const RK = { COUNTRY: 0, AVENUE: 1, RAMP: 2, SIDE: 3, SUBURB: 4, HIGHWAY: 5 };
const ROAD_HW = [4.8, 9.3, 5.4, 5.6, 4.4, 11.6]; // asphalt half width per kind, city kinds include the parking bay
const ROAD_LANES = [[2.3], [1.75, 5.25], [2.3], [1.65], [1.9], [3.8, 7.4]]; // lane centres right of travel
const GATE_R = 11,
  TEE_R = 9; // flare radius at track gates and country tees
const SHOULDER = [
  [0, 0],
  [1.5, -0.06],
  [2.5, -0.6],
]; // [past the edge, drop]
const SEG = 14; // floats per segment: ax ay az bx by bz len tx tz hwB hwA kind tilt look

const ROADS = {
  list: [], // { kind, hw, lanes, pts: [[x, y, z, tx, tz, s]], L, j0, j1 }
  junctions: [], // { x, z, y, kind, hw, arms: [{ ri, s, dir }], sig }
  through: null, // west road across the country tee
  pads: [], // road pieces that run across a junction without lanes of their own
  links: [], // drivable stretches between junctions: { ri, s0, s1, j0, j1 }
  flares: [], // widening strips at gates and tees: { a, b, hwA, hwB, kind }
  hwy: null, // highway line and what sits on it
  segs: [],
  nSeg: 0,
  grid: null,
  gx0: 0,
  gz0: 0,
  gw: 0,
  gh: 0,
  cell: 32,
  cityBox: [140, -1500, 1820, -300],
  cy: 10.0, // street level
  gates: [322, 838, 6265], // circuit stations with an access road on the left
  aabbs: [], // building colliders [x0, z0, x1, z1]
  city: null,
  districts: [], // { name, kind, box }, first match wins
};
const isStreet = r => r.kind === RK.AVENUE || r.kind === RK.SIDE;

// ---- plan view ----
// catmull-rom through control points, uniform steps, then relaxed until no bend is tighter than an offset can follow
function roadPath(ctrl) {
  const n = ctrl.length,
    dense = [],
    cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n - 1; i++) {
    const p = [ctrl[Math.max(0, i - 1)], ctrl[i], ctrl[i + 1], ctrl[Math.min(n - 1, i + 2)]],
      m = Math.max(4, Math.ceil(Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]) / 2));
    for (let j = 0; j < m; j++) dense.push([cr(p[0][0], p[1][0], p[2][0], p[3][0], j / m), cr(p[0][1], p[1][1], p[2][1], p[3][1], j / m)]);
  }
  dense.push(ctrl[n - 1]);
  let pts = roadResample(dense, 3);
  const N = pts.length,
    keep = 5; // straight ends stay put
  for (let it = 0; it < 90; it++) {
    const q = pts.map(p => p.slice());
    for (let i = keep; i < N - keep; i++) for (let k = 0; k < 2; k++) q[i][k] = pts[i][k] * 0.5 + (pts[i - 1][k] + pts[i + 1][k]) * 0.25;
    pts = q;
  }
  return roadResample(pts, 3);
}
function roadResample(src, step) {
  const cum = [0];
  for (let i = 1; i < src.length; i++) cum.push(cum[i - 1] + Math.hypot(src[i][0] - src[i - 1][0], src[i][1] - src[i - 1][1]));
  const L = cum[cum.length - 1],
    N = Math.max(2, Math.round(L / step)),
    out = [];
  let k = 0;
  for (let i = 0; i <= N; i++) {
    const s = (i / N) * L;
    while (k < cum.length - 2 && cum[k + 1] < s) k++;
    const f = (s - cum[k]) / Math.max(1e-6, cum[k + 1] - cum[k]);
    out.push([lerp(src[k][0], src[k + 1][0], f), lerp(src[k][1], src[k + 1][1], f)]);
  }
  return out;
}
// plan points to [x, y, z, tx, tz, s], heights are filled in later when y is missing
function roadPts(xz, y) {
  const pts = [];
  let s = 0;
  for (let i = 0; i < xz.length; i++) {
    const a = xz[Math.max(0, i - 1)],
      b = xz[Math.min(xz.length - 1, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (i) s += Math.hypot(xz[i][0] - xz[i - 1][0], xz[i][1] - xz[i - 1][1]);
    pts.push([xz[i][0], y || 0, xz[i][1], (b[0] - a[0]) / l, (b[1] - a[1]) / l, s]);
  }
  return pts;
}
const roadSlice = (pts, i0, i1) => pts.slice(i0, i1).map(p => [p[0], p[1], p[2], p[3], p[4], p[5] - pts[i0][5]]);
// own = fields that differ from the defaults of the kind
function roadAdd(kind, pts, own) {
  return ROADS.list.push({ kind, hw: ROAD_HW[kind], lanes: ROAD_LANES[kind], pts, L: pts[pts.length - 1][5], j0: -1, j1: -1, ...own }) - 1;
}
const junctionAdd = (x, z, y, kind, hw, own) => ROADS.junctions.push({ x, z, y, kind, hw, arms: [], sig: -1, ...own }) - 1;
// hooks one road end to a junction
function roadArm(j, ri, atEnd) {
  const r = ROADS.list[ri];
  ROADS.junctions[j].arms.push({ ri, s: atEnd ? r.L : 0, dir: atEnd ? -1 : 1 });
  if (atEnd) r.j1 = j;
  else r.j0 = j;
}

// ---- heights ----
// smoothed natural ground eased into fixed heights and held to a drivable grade: pins = [[s, y, flat half length]]
const ROAD_GRADE = 0.09,
  TEE_FLAT = 12; // level stretch where a road meets a tee
function roadBlur(a, rad) {
  return a.map((_, i) => {
    let sum = 0;
    const r = Math.min(typeof rad === 'number' ? rad : rad[i], 200);
    for (let k = -r; k <= r; k++) sum += a[clamp(i + k, 0, a.length - 1)];
    return sum / (2 * r + 1);
  });
}
function roadDrape(r, pins, ground, grade = ROAD_GRADE) {
  const pts = r.pts,
    M = pts.length,
    step = r.L / (M - 1),
    ease = Math.min(230, r.L * 0.32),
    rad = Math.round(48 / step);
  const off = pts.map(p => Math.min(...pins.map(q => Math.max(0, Math.abs(p[5] - q[0]) - q[2])))); // distance to the nearest flat
  let y = roadBlur(
    roadBlur(
      pts.map(p => (ground || naturalH)(p[0], p[2])),
      rad,
    ),
    rad,
  );
  for (const [s0, y0, flat] of pins) y = y.map((v, i) => lerp(y0, v, smooth(flat, flat + ease, Math.abs(pts[i][5] - s0))));
  for (const [s0, y0, flat] of pins)
    y = y.map((v, i) => {
      const m = grade * Math.max(0, Math.abs(pts[i][5] - s0) - flat);
      return clamp(v, y0 - m, y0 + m);
    });
  // average of the tightest curves above and below that respect the grade
  const up = y.slice(),
    lo = y.slice(),
    g = grade * step;
  for (let i = 1; i < M; i++) {
    up[i] = Math.min(up[i], up[i - 1] + g);
    lo[i] = Math.max(lo[i], lo[i - 1] - g);
  }
  for (let i = M - 2; i >= 0; i--) {
    up[i] = Math.min(up[i], up[i + 1] + g);
    lo[i] = Math.max(lo[i], lo[i + 1] - g);
  }
  y = roadBlur(
    up.map((v, i) => (v + lo[i]) / 2),
    off.map(d => Math.min(8, Math.floor(d / step))),
  );
  for (let i = 0; i < M; i++) pts[i][1] = y[i];
}
// circuit surface height extended sideways, used where an access road meets it
const _tq = new Float64Array(12);
function trackEdgeY(x, z) {
  _tq[0] = x;
  _tq[1] = z;
  trackLocateQ(-1, _tq);
  return trackSurfY(_tq[4], _tq[5], _tq[3]);
}

// ---- build ----
function countryRoadsBuild() {
  const o = new Float64Array(5),
    city = ROADS.cityBox,
    cw = ROAD_HW[RK.AVENUE] + CITY_R;
  // end of an access road: straight along the circuit normal, stops one flare radius short of the asphalt
  const gate = s => {
    trackPos(s, -(TRK.hw + GATE_R), o);
    const nx = o[4],
      nz = -o[3];
    return [0, 20, 44, 70].map(d => [o[0] + nx * d, o[2] + nz * d]);
  };
  const [g1, g2, g3] = ROADS.gates.map(gate),
    rev = a => a.slice().reverse();
  const S = city[3] - 40 + cw,
    W = city[0] + 40 - cw; // pad edges on the south and west rim
  const ramp = roadPath([...g1, [262, -128], [345, -180], [402, -232], [420, S + 36], [420, S + 18], [420, S]]);
  const east = roadPath([[940, S], [940, S + 18], [940, S + 36], [972, -195], [1033, -125], [1040, -80], [1040, 25], [1000, 95], [880, 150], [730, 206], ...rev(g2)]);
  const west = roadPath([
    [W, -600],
    [W - 18, -600],
    [W - 36, -600],
    [30, -614],
    [-85, -650],
    [-210, -735],
    [-360, -808],
    [-530, -800],
    [-675, -742],
    [-790, -600],
    [-805, -470],
    [-735, -285],
    [-570, -190],
    [-420, -135],
    ...rev(g3),
  ]);
  // north road ends square on the west road
  let k = 0;
  for (let i = 0; i < west.length; i++) if (west[i][1] < -600 && Math.abs(west[i][0] + 360) < Math.abs(west[k][0] + 360)) k = i;
  const T = west[k],
    tx = west[k + 1][0] - west[k - 1][0],
    tz = west[k + 1][1] - west[k - 1][1],
    tl = Math.hypot(tx, tz),
    nx = -tz / tl,
    nz = tx / tl; // right of westbound travel = north
  const hw = ROAD_HW[RK.COUNTRY],
    W3 = roadPts(west),
    off = [0, 18, 36, 60].map(d => [T[0] + nx * (hw + TEE_R + d), T[1] + nz * (hw + TEE_R + d)]);
  const north = roadPath([[W, -860], [W - 18, -860], [W - 36, -860], [10, -886], [-130, -906], ...rev(off)]);
  const cut = Math.round((hw + TEE_R) / 3);
  [
    [RK.RAMP, roadPts(ramp)],
    [RK.COUNTRY, roadPts(east)],
    [RK.COUNTRY, roadSlice(W3, 0, k - cut + 1)],
    [RK.COUNTRY, roadSlice(W3, k + cut)],
    [RK.COUNTRY, roadPts(north)],
  ].forEach(q => roadAdd(...q));
  ROADS.through = { kind: RK.COUNTRY, hw, pts: roadSlice(W3, k - cut, k + cut + 1) };
  return { T, y: 0 };
}
// heights need the final world centre, so they run after the bounds are known
function countryHeights(tee) {
  const L = ROADS.list,
    cy = ROADS.cy,
    end = i => {
      const p = L[i].pts;
      return p[p.length - 1];
    },
    flat = 40;
  const g1 = L[0].pts[0],
    g2 = end(1),
    g3 = end(3);
  roadDrape(L[0], [
    [0, trackEdgeY(g1[0], g1[2]), 4],
    [L[0].L, cy, flat],
  ]);
  roadDrape(L[1], [
    [0, cy, flat],
    [L[1].L, trackEdgeY(g2[0], g2[2]), 4],
  ]);
  const yT = naturalH(tee.T[0], tee.T[1]) + 0.6;
  tee.y = yT;
  for (const p of ROADS.through.pts) p[1] = yT;
  roadDrape(L[2], [
    [0, cy, flat],
    [L[2].L, yT, TEE_FLAT],
  ]);
  roadDrape(L[3], [
    [0, yT, TEE_FLAT],
    [L[3].L, trackEdgeY(g3[0], g3[2]), 4],
  ]);
  roadDrape(L[4], [
    [0, cy, flat],
    [L[4].L, yT, TEE_FLAT],
  ]);
}
// widening strip at a road end, sgn +1: road runs into the junction
function flareAdd(p, sgn, len, kind, gate, hwA = ROAD_HW[kind]) {
  const b = [p[0] + p[3] * sgn * len, p[1], p[2] + p[4] * sgn * len];
  ROADS.flares.push({ a: [p[0], p[1], p[2]], b, tx: p[3] * sgn, tz: p[4] * sgn, len, hwA, hwB: hwA + len, kind, gate });
  return b;
}
// lets the last mouth lean with the road it meets, k = point of that road, end = last point of the one that joins
function flareLean(road, k, end) {
  const p0 = road.pts[k - 4],
    p1 = road.pts[k + 4],
    T = road.pts[k];
  ROADS.flares[ROADS.flares.length - 1].tilt = ((p1[1] - p0[1]) / (p1[5] - p0[5])) * Math.sign(-end[4] * T[3] + end[3] * T[4]);
}
function countryJunctions(tee) {
  const L = ROADS.list,
    end = i => {
      const p = L[i].pts;
      return p[p.length - 1];
    };
  [
    [0, 0],
    [1, 1],
    [3, 1],
  ].forEach(([ri, atEnd]) => {
    const p = atEnd ? end(ri) : L[ri].pts[0],
      b = flareAdd(p, atEnd ? 1 : -1, GATE_R, L[ri].kind, true);
    roadArm(junctionAdd(b[0], b[2], p[1], 'gate', TRK.hw), ri, atEnd);
  });
  const t = junctionAdd(tee.T[0], tee.T[1], tee.y, 'tee', ROAD_HW[0]);
  roadArm(t, 2, 1);
  roadArm(t, 3, 0);
  roadArm(t, 4, 1);
  flareAdd(end(4), 1, TEE_R, RK.COUNTRY, false);
}

function roadsBuild() {
  for (const k of ['list', 'junctions', 'flares', 'aabbs', 'pads', 'links']) ROADS[k] = [];
  const tee = countryRoadsBuild();
  // natural ground stays centred on the circuit when the map grows
  boundsGrow(ROADS.list.flatMap(r => r.pts.map(p => [p[0], p[2]])));
  TRK.cx = (TRK.bx0 + TRK.bx1) / 2;
  TRK.cz = (TRK.bz0 + TRK.bz1) / 2;
  countryHeights(tee);
  ROADS.pads.push(ROADS.through);
  hwyPlan();
  cityGridBuild();
  countryJunctions(tee);
  suburbRoadsBuild();
  for (const { box: b, kind } of ROADS.districts)
    if (kind !== 'country')
      boundsGrow([
        [b[0], b[1]],
        [b[2], b[3]],
      ]);
  roadLinks();
  roadIndexBuild(TRK.bx0, TRK.bz0, TRK.bx1, TRK.bz1);
}
function boundsGrow(pts) {
  for (const [x, z] of pts) {
    TRK.bx0 = Math.min(TRK.bx0, x);
    TRK.bx1 = Math.max(TRK.bx1, x);
    TRK.bz0 = Math.min(TRK.bz0, z);
    TRK.bz1 = Math.max(TRK.bz1, z);
  }
}
// cuts roads at their arms, a mid-road tee gives two links
function roadLinks() {
  ROADS.list.forEach((r, ri) => {
    const cuts = ROADS.junctions.flatMap((J, j) => J.arms.filter(a => a.ri === ri).map(a => ({ s: a.s, dir: a.dir, j }))).sort((a, b) => a.s - b.s);
    for (let i = 0; i + 1 < cuts.length; i++)
      if (cuts[i].dir > 0 && cuts[i + 1].dir < 0) ROADS.links.push({ ri, s0: cuts[i].s, s1: cuts[i + 1].s, j0: cuts[i].j, j1: cuts[i + 1].j });
  });
}
function districtAt(x, z) {
  for (const d of ROADS.districts) {
    if (d.rot) {
      const [cx, cz, ux, uz, hu, hv] = d.rot,
        dx = x - cx,
        dz = z - cz;
      if (Math.abs(dx * ux + dz * uz) <= hu && Math.abs(-dx * uz + dz * ux) <= hv) return d;
    } else if (x >= d.box[0] && z >= d.box[1] && x <= d.box[2] && z <= d.box[3]) return d;
  }
  return null;
}

// ---- lookup ----
function roadIndexBuild(x0, z0, x1, z1) {
  const S = [],
    push = (a, b, hwA, hwB, kind, tilt, look) => {
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (l > 1e-4) S.push(a[0], a[1], a[2], b[0], b[1], b[2], l, (b[0] - a[0]) / l, (b[2] - a[2]) / l, hwB, hwA, kind, tilt || 0, look || 0);
    };
  for (const r of ROADS.list.concat(ROADS.pads))
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i],
        b = r.pts[i + 1];
      push(a, b, a[6] || r.hw, b[6] || r.hw, r.kind, 0, a[7] & b[7]);
    }
  for (const f of ROADS.flares) push(f.a, f.b, f.hwA, f.hwB, f.kind, f.tilt);
  // turning circle: a stub so short that it reads as a disc
  for (const J of ROADS.junctions) if (J.kind === 'end') push([J.x, J.y, J.z], [J.x + 0.01, J.y, J.z], J.hw, J.hw, RK.SUBURB);
  // city pads: one stub per arm up to the junction centre
  for (const J of ROADS.junctions)
    if (J.city)
      for (const a of J.arms) {
        const r = ROADS.list[a.ri];
        push([J.x, J.y, J.z], a.dir > 0 ? r.pts[0] : r.pts[r.pts.length - 1], r.hw, r.hw, r.kind);
      }
  ROADS.segs = new Float32Array(S);
  ROADS.nSeg = S.length / SEG;
  const cell = ROADS.cell,
    pad = 96,
    gx0 = (ROADS.gx0 = Math.floor(x0 - pad)),
    gz0 = (ROADS.gz0 = Math.floor(z0 - pad));
  const gw = (ROADS.gw = Math.ceil((x1 + pad - gx0) / cell)),
    gh = (ROADS.gh = Math.ceil((z1 + pad - gz0) / cell)),
    bk = new Array(gw * gh);
  for (let i = 0; i < ROADS.nSeg; i++) {
    const o = i * SEG,
      m = Math.max(S[o + 9], S[o + 10]) + (S[o + 11] === RK.SUBURB ? SUB.ease : 40) + 4,
      at = (v, g, n) => clamp(Math.floor((v - g) / cell), 0, n - 1);
    for (let gz = at(Math.min(S[o + 2], S[o + 5]) - m, gz0, gh), ze = at(Math.max(S[o + 2], S[o + 5]) + m, gz0, gh); gz <= ze; gz++)
      for (let gx = at(Math.min(S[o], S[o + 3]) - m, gx0, gw), xe = at(Math.max(S[o], S[o + 3]) + m, gx0, gw); gx <= xe; gx++)
        (bk[gz * gw + gx] || (bk[gz * gw + gx] = [])).push(i);
  }
  ROADS.grid = bk.map(b => b && Int32Array.from(b));
}
// nearest road edge at (x, z): out = [distance to axis, y, half width there, kind, look, offset in segs]. false when nothing is near
const _rq = new Float64Array(6);
function roadSampleQ(x, z, out) {
  const gx = Math.floor((x - ROADS.gx0) / ROADS.cell),
    gz = Math.floor((z - ROADS.gz0) / ROADS.cell);
  const lst = gx < 0 || gz < 0 || gx >= ROADS.gw || gz >= ROADS.gh ? null : ROADS.grid[gz * ROADS.gw + gx];
  if (!lst) {
    out[0] = 1e9;
    return false;
  }
  const S = ROADS.segs;
  let be = 1e9,
    bd = 1e9,
    by = 0,
    bh = 5,
    bk = 0,
    bo = 0;
  for (let k = 0; k < lst.length; k++) {
    const o = lst[k] * SEG,
      ax = S[o],
      az = S[o + 2];
    let t = ((x - ax) * S[o + 7] + (z - az) * S[o + 8]) / S[o + 6];
    let past = 0; // metres beyond the ends of this piece
    if (t < 0) {
      past = -t * S[o + 6];
      t = 0;
    } else if (t > 1) {
      if (S[o + 12] && t > 1.025) continue; // a leaning mouth stops near the edge it meets
      past = (t - 1) * S[o + 6];
      t = 1;
    }
    const dx = x - ax - (S[o + 3] - ax) * t,
      dz = z - az - (S[o + 5] - az) * t,
      d = Math.sqrt(dx * dx + dz * dz);
    let hw = S[o + 10];
    if (S[o + 9] !== hw) hw += (S[o + 9] - hw) * (S[o + 11] === RK.HIGHWAY ? t : flareAt(t));
    // a taper gets wider piece by piece, the one beside the point still wins
    const e = d - hw + (S[o + 11] === RK.HIGHWAY ? past * 0.15 : 0);
    if (e < be) {
      be = e;
      bd = d;
      bh = hw;
      by = S[o + 1] + (S[o + 4] - S[o + 1]) * t;
      bk = S[o + 11];
      bo = o;
      if (S[o + 12]) by += S[o + 12] * t * t * (dz * S[o + 7] - dx * S[o + 8]);
    }
  }
  out[0] = bd;
  out[1] = by;
  out[2] = bh;
  out[3] = bk;
  out[4] = S[bo + 13];
  out[5] = bo;
  return true;
}
// quarter-circle widening, 0 at the road end and 1 at the edge it meets
function flareAt(t) {
  return 1 - Math.sqrt(1 - t * t);
}
function roadNear(x, z, r) {
  return roadSampleQ(x, z, _rq) && _rq[0] <= r;
}
// within e metres of the asphalt edge, junction flares included
function roadEdgeNear(x, z, e) {
  return roadSampleQ(x, z, _rq) && _rq[0] - _rq[2] <= e;
}
// road height next to the circuit: gate flares take over the track surface, ad = distance to the track axis
function gateBlend(ad) {
  return smooth(TRK.hw + APRON - 0.5, TRK.hw + GATE_R, ad);
}
// drop of the shoulder at e metres past the edge
function shoulderY(e) {
  const a = SHOULDER[1],
    b = SHOULDER[2];
  return e <= 0 ? 0 : e < a[0] ? (a[1] * e) / a[0] : lerp(a[1], b[1], Math.min(1, (e - a[0]) / (b[0] - a[0])));
}
