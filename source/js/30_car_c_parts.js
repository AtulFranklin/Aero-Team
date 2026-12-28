// ---- modelling helpers ----
// skins a list of rings (same point count, any shape), every facet flat across and smooth along
function carLoft(mb, rings, o) {
  o = o || {};
  const n = rings[0].length,
    m = rings.length,
    cnt = o.open ? n - 1 : n,
    sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const smoothN = o.smooth
    ? rings.map((r, i) =>
        r.map((p, k) => crs(sub(r[(k + 1) % n], r[(k + n - 1) % n]), sub(rings[Math.min(i + 1, m - 1)][k], rings[Math.max(i - 1, 0)][k]))),
      )
    : null;
  for (let k = 0; k < cnt; k++) {
    const k2 = (k + 1) % n;
    let pa = -1,
      pb = -1;
    for (let i = 0; i < m; i++) {
      const a = rings[i][k],
        b = rings[i][k2],
        u = sub(rings[Math.min(i + 1, m - 1)][k], rings[Math.max(i - 1, 0)][k]),
        N = smoothN ? smoothN[i][k] : crs(sub(b, a), u),
        N2 = smoothN ? smoothN[i][k2] : N;
      const va = mb.v(a[0], a[1], a[2], N[0], N[1], N[2], 1, 1),
        vb = mb.v(b[0], b[1], b[2], N2[0], N2[1], N2[2], 1, 1);
      if (i) {
        mb.tri(pa, pb, vb);
        mb.tri(pa, vb, va);
      }
      pa = va;
      pb = vb;
    }
  }
  const cap = (r, f) => {
    const N = crs(sub(r[1], r[0]), sub(r[2], r[0])),
      q = f ? -1 : 1,
      v = r.map(p => mb.v(p[0], p[1], p[2], N[0] * q, N[1] * q, N[2] * q, 1, 1));
    for (let i = 1; i < n - 1; i++)
      if (f) mb.tri(v[0], v[i + 1], v[i]);
      else mb.tri(v[0], v[i], v[i + 1]);
  };
  if (o.cap0) cap(rings[0], true);
  if (o.cap1) cap(rings[m - 1], false);
}
// lathe around local X with uv = (turn, v), profile [x, r, v?], repeated points make a hard edge
function carLathe(mb, prof, seg) {
  const n = prof.length,
    base = mb.nv;
  for (let j = 0; j < n; j++) {
    const p = prof[j],
      eq = (a, b) => a && b && a[0] === b[0] && a[1] === b[1],
      a = prof[j - 1] && !eq(prof[j - 1], p) ? prof[j - 1] : p,
      b = prof[j + 1] && !eq(prof[j + 1], p) ? prof[j + 1] : p;
    const nx = -(b[1] - a[1]),
      nr = b[0] - a[0];
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * TAU,
        c = Math.cos(t),
        s = Math.sin(t);
      mb.v(p[0], p[1] * c, p[1] * s, nx, nr * c, nr * s, i / seg, p[2] === undefined ? p[1] : p[2]);
    }
  }
  for (let j = 0; j < n - 1; j++)
    for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i;
      mb.quadI(a, a + 1, a + seg + 2, a + seg + 1);
    }
}
const carAt = (mb, x, y, z, rz, ry, fn) => {
  mb.push(m4translate(m4(), x, y, z));
  if (ry) mb.push(m4rotY(m4(), ry));
  if (rz) mb.push(m4rotZ(m4(), rz));
  fn(mb);
  if (rz) mb.pop();
  if (ry) mb.pop();
  mb.pop();
};

