// Car physics: fixed 1/120 s steps, no allocation per step.
const PHYS_DT = 1 / 120;
const K_W = 1, K_S = 2, K_A = 4, K_D = 8, K_SPACE = 16, K_C = 32, K_R = 64, K_V = 128, K_PAD = 256, K_PADS = 512, K_H = 1024;
const VIN = new Float64Array(3);
const LAUNCH_RISE = [1500, 8000];   // first gear, rpm per second at idle and at 4500
const BRAKE_BOOST = 1.44;   // 35% shorter stops from 100 km/h than the taped lap setup
// tq = torque curve (Nm, rpm/1000): base + gain ramp over [from, width] + cam bump [Nm, at, width] - falloff past two knees [at, slope]
// a / b = centre of mass to front / rear axle. turbo = share of torque that waits for boost
const CAR_SPECS = [
  { engine: '5.0L V10', m: 1430, Izz: 2150, L: 2.560, a: 1.408, b: 1.152, tw: 1.584, h: 0.40, R: 0.324, mu: 1.52, clA: 0.46, front: 2.24, rear: 2.13, halfW: 0.94, rwd: 0,
    idle: 950, launch: 2650, redline: 8500, shiftUp: 8200, shiftDn: 6500, turbo: 0,
    gears: [3.18, 2.20, 1.64, 1.29, 1.05, 0.88], final: 3.55, tq: { base: 265, gain: 245, width: 4.2, cam: [35, 6.8, 1.5], k1: [7.6, 52], k2: [8.35, 420] } },
  { engine: '5.0L V8', m: 1650, Izz: 2480, L: 2.720, a: 1.224, b: 1.496, tw: 1.605, h: 0.44, R: 0.332, mu: 1.44, clA: 0.32, front: 2.24, rear: 2.54, halfW: 0.95, rwd: 1,
    idle: 780, launch: 2250, redline: 7500, shiftUp: 7200, shiftDn: 5500, turbo: 0,
    gears: [3.18, 2.20, 1.64, 1.29, 1.05, 0.88], final: 3.55, tq: { base: 345, gain: 225, width: 3.2, cam: [24, 5.6, 1.4], k1: [6.5, 68], k2: [7.35, 420] } },
  { engine: '4.5L flat-plane V8', m: 1480, Izz: 2120, L: 2.650, a: 1.537, b: 1.113, tw: 1.660, h: 0.41, R: 0.340, mu: 1.54, clA: 0.52, front: 2.55, rear: 2.00, halfW: 0.96, rwd: 1,
    idle: 1000, launch: 2900, redline: 9000, shiftUp: 8750, shiftDn: 6800, turbo: 0,
    gears: [3.08, 2.19, 1.63, 1.29, 1.03, 0.80], final: 4.44, tq: { base: 290, gain: 220, width: 4.6, cam: [34, 6.6, 1.6], k1: [8.1, 46], k2: [8.85, 420] } },
  { engine: '3.8L twin-turbo V6', m: 1740, Izz: 2650, L: 2.780, a: 1.279, b: 1.501, tw: 1.600, h: 0.47, R: 0.350, mu: 1.53, clA: 0.42, front: 2.23, rear: 2.47, halfW: 0.94, rwd: 0,
    idle: 850, launch: 3000, redline: 7100, shiftUp: 6850, shiftDn: 4700, turbo: 0.42,
    gears: [4.06, 2.30, 1.60, 1.25, 1.00, 0.80], final: 3.70, tq: { base: 330, gain: 300, width: 2.4, cam: [12, 4.6, 1.4], k1: [5.9, 78], k2: [6.95, 420] } },
  { engine: '3.0L twin-turbo inline-6', m: 1725, Izz: 2700, L: 2.855, a: 1.370, b: 1.485, tw: 1.610, h: 0.46, R: 0.345, mu: 1.47, clA: 0.28, front: 2.24, rear: 2.56, halfW: 0.93, rwd: 1,
    idle: 800, launch: 2300, redline: 7200, shiftUp: 6950, shiftDn: 4700, turbo: 0.34,
    gears: [5.00, 3.20, 2.14, 1.72, 1.31, 1.00], final: 3.15, tq: { base: 320, gain: 275, width: 2.0, cam: [10, 4.2, 1.4], k1: [5.7, 84], k2: [7.05, 420] } },
  { engine: '6.6L twin-turbo V12', m: 2620, Izz: 5700, L: 3.300, a: 1.610, b: 1.690, tw: 1.680, h: 0.55, R: 0.386, mu: 1.36, clA: 0.10, front: 2.53, rear: 2.71, halfW: 0.98, rwd: 1,
    idle: 600, launch: 1500, redline: 6000, shiftUp: 5500, shiftDn: 3200, turbo: 0.20, cdA: 0.72, soft: 1.8,
    gears: [3.10, 2.15, 1.60, 1.24, 1.00, 0.78], final: 2.65, tq: { base: 530, gain: 320, width: 1.1, cam: [16, 2.6, 1.2], k1: [4.3, 150], k2: [5.85, 420] } },
  { engine: '2.0L turbo inline-4', m: 1420, Izz: 2200, L: 2.730, a: 1.160, b: 1.570, tw: 1.585, h: 0.47, R: 0.330, mu: 1.45, clA: 0.22, front: 2.18, rear: 2.37, halfW: 0.91, rwd: 0,
    idle: 820, launch: 2500, redline: 7000, shiftUp: 6750, shiftDn: 4600, turbo: 0.42, soft: 1.1,
    gears: [3.10, 2.05, 1.50, 1.15, 0.92, 0.74], final: 3.55, tq: { base: 205, gain: 185, width: 2.1, cam: [10, 4.4, 1.3], k1: [5.8, 70], k2: [6.9, 420] } },
  { engine: '4.0L twin-turbo V8', m: 1420, Izz: 2040, L: 2.680, a: 1.550, b: 1.130, tw: 1.670, h: 0.39, R: 0.342, mu: 1.56, clA: 0.58, front: 2.34, rear: 2.20, halfW: 0.96, rwd: 1,
    idle: 900, launch: 2900, redline: 8400, shiftUp: 8150, shiftDn: 5900, turbo: 0.36,
    gears: [3.20, 2.20, 1.62, 1.27, 1.02, 0.80], final: 4.10, tq: { base: 380, gain: 330, width: 2.7, cam: [18, 5.6, 1.6], k1: [6.9, 74], k2: [8.25, 420] } },
];
CAR_SPECS.push(Object.assign({}, CAR_SPECS[0]), {
  engine: '4.0L flat-6', m: 1430, Izz: 2050, L: 2.460, a: 1.490, b: 0.970, tw: 1.550, h: 0.41, R: 0.342, mu: 1.56, clA: 0.56, front: 2.26, rear: 2.26, halfW: 0.97, rwd: 1,
  idle: 900, launch: 3000, redline: 9000, shiftUp: 8800, shiftDn: 6400, turbo: 0,
  gears: [3.75, 2.38, 1.72, 1.34, 1.11, 0.94], final: 3.97, tq: { base: 245, gain: 195, width: 4.4, cam: [30, 6.8, 1.5], k1: [8.3, 45], k2: [8.9, 420] },
});
// shared constants, a spec can override them. soft = body roll and pitch, 1 is a sports car
const VP_BASE = { B: 9.8, C: 1.18, rev: 3.15, eff: 0.92, cdA: 0.51, crr: 0.013, brakeF: 0.62, soft: 1 };
// live parameters of the selected car
const VP = Object.assign({}, VP_BASE, CAR_SPECS[0]);
const VEH = {
  x: 0, z: 0, yaw: 0, vx: 0, vy: 0, r: 0,
  steer: 0, rpm: 950, gear: 1, throttle: 0, brake: 0, hand: 0, rwd: 0, car: 0, boost: 0,
  dmg: new Float64Array(4), dmgNew: false,
  ax: 0, ay: 0,
  roll: 0, rollV: 0, pitch: 0, pitchV: 0, heave: 0, heaveV: 0,
  y: 0, gPitch: 0, gRoll: 0, wet: 0,
  spin: new Float32Array(4), omega: new Float32Array(4), susp: new Float32Array(4),
  slip: new Float32Array(4),
  wx: new Float32Array(4), wy: new Float32Array(4), wz: new Float32Array(4), wzone: new Uint8Array(4), whint: new Int32Array(4).fill(-1),
  fz: new Float32Array(4), hint: -1, s: 0, d: 0, zone: 0, lapS: 0, lastS: 0, laps: 0, maxOff: 0, offCount: 0, hits: 0, time: 0, steps: 0,
  ctl: new Float32Array(2),
  px: 0, pz: 0, pyaw: 0, py: 0, proll: 0, ppitch: 0, pheave: 0, pgPitch: 0, pgRoll: 0, psteer: 0, pspin: new Float32Array(4), psusp: new Float32Array(4),
};
const _vl = new Float64Array(4), _vp = new Float64Array(5);
const WLX = [VP.a, VP.a, -VP.b, -VP.b], WLZ = [-VP.tw / 2, VP.tw / 2, -VP.tw / 2, VP.tw / 2];
function vehicleSetCar(idx) {
  VEH.car = CAR_SPECS[idx] ? idx : 0; VEH.boost = 0;
  const s = Object.assign(VP, VP_BASE, CAR_SPECS[VEH.car]);
  WLX[0] = WLX[1] = s.a; WLX[2] = WLX[3] = -s.b; WLZ[0] = WLZ[2] = -s.tw / 2; WLZ[1] = WLZ[3] = s.tw / 2;
}

