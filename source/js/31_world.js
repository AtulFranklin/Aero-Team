// Cenário: terreno estático em quadtree (fino junto à pista, grosso longe) e a faixa da pista (asfalto, zebras, acostamento).
// Tudo estático: nenhum LOD em tempo de execução, portanto nada "pula" à vista.
const WORLD = {
  active: !['test', 'car', 'placeholder'].includes(Q.get('scene') || 'game'),
  line: null,            // afastamento lateral da trajetória por amostra (usa TRK.line se existir)
  // trechos molhados: [s inicial, s final, intensidade 0..1]
  wet: [[1480, 1820, 1.0], [3160, 3520, 0.95], [5200, 5540, 0.9]],
  tvCams: [],
  stats: { tris: {}, ranges: {} },
  cnt: new Int32Array(6),
  canopyStart: 420, canopyEnd: 1150,
};
// Conjunto de faixas de índice de uma única malha, com esfera envolvente por faixa (culling por passe).
// flags: 1 principal, 2 sombra, 4 cubo. maxDist: some além dessa distância da câmera (o shader deve ter terminado o fade antes).
class RangeSet {
  constructor(fam, bg3) { this.fam = fam; this.bg3 = bg3 || null; this.r = []; this.vb = null; this.ib = null; }
  // registra como faixa os índices adicionados ao MeshBuilder desde i0
  add(mb, i0, flags, maxDist) {
    if (mb.ni <= i0) return;
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; const f = mb.f32, ix = mb.idx;
    for (let i = i0; i < mb.ni; i++) { const v = ix[i] * 9, x = f[v], y = f[v + 1], z = f[v + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (z < z0) z0 = z; if (z > z1) z1 = z; }
    this.r.push({ first: i0, count: mb.ni - i0, x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, rad: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2, flags: flags === undefined ? 7 : flags, maxDist: maxDist || 1e9 });
  }
  // registra a faixa de índices [i0, i1)
  addRange(mb, i0, i1, flags, maxDist) {
    if (i1 <= i0) return;
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; const f = mb.f32, ix = mb.idx;
    for (let i = i0; i < i1; i++) { const v = ix[i] * 9, x = f[v], y = f[v + 1], z = f[v + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (z < z0) z0 = z; if (z > z1) z1 = z; }
    this.r.push({ first: i0, count: i1 - i0, x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, rad: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2, flags: flags === undefined ? 7 : flags, maxDist: maxDist || 1e9 });
  }
  upload(mb) { const m = mb.upload(); this.vb = m.vb; this.ib = m.ib; return m; }
  draw(pass, ctx) {
    const pipe = this.fam.pipe[ctx.kind]; if (!pipe || !this.vb) return;
    const bit = 1 << ctx.kind, rs = this.r, stat = ctx.kind === 1 && ctx.cascade === 3; let set = false, first = 0, count = 0;   // neighbours in the index buffer go out as one draw
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i]; if (!(r.flags & bit)) continue;
      if (!(SQ[0] = r.x, SQ[1] = r.y, SQ[2] = r.z, SQ[3] = r.rad, sphereQ(ctx.planes, ctx.nPlanes))) continue;
      if (!stat) { const dx = r.x - ctx.cx, dy = r.y - ctx.cy, dz = r.z - ctx.cz, md = r.maxDist + r.rad; if (dx * dx + dy * dy + dz * dz > md * md) continue; }
      if (!set) {
        pass.setPipeline(pipe); R.dyn2[0] = 0; pass.setBindGroup(2, R.objBG, R.dyn2, 0, 1); if (this.bg3) pass.setBindGroup(3, this.bg3);
        pass.setVertexBuffer(0, this.vb); pass.setIndexBuffer(this.ib, 'uint32'); set = true;
      }
      if (count && first + count === r.first) { count += r.count; continue; }
      if (count) this.emit(pass, ctx.kind, first, count);
      first = r.first; count = r.count;
    }
    if (count) this.emit(pass, ctx.kind, first, count);
  }
  emit(pass, kind, first, count) {
    pass.drawIndexed(count, 1, first, 0, 0);
    WORLD.cnt[kind * 2]++; WORLD.cnt[kind * 2 + 1] += count / 3;
  }
}
// constantes do circuito repassadas aos shaders
function worldDefs() {
  const p = TRK.pit, f = v => v.toFixed(3);
  return { TRK_HW: f(TRK.hw), TRK_LEN: f(TRK.L), KERB_WID: f(KERB_W), PIT_S0: f(p.s0), PIT_S1: f(p.s1), PIT_WALL: f(p.wallD), PIT_L0: f(p.laneD0), PIT_L1: f(p.laneD1), PIT_B0: f(p.bldS0), PIT_B1: f(p.bldS1), PIT_BD: f(p.bldD0), CANOPY_A: f(WORLD.canopyStart), CANOPY_B: f(WORLD.canopyEnd) };
}

