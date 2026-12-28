// Circuito original: traçado, elevação, zonas e altura do terreno (somente CPU; sem GPU).
// Convenções: X leste, Z sul, Y para cima. Sentido horário. s = distância ao longo do eixo (m), d = afastamento lateral (m, + à direita).
const TRK = {
  N: 0, L: 0, ds: 1,
  x: null, z: null, y: null, tx: null, tz: null, k: null, bank: null, slope: null,
  hw: 7.0,                 // 14 m wide GP supercar asphalt
  kerbL: null, kerbR: null,
  gravL: null, gravR: null,
  barL: null, barR: null,
  tyreL: null, tyreR: null,
  segs: [], corners: [],
  grid: null, gridX0: 0, gridZ0: 0, gridW: 0, gridH: 0, gridCell: 36,
  pit: { s0: -140, s1: 240, wallD: 9.2, laneD0: 10.2, laneD1: 18.6, bldS0: -72, bldS1: 88, bldD0: 19.3, bldD1: 32.6, padD1: 54 },
  stand: { s0: -85, s1: 85, d0: -17.5, d1: -38.0 },
  startS: -16, startD: -2.0,
};
const KERB_W = 1.45, APRON = 2.8;
const ZONE = { ASPHALT: 0, KERB: 1, GRASS: 2, GRAVEL: 3, ROUGH: 4, PIT: 5, CONCRETE: 6 };