// ---- wheels: outer face +Z, spins around Z ----
// w: { n: copies, arms: [[r, turn, half width, sink], ...] per arm, dish, face, lip, cap } radii as fraction of the rim
function carWheel(mb, blur, w, R, rim, hw, q) {
  const seg = q ? 18 : 60,
    out = m => {
      m.push(m4rotY(m4(), -PI / 2));
    };
  out(mb);
  // tyre: rounded shoulders, four rain grooves
  const H = R - rim,
    side = s =>
      [
        [hw * 0.8, rim - 0.004, 0],
        [hw * 0.9, rim + 0.004, 0.05],
        [hw * 0.97, rim + H * 0.22, 0.22],
        [hw * 1.0, rim + H * 0.48, 0.48],
        [hw * 0.985, rim + H * 0.72, 0.72],
        [hw * 0.94, rim + H * 0.89, 0.89],
        [hw * 0.86, rim + H * 0.968, 0.97],
      ]
        .filter((p, i) => !q || i === 0 || i === 3 || i === 6)
        .map(p => [p[0] * s, p[1], p[2]]);
  mb.mat(CM.TIRE, 255).color(0.027, 0.027, 0.028);
  carLathe(mb, side(-1), seg);
  carLathe(mb, side(1).reverse(), seg);
  mb.mat(CM.TIRE);
  const tr = [[-hw * 0.86, rim + H * 0.968]],
    gr = (x, d) => tr.push([x - 0.005, R - 0.0005], [x - 0.004, R - d], [x + 0.004, R - d], [x + 0.005, R - 0.0005]);
  tr.push([-hw * 0.76, R - 0.0015]);
  if (!q) for (const g of [-0.5, -0.17, 0.17, 0.5]) gr(hw * g, 0.006);
  tr.push([hw * 0.76, R - 0.0015], [hw * 0.86, rim + H * 0.968]);
  carLathe(
    mb,
    tr.map(p => [p[0], p[1], p[0] / hw]),
    seg,
  );
  // rim: flange, bead seat, drop well and inner lip
  const xo = hw * 0.84,
    xi = -hw * 0.84,
    face = m => m.mat(CM.ALLOY, w.polish ? 3 : 0).color(...w.face),
    dark = m => m.mat(CM.ALLOY).color(...(w.barrel || w.face));
  face(mb);
  carLathe(
    mb,
    q
      ? [
          [xo, rim + 0.007],
          [xo + 0.004, rim - 0.006],
          [xo - 0.012, rim - 0.012],
        ]
      : [
          [xo - 0.006, rim + 0.007],
          [xo + 0.004, rim + 0.006],
          [xo + 0.007, rim + 0.001],
          [xo + 0.004, rim - 0.006],
          [xo - 0.012, rim - 0.012],
        ],
    seg,
  );
  dark(mb);
  carLathe(
    mb,
    q
      ? [
          [xo - 0.012, rim - 0.012],
          [xo - 0.1, rim - 0.022],
        ]
      : [
          [xo - 0.012, rim - 0.012],
          [xo - 0.03, rim - 0.018],
          [xo - 0.055, rim - 0.021],
          [xi * 0.4, rim - 0.026],
          [xi, rim - 0.014],
          [xi - 0.002, rim - 0.004],
        ],
    q ? 18 : 56,
  );
  // rotor: ventilated disc, alloy bell
  const rd = rim * 0.8,
    xr = xo - 0.085;
  mb.mat(CM.STEEL).color(0.36, 0.36, 0.37);
  if (q)
    carLathe(
      mb,
      [
        [xr, rd],
        [xr, 0.03],
      ],
      16,
    );
  else {
    carLathe(
      mb,
      [
        [xr - 0.03, rd * 0.62],
        [xr - 0.03, rd],
        [xr - 0.03, rd],
        [xr - 0.019, rd],
        [xr - 0.019, rd],
        [xr - 0.019, rd - 0.012],
        [xr - 0.019, rd - 0.012],
        [xr - 0.011, rd - 0.012],
        [xr - 0.011, rd - 0.012],
        [xr - 0.011, rd],
        [xr - 0.011, rd],
        [xr, rd],
        [xr, rd],
        [xr, rd * 0.6],
      ],
      56,
    );
    mb.mat(CM.ALU).color(0.1, 0.1, 0.11);
    carLathe(
      mb,
      [
        [xr, rd * 0.6],
        [xr + 0.004, rd * 0.58],
        [xr + 0.022, rd * 0.5],
        [xr + 0.024, 0],
      ],
      28,
    );
  }
  // spokes
  const r1 = rim - 0.006,
    r0 = w.hub || 0.06,
    dish = w.dish * (hw / 0.13),
    xf = r => xo - 0.01 - dish * Math.pow(1 - sat((r - r0) / (r1 - r0)), 1.6);
  for (let i = 0; i < w.n; i++)
    for (const arm of w.arms) {
      const st = q ? [arm[0], arm[arm.length - 1]] : arm,
        rings = [];
      const N = q ? 1 : 3;
      for (let k = 0; k < st.length - 1; k++)
        for (let s = k ? 1 : 0; s <= N; s++) {
          const t = s / N,
            [a, b] = [st[k], st[k + 1]],
            r = lerp(a[0], b[0], t) * r1,
            an = (i / w.n) * TAU + lerp(a[1], b[1], t),
            h = lerp(a[2], b[2], t),
            x = xf(r) - lerp(a[3] || 0, b[3] || 0, t),
            c = Math.cos(an),
            sn = Math.sin(an),
            tk = lerp(0.03, 0.02, r / r1),
            bv = Math.min(0.004, h * 0.4);
          rings.push(
            [
              [-h, 0],
              [h, 0],
              [h + bv, -bv * 1.2],
              [h * 0.8, -tk],
              [-h * 0.8, -tk],
              [-h - bv, -bv * 1.2],
            ].map(p => [x + p[1], r * c - p[0] * sn, r * sn + p[0] * c]),
          );
        }
      const front = rings.map(r => [r[1], r[0]]),
        sides = rings.map(r => [r[0], r[5], r[4], r[3], r[2], r[1]]);
      face(mb);
      carLoft(mb, front, { open: true });
      dark(mb);
      carLoft(mb, sides, { open: true });
    }
  // hub, bolts and cap
  dark(mb);
  carLathe(
    mb,
    [
      [xf(r0) - 0.032, r0 * 1.08],
      [xf(r0) - 0.006, r0 * 1.08],
      [xf(r0), r0 * 0.96],
      [xf(r0) - 0.002, 0.036],
      [xf(r0) - 0.002, 0.036],
      [xf(r0) - 0.008, 0.033],
      [xf(r0) - 0.008, 0.033],
    ].slice(q ? 1 : 0, q ? 4 : 9),
    q ? 10 : 40,
  );
  if (!q) {
    mb.mat(CM.ALU).color(0.35, 0.35, 0.37);
    for (let i = 0; i < 5; i++) {
      const a = ((i + 0.5) / 5) * TAU,
        rr = r0 * 0.78;
      mb.push(m4translate(m4(), 0, Math.cos(a) * rr, Math.sin(a) * rr));
      carLathe(
        mb,
        [
          [xf(r0) - 0.004, 0.0085],
          [xf(r0) + 0.008, 0.008],
          [xf(r0) + 0.008, 0.008],
          [xf(r0) + 0.004, 0.004],
          [xf(r0) + 0.004, 0],
        ],
        8,
      );
      mb.pop();
    }
  }
  mb.mat(CM.ALLOY, 2).color(...(w.cap || [0.03, 0.03, 0.034]));
  carLathe(
    mb,
    [
      [xf(r0) - 0.008, 0.034],
      [xf(r0) + 0.001, 0.031],
      [xf(r0) + 0.003, 0.024],
      [xf(r0) + 0.003, 0],
    ],
    q ? 10 : 24,
  );
  mb.pop();
  // spinning blur disc, faded in by the shader
  if (blur) {
    out(blur);
    blur.mat(CM.ALLOY, 1).color(...w.face);
    const pr = [];
    for (let k = 0; k <= 8; k++) {
      const r = lerp(rim - 0.012, 0.045, k / 8);
      pr.push([xf(r) + 0.003, r, r / rim]);
    }
    carLathe(blur, pr, 40);
    blur.pop();
  }
}
// caliper around the rotor at angle a (from +X towards +Y), same local frame as the wheel
function carCaliper(mb, rim, hw, a, col) {
  const xr = hw * 0.84 - 0.085,
    rd = rim * 0.8,
    rings = [],
    N = 10;
  for (let k = 0; k <= N; k++) {
    const t = (k / N) * 2 - 1,
      an = a + t * 0.52,
      e = 1 - Math.pow(Math.abs(t), 6) * 0.35,
      c = Math.cos(an),
      s = Math.sin(an),
      r0 = rd * 0.6,
      r1 = rd + 0.014 * e,
      x1 = xr + 0.03 * e,
      x0 = xr - 0.06;
    rings.push(
      [
        [x1 - 0.006, r0],
        [x1, r0 + 0.01],
        [x1, r1 - 0.016],
        [x1 - 0.012, r1],
        [x0, r1],
        [x0, r0],
      ].map(p => [p[1] * c, p[1] * s, p[0]]),
    );
  }
  mb.mat(CM.ALLOY, 2).color(...col);
  carLoft(mb, rings, { cap0: true, cap1: true });
  mb.mat(CM.ALLOY, 2).color(col[0] * 0.5, col[1] * 0.5, col[2] * 0.5);
  for (const t of [-0.26, 0.02, 0.28]) {
    const an = a + t,
      r = rd * 0.8;
    mb.push(m4translate(m4(), Math.cos(an) * r, Math.sin(an) * r, xr + 0.027));
    mb.push(m4rotY(m4(), -PI / 2));
    carLathe(
      mb,
      [
        [0, 0.014],
        [0.006, 0.013],
        [0.006, 0.013],
        [0.006, 0],
      ],
      12,
    );
    mb.pop();
    mb.pop();
  }
}

