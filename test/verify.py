#!/usr/bin/env python3
"""Comprehensive offline verification suite for Aero Team (source/ + index.html)."""
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'


# node stand-in for jsc: same load() / print() in one shared global scope
NODE_SHIM = """const fs = require('fs'), vm = require('vm');
globalThis.print = console.log; globalThis.drainMicrotasks = () => process._tickCallback(); globalThis.load = f => vm.runInThisContext(fs.readFileSync(f, 'utf8'), f);
delete globalThis.navigator; delete globalThis.URLSearchParams;
load(process.argv[2]);"""


def run_jsc(code: str) -> str:
  with tempfile.NamedTemporaryFile('w', suffix='.js', encoding='utf-8') as tf:
    tf.write(code)
    tf.flush()
    cmd = [JSC, tf.name] if os.path.exists(JSC) else ['node', '-e', NODE_SHIM, '--', 'shim', tf.name]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
      raise AssertionError(f'js run failed (rc={res.returncode}):\nSTDOUT:\n{res.stdout[-3000:]}\nSTDERR:\n{res.stderr[-3000:]}')
    return res.stdout.strip()


def test_build_and_branding():
  print('[1/7] Building index.html (--min) & verifying offline bundle + branding...')
  res = subprocess.run([sys.executable, os.path.join(ROOT, 'build.py'), '--min'], capture_output=True, text=True)
  assert res.returncode == 0, f'build failed: {res.stderr}'
  html_path = os.path.join(ROOT, 'index.html')
  size = os.path.getsize(html_path)
  assert 100_000 < size < 2_097_152, f'index.html size out of budget: {size}'
  with open(html_path, 'r', encoding='utf-8') as f:
    html = f.read()
  assert '<script src=' not in html.lower(), 'External <script src> found'
  assert '<link ' not in html.lower(), 'External <link> found'
  assert 'http://' not in html and 'https://' not in html, 'External HTTP/HTTPS URL found in bundle'
  for forbidden in ('Uno com escada', 'UNO-1996', 'FIAT', 'Mille EP', 'ESCADAS ALUMINAR', 'CIRCUITO SERRA DA MATA'):
    assert forbidden not in html, f'Legacy reference string leftover: {forbidden}'
  for expected in ('Aero Team', 'Toro V10 Stradale', 'AERO V10', 'aerov10'):
    assert expected in html, f'Missing branding token: {expected}'
  lic = open(os.path.join(ROOT, 'LICENSE.md'), 'r', encoding='utf-8').read()
  assert 'PolyForm Noncommercial License 1.0.0' in lic and 'ViktorKav' in lic, 'LICENSE.md notice incomplete'
  print(f'      PASS ({size / 1024:.1f} KiB, zero external links, branding clean)')
  return html


