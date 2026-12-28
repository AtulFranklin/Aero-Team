// Car surface kernel: every body is one smooth field (lower shell + cabin), shrink wrapped by a single grid.
// Axes: origin on the ground between the axles, +X forward, +Y up, +Z right, meters. Half car (z >= 0), mirrored later.
// C2 smooth min / max, k = blend size
function csmin(a, b, k) {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * h * k) / 6;
}
function csmax(a, b, k) {
  return -csmin(-a, -b, k);
}
const cstep = (a, b, x) => {
  const t = sat((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

// polyline with C3 rounded corners: [x, y, r], r = half length of the rounding
const cdir = l => (l.length > 1 && l[0][0] > l[l.length - 1][0] ? l.slice().reverse() : l); // specs list stations nose to tail
function cv(list) {
  const pts = cdir(list),
    n = pts.length,
    x0 = pts[0][0],
    y0 = pts[0][1];
  if (n === 1) return () => y0;
  const X = [],
    D = [],
    W = [];
  let m = (pts[1][1] - y0) / (pts[1][0] - x0);
  const m0 = m;
  for (let i = 1; i < n - 1; i++) {
    const s = (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]);
    X.push(pts[i][0]);
    D.push(s - m);
    W.push(pts[i][2] || 1e-6);
    m = s;
  }
  const k = X.length;
  return x => {
    let y = y0 + m0 * (x - x0);
    for (let i = 0; i < k; i++) {
      const d = x - X[i],
        r = W[i];
      if (d <= -r) continue;
      if (d >= r) {
        y += D[i] * d;
        continue;
      }
      const s = d / r,
        q = s * s;
      y += D[i] * r * (0.15625 + 0.5 * s + 0.9375 * q * (0.5 - q * (1 / 6 - q / 30)));
    }
    return y;
  };
}
// curves [[station, pts], ...] blended smoothly from one station to the next
function cloft(rows) {
  const list = cdir(rows),
    S = list.map(l => l[0]),
    C = list.map(l => cv(l[1])),
    n = S.length;
  return (s, t) => {
    if (s <= S[0] || n === 1) return C[0](t);
    if (s >= S[n - 1]) return C[n - 1](t);
    let k = 0;
    while (s > S[k + 1]) k++;
    const w = cstep(S[k], S[k + 1], s);
    return w <= 0 ? C[k](t) : w >= 1 ? C[k + 1](t) : C[k](t) * (1 - w) + C[k + 1](t) * w;
  };
}
// feature lines: ridge (or groove) along path p with strength a, widths w = [below, above], e = edge radius
// step: true gives a shelf that rises from below to above the path
function cstrokes(list) {
  const L = (list || []).map(o => ({
      p: cv(o.p),
      a: cv(o.a),
      w0: o.w[0],
      w1: o.w[1],
      e: o.e || 0.012,
      step: !!o.step,
      s0: cdir(o.a)[0][0],
      s1: cdir(o.a)[o.a.length - 1][0],
    })),
    n = L.length;
  return (s, t) => {
    let h = 0;
    for (let i = 0; i < n; i++) {
      const o = L[i];
      if (s <= o.s0 || s >= o.s1) continue;
      const d = t - o.p(s),
        w = d < 0 ? o.w0 : o.w1;
      if (o.step) {
        if (d > -o.w0) h += o.a(s) * cstep(-o.w0, o.w1, d);
        continue;
      }
      if (d <= -o.w0 - o.e || d >= o.w1 + o.e) continue;
      const q = 1 - (Math.sqrt(d * d + o.e * o.e) - o.e) / w;
      if (q > 0) h += o.a(s) * q * q * q;
    }
    return h;
  };
}

// signed 2D helpers for cutouts, negative inside
function cbox(a, b, ha, hb, r) {
  const p = Math.abs(a) - ha + r,
    q = Math.abs(b) - hb + r;
  return Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - r;
}
// convex polygon (counter clockwise) with rounded corners r
function cpoly(pts, r) {
  const n = pts.length,
    E = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    E.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l, a[0], a[1]]);
  }
  return (x, y) => {
    let d = -9;
    for (let i = 0; i < n; i++) {
      const e = E[i];
      d = csmax(d, (x - e[2]) * e[0] + (y - e[3]) * e[1], r || 0);
    }
    return d;
  };
}

