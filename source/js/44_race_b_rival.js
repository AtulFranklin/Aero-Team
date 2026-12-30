// The other race car. It keeps its slot in the traffic pool but drives itself: engine, gears, grip and brakes from
// CAR_SPECS, a speed plan for the racing line, and a side step around whatever is in the way.
const RV_GRIP = [0.65, 0.74, 0.69, 0.72, 0.74, 0.74, 0.72, 0.68, 0.66, 0.73], // share of the tyre grip each driver dares to use
  RV_BRAKE = 0.82, // braking against cornering grip
  RV_TURN = 1.15, // grip kept back for corrections
  RV_POWER = 0.98, // engine force left after wheelspin and shifts
  RV_COOL = 13, // m/s once the race is over
  RV_LOOK = 14, // samples of the look ahead
  RV_LOOK_DT = 0.22,
  RV_YOU = 0.93, // slowest pace the rival expects from the player
  RV_CARS = 14, // closest cars worth a thought
  RV_SEE = 170, // metres, more once it is fast
  RV_LIFT = 0.9, // price of braking against a side step
  RV_GAP = 0.5, // side room kept to other cars
  RV_WAIT = 0.6, // seconds behind an obstacle before backing out
  RV_BACK = 1.7, // seconds in reverse
  RV_AGAIN = 1.6, // seconds to get rolling before the next try
  RV_NOSE = 3, // seconds of squeezing past afterwards
  RV_CREEP = 5, // m/s while doing so
  RV_EASE = 3, // how quickly a side step settles, 1/s
  RV_SWAY = 9, // side acceleration spent on it
  RV_SLIDE = 0.4, // side step per metre driven
  RV_JAM = 10, // seconds without progress before it goes back on the road
  RV_MOVED = 8; // metres that count as progress
const RV_SIDES = [0, 1.4, -1.4, 2.8, -2.8, 4.2, -4.2, 5.8, -5.8, 7.6, -7.6, 9.6, -9.6];
const RV = {
  car: null, // pool car, null when nobody races
  spec: null,
  grip: 0.86,
  route: null,
  V: null, // speed limit per route sample
  s: 0, // distance along the route and side offset
  d: 0,
  u: 0, // forward speed
  side: 0, // offset from the racing line now, its rate and the wanted one
  sideV: 0,
  plan: 0,
  hold: 0, // speed allowed by the traffic ahead
  pace: 1, // catch-up, both ways
  gear: 1,
  rpm: 900,
  thr: 0,
  boost: 0,
  shift: 0,
  go: false, // false = held on the brakes
  cool: false, // race over, slow down and join the traffic
  wait: 0,
  nose: 0,
  back: 0,
  far: 0, // last progress along the route and seconds since then
  jam: 0,
  tick: 0,
};
const _spot = new Float64Array(2),
  _way = new Float32Array(2 * RV_LOOK * 8), // look ahead: x, z, heading, line offset, left room, right room, metres from here
  _ob = new Float32Array(2 * RV_CARS * RV_LOOK * 4), // other cars in that frame: along, side, half length, half width
  _obv = new Float32Array(RV_CARS); // their speed along the route

