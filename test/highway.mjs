// highway, river and bridge without a gpu: ground, barriers, water, traffic and race routes. usage: node test/highway.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'source', 'js');
const run = (code, name) => vm.runInThisContext(code, name);
const load = f => run(fs.readFileSync(path.join(JS, f), 'utf8'), f);
delete globalThis.navigator;
run(`
  var window = this, document = { getElementById() { return null; } }, location = { search: '' }, navigator = {};
  var GPUBufferUsage = { VERTEX: 32, INDEX: 16, UNIFORM: 64, STORAGE: 128, COPY_DST: 8 };
  var WORLD = { active: false }, CITY = {}, R = { cam: { pos: [0, 0, 0], fwd: [1, 0, 0] } }, GS = { replayOn: false, ai: false, keys: 0, speed: 0 };
  var CAR_PAINTS = [{ rgb: [1, 0, 0] }], CAR_LIST = ['toro', 'gt8', 'scarlatto', 'kaizen', 'nordring'].map(key => ({ key, name: key }));
  var TCARS = {
    types: [[2.05, 0.89, 2.6], [2.41, 0.92, 2.78], [2.32, 0.94, 2.75], [2.75, 0.98, 3.2], [2.23, 0.97, 2.56], [2.4, 0.98, 2.72], [2.34, 0.99, 2.65], [2.36, 0.97, 2.78], [2.5, 0.96, 2.855]].map(([halfL, halfW, L], i) => ({ halfL, halfW, L, R: 0.33, sport: i > 3, weight: 1 })),
    pool() {}, set() {}, show() {}, place() {}, lights() {}, damage() {}, parkedShow() {}, bakeParked() {},
  };`);
for (const f of ['00_math.js', '01_gpu.js', '10_track.js', '12_roads.js', '13_citygrid.js', '14_suburbs.js', '15_river.js', '16_highway.js', '34_city_b_lots.js', '40_vehicle.js', '41_impact.js', '43_traffic.js', '44_race_a_route.js', '44_race_b_rival.js', '44_race_c_rules.js']) load(f);
run('trackBuild(); roadsBuild(); heightFieldBuild(); trafficInit();');

