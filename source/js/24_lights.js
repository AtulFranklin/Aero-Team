// Spatial-culled static streetlights/floodlights + dynamic AI traffic/circuit car lights rendered as deferred additive volumes.
const DL_MAX = 256;
const DL_CELL = 128;
const DL = { pipe: null, bg: null, instBuf: null, desc: null, data: new Float32Array(DL_MAX * 12), count: 0, cells: null, big: null };
const _lPl = new Float32Array(24);

function lightsBake() {
  const map = new Map(), big = [];
  for (let i = 0; i < WORLD_LIGHTS.length; i += 12) {
    const x = WORLD_LIGHTS[i], z = WORLD_LIGHTS[i + 2], rad = WORLD_LIGHTS[i + 3];
    if (rad > 45) {
      big.push(i);
      continue;
    }
    const cx = Math.floor(x / DL_CELL), cz = Math.floor(z / DL_CELL), key = (cx + 500) * 1000 + (cz + 500);
    let arr = map.get(key);
    if (!arr) { arr = []; map.set(key, arr); }
    arr.push(i);
  }
  DL.cells = [];
  for (const [, idxs] of map) {
    const n = idxs.length, d = new Float32Array(n * 12);
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let k = 0; k < n; k++) {
      const s = idxs[k];
      for (let q = 0; q < 12; q++) d[k * 12 + q] = WORLD_LIGHTS[s + q];
      const lx = d[k * 12], ly = d[k * 12 + 1], lz = d[k * 12 + 2], lr = d[k * 12 + 3];
      x0 = Math.min(x0, lx - lr); y0 = Math.min(y0, ly - lr); z0 = Math.min(z0, lz - lr);
      x1 = Math.max(x1, lx + lr); y1 = Math.max(y1, ly + lr); z1 = Math.max(z1, lz + lr);
    }
    const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5, cz = (z0 + z1) * 0.5;
    DL.cells.push({ cx, cy, cz, r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 0.5, d, n });
  }
  DL.big = new Float32Array(big.length * 12);
  for (let k = 0; k < big.length; k++) {
    const s = big[k];
    for (let q = 0; q < 12; q++) DL.big[k * 12 + q] = WORLD_LIGHTS[s + q];
  }
}

function lightsInit() {
  const dev = G.dev, defs = Object.assign({}, SH_DEFS);
  const code = wgslPP('dlight', defs), mod = mkShader('dlight', defs), bgls = reflectBGLs(code);
  DL.pipe = dev.createRenderPipeline({
    label: 'dlight',
    layout: dev.createPipelineLayout({ bindGroupLayouts: bgls }),
    vertex: {
      module: mod,
      entryPoint: 'vs',
      buffers: [{
        arrayStride: 48,
        stepMode: 'instance',
        attributes: [
          { shaderLocation: 0, offset: 0, format: 'float32x4' },
          { shaderLocation: 1, offset: 16, format: 'float32x4' },
          { shaderLocation: 2, offset: 32, format: 'float32x4' },
        ],
      }],
    },
    fragment: {
      module: mod,
      entryPoint: 'fs',
      targets: [{
        format: 'rgba16float',
        blend: { color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } },
      }],
    },
    primitive: { topology: 'triangle-list', cullMode: 'front', frontFace: 'ccw' },
    depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'less' },
  });
  DL.pipe.bgls = bgls;
  DL.bg = bgOf(DL.pipe, 0, [R.frameBuf, R.view.gA, R.view.gB, R.view.gC, R.view.depth]);
  DL.instBuf = mkBuf(DL_MAX * 48, BU.V);
  DL.desc = mkPassDesc(1, 'ro', false, 'dlight');
  DL.desc.colorAttachments[0].view = R.view.hdr;
  DL.desc.depthStencilAttachment.view = R.view.depth;
  R.preFrame.push(lightsUpdate);
}

function dlPush(x, y, z, rad, r, g, b, kind, dx, dy, dz, spot) {
  const n = DL.count;
  if (n >= DL_MAX) return;
  const D = DL.data, o = n * 12;
  D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = rad;
  D[o + 4] = r; D[o + 5] = g; D[o + 6] = b; D[o + 7] = kind;
  D[o + 8] = dx; D[o + 9] = dy; D[o + 10] = dz; D[o + 11] = spot;
  DL.count = n + 1;
}