// full-throttle torque (Nm) at x = rpm / 1000. curve comes from the live car
function engineTorque(x) { return torqueAt(VP.tq, x); }
function torqueAt(T, x) {
  const u = Math.min(1, Math.max(0, (x - 0.8) / T.width)), c = (x - T.cam[1]) / T.cam[2];
  return T.base + T.gain * (u * u * (3 - 2 * u)) + T.cam[0] * Math.exp(-c * c)
    - (x > T.k1[0] ? (x - T.k1[0]) * T.k1[1] : 0) - (x > T.k2[0] ? (x - T.k2[0]) * T.k2[1] : 0);
}

const _gq = new Float64Array(12);
function groundQ(wi) {
  const q = _gq, V = VEH;
  trackLocateQ(wi >= 0 ? V.whint[wi] : V.hint, q);
  if (q[3] > 90 || q[3] < -90) trackLocateQ(-1, q);
  const i0 = q[4] | 0, f = q[5], d = q[3], ad = d < 0 ? -d : d, i1 = (i0 + 1) % TRK.N;
  if (wi >= 0) V.whint[wi] = i0; else { V.hint = i0; V.s = q[2]; V.d = d; }
  const zone = zoneAtQ(q), lim = TRK.hw + APRON;
  const ty = TRK.y[i0] + (TRK.y[i1] - TRK.y[i0]) * f - (d < -lim ? -lim : d > lim ? lim : d) * (TRK.bank[i0] + (TRK.bank[i1] - TRK.bank[i0]) * f);
  let y = ty;
  if (ad <= lim - 0.4) {
    if (zone === ZONE.KERB) { const kx = ad - TRK.hw; if (kx > 0 && kx < KERB_W) y += 0.012 + 0.042 * Math.sin(Math.min(1, kx / (KERB_W * 0.82)) * PI * 0.5) * (kx > KERB_W * 0.82 ? (KERB_W - kx) / (KERB_W * 0.18) : 1) + 0.010 * Math.sin(q[2] * 5.2); }
  } else {
    hfAtQ(q); let e = (ad - (lim - 0.4)) / 1.2; e = e < 0 ? 0 : e > 1 ? 1 : e; y = ty + (q[6] - ty) * e;
    if (zone === ZONE.GRAVEL) y -= 0.03;
  }
  if (ad > TRK.hw + 0.2) {
    if (inCityBox(q[0], q[1], 0)) { _cq[0] = q[0]; _cq[1] = q[1]; cityFloorQ(_cq); q[8] = _cq[2]; const m = cityMaskAt(q[0], q[1]); return m === MK_ROAD ? ZONE.ASPHALT : m === MK_LAWN ? ZONE.GRASS : ZONE.CONCRETE; }
    if (roadSampleQ(q[0], q[1], _rq) && !(_rq[4] & HW_DECK && V.y < _rq[1] - 1.2)) {   // below the bridge the valley counts
      const e = _rq[0] - _rq[2], ry = ad < TRK.hw + GATE_R ? ty + (_rq[1] - ty) * gateBlend(ad) : _rq[1];
      if (e <= 0) { q[8] = ry; return ZONE.ASPHALT; }
      if (_rq[3] === RK.SUBURB) {
        hfAtQ(q); const sy = e < SUB.walk + 0.8 ? streetEdgeY(ry, e) : -1e9; q[8] = q[6] > sy ? q[6] : sy;
        return e < SUB.kerb || (e > SUB.verge && e < SUB.walk) || subMaskAt(q[0], q[1]) === SM_PAVED ? ZONE.CONCRETE : ZONE.GRASS;
      }
      if (e < SHOULDER[2][0]) { hfAtQ(q); let sy = ry + shoulderY(e); if (q[6] > sy) sy = q[6]; if (ad <= lim - 0.4 && y > sy) sy = y; q[8] = sy; return ZONE.GRASS; }   // highest of shoulder strip, ground and circuit apron
    }
  }
  q[8] = y; return zone;
}
function groundAt(x, z, wi) { _gq[0] = x; _gq[1] = z; _vl[3] = groundQ(wi); return _gq[8]; }
const ZMU = [1.0, 0.97, 0.62, 0.54, 0.54, 0.96, 0.96], ZDRAG = [0, 0.004, 0.06, 0.22, 0.10, 0, 0];