// ---- trim pieces, placed by evaluating the skin ----
// small patch hugging the skin: view 'side' | 'top' | 'front' | 'rear', field in that view, box = [a0, a1, b0, b1]
function carSticker(ctx, view, box, f, off, mat, o) {
  const { sk, mb } = ctx;
  o = o || {};
  mat(mb);
  mb.patch(
    (u, v, out) => {
      const n = sk[view](u, v);
      out[0] = n[0] + n[3] * off;
      out[1] = n[1] + n[4] * off;
      out[2] = n[2] + n[5] * off;
    },
    box[0],
    box[1],
    box[2],
    box[3],
    {
      nu: o.nu || 12,
      nv: o.nv || 6,
      field: f ? (u, v) => f(u, v) : null,
      flip: view === 'side' || view === 'rear' ? view === 'rear' : view === 'top' || view === 'front',
      rim: o.rim === undefined ? 0.004 : o.rim,
      uv: o.uv,
    },
  );
}
// blade along the sill between x0 and x1: out(t) = reach, y = [bottom, top]
function carLip(ctx, x0, x1, y, out, mat, o) {
  const nodes = ctx.sk.sill(x0, x1),
    n = nodes.length - 1,
    rings = [],
    th = (o && o.lip) || 0.008;
  if (n < 2) return;
  nodes.forEach((p, i) => {
    const l = Math.hypot(p[3], p[5]) || 1,
      nx = p[3] / l,
      nz = p[5] / l,
      e = out(i / n, p),
      P = (d, h) => [p[0] + nx * d, h, p[2] + nz * d];
    rings.push([P(-0.03, y[0]), P(e, y[0]), P(e, y[0] + th * 0.7), P(e - 0.005, y[0] + th), P(0.004, y[1]), P(-0.02, y[1])]);
  });
  mat(ctx.mb);
  carLoft(ctx.mb, rings, { cap0: true, cap1: true });
}
// light guide: flat bar following the skin, w = half height
function carGuide(ctx, view, pts, off, w, mat, deep) {
  if (ctx.q.lite) {
    off = 0.003;
    w *= 1.2;
    deep = 0.006;
  }
  const N = pts.map(p => ctx.sk[view](p[0], p[1])),
    n = N.length,
    rings = N.map((p, i) => {
      const a = N[Math.max(i - 1, 0)],
        b = N[Math.min(i + 1, n - 1)],
        t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        l = Math.hypot(...t) || 1,
        m = [p[3], p[4], p[5]];
      const s = [(m[1] * t[2] - m[2] * t[1]) / l, (m[2] * t[0] - m[0] * t[2]) / l, (m[0] * t[1] - m[1] * t[0]) / l],
        P = (h, d) => [0, 1, 2].map(k => p[k] + m[k] * (off + d) + s[k] * h);
      const e = -(deep || 0.012);
      return [P(-w, e), P(-w, 0), P(-w * 0.6, 0.002), P(w * 0.6, 0.002), P(w, 0), P(w, e)].reverse();
    });
  mat(ctx.mb);
  carLoft(ctx.mb, rings, { cap0: true, cap1: true });
}
// thin trim strip on the skin, at(t) = point in the view for t 0..1
function carStrip(ctx, view, at, w, mat) {
  const pts = [];
  for (let k = 0; k <= 24; k++) pts.push(at(k / 24));
  carGuide(ctx, view, pts, 0.003, w, mat);
}
// projector lens looking along (dx, dy), r = lens radius
function carProjector(ctx, p, r, pitch, yaw) {
  if (ctx.q.lite) return;
  const { mb } = ctx;
  carAt(mb, p[0], p[1], p[2], pitch || 0, yaw || 0, m => {
    CMAT.satin(m);
    carLathe(
      m,
      [
        [-0.03, r * 1.25],
        [0.004, r * 1.25],
        [0.006, r * 1.18],
        [0.002, r * 1.04],
        [0.002, r * 1.04],
        [-0.004, r],
      ],
      24,
    );
    CMAT.beam(m);
    carLathe(
      m,
      [
        [-0.004, r],
        [r * 0.18, r * 0.86],
        [r * 0.34, r * 0.55],
        [r * 0.4, r * 0.25],
        [r * 0.42, 0],
      ],
      24,
    );
  });
}
// recess for a pair of tips, cut into the bumper so they end flush: centre y, z, half sizes
const cutTips = (y, z, hy, hz, r) => ({
  kind: 'open',
  f: P => Math.max(cbox(P[2] - z, P[1] - y, hz, hy, r), P[0] + 1.6),
  box: [-3.2, -1.6, y - hy - 0.02, y + hy + 0.02],
  depth: 0.07,
  dir: [1, 0, 0],
  frame: 0.006,
  floor: CMAT.under,
  wall: CMAT.black,
});
// exhaust tip pointing back, rolled lip and dark bore; o: rx, ry radii
function carExhaust(mb, x, y, z, rx, ry, mat, len) {
  mb.push(m4translate(m4(), x, y, z));
  mb.push(m4scale(m4(), -1, ry, rx));
  mat(mb);
  carLathe(
    mb,
    [
      [-(len || 0.16), 0.94],
      [0, 1],
      [0.006, 0.98],
      [0.006, 0.92],
      [-0.012, 0.86],
      [-0.1, 0.84],
    ],
    28,
  );
  mb.mat(CM.UNDER).color(0.003, 0.003, 0.003);
  carLathe(
    mb,
    [
      [-0.1, 0.85],
      [-0.1, 0],
    ],
    20,
  );
  mb.pop();
  mb.pop();
}
// door mirror on a stalk. p = shell centre, foot = [x, y] on the door, s = size
function carMirror(ctx, p, foot, s, o) {
  const { mb, sk } = ctx,
    f = sk.side(foot[0], foot[1]);
  o = o || {};
  if (ctx.q.lite) {
    CMAT.paint(mb);
    carAt(mb, p[0], p[1], p[2], 0, 0.1, b => (ctx.q.far ? b.box(0, 0, 0, s[0], s[1], s[2]) : b.rbox(0, 0, 0, s[0], s[1], s[2], 0.04, 1)));
    return;
  }
  const rings = [];
  for (let k = 0; k <= 5; k++) {
    const t = k / 5,
      x = lerp(f[0], p[0] - 0.005, t),
      y = lerp(f[1], p[1] - s[1] * 0.28, Math.pow(t, 1.4)),
      z = lerp(f[2] - 0.02, p[2] - s[2] * 0.25, t),
      w = lerp(0.045, 0.026, t),
      h = 0.009;
    rings.push([
      [x - w, y - h * 0.3, z],
      [x - w * 0.3, y - h, z],
      [x + w * 0.6, y - h * 0.6, z],
      [x + w, y, z],
      [x + w * 0.4, y + h, z],
      [x - w * 0.5, y + h * 0.8, z],
    ]);
  }
  (o.arm || CMAT.gloss)(mb);
  carLoft(mb, rings, { smooth: true });
  const E = o.sq || 0.62,
    sg = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e),
    yaw = o.yaw === undefined ? 0.16 : o.yaw;
  const shell = (u, v, out) => {
    // rounded pod, blunt towards the back
    const a = u * TAU,
      c = sg(Math.cos(a), E),
      n = sg(Math.sin(a), E),
      t = (v * PI) / 2,
      q = Math.pow(Math.cos(t), 0.7),
      w = Math.sin(t);
    out[0] = -0.38 * s[0] + s[0] * w;
    out[2] = c * s[2] * 0.5 * q * (1 - 0.1 * w);
    out[1] = n * s[1] * 0.5 * q * (c > 0 ? 1 - 0.14 * c : 1 + 0.05 * -c) - 0.1 * s[1] * w;
  };
  mb.push(m4translate(m4(), p[0], p[1], p[2]));
  mb.push(m4rotY(m4(), yaw));
  (o.mat || CMAT.paint)(mb);
  mb.patch(shell, 0, 1, 0, 1, { nu: 32, nv: 9, flip: true, uv: () => _suv1 });
  CMAT.gloss(mb);
  mb.patch(
    (u, v, out) => {
      shell(u, 0, out);
      out[0] += 0.004 * sat(v * 4);
      out[1] *= 1 - 0.14 * v;
      out[2] *= 1 - 0.1 * v;
    },
    0,
    1,
    0,
    1,
    { nu: 32, nv: 2 },
  );
  mb.mat(CM.MIRROR).color(0.6, 0.62, 0.65);
  mb.patch(
    (u, v, out) => {
      shell(u, 0, out);
      out[0] += 0.005;
      out[1] *= 0.88 * (1 - v);
      out[2] *= 0.91 * (1 - v);
    },
    0,
    1,
    0,
    0.98,
    { nu: 32, nv: 1 },
  );
  mb.pop();
  mb.pop();
}
const _suv1 = [1, 1];
// two wipers resting on the screen, z = [pivot, tip] pairs, x of the blade at the centre line
function carWipers(ctx, arms) {
  const { mb, sk } = ctx;
  for (const [z0, z1, x0, x1] of arms) {
    const P = (t, up) => {
      const z = lerp(z0, z1, t),
        n = sk.top(lerp(x0, x1, t), Math.abs(z));
      return [n[0] + n[3] * up, n[1] + n[4] * up, z];
    };
    CMAT.rubber(mb);
    const blade = [];
    for (let k = 0; k <= 10; k++) blade.push(P(lerp(0.22, 1, k / 10), 0.006));
    mb.sweep(
      blade,
      [
        [-0.004, -0.006],
        [0.004, -0.006],
        [0.0055, 0.004],
        [-0.0055, 0.004],
      ],
      { closedProfile: true, hard: true },
    );
    CMAT.black(mb);
    const h = P(0, 0),
      m = P(0.62, 0.016);
    const q = [h[0] + 0.055, h[1] - 0.012, h[2]];
    mb.sweep(
      [q, [lerp(q[0], m[0], 0.5), lerp(q[1], m[1], 0.5) + 0.012, lerp(q[2], m[2], 0.5)], m],
      [
        [-0.007, -0.004],
        [0.007, -0.004],
        [0.005, 0.005],
        [-0.005, 0.005],
      ],
      { closedProfile: true, hard: true },
    );
    mb.push(m4translate(m4(), q[0], q[1], q[2]));
    mb.cyl(0, -0.02, 0, 0.014, 0.008, 0.011, 12, false, true);
    mb.pop();
  }
}

