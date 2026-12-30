// Race panel: position, distance left and gap, the round map, prompts, countdown and result card. Text only changes when it has to.
const RH_REACH = 260, // metres from the middle of the map to its rim
  RH_REACH_RACE = 330,
  RH_SCALE = 0.45, // pixels per metre of the drawn world
  RH_FAR = 1.5; // blips further out than this share are left out
const RH_ROAD = 'rgba(255,255,255,.5)',
  RH_WATER = 'rgba(86,150,200,.42)',
  RH_CIRCUIT = 'rgba(255,255,255,.28)',
  RH_ROUTE = '#f5b81c',
  RH_RIVAL = '#ff6b35',
  RH_FIELD = '#dfe6ee'; // cars on the circuit
const RH = { on: false, map: null, g: null, world: null, size: 0, tick: 0, text: {}, el: {} };
const WMAP = {
  on: false,
  el: null,
  cv: null,
  g: null,
  pos: null,
  close: null,
  w: 0,
  h: 0,
  dpr: 1,
  x: 0,
  z: 0,
  k: 0.25,
  kMin: 0.08,
  kMax: 3.5,
  down: false,
  id: -1,
  px: 0,
  py: 0,
  bounds: null,
  labels: null,
  trkCx: 0,
  trkCz: 0,
};
function raceHudInit() {
  for (const id of ['race', 'pos', 'left', 'gap', 'ask', 'big', 'dark', 'card']) RH.el[id] = $(id);
  RH.map = $('map');
  RH.g = RH.map.getContext('2d');
  raceHudSize();
  worldMapInit();
  addEventListener('resize', () => {
    raceHudSize();
    if (WMAP.on) {
      worldMapSize();
      worldMapClamp();
      worldMapDraw();
    }
  });
  raceLoad();
}
function raceHudSize() {
  const dpr = devicePixelRatio || 1,
    css = Math.round(Math.min(Math.max(innerHeight * 0.21, 110), 230));
  RH.size = RH.map.width = RH.map.height = Math.round(css * dpr);
  RH.map.style.width = RH.map.style.height = css + 'px';
}
function raceHudShow(on) {
  RH.on = on;
  RH.map.style.display = on ? 'block' : 'none';
  if (on) return;
  for (const id of ['ask', 'big', 'card']) hudText(id, '');
  RH.el.race.style.display = 'none';
  hudDark(0);
}
// writes a line once, an empty one hides its box
function hudText(id, text) {
  if (RH.text[id] === text) return;
  RH.text[id] = text;
  const el = RH.el[id];
  el.textContent = text;
  if (id !== 'pos' && id !== 'left' && id !== 'gap') el.style.display = text ? 'block' : 'none';
}
function hudDark(a) {
  if (RH.text.dark === a) return;
  RH.text.dark = a;
  RH.el.dark.style.opacity = a;
}

