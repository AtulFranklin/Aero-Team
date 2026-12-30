// street races without a gpu: routes, the rival, the rules and the horn. usage: node test/race.mjs [quick]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'source', 'js');
const run = (code, name) => vm.runInThisContext(code, name);
const load = f => run(fs.readFileSync(path.join(JS, f), 'utf8'), f);
const quick = process.argv.includes('quick');
delete globalThis.navigator;
globalThis.localStorage = { v: {}, getItem: k => localStorage.v[k] ?? null, setItem: (k, v) => (localStorage.v[k] = v) };
run(`
  var window = this, document = { getElementById() { return null; } }, location = { search: '' }, navigator = {};
  var GPUBufferUsage = { VERTEX: 32, INDEX: 16, UNIFORM: 64, STORAGE: 128, COPY_DST: 8 };
  var WORLD = { active: false }, CITY = {}, R = { cam: { pos: [0, 0, 0], fwd: [1, 0, 0] } }, GS = { replayOn: false, ai: false, keys: 0, speed: 0 };
  var CAR_PAINTS = [{ rgb: [1, 0, 0] }], CAR_LIST = ['toro', 'gt8', 'scarlatto', 'kaizen', 'nordring', 'aurelian', 'kestrel', 'zephyr', 'forro', 'ct3'].map(key => ({ key, name: key }));
  var SIZES = [[2.05, 0.89, 2.6, 0.315], [2.41, 0.92, 2.78, 0.325], [2.32, 0.94, 2.75, 0.365], [2.75, 0.98, 3.2, 0.345], [2.23, 0.97, 2.56, 0.324], [2.4, 0.98, 2.72, 0.332], [2.34, 0.99, 2.65, 0.34], [2.36, 0.97, 2.78, 0.35], [2.5, 0.96, 2.855, 0.345], [2.7, 1.0, 3.3, 0.386], [2.38, 0.94, 2.73, 0.33], [2.34, 1.01, 2.68, 0.342], [2.23, 0.97, 2.56, 0.324], [2.26, 0.96, 2.46, 0.342]];
  var TCARS = {
    types: SIZES.map(([halfL, halfW, L, R], i) => ({ halfL, halfW, L, R, sport: i > 3, weight: [5, 6, 5, 3][i] || 1 })),
    pool() {}, set() {}, show() {}, place() {}, lights() {}, damage() {}, parkedShow(p, on) { p.gone = !on; },
    bakeParked(l) { for (const c of l) solidAdd(c.x, c.z, 2.6, SOLID_PARKED, { ...c, type: 1, rgb: [1, 1, 1], gone: false }); },
  };`);
for (const f of ['00_math.js', '01_gpu.js', '10_track.js', '12_roads.js', '13_citygrid.js', '14_suburbs.js', '15_river.js', '16_highway.js', '34_city_b_lots.js', '40_vehicle.js', '41_impact.js', '43_traffic.js', '44_race_a_route.js', '44_race_b_rival.js', '44_race_c_rules.js']) load(f);
run('trackBuild(); roadsBuild(); heightFieldBuild(); trafficInit(); TRAFFIC.on = true; raceLoad();');