// ---- cabin and mechanical parts ----
// bolstered bucket seat, origin at the hip point
function carSeat(mb, x, y, z, o) {
  o = o || {};
  const sec = (w, b, d) => [
    [w, -0.03],
    [w * 1.02, 0.03 + b * 0.5],
    [w * 0.88, 0.035 + b],
    [w * 0.6, 0.028],
    [0, 0.02],
    [-w * 0.6, 0.028],
    [-w * 0.88, 0.035 + b],
    [-w * 1.02, 0.03 + b * 0.5],
    [-w, -0.03],
    [-w * 0.6, -d],
    [w * 0.6, -d],
  ];
  CMAT.seat(mb);
  mb.push(m4translate(m4(), x - 0.17, y + 0.02, z));
  mb.push(m4rotZ(m4(), o.lean || 0.4));
  const back = [
    [0, 0.215, 0.04],
    [0.1, 0.235, 0.06],
    [0.28, 0.245, 0.065],
    [0.42, 0.235, 0.05],
    [0.52, 0.2, 0.03],
    [0.58, 0.13, 0.012],
    [0.64, 0.115, 0.016],
    [0.74, 0.105, 0.012],
    [0.775, 0.07, 0],
  ].map(([h, w, b]) => sec(w, b, h > 0.75 ? 0.035 : 0.055).map(p => [p[1], h, p[0]]));
  carLoft(mb, back, { smooth: true, cap1: true });
  mb.pop();
  mb.pop();
  const cush = [
    [-0.2, 0.205, 0.035],
    [0, 0.225, 0.05],
    [0.2, 0.225, 0.045],
    [0.33, 0.2, 0.02],
    [0.36, 0.17, -0.01],
  ].map(([h, w, b]) => sec(w, b, 0.08).map(p => [x + h, y + p[1] - (h > 0.3 ? 0.02 : 0), z - p[0]]));
  carLoft(mb, cush, { smooth: true, cap1: true });
}
// floor, bulkheads, dash, console and seats, mirrored half; o: S.inside
function carInterior(ctx) {
  const { mb, S, sh } = ctx,
    o = S.inside,
    [dx, dy] = o.dash,
    [x1, x0] = S.cabin,
    zw = x => (Math.abs(Math.abs(x) - S.L / 2) < S.archR + 0.03 ? S.track / 2 - 0.22 : sh.zs(x, 0.5) - 0.05);
  CMAT.trim(mb);
  const N = 24,
    fl = S.sill + 0.03;
  let p = null;
  for (let i = 0; i <= N; i++) {
    const x = lerp(x0, x1 + 0.1, i / N),
      z = zw(x),
      a = mb.v(x, fl, 0, 0, 1, 0),
      b = mb.v(x, fl, z, 0, 1, 0),
      c = mb.v(x, fl, z, 0, 0, -1),
      d = mb.v(x, dy, z, 0, 0, -1);
    if (p) {
      mb.quadI(p[0], p[1], b, a);
      mb.quadI(p[2], p[3], d, c);
    }
    p = [a, b, c, d];
  }
  carBulkhead(ctx, x1 + 0.1, fl, dy - 0.05, -1);
  carBulkhead(ctx, x0, fl, o.rear || dy + 0.1, 1);
  // dash: soft top rolling down to the driver
  const zd = zw(dx) - 0.01,
    sec = [
      [0.33, -0.12],
      [0.26, -0.015],
      [0.06, 0.04],
      [-0.05, 0.03],
      [-0.085, 0],
      [-0.065, -0.055],
      [0.02, -0.11],
      [0.08, -0.24],
      [0.33, -0.24],
    ];
  CMAT.soft(mb);
  carLoft(
    mb,
    [0, 0.2, 0.45, 0.7, 1].map(t => sec.map(q => [dx + q[0] - 0.05 * t * t, dy + q[1] - 0.02 * t, t * zd])),
    { smooth: true },
  );
  CMAT.satin(mb);
  mb.rbox(dx - 0.064, dy - 0.035, zd * 0.58, 0.012, 0.012, zd * 0.7, 0.004, 1);
  CMAT.gloss(mb);
  for (const z of [zd - 0.1, 0.1]) carAt(mb, dx - 0.08, dy - 0.012, z, 0, 0, m => m.rbox(0, 0, 0, 0.012, 0.045, 0.1, 0.005, 1));
  // console and door pulls
  CMAT.soft(mb);
  carLoft(
    mb,
    [
      [x0 + 0.02, 0.17, 0.12],
      [x0 + 0.25, 0.2, 0.13],
      [dx - 0.3, 0.2, 0.12],
      [dx - 0.05, 0.34, 0.12],
      [dx + 0.05, 0.36, 0.12],
    ].map(([x, h, w]) => [
      [x, fl, w],
      [x, fl + h - 0.03, w],
      [x, fl + h, w - 0.025],
      [x, fl + h, 0],
    ]),
    { open: true, cap0: false },
  );
  mb.rbox(lerp(x0, x1, 0.5), dy - 0.13, zw(0) - 0.03, 0.55, 0.05, 0.09, 0.02, 2);
  carSeat(mb, ...o.seat, o);
  if (o.back) {
    mb.push(m4translate(m4(), o.back[0], o.back[1], o.back[2]));
    CMAT.seat(mb);
    mb.push(m4rotZ(m4(), 0.42));
    mb.rbox(0, 0.24, 0, 0.13, 0.52, 0.46, 0.05, 3);
    mb.pop();
    mb.rbox(0.24, 0.0, 0, 0.46, 0.13, 0.46, 0.05, 3);
    mb.pop();
  }
}
// wheel side extras that are not mirrored: column, binnacle, screen, mirror, driver
function carCockpit(ctx) {
  const { mb, S, sk } = ctx,
    o = S.inside,
    [dx, dy] = o.dash,
    [sx, sy, sz] = o.seat,
    zd = -sz,
    [wx, wy] = o.wheel;
  CMAT.soft(mb);
  mb.tube(
    [
      [wx, wy, zd],
      [dx + 0.05, wy - 0.07, zd],
    ],
    0.028,
    10,
  );
  mb.rbox(dx - 0.02, dy + 0.045, zd, 0.22, 0.075, 0.32, 0.03, 3);
  CMAT.gloss(mb);
  carAt(mb, dx - 0.085, dy - 0.03, 0, -0.12, 0, m => m.rbox(0, 0, 0, 0.014, 0.12, 0.2, 0.005, 1));
  CMAT.satin(mb);
  mb.tube(
    [
      [dx - 0.33, S.sill + 0.2, 0],
      [dx - 0.35, S.sill + 0.29, 0],
    ],
    0.007,
    6,
  );
  mb.rbox(dx - 0.35, S.sill + 0.3, 0, 0.035, 0.035, 0.035, 0.015, 2);
  const m = sk.top(o.mirror || dx - 0.38, 0);
  CMAT.soft(mb);
  mb.rbox(m[0] - 0.03, m[1] - 0.085, 0, 0.022, 0.05, 0.2, 0.01, 2);
  mb.tube(
    [
      [m[0], m[1] - 0.02, 0],
      [m[0] - 0.025, m[1] - 0.075, 0],
    ],
    0.007,
    6,
  );
  // driver: dark suit, arms to the wheel, graphite helmet with a wrapped visor
  const [hx, hy] = o.head,
    suit = b => b.mat(CM.INTERIOR, 2).color(0.04, 0.041, 0.046),
    ha = Math.cos(0.5) * 0.158;
  suit(mb);
  const body = [
    [sx - 0.02, sy + 0.06, 0.155, 0.1],
    [lerp(sx, hx, 0.45), lerp(sy, hy, 0.3), 0.165, 0.11],
    [hx + 0.02, hy - 0.27, 0.195, 0.105],
    [hx + 0.015, hy - 0.205, 0.18, 0.075],
    [hx + 0.01, hy - 0.165, 0.075, 0.055],
    [hx + 0.01, hy - 0.1, 0.06, 0.05],
  ];
  carLoft(
    mb,
    body.map(([x, y, w, d]) => {
      const r = [];
      for (let k = 0; k < 14; k++) {
        const a = (-k / 14) * TAU;
        r.push([x + Math.cos(a) * d, y, zd + Math.sin(a) * w]);
      }
      return r;
    }),
    { smooth: true },
  );
  for (const s of [-1, 1]) {
    mb.tube(
      [
        [hx + 0.02, hy - 0.225, zd + s * 0.17],
        [lerp(hx, wx, 0.42), wy - 0.075, zd + s * 0.215],
        [wx - 0.05, wy - 0.005, zd + s * ha],
      ],
      0.04,
      10,
    );
    mb.tube(
      [
        [sx - 0.02, sy + 0.05, zd + s * 0.09],
        [sx + 0.26, sy + 0.13, zd + s * 0.12],
        [dx - 0.02, sy - 0.02, zd + s * 0.1],
      ],
      0.066,
      10,
    );
  }
  CMAT.soft(mb);
  for (const s of [-1, 1]) mb.rbox(wx - 0.012, wy + 0.015, zd + s * ha, 0.07, 0.075, 0.055, 0.026, 2);
  const shell = off => (u, v, p) => {
    // egg with a drawn out chin
    const a = u * TAU,
      e = lerp(-1.15, PI / 2, v),
      c = Math.cos(e),
      q = Math.cos(a),
      chin = sat(-Math.sin(e)) * Math.max(q, 0);
    p[0] = hx + (0.128 + off) * c * q * (1 + 0.1 * Math.max(q, 0)) + 0.055 * chin;
    p[1] = hy + (0.122 + off) * Math.sin(e);
    p[2] = zd + (0.104 + off) * c * Math.sin(a) * (1 - 0.15 * chin);
  };
  mb.mat(CM.GLOSS).color(0.11, 0.115, 0.125);
  mb.patch(shell(0), 0, 1, 0, 1, { nu: 28, nv: 14, flip: true });
  mb.mat(CM.GLOSS, 1).color(0.01, 0.012, 0.016);
  mb.patch(shell(0.003), -0.27, 0.27, 0.36, 0.64, {
    nu: 16,
    nv: 6,
    rim: 0.004,
    flip: true,
    field: (u, v) => cbox(u, (v - 0.5) * 1.0, 0.25, 0.115, 0.06),
  });
}