def test_bundle_syntax(html: str):
  print('[2/7] Verifying compiled JS bundle syntax in JavaScriptCore (--min & dev)...')
  m = re.search(r'<script>\n(.*)\n</script>', html, re.S)
  assert m, 'Missing injected script block in index.html'
  run_jsc(f'if (false) {{\n{m.group(1)}\n}}')
  # Also verify unminified build syntax cleanly
  with tempfile.NamedTemporaryFile('w', suffix='.html', encoding='utf-8') as out_f:
    r = subprocess.run([sys.executable, os.path.join(ROOT, 'source', 'build.py'), '--out', out_f.name], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    raw_html = open(out_f.name, 'r', encoding='utf-8').read()
    m2 = re.search(r'<script>\n(.*)\n</script>', raw_html, re.S)
    assert m2
    run_jsc(f'if (false) {{\n{m2.group(1)}\n}}')
  print('      PASS (minified + unminified bundles parse cleanly)')


def test_wgsl_preprocessor_and_safety():
  print('[3/7] Verifying all WGSL shaders (preprocessing, smoothstep, pow, includes)...')
  wgsl_dir = os.path.join(ROOT, 'source', 'wgsl')
  wgsl_files = sorted(f[:-5] for f in os.listdir(wgsl_dir) if f.endswith('.wgsl'))
  assert len(wgsl_files) >= 40, f'Expected >=40 WGSL modules, got {len(wgsl_files)}'
  # Static safety check on literal smoothstep(a, b, x) where numeric a >= b
  for name in wgsl_files:
    src = open(os.path.join(wgsl_dir, f'{name}.wgsl'), 'r', encoding='utf-8').read()
    for a, b in re.findall(r'smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,', src):
      assert float(a) < float(b), f'{name}.wgsl invalid smoothstep({a}, {b})'
    assert not re.search(r'\bpow\(\s*-', src), f'{name}.wgsl negative literal pow() base'
  # Test wgslPP across key shader entry combinations using jsc
  out = run_jsc(f"""
  var window = this, document = {{ getElementById(){{ return null; }} }};
  class URLSearchParams {{ has(){{return false;}} get(){{return null;}} }}
  var location = {{ search: '' }}, navigator = {{}};
  var GPUBufferUsage = {{ VERTEX:32, INDEX:16, UNIFORM:64, STORAGE:128, COPY_DST:8 }};
  load({repr(os.path.join(ROOT, 'source/js/00_math.js'))});
  load({repr(os.path.join(ROOT, 'source/js/01_gpu.js'))});
  const WGSL = {{}};
  """ + '\n'.join(f'WGSL[{name!r}] = {open(os.path.join(wgsl_dir, name + ".wgsl")).read()!r};' for name in wgsl_files) + """
  load(""" + repr(os.path.join(ROOT, 'source/js/20_renderer.js')) + """);
  const combos = [
    ['mat_car', Object.assign({ PASS_GBUF: 1 }, SH_DEFS)],
    ['mat_car', Object.assign({ PASS_SHADOW: 1 }, SH_DEFS)],
    ['mat_car', Object.assign({ PASS_GBUF: 1, PARKED: 1 }, SH_DEFS)],
    ['glass', Object.assign({ GLASS_MUL: 1 }, SH_DEFS)],
    ['glass', Object.assign({ GLASS_ADD: 1 }, SH_DEFS)],
    ['light', Object.assign({ SSR: 1 }, SH_DEFS)],
    ['final', SH_DEFS],
    ['taa', SH_DEFS],
    ['veg_grass', Object.assign({ PASS_GBUF: 1 }, SH_DEFS)],
    ['mat_track', Object.assign({ PASS_GBUF: 1 }, SH_DEFS)],
    ['mat_props', Object.assign({ PASS_GBUF: 1 }, SH_DEFS)],
    ['mat_city', Object.assign({ PASS_GBUF: 1 }, SH_DEFS)],
    ['particles', SH_DEFS],
    ['skid', SH_DEFS],
  ];
  for (const [nm, defs] of combos) {
    const code = wgslPP(nm, defs);
    if (code.includes('#include') || code.includes('#ifdef')) throw new Error('Unresolved directive in ' + nm);
    if (!code.startsWith('diagnostic(off, derivative_uniformity);')) throw new Error('Missing diagnostic header in ' + nm);
  }
  print('COMBOS_OK=' + combos.length);
  """)
  assert 'COMBOS_OK=14' in out
  print(f'      PASS ({len(wgsl_files)} WGSL modules, 14 pipeline variants verified)')


def test_car_geometry():
  print('[4/7] Verifying car models: bounds, closed shells, wheels, budgets, traffic bodies...')
  own = [f for f in sorted(os.listdir(os.path.join(ROOT, 'source/js'))) if re.match(r'(23_forward|30_car_|41_impact|43_traffic_cars)', f)]
  src = '\n'.join(open(os.path.join(ROOT, 'source/js', f), encoding='utf-8').read() for f in own) + open(os.path.join(ROOT, 'source/wgsl/mat_car.wgsl'), encoding='utf-8').read()
  brands = r'lamborghini|gallardo|huracan|mustang|\bford\b|ferrari|nissan|gt-?r\b|skyline|\bbmw\b|porsche|\baudi\b|pirelli|michelin|p-zero'
  hit = re.search(brands, src, re.I)
  assert not hit, f'real brand in car sources: {hit.group(0)}'
  loads = 'var HF = { x0: -1200, z0: -1200, w: 2400, h: 2400 };\n' + '\n'.join(f"load({os.path.join(ROOT, 'source/js', f)!r});" for f in own)
  out = run_jsc(f"""
  var window = this, noop = () => {{}};
  var document = {{ createElement(){{ return {{ width:0, height:0, getContext(){{ return new Proxy({{ getImageData(x,y,w,h){{ return {{ data: new Uint8Array(w*h*4) }}; }} }}, {{ get(t,k){{ return k in t ? t[k] : noop; }}, set(){{ return true; }} }}); }} }}; }} }};
  class URLSearchParams {{ has(){{return false;}} get(){{return null;}} }}
  var location = {{ search: '' }}, navigator = {{}};
  var GPUBufferUsage = {{ VERTEX:32, INDEX:16, UNIFORM:64, STORAGE:128, COPY_DST:8 }};
  var KIND = {{ GBUF:0, SHADOW:1, CUBE:2 }}, R = {{ families:{{}}, drawables:[], transparents:[] }};
  function mkFamily(n,o){{ return {{ name:n, bgl3:{{}}, pipe:[] }}; }}
  class MeshSet {{ constructor(){{this.items=[];}} add(m,slot){{ m.slot=slot; this.items.push(m); }} draw(){{}} }}
  class RangeSet {{ constructor(){{this.r=[];}} add(mb,i0){{ this.r.push([i0, mb.ni]); }} upload(mb){{ this.mb = mb; }} draw(){{}} }}
  const _objs = [];
  function objSlot(){{ const id=_objs.length; _objs.push({{ m:m4(), pm:m4(), p:new Float32Array(16) }}); return id; }}
  function objModel(id){{ return _objs[id].m; }} function objPrev(id){{ return _objs[id].pm; }} function objParams(id){{ return _objs[id].p; }}
  load({repr(os.path.join(ROOT, 'source/js/00_math.js'))});
  load({repr(os.path.join(ROOT, 'source/js/01_gpu.js'))});
  G.dev = {{ queue:{{ writeTexture(){{}} }}, createBindGroup(){{ return {{}}; }} }};
  mkTex = () => ({{ createView(){{}} }}); genMips = () => {{}}; mkBuf = () => ({{}});
  load({repr(os.path.join(ROOT, 'source/js/02_mesh.js'))});
  MeshBuilder.prototype.upload = function(){{ return {{ mb:this, vb:this, ib:{{}}, count:this.ni, bounds:this.bounds() }}; }};
  {loads}
  mkFwdFamily = () => ({{}});
  for (const b of BUILD) b();
  // key, wheelbase, nose, tail, width, height, wheel radius, track
  const LINEUP = [['toro', 2.560, 2.23, -2.12, 1.90, 1.165, 0.324, 1.58], ['gt8', 2.720, 2.38, -2.40, 1.92, 1.38, 0.332, 1.605], ['scarlatto', 2.650, 2.34, -2.21, 1.95, 1.21, 0.340, 1.66], ['kaizen', 2.780, 2.34, -2.36, 1.90, 1.37, 0.350, 1.60], ['nordring', 2.855, 2.30, -2.50, 1.89, 1.39, 0.345, 1.61], ['aurelian', 3.300, 2.535, -2.70, 1.97, 1.61, 0.386, 1.68], ['kestrel', 2.730, 2.195, -2.38, 1.84, 1.40, 0.330, 1.585], ['zephyr', 2.680, 2.34, -2.215, 1.96, 1.17, 0.342, 1.67], ['forro', 2.560, 2.23, -2.12, 1.90, 1.165, 0.324, 1.58], ['ct3', 2.460, 2.26, -2.26, 1.93, 1.272, 0.342, 1.55]];
  const near = (a, b, tol, what) => {{ if (Math.abs(a - b) > tol) throw new Error(what + ': ' + a.toFixed(3) + ' expected ' + b); }};
  // hits of a ray along one axis with front facing triangles, a closed car stops every ray through its silhouette
  const rays = (m, ax, dir, pts) => {{
    const u = ax === 0 ? 2 : 0, v = ax === 1 ? 2 : 1, f = m.f32, hit = new Uint8Array(pts.length), any = new Uint8Array(pts.length);
    for (let t = 0; t < m.ni; t += 3) {{
      const a = m.idx[t] * 9, b = m.idx[t + 1] * 9, c = m.idx[t + 2] * 9, au = f[a + u], av = f[a + v], bu = f[b + u], bv = f[b + v], cu = f[c + u], cv = f[c + v];
      const lu = Math.min(au, bu, cu), hu = Math.max(au, bu, cu), lv = Math.min(av, bv, cv), hv = Math.max(av, bv, cv), den = (bv - cv) * (au - cu) + (cu - bu) * (av - cv); if (Math.abs(den) < 1e-12) continue;
      const n = (f[b + (ax + 1) % 3] - f[a + (ax + 1) % 3]) * (f[c + (ax + 2) % 3] - f[a + (ax + 2) % 3]) - (f[b + (ax + 2) % 3] - f[a + (ax + 2) % 3]) * (f[c + (ax + 1) % 3] - f[a + (ax + 1) % 3]);
      for (let i = 0; i < pts.length; i++) {{ const p = pts[i][0], q = pts[i][1]; if (p < lu || p > hu || q < lv || q > hv) continue; const w0 = ((bv - cv) * (p - cu) + (cu - bu) * (q - cv)) / den, w1 = ((cv - av) * (p - cu) + (au - cu) * (q - cv)) / den; if (w0 < -1e-6 || w1 < -1e-6 || w0 + w1 > 1.000001) continue; any[i] = 1; if (n * dir > 0) hit[i] = 1; }}
    }}
    let bad = 0; for (let i = 0; i < pts.length; i++) if (any[i] && !hit[i]) bad++; return bad;
  }};
  const summary = [];
  if (CAR_LIST.length !== 10 || CAR !== CAR_LIST[0] || CAR.name !== 'Toro V10 Stradale') throw new Error('car list order');
  LINEUP.forEach((L, i) => {{
    if (carSelect(i) !== i || CAR_IDX !== i) throw new Error('carSelect ' + i);
    const C = CAR_LIST[i], S = C.spec, body = C.set.items[0], M = body.mb, bb = body.bounds, sh = carShape(S);
    if (C.key !== L[0]) throw new Error('order: ' + C.key);
    // painted shell only, wings and mirrors reach further
    near(Math.max(...[0.25, 0.3, 0.35, 0.4, 0.5, 0.6, 0.7].map(y => carHit(sh.f, 0, y, 0, 1, 0, 0, 2, [0, 0, 0]))), L[2], 0.03, C.key + ' nose'); near(bb.min[0], L[3], 0.03, C.key + ' tail');
    let w = 0, h = 0; for (let x = -2; x < 2; x += 0.05) {{ for (let y = 0.3; y < 0.9; y += 0.05) if (sh.f(x, y, 0) < 0) w = Math.max(w, carHit(sh.f, x, y, 0, 0, 0, 1, 0.9, [0, 0, 0])); h = Math.max(h, 0.42 + carHit(sh.f, x, 0.42, 0, 0, 1, 0, 0.7, [0, 0, 0])); }}
    near(w * 2, L[4], 0.06, C.key + ' width'); near(h - (S.drop || 0), L[5], 0.03, C.key + ' height');
    if (bb.min[1] < 0.07) throw new Error(C.key + ' scrapes the ground: ' + bb.min[1]);
    near(C.wheelR, L[6], 1e-6, 'wheel radius'); C.hubs.forEach((q, k) => {{ near(q[0], (k < 2 ? 1 : -1) * L[1] / 2, 1e-6, 'hub x'); near(q[1], L[6], 1e-6, 'hub y'); near(q[2], (k & 1 ? 1 : -1) * L[7] / 2, 1e-6, 'hub z'); }});
    const fw = C.set.items[1].bounds, rw = C.set.items[5].bounds; near(fw.max[1], L[6], 0.002, 'tyre radius'); if (rw.max[2] < fw.max[2] + 0.004) throw new Error(C.key + ' wheels not staggered');
    if (C.tris > 162000) throw new Error(C.key + ' over budget: ' + C.tris);
    if (!(C.hood[0] > 0 && C.hood[1] > 0.9)) throw new Error('hood camera');
    // no see-through: from the front, rear, sides and above every covered ray must meet a front face (glass counts)
    const all = new MeshBuilder(1 << 17); all.append(M); all.append(C.glass.items[0].vb); const g = (a0, a1, b0, b1, n) => {{ const r = []; for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) r.push([lerp(a0, a1, (p + 0.37) / n), lerp(b0, b1, (q + 0.41) / n)]); return r; }};
    const bad = [rays(all, 0, 1, g(-0.9, 0.9, 0.16, 1.1, 40)), rays(all, 0, -1, g(-0.9, 0.9, 0.16, 1.1, 40)), rays(all, 2, 1, g(-2.1, 2.1, 0.16, 1.1, 40)), rays(all, 2, -1, g(-2.1, 2.1, 0.16, 1.1, 40)), rays(all, 1, 1, g(-2.1, 2.1, -0.85, 0.85, 40))];
    if (Math.max(...bad) > 6) throw new Error(C.key + ' open shell, rays without a front face: ' + bad);
    for (let v = 0; v < M.nv * 9; v++) if (v % 9 < 3 && !Number.isFinite(M.f32[v])) throw new Error('NaN vertex');
    summary.push(C.key + ' ' + Math.round(C.tris / 1000) + 'k');
  }});
  for (let i = 0; i < CAR_PAINTS.length; i++) {{ CAR.setPaint(i); for (const c of CAR_LIST) if (c.paintIdx !== i) throw new Error('Paint failed ' + i); }}
  if (carSelect(11) !== 1 || carSelect(-1) !== 9) throw new Error('carSelect wrap');
  CAR.setPaint(0); carSelect(0); const p = objParams(CAR.slotBody); CAR.place(m4(), CAR_Z4, CAR_Z4); if (p[7] !== 1 || Math.abs(p[4] - CAR_PAINTS[0].rgb[0]) > 1e-6) throw new Error('paint not in object params');
  // traffic
  TCARS.pool(6); for (let i = 0; i <= TC_TAXI; i++) TCARS._need(i); const nd = R.drawables.length; TCARS.pool(6); if (TCARS.cars.length !== 6 || R.drawables.length !== nd) throw new Error('traffic pool');
  if (TCARS.types.map(t => t.name).join() !== 'hatch,sedan,suv,van,toro,gt8,scarlatto,kaizen,nordring,aurelian,kestrel,zephyr,forro,ct3') throw new Error('traffic types'); if (TCARS.types.map(t => t.weight).join('') !== '56531111111111' || TCARS.types.filter(t => t.sport).length !== 10) throw new Error('traffic weights');
  TCARS.near.forEach((m, i) => {{ const sp = i > 3 && i < TC_TAXI; if (m.count / 3 > (sp ? 14000 : 9300) || TCARS.far[i].count / 3 > (sp ? 4200 : 2700)) throw new Error('traffic budget ' + i + ': ' + m.count / 3 + ' ' + TCARS.far[i].count / 3); }});
  TCARS.types.forEach((t, i) => {{ const b = TCARS.near[i].bounds; near(Math.max(b.max[0], -b.min[0]), t.halfL, 0.06, t.name + ' length'); near(b.max[1], t.h, 0.06, t.name + ' height'); near(b.min[1], 0, 0.01, t.name + ' ground'); }});
  TCARS.set(2, 1, 0.8, 0.4, 0.02, true); TCARS.show(2, true); TCARS.place(2, m4(), 1, 0.1); TCARS.lights(2, 1, 1); if (TCARS.cars[2].mesh !== TC_TAXI) throw new Error('taxi mesh');
  const lot = []; for (let i = 0; i < 13; i++) lot.push({{ x: i * 6, y: 0, z: 10, yaw: 0.3, seed: i * 77 }});
  const pk = TCARS.bakeParked(lot); 
  if (pk.cars.length !== 13 || pk.runs.reduce((s, r) => s + r.n, 0) !== 13 || pk.data.byteLength !== 13 * 32) throw new Error('parked instances');
  pk.runs.forEach(r => {{ for (let i = r.first; i < r.first + r.n; i++) {{ const c = pk.cars[i]; if (c.type !== r.type || c.slot !== i || Math.hypot(c.x - r.x, c.z - r.z) + 2.6 > r.rad || Math.abs(pk.data[i * 8 + 5] - c.rgb[0]) > 1e-6) throw new Error('parked run'); }} if (pk.meshes[r.type].count / 3 > 4200) throw new Error('parked body over budget'); }});
  G.dev.queue.writeBuffer = () => {{}}; TCARS.parkedShow(pk.cars[4], false); if (pk.data[33] > -999 || !pk.cars[4].gone) throw new Error('parked car stays'); TCARS.parkedShow(pk.cars[4], true); if (pk.data[33] !== pk.cars[4].y) throw new Error('parked car lost');
  print(summary.join(', ') + ', traffic ' + TCARS.near.map(m => Math.round(m.count / 300) / 10 + 'k').join('/') + ', parked ' + Math.round(pk.cars.reduce((s, c) => s + pk.meshes[c.type].count, 0) / 39));
  """)
  assert 'toro' in out
  print(f'      PASS ({out})')


def test_v10_awd_physics_and_replay():
  print('[5/7] Verifying V10/V8 physics, AWD/RWD, open-world roads/city, and 60s replay...')
  out = run_jsc(f"""
  const noop = () => {{}};
  var window = this, queueMicrotask = noop, requestAnimationFrame = noop;
  var document = {{ createElement(){{ return {{ width:0, height:0, getContext(){{ return new Proxy({{ measureText(){{return{{width:10}};}} , getImageData(x,y,w,h){{ return {{ data: new Uint8Array(Math.max(1,w*h)*4) }}; }} }}, {{ get(t,k){{ return k in t ? t[k] : noop; }} }}); }} }}; }} }};
  class URLSearchParams {{ has(){{return false;}} get(){{return null;}} }}
  var location = {{ search: '' }}, navigator = {{}};
  var GPUBufferUsage = {{ VERTEX:32, INDEX:16, UNIFORM:64, STORAGE:128, COPY_DST:8 }};
  var R = {{ sun:[0.4,0.7,0.5], families:{{}}, drawables:[], preFrame:[], transparents:[], cube:{{ pos:[0,0,0] }} }};
  function mkFamily(n,o){{ return {{ name:n, bgl3:{{}} }}; }}
  class RangeSet {{ constructor(){{this.items=[];}} add(m,i0,id,d){{this.items.push({{m,i0,id,d}});}} upload(){{}} draw(){{}} }}
  var WORLD = {{ stats: {{ tris: 0 }} }}, PROPS = {{ railD: () => 0 }};
  load({repr(os.path.join(ROOT, 'source/js/00_math.js'))});
  load({repr(os.path.join(ROOT, 'source/js/01_gpu.js'))});
  G.dev = {{ createBuffer(d){{ return {{ size:d.size, getMappedRange(){{ return new ArrayBuffer(d.size); }}, unmap(){{}} }}; }}, createTexture(){{ return {{ createView(){{}} }}; }}, queue:{{ writeTexture(){{}} }}, createBindGroup(){{ return {{}}; }} }};
  mkTex = () => ({{ createView(){{}} }}); genMips = () => {{}};
  load({repr(os.path.join(ROOT, 'source/js/02_mesh.js'))});
  load({repr(os.path.join(ROOT, 'source/js/10_track.js'))});
  load({repr(os.path.join(ROOT, 'source/js/12_roads.js'))});
  load({repr(os.path.join(ROOT, 'source/js/13_citygrid.js'))});
  load({repr(os.path.join(ROOT, 'source/js/14_suburbs.js'))});
  load({repr(os.path.join(ROOT, 'source/js/15_river.js'))});
  load({repr(os.path.join(ROOT, 'source/js/16_highway.js'))});
  load({repr(os.path.join(ROOT, 'source/js/11_worldmap.js'))});
  {''.join(f'load({os.path.join(ROOT, "source/js", f)!r});' for f in sorted(os.listdir(os.path.join(ROOT, 'source/js'))) if f.startswith('34_city'))}
  load({repr(os.path.join(ROOT, 'source/js/40_vehicle.js'))});
  load({repr(os.path.join(ROOT, 'source/js/41_impact.js'))});
  var GS = {{ replayOn: false, ai: false }};
  load({repr(os.path.join(ROOT, 'source/js/42_ai.js'))});
  load({repr(os.path.join(ROOT, 'source/js/46_replay_data.js'))});
  trackBuild(); roadsBuild(); heightFieldBuild(); worldMapBuild(); aiBuild(); cityBuild();
  if (TRK.L < 6200 || TRK.hw < 6.8) throw new Error('Circuit not doubled to ~6.4 km: L=' + TRK.L + ' hw=' + TRK.hw);
  if (WM.zw > 8192 || WM.zh > 8192) throw new Error('WorldMap exceeds 8192 WebGPU texture limit: ' + WM.zw + 'x' + WM.zh);
  if (ROADS.aabbs.length < 300) throw new Error('Expected a full city of building colliders, got ' + ROADS.aabbs.length);
  // Rest stability
  vehicleReset(0, 0, 0);
  for (let i = 0; i < 600; i++) vehicleStep(0);
  if (Math.hypot(VEH.vx, VEH.vy) > 0.01) throw new Error('Car crept at rest');
  // Sprint 0-100, 0-200, top speed & 100->0 braking
  vehicleReset(0, 0, 0);
  let t100 = 0, t200 = 0, topKmh = 0;
  for (let i = 0; i < 3600; i++) {{
    if (VEH.s > 170) {{ VEH.x -= TRK.tx[0]*180; VEH.z -= TRK.tz[0]*180; VEH.hint = -1; VEH.whint.fill(-1); vehicleGround(1); }}
    vehicleStep(K_W);
    const k = VEH.vx * 3.6; if (k > topKmh) topKmh = k;
    if (!t100 && k >= 100) t100 = (i + 1) * PHYS_DT;
    if (!t200 && k >= 200) t200 = (i + 1) * PHYS_DT;
    if (VEH.rpm > 8600) throw new Error('RPM exceeded redline: ' + VEH.rpm);
  }}
  if (t100 < 2.2 || t100 > 3.9 || topKmh < 300) throw new Error('Perf fail: t100=' + t100 + ' top=' + topKmh);
  // Brake from ~100 km/h
  vehicleReset(0, 0, 0);
  for (let i = 0; i < 600 && VEH.vx * 3.6 < 100; i++) vehicleStep(K_W);
  const bx0 = VEH.x, bz0 = VEH.z;
  for (let i = 0; i < 600 && VEH.vx > 0.2; i++) vehicleStep(K_S);
  const brkDist = Math.hypot(VEH.x - bx0, VEH.z - bz0);
  if (brkDist > 36) throw new Error('Braking distance too long: ' + brkDist);
  // Decode & verify recorded 60s replay (AWD default)
  const B64C = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function atob_(s){{ let r='',i=0; s=s.replace(/=/g,''); while(i<s.length){{ const a=B64C.indexOf(s[i++]),b=B64C.indexOf(s[i++]),c=B64C.indexOf(s[i++]),d=B64C.indexOf(s[i++]); r+=String.fromCharCode((a<<2)|(b>>4)); if(c>=0)r+=String.fromCharCode(((b&15)<<4)|(c>>2)); if(d>=0)r+=String.fromCharCode(((c&3)<<6)|d); }} return r; }}
  const bin = atob_(REPLAY_B64); let n = 0; for (let i = 1; i < bin.length; i += 2) n += bin.charCodeAt(i);
  const rep = new Uint8Array(n); let o = 0; for (let i = 0; i < bin.length; i += 2) {{ const k = bin.charCodeAt(i), c = bin.charCodeAt(i + 1); for (let q = 0; q < c; q++) rep[o++] = k; }}
  VEH.laps = 0; VEH.hits = 0; vehicleReset(TRK.L + TRK.startS, TRK.startD, 0);
  GS.replayOn = true;
  for (let i = 0; i < rep.length; i++) {{ vehicleStep(rep[i]); vehicleStep(rep[i]); }}
  GS.replayOn = false;
  if (VEH.hits !== 0 || VEH.laps < 2) throw new Error('Replay crash or incomplete full lap: hits=' + VEH.hits + ' laps=' + VEH.laps);
  const repLaps = VEH.laps, repHits = VEH.hits;
  // RWD against AWD on the Toro: rear wheelspin on launch, zero front drive slip, higher corner-exit yaw under throttle
  VEH.rwd = 1; vehicleReset(0, 0, 0);
  let t100Rwd = 0, rSlipPk = 0, fSlipLaunch = 0;
  for (let i = 0; i < 1200 && !t100Rwd; i++) {{
    vehicleStep(K_W);
    if (i < 120) {{ fSlipLaunch = Math.max(fSlipLaunch, VEH.slip[0], VEH.slip[1]); rSlipPk = Math.max(rSlipPk, VEH.slip[2], VEH.slip[3]); }}
    if (VEH.vx * 3.6 >= 100) t100Rwd = (i + 1) * PHYS_DT;
  }}
  if (!(t100Rwd > t100 && t100Rwd < 4.5)) throw new Error('RWD 0-100 out of expected range vs AWD: awd=' + t100 + ' rwd=' + t100Rwd);
  if (rSlipPk < 0.25 || fSlipLaunch > 0.02) throw new Error('RWD launch slip mismatch: f=' + fSlipLaunch + ' r=' + rSlipPk);
  const cornYaw = (isRwd) => {{
    VEH.rwd = isRwd ? 1 : 0; vehicleReset(0, 0, 0);
    for (let i = 0; i < 240; i++) vehicleStep(K_W);
    let pkR = 0;
    for (let i = 0; i < 120; i++) {{ vehicleStep(K_W | K_D); pkR = Math.max(pkR, Math.abs(VEH.r)); }}
    return pkR;
  }};
  const awdYaw = cornYaw(false), rwdYaw = cornYaw(true);
  if (!(rwdYaw > awdYaw * 1.12)) throw new Error('RWD oversteer yaw not distinct from AWD: awd=' + awdYaw + ' rwd=' + rwdYaw);
  // GT8 physics check (7500 RPM redline, 0-100)
  vehicleSetCar(1); VEH.rwd = 1; vehicleReset(0, 0, 0);
  let stg100 = 0, stgTop = 0;
  for (let i = 0; i < 3600; i++) {{
    if (VEH.s > 170) {{ VEH.x -= TRK.tx[0]*180; VEH.z -= TRK.tz[0]*180; VEH.hint = -1; VEH.whint.fill(-1); vehicleGround(1); }}
    vehicleStep(K_W);
    const k = VEH.vx * 3.6; if (k > stgTop) stgTop = k;
    if (!stg100 && k >= 100) stg100 = (i + 1) * PHYS_DT;
    if (VEH.rpm > 7700) throw new Error('GT8 RPM exceeded 7500 redline: ' + VEH.rpm);
  }}
  if (stg100 < 3.5 || stg100 > 5.5 || stgTop < 260) throw new Error('GT8 perf out of range: 0-100=' + stg100 + ' top=' + stgTop);
  // 0-100 and top speed of the three newer cars, soft springs and drag must not stick to the next car
  const sprint = idx => {{
    vehicleSetCar(idx); VEH.rwd = CAR_SPECS[idx].rwd; vehicleReset(0, 0, 0); let t = 0, top = 0;
    for (let i = 0; i < 4800; i++) {{ if (VEH.s > 170) {{ VEH.x -= TRK.tx[0]*180; VEH.z -= TRK.tz[0]*180; VEH.hint = -1; VEH.whint.fill(-1); vehicleGround(1); }} vehicleStep(K_W); const k = VEH.vx * 3.6; top = Math.max(top, k); if (!t && k >= 100) t = (i + 1) * PHYS_DT; if (VEH.rpm > CAR_SPECS[idx].redline + 100) throw new Error('over redline, car ' + idx); }}
    return [t, top];
  }};
  const newer = [[5, 4.4, 6.5, 230], [6, 4, 6, 230], [7, 2.8, 4.2, 300], [9, 2.9, 4.8, 295]].map(([i, lo, hi, top]) => {{ const [t, v] = sprint(i); if (t < lo || t > hi || v < top) throw new Error('car ' + i + ' perf out of range: 0-100=' + t + ' top=' + v); return t.toFixed(2) + 's/' + v.toFixed(0); }});
  vehicleSetCar(5); vehicleSetCar(1); if (VP.soft !== 1 || VP.cdA !== VP_BASE.cdA) throw new Error('limousine setup leaks into the next car');
  VEH.rwd = 1;
  // Open-world drive: Exit Track Gate 1 (s=322) -> Downtown Boulevards -> West Countryside Loop -> Re-enter Track Gate 3 (s=6245)
  VEH.rwd = 0; vehicleReset(305, -2, 0);
  const wps = [];
  const pushRoad = (rIdx) => {{ const pts = ROADS.list[rIdx].pts; for (let i = 3; i < pts.length; i += 8) wps.push([pts[i][0], pts[i][2]]); wps.push([pts[pts.length-1][0], pts[pts.length-1][2]]); }};
  pushRoad(0); wps.push([420, -600], [180, -600]); pushRoad(2); pushRoad(3);
  const pEnd = new Float64Array(5); trackPos(6320, 0, pEnd); wps.push([pEnd[0], pEnd[2]]);
  const rq = new Float64Array(4);
  let wpIdx = 0, maxDy = 0, prevY = VEH.y, roadTicks = 0, cityTicks = 0; VEH.hits = 0;
  for (let step = 0; step < 30000 && wpIdx < wps.length; step++) {{
    const [tx, tz] = wps[wpIdx], dx = tx - VEH.x, dz = tz - VEH.z;
    if (Math.hypot(dx, dz) < 12) {{ wpIdx++; continue; }}
    const ct = Math.cos(VEH.yaw), st = Math.sin(VEH.yaw);
    const ang = Math.atan2(-dx * st + dz * ct, dx * ct + dz * st);
    const tgt = Math.abs(ang) > 0.35 ? 11 : 18;
    let k = VEH.vx < tgt ? K_W : (VEH.vx > tgt + 4 ? K_S : 0);
    if (ang > 0.03) k |= K_D; else if (ang < -0.03) k |= K_A;
    vehicleStep(k);
    const dy = Math.abs(VEH.y - prevY); if (dy > maxDy) maxDy = dy; prevY = VEH.y;
    if (roadSampleQ(VEH.x, VEH.z, rq) && rq[0] <= rq[2]) roadTicks++;
    if (inCityBox(VEH.x, VEH.z, 0)) cityTicks++;
  }}
  if (wpIdx < wps.length || VEH.hits !== 0 || maxDy > 0.25 || roadTicks < 1000 || cityTicks < 500) throw new Error('OpenWorld drive fail: wp=' + wpIdx + '/' + wps.length + ' hits=' + VEH.hits + ' maxDy=' + maxDy);
  // South Highway existence, road surface, and median barrier check
  const sp = ROADS.hwySouth && ROADS.hwySouth.pts;
  if (!sp || ROADS.hwySouth.L < 4500) throw new Error('South Highway missing or too short');
  const sm = sp[sp.length >> 1], syaw = Math.atan2(sm[4], sm[3]);
  vehicleReset(0, 0, 0); vehiclePut(sm[0] - sm[4] * 5.6, sm[1], sm[2] + sm[3] * 5.6, syaw - 0.8); VEH.vx = 55;
  for (let i = 0; i < 60; i++) {{ vehicleStep(0); if (roadSampleQ(VEH.x, VEH.z, rq) && rq[3] === RK.HIGHWAY && (rq[4] & HW_MEDIAN) && wallSide(VEH.x, VEH.z) < 0) throw new Error('Car crossed South Highway median'); }}
  // Skyscraper AABB collider check
  const box = ROADS.aabbs[0];
  VEH.x = (box[0] + box[2]) * 0.5; VEH.z = box[1] - 6; VEH.y = terrainH(VEH.x, VEH.z);
  VEH.yaw = Math.atan2((box[1] + box[3]) * 0.5 - VEH.z, (box[0] + box[2]) * 0.5 - VEH.x);
  VEH.vx = 20; VEH.vy = 0; VEH.hits = 0;
  for (let i = 0; i < 60; i++) vehicleStep(K_W);
  if (VEH.hits < 1) throw new Error('Skyscraper collider did not register collision');
  vehicleSetCar(0); VEH.rwd = 0;
  print('0-100=' + t100.toFixed(2) + '/' + t100Rwd.toFixed(2) + 's(v8=' + stg100.toFixed(2) + 's) top=' + topKmh.toFixed(1) + 'km/h brk=' + brkDist.toFixed(1) + 'm yaw=' + awdYaw.toFixed(2) + '/' + rwdYaw.toFixed(2) + ' city=' + cityTicks + ' road=' + roadTicks + ' new=' + newer.join(' ') + ' replayLaps=' + repLaps + ' hits=' + repHits);
  """)
  print(f'      PASS ({out})')


def test_v10_audio_core():
  print('[6/7] Verifying eight engine voices + filter stability across 16..96 kHz...')
  out = run_jsc(f"""
  load({repr(os.path.join(ROOT, 'source/js/00_math.js'))});
  load({repr(os.path.join(ROOT, 'source/js/50_som_a_engine.js'))});
  load({repr(os.path.join(ROOT, 'source/js/50_som_b_horn.js'))});
  load({repr(os.path.join(ROOT, 'source/js/50_som.js'))});
  let summary = [];
  for (const sr of [16000, 22050, 44100, 48000, 96000]) {{
    for (let car = 0; car < 10; car++) {{
      const v8Flag = car << 4, red = [8500, 7500, 9000, 7100, 7200, 6000, 7000, 8400, 8500, 9000][car];
      const s = sndCore(sr), n = Math.round(sr * 0.1), L = new Float32Array(n), R = new Float32Array(n);
      s.ctl[0] = 1 | v8Flag; s.ctl[1] = 950; s.ctl[2] = 0; s.ctl[3] = 1; s.ctl[9] = 55; s.ctl[10] = 10000;
      s.render(L, R, 0, n);
      let pkIdle = 0; for (let i = 0; i < n; i++) {{ if (!Number.isFinite(L[i]) || !Number.isFinite(R[i])) throw new Error('NaN idle @'+sr+' v8='+v8Flag); pkIdle = Math.max(pkIdle, Math.abs(L[i]), Math.abs(R[i])); }}
      const hushed = car === 5; // the limousine has its own limits below
      if (!hushed && pkIdle < 0.01) throw new Error('Idle too quiet @' + sr + ' v8=' + v8Flag + ': ' + pkIdle);
      s.ctl[1] = red * 0.93; s.ctl[2] = 950; s.ctl[3] = 4; s.ctl[4] = 6200; s.ctl[11] = 6200;
      s.render(L, R, 0, n);
      let pkWot = 0; for (let i = 0; i < n; i++) {{ if (!Number.isFinite(L[i]) || !Number.isFinite(R[i])) throw new Error('NaN wot @'+sr+' v8='+v8Flag); pkWot = Math.max(pkWot, Math.abs(L[i]), Math.abs(R[i])); }}
      if (!hushed && pkWot < 0.08) throw new Error('WOT too quiet @' + sr + ' v8=' + v8Flag + ': ' + pkWot);
      s.ctl[0] = 1 | 2 | v8Flag;
      for (let k = 0; k < 20; k++) s.render(L, R, 0, n);
      let pkMute = 0; for (let i = 0; i < n; i++) pkMute = Math.max(pkMute, Math.abs(L[i]), Math.abs(R[i]));
      if (pkMute > 1e-6) throw new Error('Mute did not zero output: ' + pkMute);
      if (sr === 48000) summary.push(sr + '#' + car + ':' + pkIdle.toFixed(2) + '/' + pkWot.toFixed(2));
    }}
  }}
  // each engine must peak on its own orders: firing order everywhere, half orders on the V10 and the cross-plane V8
  const order = (car, rpm, n) => {{
    const e = engCore(48000), L = new Float32Array(32), R = new Float32Array(32), w = 6.283185307 * n * rpm / 60 / 48000; let re = 0, im = 0;
    for (let i = 0; i < 96000; i += 32) {{ e.render(L, R, 32, car, rpm, 1, 0, 0, 1); if (i >= 48000) for (let k = 0; k < 32; k++) {{ re += L[k] * Math.cos(w * (i + k)); im += L[k] * Math.sin(w * (i + k)); }} }}
    return Math.hypot(re, im) / 48000;
  }};
  const fire = [5, 4, 4, 3, 3, 6, 2, 4, 5, 3], rp = [5500, 4900, 5900, 4600, 4700, 3900, 4600, 5500, 5500, 4600];
  for (let car = 0; car < 10; car++) if (order(car, rp[car], fire[car]) < 4 * order(car, rp[car], fire[car] + 0.27)) throw new Error('Firing order missing, car ' + car);
  if (order(0, 5500, 2.5) < 0.02 || order(1, 4900, 1.5) < 0.02) throw new Error('Uneven firing character missing');
  if (order(1, 4900, 1.5) < 2 * order(2, 4900, 1.5)) throw new Error('Cross-plane and flat-plane V8 sound alike');
  // the limousine whispers: at least 6 dB under every other car, at idle and at full load
  const loud = (car, rpm, load) => {{
    const e = engCore(48000), L = new Float32Array(32), R = new Float32Array(32); let q = 0;
    for (let i = 0; i < 96000; i += 32) {{ L.fill(0); R.fill(0); e.render(L, R, 32, car, rpm, load, 0, 0, 1); if (i >= 48000) for (let k = 0; k < 32; k++) q += L[k] * L[k]; }}
    return Math.sqrt(q / 48000);
  }};
  const idles = [950, 780, 1000, 850, 800, 600, 820, 900, 950, 900], full = rp.map((v, i) => [loud(i, idles[i], 0), loud(i, v, 1)]);
  full.forEach((f, i) => {{ if (i !== 5 && (f[0] < 2 * full[5][0] || f[1] < 2 * full[5][1])) throw new Error('V12 not quiet enough next to car ' + i); }});
  if (full[5][0] < 0.006) throw new Error('V12 idle cannot be heard: ' + full[5][0]);
  // the limousine at cruise: road noise well above the engine, and a hard pull still speaks up
  const ride = (rpm, thr, kmh, layer, tap) => {{
    const k = sndCore(48000), n = 48000, L = new Float32Array(n), R = new Float32Array(n), v = kmh / 3.6 * 100; k.mix.fill(0); k.mix[layer] = 1;
    k.ctl[0] = 1 | 5 << 4; k.ctl[1] = rpm; k.ctl[2] = thr * 1000; k.ctl[3] = 5; k.ctl[4] = k.ctl[11] = v; k.ctl[9] = 55; k.ctl[10] = 10000;
    const go = () => {{ for (let o = 0; o < n; o += 1600) {{ k.ctl[2] = tap ? (o % 14400 < 4800 ? 1000 : 0) : thr * 1000; k.render(L, R, o, 1600); }} }};
    go(); go(); let q = 0; for (let i = 0; i < n; i++) q += L[i] * L[i] + R[i] * R[i]; return Math.sqrt(q / 2 / n);
  }};
  for (const [rpm, thr, kmh] of [[1100, 0.2, 50], [1500, 0.25, 90], [2100, 0.35, 130]]) if (ride(rpm, thr, kmh, 0) * 3 > ride(rpm, thr, kmh, 3)) throw new Error('V12 heard over the road at ' + kmh);
  if (ride(5100, 0, 130, 0, true) * 3 > ride(5100, 0, 130, 3, true)) throw new Error('V12 heard when the throttle is tapped');
  if (ride(4600, 1, 150, 0) < 0.02) throw new Error('V12 stays mute under full load');
  // Verify braking/tire and high-speed wind noise stay subtle behind the engine (never deafening)
  const sw = sndCore(48000), n = 12000, L = new Float32Array(n), R = new Float32Array(n);
  sw.mix.fill(0); sw.mix[2] = 1;
  sw.ctl[0] = 1 | 4; sw.ctl[1] = 7800; sw.ctl[2] = 1000; sw.ctl[3] = 6; sw.ctl[4] = 7800; sw.ctl[9] = 55; sw.ctl[10] = 10000; sw.ctl[11] = 7800;
  sw.render(L, R, 0, n); sw.render(L, R, 0, n);
  let w2 = 0; for (let i = 0; i < n; i++) w2 += 0.5 * (L[i]*L[i] + R[i]*R[i]);
  const windRms = Math.sqrt(w2 / n);
  if (windRms > 0.04) throw new Error('Wind noise too loud at 280 km/h: rms=' + windRms);
  sw.mix.fill(0); sw.mix[1] = 1;
  sw.ctl[0] = 1; sw.ctl[1] = 3500; sw.ctl[2] = 0; sw.ctl[3] = 2; sw.ctl[4] = 2500; sw.ctl[5] = 1000; sw.ctl[6] = 1000; sw.ctl[11] = 2500;
  sw.render(L, R, 0, n); sw.render(L, R, 0, n);
  let t2 = 0; for (let i = 0; i < n; i++) t2 += 0.5 * (L[i]*L[i] + R[i]*R[i]);
  const tireRms = Math.sqrt(t2 / n);
  if (tireRms > 0.05) throw new Error('Braking/tire squeal too loud at full slip: rms=' + tireRms);
  summary.push('windRms=' + windRms.toFixed(4) + '/tireRms=' + tireRms.toFixed(4));
  print(summary.join(' '));
  """)
  print(f'      PASS ({out})')


def test_full_bundle_headless_boot(html: str):
  print('[7/7] Running headless dry-boot of compiled index.html against full WebGPU/DOM mock...')
  m = re.search(r'<script>\n(.*)\n</script>', html, re.S)
  assert m
  out = run_jsc(f"""
  const noop = () => {{}};
  const mk2d = () => new Proxy({{
    measureText(t){{ return {{ width: (t ? t.length : 1) * 10 }}; }},
    createLinearGradient(){{ return {{ addColorStop:noop }}; }},
    createRadialGradient(){{ return {{ addColorStop:noop }}; }},
    getImageData(x,y,w,h){{ return {{ data: new Uint8Array(Math.max(1,w*h)*4) }}; }}
  }}, {{ get(t, k){{ return k in t ? t[k] : noop; }} }});
  const elems = {{}}, winListeners = {{}};
  const mkEl = (tag) => {{
    const ev = {{}};
    return {{
      tagName: tag, style:{{}}, width:1280, height:720, children:[], _ev:ev,
      appendChild(c){{ this.children.push(c); }}, focus:noop, blur:noop,
      addEventListener(k, fn){{ (ev[k] || (ev[k] = [])).push(fn); }},
      emit(k, e){{ if (ev[k]) for (const fn of ev[k]) fn(e); }},
      getContext(t){{
        if (t === 'webgpu') return {{
          configure:noop,
          getCurrentTexture(){{ return {{ createView:()=>({{}}) }}; }}
        }};
        return mk2d();
      }}
    }};
  }};
  var document = {{
    hidden: false,
    addEventListener: noop,
    createElement: mkEl,
    getElementById(id){{ return elems[id] || (elems[id] = mkEl(id === 'c' || id[0] === 'h' ? 'canvas' : 'div')); }}
  }};
  var window = this, innerWidth = 1280, innerHeight = 720, devicePixelRatio = 1;
  var localStorage = {{ getItem(){{return null;}}, setItem:noop }};
  class URLSearchParams {{ has(k){{return k==='ui';}} get(k){{return k==='ui'?'1':null;}} }}
  var location = {{ search: '' }};
  var console = {{ log: print, warn: print, error: (...a) => print('CONSOLE_ERR:', ...a) }};
  // Mock setTimeout async-safe using Promise.resolve() for short yields so await new Promise(r=>setTimeout(r)) resolves cleanly
  var setTimeout = (fn, ms) => {{ if (!ms || ms < 100) Promise.resolve().then(fn); return 1; }};
  var addEventListener = (k, fn) => {{ (winListeners[k] || (winListeners[k] = [])).push(fn); }}, requestAnimationFrame = noop, clearTimeout = noop;
  const emitWin = (k, e) => {{ if (winListeners[k]) for (const fn of winListeners[k]) fn(e); }};
  var queueMicrotask = (fn) => Promise.resolve().then(fn);
  // AudioContext mock testing real ScriptProcessor fallback + keepalive wiring on Drive click
  let _audioNode = null, _audioResumed = 0;
  class FakeAudioContext {{
    constructor(){{ this.sampleRate = 48000; this.state = 'suspended'; this.destination = {{}}; this.audioWorklet = {{ addModule: () => Promise.reject(new Error('file:// blocked')) }}; }}
    resume(){{ this.state = 'running'; _audioResumed++; return Promise.resolve(); }}
    suspend(){{ this.state = 'suspended'; return Promise.resolve(); }}
    createGain(){{ return {{ gain:{{ value:1 }}, connect:noop }}; }}
    createBuffer(c, l){{ return {{ length:l }}; }}
    createBufferSource(){{ return {{ buffer:null, loop:false, connect:noop, start:noop }}; }}
    createScriptProcessor(len, inCh, outCh){{
      if (inCh < 1) throw new Error('ScriptProcessor must request >=1 input channel');
      _audioNode = {{ onaudioprocess:null, connect:noop, disconnect:noop }};
      return _audioNode;
    }}
  }}
  var AudioContext = FakeAudioContext;
  var URL = {{ createObjectURL: () => 'blob:mock' }};
  class Blob {{ constructor(){{}} }}
  const B64C = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function atob(s){{ let r='',i=0; s=s.replace(/=/g,''); while(i<s.length){{ const a=B64C.indexOf(s[i++]),b=B64C.indexOf(s[i++]),c=B64C.indexOf(s[i++]),d=B64C.indexOf(s[i++]); r+=String.fromCharCode((a<<2)|(b>>4)); if(c>=0)r+=String.fromCharCode(((b&15)<<4)|(c>>2)); if(d>=0)r+=String.fromCharCode(((c&3)<<6)|d); }} return r; }}
  function btoa(s){{ return ''; }}
  var GPUBufferUsage = {{ VERTEX:32, INDEX:16, UNIFORM:64, STORAGE:128, COPY_DST:8, COPY_SRC:4, MAP_READ:1 }};
  var GPUMapMode = {{ READ: 1, WRITE: 2 }};
  var GPUShaderStage = {{ VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 }};
  var GPUTextureUsage = {{ RENDER_ATTACHMENT:0x10, TEXTURE_BINDING:0x04, COPY_SRC:0x01, COPY_DST:0x02, STORAGE_BINDING:0x08 }};
  class FakeGPUBuffer {{ constructor(d){{ this.size=d.size; this.ab=new ArrayBuffer(d.size); }} getMappedRange(){{ return this.ab; }} unmap(){{}} mapAsync(){{ return Promise.resolve(); }} destroy(){{}} }}
  globalThis.GPUBuffer = FakeGPUBuffer;
  const fakePass = () => ({{
    setPipeline:noop, setBindGroup:noop, setVertexBuffer:noop, setIndexBuffer:noop,
    setViewport:noop, setScissorRect:noop, draw:noop, drawIndexed:noop, drawIndirect:noop, dispatchWorkgroups:noop, end:noop
  }});
  const fakeDev = {{
    features: new Set(['float32-filterable', 'rg11b10ufloat-renderable']),
    limits: {{ maxBufferSize: 1<<30 }},
    addEventListener: noop,
    createBuffer(d){{ return new FakeGPUBuffer(d); }},
    createTexture(d){{ return {{ createView:()=>({{}}), mipLevelCount: (d && d.mipLevelCount) || 1, destroy:noop }}; }},
    createSampler(){{ return {{}}; }},
    createShaderModule(){{ return {{ getCompilationInfo: () => Promise.resolve({{ messages: [] }}) }}; }},
    createBindGroupLayout(){{ return {{}}; }},
    createPipelineLayout(){{ return {{}}; }},
    createRenderPipeline(){{ return {{ getBindGroupLayout:()=>({{}}) }}; }},
    createRenderPipelineAsync(){{ return Promise.resolve({{ getBindGroupLayout:()=>({{}}) }}); }},
    createComputePipeline(){{ return {{ getBindGroupLayout:()=>({{}}) }}; }},
    createComputePipelineAsync(){{ return Promise.resolve({{ getBindGroupLayout:()=>({{}}) }}); }},
    createBindGroup(){{ return {{}}; }},
    createQuerySet(){{ return {{}}; }},
    createCommandEncoder(){{ return {{
      beginRenderPass: fakePass, beginComputePass: fakePass, copyBufferToBuffer:noop,
      copyTextureToTexture:noop, copyTextureToBuffer:noop, resolveQuerySet:noop, finish:()=>({{}})
    }}; }},
    queue: {{ submit:noop, writeBuffer:noop, writeTexture:noop, copyExternalImageToTexture:noop, onSubmittedWorkDone:()=>Promise.resolve() }}
  }};
  var navigator = {{
    webdriver: false,
    getGamepads: () => [],
    gpu: {{
      getPreferredCanvasFormat: () => 'bgra8unorm',
      requestAdapter: () => Promise.resolve({{
        features: new Set(['float32-filterable', 'rg11b10ufloat-renderable']),
        limits: {{ maxColorAttachmentBytesPerSample: 64, maxSampledTexturesPerShaderStage: 24, maxBufferSize: 1<<30, maxTextureDimension2D: 8192 }},
        requestDevice: () => Promise.resolve(fakeDev)
      }})
    }}
  }};
  var performance = {{ now: (() => {{ let t=0; return () => (t += 16.6); }})() }};
  // Drain microtask queue inside jsc cleanly using drainMicrotasks() after evaluating bundle
  {m.group(1)}
  for (let d = 0; d < 10; d++) drainMicrotasks();
  print('MSG=' + (elems['msg'] ? elems['msg'].textContent : 'none'));
  if (typeof window.__cap === 'undefined') throw new Error('__cap not registered');
  const err = window.__cap.error();
  if (err) throw new Error('Boot error: ' + err);
  if (!window.__cap.ready()) throw new Error('Game did not reach ready=true');
  // Test switching cameras, stepping replay frames, & checking HUD state
  const st0 = window.__cap.state();
  if (!(st0.x > 180 && st0.x < 1780 && st0.z > -1460 && st0.z < -340 && st0.speed < 0.1)) throw new Error('Free driving must start parked in the city: ' + st0.x + ',' + st0.z);
  // Simulate clicking Drive button and verify audio fallback initializes, unlocks & produces non-zero PCM
  if (!elems['b0'] || !elems['b0'].onclick) throw new Error('Drive button missing');
  elems['b0'].onclick();
  for (let d = 0; d < 10; d++) drainMicrotasks();
  if (!_audioNode || !_audioNode.onaudioprocess || !_audioResumed) throw new Error('Audio fallback did not activate on Drive click');
  const oL = new Float32Array(1024), oR = new Float32Array(1024);
  for (let k = 0; k < 4; k++) _audioNode.onaudioprocess({{ outputBuffer: {{ length:1024, getChannelData:(i)=> i?oR:oL }} }});
  let audioPk = 0; for (let i = 0; i < 1024; i++) audioPk = Math.max(audioPk, Math.abs(oL[i]), Math.abs(oR[i]));
  if (audioPk < 0.005) throw new Error('Audio fallback produced silence on Drive click: ' + audioPk);
  // Test mouse pan/orbit + wheel zoom + dblclick reset in Drive chase cam & Studio pose
  const cv = elems['c'];
  window.__cap.frames(1, 1 / 60);
  const c0 = window.__cap.state().camPos;
  cv.emit('pointerdown', {{ pointerType:'mouse', button:0, pointerId:1, clientX:400, clientY:300, currentTarget:cv }});
  emitWin('pointermove', {{ pointerId:1, clientX:580, clientY:230 }});
  emitWin('pointerup', {{ pointerId:1 }});
  cv.emit('wheel', {{ deltaY:-120, deltaMode:0, preventDefault:noop }});
  window.__cap.frames(1, 1 / 60);
  const c1 = window.__cap.state().camPos;
  const panMove = Math.hypot(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]);
  if (panMove < 1.0) throw new Error('Mouse pan did not move Chase cam: dist=' + panMove);
  cv.emit('dblclick', {{}});
  window.__cap.frames(1, 1 / 60);
  const c2 = window.__cap.state().camPos;
  const resetErr = Math.hypot(c2[0] - c0[0], c2[1] - c0[1], c2[2] - c0[2]);
  if (resetErr > 0.15) throw new Error('Dblclick did not reset Chase cam: err=' + resetErr);
  // Test switching AWD / RWD via menu pills and KeyT hotkey
  const drv = elems['drives'];
  if (!drv || drv.children.length !== 2) throw new Error('Drivetrain pills missing');
  drv.children[1].onclick();
  if (window.__cap.state().rwd !== 1) throw new Error('RWD button failed to set rwd=1');
  drv.children[0].onclick();
  if (window.__cap.state().rwd !== 0) throw new Error('AWD button failed to set rwd=0');
  emitWin('keydown', {{ code:'KeyT' }});
  if (window.__cap.state().rwd !== 1) throw new Error('KeyT failed to toggle to RWD');
  emitWin('keydown', {{ code:'KeyT' }});
  if (window.__cap.state().rwd !== 0) throw new Error('KeyT failed to toggle back to AWD');
  // car pills and the G key, second car must be audible
  const crs = elems['cars'];
  const nCars = crs ? crs.children.length : 0; if (nCars < 2) throw new Error('Car pills missing');
  crs.children[1].onclick();
  if (window.__cap.state().car !== 1) throw new Error('Second car pill failed to set car=1');
  if (window.__cap.state().rwd !== 0) throw new Error('A new car must start in AWD');
  window.__cap.frames(2, 1 / 60);
  for (let k = 0; k < 4; k++) _audioNode.onaudioprocess({{ outputBuffer: {{ length:1024, getChannelData:(i)=> i?oR:oL }} }});
  let audioV8Pk = 0; for (let i = 0; i < 1024; i++) audioV8Pk = Math.max(audioV8Pk, Math.abs(oL[i]), Math.abs(oR[i]));
  if (audioV8Pk < 0.005) throw new Error('Second car produced silence: ' + audioV8Pk);
  for (let k = 1; k < nCars; k++) emitWin('keydown', {{ code:'KeyG' }});   // cycle back to the first car
  if (window.__cap.state().car !== 0) throw new Error('KeyG failed to cycle back');
  // Test KeyM big closable world map (open, pan/zoom, Esc/Close/M close) and KeyU mute
  emitWin('keydown', {{ code:'KeyM', preventDefault:noop }});
  if (window.__cap.ui().estado !== 'MAP' || elems['wmap'].style.display !== 'flex') throw new Error('KeyM did not open world map: ' + JSON.stringify(window.__cap.ui()));
  const wmc = elems['wmc'];
  wmc.emit('pointerdown', {{ pointerType:'mouse', button:0, pointerId:3, clientX:400, clientY:300 }});
  emitWin('pointermove', {{ pointerId:3, clientX:520, clientY:240 }});
  emitWin('pointerup', {{ pointerId:3 }});
  wmc.emit('wheel', {{ deltaY:-120, deltaMode:0, clientX:640, clientY:360, preventDefault:noop }});
  emitWin('keydown', {{ code:'Escape', preventDefault:noop }});
  if (window.__cap.ui().estado !== 'JOGO' || elems['wmap'].style.display !== 'none') throw new Error('Escape did not close world map');
  emitWin('keydown', {{ code:'KeyM', preventDefault:noop }});
  if (window.__cap.ui().estado !== 'MAP') throw new Error('KeyM failed to reopen world map');
  elems['wmclose'].onclick();
  if (window.__cap.ui().estado !== 'JOGO' || elems['wmap'].style.display !== 'none') throw new Error('Close button did not close world map');
  emitWin('keydown', {{ code:'KeyM', preventDefault:noop }});
  emitWin('keydown', {{ code:'KeyM', preventDefault:noop }});
  if (window.__cap.ui().estado !== 'JOGO') throw new Error('Second KeyM did not toggle world map closed');
  emitWin('keydown', {{ code:'KeyU' }});
  if (!window.__cap.ui().mudo) throw new Error('KeyU did not mute audio');
  emitWin('keydown', {{ code:'KeyU' }});
  if (window.__cap.ui().mudo) throw new Error('KeyU did not unmute audio');
  window.__cap.pose(1);
  const p0 = window.__cap.state().camPos;
  cv.emit('pointerdown', {{ pointerType:'mouse', button:0, pointerId:2, clientX:400, clientY:300, currentTarget:cv }});
  emitWin('pointermove', {{ pointerId:2, clientX:560, clientY:250 }});
  emitWin('pointerup', {{ pointerId:2 }});
  window.__cap.frames(1, 1 / 60);
  const p1 = window.__cap.state().camPos;
  const posePanMove = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
  if (posePanMove < 1.0) throw new Error('Mouse pan did not orbit Studio Pose: dist=' + posePanMove);
  const st1 = window.__cap.state();
  print('BOOT_READY poses=' + window.__cap.poses().length + ' s0=' + st0.s.toFixed(1) + ' cam=' + st1.cam + ' audioPk=' + audioPk.toFixed(4) + ' panMove=' + panMove.toFixed(2) + '/' + posePanMove.toFixed(2));
  """)
  assert 'BOOT_READY' in out, out
  print(f'      PASS ({out})')


def main():
  html = test_build_and_branding()
  test_bundle_syntax(html)
  test_wgsl_preprocessor_and_safety()
  test_car_geometry()
  test_v10_awd_physics_and_replay()
  test_v10_audio_core()
  test_full_bundle_headless_boot(html)
  print('\nALL 7 VERIFICATION SUITES PASSED.')


if __name__ == '__main__':
  main()
