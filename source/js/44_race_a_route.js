// Race routes: a walk through the road graph, turned into one evenly sampled driving line with room to both sides.
const RT_STEP = 3, // metres between samples
  RT_MIN = 2000,
  RT_MAX = 4000,
  RT_TRIES = 260, // random walks per start
  RT_LEGS = 70,
  RT_STRAIGHT = 130, // straight road before the finish line
  RT_LONG = 700, // legs that may hold a finish anywhere
  RT_VIEW = 1.1, // what the river bridge adds to a route
  RT_AFTER = 30, // straight road past it
  RT_TAIL = 260, // road left to slow down on
  RT_TAIL_MIN = 150,
  RT_LAUNCH = 70, // straight road in front of the start
  RT_GRID = 6, // where the cars line up
  RT_REACH = 420, // how far the start may be from the challenge
  RT_SEAM = 0.12, // hairline gaps where a mouth meets the road
  RT_BENT = 0.12; // heading change that still counts as straight
const RT_CAR = 1.25, // half a car plus a hand of air
  RT_WAIT = 13, // metres in front of a junction where cars stand
  RT_KEEP = 0.2, // how far left of the middle a racer may be there
  RT_LANE = 0.3, // how far past the outer lane centre a racer may run
  RT_CORNER = 0.6; // radians, anything sharper is a real turn

// ---------- road graph ----------
// signed angle from heading a to heading b, right is positive
const headTurn = (ax, az, bx, bz) => Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
// point and heading at arc position s of a road
function linkAt(r, s) {
  const P = r.pts;
  let i = 0;
  while (i < P.length - 2 && P[i + 1][5] < s) i++;
  const a = P[i],
    b = P[i + 1],
    f = sat((s - a[5]) / Math.max(1e-6, b[5] - a[5]));
  return { x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), z: lerp(a[2], b[2], f), tx: lerp(a[3], b[3], f), tz: lerp(a[4], b[4], f) };
}
// metres a road stays straight from s towards an end
function straightFrom(r, s, end) {
  const P = r.pts,
    d = Math.sign(end - s),
    h = linkAt(r, s);
  let far = s;
  for (let i = d > 0 ? 0 : P.length - 1; i >= 0 && i < P.length; i += d) {
    if ((P[i][5] - s) * d <= 0) continue;
    if (Math.abs(headTurn(h.tx, h.tz, P[i][3], P[i][4])) > RT_BENT) break;
    far = P[i][5];
    if ((far - end) * d >= 0) return Math.abs(end - s);
  }
  return Math.abs(far - s);
}
// a leg is a link, or the rest of one, driven one way: s0 to s1, s1 is smaller when it runs backwards
const legMake = (link, dir, s0, s1) => ({ link, ri: link.ri, dir, s0, s1, L: Math.abs(s1 - s0) });
const legFull = (k, dir) => (dir > 0 ? legMake(k, 1, k.s0, k.s1) : legMake(k, -1, k.s1, k.s0));
const legEndNode = g => (g.dir > 0 ? g.link.j1 : g.link.j0);
// point of a leg in driving direction, on the right carriageway where there is a median
function legSpot(g, s) {
  const r = ROADS.list[g.ri],
    p = linkAt(r, s),
    d = (r.mid || 0) * g.dir;
  p.x -= p.tz * d;
  p.z += p.tx * d;
  return p;
}
function legEdge(g, atEnd) {
  const p = legSpot(g, atEnd ? g.s1 : g.s0);
  p.tx *= g.dir;
  p.tz *= g.dir;
  return p;
}
function legDistrict(g) {
  const p = linkAt(ROADS.list[g.ri], (g.s0 + g.s1) / 2);
  return districtAt(p.x, p.z) || { name: 'Open road', kind: 'country' };
}
// links by junction, with everything a walk asks for worked out once
const NET = { from: null, arms: [] };
function netBuild() {
  if (NET.from === ROADS.links) return;
  NET.from = ROADS.links;
  NET.arms = ROADS.junctions.map(() => []);
  for (const k of ROADS.links)
    for (const dir of [1, -1]) {
      const g = legFull(k, dir),
        r = ROADS.list[k.ri];
      g.start = legEdge(g, false);
      g.end = legEdge(g, true);
      g.head = straightFrom(r, g.s0, g.s1);
      g.tail = straightFrom(r, g.s1, g.s0);
      g.place = legDistrict(g);
      NET.arms[dir > 0 ? k.j0 : k.j1].push(g);
    }
}
const nodeDead = j => NET.arms[j].length < 2;

