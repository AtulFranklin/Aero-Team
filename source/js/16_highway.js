// highway round the east side: suburb, city link, river bridge, east country road
const HW_DECK = 1, // look bits of a road point: on the bridge, barrier in the median, rail outside
  HW_MEDIAN = 2,
  HW_RAIL = 4;
const HW = {
  name: 'EAST HIGHWAY',
  hw: ROAD_HW[RK.HIGHWAY], // half width with median and shoulders
  mid: 5.6, // middle of one carriageway
  slimHw: 7.4, // four lanes without a median at both ends
  slimLanes: [1.8, 5.3],
  slim: 22, // points of 3 m before the taper
  taper: 22,
  grade: 0.06,
  gap: 5, // half length of the junction with the city link, in points
  link: 5, // index of the city link in ROADS.list
  east: 1, // country road it ends on
  door: CITY_DOORS.find(d => d[2] === 'E'),
  from: [1740, -1760], // spot on the suburb loop
  to: [1040, -48], // spot on the east road
  rail: 0.35, // rail face outside the asphalt
  wall: 0.3, // half thickness of the median barrier
};
const BRIDGE = { x: 1900, z: -228, x1: 1796, z1: 241, y: 22, y1: 30, crest: 3, tx: 0, tz: 0, L: 0 };
const BRIDGE2 = { x: 1329, z: 268, x1: 1196, z1: 41, y: 0, y1: 0, crest: 0, tx: 0, tz: 0, L: 0, s0: 0 };
const BRIDGES = [BRIDGE, BRIDGE2];
const HW_CTRL = [
  [1840, -1756],
  [1905, -1715],
  [1945, -1630],
  [1960, -1510],
  [1960, -1300],
  [1960, -1010],
  [1960, -860],
  [1960, -700],
  [1957, -560],
  [1943, -430],
];
const HW_CTRL_S = [
  [1778, 340],
  [1723, 444],
  [1632, 496],
  [1526, 496],
  [1435, 444],
  [1403, 401],
  [1330, 274],
  [1257, 148],
  [1185, 23],
  [1153, -15],
  [1114, -41],
  [1094, -47],
];
const SHW = {
  name: 'SOUTH HIGHWAY',
  west: 3, // south half of the west country road
  eastAt: [1716, 449], // T-junction on East Highway
  to: [-795, -427], // T-junction on the west road
  exits: [
    [-1115, 1087], // SE exit to Briarwood
    [-1202, 914], // NW exit to Briarwood
  ],
  gap: 6, // half length of the T-junction pad
};
const SHW_CTRL = [
  [1782, 545],
  [1808, 650],
  [1790, 795],
  [1705, 985],
  [1545, 1185],
  [1290, 1365],
  [950, 1480],
  [540, 1545],
  [60, 1550],
  [-440, 1480],
  [-880, 1305],
  [-1150, 1035],
  [-1250, 680],
  [-1250, 270],
  [-1200, -90],
  [-1090, -295],
  [-945, -390],
];
// ground without the river, the road profile must not dive into the valley
const dryH = (x, z) => landRaw(x, z);

