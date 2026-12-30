// AI traffic: lanes cut from the road network, short curves joining them at junctions, cars following those paths.
// a path is a lane or a junction curve: { X, Y, Z, S, n, len, lane, next, ... } sampled every few metres
const TF_MAX = 64,
  TF_MODES = [0, 40, TF_MAX],
  TF_NAMES = ['Off', 'Normal', 'Busy'];
const TF_SPEED = [21, 13.5, 16, 9.5, 9, 23]; // cruise m/s by road kind: country, avenue, ramp, side street, suburb, highway (right lane; left lane is faster)
const TF_HWY_FAST = 32; // highway left (fast) lane cruise m/s (~115 km/h)
const TF_RACE = 0.55, // share of the traffic left during a race
  TF_RACERS = 2; // sports cars kept in reach
const TF_CIRCLE = 0.62; // cars follow this share of a turning circle
const TF_SPACE = [120, 95, 110, 125, 420, 80]; // metres of lane per car by road kind
const TF_SHY = [1.2, 0.4, 1.3, 0.25, 1.1, 0.8]; // how far each road lets a car pull over for a race
const TF_NEAR = 90,
  TF_FAR = 420,
  TF_DROP = 480,
  TF_DT = 1 / 60,
  TF_LOOK = 60;
const TF_PAINTS = [
  [0.62, 0.63, 0.65],
  [0.62, 0.63, 0.65],
  [0.75, 0.76, 0.77],
  [0.75, 0.76, 0.77],
  [0.022, 0.023, 0.026],
  [0.022, 0.023, 0.026],
  [0.13, 0.14, 0.15],
  [0.3, 0.31, 0.33],
  [0.03, 0.07, 0.2],
  [0.33, 0.02, 0.02],
  [0.05, 0.12, 0.09],
  [0.3, 0.25, 0.18],
];
const TF_TAXI = [0.8, 0.42, 0.02];
const TRAFFIC = {
  mode: 1,
  on: false,
  paths: [],
  lanes: [],
  groups: [],
  cars: [],
  rng: null,
  tick: 0,
  ready: false,
  busy: null, // cars on or holding each junction curve
  near: [], // lanes in spawning distance and their summed weights
  nearSum: [],
  room: 0, // cars the roads around can take
};