// compiles the spec curves into f(x, y, z), about the signed distance to the body, plus the section helpers used by cutouts
function carShape(S) {
  const plan = cv(S.plan),
    side = cloft(S.side),
    sideS = cstrokes(S.sideLines),
    top = cv(S.top),
    over = cloft(S.over),
    topS = cstrokes(S.topLines);
  const nose = cv(S.nose),
    sweepF = cloft(S.sweepF),
    noseS = cstrokes(S.noseLines),
    tail = cv(S.tail),
    sweepR = cloft(S.sweepR),
    tailS = cstrokes(S.tailLines);
  const roof = cv(S.roof),
    bowl = cv(S.bowl),
    crown = cloft(S.crown),
    cabW = cv(S.cabW),
    tumble = cloft(S.tumble);
  const kEdge = cv(S.kEdge),
    kCab = cv(S.kCab),
    kJoin = cv(S.kJoin),
    kF = S.kFront,
    kR = S.kRear;
  const hx = S.L / 2,
    hy = S.R + (S.drop || 0),
    ra = S.archR,
    fl = S.flare,
    fw = S.flareW;
  const zs = (x, y) => {
    let z = plan(x) + side(x, y) + sideS(x, y);
    const d = Math.min(Math.hypot(x - hx, y - hy), Math.hypot(x + hx, y - hy)) - ra;
    if (d < fw) {
      const q = 1 - Math.max(d, 0) / fw;
      z += fl * q * q * q;
    }
    return z;
  };
  const yt = (x, z) => top(x) + over(x, z) + topS(x, z);
  const xf = (y, z) => nose(y) - sweepF(y, z) + noseS(z, y);
  const xr = (y, z) => tail(y) + sweepR(y, z) - tailS(z, y);
  const yb = S.tumble[0][1][0][0],
    zc = (x, y) => cabW(x) + tumble(x, Math.max(y, yb)); // straight down below the belt, stays inside the doors
  const yc = (x, z) => roof(x + bowl(x) * z * z) + crown(x, z);
  const lower = (x, y, z) => csmax(z - zs(x, y), y - yt(x, z), kEdge(x));
  const cabin = (x, y, z) => csmax(z - zc(x, y), (y - yc(x, z)) * 0.93, kCab(x));
  // shell joined with the cabin, then cut by the nose and tail faces
  const f = (x, y, z) => {
    let d = lower(x, y, z);
    if (y > 0.6) d = csmin(d, cabin(x, y, z), kJoin(x));
    const e = x > 0 ? x - xf(y, z) : xr(y, z) - x;
    if (e < d - 0.6) return d;
    const side = cstep(-0.12, 0.12, zs(x, y) - z - yt(x, z) + y); // 0 on the flank, 1 on the deck
    return x > 0 ? csmax(d, e, lerp(kF, S.kNose, side)) : csmax(d, e, lerp(kR, S.kTail, side));
  };
  return {
    S,
    f,
    hy,
    lower,
    cabin,
    zs,
    yt,
    xf,
    xr,
    zc,
    yc,
    arch: P => Math.max(Math.min(Math.hypot(P[0] - hx, P[1] - hy), Math.hypot(P[0] + hx, P[1] - hy)) - ra, S.track / 2 - 0.28 - P[2]),
  };
}