function trackBuild() {
  // ~6.46 km Grand Prix circuit with new sections: Castelo, Climbing Esses, Serra Ridge Hairpin, Alpine Flow Chicane,
  // Grampo do Lago Horseshoe, Lake Back Straight, Infield Switchback, Bus Stop Chicane & Final Parabolica
  const def = [
    ['S', 560, -0.5],
    ['A', 115, 90, -2.5, 'T1 Castelo'], ['S', 210, -1.8],
    ['A', 175, -42, 1.5, 'S1'], ['A', 135, 84, 7.5, 'S2'], ['A', 175, -42, 13.5, 'S3'],
    ['A', 95, -90, 17.5, 'Vale Leste'],
    ['S', 420, 22.0],
    ['A', 130, 75, 24.0, 'Cume'], ['A', 95, 105, 18.0, 'Serra Hairpin'],
    ['S', 220, 12.0],
    ['A', 90, -50, 7.0, 'E1'], ['A', 85, 100, 3.0, 'E2'], ['A', 90, -50, -1.0, 'E3'],
    ['S', 260, -4.5],
    ['A', 88, -75, -6.5, 'Lago Entrada'], ['S', 120, -8.5],
    ['A', 60, 165, -9.5, 'Grampo do Lago'], ['S', 130, -8.0],
    ['A', 92, -90, -6.0, 'Lago Saida'],
    ['S', 'Lw', -4.5],
    ['A', 145, 90, -6.0, 'T16 Longo'], ['S', 140, -6.5],
    ['A', 64, 115, -4.5, 'Harpa 1'], ['S', 230, -2.0], ['A', 60, -115, 0.5, 'Harpa 2'],
    ['S', 'Ln', -1.5],
    ['A', 95, -38, -1.0, 'Ch1'], ['A', 90, 76, -0.5, 'Ch2'], ['A', 95, -38, -0.2, 'Ch3'],
    ['S', 90, 0],
    ['A', 130, 90, 0, 'Parabolica'], ['S', 260, 0],
  ];
  const walk = (Lw, Ln, emit) => {
    let x = -120, z = 0, th = 0, s = 0;
    for (const sg of def) {
      const s0 = s;
      if (sg[0] === 'S') {
        const L = sg[1] === 'Lw' ? Lw : sg[1] === 'Ln' ? Ln : sg[1];
        if (emit) emit(sg, s0, L, x, z, th, 0);
        x += Math.cos(th) * L; z += Math.sin(th) * L; s += L;
      } else {
        const R = sg[1], a = sg[2] * PI / 180, L = Math.abs(a) * R, sgn = Math.sign(a);
        if (emit) emit(sg, s0, L, x, z, th, sgn / R);
        const cx = x - Math.sin(th) * R * sgn, cz = z + Math.cos(th) * R * sgn;
        th += a; x = cx + Math.sin(th) * R * sgn; z = cz - Math.cos(th) * R * sgn; s += L;
      }
    }
    return [x, z, s];
  };
  const p0 = walk(0, 0), pw = walk(1, 0), pn = walk(0, 1);
  // [pw-p0, pn-p0] * [Lw,Ln] = target - p0
  const a = pw[0] - p0[0], b = pn[0] - p0[0], c = pw[1] - p0[1], d = pn[1] - p0[1], ex = -120 - p0[0], ez = 0 - p0[1], det = a * d - b * c;
  const Lw = (ex * d - b * ez) / det, Ln = (a * ez - c * ex) / det;
  // amostragem bruta a cada 0.5 m
  const raw = []; const elevKeys = [];
  const total = walk(Lw, Ln, (sg, s0, L, x, z, th, k) => {
    TRK.segs.push({ type: sg[0], s0, s1: s0 + L, k, name: sg[4] || '', R: sg[0] === 'A' ? sg[1] : 0, ang: sg[0] === 'A' ? sg[2] : 0 });
    elevKeys.push([s0 + L, sg[0] === 'S' ? sg[2] : sg[3]]);
    const n = Math.max(1, Math.round(L / 0.5));
    for (let i = 0; i < n; i++) {
      const t = i / n * L;
      if (k === 0) raw.push([x + Math.cos(th) * t, z + Math.sin(th) * t]);
      else { const R = 1 / Math.abs(k), sgn = Math.sign(k), cx = x - Math.sin(th) * R * sgn, cz = z + Math.cos(th) * R * sgn, t2 = th + t * k; raw.push([cx + Math.sin(t2) * R * sgn, cz - Math.cos(t2) * R * sgn]); }
    }
  })[2];
  TRK.Lw = Lw; TRK.Ln = Ln;
  const M = raw.length, sm = new Array(M), SG = 22, KS = 66;
  for (let i = 0; i < M; i++) {
    let sx = 0, sz = 0, sw = 0;
    for (let j = -KS; j <= KS; j++) { const w = Math.exp(-0.5 * j * j / (SG * SG)), p = raw[(i + j + M * 4) % M]; sx += p[0] * w; sz += p[1] * w; sw += w; }
    sm[i] = [sx / sw, sz / sw];
  }
  // reamostra em comprimento de arco uniforme (~1 m)
  const cum = new Float64Array(M + 1);
  for (let i = 0; i < M; i++) { const p = sm[i], q = sm[(i + 1) % M]; cum[i + 1] = cum[i] + Math.hypot(q[0] - p[0], q[1] - p[1]); }
  const L = cum[M], N = Math.round(L), ds = L / N;
  TRK.N = N; TRK.L = L; TRK.ds = ds;
  const F = () => new Float32Array(N);
  const X = TRK.x = F(), Z = TRK.z = F(), Y = TRK.y = F(), TX = TRK.tx = F(), TZ = TRK.tz = F(), K = TRK.k = F(), BK = TRK.bank = F(); TRK.slope = F();
  TRK.kerbL = F(); TRK.kerbR = F(); TRK.gravL = F(); TRK.gravR = F(); TRK.barL = F(); TRK.barR = F(); TRK.tyreL = F(); TRK.tyreR = F();
  let j = 0;
  for (let i = 0; i < N; i++) {
    const t = i * ds; while (cum[j + 1] < t) j++;
    const f = (t - cum[j]) / (cum[j + 1] - cum[j]), p = sm[j], q = sm[(j + 1) % M];
    X[i] = p[0] + (q[0] - p[0]) * f; Z[i] = p[1] + (q[1] - p[1]) * f;
  }
  const scl = L / total; // comprimento suavizado difere pouco do nominal: reescala as posições s dos segmentos
  for (const sg of TRK.segs) { sg.s0 *= scl; sg.s1 *= scl; }
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N; let tx = X[b] - X[a], tz = Z[b] - Z[a]; const l = Math.hypot(tx, tz); TX[i] = tx / l; TZ[i] = tz / l;
  }
  for (let i = 0; i < N; i++) { const a = (i - 1 + N) % N, b = (i + 1) % N; K[i] = (TX[a] * TZ[b] - TZ[a] * TX[b]) / (2 * ds); }
  // elevação: interpola chaves (fim de cada segmento) com cosseno e suaviza
  const ey = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const s = i * ds / scl; let q = 0; while (q < elevKeys.length - 1 && elevKeys[q][0] < s) q++;
    const k1 = elevKeys[q], k0 = q > 0 ? elevKeys[q - 1] : [0, elevKeys[elevKeys.length - 1][1]];
    const f = sat((s - k0[0]) / Math.max(1e-3, k1[0] - k0[0])); ey[i] = k0[1] + (k1[1] - k0[1]) * (0.5 - 0.5 * Math.cos(f * PI));
  }
  const gs = (src, dst, sg) => { const ks = Math.ceil(sg * 3); for (let i = 0; i < N; i++) { let s = 0, w = 0; for (let q = -ks; q <= ks; q++) { const g = Math.exp(-0.5 * q * q / (sg * sg)); s += src[(i + q + N * 4) % N] * g; w += g; } dst[i] = s / w; } };
  gs(ey, Y, 24);
  const kb = F(); gs(K, kb, 9);
  for (let i = 0; i < N; i++) { BK[i] = clamp(kb[i] * 2.2, -0.068, 0.068); TRK.slope[i] = (Y[(i + 1) % N] - Y[(i - 1 + N) % N]) / (2 * ds); }
  // zebras, brita e barreiras a partir dos segmentos em arco
  const mark = (arr, s0, s1, val, ramp) => {
    const i0 = Math.floor(s0 / ds), i1 = Math.ceil(s1 / ds);
    for (let i = i0; i <= i1; i++) { const q = ((i % N) + N) % N; const e = ramp ? Math.min(1, (i - i0 + 1) / ramp, (i1 - i + 1) / ramp) : 1; arr[q] = Math.max(arr[q], val * (e * e * (3 - 2 * e))); }
  };
  const hw = TRK.hw;
  for (const sg of TRK.segs) if (sg.type === 'A') {
    const right = sg.k > 0, len = sg.s1 - sg.s0, big = Math.abs(sg.ang) >= 60;
    const inK = right ? TRK.kerbR : TRK.kerbL, outK = right ? TRK.kerbL : TRK.kerbR;
    mark(inK, sg.s0 - 4, sg.s1 + 4, 1, 0);
    if (big) { mark(outK, sg.s1 - len * 0.25, sg.s1 + 38, 1, 0); mark(outK, sg.s0 - 30, sg.s0 + 2, 1, 0); }
    else mark(outK, sg.s1 - 2, sg.s1 + 16, 1, 0);
    if (big) {
      const depth = sg.R < 60 ? 28 : sg.R < 95 ? 24 : 32;
      mark(right ? TRK.gravL : TRK.gravR, sg.s0 - 44, sg.s1 + 28, depth, 28);
      mark(right ? TRK.tyreL : TRK.tyreR, sg.s0 - 14, sg.s1 + 8, 1, 0);
    }
    TRK.corners.push(sg);
  }
  for (let i = 0; i < N; i++) {
    const R = 1 / Math.max(1e-4, Math.abs(kb[i]));
    let l = hw + 10.0 + TRK.gravL[i] * 0.86, r = hw + 10.0 + TRK.gravR[i] * 0.86;
    if (kb[i] > 0) r = Math.min(r, Math.max(hw + 3.6, R * 0.55)); else l = Math.min(l, Math.max(hw + 3.6, R * 0.55));
    TRK.barL[i] = l; TRK.barR[i] = r;
  }
  const sI = s => (((Math.round(s / ds)) % N) + N) % N;
  for (let s = TRK.pit.s0 - 40; s <= TRK.pit.s1 + 40; s++) {
    const i = sI(s), e = Math.min(1, (s - (TRK.pit.s0 - 40)) / 40, (TRK.pit.s1 + 40 - s) / 40);
    TRK.barR[i] = lerp(TRK.barR[i], TRK.pit.wallD, e); TRK.barL[i] = lerp(TRK.barL[i], hw + 3.6, e);
  }
  const tmp = F(); gs(TRK.barL, tmp, 7); TRK.barL.set(tmp); gs(TRK.barR, tmp, 7); TRK.barR.set(tmp);
  for (let side = -1; side <= 1; side += 2) {
    const bar = side < 0 ? TRK.barL : TRK.barR;
    for (let i = 0; i < N; i++) {
      let b = bar[i];
      for (; b > hw + 3.4; b -= 0.5) {
        const px = X[i] - TZ[i] * side * b, pz = Z[i] + TX[i] * side * b; let ok = true;
        for (let q = 0; q < N; q += 2) { let di = Math.abs(q - i); di = Math.min(di, N - di); if (di < 120) continue; const dx = X[q] - px, dz = Z[q] - pz; if (dx * dx + dz * dz < (b + 1.5) * (b + 1.5)) { ok = false; break; } }
        if (ok) break;
      }
      bar[i] = b;
    }
    gs(bar, tmp, 4); for (let i = 0; i < N; i++) bar[i] = Math.min(bar[i], tmp[i]);
    const grav = side < 0 ? TRK.gravL : TRK.gravR;
    for (let i = 0; i < N; i++) { grav[i] = Math.min(grav[i], Math.max(0, bar[i] - hw - 5.2)); if (grav[i] < 3) grav[i] = 0; }
  }
  // grade espacial de amostras para busca do ponto mais próximo
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  TRK.bx0 = x0; TRK.bx1 = x1; TRK.bz0 = z0; TRK.bz1 = z1; TRK.cx = (x0 + x1) / 2; TRK.cz = (z0 + z1) / 2;
  const cell = TRK.gridCell, pad = 240; TRK.gridX0 = x0 - pad; TRK.gridZ0 = z0 - pad;
  TRK.gridW = Math.ceil((x1 - x0 + 2 * pad) / cell); TRK.gridH = Math.ceil((z1 - z0 + 2 * pad) / cell);
  // para cada célula, guarda o índice da amostra mais próxima do centro da célula (semente da busca local)
  TRK.grid = new Int32Array(TRK.gridW * TRK.gridH); TRK.gridDist = new Float32Array(TRK.gridW * TRK.gridH); TRK.cellList = new Array(TRK.gridW * TRK.gridH);
  const tmpL = [];
  for (let gz = 0; gz < TRK.gridH; gz++) for (let gx = 0; gx < TRK.gridW; gx++) {
    const px = TRK.gridX0 + (gx + 0.5) * cell, pz = TRK.gridZ0 + (gz + 0.5) * cell; let best = 0, bd = 1e18; tmpL.length = 0;
    for (let i = 0; i < N; i++) { const dx = X[i] - px, dz = Z[i] - pz, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = i; } if (d2 < 125 * 125) tmpL.push(i); }
    const c = gz * TRK.gridW + gx; TRK.grid[c] = best; TRK.gridDist[c] = Math.sqrt(bd); TRK.cellList[c] = tmpL.length ? Int32Array.from(tmpL) : null;
  }
}
// distância aproximada (limite inferior) do ponto ao eixo da pista; barato. Retorna 1e9 fora da grade.
function trackFarDist(x, z) {
  const gx = Math.floor((x - TRK.gridX0) / TRK.gridCell), gz = Math.floor((z - TRK.gridZ0) / TRK.gridCell);
  if (gx < 0 || gz < 0 || gx >= TRK.gridW || gz >= TRK.gridH) return 1e9;
  return TRK.gridDist[gz * TRK.gridW + gx] - TRK.gridCell * 0.7072;
}

