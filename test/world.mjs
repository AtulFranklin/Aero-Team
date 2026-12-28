// world checks without a gpu: road network, junction pads, surface heights, city layout. run: node test/world.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'source', 'js');
const run = (code, name) => vm.runInThisContext(code, name);
const load = f => run(fs.readFileSync(path.join(JS, f), 'utf8'), f);
const files = re => fs.readdirSync(JS).filter(f => re.test(f)).sort();

// ---- stubs ----
const noop = () => {};
const ctx2d = new Proxy({ measureText: t => ({ width: t.length * 10 }), getImageData: (x, y, w, h) => ({ data: new Uint8Array(w * h * 4) }), createLinearGradient: () => ({ addColorStop: noop }) }, { get: (t, k) => k in t ? t[k] : noop, set: () => true });
Object.assign(globalThis, {
  window: globalThis, requestAnimationFrame: noop, addEventListener: noop,
  document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }), getElementById: () => null },
  location: { search: '' }, GPUBufferUsage: { VERTEX: 32, INDEX: 16, UNIFORM: 64, STORAGE: 128, COPY_DST: 8 },
});
globalThis.queueMicrotask = noop;
globalThis.raceOn = () => false; // people walk as on any other day
run('var R = { sun: [-0.83, 0.26, -0.5], families: {}, drawables: [], transparents: [], pending: [], cube: { pos: [0, 0, 0] }, preFrame: [] }; function mkFamily(name) { return R.families[name] = { name, bgl3: {}, pipe: [] }; } var KIND = { GBUF: 0, SHADOW: 1, CUBE: 2 };');
['00_math.js', '01_gpu.js'].forEach(load);
run('G.dev = { createBuffer: d => ({ size: d.size, getMappedRange: () => new ArrayBuffer(d.size), unmap: noop, destroy: noop }), queue: { writeTexture: noop, writeBuffer: noop }, createBindGroup: noop }; mkTex = () => ({ createView: noop }); genMips = noop;'.replaceAll('noop', '(() => {})'));
load('02_mesh.js');
files(/^1\d_/).forEach(load);
load('31_world.js');
files(/^3[456]_/).forEach(load);
load('40_vehicle.js');
load('41_impact.js');

