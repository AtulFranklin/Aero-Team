// pedestrians: about 90 people kept around the player on sidewalks and crosswalks, a handful in the suburbs. free roam only, the game calls pedsTick
const PEDS = { on: true, n: 90, live: 0, inst: null, buf: null, mesh: null, fam: null, loops: [], rnd: mkRng(1207) };
const PED_WALK = 0,
  PED_TO_KERB = 1,
  PED_WAIT = 2,
  PED_CROSS = 3,
  PED_IDLE = 4;
const PED_SUBURB = 14, // people out for a walk near the player out there
  PED_RANGE = 135,
  PED_STRIDE = 1.5;
const PED_INST = {
  arrayStride: 48,
  stepMode: 'instance',
  attributes: [
    { shaderLocation: 5, offset: 0, format: 'float32x4' },
    { shaderLocation: 6, offset: 16, format: 'float32x4' },
    { shaderLocation: 7, offset: 32, format: 'float32x4' },
  ],
};

// ---- body ----
// stacked ellipses: rings = [y, half width, half depth, forward offset]
function pedLimb(b, bone, slot, x, rings, seg) {
  b.mat(bone, slot);
  const i0 = b.nv,
    n = rings.length;
  rings.forEach((r, j) => {
    const p = rings[Math.max(0, j - 1)],
      q = rings[Math.min(n - 1, j + 1)],
      sl = (p[1] - q[1]) / (q[0] - p[0] || 1e-3);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * TAU,
        c = Math.cos(a),
        s = Math.sin(a);
      b.v(x + c * r[1], r[0], s * r[2] + (r[3] || 0), c, clamp(sl, -3, 3), (s * r[1]) / r[2], k / seg, r[0]);
    }
  });
  for (let j = 0; j < n - 1; j++)
    for (let k = 0; k < seg; k++) {
      const a = i0 + j * (seg + 1) + k;
      b.quadI(a, a + seg + 1, a + seg + 2, a + 1);
    }
}
function pedMesh() {
  const b = new MeshBuilder(2048);
  b.color(1, 1, 1, 1);
  pedLimb(
    b,
    0,
    2,
    0,
    [
      [0.8, 0.03, 0.03],
      [0.82, 0.15, 0.11],
      [0.92, 0.17, 0.125],
      [1.0, 0.155, 0.112],
    ],
    10,
  );
  pedLimb(
    b,
    0,
    1,
    0,
    [
      [0.9, 0.178, 0.132],
      [1.02, 0.168, 0.122],
      [1.18, 0.176, 0.126, 0.005],
      [1.34, 0.2, 0.128, 0.004],
      [1.43, 0.188, 0.105],
      [1.49, 0.1, 0.075],
      [1.52, 0.06, 0.058],
    ],
    12,
  );
  pedLimb(
    b,
    0,
    0,
    0,
    [
      [1.48, 0.052, 0.054, 0.004],
      [1.55, 0.05, 0.054, 0.01],
      [1.57, 0.066, 0.078, 0.022],
      [1.62, 0.078, 0.094, 0.02],
      [1.68, 0.08, 0.1, 0.014],
      [1.74, 0.066, 0.084, 0.008],
      [1.775, 0.02, 0.025, 0.004],
    ],
    10,
  );
  b.mat(0, 0);
  b.quad(-0.013, 1.615, 0.112, 0.013, 1.615, 0.112, 0.004, 1.66, 0.112, -0.004, 1.66, 0.112);
  pedLimb(
    b,
    0,
    4,
    0,
    [
      [1.6, 0.082, 0.07, -0.035],
      [1.67, 0.088, 0.092, -0.012],
      [1.74, 0.078, 0.096, 0.002],
      [1.785, 0.045, 0.06, 0],
      [1.8, 0.004, 0.004],
    ],
    10,
  );
  pedLimb(
    b,
    0,
    7,
    0,
    [
      [1.4, 0.05, 0.03, -0.1],
      [1.46, 0.085, 0.045, -0.085],
      [1.58, 0.09, 0.07, -0.05],
      [1.68, 0.088, 0.09, -0.018],
    ],
    8,
  );
  pedLimb(
    b,
    0,
    6,
    0,
    [
      [1.7, 0.09, 0.104, 0.008],
      [1.71, 0.092, 0.17, 0.05],
      [1.72, 0.091, 0.108, 0.006],
      [1.79, 0.075, 0.085, 0],
      [1.815, 0.01, 0.01],
    ],
    10,
  );
  b.mat(0, 5);
  b.rbox(0, 1.24, -0.19, 0.28, 0.4, 0.15, 0.05, 1);
  for (const sd of [-1, 1]) {
    const o = sd < 0 ? 0 : 1,
      x = sd * 0.088,
      ax = sd * 0.208;
    pedLimb(
      b,
      1 + o,
      2,
      x,
      [
        [0.48, 0.056, 0.062],
        [0.62, 0.068, 0.075],
        [0.78, 0.08, 0.09],
        [0.93, 0.084, 0.1],
      ],
      8,
    );
    pedLimb(
      b,
      3 + o,
      2,
      x,
      [
        [0.07, 0.05, 0.056, -0.012],
        [0.22, 0.05, 0.058, -0.012],
        [0.36, 0.057, 0.066, -0.01],
        [0.52, 0.056, 0.061],
      ],
      8,
    );
    pedLimb(
      b,
      3 + o,
      3,
      x,
      [
        [0.0, 0.046, 0.128, 0.05],
        [0.035, 0.048, 0.132, 0.05],
        [0.07, 0.043, 0.105, 0.03],
        [0.1, 0.04, 0.055, -0.012],
      ],
      8,
    );
    pedLimb(
      b,
      5 + o,
      1,
      ax,
      [
        [1.12, 0.041, 0.045],
        [1.28, 0.048, 0.053],
        [1.38, 0.055, 0.06],
        [1.435, 0.046, 0.05],
        [1.47, 0.015, 0.02],
      ],
      8,
    );
    pedLimb(
      b,
      7 + o,
      1,
      ax,
      [
        [0.92, 0.033, 0.036],
        [1.04, 0.039, 0.042],
        [1.15, 0.042, 0.046],
      ],
      7,
    );
    pedLimb(
      b,
      7 + o,
      0,
      ax,
      [
        [0.79, 0.012, 0.02],
        [0.83, 0.024, 0.036],
        [0.89, 0.022, 0.03],
        [0.93, 0.024, 0.026],
      ],
      6,
    );
  }
  return b;
}