// Localiza (s, d) do ponto (x,z). hint = índice de amostra próximo (ou -1 para busca global). out = [s, d, índice, fração]
// (uso na geração; no laço do jogo use trackLocateQ, que não recebe números por argumento)
const _loc = new Float64Array(4), _lq = new Float64Array(12);
function trackLocate(x, z, hint, out) { _lq[0] = x; _lq[1] = z; trackLocateQ(hint, _lq); out[0] = _lq[2]; out[1] = _lq[3]; out[2] = _lq[4]; out[3] = _lq[5]; return out; }
// Registrador q: entrada q[0]=x, q[1]=z; saída q[2]=s, q[3]=d, q[4]=índice, q[5]=fração
function trackLocateQ(hint, q) {
  const x = q[0], z = q[1];
  const N = TRK.N, X = TRK.x, Z = TRK.z; let best = 0, bd = 1e18;
  if (hint < 0) {
    // O(1) cell candidate lookup; falls back to precomputed closest grid seed when far from track (city/countryside)
    const gx = Math.floor((x - TRK.gridX0) / TRK.gridCell), gz = Math.floor((z - TRK.gridZ0) / TRK.gridCell);
    const inG = gx >= 0 && gz >= 0 && gx < TRK.gridW && gz < TRK.gridH, c = inG ? gz * TRK.gridW + gx : -1;
    const lst = inG ? TRK.cellList[c] : null;
    if (lst) { for (let k = 0; k < lst.length; k++) { const i = lst[k], dx = X[i] - x, dz = Z[i] - z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = i; } } }
    else if (inG) { best = TRK.grid[c]; }
    else for (let i = 0; i < N; i += 4) { const dx = X[i] - x, dz = Z[i] - z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = i; } }
  } else {
    for (let k = -24; k <= 24; k++) { const i = (hint + k + N * 2) % N, dx = X[i] - x, dz = Z[i] - z, d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; best = i; } }
  }
  // projeta no segmento vizinho
  const tx = TRK.tx[best], tz = TRK.tz[best]; const along = (x - X[best]) * tx + (z - Z[best]) * tz;
  let i0 = best, f = along / TRK.ds;
  if (f < 0) { i0 = (best - 1 + N) % N; f += 1; }
  f = f < 0 ? 0 : f > 1 ? 1 : f; const i1 = (i0 + 1) % N;
  const px = X[i0] + (X[i1] - X[i0]) * f, pz = Z[i0] + (Z[i1] - Z[i0]) * f;
  const ttx = TRK.tx[i0] + (TRK.tx[i1] - TRK.tx[i0]) * f, ttz = TRK.tz[i0] + (TRK.tz[i1] - TRK.tz[i0]) * f;
  q[2] = (i0 + f) * TRK.ds; q[3] = (x - px) * (-ttz) + (z - pz) * ttx; q[4] = i0; q[5] = f;
}
// interpola um array por amostra
function trkAt(arr, i0, f) { const i1 = (i0 + 1) % TRK.N; return arr[i0] + (arr[i1] - arr[i0]) * f; }
// posição no mundo de (s,d) → out[0..2] (x,y,z) ; out[3..4] tangente
function trackPos(s, d, out) {
  const N = TRK.N; let u = s / TRK.ds; u = ((u % N) + N) % N; const i0 = Math.floor(u), f = u - i0, i1 = (i0 + 1) % N;
  const tx = lerp(TRK.tx[i0], TRK.tx[i1], f), tz = lerp(TRK.tz[i0], TRK.tz[i1], f), l = Math.sqrt(tx * tx + tz * tz);
  const x = lerp(TRK.x[i0], TRK.x[i1], f), z = lerp(TRK.z[i0], TRK.z[i1], f);
  out[0] = x - tz / l * d; out[2] = z + tx / l * d; out[1] = trackSurfY(i0, f, d); out[3] = tx / l; out[4] = tz / l;
  return out;
}
// perfil da zebra: rampa com dentes; x = distância além da borda (0..KERB_W)
function kerbProfile(x) { return x <= 0 || x >= KERB_W ? 0 : 0.012 + 0.045 * Math.sin(Math.min(1, x / (KERB_W * 0.82)) * PI * 0.5) * (x > KERB_W * 0.82 ? (KERB_W - x) / (KERB_W * 0.18) : 1); }
// altura da superfície da faixa (asfalto + zebra + acostamento) em (amostra, lateral)
function trackSurfY(i0, f, d) {
  const y = trkAt(TRK.y, i0, f), b = trkAt(TRK.bank, i0, f), lim = TRK.hw + APRON;
  return y - clamp(d, -lim, lim) * b;
}
// ---------- terreno ----------
// relevo natural (sem a pista): plano regional + ondulações + serras ao redor
// high = share of the big hills far from the circuit, 0..1
function naturalH(x, z, high) {
  const dx = x - TRK.cx, dz = z - TRK.cz, r = Math.hypot(dx, dz);
  const reg = (0.0443 * x + 0.0127 * z) * (1 - smooth(1180, 1950, r)) + 8 * smooth(1180, 1950, r);
  const und = (fbm(x * 0.0065 + 3.1, z * 0.0065 - 1.7, 4) - 0.5) * 16 * smooth(220, 950, r) + (fbm(x * 0.021, z * 0.021, 3) - 0.5) * 3.0;
  if (r <= 1420 || high === 0) return reg + und;
  const rn = 1 - Math.abs(fbm(x * 0.0009 + 7.7, z * 0.0009 + 2.2, 5) * 2 - 1); const rn2 = fbm(x * 0.00035 - 4.0, z * 0.00035 + 9.0, 4);
  const hills = (rn * rn * 180 + rn2 * 130 - 45) * smooth(1420, 3200, r) + (rn2 * rn2 * 560 + rn * 150) * smooth(3800, 7800, r);
  return reg + und + Math.max(-6, hills) * (high === undefined ? 1 : high);
}
// terrain with the circuit, road and city corridors cut in, fills the height field and the terrain mesh
const _th = new Float64Array(4), _rth = new Float64Array(6);
// land = ground without any corridor when the caller has it already
function terrainH(x, z, land) {
  const cd = cityDist(x, z); if (cd === 0) return cityFloor(x, z);
  let h = land === undefined ? landH(x, z) : land;
  const OUT = 78, near = trackFarDist(x, z) <= OUT, e = roadSampleQ(x, z, _rth) ? _rth[0] - _rth[2] : 1e9;
  if (near) trackLocate(x, z, -1, _th);
  const dmin = near ? Math.abs(_th[1]) : 1e9, edgeY = dmin < OUT ? trackSurfY(_th[2], _th[3], _th[1]) : 0;
  if (dmin < OUT) h = trackTerrain(x, z, dmin, edgeY, h);
  if (e < 40) {
    const ry = dmin < TRK.hw + GATE_R ? lerp(edgeY, _rth[1], gateBlend(dmin)) : _rth[1];
    if (_rth[3] === RK.SUBURB) return streetGround(h, ry, e);
    let w = 1 - smooth(2.6, 40, e); if (dmin < OUT) w *= smooth(TRK.hw + 2, TRK.hw + 9, dmin);
    if (_rth[4] & HW_DECK) return underDeck(h, x, z, ry, e, w);
    h = lerp(h, ry - 0.05, w);
    h -= 0.4 * (1 - smooth(0.8, 2.0, e));   // under the pavement
  }
  return h;
}
// ground next to the circuit: follows the banked surface, then eases back to natural
function trackTerrain(x, z, dmin, exact, nat) {
  const gx = Math.floor((x - TRK.gridX0) / TRK.gridCell), gz = Math.floor((z - TRK.gridZ0) / TRK.gridCell), lst = TRK.cellList[gz * TRK.gridW + gx];
  const X = TRK.x, Z = TRK.z, hw = TRK.hw, lim = hw + APRON, tau = 5.5; let sw = 0, sh = 0;
  if (lst) {
    for (let q = 0; q < lst.length; q += 2) {
      const i = lst[q], ddx = x - X[i], ddz = z - Z[i], d = Math.sqrt(ddx * ddx + ddz * ddz); if (d > dmin + 26) continue;
      const lat = ddx * -TRK.tz[i] + ddz * TRK.tx[i], hi = TRK.y[i] - clamp(lat, -lim, lim) * TRK.bank[i] + TRK.slope[i] * (ddx * TRK.tx[i] + ddz * TRK.tz[i]);
      const w = Math.exp(-(d - dmin) / tau); sw += w; sh += w * hi;
    }
  }
  const w = smooth(hw + 16, 78, dmin);
  const h = lerp(lerp(exact, sw > 0 ? sh / sw : exact, smooth(hw + 2, hw + 9, dmin)), nat, w * w * (3 - 2 * w) * 0.999);
  return h - 0.3 * (1 - smooth(hw + 0.2, hw + 2.2, dmin));
}
// Campo de alturas regular (1 m) em volta do circuito, para física e para posicionar objetos.
const HF = { x0: 0, z0: 0, w: 0, h: 0, d: null };
function heightFieldBuild() {
  const pad = 150; HF.x0 = Math.floor(TRK.bx0 - pad); HF.z0 = Math.floor(TRK.bz0 - pad);
  HF.w = Math.ceil(TRK.bx1 + pad) - HF.x0 + 1; HF.h = Math.ceil(TRK.bz1 + pad) - HF.z0 + 1;
  HF.d = new Float32Array(HF.w * HF.h);
  // open land away from the circuit is sampled every 2 m and blended
  const n = (HF.w >> 1) + 2, rows = [new Float32Array(n), new Float32Array(n)];
  const land = (row, z) => { for (let i = 0; i < n; i++) { const x = HF.x0 + i * 2; row[i] = inCityBox(x, z, -3) ? 0 : landH(x, z); } };
  land(rows[0], HF.z0);
  for (let j = 0; j < HF.h; j++) {
    const z = HF.z0 + j, odd = j & 1; if (!odd) { if (j) rows.reverse(); land(rows[1], z + 2); }
    const [a, b] = rows;
    for (let i = 0; i < HF.w; i++) {
      const x = HF.x0 + i, k = i >> 1, m = k + (i & 1);
      HF.d[j * HF.w + i] = terrainH(x, z, trackFarDist(x, z) < 95 ? undefined : odd ? (a[k] + a[m] + b[k] + b[m]) / 4 : (a[k] + a[m]) / 2);
    }
  }
  suburbGrade();
}
function hfAt(x, z) {
  const fx = x - HF.x0, fz = z - HF.z0;
  if (fx < 0 || fz < 0 || fx >= HF.w - 1 || fz >= HF.h - 1) return terrainH(x, z);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * HF.w + i, d = HF.d;
  return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + HF.w] * (1 - u) + d[k + HF.w + 1] * u) * v;
}
// altura do campo no registrador: entrada q[0]=x, q[1]=z; saída q[6]
function hfAtQ(q) {
  const fx = q[0] - HF.x0, fz = q[1] - HF.z0;
  if (fx < 0 || fz < 0 || fx >= HF.w - 1 || fz >= HF.h - 1) { q[6] = terrainH(q[0], q[1]); return; }
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * HF.w + i, d = HF.d;
  q[6] = (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + HF.w] * (1 - u) + d[k + HF.w + 1] * u) * v;
}
// Zonas de superfície
// zona a partir de (índice, fração, d). Usado pelos geradores; no laço do jogo use zoneAtQ.
const _zq = new Float64Array(12);
function zoneAt(i0, f, d) { _zq[3] = d; _zq[4] = i0; _zq[5] = f; return zoneAtQ(_zq); }
// zona a partir do registrador (q[3]=d, q[4]=índice, q[5]=fração); devolve inteiro. Não usa números em argumentos.
function zoneAtQ(q) {
  const d = q[3], i0 = q[4] | 0, f = q[5], N = TRK.N, i1 = (i0 + 1) % N;
  const hw = TRK.hw, ad = d < 0 ? -d : d;
  if (ad <= hw) return ZONE.ASPHALT;
  const left = d < 0, ka = left ? TRK.kerbL : TRK.kerbR;
  if (ad <= hw + KERB_W && ka[i0] + (ka[i1] - ka[i0]) * f > 0.5) return ZONE.KERB;
  const s = (i0 + f) * TRK.ds, sr = s > TRK.L / 2 ? s - TRK.L : s, p = TRK.pit;
  if (!left && sr > p.s0 && sr < p.s1) {
    // faixa dos boxes, com entradas afuniladas
    let e = (sr - p.s0) / 45; const e2 = (p.s1 - sr) / 45; if (e2 < e) e = e2; if (e > 1) e = 1;
    const d0 = hw + (p.laneD0 - hw) * e, d1 = hw + 4.5 + (p.laneD1 - hw - 4.5) * e;
    if (d >= d0 - 0.01 && d <= d1) return ZONE.PIT;
    if (d > d1 && d < p.padD1 && sr > p.bldS0 - 25 && sr < p.bldS1 + 25) return ZONE.CONCRETE;
  }
  if (left && sr > TRK.stand.s0 - 12 && sr < TRK.stand.s1 + 12 && d < -hw - 3.2 && d > TRK.stand.d1 - 8) return ZONE.CONCRETE;
  const ga = left ? TRK.gravL : TRK.gravR, g = ga[i0] + (ga[i1] - ga[i0]) * f;
  if (g > 1 && ad > hw + 2.4 && ad < hw + 2.4 + g) return ZONE.GRAVEL;
  const ba = left ? TRK.barL : TRK.barR, bar = ba[i0] + (ba[i1] - ba[i0]) * f;
  return ad < bar + 1.5 ? ZONE.GRASS : ZONE.ROUGH;
}
// densidade de mata 0..1 no ponto do mundo (0 = sem árvores). Clareiras em volta da pista, boxes e arquibancada.
const _fz = new Float64Array(4), _fr = new Float64Array(6);
function forestAt(x, z) {
  let m = 1;
  const cd = cityDist(x, z); if (cd < 14 || subMaskNear(x, z) || inRiver(x, z, 9)) return 0;
  m *= smooth(14, 60, cd);   // open meadow around the city
  if (roadSampleQ(x, z, _fr)) { const e = _fr[0] - _fr[2]; if (e < 4.5) return 0; m *= _fr[3] === RK.HIGHWAY ? hwyClear(_fr[4], e) : smooth(4.5, 13, e); }
  if (trackFarDist(x, z) < 90) {
    trackLocate(x, z, -1, _fz);
    const d = _fz[1], ad = Math.abs(d), i0 = _fz[2], f = _fz[3], bar = trkAt(d < 0 ? TRK.barL : TRK.barR, i0, f);
    const s = _fz[0], sr = s > TRK.L / 2 ? s - TRK.L : s;
    let clear = bar + 7;
    if (d > 0 && sr > TRK.pit.s0 - 30 && sr < TRK.pit.s1 + 30) clear = TRK.pit.padD1 + 10;
    if (d < 0 && sr > TRK.stand.s0 - 25 && sr < TRK.stand.s1 + 25) clear = -TRK.stand.d1 + 14;
    m *= smooth(clear, clear + 16, ad);
  }
  // clareiras naturais de baixa frequência (mais abertas dentro do circuito)
  const n = fbm(x * 0.0085 + 11.3, z * 0.0085 - 5.2, 3);
  return m * smooth(0.36, 0.5, n + 0.16);
}
// forest density every 2 m, shared by terrain, trees and grass
const FOREST = { w: 0, h: 0, d: null, step: 2 };
function forestMapBuild() {
  const F = FOREST; F.w = Math.ceil(HF.w / F.step); F.h = Math.ceil(HF.h / F.step); F.d = new Uint8Array(F.w * F.h);
  for (let j = 0; j < F.h; j++) for (let i = 0; i < F.w; i++) F.d[j * F.w + i] = Math.round(255 * forestAt(HF.x0 + i * F.step, HF.z0 + j * F.step));
}
function forestNear(x, z) {
  const F = FOREST, u = (x - HF.x0) / F.step, v = (z - HF.z0) / F.step, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= F.w - 1 || j >= F.h - 1) return forestAt(x, z);
  const k = j * F.w + i, d = F.d, fu = u - i, fv = v - j;
  return ((d[k] * (1 - fu) + d[k + 1] * fu) * (1 - fv) + (d[k + F.w] * (1 - fu) + d[k + F.w + 1] * fu) * fv) / 255;
}