// ---- plan and heights ----
// whole line from the suburb to the east road, then the road of the city link. runs once the hills are fixed
function hwyPlan() {
  const B = BRIDGE,
    len = Math.hypot(B.x1 - B.x, B.z1 - B.z),
    along = d => [B.x + (B.tx = (B.x1 - B.x) / len) * d, B.z + (B.tz = (B.z1 - B.z) / len) * d],
    T = hwyFoot(ROADS.list[HW.east], HW.to),
    a = [HW.from[0] + ROAD_HW[RK.SUBURB] + SUB.flare, HW.from[1]],
    reach = ROAD_HW[RK.COUNTRY] + TEE_R,
    side = Math.sign((HW_CTRL_S[HW_CTRL_S.length - 1][0] - T.x) * -T.tz + (HW_CTRL_S[HW_CTRL_S.length - 1][1] - T.z) * T.tx),
    pts = roadPts(
      roadPath([
        ...[0, 18, 36].map(d => [a[0] + d, a[1]]),
        ...HW_CTRL,
        ...[-80, -40, 0, 0.25 * len, 0.5 * len, 0.75 * len, len, len + 40].map(along),
        ...HW_CTRL_S,
        ...[18, 9, 0].map(d => [T.x - T.tz * side * (reach + d), T.z + T.tx * side * (reach + d)]),
      ]),
    ),
    line = { pts, L: pts[pts.length - 1][5] },
    near = (x, z) => pts.reduce((m, p, i) => (Math.hypot(p[0] - x, p[2] - z) < Math.hypot(pts[m][0] - x, pts[m][2] - z) ? i : m), 0);
  const i0 = near(B.x, B.z),
    i1 = near(B.x1, B.z1),
    it = near(HW.from[0] + 220, HW.door[1]),
    itS = near(...SHW.eastAt);
  B.L = pts[i1][5] - pts[i0][5];
  B.s0 = pts[i0][5];
  [B.x, , B.z] = pts[i0];
  [B.x1, , B.z1] = pts[i1];
  roadDrape(
    line,
    [
      [0, suburbH(...HW.from) - SUB.rise, 14],
      [pts[it][5], dryH(pts[it][0], pts[it][2]) + 0.4, 24],
      [pts[i0][5], B.y, 10],
      [pts[i1][5], B.y1, 10],
      [pts[itS][5], dryH(pts[itS][0], pts[itS][2]) + 0.4, 22],
      [line.L, T.y, 16],
    ],
    dryH,
    HW.grade,
  );
  // even climb with a soft crest between the main bridge abutments, steady grade over the upstream gorge
  for (let i = i0; i <= i1; i++) {
    const u = (pts[i][5] - B.s0) / B.L;
    pts[i][1] = lerp(pts[i0][1], pts[i1][1], u * u * (3 - 2 * u)) + B.crest * (0.5 - 0.5 * Math.cos(u * TAU));
  }
  const B2 = BRIDGE2,
    j0 = near(B2.x, B2.z),
    j1 = near(B2.x1, B2.z1);
  [B2.x, B2.y, B2.z] = pts[j0];
  [B2.x1, B2.y1, B2.z1] = pts[j1];
  B2.L = pts[j1][5] - pts[j0][5];
  B2.s0 = pts[j0][5];
  const blen2 = Math.hypot(B2.x1 - B2.x, B2.z1 - B2.z);
  B2.tx = (B2.x1 - B2.x) / blen2;
  B2.tz = (B2.z1 - B2.z) / blen2;
  for (let i = j0; i <= j1; i++) pts[i][1] = lerp(B2.y, B2.y1, (pts[i][5] - B2.s0) / B2.L);
  const N = pts.length - 1,
    { slim, taper, gap } = HW;
  pts.forEach((p, i) => {
    const end = Math.min(i, N - i),
      cut = Math.abs(i - it) <= gap || Math.abs(i - itS) <= SHW.gap,
      onB = (i >= i0 && i <= i1) || (i >= j0 && i <= j1),
      rail = (i >= i0 - 44 && i <= i1 + 20) || (i >= j0 - 10 && i <= j1 + 10);
    p[6] = lerp(HW.slimHw, HW.hw, smooth(slim, slim + taper, end));
    p[7] = (onB ? HW_DECK : 0) | (end >= slim + taper && !cut ? HW_MEDIAN : 0) | (rail ? HW_RAIL : 0);
  });
  ROADS.hwy = { pts, T, it, itS, i0, i1, j0, j1, side };
  // street from the rim of the city, square on both ends
  const x0 = HW.door[0] + ROAD_HW[RK.AVENUE] + CITY_R,
    x1 = pts[it][0] - HW.hw - TEE_R,
    z = HW.door[1],
    link = roadPts(roadPath([x0, x0 + 18, x0 + 36, x1 - 36, x1 - 18, x1].map(x => [x, z]))),
    ri = roadAdd(RK.COUNTRY, link);
  if (ri !== HW.link) throw new Error('city link out of order');
  roadDrape(
    ROADS.list[ri],
    [
      [0, ROADS.cy, 30],
      [link[link.length - 1][5], pts[it][1], 14],
    ],
    dryH,
  );
  boundsGrow(pts.map(p => [p[0], p[2]]));
  southHwyPlan();
}
// south highway: branches off East Highway south of the bridge and wraps around the circuit to the west country road
function southHwyPlan() {
  const E = ROADS.hwy.pts[ROADS.hwy.itS],
    enx = E[4],
    enz = -E[3],
    W = hwyFoot(ROADS.list[SHW.west], SHW.to),
    wnx = -W.tz,
    wnz = W.tx,
    eReach = HW.hw + TEE_R,
    wReach = ROAD_HW[RK.COUNTRY] + TEE_R,
    pts = roadPts(
      roadPath([
        ...[0, 18, 36].map(d => [E[0] + enx * (eReach + d), E[2] + enz * (eReach + d)]),
        ...SHW_CTRL,
        ...[36, 18, 0].map(d => [W.x + wnx * (wReach + d), W.z + wnz * (wReach + d)]),
      ]),
    ),
    line = { pts, L: pts[pts.length - 1][5] };
  const N = pts.length - 1,
    { slim, taper } = HW,
    near = (x, z) => pts.reduce((m, p, i) => (Math.hypot(p[0] - x, p[2] - z) < Math.hypot(pts[m][0] - x, pts[m][2] - z) ? i : m), 0),
    exitIdx = SHW.exits.map(([x, z]) => near(x, z));
  roadDrape(
    line,
    [
      [0, E[1], 16],
      ...exitIdx.map(k => [pts[k][5], dryH(pts[k][0], pts[k][2]) + 0.4, 22]),
      [line.L, W.y, 16],
    ],
    dryH,
    HW.grade,
  );
  const rail = new Uint8Array(pts.length);
  for (let i = slim + taper; i <= N - slim - taper; i++) {
    if (pts[i][1] - dryH(pts[i][0], pts[i][2]) > 1.8)
      for (let k = Math.max(slim + taper, i - 8); k <= Math.min(N - slim - taper, i + 8); k++) rail[k] = 1;
  }
  pts.forEach((p, i) => {
    const end = Math.min(i, N - i),
      cut = exitIdx.some(k => Math.abs(i - k) <= SHW.gap);
    p[6] = lerp(HW.slimHw, HW.hw, smooth(slim, slim + taper, end));
    p[7] = (end >= slim + taper && !cut ? HW_MEDIAN : 0) | (rail[i] && !cut ? HW_RAIL : 0);
  });
  ROADS.hwySouth = { pts, W, L: line.L, exitIdx };
  boundsGrow(pts.map(p => [p[0], p[2]]));
}
// closest point of a road: index, position, heading, distance along it
function hwyFoot(r, [x, z]) {
  const k = r.pts.reduce((m, p, i) => (Math.hypot(p[0] - x, p[2] - z) < Math.hypot(r.pts[m][0] - x, r.pts[m][2] - z) ? i : m), 0),
    p = r.pts[k];
  return { k, x: p[0], y: p[1], z: p[2], tx: p[3], tz: p[4], s: p[5] };
}
const hwySlice = (pts, i0, i1) => pts.slice(i0, i1 + 1).map(p => [p[0], p[1], p[2], p[3], p[4], p[5] - pts[i0][5], p[6], p[7]]);

