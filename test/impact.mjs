// steering, brakes and what happens when the car hits something. usage: node test/impact.mjs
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
  var WORLD = { active: false }, CITY = {}, R = { cam: { pos: [0, 0, 0], fwd: [1, 0, 0] } }, GS = { replayOn: false, ai: false };
  var CAR_PAINTS = [{ rgb: [1, 0, 0] }], shown = [];
  var TCARS = {
    types: [{ halfL: 2.14, halfW: 0.9, L: 2.62, R: 0.32 }, { halfL: 2.36, halfW: 0.92, L: 2.85, R: 0.33 }],
    pool() {}, set() {}, show() {}, place() {}, lights() {}, bakeParked() {}, damage() {}, parkedShow(p, on) { p.gone = !on; shown.push(on); },
  };`);
for (const f of ['00_math.js', '01_gpu.js', '10_track.js', '12_roads.js', '13_citygrid.js', '14_suburbs.js', '15_river.js', '16_highway.js', '34_city_b_lots.js', '40_vehicle.js', '41_impact.js', '43_traffic.js', '44_race_a_route.js', '44_race_b_rival.js', '44_race_c_rules.js']) load(f);

const out = vm.runInThisContext(`(() => {
  trackBuild(); roadsBuild(); heightFieldBuild(); trafficInit();
  const V = VEH, bad = m => { throw new Error(m); }, log = [];
  // stopping distance from 100 km/h, taped setup against the live one
  const stop = taped => { GS.replayOn = taped; vehicleReset(0, 0, 0); while (V.vx < 100 / 3.6) vehicleStep(K_W); const x = V.x, z = V.z; while (V.vx > 0.3) vehicleStep(K_S); GS.replayOn = false; return Math.hypot(V.x - x, V.z - z); };
  const a = stop(true), b = stop(false), gain = a / b; log.push('stop ' + a.toFixed(1) + ' -> ' + b.toFixed(1) + ' m (x' + gain.toFixed(2) + ')'); if (gain < 1.28 || gain > 1.42) bad('brake gain ' + gain);
  // wheel angle a quarter of a second into a held key
  const lock = (v, taped) => { GS.replayOn = taped; vehicleReset(0, 0, 0); V.vx = v; V.omega.fill(v / VP.R); for (let i = 0; i < 30; i++) { V.vx = v; vehicleStep(K_D); } GS.replayOn = false; return V.steer; };
  const row = [8, 20, 35, 55, 75].map(v => { const o = lock(v, true), n = lock(v, false); return [v, o, n, n / o]; });
  log.push('steer ' + row.map(q => Math.round(q[0] * 3.6) + 'km/h ' + q[1].toFixed(3) + '->' + q[2].toFixed(3)).join(', '));
  if (row[0][3] < 0.95 || row[2][3] > 0.75 || row[4][3] > 0.5) bad('steering calm wrong: ' + JSON.stringify(row));
  // flat out into things standing on a street
  const B = ROADS.city.blocks[0], r = ROADS.list.find(q => q.kind === 1), p = r.pts[0];
  const start = v => { vehicleReset(0, 0, 0); V.x = p[0] + p[3] * 12; V.z = p[2] + p[4] * 12; V.yaw = Math.atan2(p[4], p[3]); V.hint = -1; V.whint.fill(-1); for (let k = 0; k < 6; k++) vehicleGround(1); V.vx = v; V.hits = 0; };
  const ahead = d => [p[0] + p[3] * (12 + d), p[2] + p[4] * (12 + d)];
  const go = n => { for (let i = 0; i < n; i++) { vehicleStep(0); if (i & 1) trafficStep(); if (!Number.isFinite(V.x + V.z + V.vx + V.r)) bad('NaN after hit'); } };
  TRAFFIC.mode = 0; TRAFFIC.on = true;
  start(20); const t = ahead(25); solidAdd(t[0], t[1], 0.25, SOLID_FIRM); go(150);
  const past = (V.x - t[0]) * p[3] + (V.z - t[1]) * p[4]; if (past > -1.5) bad('drove through a tree'); if (!V.hits || damageTotal(V.dmg) < 0.15) bad('tree left no damage'); if (V.dmg[0] < V.dmg[2]) bad('front hit must hurt the front');
  log.push('tree at 72 km/h: damage ' + Math.round(damageTotal(V.dmg) * 100) + '%'); SOLID.r[SOLID.r.length - 1] = -1;
  vehicleReset(0, 0, 0); if (damageTotal(V.dmg)) bad('reset does not repair');
  start(20); const s = ahead(25), q = { v0: 0, v1: 0 }; solidAdd(s[0], s[1], 0.27, SOLID_SOFT, q); go(150); if (!q.gone || V.vx < 15) bad('bin did not give way');
  // parked car wakes up, gets shoved, then goes back once out of sight
  start(18); const c0 = ahead(25), car = { x: c0[0], y: ROADS.cy, z: c0[1], yaw: Math.atan2(p[4], p[3]), type: 1, rgb: [1, 1, 1], gone: false }; solidAdd(car.x, car.z, 2.6, SOLID_PARKED, car); go(200);
  const w = TRAFFIC.cars.find(c => c.parked === car); if (!w || !car.gone) bad('parked car did not wake'); const moved = Math.hypot(w.x - car.x, w.z - car.z); if (moved < 1) bad('parked car did not move'); if (damageTotal(w.dmg) < 0.03 || damageTotal(V.dmg) < 0.05) bad('parked hit left no damage');
  log.push('parked car at 65 km/h: shoved ' + moved.toFixed(1) + ' m, damage ' + Math.round(damageTotal(V.dmg) * 100) + '% / ' + Math.round(damageTotal(w.dmg) * 100) + '%');
  // second one right behind it has to move too
  vehicleReset(1000, 0, 0); go(1500);
  const row2 = [25, 31.5].map(d => { const q = ahead(d), e = { x: q[0], y: ROADS.cy, z: q[1], yaw: Math.atan2(p[4], p[3]), type: 1, rgb: [1, 1, 1], gone: false }; if (d > 25) solidAdd(e.x, e.z, 2.6, SOLID_PARKED, e); return d > 25 ? e : car; });
  start(24); go(240); const m2 = row2.map(e => { const c = TRAFFIC.cars.find(k => k.parked === e); return c ? Math.hypot(c.x - e.x, c.z - e.z) : 0; }); if (m2[1] < 0.4) bad('no chain push: ' + m2);
  log.push('chain at 86 km/h: ' + m2.map(v => v.toFixed(1)).join(' m, ') + ' m');
  vehicleReset(1000, 0, 0); go(1500); if (car.gone) bad('parked car never came back');
  return log.join('\\n     ');
})()`);
console.log('PASS ' + out);
