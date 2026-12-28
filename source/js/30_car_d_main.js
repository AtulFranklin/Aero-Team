// Player cars: paints, the models, shared object slots and selection. A model is built the first time it is picked.
const CAR_PAINTS = [
  { name: 'Giallo Orion', rgb: [0.76, 0.44, 0.02], css: '#f5b81c' },
  { name: 'Arancio Borealis', rgb: [0.82, 0.18, 0.014], css: '#f05418' },
  { name: 'Verde Ithaca', rgb: [0.22, 0.56, 0.038], css: '#6bc420' },
  { name: 'Blu Caelum', rgb: [0.06, 0.22, 0.62], css: '#286ce8' },
  { name: 'Bianco Monocerus', rgb: [0.78, 0.8, 0.82], css: '#eaeef2' },
  { name: 'Nero Noctis', rgb: [0.025, 0.026, 0.03], css: '#1e2024' },
  { name: 'Rosso Vela', rgb: [0.46, 0.012, 0.014], css: '#b3141a' },
  { name: 'Argento Lunare', rgb: [0.44, 0.46, 0.48], css: '#b4b9bf' },
  { name: 'Verde Foresta', rgb: [0.012, 0.085, 0.04], css: '#1f5237' },
  { name: 'Blu Abisso', rgb: [0.01, 0.035, 0.12], css: '#1b2f5e' },
];
const CAR_LIST = [];
let CAR_IDX = 0;
const CAR_GPU = { fam: null, tex: null, bg: null, body: 0, wheel: [0, 0, 0, 0], hub: [0, 0], steer: 0 }; // slots shared by all models, one is visible at a time
const _cp0 = m4(),
  _cp1 = m4(),
  CAR_Z4 = new Float32Array(4);

function carMake(S, idx) {
  const hx = S.L / 2,
    hz = S.track / 2,
    C = {
      key: S.key,
      name: S.name,
      idx,
      spec: S,
      wheelR: S.R,
      wheelbase: S.L,
      hood: S.hood,
      hubs: [
        [hx, S.R, -hz],
        [hx, S.R, hz],
        [-hx, S.R, -hz],
        [-hx, S.R, hz],
      ],
      slotBody: 0,
      slotWheel: CAR_GPU.wheel,
      slotSteer: 0,
      inp: new Float64Array(2),
      steerMat: m4(),
      paintIdx: 0,
      paintRGB: new Float32Array(CAR_PAINTS[0].rgb),
      set: null,
      glass: null,
      tris: 0,
      setPaint(i) {
        const n = CAR_PAINTS.length,
          k = ((i % n) + n) % n;
        for (const c of CAR_LIST) {
          c.paintIdx = k;
          c.paintRGB.set(CAR_PAINTS[k].rgb);
        }
      },
      build() {
        if (!C.set) carBuild(C);
      },
      place(body, spin, susp) {
        carPlace(C, body, spin, susp);
      },
    };
  m4translate(C.steerMat, S.inside.wheel[0], S.inside.wheel[1] - (S.drop || 0), -S.inside.seat[2]);
  m4mul(C.steerMat, C.steerMat, m4rotZ(_cp0, S.inside.rake || 2.83));
  return C;
}