// ---- pieces ----
// c = junction on the suburb loop. slim end, taper, main, city link, main, taper, slim end
function hwyBuild(c) {
  const { pts, T, it, itS } = ROADS.hwy,
    N = pts.length - 1,
    { slim, taper, gap } = HW,
    pad = (P, i0, i1) => ROADS.pads.push({ kind: RK.HIGHWAY, hw: HW.hw, pts: hwySlice(P, i0, i1) }),
    piece = (P, i0, i1, wide, name = HW.name) =>
      roadAdd(RK.HIGHWAY, hwySlice(P, i0, i1), {
        name,
        ...(wide ? { mid: HW.mid } : { hw: HW.slimHw, lanes: HW.slimLanes }),
      }),
    seam = (P, i0, i1, a, b) => {
      const p = P[(i0 + i1) >> 1],
        j = junctionAdd(p[0], p[2], p[1], 'seam', p[6]);
      pad(P, i0, i1);
      roadArm(j, a, 1);
      roadArm(j, b, 0);
    };
  const north = piece(pts, 0, slim),
    main = [
      piece(pts, slim + taper, it - gap, true),
      piece(pts, it + gap, itS - SHW.gap, true),
      piece(pts, itS + SHW.gap, N - slim - taper, true),
    ],
    south = piece(pts, N - slim, N);
  roadArm(c, north, 0);
  flareAdd(pts[0], -1, SUB.flare, RK.SUBURB, false, HW.slimHw);
  seam(pts, slim, slim + taper, north, main[0]);
  seam(pts, N - slim - taper, N - slim, main[2], south);
  // city link
  const q = pts[it],
    link = ROADS.list[HW.link],
    j = junctionAdd(q[0], q[2], q[1], 'tee', HW.hw);
  pad(pts, it - gap, it + gap);
  roadArm(j, main[0], 1);
  roadArm(j, main[1], 0);
  roadArm(j, HW.link, 1);
  flareAdd(link.pts[link.pts.length - 1], 1, TEE_R, RK.COUNTRY, false);
  // the east road stays in one piece
  const e = junctionAdd(T.x, T.z, T.y, 'tee', ROAD_HW[RK.COUNTRY], { mid: HW.east }),
    reach = HW.slimHw + TEE_R;
  roadArm(e, south, 1);
  ROADS.junctions[e].arms.push({ ri: HW.east, s: T.s - reach, dir: -1 }, { ri: HW.east, s: T.s + reach, dir: 1 });
  flareAdd(pts[N], 1, TEE_R, RK.COUNTRY, false, HW.slimHw);
  flareLean(ROADS.list[HW.east], T.k, pts[N]);
  ROADS.hwy.main = main;
  southHwyBuild(pad, piece, seam);
}
function southHwyBuild(pad, piece, seam) {
  const { pts: sPts, W, exitIdx } = ROADS.hwySouth,
    { pts: ePts, itS, main } = ROADS.hwy,
    { slim, taper } = HW,
    { gap } = SHW,
    [e0, e1] = exitIdx,
    sN = sPts.length - 1,
    reach = HW.slimHw + TEE_R;
  const sEast = piece(sPts, 0, slim, false, SHW.name),
    sMain = [
      piece(sPts, slim + taper, e0 - gap, true, SHW.name),
      piece(sPts, e0 + gap, e1 - gap, true, SHW.name),
      piece(sPts, e1 + gap, sN - slim - taper, true, SHW.name),
    ],
    sWest = piece(sPts, sN - slim, sN, false, SHW.name);
  // T-junction on East Highway
  const E = ePts[itS],
    jS = junctionAdd(E[0], E[2], E[1], 'tee', HW.hw);
  pad(ePts, itS - gap, itS + gap);
  roadArm(jS, main[1], 1);
  roadArm(jS, main[2], 0);
  roadArm(jS, sEast, 0);
  flareAdd(sPts[0], -1, TEE_R, RK.COUNTRY, false, HW.slimHw);
  flareLean(ROADS.hwy, itS, [sPts[0][0], sPts[0][1], sPts[0][2], -sPts[0][3], -sPts[0][4]]);
  seam(sPts, slim, slim + taper, sEast, sMain[0]);
  // T-junctions reserved along South Highway for the SW suburb links
  const exitJ = exitIdx.map((k, idx) => {
    const Q = sPts[k],
      j = junctionAdd(Q[0], Q[2], Q[1], 'tee', HW.hw);
    pad(sPts, k - gap, k + gap);
    roadArm(j, sMain[idx], 1);
    roadArm(j, sMain[idx + 1], 0);
    return { j, k };
  });
  seam(sPts, sN - slim - taper, sN - slim, sMain[2], sWest);
  // T-junction on the west country road (stays in one piece)
  const wJ = junctionAdd(W.x, W.z, W.y, 'tee', ROAD_HW[RK.COUNTRY], { mid: SHW.west }),
    wReach = reach + 2;
  roadArm(wJ, sWest, 1);
  ROADS.junctions[wJ].arms.push({ ri: SHW.west, s: W.s - wReach, dir: -1 }, { ri: SHW.west, s: W.s + wReach, dir: 1 });
  flareAdd(sPts[sN], 1, TEE_R, RK.COUNTRY, false, HW.slimHw);
  flareLean(ROADS.list[SHW.west], W.k, sPts[sN]);
  ROADS.hwySouth.main = sMain;
  ROADS.hwySouth.exitJ = exitJ;
}

