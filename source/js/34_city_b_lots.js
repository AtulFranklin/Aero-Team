// cuts every block into building lots. a lot is a box with its street side on the kerb: { x, z, nx, nz, w, d, floors, faces, ... }
// x, z = left end of the front as seen from the street, n = outward normal, faces = [front, right, back, left]
const F_SHOP = 3,
  F_HOME = 2,
  F_BACK = 1,
  F_PARTY = 0;
// street wall by district: floors [low, high], share of shops, depth, house widths [min, extra], looks = rows of HOUSE_STYLES
const DISTRICT_LOOK = {
  'Old Town': { avenue: [3, 4], street: [2, 4], shops: [0.9, 0.55], depth: 12, width: [6.5, 6], looks: [0, 0, 3, 6, 6, 9, 9] },
  Westgate: { avenue: [3, 6], street: [2, 4], shops: [0.85, 0.3], depth: 16, width: [9, 9], looks: [0, 0, 1, 6, 2, 7] },
  Northside: { avenue: [4, 8], street: [3, 6], shops: [0.7, 0.4], depth: 18, width: [14, 14], looks: [1, 2, 3, 5, 7, 8] },
  Downtown: { avenue: [6, 10], street: [5, 8], shops: [0.95, 0.8], depth: 18, width: [13, 14], looks: [2, 2, 4, 5, 8] },
  'Grand Avenue': { avenue: [3, 5], street: [2, 4], shops: [1, 0.9], depth: 18, width: [15, 16], looks: [2, 2, 3, 4, 8, 8] },
  'Meridian Park': { avenue: [5, 7], street: [4, 6], shops: [0.8, 0.6], depth: 17, width: [12, 8], looks: [2, 3, 3, 7] },
  'Foundry Quarter': { avenue: [2, 3], street: [1, 3], shops: [0.5, 0.2], depth: 17, width: [16, 14], looks: [4, 4, 1, 5] },
  'Eastgate Heights': { avenue: [4, 6], street: [3, 5], shops: [0.5, 0.2], depth: 15, width: [14, 12], looks: [7, 5, 3, 1] },
};
// towers around the civic square: [x, z inside the block, plan, heights of the podium corners, 0 = none]
const TOWERS = [
  [745, -1050, 'quarters', [96, 64, 142, 88]],
  [1005, -1050, 'quarters', [74, 118, 92, 168]],
  [1135, -1050, 'court', [0, 0, 84, 0]],
  [745, -920, 'quarters', [58, 156, 0, 104]],
  [1135, -920, 'full', [212]],
  [745, -795, 'court', [0, 92, 0, 0]],
  [875, -795, 'quarters', [184, 72, 98, 60]],
  [1005, -795, 'full', [174]],
  [1135, -795, 'quarters', [66, 0, 124, 78]],
  [745, -665, 'full', [128]],
  [875, -665, 'court', [0, 0, 0, 76]],
  [1005, -665, 'quarters', [70, 110, 0, 58]],
  [1135, -665, 'court', [68, 0, 0, 0]],
  [1005, -1200, 'court', [0, 74, 0, 0]],
  [745, -1200, 'court', [0, 0, 0, 62]],
];