// ---------- setup ----------
function rivalStart(car, idx, route, side) {
  const V = RV;
  V.car = car;
  V.spec = CAR_SPECS[idx];
  V.grip = RV_GRIP[idx];
  V.route = route;
  V.V = rivalSpeeds(route, V.spec, V.grip);
  V.tick = 0;
  V.pace = 1;
  V.go = V.cool = false;
  car.race = true;
  car.hit = false;
  car.path = 0;
  car.pick = -1;
  rivalPut(V, car, RT_GRID, side);
}
// standing still on the route, side = metres right of its centre
function rivalPut(V, car, s, side) {
  const R = V.route,
    tx = routeVal(R, R.TX, s),
    tz = routeVal(R, R.TZ, s);
  V.s = V.far = s;
  V.d = side;
  V.side = V.plan = side - routeVal(R, R.O, s);
  V.u = V.sideV = V.thr = V.boost = V.shift = V.back = V.wait = V.nose = V.jam = 0;
  V.gear = 1;
  V.rpm = V.spec.idle;
  V.hold = 1e9;
  car.x = routeVal(R, R.X, s) - tz * side;
  car.z = routeVal(R, R.Z, s) + tx * side;
  car.y = routeVal(R, R.Y, s);
  car.yaw = Math.atan2(tz, tx);
  car.v = car.vx = car.vz = car.w = car.acc = car.steer = car.pitch = 0;
  carKeep(car);
}
function rivalStop() {
  if (RV.car) RV.car.race = false;
  RV.car = RV.route = null;
}
// traction off the line: all wheels, or the share of weight on the rear ones
const pullShare = P => (P.rwd ? (1.03 * P.a) / P.L : 0.92);
// cornering grip in m/s2 at a speed, wings included
const gripAt = (P, share, v) => share * P.mu * (9.81 + (0.6 * P.clA * v * v) / P.m);
// fastest speed per sample: corner grip first, then the brakes backwards
function rivalSpeeds(R, P, share) {
  const { n, K } = R,
    v = new Float32Array(n),
    aero = (share * P.mu * 0.6 * P.clA) / P.m;
  for (let i = 0; i < n; i++) {
    const k = Math.max(Math.abs(K[Math.max(0, i - 1)]), Math.abs(K[i]), Math.abs(K[Math.min(n - 1, i + 1)]));
    v[i] = Math.min(95, Math.sqrt((share * P.mu * 9.81) / Math.max(1e-3, k - aero)));
  }
  for (let i = n - 2; i >= 0; i--) {
    const u = v[i + 1],
      g = gripAt(P, share, u),
      left = Math.sqrt(Math.max(0.05, 1 - ((u * u * K[i]) / g) ** 2)); // grip the bend leaves for the brakes
    v[i] = Math.min(v[i], Math.sqrt(u * u + 2 * RV_BRAKE * g * left * RT_STEP));
  }
  return v;
}

// ---------- engine ----------
// drive force in newton at the wheels, revs and gear move along
function rivalEngine(V, P, dt) {
  const w = V.u / P.R,
    toRpm = g => Math.abs(w * P.gears[g - 1] * P.final) * 9.5493;
  if (toRpm(V.gear) > P.shiftUp && V.gear < P.gears.length) {
    V.gear++;
    V.shift = 0.09;
  } else if (V.gear > 1 && toRpm(V.gear - 1) < P.shiftDn) V.gear--;
  V.shift = Math.max(0, V.shift - dt);
  const rpm = toRpm(V.gear),
    slip = P.idle + V.thr * P.launch * Math.max(0, 1 - V.u / 14),
    rpmE = Math.min(P.redline, Math.max(P.idle, rpm, slip));
  V.rpm += (rpmE - V.rpm) * Math.min(1, dt * 14);
  let tq = torqueAt(P.tq, rpmE / 1000);
  if (P.turbo > 0) {
    const want = V.thr * sat((rpmE - 1500) / 1900);
    V.boost += (want - V.boost) * dt * (want > V.boost ? 3.2 : 5);
    tq *= 1 - P.turbo * (1 - V.boost);
  }
  return (V.thr * Math.max(0, tq) * P.gears[V.gear - 1] * P.final * VP_BASE.eff * RV_POWER) / P.R;
}

