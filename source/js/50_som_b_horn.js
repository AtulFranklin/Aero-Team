// Two-tone disc horn, one pair of notes per car, plus the start signal of a race. Runs inside the AudioWorklet.
function hornCore(sr) {
  const TAU = 6.283185307,
    ATTACK = 0.011, // seconds, softer than a relay click
    RELEASE = 0.032,
    LEVEL = 0.2,
    BEEP = 0.17;
  // [low note, high note, brightness, disc ring in Hz]
  const PAIRS = [
    [420, 528, 1.9, 2650],
    [349, 440, 1.7, 2150],
    [494, 622, 2.0, 3100],
    [392, 470, 1.6, 2400],
    [370, 466, 1.8, 2250],
    [294, 370, 1.3, 1750],
    [440, 554, 2.1, 2800],
    [466, 587, 1.9, 2950],
    [430, 540, 1.9, 2700],
    [440, 554, 1.8, 2850],
  ];
  const BEEPS = [660, 660, 990]; // by signal: none, count, go
  const s = new Float64Array(12),
    LO = 0,
    HI = 1,
    ENV = 2,
    SOFT = 3,
    RING0 = 4,
    RING1 = 5,
    LP = 6,
    CAR = 7,
    BPH = 8,
    BENV = 9,
    BSOFT = 10,
    BHZ = 11;
  const kOf = t => 1 - Math.exp(-1 / (sr * t)),
    kUp = kOf(ATTACK),
    kDown = kOf(RELEASE),
    kSoft = kOf(0.004),
    kAir = 1 - Math.exp((-TAU * Math.min(5200, sr * 0.4)) / sr);
  function reset() {
    s.fill(0);
    s[BHZ] = BEEPS[0];
  }
  reset();
  function horn(out, m, car, on) {
    if (s[SOFT] < 1e-4) s[CAR] = car; // notes only change in silence
    const H = PAIRS[s[CAR]] || PAIRS[0],
      f = 2 * Math.sin((Math.PI * Math.min(H[3], sr * 0.14)) / sr),
      k = on ? kUp : kDown;
    for (let i = 0; i < m; i++) {
      s[ENV] += (on - s[ENV]) * k;
      s[SOFT] += (s[ENV] - s[SOFT]) * kSoft;
      const e = s[SOFT],
        sag = 0.965 + 0.035 * e; // pitch settles as the disc comes up to swing
      s[LO] += (H[0] * sag) / sr;
      s[HI] += (H[1] * sag) / sr;
      if (s[LO] >= 1) s[LO] -= 1;
      if (s[HI] >= 1) s[HI] -= 1;
      const a = TAU * s[LO],
        b = TAU * s[HI],
        w = H[2] * e,
        x = Math.sin(a + w * Math.sin(a)) + 0.85 * Math.sin(b + w * Math.sin(b));
      // the disc rings on top of the plain vibration
      s[RING0] += f * s[RING1];
      const hi = x - s[RING0] - 0.42 * s[RING1];
      s[RING1] += f * hi;
      s[LP] += (x * 0.5 + s[RING1] * 0.42 - s[LP]) * kAir;
      out[i] += s[LP] * e * LEVEL;
    }
  }
  function beep(out, m, sig) {
    if (sig > 0) s[BHZ] = BEEPS[sig];
    for (let i = 0; i < m; i++) {
      s[BENV] += ((sig > 0 ? 1 : 0) - s[BENV]) * (sig > 0 ? kUp : kDown);
      s[BSOFT] += (s[BENV] - s[BSOFT]) * kSoft;
      s[BPH] += s[BHZ] / sr;
      if (s[BPH] >= 1) s[BPH] -= 1;
      const p = TAU * s[BPH];
      out[i] += (Math.sin(p) + 0.18 * Math.sin(2 * p)) * s[BSOFT] * BEEP;
    }
  }
  // adds m samples. on = horn pressed, sig = start signal 0..2
  function render(out, m, car, on, sig) {
    if (on || s[SOFT] > 1e-5) horn(out, m, car, on ? 1 : 0);
    if (sig || s[BSOFT] > 1e-5) beep(out, m, sig);
  }
  return { render, reset, count: PAIRS.length };
}