function vehicleReset(s, d, heading) {
  const V = VEH; trackPos(s, d, _vp);
  V.x = _vp[0]; V.z = _vp[2]; V.yaw = Math.atan2(_vp[4], _vp[3]) + (heading || 0);
  V.vx = V.vy = V.r = 0; V.steer = 0; V.rpm = VP.idle; V.gear = 1; V.boost = 0; V.ax = V.ay = 0; V.roll = V.rollV = V.pitch = V.pitchV = V.heave = V.heaveV = 0;
  V.hint = -1; V.whint.fill(-1); V.omega.fill(0); V.slip.fill(0); V.dmg.fill(0); V.dmgNew = false;
  _gq[0] = V.x; _gq[1] = V.z; groundQ(-1); V.y = _gq[8]; V.gPitch = 0; V.gRoll = 0; V.lastS = V.s;
  for (let k = 0; k < 6; k++) vehicleGround(1);
  vehicleSavePrev();
}
// drops the car on the right-hand lane of the closest road, heading kept to the nearer way
const RESET_REACH = 120;
function vehicleResetRoad() {
  const V = VEH; let best = null, bd = V.x > RIVER.x0 ? 1e6 : RESET_REACH * RESET_REACH, road = null;
  for (const r of ROADS.list) for (const p of r.pts) { const dx = p[0] - V.x, dz = p[2] - V.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = p; road = r; } }
  if (!best) return false;
  const g = Math.cos(V.yaw) * best[3] + Math.sin(V.yaw) * best[4] < 0 ? -1 : 1, off = road.lanes ? road.lanes[0] : road.hw / 2;
  vehiclePut(best[0] - best[4] * off * g, best[1], best[2] + best[3] * off * g, Math.atan2(best[4] * g, best[3] * g)); return true;
}
// repaired and standing still at a point
function vehiclePut(x, y, z, yaw) {
  const V = VEH;
  vehicleReset(V.s, 0, 0);
  V.x = x; V.y = y; V.z = z; V.yaw = yaw; V.hint = -1; V.whint.fill(-1);
  for (let k = 0; k < 6; k++) vehicleGround(1);
  vehicleSavePrev();
}
function vehicleSavePrev() {
  const V = VEH; V.px = V.x; V.pz = V.z; V.pyaw = V.yaw; V.py = V.y; V.proll = V.roll; V.ppitch = V.pitch; V.pheave = V.heave; V.pgPitch = V.gPitch; V.pgRoll = V.gRoll; V.psteer = V.steer;
  V.pspin.set(V.spin); V.psusp.set(V.susp);
}
function vehicleGround(k) {
  const V = VEH, c = Math.cos(V.yaw), s = Math.sin(V.yaw);
  for (let i = 0; i < 4; i++) {
    const wx = V.x + c * WLX[i] - s * WLZ[i], wz = V.z + s * WLX[i] + c * WLZ[i];
    V.wx[i] = wx; V.wz[i] = wz; _gq[0] = wx; _gq[1] = wz; V.wzone[i] = groundQ(i); V.wy[i] = _gq[8];
  }
  const yF = (V.wy[0] + V.wy[1]) / 2, yR = (V.wy[2] + V.wy[3]) / 2, yL = (V.wy[0] + V.wy[2]) / 2, yRt = (V.wy[1] + V.wy[3]) / 2;
  const gy = (yF * VP.b + yR * VP.a) / VP.L, gp = Math.atan2(yF - yR, VP.L), gr = Math.atan2(yRt - yL, VP.tw);
  V.y += (gy - V.y) * k; V.gPitch += (gp - V.gPitch) * k; V.gRoll += (gr - V.gRoll) * k;
  _gq[0] = V.x; _gq[1] = V.z; V.zone = groundQ(-1);
}