// ---------- traffic ahead ----------
// where a car will be in t seconds, on its own path or straight on. out = x, z, heading
const _fut = new Float64Array(3);
function carFuture(c, t) {
  if (c === _you && c.s >= 0) {
    playerFuture(RV, t);
    return;
  }
  if (!onRails(c)) {
    _fut[0] = c.x + c.vx * t;
    _fut[1] = c.z + c.vz * t;
    _fut[2] = c.yaw;
    return;
  }
  const T = TRAFFIC;
  let p = T.paths[c.path],
    s = c.s - c.L / 2 + c.v * t;
  if (s > p.len && p.lane) {
    if (!c.held || c.pick < 0)
      s = p.len; // waits at the line
    else {
      s -= p.len;
      p = T.paths[c.pick];
    }
  }
  if (s > p.len && !p.lane) {
    s -= p.len;
    p = T.paths[p.b];
  }
  const i = Math.min(p.n - 2, pathAt(p, s, _tp));
  _fut[2] = t > 0 ? Math.atan2(p.Z[i + 1] - p.Z[i], p.X[i + 1] - p.X[i]) : c.yaw;
  _fut[0] = _tp[0] - Math.sin(_fut[2]) * c.shy;
  _fut[1] = _tp[2] + Math.cos(_fut[2]) * c.shy;
}
// own way for the next seconds, m = 0 flat out, 1 on the brakes
function lookAhead(V, m) {
  const R = V.route,
    slow = RV_BRAKE * gripAt(V.spec, V.grip, V.u) * 0.7 * RV_LOOK_DT;
  let s = V.s,
    u = m ? V.u : Math.max(4, V.u);
  for (let k = 0; k < RV_LOOK; k++) {
    const o = lookSlot(m, k);
    _way[o] = routeVal(R, R.X, s);
    _way[o + 1] = routeVal(R, R.Z, s);
    _way[o + 2] = routeVal(R, R.TX, s);
    _way[o + 3] = routeVal(R, R.TZ, s);
    _way[o + 4] = routeVal(R, R.O, s);
    _way[o + 5] = routeVal(R, R.Lf, s);
    _way[o + 6] = routeVal(R, R.R, s);
    _way[o + 7] = s - V.s;
    u = m ? Math.max(2, u - slow) : Math.min(u + 5 * RV_LOOK_DT, routeVal(R, V.V, s));
    s = Math.min(R.len, s + u * RV_LOOK_DT);
  }
}
const lookSlot = (m, k) => (m * RV_LOOK + k) * 8,
  carSlot = (m, q, k) => ((m * RV_CARS + q) * RV_LOOK + k) * 4;