// ---- ground under the bridge ----
// metres from the closer end of the nearest bridge, negative on land or far sideways
let _nearB = BRIDGE;
function bridgeIn(x, z) {
  let best = -1e9;
  for (const B of BRIDGES) {
    const dx = x - B.x,
      dz = z - B.z;
    if (Math.abs(-dx * B.tz + dz * B.tx) > 60) continue;
    const d = dx * B.tx + dz * B.tz,
      u = Math.min(d, B.L - d);
    if (u > best) {
      best = u;
      _nearB = B;
    }
  }
  return best;
}
// valley under the deck, embankments spill in from both ends. w = pull of a road on land
function underDeck(h, x, z, ry, e, w) {
  const u = bridgeIn(x, z),
    y = lerp(h, ry - 0.05, w * (1 - smooth(1, 28, u)));
  return Math.min(y, ry - 0.45 - 2.6 * smooth(0, 2, u) + 0.6 * Math.max(0, e - 3));
}

// forest keeps back from the highway, further along the bridge for the view
const hwyClear = (look, e) => (look & (HW_RAIL | HW_DECK) ? smooth(16, 42, e) : smooth(8, 24, e));

// ---- walls ----
const _wq = new Float64Array(6);
// signed distance to the middle of the road piece last found in _wq, right is positive
function wallSide(x, z) {
  const S = ROADS.segs,
    o = _wq[5];
  return (z - S[o + 2]) * S[o + 7] - (x - S[o]) * S[o + 8];
}
const wallLook = (x, z, y) =>
  roadSampleQ(x, z, _wq) && _wq[3] === RK.HIGHWAY && _wq[0] < HW.hw + 8 && y > _wq[1] - 2.2 ? _wq[4] & (HW_MEDIAN | HW_RAIL) : 0;