// steering wheel, column along local X
function carSteer(mb, flat) {
  CMAT.soft(mb);
  const ring = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU,
      c = Math.cos(a);
    ring.push([0, flat && c < -0.78 ? -0.125 : 0.17 * c, 0.17 * Math.sin(a)]);
  }
  mb.tube(ring, 0.0145, 10, { closed: true, up: [1, 0, 0] });
  mb.mat(CM.ALLOY, 2).color(0.7, 0.05, 0.04);
  mb.rbox(0, 0.17, 0, 0.03, 0.016, 0.02, 0.005, 1);
  CMAT.soft(mb);
  mb.rbox(-0.03, -0.004, 0, 0.05, 0.1, 0.13, 0.024, 3);
  CMAT.satin(mb);
  for (const s of [-1, 1]) mb.rbox(-0.016, 0, s * 0.105, 0.016, 0.03, 0.12, 0.006, 1);
  mb.rbox(-0.016, -0.085, 0, 0.016, 0.09, 0.034, 0.006, 1);
}
// wall across the car at x, facing forward (dir 1) or back (-1), fitted to the body between y0 and y1
function carBulkhead(ctx, x, y0, y1, dir, gap) {
  const { mb, sh } = ctx,
    p = [0, 0, 0];
  let q = null;
  for (let k = 0; k <= 5; k++) {
    const y = lerp(y0, y1, k / 5),
      z = Math.max(carHit(sh.f, x, y, 0, 0, 0, 1, 0.7, p) - (gap || 0.03), 0.01),
      a = mb.v(x, y, 0, dir, 0, 0),
      b = mb.v(x, y, z, dir, 0, 0);
    if (q) {
      if (dir > 0) mb.quadI(q[1], q[0], a, b);
      else mb.quadI(q[0], q[1], b, a);
    }
    q = [a, b];
  }
}
// wing or lip section swept across the car: pts = [[z, x, y, chord, thickness], ...] from the centre out
function carWing(mb, pts, mat, tilt) {
  const c = Math.cos(tilt || 0),
    s = Math.sin(tilt || 0),
    sec = [
      [0.5, 0],
      [0.4, 0.42],
      [0.1, 0.55],
      [-0.3, 0.38],
      [-0.5, 0.06],
      [-0.5, -0.06],
      [-0.2, -0.3],
      [0.25, -0.45],
      [0.45, -0.3],
    ];
  mat(mb);
  carLoft(
    mb,
    pts.map(([z, x, y, ch, th]) => sec.map(([a, b]) => [x + a * ch * c - b * th * s, y - a * ch * s + b * th * c, z])),
    { smooth: true, cap1: true },
  );
}
// upswept diffuser behind the rear 'hole' cut, its trailing edge follows the bumper
// o: x = front edge, y = [low, high], z = half width, fins = z list, low = fin bottom at the rear
function carDiffuser(ctx, o) {
  const { mb, sk } = ctx,
    [ya, yb] = o.y,
    end = z => sk.rear(yb, Math.min(z, o.z))[0] + 0.022,
    P = (t, z) => [lerp(o.x, end(z), t), lerp(ya, yb, Math.pow(t, 1.35)), z];
  (o.mat || CMAT.black)(mb);
  mb.patch(
    (u, v, p) => {
      const q = P(v, u * o.z);
      p[0] = q[0];
      p[1] = q[1];
      p[2] = q[2];
    },
    0,
    1,
    0,
    1,
    { nu: 8, nv: 8 },
  );
  const fin = (z, w, low) => {
    const r = [];
    for (let k = 0; k <= 8; k++) {
      const [x, y] = P(k / 8, z),
        b = Math.min(y, lerp(ya, low, k / 8));
      r.push([
        [x, y + 0.004, z - w],
        [x, b, z - w * 0.6],
        [x, b, z + w * 0.6],
        [x, y + 0.004, z + w],
      ]);
    }
    carLoft(mb, r, { cap1: true });
  };
  for (const z of o.fins) fin(z, 0.007, o.low);
  fin(o.z, 0.01, ya);
}
// V engine seen through the cover, n cylinders per bank
function carEngine(mb, x0, x1, y, n, col) {
  const L = x0 - x1,
    xc = (x0 + x1) / 2;
  CMAT.black(mb);
  mb.quad(x1 - 0.1, y - 0.22, 0.46, x0 + 0.1, y - 0.22, 0.46, x0 + 0.1, y - 0.22, 0, x1 - 0.1, y - 0.22, 0);
  mb.quad(x0 + 0.1, y - 0.22, 0, x0 + 0.1, y - 0.22, 0.46, x0 + 0.1, y + 0.18, 0.46, x0 + 0.1, y + 0.18, 0);
  mb.quad(x1 - 0.1, y - 0.22, 0.46, x1 - 0.1, y - 0.22, 0, x1 - 0.1, y + 0.1, 0, x1 - 0.1, y + 0.1, 0.46);
  mb.quad(x0 + 0.1, y - 0.22, 0.46, x1 - 0.1, y - 0.22, 0.46, x1 - 0.1, y + 0.1, 0.46, x0 + 0.1, y + 0.18, 0.46);
  mb.mat(CM.ALLOY, 2).color(...col);
  mb.rbox(xc, y - 0.045, 0.235, L * 0.96, 0.075, 0.105, 0.022, 3);
  CMAT.alu(mb);
  for (let k = 0; k < n; k++) {
    const x = lerp(x0, x1, (k + 0.5) / n);
    mb.tube(
      [
        [x, y - 0.01, 0.03],
        [x, y + 0.045, 0.085],
        [x, y + 0.035, 0.15],
        [x, y - 0.05, 0.185],
      ],
      0.024,
      8,
    );
  }
  mb.rbox(xc, y + 0.02, 0.02, L * 0.92, 0.075, 0.1, 0.025, 3);
  CMAT.satin(mb);
  for (let k = 0; k <= n; k++) {
    const x = lerp(x0, x1, k / n);
    mb.cyl(x, y - 0.01, 0.235, 0.008, y + 0.002, 0.007, 8, false, true);
  }
  CMAT.carbon(mb);
  mb.tube(
    [
      [x0 + 0.05, y + 0.085, 0.36],
      [xc, y + 0.075, 0.02],
      [x1 - 0.05, y + 0.03, 0.36],
    ],
    0.013,
    8,
  );
}