// puts one car into the frame of the look ahead, slot q
function lookAt(c, q, halfL, halfW) {
  for (let k = 0; k < RV_LOOK; k++) {
    carFuture(c, k * RV_LOOK_DT);
    const hx = Math.cos(_fut[2]),
      hz = Math.sin(_fut[2]);
    for (let m = 0; m < 2; m++) {
      const o = lookSlot(m, k),
        w = carSlot(m, q, k),
        dx = _fut[0] - _way[o],
        dz = _fut[1] - _way[o + 1],
        tx = _way[o + 2],
        tz = _way[o + 3],
        ca = Math.abs(hx * tx + hz * tz),
        sa = Math.sqrt(Math.max(0, 1 - ca * ca));
      _ob[w] = dx * tx + dz * tz;
      _ob[w + 1] = -dx * tz + dz * tx;
      _ob[w + 2] = halfL * ca + halfW * sa;
      _ob[w + 3] = halfL * sa + halfW * ca;
    }
  }
}
// the player as seen by the rival, s = distance along the route or -1 when off it
const _you = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, live: true, hit: true, race: false, s: -1, d: 0, v: 0, t: 0, at: 0, u: 0, pace: 1 };
// the player follows the route and brakes a little earlier than the rival. called with rising times
function playerFuture(V, t) {
  const R = V.route,
    dt = t - _you.t;
  if (t === 0) {
    _you.at = _you.s;
    _you.u = _you.v;
    _you.pace = clamp(_you.v / routeVal(R, V.V, _you.s), RV_YOU, 1.15);
  }
  _you.u = Math.min(_you.u + 4 * dt, Math.max(_you.v * 0.4, routeVal(R, V.V, _you.at) * _you.pace));
  _you.at = Math.min(R.len, _you.at + Math.max(0, _you.u * dt));
  _you.t = t;
  _fut[2] = Math.atan2(routeVal(R, R.TZ, _you.at), routeVal(R, R.TX, _you.at));
  _fut[0] = routeVal(R, R.X, _you.at) - Math.sin(_fut[2]) * _you.d;
  _fut[1] = routeVal(R, R.Z, _you.at) + Math.cos(_fut[2]) * _you.d;
}
function playerAsCar() {
  const V = VEH,
    c = Math.cos(V.yaw),
    s = Math.sin(V.yaw),
    b = playerBox();
  _you.x = b.x;
  _you.z = b.z;
  _you.yaw = V.yaw;
  _you.vx = V.vx * c - V.vy * s;
  _you.vz = V.vx * s + V.vy * c;
  _you.s = RACE.st === RS.RUN && !RACE.lost && RACE.wrong < 0.3 ? RACE.raw : -1;
  _you.d = RACE.d;
  _you.v = Math.max(0, V.vx);
  return _you;
}
function lookAround(c) {
  let q = 0;
  const see = Math.max(RV_SEE, RV.u * RV_LOOK * RV_LOOK_DT),
    // the other side of a median is no concern
    beyond = o => onRails(o) && TRAFFIC.paths[o.path].lane && !!ROADS.list[TRAFFIC.paths[o.path].ri].mid && Math.cos(o.yaw) * _way[2] + Math.sin(o.yaw) * _way[3] < 0;
  const near = (o, halfL, halfW) => {
    const dx = o.x - c.x,
      dz = o.z - c.z,
      tx = _way[2],
      tz = _way[3];
    if (q >= RV_CARS || dx * dx + dz * dz > see * see || dx * tx + dz * tz < -9) return;
    lookAt(o, q, halfL, halfW);
    _obv[q++] = onRails(o) ? o.v * (Math.cos(o.yaw) * tx + Math.sin(o.yaw) * tz) : o.vx * tx + o.vz * tz;
  };
  near(playerAsCar(), (VP.front + VP.rear) / 2, VP.halfW);
  for (const o of TRAFFIC.cars) if (o.live && o !== c && !beyond(o)) near(o, o.halfL, o.halfW);
  return q;
}
// first contact of a side step in one of the two ways, _hit = [sample, car] or [-1, -1]
const _hit = new Int32Array(2);
function sideTry(V, c, cars, m, want) {
  const now = V.d - _way[4],
    room = c.halfW + (V.nose > 0 ? 0.05 : RV_GAP),
    reach = c.halfL + (V.nose > 0 ? 0.1 : 1 + V.u * 0.05);
  _hit[0] = _hit[1] = -1;
  for (let k = 0; k < RV_LOOK; k++) {
    const o = lookSlot(m, k),
      t = k * RV_LOOK_DT,
      far = Math.min(Math.abs(want - now) * (1 - (1 + RV_EASE * t) * Math.exp(-RV_EASE * t)), 0.3 * RV_SWAY * t * t, _way[o + 7] * RV_SLIDE),
      lat = clamp(_way[o + 4] + now + clamp(want - now, -far, far), -_way[o + 5], _way[o + 6]);
    for (let q = 0; q < cars; q++) {
      const w = carSlot(m, q, k);
      if (Math.abs(_ob[w]) > _ob[w + 2] + reach || Math.abs(_ob[w + 1] - lat) > _ob[w + 3] + room) continue;
      _hit[0] = k;
      _hit[1] = q;
      return;
    }
  }
}
// tries every side step flat out and on the brakes, keeps the cheapest and slows down when none is free
function rivalPlan(V, c) {
  lookAhead(V, 0);
  lookAhead(V, 1);
  const cars = lookAround(c);
  let best = 1e9,
    plan = 0,
    bk = -1,
    bq = -1,
    slow = 0;
  for (let m = 0; m < 2; m++)
    for (const want of RV_SIDES) {
      const cost = Math.abs(want) * 0.24 + Math.abs(want - V.plan) * 0.14 + m * RV_LIFT;
      if (cost > best) continue;
      sideTry(V, c, cars, m, want);
      const all = cost + (_hit[0] < 0 ? 0 : 24 / (1 + _hit[0]));
      if (all >= best) continue;
      best = all;
      plan = want;
      slow = m;
      bk = _hit[0];
      bq = _hit[1];
    }
  V.plan = plan;
  V.hold = slow ? Math.max(3, V.u - 3) : 1e9;
  if (bk < 0) return;
  // way blocked: match the speed of what is ahead within the gap that is left
  const w = carSlot(0, bq, 0),
    gap = Math.max(0, _ob[w] - _ob[w + 2] - c.halfL - 2),
    v = Math.max(0, _obv[bq]),
    a = RV_BRAKE * gripAt(V.spec, V.grip, V.u) * 0.8;
  if (_ob[w] > 0) V.hold = Math.max(V.nose > 0 ? RV_CREEP : 0, Math.min(V.hold, Math.sqrt(v * v + 2 * a * gap)));
}

