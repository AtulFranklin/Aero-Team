// What a race looks like in the world: chevrons on the road, corner arrows, gates of light, the finish gantry and the
// markers over cars worth racing. Everything that glows is rebuilt each frame into one small vertex buffer.
const SW_QUADS = 260,
  SW_FLOATS = 9, // position, uv, colour
  SW_LINE = 12, // chevrons on the road
  SW_STEP = 12, // metres between them
  SW_MARKS = 4, // markers at most
  SW_ARCH = 4.4, // height of a checkpoint
  SW_MARK_FAR = 170;
const SW_GOLD = [1, 0.5, 0.03],
  SW_WARN = [1, 0.2, 0.03],
  SW_STOP = [1, 0.04, 0.02],
  SW_RIVAL = [1, 0.13, 0.03],
  SW_WHITE = [1, 0.92, 0.75];
const SHOW = {
  fam: null,
  vb: null,
  data: new Float32Array(SW_QUADS * 6 * SW_FLOATS),
  n: 0, // vertices in use
  set: null, // finish gantries by road width
  gantry: new Map(),
  slot: 0,
  V: null, // speeds the player's car could do on this route
  route: null,
};

// ---------- light strips ----------
const _qc = new Float32Array(4);
function glowColor(rgb, a) {
  _qc[0] = rgb[0];
  _qc[1] = rgb[1];
  _qc[2] = rgb[2];
  _qc[3] = a;
}
function glowV(x, y, z, u, v) {
  const D = SHOW.data,
    o = SHOW.n++ * SW_FLOATS;
  D[o] = x;
  D[o + 1] = y;
  D[o + 2] = z;
  D[o + 3] = u;
  D[o + 4] = v;
  D.set(_qc, o + 5);
}
// strip from a to b, half = [x, y, z] from its middle to one edge
const _sa = new Float32Array(3),
  _sb = new Float32Array(3),
  _sh = new Float32Array(3);
function glowStrip(v0, v1, fade) {
  if (SHOW.n + 6 > SW_QUADS * 6) return;
  const a = _sa,
    b = _sb,
    h = _sh,
    top = _qc[3];
  glowV(a[0] - h[0], a[1] - h[1], a[2] - h[2], -1, v0);
  glowV(a[0] + h[0], a[1] + h[1], a[2] + h[2], 1, v0);
  _qc[3] = top * fade;
  glowV(b[0] + h[0], b[1] + h[1], b[2] + h[2], 1, v1);
  glowV(b[0] - h[0], b[1] - h[1], b[2] - h[2], -1, v1);
  // second triangle reuses two corners
  const D = SHOW.data,
    o = (SHOW.n - 4) * SW_FLOATS;
  D.copyWithin(o + 4 * SW_FLOATS, o, o + SW_FLOATS);
  D.copyWithin(o + 5 * SW_FLOATS, o + 2 * SW_FLOATS, o + 3 * SW_FLOATS);
  SHOW.n += 2;
  _qc[3] = top;
}
const set3 = (o, x, y, z) => {
  o[0] = x;
  o[1] = y;
  o[2] = z;
};
// point beside the route: s along it, d to the right, h above the road
function glowAt(o, R, s, d, h) {
  o[0] = routeVal(R, R.X, s) - routeVal(R, R.TZ, s) * d;
  o[1] = routeVal(R, R.Y, s) + h;
  o[2] = routeVal(R, R.Z, s) + routeVal(R, R.TX, s) * d;
}