// distance from a box (centre, half side) to the nearest road axis or the city border
function roadBoxDist(cx, cz, h) {
  const B = ROADS.cityBox, S = ROADS.segs, inside = Math.min(cx - B[0], B[2] - cx, cz - B[1], B[3] - cz);
  let m = inside > 0 ? inside - h : Math.hypot(Math.max(B[0] - cx - h, 0, cx - h - B[2]), Math.max(B[1] - cz - h, 0, cz - h - B[3])); if (m <= 0) return 0; m *= m;
  for (let o = 0; o < S.length; o += SEG) {
    if (S[o + 11] === RK.AVENUE || S[o + 11] === RK.SIDE || S[o + 11] === RK.SUBURB) continue;
    const w = h + (S[o + 11] === RK.HIGHWAY ? 8 : 0), dx = Math.max(Math.abs((S[o] + S[o + 3]) / 2 - cx) - w, 0), dz = Math.max(Math.abs((S[o + 2] + S[o + 5]) / 2 - cz) - w, 0), d = dx * dx + dz * dz; if (d < m) m = d;
  }
  return Math.sqrt(m);
}
// suburb lots and streets inside a box, sampled on the land use raster
function builtInBox(x, z, size) {
  if (!SUB_MASKS.some(M => !(x > M.x0 + M.w * M.cell || z > M.z0 + M.h * M.cell || x + size < M.x0 || z + size < M.z0))) return false;
  for (let j = -4; j <= size + 4; j += 4) for (let i = -4; i <= size + 4; i += 4) { const m = subMaskAt(x + i, z + j); if (m && m !== SM_GREEN) return true; }
  return false;
}
// ---------- terreno ----------
function terrainBuild() {
  const NQ = 16, ROOT = 16384, MINS = 16;
  const rx0 = Math.round(TRK.cx / 16) * 16 - ROOT / 2, rz0 = Math.round(TRK.cz / 16) * 16 - ROOT / 2;
  const X = TRK.x, Z = TRK.z, NT = TRK.N;
  // distância da caixa (centro, meio lado) ao eixo da pista
  const tcx = (TRK.bx0 + TRK.bx1) / 2, tcz = (TRK.bz0 + TRK.bz1) / 2, thx = (TRK.bx1 - TRK.bx0) / 2, thz = (TRK.bz1 - TRK.bz0) / 2;
  const distBox = (cx, cz, h) => {
    const bx = Math.max(Math.abs(cx - tcx) - h - thx, 0), bz = Math.max(Math.abs(cz - tcz) - h - thz, 0), lower = Math.hypot(bx, bz);
    if (lower > h * 8) return lower;
    let m = 1e18;
    for (let i = 0; i < NT; i += 3) { const dx = Math.max(Math.abs(X[i] - cx) - h, 0), dz = Math.max(Math.abs(Z[i] - cz) - h, 0), d = dx * dx + dz * dz; if (d < m) m = d; }
    return Math.sqrt(m);
  };
  const splitCache = new Map();
  const split = (x, z, size) => {
    if (size <= MINS) return false; if (size > 4096) return true;
    const key = x + ',' + z + ',' + size; let v = splitCache.get(key);
    if (v === undefined) {
      const h = size / 2;
      v = distBox(x + h, z + h, h) < size * (size >= 256 ? 3.4 : 2.0) /* folhas distantes mais finas: a silhueta das serras não mostra facetas */ || roadBoxDist(x + h, z + h, h) < size * (size > 32 ? 0.5 : 0.32) || (size > 32 && size <= 512 && builtInBox(x, z, size));
      splitCache.set(key, v);
    }
    return v;
  };
  const leaves = [];
  const rec = (x, z, size) => { if (split(x, z, size)) { const h = size / 2; rec(x, z, h); rec(x + h, z, h); rec(x, z + h, h); rec(x + h, z + h, h); } else if (!inCityBox(x + size / 2, z + size / 2, -size / 2 - 2)) leaves.push(x, z, size); };
    // the city lays its own ground
  rec(rx0, rz0, ROOT);
  // tamanho da folha que contém um ponto
  const sizeAt = (px, pz) => {
    if (px < rx0 || pz < rz0 || px >= rx0 + ROOT || pz >= rz0 + ROOT) return 0;
    let x = rx0, z = rz0, size = ROOT;
    while (split(x, z, size)) { const h = size / 2; if (px >= x + h) x += h; if (pz >= z + h) z += h; size = h; }
    return size;
  };
  const hx1 = HF.x0 + HF.w - 1, hz1 = HF.z0 + HF.h - 1;
  const field = (px, pz) => (px >= HF.x0 && pz >= HF.z0 && px <= hx1 && pz <= hz1 && Number.isInteger(px) && Number.isInteger(pz)) ? HF.d[(pz - HF.z0) * HF.w + (px - HF.x0)] : terrainH(px, pz);
  const H = (px, pz) => field(px, pz) - (inCityBox(px, pz, -1.5) ? 0.35 : inCityBox(px, pz, 0) ? 0.03 : 0);   // tucked under the city slab
  const mb = new MeshBuilder(1 << 19), rs = WORLD.terrain;
  const W = NQ + 3, hg = new Float32Array(W * W);
  // ordena as folhas por balde espacial para formar faixas contíguas
  const nL = leaves.length / 3, order = [];
  for (let i = 0; i < nL; i++) order.push(i);
  const bucketOf = i => { const s = leaves[i * 3 + 2], b = s >= 256 ? s : s >= 64 ? 512 : 128; return b + ':' + Math.floor(leaves[i * 3] / b) + ':' + Math.floor(leaves[i * 3 + 1] / b); };
  const bk = order.map(bucketOf); order.sort((a, b) => bk[a] < bk[b] ? -1 : bk[a] > bk[b] ? 1 : 0);
  let cur = null, i0 = 0;
  for (const li of order) {
    if (bk[li] !== cur) { if (cur !== null) rs.add(mb, i0, 7); cur = bk[li]; i0 = mb.ni; }
    const x = leaves[li * 3], z = leaves[li * 3 + 1], size = leaves[li * 3 + 2], st = size / NQ;
    for (let j = -1; j <= NQ + 1; j++) for (let i = -1; i <= NQ + 1; i++) hg[(j + 1) * W + i + 1] = H(x + i * st, z + j * st);
    // vizinhos mais grossos: alturas da borda seguem a aresta do vizinho (sem rachaduras)
    const nb = [sizeAt(x - 1, z + size / 2), sizeAt(x + size + 1, z + size / 2), sizeAt(x + size / 2, z - 1), sizeAt(x + size / 2, z + size + 1)];
    const snap = (i, j, alongX, ns) => {
      const cst = ns / NQ, t = alongX ? x + i * st : z + j * st, t0 = Math.floor(t / cst) * cst; if (t0 === t) return;
      const a = alongX ? H(t0, z + j * st) : H(x + i * st, t0), b = alongX ? H(t0 + cst, z + j * st) : H(x + i * st, t0 + cst);
      hg[(j + 1) * W + i + 1] = a + (b - a) * (t - t0) / cst;
    };
    for (let q = 1; q < NQ; q++) {
      if (nb[0] > size) snap(0, q, false, nb[0]); if (nb[1] > size) snap(NQ, q, false, nb[1]);
      if (nb[2] > size) snap(q, 0, true, nb[2]); if (nb[3] > size) snap(q, NQ, true, nb[3]);
    }
    const base = mb.nv;
    for (let j = 0; j <= NQ; j++) for (let i = 0; i <= NQ; i++) {
      const k = (j + 1) * W + i + 1, px = x + i * st, pz = z + j * st;
      mb.color(forestNear(px, pz), 1, 1, 1);
      mb.v(px, hg[k], pz, hg[k - 1] - hg[k + 1], 2 * st, hg[k - W] - hg[k + W], px, pz);
    }
    for (let j = 0; j < NQ; j++) for (let i = 0; i < NQ; i++) {
      const a = base + j * (NQ + 1) + i, b = a + 1, c = a + NQ + 2, d = a + NQ + 1;
      // diagonal alternada: menos artefato direcional
      if ((i + j) & 1) { mb.tri(a, d, c); mb.tri(a, c, b); } else { mb.tri(a, d, b); mb.tri(b, d, c); }
    }
  }
  rs.add(mb, i0, 7);
  WORLD.stats.tris.terrain = mb.ni / 3; WORLD.stats.ranges.terrain = rs.r.length;
  rs.upload(mb);
}