// ---------- step ----------
// eases the side offset toward the planned one, inside the free width
function rivalSide(V, dt) {
  const R = V.route,
    o = routeVal(R, R.O, V.s),
    goal = clamp(o + (V.cool ? coolSide(V) : V.plan), -routeVal(R, R.Lf, V.s), routeVal(R, R.R, V.s)) - o;
  V.sideV += clamp((goal - V.side) * RV_EASE * RV_EASE - V.sideV * 2 * RV_EASE, -RV_SWAY, RV_SWAY) * dt;
  V.side += V.sideV * dt;
}
// curvature that brings the car back to the wanted line without overshoot
function rivalSteer(V, c) {
  const R = V.route,
    s = V.s,
    i = routeIdx(R, s),
    slope = (R.O[Math.min(R.n - 1, i + 2)] - R.O[Math.max(0, i - 1)]) / (3 * RT_STEP),
    head = Math.atan2(routeVal(R, R.TZ, s), routeVal(R, R.TX, s)) + Math.atan(slope) + Math.atan2(V.sideV, Math.max(V.u, 5)),
    ahead = routeVal(R, R.K, s + 1 + V.u * 0.1),
    reach = Math.max(4.5, V.u * 0.3),
    off = V.d - routeVal(R, R.O, s) - V.side;
  return ahead - off / (reach * reach) - (2 * wrapPi(c.yaw - head)) / reach;
}
function rivalWant(V) {
  const R = V.route,
    s = V.s;
  if (!V.go) return 0;
  // a side step to the inside of a bend tightens it, moving over takes grip too
  const k = routeVal(R, R.K, s + V.u * 0.4),
    tight = 1 - 0.5 * clamp(k * V.plan, 0, 0.5) - Math.min(0.15, Math.abs(k) * Math.abs(V.plan - V.side) * 1.5);
  let v = Math.min(V.hold, routeVal(R, V.V, s + 1 + V.u * 0.12) * Math.sqrt(V.pace) * tight);
  if (V.cool) v = Math.min(v, RV_COOL, Math.sqrt(Math.max(0, R.len - 12 - s) * 8));
  return v;
}
function rivalStep(c) {
  const V = RV,
    P = V.spec,
    dt = TF_DT,
    R = V.route;
  routeSpot(R, V.s, 15, 45, c.x, c.z, _spot);
  V.s = _spot[0];
  V.d = _spot[1];
  if (V.go && V.tick++ % 4 === 0) rivalPlan(V, c);
  rivalSide(V, dt);

  const cy = Math.cos(c.yaw),
    sy = Math.sin(c.yaw),
    onAsphalt = Math.abs(V.d) < 14 && surfaceIsRoad(c.x, c.z);
  let u = c.vx * cy + c.vz * sy,
    q = -c.vx * sy + c.vz * cy;
  const g = gripAt(P, V.grip * V.pace, u) * (onAsphalt ? 1 : 0.6),
    want = rivalWant(V),
    bend = Math.min(Math.tan(0.6) / P.L, (g * RV_TURN) / Math.max(1, u * u)),
    back = rivalUnstick(V, dt),
    k = back ? 0 : clamp(rivalSteer(V, c), -bend, bend);
  if (back) u = Math.max(-4, u - 6 * dt);
  else {
    const left = Math.sqrt(Math.max(0.1, 1 - (u * u * k * k * u * u) / (g * g))),
      drag = (0.6 * (P.cdA || VP_BASE.cdA) * u * u) / P.m + VP_BASE.crr * 9.81;
    V.thr = u < want - 0.2 && V.go ? sat((want - u) * 1.2) : 0;
    const pull = Math.min((rivalEngine(V, P, dt) / P.m) * V.pace, P.mu * 9.81 * pullShare(P) * left),
      stop = u > want + 0.2 ? Math.min((u - want) * 9, RV_BRAKE * 1.25 * g * left) : 0;
    c.acc = pull - stop - drag - 9.81 * Math.sin(c.pitch);
    u = V.go || u > 0.2 ? u + c.acc * dt : 0;
    if (!V.go || (want < 0.5 && u < 0.5)) u *= 0.8;
  }
  V.u = Math.max(0, u);
  // tyres eat the side slip, turning creates it
  q -= clamp(q, -g * 1.25 * dt, g * 1.25 * dt);
  c.vx = u * cy - q * sy;
  c.vz = u * sy + q * cy;
  c.w += (u * k - c.w) * Math.min(1, dt * 15);
  c.yaw = wrapPi(c.yaw + c.w * dt);
  c.x += c.vx * dt;
  c.z += c.vz * dt;
  c.v = Math.max(0, u);
  c.spin += (u * dt) / P.R;
  c.steer += (clamp(Math.atan(P.L * k), -0.6, 0.6) - c.steer) * 0.3;
  rivalGround(V, c);
  rivalMeets(c);
  if (rivalJammed(V, dt)) rivalRespawn(V, c);
  if (V.cool) rivalRejoin(V, c);
}
// height of the street under a point, y when there is none
function streetY(x, z, y) {
  if (inCityBox(x, z, 0)) return cityFloor(x, z);
  return roadSampleQ(x, z, _rq) && _rq[0] < _rq[2] + 1 ? _rq[1] : y;
}
function rivalGround(V, c) {
  const hx = (Math.cos(c.yaw) * c.L) / 2,
    hz = (Math.sin(c.yaw) * c.L) / 2,
    y = routeVal(V.route, V.route.Y, V.s),
    a = streetY(c.x + hx, c.z + hz, y),
    b = streetY(c.x - hx, c.z - hz, y);
  c.y += ((a + b) / 2 - c.y) * 0.85;
  c.pitch += (Math.atan2(a - b, c.L) - c.pitch) * 0.3;
}
// standing with something in the way: back off, then squeeze past. true while reversing
function rivalUnstick(V, dt) {
  if (V.back > 0) {
    V.back -= dt;
    return true;
  }
  V.nose = Math.max(0, V.nose - dt);
  V.wait = V.go && !V.cool && V.u < 1 ? V.wait + dt : Math.min(0, V.wait);
  if (V.wait > RV_WAIT) {
    V.wait = -RV_AGAIN;
    V.back = RV_BACK;
    V.nose = RV_NOSE + RV_BACK;
  }
  return false;
}
// no progress for too long. after the race a queue or the end of the route is a fine place to wait
function rivalJammed(V, dt) {
  const waits = !V.go || (V.cool && (V.hold < 1 || V.s > V.route.len - 20));
  if (waits || V.s > V.far + RV_MOVED) {
    V.far = V.s;
    V.jam = 0;
  } else V.jam += dt;
  return V.jam > RV_JAM;
}
// same as the player's R: back on the route where it stands, repaired, on the side the player leaves free
function rivalRespawn(V, c) {
  const R = V.route,
    s = Math.max(RT_GRID, V.s),
    x = routeVal(R, R.X, s) - routeVal(R, R.TZ, s) * RC_SLOT,
    z = routeVal(R, R.Z, s) + routeVal(R, R.TX, s) * RC_SLOT;
  carsAway(x, z, 16);
  rivalPut(V, c, s, Math.hypot(x - VEH.x, z - VEH.z) < 6 ? -RC_SLOT : RC_SLOT);
  c.dmg.fill(0);
  TCARS.damage(c.k, c.dmg);
}