// ---- decals: plates, scripts and the round badge, one atlas for every car ----
const CAR_TXT = [
  ['TORO V10', 'AERO V10'],
  ['GT8', 'AERO GT8'],
  ['SCARLATTO', 'SCRL V8'],
  ['KAIZEN R6', 'KZN R6'],
  ['NORDRING S6', 'NRD S6'],
  ['AURELIAN V12', 'AUR V12'],
  ['KESTREL T4', 'KST T4'],
  ['ZEPHYR TT8', 'ZPH TT8'],
];
// atlas rows of 64 px: plates 0-2, scripts 3-6, tyre lettering 7, taxi sign and badge from 8
const CAT_ROW = 1 / 16;
const catPlate = i => [(i % 3) * 0.333 + 0.004, ((i / 3) | 0) * CAT_ROW + 0.002, (i % 3) * 0.333 + 0.329, ((i / 3) | 0) * CAT_ROW + 0.0605];
const catScript = i => [(i % 2) * 0.5, (3 + ((i / 2) | 0)) * CAT_ROW, (i % 2) * 0.5 + 0.5, (4 + ((i / 2) | 0)) * CAT_ROW];
const CAT_CITY = CAR_TXT.length, // plate of every car in traffic
  CAT_BADGE = [0.75, 0.5, 1, 0.6875],
  CAT_TAXI = [0, 0.5, 0.5, 0.625];