// ---------- lane graph ----------
function pathFinish(p) {
  const n = p.X.length;
  p.n = n;
  p.S = new Float32Array(n);
  for (let i = 1; i < n; i++) p.S[i] = p.S[i - 1] + Math.hypot(p.X[i] - p.X[i - 1], p.Z[i] - p.Z[i - 1]);
  p.len = p.S[n - 1];
  p.id = TRAFFIC.paths.length;
  TRAFFIC.paths.push(p);
  return p;
}
// speed limit per sample: cruise speed, bend grip, then braking distance into slower samples
function pathSpeeds(p, cruise, kind) {
  const n = p.n,
    lat = kind === RK.HIGHWAY ? 8.5 : 2.6,
    v = (p.V = new Float32Array(n).fill(cruise));
  for (let i = 1; i < n - 1; i++) {
    const ax = p.X[i] - p.X[i - 1],
      az = p.Z[i] - p.Z[i - 1],
      bx = p.X[i + 1] - p.X[i],
      bz = p.Z[i + 1] - p.Z[i],
      la = Math.hypot(ax, az),
      lb = Math.hypot(bx, bz);
    const k = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) / Math.max(0.5, (la + lb) * 0.5);
    if (k > 1e-4) v[i] = Math.min(cruise, Math.sqrt(lat / k));
  }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 3.6 * (p.S[i + 1] - p.S[i])));
}
const laneCruise = (kind, idx) => (kind === RK.HIGHWAY && idx === 0 ? TF_HWY_FAST : TF_SPEED[kind] || 12);
// one lane of a road between two arc positions, offset to the right of travel
function laneBuild(ri, dir, idx, s0, s1) {
  const r = ROADS.list[ri],
    off = r.lanes[idx],
    pts = r.pts,
    X = [],
    Y = [],
    Z = [];
  const put = (a, b, f) => {
    const tx = lerp(a[3], b[3], f),
      tz = lerp(a[4], b[4], f),
      l = Math.hypot(tx, tz) || 1;
    X.push(lerp(a[0], b[0], f) - (tz / l) * off * dir);
    Y.push(lerp(a[1], b[1], f));
    Z.push(lerp(a[2], b[2], f) + (tx / l) * off * dir);
  };
  const at = s => {
    let i = 0;
    while (i < pts.length - 2 && pts[i + 1][5] < s) i++;
    put(pts[i], pts[i + 1], sat((s - pts[i][5]) / Math.max(1e-6, pts[i + 1][5] - pts[i][5])));
  };
  at(s0);
  for (const p of pts) if (p[5] > s0 + 0.5 && p[5] < s1 - 0.5) put(p, p, 0);
  at(s1);
  if (dir < 0) {
    X.reverse();
    Y.reverse();
    Z.reverse();
  }
  const cruise = laneCruise(r.kind, idx),
    p = pathFinish({ X, Y, Z, lane: true, ri, dir, idx, nLanes: r.lanes.length, kind: r.kind, cruise, next: [], from: -1, to: -1, gate: false });
  pathSpeeds(p, cruise, r.kind);
  TRAFFIC.lanes.push(p);
  return p;
}
const pathEndDir = (p, end) => {
  const a = end ? p.n - 2 : 0,
    x = p.X[a + 1] - p.X[a],
    z = p.Z[a + 1] - p.Z[a],
    l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
};
// smooth curve from the end of lane a to the start of lane b
function curveBuild(a, b, j, turn) {
  const da = pathEndDir(a, true),
    db = pathEndDir(b, false),
    e = a.n - 1,
    x0 = a.X[e],
    z0 = a.Z[e],
    x1 = b.X[0],
    z1 = b.Z[0];
  const h = Math.hypot(x1 - x0, z1 - z0) * (turn === 0 ? 0.35 : 0.42),
    n = Math.max(6, Math.ceil((h * 2.6) / 1.5)),
    X = [],
    Y = [],
    Z = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      u = 1 - t,
      c0 = u * u * u,
      c1 = 3 * u * u * t,
      c2 = 3 * u * t * t,
      c3 = t * t * t;
    X.push(c0 * x0 + c1 * (x0 + da[0] * h) + c2 * (x1 - db[0] * h) + c3 * x1);
    Z.push(c0 * z0 + c1 * (z0 + da[1] * h) + c2 * (z1 - db[1] * h) + c3 * z1);
    Y.push(ROADS.junctions[j].kind === 'seam' && roadSampleQ(X[i], Z[i], _rq) ? _rq[1] : lerp(a.Y[e], b.Y[0], t));
  }
  const p = pathFinish({ X, Y, Z, lane: false, j, turn, a: a.id, b: b.id, idx: a.idx, ew: Math.abs(da[0]) > Math.abs(da[1]) ? 1 : 0, clash: [], kind: a.kind });
  pathSpeeds(p, turn === 0 ? Math.min(a.cruise, b.cruise) : turn > 0 ? 5.5 : 7, a.kind);
  a.next.push(p.id);
  return p;
}
// loop round a turning circle from the lane in to the lane out
function turnBuild(a, b, j) {
  const J = ROADS.junctions[j],
    d = pathEndDir(a, true),
    e = a.n - 1,
    rad = J.hw * TF_CIRCLE,
    into = Math.atan2(a.Z[e] - J.z, a.X[e] - J.x),
    out = Math.atan2(b.Z[0] - J.z, b.X[0] - J.x),
    X = [a.X[e]],
    Y = [a.Y[e]],
    Z = [a.Z[e]];
  let span = into - out; // anticlockwise on the map: keeps to the right all the way
  while (span <= 0) span += TAU;
  const n = Math.ceil((span * rad) / 1.5);
  for (let i = 1; i < n; i++) {
    const t = i / n,
      g = into - span * t,
      r = lerp(Math.hypot(a.X[e] - J.x, a.Z[e] - J.z), rad, Math.min(1, t * 5, (1 - t) * 5));
    X.push(J.x + Math.cos(g) * r);
    Z.push(J.z + Math.sin(g) * r);
    Y.push(J.y);
  }
  X.push(b.X[0]);
  Y.push(b.Y[0]);
  Z.push(b.Z[0]);
  const p = pathFinish({ X, Y, Z, lane: false, j, turn: 0, a: a.id, b: b.id, ew: Math.abs(d[0]) > Math.abs(d[1]) ? 1 : 0, clash: [], kind: a.kind });
  pathSpeeds(p, 4);
  a.next.push(p.id);
  return p;
}
function curvesClash(p, q) {
  if (p.a === q.a) return false; // same queue, followed as traffic
  if (p.b === q.b) return true;
  for (let i = 0; i < p.n; i++)
    for (let k = 0; k < q.n; k++) {
      const dx = p.X[i] - q.X[k],
        dz = p.Z[i] - q.Z[k];
      if (dx * dx + dz * dz < 5.3) return true;
    }
  return false;
}
function laneGraphBuild() {
  const T = TRAFFIC,
    J = ROADS.junctions;
  T.paths.length = T.lanes.length = T.groups.length = 0;
  // arms cut every road into stretches, each stretch gets its lanes both ways
  const cuts = ROADS.list.map(() => []);
  J.forEach((j, ji) => {
    for (const a of j.arms) cuts[a.ri].push({ s: a.s, dir: a.dir, ji, gate: j.kind === 'gate' });
  });
  const into = J.map(() => []),
    outof = J.map(() => []);
  ROADS.list.forEach((r, ri) => {
    if (!r.lanes) return;
    const c = cuts[ri].sort((a, b) => a.s - b.s),
      starts = c.filter(q => q.dir > 0),
      free = { s: 0, ji: -1 };
    if (!c.length || c[0].dir < 0) starts.unshift(free);
    for (const a of starts) {
      const b = c.find(q => q.dir < 0 && q.s > a.s + 4) || { s: r.L, ji: -1 };
      if (b.s - a.s < 6) continue;
      for (let i = 0; i < r.lanes.length; i++)
        for (const dir of [1, -1]) {
          const p = laneBuild(ri, dir, i, a.s, b.s),
            f = dir > 0 ? a : b,
            t = dir > 0 ? b : a;
          p.from = f.ji;
          p.to = t.ji;
          p.gate = t.ji < 0 || !!t.gate;
          p.arm = ri * 1e5 + Math.round(t.s);
          p.armFrom = ri * 1e5 + Math.round(f.s);
          if (f.ji >= 0) outof[f.ji].push(p);
          if (t.ji >= 0) into[t.ji].push(p);
        }
    }
  });
  // signed angle from the way out of lane a to the way into lane b. right is positive
  const bend = (a, b) => {
    const p = pathEndDir(a, true),
      q = pathEndDir(b, false);
    return Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]);
  };
  const turnOf = ang => (ang > 0.6 ? 1 : ang < -0.6 ? -1 : 0);
  J.forEach((j, ji) => {
    if (j.kind === 'gate') return;
    if (j.kind === 'end') {
      T.groups[ji] = into[ji].map(a => turnBuild(a, outof[ji][0], ji));
      return;
    }
    const g = [];
    for (const a of into[ji]) {
      let any = null;
      for (const b of outof[ji]) {
        if (b.armFrom === a.arm) continue; // no turning back
        const turn = turnOf(bend(a, b));
        if (turn === 0 && a.kind === RK.HIGHWAY && b.kind === RK.HIGHWAY && a.idx !== b.idx) continue; // stays in lane at speed
        any = any || { b, turn };
        const lastA = a.nLanes - 1,
          lastB = b.nLanes - 1;
        if (
          turn > 0 ? a.idx !== lastA || b.idx !== lastB : turn < 0 ? a.idx !== 0 || b.idx !== 0 : lastA > lastB && a.idx !== b.idx && b.idx !== lastB
        )
          continue; // straight on may change lane
        g.push(curveBuild(a, b, ji, turn));
      }
      // corner with a single way out: every lane takes it
      if (!a.next.length && any)
        g.push(
          curveBuild(
            a,
            outof[ji].find(b => b.armFrom === any.b.armFrom && b.idx === Math.min(a.idx, b.nLanes - 1)),
            ji,
            any.turn,
          ),
        );
    }
    // lane nobody turns into yet: feed it from the straightest way in
    for (const b of outof[ji])
      if (!g.some(p => p.b === b.id)) {
        const from = into[ji]
          .filter(a => a.arm !== b.armFrom && a.idx === Math.min(b.idx, a.nLanes - 1))
          .sort((p, q) => Math.abs(bend(p, b)) - Math.abs(bend(q, b)))[0];
        if (from) g.push(curveBuild(from, b, ji, turnOf(bend(from, b))));
      }
    for (const p of g) for (const q of g) if (p !== q && curvesClash(p, q)) p.clash.push(q.id);
    T.groups[ji] = g;
  });
  for (const p of T.lanes) if (!p.next.length) p.gate = true;
  T.busy = new Int16Array(T.paths.length);
}

