// Car body assembly: one skin, partitioned by cutout fields into paint, glass, lamps, grilles and vents.
const CM = {
  PAINT: 1,
  PLASTIC: 2,
  RUBBER: 3,
  TIRE: 4,
  ALLOY: 5,
  STEEL: 6,
  CHROME: 7,
  INTERIOR: 8,
  LENS: 9,
  ALU: 10,
  CARBON: 11,
  DECAL: 12,
  UNDER: 13,
  REFLECTOR: 14,
  MIRROR: 15,
  GRILLE: 16,
  GLOSS: 17,
};
// material presets
const CMAT = {
  paint: m => m.mat(CM.PAINT).color(1, 1, 1),
  black: m => m.mat(CM.PLASTIC).color(0.022, 0.022, 0.024),
  gloss: m => m.mat(CM.PLASTIC, 1).color(0.01, 0.01, 0.012),
  rubber: m => m.mat(CM.RUBBER).color(0.016, 0.016, 0.017),
  carbon: m => m.mat(CM.CARBON).color(0.045, 0.046, 0.05),
  under: m => m.mat(CM.UNDER).color(0.01, 0.01, 0.011),
  grille: m => m.mat(CM.GRILLE).color(0.02, 0.02, 0.022),
  chrome: m => m.mat(CM.CHROME).color(0.8, 0.81, 0.83),
  satin: m => m.mat(CM.CHROME, 1).color(0.55, 0.56, 0.58),
  alu: m => m.mat(CM.ALU).color(0.56, 0.57, 0.59),
  alloyDark: m => m.mat(CM.ALLOY).color(0.075, 0.077, 0.082),
  trim: m => m.mat(CM.INTERIOR).color(0.03, 0.03, 0.033),
  soft: m => m.mat(CM.INTERIOR, 3).color(0.034, 0.034, 0.037),
  seat: m => m.mat(CM.INTERIOR, 4).color(0.045, 0.045, 0.05),
  tail: m => m.mat(CM.LENS, 1).color(0.8, 0.02, 0.015),
  drl: m => m.mat(CM.LENS, 2).color(0.92, 0.96, 1),
  reverse: m => m.mat(CM.LENS, 3).color(0.85, 0.87, 0.9),
  amber: m => m.mat(CM.LENS, 4).color(0.9, 0.3, 0.02),
  beam: m => m.mat(CM.REFLECTOR).color(0.86, 0.9, 0.96),
};
const _suv = [1, 1];

// adds the skin layers of one cutout and returns its field for the paint cut
//   glass: window with a black ceramic border; lamp: sealed housing under a clear cover; open: recessed grille or duct;
//   hole: edge only; flat: low detail inset
function carCut(ctx, c) {
  const { sk, mb, gl } = ctx,
    f = c.f,
    box = c.box;
  if (ctx.q.lite) {
    // traffic: tinted regions on the skin, no depth
    c = carFlat(c);
    const e = ctx.q.far ? 0 : c.edge || 0;
    if (e) sk.add({ mb, f, range: [-e, 0], box, mat: CMAT.gloss, off: -0.004 });
    sk.add({ mb, f, range: [-1e9, -e], box, mat: c.mat, off: -0.004 });
  } else if (c.kind === 'glass') {
    sk.add({ mb, f, range: [-(c.border || 0.022), 0], box, mat: CMAT.gloss, off: -0.004 });
    sk.add({ mb, f, range: [-(c.border || 0.022), 0], box, mat: CMAT.black, off: -0.006, back: true });
    sk.add({ mb: gl, f, box, mat: m => m.mat(0).color(0.75, 0.9, 0.85), off: -0.0015 });
  } else if (c.kind === 'hole') {
    // open edge, the part behind it closes the body
    sk.add({ mb, f, range: [-(c.frame || 0.008), 0], box, mat: c.wall || CMAT.black, off: -0.002, rim: c.depth, rimDir: c.dir, rimIn: true });
  } else {
    const dir = c.dir,
      dep = c.depth,
      wall = c.wall || CMAT.gloss;
    sk.add({
      mb,
      f,
      box,
      mat: c.floor || CMAT.gloss,
      move: (P, N) => {
        const D = dir || [-N[0], -N[1], -N[2]];
        P[0] += D[0] * dep;
        P[1] += D[1] * dep;
        P[2] += D[2] * dep;
      },
    });
    // outer frame, also carries the side walls of the pocket
    const w = c.kind === 'lamp' ? 0.005 : c.frame || 0.01;
    sk.add({
      mb,
      f,
      range: [-w, 0],
      box,
      mat: c.kind === 'lamp' ? wall : c.wall || CMAT.black,
      off: -0.0025,
      rim: dep,
      rimDir: dir,
      rimIn: true,
      rimMat: c.wall || CMAT.black,
    });
    if (c.kind === 'lamp') sk.add({ mb: gl, f, box, mat: m => m.mat(1).color(...(c.tint || [0.93, 0.95, 0.97])), off: -0.0008 });
  }
  return f;
}

