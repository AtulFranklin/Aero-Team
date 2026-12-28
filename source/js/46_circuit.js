// life on the circuit: a small field of the raceable cars on the racing line, more of them standing in the pit boxes.
// everybody drives, stops and leaves again. free roam only, traffic off empties the track too.
// the bodies are the shared ones of the traffic, and the whole field sleeps while the player is far away
const CIRCUIT_CARS = 11;
const CT = {
  out: 6, // cars on track at the start, the others stand in their boxes
  least: 5, // never fewer or more on track
  most: 7,
  pace: [0.9, 1.02], // share of the ideal speed
  pack: 0.05, // help for the ones behind, rest for the leader
  tow: 45, // metres behind another car that count as close
  stop: [20, 60], // seconds in the box
  laps: [1, 3], // laps between two stops
  room: 1.35, // kept free along the edge of the asphalt
  wide: 2.2, // side distance that lets two cars pass
  brake: 8.5,
  lane: 11.6, // pit lane axis and boxes, metres right of the track axis
  box: 15.2,
  edge: 5.4, // where the pit lane leaves the track
  limit: 20, // m/s in the pit lane
  back: 2.6, // seconds after a crash before driving on
  wake: 450, // metres from the track where the field wakes up, and where it goes back to sleep
  sleep: 560,
};
// stations of the pit lane, metres from the start line
const PITS = { off: -215, in0: -145, in1: -88, slow: -100, free: 196, out0: 206, out1: 262, on: 330, first: -61.5, gap: 14 };
const PIT = { NONE: 0, IN: 1, STAND: 2, LEAVE: 3 };
const CIRCUIT = { cars: [], on: false, full: false, tick: 0, rng: null }; // on = awake, full = everybody has a place
const _cp = new Float64Array(5),
  _cl = new Float64Array(4);

// ---------- path ----------
const lapPos = s => ((s % TRK.L) + TRK.L) % TRK.L;
// metres from the start line, negative before it
const fromLine = s => (s > TRK.L / 2 ? s - TRK.L : s);
// shortest way along the track from a to b, positive ahead
function lapGap(a, b) {
  const d = lapPos(b - a);
  return d > TRK.L / 2 ? d - TRK.L : d;
}
function lapVal(A, s) {
  const u = lapPos(s) / TRK.ds,
    i = Math.floor(u) % TRK.N;
  return trkAt(A, i, u - Math.floor(u));
}
// side position a driver aims for without traffic: racing line, or the way through the pits
function circuitBase(c, s) {
  const line = lapVal(AI.line, s),
    r = fromLine(lapPos(s)),
    P = PITS;
  if (!c.pit || r < P.off || r > P.on) return line;
  if (r < P.in0) return lerp(line, CT.edge, smooth(P.off, P.in0, r));
  if (r > P.out1) return lerp(CT.edge, line, smooth(P.out1, P.on, r));
  const lane = Math.min(smooth(P.in0, P.in1, r), 1 - smooth(P.out0, P.out1, r)),
    box = Math.min(smooth(c.box - 13, c.box - 2, r), 1 - smooth(c.box + 2, c.box + 13, r));
  return lerp(CT.edge, CT.lane, lane) + (CT.box - CT.lane) * box;
}
const inPits = c => c.pit && fromLine(c.s) > PITS.off && fromLine(c.s) < PITS.on;

