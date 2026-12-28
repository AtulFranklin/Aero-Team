// tv camera without a gpu: shots along whole routes, off the road and next to the circuit. usage: node test/tvcam.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'source', 'js');
const run = (code, name) => vm.runInThisContext(code, name);
const load = f => run(fs.readFileSync(path.join(JS, f), 'utf8'), f);
const files = re => fs.readdirSync(JS).filter(f => re.test(f)).sort();
const noop = () => {};
const ctx2d = new Proxy({ measureText: t => ({ width: t.length * 10 }), getImageData: (x, y, w, h) => ({ data: new Uint8Array(w * h * 4) }), createLinearGradient: () => ({ addColorStop: noop }) }, { get: (t, k) => (k in t ? t[k] : noop), set: () => true });
delete globalThis.navigator;
Object.assign(globalThis, {
  noop, window: globalThis, navigator: {}, requestAnimationFrame: noop, addEventListener: noop, queueMicrotask: noop,
  document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }), getElementById: () => null },
  location: { search: '' }, GPUBufferUsage: { VERTEX: 32, INDEX: 16, UNIFORM: 64, STORAGE: 128, COPY_DST: 8 },
});
run(`var R = { sun: [-0.83, 0.26, -0.5], families: {}, drawables: [], transparents: [], pending: [], cube: { pos: [0, 0, 0] }, preFrame: [], casc: { focus: [0, 0, 0] }, cam: { pos: [0, 0, 0], fwd: [1, 0, 0] } };
  function mkFamily(name) { return (R.families[name] = { name, bgl3: {}, pipe: [] }); }
  var KIND = { GBUF: 0, SHADOW: 1, CUBE: 2 }, CAMQ = new Float64Array(8); function setCameraQ() {}`);
['00_math.js', '01_gpu.js'].forEach(load);
run(`G.dev = { createBuffer: d => ({ size: d.size, getMappedRange: () => new ArrayBuffer(d.size), unmap: noop, destroy: noop }), queue: { writeTexture: noop, writeBuffer: noop }, createBindGroup: noop };
  mkTex = () => ({ createView: noop }); genMips = noop;`);
load('02_mesh.js');
files(/^1\d_/).forEach(load);
load('31_world.js');
files(/^3[345]_/).forEach(load);
['40_vehicle.js', '41_impact.js', '43_traffic.js', '44_race_a_route.js', '45_game.js', '45_game_tv.js'].forEach(load);
run('trackBuild(); roadsBuild(); heightFieldBuild(); worldMapBuild(); cityBuild(); suburbBuild(); vegPlace();');

let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info === undefined ? '' : '  ' + info}`); };
console.log(`     ${run('SOLID.x.length')} solids, ${run('ROADS.aabbs.length')} walls, ${run('GS.tvN')} circuit cameras`);

run(`
  // twenty made-up towers are enough to tell the circuit cameras apart
  for (let i = 0; i < 20; i++) { const p = trackPos((i * TRK.L) / 20, TRK.hw + 8, new Float64Array(5)), o = GS.tvN++ * 4; GS.tvData.set([(i * TRK.L) / 20, p[0], p[1] + 5, p[2]], o); }
  function put(x, y, z, yaw, v) { VEH.x = GS.cx = x; VEH.z = GS.cz = z; GS.cy = y; GS.yaw = yaw; VEH.vx = v; GS.speed = Math.abs(v); VEH.hint = -1; groundAt(x, z, -1); }
  var S = null;
  function fresh() { GS.cam = 2; GS.tvCur = -1; GS.panZoom = 0; RT[1] = 1 / 60; S = { shots: [], cuts: 0, frames: 0, hidden: 0, posts: 0, walls: 0, far: 0, bare: 0, ms: 0, worst: 0, len: 0, road: 0, circuit: 0 }; }
  function frame() {
    GS.cut = false; const t = performance.now(); gameCamera(); const ms = performance.now() - t; S.worst = Math.max(S.worst, ms); S.ms += ms; S.frames++; S.len++;
    if (GS.cut) { S.cuts++; S.shots.push(S.len / 60); S.len = 0; }
    if (GS.tvCur === TV_ROAD) S.road++; else S.circuit++;
    const [x, y, z] = CAMQ; if (![...CAMQ].every(Number.isFinite)) S.bare++;
    if (inBuilding(x, z)) S.walls++; S.far = Math.max(S.far, Math.hypot(x - GS.cx, z - GS.cz)); if (!tvSees(x, y, z)) S.hidden++; if (TVR.posts > 3) S.posts++;
  }`);

// ---- races at speed ----
for (const v of [8, 25, 45]) {
  const s = run(`(() => { fresh(); const rnd = mkRng(9), L = ROADS.list;
    for (let k = 0; k < 24; k++) { const r = L[Math.floor(rnd() * L.length)], p = r.pts[Math.floor(rnd() * r.pts.length)], Q = routeFind(p[0], p[2], rnd() * TAU, k + 1); if (!Q) continue; GS.tvCur = -1;
      for (let s = 6; s < Math.min(Q.finish, ${v} * 60); s += ${v} / 60) put(routeVal(Q, Q.X, s), routeVal(Q, Q.Y, s), routeVal(Q, Q.Z, s), Math.atan2(routeVal(Q, Q.TZ, s), routeVal(Q, Q.TX, s)), ${v}), frame(); }
    return S; })()`);
  const q = s.shots.sort((a, b) => a - b), info = `${s.cuts} shots, median ${q[q.length >> 1].toFixed(1)} s, ${q.filter(t => t < 0.7).length} under 0.7 s, hidden ${(100 * s.hidden / s.frames).toFixed(1)} %, behind trees or posts ${(100 * s.posts / s.frames).toFixed(1)} %, farthest ${s.far.toFixed(0)} m, worst ${s.worst.toFixed(1)} ms, mean ${(s.ms / s.frames).toFixed(3)} ms`;
  check(`${(v * 3.6).toFixed(0)} km/h: the car stays in view`, s.hidden / s.frames < 0.05 && !s.walls && !s.bare && s.far < 145 && s.road === s.frames, info);
  check(`${(v * 3.6).toFixed(0)} km/h: shots last`, q[q.length >> 1] > 1.2 && q.filter(t => t < 0.7).length < q.length * 0.1);
}
// ---- standing in the open, and the circuit itself ----
{
  const s = run(`(() => { fresh(); const rnd = mkRng(4); let n = 0; while (n < 300) { const x = lerp(TRK.bx0, TRK.bx1, rnd()), z = lerp(TRK.bz0, TRK.bz1, rnd()); if (inBuilding(x, z)) continue; put(x, hfAt(x, z), z, rnd() * TAU, 0); if (Math.abs(VEH.d) < 45) continue; n++; GS.tvCur = -1; frame(); frame(); } return S; })()`);
  check('parked anywhere: a camera close by', s.hidden / s.frames < 0.15 && !s.bare && s.far < 131 && s.road === s.frames, `hidden ${(100 * s.hidden / s.frames).toFixed(1)} %, farthest ${s.far.toFixed(0)} m`);
  const c = run(`(() => { fresh(); const p = new Float64Array(5); for (let s = 0; s < TRK.L; s += 0.7) { trackPos(s, 0, p); put(p[0], p[1], p[2], Math.atan2(p[4], p[3]), 42); frame(); } return S; })()`);
  check('the circuit keeps its own cameras', c.road === 0 && c.cuts >= 20, `${c.cuts} shots a lap`);
}
console.log(bad ? `\n${bad} TV CHECKS FAILED` : '\nTV OK');
process.exit(bad ? 1 : 0);