// median barrier and guard rails hold the player on the side the car is on
function collideWalls() {
  const V = VEH,
    P = VP;
  const look = wallLook(V.x, V.z, V.y);
  if (!look) {
    if (_wq[4] & HW_DECK) collideAbutment();
    return;
  }
  const o = _wq[5],
    tx = ROADS.segs[o + 7],
    tz = ROADS.segs[o + 8],
    d0 = wallSide(V.x, V.z),
    sg = d0 < 0 ? -1 : 1,
    out = HW.hw + HW.rail,
    inside = Math.abs(d0) < out;
  for (let k = 0; k < 4; k++) {
    const c = Math.cos(V.yaw),
      s = Math.sin(V.yaw),
      lx = k < 2 ? P.front : -P.rear,
      lz = k & 1 ? P.halfW : -P.halfW,
      d = wallSide(V.x + c * lx - s * lz, V.z + s * lx + c * lz) * sg; // positive on the car's own side
    // push > 0 moves the car away from the middle
    let push = 0;
    if (look & HW_MEDIAN && d < HW.wall) push = HW.wall - d;
    else if (look & HW_RAIL && d > out === inside) push = out - d;
    if (push) vehicleBounce(-tz * sg * Math.sign(push), tx * sg * Math.sign(push), Math.abs(push), lx, lz, 1.1);
  }
}
// no way up the embankment under the deck
function collideAbutment() {
  const V = VEH,
    u = bridgeIn(V.x, V.z),
    B = _nearB;
  if (_wq[0] > HW.hw + 1 || V.y > _wq[1] - 1.2 || u > 5) return;
  const far = (V.x - B.x) * B.tx + (V.z - B.z) * B.tz > B.L / 2 ? -1 : 1;
  vehicleBounce(B.tx * far, B.tz * far, 5 - u, 0, 0, 1.1);
}
// did a sliding car run into a barrier between two spots
function wallBetween(x0, z0, x1, z1, y, m) {
  const look = wallLook(x1, z1, y);
  if (!look) return false;
  const a = wallSide(x0, z0),
    b = wallSide(x1, z1),
    out = HW.hw + HW.rail;
  return (!!(look & HW_MEDIAN) && (a * b < 0 || Math.abs(b) < HW.wall + m)) || (!!(look & HW_RAIL) && Math.abs(a) < out && Math.abs(b) > out - m);
}

// ---- water ----
const SWIM = { deep: 1.1, time: 0.9 }; // metres under and seconds until the car is put back
// true once the player has been in deep water long enough
function vehicleSinks(dt) {
  const V = VEH,
    deep = RIVER.y - V.y;
  if (V.x < RIVER.x0 || deep < 0.25 || !inRiver(V.x, V.z, 4)) {
    V.wet = 0;
    return false;
  }
  V.vx *= 1 - 2.4 * dt;
  V.vy *= 1 - 2.4 * dt;
  V.wet = deep > SWIM.deep ? V.wet + dt : 0;
  if (V.wet < SWIM.time) return false;
  V.wet = 0;
  return true;
}