// ---------- signals: 0 green, 1 amber, 2 red. same cycle as the lamp shader ----------
function signalState(j, ew, time) {
  if (!(j.sig >= 0)) return 0;
  let t = (time + j.sig) % 24;
  if (!ew) t = (t + 12) % 24;
  return t < 9 ? 0 : t < 11 ? 1 : 2;
}

// ---------- cars ----------
const _tp = new Float64Array(3);
const onRails = c => c.live && !c.hit && !c.race;
function pathAt(p, s, out) {
  const S = p.S;
  let lo = 0,
    hi = p.n - 1;
  s = s < 0 ? 0 : s > p.len ? p.len : s;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (S[m] <= s) lo = m;
    else hi = m;
  }
  const f = (s - S[lo]) / Math.max(1e-6, S[hi] - S[lo]);
  out[0] = p.X[lo] + (p.X[hi] - p.X[lo]) * f;
  out[1] = p.Y[lo] + (p.Y[hi] - p.Y[lo]) * f;
  out[2] = p.Z[lo] + (p.Z[hi] - p.Z[lo]) * f;
  return lo;
}
// blank car of the pool, slot k
const poolCar = k => ({
  k,
  live: false,
  type: 0,
  halfL: 2.2,
  halfW: 0.9,
  L: 2.6,
  path: 0,
  pick: -1,
  held: false,
  s: 0,
  v: 0,
  vjit: 0,
  acc: 0,
  spin: 0,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  steer: 0,
  fx: 0,
  fz: 0,
  rx: 0,
  rz: 0,
  px: 0,
  py: 0,
  pz: 0,
  pyaw: 0,
  ppitch: 0,
  hit: false,
  race: false, // driven by the race code
  shy: 0, // metres to the right to let racers through
  parked: null,
  dmg: new Float64Array(4),
  vx: 0,
  vz: 0,
  w: 0,
  idle: 0,
  hidden: 0,
  stuck: 0,
  m: m4(),
});
function trafficInit() {
  const T = TRAFFIC;
  let q = 0;
  T.rng = () => hash2(q++, 70219);
  laneGraphBuild();
  for (let k = 0; k < TF_MAX; k++) T.cars.push(poolCar(k));
  TCARS.pool(TF_MAX);
  T.ready = T.lanes.length > 0;
  if (ROADS.city && ROADS.city.parking) TCARS.bakeParked(ROADS.city.parking);
}
// straight on is likeliest, then right, then left
function carPick(c) {
  const T = TRAFFIC,
    p = T.paths[c.path];
  if (!p.lane || !p.next.length) {
    c.pick = -1;
    return;
  }
  let sum = 0;
  const w = q => {
    const n = T.paths[q],
      t = n.turn;
    return t > 0 ? 2 : t < 0 ? 1.6 : T.paths[n.b].idx === p.idx ? 5 : 1.2;
  };
  for (const q of p.next) sum += w(q);
  let u = T.rng() * sum;
  c.pick = p.next[p.next.length - 1];
  for (const q of p.next) {
    u -= w(q);
    if (u <= 0) {
      c.pick = q;
      break;
    }
  }
}
function carRelease(c) {
  const T = TRAFFIC;
  if (c.held && !c.race) {
    T.busy[T.paths[c.path].lane ? c.pick : c.path]--;
    c.held = false;
  }
}
function carHide(c) {
  carRelease(c);
  c.live = false;
  c.hit = false;
  TCARS.show(c.k, false);
  if (c.parked) TCARS.parkedShow(c.parked, true);
  c.parked = null;
}
// gives a pooled car its body, paint and a clean state
function carDress(c, type, rgb, taxi) {
  const ty = TCARS.types[type];
  c.live = true;
  c.hit = c.held = false;
  c.type = type;
  c.halfL = ty.halfL;
  c.halfW = ty.halfW;
  c.L = ty.L;
  c.acc = c.steer = c.pitch = c.shy = 0;
  c.idle = c.hidden = c.stuck = 0;
  c.vjit = TRAFFIC.rng();
  c.dmg.fill(0);
  TCARS.set(c.k, type, rgb[0], rgb[1], rgb[2], taxi);
  TCARS.show(c.k, true);
}
// parked car about to be touched: the baked one goes, a loose one stands in its place
function parkedWake(p, by) {
  const T = TRAFFIC,
    V = VEH;
  if (!T.on || !T.ready || p.gone) return;
  const ty = TCARS.types[p.type],
    b = _box;
  b.x = p.x;
  b.z = p.z;
  b.yaw = p.yaw;
  b.halfL = ty.halfL + 0.2;
  b.halfW = ty.halfW + 0.2;
  if (!boxOverlap(by || playerBox(), b)) return;
  let c = null,
    far = -1;
  for (const o of T.cars) {
    const d = o.live ? Math.hypot(o.x - V.x, o.z - V.z) : 1e9;
    if (d > far && o !== by && !o.race) {
      far = d;
      c = o;
    }
  }
  if (c.live) carHide(c);
  carDress(c, p.type, p.rgb, false);
  c.hit = true;
  c.parked = p;
  c.x = p.x;
  c.y = p.y;
  c.z = p.z;
  c.yaw = p.yaw;
  c.pitch = p.pitch || 0;
  c.v = c.vx = c.vz = c.w = 0;
  carKeep(c);
  TCARS.parkedShow(p, false);
}
function carsClear() {
  for (const c of TRAFFIC.cars) if (c.live && !c.race) carHide(c);
}
// empties the road around a point
function carsAway(x, z, r) {
  for (const c of TRAFFIC.cars) if (c.live && !c.race && Math.hypot(c.x - x, c.z - z) < r) carHide(c);
}
// body type by weight, sports cars are the rare ones
function carType() {
  const Y = TCARS.types;
  let sum = 0;
  for (const t of Y) sum += t.weight || 1;
  let u = TRAFFIC.rng() * sum;
  for (let i = 0; i < Y.length; i++) {
    u -= Y[i].weight || 1;
    if (u <= 0) return i;
  }
  return 0;
}
function carColour(type, taxi) {
  if (taxi) return TF_TAXI;
  const u = TRAFFIC.rng(), t = TCARS.types[type], pal = t.paints || CAR_PAINTS;
  return t.sport ? pal[Math.floor(u * pal.length)].rgb : TF_PAINTS[Math.floor(u * TF_PAINTS.length)];
}
// lanes around the player and how many cars they can take
function lanesNear() {
  const T = TRAFFIC,
    V = VEH;
  let sum = 0;
  T.near.length = T.nearSum.length = 0;
  for (const p of T.lanes) {
    if (p.len < 14) continue;
    const m = p.n >> 1,
      reach = TF_FAR + p.len / 2,
      dx = p.X[m] - V.x,
      dz = p.Z[m] - V.z;
    if (dx * dx + dz * dz > reach * reach) continue;
    sum += p.len / TF_SPACE[p.kind];
    T.near.push(p);
    T.nearSum.push(sum);
  }
  T.room = Math.ceil(sum);
}
function laneAny() {
  const T = TRAFFIC,
    S = T.nearSum,
    u = T.rng() * S[S.length - 1];
  let lo = 0,
    hi = S.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (S[m] < u) lo = m + 1;
    else hi = m;
  }
  return T.near[lo];
}
// want = body type to bring in, or -1 for any
function carSpawn(c, want) {
  const T = TRAFFIC,
    V = VEH,
    cam = R.cam;
  if (!T.near.length) return false;
  for (let t = 0; t < 10; t++) {
    const p = laneAny();
    const s = 6 + T.rng() * (p.len - 12);
    pathAt(p, s, _tp);
    const dx = _tp[0] - V.x,
      dz = _tp[2] - V.z,
      d = Math.hypot(dx, dz);
    if (d < TF_NEAR || d > TF_FAR) continue;
    const cx = _tp[0] - cam.pos[0],
      cz = _tp[2] - cam.pos[2];
    if (d < 170 && cx * cam.fwd[0] + cz * cam.fwd[2] > 0) continue; // never pops up in view
    let free = true;
    for (const o of T.cars)
      if (o.live && Math.hypot(o.x - _tp[0], o.z - _tp[2]) < 14) {
        free = false;
        break;
      }
    if (!free) continue;
    const taxi = want < 0 && p.kind !== RK.SUBURB && T.rng() < 0.14,
      type = want >= 0 ? want : taxi ? 1 : carType(),
      rgb = carColour(type, taxi);
    const dir = pathEndDir(p, false),
      i = pathAt(p, s, _tp),
      hx = p.X[i + 1] - p.X[i],
      hz = p.Z[i + 1] - p.Z[i],
      l = Math.hypot(hx, hz) || 1;
    dir[0] = hx / l;
    dir[1] = hz / l;
    carDress(c, type, rgb, taxi);
    c.path = p.id;
    c.s = s;
    c.v = p.kind === RK.HIGHWAY ? hwySpeed(p, c, p.V[i]) : p.V[i] * 0.8;
    c.fx = _tp[0];
    c.fz = _tp[2];
    c.rx = c.fx - dir[0] * c.L;
    c.rz = c.fz - dir[1] * c.L;
    carPick(c);
    carPose(c);
    carKeep(c);
    return true;
  }
  return false;
}
const hwySpeed = (p, c, base) =>
  p.kind === RK.HIGHWAY ? base * (p.idx === 0 ? 0.95 + 0.15 * c.vjit : 0.86 + 0.16 * c.vjit) : base;