// ---------- walk ----------
// picks a way out of a junction. straight on is fine, hairpins are rare, new districts pull
function walkPick(g, j, seen, rnd) {
  const out = [];
  let sum = 0;
  for (const q of NET.arms[j]) {
    if (q.link === g.link) continue;
    const turn = headTurn(g.end.tx, g.end.tz, q.start.tx, q.start.tz),
      sharp = Math.abs(turn);
    let w = sharp > 2.3 ? 0.05 : sharp > RT_CORNER ? 1 : 1.5;
    if (!seen.has(q.place.name)) w *= 2.2;
    if (nodeDead(legEndNode(q))) w *= 0.25;
    out.push({ q, turn, w, gap: Math.hypot(q.start.x - g.end.x, q.start.z - g.end.z) });
    sum += w;
  }
  let u = rnd() * sum;
  return out.find(o => (u -= o.w) <= 0) || out[out.length - 1];
}
// first spot of a long leg that is straight enough for a finish line, 0 = none
function legGoal(g, from, to) {
  const r = ROADS.list[g.ri];
  for (let s = Math.max(from, RT_STRAIGHT); s <= Math.min(to, g.L - RT_AFTER); s += 15) {
    const at = g.s0 + g.dir * s;
    if (straightFrom(r, at, g.s0) >= RT_STRAIGHT && straightFrom(r, at, g.s1) >= RT_AFTER) return s;
  }
  return 0;
}
// does a walk cross the river before the finish
function walkBridge(w) {
  const { pts, i0, i1, main, it } = ROADS.hwy,
    at = i => pts[i][5] - pts[it + HW.gap][5];
  return w.legs.some((g, k) => {
    if (g.ri !== main[1] || k > w.goal.leg) return false;
    const end = k === w.goal.leg ? g.s0 + g.dir * w.goal.s : g.s1;
    return g.dir > 0 ? g.s0 < at(i0) && end > at(i1) : g.s0 > at(i1) && end < at(i0);
  });
}
// one random walk from the first leg. null when it runs into a dead end or into itself
function routeWalk(first, want, rnd) {
  const legs = [first],
    used = new Set(),
    seen = new Set([first.place.name]),
    kinds = {};
  let len = first.L,
    run = first.tail,
    turns = 0,
    tight = 0,
    finish = -1,
    goal = null;
  for (let k = 0; k < RT_LEGS; k++) {
    const g = legs[legs.length - 1],
      j = legEndNode(g),
      past = finish < 0 ? 0 : len - finish;
    if (past >= RT_TAIL) break;
    if (nodeDead(j) || used.has(j)) {
      if (past >= RT_TAIL_MIN) break;
      return null;
    }
    used.add(j);
    const o = walkPick(g, j, seen, rnd);
    if (!o) return null;
    const q = o.q,
      into = len + o.gap;
    if (Math.abs(o.turn) > RT_CORNER) turns++;
    if (Math.abs(o.turn) > 2.3) tight++;
    run = Math.abs(o.turn) < RT_BENT ? run + o.gap : 0;
    legs.push(q);
    if (finish < 0) {
      seen.add(q.place.name);
      kinds[q.place.kind] = (kinds[q.place.kind] || 0) + q.L;
      const lo = Math.max(12, RT_STRAIGHT - run, want - into),
        hi = Math.min(q.L - 12, q.head - RT_AFTER);
      if (lo <= hi && into + lo >= RT_MIN) {
        finish = into + lo;
        goal = { leg: legs.length - 1, s: lo };
      } else if (q.L > RT_LONG) {
        const s = legGoal(q, Math.max(12, want - into, RT_MIN - into), RT_MAX - 60 - into);
        if (s > 0) {
          finish = into + s;
          goal = { leg: legs.length - 1, s };
        }
      }
      if ((finish < 0 ? into : finish) > RT_MAX - 60) return null;
    }
    run = q.head >= q.L ? run + q.L : q.tail;
    len = into + q.L;
  }
  if (finish < 0 || len - finish < RT_TAIL_MIN) return null;
  return { legs, goal, finish, turns, tight, seen, kinds, score: 0 };
}
// more districts, a fair share of each kind of place and a handful of corners
function routeScore(w, rnd) {
  const all = Object.values(w.kinds).reduce((a, b) => a + b, 0) || 1,
    mix = Object.values(w.kinds).reduce((s, v) => s - (v / all) * Math.log(v / all), 0);
  return Math.min(5, w.seen.size) * 0.7 + mix * 2.2 - Math.abs(w.turns - 8) * 0.12 - w.tight * 1.5 + (walkBridge(w) ? RT_VIEW : 0) + rnd() * 0.6;
}
// straight stretches to start from, the closest first and the current heading preferred
function startLegs(x, z, yaw, reach) {
  const hx = Math.cos(yaw),
    hz = Math.sin(yaw),
    out = [];
  for (const k of ROADS.links) {
    const r = ROADS.list[k.ri];
    for (const dir of [1, -1]) {
      const from = dir > 0 ? k.s0 : k.s1,
        to = dir > 0 ? k.s1 : k.s0;
      let best = null;
      for (let d = 12; d + RT_LAUNCH + 6 < k.s1 - k.s0; d += 10) {
        const s = from + dir * d,
          p = linkAt(r, s),
          cost = Math.hypot(p.x - x, p.z - z) + ((p.tx * hx + p.tz * hz) * dir < 0 ? 70 : 0);
        if (cost < reach && (!best || cost < best.cost) && straightFrom(r, s, to) >= RT_LAUNCH) best = { cost, leg: legMake(k, dir, s, to) };
      }
      if (best) out.push(best);
    }
  }
  return out.sort((a, b) => a.cost - b.cost).map(o => o.leg);
}
// best route near a point, or null when the roads around do not allow one
function routeFind(x, z, yaw, seed) {
  const rnd = mkRng(seed);
  netBuild();
  for (const reach of [RT_REACH, 1e9]) {
    const legs = startLegs(x, z, yaw, reach);
    for (const first of legs.slice(0, 14)) {
      first.end = legEdge(first, true);
      first.tail = straightFrom(ROADS.list[first.ri], first.s1, first.s0);
      first.place = legDistrict(first);
      const found = [];
      for (let t = 0; t < RT_TRIES; t++) {
        const w = routeWalk(first, lerp(RT_MIN + 150, RT_MAX - 500, rnd()), rnd);
        if (!w) continue;
        w.score = routeScore(w, rnd);
        found.push(w);
      }
      found.sort((a, b) => b.score - a.score);
      for (const w of found.slice(0, 4)) {
        const R = routeBuild(w);
        if (R) return R;
      }
    }
  }
  return null;
}