// ---------- map ----------
// every road drawn once, the map only turns and moves this picture
function worldPicture() {
  const k = RH_SCALE,
    c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = Math.ceil((TRK.bx1 - TRK.bx0 + 80) * k);
  c.height = Math.ceil((TRK.bz1 - TRK.bz0 + 80) * k);
  g.setTransform(k, 0, 0, k, (40 - TRK.bx0) * k, (40 - TRK.bz0) * k);
  g.lineCap = g.lineJoin = 'round';
  mapWater(g);
  g.strokeStyle = RH_CIRCUIT;
  g.lineWidth = 15;
  g.beginPath();
  for (let i = 0; i <= TRK.N; i += 6) g.lineTo(TRK.x[i % TRK.N], TRK.z[i % TRK.N]);
  g.closePath();
  g.stroke();
  g.strokeStyle = RH_ROAD;
  for (const r of ROADS.list.concat(ROADS.pads)) {
    g.lineWidth = Math.max(7, r.hw * 1.35);
    g.beginPath();
    for (const p of r.pts) g.lineTo(p[0], p[2]);
    g.stroke();
  }
  for (const J of ROADS.junctions)
    for (const a of J.arms) {
      const p = linkAt(ROADS.list[a.ri], a.s);
      g.lineWidth = Math.max(7, ROADS.list[a.ri].hw * 1.35);
      g.beginPath();
      g.moveTo(J.x, J.z);
      g.lineTo(p.x, p.z);
      g.stroke();
    }
  return c;
}
function mapWater(g, xMax = TRK.bx1 + 80) {
  const p0 = RIVER_ARM[0],
    a0 = Math.atan2(p0[3], p0[2]),
    far = [];
  g.fillStyle = RH_WATER;
  g.beginPath();
  g.arc(p0[0], p0[1], p0[4], a0 + PI / 2, a0 + PI * 1.5);
  for (let i = 1; i < RIVER_ARM.length - 1; i++) {
    const [x, z, tx, tz, w] = RIVER_ARM[i];
    g.lineTo(x + tz * w, z - tx * w);
    far.push([x - tz * w, z + tx * w]);
  }
  for (let x = 1660; x <= xMax; x += 20) {
    riverLineQ(x, _rv);
    g.lineTo(x, _rv[0] - _rv[2]);
    far.push([x, _rv[0] + _rv[2]]);
  }
  for (const p of far.reverse()) g.lineTo(...p);
  g.fill();
}
function mapDraw() {
  const S = RH.size,
    g = RH.g,
    A = RACE,
    R = A.route,
    racing = !!R && A.st !== RS.OVER;
  if (!RH.world) RH.world = worldPicture();
  const k = S / 2 / (racing ? RH_REACH_RACE : RH_REACH);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, S, S);
  g.save();
  g.beginPath();
  g.arc(S / 2, S / 2, S / 2 - 1, 0, TAU);
  g.fillStyle = 'rgba(9,11,14,.62)';
  g.fill();
  g.clip();
  // world to map, the car points up
  const c = Math.cos(-GS.yaw - PI / 2) * k,
    s = Math.sin(-GS.yaw - PI / 2) * k;
  g.setTransform(c, s, -s, c, S / 2 - c * GS.cx + s * GS.cz, S / 2 - s * GS.cx - c * GS.cz);
  g.drawImage(RH.world, TRK.bx0 - 40, TRK.bz0 - 40, RH.world.width / RH_SCALE, RH.world.height / RH_SCALE);
  if (racing) mapRoute(g, R, k);
  mapBlips(g, k);
  g.restore();
  g.setTransform(1, 0, 0, 1, S / 2, S / 2);
  mapArrow(g, S * 0.055);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.lineWidth = Math.max(1, S * 0.008);
  g.strokeStyle = 'rgba(255,255,255,.3)';
  g.beginPath();
  g.arc(S / 2, S / 2, S / 2 - g.lineWidth, 0, TAU);
  g.stroke();
}
function mapArrow(g, r) {
  g.beginPath();
  g.moveTo(0, -r);
  g.lineTo(r * 0.72, r * 0.8);
  g.lineTo(0, r * 0.4);
  g.lineTo(-r * 0.72, r * 0.8);
  g.closePath();
  g.fillStyle = '#fff';
  g.fill();
}
// the way still to go, the next gate and the finish
function mapRoute(g, R, k) {
  const i0 = routeIdx(R, RACE.s),
    i1 = routeIdx(R, R.finish);
  g.strokeStyle = RH_ROUTE;
  g.lineWidth = 3.4 / k;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  for (let i = i0; i <= i1; i += 2) g.lineTo(R.X[i], R.Z[i]);
  g.lineTo(R.X[i1], R.Z[i1]);
  g.stroke();
  const at = (s, r, fill) => {
    g.beginPath();
    g.arc(routeVal(R, R.X, s), routeVal(R, R.Z, s), r / k, 0, TAU);
    g.fillStyle = fill;
    g.fill();
  };
  at(R.finish, 7, '#111');
  at(R.finish, 5, '#fff');
  if (RACE.gate < RACE.gates.length - 1) at(RACE.gates[RACE.gate], 4, RH_ROUTE);
}
function mapBlips(g, k, all, dotPx) {
  const r = (dotPx || RH.size * 0.034) / k,
    reach = all ? 1e9 : (RH.size / 2 / k) * RH_FAR;
  const dot = (c, size, fill) => {
    if (Math.abs(c.x - GS.cx) > reach || Math.abs(c.z - GS.cz) > reach) return;
    g.beginPath();
    g.arc(c.x, c.z, size * 1.35, 0, TAU);
    g.fillStyle = '#111';
    g.fill();
    g.beginPath();
    g.arc(c.x, c.z, size, 0, TAU);
    g.fillStyle = fill;
    g.fill();
  };
  if (CIRCUIT.on && RACE.st === RS.OFF) for (const c of CIRCUIT.cars) if (c.pit !== PIT.STAND) dot(c, r * 0.75, RH_FIELD);
  for (const c of TRAFFIC.cars) if (c.live && (c.race || (RACE.st === RS.OFF && isRacer(c)))) dot(c, r, c.race ? RH_RIVAL : RH_ROUTE);
}