function carBuild(C) {
  const S = C.spec,
    P = CAR_GPU,
    set = (C.set = new MeshSet(P.fam)),
    glass = (C.glass = new GlassSet()),
    mb = new MeshBuilder(1 << 16),
    gl = new MeshBuilder(1 << 13);
  const put = (m, slot, flags) => {
    C.tris += m.ni / 3;
    set.add(m.upload(), slot, flags);
  };
  const ctx = carBuildShell(S, mb, gl, { cell: 0.05, rows: 40, rowsLow: 18 });
  carUnderbody(ctx);
  carInterior(ctx);
  S.lamps(ctx);
  S.parts(ctx);
  carMirror(ctx, ...S.mirror);
  mb.mirror(0, 0, 2);
  gl.mirror(0, 0, 2);
  carCockpit(ctx);
  S.centre(ctx);
  if (S.wing) S.wing(ctx);
  carDrop(S, mb);
  carDrop(S, gl);
  for (const s of [-1, 1]) carRearCaliper(mb, S, s);
  C.tris += gl.ni / 3;
  put(mb, P.body, 3);
  glass.add_(gl.upload(), P.body);
  // wheels face +Z, left ones are turned around by place()
  for (let a = 0; a < 2; a++) {
    const w = new MeshBuilder(1 << 13),
      b = new MeshBuilder(1 << 10);
    carWheel(w, b, S.wheel, S.R, S.rim, a ? S.hwR : S.hwF);
    const wm = w.upload(),
      bm = b.upload();
    C.tris += (2 * w.ni) / 3;
    for (let i = a * 2; i < a * 2 + 2; i++) {
      set.add(wm, P.wheel[i], 3);
      set.add(bm, P.wheel[i], 1);
    }
  }
  for (let i = 0; i < 2; i++) {
    const c = new MeshBuilder(1 << 9);
    carCaliper(c, S.rim, S.hwF, i ? PI - 0.35 : 0.35, S.calip);
    put(c, P.hub[i], 3);
  }
  const st = new MeshBuilder(1 << 11);
  carSteer(st, S.inside.flat);
  put(st, P.steer, 3);
  R.transparents.push(glass);
  glass.visible = CAR_IDX === C.idx;
}
// lowers a finished body over its wheels
function carDrop(S, m) {
  if (S.drop) for (let v = 0; v < m.nv; v++) m.f32[v * 9 + 1] -= S.drop;
}
function carRearCaliper(mb, S, s) {
  mb.push(m4translate(m4(), -S.L / 2, S.R, (s * S.track) / 2));
  if (s < 0) mb.push(m4rotY(m4(), PI));
  carCaliper(mb, S.rim, S.hwR, s > 0 ? 0.35 : PI - 0.35, S.calip);
  if (s < 0) mb.pop();
  mb.pop();
}

function carPlace(C, body, spin, susp) {
  const P = CAR_GPU,
    steer = C.inp[0],
    t = _cp0,
    prm = objParams(P.body);
  objPrev(P.body).set(objModel(P.body));
  objModel(P.body).set(body);
  prm[4] = C.paintRGB[0];
  prm[5] = C.paintRGB[1];
  prm[6] = C.paintRGB[2];
  prm[7] = 1;
  for (let i = 0; i < 4; i++) {
    const s = P.wheel[i],
      h = C.hubs[i],
      left = (i & 1) === 0,
      a = -(i < 2 ? steer : 0) + (left ? PI : 0),
      c = Math.cos(a),
      n = Math.sin(a),
      g = left ? spin[i] : -spin[i],
      cg = Math.cos(g),
      sg = Math.sin(g);
    objPrev(s).set(objModel(s));
    t[3] = t[7] = t[11] = 0;
    t[8] = n;
    t[9] = 0;
    t[10] = c;
    t[12] = h[0];
    t[13] = h[1] + susp[i];
    t[14] = h[2];
    t[15] = 1;
    if (i < 2) {
      const k = P.hub[i];
      t[0] = c;
      t[1] = 0;
      t[2] = -n;
      t[4] = 0;
      t[5] = 1;
      t[6] = 0;
      objPrev(k).set(objModel(k));
      m4mul(objModel(k), body, t);
    }
    t[0] = c * cg;
    t[1] = sg;
    t[2] = -n * cg;
    t[4] = -c * sg;
    t[5] = cg;
    t[6] = n * sg;
    m4mul(objModel(s), body, t);
  }
  objPrev(P.steer).set(objModel(P.steer));
  m4mul(t, C.steerMat, m4rotX(_cp1, -C.inp[1]));
  m4mul(objModel(P.steer), body, t);
}

// any index is valid, the picked car takes over the paint of the last one
function carSelect(idx) {
  const n = CAR_LIST.length,
    old = CAR_LIST[CAR_IDX];
  CAR_IDX = (((idx | 0) % n) + n) % n;
  const C = CAR_LIST[CAR_IDX];
  if (CAR_GPU.fam) C.build(); // before boot only the index is kept
  for (const c of CAR_LIST) if (c.glass) c.glass.visible = c === C;
  if (old) C.setPaint(old.paintIdx);
  return CAR_IDX;
}
[TORO, GT8, SCARLATTO, KAIZEN, NORDRING, AURELIAN, KESTREL, ZEPHYR].forEach((S, i) => CAR_LIST.push(carMake(S, i)));
const CAR = CAR_LIST[0];