// ---------- pieces ----------
// leaning arrow head on the racing line, redder the harder the player has to brake for it
function showChevrons(R) {
  const v = Math.max(0, VEH.vx),
    first = Math.ceil((RACE.s + 8) / SW_STEP) * SW_STEP;
  for (let k = 0; k < SW_LINE; k++) {
    const s = first + k * SW_STEP;
    if (s > R.finish - 4) return;
    const u = routeVal(R, SHOW.V, s),
      brake = (v * v - u * u) / (2 * Math.max(6, s - RACE.s)),
      rgb = brake > 11 ? SW_STOP : brake > 6 ? SW_WARN : SW_GOLD,
      o = routeVal(R, R.O, s),
      near = sat((s - RACE.s - 6) / 10);
    glowColor(rgb, 0.9 * near * (1 - k / (SW_LINE + 6)));
    for (const side of [-1, 1]) {
      glowAt(_sa, R, s + 1.6, o, 0.32);
      glowAt(_sb, R, s - 0.9, o + side * 1.25, 0.32);
      set3(_sh, routeVal(R, R.TX, s) * 0.85, 0.25, routeVal(R, R.TZ, s) * 0.85);
      glowStrip(k, k + 0.4, 0.75);
    }
  }
}
// arrows of light across the road that is not taken
function showCorners(R) {
  let shown = 0;
  for (const m of R.marks) {
    if (m.s < RACE.s + 4 || m.s > RACE.s + 260 || !m.turn) continue;
    const s = m.s - m.half,
      tx = routeVal(R, R.TX, s),
      tz = routeVal(R, R.TZ, s),
      far = m.half * 2 + 1.5,
      x = routeVal(R, R.X, s) + tx * far,
      z = routeVal(R, R.Z, s) + tz * far,
      dir = Math.sign(m.turn),
      big = 1 + (m.s - RACE.s) / 150, // still readable from afar
      y = ROADS.junctions[m.j].y + 0.7 + 1.2 * big,
      nx = -tz * dir,
      nz = tx * dir;
    glowColor(SW_GOLD, 0.95 * sat((260 - (m.s - RACE.s)) / 60));
    for (let k = -1; k <= 1; k++)
      for (const up of [-1, 1]) {
        const at = k * 2.5 * big;
        set3(_sa, x + nx * (at + 0.7 * big), y, z + nz * (at + 0.7 * big));
        set3(_sb, x + nx * (at - 0.5 * big), y + up * 1.15 * big, z + nz * (at - 0.5 * big));
        set3(_sh, nx * 0.48 * big, 0, nz * 0.48 * big);
        glowStrip(-k, -k + 0.3, 1);
      }
    if (++shown === 2) return;
  }
}
// arch of light: two posts, a beam on top and a line on the road
function showGate(R, s, alpha) {
  const half = gateHalf(R, s),
    tx = routeVal(R, R.TX, s),
    tz = routeVal(R, R.TZ, s);
  glowColor(SW_GOLD, alpha);
  for (const side of [-1, 1])
    for (const flat of [0, 1]) {
      glowAt(_sa, R, s, side * half, 0);
      glowAt(_sb, R, s, side * half, SW_ARCH);
      set3(_sh, (flat ? tx : -tz) * 0.36, 0, (flat ? tz : tx) * 0.36);
      glowStrip(0, 2, 0.6);
    }
  glowColor(SW_GOLD, alpha * 0.35);
  glowAt(_sa, R, s, -half, 0.09);
  glowAt(_sb, R, s, half, 0.09);
  set3(_sh, tx * 0.22, 0, tz * 0.22);
  glowStrip(0, half * 0.5, 1);
  glowColor(SW_GOLD, alpha * 0.75);
  glowAt(_sa, R, s, -half, SW_ARCH);
  glowAt(_sb, R, s, half, SW_ARCH);
  set3(_sh, 0, 0.2, 0);
  glowStrip(0, half * 0.5, 1);
}
// turning gem over a car
function showGem(c, rgb, alpha) {
  const y = c.y + TCARS.types[c.type].h + 0.75 + 0.1 * Math.sin(RT[0] * 3 + c.k),
    a = RT[0] * 1.8;
  for (let k = 0; k < 4; k++) {
    const p = a + (k * PI) / 2,
      q = p + PI / 2,
      face = 0.45 + 0.55 * Math.abs(Math.sin(p + PI / 4));
    glowColor(rgb, alpha * face);
    set3(_sa, c.x + (Math.cos(p) + Math.cos(q)) * 0.17, y + 0.3, c.z + (Math.sin(p) + Math.sin(q)) * 0.17);
    set3(_sb, c.x, y - 0.35, c.z);
    set3(_sh, (Math.cos(q) - Math.cos(p)) * 0.17, 0, (Math.sin(q) - Math.sin(p)) * 0.17);
    gemFace();
  }
}
// strip that closes to a point
function gemFace() {
  if (SHOW.n + 6 > SW_QUADS * 6) return;
  glowV(_sa[0] - _sh[0], _sa[1], _sa[2] - _sh[2], -0.8, 0);
  glowV(_sa[0] + _sh[0], _sa[1], _sa[2] + _sh[2], 0.8, 0);
  glowV(_sb[0], _sb[1], _sb[2], 0, 0.3);
}
function showMarkers() {
  if (raceOn() || RACE.st === RS.OVER) {
    if (RV.car) showGem(RV.car, SW_RIVAL, 0.95);
    return;
  }
  let left = SW_MARKS;
  for (const c of TRAFFIC.cars) {
    if (!left || !isRacer(c)) continue;
    const d = Math.hypot(c.x - VEH.x, c.z - VEH.z);
    if (d > SW_MARK_FAR) continue;
    left--;
    showGem(c, c === RACE.call ? SW_WHITE : SW_GOLD, 0.95 * sat((SW_MARK_FAR - d) / 40));
  }
}