// ---------- big closable world map ----------
function worldMapInit() {
  WMAP.el = $('wmap');
  WMAP.cv = $('wmc');
  if (!WMAP.el || !WMAP.cv) return;
  WMAP.g = WMAP.cv.getContext('2d');
  WMAP.pos = $('wmpos');
  WMAP.close = $('wmclose');
  if (WMAP.close) WMAP.close.onclick = () => { if (typeof uiMap === 'function') uiMap(false); };
  const fit = $('wmfit'),
    me = $('wmme'),
    zin = $('wmzin'),
    zout = $('wmzout');
  if (fit) fit.onclick = () => { worldMapFit(); worldMapDraw(); };
  if (me) me.onclick = () => { worldMapCenter(); worldMapDraw(); };
  if (zin) zin.onclick = () => { worldMapZoom(1.45); worldMapDraw(); };
  if (zout) zout.onclick = () => { worldMapZoom(1 / 1.45); worldMapDraw(); };
  WMAP.cv.addEventListener('pointerdown', e => {
    if (!WMAP.on || (e.pointerType === 'mouse' && e.button !== 0)) return;
    WMAP.down = true;
    WMAP.id = e.pointerId != null ? e.pointerId : 0;
    WMAP.px = e.clientX;
    WMAP.py = e.clientY;
    if (WMAP.cv.style) WMAP.cv.style.cursor = 'grabbing';
  });
  addEventListener('pointermove', e => {
    if (!WMAP.down || !WMAP.on) return;
    if (e.pointerId != null && e.pointerId !== WMAP.id) return;
    WMAP.x -= (e.clientX - WMAP.px) / WMAP.k;
    WMAP.z -= (e.clientY - WMAP.py) / WMAP.k;
    WMAP.px = e.clientX;
    WMAP.py = e.clientY;
    worldMapClamp();
    worldMapDraw();
  });
  const up = e => {
    if (!WMAP.down) return;
    if (e && e.pointerId != null && e.pointerId !== WMAP.id) return;
    WMAP.down = false;
    if (WMAP.cv && WMAP.cv.style) WMAP.cv.style.cursor = 'grab';
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  WMAP.cv.addEventListener('wheel', e => {
    if (!WMAP.on) return;
    let d = e.deltaY || 0;
    if (e.deltaMode === 1) d *= 32;
    const rect = WMAP.cv.getBoundingClientRect ? WMAP.cv.getBoundingClientRect() : { left: 0, top: 0, width: WMAP.w, height: WMAP.h };
    const cx = e.clientX - rect.left - rect.width / 2,
      cy = e.clientY - rect.top - rect.height / 2;
    worldMapZoom(Math.exp(-clamp(d, -180, 180) * 0.0024), cx, cy);
    worldMapDraw();
    if (e.preventDefault) e.preventDefault();
  }, { passive: false });
  WMAP.cv.addEventListener('dblclick', () => {
    if (!WMAP.on) return;
    worldMapFit();
    worldMapDraw();
  });
}
function worldMapPrep() {
  if (WMAP.bounds) return;
  let x0 = TRK.bx0,
    z0 = TRK.bz0,
    x1 = TRK.bx1,
    z1 = TRK.bz1;
  const grow = b => {
    x0 = Math.min(x0, b[0]);
    z0 = Math.min(z0, b[1]);
    x1 = Math.max(x1, b[2]);
    z1 = Math.max(z1, b[3]);
  };
  if (ROADS.cityBox) grow(ROADS.cityBox);
  if (typeof SUBURBS !== 'undefined') for (const [, ...b] of SUBURBS) grow(b);
  if (typeof SW_SUB !== 'undefined') grow(SW_SUB.box);
  WMAP.bounds = [x0 - 120, z0 - 120, x1 + 160, z1 + 120];
  let tx0 = 1e9,
    tz0 = 1e9,
    tx1 = -1e9,
    tz1 = -1e9;
  for (let i = 0; i < TRK.N; i += 8) {
    tx0 = Math.min(tx0, TRK.x[i]);
    tx1 = Math.max(tx1, TRK.x[i]);
    tz0 = Math.min(tz0, TRK.z[i]);
    tz1 = Math.max(tz1, TRK.z[i]);
  }
  WMAP.trkCx = (tx0 + tx1) / 2;
  WMAP.trkCz = (tz0 + tz1) / 2;
  const major = new Set(['Old Town', 'Downtown', 'Fernhill', 'Maple Ridge', 'Briarwood', 'East Highway', 'South Highway', 'Lakeside', 'Forest Loop']);
  const seen = new Map();
  for (const d of ROADS.districts) {
    if (d.name === 'South Highway') continue;
    const b = d.box,
      cur = seen.get(d.name);
    if (cur) seen.set(d.name, [Math.min(cur[0], b[0]), Math.min(cur[1], b[1]), Math.max(cur[2], b[2]), Math.max(cur[3], b[3])]);
    else seen.set(d.name, b.slice());
  }
  WMAP.labels = [{ name: 'GP Circuit', x: WMAP.trkCx, z: WMAP.trkCz, tier: 0 }];
  for (const [name, b] of seen) WMAP.labels.push({ name, x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2, tier: major.has(name) ? 0 : 1 });
  if (ROADS.hwySouth) {
    const P = ROADS.hwySouth.pts,
      m = P[Math.floor(P.length * 0.45)];
    WMAP.labels.push({ name: 'South Highway', x: m[0], z: m[2] + 35, tier: 0 });
  }
  if (typeof BRIDGE !== 'undefined') WMAP.labels.push({ name: 'River Bridge', x: (BRIDGE.x + BRIDGE.x1) / 2, z: (BRIDGE.z + BRIDGE.z1) / 2, tier: 1 });
}
function worldMapSize() {
  if (!WMAP.cv) return;
  const dpr = devicePixelRatio || 1,
    w = Math.max(320, WMAP.cv.clientWidth || innerWidth),
    h = Math.max(200, WMAP.cv.clientHeight || innerHeight);
  WMAP.w = w;
  WMAP.h = h;
  WMAP.dpr = dpr;
  WMAP.cv.width = Math.round(w * dpr);
  WMAP.cv.height = Math.round(h * dpr);
  if (WMAP.bounds) {
    const [x0, z0, x1, z1] = WMAP.bounds;
    WMAP.kMin = Math.min(w / (x1 - x0), h / (z1 - z0)) * 0.72;
  }
}
function worldMapClamp() {
  if (!WMAP.bounds) return;
  const [x0, z0, x1, z1] = WMAP.bounds;
  WMAP.k = clamp(WMAP.k, WMAP.kMin, WMAP.kMax);
  WMAP.x = clamp(WMAP.x, x0, x1);
  WMAP.z = clamp(WMAP.z, z0, z1);
}
function worldMapFit() {
  worldMapPrep();
  const [x0, z0, x1, z1] = WMAP.bounds;
  WMAP.x = (x0 + x1) / 2;
  WMAP.z = (z0 + z1) / 2;
  WMAP.k = clamp(Math.min(WMAP.w / (x1 - x0), WMAP.h / (z1 - z0)) * 0.9, WMAP.kMin, WMAP.kMax);
}
function worldMapCenter() {
  worldMapPrep();
  WMAP.x = GS.cx;
  WMAP.z = GS.cz;
  WMAP.k = clamp(Math.max(WMAP.k, 0.55), WMAP.kMin, WMAP.kMax);
  worldMapClamp();
}
function worldMapZoom(factor, cx = 0, cy = 0) {
  const k0 = WMAP.k,
    k1 = clamp(k0 * factor, WMAP.kMin, WMAP.kMax);
  if (k1 === k0) return;
  WMAP.x += cx * (1 / k0 - 1 / k1);
  WMAP.z += cy * (1 / k0 - 1 / k1);
  WMAP.k = k1;
  worldMapClamp();
}
function worldMapShow(on) {
  if (!WMAP.el) return;
  WMAP.on = on;
  WMAP.down = false;
  WMAP.el.style.display = on ? 'flex' : 'none';
  if (!on) return;
  worldMapPrep();
  worldMapSize();
  worldMapFit();
  worldMapDraw();
}
function worldMapFocus() {
  if (WMAP.close) WMAP.close.focus();
}
function worldMapPlace() {
  if (trackFarDist(GS.cx, GS.cz) < 60) return 'GP Circuit';
  const d = districtAt(GS.cx, GS.cz);
  return d ? d.name : 'Countryside';
}
function worldMapDraw() {
  if (!WMAP.g || !WMAP.w || !WMAP.h) return;
  const g = WMAP.g,
    w = WMAP.w,
    h = WMAP.h,
    dpr = WMAP.dpr,
    k = WMAP.k;
  if (WMAP.pos) {
    const kmh = Math.round(GS.speed * 3.6);
    WMAP.pos.textContent = worldMapPlace() + (kmh > 1 ? ' · ' + kmh + ' km/h' : '');
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#0c1217';
  g.fillRect(0, 0, w, h);
  g.save();
  g.setTransform(k * dpr, 0, 0, k * dpr, (w / 2 - WMAP.x * k) * dpr, (h / 2 - WMAP.z * k) * dpr);
  g.lineCap = g.lineJoin = 'round';
  if (typeof SUBURBS !== 'undefined') {
    g.fillStyle = '#121a21';
    for (const [, x0, z0, x1, z1] of SUBURBS) g.fillRect(x0, z0, x1 - x0, z1 - z0);
    if (typeof SW_SUB !== 'undefined') {
      g.beginPath();
      SW_SUB.poly.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
      g.closePath();
      g.fill();
    }
  }
  if (ROADS.cityBox) {
    const [cx0, cz0, cx1, cz1] = ROADS.cityBox;
    g.fillStyle = '#151e27';
    g.fillRect(cx0, cz0, cx1 - cx0, cz1 - cz0);
  }
  if (ROADS.city && ROADS.city.blocks) {
    const B = ROADS.city.blocks,
      U = ROADS.city.uses;
    for (let i = 0; i < B.length; i++) {
      const b = B[i],
        u = U[i].use;
      g.fillStyle =
        u === 'park' || u === 'garden'
          ? '#1e462d'
          : u === 'plaza' || u === 'civic'
            ? '#2a323b'
            : u === 'petrol' || u === 'mall' || u === 'cinema' || u === 'arena' || u === 'market'
              ? '#273444'
              : '#1b242e';
      g.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
    }
  }
  mapWater(g, Math.max(TRK.bx1 + 240, WMAP.x + w / (2 * k) + 120));
  // GP circuit
  g.strokeStyle = '#3d4753';
  g.lineWidth = Math.max(TRK.hw * 2, 3.2 / k);
  g.beginPath();
  for (let i = 0; i <= TRK.N; i += 4) g.lineTo(TRK.x[i % TRK.N], TRK.z[i % TRK.N]);
  g.closePath();
  g.stroke();
  g.strokeStyle = 'rgba(232,238,245,.45)';
  g.lineWidth = Math.max(2.2, 1.1 / k);
  g.stroke();
  // start/finish marker on circuit
  g.strokeStyle = '#fff';
  g.lineWidth = Math.max(4, 2 / k);
  g.beginPath();
  g.moveTo(TRK.x[0] - TRK.tz[0] * (TRK.hw + 2), TRK.z[0] + TRK.tx[0] * (TRK.hw + 2));
  g.lineTo(TRK.x[0] + TRK.tz[0] * (TRK.hw + 2), TRK.z[0] - TRK.tx[0] * (TRK.hw + 2));
  g.stroke();
  // road network
  const roadPass = (list, filter, color, scale) => {
    g.strokeStyle = color;
    for (const r of list) {
      if (!filter(r)) continue;
      g.lineWidth = Math.max(r.hw * scale, 1.6 / k);
      g.beginPath();
      for (const p of r.pts) g.lineTo(p[0], p[2]);
      g.stroke();
    }
  };
  roadPass(ROADS.pads, () => true, 'rgba(215,224,234,.55)', 1.55);
  roadPass(ROADS.list, r => r.kind === RK.SIDE || r.kind === RK.SUBURB, 'rgba(195,206,218,.48)', 1.55);
  roadPass(ROADS.list, r => r.kind === RK.COUNTRY || r.kind === RK.RAMP, 'rgba(218,226,236,.64)', 1.65);
  roadPass(ROADS.list, r => r.kind === RK.AVENUE, 'rgba(236,241,247,.76)', 1.6);
  roadPass(ROADS.list, r => r.kind === RK.HIGHWAY, '#647080', 1.65);
  for (const J of ROADS.junctions)
    for (const a of J.arms) {
      const r = ROADS.list[a.ri],
        p = linkAt(r, a.s);
      g.strokeStyle = r.kind === RK.HIGHWAY ? '#647080' : r.kind === RK.AVENUE ? 'rgba(236,241,247,.76)' : 'rgba(205,215,226,.55)';
      g.lineWidth = Math.max(r.hw * 1.55, 1.6 / k);
      g.beginPath();
      g.moveTo(J.x, J.z);
      g.lineTo(p.x, p.z);
      g.stroke();
    }
  g.strokeStyle = 'rgba(245,184,28,.75)';
  for (const r of ROADS.list) {
    if (r.kind !== RK.HIGHWAY) continue;
    g.lineWidth = Math.max(1.8, 1 / k);
    g.beginPath();
    for (const p of r.pts) g.lineTo(p[0], p[2]);
    g.stroke();
  }
  const A = RACE,
    R = A.route,
    racing = !!R && A.st !== RS.OVER;
  if (racing) mapRoute(g, R, k);
  mapBlips(g, k, true, 5.5);
  // player marker
  g.save();
  g.translate(GS.cx, GS.cz);
  g.rotate(GS.yaw + PI / 2);
  const ar = 9.5 / k;
  g.beginPath();
  g.arc(0, 0, ar * 1.35, 0, TAU);
  g.fillStyle = 'rgba(245,184,28,.24)';
  g.fill();
  g.lineWidth = 2.4 / k;
  g.strokeStyle = '#111';
  g.beginPath();
  g.moveTo(0, -ar);
  g.lineTo(ar * 0.72, ar * 0.8);
  g.lineTo(0, ar * 0.4);
  g.lineTo(-ar * 0.72, ar * 0.8);
  g.closePath();
  g.stroke();
  g.fillStyle = '#fff';
  g.fill();
  g.restore();
  g.restore();
  // screen-space district labels
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const lb of WMAP.labels) {
    if (lb.tier && k < 0.34) continue;
    const sx = w / 2 + (lb.x - WMAP.x) * k,
      sy = h / 2 + (lb.z - WMAP.z) * k;
    if (sx < -60 || sx > w + 60 || sy < -20 || sy > h + 20) continue;
    g.font = (lb.tier ? '600 11px' : '700 12px') + ' -apple-system,Helvetica,Arial,sans-serif';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(9,11,14,.88)';
    g.strokeText(lb.name, sx, sy);
    g.fillStyle = lb.tier ? 'rgba(225,232,240,.84)' : '#f5b81c';
    g.fillText(lb.name, sx, sy);
  }
  // scale bar
  const steps = [100, 200, 500, 1000, 2000],
    sm = steps.find(m => m * k >= 64) || 2000,
    bw = sm * k,
    bx = w - 20 - bw,
    by = h - 18;
  g.fillStyle = 'rgba(9,11,14,.72)';
  g.fillRect(bx - 10, by - 22, bw + 20, 30);
  g.strokeStyle = 'rgba(255,255,255,.85)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(bx, by - 4);
  g.lineTo(bx, by);
  g.lineTo(bx + bw, by);
  g.lineTo(bx + bw, by - 4);
  g.stroke();
  g.font = '600 11px -apple-system,Helvetica,Arial,sans-serif';
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'bottom';
  g.fillText(sm >= 1000 ? sm / 1000 + ' km' : sm + ' m', bx + bw / 2, by - 4);
}

// ---------- texts ----------
const metres = m => (m < 10 ? m.toFixed(1) : Math.round(m)) + ' m';
const farLeft = m => (m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.ceil(m / 10) * 10 + ' m') + ' left';
function racePrompt() {
  const A = RACE;
  if (A.st === RS.RUN) {
    if (A.lost > 1.5) return 'Off the route - R puts you back';
    if (A.missed) return 'Missed a checkpoint - R puts you back';
    if (A.wrong > 1) return 'Wrong way';
    if (A.foeDone) return CAR_LIST[A.idx].name + ' has finished - bring it home';
    return '';
  }
  if (A.st !== RS.OFF) return '';
  if (A.call) return 'Honk again to race ' + CAR_LIST[A.call.type - RC_FIRST].name;
  return A.near ? 'Honk twice to race ' + CAR_LIST[A.near.type - RC_FIRST].name : '';
}
function raceBig() {
  const A = RACE;
  if (A.st === RS.COUNT && A.t >= RC_READY) return String(Math.max(1, 3 - Math.floor(A.t - RC_READY)));
  return A.st === RS.RUN && A.t < 1 ? 'GO' : '';
}
function raceCard() {
  const A = RACE;
  if (A.st !== RS.OVER) return '';
  const [won, lost] = raceRecord(A.idx),
    name = CAR_LIST[A.idx].name;
  return (
    (A.won ? 'You win' : 'You lose') +
    '\n' +
    (A.won ? 'Ahead of ' : 'Behind ') +
    name +
    ' by ' +
    metres(Math.abs(A.margin)) +
    '\n' +
    'Against this car: ' +
    won +
    ' won - ' +
    lost +
    ' lost'
  );
}
// two honks with nobody around get an answer
function honkAlone() {
  if (!RACE.lonely) return;
  RACE.lonely = false;
  uiToast(
    TRAFFIC.mode
      ? 'No racer close enough - look for the gold dots on the map'
      : 'Traffic is off, nobody to challenge - press N, or pick a rival in the menu',
  );
}
function raceHudFrame() {
  if (!RH.on) return;
  const A = RACE;
  hudDark(A.dark);
  hudText('ask', racePrompt());
  hudText('big', raceBig());
  hudText('card', raceCard());
  honkAlone();
  RH.tick++;
  if (RH.tick & 1) {
    mapDraw();
    return;
  }
  const run = A.st === RS.RUN || A.st === RS.COUNT;
  RH.el.race.style.display = run ? 'flex' : 'none';
  if (!run || RH.tick % 6) return;
  const gap = raceGap(),
    off = A.st === RS.RUN;
  hudText('pos', off ? (gap >= 0 ? '1st' : '2nd') : '');
  hudText('left', farLeft(raceLeft()));
  hudText('gap', off ? (gap >= 0 ? '+' : '-') + Math.round(Math.abs(gap)) + ' m' : '');
  RH.el.gap.style.color = gap >= 0 ? RH_ROUTE : RH_RIVAL;
}

// ---------- menu section ----------
function raceMenuInit() {
  const box = $('rivals');
  UI.rivals = CAR_LIST.map((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = 'Race the ' + c.name + ' right away';
    b.onclick = () => raceFromMenu(i);
    box.appendChild(b);
    return b;
  });
  $('b2').onclick = () => {
    raceQuit();
    uiSet(ST.JOGO);
    uiToast('Race over - nothing goes on the record');
  };
}
function raceMenuFill() {
  UI.rivals.forEach((b, i) => {
    const [won, lost] = raceRecord(i);
    b.innerHTML = CAR_LIST[i].name + '<small>' + won + ' won - ' + lost + ' lost</small>';
  });
  $('b2').style.display = UI.st === ST.PAUSA && raceOn() ? '' : 'none';
}
function raceFromMenu(i) {
  sndStart();
  if (UI.st !== ST.INICIO && !(UI.st === ST.PAUSA && UI.back === ST.JOGO)) uiDrive();
  raceQuit();
  uiSet(ST.JOGO);
  raceBegin(i, null);
}