// first crossing of f along a ray that starts inside; s = distance guess
function carHit(f, ox, oy, oz, dx, dy, dz, s, out) {
  let a = 0,
    fa = f(ox, oy, oz),
    b = 0,
    fb = 0,
    F = 0;
  if (fa > 0) {
    out[0] = ox;
    out[1] = oy;
    out[2] = oz;
    return 0;
  }
  s = s || -fa;
  for (let i = 0; i < 40; i++) {
    F = f(ox + dx * s, oy + dy * s, oz + dz * s);
    if (Math.abs(F) < 2e-6) break;
    if (F < 0) {
      a = s;
      fa = F;
      if (b && i > 2) fb *= 0.5;
    } else {
      b = s;
      fb = F;
      if (i > 2) fa *= 0.5;
    }
    s = b ? (a * fb - b * fa) / (fb - fa) : s + Math.max(-F * 1.3, 2e-4);
    if (b && b - a < 1e-7) break;
    if (s > 6) break;
  }
  out[0] = ox + dx * s;
  out[1] = oy + dy * s;
  out[2] = oz + dz * s;
  return s;
}
function carNormal(f, p, o, k) {
  const h = 5e-4,
    x = p[0],
    y = p[1],
    z = p[2],
    F = f(x, y, z);
  const a = f(x + h, y, z) - F,
    b = f(x, y + h, z) - F,
    c = f(x, y, z + h) - F,
    l = Math.hypot(a, b, c) || 1;
  o[k] = a / l;
  o[k + 1] = b / l;
  o[k + 2] = c / l;
}