function carAtlas() {
  const W = 1024,
    H = 1024,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    F = (px, w, it) => (it ? 'italic ' : '') + w + ' ' + px + 'px "Helvetica Neue", Arial, sans-serif';
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  CAR_TXT.concat([['', 'CTY 418']]).forEach((t, i) => {
    const r = catPlate(i),
      x = r[0] * W,
      y = r[1] * H,
      w = (r[2] - r[0]) * W,
      h = (r[3] - r[1]) * H;
    g.fillStyle = '#dfe2e6';
    g.fillRect(x, y, w, h);
    g.strokeStyle = '#15171b';
    g.lineWidth = 3;
    g.strokeRect(x + 3, y + 3, w - 6, h - 6);
    g.fillStyle = '#1b3f86';
    g.fillRect(x + 5, y + 5, 26, h - 10);
    g.fillStyle = '#14161a';
    g.font = F(46, 700);
    g.fillText(t[1], x + w / 2 + 14, y + h / 2 + 2, w - 60);
    if (!t[0]) return;
    const s = catScript(i);
    g.fillStyle = '#e6e9ee';
    g.font = F(44, 700, true);
    g.fillText(t[0], ((s[0] + s[2]) / 2) * W, ((s[1] + s[3]) / 2) * H, 460);
  });
  // badge: dark roundel with a wing chevron
  const bx = 896,
    by = 608;
  g.fillStyle = '#c9ccd2';
  g.beginPath();
  g.arc(bx, by, 88, 0, TAU);
  g.fill();
  g.fillStyle = '#101216';
  g.beginPath();
  g.arc(bx, by, 78, 0, TAU);
  g.fill();
  g.fillStyle = '#e2b54a';
  g.beginPath();
  g.moveTo(bx - 58, by - 22);
  g.lineTo(bx, by + 14);
  g.lineTo(bx + 58, by - 22);
  g.lineTo(bx + 34, by + 20);
  g.lineTo(bx, by + 44);
  g.lineTo(bx - 34, by + 20);
  g.closePath();
  g.fill();
  g.fillStyle = '#f2b705';
  g.fillRect(0, 512, 512, 128);
  g.fillStyle = '#121212';
  g.font = F(104, 700);
  g.fillText('TAXI', 256, 580);
  // tyre sidewall lettering, repeated twice around
  g.fillStyle = '#ffffff';
  g.font = F(40, 700);
  g.fillText('AERO SPORT', 190, 480);
  g.font = F(26, 700);
  g.fillText('ZR 19  98Y', 560, 480);
  const im = g.getImageData(0, 0, W, H),
    tex = mkTex(W, H, 'rgba8unorm-srgb', TU.RT | TU.TB | TU.CD, { mipLevelCount: 6 });
  G.dev.queue.writeTexture({ texture: tex }, im.data, { bytesPerRow: W * 4 }, [W, H]);
  genMips(tex, 'rgba8unorm-srgb');
  return tex;
}
// flat decal facing front (dir 1) or rear (dir -1): centre x, y, size w, h, lean = x offset of the top edge
function carDecal(mb, dir, x, y, w, h, reg, a, lean) {
  mb.mat(CM.DECAL, a || 0).color(1, 1, 1);
  const z = (dir * w) / 2,
    l = lean || 0;
  mb.quad(x, y - h / 2, z, x, y - h / 2, -z, x + l, y + h / 2, -z, x + l, y + h / 2, z, reg[0], reg[3], reg[2], reg[1]);
}
function carPlate(mb, dir, x, y, i, w) {
  CMAT.black(mb);
  mb.rbox(x, y, 0, 0.014, 0.112, (w || 0.44) + 0.016, 0.006, 2);
  carDecal(mb, dir, x + dir * 0.0085, y, w || 0.44, 0.098, catPlate(i));
}
// decal hugging the skin
function carBadge(ctx, view, a, b, w, h, reg, flip) {
  carSticker(ctx, view, [a - w / 2, a + w / 2, b - h / 2, b + h / 2], null, 0.0025, m => m.mat(CM.DECAL, 1).color(1, 1, 1), {
    nu: 4,
    nv: 2,
    rim: 0,
    uv: (u, v) => {
      let s = (u - a) / w + 0.5,
        t = (v - b) / h + 0.5;
      if (flip) [s, t] = flip(s, t);
      return [lerp(reg[0], reg[2], s), lerp(reg[3], reg[1], t)];
    },
  });
}
