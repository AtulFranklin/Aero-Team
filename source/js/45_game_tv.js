// tv camera away from the circuit: picks a pole at the roadside ahead of the car, holds the shot until the car is gone or hidden
const TV_ROAD = -2, // GS.tvCur while a roadside shot is up
  TV_OFF = 40, // metres from the track axis that count as away
  TV_EYE = 4, // pole height
  TV_REACH = 130, // farthest pole
  TV_KEEP = 4, // metres of slack before going back to the circuit cameras
  TV_LOOK_DT = 0.15, // seconds between two looks at the car
  TV_BLIND = 3, // hidden looks in a row that end a shot
  TV_TREE = 7; // price of a trunk or post along the view, in metres
const TVR = { x: 0, y: 0, z: 0, t: 0, blind: 0, posts: 0 };

// away from the circuit, or on a road that runs close to it
function tvAway() {
  const d = Math.abs(VEH.d) + (GS.tvCur === TV_ROAD ? TV_KEEP : 0);
  return d > TV_OFF || (d > TRK.hw + GATE_R && roadEdgeNear(GS.cx, GS.cz, 2));
}
function tvPost(i) {
  if (SOLID.kind[i] === SOLID_FIRM) TVR.posts++;
}
// free view from a point to the car: no building, no hill. counts trunks and posts on the way
function tvSees(x, y, z) {
  const dx = GS.cx - x,
    dy = GS.cy + 0.75 - y,
    dz = GS.cz - z,
    n = Math.ceil(Math.hypot(dx, dz) / 2);
  TVR.posts = 0;
  for (let i = 0; i < n - 1; i++) {
    const t = i / n,
      px = x + dx * t,
      pz = z + dz * t;
    if (inBuilding(px, pz)) return false;
    _gq[0] = px;
    _gq[1] = pz;
    hfAtQ(_gq);
    if (_gq[6] > y + dy * t - 0.2) return false;
    if (i % 3 === 0) solidsNear(px, pz, tvPost);
  }
  return true;
}
// roadside point with the clearest view, about a second and a half of driving ahead
function tvPick() {
  const back = VEH.vx < -1 ? -1 : 1,
    hx = Math.cos(GS.yaw) * back,
    hz = Math.sin(GS.yaw) * back,
    want = Math.min(24 + GS.speed * 1.2, TV_REACH * 0.7);
  let best = 1e9;
  const pole = (x, y, z, extra) => {
    const dx = x - GS.cx,
      dz = z - GS.cz,
      ahead = dx * hx + dz * hz,
      cost = Math.abs(ahead - want) + Math.abs(dz * hx - dx * hz) * 0.5 + extra;
    if (ahead < 8 || cost >= best || dx * dx + dz * dz > TV_REACH * TV_REACH || !tvSees(x, y, z)) return;
    const all = cost + TVR.posts * TV_TREE;
    if (all >= best) return;
    best = all;
    TVR.x = x;
    TVR.y = y;
    TVR.z = z;
  };
  for (const r of ROADS.list)
    for (const p of r.pts) {
      if (Math.abs(p[0] - GS.cx) > TV_REACH || Math.abs(p[2] - GS.cz) > TV_REACH) continue;
      for (const e of [-r.hw, r.hw]) pole(p[0] - p[4] * e, p[1] + TV_EYE, p[2] + p[3] * e, 0);
    }
  if (best < 1e9) return;
  // no road in sight: a pole in the open, straight above the tail as the last way out
  for (const a of [40, 25, 12]) for (const e of [-6, 6]) tvOpen(hx * a - hz * e, hz * a + hx * e, pole);
  if (best === 1e9) tvOpen(-hx * 7, -hz * 7, (x, y, z) => Object.assign(TVR, { x, y, z }));
}
function tvOpen(dx, dz, pole) {
  const x = GS.cx + dx,
    z = GS.cz + dz;
  _gq[0] = x;
  _gq[1] = z;
  hfAtQ(_gq);
  pole(x, Math.max(_gq[6], GS.cy) + TV_EYE, z, 0);
}
// keeps or changes the roadside shot. true on a cut
function tvRoadside(dt) {
  const T = TVR,
    dx = GS.cx - T.x,
    dz = GS.cz - T.z,
    dist = Math.hypot(dx, dz),
    past = dx * Math.cos(GS.yaw) + dz * Math.sin(GS.yaw) > 0;
  if (GS.tvCur === TV_ROAD) {
    if ((T.t += dt) > TV_LOOK_DT) {
      T.t = 0;
      T.blind = tvSees(T.x, T.y, T.z) ? 0 : T.blind + 1;
    }
    if (T.blind < TV_BLIND && dist < (past ? 40 + GS.speed * 0.8 : TV_REACH + 10)) return false;
  }
  tvPick();
  GS.tvCur = TV_ROAD;
  T.t = T.blind = 0;
  return true;
}
