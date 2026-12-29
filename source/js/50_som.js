// Som: tudo sintetizado na hora, sem amostra gravada. O núcleo (sndCore) é JavaScript puro e determinístico: o mesmo
// código roda dentro de um AudioWorklet (jogo em tempo real) e fora do tempo real (trilha do vídeo e testes), sempre a
// partir de SND_CTLS controles inteiros tirados da simulação (sndControl). Nenhuma alocação por bloco de áudio nem por quadro.
//
// Controles (inteiros; no jogo viajam como AudioParams de taxa k, um número por bloco):
//  0 bits: 1 = jogo andando (0 = pausa: a saída some e o estado congela), 2 = mudo, 4/8 = câmera (0 perseguição, 1 capô, 2 TV)
//  1 giro (rpm)   2 acelerador ×1000   3 marcha (0 = ré)   4 velocidade do carro (cm/s)
//  5/6 canto de pneu esquerdo/direito ×1000   7 rodas na grama/brita ×1000   8 rodas na zebra ×1000
//  9 distância do ouvinte ao carro (dm)   10 fator Doppler ×10000   11 velocidade do ouvinte (cm/s)
//  12 proximidade da arquibancada ×1000   13 lado da arquibancada ×1000 (-1000 esquerda .. 1000 direita)   14 contador de batidas
//  15 city x999 + nearest traffic car level (0..31) x1000
//  16 horn (bit 0) + start signal (0..2) x2   17 rpm of the other race car   18 its throttle x1000   19 its level x1000
//  20 its side x1000 (-1000 left .. 1000 right)   21 its engine (0..7)   22 its doppler factor x10000
// Camadas (mix[i]): 0 motor, 1 pneus (canto), 2 vento, 3 rodagem (piso, zebra, brita, batida), 4 ambiente (mata, pássaros), 5 público.
// Níveis: VOL é o volume geral, aplicado na saída, depois do limitador (o timbre e a dinâmica não mudam com ele); AMB é o
// ganho a mais das camadas de ambiente (mata, pássaros e público) em relação ao resto.
const SND_CTLS = 23;
function sndCore(sr) {
  const VOL = 0.78, AMB = 0.45;
  const NC = 32, PI = Math.PI, NPH = 40, PH0 = 128, ctl = new Float32Array(23), st = new Float64Array(PH0 + NPH * 22), F = new Float64Array(120), Z = new Float64Array(80);
  const RS = new Int32Array(2), BI = new Int32Array(6), PHN = new Int32Array(NPH), mix = new Float32Array(6).fill(1);
  const mk = () => new Float32Array(NC);
  const wA = mk(), wB = mk(), cb = mk(), sL = mk(), sR = mk(), t1 = mk(), t2 = mk(), oL = mk(), oR = mk(), eL = mk(), eR = mk(), eng = engCore(sr);
  const rL = mk(), rR = mk(), hn = mk(), foe = engCore(sr), horn = hornCore(sr);   // the other race car and the horn
  const L2 = mk(), R2 = mk(), L4 = mk(), R4 = mk(), L5 = mk(), R5 = mk();   // barramentos estéreo: vento, ambiente, público
  const kc = t => 1 - Math.exp(-NC / (sr * t)), K8 = kc(0.008), K20 = kc(0.02), K50 = kc(0.05), K200 = kc(0.2), K30 = kc(0.03);
  const svfF = (hz, q) => { const f = 2 * Math.sin(PI * Math.min(hz, sr * 0.14) / sr), lim = 0.82 * (Math.hypot(q, 2) - q); return f < lim ? f : lim; };
  const fset = (k, hz, Q, g) => { const q = 1 / Q; F[3 * k] = svfF(hz, q); F[3 * k + 1] = q; F[3 * k + 2] = g; };
  // fixed filters by layer
  fset(8, 900, 0.85, 1); fset(9, 900, 0.85, 1);      // tire scrub L/R (warm rubber bite)
  fset(10, 220, 0.65, 1); fset(11, 220, 0.65, 1);    // aerodynamic wind rush L/R (low-pass, freq scales smoothly)
  fset(12, 160, 0.7, 1);                              // rolling road rumble (varia)
  fset(13, 650, 0.8, 1); fset(14, 2600, 1.6, 1);      // grama/brita: corpo e estalos
  fset(15, 82, 5, 1); fset(16, 310, 2.2, 1);          // zebra
  fset(17, 190, 1.2, 1); fset(18, 1300, 1.5, 1);      // batida
  fset(19, 3100, 0.6, 1); fset(20, 3600, 0.6, 1);     // folhagem E/D
  fset(21, 5200, 22, 1); fset(22, 6300, 26, 1);       // cigarras
  fset(23, 540, 2.4, 1); fset(24, 1150, 3, 0.8); fset(25, 2500, 3, 0.35); fset(26, 600, 2.4, 1); fset(27, 1250, 3, 0.8); fset(28, 2700, 3, 0.35);   // público E/D (formantes de voz)
  fset(29, 1750, 1.1, 1);                             // palmas
  fset(30, 8000, 0.7, 1); fset(31, 8000, 0.7, 1);     // absorção do ar com a distância (varia)
  fset(1, 95, 0.8, 1); fset(2, 95, 0.8, 1); fset(3, 420, 0.7, 1); fset(4, 880, 0.6, 1);   // town: rumble L/R, distant traffic, car passing by
  fset(32, 4000, 0.7, 1); fset(33, 4000, 0.7, 1);     // the other race car through the air (varia)
  // índices do estado
  const MG = 0, GP = 6, SHT = 7, DG = 8, DP = 9, SPD = 10, SQ = 11, SQP = 13, SQJ = 15, LSP = 17, GUST = 18, LOO = 19, KRB = 20, KPH = 21,
    CRW = 22, CPN = 23, HIT = 24, HITE = 25, TM = 27, CRE = 28, NEXT = 40, BV = 44, FOL = 41, TOWN = 42, PASS = 43, SQA = 100, SQW = 102, FOEG = 104, FOEP = 105, FOEC = 106;
  // estado inicial (também usado para zerar o sintetizador depois do aquecimento)
  function reset() { st.fill(0, 0, PH0); Z.fill(0); BI.fill(0); ctl.fill(0); RS[0] = 0x2F6E2B1; RS[1] = 0x1B873593; st[DG] = 1; st[DP] = 1; st[GP] = 1; st[NEXT] = sr * 0.7; eng.reset(); foe.reset(); horn.reset(); }
  reset();
  function noise(o) { let x = RS[0]; for (let i = 0; i < NC; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; o[i] = x * 4.656612873e-10; } RS[0] = x; }
  function rnd16() { let x = RS[1]; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; RS[1] = x; return (x >>> 8) & 0xffff; }
  // filtro de estado variável em bloco. modo 0 passa-baixa, 1 passa-banda (pico unitário), 2 passa-alta; acc soma em y
  function svf(x, y, m, k, mode, acc) {
    const f = F[3 * k], q = F[3 * k + 1], g = F[3 * k + 2]; let lo = Z[2 * k], bd = Z[2 * k + 1];
    for (let i = 0; i < m; i++) {
      lo += f * bd + 1e-18; const hi = x[i] - lo - q * bd; bd += f * hi;
      const o = (mode === 0 ? lo : mode === 1 ? bd * q : hi) * g;
      if (acc) y[i] += o; else y[i] = o;
    }
    Z[2 * k] = lo; Z[2 * k + 1] = bd;
  }
  // Pássaros: 40 frases calculadas uma vez — até 4 notas de [duração, f0, f1, pausa, vibrato] + volume e posição no estéreo:
  // assobios que deslizam, o bem-te-vi de três notas, trinados. Três vozes sorteiam frases. O disparo de uma nota é código
  // raro (nunca chega a ser otimizado), por isso só usa inteiros e cópias dentro do vetor de estado: assim não aloca nada.
  {
    let q = 20261116; const r = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let p = 0; p < NPH; p++) {
      const o = PH0 + p * 22, ty = p % 5 === 0 ? 1 : p % 5 === 1 ? 2 : 0, base = 2300 + 2400 * r(), tr = 0.95 + 0.1 * r(); st[o] = 0.009 + 0.03 * r(); st[o + 1] = r();
      const N = [[0.11, 2350 * tr, 2550 * tr, 0.035, 0], [0.09, 3050 * tr, 2900 * tr, 0.035, 0], [0.27, 2750 * tr, 2050 * tr, 0.035, 0]];
      PHN[p] = ty === 1 ? 3 : ty === 2 ? 1 : 1 + Math.floor(r() * 4);
      for (let k = 0; k < PHN[p]; k++) {
        const f0 = base * (0.92 + 0.16 * r()), n = ty === 1 ? N[k] : ty === 2 ? [0.3 + 0.35 * r(), 3200 + 1700 * r(), 0, 0.3, 380] : [0.07 + 0.14 * r(), f0, f0 * (0.72 + 0.5 * r()), 0.05 + 0.12 * r(), 0];
        if (ty === 2) n[2] = n[1] * 0.96; st.set([n[0] * sr, n[1], n[2], n[3] * sr, n[4]], o + 2 + k * 5);
      }
    }
  }
  // voz v (10 números em st a partir de BV + 10 v): [0] tempo na nota, [1..5] a nota, [6] fase, [8] volume, [9] posição
  function birdNote(v) { const b = BV + v * 10, p = BI[v * 2 + 1]; st.copyWithin(b + 1, p, p + 5); st[b] = 0; BI[v * 2 + 1] = p + 5; }
  function birdStart() {
    for (let v = 0; v < 3; v++) {
      if (BI[v * 2] > 0) continue;
      const p = rnd16() % NPH, o = PH0 + p * 22, b = BV + v * 10; BI[v * 2] = PHN[p]; BI[v * 2 + 1] = o + 2; st.copyWithin(b + 8, o, o + 2); birdNote(v); return;
    }
  }
  // engine of the other race car: quieter, duller and to one side as it gets away. false when it is out of earshot
  function foeVoice(m) {
    const g0 = st[FOEG], other = (ctl[21] | 0) !== st[FOEC];   // engine only swaps in silence
    if (other && g0 < 1e-3) st[FOEC] = ctl[21] | 0;
    const g1 = g0 + ((other ? 0 : ctl[19] * 0.001) - g0) * K50;
    st[FOEG] = g1; if (g1 < 1e-3 && g0 < 1e-3) return false;
    const pan = st[FOEP] += (ctl[20] * 0.001 - st[FOEP]) * K50, gl = Math.sqrt(0.5 - 0.42 * pan), gr = Math.sqrt(0.5 + 0.42 * pan), d = (g1 - g0) / m;
    rL.fill(0); rR.fill(0); foe.render(rL, rR, m, st[FOEC], ctl[17], ctl[18] * 0.001, 0, 0, ctl[22] * 1e-4 || 1);
    F[96] = F[99] = svfF(1400 + 9000 * g1, F[97]);
    svf(rL, rL, m, 32, 0, 0); svf(rR, rR, m, 33, 0, 0);
    for (let i = 0; i < m; i++) { const g = (g0 + d * (i + 1)) * 0.95, q = (rL[i] + rR[i]) * 0.5; rL[i] = (q + (rL[i] - q) * 0.5) * g * gl; rR[i] = (q + (rR[i] - q) * 0.5) * g * gr; }
    return true;
  }
  function chunk(m) {
    const fl = ctl[0] | 0, view = (fl >> 2) & 3, on = (fl & 3) === 1 ? 1 : 0, mg0 = st[MG];
    if (!on && mg0 < 2e-4) { st[MG] = 0; oL.fill(0); oR.fill(0); return; }   // pausa ou mudo: saída exatamente zero, estado congelado
    const mg1 = mg0 + (on - mg0) * K8 * 1.6; st[MG] = mg1;
    noise(wA); noise(wB);
    // ---- engine: a gear change cuts the ignition for a moment
    const gear = ctl[3] | 0;
    if (gear !== st[GP]) { if (gear > 0 && st[GP] > 0) st[SHT] = 0.085 * sr; st[GP] = gear; }
    const sht = st[SHT]; if (sht > 0) st[SHT] = sht - m;
    const dp = st[DP] += (ctl[10] * 1e-4 - st[DP]) * K50, dist = ctl[9] * 0.1;
    const dg = st[DG] += (Math.pow(9 / (9 + (dist > 7 ? dist - 7 : 0)), 0.85) - st[DG]) * K20;
    const spd = st[SPD] += (ctl[4] * 0.01 - st[SPD]) * K20, lsp = st[LSP] += (ctl[11] * 0.01 - st[LSP]) * K50;
    eng.render(eL, eR, m, (fl >> 4) & 15, ctl[1], ctl[2] * 0.001, sht > 0 ? 1 : 0, view, dp);
    // ---- tires: subtle rubber scrub + progressive harmonic squeal only above real slide threshold
    for (let s = 0; s < 2; s++) {
      const tgt = ctl[5 + s] * 0.001, a = st[SQ + s] += (tgt - st[SQ + s]) * (tgt > st[SQ + s] ? K20 : K30), o = s ? sR : sL, w = s ? wB : wA;
      if (a < 0.015) { st[SQ + s] = tgt > 0 ? a : 0; o.fill(0); continue; }
      const j = (st[SQJ + s] += ((rnd16() / 32768 - 1) * 0.06 - st[SQJ + s]) * 0.18) + (st[SQW + s] += ((rnd16() / 32768 - 1) * 1.4 - st[SQW + s]) * 0.004), env = st[SQA + s] += ((rnd16() / 65536) - st[SQA + s]) * 0.05;
      const sqAmt = a > 0.28 ? (a - 0.28) / 0.72 : 0;
      const f = (620 + 240 * sqAmt) * (0.88 + 0.16 * (spd < 35 ? spd / 35 : 1)) * (s ? 1.05 : 1) * (1 + j) * dp / sr;
      const g = Math.pow(sqAmt, 1.4) * (0.35 + 0.65 * env) * 0.065 * dg, gs = Math.pow(a, 1.0) * 0.32 * dg;
      let ph = st[SQP + s];
      for (let i = 0; i < m; i++) { ph += f; if (ph >= 1) ph -= 1; const q = Math.sin(6.283185307 * ph); t1[i] = g > 0 ? (q + 0.14 * (1 - 2 * q * q)) * g : 0; t2[i] = w[i] * gs; }
      st[SQP + s] = ph; svf(t2, t1, m, 8 + s, 0, 1); o.set(t1);
    }
    // ---- barramento do carro visto do ouvinte: absorção do ar com a distância
    const air = 15000 / (1 + dist * 0.02); F[90] = F[93] = svfF(air, F[91]);
    // ---- wind rush (low-pass compressed so 300 km/h stays smooth behind the engine) & road rolling texture
    const gust = st[GUST] += ((rnd16() / 65536) - st[GUST]) * 0.004, wv = lsp / 68;
    const wg = Math.min(0.45, wv * wv * 0.30) * (0.75 + 0.5 * gust) * (view === 1 ? 1.15 : 0.75), wf = svfF(110 + 4.5 * lsp, F[31]);
    F[30] = F[33] = wf; F[32] = F[35] = wg;
    svf(wA, L2, m, 10, 0, 0); svf(wB, R2, m, 11, 0, 0);
    const rv = spd / 45; F[36] = svfF(95 + 3.2 * spd, F[37]); F[38] = Math.min(0.24, Math.pow(rv, 1.1) * 0.14) * dg * (eng.hushed((fl >> 4) & 15) ? 2.2 : 1);   // no engine to cover the tyres, so they carry the ride
    for (let i = 0; i < m; i++) t1[i] = wA[i] - wB[i]; svf(t1, cb, m, 12, 0, 0);
    const loo = st[LOO] += (ctl[7] * 0.001 - st[LOO]) * K50;
    if (loo > 0.003) { F[41] = loo * 0.5 * dg; svf(wB, cb, m, 13, 1, 1); const dn = 0.004 + 0.02 * loo; for (let i = 0; i < m; i++) t2[i] = (wA[i] > 1 - dn ? 1 : 0) * loo * 3; F[44] = dg; svf(t2, cb, m, 14, 1, 1); }
    const krb = st[KRB] += (ctl[8] * 0.001 - st[KRB]) * K20;
    if (krb > 0.003 || Z[30] > 1e-5 || Z[30] < -1e-5) {
      let kp = st[KPH]; const kf = spd / 0.6 / sr; for (let i = 0; i < m; i++) { kp += kf; if (kp >= 1) { kp -= 1; t2[i] = krb * 7; } else t2[i] = 0; } st[KPH] = kp;
      F[47] = dg; F[50] = dg * 0.5; svf(t2, cb, m, 15, 1, 1); svf(t2, cb, m, 16, 1, 1);
    }
    const hits = ctl[14] | 0; if (hits !== st[HIT]) { st[HIT] = hits; if (st[HITE] < 0.05) st[HITE] = 1; }
    let he = st[HITE]; if (he > 1e-4) { for (let i = 0; i < m; i++) { t2[i] = wA[i] * he * he; he *= 0.9984; } st[HITE] = he < 0.01 ? 0 : he; F[53] = 2.2 * dg; F[56] = 0.7 * dg; svf(t2, cb, m, 17, 0, 1); svf(t2, cb, m, 18, 1, 1); }
    // ---- ambiente: folhagem, cigarras e pássaros (independem do carro)
    const c15 = ctl[15] | 0, town = st[TOWN] += ((c15 % 1000) / 999 - st[TOWN]) * K200 * 0.4, wild = 1 - town * 0.92, pass = st[PASS] += (((c15 / 1000) | 0) / 31 - st[PASS]) * K50 * 0.6;
    const fol = st[FOL] += ((rnd16() / 65536) - st[FOL]) * 0.0015, fg = 0.024 * (0.5 + fol) * wild, tm = st[TM] += m, ts = tm / sr;
    F[59] = fg; F[62] = fg; svf(wA, L4, m, 19, 1, 0); svf(wB, R4, m, 20, 1, 0);
    const c1 = Math.sin(ts * 0.48), c2 = Math.sin(ts * 0.37 + 2), a1 = c1 > 0 ? c1 * c1 * 0.07 * wild : 0, a2 = c2 > 0 ? c2 * c2 * 0.055 * wild : 0;
    if (a1 > 1e-5) { for (let i = 0; i < m; i++) { const q = Math.sin(ts * 327 + i * 327 / sr); t1[i] = wA[i] * q * q * a1; } svf(t1, t2, m, 21, 1, 0); for (let i = 0; i < m; i++) { L4[i] += t2[i] * 0.8; R4[i] += t2[i] * 0.3; } }
    if (a2 > 1e-5) { for (let i = 0; i < m; i++) { const q = Math.sin(ts * 270 + i * 270 / sr); t1[i] = wB[i] * q * q * a2; } svf(t1, t2, m, 22, 1, 0); for (let i = 0; i < m; i++) { L4[i] += t2[i] * 0.25; R4[i] += t2[i] * 0.8; } }
    if (town > 0.01) {   // town: low rumble, far traffic coming and going in waves
      F[5] = F[8] = 0.55 * town; F[11] = 0.075 * town * (0.4 + 1.2 * fol); svf(wA, L4, m, 1, 0, 1); svf(wB, R4, m, 2, 0, 1); svf(wB, t2, m, 3, 1, 0);
      for (let i = 0; i < m; i++) { L4[i] += t2[i]; R4[i] += t2[i] * 0.8; }
    }
    if (pass > 0.004) { F[14] = pass * 0.75; svf(wA, t2, m, 4, 1, 0); for (let i = 0; i < m; i++) { L4[i] += t2[i]; R4[i] += t2[i]; } }
    if ((st[NEXT] -= m) <= 0) { st[NEXT] = (0.35 + 2.4 * (rnd16() / 65536) + 9 * town) * sr; birdStart(); }
    for (let v = 0; v < 3; v++) {
      if (BI[v * 2] <= 0) continue;
      const b = BV + v * 10, dur = st[b + 1], f0 = st[b + 2], df = st[b + 3] - f0, vd = st[b + 5], a = st[b + 8], pan = st[b + 9], idur = 1 / dur; let t = st[b], ph = st[b + 6];
      if (t < 0) { t += m; st[b] = t; if (t >= 0) birdNote(v); continue; }                // pausa entre notas
      for (let i = 0; i < m && t < dur; i++, t++) {
        const u = t * idur, e = u < 0.2 ? u * 5 : (1 - u) * 1.25, f = f0 + df * u + (vd ? vd * Math.sin(t * 190 / sr) : 0);
        ph += f / sr; if (ph >= 1) ph -= 1; const q = Math.sin(6.283185307 * ph), y = (q + 0.2 * (1 - 2 * q * q)) * e * e * a * (vd ? 0.6 + 0.4 * Math.sin(t * 190 / sr) : 1);
        L4[i] += y * (1 - pan); R4[i] += y * pan;
      }
      st[b + 6] = ph;
      if (t >= dur) { if (--BI[v * 2] > 0) st[b] = -st[b + 4]; } else st[b] = t;
    }
    // ---- público: murmúrio (ruído em formantes de voz, em ondas lentas) e palmas, só perto da arquibancada
    const crw = st[CRW] += (ctl[12] * 0.001 - st[CRW]) * K200;
    if (crw > 0.004) {
      const cp = st[CPN] += (ctl[13] * 0.001 - st[CPN]) * K200, sw = st[CRE] += ((rnd16() / 65536) - st[CRE]) * 0.003, cg = crw * (0.45 + 1.1 * sw) * (1 + 0.5 * (spd < 40 ? spd / 40 : 1)) * 0.75, gl = cg * (1 - 0.6 * cp) * 0.5, gr = cg * (1 + 0.6 * cp) * 0.5;
      svf(wB, t1, m, 23, 1, 0); svf(wB, t1, m, 24, 1, 1); svf(wB, t1, m, 25, 1, 1); svf(wA, t2, m, 26, 1, 0); svf(wA, t2, m, 27, 1, 1); svf(wA, t2, m, 28, 1, 1);
      for (let i = 0; i < m; i++) { L5[i] = t1[i] * gl; R5[i] = t2[i] * gr; }
      const dn = 0.0035 * (0.4 + sw); for (let i = 0; i < m; i++) t1[i] = wA[i] < -1 + dn ? 9 * (0.3 + wB[i] * wB[i]) : 0;
      svf(t1, t2, m, 29, 1, 0); for (let i = 0; i < m; i++) { L5[i] += t2[i] * gl; R5[i] += t2[i] * gr; }
    } else { L5.fill(0); R5.fill(0); }
    // ---- mistura, absorção do ar no barramento do carro, limitador suave
    const m0 = mix[0], m1 = mix[1], m2 = mix[2], m3 = mix[3], m4 = mix[4] * AMB, m5 = mix[5] * AMB, near = view === 1 ? 1.25 : 1;
    for (let i = 0; i < m; i++) { const g = m0 * near * dg * 0.8, c = cb[i] * m3; t1[i] = eL[i] * g + c + (sL[i] * 0.72 + sR[i] * 0.25) * m1; t2[i] = eR[i] * g + c + (sL[i] * 0.25 + sR[i] * 0.72) * m1; }
    svf(t1, t1, m, 30, 0, 0); svf(t2, t2, m, 31, 0, 0);
    if (foeVoice(m)) for (let i = 0; i < m; i++) { t1[i] += rL[i] * m0; t2[i] += rR[i] * m0; }
    const sig = ctl[16] | 0; hn.fill(0); horn.render(hn, m, (fl >> 4) & 15, sig & 1, sig >> 1);
    for (let i = 0; i < m; i++) { t1[i] += hn[i] * near * dg; t2[i] += hn[i] * near * dg; }
    const dm = (mg1 - mg0) / m;
    for (let i = 0; i < m; i++) {
      const g = mg0 + dm * (i + 1); let l = (t1[i] + L2[i] * m2 + L4[i] * m4 + L5[i] * m5) * g, r = (t2[i] + R2[i] * m2 + R4[i] * m4 + R5[i] * m5) * g;
      if (!(l > -1e4 && l < 1e4)) l = 0; if (!(r > -1e4 && r < 1e4)) r = 0;
      let a = l < 0 ? -l : l; if (a > 0.55) { a = 0.55 + (a - 0.55) / (1 + (a - 0.55) / 0.42); l = l < 0 ? -a : a; }
      a = r < 0 ? -r : r; if (a > 0.55) { a = 0.55 + (a - 0.55) / (1 + (a - 0.55) / 0.42); r = r < 0 ? -a : a; }
      oL[i] = l * VOL; oR[i] = r * VOL;
    }
  }
  // escreve n amostras em L e R a partir de off
  function render(L, R, off, n) {
    for (let o = 0; o < n; o += NC) { const m = n - o < NC ? n - o : NC; chunk(m); for (let i = 0; i < m; i++) { L[off + o + i] = oL[i]; R[off + o + i] = oR[i]; } }
  }
  return { ctl, mix, render, reset };
}
// ==== tempo real e fora do tempo real: ligação do sintetizador com o jogo
const SND = { ctx: null, node: null, sil: null, src: null, P: null, ok: false, run: false, mute: false, sc: new Int32Array(SND_CTLS), last: new Int32Array(SND_CTLS), stand: new Float64Array(4), rec: null, recN: 0, pcm: null, an: null, anBuf: null };
function sndInit() {
  const p = new Float64Array(5), S = TRK.stand, d = (S.d0 + S.d1) / 2;
  trackPos(TRK.L + S.s0, d, p); SND.stand[0] = p[0]; SND.stand[1] = p[2]; trackPos(S.s1, d, p); SND.stand[2] = p[0]; SND.stand[3] = p[2];
  const unlock = () => {
    if (!SND.ctx) { if (SND.run || (typeof UI === 'undefined' || UI.st !== 0)) sndStart(); }
    else if (SND.run && SND.ctx.state !== 'running') SND.ctx.resume().catch(() => {});
  };
  addEventListener('pointerdown', unlock, { passive: true });
  addEventListener('keydown', unlock, { passive: true });
}
// how far inside the city the listener is, 0..1
function sndTown(x, z) { const B = ROADS.cityBox; return sat((Math.min(x - B[0], B[2] - x, z - B[1], B[3] - z) + 70) / 110); }
// Lê a simulação e a câmera e preenche os controles inteiros (SND.sc). É a única entrada do sintetizador.
function sndControl() {
  const V = VEH, c = SND.sc, cam = R.cam, cp = cam.pos, view = GS.cam, sp = GS.speed;
  let sl = 0, sr = 0, loose = 0, kerb = 0;
  for (let i = 0; i < 4; i++) {
    const z = V.wzone[i], s = V.slip[i];
    if (z === ZONE.GRASS || z === ZONE.GRAVEL || z === ZONE.ROUGH) loose += 0.25;
    else { if (z === ZONE.KERB) kerb += 0.25; if (s > 0.03) { if (i & 1) { if (s > sr) sr = s; } else if (s > sl) sl = s; } }   // pneu só canta em piso duro
  }
  const kv = sp < 12 ? sp / 12 : 1, dx = GS.cx - cp[0], dy = GS.cy + 0.6 - cp[1], dz = GS.cz - cp[2], dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  let dop = 1, lsp = sp;
  if (view === 2) {   // câmera de TV parada: Doppler pela velocidade de aproximação do carro; o ouvinte não tem vento próprio
    const cy = Math.cos(V.yaw), sy = Math.sin(V.yaw), vr = -((V.vx * cy - V.vy * sy) * dx + (V.vx * sy + V.vy * cy) * dz) / (dist > 1 ? dist : 1);
    dop = 343 / (343 - vr); lsp = 0;
  }
  // público: distância do ouvinte ao eixo da arquibancada e de que lado ela fica
  const A = SND.stand, bx = A[2] - A[0], bz = A[3] - A[1]; let t = ((cp[0] - A[0]) * bx + (cp[2] - A[1]) * bz) / (bx * bx + bz * bz); t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = A[0] + bx * t - cp[0], pz = A[1] + bz * t - cp[2], pd = Math.sqrt(px * px + pz * pz) + 0.01, fw = cam.fwd, fl = Math.sqrt(fw[0] * fw[0] + fw[2] * fw[2]) + 1e-6;
  c[0] = (SND.run ? 1 : 0) | (SND.mute ? 2 : 0) | (view << 2) | ((GS.replayOn ? 0 : V.car) << 4);
  c[1] = V.rpm; c[2] = V.ctl[0] * 1000; c[3] = V.gear; c[4] = sp * 100; c[5] = sl * 1000; c[6] = sr * 1000; c[7] = loose * kv * 1000; c[8] = kerb * kv * 1000;
  c[9] = dist * 10; c[10] = dop * 10000; c[11] = lsp * 100; c[12] = 1000 / (1 + pd * pd / 2025); c[13] = (px * -fw[2] + pz * fw[0]) / (pd * fl) * 1000; c[14] = V.hits & 1023;
  c[15] = Math.round(sndTown(cp[0], cp[2]) * 999) + 1000 * Math.round(trafficNear(cp[0], cp[2]) * 31);
  c[16] = (GS.keys & K_H ? 1 : 0) | (RACE.beep << 1); raceVoice(c, cp, cam.fwd);
}
// O contexto de áudio só pode nascer num gesto do usuário: é chamado no clique de "Começar".
function sndStart() {
  if (SND.ctx) { if (SND.ctx.state !== 'running') SND.ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  const ctx = SND.ctx = new AC({ latencyHint: 'interactive' });
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  // Silent keepalive source bound to user gesture so hardware audio graph stays active and ScriptProcessor always fires
  try {
    const sil = SND.sil = ctx.createGain(); sil.gain.value = 0; sil.connect(ctx.destination);
    const kb = ctx.createBuffer(1, 128, ctx.sampleRate), src = SND.src = ctx.createBufferSource();
    src.buffer = kb; src.loop = true; src.connect(sil); src.start(0);
  } catch (e) {}
  let fallenBack = false, wkAlive = false;
  const fallback = () => {
    if (fallenBack) return;
    fallenBack = true; SND.P = null;
    if (SND.node) try { SND.node.disconnect(); } catch (e) {}
    const s = sndCore(ctx.sampleRate), n = SND.node = ctx.createScriptProcessor(1024, 1, 2);
    if (SND.sil) try { SND.sil.connect(n); } catch (e) {}
    n.onaudioprocess = e => { const b = e.outputBuffer; for (let k = 0; k < SND_CTLS; k++) s.ctl[k] = SND.sc[k]; s.render(b.getChannelData(0), b.getChannelData(1), 0, b.length); };
    n.connect(ctx.destination); SND.ok = true;
    sndControl(); sndFlags();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  };
  if (!ctx.audioWorklet) { fallback(); return; }
  const wd = setTimeout(() => { if (!wkAlive) fallback(); }, 500);
  const code = 'const engCore=' + engCore.toString() + ';const hornCore=' + hornCore.toString() + ';const mk=' + sndCore.toString() + ';const C=' + SND_CTLS + ';const N=[];for(let i=0;i<C;i++)N.push("p"+i);registerProcessor("aerov10",class extends AudioWorkletProcessor{static get parameterDescriptors(){return N.map(n=>({name:n,defaultValue:0,automationRate:"k-rate"}))}constructor(){super();this.hi=0;const s=this.s=mk(sampleRate),a=new Float32Array(128),b=new Float32Array(128),c=s.ctl;for(let i=0;i<600;i++){c[0]=1|(i>>8)%3<<2|(i>>4)%5<<4;c[1]=950+i*47%7550;c[2]=i*13%1001;c[3]=(i>>6)%7;c[4]=i*29%7500;c[5]=i&256?i*7%1000:0;c[6]=i&512?i*11%1000:0;c[7]=i&128?500:0;c[8]=i&64?500:0;c[9]=i*3%900;c[10]=9000+i*17%2000;c[11]=i*29%7500;c[12]=i*5%1000;c[13]=i*19%2000-1000;c[14]=i>>5;c[16]=i>>4&5;c[17]=900+i*31%7000;c[18]=i*17%1001;c[19]=i&128?i*3%900:0;c[20]=i*19%2000-1000;c[21]=(i>>7)%5;c[22]=9500+i%1000;s.render(a,b,0,128)}s.reset()}process(i,o,p){if(!this.hi){this.hi=1;this.port.postMessage(1);}const s=this.s,c=s.ctl,q=o[0];for(let k=0;k<C;k++)c[k]=p[N[k]][0];s.render(q[0],q[1],0,q[0].length);return true}})';
  const mod = u => ctx.audioWorklet.addModule(u);
  mod('data:application/javascript;charset=utf-8,' + encodeURIComponent(code)).catch(() => mod(URL.createObjectURL(new Blob([code], { type: 'application/javascript' })))).then(() => {
    if (fallenBack) return;
    const n = SND.node = new AudioWorkletNode(ctx, 'aerov10', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
    n.port.onmessage = () => { wkAlive = true; clearTimeout(wd); };
    n.onprocessorerror = () => fallback();
    SND.P = []; for (let i = 0; i < SND_CTLS; i++) SND.P.push(n.parameters.get('p' + i));
    n.connect(ctx.destination); SND.last.fill(-1); SND.ok = true;
    sndControl(); sndFlags();
    for (let i = 0; i < SND_CTLS; i++) { SND.last[i] = SND.sc[i]; SND.P[i].value = SND.sc[i]; }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }).catch(e => { clearTimeout(wd); console.warn('AudioWorklet unavailable (' + e.message + '): using ScriptProcessor'); fallback(); });
}
// envia os controles deste quadro ao sintetizador: só números inteiros pequenos em AudioParams (nada é alocado)
function sndFrame() {
  if (!SND.ok) return; sndControl();
  const P = SND.P; if (!P) return; const c = SND.sc, l = SND.last;
  for (let i = 0; i < SND_CTLS; i++) { const v = c[i]; if (v !== l[i]) { l[i] = v; P[i].value = v; } }
}
function sndFlags() { const c = SND.sc; c[0] = (SND.run ? 1 : 0) | (SND.mute ? 2 : 0) | (c[0] & 252); if (SND.P) { SND.P[0].value = c[0]; SND.last[0] = c[0]; } }
// pausa (menu) e retomada: o sintetizador some em poucos milissegundos e o contexto de áudio é suspenso em seguida
function sndRun(on) {
  SND.run = on; if (!SND.ctx) return; sndFlags();
  if (on) SND.ctx.resume(); else setTimeout(() => { if (!SND.run && SND.ctx.state === 'running') SND.ctx.suspend(); }, 150);
}
function sndMute(m) { SND.mute = m; sndFlags(); }
// gravação dos controles a cada quadro de 1/60 s (captura): a trilha do vídeo sai da mesma simulação que os quadros
function sndRecTick() { const r = SND.rec; if (SND.recN * SND_CTLS >= r.length) return; const was = SND.run; SND.run = true; sndControl(); SND.run = was; r.set(SND.sc, SND.recN++ * SND_CTLS); }
// Síntese fora do tempo real dos controles gravados → PCM estéreo de 16 bits a 48 kHz (800 amostras por quadro de 1/60 s).
// mix: bits das camadas (63 = todas); mudoDe / pausaDe: quadro a partir do qual liga o mudo / a pausa (-1 = nunca).
function sndOffline(mix, mudoDe, pausaDe) {
  const n = SND.recN, S = sndCore(48000), L = new Float32Array(n * 800), Rr = new Float32Array(n * 800), pcm = SND.pcm = new Int16Array(n * 1600), rec = SND.rec;
  for (let i = 0; i < 6; i++) S.mix[i] = (mix >> i) & 1;
  for (let f = 0; f < n; f++) {
    for (let k = 0; k < SND_CTLS; k++) S.ctl[k] = rec[f * SND_CTLS + k];
    if (mudoDe >= 0 && f >= mudoDe) S.ctl[0] = rec[f * SND_CTLS] | 2; if (pausaDe >= 0 && f >= pausaDe) S.ctl[0] = rec[f * SND_CTLS] & ~1;
    S.render(L, Rr, f * 800, 800);
  }
  let pk = 0; for (let i = 0; i < n * 800; i++) { const a = Math.abs(L[i]), b = Math.abs(Rr[i]); if (a > pk) pk = a; if (b > pk) pk = b; pcm[i * 2] = Math.round(L[i] * 32767); pcm[i * 2 + 1] = Math.round(Rr[i] * 32767); }
  return { quadros: n, amostras: n * 800, taxa: 48000, pico: pk };
}