// ---------- finish gantry ----------
const SW_FONT = {
  F: [31, 16, 30, 16, 16, 16, 16],
  I: [14, 4, 4, 4, 4, 4, 14],
  N: [17, 25, 21, 19, 17, 17, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  H: [17, 17, 17, 31, 17, 17, 17],
};
// letters out of small boxes on a plane facing dir * x
function gantryText(mb, text, y, dir) {
  const cell = 0.135,
    w = text.length * 6 - 1;
  [...text].forEach((ch, n) =>
    SW_FONT[ch].forEach((row, r) => {
      for (let c = 0; c < 5; c++)
        if (row & (16 >> c)) {
          const z = -dir * (n * 6 + c - (w - 1) / 2) * cell;
          mb.box(dir * 0.17, y + (3 - r) * cell, z, 0.03, cell, cell);
        }
    }),
  );
}
// posts beside the road, a beam with letters on both faces and a chequered line on the asphalt
function gantryMesh(hw) {
  const mb = new MeshBuilder(1 << 12),
    post = hw + RC_POST,
    y0 = 5.3;
  const dark = () => mb.mat(2).color(0.012, 0.013, 0.016),
    gold = () => mb.mat(2).color(0.75, 0.42, 0.02),
    white = () => mb.mat(0).color(0.72, 0.72, 0.7);
  for (const z of [-post, post]) {
    dark();
    mb.box(0, 3.2, z, 0.26, 6.4, 0.26);
    mb.box(0, 0.15, z, 0.9, 0.3, 0.6);
    gold();
    mb.box(0, 1.2, z, 0.3, 0.5, 0.3);
  }
  dark();
  mb.box(0, y0 + 0.55, 0, 0.28, 1.3, post * 2);
  gold();
  mb.box(0, y0 + 1.25, 0, 0.34, 0.09, post * 2 + 0.3);
  mb.box(0, y0 - 0.15, 0, 0.34, 0.09, post * 2 + 0.3);
  mb.mat(3).color(1, 0.88, 0.62);
  gantryText(mb, 'FINISH', y0 + 0.55, 1);
  gantryText(mb, 'FINISH', y0 + 0.55, -1);
  const n = Math.max(3, Math.floor((post - 3) / 0.32)); // chequers on both sides of the letters
  for (let k = 0; k < n; k++)
    for (let r = 0; r < 4; r++) {
      if ((k + r) & 1) continue;
      white();
      for (const dir of [-1, 1]) for (const x of [-1, 1]) mb.box(x * 0.15, y0 + 0.07 + r * 0.32, dir * (2.9 + k * 0.32), 0.02, 0.32, 0.32);
    }
  const cell = 0.5,
    m = Math.floor((hw * 2) / cell);
  for (let r = -1; r <= 1; r++)
    for (let k = 0; k < m; k++) {
      if ((k + r) & 1) dark();
      else white();
      const z0 = (k - m / 2) * cell,
        x0 = (r - 0.5) * cell;
      mb.quad(x0, 0.03, z0, x0, 0.03, z0 + cell, x0 + cell, 0.03, z0 + cell, x0 + cell, 0.03, z0);
    }
  return mb;
}
// puts the gantry of the right width on the finish line, or hides them all
function showFinish(R) {
  for (const it of SHOW.gantry.values()) it.on = false;
  if (!R) return;
  const s = R.finish,
    hw = roadHalf(R, s);
  if (!SHOW.gantry.has(hw)) SHOW.gantry.set(hw, SHOW.set.add(gantryMesh(hw).upload(), SHOW.slot, 3));
  SHOW.gantry.get(hw).on = true;
  const M = objModel(SHOW.slot);
  m4rotY(M, -Math.atan2(routeVal(R, R.TZ, s), routeVal(R, R.TX, s)));
  M[12] = routeVal(R, R.X, s);
  M[13] = routeVal(R, R.Y, s);
  M[14] = routeVal(R, R.Z, s);
  objPrev(SHOW.slot).set(M);
}

// ---------- frame ----------
function showBuild() {
  const S = SHOW;
  S.fam = mkFwdFamily('raceGlow', {
    src: 'race_glow',
    buffers: [
      {
        arrayStride: SW_FLOATS * 4,
        attributes: [
          { shaderLocation: 0, offset: 0, format: 'float32x3' },
          { shaderLocation: 1, offset: 12, format: 'float32x2' },
          { shaderLocation: 2, offset: 20, format: 'float32x4' },
        ],
      },
    ],
    blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } },
  });
  S.vb = mkBuf(S.data.byteLength, BU.V);
  S.set = new MeshSet(mkFamily('race', { src: 'mat_test', noCube: true }));
  S.slot = objSlot();
  R.drawables.push(S.set);
  R.transparents.push({ draw: showDraw });
  R.preFrame.push(showFrame);
}
function showFrame() {
  const S = SHOW,
    A = RACE,
    Q = A.st === RS.OFF ? null : A.route;
  if (S.route !== Q) {
    S.route = Q;
    S.V = Q && rivalSpeeds(Q, CAR_SPECS[VEH.car], 0.84);
    showFinish(Q);
  }
  S.n = 0;
  if (!TRAFFIC.on) return;
  showMarkers();
  if (Q && A.st !== RS.OVER) {
    showChevrons(Q);
    showCorners(Q);
    for (let k = A.gate; k < Math.min(A.gate + 2, A.gates.length - 1); k++)
      if (A.gates[k] < A.s + 420) showGate(Q, A.gates[k], k === A.gate ? 0.95 : 0.4);
  }
  if (S.n) G.dev.queue.writeBuffer(S.vb, 0, S.data, 0, S.n * SW_FLOATS);
}
function showDraw(pass) {
  if (!SHOW.fam.pipe || !SHOW.n) return;
  pass.setPipeline(SHOW.fam.pipe);
  pass.setVertexBuffer(0, SHOW.vb);
  pass.draw(SHOW.n);
}
BUILD.push(async () => {
  if (GAME.mode === 'game') showBuild();
});