// ---------- trajetória aproximada (só para a faixa de borracha, se o jogo não fornecer TRK.line) ----------
function worldLine() {
  if (TRK.line) return TRK.line;
  const N = TRK.N, k = TRK.k, a = new Float32Array(N), b = new Float32Array(N), out = new Float32Array(N);
  const gs = (src, dst, sg) => { const ks = Math.ceil(sg * 3);
    for (let i = 0; i < N; i++) { let s = 0, w = 0; for (let q = -ks; q <= ks; q++) { const g = Math.exp(-0.5 * q * q / (sg * sg)); s += src[(i + q + N * 4) % N] * g; w += g; } dst[i] = s / w; } };
  gs(k, a, 9); gs(k, b, 42);
  for (let i = 0; i < N; i++) out[i] = clamp((a[i] * 1.6 - b[i] * 2.3) * 110, -1, 1) * (TRK.hw - 1.5);
  gs(out, a, 6); return a;
}

// ---------- faixa da pista ----------
function ribbonBuild() {
  const N = TRK.N, hw = TRK.hw, ds = TRK.ds, mb = new MeshBuilder(1 << 17), rs = WORLD.ribbon;
  const line = WORLD.line = worldLine();
  // presença de zebra suavizada (rampa nas pontas)
  const sm = src => { const o = new Float32Array(N); for (let i = 0; i < N; i++) { let s = 0; for (let q = -2; q <= 2; q++) s += src[(i + q + N) % N]; o[i] = s / 5; } return o; };
  const kL = sm(TRK.kerbL), kR = sm(TRK.kerbR);
  // zonas de frenagem (para as marcas de pneu pintadas no asfalto): onde a velocidade-alvo da trajetória cai
  const brk = new Float32Array(N);
  if (typeof AI !== 'undefined' && AI.vt) {
    const t = new Float32Array(N);
    for (let i = 0; i < N; i++) t[i] = sat((AI.vt[i] - AI.vt[(i + 4) % N]) / (4 * ds) * 3.2);
    for (let i = 0; i < N; i++) { let a = 0; for (let q = -5; q <= 5; q++) a += t[(i + q + N) % N]; brk[i] = a / 11; }
  }
  const wetAt = s => { let w = 0; for (const z of WORLD.wet) w = Math.max(w, z[2] * Math.min(1, (s - z[0]) / 14, (z[1] - s) / 14)); return Math.max(0, w); };
  // colunas: [x além da borda (ou d absoluto para o asfalto), dy fixo, tipo]  tipo: 0 asfalto, 1 zebra, 2 acostamento
  const kx = [KERB_W, 1.28, 1.066, 0.8, 0.53, 0.27, 0.03, 0];
  const strips = [];
  for (const side of [-1, 1]) {
    strips.push({ mat: 2, side, cols: [[APRON, -0.55], [APRON - 0.5, -0.07], [1.62, 0], [KERB_W, 0]].map(c => ({ x: c[0], dy: c[1] })) });
    strips.push({ mat: 1, side, cols: kx.map(x => ({ x, kerb: true })) });
  }
  strips.push({ mat: 0, side: 0, cols: [-hw, -hw * 0.5, 0, hw * 0.5, hw].map(d => ({ d })) });
  const P = new Float32Array(3 * 8 * 64), CH = 48;
  for (let c0 = 0; c0 < N; c0 += CH) {
    const c1 = Math.min(N, c0 + CH), rows = c1 - c0 + 1, i0 = mb.ni;
    for (const st of strips) {
      const nc = st.cols.length;
      // posições
      for (let r = 0; r < rows; r++) {
        const i = (c0 + r) % N, tx = TRK.tx[i], tz = TRK.tz[i], rx = -tz, rz = tx, pres = st.side < 0 ? kL[i] : kR[i];
        for (let c = 0; c < nc; c++) {
          const col = st.cols[c]; let d, dy = 0;
          if (st.side === 0) d = col.d; else { d = st.side * (hw + col.x); dy = col.kerb ? (col.x >= KERB_W ? 0 : kerbProfile(col.x) * pres) : col.dy; }
          const o = (r * nc + c) * 3; P[o] = TRK.x[i] + rx * d; P[o + 2] = TRK.z[i] + rz * d; P[o + 1] = TRK.y[i] - clamp(d, -(hw + APRON), hw + APRON) * TRK.bank[i] + dy + 0.0;
        }
      }
      const base = mb.nv; mb.mat(st.mat);
      for (let r = 0; r < rows; r++) {
        const i = (c0 + r) % N, s = (c0 + r) * ds, pres = st.side < 0 ? kL[i] : st.side > 0 ? kR[i] : 0;
        mb.color(line[i] / hw * 0.5 + 0.5, wetAt(i * ds), sat(Math.abs(TRK.k[i]) * 40), pres);
        if (st.mat === 0) mb.mat(0, Math.round(brk[i] * 255));
        for (let c = 0; c < nc; c++) {
          const o = (r * nc + c) * 3, ra = Math.max(0, r - 1), rb = Math.min(rows - 1, r + 1), ca = Math.max(0, c - 1), cb = Math.min(nc - 1, c + 1);
          const oa = (ra * nc + c) * 3, ob = (rb * nc + c) * 3, oc = (r * nc + ca) * 3, od = (r * nc + cb) * 3;
          const ax = P[ob] - P[oa], ay = P[ob + 1] - P[oa + 1], az = P[ob + 2] - P[oa + 2], bx = P[od] - P[oc], by = P[od + 1] - P[oc + 1], bz = P[od + 2] - P[oc + 2];
          let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
          const col = st.cols[c], d = st.side === 0 ? col.d : st.side * (hw + col.x);
          if (st.mat === 2) {
            // acostamento: a normal vai da normal da pista (junto à zebra) à normal do terreno logo depois dele,
            // para a luz rasante não denunciar a emenda entre a faixa e o terreno
            const w = c === 3 ? 0 : c === 2 ? 0.55 : 1;
            if (w > 0) {
              const qx = TRK.x[i] + (-TRK.tz[i]) * st.side * (hw + APRON + 1.2), qz = TRK.z[i] + TRK.tx[i] * st.side * (hw + APRON + 1.2);
              const tnx = hfAt(qx - 1, qz) - hfAt(qx + 1, qz), tnz = hfAt(qx, qz - 1) - hfAt(qx, qz + 1), tl = 1 / Math.hypot(tnx, 2, tnz), l0 = 1 / Math.hypot(nx, ny, nz);
              nx = nx * l0 * (1 - w) + tnx * tl * w; ny = ny * l0 * (1 - w) + 2 * tl * w; nz = nz * l0 * (1 - w) + tnz * tl * w;
            }
          }
          mb.v(P[o], P[o + 1], P[o + 2], nx, ny, nz, s, d);
        }
      }
      for (let r = 0; r < rows - 1; r++) for (let c = 0; c < nc - 1; c++) {
        const a = base + r * nc + c, b = a + 1, cc = a + nc + 1, d = a + nc;
        // colunas em ordem crescente de d (lado esquerdo e asfalto) ou decrescente (lado direito: x cresce para fora)
        const dA = st.side === 0 ? st.cols[c].d : st.side * (hw + st.cols[c].x), dB = st.side === 0 ? st.cols[c + 1].d : st.side * (hw + st.cols[c + 1].x);
        if (dA < dB) mb.quadI(a, b, cc, d); else mb.quadI(a, d, cc, b);
      }
    }
    rs.add(mb, i0, 7);
  }
  WORLD.stats.tris.ribbon = mb.ni / 3; WORLD.stats.ranges.ribbon = rs.r.length;
  if (typeof ROADS !== 'undefined' && ROADS.list.length) roadRibbonBuild(mb, rs);
  rs.upload(mb);
}