// ---------- geometry ----------
// points of a leg in driving order
function legPoints(g) {
  const lo = Math.min(g.s0, g.s1),
    hi = Math.max(g.s0, g.s1),
    P = ROADS.list[g.ri].pts,
    out = [];
  const at = s => {
    const p = legSpot(g, s);
    return [p.x, p.y, p.z];
  };
  out.push(at(lo));
  for (const p of P) if (p[5] > lo + 0.5 && p[5] < hi - 0.5) out.push(at(p[5]));
  out.push(at(hi));
  return g.dir > 0 ? out : out.reverse();
}
// arc across a junction from the end of one leg to the start of the next
function padPoints(a, b) {
  const e = legEdge(a, true),
    f = legEdge(b, false),
    c = Math.hypot(f.x - e.x, f.z - e.z),
    th = Math.max(0.01, Math.min(2.6, Math.abs(headTurn(e.tx, e.tz, f.tx, f.tz)))),
    h = (c * (4 / 3) * Math.tan(th / 4)) / (2 * Math.sin(th / 2)),
    n = Math.max(3, Math.ceil(c / 2)),
    out = [];
  for (let i = 1; i < n; i++) {
    const t = i / n,
      u = 1 - t,
      k0 = u * u * u,
      k1 = 3 * u * u * t,
      k2 = 3 * u * t * t,
      k3 = t * t * t;
    out.push([
      k0 * e.x + k1 * (e.x + e.tx * h) + k2 * (f.x - f.tx * h) + k3 * f.x,
      lerp(e.y, f.y, t),
      k0 * e.z + k1 * (e.z + e.tz * h) + k2 * (f.z - f.tz * h) + k3 * f.z,
    ]);
  }
  return out;
}
// free reach to the sides of the line: the outer lane, on a highway the shoulders too
const roadReach = r => (r.mid ? r.hw - r.mid - RT_CAR : r.lanes[r.lanes.length - 1] + RT_LANE);
function surfaceIsRoad(x, z) {
  if (inCityBox(x, z, 0)) return cityMaskAt(x, z) === MK_ROAD;
  if (!roadSampleQ(x, z, _rq) || _rq[0] > _rq[2] + RT_SEAM) return false;
  return !(_rq[4] & HW_MEDIAN) || _rq[0] > HW.wall;
}
// free metres to one side of a sample, side +1 is right
function sideRoom(R, i, side, cap) {
  const nx = -R.TZ[i] * side,
    nz = R.TX[i] * side;
  let d = 0;
  while (d < cap + RT_CAR && surfaceIsRoad(R.X[i] + nx * (d + 0.2), R.Z[i] + nz * (d + 0.2))) d += 0.2;
  return Math.min(cap, d - RT_CAR);
}
// parked cars and posts at the edge narrow the way
const _room = { R: null, i: 0 };
function solidRoom(k) {
  const { R, i } = _room,
    S = SOLID;
  if (S.kind[k] === SOLID_SOFT) return;
  const dx = S.x[k] - R.X[i],
    dz = S.z[k] - R.Z[i];
  if (Math.abs(dx * R.TX[i] + dz * R.TZ[i]) > 4) return;
  const d = -dx * R.TZ[i] + dz * R.TX[i],
    free = Math.abs(d) - RT_CAR - (S.kind[k] === SOLID_PARKED ? 1 : S.r[k]);
  if (d > 0) R.R[i] = Math.min(R.R[i], free);
  else R.Lf[i] = Math.min(R.Lf[i], free);
}
// samples, headings, side room, racing line. null when the way is not drivable all along
function routeBuild(w) {
  const raw = [],
    marks = [], // junctions on the way: distance, half length of the pad, junction, road into it, turn if it is a real one
    cum = [0],
    legAt = [],
    legStart = [];
  const add = (p, leg) => {
    const q = raw[raw.length - 1],
      d = q ? Math.hypot(p[0] - q[0], p[2] - q[2]) : 0;
    if (q && d < 0.05) return;
    if (q) cum.push(cum[cum.length - 1] + d);
    raw.push(p);
    legAt.push(leg);
  };
  w.legs.forEach((g, k) => {
    if (k) {
      const s = cum[cum.length - 1],
        pad = padPoints(w.legs[k - 1], g);
      for (const p of pad) add(p, k - 0.5);
      marks.push({ s: (s + cum[cum.length - 1]) / 2, half: (cum[cum.length - 1] - s) / 2, j: legEndNode(w.legs[k - 1]), ri: w.legs[k - 1].ri });
    }
    legPoints(g).forEach((p, q) => {
      add(p, k);
      if (!q) legStart.push(cum[cum.length - 1]);
    });
  });
  const len = cum[cum.length - 1],
    n = Math.floor(len / RT_STEP) + 1,
    f32 = () => new Float32Array(n);
  const R = {
    n,
    len: (n - 1) * RT_STEP,
    finish: legStart[w.goal.leg] + w.goal.s,
    X: f32(),
    Y: f32(),
    Z: f32(),
    TX: f32(),
    TZ: f32(),
    Lf: f32(),
    R: f32(),
    O: f32(),
    K: f32(),
  };
  R.marks = marks;
  R.legs = w.legs;
  R.places = [...w.seen];
  R.leg = f32();
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = i * RT_STEP;
    while (k < cum.length - 2 && cum[k + 1] < s) k++;
    const f = sat((s - cum[k]) / (cum[k + 1] - cum[k])),
      a = raw[k],
      b = raw[k + 1];
    R.X[i] = lerp(a[0], b[0], f);
    R.Y[i] = lerp(a[1], b[1], f);
    R.Z[i] = lerp(a[2], b[2], f);
    R.leg[i] = legAt[k] === legAt[k + 1] ? legAt[k] : (legAt[k] + legAt[k + 1]) / 2;
  }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(n - 1, i + 1),
      x = R.X[b] - R.X[a],
      z = R.Z[b] - R.Z[a],
      l = Math.hypot(x, z) || 1;
    R.TX[i] = x / l;
    R.TZ[i] = z / l;
  }
  if (!routeRooms(R)) return null;
  routeLine(R);
  return R;
}