// ---- scripted driver: real physics and pedals, follows the racing line, share = tyre grip it dares to use ----
run(`
  var DRIVER = { V: null, side: 0, stood: 0, resets: 0 };
  function driverStart(share) { DRIVER.V = rivalSpeeds(RACE.route, CAR_SPECS[VEH.car], share); DRIVER.side = RC_SLOT - RACE.route.O[2]; DRIVER.stood = DRIVER.resets = 0; }
  function driverSide(u, s, now) {
    const Q = RACE.route; let best = 1e9, pick = 0;
    for (const want of [0, 2, -2, 3.5, -3.5, 5, -5, 7, -7]) {
      let cost = Math.abs(want) * 0.15 + Math.abs(want - DRIVER.side) * 0.2;
      for (let k = 0; k < 12 && cost < best; k++) {
        const t = k * 0.22, at = Math.min(Q.len, s + u * t), o = routeVal(Q, Q.O, at), d = clamp(o + now + clamp(want - now, -4 * t, 4 * t), -routeVal(Q, Q.Lf, at), routeVal(Q, Q.R, at));
        const tx = routeVal(Q, Q.TX, at), tz = routeVal(Q, Q.TZ, at), x = routeVal(Q, Q.X, at) - tz * d, z = routeVal(Q, Q.Z, at) + tx * d;
        for (const c of TRAFFIC.cars) { if (!c.live || Math.hypot(c.x - VEH.x, c.z - VEH.z) > 140) continue; carFuture(c, t); const dx = _fut[0] - x, dz = _fut[1] - z;
          if (Math.abs(dx * tx + dz * tz) < 5.6 && Math.abs(dz * tx - dx * tz) < 2.5) { cost += 20 / (1 + k); k = 99; break; } }
      }
      if (cost < best) { best = cost; pick = want; }
    }
    return [pick, best > 1.8];
  }
  function driverKeys() {
    const Q = RACE.route, V = VEH, P = VP, s = RACE.raw, d = RACE.d, u = Math.hypot(V.vx, V.vy), o = routeVal(Q, Q.O, s);
    let block = false; if (s < 70) DRIVER.side = d - o; else { const [want, stuck] = driverSide(u, s, d - o); block = stuck; DRIVER.side += clamp(want - DRIVER.side, -4 / 60, 4 / 60); }
    const goal = clamp(o + DRIVER.side, -routeVal(Q, Q.Lf, s), routeVal(Q, Q.R, s)), i = routeIdx(Q, s), slope = (Q.O[Math.min(Q.n - 1, i + 2)] - Q.O[Math.max(0, i - 1)]) / 9;
    const head = Math.atan2(Q.TZ[i], Q.TX[i]) + Math.atan(slope), way = V.yaw + (u > 3 ? Math.atan2(V.vy, Math.max(V.vx, 3)) : 0), slip = u > 5 ? Math.atan2(V.vy, Math.max(V.vx, 3)) : 0, slide = Math.sign(slip) * Math.max(0, Math.abs(slip) - 0.04), reach = Math.max(5, u * 0.42), lim = 13.2 / Math.max(1, u * u);
    const k = clamp(routeVal(Q, Q.K, s + 2 + u * 0.16) - (d - goal) / (reach * reach) - (2 * wrapPi(way - head)) / reach, -lim, lim);
    const lock = Math.min(0.6, Math.max(lerp(0.14, 0.05, smooth(15, 58, u)), Math.atan((P.L * 20) / Math.max(u * u, 1)) * 1.45)), wheel = Math.atan(P.L * k) * (1 + u * u * 0.0009) + (k - V.r / Math.max(4, u)) * P.L * 1.1 + slide * 0.6; // steers into a slide
    let v = routeVal(Q, DRIVER.V, s + 2 + u * 0.12); if (block) v = Math.min(v, Math.max(4, u - 6));
    const lat = Math.abs(V.r * u) / (P.mu * 9.81), spin = Math.max(V.slip[2], V.slip[3]);
    VIN[2] = clamp(wheel / lock, -1, 1);
    VIN[0] = u < v - 0.2 ? clamp((v - u) * 0.8, 0, 1) * clamp(1.25 - lat * (P.rwd ? 1 : 0.8) - spin * 0.5, 0.15, 1) : 0;
    VIN[1] = u > v + 0.4 ? clamp((u - v) * 0.25, 0, 1) * clamp(1.5 - lat * 0.8 - Math.abs(V.vy) * 0.05, 0.1, 1) : 0;
    DRIVER.stood = u < 3 || RACE.missed || RACE.lost > 0 ? DRIVER.stood + 1 / 60 : 0;
    if (DRIVER.stood > 2.5) { DRIVER.stood = 0; DRIVER.resets++; raceRespawn(); }
    return K_PAD | K_PADS | (VIN[0] > 0.05 ? K_W : 0) | (VIN[1] > 0.05 && u > 1 ? K_S : 0);
  }
  // one 60 Hz tick of the real loop, keys = what the player holds
  function tick(keys) {
    const V = VEH, edge = keys & ~GS.keys; GS.prevKeys = GS.keys; GS.keys = raceStep(keys, edge); trafficStep(); if (!(GS.keys & K_PAD)) VIN.fill(0); vehicleStep(GS.keys); vehicleStep(GS.keys);
    GS.speed = Math.hypot(V.vx, V.vy); RT[0] += 1 / 60; R.cam.pos = [V.x - Math.cos(V.yaw) * 5, V.y + 2, V.z - Math.sin(V.yaw) * 5]; R.cam.fwd = [Math.cos(V.yaw), 0, Math.sin(V.yaw)];
  }
  function place(x, z, yaw) { vehiclePut(x, groundAt(x, z, -1), z, yaw); }
  function toGrid(idx, x, z, yaw, seed) { raceQuit(); rivalStop(); carsClear(); GS.keys = 0; place(x, z, yaw); RACE.seed = seed; raceBegin(idx, null); for (let i = 0; i < 400 && RACE.st !== RS.RUN; i++) tick(0); }
  // the player is carried along behind the rival, so traffic is there and nobody is in the way
  function escort() { const Q = RV.route, s = Math.max(0, RV.s - 34), V = VEH; V.x = routeVal(Q, Q.X, s); V.z = routeVal(Q, Q.Z, s); V.yaw = Math.atan2(routeVal(Q, Q.TZ, s), routeVal(Q, Q.TX, s)); V.vx = RV.u; V.vy = V.r = 0; }`);