function lightsUpdate() {
  if (!DL.cells && WORLD_LIGHTS.length) lightsBake();
  DL.count = 0;
  const on = typeof TIME !== 'undefined' ? TIME.lights : 0;
  const headOn = R.wb[3];
  if (on < 0.01 && headOn < 0.01) return;
  const pos = R.cam.pos, px = pos[0], py = pos[1], pz = pos[2];
  frustumPlanes(_lPl, R.cam.vp, 5);
  // 1. Large stadium floodlights (longer reach)
  if (DL.big && on > 0.01) {
    const B = DL.big;
    for (let i = 0; i < B.length; i += 12) {
      const x = B[i], y = B[i + 1], z = B[i + 2], r = B[i + 3], maxD = 360 + r;
      const dx = x - px, dy = y - py, dz = z - pz;
      if (dx * dx + dy * dy + dz * dz > maxD * maxD) continue;
      if (!sphereInFrustum(_lPl, 5, x, y, z, r)) continue;
      dlPush(x, y, z, r, B[i + 4] * on, B[i + 5] * on, B[i + 6] * on, B[i + 7], B[i + 8], B[i + 9], B[i + 10], B[i + 11]);
    }
  }
  // 2. Spatially culled city/suburb/highway/pit lights
  if (DL.cells && on > 0.01) {
    const reach = 210;
    for (let c = 0; c < DL.cells.length; c++) {
      const cell = DL.cells[c], dx = cell.cx - px, dy = cell.cy - py, dz = cell.cz - pz, md = reach + cell.r;
      if (dx * dx + dy * dy + dz * dz > md * md) continue;
      if (!sphereInFrustum(_lPl, 5, cell.cx, cell.cy, cell.cz, cell.r)) continue;
      const S = cell.d;
      for (let i = 0; i < cell.n; i++) {
        const k = i * 12, x = S[k], y = S[k + 1], z = S[k + 2], r = S[k + 3], ldx = x - px, ldz = z - pz, lmd = reach + r;
        if (ldx * ldx + ldz * ldz > lmd * lmd) continue;
        if (!sphereInFrustum(_lPl, 5, x, y, z, r)) continue;
        dlPush(x, y, z, r, S[k + 4] * on, S[k + 5] * on, S[k + 6] * on, S[k + 7], S[k + 8], S[k + 9], S[k + 10], S[k + 11]);
        if (DL.count >= DL_MAX) break;
      }
      if (DL.count >= DL_MAX) break;
    }
  }
  // 3. Dynamic traffic and AI circuit cars (headlight cone + brake/tail pool)
  const addCars = (list, isTraffic) => {
    if (!list) return;
    for (let i = 0; i < list.length && DL.count < DL_MAX - 2; i++) {
      const c = list[i];
      if (isTraffic ? !c.live : c.pit === PIT.STAND) continue;
      const M = c.m, cx = M[12], cy = M[13], cz = M[14];
      const dx = cx - px, dz = cz - pz, d2 = dx * dx + dz * dz;
      if (d2 > 28900) continue;
      const p = objParams(TCARS.cars[c.k].slot), brk = p[0], hd = p[2];
      const hMul = hd > 1.5 ? 1.5 : (hd * headOn);
      if (hMul < 0.02 && brk < 0.1) continue;
      if (!sphereInFrustum(_lPl, 5, cx, cy + 0.8, cz, 34)) continue;
      const fx = M[0], fy = M[1], fz = M[2];
      if (hMul > 0.02) {
        const dl = Math.hypot(fx, fy - 0.07, fz) || 1;
        dlPush(cx + fx * 1.9, cy + 0.65, cz + fz * 1.9, 34, 60 * hMul, 57 * hMul, 52 * hMul, 1, fx / dl, (fy - 0.07) / dl, fz / dl, 0.78);
      }
      const tailI = brk > 0.1 ? 14 : (hMul * 4.5);
      if (tailI > 0.1 && d2 < 12100) {
        dlPush(cx - fx * 2.0, cy + 0.65, cz - fz * 2.0, brk > 0.1 ? 9.5 : 6.8, tailI, tailI * 0.06, tailI * 0.02, 0, 0, -1, 0, 0);
      }
    }
  };
  if (typeof TRAFFIC !== 'undefined' && TRAFFIC.on) addCars(TRAFFIC.cars, true);
  if (typeof CIRCUIT !== 'undefined' && CIRCUIT.on) addCars(CIRCUIT.cars, false);
  // 4. Active junction traffic-signal subtle intersection ambient glow (nearest 6 junctions at dusk/night)
  if (on > 0.15 && typeof ROADS !== 'undefined' && ROADS.junctions) {
    const J = ROADS.junctions;
    let nj = 0;
    for (let i = 0; i < J.length && nj < 6 && DL.count < DL_MAX; i++) {
      const j = J[i];
      if (j.sig < 0) continue;
      const dx = j.x - px, dz = j.z - pz;
      if (dx * dx + dz * dz > 12100) continue;
      if (!sphereInFrustum(_lPl, 5, j.x, j.y + 4, j.z, 15)) continue;
      const ew = signalState(j, 0, RT[0]), ns = signalState(j, 1, RT[0]);
      const r = (ew === 2 ? 0.55 : ew === 1 ? 0.45 : 0.03) + (ns === 2 ? 0.55 : ns === 1 ? 0.45 : 0.03);
      const g = (ew === 0 ? 0.55 : ew === 1 ? 0.25 : 0.02) + (ns === 0 ? 0.55 : ns === 1 ? 0.25 : 0.02);
      const b = (ew === 0 ? 0.15 : 0.02) + (ns === 0 ? 0.15 : 0.02);
      dlPush(j.x, j.y + 5.2, j.z, 15, r * 4.5 * on, g * 4.5 * on, b * 4.5 * on, 2, 0, -1, 0, 0);
      nj++;
    }
  }
  if (DL.count > 0) G.dev.queue.writeBuffer(DL.instBuf, 0, DL.data, 0, DL.count * 12);
}

function lightsDraw(enc) {
  if (!DL.pipe || !DL.count) return;
  const p = apiPass(enc, DL.desc);
  p.setPipeline(DL.pipe);
  p.setBindGroup(0, DL.bg);
  p.setVertexBuffer(0, DL.instBuf);
  p.draw(60, DL.count);
  p.end();
}