// ---------- field ----------
function circuitInit() {
  const C = CIRCUIT;
  C.rng = mkRng(77);
  TCARS.pool(TF_MAX + CIRCUIT_CARS);
  for (let i = 0; i < CIRCUIT_CARS; i++)
    C.cars.push(
      Object.assign(poolCar(TF_MAX + i), {
        drv: { u: 0, thr: 0, gear: 1, rpm: 900, boost: 0, shift: 0 },
        spec: CAR_SPECS[i % CAR_LIST.length],
        model: i % CAR_LIST.length,
        box: PITS.first + PITS.gap * i,
        pace: lerp(...CT.pace, C.rng()),
        pit: PIT.NONE,
        d: 0,
        side: 0, // metres beside the wanted line now, rate and goal
        sideV: 0,
        goal: 0,
        laps: 0,
        wait: 0,
        hold: 1e9, // speed allowed by whoever is ahead
        ratio: 1, // track metres per metre driven
        bank: 0,
        skew: 0, // heading left over from a crash
      }),
    );
}
const span = r => lerp(r[0], r[1], CIRCUIT.rng());
// everybody back to a clean start: a loose pack on track, the rest in the boxes
function circuitFill() {
  CIRCUIT.cars.forEach((c, i) => {
    const paint = CAR_PAINTS[(i * 3 + 1) % CAR_PAINTS.length].rgb,
      run = i < CT.out;
    carDress(c, RC_FIRST + c.model, paint, false);
    c.pit = run ? PIT.NONE : PIT.STAND;
    c.laps = Math.round(span(CT.laps));
    c.wait = span(CT.stop) * (i - CT.out + 1) * 0.6;
    circuitPut(c, run ? 1500 - i * 38 : c.box, run ? 30 : 0);
  });
}
function circuitPut(c, s, u) {
  c.s = lapPos(s);
  c.side = c.sideV = c.goal = c.skew = 0;
  c.hit = false;
  c.dmg.fill(0);
  TCARS.damage(c.k, c.dmg);
  Object.assign(c.drv, { u, thr: 0, gear: 1, rpm: c.spec.idle, boost: 0, shift: 0 });
  c.hold = 1e9;
  c.ratio = 1;
  c.idle = c.hidden = 0;
  trackPos(c.s - c.L / 2, circuitBase(c, c.s), _cp);
  c.rx = _cp[0];
  c.rz = _cp[2];
  circuitPose(c, 0);
  carKeep(c);
  TCARS.show(c.k, true);
}
function circuitStep() {
  const C = CIRCUIT,
    out = TRAFFIC.on && TRAFFIC.mode > 0,
    on = out && Math.abs(VEH.d) < (C.on ? CT.sleep : CT.wake);
  if (!C.cars.length) return;
  if (!out) C.full = false;
  if (on !== C.on) {
    C.on = on;
    if (on && !C.full) circuitFill();
    C.full = C.full || on;
    for (const c of C.cars) TCARS.show(c.k, on);
  }
  if (!on) return;
  C.tick++;
  for (const c of C.cars) {
    carKeep(c);
    if (c.hit) circuitSlide(c);
    else circuitDrive(c);
    carTouch(c);
  }
}

// ---------- others around ----------
// calls fn(gap, side, speed) for every car in reach on the same strip of road, the player included
function circuitAround(c, reach, fn) {
  for (const o of CIRCUIT.cars) {
    const g = lapGap(c.s, o.s);
    if (o !== c && g > -8 && g < reach) fn(g, o.d, o.hit ? 0 : o.drv.u);
  }
  const V = VEH;
  if (Math.abs(V.d) > 20) return;
  const g = lapGap(c.s, V.s);
  if (g > -8 && g < reach) fn(g, V.d, Math.max(0, V.vx));
}
// picks a side for the next moments and how fast it may be driven
function circuitPlan(c) {
  const u = c.drv.u,
    reach = 14 + u * 2.6,
    free = Math.max(u, Math.min(u + 6, lapVal(AI.vt, c.s + u * 0.5) * c.pace * packPace(c))), // what it would drive alone
    lim = TRK.hw - CT.room;
  let best = 1e9;
  if (inPits(c)) c.goal = 0;
  else
    for (const want of [0, 2.4, -2.4, 4.6, -4.6, 7, -7]) {
      let cost = Math.abs(want) * 0.22 + Math.abs(want - c.goal) * 0.16;
      circuitAround(c, reach, (g, d, v) => {
        const at = clamp(circuitBase(c, c.s + Math.max(0, g)) + want, -lim, lim);
        if (Math.abs(at - d) > CT.wide) return;
        if (Math.abs(g) < 7) cost += 7;
        else if (g > 0 && free > v) cost += 5 / (0.5 + (g - 6) / (free - v));
      });
      if (cost < best) {
        best = cost;
        c.goal = want;
      }
    }
  c.hold = 1e9;
  circuitAround(c, reach, (g, d, v) => {
    if (g < 1.5 || Math.abs(d - c.d) > (inPits(c) && v > 0.1 ? 3.3 : CT.wide - 0.2)) return; // nobody squeezes past a car that turns into its box
    c.hold = Math.min(c.hold, Math.sqrt(v * v + 2 * CT.brake * 0.6 * Math.max(0, g - 6.5)));
  });
}
// a bit faster at the back, a bit slower in front, so the field stays together
function packPace(c) {
  let ahead = 1e9,
    behind = 1e9;
  for (const o of CIRCUIT.cars) {
    if (o === c || o.pit || o.hit) continue;
    const g = lapPos(o.s - c.s);
    ahead = Math.min(ahead, g);
    behind = Math.min(behind, TRK.L - g);
  }
  if (ahead > 1500) return behind > 25 ? 1 - CT.pack : 1;
  return ahead > CT.tow ? 1 + CT.pack : 1 + CT.pack / 2;
}

// ---------- driving ----------
const onTrack = () => CIRCUIT.cars.reduce((n, c) => n + (c.pit === PIT.STAND ? 0 : 1), 0);
// may a car roll out of its box: nobody comes down the lane
const laneFree = c =>
  CIRCUIT.cars.every(o => o === c || !inPits(o) || o.pit === PIT.STAND || lapGap(c.s, o.s) > 14 || lapGap(c.s, o.s) < -140) &&
  !(VEH.d > 9 && VEH.d < 17 && Math.abs(lapGap(c.s, VEH.s) + 10) < 28);