let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === undefined ? '' : '  ' + info}`); };
const mean = a => a.reduce((p, q) => p + q, 0) / a.length;

// ---- routes ----
const N = 200, starts = run(`(() => { const rnd = mkRng(5), L = ROADS.list; return Array.from({ length: ${N} }, () => { const r = L[Math.floor(rnd() * L.length)], p = r.pts[Math.floor(rnd() * r.pts.length)]; return [p[0], p[2], rnd() * TAU]; }); })()`);
globalThis.starts = starts;
{
  const o = run(`(() => {
    const out = { none: 0, len: [], ms: [], twice: 0, off: 0, tight: 1e9, uturn: 0, bent: 0, tail: 1e9, gates: 0, span: 0, near: [], mix: 0, jump: 0 };
    starts.forEach(([x, z, yaw], k) => {
      const t = performance.now(), Q = routeFind(x, z, yaw, k + 1); out.ms.push(performance.now() - t); if (!Q) { out.none++; return; }
      out.len.push(Q.finish); out.near.push(Math.hypot(Q.X[2] - x, Q.Z[2] - z)); out.tail = Math.min(out.tail, Q.len - Q.finish);
      const js = Q.marks.map(m => m.j); if (new Set(js).size !== js.length) out.twice++; if (Q.legs.some((g, i) => i && g.link === Q.legs[i - 1].link)) out.uturn++;
      for (let i = 0; i < Q.n; i++) { const d = Q.O[i]; for (const e of [-0.95, 0.95]) if (!surfaceIsRoad(Q.X[i] - Q.TZ[i] * (d + e), Q.Z[i] + Q.TX[i] * (d + e))) out.off++; out.tight = Math.min(out.tight, 1 / Math.max(1e-6, Math.abs(Q.K[i]))); if (i && Math.abs(Q.Y[i] - Q.Y[i - 1]) > 0.45) out.jump++; }
      const a = routeIdx(Q, Q.finish - 120), b = routeIdx(Q, Q.finish + 20); if (Math.abs(headTurn(Q.TX[a], Q.TZ[a], Q.TX[b], Q.TZ[b])) > 0.2) out.bent++;
      const G = raceGates(Q); if (G[G.length - 1] !== Q.finish || G.some((g, i) => i && g <= G[i - 1])) out.gates++; G.forEach((g, i) => out.span = Math.max(out.span, g - (i ? G[i - 1] : 0)));
      const kinds = new Set(); for (let i = 0; i < Q.finish / RT_STEP; i++) { const D = districtAt(Q.X[i], Q.Z[i]); if (D) kinds.add(D.kind); } if (kinds.size > 1) out.mix++;
    }); return out; })()`);
  check('200 starts all give a route', o.none === 0);
  check('routes are 2 to 4 km', Math.min(...o.len) >= 2000 && Math.max(...o.len) <= 4000, `${Math.min(...o.len).toFixed(0)}..${Math.max(...o.len).toFixed(0)} m, mean ${mean(o.len).toFixed(0)}`);
  check('no junction twice, no way back', !o.twice && !o.uturn);
  check('the car fits on the asphalt all along', o.off === 0, `${o.off} samples off, tightest bend ${o.tight.toFixed(1)} m, ${o.jump} steps`);
  check('finish on a straight with road behind it', !o.bent && o.tail >= 140, `${o.bent} bent, shortest run-out ${o.tail.toFixed(0)} m`);
  check('checkpoints rise and close with the finish', !o.gates && o.span < 520, `longest gap ${o.span.toFixed(0)} m`);
  check('most routes mix city, suburb and country', o.mix > N * 0.9, `${o.mix} of ${N}`);
  check('grid is close to the challenge', o.near.sort((a, b) => a - b)[N >> 1] < 160, `median ${o.near[N >> 1].toFixed(0)} m, worst ${o.near[N - 1].toFixed(0)} m`);
  console.log(`     route search ${mean(o.ms).toFixed(0)} ms, worst ${Math.max(...o.ms).toFixed(0)} ms`);
}

// ---- rival alone on every route, then in traffic ----
const rivalRuns = (count, mode, step) => run(`(() => {
  TRAFFIC.mode = ${mode}; const out = { fail: [], nan: 0, wall: 0, wide: 0, stand: 0, hit: 0, by: CAR_LIST.map(() => []), speed: [], ms: 0, ticks: 0, home: 0 };
  for (let k = 0; k < ${count}; k++) {
    const [x, z, yaw] = starts[(k * ${step}) % starts.length], idx = k % CAR_LIST.length; toGrid(idx, x, z, yaw, k + 1); const Q = RV.route, c = RV.car, was = new Set(); let t = 0;
    const t0 = performance.now();
    for (; t < 400 && RV.car && RV.s < Q.finish; t += 1 / 60) { escort(); tick(0); escort(); out.ticks++;
      if (!Number.isFinite(c.x + c.z + c.yaw + RV.u)) { out.nan++; break; }
      if (inBuilding(c.x + Math.cos(c.yaw) * c.halfL, c.z + Math.sin(c.yaw) * c.halfL)) out.wall++;
      if (!surfaceIsRoad(c.x, c.z)) out.wide++; if (t > 5 && RV.u < 0.5) out.stand += 1 / 60;
      for (const o of TRAFFIC.cars) { if (o !== c && o.live && o.hit && !was.has(o) && Math.hypot(o.x - c.x, o.z - c.z) < 8) out.hit++; if (o.hit) was.add(o); else was.delete(o); } }
    out.ms += performance.now() - t0;
    if (!(RV.s >= Q.finish)) { out.fail.push(k + ' at ' + RV.s.toFixed(0) + ' m'); continue; }
    out.by[idx].push(t); out.speed.push(Q.finish / t);
    raceQuit(); for (let i = 0; i < 2400 && RV.car; i++) { if (i < 600) escort(); tick(0); } if (!RV.car) out.home++; else if (RV.u < 16) out.home++;
  } raceQuit(); return out; })()`);
{
  const n = quick ? 40 : N, o = rivalRuns(n, 0, 1), v = o.speed.map(s => s * 3.6);
  check(`rival alone finishes ${n} routes`, !o.fail.length && !o.nan, o.fail.slice(0, 4).join(', '));
  check('no wall, no grass, never stands', !o.wall && !o.wide && o.stand < 1, `wall ${o.wall}, off asphalt ${o.wide}, standing ${o.stand.toFixed(1)} s`);
  check('average speeds are sane', Math.min(...v) > 85 && Math.max(...v) < 190, `${Math.min(...v).toFixed(0)}..${Math.max(...v).toFixed(0)} km/h, mean ${mean(v).toFixed(0)}`);
  check('rival slows down and leaves afterwards', o.home === n, `${o.home} of ${n}`);
}
{
  const n = quick ? 20 : 60, o = rivalRuns(n, 1, 7);
  check(`rival gets through normal traffic in ${n} races`, o.fail.length === 0 && !o.nan && !o.wall, `${o.fail.join(', ')} ${(o.hit / n).toFixed(2)} contacts and ${(o.stand / n).toFixed(1)} s standing per race`);
  check('contacts with traffic are rare', o.hit / n < 1);
  check('races stay in the time budget', o.ms / o.ticks < 1.5, `${(o.ms / o.ticks).toFixed(3)} ms per tick, two physics steps included`);
}

// ---- rival that cannot move ----
{
  const o = run(`(() => {
    TRAFFIC.mode = 0; const out = {}, c0 = () => RV.car; let t = 0;
    // held against its will: nothing for ten seconds, then back on the road, repaired and off again
    const jam = () => { const c = c0(), x = c.x + 9, z = c.z + 9, yaw = c.yaw + 2; c.dmg.fill(0.8); for (t = 0; t < 14; t += 1 / 60) { c.x = x; c.z = z; c.yaw = yaw; c.vx = c.vz = 0; escort(); tick(0); if (damageTotal(c.dmg) === 0) return true; } return false; };
    toGrid(1, 500, -600, 0, 3); for (let i = 0; i < 600; i++) { escort(); tick(0); } const s = RV.s;
    out.back = jam(); out.time = t > 9.5 && t < 11.5; out.road = surfaceIsRoad(c0().x, c0().z) && Math.abs(RV.s - s) < 20 && RV.u < 1; for (let i = 0; i < 300; i++) { escort(); tick(0); } out.drives = RV.s > s + 40;
    // the player stands on that spot: the other side is used
    jam(); const Q = RV.route; for (let i = 0; i < 300; i++) { escort(); tick(0); } const at = RV.s, me = () => { VEH.x = routeVal(Q, Q.X, RV.s) - routeVal(Q, Q.TZ, RV.s) * RC_SLOT; VEH.z = routeVal(Q, Q.Z, RV.s) + routeVal(Q, Q.TX, RV.s) * RC_SLOT; }; me(); rivalRespawn(RV, c0()); out.side = RV.d < 0 && !boxOverlap(c0(), playerBox());
    // after the race a queue is no reason, a wall is
    RV.cool = true; RV.jam = 0; RV.hold = 0; for (let i = 0; i < 900; i++) rivalJammed(RV, 1 / 60); out.queue = RV.jam === 0; RV.hold = 1e9; let n = 0; while (!rivalJammed(RV, 1 / 60) && n < 900) n++; out.wall = n > 590 && n < 610; raceQuit(); return out; })()`);
  check('a stuck rival is put back after ten seconds', Object.values(o).every(Boolean), Object.entries(o).filter(q => !q[1]).map(q => q[0]).join(' '));
}

// ---- against a scripted driver ----
{
  const spots = [[420, -600], [680, -400], [-150, -1500], [-300, -780], [1500, -900], [800, -1800]];
  globalThis.spots = spots;
  const o = run(`(() => {
    const race = (idx, k, share, alone, rear) => { TRAFFIC.mode = 0; vehicleSetCar(idx); VEH.rwd = rear ?? CAR_SPECS[idx].rwd; toGrid(idx, ...spots[k], k, 11 + k); if (alone === 1) RV.go = false; driverStart(share || 0.8); const Q = RACE.route; let t = 0, me = 0, him = 0;
      for (; t < 260 && !(me && (him || alone === 1)) && !(alone === 2 && him) && RACE.st !== RS.OFF; t += 1 / 60) { if (alone === 2) escort(); tick(alone === 2 || RACE.st !== RS.RUN ? 0 : driverKeys()); if (!me && RACE.done) me = t; if (!him && RV.route === Q && RV.s >= Q.finish) him = t; }
      const r = { me, him, won: RACE.won, gap: RACE.margin, resets: DRIVER.resets }; raceQuit(); return r; };
    return CAR_LIST.map((c, idx) => ({ name: c.name, rival: spots.map((_, k) => race(idx, k, 0, 2).him), fair: spots.map((_, k) => race(idx, k, 0.8, 1).me), best: [[0.75, 0], [0.8, 0], [0.8, 1], [0.9, 0], [0.9, 1], [1, 1]].map(([q, rear]) => spots.map((_, k) => race(idx, k, q, 1, rear).me)).reduce((a, b) => a.map((v, i) => Math.min(v || 1e9, b[i] || 1e9))), duel: spots.map((_, k) => race(idx, k, 0.8)) })); })()`);
  for (const c of o) console.log(`     ${c.name.padEnd(10)} rival ${mean(c.rival).toFixed(1)} s, decent driver ${mean(c.fair).toFixed(1)} s, best of six tries ${mean(c.best).toFixed(1)} s. duels won ${c.duel.filter(d => d.won).length} of 6: ${c.duel.map(d => (d.gap > 0 ? '+' : '') + d.gap.toFixed(0) + ' m').join(', ')}`);
  const lead = mean(o.map(c => mean(c.rival) - mean(c.best)));
  check('every rival can be beaten by a clean run', o.every(c => mean(c.best) < mean(c.rival)), `by ${lead.toFixed(1)} s on average`);
  check('and is no pushover', lead < 9 && o.every(c => mean(c.rival) - mean(c.fair) < 6));
  run('vehicleSetCar(0); VEH.rwd = 0;');
}

// ---- horn ----
{
  const o = run(`(() => {
    const T = TRAFFIC, V = VEH, out = {}; raceQuit(); rivalStop(); carsClear(); T.mode = 1; place(500, -600, 0); for (let i = 0; i < 240; i++) tick(0);
    T.mode = 0; for (const c of T.cars) if (c.live) carHide(c); T.mode = 1;
    const lane = T.lanes.find(p => p.kind === RK.AVENUE && p.len > 90), c = T.cars[0]; carDress(c, RC_FIRST + 3, [1, 0, 0], false); c.path = lane.id; c.s = 40; c.v = 0; pathAt(lane, 40, _tp); c.x = c.fx = _tp[0]; c.z = c.fz = _tp[2]; c.y = 10; const d = pathEndDir(lane, false); c.rx = c.x - d[0] * c.L; c.rz = c.z - d[1] * c.L; c.yaw = Math.atan2(d[1], d[0]);
    const wait = (n, k) => { for (let i = 0; i < n; i++) { RACE.near = null; const e = (k || 0) & ~GS.keys; GS.keys = raceStep(k || 0, e); c.x = _tp[0]; c.z = _tp[2]; } }, honk = () => { wait(4, K_H); wait(4); }, by = m => { V.x = _tp[0] - d[1] * m; V.z = _tp[2] + d[0] * m; };
    const fresh = () => { raceQuit(); GS.keys = 0; wait(130); };
    GS.keys = 0; by(3.4); wait(2); out.prompt = RACE.near === c; honk(); out.one = RACE.st === RS.OFF && RACE.call === c; wait(110); out.late = RACE.call === null; honk(); out.again = RACE.st === RS.OFF;
    fresh(); wait(120, K_H); out.held = RACE.st === RS.OFF; fresh(); honk(); wait(60); honk(); out.two = RACE.st === RS.FADE && RACE.idx === 3 && RACE.foe === c;
    fresh(); by(14); wait(2); out.far = RACE.near === null; honk(); honk(); out.alone = RACE.st === RS.OFF && RACE.lonely; RACE.lonely = false; fresh(); by(3.4); wait(2); honk(); by(30); wait(2); honk(); out.left = RACE.st === RS.OFF; fresh(); return out; })()`);
  check('horn: one tap warns, two in time start, holding or waiting does not', Object.values(o).every(Boolean), Object.entries(o).filter(q => !q[1]).map(q => q[0]).join(' '));
}

// ---- rules ----
{
  const o = run(`(() => {
    const A = RACE, V = VEH, out = {}; TRAFFIC.mode = 1; raceQuit(); rivalStop(); carsClear(); place(500, -600, 0); GS.keys = 0; for (let i = 0; i < 200; i++) tick(0);
    raceBegin(4, null); let n = 0; while (A.st !== RS.COUNT && n++ < 100) tick(K_W); const x = V.x, z = V.z, c = RV.car; let beeps = 0, was = 0, count = 0, rolled = 0;
    out.clear = TRAFFIC.cars.every(o => !o.live || o === c || Math.hypot(o.x - x, o.z - z) > 40); out.side = Math.abs(Math.hypot(c.x - x, c.z - z) - 2 * RC_SLOT) < 0.3; out.asphalt = surfaceIsRoad(x, z) && surfaceIsRoad(c.x, c.z);
    while (A.st === RS.COUNT && count < 600) { VIN[0] = 1; tick(K_W | K_PAD); count++; if (A.beep && !was) beeps++; was = A.beep; rolled = Math.max(rolled, Math.hypot(V.x - x, V.z - z)); }
    out.count = Math.abs(count / 60 - 3 - RC_READY) < 0.1 && beeps === 4; out.locked = rolled < 0.15 && RV.u < 0.2; for (let i = 0; i < 90; i++) tick(K_W); out.go = V.vx > 5 && RV.u > 5; const post = d => { let n = 0; const F = A.route; solidsNear(routeVal(F, F.X, F.finish) - routeVal(F, F.TZ, F.finish) * d, routeVal(F, F.Z, F.finish) + routeVal(F, F.TX, F.finish) * d, i => { if (A.posts.includes(i)) n++; }); return n; }; out.posts = post(roadHalf(A.route, A.route.finish)) > 0 && post(-roadHalf(A.route, A.route.finish)) > 0;
    const Q = A.route, at = (s, d, back) => { place(routeVal(Q, Q.X, s) - routeVal(Q, Q.TZ, s) * d, routeVal(Q, Q.Z, s) + routeVal(Q, Q.TX, s) * d, Math.atan2(routeVal(Q, Q.TZ, s), routeVal(Q, Q.TX, s)) + (back ? PI : 0)); };
    const drive = (s0, s1, d) => { for (let s = s0; s <= s1; s += 1.5) { at(s, d); raceTrack(); } };
    // round the outside of a gate, then R, then through it
    const g = A.gates[0], half = gateHalf(Q, g); drive(A.s, g - 20, 0); drive(g - 20, g + 30, half + 5); out.missed = A.missed && A.gate === 0 && A.s < g; raceRespawn(); out.back = !A.missed && A.s < g && Math.abs(A.d) < 4 && damageTotal(V.dmg) === 0; tick(0); drive(A.s, g + 12, 1); out.gate = A.gate === 1 && A.s > g;
    // a jump across the map does not count
    const s = A.s; at(A.gates[3], 0); raceTrack(); out.jump = Math.abs(A.s - s) < 1 || A.s <= A.gates[1]; at(s, 0); for (let i = 0; i < 40; i++) { V.x += 1.5; V.z += 1.5; raceTrack(); } for (let i = 0; i < 100; i++) raceTrack(); out.lost = A.lost > 1.5; raceRespawn(); out.found = A.lost === 0;
    at(A.s, 0, true); V.vx = 12; for (let i = 0; i < 70; i++) raceTrack(); out.wrong = A.wrong > 1; raceRespawn();
    // traffic keys and the pool leave the rival alone
    trafficMode(0); out.modeOff = c.live && RV.car === c; for (let i = 0; i < 60; i++) tick(0); trafficMode(2); for (let i = 0; i < 120; i++) tick(0); out.modeBusy = c.live && RV.car === c && c.race;
    // win, lose, records
    localStorage.v = {}; raceLoad(); drive(A.s, Q.finish - 3, 0); while (A.gate < A.gates.length - 1) { A.gate++; } A.missed = false; A.s = A.raw = Q.finish - 4; at(Q.finish - 4, 0); raceTrack(); at(Q.finish + 1, 0); raceRun(); out.win = A.st === RS.OVER && A.won && A.margin > 0; out.record = JSON.parse(localStorage.v['aero-races']).nordring.join() === '1,0';
    for (let i = 0; i < 60 * (RC_CARD + 1); i++) tick(0); out.over = A.st === RS.OFF;
    toGrid(1, 500, -600, 0, 3); RV.s = A.route.finish + 1; const e = RV.car; e.x = routeVal(A.route, A.route.X, RV.s); e.z = routeVal(A.route, A.route.Z, RV.s); raceRun(); out.second = A.foeDone && A.st === RS.RUN && A.margin < -1000; let w = 0; while (A.st === RS.RUN && w++ < 60 * 40) tick(0); out.lose = A.st === RS.OVER && !A.won && Math.abs(w / 60 - RC_LATE) < 1 && raceRecord(1).join() === '0,1';
    toGrid(2, 500, -600, 0, 4); raceQuit(); out.quit = A.st === RS.OFF && !A.route && A.posts.every(i => SOLID.r[i] < 0) && RV.cool && raceRecord(2).join() === '0,0'; trafficOn(false); out.off = !RV.car && TRAFFIC.cars.every(o => !o.live); trafficOn(true);
    raceQuit(); toGrid(0, 500, -600, 0, 5); raceBegin(3, null); for (let i = 0; i < 40; i++) tick(0); out.rematch = RACE.idx === 3 && TRAFFIC.cars.filter(o => o.race).length === 1; raceQuit(); return out; })()`);
  check('rules: grid, countdown, gates, resets, win, loss, records, quitting', Object.values(o).every(Boolean), Object.entries(o).filter(q => !q[1]).map(q => q[0]).join(' '));
}
console.log(bad ? `\n${bad} RACE CHECKS FAILED` : '\nRACE OK');
process.exit(bad ? 1 : 0);