// arc length of the closest point on a path, _near[0] = distance to it
const _near = new Float64Array(1);
function pathNearest(p, x, z) {
  let best = 1e18,
    at = 0;
  for (let i = 0; i < p.n - 1; i++) {
    const ex = p.X[i + 1] - p.X[i],
      ez = p.Z[i + 1] - p.Z[i],
      f = sat(((x - p.X[i]) * ex + (z - p.Z[i]) * ez) / Math.max(1e-6, ex * ex + ez * ez)),
      d = (x - p.X[i] - ex * f) ** 2 + (z - p.Z[i] - ez * f) ** 2;
    if (d < best) {
      best = d;
      at = lerp(p.S[i], p.S[i + 1], f);
    }
  }
  _near[0] = Math.sqrt(best);
  return at;
}
// a moving car takes up its place on a lane, front axle at s
function carBoard(c, p, s) {
  c.hit = c.held = false;
  c.path = p.id;
  c.s = s;
  c.rx = c.x - (Math.cos(c.yaw) * c.L) / 2;
  c.rz = c.z - (Math.sin(c.yaw) * c.L) / 2;
  carPick(c);
}
// front axle rides the path, rear axle is dragged behind it
function carPose(c) {
  const p = TRAFFIC.paths[c.path];
  pathAt(p, c.s, _tp);
  c.fx = _tp[0];
  c.fz = _tp[2];
  const dx = c.fx - c.rx,
    dz = c.fz - c.rz,
    l = Math.hypot(dx, dz) || 1,
    hx = dx / l,
    hz = dz / l;
  c.rx = c.fx - hx * c.L;
  c.rz = c.fz - hz * c.L;
  const y = Math.atan2(hz, hx),
    i = Math.min(p.n - 2, pathAt(p, c.s + 1.5, _tp));
  let st = Math.atan2(p.Z[i + 1] - p.Z[i], p.X[i + 1] - p.X[i]) - y;
  while (st > PI) st -= TAU;
  while (st < -PI) st += TAU;
  c.steer += (clamp(st, -0.55, 0.55) - c.steer) * 0.25;
  c.yaw = y;
  c.x = (c.fx + c.rx) / 2 - hz * c.shy;
  c.z = (c.fz + c.rz) / 2 + hx * c.shy;
  const yf = _tp[1];
  c.pitch += (Math.atan2(yf - c.y, c.L * 0.5 + 1.5) - c.pitch) * 0.08;
  pathAt(p, Math.max(0, c.s - c.L / 2), _tp);
  c.y = _tp[1];
}
function carKeep(c) {
  c.px = c.x;
  c.py = c.y;
  c.pz = c.z;
  c.pyaw = c.yaw;
  c.ppitch = c.pitch;
}
// IDM: free acceleration minus the pull of the gap to whatever is ahead
function idm(v, v0, gap, dv) {
  const a = 2.1,
    b = 3.0,
    want = 2.4 + Math.max(0, v * 1.25 + (v * dv) / (2 * Math.sqrt(a * b))),
    r = v / Math.max(0.5, v0),
    q = want / Math.max(0.3, gap);
  return a * (1 - r * r * r * r - q * q);
}
const _ahead = new Float64Array(2);
// nearest car on the same path or on the ones it will take. out: gap, speed
function carAhead(c) {
  const T = TRAFFIC,
    cur = T.paths[c.path];
  let gap = 1e9,
    vel = 0;
  const curve = cur.lane ? c.pick : c.path,
    exit = curve >= 0 ? T.paths[curve].b : -1,
    toCurve = cur.lane ? cur.len - c.s : -c.s,
    toExit = curve >= 0 ? toCurve + T.paths[curve].len : 1e9;
  for (const o of T.cars) {
    if (o === c || !onRails(o)) continue;
    let d = 1e9;
    if (o.path === c.path) {
      if (o.s > c.s || (o.s === c.s && o.k > c.k)) d = o.s - c.s;
    } else if (o.path === curve) d = toCurve + o.s;
    else if (o.path === exit) d = toExit + o.s;
    else if (cur.lane && T.paths[o.path].a === c.path)
      d = toCurve + o.s; // same queue, other turn
    else if (!cur.lane && T.paths[o.path].a === cur.a && o.s > c.s && o.s < 9) d = o.s - c.s;
    if (d < 1e8) {
      const g = d - o.L - (o.halfL - o.L / 2) - (c.halfL - c.L / 2);
      if (g < gap) {
        gap = g;
        vel = o.v;
      }
    }
  }
  _ahead[0] = gap;
  _ahead[1] = vel;
}
// player or a crashed car standing on the way: walk the path ahead and test the distance
function carBlocked(c) {
  const T = TRAFFIC,
    V = VEH;
  let near = Math.hypot(V.x - c.x, V.z - c.z) < TF_LOOK + 6;
  for (const o of T.cars) if (o.live && (o.hit || o.race) && Math.hypot(o.x - c.x, o.z - c.z) < TF_LOOK) near = true;
  if (!near) return;
  let pid = c.path,
    s = c.s,
    d = 0;
  const cy = Math.cos(V.yaw),
    sy = Math.sin(V.yaw),
    reach = Math.min(TF_LOOK, 9 + c.v * 2.6);
  while (d < reach) {
    const p = T.paths[pid];
    pathAt(p, s, _tp);
    const x = _tp[0],
      z = _tp[2],
      dx = x - V.x,
      dz = z - V.z,
      lx = dx * cy + dz * sy,
      lz = -dx * sy + dz * cy;
    let block = lx > -VP.rear - 0.9 && lx < VP.front + 0.9 && Math.abs(lz) < VP.halfW + c.halfW + 0.25,
      vel = block ? Math.max(0, V.vx * Math.cos(c.yaw - V.yaw) + V.vy * Math.sin(c.yaw - V.yaw)) : 0;
    for (const o of T.cars)
      if (!block && o.live && (o.hit || o.race) && Math.hypot(o.x - x, o.z - z) < o.halfW + c.halfW + 0.9) {
        block = true;
        vel = o.race ? Math.max(0, o.v * Math.cos(o.yaw - c.yaw)) : 0;
      }
    if (block) {
      const g = d - (c.halfL - c.L / 2) - 0.6;
      if (g < _ahead[0]) {
        _ahead[0] = g;
        _ahead[1] = vel;
      }
      return;
    }
    s += 1.5;
    d += 1.5;
    if (s > p.len) {
      s -= p.len;
      pid = p.lane ? c.pick : p.b;
      if (pid < 0) return;
    }
  }
}
// may this car enter its junction curve now. holds the curve once it says yes
function carMayEnter(c, dist) {
  const T = TRAFFIC,
    q = T.paths[c.pick],
    j = ROADS.junctions[q.j],
    sig = signalState(j, q.ew, RT[0]);
  if (raceHolds(q.j, T.paths[c.path].ri) && dist > (c.v * c.v) / 9) {
    carRelease(c);
    return false;
  }
  if (c.held) {
    if (sig === 0 || dist < (c.v * c.v) / 7 + 0.4) return true;
    carRelease(c);
    return false;
  } // queue ahead was too slow, wait for the next green
  if (sig === 2 || (sig === 1 && dist > (c.v * c.v) / 5)) return false;
  for (const k of q.clash) if (T.busy[k] > 0) return false;
  // left turn gives way to oncoming cars close to the line
  if (q.turn < 0)
    for (const o of T.cars) {
      if (o === c || !onRails(o) || !T.paths[o.path].lane || o.pick < 0) continue;
      const op = T.paths[o.pick];
      if (
        op.j === q.j &&
        op.turn >= 0 &&
        q.clash.includes(o.pick) &&
        T.paths[o.path].len - o.s < 6 + o.v * 2.6 &&
        o.v > 1.5 &&
        signalState(j, op.ew, RT[0]) < 2
      )
        return false;
    }
  // keep the box clear when the exit is full
  for (const o of T.cars) if (o !== c && onRails(o) && o.path === q.b && o.s - o.L < 5.5 && o.v < 2.5) return false;
  T.busy[c.pick]++;
  c.held = true;
  return true;
}
function carDrive(c) {
  const T = TRAFFIC;
  let p = T.paths[c.path];
  const i = pathAt(p, c.s, _tp);
  const shy = p.lane && racerComing(c) ? TF_SHY[p.kind] : 0;
  c.shy += clamp(shy - c.shy, -1.2 * TF_DT, 1.8 * TF_DT);
  let v0 = Math.max(2.5, hwySpeed(p, c, p.V[i]) * (shy ? 0.7 : 1));
  carAhead(c);
  carBlocked(c);
  let acc = idm(c.v, v0, _ahead[0], c.v - _ahead[1]);
  if (p.lane && c.pick >= 0) {
    const left = p.len - c.s,
      q = T.paths[c.pick],
      vq = q.V[0],
      stop = 3.4 + (c.v * c.v) / 4.4;
    if (left < Math.max(12, stop + 4)) {
      const nose = c.halfL - c.L / 2;
      if (!carMayEnter(c, left))
        acc = Math.min(acc, idm(c.v, v0, left - nose + 1.6, c.v)); // stop at the line
      else if (c.v > vq) acc = Math.min(acc, (vq * vq - c.v * c.v) / (2 * Math.max(1, left)));
    }
  }
  acc = clamp(acc, -8, 2.4);
  c.acc += (acc - c.acc) * 0.35;
  c.v = Math.max(0, c.v + acc * TF_DT);
  if (c.v < 0.05 && acc < 0) c.v = 0;
  c.s += c.v * TF_DT;
  c.spin += (c.v * TF_DT) / TCARS.types[c.type].R;
  c.stuck = c.v < 0.2 ? c.stuck + TF_DT : 0;
  if (c.s < p.len) {
    carPose(c);
    return;
  }
  c.s -= p.len;
  if (p.lane) {
    if (c.pick < 0) {
      carHide(c);
      return;
    }
    if (!c.held) {
      T.busy[c.pick]++;
      c.held = true;
    }
    c.path = c.pick;
    c.pick = -1;
  } else {
    T.busy[c.path]--;
    c.held = false;
    c.path = p.b;
    carPick(c);
  }
  carPose(c);
}
// a car that was hit slides on friction, then waits where it stopped
function carSlide(c) {
  const v = Math.hypot(c.vx, c.vz),
    drop = 6.5 * TF_DT,
    k = v > drop ? (v - drop) / v : 0;
  c.vx *= k;
  c.vz *= k;
  c.w *= 0.965;
  c.x += c.vx * TF_DT;
  c.z += c.vz * TF_DT;
  c.yaw += c.w * TF_DT;
  _gq[0] = c.x;
  _gq[1] = c.z;
  if (roadSampleQ(c.x, c.z, _rq) && _rq[0] <= _rq[2]) c.y += (_rq[1] - c.y) * 0.3;
  c.idle += TF_DT;
  c.v = 0;
}
// seconds a car has been behind the camera
function carUnseen(c) {
  const cam = R.cam,
    seen = (c.x - cam.pos[0]) * cam.fwd[0] + (c.z - cam.pos[2]) * cam.fwd[2] > 0;
  return (c.hidden = seen ? 0 : c.hidden + TF_DT);
}
function carGone(c) {
  const V = VEH,
    d = Math.hypot(c.x - V.x, c.z - V.z);
  if (d > TF_DROP) return true;
  carUnseen(c);
  if (c.hit) return c.idle > 4 && (c.hidden > 2.5 || d > 160);
  return (
    (TRAFFIC.paths[c.path].gate && TRAFFIC.paths[c.path].lane && TRAFFIC.paths[c.path].len - c.s < 30 && c.hidden > 0.5) ||
    (c.stuck > 45 && c.hidden > 2)
  );
}
// box against box, smallest overlap wins. player and car both take the hit
const _me = { x: 0, z: 0, yaw: 0, halfL: 0, halfW: 0 },
  _box = { x: 0, z: 0, yaw: 0, halfL: 0, halfW: 0 },
  OV = new Float64Array(3);
