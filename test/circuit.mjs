// the field on the circuit without a gpu: laps, pit stops, passing, the player in the way, crashes, sleep. usage: node test/circuit.mjs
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
  var WORLD = { active: false }, CITY = {}, R = { cam: { pos: [0, 0, 0], fwd: [1, 0, 0] } }, GS = { replayOn: false, ai: false, keys: 0, speed: 0 }, SHOWN = {};
  var CAR_PAINTS = [{ rgb: [1, 0, 0] }, { rgb: [0, 1, 0] }], CAR_LIST = ['toro', 'gt8', 'scarlatto', 'kaizen', 'nordring', 'aurelian', 'kestrel', 'zephyr', 'forro', 'ct3'].map(key => ({ key, name: key }));
  var TCARS = {
    types: [[2.05, 0.89, 2.6], [2.41, 0.92, 2.78], [2.32, 0.94, 2.75], [2.75, 0.98, 3.2], [2.23, 0.97, 2.56], [2.4, 0.98, 2.72], [2.34, 0.99, 2.65], [2.36, 0.97, 2.78], [2.5, 0.96, 2.855], [2.71, 0.98, 3.3], [2.37, 0.94, 2.73], [2.34, 0.98, 2.68], [2.23, 0.97, 2.56], [2.26, 0.96, 2.46]].map(([halfL, halfW, L], i) => ({ halfL, halfW, L, R: 0.33, sport: i > 3, weight: 1 })),
    pool() {}, set() {}, show(k, on) { SHOWN[k] = on; }, place() {}, lights() {}, damage() {}, parkedShow() {}, bakeParked() {},
  };`);
for (const f of ['00_math.js', '01_gpu.js', '10_track.js', '12_roads.js', '13_citygrid.js', '14_suburbs.js', '15_river.js', '16_highway.js', '34_city_b_lots.js', '40_vehicle.js', '41_impact.js', '42_ai.js', '43_traffic.js', '44_race_a_route.js', '44_race_b_rival.js', '44_race_c_rules.js', '46_circuit.js']) load(f);
run('trackBuild(); roadsBuild(); heightFieldBuild(); aiBuild(); trafficInit(); circuitInit(); TRAFFIC.on = true; TRAFFIC.mode = 1;');

let bad = 0;
const check = (name, ok, info) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === undefined ? '' : '  ' + info}`);
};
run(`
  // the player stands somewhere, d metres right of the track axis
  function stand(s, d) { vehicleReset(s, d, 0); VEH.vx = 0; }
  const rail = c => trkAt(c.d < 0 ? TRK.barL : TRK.barR, Math.floor(c.s / TRK.ds) % TRK.N, 0);
  function boxesTouch(a, b) { return boxOverlap(a, b) && OV[0] > 0.12; }`);
{
  const o = run(`(() => {
    const C = CIRCUIT, out = { nan: 0, off: 0, wall: 0, touch: 0, jump: 0, yaw: 0, top: 0, laps: 0, out: [99, 0], stands: [99, 0], stops: 0, passes: 0, lapT: [], spread: [] };
    stand(400, -30); circuitStep(); const last = C.cars.map(() => 0), was = C.cars.map(c => c.pit), t0 = performance.now(), N = 60 * 60 * 14; const gap = new Float64Array(400);
    for (let i = 0; i < N; i++) {
      circuitStep(); const run = C.cars.filter(c => c.pit !== PIT.STAND);
      out.out = [Math.min(out.out[0], run.length), Math.max(out.out[1], run.length)]; out.stands = [Math.min(out.stands[0], C.cars.length - run.length), Math.max(out.stands[1], C.cars.length - run.length)];
      for (const c of C.cars) {
        if (!Number.isFinite(c.x + c.y + c.z + c.yaw + c.drv.u)) out.nan++; if (c.hit) out.hit = (out.hit || 0) + 1;
        const r = fromLine(c.s), step = Math.hypot(c.x - c.px, c.z - c.pz); if (step > c.drv.u / 60 * 1.7 + 0.03) { out.jump++; out.at = [c.k, r | 0, step.toFixed(2), c.drv.u.toFixed(1), c.pit]; } if (Math.abs(wrapPi(c.yaw - c.pyaw)) > 0.12) out.yaw++;
        if (Math.abs(c.d) > TRK.hw - 0.9 && !inPits(c)) { out.off++; out.offAt = [c.k, r | 0, c.d.toFixed(1), c.side.toFixed(1), c.pit]; } if (inPits(c) && r > -74 && r < 202 && c.d < 10.3) out.wall++;
        out.top = Math.max(out.top, c.drv.u); if (was[c.k - TF_MAX] === PIT.IN && c.pit === PIT.STAND) out.stops++; was[c.k - TF_MAX] = c.pit;
        const q = c.k - TF_MAX; if (r > 0 && r < 60 && i - last[q] > 1200) { if (last[q] && !c.pit) out.lapT.push((i - last[q]) / 60); last[q] = i; out.laps++; }
      }
      if (i % 20 === 0) { for (let a = 0; a < C.cars.length; a++) for (let b = a + 1; b < C.cars.length; b++) if (boxesTouch(C.cars[a], C.cars[b])) { out.touch++; out.who = [C.cars[a].k, C.cars[b].k, fromLine(C.cars[a].s) | 0, C.cars[a].d.toFixed(1), C.cars[b].d.toFixed(1), C.cars[a].pit, C.cars[b].pit]; }
for (let a = 0; a < C.cars.length; a++) for (let b = a + 1; b < C.cars.length; b++) { const A = C.cars[a], B = C.cars[b], g = lapGap(A.s, B.s), k = a * 20 + b; if (A.pit || B.pit || Math.abs(g) > 60) { gap[k] = 0; continue; } if (gap[k] * g < 0) out.passes++; if (Math.abs(g) > 3) gap[k] = g; } }
    }
    out.ms = (performance.now() - t0) / N; return out;
  })()`);
  const L = o.lapT;
  check('the field laps for 14 minutes without trouble', !o.nan && !o.off && !o.wall && !o.jump && !o.yaw && !o.hit, JSON.stringify({ ...o, lapT: undefined, spread: undefined }));
  check('cars never drive into each other', o.touch < 6, o.touch);
  check('racing pace', L.length > 15 && Math.min(...L) > 105 && Math.max(...L) < 220 && o.top > 55, `${L.length} laps, ${Math.min(...L).toFixed(0)}..${Math.max(...L).toFixed(0)} s, top ${(o.top * 3.6).toFixed(0)} km/h`);
  check('some race, some stand in the pits, places change', o.out[0] >= 7 && o.out[1] <= 9 && o.stands[0] >= 4 && o.stops > 3 && o.passes > 5, `${o.out} on track, ${o.stops} stops, ${o.passes} changes of place`);
  check('costs next to nothing', o.ms < 0.15, `${o.ms.toFixed(3)} ms per step`);
}
{
  const o = run(`(() => {
    // parked across the racing line on a straight: they go round
    const C = CIRCUIT, out = { hits: 0, passed: 0 }; stand(700, lapVal(AI.line, 700)); const seen = new Set(), before = C.cars.map(c => c.s);
    for (let i = 0; i < 60 * 240; i++) { VEH.vx = VEH.vy = 0; circuitStep(); C.cars.forEach((c, q) => { if (c.hit && !seen.has('h' + q)) { seen.add('h' + q); out.hits++; } if (lapGap(before[q], 700) > 0 && lapGap(before[q], 700) < 60 && lapGap(c.s, 700) <= 0) out.passed++; before[q] = c.s; }); }
    return out;
  })()`);
  check('a player standing on the line is passed, not rammed', o.hits <= 1 && o.passed > 5, JSON.stringify(o));
  const h = run(`(() => {
    // rammed from the side, then left alone
    const C = CIRCUIT, c = C.cars.find(c => !c.pit && c.drv.u > 20), out = {}; stand(3000, -40); R.cam.pos = [c.x - 5, 3, c.z]; R.cam.fwd = [1, 0, 0]; c.hit = true; c.idle = 0; c.vx = Math.cos(c.yaw + 0.5) * 20; c.vz = Math.sin(c.yaw + 0.5) * 20; c.w = 0.6; let t = 0, far = 0;
    while (c.hit && t < 60 * 60) { VEH.vx = 0; circuitStep(); far = Math.max(far, Math.abs(c.d) - rail(c)); t++; if (t === 1200) R.cam.fwd = [-1, 0, 0], R.cam.pos = [c.x - 50, 3, c.z]; } out.t = t / 60; out.d = c.d; out.over = far; for (let i = 0; i < 60 * 25; i++) circuitStep(); out.u = c.drv.u; out.ok = !c.hit && Math.abs(c.d) < TRK.hw || !!c.pit; return out;
  })()`);
  check('a car that was hit slides, stops inside the rails and drives on', h.ok && h.t > 2 && h.t < 40 && h.over < 1.5, JSON.stringify(h));
}
{
  // company: the player drives with real physics and pedals, careful to fast, and looks ahead like the chase camera
  const o = run(`[0.55, 0.7, 0.85, 1].map(share => {
    const C = CIRCUIT, V = VEH, out = { share, sight: new Array(14).fill(0), hits: 0, popped: 0, passes: 0 }, keep = AI.vt; C.on = C.full = false; C.duel = 0; C.cars.forEach(c => (c.hit = false));
    vehicleReset(330, -3, 0); const eye = () => { R.cam.pos = [V.x - Math.cos(V.yaw) * 5.5, V.y + 1.6, V.z - Math.sin(V.yaw) * 5.5]; R.cam.fwd = [Math.cos(V.yaw), 0, Math.sin(V.yaw)]; }; const slow = keep.map(v => v * share), was = new Map(), put = circuitPut; eye(); circuitStep();
    circuitPut = (c, s, u) => { put(c, s, u); if (c.pit) return; const dx = c.x - R.cam.pos[0], dz = c.z - R.cam.pos[2], d = Math.hypot(dx, dz); if (d < 300 && dx * R.cam.fwd[0] + dz * R.cam.fwd[2] > d * 0.5) out.popped++; };
    for (let i = 0; i < 60 * 260; i++) {
      AI.vt = slow; const k = aiKeys(i / 60); AI.vt = keep; vehicleStep(k); vehicleStep(k); eye(); const n0 = V.hits; circuitStep(); if (V.hits > n0) out.hits++;
      if (i < 60 * 15 || C.duel < 4) continue; let n = 0; for (const c of C.cars) { if (c.pit === PIT.STAND) continue; const g = lapGap(V.s, c.s); if (g > -60 && g < 300) n++; if (Math.abs(g) < 40 && Math.abs(g) > 3) { if (was.get(c) * g < 0) out.passes++; was.set(c, g); } else if (Math.abs(g) > 40) was.delete(c); } out.sight[n]++;
    }
    circuitPut = put; const T = out.sight.reduce((a, b) => a + b); out.empty = out.sight[0] / T; out.three = out.sight.slice(3).reduce((a, b) => a + b, 0) / T; out.sight = out.sight.map(x => Math.round((x / T) * 100)).join(' '); return out;
  })`);
  for (const q of o) console.log('     ' + JSON.stringify({ ...q, empty: +q.empty.toFixed(3), three: +q.three.toFixed(2) }));
  check('a player on track always has company', o.every(q => q.empty < 0.05 && q.three > 0.8));
  check('they race the player and rarely touch', o.every(q => q.hits <= 4 && q.passes > 3));
  check('nobody appears out of thin air in front of the camera', o.every(q => q.popped === 0));
}
{
  const o = run(`(() => {
    const C = CIRCUIT, out = {}; VEH.d = 900; circuitStep(); const s = C.cars.map(c => c.s); const t0 = performance.now(); for (let i = 0; i < 20000; i++) circuitStep(); out.ms = (performance.now() - t0) / 20000; out.asleep = !C.on && C.cars.every((c, i) => c.s === s[i] && SHOWN[c.k] === false);
    VEH.d = 300; circuitStep(); out.awake = C.on && C.cars.every(c => SHOWN[c.k]) && C.cars.some((c, i) => c.s !== s[i]) && C.cars.every((c, i) => Math.abs(lapGap(s[i], c.s)) < 3);
    TRAFFIC.mode = 0; circuitStep(); out.off = !C.on && !C.full; TRAFFIC.mode = 1; circuitStep(); out.again = C.on && C.full; TRAFFIC.on = false; circuitStep(); out.menu = !C.on; return out;
  })()`);
  check('sleeps while the player is far away and picks up where it was', o.asleep && o.awake && o.off && o.again && o.menu && o.ms < 0.002, JSON.stringify(o));
}
console.log(bad ? `\n${bad} FAILED` : '\nCIRCUIT OK');
process.exit(bad ? 1 : 0);