// ---- routes ----
// walking loops: blocks, squares and both sidewalks of suburb streets
// corners and sides run clockwise from the north-west corner and the north side
const PED_TURNS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
function pedLoops() {
  const C = ROADS.city,
    box = (b, own) => ({ x0: b[0], z0: b[1], x1: b[2], z1: b[3], sw: null, cross: null, road: null, ...own }),
    L = C.blocks.map((b, i) => box(b, { sw: C.uses[i].sw, cross: pedCrossings(i) }));
  C.uses.forEach((u, k) => {
    const b = C.blocks[k],
      cx = (b[0] + b[2]) / 2,
      cz = (b[1] + b[3]) / 2;
    if (u.use === 'park') L.push(box([cx - 10.5, cz - 10.5, cx + 10.5, cz + 10.5]));
    if (u.use === 'plaza') {
      const x = b[0] + PLAZA.cx,
        z = b[3] - PLAZA.cz,
        r = 13 + PLAZA.bed + 1.6;
      L.push(box([x - r, z - r, x + r, z + r]));
    }
    if (u.use === 'garden') L.push(box([cx - BASIN.hw - 3, b[1] + BASIN.end - 4, cx + BASIN.hw + 3, b[3] - BASIN.end + 4]));
    if (u.use === 'civic') L.push(box([cx - 26, cz - 26, cx + 26, cz + 26]));
  });
  PEDS.streets = L.length;
  for (const r of ROADS.list)
    if (r.kind === RK.SUBURB && r.L > 40)
      for (const side of [-1, 1]) {
        const xs = r.pts.map(p => p[0]),
          zs = r.pts.map(p => p[2]);
        L.push(box([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], { road: r, side }));
      }
  return L;
}
// ways over the street at each corner of a block: [east-west, north-south], null where no light helps
function pedCrossings(i) {
  const C = ROADS.city,
    [N, E, S, W] = C.uses[i].sides,
    b = C.blocks[i],
    at = (x, z) => C.blocks.findIndex(q => x > q[0] && x < q[2] && z > q[1] && z < q[3]);
  return PED_TURNS.map(([sx, sz]) => {
    const v = sx < 0 ? W : E,
      h = sz < 0 ? N : S,
      J = ROADS.junctions[cityJunction(v.at, h.at)],
      x = sx < 0 ? b[0] : b[2],
      z = sz < 0 ? b[1] : b[3];
    if (!J || J.sig < 0) return [null, null];
    return [at(v.at + sx * (v.hw + 3), z - sz * 3), at(x - sx * 3, h.at + sz * (h.hw + 3))].map((next, axis) =>
      next < 0 ? null : { next, sig: J.sig, axis },
    );
  });
}
function pedsInit() {
  const P = PEDS,
    n = P.n,
    F = () => new Float64Array(n);
  Object.assign(P, {
    x: F(),
    z: F(),
    y: F(),
    yaw: F(),
    vx: F(),
    vz: F(),
    spd: F(),
    ph: F(),
    amp: F(),
    tx: F(),
    tz: F(),
    off: F(),
    s: F(),
    wait: F(),
    size: F(),
    seed: F(),
    loop: new Int16Array(n).fill(-1),
    k: new Int8Array(n),
    dir: new Int8Array(n),
    st: new Uint8Array(n),
    next: new Int16Array(n),
    sig: new Int16Array(n),
    axis: new Uint8Array(n),
  });
  for (let i = 0; i < n; i++) {
    P.seed[i] = (i * 0.6180339887) % 1;
    P.size[i] = 0.93 + 0.13 * P.rnd();
    P.off[i] = P.rnd();
    P.spd[i] = 1.15 + 0.5 * P.rnd();
  }
  P.loops = pedLoops();
  P.near = new Int16Array(P.loops.length);
  P.inst = new Float32Array(n * 12);
  P.buf = mkBuf(P.inst.byteLength, BU.V);
  P.mesh = pedMesh().upload();
  P.fam = mkFamily('peds', { src: 'world_peds', buffers: [VLAYOUT, PED_INST], noCube: true });
  R.drawables.push({ draw: pedsDraw });
}
// next point to walk to: a block corner or a step along a sidewalk
function pedCorner(i) {
  const P = PEDS,
    L = P.loops[P.loop[i]],
    k = P.k[i];
  if (L.road) {
    const p = roadAt(L.road, P.s[i]),
      d = L.side * (L.road.hw + lerp(SUB.verge + 0.4, SUB.walk - 0.35, P.off[i]));
    P.tx[i] = p[0] - p[4] * d;
    P.tz[i] = p[2] + p[3] * d;
    return;
  }
  P.tx[i] = k === 0 || k === 3 ? L.x0 + pedInset(i, L, 3) : L.x1 - pedInset(i, L, 1);
  P.tz[i] = k < 2 ? L.z0 + pedInset(i, L, 0) : L.z1 - pedInset(i, L, 2);
}
function pedInset(i, L, side) {
  const u = PEDS.off[i];
  return !L.sw ? 1.2 * u : L.sw[side] > 3 ? 1.7 + 1.5 * u : 0.95 + 0.7 * u;
}
// drops a person somewhere on a loop near the player but not right next to the car
function pedSpawn(i, px, pz, first) {
  const P = PEDS;
  let m = 0;
  for (let l = 0; l < P.loops.length; l++) {
    const L = P.loops[l],
      dx = Math.max(L.x0 - px, 0, px - L.x1),
      dz = Math.max(L.z0 - pz, 0, pz - L.z1);
    if (dx * dx + dz * dz < 100 * 100) P.near[m++] = l;
  }
  P.loop[i] = -1;
  if (!m) return;
  for (let t = 0; t < 6; t++) {
    const l = P.near[Math.floor(P.rnd() * m)],
      L = P.loops[l];
    P.loop[i] = l;
    P.k[i] = Math.floor(P.rnd() * 4);
    P.dir[i] = P.rnd() < 0.5 ? 1 : -1;
    if (L.road) P.s[i] = P.rnd() * L.road.L;
    pedCorner(i);
    const ax = P.tx[i],
      az = P.tz[i];
    pedNext(i, L);
    pedCorner(i);
    const f = P.rnd();
    P.x[i] = ax + (P.tx[i] - ax) * f;
    P.z[i] = az + (P.tz[i] - az) * f;
    const d = Math.hypot(P.x[i] - px, P.z[i] - pz);
    if (d < PED_RANGE - 10 && (d > 70 || (first && d > 9))) break;
    P.loop[i] = -1;
  }
  if (P.loop[i] < 0) return;
  P.st[i] = PED_WALK;
  P.vx[i] = P.vz[i] = 0;
  P.wait[i] = 0;
  P.yaw[i] = Math.atan2(P.tz[i] - P.z[i], P.tx[i] - P.x[i]);
  if (P.rnd() < 0.16) {
    P.st[i] = PED_IDLE;
    P.wait[i] = 6 + 20 * P.rnd();
    P.yaw[i] += P.rnd() < 0.5 ? 1.4 : -1.4;
  }
}
function pedNext(i, L) {
  const P = PEDS;
  if (!L.road) {
    P.k[i] = (P.k[i] + P.dir[i] + 4) & 3;
    return;
  }
  // turn round where the sidewalk meets another street
  if (P.s[i] + P.dir[i] * 7 < 0 || P.s[i] + P.dir[i] * 7 > L.road.L) P.dir[i] = -P.dir[i];
  P.s[i] += P.dir[i] * 7;
}
// reached a corner: walk on over the crossing when there is a light, otherwise turn along the block
function pedArrive(i) {
  const P = PEDS,
    L = P.loops[P.loop[i]],
    k = P.k[i],
    p = (k - P.dir[i] + 4) & 3,
    hx = PED_TURNS[k][0] !== PED_TURNS[p][0], // came along an east-west side
    way = L.cross && L.cross[k][hx ? 0 : 1];
  if (way && P.rnd() < 0.55) {
    const lat = CITY_R + 1.2 + 2.2 * P.off[i],
      [sx, sz] = PED_TURNS[k];
    P.sig[i] = way.sig;
    P.axis[i] = way.axis;
    P.next[i] = way.next;
    P.st[i] = PED_TO_KERB;
    P.tx[i] = (sx > 0 ? L.x1 : L.x0) - sx * (hx ? 0.7 : lat);
    P.tz[i] = (sz > 0 ? L.z1 : L.z0) - sz * (hx ? lat : 0.7);
    return;
  }
  pedNext(i, L);
  pedCorner(i);
}
function pedCross(i) {
  const P = PEDS,
    L = P.loops[P.loop[i]],
    N = P.loops[P.next[i]];
  P.st[i] = PED_CROSS;
  if (P.axis[i] === 0) P.tx[i] = N.x0 > L.x0 ? N.x0 + 0.9 : N.x1 - 0.9;
  else P.tz[i] = N.z0 > L.z0 ? N.z0 + 0.9 : N.z1 - 0.9;
}
// one person, one step. car = player pose, cs sn = its heading
function pedStep(i, dt, t) {
  const P = PEDS,
    V = VEH,
    st = P.st[i];
  let dx = P.tx[i] - P.x[i],
    dz = P.tz[i] - P.z[i],
    d = Math.sqrt(dx * dx + dz * dz),
    v = P.spd[i];
  if (st === PED_IDLE) {
    v = 0;
    P.wait[i] -= dt;
    if (P.wait[i] < 0) P.st[i] = PED_WALK;
  } else if (st === PED_WAIT) {
    v = 0;
    const c = (t + P.sig[i] + 24 - 12 * P.axis[i]) % 24;
    if (c < 3.5 && !raceOn()) pedCross(i);
  } else if (d < 0.5) {
    if (st === PED_TO_KERB) {
      P.st[i] = PED_WAIT;
      v = 0;
    } else if (st === PED_CROSS) {
      P.loop[i] = P.next[i];
      P.st[i] = PED_WALK;
      pedCorner(i);
    } else pedArrive(i);
    dx = P.tx[i] - P.x[i];
    dz = P.tz[i] - P.z[i];
    d = Math.sqrt(dx * dx + dz * dz);
  }
  if (P.st[i] === PED_CROSS) v = Math.max(v, 1.6);
  let wx = d > 0.01 ? (dx / d) * v : 0,
    wz = d > 0.01 ? (dz / d) * v : 0,
    turn = 6;
  // step out of the way of the player car: look 1.3 s ahead, hop to the nearer side
  const cs = Math.cos(V.yaw),
    sn = Math.sin(V.yaw),
    rx = P.x[i] - V.x,
    rz = P.z[i] - V.z,
    lx = rx * cs + rz * sn,
    lz = rz * cs - rx * sn,
    ahead = V.vx * 1.3,
    a0 = ahead < 0 ? ahead - 2.9 : -2.9,
    a1 = ahead > 0 ? ahead + 2.9 : 2.9;
  if (lx > a0 && lx < a1 && lz > -2.1 && lz < 2.1) {
    const s = lz < 0 ? -1 : 1,
      q = Math.abs(lx) < 2.9 && Math.abs(lz) < 1.5 ? 7.5 : 4.2;
    wx = -sn * s * q;
    wz = cs * s * q;
    turn = 14;
  }
  // keep a shoulder's distance from each other
  for (let j = i & 1; j < P.n; j += 2) {
    if (j === i || P.loop[j] < 0) continue;
    const ex = P.x[i] - P.x[j],
      ez = P.z[i] - P.z[j],
      e2 = ex * ex + ez * ez;
    if (e2 < 0.6 && e2 > 1e-4) {
      const f = ((0.78 - Math.sqrt(e2)) * 2.4) / Math.sqrt(e2);
      wx += ex * f;
      wz += ez * f;
    }
  }
  const g = Math.min(1, dt * turn);
  P.vx[i] += (wx - P.vx[i]) * g;
  P.vz[i] += (wz - P.vz[i]) * g;
  P.x[i] += P.vx[i] * dt;
  P.z[i] += P.vz[i] * dt;
  pedKeepOut(i);
  const sp = Math.sqrt(P.vx[i] * P.vx[i] + P.vz[i] * P.vz[i]);
  P.amp[i] += (Math.min(1.35, sp / 1.35) - P.amp[i]) * Math.min(1, dt * 7);
  P.ph[i] = (P.ph[i] + (sp * dt * TAU) / PED_STRIDE) % TAU;
  if (sp > 0.25) {
    let e = Math.atan2(P.vz[i], P.vx[i]) - P.yaw[i];
    e -= Math.round(e / TAU) * TAU;
    P.yaw[i] += e * Math.min(1, dt * 7);
  }
  P.y[i] = pedFloor(P.x[i], P.z[i]);
}
const _pq = new Float64Array(6);
function pedFloor(x, z) {
  if (inCityBox(x, z, 0)) {
    _cq[0] = x;
    _cq[1] = z;
    cityFloorQ(_cq);
    return _cq[2];
  }
  return roadSampleQ(x, z, _pq) && _pq[0] - _pq[2] < SUB.walk + 0.6 ? streetEdgeY(_pq[1], Math.max(0, _pq[0] - _pq[2])) : hfAt(x, z);
}
// house fronts are solid for people on a block loop
function pedKeepOut(i) {
  const P = PEDS,
    L = P.loops[P.loop[i]];
  if (!L.sw) return;
  const x = P.x[i],
    z = P.z[i],
    a = x - L.x0 - L.sw[3],
    b = L.x1 - x - L.sw[1],
    c = z - L.z0 - L.sw[0],
    d = L.z1 - z - L.sw[2],
    e = Math.min(a, b, c, d),
    m = -0.35;
  if (e <= m) return;
  if (e === a) P.x[i] = L.x0 + L.sw[3] + m;
  else if (e === b) P.x[i] = L.x1 - L.sw[1] - m;
  else if (e === c) P.z[i] = L.z0 + L.sw[0] + m;
  else P.z[i] = L.z1 - L.sw[2] - m;
}
function pedsTick(dt) {
  const P = PEDS;
  if (!P.on || !P.fam) {
    P.live = 0;
    return;
  }
  const px = VEH.x,
    pz = VEH.z,
    was = P.live;
  const town = cityDist(px, pz) < 60,
    want = town ? P.n : builtDist(px, pz) < 60 ? PED_SUBURB : 0;
  let n = 0;
  const o = P.inst;
  for (let i = 0; i < want; i++) {
    const dx = P.x[i] - px,
      dz = P.z[i] - pz;
    if (!was || P.loop[i] < 0 || dx * dx + dz * dz > PED_RANGE * PED_RANGE) {
      pedSpawn(i, px, pz, !was);
      if (P.loop[i] < 0) continue;
    }
    pedStep(i, dt, RT[0]);
    const k = n++ * 12;
    o[k] = P.x[i];
    o[k + 1] = P.y[i];
    o[k + 2] = P.z[i];
    o[k + 3] = P.yaw[i];
    o[k + 4] = P.ph[i];
    o[k + 5] = P.amp[i];
    o[k + 6] = P.size[i];
    o[k + 7] = P.seed[i];
    o[k + 8] = P.vx[i];
    o[k + 9] = P.vz[i];
  }
  P.live = n;
  if (n) G.dev.queue.writeBuffer(P.buf, 0, o, 0, n * 12);
}
function pedsDraw(pass, ctx) {
  const P = PEDS,
    pipe = P.fam.pipe[ctx.kind];
  if (!P.on || !P.live || !pipe || (ctx.kind === KIND.SHADOW && ctx.cascade > 2)) return;
  pass.setPipeline(pipe);
  pass.setVertexBuffer(0, P.mesh.vb);
  pass.setVertexBuffer(1, P.buf);
  pass.setIndexBuffer(P.mesh.ib, 'uint32');
  pass.drawIndexed(P.mesh.count, P.live);
}
if (WORLD.active)
  queueMicrotask(() =>
    BUILD.push(async () => {
      pedsInit();
    }),
  );
window.__peds = { PEDS, tick: pedsTick }; // for the capture scripts