BUILD.push(async () => {
  const P = CAR_GPU;
  P.fam = mkFamily('car', { src: 'mat_car', noCube: true });
  P.body = objSlot();
  for (let i = 0; i < 4; i++) P.wheel[i] = objSlot();
  P.hub = [objSlot(), objSlot()];
  P.steer = objSlot();
  for (const c of CAR_LIST) {
    c.slotBody = P.body;
    c.slotSteer = P.steer;
  }
  P.tex = carAtlas();
  R.drawables.push({
    draw(pass, ctx) {
      const C = CAR_LIST[CAR_IDX];
      if (!C.set || P.hidden || (ctx.kind === KIND.SHADOW && ctx.cascade === 3)) return;
      pass.setBindGroup(3, carBind());
      C.set.draw(pass, ctx);
    },
  });
  carSelect(GAME.mode === 'car' && /^\d$/.test(Q.get('car')) ? +Q.get('car') : CAR_IDX);
  const M = m4();
  for (let k = 0; k < 2; k++) CAR_LIST[CAR_IDX].place(M, CAR_Z4, CAR_Z4);
  if (GAME.mode === 'car') carStudio();
});
// atlas bind group shared by every mesh of the car family
function carBind() {
  const P = CAR_GPU;
  return P.bg || (P.bg = G.dev.createBindGroup({ layout: P.fam.bgl3, entries: [{ binding: 0, resource: P.tex.createView() }] }));
}

// ?scene=car&car=0..7 or t0..t11 (traffic bodies), ang / d / h place the camera; __car switches from the console
function carStudio() {
  const M = m4(),
    floor = new MeshBuilder(16),
    fs = new MeshSet(R.families.test || mkFamily('test', { src: 'mat_test' })),
    ang = +(Q.get('ang') || 0.72),
    dist = +(Q.get('d') || 4.8);
  floor.mat(0).color(0.11, 0.11, 0.115);
  floor.quad(-30, 0, -30, -30, 0, 30, 30, 0, 30, 30, 0, -30, 0, 0, 12, 12);
  fs.add(floor.upload(), objSlot(), 7);
  R.drawables.push(fs);
  const api = (window.__car = {
    traffic: -1,
    steer: 0.25,
    show(k) {
      const t = /^t(\d+)$/.exec(k);
      api.traffic = t ? +t[1] : -1;
      CAR_GPU.hidden = !!t;
      if (t) {
        TCARS.pool(1);
        TCARS.set(0, api.traffic, 0.3, 0.32, 0.34);
        TCARS.show(0, true);
        for (const c of CAR_LIST) if (c.glass) c.glass.visible = false;
      } else {
        TCARS.show(0, false);
        carSelect(+k);
      }
      api.pose();
      api.pose();
    },
    paint(i) {
      CAR.setPaint(i);
      api.pose();
    },
    lights(brake, rev) {
      const p = objParams(CAR_GPU.body);
      p[0] = brake;
      p[1] = rev;
      if (api.traffic >= 0) TCARS.lights(0, brake);
    },
    pose() {
      const C = CAR_LIST[CAR_IDX];
      C.inp[0] = api.steer;
      C.inp[1] = api.steer * 14;
      C.place(M, CAR_Z4, CAR_Z4);
      if (api.traffic >= 0) TCARS.place(0, M, 0, api.steer);
    },
  });
  GAME.init = () => {
    RT[0] = 0;
    RT[2] = 1 / 60;
    R.cube.pos[1] = 0.7;
    api.show(Q.get('car') || '0');
    objParams(CAR_GPU.body)[2] = 1;
    FR.data.set(M, FO.carMat);
    FR.data.set(M, FO.carInv);
    FR.data[FO.car] = 0;
    FR.data[FO.car2] = 0;
    setCamera(Math.sin(ang) * dist, +(Q.get('h') || 1.25), Math.cos(ang) * dist, 0, 0.56, 0, 0.62);
    R.cam.first = true;
  };
  GAME.tick = () => {
    RT[0] += RT[2];
    FR.data.set(CAR.paintRGB, FO.car2 + 1);
  };
}