// low detail version of a cutout
function carFlat(c) {
  if (c.kind === 'flat') return c;
  const dark = m => m.mat(CM.GLOSS, 1).color(0.012, 0.014, 0.016),
    mat = c.kind === 'glass' ? dark : c.kind === 'lamp' ? CMAT.gloss : c.kind === 'open' ? c.floor || CMAT.black : CMAT.black;
  return { f: c.f, box: c.box, mat };
}

function carBuildShell(S, mb, gl, q) {
  const sh = carShape(S),
    sk = new CarSkin(sh, q),
    ctx = { S, sh, sk, mb, gl, q };
  const cuts = S.cuts(ctx).map(c => ({ box: c.box, f: carCut(ctx, c) }));
  const open = P => {
    let d = -sh.arch(P);
    for (const c of cuts) {
      const b = c.box;
      if (b && (P[0] < b[0] || P[0] > b[1] || P[1] < b[2] || P[1] > b[3])) continue;
      d = Math.max(d, -c.f(P));
    }
    return d;
  };
  const uv = S.seams ? P => S.seams(P, _suv) : null;
  if (q.lite) sk.add({ mb, f: open, mat: CMAT.paint, uv, rim: 0.006, rimMat: CMAT.black });
  else {
    // flat part and a narrow rolled strip along every opening
    sk.add({ mb, f: open, range: [-1e9, -CAR_ROLL], mat: CMAT.paint, uv, seams: true });
    sk.add({ mb, f: open, range: [-CAR_ROLL, 0], mat: CMAT.paint, uv, rim: 0.012, rimMat: CMAT.black, bend: 0.8 });
  }
  // cabin lining, seen through the glass
  const lin = P => Math.max(0.35 - P[1], P[0] - S.cabin[0], S.cabin[1] - P[0], ...cuts.filter(c => c.f.window).map(c => 0.002 - c.f(P)));
  if (!q.lite) sk.add({ mb, f: lin, mat: CMAT.trim, off: -0.022, back: true, coarse: true });
  sk.build();
  return ctx;
}

