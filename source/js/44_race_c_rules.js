// Street race rules. OFF -> FADE (screen goes dark) -> COUNT (3, 2, 1) -> RUN -> OVER (result card) -> OFF.
// Works out the challenge too: pull up to a sports car, honk twice.
const RS = { OFF: 0, FADE: 1, COUNT: 2, RUN: 3, OVER: 4 };
const RC_NEAR = 12, // metres to a racer that can be challenged
  RC_LET_GO = 20,
  RC_TAP = 1.5, // seconds between the two honks
  RC_FADE = 0.4,
  RC_READY = 0.8, // light again, before the first number
  RC_SLOT = 1.9, // side offset on the grid
  RC_CLEAR = 75, // no traffic this close to the grid
  RC_GATE = 360, // longest stretch between checkpoints
  RC_GATE_MIN = 110,
  RC_AFTER_BEND = 26, // gate position behind a corner
  RC_MARGIN = 0.8, // gates reach this far past the asphalt
  RC_POST = 0.9, // finish posts stand this far off the asphalt
  RC_LOST = 24, // metres off the route line
  RC_LATE = 25, // seconds to finish after the winner
  RC_CARD = 9, // seconds the result stays up
  RC_CHASE = 0.02, // most the rival finds extra when behind
  RC_EASE = 0.2, // most it gives away when ahead
  RC_CATCH_AT = 90, // gap in metres for the full amount
  RC_HOLD = 30, // side traffic waits when a racer is this close to the junction, plus seconds of its speed
  RC_HOLD_T = 2.6,
  RC_SHY = 95; // metres at which traffic pulls over
const RC_FIRST = TCARS.types.findIndex(t => t.sport); // traffic type of the first player car
const RACE = {
  st: RS.OFF,
  t: 0,
  beep: 0, // start signal for the sound: 1 count, 2 go
  dark: 0, // screen fade 0..1
  route: null,
  gates: [], // distances of the checkpoints, the finish line last
  posts: null, // solids under the finish gantry
  idx: 0, // rival by player car index
  foe: null, // pool car that was challenged
  s: 0, // player: distance, side offset, next gate
  d: 0,
  gate: 0,
  raw: 0,
  lost: 0, // seconds off the route and against it
  wrong: 0,
  missed: false,
  done: false,
  foeDone: false,
  margin: 0, // metres between the cars when the first one finished
  won: false,
  late: 0,
  near: null, // racer next to the player
  call: null, // racer that heard the first honk
  callT: 0,
  alone: 0, // seconds left of a honk nobody was near to hear
  lonely: false, // honked twice at nobody
  seed: 1,
  record: {}, // car key -> [won, lost]
};

// ---------- record ----------
function raceLoad() {
  try {
    RACE.record = JSON.parse(localStorage.getItem('aero-races')) || {};
  } catch (e) {
    RACE.record = {};
  }
}
const raceRecord = i => RACE.record[CAR_LIST[i].key] || [0, 0];
function raceNote(won) {
  const r = raceRecord(RACE.idx).slice();
  r[won ? 0 : 1]++;
  RACE.record[CAR_LIST[RACE.idx].key] = r;
  try {
    localStorage.setItem('aero-races', JSON.stringify(RACE.record));
  } catch (e) {}
}