function vehicleStep(keys) {
  const V = VEH, P = VP, dt = PHYS_DT, g = 9.81;
  vehicleSavePrev();
  if (!(keys & K_PAD)) { VIN[0] = (keys & K_W) ? 1 : 0; VIN[1] = (keys & K_S) ? 1 : 0; }
  // the recorded lap and its driver keep the setup they were made with
  const taped = typeof GS !== 'undefined' && (GS.replayOn || GS.ai);
  const thr = VIN[0], brk = VIN[1], hand = (keys & K_SPACE) ? 1 : 0;
  const speed = Math.sqrt(V.vx * V.vx + V.vy * V.vy);

  if (!(keys & K_PADS)) VIN[2] = ((keys & K_D) ? 1 : 0) - ((keys & K_A) ? 1 : 0);
  const sIn = VIN[2], rwd = (typeof GS !== 'undefined' && GS.replayOn) ? 0 : (V.rwd ? 1 : 0);
  // less lock and a slower wheel as speed builds, full lock stays available around town
  const calm = taped ? 0 : smooth(10, 45, speed), sFloor = taped ? 0.14 : lerp(0.14, 0.05, smooth(15, 58, speed));
  let sMax = Math.min(0.60, Math.max(sFloor, Math.atan(P.L * 20.0 / Math.max(speed * speed, 1)) * 1.45)), fastCS = false;
  if (rwd && sIn !== 0 && speed > 5) {
    const beta = Math.atan2(V.vy, Math.max(Math.abs(V.vx), 3));
    if (Math.sign(sIn) === Math.sign(beta)) { sMax = Math.max(sMax, Math.min(0.60, Math.abs(beta) + 0.14)); fastCS = true; }
  }
  const sTgt = sIn * sMax + (taped ? 0 : (V.dmg[1] - V.dmg[0]) * 0.007);   // bent front end pulls to the damaged side
  const sRate = (fastCS ? 5.2 + 4.5 * sMax : (keys & K_PADS) ? 3.2 + 5 * sMax : sIn !== 0 && Math.sign(sTgt - V.steer) === sIn ? 2.6 + 2.2 * sMax : 4.2 * Math.max(0.28, sMax)) * (fastCS ? 1 : 1 - calm * (sIn !== 0 ? 0.86 : 0.62)) * dt;
  V.steer += Math.min(sRate, Math.max(-sRate, sTgt - V.steer));

  // 6-speed E-Gear transmission & reverse toggle
  let reverse = false, throttle = thr, brake = brk;
  if (V.gear === 0) {
    reverse = true; throttle = brk; brake = thr;
    if (thr && V.vx > -0.5) { V.gear = 1; reverse = false; throttle = thr; brake = brk; }
  } else if (brk && !thr && V.vx < 0.6) { V.gear = 0; reverse = true; throttle = brk; brake = 0; }

  const wheelSpd = (V.omega[0] * 0.30 + V.omega[1] * 0.30 + V.omega[2] * 0.70 + V.omega[3] * 0.70) * 0.5;
  let ratio = reverse ? -P.rev * P.final : P.gears[V.gear - 1] * P.final;
  let rpm = Math.abs(wheelSpd * ratio) * 9.5493;
  if (!reverse) {
    if (rpm > P.shiftUp && V.gear < P.gears.length) { V.gear++; }
    else if (V.gear > 1 && Math.abs(wheelSpd * P.gears[V.gear - 2] * P.final) * 9.5493 < P.shiftDn) V.gear--;
    ratio = P.gears[V.gear - 1] * P.final; rpm = Math.abs(wheelSpd * ratio) * 9.5493;
  }
  const launch = P.idle + throttle * P.launch * Math.min(1, Math.max(0, 1 - speed / 14));
  const rpmE = Math.min(P.redline, Math.max(P.idle, Math.max(rpm, launch)));
  let dRpm = (rpmE - V.rpm) * 0.28;
  // clutch slips in first: gauge and sound climb with the car instead of jumping to launch revs
  if (!taped && V.gear <= 1) {
    dRpm = Math.min(dRpm, lerp(LAUNCH_RISE[0], LAUNCH_RISE[1], smooth(P.idle, 4500, V.rpm)) * dt);
    if (throttle > 0.5 && V.rpm < P.idle + P.launch) dRpm = Math.max(dRpm, 0);
  }
  V.rpm += dRpm;

  let eT = engineTorque(rpmE / 1000);
  if (P.turbo > 0) {   // boost builds with gas flow and holds back part of the torque
    const want = throttle * Math.min(1, Math.max(0, (rpmE - 1500) / 1900));
    V.boost += (want - V.boost) * dt * (want > V.boost ? 3.2 : 5); eT *= 1 - P.turbo * (1 - V.boost);
  }
  let Tdrive = throttle * (eT > 0 ? eT : 0) * ratio * P.eff * (1 - 0.15 * (V.dmg[0] + V.dmg[1]));
  if (rpm > P.redline - 50) Tdrive = 0;
  if (reverse && V.vx < -14) Tdrive = 0;
  Tdrive -= (1 - throttle) * 0.014 * rpmE * Math.sign(wheelSpd) * Math.abs(ratio) * 0.1;

  // Vertical wheel load including aerodynamic downforce & pitch/roll load transfer
  const aeroDown = 0.5 * 1.2 * P.clA * V.vx * Math.abs(V.vx);
  const W = P.m * g + aeroDown, dFx = P.m * V.ax * P.h / P.L, dFy = P.m * V.ay * P.h / P.tw;
  const cosg = Math.cos(V.gPitch);
  V.fz[0] = Math.max(100, (W * P.b / P.L * cosg - dFx) * 0.5 + dFy * 0.56);
  V.fz[1] = Math.max(100, (W * P.b / P.L * cosg - dFx) * 0.5 - dFy * 0.56);
  V.fz[2] = Math.max(100, (W * P.a / P.L * cosg + dFx) * 0.5 + dFy * 0.44);
  V.fz[3] = Math.max(100, (W * P.a / P.L * cosg + dFx) * 0.5 - dFy * 0.44);

  // 4-wheel Pacejka friction ellipse: staggered 235/295 grip; selectable AWD (30/70) or RWD (0/100 LSD + oversteer)
  const fShare = rwd ? 0 : 0.15, rShare = rwd ? 0.50 : 0.35;
  const rBias = rwd ? Math.min(0.08, Math.max(-0.08, (V.fz[3] - V.fz[2]) / (V.fz[2] + V.fz[3] + 1) * 0.45)) : 0;
  let Fx = 0, Fy = 0, Mz = 0;
  const bite = taped ? 1 : 1 + (BRAKE_BOOST - 1) * brake;
  const cs = Math.cos(V.steer), sn = Math.sin(V.steer);
  const lw0 = Math.min(1, Math.max(0, (speed - 0.4) / 1.8));
  const lowW = lw0 * lw0 * (3 - 2 * lw0);
  for (let i = 0; i < 4; i++) {
    const front = i < 2, zone = V.wzone[i], mu = P.mu * (front ? 1.0 : 1.06) * ZMU[zone], cap = mu * V.fz[i];
    const vxw = V.vx - V.r * WLZ[i], vyw = V.vy + V.r * WLX[i];
    const vl = front ? vxw * cs + vyw * sn : vxw, vt = front ? -vxw * sn + vyw * cs : vyw;
    const dFrac = front ? fShare : rShare + (i === 2 ? -rBias : rBias);
    let fxd = dFrac * Tdrive / P.R, locked = false, spinning = false;
    const bdem = brake * P.m * g * 1.38 * (front ? P.brakeF : 1 - P.brakeF) * 0.5;
    const dirL = Math.abs(vl) > 0.25 ? Math.sign(vl) : (Math.abs(fxd) > 1 ? 0 : Math.sign(vl) * Math.abs(vl) / 0.25);
    fxd -= bdem * dirL;
    if (!front && hand) { fxd = -cap * 0.90 * dirL; locked = Math.abs(vl) > 0.3; }
    fxd -= (P.crr + ZDRAG[zone]) * V.fz[i] * dirL;

    const alpha = Math.atan2(vt, Math.max(Math.abs(vl), 1.2));
    let fyRaw = -cap * Math.sin(P.C * Math.atan(P.B * alpha));
    fyRaw = fyRaw * lowW + (1 - lowW) * (-vt * P.m * 0.25 / 0.07);

    let fx = fxd, latCap;
    if (rwd) {
      const latFrac = Math.min(0.95, Math.abs(fyRaw) / Math.max(cap, 1));
      const lonLim = locked ? cap : cap * Math.sqrt(Math.max(0.32, 1 - latFrac * latFrac * (front ? 0.28 : 0.42)));
      if (locked) { latCap = cap * 0.35; }
      else if (Math.abs(fxd) > lonLim * (!front && throttle > 0.1 ? 0.91 : 0.96)) {
        if (Math.abs(Tdrive) * dFrac / P.R > bdem && throttle) {
          const spinOver = Math.min(1, (Math.abs(fxd) - lonLim * 0.85) / Math.max(cap * 0.45, 1));
          fx = Math.sign(fxd) * lonLim * (0.83 - 0.08 * spinOver);
          spinning = true; latCap = cap * (0.60 - 0.08 * spinOver);
        } else { fx = Math.sign(fxd) * cap * 0.86; latCap = cap * 0.62; }
      } else latCap = Math.sqrt(Math.max(0, cap * cap - fx * fx));
    } else {
      if (locked) { latCap = cap * 0.35; }
      else if (Math.abs(fxd) > cap * 0.96) {
        if (Math.abs(Tdrive) * dFrac / P.R > bdem && throttle) { fx = Math.sign(fxd) * cap * 0.88; spinning = true; latCap = cap * 0.54; }
        else { fx = Math.sign(fxd) * cap * 0.86; latCap = cap * 0.62; }
      } else latCap = Math.sqrt(cap * cap - fx * fx);
    }
    if (fx * dirL < 0) fx *= bite;   // extra stopping force along the car, cornering grip untouched

    const fy = Math.min(latCap, Math.max(-latCap, fyRaw));

    const sl = Math.max(
      spinning ? (rwd ? 0.62 + 0.38 * Math.min(1, Math.max(0, 1 - Math.abs(vl) / 18)) : 0.52 + 0.48 * Math.min(1, Math.max(0, 1 - Math.abs(vl) / 16))) : 0,
      locked ? Math.min(1, Math.max(0, Math.abs(vl) / 4)) : 0,
      Math.min(1, Math.max(0, (Math.abs(alpha) - 0.14) / 0.16)) * Math.min(1, Math.max(0, speed / 7)),
      (brake && Math.abs(fxd) > cap * 0.99) ? 0.18 * Math.min(1, Math.max(0, speed / 8)) : 0
    );
    V.slip[i] += (((zone === ZONE.ASPHALT || zone === ZONE.KERB || zone === ZONE.PIT) ? sl : sl * 0.6 + Math.min(1, Math.max(0, speed / 10)) * 0.5) - V.slip[i]) * 0.3;

    let wT = vl / P.R;
    if (spinning) wT = Math.max(wT, Math.min(rpmE / 9.5493 / Math.abs(ratio), wT + (rwd ? 42 : 30))) * Math.sign(ratio);
    if (locked) wT = 0;
    V.omega[i] += (wT - V.omega[i]) * (locked ? 0.5 : 0.35);
    V.spin[i] += V.omega[i] * dt;

    const fbx = front ? fx * cs - fy * sn : fx, fby = front ? fx * sn + fy * cs : fy;
    Fx += fbx; Fy += fby; Mz += WLX[i] * fby - WLZ[i] * fbx;
  }

  // Horizon yaw damping & active cornering stability (AWD stability vs RWD oversteer balance)
  if (speed > 4 && !hand) {
    const rSlip = (V.slip[2] + V.slip[3]) * 0.5;
    const damp = rwd ? (0.20 * P.Izz + speed * 6.5) * Math.max(0.65, 1 - rSlip * 0.30) : (0.24 * P.Izz + speed * 8.0);
    Mz -= V.r * damp;
  }

  Fx -= 0.5 * 1.2 * P.cdA * V.vx * Math.abs(V.vx);
  Fx -= P.m * g * Math.sin(V.gPitch); Fy -= P.m * g * Math.sin(V.gRoll);
  const axb = Fx / P.m, ayb = Fy / P.m;
  V.vx += (axb + V.r * V.vy) * dt; V.vy += (ayb - V.r * V.vx) * dt; V.r += Mz / P.Izz * dt;
  if (speed < 0.25 && !throttle && Math.abs(Tdrive) < 40) { V.vx *= 0.9; V.vy *= 0.8; V.r *= 0.8; }
  V.ax += (axb - V.ax) * 0.20; V.ay += (ayb - V.ay) * 0.20;
  const c = Math.cos(V.yaw), s = Math.sin(V.yaw);
  V.x += (V.vx * c - V.vy * s) * dt; V.z += (V.vx * s + V.vy * c) * dt; V.yaw += V.r * dt;

  vehicleGround(0.35);
  vehicleCollide();

  const kR = 135 / P.soft, cR = 16.0;   // soft springs lean further and slower
  const rollT = Math.min(0.036, Math.max(-0.036, V.ay * 0.0024)) * P.soft;
  const pitchT = Math.min(0.022, Math.max(-0.022, -V.ax * (V.ax < 0 ? 0.0020 : 0.0018))) * P.soft;
  V.rollV += ((rollT - V.roll) * kR - V.rollV * cR) * dt; V.roll += V.rollV * dt;
  V.pitchV += ((pitchT - V.pitch) * kR * 1.15 - V.pitchV * cR) * dt; V.pitch += V.pitchV * dt;

  let rough = 0;
  for (let i = 0; i < 4; i++) rough += V.wzone[i] === ZONE.KERB ? 0.5 : (V.wzone[i] === ZONE.GRAVEL || V.wzone[i] === ZONE.ROUGH || V.wzone[i] === ZONE.GRASS) ? 1 : 0;
  const hT = rough > 0 ? Math.sin(V.time * 61) * 0.003 * rough * Math.min(1, Math.max(0, speed / 8)) : 0;
  V.heaveV += ((hT - V.heave) * 260 - V.heaveV * 16) * dt; V.heave += V.heaveV * dt;

  V.ctl[0] = throttle; V.ctl[1] = brake;
  V.time += dt; V.steps++;
  let ds = V.s - V.lastS; if (ds < -TRK.L / 2) { ds += TRK.L; V.laps++; } else if (ds > TRK.L / 2) { ds -= TRK.L; V.laps--; }
  V.lapS += ds; V.lastS = V.s;
  let off = 0; for (let i = 0; i < 4; i++) if (V.wzone[i] !== ZONE.ASPHALT && V.wzone[i] !== ZONE.KERB && V.wzone[i] !== ZONE.PIT) off++;
  if (off > 0) V.offCount++;
}

