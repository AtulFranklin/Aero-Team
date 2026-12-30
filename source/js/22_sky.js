// Sky & Time-of-Day controller: 1 real hour = 24h cycle (30 min day / 30 min night) or fixed presets.
const DAY_DUR = 3600;
const TIME_MODES = ['cycle', 'sunrise', 'day', 'sunset', 'night'];
const TIME_LABELS = ['Cycle (1h)', 'Sunrise', 'Day', 'Sunset', 'Night'];
const TIME_HOURS = { sunrise: 6.42, day: 13.0, sunset: 17.48, night: 22.5 };
const TIME = { mode: 'cycle', hour: 17.1, day: 0.5, lights: 0, night: 0, head: 0, _lastH: -99, _atmY: -99, _shX: 0, _shY: 1, _shZ: 0 };

function timeLoad() {
  let m = null;
  try { m = Q.get('time'); } catch (e) {}
  if (!m) try { m = localStorage.getItem('aero-time'); } catch (e) {}
  if (m !== null) {
    if (TIME_MODES.includes(m)) { TIME.mode = m; if (TIME_HOURS[m] !== undefined) TIME.hour = TIME_HOURS[m]; }
    else { const h = +m; if (h === h && h >= 0) { TIME.mode = 'cycle'; TIME.hour = ((h % 24) + 24) % 24; } }
  }
}
function timeSetMode(mode, flush) {
  if (!TIME_MODES.includes(mode)) mode = 'cycle';
  TIME.mode = mode;
  if (TIME_HOURS[mode] !== undefined) TIME.hour = TIME_HOURS[mode];
  TIME._lastH = -99;
  try { localStorage.setItem('aero-time', mode); } catch (e) {}
  skySync(true);
  if (flush && typeof G !== 'undefined' && G.dev) {
    R.staticShadowDirty = true;
    R.atmDirty = true;
    R.envFlush = 2;
  }
}
function timeFormat(h) {
  const hh = Math.floor(h) % 24, mm = Math.floor((h - Math.floor(h)) * 60);
  return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
}
function timeAdvance(dt) {
  if (TIME.mode === 'cycle' && dt > 0) TIME.hour = (TIME.hour + dt * (24 / DAY_DUR)) % 24;
}

const _sc = new Float64Array(3), _mc = new Float64Array(3);
function atmSunColorInto(out, dirY) {
  const dy = Math.max(dirY, -0.02);
  const RP = 6360e3, RA = 6440e3, o = RP + 40, n = 24;
  const b = o * dy, cc = o * o - RA * RA, t = -b + Math.sqrt(Math.max(b * b - cc, 0)), dt = t / n;
  let oR = 0, oM = 0, oO = 0;
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * dt, h = Math.sqrt(o * o + s * s + 2 * o * s * dy) - RP;
    oR += Math.exp(-h / 8000) * dt; oM += Math.exp(-h / 1300) * dt; oO += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * dt;
  }
  const BR = [5.8e-6, 13.6e-6, 33.1e-6], BO = [0.65e-6, 1.881e-6, 0.085e-6], BM = 26e-6 * 1.11;
  out[0] = 22 * Math.exp(-(BR[0] * oR + BM * oM + BO[0] * oO));
  out[1] = 22 * Math.exp(-(BR[1] * oR + BM * oM + BO[1] * oO));
  out[2] = 22 * Math.exp(-(BR[2] * oR + BM * oM + BO[2] * oO));
}

// 18 precomputed directions + SH L2 basis polynomials (0 allocations per update)
const _shDirs = [], _shK = [0.282095, 0.488603 * 2 / 3, 0.488603 * 2 / 3, 0.488603 * 2 / 3, 1.092548 / 4, 1.092548 / 4, 0.315392 / 4, 1.092548 / 4, 0.546274 / 4];
const _shAcc = new Float64Array(27);
(function () {
  for (let r = 0; r < 3; r++) {
    const y = [0.85, 0.34, -0.45][r], w = Math.sqrt(1 - y * y);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + r * 0.4, x = Math.cos(a) * w, z = Math.sin(a) * w;
      _shDirs.push([x, y, z, 0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)]);
    }
  }
})();