// ---------- challenge ----------
const raceOn = () => RACE.st === RS.FADE || RACE.st === RS.COUNT || RACE.st === RS.RUN;
const isRacer = c => onRails(c) && c.type >= RC_FIRST;
function racerNear() {
  let best = null,
    bd = RC_NEAR;
  for (const c of TRAFFIC.cars) {
    if (!isRacer(c)) continue;
    const d = Math.hypot(c.x - VEH.x, c.z - VEH.z) - (c === RACE.near ? 2 : 0); // sticks to the current one
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}
// first honk is heard, the second one in time starts the race
function raceHonk(edge) {
  const A = RACE;
  A.callT = Math.max(0, A.callT - TF_DT);
  A.alone = Math.max(0, A.alone - TF_DT);
  if (A.call && (A.callT <= 0 || !A.call.live || Math.hypot(A.call.x - VEH.x, A.call.z - VEH.z) > RC_LET_GO)) A.call = null;
  if (!(edge & K_H)) return;
  if (A.call) raceBegin(A.call.type - RC_FIRST, A.call);
  else if (A.near) {
    A.call = A.near;
    A.callT = RC_TAP;
  } else if (A.st === RS.OFF) {
    A.lonely = A.alone > 0;
    A.alone = A.lonely ? 0 : RC_TAP;
  }
}

// blinking answer of a car that heard the first honk
const raceFlash = c => c === RACE.call && RACE.callT > RC_TAP - 0.9 && (RACE.callT * 5) % 1 < 0.5;

// ---------- start ----------
// foe = pool car already on the road, or null for a race from the menu
function raceBegin(idx, foe) {
  const A = RACE;
  A.st = RS.FADE;
  A.t = A.dark = 0;
  A.idx = idx;
  A.foe = foe;
  A.call = A.near = null;
}
// pool car for a rival that is not on the road yet: a free one, or the farthest
function raceSlot() {
  let best = null,
    bd = -1;
  for (const c of TRAFFIC.cars) {
    const d = c.live ? Math.hypot(c.x - VEH.x, c.z - VEH.z) : 1e9;
    if (d > bd) {
      bd = d;
      best = c;
    }
  }
  if (best.live) carHide(best);
  const type = RC_FIRST + RACE.idx;
  carDress(best, type, carColour(type, false), false);
  return best;
}
// the screen is dark: route, both cars on the grid, road cleared
function racePlace() {
  const A = RACE;
  const old = RV.car;
  rivalStop();
  if (old) carHide(old);
  const R = (A.route = routeFind(VEH.x, VEH.z, VEH.yaw, A.seed++));
  if (!R) return false;
  const foe = (A.foe = A.foe && A.foe.live ? A.foe : raceSlot()),
    x = routeVal(R, R.X, RT_GRID),
    z = routeVal(R, R.Z, RT_GRID);
  carRelease(foe);
  foe.race = true;
  carsAway(x, z, RC_CLEAR);
  carsAway(routeVal(R, R.X, RC_CLEAR), routeVal(R, R.Z, RC_CLEAR), RC_CLEAR);
  foe.dmg.fill(0);
  TCARS.damage(foe.k, foe.dmg);
  rivalStart(foe, A.idx, R, -RC_SLOT);
  racePut(RT_GRID, RC_SLOT);
  A.gates = raceGates(R);
  finishPosts(R);
  A.s = A.raw = RT_GRID;
  A.d = RC_SLOT;
  A.gate = A.lost = A.wrong = A.late = A.margin = 0;
  A.missed = A.done = A.foeDone = A.won = false;
  return true;
}
function racePut(s, side) {
  const R = RACE.route,
    tx = routeVal(R, R.TX, s),
    tz = routeVal(R, R.TZ, s);
  vehiclePut(routeVal(R, R.X, s) - tz * side, routeVal(R, R.Y, s), routeVal(R, R.Z, s) + tx * side, Math.atan2(tz, tx));
  GS.cut = true;
  GS.chaseInit = false;
  GS.panYaw = GS.panPitch = 0;
}
// a gate behind every real corner, more on the long stretches, the finish line last
function raceGates(R) {
  const end = R.finish,
    out = [];
  let at = RT_GRID;
  const fill = to => {
    const n = Math.floor((to - at) / RC_GATE);
    for (let k = 1; k <= n; k++) out.push(at + ((to - at) * k) / (n + 1));
  };
  for (const m of R.marks) {
    const s = m.s + RC_AFTER_BEND;
    if (!m.turn || s > end - RC_GATE_MIN || s < at + RC_GATE_MIN) continue;
    fill(s);
    out.push(s);
    at = s;
  }
  fill(end);
  out.push(end);
  return out;
}
// free width beside the line of the route, one carriageway where there is a median
function roadHalf(R, s) {
  const r = ROADS.list[R.legs[Math.floor(R.leg[routeIdx(R, s)])].ri];
  return r.hw - (r.mid || 0);
}
const gateHalf = (R, s) => roadHalf(R, s) + RC_MARGIN;
// the gantry is solid while a race is up, R = null takes it away
function finishPosts(R) {
  const A = RACE,
    s = R ? R.finish : 0;
  for (const k of [0, 1]) {
    if (!R) {
      if (A.posts) SOLID.r[A.posts[k]] = -1;
      continue;
    }
    const d = (k ? 1 : -1) * (roadHalf(R, s) + RC_POST),
      x = routeVal(R, R.X, s) - routeVal(R, R.TZ, s) * d,
      z = routeVal(R, R.Z, s) + routeVal(R, R.TX, s) * d;
    if (!A.posts) A.posts = [solidAdd(x, z, -1, SOLID_FIRM), solidAdd(x, z, -1, SOLID_FIRM)];
    solidMove(A.posts[k], x, z, 0.3);
  }
}

// ---------- the race itself ----------
// moves the player along the route. gates only count when driven through
function raceTrack() {
  const A = RACE,
    R = A.route,
    V = VEH,
    was = A.raw,
    off = routeSpot(R, A.s, 40, 60, V.x, V.z, _spot),
    dt = TF_DT;
  const g = A.gates[A.gate],
    away = off > RC_LOST;
  A.lost = away ? A.lost + dt : 0;
  const v = V.vx * Math.cos(V.yaw) - V.vy * Math.sin(V.yaw),
    w = V.vx * Math.sin(V.yaw) + V.vy * Math.cos(V.yaw),
    along = v * routeVal(R, R.TX, _spot[0]) + w * routeVal(R, R.TZ, _spot[0]);
  A.wrong = along < -4 ? A.wrong + dt : 0;
  if (away) return;
  A.raw = _spot[0];
  A.d = _spot[1];
  if (A.raw < g) {
    A.s = A.raw;
    A.missed = false;
    return;
  }
  if (was < g && Math.abs(A.d) < gateHalf(R, g) + 0.5) {
    A.gate++;
    A.s = A.raw;
    if (A.gate === A.gates.length) A.done = true;
  } else {
    A.missed = true;
    A.s = g - 0.1;
  }
}
const raceGap = () => RACE.s - RV.s;
const raceLeft = () => Math.max(0, RACE.route.finish - RACE.s);
function raceRun() {
  const A = RACE,
    end = A.route.finish;
  raceTrack();
  const gap = clamp(raceGap() / RC_CATCH_AT, -1, 1);
  RV.pace = 1 + gap * (gap > 0 ? RC_CHASE : RC_EASE);
  if (!A.foeDone && RV.s >= end) {
    A.foeDone = RV.cool = true;
    if (!A.done) A.margin = -raceLeft();
  } else if (A.done && !A.foeDone) {
    A.won = true;
    A.margin = end - RV.s;
  }
  if (A.foeDone) A.late += TF_DT;
  if (A.done || A.late > RC_LATE) raceOver();
}
function raceOver() {
  const A = RACE;
  A.st = RS.OVER;
  A.t = 0;
  RV.cool = RV.cool || RV.s >= A.route.finish;
  raceNote(A.won);
}
// the result is up, the rival still has to get home
function raceAfter() {
  if (RV.s >= RACE.route.finish) RV.cool = true;
  if ((RACE.t += TF_DT) > RC_CARD) raceQuit();
}
// ends everything at once, nothing is written down. the rival goes back to normal driving
function raceQuit() {
  const A = RACE;
  if (A.st === RS.COUNT) RV.go = true;
  if (RV.car) RV.cool = true;
  A.st = RS.OFF;
  A.dark = A.beep = 0;
  A.route = A.call = A.near = null;
  finishPosts(null);
}
// back to the last point reached, repaired. false when there is no race
function raceRespawn() {
  const A = RACE;
  if (A.st !== RS.RUN) return false;
  const s = clamp(A.missed ? A.gates[A.gate] - 14 : A.s, RT_GRID, A.route.finish - 5),
    side = Math.abs(RV.s - s) < 9 && RV.d > 0 ? -RC_SLOT : RC_SLOT;
  carsAway(routeVal(A.route, A.route.X, s), routeVal(A.route, A.route.Z, s), 16);
  racePut(s, side);
  A.s = A.raw = s;
  A.d = side;
  A.missed = false;
  A.lost = A.wrong = 0;
  return true;
}
// keeps side roads shut while a racer comes up to a junction of the route. ri = road the asking car waits on
function raceHolds(j, ri) {
  const A = RACE;
  if (A.st !== RS.RUN || ROADS.junctions[j].kind === 'seam') return false;
  const near = (s, u, at) => at - s > -14 && at - s < RC_HOLD + u * RC_HOLD_T;
  for (const m of A.route.marks) if (m.j === j) return ri !== m.ri && (near(A.s, GS.speed, m.s) || near(RV.s, RV.u, m.s));
  return false;
}
// cars near a racer in a race pull over a little
function racerComing(c) {
  if (RACE.st !== RS.RUN) return false;
  const near = (x, z) => (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < RC_SHY * RC_SHY;
  return near(VEH.x, VEH.z) || (!!RV.car && near(RV.car.x, RV.car.z));
}

// ---------- clock ----------
// one step of 1/60 s before the cars move. returns the keys the player may use
function raceStep(keys, edge) {
  const A = RACE;
  if (A.st === RS.OFF || A.st === RS.OVER) {
    A.near = A.st === RS.OFF ? racerNear() : null;
    raceHonk(edge);
    if (A.st === RS.OVER) raceAfter();
    return keys;
  }
  A.t += TF_DT;
  if (A.st === RS.FADE) {
    A.dark = sat(A.t / RC_FADE);
    if (A.t >= RC_FADE) {
      if (racePlace()) {
        A.st = RS.COUNT;
        A.t = 0;
      } else raceQuit();
    }
    return keys & (K_C | K_V | K_H);
  }
  if (A.st === RS.COUNT) {
    const n = A.t - RC_READY;
    A.dark = 1 - sat(A.t / RC_FADE);
    A.beep = n >= 0 && n % 1 < 0.16 ? 1 : 0;
    if (n < 3) {
      VEH.vx = VEH.vy = VEH.r = 0;
      return keys & (K_C | K_V | K_H);
    }
    A.st = RS.RUN;
    A.t = 0;
    RV.go = true;
  }
  A.beep = A.t < 0.45 ? 2 : 0;
  raceRun();
  return keys;
}

// ---------- sound ----------
// closest race engine for the synthesiser: the rival, or a racer in traffic
function raceVoice(out, ear, fwd) {
  let c = RV.car,
    bd = 60;
  if (!c)
    for (const o of TRAFFIC.cars) {
      if (!isRacer(o)) continue;
      const d = Math.hypot(o.x - ear[0], o.z - ear[2]);
      if (d < bd) {
        bd = d;
        c = o;
      }
    }
  // cars on the circuit are loud, they carry over the grandstand
  if (!RV.car && !c && CIRCUIT.on) {
    bd = 260;
    for (const o of CIRCUIT.cars) {
      const d = Math.hypot(o.x - ear[0], o.z - ear[2]);
      if (d < bd && o.pit !== PIT.STAND && !o.hit) {
        bd = d;
        c = o;
      }
    }
  }
  if (!c) {
    out[19] = 0;
    return;
  }
  const dx = c.x - ear[0],
    dz = c.z - ear[2],
    d = Math.hypot(dx, dz) + 0.01,
    idx = c.type - RC_FIRST,
    P = CAR_SPECS[idx],
    vr = ((Math.cos(c.yaw) * dx + Math.sin(c.yaw) * dz) * c.v) / d;
  const E = RV.car ? RV : c.drv; // a racing engine, none for a sports car in traffic
  out[17] = E ? E.rpm : cruiseRpm(P, c.v);
  out[18] = (E ? (E.shift > 0 ? 0 : E.thr) : sat(0.25 + c.acc * 0.4)) * 1000;
  out[19] = ((E ? 1 : 0.6) / (1 + (d * d) / (c.drv ? 900 : 320))) * 1000;
  out[20] = clamp((dz * fwd[0] - dx * fwd[2]) / d, -1, 1) * 1000;
  out[21] = idx;
  out[22] = (343 / (343 + vr)) * 10000;
}
// relaxed revs of a sports car in traffic
function cruiseRpm(P, v) {
  let rpm = P.idle;
  for (const g of P.gears) {
    rpm = (v / P.R) * g * P.final * 9.5493;
    if (rpm < P.shiftUp * 0.42) break;
  }
  return Math.max(P.idle, rpm);
}