// speed for this spot: corners, pit lane limit, the box, cars ahead
function circuitWant(c) {
  const u = c.drv.u,
    r = fromLine(c.s),
    P = PITS;
  let v = Math.min(lapVal(AI.vt, c.s + u * 0.12) * c.pace * packPace(c), c.hold);
  if (Math.abs(c.side) > 1.5) v *= 0.97;
  if (!c.pit || r > P.free) return v;
  if (r < P.slow) return c.pit === PIT.IN && r > -1200 ? Math.min(v, Math.sqrt(CT.limit * CT.limit + 2 * 6 * (P.slow - r))) : v;
  v = Math.min(c.hold, CT.limit);
  return c.pit === PIT.IN ? Math.min(v, Math.max(0.7, Math.sqrt(2 * 2.6 * Math.max(0, c.box - r)))) : v;
}
function circuitDrive(c) {
  const dt = TF_DT,
    D = c.drv,
    P = c.spec;
  if (c.pit === PIT.STAND) {
    D.u = c.v = c.acc = 0;
    c.wait -= dt;
    if (c.wait < 0 && (CIRCUIT.tick + c.k) % 30 === 0 && onTrack() < CT.most && laneFree(c)) c.pit = PIT.LEAVE;
    return;
  }
  if ((CIRCUIT.tick + c.k) % 6 === 0) circuitPlan(c);
  const want = circuitWant(c),
    u = D.u;
  D.thr = u < want - 0.2 ? sat((want - u) * 0.8) : 0;
  const pull = Math.min(rivalEngine(D, P, dt) / P.m, P.mu * 9.81 * pullShare(P) * 0.9),
    stop = u > want + 0.2 ? Math.min((u - want) * 6, CT.brake) : 0;
  c.acc = pull - stop - (0.6 * (P.cdA || VP.cdA) * u * u) / P.m;
  D.u = c.v = Math.max(0, u + c.acc * dt);
  // side step, soft at both ends
  const lim = TRK.hw - CT.room,
    base = circuitBase(c, c.s),
    goal = inPits(c) ? 0 : clamp(base + c.goal, -lim, lim) - base;
  c.sideV += clamp((goal - c.side) * 4 - c.sideV * 4, -6, 6) * dt;
  c.side += c.sideV * Math.min(1, D.u / 6) * dt;
  circuitElbows(c, dt);
  const was = fromLine(c.s);
  c.s = lapPos(c.s + D.u * dt * c.ratio);
  if (!inPits(c)) {
    // the line swings from kerb to kerb, a side step must not carry the car off the asphalt
    const max = Math.max(lim, Math.abs(c.d) - 1.5 * dt),
      now = circuitBase(c, c.s);
    c.side = clamp(now + c.side, -max, max) - now;
  }
  circuitPose(c, dt);
  circuitLap(c, was, fromLine(c.s));
}
// side by side: both make room, the one behind lifts
function circuitElbows(c, dt) {
  if (inPits(c)) return;
  circuitAround(c, 7, (g, d, v) => {
    const lat = c.d - d;
    if (Math.abs(g) > 6 || Math.abs(lat) > 2.3) return;
    c.side += Math.sign(lat || 1) * Math.min(2.3 - Math.abs(lat), 2.2 * dt);
    c.sideV *= lat * c.sideV < 0 ? 0.6 : 1;
    if (g > 0 && Math.abs(lat) < 2) c.hold = Math.min(c.hold, Math.max(0, v - 2));
  });
}
// decisions at fixed points of the lap
function circuitLap(c, a, b) {
  const past = s => a < s && b >= s;
  if (past(0)) c.laps--;
  if (past(0) || past(1700) || past(-2400)) c.pace = span(CT.pace); // good and bad stretches, so places change
  if (past(2500) && !c.pit && c.laps <= 0 && onTrack() > CT.least && !CIRCUIT.cars.some(o => o.pit === PIT.IN)) c.pit = PIT.IN; // one at a time
  if (c.pit === PIT.LEAVE && past(PITS.on)) {
    c.pit = PIT.NONE;
    c.laps = Math.round(span(CT.laps));
  }
  if (c.pit === PIT.IN && b > c.box - 0.12 && b < c.box + 3) {
    c.pit = PIT.STAND;
    c.wait = span(CT.stop);
    c.dmg.fill(0);
    TCARS.damage(c.k, c.dmg);
  }
}
// front axle on the path, rear axle dragged behind it, slope and bank from the surface
function circuitPose(c, dt) {
  c.d = circuitBase(c, c.s) + c.side;
  trackPos(c.s + c.L / 2, circuitBase(c, c.s + c.L / 2) + c.side, _cp);
  const fx = _cp[0],
    fz = _cp[2],
    yf = _cp[1],
    dir = Math.atan2(_cp[4], _cp[3]),
    l = Math.hypot(fx - c.rx, fz - c.rz) || 1,
    hx = (fx - c.rx) / l,
    hz = (fz - c.rz) / l,
    x = fx - (hx * c.L) / 2,
    z = fz - (hz * c.L) / 2;
  if (dt && c.drv.u > 2) {
    const real = Math.hypot(x - c.x, z - c.z) / (c.drv.u * dt);
    c.ratio = clamp(c.ratio * lerp(1, 1 / Math.max(0.5, real), 0.1), 0.6, 1.6);
  }
  c.rx = fx - hx * c.L;
  c.rz = fz - hz * c.L;
  c.x = x;
  c.z = z;
  c.skew *= Math.exp(-dt * c.drv.u * 0.3);
  c.yaw = Math.atan2(hz, hx) + c.skew;
  c.steer += (clamp(wrapPi(dir - c.yaw) * 1.6, -0.5, 0.5) - c.steer) * 0.25;
  trackPos(c.s - c.L / 2, c.d, _cp);
  c.y = (yf + _cp[1]) / 2;
  c.pitch = Math.atan2(yf - _cp[1], c.L);
  c.bank = Math.abs(c.d) < TRK.hw + APRON ? lapVal(TRK.bank, c.s) : 0;
  c.spin += (c.drv.u * dt) / c.spec.R;
}