const CAR_ROLL = 0.007; // width of the rolled edge along panel cutouts
// Grid over the half body: columns run around the plan from front centre to rear centre, rows from sill to centre line.
// Coarse cells near cutouts and tight radii are split SUB x SUB, open edges are snapped to the coarse chord so nothing cracks.
class CarSkin {
  constructor(sh, o) {
    const S = sh.S;
    this.sh = sh;
    this.f = sh.f;
    this.sub = o.sub || 3;
    this.bend = o.bend || 0.955;
    this.y0 = 0.42;
    const xn = S.nose[1][1] + 0.06,
      xt = S.tail[1][1] - 0.06,
      W = 0.99;
    const ring = [
        [xn, 0],
        [xn, 0.55],
        [xn - 0.14, 0.85],
        [xn - 0.42, W],
        [xt + 0.36, W],
        [xt + 0.1, 0.85],
        [xt, 0.6],
        [xt, 0],
      ],
      xa = xn - 0.95,
      xb = xt + 0.75;
    const cum = [0];
    for (let i = 1; i < ring.length; i++) cum.push(cum[i - 1] + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]));
    const L = cum[cum.length - 1],
      nu = (this.nu = Math.round(L / o.cell)),
      nv = (this.nv = o.rows),
      belt = (this.belt = cv(S.belt));
    const G = (this.G = new Float64Array((nu + 1) * 4)); // per column: spine x, plan direction, outer radius
    for (let i = 0; i <= nu; i++) {
      const t = (L * i) / nu;
      let k = 0;
      while (k < ring.length - 2 && t > cum[k + 1]) k++;
      const q = (t - cum[k]) / (cum[k + 1] - cum[k]),
        gx = lerp(ring[k][0], ring[k + 1][0], q),
        gz = lerp(ring[k][1], ring[k + 1][1], q);
      const ox = clamp(xb + ((gx - ring[4][0]) * (xa - xb)) / (ring[3][0] - ring[4][0]), xb, xa),
        r = Math.hypot(gx - ox, gz);
      G.set([ox, (gx - ox) / r, gz / r, r], i * 4);
    }
    // ray angles from a first coarse trace, spaced evenly along the real profile below and above the shoulder
    const A = (this.A = new Float64Array((nu + 1) * (nv + 1))),
      T = new Float64Array((nu + 1) * (nv + 1)),
      n1 = (this.n1 = o.rowsLow),
      M = 26,
      p = [0, 0, 0],
      pr = new Float64Array(M + 1),
      pa = new Float64Array(M + 1),
      ps = new Float64Array(M + 1);
    for (let i = 0; i <= nu; i++) {
      const [ox, cx, cz, r] = G.subarray(i * 4, i * 4 + 4),
        aim = h => {
          // ray angle that meets the skin at height h(x)
          let q = r * 0.93,
            a = 0;
          for (let k = 0; k < 5; k++) {
            a = Math.atan2(h(ox + cx * q) - this.y0, q);
            q = Math.cos(a) * carHit(this.f, ox, this.y0, 0, cx * Math.cos(a), Math.sin(a), cz * Math.cos(a), q, p);
          }
          return a;
        },
        a0 = aim(() => S.sill),
        as = aim(belt);
      for (const [j0, j1, b0, b1] of [
        [0, n1, a0, as],
        [n1, nv, as, PI / 2],
      ]) {
        let g = 0;
        for (let k = 0; k <= M; k++) {
          const a = (pa[k] = lerp(b0, b1, k / M)),
            c = Math.cos(a),
            s = Math.sin(a);
          g = pr[k] = carHit(this.f, ox, this.y0, 0, cx * c, s, cz * c, g * 0.98, p);
          ps[k] = k ? ps[k - 1] + Math.hypot(pr[k] * c - pr[k - 1] * Math.cos(pa[k - 1]), pr[k] * s - pr[k - 1] * Math.sin(pa[k - 1])) : 0;
        }
        for (let j = j0, k = 0; j <= j1; j++) {
          const t = (ps[M] * (j - j0)) / (j1 - j0);
          while (k < M - 1 && t > ps[k + 1]) k++;
          const q = sat((t - ps[k]) / Math.max(ps[k + 1] - ps[k], 1e-9));
          A[i * (nv + 1) + j] = lerp(pa[k], pa[k + 1], q);
          T[i * (nv + 1) + j] = lerp(pr[k], pr[k + 1], q);
        }
      }
    }
    this.T = T;
    this.NU = nu * this.sub;
    this.NV = nv * this.sub;
    this.W = this.NV + 1;
    this.node = new Map();
    this.ref = new Uint8Array(nu * nv);
    this.layers = [];
    this.vals = new Map();
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) this.at(i * this.sub, j * this.sub);
  }
  // surface point + normal at fine index (I, J), cached
  at(I, J) {
    return this.node.get(I * this.W + J) || this._node(I, J);
  }
  _node(I, J) {
    const key = I * this.W + J;
    let n;
    const sb = this.sub,
      i = Math.min((I / sb) | 0, this.nu - 1),
      j = Math.min((J / sb) | 0, this.nv - 1),
      a = I / sb - i,
      b = J / sb - j,
      G = this.G,
      k = i * 4,
      w = this.nv + 1,
      m = i * w + j;
    const mix2 = X => lerp(lerp(X[m], X[m + 1], b), lerp(X[m + w], X[m + w + 1], b), a),
      an = mix2(this.A),
      c = Math.cos(an);
    let cx = lerp(G[k + 1], G[k + 5], a),
      cz = lerp(G[k + 2], G[k + 6], a);
    const l = Math.hypot(cx, cz) || 1;
    cx /= l;
    cz /= l;
    n = new Float64Array(6);
    carHit(this.f, lerp(G[k], G[k + 4], a), this.y0, 0, cx * c, Math.sin(an), cz * c, mix2(this.T), n);
    if (J === this.NV || I === 0 || I === this.NU) n[2] = 0;
    carNormal(this.f, n, n, 3);
    if (J === this.NV || I === 0 || I === this.NU) {
      n[5] = 0;
      const q = Math.hypot(n[3], n[4]);
      n[3] /= q;
      n[4] /= q;
    }
    this.node.set(key, n);
    return n;
  }
  // point on the skin along an axis: side(x, y), top(x, z), front(y, z), rear(y, z) -> [px, py, pz, nx, ny, nz]
  _on(ox, oy, oz, dx, dy, dz) {
    const n = [0, 0, 0, 0, 0, 0];
    carHit(this.f, ox, oy, oz, dx, dy, dz, 0, n);
    carNormal(this.f, n, n, 3);
    return n;
  }
  side(x, y) {
    return this._on(x, y, 0.15, 0, 0, 1);
  }
  top(x, z) {
    return this._on(x, 0.42, z, 0, 1, 0);
  }
  front(y, z) {
    return this._on(this.sh.S.L / 2, y, z, 1, 0, 0);
  }
  rear(y, z) {
    return this._on(-this.sh.S.L / 2, y, z, -1, 0, 0);
  }

  // sill nodes between two x values, ordered front to rear: [p, n] rows for lips and skirts
  sill(x0, x1) {
    const r = [];
    for (let i = 0; i <= this.nu; i++) {
      const n = this.at(i * this.sub, 0);
      if (n[0] >= x0 && n[0] <= x1) r.push(n);
    }
    return r;
  }

  // layer: { mb, f(P) + range = [lo, hi]: keep lo < f < hi (default: below 0), box, mat(mb), off, move(P, N), uv(P), rim, rimDir, rimMat, rimIn (wall faces the kept side), seams, bend, back, coarse }
  add(l) {
    this.layers.push(l);
    return this;
  }
  build() {
    const sb = this.sub,
      nu = this.nu,
      nv = this.nv,
      w = nv + 1,
      ref = this.ref,
      fields = new Map();
    for (const l of this.layers) if (l.f && !l.coarse) fields.set(l.f, Math.max(fields.get(l.f) || 0, l.bend ? 0.007 : 0.003));
    // split cells crossed by a cutout edge or bent by more than ~17 degrees
    const vals = new Float64Array((nu + 1) * w);
    for (const [f, near] of fields) {
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) vals[i * w + j] = f(this.at(i * sb, j * sb));
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++) {
          const a = vals[i * w + j],
            b = vals[i * w + w + j],
            c = vals[i * w + w + j + 1],
            d = vals[i * w + j + 1],
            lo = Math.min(a, b, c, d),
            hi = Math.max(a, b, c, d);
          if ((lo < 0 && hi >= 0) || Math.min(Math.abs(lo), Math.abs(hi)) < near) ref[i * nv + j] = 1;
        }
    }
    // corners of panel gaps need the fine grid too: split where the seam distance is not linear over the cell
    const seam = this.layers.find(l => l.seams);
    if (seam) {
      const uv = new Float64Array((nu + 1) * w * 2);
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) uv.set(seam.uv(this.at(i * sb, j * sb)), (i * w + j) * 2);
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++)
          for (let q = 0; q < 2; q++) {
            const k = (i * w + j) * 2 + q,
              a = uv[k],
              b = uv[k + 2],
              c = uv[k + 2 * w],
              d = uv[k + 2 * w + 2];
            if (Math.min(a, b, c, d) < 0.01 && Math.max(a, b, c, d) > -0.01 && Math.abs(a + d - b - c) > 0.002) ref[i * nv + j] = 1;
          }
    }
    const bendy = this.bend;
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const p = [this.at(i * sb, j * sb), this.at(i * sb + sb, j * sb), this.at(i * sb + sb, j * sb + sb), this.at(i * sb, j * sb + sb)];
        const dt = (a, b) => a[3] * b[3] + a[4] * b[4] + a[5] * b[5];
        if (Math.min(dt(p[0], p[1]), dt(p[1], p[2]), dt(p[2], p[3]), dt(p[3], p[0]), dt(p[0], p[2])) < bendy) ref[i * nv + j] = 1;
      }
    // coarse chord snap on edges that face an unsplit cell
    const snap = (i, j, I0, J0, dI, dJ) => {
      if (i >= 0 && i < nu && j >= 0 && j < nv && ref[i * nv + j]) return;
      const a = this.at(I0, J0),
        b = this.at(I0 + dI * sb, J0 + dJ * sb);
      for (let k = 1; k < sb; k++) {
        const n = this.at(I0 + dI * k, J0 + dJ * k),
          t = k / sb;
        for (let q = 0; q < 6; q++) n[q] = lerp(a[q], b[q], t);
      }
    };
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++)
        if (ref[i * nv + j]) {
          if (i > 0) snap(i - 1, j, i * sb, j * sb, 0, 1);
          if (i < nu - 1) snap(i + 1, j, i * sb + sb, j * sb, 0, 1);
          if (j > 0) snap(i, j - 1, i * sb, j * sb, 1, 0);
          if (j < nv - 1) snap(i, j + 1, i * sb, j * sb + sb, 1, 0);
        }
    for (const l of this.layers) this._emit(l);
    this.layers = [];
    this.vals.clear();
  }
  _emit(l) {
    const { mb, f } = l,
      [lo, hi] = l.range || [-1e9, 0],
      sb = this.sub,
      nu = this.nu,
      nv = this.nv,
      W = this.W,
      vid = new Map(),
      eid = [new Map(), new Map()],
      box = l.box,
      rims = [],
      P = [0, 0, 0],
      N = [0, 0, 0],
      tmp = new Float64Array(6);
    let val = this.vals.get(f);
    if (!val) this.vals.set(f, (val = new Map()));
    l.mat(mb);
    const nd = k => this.node.get(k) || this._node((k / W) | 0, k % W);
    const fv = k => {
      let v = val.get(k);
      if (v === undefined) {
        v = f(nd(k));
        val.set(k, v);
      }
      return v;
    };
    const put = (n, d) => {
      P[0] = n[0];
      P[1] = n[1];
      P[2] = n[2];
      N[0] = n[3];
      N[1] = n[4];
      N[2] = n[5];
      if (l.off) {
        P[0] += N[0] * l.off;
        P[1] += N[1] * l.off;
        P[2] += N[2] * l.off;
      }
      if (l.bend && d > -CAR_ROLL) {
        // rolled edge: tilt the normal towards the opening
        const h = 1e-3,
          g0 = f([n[0] + h, n[1], n[2]]) - d,
          g1 = f([n[0], n[1] + h, n[2]]) - d,
          g2 = f([n[0], n[1], n[2] + h]) - d,
          q = (l.bend * (1 + d / CAR_ROLL)) / (Math.hypot(g0, g1, g2) || 1);
        N[0] += g0 * q;
        N[1] += g1 * q;
        N[2] += g2 * q;
      }
      if (l.move) l.move(P, N, d);
      const t = l.uv ? l.uv(n) : null,
        s = l.back ? -1 : 1;
      return mb.v(P[0], P[1], P[2], N[0] * s, N[1] * s, N[2] * s, t ? t[0] : 1, t ? t[1] : 1);
    };
    const gv = k => {
      let v = vid.get(k);
      if (v === undefined) {
        v = put(nd(k), f ? fv(k) : -1);
        vid.set(k, v);
      }
      return v;
    };
    // vertex where the field passes level L on the edge between two nodes, side 0 = hi, 1 = lo
    const cross = (ka, kb, side) => {
      if (ka > kb) {
        const t = ka;
        ka = kb;
        kb = t;
      }
      const L = side ? lo : hi,
        key = ka * 2 + (kb - ka < W - 1 ? 0 : 1);
      let v = eid[side].get(key);
      if (v !== undefined) return v;
      const a = nd(ka),
        b = nd(kb);
      let t0 = 0,
        t1 = 1,
        f0 = fv(ka) - L,
        f1 = fv(kb) - L,
        t = 0;
      for (let it = 0; it < 4; it++) {
        t = t0 + ((t1 - t0) * f0) / (f0 - f1);
        for (let q = 0; q < 6; q++) tmp[q] = lerp(a[q], b[q], t);
        const g = f(tmp) - L;
        if (Math.abs(g) < 1e-6) break;
        if (g < 0 === f0 < 0) {
          t0 = t;
          f0 = g;
        } else {
          t1 = t;
          f1 = g;
        }
      }
      v = put(tmp, L);
      eid[side].set(key, v);
      if (l.rim && !side) rims[v] = tmp.slice();
      return v;
    };
    const segs = [],
      tri = (a, b, c) => {
        if (l.back) mb.tri(a, b, c);
        else mb.tri(a, c, b);
      };
    const cell = (k0, k1, k2, k3) => {
      const K = [k0, k1, k2, k3];

      const F = K.map(k => (f ? fv(k) : -1)),
        s = F.map(d => d < hi && d >= lo),
        n = s[0] + s[1] + s[2] + s[3];
      if (!n && (Math.min(...F) >= hi || Math.max(...F) < lo)) return;
      if (n === 4) {
        // cut along the flatter diagonal, reflections stay smooth
        const [a, b, c, d] = K.map(gv),
          [p, q, r, t] = K.map(nd),
          e = (u, v) => u[3] * v[3] + u[4] * v[4] + u[5] * v[5];
        if (e(p, r) >= e(q, t)) {
          tri(a, b, c);
          tri(a, c, d);
        } else {
          tri(a, b, d);
          tri(b, c, d);
        }
        return;
      }
      const poly = [],
        isX = [];
      for (let q = 0; q < 4; q++) {
        const p = (q + 1) & 3,
          a = F[q],
          b = F[p];
        if (s[q]) {
          poly.push(gv(K[q]));
          isX.push(0);
        }
        const x0 = a < hi !== b < hi,
          x1 = a < lo !== b < lo,
          up = b > a; // crossings in the order met along the edge
        if (x1 && up) {
          poly.push(cross(K[q], K[p], 1));
          isX.push(0);
        }
        if (x0) {
          poly.push(cross(K[q], K[p], 0));
          isX.push(1);
        }
        if (x1 && !up) {
          poly.push(cross(K[q], K[p], 1));
          isX.push(0);
        }
      }
      for (let q = 1; q < poly.length - 1; q++) tri(poly[0], poly[q], poly[q + 1]);
      if (l.rim)
        for (let q = 0; q < poly.length; q++) {
          const r = (q + 1) % poly.length;
          if (isX[q] && isX[r]) segs.push(poly[q], poly[r]);
        }
    };
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const I = i * sb,
          J = j * sb,
          a = I * W + J,
          b = a + sb * W;
        if (box) {
          const p = nd(a);
          if (p[0] < box[0] - 0.12 || p[0] > box[1] + 0.12 || p[1] < box[2] - 0.12 || p[1] > box[3] + 0.12) continue;
        }
        if (l.coarse || !this.ref[i * nv + j]) {
          cell(a, b, b + sb, a + sb);
          continue;
        }
        for (let p = 0; p < sb; p++)
          for (let q = 0; q < sb; q++) {
            const k = a + p * W + q;
            cell(k, k + W, k + W + 1, k + 1);
          }
      }
    if (!segs.length) return;
    // walls along the cut edge, rimDir pushes them along a fixed axis instead of the normal
    (l.rimMat || l.mat)(mb);
    const D = l.rimDir,
      d = l.rim,
      h = 1e-3,
      grad = r =>
        r.length > 6
          ? r
          : [
              r[0],
              r[1],
              r[2],
              r[3],
              r[4],
              r[5],
              f([r[0] + h, r[1], r[2]]) - f(r),
              f([r[0], r[1] + h, r[2]]) - f(r),
              f([r[0], r[1], r[2] + h]) - f(r),
            ];
    for (let q = 0; q < segs.length; q += 2) {
      const a = (rims[segs[q]] = grad(rims[segs[q]])),
        b = (rims[segs[q + 1]] = grad(rims[segs[q + 1]])),
        wall = p => {
          const o = D || [-p[3], -p[4], -p[5]],
            g = p[6] * o[0] + p[7] * o[1] + p[8] * o[2],
            s = l.rimIn ? -1 : 1,
            n = [(p[6] - o[0] * g) * s, (p[7] - o[1] * g) * s, (p[8] - o[2] * g) * s];
          return [mb.v(p[0], p[1], p[2], n[0], n[1], n[2], 1, 1), mb.v(p[0] + o[0] * d, p[1] + o[1] * d, p[2] + o[2] * d, n[0], n[1], n[2], 1, 1)];
        };
      const [i0, i1] = wall(a),
        [i3, i2] = wall(b);
      if (l.rimIn) {
        tri(i0, i2, i1);
        tri(i0, i3, i2);
      } else {
        tri(i0, i1, i2);
        tri(i0, i2, i3);
      }
    }
  }
}