// ---- helpers ----
let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === undefined ? '' : '  ' + info}`); };
const time = (name, code) => { const t = performance.now(); const v = run(code); console.log(`     ${name} ${(performance.now() - t).toFixed(0)} ms`); return v; };

time('track', 'trackBuild()'); time('roads', 'roadsBuild()'); time('heights', 'heightFieldBuild()'); time('zone map', 'worldMapBuild()');
const { ROADS, TRK } = run('({ ROADS, TRK })');

// ---- network ----
const ends = new Map();
ROADS.junctions.forEach((J, j) => J.arms.forEach(a => { if (J.mid === a.ri) return; const k = a.ri + ':' + a.s; ends.set(k, (ends.get(k) || 0) + 1); const r = ROADS.list[a.ri]; if ((a.dir > 0 ? r.j0 : r.j1) !== j) ends.set(k, 9); }));
check('every road end sits on exactly one junction', ends.size === ROADS.list.length * 2 && [...ends.values()].every(n => n === 1), `${ROADS.list.length} roads, ${ROADS.junctions.length} junctions`);
{
  const seen = new Set([0]), stack = [0];
  while (stack.length) for (const a of ROADS.junctions[stack.pop()].arms) { const r = ROADS.list[a.ri]; for (const j of [r.j0, r.j1]) if (!seen.has(j)) { seen.add(j); stack.push(j); } }
  check('network is one piece', seen.size === ROADS.junctions.length);
}
{
  let kMax = 0, slope = 0, tMax = 0;
  for (const r of ROADS.list) for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i], ds = b[5] - a[5], turn = Math.abs(Math.atan2(a[3] * b[4] - a[4] * b[3], a[3] * b[3] + a[4] * b[4]));
    kMax = Math.max(kMax, turn / ds * (r.hw + 2.5)); slope = Math.max(slope, Math.abs(b[1] - a[1]) / ds); tMax = Math.max(tMax, turn);
  }
  check('no fold: offset curve stays under the radius', kMax < 0.75, `worst ${kMax.toFixed(2)}`);
  check('grades are drivable', slope < 0.13, `worst ${(slope * 100).toFixed(1)} %`);
}
for (const J of ROADS.junctions) for (const a of J.arms) {
  if (J.mid === a.ri || J.kind === 'seam') continue;   // tee in the middle of an uncut road, taper on a slope
  const r = ROADS.list[a.ri], p = a.dir > 0 ? r.pts[0] : r.pts[r.pts.length - 1];
  if (Math.abs(p[1] - J.y) > 0.35) check(`arm height at ${J.kind} ${J.x},${J.z}`, false, `${p[1].toFixed(2)} vs ${J.y.toFixed(2)}`);
}

// ---- drawn surface against physics ----
const mb = time('road mesh', 'globalThis.__mb = new MeshBuilder(1 << 16); globalThis.__rs = new RangeSet({}); roadRibbonBuild(__mb, __rs); __mb');
console.log('     road tris', mb.ni / 3);
const roadTris = [];
for (let i = 0; i < mb.ni; i += 3) if (mb.u8[mb.idx[i] * 36 + 28] === 3) roadTris.push([0, 1, 2].map(k => { const o = mb.idx[i + k] * 9; return [mb.f32[o], mb.f32[o + 1], mb.f32[o + 2]]; }));
const area = t => ((t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) - (t[1][2] - t[0][2]) * (t[2][0] - t[0][0])) / 2;
check('all road triangles face up', roadTris.every(t => area(t) < 1e-4));
{
  // rasterise at 0.5 m: a cell covered twice means stacked asphalt
  const cover = new Map(); let twice = 0; const where = new Set(), inside = (t, x, z) => { let s = 0; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0]) > -1e-3) s++; } return s === 0; };
  for (const t of roadTris) {
    const xs = t.map(p => p[0]), zs = t.map(p => p[2]);
    for (let i = Math.ceil(Math.min(...xs) * 2 - 0.37); (i + 0.37) / 2 < Math.max(...xs); i++) for (let j = Math.ceil(Math.min(...zs) * 2 - 0.41); (j + 0.41) / 2 < Math.max(...zs); j++) {
      if (!inside(t, (i + 0.37) / 2, (j + 0.41) / 2)) continue; const k = i * 1e5 + j; if (cover.has(k)) { twice++; where.add(Math.round(i / 40) * 20 + ',' + Math.round(j / 40) * 20); } cover.set(k, 1);
    }
  }
  check('asphalt never overlaps', twice === 0, `${cover.size} cells, ${twice} doubled ${[...where].slice(0, 6).join(' ')}`);
}
run('globalThis.__ground = (x, z) => { VEH.y = 1e3; VEH.hint = -1; VEH.whint.fill(-1); return groundAt(x, z, -1); }');
{
  let worst = 0, at = '';
  for (const t of roadTris) { const c = [0, 1, 2].map(k => (t[0][k] + t[1][k] + t[2][k]) / 3), e = Math.abs(globalThis.__ground(c[0], c[2]) - c[1]); if (e > worst) { worst = e; at = c.map(v => v.toFixed(1)).join(','); } }
  check('physics height equals the drawn road', worst < 0.045, `worst ${(worst * 100).toFixed(1)} cm at ${at}`);
}
{
  // terrain must stay under the asphalt
  let worst = -1, at = ''; const h = run('((x, z) => hfAt(x, z))'), inBox = run('((x, z) => inCityBox(x, z, 1.5))');
  for (const t of roadTris) { const c = [0, 1, 2].map(k => (t[0][k] + t[1][k] + t[2][k]) / 3); if (inBox(c[0], c[2])) continue; const e = h(c[0], c[2]) - c[1]; if (e > worst) { worst = e; at = c.map(v => v.toFixed(1)).join(','); } }
  check('terrain stays below the road', worst < -0.03, `closest ${(worst * 100).toFixed(1)} cm at ${at}`);
}
{
  // terrain grid next to the roads
  let big = 0; run('globalThis.__leaf = []; WORLD.terrain = { add() {}, upload() {}, r: [] };');
  const src = fs.readFileSync(path.join(JS, '31_world.js'), 'utf8'); check('terrain refines by road distance', src.includes('roadBoxDist'));
  const m = time('terrain mesh', '(() => { const up = MeshBuilder.prototype.upload; let keep; MeshBuilder.prototype.upload = function () { keep = this; return {}; }; WORLD.terrain.upload = b => { keep = b; }; terrainBuild(); MeshBuilder.prototype.upload = up; return keep; })()');
  console.log('     terrain tris', m.ni / 3); const q = new Float64Array(6); const near = run('((x, z, q) => roadSampleQ(x, z, q) && q[0] - q[2] < 4 && q[3] !== 1 && q[3] !== 3 ? (q[3] === 4 ? 2 : 1) : 0)');
  for (let i = 0; i < m.ni; i += 3) { const a = m.idx[i] * 9, b = m.idx[i + 1] * 9, c = m.idx[i + 2] * 9, f = m.f32, w = Math.max(f[a], f[b], f[c]) - Math.min(f[a], f[b], f[c]); if (w > 1.01 && w > 0.01 + (near((f[a] + f[b] + f[c]) / 3, (f[a + 2] + f[b + 2] + f[c + 2]) / 3, q) || 1e9)) big++; }
  check('terrain cells are 1 m along country roads, 2 m along suburb streets', big === 0, `${big} coarse`);
}

// ---- city data ----
const C = ROADS.city;
check('city covers 4 times 840 x 600 m', (ROADS.cityBox[2] - ROADS.cityBox[0]) * (ROADS.cityBox[3] - ROADS.cityBox[1]) === 4 * 840 * 600);
check('blocks of many sizes', C.blocks.length > 70 && new Set(C.blocks.map(b => Math.round(b[2] - b[0]) + 'x' + Math.round(b[3] - b[1]))).size > 30, C.blocks.length + ' ' + C.blocks.slice(0, 2).map(b => `${(b[2] - b[0]).toFixed(0)}x${(b[3] - b[1]).toFixed(0)}`).join(' '));
check('crosswalk on every city arm but the brick lanes', C.crosswalks.length === ROADS.junctions.filter(J => J.city).reduce((n, J) => n + J.arms.filter(a => !ROADS.list[a.ri].lane && ROADS.list[a.ri].kind !== 4).length, 0), C.crosswalks.length);
{
  const h = C.home, d = run('districtAt')(h.x, h.z), dist = q => Math.hypot(q.x - h.x, q.z - h.z);
  check('the player starts parked in a free bay downtown', d.kind === 'city' && run('cityMaskAt')(h.x, h.z) === 0 && C.parking.every(q => dist(q) > 5.5) && !C.parking.some(q => { const a = (q.x - h.x) * Math.cos(h.yaw) + (q.z - h.z) * Math.sin(h.yaw); return a > 0 && dist(q) < 12; }), `${d.name} ${h.x.toFixed(0)},${h.z.toFixed(0)}`);
}
check('parked cars stand on asphalt', C.parking.every(p => !run('inCityBox')(p.x, p.z, 0) || run('cityMaskAt')(p.x, p.z) === 0), C.parking.length);
if (run('typeof cityBuild') === 'function') {
  time('city', 'cityBuild()'); console.log('     city tris', JSON.stringify(run('WORLD.stats.tris')));
  const A = ROADS.aabbs; let onRoad = 0, lap = 0;
  for (const b of A) for (let x = b[0]; x <= b[2]; x += 1) for (let z = b[1]; z <= b[3]; z += 1) if (run('cityMaskAt')(x, z) === 0 && !C.floors.some(f => x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1)) onRoad++;
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) if (Math.min(A[i][2], A[j][2]) - Math.max(A[i][0], A[j][0]) > 0.7 && Math.min(A[i][3], A[j][3]) - Math.max(A[i][1], A[j][1]) > 0.7) lap++;
  check('building colliders stay off the streets', onRoad === 0, `${A.length} boxes, ${onRoad} m2 on asphalt`);
  // four times the land for 1.4 times the triangles kept in memory, close detail comes and goes with the camera
  check('driveways are easy to climb', run('ROADS.city.parking.every(p => Math.abs(p.pitch || 0) < 0.16)'));
  check('city fits its triangle budget', ['cityGround', 'cityShell', 'cityMid', 'cityStreet'].reduce((n, k) => n + run('WORLD.stats.tris')[k], 0) < 2.05e6);
  check('buildings do not overlap', lap === 0, lap);
}
// ---- signals ----
{
  // every head looks down the arm it controls and hangs right of its axis
  const heads = run(`(() => {
    const out = [], P = Street.prototype, head = P.head, sign = P.plate; let cur = null;
    P.head = function (axis) { const M = this.b.xf; out.push({ kind: 'signal', x: M[12], z: M[14], fx: M[8], fz: M[10], axis }); };
    P.plate = function (name) { if (name === 'stop') { const M = this.b.xf; out.push({ kind: 'stop', x: M[12], z: M[14], fx: M[8], fz: M[10] }); } };
    trafficLights(new MeshBuilder(1 << 16), () => {}); subSigns(new MeshBuilder(1 << 16), () => {}); P.head = head; P.plate = sign; return out;
  })()`);
  let wrong = 0; const n = { signal: 0, stop: 0 };
  for (const h of heads) {
    n[h.kind]++;
    // the arm this one is for: its traffic runs against the face
    const J = ROADS.junctions.filter(j => h.kind === 'signal' ? j.sig >= 0 : j.sig < 0).reduce((m, j) => Math.hypot(j.x - h.x, j.z - h.z) < Math.hypot(m.x - h.x, m.z - h.z) ? j : m);
    const ok = J.arms.some(a => {
      const f = run('armFrame')(a), px = h.x - J.x, pz = h.z - J.z, right = px * f.tz - pz * f.tx;   // right of the traffic that comes in
      return h.fx * f.tx + h.fz * f.tz > 0.99 && right > 0 && right < f.hw + 3;
    });
    if (!ok) wrong++;
  }
  check('signals and stop signs face oncoming traffic on the right side', wrong === 0 && n.signal > 150 && n.stop > 30, `${n.signal} heads, ${n.stop} stop signs, ${wrong} wrong`);
}
// ---- suburbs ----
{
  time('suburb', 'suburbBuild()'); const S = ROADS.suburb, rect = run('lotRect'), P = run('PLANS'), front = run('garageFront'), q = new Float64Array(6), sample = run('roadSampleQ'), hf = run('hfAt');
  const parts = S.lots.map(l => { const p = P[l.plan], o = [rect(l, l.bx - p.w / 2, l.bx + p.w / 2, -l.set - p.d, -l.set)]; if (p.gw) o.push(rect(l, l.gx - p.gw / 2, l.gx + p.gw / 2, -front(l) - p.gd, -front(l))); return o; });
  // separating axes on two rectangles, shrunk a little
  const apart = (A, B) => [A, B].some(R => [0, 1].some(k => { const ax = R[k + 1][0] - R[k][0], az = R[k + 1][1] - R[k][1], pr = Q => { const v = Q.map(p => p[0] * ax + p[1] * az); return [Math.min(...v), Math.max(...v)]; }, [a0, a1] = pr(A), [b0, b1] = pr(B); return a1 < b0 + 1e-6 || b1 < a0 + 1e-6; }));
  // kerbs, verges and sidewalks show from above and from the road
  const down = run(`(() => { const b = new MeshBuilder(1 << 16), l = new MeshBuilder(1 << 16); subStreetEdges(b, () => {}, l, () => {}); let n = 0;
    for (const m of [b, l]) for (let i = 0; i < m.ni; i += 3) { const p = [0, 1, 2].map(k => m.f32.subarray(m.idx[i + k] * 9, m.idx[i + k] * 9 + 3)); if ((p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]) < -1e-7) n++; } return n; })()`);
  check('kerbs, verges and sidewalks face up', down === 0, down);
  let lap = 0, onRoad = 0, off = 0, plans = new Set();
  S.lots.forEach((l, i) => { plans.add(l.plan);
    for (let k = i + 1; k < S.lots.length; k++) if (Math.hypot(S.lots[k].x - l.x, S.lots[k].z - l.z) < 60 && parts[i].some(A => parts[k].some(B => !apart(A, B)))) lap++;
    for (const A of parts[i]) for (let u = 0; u <= 1; u += 0.25) for (let v = 0; v <= 1; v += 0.25) { const x = A[0][0] + (A[1][0] - A[0][0]) * u + (A[3][0] - A[0][0]) * v, z = A[0][1] + (A[1][1] - A[0][1]) * u + (A[3][1] - A[0][1]) * v; if (sample(x, z, q) && q[0] - q[2] < 5) onRoad++; if (Math.abs(hf(x, z) - l.y) > 0.2) off++; }
  });
  check('suburb houses are many and different', S.lots.length > 350 && plans.size === 6, S.lots.length);
  check('suburb houses keep clear of each other and of the streets', lap === 0 && onRoad === 0, `${lap} overlaps, ${onRoad} points near asphalt`);
  check('suburb houses stand on their ground', off === 0, `${off} points off by more than 20 cm`);
  const near = run('(x, z) => { let m = 0; solidsNear(x, z, () => m++); return m; }'); let bare = 0, inLane = 0;
  for (const [x, z] of run('suburbTrees()')) { sample(x, z, q); if (q[0] - q[2] < 0.6) inLane++; }
  for (const L of [run('SOLID')]) for (let i = 0; i < L.x.length; i++) if (L.kind[i] !== 2 && L.r[i] > 0 && !run('inCityBox')(L.x[i], L.z[i], 0) && sample(L.x[i], L.z[i], q) && q[0] - q[2] < L.r[i] + 0.1) inLane++;
  check('nothing solid stands on the asphalt of the suburbs', inLane === 0, inLane);
  {
    const spots = [[420, -600], [940, -920], [500, -1290], [1435, -600], [1500, -1290], [440, -1700]], tris = spots.map(([x, z]) => { run('nearAt')(x, z); return run('NEAR.tiles.reduce((n, t) => n + (t.rs ? t.rs.r.reduce((m, r) => m + r.count, 0) / 3 : 0), 0)'); });
    check('close detail stays under 900k triangles', Math.max(...tris) < 9e5 && Math.min(...tris) > 2e4, tris.map(t => Math.round(t / 1000) + 'k').join(' '));
    const t0 = performance.now(); let worst = 0, n = 0; run('nearAt')(420, -400);
    for (let z = -400; z > -1400; z -= 0.8) { const t = performance.now(); run('nearAt')(420, z); worst = Math.max(worst, performance.now() - t); n++; }
    console.log(`     detail streaming at 170 km/h: ${((performance.now() - t0) / n).toFixed(2)} ms per frame, worst ${worst.toFixed(1)} ms`);
  }
  let hit = 0; for (const l of S.lots) { const c = rect(l, l.bx, l.bx, -l.set - P[l.plan].d / 2, 0)[0]; if (!run('inBuilding')(c[0], c[1])) hit++; } check('every suburb house is solid', hit === 0, hit);
}
// ---- a car down every street ----
{
  const r = run(`(() => {
    for (const [x, z, k, arch] of [...suburbTrees(), ...cityTrees()]) solidAdd(x, z, TRUNK_R[arch] * k, SOLID_FIRM);
    const V = VEH, bad = [], q = new Float64Array(6); let km = 0, jump = 0, at = '';
    ROADS.list.forEach((r, ri) => {
      if (ri < 5) return;
      for (const dir of r.lane || r.L < 60 ? [1] : [1, -1]) {
        const off = r.lanes[r.lanes.length - 1], n = r.pts.length, P = i => { const p = r.pts[dir > 0 ? i : n - 1 - i]; return [p[0] - p[4] * off * dir, p[2] + p[3] * off * dir]; };
        const a = P(0), b = P(1); vehicleReset(0, 0, 0); V.x = a[0]; V.z = a[1]; V.yaw = Math.atan2(b[1] - a[1], b[0] - a[0]); V.hint = -1; V.whint.fill(-1); for (let k = 0; k < 6; k++) vehicleGround(1); vehicleSavePrev(); V.vx = 6; V.hits = 0;
        let i = 1, prev = V.y;
        for (let step = 0; step < 40000 && i < n; step++) {
          const [tx, tz] = P(i), dx = tx - V.x, dz = tz - V.z; if (Math.hypot(dx, dz) < 5) { i++; continue; }
          const c = Math.cos(V.yaw), s = Math.sin(V.yaw), ang = Math.atan2(-dx * s + dz * c, dx * c + dz * s), v = Math.abs(ang) > 0.25 ? 7 : 13;
          vehicleStep((V.vx < v ? K_W : V.vx > v + 3 ? K_S : 0) | (ang > 0.03 ? K_D : ang < -0.03 ? K_A : 0));
          const d = Math.abs(V.y - prev); if (d > jump) { jump = d; at = r.name + ' ' + V.x.toFixed(0) + ',' + V.z.toFixed(0); } prev = V.y;
        }
        km += r.L / 1000; if (V.hits || i < n) bad.push([r.name, ri, dir, V.hits, i + '/' + n, V.x.toFixed(0) + ',' + V.z.toFixed(0)].join(' '));
      }
    });
    return { km, jump, at, bad };
  })()`);
  check('a car drives every new street without touching anything', r.bad.length === 0, `${r.km.toFixed(1)} km ${r.bad.slice(0, 8).join(' | ')}`);
  check('no steps in the road surface', r.jump < 0.06, `largest ${(r.jump * 100).toFixed(1)} cm per step at ${r.at}`);
}
// ---- pedestrians ----
{
  load('49_peds.js');
  const r = run(`(() => {
    pedsInit(); const P = PEDS, hw = 0.95; VEH.x = 420; VEH.z = -480; VEH.yaw = PI / 2; VEH.vx = 0; let nan = 0, inHouse = 0, hit = 0, red = 0, crossed = 0, off = 0, live = 0, steps = 0;
    for (let k = 0; k < 60 * 240; k++) {
      const t = k / 60; RT[0] = t; VEH.vx = k > 3600 ? 12 : 0; VEH.z += VEH.vx / 60; if (VEH.z > -345) VEH.z = -590; if (k > 9000) VEH.x = 410;   // later laps run along the kerb
      pedsTick(1 / 60); if (k % 20) continue; steps++; live += P.live;
      for (let i = 0; i < P.n; i++) { if (P.loop[i] < 0) continue; if (!(P.x[i] === P.x[i] && P.y[i] === P.y[i])) nan++; const lx = P.z[i] - VEH.z, lz = P.x[i] - VEH.x; if (Math.abs(lx) < 2.2 && Math.abs(lz) < hw) hit++;
        for (const b of ROADS.aabbs) if (P.x[i] > b[0] && P.x[i] < b[2] && P.z[i] > b[1] && P.z[i] < b[3]) inHouse++; if (P.st[i] === PED_CROSS) crossed++; else if (cityMaskAt(P.x[i], P.z[i]) === 0) off++; }
    }
    return { live: live / steps, nan, inHouse, hit, crossed, off: off / live };
  })()`);
  check('people keep walking', r.nan === 0 && r.live > 70 && r.crossed > 50, JSON.stringify(r)); check('nobody walks through houses', r.inHouse < 20); check('nobody stays under the car', r.hit < 12, r.hit); check('people stay on the sidewalk', r.off < 0.03);
}
{
  const r = run(`(() => {
    const P = PEDS, q = new Float64Array(6); VEH.x = 560; VEH.z = -1886; VEH.vx = 0; P.live = 0; let live = 0, off = 0, n = 0, moved = 0;
    for (let k = 0; k < 60 * 60; k++) { RT[0] = k / 60; pedsTick(1 / 60); if (k % 30) continue; n++; for (let i = 0; i < PED_SUBURB; i++) { if (P.loop[i] < 0) continue; live++; roadSampleQ(P.x[i], P.z[i], q); if (q[0] - q[2] < 0.3) off++; moved += Math.hypot(P.vx[i], P.vz[i]); } }
    return { live: live / n, off: off / live, speed: moved / live };
  })()`);
  check('a few people walk the suburb sidewalks', r.live > 6 && r.off < 0.02 && r.speed > 0.6, JSON.stringify(r));
}
console.log(bad ? `${bad} FAILED` : 'WORLD OK'); process.exit(bad ? 1 : 0);