// ---------- after a hit ----------
// slides, stops at the rails, then sorts itself out and drives on
function circuitSlide(c) {
  carSlide(c);
  carCrash(c);
  for (const o of CIRCUIT.cars) if (o !== c && c.vx * c.vx + c.vz * c.vz > 0.09) carShove(c, o);
  trackLocate(c.x, c.z, -1, _cl);
  const d = _cl[1],
    i = _cl[2],
    f = _cl[3];
  c.s = _cl[0];
  c.d = d;
  c.drv.u = 0;
  if (Math.abs(d) > trkAt(d < 0 ? TRK.barL : TRK.barR, i, f) - 0.8 && !(d > 9 && inPitZone(c.s))) carStop(c);
  c.y = Math.abs(d) < TRK.hw + APRON ? trackSurfY(i, f, d) : hfAt(c.x, c.z);
  const seen = carUnseen(c) < 1.5;
  if (c.idle < CT.back || c.vx * c.vx + c.vz * c.vz > 0.1) return;
  const skew = wrapPi(c.yaw - Math.atan2(lapVal(TRK.tz, c.s), lapVal(TRK.tx, c.s)));
  if (c.pit === PIT.STAND || Math.abs(d) > TRK.hw + 9 || (Math.abs(skew) > 1.1 && c.idle < 8)) {
    // no way to drive off from here, wait until nobody looks. a car that only faces the wrong way turns after a while
    if (!seen && c.idle > 5) circuitPut(c, c.pit === PIT.STAND ? c.box : c.s, 0);
    return;
  }
  c.hit = false;
  c.side = d - circuitBase(c, c.s);
  c.sideV = c.goal = 0;
  c.drv.gear = 1;
  trackPos(c.s - c.L / 2, d, _cp);
  c.rx = _cp[0];
  c.rz = _cp[2];
  c.skew = skew;
  circuitPose(c, 0);
}
const inPitZone = s => fromLine(s) > PITS.in0 && fromLine(s) < PITS.out1;

// ---------- picture ----------
function circuitDraw(al) {
  if (!CIRCUIT.on) return;
  for (const c of CIRCUIT.cars) {
    const yaw = c.pyaw + wrapPi(c.yaw - c.pyaw) * al,
      cs = Math.cos(yaw),
      sn = Math.sin(yaw),
      sp = Math.sin(c.ppitch + (c.pitch - c.ppitch) * al),
      bk = -c.bank,
      M = c.m;
    // forward, up, right of the leaning car
    M[0] = cs;
    M[1] = sp;
    M[2] = sn;
    M[8] = -sn;
    M[9] = bk;
    M[10] = cs;
    M[4] = bk * sn - cs * sp;
    M[5] = 1;
    M[6] = -sn * sp - cs * bk;
    M[12] = c.px + (c.x - c.px) * al;
    M[13] = c.py + (c.y - c.py) * al;
    M[14] = c.pz + (c.z - c.pz) * al;
    M[15] = 1;
    TCARS.place(c.k, M, c.spin, c.steer);
    TCARS.lights(c.k, c.hit || c.acc < -1.5 || (c.pit === PIT.IN && c.v < 3) ? 1 : 0, c.pit === PIT.STAND ? 0 : 1);
  }
}
if (WORLD.active)
  queueMicrotask(() =>
    BUILD.push(async () => {
      circuitInit();
    }),
  );