// ---------- contacts ----------
// pushes the car out along a normal and takes the speed into it
function rivalBounce(c, nx, nz, pen) {
  c.x += nx * pen;
  c.z += nz * pen;
  const vn = c.vx * nx + c.vz * nz;
  if (vn >= 0) return;
  c.vx -= nx * vn * 1.2;
  c.vz -= nz * vn * 1.2;
  if (vn < -3) {
    const cy = Math.cos(c.yaw),
      sy = Math.sin(c.yaw);
    damageAdd(c.dmg, -(nx * cy + nz * sy) * c.halfL, (nx * sy - nz * cy) * c.halfW, c.halfL, c.halfL, c.halfW, -vn);
    TCARS.damage(c.k, c.dmg);
  }
}
function rivalSolid(i, c) {
  const S = SOLID;
  if (S.kind[i] === SOLID_PARKED) parkedWake(S.ref[i], c);
  else if (S.kind[i] === SOLID_FIRM) {
    _box.x = S.x[i];
    _box.z = S.z[i];
    _box.yaw = 0;
    _box.halfL = _box.halfW = S.r[i];
    if (boxOverlap(c, _box)) rivalBounce(c, OV[1], OV[2], OV[0]);
  }
}
function rivalWalls(c) {
  if (BOXES.n !== ROADS.aabbs.length) boxesIndex();
  const nose = Math.sign(c.v || 1) * c.halfL,
    gx = Math.floor((c.x + Math.cos(c.yaw) * nose) / BOXES.cell),
    gz = Math.floor((c.z + Math.sin(c.yaw) * nose) / BOXES.cell),
    l = BOXES.map.get(boxKey(gx, gz));
  if (!l) return;
  for (const b of l) {
    _box.x = (b[0] + b[2]) / 2;
    _box.z = (b[1] + b[3]) / 2;
    _box.yaw = 0;
    _box.halfL = (b[2] - b[0]) / 2;
    _box.halfW = (b[3] - b[1]) / 2;
    if (boxTouch(c, _box)) rivalBounce(c, OV[1], OV[2], OV[0]);
  }
}
function rivalMeets(c) {
  solidsNear(c.x, c.z, rivalSolid, c);
  rivalWalls(c);
  for (const o of TRAFFIC.cars) if (o !== c && o.live) carShove(c, o);
}

// ---------- after the race ----------
// side step that leads to the right-hand lane
function coolSide(V) {
  const R = V.route,
    r = ROADS.list[R.legs[Math.floor(R.leg[routeIdx(R, V.s)])].ri];
  return r.lanes[0] - routeVal(R, R.O, V.s);
}
// back on a lane at town speed: the traffic code takes the car over again
function rivalRejoin(V, c) {
  const R = V.route,
    leg = R.leg[routeIdx(R, V.s)],
    end = V.s > R.len - 20;
  if (carUnseen(c) > 1 && (end || Math.hypot(c.x - VEH.x, c.z - VEH.z) > 160)) {
    rivalStop();
    carHide(c);
    return;
  }
  if (leg % 1 || V.u > RV_COOL + 3) return;
  const g = R.legs[leg],
    p = TRAFFIC.lanes.find(l => l.ri === g.ri && l.dir === g.dir && !l.idx);
  if (!p) return;
  const s = pathNearest(p, c.x, c.z);
  if (_near[0] > 0.45 || p.len - s < 14 || s < 4) return;
  rivalStop();
  carBoard(c, p, s + c.L / 2);
}