function cityLots() {
  const C = ROADS.city,
    lots = [],
    rnd = mkRng(90210),
    all = [F_SHOP, F_SHOP, F_SHOP, F_SHOP];
  // row of attached houses from corner to corner, ends = [left end is a street corner, right end is one]
  const row = (x, z, nx, nz, len, ends, q) => {
    const rx = nz,
      rz = -nx;
    let u = 0,
      prev = -1;
    while (u < len - 0.5) {
      const left = len - u,
        [w0, w1] = q.width;
      let w = w0 + rnd() * w1;
      if (left < w0 * 3) w = left < w0 * 1.9 ? left : left / 2;
      let fl = Math.round(lerp(q.lo, q.hi, rnd()));
      if (fl === prev) fl += rnd() < 0.5 && fl > q.lo ? -1 : 1;
      prev = fl;
      const last = u + w > len - 0.5,
        L = u === 0 && ends[0],
        R = last && ends[1],
        main = q.shops > rnd() || L || R ? F_SHOP : F_HOME;
      lots.push({
        x: x + rx * u,
        z: z + rz * u,
        nx,
        nz,
        w,
        d: q.depth + (u < 20 || u + w > len - 20 ? 0 : Math.round(rnd() * 3)),
        floors: fl,
        faces: [main, R ? F_SHOP : F_PARTY, q.rear || F_BACK, L ? F_SHOP : F_PARTY],
        seed: rnd(),
        tall: 0,
        looks: q.looks,
      });
      u += w;
    }
  };
  // street wall along the sides of a box: sides = [north, east, south, west], each a row spec or null
  const ring = (b, sides) => {
    const [x0, z0, x1, z1] = b,
      [N, E, S, W] = sides,
      nOff = N ? N.depth : 0,
      sOff = S ? S.depth : 0;
    if (N) row(x1, z0, 0, -1, x1 - x0, [true, true], N);
    if (S) row(x0, z1, 0, 1, x1 - x0, [true, true], S);
    if (E) row(x1, z1 - sOff, 1, 0, z1 - z0 - nOff - sOff, [!S, !N], E);
    if (W) row(x0, z0 + nOff, -1, 0, z1 - z0 - nOff - sOff, [!N, !S], W);
  };
  // free-standing building in a box, front to the south or north
  const block = (x0, z0, x1, z1, south, own) =>
    lots.push({
      x: south ? x0 : x1,
      z: south ? z1 : z0,
      nx: 0,
      nz: south ? 1 : -1,
      w: x1 - x0,
      d: z1 - z0,
      floors: 3,
      faces: all,
      seed: rnd(),
      tall: 0,
      ...own,
    });
  const towers = (B, plan, tall, looks, sides) => {
    const [x0, z0, x1, z1] = B,
      gap = 5,
      cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    if (plan === 'full') block(x0, z0, x1, z1, true, { floors: 4, tall: tall[0], looks });
    else if (plan === 'quarters')
      tall.forEach((h, k) => {
        const e = k & 1,
          s = k > 1,
          own = { floors: h ? 3 + Math.floor(rnd() * 3) : 6 + Math.floor(rnd() * 4), tall: h, looks };
        block(e ? cx + gap / 2 : x0, s ? cz + gap / 2 : z0, e ? x1 : cx - gap / 2, s ? z1 : cz - gap / 2, s, own);
      });
    else {
      // street wall with one tower in the courtyard
      ring(B, sides);
      const k = tall.findIndex(Boolean),
        w = Math.min(30, x1 - x0 - 52),
        d = Math.min(28, z1 - z0 - 52),
        x = k & 1 ? x1 - 22 - w : x0 + 22,
        z = k < 2 ? z0 + 22 : z1 - 22 - d;
      block(x, z, x + w, z + d, k > 1, { floors: 2, faces: [F_BACK, F_BACK, F_BACK, F_BACK], tall: tall[k], looks });
    }
  };
  C.uses.forEach(({ use, district, sw, sides: types }, n) => {
    const b = C.blocks[n],
      B = [b[0] + sw[3], b[1] + sw[0], b[2] - sw[1], b[3] - sw[2]],
      look = DISTRICT_LOOK[district],
      sides = types.map(t => streetWall(look, t.kind === RK.AVENUE)), // avenues get the taller, busier side
      [N, E, S, W] = sides,
      tower = TOWERS.find(q => q[0] > b[0] && q[0] < b[2] && q[1] > b[1] && q[1] < b[3]),
      special = LOT_PLANS[use];
    if (special) special({ b, B, sides, row, ring, block, lots, rnd });
    else if (tower) towers(B, tower[2], tower[3], look.looks, sides);
    else ring(B, Math.min(B[2] - B[0] - E.depth - W.depth, B[3] - B[1] - N.depth - S.depth) < 4 ? slimSides(B, sides) : sides);
  });
  cityRimLots(row);
  return lots;
}
const streetWall = (q, avenue) => ({
  lo: q[avenue ? 'avenue' : 'street'][0],
  hi: q[avenue ? 'avenue' : 'street'][1],
  shops: q.shops[avenue ? 0 : 1],
  depth: q.depth,
  width: q.width,
  looks: q.looks,
});
// narrow block: two rows back to back along the long sides
function slimSides(B, [N, E, S, W]) {
  const wide = B[2] - B[0] > B[3] - B[1],
    half = Math.min(B[2] - B[0], B[3] - B[1]) / 2 - 0.4,
    fit = q => ({ ...q, depth: Math.min(q.depth, half - 3) });
  return wide ? [fit(N), null, fit(S), null] : [null, fit(E), null, fit(W)];
}
// lots of blocks with a land use of their own. q = { b: kerb box, B: building box, sides, row, ring, block, lots, rnd }
const LOT_PLANS = {
  plaza({ B, sides: [N, E], ring }) {
    ring(B, [{ ...N, shops: 1, rear: F_SHOP }, { ...E, shops: 1, rear: F_SHOP }, null, null]);
  },
  petrol: notchLots,
  lot: notchLots,
  cinema: notchLots,
  // three department stores with passages between them
  mall({ B, block }) {
    const gap = 7,
      w = (B[2] - B[0] - 2 * gap) / 3;
    [2, 4, 3].forEach((floors, k) => block(B[0] + k * (w + gap), B[1], B[0] + k * (w + gap) + w, B[3], true, { floors, looks: [[8], [2], [3]][k] }));
  },
  // free-standing slabs on lawns, long side to the sun
  estate({ B, block, rnd }) {
    const w = B[2] - B[0],
      d = B[3] - B[1],
      along = w > 150 ? 2 : 1,
      rows = Math.max(1, Math.floor((d - 10) / 46)),
      len = Math.min(64, (w - 16 - (along - 1) * 18) / along);
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < along; k++) {
        const shift = along === 1 && r & 1 ? w - 16 - len : 0, // single slabs sit left and right in turn
          x = B[0] + 8 + k * (len + 18) + shift,
          z = B[1] + 8 + ((r + 0.5) * (d - 16)) / rows - 7;
        block(x, z, x + len, z + 14, true, {
          floors: 4 + Math.floor(rnd() * 8),
          faces: [F_HOME, F_BACK, F_HOME, F_BACK],
          looks: [[7], [5], [3], [7]][(r + k) & 3],
        });
      }
  },
  // sheds with yards between them
  works({ B, lots, rnd }) {
    const n = B[2] - B[0] > 150 ? 3 : 2,
      deep = B[3] - B[1],
      rows = deep > 150 ? 2 : 1,
      gap = 16,
      each = (B[2] - B[0] - 6 - (n - 1) * gap) / n;
    for (let k = 0; k < n; k++)
      for (let r = 0; r < rows; r++) {
        const d = (rows > 1 ? (deep - 30) / 2 : deep) - 8 - rnd() * 14,
          z = r ? B[3] - 4 : B[1] + 4 + d;
        lots.push({
          kind: 'shed',
          x: B[0] + 3 + k * (each + gap),
          z,
          nx: 0,
          nz: 1,
          w: each - rnd() * 6,
          d,
          h: 7 + rnd() * 5,
          roof: Math.floor(rnd() * 3),
          seed: rnd(),
        });
      }
  },
  arena: q => landmark(q, 'arena', 128, 160),
  civic: q => landmark(q, 'spire', 34, 34),
  market: q => landmark(q, 'clock', 10, 10),
  park() {},
  garden() {},
};
// one building of its own kind in the middle of a block
const landmark = ({ b, lots, rnd }, kind, w, d) =>
  lots.push({ kind, x: (b[0] + b[2] - w) / 2, z: (b[1] + b[3] + d) / 2, nx: 0, nz: 1, w, d, seed: rnd() });