// flat tray plus wheel wells, closes the car from below
function carUnderbody(ctx, lite) {
  const { S, sh, mb } = ctx,
    hx = S.L / 2,
    hy = sh.hy,
    zi = S.track / 2 - 0.2,
    r = S.archR + (lite ? 0.022 : 0.012),
    y = S.sill + 0.004,
    p = [0, 0, 0];
  CMAT.under(mb);
  const xs = [],
    x0 = (!lite && S.trayEnd) || S.tail[1][1] + 0.05,
    x1 = S.nose[1][1] - 0.06;
  const nx = lite ? 8 : 40;
  for (let i = 0; i <= nx; i++) xs.push(lerp(x0, x1, i / nx));
  for (const s of [-hx - r, -hx + r, hx - r, hx + r]) if (s > x0) xs.push(s - 1e-3, s + 1e-3);
  xs.sort((a, b) => a - b);
  let prev = null;
  for (const x of xs) {
    const w = Math.abs(Math.abs(x) - hx) < r ? zi : carHit(sh.f, x, y + 0.004, 0, 0, 0, 1, 0.8, p) - 0.004;
    const a = mb.v(x, y, 0, 0, -1, 0),
      b = mb.v(x, y, w, 0, -1, 0);
    if (prev) mb.quadI(prev[0], a, b, prev[1]);
    prev = [a, b];
  }
  // strips beside the diffuser opening
  if (S.trayEnd && !lite) {
    let q = null;
    const xe = S.tail[1][1] + 0.03;
    for (let i = 0; i <= 8; i++) {
      const x = lerp(xe, S.trayEnd, i / 8),
        z = Math.max(carHit(sh.f, x, y + 0.004, 0, 0, 0, 1, 0.8, p) - 0.004, S.trayZ),
        w = Math.abs(x + hx) < r ? Math.min(z, zi) : z,
        a = mb.v(x, y, Math.min(S.trayZ, w), 0, -1, 0),
        b = mb.v(x, y, w, 0, -1, 0);
      if (q) mb.quadI(q[0], a, b, q[1]);
      q = [a, b];
    }
  }
  for (const ax of [hx, -hx]) {
    const N = lite || 26,
      a0 = Math.asin((y - hy) / r),
      c = [],
      out = sh.zs(ax, hy + S.archR + 0.01) - 0.012;
    for (let i = 0; i <= N; i++) {
      const a = lerp(a0, PI - a0, i / N),
        cx = Math.cos(a),
        sy = Math.sin(a);
      c.push(
        mb.v(ax + cx * r, hy + sy * r, Math.min(out, sh.zs(ax + cx * S.archR, hy + sy * S.archR) - 0.012), -cx, -sy, 0),
        mb.v(ax + cx * r, hy + sy * r, zi, -cx, -sy, 0),
      );
    }
    const m = mb.v(ax, hy, zi, 0, 0, 1);
    for (let i = 0; i < N; i++) {
      const k = i * 2;
      mb.quadI(c[k], c[k + 2], c[k + 3], c[k + 1]);
      const a = lerp(a0, PI - a0, i / N),
        b = lerp(a0, PI - a0, (i + 1) / N);
      mb.tri(m, mb.v(ax + Math.cos(a) * r, hy + Math.sin(a) * r, zi, 0, 0, 1), mb.v(ax + Math.cos(b) * r, hy + Math.sin(b) * r, zi, 0, 0, 1));
    }
    mb.tri(m, mb.v(ax - Math.cos(a0) * r, y, zi, 0, 0, 1), mb.v(ax + Math.cos(a0) * r, y, zi, 0, 0, 1));
  }
}

// ---- common cutout fields, all from the section functions so they follow the surface ----
const cwin = f => {
  f.window = true;
  return f;
};
// windscreen: side = pillar width, head = [x at centre, sweep], cowl = gap above the hood
function cutScreen(sh, o) {
  return cwin(P =>
    csmax(csmax(o.side - (sh.zc(P[0], P[1]) - P[2]), o.head[0] - P[0] - o.head[1] * P[2] * P[2], 0.06), o.cowl - (P[1] - sh.yt(P[0], P[2])), 0.04),
  );
}
// rear screen, same idea looking back
function cutBacklight(sh, o) {
  return cwin(P =>
    csmax(
      csmax(o.side - (sh.zc(P[0], P[1]) - P[2]), P[0] - o.head[0] - o.head[1] * P[2] * P[2], 0.06),
      o.end ? o.end(P) : o.cowl - (P[1] - sh.yt(P[0], P[2])),
      0.05,
    ),
  );
}
// side glass: sill curve, gap to the roof line, front and rear limits as lines [x at y=1, dx/dy]
function cutSideGlass(sh, o) {
  const sill = cv(o.sill);
  return cwin(P =>
    csmax(
      csmax(sill(P[0]) - P[1], o.top - (sh.yc(P[0], P[2]) - P[1]) * 0.93, o.r || 0.02),
      csmax(P[0] - o.front[0] - o.front[1] * (P[1] - 1), o.rear[0] + o.rear[1] * (P[1] - 1) - P[0], 0.01),
      o.r || 0.02,
    ),
  );
}