// box a against box b. true on contact, OV = depth and the normal pointing at a
function boxOverlap(a, b) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  return dx * dx + dz * dz < 49 && boxTouch(a, b);
}
function boxTouch(a, b) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    ca = Math.cos(a.yaw),
    sa = Math.sin(a.yaw),
    cb = Math.cos(b.yaw),
    sb = Math.sin(b.yaw);
  let pen = 1e9;
  for (let k = 0; k < 4; k++) {
    const ax = k === 0 ? ca : k === 1 ? -sa : k === 2 ? cb : -sb,
      az = k === 0 ? sa : k === 1 ? ca : k === 2 ? sb : cb;
    const ra = a.halfL * Math.abs(ax * ca + az * sa) + a.halfW * Math.abs(-ax * sa + az * ca),
      rb = b.halfL * Math.abs(ax * cb + az * sb) + b.halfW * Math.abs(-ax * sb + az * cb),
      d = dx * ax + dz * az,
      o = ra + rb - Math.abs(d);
    if (o <= 0) return false;
    if (o < pen) {
      pen = o;
      const g = d > 0 ? -1 : 1;
      OV[1] = ax * g;
      OV[2] = az * g;
    }
  }
  OV[0] = pen;
  return true;
}
// the player as a box around the middle of the body
function playerBox() {
  const V = VEH,
    P = VP,
    m = (P.front - P.rear) / 2;
  _me.x = V.x + Math.cos(V.yaw) * m;
  _me.z = V.z + Math.sin(V.yaw) * m;
  _me.yaw = V.yaw;
  _me.halfL = (P.front + P.rear) / 2;
  _me.halfW = P.halfW;
  return _me;
}
// takes a car out of the traffic flow, from now on it only slides
function carKnock(c) {
  if (c.hit || c.race) return;
  c.vx = Math.cos(c.yaw) * c.v;
  c.vz = Math.sin(c.yaw) * c.v;
  carRelease(c);
  c.hit = true;
}
// sliding car a runs into car b: equal weights share the push
function carShove(a, b) {
  if (!boxOverlap(a, b)) return;
  const pen = OV[0],
    nx = OV[1],
    nz = OV[2];
  carKnock(b);
  const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  a.x += nx * pen * 0.5;
  a.z += nz * pen * 0.5;
  b.x -= nx * pen * 0.5;
  b.z -= nz * pen * 0.5;
  if (rel >= 0) return;
  const push = -rel * 0.56,
    side = nx * Math.sin(b.yaw) - nz * Math.cos(b.yaw);
  a.vx += nx * push;
  a.vz += nz * push;
  b.vx -= nx * push;
  b.vz -= nz * push;
  b.w = clamp(b.w + side * push * 0.25, -2.5, 2.5);
  b.idle = 0;
  const hurt = (c, sx, sz) => {
    const ch = Math.cos(c.yaw),
      sh = Math.sin(c.yaw);
    damageAdd(c.dmg, (sx * ch + sz * sh) * c.halfL, (-sx * sh + sz * ch) * c.halfW, c.halfL, c.halfL, c.halfW, push);
    TCARS.damage(c.k, c.dmg);
  };
  hurt(a, -nx, -nz);
  hurt(b, nx, nz);
}
// what a sliding car meets: other cars, parked ones, then walls, poles and trees that stop it
function carCrash(c) {
  if (c.vx * c.vx + c.vz * c.vz < 0.09) return;
  solidsNear(c.x, c.z, carMeets, c);
  for (const o of TRAFFIC.cars) if (o !== c && o.live) carShove(c, o);
  const ch = Math.cos(c.yaw) * c.halfL,
    sh = Math.sin(c.yaw) * c.halfL;
  if (inBuilding(c.x + ch, c.z + sh) || inBuilding(c.x - ch, c.z - sh) || wallBetween(c.px, c.pz, c.x, c.z, c.y, 0.9)) carStop(c);
}
function carMeets(i, c) {
  const S = SOLID;
  if (S.kind[i] === SOLID_PARKED) parkedWake(S.ref[i], c);
  else if (S.kind[i] === SOLID_FIRM) {
    _box.x = S.x[i];
    _box.z = S.z[i];
    _box.yaw = 0;
    _box.halfL = _box.halfW = S.r[i];
    if (boxOverlap(c, _box)) carStop(c);
  }
}
function carStop(c) {
  c.x = c.px;
  c.z = c.pz;
  c.vx *= -0.15;
  c.vz *= -0.15;
  c.w *= 0.4;
}
function carTouch(c) {
  if (!boxOverlap(playerBox(), c)) return;
  const V = VEH,
    P = VP,
    pen = OV[0],
    nx = OV[1],
    nz = OV[2],
    cy = Math.cos(V.yaw),
    sy = Math.sin(V.yaw),
    ca = Math.cos(c.yaw),
    sa = Math.sin(c.yaw);
  const loose = c.hit || c.race;
  if (!loose) {
    c.vx = ca * c.v;
    c.vz = sa * c.v;
  }
  // contact point: middle of the facing sides
  const wx = V.vx * cy - V.vy * sy,
    wz = V.vx * sy + V.vy * cy,
    rel = (wx - c.vx) * nx + (wz - c.vz) * nz;
  const px = c.x + nx * c.halfW - V.x,
    pz = c.z + nz * c.halfW - V.z,
    lx = clamp(px * cy + pz * sy, -P.rear, P.front),
    lz = clamp(-px * sy + pz * cy, -P.halfW, P.halfW);
  V.x += nx * pen * 0.7;
  V.z += nz * pen * 0.7;
  c.x -= nx * pen * 0.3;
  c.z -= nz * pen * 0.3;
  if (rel >= 0) return;
  const mc = 1450,
    imp = (-rel * 1.15) / (1 / P.m + 1 / mc),
    jx = nx * imp,
    jz = nz * imp,
    bx = wx + jx / P.m,
    bz = wz + jz / P.m;
  V.vx = bx * cy + bz * sy;
  V.vy = -bx * sy + bz * cy;
  V.r = clamp(V.r + (((cy * lx - sy * lz) * jz - (sy * lx + cy * lz) * jx) / P.Izz) * 0.6, -3, 3);
  if (rel < -1) V.hits++;
  // both cars bend, the lighter push goes to whoever is heavier
  const share = (2 * mc) / (P.m + mc),
    ux = V.x + cy * lx - sy * lz - c.x,
    uz = V.z + sy * lx + cy * lz - c.z;
  vehicleDamage(lx, lz, -rel * 0.5 * share);
  damageAdd(c.dmg, ux * ca + uz * sa, -ux * sa + uz * ca, c.halfL, c.halfL, c.halfW, -rel * 0.5 * (2 - share));
  TCARS.damage(c.k, c.dmg);
  c.vx -= jx / mc;
  c.vz -= jz / mc;
  c.w = clamp(c.w + ((px + V.x - c.x) * -jz - (pz + V.z - c.z) * -jx) / (mc * 1.9), -2.5, 2.5);
  if (!c.race && (rel < -1.2 || c.hit)) {
    if (!loose) carRelease(c);
    c.hit = true;
    c.idle = 0;
  }
}
function trafficStep() {
  const T = TRAFFIC;
  if (!T.ready || !T.on) return;
  if (T.tick++ % 45 === 0) lanesNear();
  const want = Math.min(TF_MODES[T.mode] * (raceOn() ? TF_RACE : 1), T.room * (T.mode > 1 ? 1.6 : 1));
  let n = 0;
  for (const c of T.cars) {
    if (!c.live) continue;
    carKeep(c);
    if (c.race) {
      rivalStep(c);
      if (c.live) carTouch(c);
      continue;
    }
    if (c.hit) {
      carSlide(c);
      carCrash(c);
    } else carDrive(c);
    if (!c.live) continue;
    if (carGone(c)) {
      carHide(c);
      continue;
    }
    carTouch(c);
    n++;
  }
  if (n < want && T.tick % 4 === 0)
    for (const c of T.cars)
      if (!c.live) {
        carSpawn(c, -1);
        break;
      }
  if (T.tick % 30 === 0 && T.mode && !raceOn()) racersKeep();
}
// a few sports cars stay in reach of the player, a far commuter makes room when needed
function racersKeep() {
  const T = TRAFFIC,
    V = VEH;
  let n = 0,
    out = null,
    far = 0;
  for (const c of T.cars) {
    const d = c.live ? Math.hypot(c.x - V.x, c.z - V.z) : 1e6;
    if (isRacer(c)) n += d < TF_FAR ? 1 : 0;
    else if (d > far && (!c.live || (onRails(c) && !c.held && c.hidden > 0.5 && d > 150))) {
      far = d;
      out = c;
    }
  }
  if (n >= TF_RACERS || !out) return;
  if (out.live) carHide(out);
  carSpawn(out, RC_FIRST + Math.floor(T.rng() * (TCARS.types.length - RC_FIRST)));
}
// poses for this frame, blended between the last two steps
function trafficDraw(al) {
  const T = TRAFFIC;
  if (!T.ready || !T.on) return;
  for (const c of T.cars) {
    if (!c.live) continue;
    let dy = c.yaw - c.pyaw;
    if (dy > PI) dy -= TAU;
    else if (dy < -PI) dy += TAU;
    const yaw = c.pyaw + dy * al,
      pt = c.ppitch + (c.pitch - c.ppitch) * al,
      cs = Math.cos(yaw),
      sn = Math.sin(yaw),
      cp = Math.cos(pt),
      sp = Math.sin(pt),
      M = c.m;
    M[0] = cs * cp;
    M[1] = sp;
    M[2] = sn * cp;
    M[4] = -cs * sp;
    M[5] = cp;
    M[6] = -sn * sp;
    M[8] = -sn;
    M[9] = 0;
    M[10] = cs;
    M[12] = c.px + (c.x - c.px) * al;
    M[13] = c.py + (c.y - c.py) * al;
    M[14] = c.pz + (c.z - c.pz) * al;
    M[15] = 1;
    TCARS.place(c.k, M, c.spin, c.steer);
    const flash = raceFlash(c);
    TCARS.lights(c.k, flash || (c.hit ? !c.parked : c.acc < -0.9 || c.v < 0.3) ? 1 : 0, flash ? 5 : 1);
  }
}
// loudest passing car at the listener, 0..1
function trafficNear(x, z) {
  if (!TRAFFIC.on) return 0;
  let m = 0;
  for (const c of TRAFFIC.cars)
    if (c.live && !c.hit) {
      const dx = c.x - x,
        dz = c.z - z,
        a = c.v / 14 / (1 + (dx * dx + dz * dz) / 40);
      if (a > m) m = a;
    }
  return Math.min(1, m);
}
function trafficOn(on) {
  const T = TRAFFIC;
  if (T.on && !on) {
    rivalStop();
    carsClear();
  }
  T.on = on;
}
function trafficMode(m) {
  const T = TRAFFIC;
  T.mode = m % TF_MODES.length;
  carsClear();
  return TF_NAMES[T.mode];
}
if (WORLD.active)
  queueMicrotask(() =>
    BUILD.push(async () => {
      if (ROADS.junctions && typeof TCARS !== 'undefined') trafficInit();
    }),
  );
