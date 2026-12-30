// river: a lake south of the city that drains east to the horizon. centre line is z over x, so lookups stay cheap
const RIVER = { y: -14, bed: 5.5, x0: 940, x1: 8600 };
// [x, z, half width of the water], the first row is the round head of the lake
const RIVER_LINE = [
  [1335, -112, 98],
  [1480, -100, 80],
  [1660, -62, 62],
  [1850, -8, 58],
  [2050, 60, 66],
  [2300, 95, 80],
  [2600, 20, 84],
  [3000, -150, 90],
  [3500, -60, 95],
  [4200, 260, 110],
  [5200, 120, 130],
  [6600, -200, 160],
  [8600, 0, 200],
];
// slope of the centre line at every row, level at the head so the lake closes round
const RIVER_TAN = RIVER_LINE.map((p, i, L) => (i && i < L.length - 1 ? (L[i + 1][1] - L[i - 1][1]) / (L[i + 1][0] - L[i - 1][0]) : 0));
// centre line at x: out = [z, slope, half width]
const _rv = new Float64Array(3);
function riverLineQ(x, out) {
  const L = RIVER_LINE;
  let i = 0;
  while (i < L.length - 2 && L[i + 1][0] < x) i++;
  const a = L[i],
    b = L[i + 1],
    d = b[0] - a[0],
    t = clamp((x - a[0]) / d, 0, 1),
    u = t * t * (3 - 2 * t),
    m0 = RIVER_TAN[i] * d,
    m1 = RIVER_TAN[i + 1] * d;
  out[0] = a[1] + (b[1] - a[1]) * u + m0 * t * (1 - t) * (1 - t) - m1 * t * t * (1 - t);
  out[1] = ((b[1] - a[1]) * 6 * t * (1 - t) + m0 * (1 - t) * (1 - 3 * t) + m1 * t * (3 * t - 2)) / d;
  out[2] = a[2] + (b[2] - a[2]) * u;
}
// wavy upstream arm joining the river channel at (1660, -62)
const ARM_KNOTS = [
  [1128, 622, 54],
  [1088, 468, 50],
  [1146, 290, 48],
  [1258, 152, 46],
  [1342, 48, 54],
  [1395, -58, 64],
  [1480, -100, 74],
  [1660, -62, 62],
  [1850, -8, 58],
];
const _catmull = (a, b, c, d, t, k) => {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * b[k] + (-a[k] + c[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t3);
};
const RIVER_ARM = (() => {
  const raw = [], out = [];
  for (let s = 0; s < ARM_KNOTS.length - 2; s++) {
    const a = ARM_KNOTS[Math.max(0, s - 1)], b = ARM_KNOTS[s], c = ARM_KNOTS[s + 1], d = ARM_KNOTS[Math.min(ARM_KNOTS.length - 1, s + 2)];
    for (let i = 0; i < 8; i++) raw.push([0, 1, 2].map(k => _catmull(a, b, c, d, i / 8, k)));
  }
  raw.push(ARM_KNOTS[7].slice());
  for (let i = 0; i < raw.length; i++) {
    const a = raw[Math.max(0, i - 1)], b = raw[Math.min(raw.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
    out.push([raw[i][0], raw[i][1], dx / L, dz / L, raw[i][2]]);
  }
  return out;
})();
const _RV_SEG = (() => {
  riverLineQ(1720, _rv);
  const pts = RIVER_ARM.map(p => [p[0], p[1], p[4]]).concat([[1720, _rv[0], _rv[2]]]);
  const n = pts.length - 1, x0 = new Float64Array(n), z0 = new Float64Array(n), dx = new Float64Array(n), dz = new Float64Array(n), il2 = new Float64Array(n), w0 = new Float64Array(n), dw = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const a = pts[k], b = pts[k + 1];
    x0[k] = a[0]; z0[k] = a[1]; dx[k] = b[0] - a[0]; dz[k] = b[1] - a[1];
    const l2 = dx[k] * dx[k] + dz[k] * dz[k];
    il2[k] = l2 > 0 ? 1 / l2 : 0; w0[k] = a[2]; dw[k] = b[2] - a[2];
  }
  // 48 m spatial lookup grid so worldMapBuild stays O(1) per texel
  const gx0 = 860, gz0 = -320, cell = 48, gw = 20, gh = 25, buckets = new Array(gw * gh);
  const halfDiag = cell * 0.72, reach = 280;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const cx = gx0 + (i + 0.5) * cell, cz = gz0 + (j + 0.5) * cell, ds = new Float64Array(n);
    let dmin = 1e9;
    for (let k = 0; k < n; k++) {
      const t = clamp(((cx - x0[k]) * dx[k] + (cz - z0[k]) * dz[k]) * il2[k], 0, 1);
      ds[k] = Math.hypot(cx - (x0[k] + dx[k] * t), cz - (z0[k] + dz[k] * t)) - (w0[k] + dw[k] * t);
      if (ds[k] < dmin) dmin = ds[k];
    }
    if (dmin - halfDiag > reach) { buckets[j * gw + i] = null; continue; }
    const idx = [];
    for (let k = 0; k < n; k++) if (ds[k] <= dmin + 2 * halfDiag + 32) idx.push(k);
    buckets[j * gw + i] = new Uint8Array(idx);
  }
  return { x0, z0, dx, dz, il2, w0, dw, gx0, gz0, cell, gw, gh, gx1: gx0 + gw * cell, gz1: gz0 + gh * cell, buckets };
})();
function riverArmEdge(x, z) {
  const S = _RV_SEG;
  if (x < S.gx0 || x >= S.gx1 || z < S.gz0 || z >= S.gz1) return 1e9;
  const list = S.buckets[(((z - S.gz0) / S.cell) | 0) * S.gw + (((x - S.gx0) / S.cell) | 0)];
  if (!list) return 1e9;
  let best = 1e9;
  for (let m = 0; m < list.length; m++) {
    const k = list[m], t = clamp(((x - S.x0[k]) * S.dx[k] + (z - S.z0[k]) * S.dz[k]) * S.il2[k], 0, 1);
    const d = Math.hypot(x - (S.x0[k] + S.dx[k] * t), z - (S.z0[k] + S.dz[k] * t)) - (S.w0[k] + S.dw[k] * t);
    if (d < best) best = d;
  }
  return best;
}

// metres past the waterline, negative on the water, 1e9 far away
function riverEdge(x, z) {
  if (x < RIVER.x0) return 1e9;
  let d = 1e9;
  if (x < 1760) d = riverArmEdge(x, z);
  if (x >= 1660) {
    riverLineQ(x, _rv);
    const dz = Math.abs(z - _rv[0]) / Math.hypot(1, _rv[1]) - _rv[2];
    if (dz < d) d = dz;
  }
  return d > 1500 ? d : d + (vnoise(x * 0.021, z * 0.021) - 0.5) * 16;
}
const inRiver = (x, z, e) => riverEdge(x, z) < e;
// ground with the valley cut in: bed, a flat shore, then slopes that melt into the hills
const RIVER_MELT = 9;
function riverCut(h, x, z) {
  const t = riverEdge(x, z);
  if (t > 1500) return h;
  const gorge = 0.22 * clamp((1600 - x) / 300, 0, 1),
    steep = 0.38 + gorge + 0.34 * vnoise(x * 0.009 + 4.2, z * 0.009),
    bank = RIVER.y + (t < 0 ? -Math.min(RIVER.bed, -t * 0.28) : 0.1 * t + steep * Math.max(0, t - 5)),
    k = clamp(0.5 + (bank - h) / (2 * RIVER_MELT), 0, 1);
  return bank + (h - bank) * k - RIVER_MELT * k * (1 - k);
}