// houses around a corner that is cut down to street level
function notchLots({ b, B, sides: [N, E, S, W], ring, row }) {
  const f = ROADS.city.floors.find(q => q.x1 === b[2] && q.z1 === b[3]),
    mz = f.z0 - 1.4,
    mx = f.x0 - 1.4;
  ring([B[0], B[1], B[2], mz], [N, null, null, null]); // north side keeps the full width
  row(B[2], mz, 1, 0, mz - B[1] - N.depth, [true, false], E);
  row(B[0], B[1] + N.depth, -1, 0, B[3] - B[1] - N.depth - S.depth, [false, false], W);
  row(B[0], B[3], 0, 1, mx - B[0], [true, true], S);
}
// one row facing the outer avenues, with gaps for trees and roads
function cityRimLots(row) {
  const B = ROADS.cityBox,
    e = 40 - ROAD_HW[RK.AVENUE] - CITY_SW,
    rnd = mkRng(411),
    sides = [
      { nx: 0, nz: 1, at: B[1] + e, a: B[0] + 44, b: B[2] - 44, k: 'N' },
      { nx: 0, nz: -1, at: B[3] - e, a: B[0] + 44, b: B[2] - 44, k: 'S' },
      { nx: 1, nz: 0, at: B[0] + e, a: B[1] + 44, b: B[3] - 44, k: 'W' },
      { nx: -1, nz: 0, at: B[2] - e, a: B[1] + 44, b: B[3] - 44, k: 'E' },
    ];
  for (const { nx, nz, at, a, b, k } of sides) {
    const doors = CITY_DOORS.filter(d => d[2] === k).map(d => (nx ? d[1] : d[0]));
    for (let u = a + rnd() * 20; u < b - 26;) {
      const len = Math.min(56 + rnd() * 62, b - u),
        door = doors.find(d => d > u - 14 && d < u + len + 14);
      if (door !== undefined && door < u + 40) {
        u = door + 15;
        continue;
      }
      const l = door === undefined ? len : door - 14 - u,
        mid = u + l / 2,
        look = DISTRICT_LOOK[districtAt(nx ? at : mid, nx ? mid : at).name],
        q = { ...streetWall(look, false), depth: Math.min(14, look.depth), hi: Math.min(4, look.street[1]), shops: look.shops[1] },
        first = nz > 0 || nx < 0 ? u : u + l; // rows run to the right as seen from the street
      row(nx ? at : first, nx ? first : at, nx, nz, l, [true, true], q);
      u += l + 14 + rnd() * 26;
    }
  }
}
// footprint corners in world space, plus the collider list
function lotBox(l, m) {
  const rx = l.nz,
    rz = -l.nx,
    e = m || 0,
    xs = [l.x, l.x + rx * l.w, l.x - l.nx * l.d, l.x + rx * l.w - l.nx * l.d],
    zs = [l.z, l.z + rz * l.w, l.z - l.nz * l.d, l.z + rz * l.w - l.nz * l.d];
  return [Math.min(...xs) - e, Math.min(...zs) - e, Math.max(...xs) + e, Math.max(...zs) + e];
}
// what cars run into: the box itself, slices for round buildings
function lotSolids(l) {
  const b = lotBox(l, 0.1);
  if (l.kind !== 'arena' && l.kind !== 'spire') return [b];
  const n = 9,
    cx = (b[0] + b[2]) / 2,
    a = (b[2] - b[0]) / 2;
  return Array.from({ length: n }, (_, i) => {
    const z = lerp(b[1], b[3], i / n),
      k = Math.sqrt(1 - Math.pow(((i + 0.5) / n) * 2 - 1, 2)) * a * 0.97;
    return [cx - k, z, cx + k, z + (b[3] - b[1]) / n + 0.4];
  });
}
