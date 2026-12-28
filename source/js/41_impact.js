// What the player car can run into besides traffic and walls, and the damage a hit leaves behind.
// a solid is a circle on the ground in an 8 m grid. SOFT ones break off, PARKED ones wake up as traffic cars
const SOLID_FIRM = 0,
  SOLID_SOFT = 1,
  SOLID_PARKED = 2,
  SOLID_REACH = 5.4;
const SOLID = { cell: 8, x0: 0, z0: 0, w: 0, h: 0, head: null, x: [], z: [], r: [], kind: [], ref: [], next: [] };
function solidAdd(x, z, r, kind, ref) {
  const S = SOLID;
  if (!S.head) {
    S.x0 = HF.x0;
    S.z0 = HF.z0;
    S.w = Math.ceil(HF.w / S.cell);
    S.h = Math.ceil(HF.h / S.cell);
    S.head = new Int32Array(S.w * S.h).fill(-1);
  }
  const c = solidCell(x, z);
  if (c < 0) return -1;
  const i = S.x.length;
  S.x.push(x);
  S.z.push(z);
  S.r.push(r);
  S.kind.push(kind);
  S.ref.push(ref || null);
  S.next.push(S.head[c]);
  S.head[c] = i;
  return i;
}
function solidCell(x, z) {
  const S = SOLID,
    gx = Math.floor((x - S.x0) / S.cell),
    gz = Math.floor((z - S.z0) / S.cell);
  return gx < 0 || gz < 0 || gx >= S.w || gz >= S.h ? -1 : gz * S.w + gx;
}
// for the few solids that come and go, r < 0 = not there
function solidMove(i, x, z, r) {
  const S = SOLID,
    from = solidCell(S.x[i], S.z[i]),
    to = solidCell(x, z);
  if (to < 0) return;
  if (S.head[from] === i) S.head[from] = S.next[i];
  else {
    let k = S.head[from];
    while (S.next[k] !== i) k = S.next[k];
    S.next[k] = S.next[i];
  }
  S.x[i] = x;
  S.z[i] = z;
  S.r[i] = r;
  S.next[i] = S.head[to];
  S.head[to] = i;
}
// trunk radius at bumper height by tree archetype, for a tree of scale 1
const TRUNK_R = [0.4, 0.23, 0.28, 0.2, 0.1];
function solidTrees(inst, n) {
  for (let i = 0; i < n; i++) {
    const o = i * 8,
      r = TRUNK_R[inst[o + 7]];
    if (r) solidAdd(inst[o], inst[o + 2], r * inst[o + 3], SOLID_FIRM);
  }
}

// ---------- damage: four corners, 0 = clean, 1 = wrecked ----------
// order: front left, front right, rear left, rear right
function damageAdd(D, lx, lz, front, rear, halfW, dv) {
  const hit = Math.pow(sat((dv - 1.5) / 17), 0.9) * 0.85;
  if (hit <= 0) return 0;
  const f = sat(0.5 + ((lx - (front - rear) / 2) / (front + rear)) * 1.7),
    r = sat(0.5 + (lz / halfW) * 0.6);
  D[0] = Math.min(1, D[0] + hit * f * (1 - r) * 1.4);
  D[1] = Math.min(1, D[1] + hit * f * r * 1.4);
  D[2] = Math.min(1, D[2] + hit * (1 - f) * (1 - r) * 1.4);
  D[3] = Math.min(1, D[3] + hit * (1 - f) * r * 1.4);
  return hit;
}
const damageTotal = D => (D[0] + D[1] + D[2] + D[3]) / 4;
// writes the corners where the body shader reads them
function damageShow(p, D) {
  p[3] = D[0];
  p[13] = D[1];
  p[14] = D[2];
  p[15] = D[3];
}
function vehicleDamage(lx, lz, dv) {
  if (damageAdd(VEH.dmg, lx, lz, VP.front, VP.rear, VP.halfW, dv) > 0.02) VEH.dmgNew = true;
}

// ---------- contacts ----------
function solidHit(i, c, s) {
  const S = SOLID,
    V = VEH,
    P = VP,
    dx = S.x[i] - V.x,
    dz = S.z[i] - V.z,
    lx = dx * c + dz * s,
    lz = -dx * s + dz * c;
  // nearest point of the car box to the middle of the solid
  const qx = clamp(lx, -P.rear, P.front),
    qz = clamp(lz, -P.halfW, P.halfW);
  let ox = lx - qx,
    oz = lz - qz,
    d = Math.sqrt(ox * ox + oz * oz),
    pen = S.r[i] - d;
  if (pen <= 0) return;
  if (S.kind[i] === SOLID_SOFT) {
    solidBreak(i);
    return;
  }
  if (d < 1e-4) {
    // already inside: leave through the closest side
    const ends = [P.front - lx, lx + P.rear, P.halfW - lz, lz + P.halfW],
      m = Math.min(...ends),
      k = ends.indexOf(m);
    ox = k === 0 ? 1 : k === 1 ? -1 : 0;
    oz = k === 2 ? 1 : k === 3 ? -1 : 0;
    d = 1;
    pen = S.r[i] + m;
  }
  const nx = -(ox * c - oz * s) / d,
    nz = -(ox * s + oz * c) / d;
  vehicleBounce(nx, nz, pen, qx, qz, 1.25);
}
// bins, benches and meters give way: some speed lost, a thud, and the thing is gone
function solidBreak(i) {
  const S = SOLID,
    V = VEH,
    q = S.ref[i],
    v = Math.hypot(V.vx, V.vy);
  if (v < 1.5) return;
  S.r[i] = -1;
  if (q && q.gone) return;
  if (q) q.gone = true;
  V.vx *= 0.94;
  V.vy *= 0.94;
  V.hits++;
  vehicleDamage(V.vx > 0 ? VP.front : -VP.rear, 0, v * 0.22);
  const vb = q && (q.set ? q.set.rs.vb : CITY.streetVB);
  if (vb) G.dev.queue.writeBuffer(vb, q.v0 * VSTRIDE, new Uint8Array((q.v1 - q.v0) * VSTRIDE));
}
// calls fn(i, arg) for every standing solid a car at x, z could touch
function solidsNear(x, z, fn, arg) {
  const S = SOLID;
  if (!S.head) return;
  const gx0 = Math.max(0, Math.floor((x - SOLID_REACH - S.x0) / S.cell)),
    gx1 = Math.min(S.w - 1, Math.floor((x + SOLID_REACH - S.x0) / S.cell)),
    gz0 = Math.max(0, Math.floor((z - SOLID_REACH - S.z0) / S.cell)),
    gz1 = Math.min(S.h - 1, Math.floor((z + SOLID_REACH - S.z0) / S.cell));
  for (let gz = gz0; gz <= gz1; gz++)
    for (let gx = gx0; gx <= gx1; gx++)
      for (let i = S.head[gz * S.w + gx]; i >= 0; i = S.next[i]) {
        const dx = S.x[i] - x,
          dz = S.z[i] - z,
          m = S.r[i] + 2.9;
        if (S.r[i] >= 0 && dx * dx + dz * dz < m * m) fn(i, arg);
      }
}
function playerMeets(i) {
  if (SOLID.kind[i] === SOLID_PARKED) parkedWake(SOLID.ref[i]);
  else solidHit(i, Math.cos(VEH.yaw), Math.sin(VEH.yaw));
}
function collideSolids() {
  solidsNear(VEH.x, VEH.z, playerMeets);
}