function routeRooms(R) {
  const { n } = R,
    cap = R.legs.map(g => roadReach(ROADS.list[g.ri]));
  for (let i = 0; i < n; i++) {
    if (!surfaceIsRoad(R.X[i], R.Z[i])) return false;
    const c = Math.min(cap[Math.floor(R.leg[i])], cap[Math.ceil(R.leg[i])]);
    R.Lf[i] = sideRoom(R, i, -1, c);
    R.R[i] = sideRoom(R, i, 1, c);
    _room.R = R;
    _room.i = i;
    solidsNear(R.X[i], R.Z[i], solidRoom);
    if (R.Lf[i] + R.R[i] < 0) return false;
  }
  for (const m of R.marks) {
    const a = routeIdx(R, m.s - m.half),
      b = routeIdx(R, m.s + m.half + RT_STEP),
      turn = headTurn(R.TX[a], R.TZ[a], R.TX[b], R.TZ[b]);
    m.turn = Math.abs(turn) > RT_CORNER ? turn : 0;
    roomKeepRight(R, m);
  }
  for (const A of [R.Lf, R.R]) roomEase(A, n);
  return true;
}
// cars wait at the line on the other side of a two-lane road, so the way past them stays on the right
function roomKeepRight(R, m) {
  const edge = Math.ceil((m.half + RT_WAIT) / RT_STEP),
    at = Math.round(m.s / RT_STEP);
  for (let i = Math.max(0, at - edge); i <= Math.min(R.n - 1, at + edge); i++) {
    const r = ROADS.list[R.legs[Math.round(R.leg[i])].ri];
    if (r.lanes.length < 2 && Math.abs(i - at) * RT_STEP > m.half - 3) R.Lf[i] = Math.min(R.Lf[i], RT_KEEP);
  }
}
// narrow spots reach a little further and open up gradually
function roomEase(A, n) {
  const m = A.map((_, i) => Math.min(A[Math.max(0, i - 2)], A[Math.max(0, i - 1)], A[i], A[Math.min(n - 1, i + 1)], A[Math.min(n - 1, i + 2)]));
  for (let i = 1; i < n; i++) m[i] = Math.min(m[i], m[i - 1] + 0.6);
  for (let i = n - 2; i >= 0; i--) m[i] = Math.min(m[i], m[i + 1] + 0.6);
  A.set(m);
}
// racing line: side offsets that bend the least inside the free width, coarse to fine
function routeLine(R) {
  const { n, O } = R;
  for (const [k, iters] of [
    [6, 900],
    [3, 700],
    [1, 220],
  ]) {
    const m = Math.floor((n - 1) / k) + 1,
      o = new Float64Array(m),
      x = new Float64Array(m),
      z = new Float64Array(m),
      dx = new Float64Array(m),
      dz = new Float64Array(m);
    for (let j = 0; j < m; j++) o[j] = O[j * k];
    for (let it = 0; it < iters; it++) {
      for (let j = 0; j < m; j++) {
        x[j] = R.X[j * k] - R.TZ[j * k] * o[j];
        z[j] = R.Z[j * k] + R.TX[j * k] * o[j];
      }
      for (let j = 1; j < m - 1; j++) {
        dx[j] = x[j - 1] - 2 * x[j] + x[j + 1];
        dz[j] = z[j - 1] - 2 * z[j] + z[j + 1];
      }
      for (let j = 1; j < m - 1; j++) {
        const i = j * k,
          gx = dx[j - 1] - 2 * dx[j] + dx[j + 1],
          gz = dz[j - 1] - 2 * dz[j] + dz[j + 1];
        o[j] = clamp(o[j] - 0.055 * (gz * R.TX[i] - gx * R.TZ[i]), -R.Lf[i], R.R[i]);
      }
    }
    for (let i = 0; i < n; i++) {
      const j = Math.min(m - 2, Math.floor(i / k)),
        f = sat(i / k - j);
      O[i] = clamp(lerp(o[j], o[j + 1], f), -R.Lf[i], R.R[i]);
    }
  }
  routeBend(R);
}
// signed curvature of the racing line, right is positive
function routeBend(R) {
  const { n, K } = R,
    px = i => R.X[i] - R.TZ[i] * R.O[i],
    pz = i => R.Z[i] + R.TX[i] * R.O[i],
    raw = new Float32Array(n);
  for (let i = 1; i < n - 1; i++) {
    const ax = px(i) - px(i - 1),
      az = pz(i) - pz(i - 1),
      bx = px(i + 1) - px(i),
      bz = pz(i + 1) - pz(i);
    raw[i] = headTurn(ax, az, bx, bz) / ((Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2);
  }
  for (let i = 1; i < n - 1; i++) K[i] = (raw[i - 1] + raw[i] * 2 + raw[i + 1]) / 4;
}

// ---------- lookup ----------
const routeIdx = (R, s) => clamp(Math.floor(s / RT_STEP), 0, R.n - 2);
// value of a sampled channel at distance s
function routeVal(R, A, s) {
  const i = routeIdx(R, s),
    f = sat(s / RT_STEP - i);
  return A[i] + (A[i + 1] - A[i]) * f;
}
// distance along the route and side offset of a point, searched around a known distance. out = [s, side offset]
function routeSpot(R, near, back, ahead, x, z, out) {
  const i0 = routeIdx(R, near - back),
    i1 = routeIdx(R, near + ahead);
  let best = 1e18;
  for (let i = i0; i <= i1; i++) {
    const ax = R.X[i],
      az = R.Z[i],
      ex = R.X[i + 1] - ax,
      ez = R.Z[i + 1] - az,
      l2 = ex * ex + ez * ez,
      f = sat(((x - ax) * ex + (z - az) * ez) / l2),
      dx = x - ax - ex * f,
      dz = z - az - ez * f,
      d2 = dx * dx + dz * dz;
    if (d2 < best) {
      best = d2;
      out[0] = (i + f) * RT_STEP;
      out[1] = -dx * R.TZ[i] + dz * R.TX[i];
    }
  }
  return Math.sqrt(best);
}
