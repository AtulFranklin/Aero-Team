// traffic check: lane graph is connected and ten minutes of driving stay clean. usage: node test/traffic.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'source', 'js');
const load = f => vm.runInThisContext(fs.readFileSync(path.join(JS, f), 'utf8'), { filename: f });
delete globalThis.navigator;
vm.runInThisContext(`
  var window = this, document = { getElementById() { return null; } }, location = { search: '' }, navigator = {};
  var GPUBufferUsage = { VERTEX: 32, INDEX: 16, UNIFORM: 64, STORAGE: 128, COPY_DST: 8 };
  var CAR_PAINTS = [{ rgb: [1, 0, 0] }], WORLD = { active: false }, R = { cam: { pos: [0, 0, 0], fwd: [1, 0, 0] } }, GS = {};
  var TCARS = {
    types: [{ halfL: 2.14, halfW: 0.9, L: 2.62, R: 0.32 }, { halfL: 2.36, halfW: 0.92, L: 2.85, R: 0.33 }, { halfL: 2.31, halfW: 0.94, L: 2.7, R: 0.35 }, { halfL: 2.5, halfW: 0.97, L: 3.0, R: 0.34 }, { halfL: 2.34, halfW: 0.98, L: 2.65, R: 0.34, sport: true }, { halfL: 2.5, halfW: 0.96, L: 2.86, R: 0.35, sport: true }],
    pool() {}, set() {}, show() {}, place() {}, lights() {}, bakeParked() {}, damage() {}, parkedShow() {},
  };`);
for (const f of ['00_math.js', '01_gpu.js', '10_track.js', '12_roads.js', '13_citygrid.js', '14_suburbs.js', '15_river.js', '16_highway.js', '34_city_b_lots.js', '40_vehicle.js', '41_impact.js', '43_traffic.js', '44_race_a_route.js', '44_race_b_rival.js', '44_race_c_rules.js']) load(f);

