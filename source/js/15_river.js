// river: a lake south of the city that drains east to the horizon. centre line is z over x, so lookups stay cheap
const RIVER = { y: -14, bed: 5.5, x0: 1120, x1: 8600 };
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
// metres past the waterline, negative on the water, 1e9 far away
function riverEdge(x, z) {
  if (x < RIVER.x0) return 1e9;
  riverLineQ(x, _rv);
  const dx = Math.max(0, RIVER_LINE[0][0] - x),
    dz = z - _rv[0],
    d = Math.sqrt(dx * dx + (dz * dz) / (1 + _rv[1] * _rv[1])) - _rv[2];
  return d > 1500 ? d : d + (vnoise(x * 0.021, z * 0.021) - 0.5) * 16;
}
const inRiver = (x, z, e) => riverEdge(x, z) < e;
// ground with the valley cut in: bed, a flat shore, then slopes that melt into the hills
const RIVER_MELT = 9;
function riverCut(h, x, z) {
  const t = riverEdge(x, z);
  if (t > 1500) return h;
  const steep = 0.38 + 0.34 * vnoise(x * 0.009 + 4.2, z * 0.009),
    bank = RIVER.y + (t < 0 ? -Math.min(RIVER.bed, -t * 0.28) : 0.1 * t + steep * Math.max(0, t - 5)),
    k = clamp(0.5 + (bank - h) / (2 * RIVER_MELT), 0, 1);
  return bank + (h - bank) * k - RIVER_MELT * k * (1 - k);
}