// ---- roads ----
// markings read from colour r = kind / KIND_MAX, a = 0 for brick, g = zone: 0 lane, 0.5 junction pad, 1 junction approach (uv.x counts from the pad edge), city lanes count from the middle
const KIND_MAX = 5, RZ_LANE = 0, RZ_PAD = 0.5, RZ_END = 1, CITY_END = 24;
// strip along rows { x, y, z, tx, tz, hw, s }, one vertex grid so nothing splits at chunk seams. yAt overrides the height per vertex
function roadStripMesh(mb, rs, rows, kind, zone, opt) {
  if (rows.length < 2) return;
  const n = rows.length, lat = [0, 0.25, 0.5, 0.75, 1], sh = opt.shoulder ? SHOULDER.slice(1) : [], cols = [];
  for (const q of [...sh].reverse()) cols.push([-1, q[0], q[1]]);
  for (const u of lat) cols.push([u * 2 - 1, 0, 0]);
  for (const q of sh) cols.push([1, q[0], q[1]]);
  const nc = cols.length, P = new Float32Array(n * nc * 3), D = new Float32Array(n * nc), a = sh.length;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) {
    const r = rows[i], q = cols[c], d = q[0] * r.hw + Math.sign(q[0]) * q[1], o = (i * nc + c) * 3, x = r.x - r.tz * d, z = r.z + r.tx * d;
    P[o] = x; P[o + 1] = (opt.yAt ? opt.yAt(x, z, r.y) : r.y) + q[2]; P[o + 2] = z; D[i * nc + c] = d;
  }
  const N = gridNormals(P, n, nc), hwB = Math.round(rows[0].hw / 14 * 255);
  const emit = (r0, r1, c0, c1, mat) => {
    const base = mb.nv, w = c1 - c0 + 1; mb.mat(mat, hwB); mb.color(kind / KIND_MAX, zone, opt.stop ? 1 : 0, opt.brick ? 0 : 1);
    for (let i = r0; i <= r1; i++) for (let c = c0; c <= c1; c++) { const k = i * nc + c, o = k * 3; if (rows[i].wide !== undefined) mb.color(kind / KIND_MAX, zone, rows[i].wide, 1); mb.v(P[o], P[o + 1], P[o + 2], N[o], N[o + 1], N[o + 2], rows[i].s, opt.flip ? -D[k] : D[k]); }
    for (let i = 0; i < r1 - r0; i++) for (let c = 0; c < w - 1; c++) { const q = base + i * w + c; mb.quadI(q, q + 1, q + w + 1, q + w); }
  };
  const CH = 40;
  for (let r0 = 0; r0 < n - 1; r0 += CH) {
    const r1 = Math.min(n - 1, r0 + CH), i0 = mb.ni;
    if (a) { emit(r0, r1, 0, a, 2); emit(r0, r1, nc - 1 - a, nc - 1, 2); }
    emit(r0, r1, a, nc - 1 - a, 3);
    rs.add(mb, i0, 7);
  }
}
// smooth normals of an n x nc grid of points
function gridNormals(P, n, nc) {
  const N = new Float32Array(P.length);
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) {
    const o = (i * nc + c) * 3, a = (Math.max(0, i - 1) * nc + c) * 3, b = (Math.min(n - 1, i + 1) * nc + c) * 3, e = (i * nc + Math.max(0, c - 1)) * 3, f = (i * nc + Math.min(nc - 1, c + 1)) * 3;
    const ax = P[b] - P[a], ay = P[b + 1] - P[a + 1], az = P[b + 2] - P[a + 2], bx = P[f] - P[e], by = P[f + 1] - P[e + 1], bz = P[f + 2] - P[e + 2];
    N[o] = az * by - ay * bz; N[o + 1] = ax * bz - az * bx; N[o + 2] = ay * bx - ax * by;
  }
  return N;
}
const roadRows = (pts, hw) => pts.map(p => ({ x: p[0], y: p[1], z: p[2], tx: p[3], tz: p[4], hw, s: p[5] }));
// highway strip: wide = 0 four plain lanes, 1 full width with a median. no grass shoulder on the bridge
function hwyRibbon(mb, rs, r, zone) {
  const rows = roadRows(r.pts, r.hw); rows.forEach((q, i) => { q.hw = r.pts[i][6]; q.wide = (q.hw - HW.slimHw) / (HW.hw - HW.slimHw); });
  const deck = r.pts.map(p => !!(p[7] & HW_DECK)), a = deck.indexOf(true), b = deck.lastIndexOf(true), end = rows.length - 1;
  for (const [i0, i1] of a < 0 ? [[0, end]] : [[0, a], [a, b], [b, end]]) roadStripMesh(mb, rs, rows.slice(i0, i1 + 1), RK.HIGHWAY, zone, { shoulder: i0 !== a });
}
function roadRibbonBuild(mb, rs) {
  for (const r of ROADS.list) {
    const rows = roadRows(r.pts, r.hw);
    if (r.kind === RK.HIGHWAY) { hwyRibbon(mb, rs, r, RZ_LANE); continue; }
    if (r.lane) { roadStripMesh(mb, rs, rows, r.kind, RZ_LANE, { brick: true }); continue; }
    if (r.kind === RK.SUBURB) { roadStripMesh(mb, rs, rows, r.kind, RZ_LANE, { stop: SUB_LINED.includes(r.name) }); continue; }
    if (!isStreet(r)) {
      // inside the city box kerbs replace the shoulders
      const out = rows.map(p => !inCityBox(p.x, p.z, 0)), k0 = Math.max(0, out.indexOf(true) - 1), k1 = Math.min(rows.length - 1, out.lastIndexOf(true) + 1);
      if (k0 > 0) roadStripMesh(mb, rs, rows.slice(0, k0 + 1), r.kind, RZ_LANE, {});
      if (k1 < rows.length - 1) roadStripMesh(mb, rs, rows.slice(k1), r.kind, RZ_LANE, {});
      roadStripMesh(mb, rs, rows.slice(k0, k1 + 1), r.kind, RZ_LANE, { shoulder: true });
      continue;
    }
    // approach at both ends, lane section between
    const at = s => { const p = rows[0]; return { ...p, x: p.x + p.tx * s, z: p.z + p.tz * s, s }; }, mid = [], e = Math.min(CITY_END, r.L / 2);
    for (let k = 0, n = Math.ceil((r.L - 2 * e) / 12); n && k <= n; k++) { const q = at(lerp(e, r.L - e, k / n)); q.s -= r.L / 2; mid.push(q); }
    const near = [at(0), at(e)], far = [at(r.L - e), { ...at(r.L), s: 0 }]; far[0].s = e;
    const stop = j => ROADS.junctions[j].sig >= 0 || ROADS.junctions[j].arms.length > 2;
    roadStripMesh(mb, rs, near, r.kind, RZ_END, { flip: true, stop: stop(r.j0) });
    roadStripMesh(mb, rs, mid, r.kind, RZ_LANE, {});
    roadStripMesh(mb, rs, far, r.kind, RZ_END, { stop: stop(r.j1) });
  }
  for (const p of ROADS.pads) if (p.kind === RK.HIGHWAY) hwyRibbon(mb, rs, p, p.pts.length > 16 ? RZ_LANE : RZ_PAD); else roadStripMesh(mb, rs, roadRows(p.pts, p.hw), p.kind, RZ_PAD, { shoulder: p.kind === RK.COUNTRY });
  for (const f of ROADS.flares) flareMesh(mb, rs, f);
  for (const J of ROADS.junctions) if (J.city) padMesh(mb, rs, J); else if (J.kind === 'end') bulbMesh(mb, rs, J);
  WORLD.stats.tris.ribbon = mb.ni / 3; WORLD.stats.ranges.ribbon = rs.r.length;
}
// widening strip at a gate or tee, rows bunch up where the quarter circle turns fastest
function flareMesh(mb, rs, f) {
  const rows = [], n = 14;
  for (let i = 0; i <= n; i++) { const t = Math.sin(i / n * PI / 2);
    rows.push({ x: lerp(f.a[0], f.b[0], t), y: lerp(f.a[1], f.b[1], t), z: lerp(f.a[2], f.b[2], t), tx: f.tx, tz: f.tz, hw: lerp(f.hwA, f.hwB, flareAt(t)), s: t * f.len }); }
  const loc = new Float64Array(4);
  const yAt = f.gate ? (x, z, y) => { trackLocate(x, z, -1, loc); const ad = Math.abs(loc[1]); return lerp(trackSurfY(loc[2], loc[3], loc[1]), y, gateBlend(ad)) + 0.012 * sat((ad - TRK.hw) * 3); }   // a hair above the circuit apron
    : f.tilt ? (x, z, y) => { const dx = x - f.a[0], dz = z - f.a[2], t = (dx * f.tx + dz * f.tz) / f.len; return y + f.tilt * t * t * (dz * f.tx - dx * f.tz); } : null;
  roadStripMesh(mb, rs, rows, f.kind, RZ_PAD, { shoulder: f.kind !== RK.SUBURB, yAt });
}
// flat city pad: fan over the arm edges and the kerb corners between them
function padMesh(mb, rs, J) {
  const arms = J.arms.map(armFrame).map(f => ({ ...f, an: Math.atan2(f.tz, f.tx) })).sort((a, b) => a.an - b.an), ring = [], i0 = mb.ni;
  arms.forEach((f, i) => {
    const g = arms[(i + 1) % arms.length], edge = (q, side, hw) => [q.x - q.tz * side * hw, q.z + q.tx * side * hw], p = edge(f, 1, f.hw), q = edge(g, -1, g.hw);
    ring.push(edge(f, -1, f.hw), p);
    const turn = f.tx * g.tz - f.tz * g.tx;
    if (turn > 0.5) {
      // follows the rounded kerb a hand's breadth under the slab
      const c = Math.abs(f.tx) > 0.5 ? [p[0], q[1]] : [q[0], p[1]], R = CITY_R - 0.35;
      for (let k = 0; k <= 5; k++) { const a = k / 5 * PI / 2, u = Math.cos(a), v = Math.sin(a); ring.push([c[0] - (g.tx * u + f.tx * v) * R, c[1] - (g.tz * u + f.tz * v) * R]); }
    } else if (turn < -0.5) ring.push(Math.abs(f.tx) > 0.5 ? [q[0], p[1]] : [p[0], q[1]]);
    else ring.push(g.hw > f.hw ? edge(f, 1, g.hw) : edge(g, -1, f.hw));
  });
  mb.mat(3, 128); mb.color(RK.AVENUE / KIND_MAX, RZ_PAD, 0, J.arms.every(a => ROADS.list[a.ri].lane) ? 0 : 1);
  const c = mb.v(J.x, J.y, J.z, 0, 1, 0, 0, 0), b = mb.nv; for (const p of ring) mb.v(p[0], J.y, p[1], 0, 1, 0, p[0] - J.x, p[1] - J.z);
  for (let i = 0, n = ring.length; i < n; i++) mb.tri(c, b + (i + 1) % n, b + i);
  rs.add(mb, i0, 7);
}