const out = vm.runInThisContext(`(() => {
  trackBuild(); roadsBuild(); trafficInit();
  const T = TRAFFIC, V = VEH, bad = m => { throw new Error(m); };
  if (!T.ready) bad('no lanes');
  const dead = T.lanes.filter(p => p.gate), city = T.lanes.filter(p => p.kind === RK.AVENUE || p.kind === RK.SIDE || p.kind === RK.SUBURB);
  // turning circles bring cars back on the other side
  let circles = 0; ROADS.junctions.forEach((j, ji) => { if (j.kind !== 'end') return; circles++; const g = T.groups[ji];
    if (g.length !== 1 || T.paths[g[0].a].ri !== T.paths[g[0].b].ri) bad('no way back at a turning circle');
    for (let i = 1; i < g[0].n; i++) if (Math.hypot(g[0].X[i] - g[0].X[i - 1], g[0].Z[i] - g[0].Z[i - 1]) > 3) bad('turning circle jumps');
    for (let i = 0; i < g[0].n; i++) if (Math.hypot(g[0].X[i] - j.x, g[0].Z[i] - j.z) > j.hw - 0.9 && i > 1 && i < g[0].n - 2) bad('turning circle over the kerb'); });
  if (city.some(p => p.gate)) bad('dead end inside the city: ' + JSON.stringify(city.filter(p => p.gate).slice(0, 4).map(p => [p.ri, p.dir, p.idx, p.to])));
  // city lanes reach each other. a couple may only be fed from out of town
  const seen = new Set([city[0].id]), q = [city[0].id];
  while (q.length) for (const c of T.paths[q.pop()].next) { const b = T.paths[c].b; if (!seen.has(b)) { seen.add(b); q.push(b); } }
  const lost = city.filter(p => !seen.has(p.id)).length; if (lost > 3) bad(lost + ' of ' + city.length + ' city lanes unreachable');
  for (const p of T.paths) for (const v of [...p.X, ...p.Y, ...p.Z]) if (!Number.isFinite(v)) bad('bad path point');
  // park the player inside a block in the middle of town and let it run
  const B = ROADS.city.blocks[ROADS.city.blocks.length >> 1]; V.x = (B[0] + B[2]) / 2; V.z = (B[1] + B[3]) / 2; V.y = ROADS.cy; T.mode = 2; T.on = true; R.cam.pos = [V.x, 12, V.z];
  let racers = 0, dist = 0, live = 0, red = 0, close = 0, still = 0, overlap = 0, worst = 0, n = 0; const N = 60 * 600, t0 = Date.now();
  for (let i = 0; i < N; i++) {
    RT[0] = i / 60; const was = T.cars.map(c => c.live && T.paths[c.path].lane ? c.path : -1); trafficStep();
    for (const c of T.cars) {
      if (!c.live) continue; if (!Number.isFinite(c.x + c.z + c.v + c.yaw)) bad('NaN at ' + i);
      dist += c.v / 60; const p = T.paths[c.path];
      if (was[c.k] >= 0 && !p.lane) { const j = ROADS.junctions[p.j]; if (signalState(j, p.ew, RT[0]) === 2 && signalState(j, p.ew, RT[0] - 1.5) === 2) red++; }
      if (c.stuck > worst) worst = c.stuck;
    }
    if (i % 30 === 0) { const L = T.cars.filter(c => c.live); live += L.length; n++; if (L.filter(c => c.type > 3 && Math.hypot(c.x - V.x, c.z - V.z) < 440).length > 1) racers++;
      for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) { const A = L[a], B = L[b], dx = B.x - A.x, dz = B.z - A.z, lx = dx * Math.cos(A.yaw) + dz * Math.sin(A.yaw), lz = -dx * Math.sin(A.yaw) + dz * Math.cos(A.yaw), par = Math.abs(Math.cos(A.yaw - B.yaw)); if (Math.abs(lz) < (par > 0.8 ? 1.5 : 1.0) && Math.abs(lx) < (par > 0.8 ? A.halfL + B.halfL : A.halfL) - 0.3) overlap++; } }
  }
  const mean = live / n, kmh = dist / (mean * N / 60) * 3.6, ms = (Date.now() - t0) / N;
  if (T.busy.some(b => b < 0)) bad('negative hold count');
  if (red > 3) bad(red + ' red lights run'); if (overlap > 3) bad(overlap + ' overlaps'); if (mean < 40) bad('only ' + mean.toFixed(1) + ' cars'); if (kmh < 12) bad('gridlock, mean ' + kmh.toFixed(1) + ' km/h'); if (worst > 90) bad('stuck for ' + worst.toFixed(0) + ' s');
  if (racers < n * 0.9) bad('sports cars near the player only ' + Math.round(racers / n * 100) + '% of the time');
  // ten quiet minutes between the houses: fewer cars, none lost in a cul-de-sac
  const c0 = ROADS.junctions.find(j => j.kind === 'end'); carsClear(); T.mode = 1; V.x = c0.x + 40; V.z = c0.z + 40; R.cam.pos = [V.x, 12, V.z];
  let quiet = 0, m = 0, turned = 0, off = 0; for (let i = 0; i < 60 * 600; i++) { RT[0] += 1 / 60; trafficStep();
    if (i % 30) continue; m++; for (const c of T.cars) { if (!c.live) continue; quiet++; const p = T.paths[c.path]; if (!p.lane && ROADS.junctions[p.j].kind === 'end') turned++; if (c.stuck > 90) bad('stuck in the suburbs'); if (!inCityBox(c.x, c.z, 0) && !(roadSampleQ(c.x, c.z, _rq) && _rq[0] < _rq[2])) off++; } }
  if (!turned) bad('nobody used a turning circle'); if (off) bad('car beside the road'); if (quiet / m > 34) bad('suburb too busy: ' + quiet / m);
  return circles + ' turning circles, suburb ' + (quiet / m).toFixed(1) + ' cars, racers near ' + Math.round(racers / n * 100) + '%, ' + T.lanes.length + ' lanes, ' + (T.paths.length - T.lanes.length) + ' curves, ' + dead.length + ' gates, ' + mean.toFixed(1) + ' cars at ' + kmh.toFixed(1) + ' km/h, longest stop ' + worst.toFixed(0) + ' s, ' + ms.toFixed(3) + ' ms per step';
})()`);
console.log('PASS ' + out);