function skySH(sx, sy, sz, sr, sg, sb, mx, my, mz, mr, mg, mb, dayAmt, nightAmt, lightsOn) {
  _shAcc.fill(0);
  const skyBright = smooth(-0.14, 0.4, sy);
  const nrm = 4 * PI / _shDirs.length;
  // Ground bounce tint
  const gR = (0.045 * sr + mr * 0.1) * Math.max(0.05, Math.max(sy, my * 0.3)) + lightsOn * 0.004;
  const gG = (0.055 * sg + mg * 0.1) * Math.max(0.05, Math.max(sy, my * 0.3)) + lightsOn * 0.003;
  const gB = (0.032 * sb + mb * 0.1) * Math.max(0.05, Math.max(sy, my * 0.3)) + lightsOn * 0.002;
  for (let i = 0; i < _shDirs.length; i++) {
    const D = _shDirs[i], dx = D[0], dy = D[1], dz = D[2];
    let r, g, b;
    if (dy > 0) {
      const hor = 1 - Math.min(dy, 1), cos = dx * sx + dy * sy + dz * sz, fwd = Math.pow(Math.max(0, cos * 0.5 + 0.5), 3);
      const daySkyR = (0.11 + 0.24 * hor * hor) * (0.4 + 0.8 * dayAmt) + 0.14 * sr * fwd;
      const daySkyG = (0.20 + 0.28 * hor * hor) * (0.4 + 0.8 * dayAmt) + 0.12 * sg * fwd;
      const daySkyB = (0.46 + 0.36 * hor * hor) * (0.4 + 0.8 * dayAmt) + 0.08 * sb * fwd;
      const twi = Math.max(0, 1 - Math.abs(sy) * 6.5);
      const twR = 0.22 * twi * hor * (0.5 + 0.5 * fwd), twG = 0.09 * twi * hor, twB = 0.14 * twi;
      const nSkyR = (0.006 + 0.005 * lightsOn) * (0.5 + 0.5 * hor) + mr * 0.06;
      const nSkyG = (0.009 + 0.003 * lightsOn) * (0.5 + 0.5 * hor) + mg * 0.06;
      const nSkyB = (0.019 + 0.002 * lightsOn) * (0.5 + 0.5 * hor) + mb * 0.06;
      r = daySkyR * skyBright + twR + nSkyR * nightAmt;
      g = daySkyG * skyBright + twG + nSkyG * nightAmt;
      b = daySkyB * skyBright + twB + nSkyB * nightAmt;
    } else {
      r = gR; g = gG; b = gB;
    }
    for (let k = 0; k < 9; k++) { const yk = D[3 + k]; _shAcc[k * 3] += r * yk; _shAcc[k * 3 + 1] += g * yk; _shAcc[k * 3 + 2] += b * yk; }
  }
  const o = FR.o.sh;
  for (let k = 0; k < 9; k++) for (let c = 0; c < 3; c++) FR.data[o + k * 4 + c] = _shAcc[k * 3 + c] * nrm * _shK[k];
}

function skySync(force) {
  if (!force && Math.abs(TIME.hour - TIME._lastH) < 0.0002) return;
  TIME._lastH = TIME.hour;
  const h = TIME.hour, u = ((h - 6) / 24) * TAU;
  // Tilted orbital plane so midday sun sits ~62° elevation (rich 3D relief & avoids vertical shadow singularity)
  const sx0 = Math.cos(u), ss = Math.sin(u), sy0 = ss * 0.8829, sz0 = -ss * 0.4695 - 0.08 * sx0;
  const sl = Math.hypot(sx0, sy0, sz0);
  const sx = sx0 / sl, sy = sy0 / sl, sz = sz0 / sl;
  R.sun[0] = sx; R.sun[1] = sy; R.sun[2] = sz;

  const sunVis = smooth(-0.035, 0.045, sy);
  atmSunColorInto(_sc, Math.max(sy, 0.02));
  const gain = lerp(1.5, 1.18, sat(sy));
  R.sunCol[0] = _sc[0] * gain * sunVis;
  R.sunCol[1] = _sc[1] * gain * sunVis;
  R.sunCol[2] = _sc[2] * gain * sunVis;

  // Moon orbit offset from exact anti-solar point
  const mu = u + PI + 0.16, mx0 = Math.cos(mu), ms = Math.sin(mu), my0 = ms * 0.86, mz0 = -ms * 0.48 + 0.16;
  const ml = Math.hypot(mx0, my0, mz0);
  const mx = mx0 / ml, my = my0 / ml, mz = mz0 / ml;
  R.moonDir[0] = mx; R.moonDir[1] = my; R.moonDir[2] = mz;

  TIME.day = smooth(-0.04, 0.35, sy);
  TIME.lights = smooth(0.24, 0.03, sy);
  TIME.night = smooth(0.05, -0.14, sy);
  TIME.head = smooth(0.24, 0.05, sy);

  const moonFade = smooth(-0.03, 0.08, my) * smooth(0.05, -0.08, sy);
  R.moonCol[0] = 0.055 * moonFade;
  R.moonCol[1] = 0.075 * moonFade;
  R.moonCol[2] = 0.118 * moonFade;
  R.moonCol[3] = moonFade;

  // Smooth shadow casting vector handoff (clamped away from horizon so cascades never collapse)
  let dx = sx, dy = Math.max(sy, 0.15), dz = sz;
  if (sy < -0.015) { dx = mx; dy = Math.max(my, 0.22); dz = mz; }
  const dl = Math.hypot(dx, dy, dz);
  R.shadowDir[0] = dx / dl; R.shadowDir[1] = dy / dl; R.shadowDir[2] = dz / dl;
  if (R.shadowDir[0] * TIME._shX + R.shadowDir[1] * TIME._shY + R.shadowDir[2] * TIME._shZ < 0.9996) {
    TIME._shX = R.shadowDir[0]; TIME._shY = R.shadowDir[1]; TIME._shZ = R.shadowDir[2];
    R.staticShadowDirty = true;
  }

  // White balance multiplier safely precomputed on CPU (never divides by 0 at night)
  const lm = Math.max(0.2126 * R.sunCol[0] + 0.7152 * R.sunCol[1] + 0.0722 * R.sunCol[2], 1e-4);
  const wR = clamp(Math.pow(Math.max(R.sunCol[0] / lm, 0.15), -0.5), 0.65, 1.55);
  const wG = clamp(Math.pow(Math.max(R.sunCol[1] / lm, 0.15), -0.5), 0.65, 1.55);
  const wB = clamp(Math.pow(Math.max(R.sunCol[2] / lm, 0.15), -0.5), 0.65, 1.55);
  R.wb[0] = lerp(0.96, wR, sunVis);
  R.wb[1] = lerp(0.99, wG, sunVis);
  R.wb[2] = lerp(1.05, wB, sunVis);
  R.wb[3] = TIME.head;

  // Dawn morning mist + crisp night air
  R.fog[0] = 0.00075 + 0.00045 * Math.max(0, 1 - Math.abs(h - 6.4) / 2.2) - 0.0002 * TIME.day;
  R.fog[3] = 0.05 * sunVis;
  R.fogCol[0] = 0.002 * TIME.night; R.fogCol[1] = 0.003 * TIME.night; R.fogCol[2] = 0.006 * TIME.night; R.fogCol[3] = lerp(0.55, 1.0, TIME.day);

  if (Math.abs(sy - TIME._atmY) > 0.0015 || force) { TIME._atmY = sy; R.atmDirty = true; }
  skySH(sx, sy, sz, R.sunCol[0], R.sunCol[1], R.sunCol[2], mx, my, mz, R.moonCol[0], R.moonCol[1], R.moonCol[2], TIME.day, TIME.night, TIME.lights);
}