let bad = 0;
const check = (name, ok, info) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === undefined ? '' : '  ' + info}`);
};
// point of a highway line, d metres right of the middle
run('var _hp = ROADS.hwy.pts, _sp = ROADS.hwySouth.pts; function hwAt(i, d, P = _hp) { const p = P[i]; return [p[0] - p[4] * d, p[1], p[2] + p[3] * d, Math.atan2(p[4], p[3])]; }');

// ---- line ----
{
  const q = run(`(() => { let g = 0, r = 1e9; for (let i = 4; i < _hp.length - 4; i++) { const a = _hp[i - 4], b = _hp[i + 4], ds = b[5] - a[5], k = Math.abs(headTurn(a[3], a[4], b[3], b[4])) / ds; g = Math.max(g, Math.abs(b[1] - a[1]) / ds); if (_hp[i][7] & HW_MEDIAN) r = Math.min(r, 1 / Math.max(k, 1e-9)); } return { g, r, L: _hp[_hp.length - 1][5], span: BRIDGE.L }; })()`);
  check('highway climbs gently and has wide bends', q.g < 0.066 && q.r > 110, `${(q.L / 1000).toFixed(2)} km, grade ${(q.g * 100).toFixed(1)} %, radius ${q.r.toFixed(0)} m, bridge ${q.span.toFixed(0)} m`);
  const qs = run(`(() => { let g = 0, r = 1e9; for (let i = 4; i < _sp.length - 4; i++) { const a = _sp[i - 4], b = _sp[i + 4], ds = b[5] - a[5], k = Math.abs(headTurn(a[3], a[4], b[3], b[4])) / ds; g = Math.max(g, Math.abs(b[1] - a[1]) / ds); if (_sp[i][7] & HW_MEDIAN) r = Math.min(r, 1 / Math.max(k, 1e-9)); } return { g, r, L: _sp[_sp.length - 1][5] }; })()`);
  check('south highway climbs gently and has wide bends', qs.g < 0.066 && qs.r > 110, `${(qs.L / 1000).toFixed(2)} km, grade ${(qs.g * 100).toFixed(1)} %, radius ${qs.r.toFixed(0)} m`);
}
// ---- river ----
{
  const q = run(`(() => {
    let dry = 0, wetRoad = 0, clear = 1e9, water = 0, high = 0, wetTree = 0, step = 0;
    for (let x = 1000; x < 2050; x += 5) for (let z = -260; z < 720; z += 5) { const e = riverEdge(x, z), h = hfAt(x, z); if (e < -3) { water++; if (h > RIVER.y - 0.3) dry++; if (forestAt(x, z) > 0) wetTree++; } if (e > 6 && h < RIVER.y) high++; }
    for (const r of ROADS.list.concat(ROADS.pads)) for (const p of r.pts) if (!(p[7] & HW_DECK) && riverEdge(p[0], p[2]) < 25) wetRoad++;
    for (const [a, z] of [[ROADS.hwy.i0, ROADS.hwy.i1], [ROADS.hwy.j0, ROADS.hwy.j1]]) for (let i = a + 2; i <= z - 2; i++) for (let d = -14; d <= 14; d += 2) { const p = hwAt(i, d); clear = Math.min(clear, p[1] - hfAt(p[0], p[2])); }
    const mid = hwAt((ROADS.hwy.i0 + ROADS.hwy.i1) >> 1, 0);
    // ground beside the deck must not break off
    for (let i = ROADS.hwy.i0; i <= ROADS.hwy.i1; i++) for (const k of [-1, 1]) for (let d = 15; d < 50; d++) { const a = hwAt(i, d * k), b = hwAt(i, (d + 1) * k); step = Math.max(step, Math.abs(hfAt(a[0], a[2]) - hfAt(b[0], b[2]))); }
    return { water, dry, high, wetRoad, wetTree, clear, over: mid[1] - RIVER.y, step };
  })()`);
  check('river lies in its bed', q.water > 1500 && q.dry === 0 && q.high === 0, JSON.stringify([q.water, q.dry, q.high]));
  check('no road and no forest in the water', q.wetRoad === 0 && q.wetTree === 0, `${q.wetRoad} ${q.wetTree}`);
  check('deck is free of ground', q.clear > 1, `closest ${q.clear.toFixed(1)} m, ${q.over.toFixed(0)} m over the water`);
  check('slopes beside the deck are smooth', q.step < 1.6, `steepest ${q.step.toFixed(2)} m per metre`);
}
// ---- barriers ----
{
  // every wall from both sides, slow and flat out, at a shallow and at a steep angle
  const q = run(`(() => {
    const out = { runs: 0, through: 0, jump: 0 }, spots = [200, 420, ROADS.hwy.i0 - 20, ROADS.hwy.i0 + 40, (ROADS.hwy.i0 + ROADS.hwy.i1) >> 1, ROADS.hwy.i1 + 10, 900];
    for (const i of spots) for (const from of [4, -4, 9, -9, 17, -17]) for (const v of [8, 30, 75]) for (const a of [0.15, 0.7, 1.5]) for (const way of [1, -1]) {
      const look = _hp[i][7], deck = look & HW_DECK, rail = look & HW_RAIL; if (Math.abs(from) > 12 && (deck || !rail)) continue;
      const p = hwAt(i, from), to = way * Math.sign(from); vehicleReset(0, 0, 0); vehiclePut(p[0], p[1], p[2], p[3] + a * to); VEH.vx = v; out.runs++; const s0 = Math.sign(from), in0 = Math.abs(from) < 12;
      for (let k = 0; k < 120; k++) { const y = VEH.y; vehicleStep(0); if (!roadSampleQ(VEH.x, VEH.z, _wq) || _wq[3] !== RK.HIGHWAY || !(_wq[4] & HW_MEDIAN)) break; const d = wallSide(VEH.x, VEH.z);
        if (Math.sign(d) !== s0 && Math.abs(d) < 20 || (rail && _wq[4] & HW_RAIL && (Math.abs(d) < 12) !== in0)) { out.through++; out.last = [i, from, v, a, way, k, d.toFixed(1)]; break; }
        if (Math.abs(VEH.y - y) > 1) { out.jump++; out.at = [i, from, v, a, way, k, y, VEH.y]; } }
    }
    return out;
  })()`);
  check('nobody gets through median or rail', q.through === 0 && q.jump === 0 && q.runs > 300, JSON.stringify(q));
  const qs = run(`(() => {
    const out = { runs: 0, through: 0, jump: 0 }, spots = [150, 500, 900, 1350, 1680];
    for (const i of spots) for (const from of [4, -4, 9, -9]) for (const v of [15, 65]) for (const a of [0.25, 1.2]) for (const way of [1, -1]) {
      const p = hwAt(i, from, _sp), to = way * Math.sign(from); vehicleReset(0, 0, 0); vehiclePut(p[0], p[1], p[2], p[3] + a * to); VEH.vx = v; out.runs++; const s0 = Math.sign(from);
      for (let k = 0; k < 100; k++) { const y = VEH.y; vehicleStep(0); if (!roadSampleQ(VEH.x, VEH.z, _wq) || _wq[3] !== RK.HIGHWAY || !(_wq[4] & HW_MEDIAN)) break; const d = wallSide(VEH.x, VEH.z);
        if (Math.sign(d) !== s0 && Math.abs(d) < 20) { out.through++; break; }
        if (Math.abs(VEH.y - y) > 1) out.jump++; }
    }
    return out;
  })()`);
  check('nobody gets through south highway median', qs.through === 0 && qs.jump === 0 && qs.runs > 100, JSON.stringify(qs));
  const under = run(`(() => {
    // drive across the valley under the deck on both shores
    let up = 0, n = 0; for (const u of [0.2, 0.24, 0.8, 0.9]) { const x = BRIDGE.x + BRIDGE.tx * BRIDGE.L * u, z = BRIDGE.z + BRIDGE.tz * BRIDGE.L * u;
      for (let d = -40; d <= 40; d += 0.5) { const px = x - BRIDGE.tz * d, pz = z + BRIDGE.tx * d; if (d === -40) { vehicleReset(0, 0, 0); vehiclePut(px, hfAt(px, pz), pz, 0); } VEH.x = px; VEH.z = pz; for (let k = 0; k < 4; k++) vehicleGround(0.35); n++; if (VEH.y > hfAt(px, pz) + 1) up++; } }
    return [n, up];
  })()`);
  check('a car below the bridge stays below', under[1] === 0, under.join(' '));
}
// ---- water ----
{
  const q = run(`(() => { vehicleReset(0, 0, 0); vehiclePut(1500, RIVER.y - 4, -100, 0); VEH.vx = 20; let t = 0; while (!vehicleSinks(1 / 60) && t < 600) t++; const slow = VEH.vx, back = vehicleResetRoad(); const wet = VEH.wet; vehicleReset(0, 0, 0); return { t, slow, back, wet, dry: vehicleSinks(1 / 60) }; })()`);
  check('deep water gives the car back after a moment', q.t > 40 && q.t < 90 && q.slow < 12 && q.back && !q.dry, JSON.stringify(q));
}
// ---- traffic ----
{
  const q = run(`(() => {
    const T = TRAFFIC, V = VEH, out = {}; T.on = true; T.mode = 1;
    for (const [name, i, P] of [['plain', 470, _hp], ['bridge', 640, _hp], ['taper', 60, _hp], ['link', ROADS.hwy.it, _hp], ['south', 900, _sp], ['westJct', _sp.length - 10, _sp]]) {
      carsClear(); const p = hwAt(i, 60, P); V.x = p[0]; V.z = p[2]; V.y = p[1] - 30; R.cam.pos = [V.x, 12, V.z]; R.cam.fwd = [0, -1, 0]; let n = 0, v = 0, fn = 0, fv = 0, sn = 0, sv = 0, live = 0, off = 0, stuck = 0, wrong = 0;
      for (let k = 0; k < 60 * 240; k++) { RT[0] += 1 / 60; trafficStep(); if (k % 20) continue; live++; for (const c of T.cars) { if (!c.live || c.hit) continue; const P = T.paths[c.path]; if (P.kind !== RK.HIGHWAY) continue; n++; v += c.v; stuck = Math.max(stuck, c.stuck);
        if (!roadSampleQ(c.x, c.z, _wq) || _wq[0] > _wq[2]) off++; else if (_wq[4] & HW_MEDIAN) { const o = _wq[5], d = wallSide(c.x, c.z), g = Math.cos(c.yaw) * ROADS.segs[o + 7] + Math.sin(c.yaw) * ROADS.segs[o + 8]; if (d * g < 1.5 || Math.abs(c.y - _wq[1]) > 0.4) wrong++; if (P.lane && c.s > 120 && P.len - c.s > 200) { if (P.idx === 0) { fn++; fv += c.v; } else if (P.idx === 1) { sn++; sv += c.v; } } } } }
      out[name] = { cars: +(n / live).toFixed(1), kmh: Math.round(v / n * 3.6), fastKmh: fn ? Math.round(fv / fn * 3.6) : 0, slowKmh: sn ? Math.round(sv / sn * 3.6) : 0, off, wrong, stuck: Math.round(stuck) };
    }
    return out;
  })()`);
  check('highway traffic flows on the right side', Object.values(q).every(o => o.cars > 3 && o.kmh > 45 && !o.off && !o.wrong && o.stuck < 40), JSON.stringify(q));
  check('highway left lane 100+ km/h and right lane < 100 km/h on east and south highways', ['plain', 'bridge', 'south'].every(k => q[k].fastKmh >= 100 && q[k].slowKmh > 0 && q[k].slowKmh < 100), JSON.stringify({ plain: q.plain, bridge: q.bridge, south: q.south }));
}
// ---- races ----
{
  const q = run(`(() => {
    let routes = 0, used = 0, bridge = 0, cross = 0, none = 0; const names = new Set();
    for (let k = 0; k < 60; k++) { const p = hwAt(70 + k * 16, k & 1 ? 5.6 : -5.6), r = routeFind(p[0], p[2], p[3] + (k & 1 ? 0 : PI), 900 + k); if (!r) { none++; continue; } routes++; let on = false, over = false;
      for (let i = 0; i < r.n; i++) for (const o of [r.O[i], -r.Lf[i], r.R[i]]) { const x = r.X[i] - r.TZ[i] * o, z = r.Z[i] + r.TX[i] * o; if (!roadSampleQ(x, z, _wq) || _wq[3] !== RK.HIGHWAY) continue; on = true; if (_wq[4] & HW_DECK) over = true;
        if (_wq[4] & HW_MEDIAN) { const s = _wq[5], d = wallSide(x, z) * Math.sign(r.TX[i] * ROADS.segs[s + 7] + r.TZ[i] * ROADS.segs[s + 8]); if (d < 1.2 || d > HW.hw) cross++; } }
      used += on; bridge += over; for (const n of r.places) names.add(n); }
    return { routes, none, used, bridge, cross, places: [...names].filter(n => n === 'East Highway' || n === 'River Bend').length };
  })()`);
  check('races use highway and bridge and keep to their side', q.none === 0 && q.used > 50 && q.bridge > 10 && q.cross === 0 && q.places === 2, JSON.stringify(q));
  const qs = run(`(() => {
    let routes = 0, used = 0, cross = 0, none = 0, shw = 0;
    for (let k = 0; k < 40; k++) { const p = hwAt(70 + k * 40, k & 1 ? 5.6 : -5.6, _sp), r = routeFind(p[0], p[2], p[3] + (k & 1 ? 0 : PI), 700 + k); if (!r) { none++; continue; } routes++; if (r.places.includes('South Highway')) shw++; let on = false;
      for (let i = 0; i < r.n; i++) for (const o of [r.O[i], -r.Lf[i], r.R[i]]) { const x = r.X[i] - r.TZ[i] * o, z = r.Z[i] + r.TX[i] * o; if (!roadSampleQ(x, z, _wq) || _wq[3] !== RK.HIGHWAY) continue; on = true;
        if (_wq[4] & HW_MEDIAN) { const s = _wq[5], d = wallSide(x, z) * Math.sign(r.TX[i] * ROADS.segs[s + 7] + r.TZ[i] * ROADS.segs[s + 8]); if (d < 1.2 || d > HW.hw) cross++; } }
      used += on; }
    return { routes, none, used, cross, shw };
  })()`);
  check('races use south highway and keep to their side', qs.none === 0 && qs.used > 30 && qs.cross === 0 && qs.shw > 30, JSON.stringify(qs));
}
{
  // the same loop as in the game, the player rides along behind the rival
  run(`
    function tick(keys) { const V = VEH, edge = keys & ~GS.keys; GS.keys = raceStep(keys, edge); trafficStep(); VIN.fill(0); vehicleStep(GS.keys); vehicleStep(GS.keys); GS.speed = Math.hypot(V.vx, V.vy); RT[0] += 1 / 60; R.cam.pos = [V.x - Math.cos(V.yaw) * 5, V.y + 2, V.z - Math.sin(V.yaw) * 5]; R.cam.fwd = [Math.cos(V.yaw), 0, Math.sin(V.yaw)]; }
    function escort() { const Q = RV.route, s = Math.max(0, RV.s - 34), V = VEH; V.x = routeVal(Q, Q.X, s); V.z = routeVal(Q, Q.Z, s); V.y = routeVal(Q, Q.Y, s); V.yaw = Math.atan2(routeVal(Q, Q.TZ, s), routeVal(Q, Q.TX, s)); V.vx = RV.u; V.vy = V.r = 0; }
    function onHighway(x, z, y) { if (!roadSampleQ(x, z, _wq) || _wq[3] !== RK.HIGHWAY) return null; return { deck: !!(_wq[4] & HW_DECK), open: !(_wq[4] & HW_MEDIAN), d: wallSide(x, z), dy: Math.abs(y - _wq[1]) }; }
    raceLoad();`);
  const q = run(`(() => {
    const out = { runs: 0, done: 0, road: 0, deck: 0, off: 0, cross: 0, high: 0, hit: 0, top: 0, stand: 0 }; TRAFFIC.mode = 1;
    for (let k = 0; k < 15; k++) { const p = hwAt([470, 600, 690, 150, 900][k % 5], k & 1 ? 5.6 : -5.6); raceQuit(); rivalStop(); carsClear(); GS.keys = 0; vehiclePut(p[0], p[1], p[2], p[3] + (k & 1 ? 0 : PI)); RACE.seed = 40 + k; raceBegin(k % 5, null);
      for (let i = 0; i < 500 && RACE.st !== RS.RUN; i++) tick(0); const Q = RV.route, c = RV.car; out.runs++; let side = 0, t = 0; const was = new Set();
      for (; t < 300 && RV.car && RV.s < Q.finish; t += 1 / 60) { escort(); tick(0); escort(); out.top = Math.max(out.top, RV.u); if (t > 5 && RV.u < 0.5) out.stand += 1 / 60; if (!surfaceIsRoad(c.x, c.z)) { out.off++; roadSampleQ(c.x, c.z, _wq); out.where = [k, RV.s | 0, c.x | 0, c.z | 0, _wq[3], _wq[0].toFixed(1), _wq[2].toFixed(1), RV.u | 0]; }
        const l = onHighway(c.x, c.z, c.y); if (!l) { side = 0; continue; } out.road++; if (l.deck) out.deck++; if (l.dy > 0.5) out.high++; if (l.open) side = 0; else { if (side && Math.sign(l.d) !== side) out.cross++; side = Math.sign(l.d); }
        for (const o of TRAFFIC.cars) if (o !== c && o.live && o.hit && !was.has(o)) { was.add(o); if (Math.hypot(o.x - c.x, o.z - c.z) < 8) out.hit++; } }
      if (RV.s >= Q.finish) out.done++; }
    raceQuit(); return out;
  })()`);
  check('rivals finish races that start on highway and bridge', q.done === q.runs && !q.off && !q.cross && !q.high && q.stand / q.runs < 2, `${q.done} of ${q.runs}, ${(q.road / 60).toFixed(0)} s on the highway, ${(q.deck / 60).toFixed(0)} s on the bridge, up to ${(q.top * 3.6).toFixed(0)} km/h, ${(q.hit / q.runs).toFixed(1)} contacts each ${JSON.stringify(q)}`);
  // two honks beside a sports car of the traffic, on the bridge
  const h = run(`(() => {
    const T = TRAFFIC, out = { ok: 0, n: 0 }; for (const dir of [1, -1]) for (const u of [0.2, 0.5, 0.75]) { raceQuit(); rivalStop(); carsClear(); GS.keys = 0; out.n++;
      const i = Math.round(lerp(ROADS.hwy.i0, ROADS.hwy.i1, u)), x = hwAt(i, 3.8 * dir), y = hwAt(i, 7.4 * dir), p = T.lanes.filter(l => l.kind === RK.HIGHWAY && l.dir === dir && l.idx === 1).sort((a, b) => { const f = l => { pathNearest(l, y[0], y[2]); return _near[0]; }; return f(a) - f(b); })[0];
      vehiclePut(x[0], x[1], x[2], x[3] + (dir < 0 ? PI : 0)); const c = T.cars[0]; carDress(c, RC_FIRST, [1, 0, 0], false); c.x = y[0]; c.z = y[2]; c.yaw = x[3] + (dir < 0 ? PI : 0); c.live = true; carBoard(c, p, pathNearest(p, y[0], y[2])); c.v = 0; carPose(c); carKeep(c); RACE.seed = 70 + out.n;
      for (const k of [0, 0, K_H, 0, 0, K_H]) tick(k); for (let k = 0; k < 500 && RACE.st !== RS.RUN; k++) tick(0);
      if (RACE.st === RS.RUN && RV.car === c && Math.hypot(c.x - VEH.x, c.z - VEH.z) < 6 && Math.abs(c.y - VEH.y) < 0.5) out.ok++; } raceQuit(); return out; })()`);
  check('two honks on the bridge start a race with that car', h.ok === h.n, `${h.ok} of ${h.n}`);
  const w = run(`(() => { const rnd = mkRng(5), L = ROADS.list, out = { n: 0, road: 0, deck: 0 }; for (let k = 0; k < 120; k++) { const r = L[Math.floor(rnd() * L.length)], p = r.pts[Math.floor(rnd() * r.pts.length)]; const Q = routeFind(p[0], p[2], rnd() * TAU, k + 1); if (!Q) continue; out.n++; let a = 0, b = 0; for (let i = 0; i < Q.finish / RT_STEP; i++) { const l = onHighway(Q.X[i], Q.Z[i], 0); if (l) { a = 1; if (l.deck) b = 1; } } out.road += a; out.deck += b; } return out; })()`);
  console.log(`     races from anywhere on the map: ${w.road} of ${w.n} use the highway, ${w.deck} the bridge`);
}
console.log(bad ? `\n${bad} FAILED` : '\nHIGHWAY OK');
process.exit(bad ? 1 : 0);