// turning circle: fan that starts and ends at the corners of the road
function bulbMesh(mb, rs, J) {
  const f = armFrame(J.arms[0]), a0 = Math.atan2(f.z - J.z, f.x - J.x), e = Math.asin(f.hw / J.hw), n = 26, i0 = mb.ni;
  mb.mat(3, 128); mb.color(RK.SUBURB / KIND_MAX, RZ_PAD, 0, 1);
  const c = mb.v(J.x, J.y, J.z, 0, 1, 0, 0, 0), b = mb.nv;
  for (let i = 0; i <= n; i++) { const a = a0 + lerp(e, TAU - e, i / n), x = Math.cos(a) * J.hw, z = Math.sin(a) * J.hw; mb.v(J.x + x, J.y, J.z + z, 0, 1, 0, x, z); }
  for (let i = 0; i <= n; i++) mb.tri(c, b + (i < n ? i + 1 : 0), b + i);
  rs.add(mb, i0, 7);
}

function worldBuild() {
  const defs = worldDefs();
  WORLD.terrain = new RangeSet(mkFamily('terrain', { src: 'mat_terrain', defs, shadowBias: 4, shadowSlope: 3 }));
  WORLD.ribbon = new RangeSet(mkFamily('track', { src: 'mat_track', defs, noShadow: true }));
  terrainBuild(); ribbonBuild();
  R.drawables.push(WORLD.terrain, WORLD.ribbon);
  if (GAME.mode === 'world') {
    GAME.init = () => { const p = trackPos(-40, -1.5, new Float64Array(5)), q = trackPos(40, 0, new Float64Array(5)); setCamera(p[0], p[1] + 1.6, p[2], q[0], q[1] + 0.8, q[2], 1.0);
      R.cube.pos.set([q[0], q[1] + 1.2, q[2]]); };
    // pose de câmera relativa à pista: olho em (s,d,altura) olhando para (s2,d2,altura2)
    window.__cap.trackCam = (s, d, h, s2, d2, h2, fov) => { const p = trackPos(s, d, new Float64Array(5)), q = trackPos(s2, d2, new Float64Array(5));
      const py = Math.max(p[1], hfAt(p[0], p[2])) + h; setCamera(p[0], py, p[2], q[0], q[1] + h2, q[2], fov || 1.0); R.cube.pos.set([q[0], q[1] + 1.2, q[2]]); return [p[0], py, p[2]]; };
  }
}
window.__world = WORLD; window.__trackPos = trackPos;   // auxiliares de depuração para os scripts de captura
if (WORLD.active) queueMicrotask(() => BUILD.push(async () => { worldBuild(); }));