// pushes the car out along a contact normal and takes the speed into it. lx, lz = contact point on the car
function vehicleBounce(nx, nz, pen, lx, lz, keep) {
  const V = VEH, c = Math.cos(V.yaw), s = Math.sin(V.yaw);
  V.x += nx * pen; V.z += nz * pen;
  let wvx = V.vx * c - V.vy * s, wvz = V.vx * s + V.vy * c; const vn = wvx * nx + wvz * nz;
  if (vn >= 0) return;
  const tgx = -nz, tgz = nx;
  wvx -= nx * vn * keep; wvz -= nz * vn * keep; const vt = wvx * tgx + wvz * tgz; wvx -= tgx * vt * 0.12; wvz -= tgz * vt * 0.12;
  V.vx = wvx * c + wvz * s; V.vy = -wvx * s + wvz * c;
  const rx = c * lx - s * lz, rz = s * lx + c * lz; V.r += (rx * nz - rz * nx) * (-vn) * 0.35; V.r *= 0.85; V.hits++;
  vehicleDamage(lx, lz, -vn);
}
// building boxes sorted into 32 m cells, rebuilt when the city adds more
const BOXES = { cell: 32, n: -1, map: new Map() };
const boxKey = (gx, gz) => gx * 4096 + gz;
function boxesIndex() {
  const A = ROADS.aabbs, cl = BOXES.cell, map = BOXES.map; map.clear(); BOXES.n = A.length;
  for (const b of A) for (let gx = Math.floor(b[0] / cl); gx <= Math.floor(b[2] / cl); gx++) for (let gz = Math.floor(b[1] / cl); gz <= Math.floor(b[3] / cl); gz++) {
    const k = boxKey(gx, gz), l = map.get(k); if (l) l.push(b); else map.set(k, [b]);
  }
}
function inBuilding(x, z) {
  if (BOXES.n !== ROADS.aabbs.length) boxesIndex();
  const l = BOXES.map.get(boxKey(Math.floor(x / BOXES.cell), Math.floor(z / BOXES.cell)));
  return !!l && l.some(b => x > b[0] && x < b[2] && z > b[1] && z < b[3]);
}
function collideBoxes(cx, cz, lx, lz) {
  if (BOXES.n !== ROADS.aabbs.length) boxesIndex();
  const l = BOXES.map.get(boxKey(Math.floor(cx / BOXES.cell), Math.floor(cz / BOXES.cell))); if (!l) return;
  for (let i = 0; i < l.length; i++) {
    const b = l[i], dl = cx - b[0], dr = b[2] - cx, dt = cz - b[1], db = b[3] - cz;
    if (dl <= 0 || dr <= 0 || dt <= 0 || db <= 0) continue;
    const m = Math.min(dl, dr, dt, db);
    if (m === dl) vehicleBounce(-1, 0, m, lx, lz, 1.25); else if (m === dr) vehicleBounce(1, 0, m, lx, lz, 1.25);
    else if (m === dt) vehicleBounce(0, -1, m, lx, lz, 1.25); else vehicleBounce(0, 1, m, lx, lz, 1.25);
  }
}
// guard rail of the circuit at one corner of the car
function collideRail(cx, cz, lx, lz) {
  _gq[0] = cx; _gq[1] = cz; trackLocateQ(VEH.hint, _gq);
  const d = _gq[3], i0 = _gq[4] | 0, f = _gq[5], i1 = (i0 + 1) % TRK.N, bar = d < 0 ? TRK.barL : TRK.barR;
  const lim = bar[i0] + (bar[i1] - bar[i0]) * f - 0.25, pen = (d < 0 ? -d : d) - lim;
  if (pen <= 0 || pen >= 6) return;
  const tx = TRK.tx[i0] + (TRK.tx[i1] - TRK.tx[i0]) * f, tz = TRK.tz[i0] + (TRK.tz[i1] - TRK.tz[i0]) * f, sg = d < 0 ? 1 : -1;
  vehicleBounce(-tz * sg, tx * sg, pen, lx, lz, 1.25);
}
function vehicleCollide() {
  const V = VEH, P = VP, hasR = typeof ROADS !== 'undefined', onRoad = hasR && roadNear(V.x, V.z, 18);
  // four corners, plus bumper centres so thin boxes cannot slip between them
  for (let k = 0; k < 6; k++) {
    const c = Math.cos(V.yaw), s = Math.sin(V.yaw), lx = k < 2 || k === 4 ? P.front : -P.rear, lz = k > 3 ? 0 : (k & 1) ? P.halfW : -P.halfW;
    const cx = V.x + c * lx - s * lz, cz = V.z + s * lx + c * lz;
    if (hasR && ROADS.aabbs.length) collideBoxes(cx, cz, lx, lz);
    if (k < 4 && !onRoad && !(hasR && roadNear(cx, cz, 12))) collideRail(cx, cz, lx, lz);
  }
  collideWalls();
  if (typeof GS === 'undefined' || !GS.replayOn) collideSolids();
}
