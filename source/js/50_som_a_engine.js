// Engine voice: exhaust gas pulses travelling through real pipe lengths. Runs inside the AudioWorklet, no allocation per block.
// firing: crank degrees of each cylinder in a 720 cycle. bank: exhaust side of each cylinder in firing order.
function engCore(sr) {
  const MAXC = 12,
    SEG = 4,
    STEEP = 8, // sharpest pulse front, in decay times
    RISE = 0.00026, // shortest pulse front in seconds, anything faster crackles
    TAU = 6.283185307,
    C_EX = 520,
    C_IN = 343;
  const even = n => Array.from({ length: n }, (_, i) => (i * 720) / n);
  const ENG = [
    {
      // odd-fire V10, two short manifolds, loud open rear box
      firing: [0, 90, 144, 234, 288, 378, 432, 522, 576, 666],
      bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
      run: [0.62, 0.7, 0.58, 0.66, 0.74, 0.6, 0.68, 0.72, 0.64, 0.57],
      pipe: [0.55, 0.7, 0.38, 0.42],
      area: [1.0, 1.15, 3.4, 1.35],
      cross: 0.16,
      damp: 0.3,
      tail: 0.46,
      turb: 0.42,
      intake: 0.85,
      inHz: [255, 610, 1180],
      jit: 0.05,
      tau: 0.34,
      idle: 950,
      red: 8500,
      turbo: 0,
      pop: 0.55,
      gain: 1.0,
      bite: 1.0,
    },
    {
      // cross-plane V8: uneven pulses per bank give the burble
      firing: even(8),
      bank: [0, 1, 0, 1, 1, 0, 1, 0],
      run: [0.92, 0.74, 1.02, 0.84, 0.7, 0.96, 0.88, 0.78],
      pipe: [1.05, 1.3, 0.55, 0.62],
      area: [1.0, 1.1, 3.0, 1.2],
      cross: 0.1,
      damp: 0.42,
      tail: 0.38,
      turb: 0.34,
      intake: 0.42,
      inHz: [165, 390, 820],
      jit: 0.1,
      tau: 0.62,
      idle: 780,
      red: 7500,
      turbo: 0,
      pop: 0.75,
      gain: 1.0,
      bite: 0.8,
    },
    {
      // flat-plane V8: even pulses on both sides, equal length headers, high scream
      firing: even(8),
      bank: [0, 1, 0, 1, 0, 1, 0, 1],
      run: [0.5, 0.51, 0.49, 0.52, 0.5, 0.48, 0.51, 0.5],
      pipe: [0.46, 0.58, 0.3, 0.36],
      area: [1.0, 1.1, 2.8, 1.45],
      cross: 0.22,
      damp: 0.24,
      tail: 0.5,
      turb: 0.4,
      intake: 0.95,
      inHz: [310, 760, 1520],
      jit: 0.04,
      tau: 0.27,
      idle: 1000,
      red: 9000,
      turbo: 0,
      pop: 0.6,
      gain: 1.0,
      bite: 1.15,
    },
    {
      // twin-turbo V6: one turbine per bank soaks up the sharp edges
      firing: even(6),
      bank: [0, 1, 0, 1, 0, 1],
      run: [0.34, 0.4, 0.31, 0.37, 0.36, 0.33],
      pipe: [0.8, 1.45, 0.62, 0.5],
      area: [1.0, 1.25, 3.2, 1.3],
      cross: 0.34,
      damp: 0.46,
      tail: 0.4,
      turb: 0.55,
      intake: 0.5,
      inHz: [190, 470, 980],
      jit: 0.05,
      tau: 0.44,
      idle: 850,
      red: 7100,
      turbo: 1.0,
      pop: 0.85,
      gain: 1.0,
      bite: 0.8,
    },
    {
      // turbo straight six: smooth even order, two groups of three
      firing: even(6),
      bank: [0, 1, 0, 1, 0, 1],
      run: [0.4, 0.44, 0.42, 0.45, 0.39, 0.43],
      pipe: [0.95, 1.6, 0.66, 0.46],
      area: [1.0, 1.2, 3.6, 1.35],
      cross: 0.62,
      damp: 0.4,
      tail: 0.42,
      turb: 0.46,
      intake: 0.62,
      inHz: [215, 520, 1090],
      jit: 0.04,
      tau: 0.4,
      idle: 800,
      red: 7200,
      turbo: 0.75,
      pop: 0.95,
      gain: 1.0,
      bite: 0.9,
    },
    {
      // limousine V12: twelve soft pulses through long stuffed pipes, a quiet purr
      firing: even(12),
      bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
      run: [0.56, 0.58, 0.55, 0.59, 0.57, 0.56, 0.58, 0.55, 0.59, 0.57, 0.56, 0.58],
      pipe: [1.5, 2.0, 1.1, 0.9],
      area: [1.0, 1.4, 5.2, 1.0],
      cross: 0.7,
      damp: 0.92,
      tail: 0.2,
      turb: 0.07,
      intake: 0.1,
      inHz: [120, 260, 540],
      jit: 0.03,
      tau: 0.95,
      idle: 600,
      red: 6000,
      turbo: 0.12,
      pop: 0,
      gain: 0.85,
      hush: 0.045, // level left while cruising, only a hard pull is heard
      purr: 0.48, // level at idle, gone as soon as it rolls
      bite: 0.2,
    },
    {
      // turbo four: two pairs of cylinders into one turbine, raspy with a loud intake
      firing: even(4),
      bank: [0, 1, 0, 1],
      run: [0.36, 0.41, 0.38, 0.43],
      pipe: [0.6, 1.1, 0.42, 0.4],
      area: [1.0, 1.3, 2.2, 1.6],
      cross: 0.35,
      damp: 0.24,
      tail: 0.44,
      turb: 0.6,
      intake: 1.0,
      inHz: [240, 590, 1230],
      jit: 0.06,
      tau: 0.3,
      idle: 820,
      red: 7000,
      turbo: 0.9,
      pop: 0.9,
      gain: 0.72,
      bite: 2.6,
    },
    {
      // twin-turbo flat-plane V8: even beat, turbines take the scream and leave a hard growl
      firing: even(8),
      bank: [0, 1, 0, 1, 0, 1, 0, 1],
      run: [0.36, 0.38, 0.35, 0.39, 0.37, 0.36, 0.38, 0.35],
      pipe: [0.6, 0.9, 0.42, 0.44],
      area: [1.0, 1.2, 3.0, 1.4],
      cross: 0.2,
      damp: 0.38,
      tail: 0.46,
      turb: 0.5,
      intake: 0.6,
      inHz: [210, 540, 1160],
      jit: 0.05,
      tau: 0.36,
      idle: 900,
      red: 8400,
      turbo: 0.95,
      pop: 0.9,
      gain: 1.0,
      bite: 1.0,
    },
  ];
  ENG.push(ENG[0], Object.assign({}, ENG[3], { red: 9000 }));
  // one ring buffer pair (outward, back) per runner and per pipe segment
  const LINES = MAXC + SEG * 2,
    BL = 1 << Math.ceil(Math.log2(sr * 0.008)),
    MASK = BL - 1;
  const fw = new Float32Array(LINES * BL),
    bw = new Float32Array(LINES * BL),
    len = new Int32Array(LINES);
  const amp = new Float64Array(MAXC),
    last = new Float64Array(MAXC),
    base = new Float64Array(MAXC),
    phi = new Float64Array(MAXC),
    bk = new Int32Array(MAXC);
  const lpV = new Float64Array(MAXC),
    lpJ = new Float64Array(LINES),
    kr = new Float64Array(SEG),
    junction = new Float64Array(2),
    flow = new Float64Array(2);
  const bp = new Float64Array(24),
    s = new Float64Array(40),
    rng = new Int32Array(1);
  const IP = 0,
    RPM = 1,
    LOAD = 2,
    POS = 3,
    SPOOL = 4,
    BOV = 5,
    BOVF = 6,
    WPH = 7,
    CUT = 8,
    WOB = 9,
    LPL = 10,
    LPR = 11,
    HPL = 12,
    HPR = 13,
    HXL = 14,
    HXR = 15,
    LIM = 16,
    TNS = 17,
    POPE = 18,
    POPB = 19,
    IDL = 20,
    FLT = 21,
    VTK = 22,
    GNL = 23,
    GNR = 24,
    PLD = 25,
    NZ0 = 26,
    NZ1 = 27,
    ENV = 28,
    LQL = 29,
    LQR = 30,
    DCL = 31,
    DCR = 32,
    POPS = 33,
    DRV = 34,
    POPM = 35,
    HELD = 36;
  // ground and wall echoes of the open air around the car
  const EL = 1 << Math.ceil(Math.log2(sr * 0.075)),
    EM = EL - 1,
    echo = new Float32Array(EL),
    taps = new Int32Array([0.0021, 0.0114, 0.0237, 0.0411, 0.0667].map(t => Math.round(t * sr))),
    tapG = new Float64Array([0.34, 0.16, 0.12, 0.085, 0.055]);
  let car = -1,
    E = ENG[0],
    nc = 0;
  const kOf = hz => 1 - Math.exp((-TAU * Math.min(hz, sr * 0.45)) / sr);
  const rnd = () => {
    let x = rng[0];
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    rng[0] = x;
    return x * 4.656612873e-10;
  };

  function reset() {
    fw.fill(0);
    bw.fill(0);
    lpV.fill(0);
    lpJ.fill(0);
    bp.fill(0);
    s.fill(0);
    echo.fill(0);
    flow.fill(0);
    junction.fill(0);
    rng[0] = 0x3c6ef35f;
    s[RPM] = E.idle;
    car = -1;
  }
  function select(i) {
    car = i;
    E = ENG[i] || ENG[0];
    nc = E.firing.length;
    for (let c = 0; c < nc; c++) {
      phi[c] = E.firing[c] / 720;
      bk[c] = E.bank[c];
      base[c] = 1 + 0.07 * Math.sin(c * 2.4 + 0.7);
      amp[c] = base[c];
      last[c] = 0;
      len[c] = Math.max(4, Math.round((E.run[c] / C_EX) * sr));
    }
    for (let b = 0; b < 2; b++)
      for (let k = 0; k < SEG; k++) len[MAXC + b * SEG + k] = Math.max(4, Math.round(((E.pipe[k] * (b ? 1.04 : 1)) / C_EX) * sr));
    for (let k = 0; k < SEG - 1; k++) kr[k] = (E.area[k] - E.area[k + 1]) / (E.area[k] + E.area[k + 1]);
    fw.fill(0);
    bw.fill(0);
    lpV.fill(0);
    lpJ.fill(0);
  }
  reset();

  // band-pass resonator in state-variable form, slot k of bp
  const band = (x, k, f, q) => {
    const lo = bp[k * 2] + f * bp[k * 2 + 1],
      hi = x - lo - q * bp[k * 2 + 1],
      bd = bp[k * 2 + 1] + f * hi;
    bp[k * 2] = lo;
    bp[k * 2 + 1] = bd;
    return bd * q;
  };
  const svf = (hz, q) => {
    const f = 2 * Math.sin((Math.PI * Math.min(hz, sr * 0.14)) / sr),
      lim = 0.82 * (Math.hypot(q, 2) - q);
    return f < lim ? f : lim;
  };

  // adds m samples to L and R. rpm and load are targets, view 0 chase, 1 bonnet, 2 trackside
  function render(L, R, m, idx, rpm, load, cut, view, dop) {
    if (idx !== car) select(idx);
    const rp0 = s[RPM],
      rp1 = rp0 + (Math.max(rpm, E.idle * 0.9) - rp0) * 0.1,
      ld0 = s[LOAD];
    s[RPM] = rp1;
    // hard limiter: ignition drops out and returns about 16 times a second
    s[LIM] += (m / sr) * 16;
    if (s[LIM] >= 1) s[LIM] -= 1;
    const limited = rp1 > E.red - 90 && s[LIM] < 0.45 && load > 0.3;
    const want = cut ? 0 : limited ? load * 0.45 : load,
      ld1 = ld0 + (want - ld0) * (want < ld0 ? 0.16 : 0.07);
    s[LOAD] = ld1;
    // turbo speed follows gas flow, lifting off dumps the boost
    const rn = Math.min(1, rp1 / E.red),
      spT = E.turbo * Math.min(1, ld1 * 1.15) * Math.min(1, Math.max(0, (rn - 0.16) * 2.1));
    const sp = (s[SPOOL] += (((spT - s[SPOOL]) * m) / sr) * (spT > s[SPOOL] ? 2.6 : 1.5));
    if (E.turbo > 0 && s[PLD] > 0.55 && want < 0.15 && !limited && sp > 0.32 && s[BOV] < 0.05) {
      s[BOV] = sp * (cut ? 0.45 : 1);
      s[BOVF] = 0;
    }
    s[PLD] += (want - s[PLD]) * 0.25;
    s[WOB] += (rnd() * 0.01 - s[WOB]) * 0.02;

    const inside = view === 1,
      exG = inside ? 0.62 : 1,
      inG = E.intake * (inside ? 1.5 : view === 2 ? 0.45 : 0.72);
    const kWall = kOf(5200 - 2600 * E.damp),
      kJn = kOf(6800 - 4200 * E.damp - 2300 * E.turbo * 0.6),
      kTail = kOf(3600),
      kAir = kOf((inside ? 2600 : 3300) + 2600 * rn * E.bite),
      kAir2 = kOf(9000),
      kDc = kOf(24),
      kNz = kOf(1300),
      kPop = kOf(320);
    const loss = 0.985 - 0.05 * E.damp,
      tailR = -(0.8 - 0.35 * E.tail);
    const f0 = svf(E.inHz[0], 0.32),
      f1 = svf(E.inHz[1], 0.26),
      f2 = svf(E.inHz[2], 0.3),
      fT = svf(2300, 0.9),
      fV = svf(4600, 0.7),
      fP = svf(1150, 1.1);
    const wh = 1900 + 5200 * sp,
      fH = svf(3400 + 2400 * sp, 0.55),
      fB = svf(1500 + 900 * s[BOV], 0.7);
    const dph0 = (rp0 / 120 / sr) * dop,
      dph1 = (rp1 / 120 / sr) * dop,
      cps = rp1 / 120;
    const tau = Math.min(0.03, 0.0075 + E.tau * 0.001 * cps),
      itau = 1 / tau,
      steep = Math.min(STEEP, tau / (cps * RISE)),
      open = 0.37,
      iop = 1 / open;
    const over = ld1 < 0.12 && rn > 0.42 ? (rn - 0.42) * 1.7 : 0,
      popP = (cut && rn > 0.5 ? 0.3 : over * 0.07) * E.pop;
    const idleJ = rp1 < E.idle * 1.5 ? 2.2 : 1,
      turbG = E.turb * (0.16 + 0.84 * ld1);
    // gentle leveller: idle stays audible next to full load, pulls still get louder
    // a hushed engine only speaks up when the pedal stays down, short taps to hold a speed pass unheard
    s[HELD] += (ld1 - s[HELD]) * Math.min(1, (m / sr) * 1.4);
    const push = Math.min(1, Math.max(0, (s[HELD] - 0.5) * 2.4)) * Math.min(1, Math.max(0, (rn - 0.42) * 2.4)),
      still = Math.min(1, Math.max(0, 2.6 - (rp1 / E.idle) * 1.6)),
      calm = E.hush ? Math.max(E.hush + (1 - E.hush) * push * push, E.purr * still) : 1;
    const drive1 = E.gain * calm * 1.7 * Math.pow(s[ENV] + 3e-7, -0.225),
      drive0 = s[DRV] || drive1;
    s[DRV] = drive1;
    let sq = 0;
    for (let i = 0; i < m; i++) {
      const u = (i + 1) / m,
        ld = ld0 + (ld1 - ld0) * u,
        p = (s[POS] = (s[POS] + 1) & 0x3fffffff);
      let ph = s[IP] + (dph0 + (dph1 - dph0) * u) * (1 + s[WOB]);
      if (ph >= 1) ph -= 1;
      s[IP] = ph;
      const w0 = rnd(),
        w1 = rnd();
      s[NZ0] += (w0 - s[NZ0]) * kNz;
      s[NZ1] += (w1 - s[NZ1]) * kNz;
      const pw = 0.13 + 0.87 * ld;
      let inPulse = 0,
        ySum0 = 0,
        ySum1 = 0,
        n0 = 0,
        n1 = 0;
      flow[0] = flow[1] = 0;
      // cylinders: blowdown spike, then the piston pushing the rest out
      for (let c = 0; c < nc; c++) {
        let x = ph - phi[c];
        if (x < 0) x += 1;
        if (x < last[c]) {
          amp[c] = base[c] * (1 + E.jit * idleJ * (0.5 + 0.9 * (1 - ld)) * rnd());
          if (popP > 0 && s[POPS] < 0.02 && rnd() * 0.5 + 0.5 < popP * 0.5) {
            s[POPE] = 0.55 + 0.45 * Math.abs(rnd());
            s[POPB] = bk[c];
          }
        }
        last[c] = x;
        let q = 0;
        if (x < open) {
          const a = x * itau,
            y = 1 - x * iop;
          q = (pw * (a < 9 ? (1 - Math.exp(-a * steep)) * Math.exp(-a) * 1.35 : 0) + (0.07 + 0.16 * ld) * Math.sin(Math.PI * x * iop) * y) * amp[c];
          flow[bk[c]] += q;
        }
        // intake valve opens about half a turn after the exhaust one
        let xi = x - 0.31;
        if (xi > 0 && xi < 0.3) {
          xi /= 0.3;
          inPulse -= Math.sin(Math.PI * xi) * (1 - xi) * amp[c];
        }
        const o = c * BL,
          d = len[c];
        lpV[c] += (bw[o + ((p - d) & MASK)] - lpV[c]) * kWall;
        fw[o + (p & MASK)] = q + (x < open ? 0.35 : 0.82) * loss * lpV[c];
        const a = fw[o + ((p - d) & MASK)] * loss;
        if (bk[c]) {
          ySum1 += a;
          n1++;
        } else {
          ySum0 += a;
          n0++;
        }
      }
      // burnt fuel lighting up in the hot pipe
      const pe = s[POPE],
        drive = drive0 + (drive1 - drive0) * u,
        nb = E.bite * (0.5 + 0.9 * ld);
      s[POPM] += (pe - s[POPM]) * kPop;
      s[POPS] += (s[POPM] - s[POPS]) * kPop; // swells instead of snapping on
      const pop = (s[NZ0] * 1.4 + 0.75) * s[POPS] * s[POPS] * 1.1;
      s[POPE] = pe * (1 - 260 / sr);
      let outL = 0,
        outR = 0;
      const c0 = bw[MAXC * BL + ((p - len[MAXC]) & MASK)],
        c1 = bw[(MAXC + SEG) * BL + ((p - len[MAXC + SEG]) & MASK)],
        yc = 1.8;
      const P0 = (2 * (ySum0 + yc * c0)) / (n0 + yc),
        P1 = (2 * (ySum1 + yc * c1)) / (n1 + yc);
      for (let c = 0; c < nc; c++) {
        const o = c * BL;
        bw[o + (p & MASK)] = (bk[c] ? P1 : P0) - fw[o + ((p - len[c]) & MASK)] * loss;
      }
      for (let b = 0; b < 2; b++) {
        const l0 = MAXC + b * SEG,
          P = b ? P1 : P0,
          other = b ? P0 - c0 : P1 - c1;
        let inp = P - (b ? c1 : c0);
        inp += (other - inp) * E.cross * 0.5;
        inp += (b ? s[NZ1] : s[NZ0]) * flow[b] * turbG * 0.45 + (s[POPB] === b ? pop : pop * 0.35);
        lpJ[l0] += (inp - lpJ[l0]) * kJn;
        fw[l0 * BL + (p & MASK)] = lpJ[l0] * loss;
        // pipe, silencer box, tailpipe: part of each wave turns back where the area changes
        for (let k = 0; k < SEG - 1; k++) {
          const a = l0 + k,
            z = a + 1,
            f = fw[a * BL + ((p - len[a]) & MASK)] * loss,
            g = bw[z * BL + ((p - len[z]) & MASK)] * loss,
            r = kr[k] * (f - g);
          bw[a * BL + (p & MASK)] = g + r;
          fw[z * BL + (p & MASK)] = f + r;
        }
        const t = l0 + SEG - 1,
          f = fw[t * BL + ((p - len[t]) & MASK)];
        lpJ[t] += (f - lpJ[t]) * kTail;
        bw[t * BL + (p & MASK)] = lpJ[t] * tailR;
        const e = f + lpJ[t] * tailR;
        if (b) outR = e;
        else outL = e;
      }
      // tip radiates the change of flow more than the flow itself
      const dl = outL - s[HXL],
        dr = outR - s[HXR];
      s[HXL] = outL;
      s[HXR] = outR;
      let l = outL * 0.42 + dl * nb * 3.4,
        r = outR * 0.42 + dr * nb * 3.4;
      const it = inPulse * (0.22 + 0.78 * ld) + s[NZ1] * 0.1 * ld;
      const intake = (band(it, 0, f0, 0.32) * 1.5 + band(it, 1, f1, 0.26) * 1.25 + band(it, 2, f2, 0.3) * rn * 1.3) * inG;
      const hiss = band(w0 * (flow[0] + flow[1]) * turbG, 3, fT, 0.9) * 0.1;
      s[VTK] += dph1 * nc;
      if (s[VTK] >= 1) {
        s[VTK] -= 1;
        s[TNS] = 1;
      }
      s[TNS] *= 1 - 900 / sr;
      const tick = band(w1 * s[TNS] * s[TNS], 4, fV, 0.7) * (inside ? 0.011 : 0.003) * (0.4 + 0.6 * rn);
      let turbo = 0;
      if (sp > 0.02 || s[BOV] > 0.01) {
        s[WPH] += wh / sr;
        if (s[WPH] >= 1) s[WPH] -= 1;
        turbo = Math.sin(TAU * s[WPH]) * sp * sp * 0.0035 + band(w0, 5, fH, 0.55) * sp * 0.012;
        const bv = s[BOV];
        if (bv > 0.01) {
          s[BOVF] += 31 / sr;
          const fl = 0.55 + 0.45 * Math.sin(TAU * s[BOVF]);
          turbo += band(w1, 6, fB, 0.7) * bv * fl * 0.16;
          s[BOV] = bv * (1 - 5.5 / sr);
        }
        turbo *= inside ? 1.5 : 1;
      }
      const mono = intake + tick + turbo;
      l = (l * exG + hiss) * 0.42 + mono;
      r = (r * exG + hiss) * 0.42 + mono;
      s[HPL] += (l - s[HPL]) * kDc;
      s[HPR] += (r - s[HPR]) * kDc;
      l -= s[HPL];
      r -= s[HPR];
      echo[p & EM] = (l + r) * 0.5;
      let e0 = 0,
        e1 = 0;
      for (let k = 0; k < 5; k++) {
        const v = echo[(p - taps[k]) & EM] * tapG[k];
        if (k & 1) e0 += v;
        else e1 += v;
      }
      if (!inside) {
        l += e0 + e1 * 0.45;
        r += e1 + e0 * 0.45;
      }
      s[LPL] += (l - s[LPL]) * kAir;
      s[LPR] += (r - s[LPR]) * kAir;
      s[LQL] += (s[LPL] - s[LQL]) * kAir2;
      s[LQR] += (s[LPR] - s[LQR]) * kAir2;
      sq += s[LQL] * s[LQL]; // presence lift, then gas-like asymmetric overdrive
      let x = (s[LQL] + band(s[LQL], 7, fP, 1.1) * 0.9) * drive * 2.1,
        y = (s[LQR] + band(s[LQR], 8, fP, 1.1) * 0.9) * drive * 2.1;
      x += (0.3 * x * x) / (1 + x * x);
      y += (0.3 * y * y) / (1 + y * y);
      x /= 1 + Math.abs(x) * 0.85;
      y /= 1 + Math.abs(y) * 0.85;
      s[DCL] += (x - s[DCL]) * kDc;
      s[DCR] += (y - s[DCR]) * kDc;
      L[i] = (x - s[DCL]) * 0.62;
      R[i] = (y - s[DCR]) * 0.62;
    }
    s[ENV] += (sq / m - s[ENV]) * Math.min(1, (m / sr) * 5);
  }
  return { render, reset, count: ENG.length, hushed: i => !!ENG[i].hush };
}