async function skyInit(progress) {
  const dev = G.dev, T = R.tex, V = R.view;
  timeLoad();
  skySync(true);
  // ruído
  const nb = mkPost('noisebake', {}, ['rgba8unorm']);
  const ub = mkBuf(65 * 256, BU.U), ud = new Float32Array(65 * 64);
  for (let z = 0; z < 64; z++) { ud[z * 64] = (z + 0.5) / 64; ud[z * 64 + 1] = 0; } ud[64 * 64 + 1] = 1;
  dev.queue.writeBuffer(ub, 0, ud);
  const nbp = nb, nbg = dev.createBindGroup({ layout: nb.bgls[0], entries: [{ binding: 0, resource: { buffer: ub, size: 16 } }] });
  let enc = dev.createCommandEncoder();
  { const p = enc.beginRenderPass({ colorAttachments: [{ view: T.noise.createView({ baseMipLevel: 0, mipLevelCount: 1 }), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(nbp); p.setBindGroup(0, nbg, [64 * 256]); p.draw(3); p.end(); }
  for (let z = 0; z < 64; z++) { const p = enc.beginRenderPass({ colorAttachments: [{ view: V.noise3, depthSlice: z, loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(nbp); p.setBindGroup(0, nbg, [z * 256]); p.draw(3); p.end(); }
  dev.queue.submit([enc.finish()]);
  genMips(T.noise, 'rgba8unorm');
  // Pré-cálculo das nuvens independentes do sol em faixas
  const sb = mkPost('skybake', {}, ['rgba16float']);
  const su = mkBuf(32, BU.U, new Float32Array([R.sun[0], R.sun[1], R.sun[2], 0, 0.57, 0, 0, 0]));
  const sbg = bgOf(sb, 0, [su, V.noise3, V.noise, R.sLin]);
  const strips = 16;
  for (let i = 0; i < strips; i++) {
    enc = dev.createCommandEncoder();
    const p = enc.beginRenderPass({ colorAttachments: [{ view: V.sky, loadOp: i ? 'load' : 'clear', storeOp: 'store' }] });
    p.setPipeline(sb); p.setBindGroup(0, sbg); p.setScissorRect(i * SKY_W / strips, 0, SKY_W / strips, SKY_H); p.draw(3); p.end();
    dev.queue.submit([enc.finish()]);
    await dev.queue.onSubmittedWorkDone(); if (progress) progress(i / strips);
  }
}
async function computeSH() { skySync(true); }
