// Poyone CT3: twin-barrel frog-eye fenders over concave sloping frunk, upright PDLS oval headlamps, angled-strut 3-part GT3 bumper & curved smile slot, smooth fastback dome with substantial A/C pillars and teardrop quarter glass, decklid ducktail scoops & GT3 wing, C-vent rear bumper with tall black valence & centered twin exhausts, and elephant-eagle crest.
const CT3 = {
  key: 'ct3', name: 'Poyone CT3', L: 2.46, R: 0.342, track: 1.55, archR: 0.368, flare: 0.020, flareW: 0.095, sill: 0.118,
  trayEnd: -1.62, trayZ: 0.68, rim: 0.258, hwF: 0.125, hwR: 0.155, calip: [0.85, 0.72, 0.02], H: 1.272,
  plateY: [0.32, 0.450], cabin: [1.02, -1.60], hood: [0.95, 0.94],
  inside: { dash: [0.68, 0.75], seat: [0.06, 0.28, 0.36], wheel: [0.48, 0.72], head: [-0.08, 0.99], rear: 0.96, lean: 0.38, flat: true },
  wheel: {
    n: 5, dish: 0.040, hub: 0.054, face: [0.11, 0.114, 0.124], barrel: [0.036, 0.038, 0.042],
    cap: [0.04, 0.042, 0.046], capR: 0.042, capImg: CAT_CT3_CAP,
    arms: [
      [[0.20, 0.052, 0.0115], [0.55, 0.11, 0.0095], [1.0, 0.165, 0.0085]],
      [[0.20, -0.052, 0.0115], [0.55, -0.11, 0.0095], [1.0, -0.165, 0.0085]],
    ],
  },
  plan: [[2.27, 0.84], [1.92, 0.915, 0.28], [1.23, 0.945, 0.36], [0.40, 0.892, 0.42], [-0.45, 0.905, 0.38], [-1.23, 0.968, 0.42], [-1.92, 0.924, 0.26], [-2.27, 0.845]],
  side: [
    [1.23, [[0.10, -0.025], [0.26, -0.006, 0.12], [0.56, 0, 0.16], [0.88, -0.065]]],
    [0.00, [[0.10, -0.095], [0.18, -0.008, 0.05], [0.42, -0.032, 0.18], [0.68, 0, 0.06], [0.86, -0.075]]],
    [-1.23, [[0.10, -0.035], [0.26, -0.010, 0.12], [0.60, 0, 0.18], [0.94, -0.08]]],
    [-2.02, [[0.12, -0.12], [0.32, -0.05, 0.14], [0.62, 0, 0.18], [0.94, -0.07]]],
  ],
  sideLines: [
    { p: [[0.72, 0.21], [-0.72, 0.24]], a: [[0.66, 0], [-0.04, -0.012, 0.4], [-0.72, 0]], w: [0.06, 0.12], e: 0.035 },
    { p: [[0.68, 0.70], [-0.30, 0.725, 0.4], [-1.05, 0.81]], a: [[0.68, 0], [-0.15, 0.008, 0.3], [-0.75, 0.012, 0.2], [-1.08, 0]], w: [0.09, 0.05], e: 0.02 },
  ],
  // broad frog-eye front fenders over concave sloping frunk bonnet
  top: [[2.26, 0.325], [2.14, 0.420, 0.12], [1.92, 0.515, 0.22], [1.62, 0.618, 0.28], [1.23, 0.708, 0.36], [0.85, 0.752, 0.30], [0.35, 0.778, 0.36], [-0.45, 0.808, 0.38], [-1.15, 0.860, 0.40], [-1.85, 0.880, 0.24], [-2.08, 0.876, 0.12], [-2.26, 0.835]],
  over: [
    [2.16, [[0, 0], [0.40, -0.004, 0.14], [0.64, 0.048, 0.12], [0.78, 0.042, 0.10], [0.92, -0.012]]],
    [1.88, [[0, 0], [0.38, -0.008, 0.14], [0.54, 0.042, 0.12], [0.68, 0.096, 0.12], [0.81, 0.082, 0.10], [0.94, 0.018]]],
    [1.54, [[0, 0], [0.38, -0.008, 0.14], [0.53, 0.052, 0.12], [0.69, 0.106, 0.12], [0.82, 0.090, 0.10], [0.96, 0.032]]],
    [1.23, [[0, 0], [0.38, -0.006, 0.14], [0.54, 0.054, 0.12], [0.70, 0.102, 0.12], [0.83, 0.084, 0.10], [0.96, 0.036]]],
    [0.78, [[0, 0], [0.44, 0, 0.2], [0.78, 0.026, 0.14], [0.94, -0.004]]],
    [-0.40, [[0, 0], [0.78, 0, 0.12], [0.94, 0]]],
    [-1.25, [[0, 0], [0.46, 0, 0.16], [0.76, 0.048, 0.14], [0.95, -0.018]]],
    [-2.05, [[0, 0], [0.55, 0, 0.2], [0.94, -0.030]]],
  ],
  topLines: [
    { p: [[2.06, 0.22], [1.02, 0.38]], a: [[2.02, 0], [1.5, 0.002, 0.3], [0.96, 0]], w: [0.06, 0.08], e: 0.016 },
  ],
  nose: [[0.08, 2.20], [0.16, 2.265, 0.04], [0.28, 2.255, 0.06], [0.40, 2.190, 0.06], [0.52, 2.05, 0.08], [0.70, 1.84, 0.08], [0.88, 1.66]],
  sweepF: [
    [0.18, [[0, 0], [0.20, 0, 0.14], [0.48, 0.055, 0.22], [0.78, 0.20, 0.14], [0.95, 0.42]]],
    [0.52, [[0, 0], [0.20, 0, 0.14], [0.48, 0.050, 0.22], [0.78, 0.16, 0.14], [0.95, 0.34]]],
  ],
  tail: [[0.12, -2.02], [0.24, -2.18, 0.05], [0.36, -2.24, 0.06], [0.56, -2.26, 0.10], [0.76, -2.25, 0.05], [0.85, -2.20, 0.03], [0.95, -2.08]],
  sweepR: [[0.20, [[0, 0], [0.18, 0, 0.16], [0.62, 0.062, 0.26], [0.82, 0.175, 0.14], [0.96, 0.35]]]],
  // smooth unbroken 911 teardrop dome from rounded windshield header back to deck
  roof: [[1.60, 0.50], [0.94, 0.790, 0.16], [0.30, 1.218, 0.34], [-0.10, 1.272, 0.44], [-0.58, 1.188, 0.42], [-1.08, 1.028, 0.34], [-1.58, 0.888, 0.24], [-2.02, 0.858]],
  bowl: [[1.20, 0.24], [0.30, 0.20, 0.3], [-0.45, -0.05, 0.3], [-2.0, -0.08]],
  crown: [[0, [[0, 0], [0.22, 0, 0.20], [0.78, -0.045]]]],
  cabW: [[1.18, 0.788], [0.30, 0.772, 0.30], [-0.55, 0.752, 0.34], [-1.36, 0.675, 0.32], [-2.02, 0.50]],
  tumble: [[0, [[0.76, 0], [0.88, -0.022, 0.12], [1.28, -0.162]]]],
  kEdge: [[1.90, 0.09], [1.23, 0.065, 0.3], [0.78, 0.08, 0.3], [0, 0.05, 0.4], [-1.23, 0.10, 0.3], [-2.0, 0.075]],
  kCab: [[0.8, 0.065], [-1.0, 0.085]],
  kJoin: [[0.8, 0.02], [-0.3, 0.03, 0.2], [-1.1, 0.16, 0.2], [-2.0, 0.16]],
  kFront: 0.105, kRear: 0.095, kNose: 0.085, kTail: 0.035,
  belt: [[2.14, 0.42], [1.85, 0.58, 0.12], [1.23, 0.71, 0.22], [0.0, 0.770, 0.3], [-1.23, 0.845, 0.3], [-2.08, 0.84]],
  _sideGlass(sh) {
    return cutSideGlass(sh, {
      sill: [[1.02, 0.805], [-0.10, 0.840, 0.32], [-1.05, 0.930]],
      top: 0.068, front: [0.90, 0.10], rear: [-0.96, 0.12], r: 0.022,
    });
  },
  cuts({ sh, q }) {
    const front = f => P => Math.max(f(P[2], P[1]), 1.6 - P[0]),
      rear = f => P => Math.max(f(P[2], P[1]), P[0] + 1.6);
    // frog-eye oval headlamp angled subtly inward toward nose
    const ell = (x, z) => {
      const dx = x - 1.845, dz = z - 0.675, u = dx * 0.990 - dz * 0.14, v = dx * 0.14 + dz * 0.990;
      return Math.hypot(u / 0.158, v / 0.122) * 0.122 - 0.122;
    };
    const smile = P => Math.max(
      Math.abs(P[1] - (0.396 + 0.10 * P[2] * P[2])) - 0.0075,
      Math.abs(P[2]) - 0.37,
      1.98 - P[0]
    );
    // angled-pillar 3-part GT3 lower bumper intakes
    const mouth = cpoly([[-1, 0.145], [0.36, 0.145], [0.405, 0.238], [-1, 0.238]], 0.022);
    const duct = cpoly([[0.465, 0.145], [0.765, 0.150], [0.785, 0.252], [0.495, 0.246]], 0.022);
    const tlight = q && q.lite
      ? cpoly([[0.36, 0.662], [0.52, 0.656], [0.875, 0.660], [0.89, 0.742], [0.38, 0.744]], 0.014)
      : cpoly([[0.36, 0.692], [0.52, 0.672], [0.85, 0.675], [0.87, 0.728], [0.38, 0.730]], 0.010);
    const rvent = (z, y) => csmax(
      Math.abs(z - (0.798 - 2.4 * (y - 0.455) * (y - 0.455))) - 0.014,
      Math.abs(y - 0.455) - 0.102,
      0.008
    );
    const grille = cpoly([[-0.43, 0.774], [0.43, 0.774], [0.45, 0.804], [-0.45, 0.804]], 0.007);
    const dif = cpoly([[-1, 0], [0.68, 0], [0.66, 0.195], [-1, 0.195]], 0.018);
    return [
      { kind: 'glass', f: cutScreen(sh, { side: 0.076, head: [0.20, 0.08], cowl: 0.022 }), box: [-0.05, 1.3, 0.62, 1.32], border: 0.018 },
      { kind: 'glass', f: CT3._sideGlass(sh), box: [-1.08, 1.04, 0.76, 1.32], border: 0.011 },
      { kind: 'glass', f: cutBacklight(sh, { side: 0.175, head: [-0.50, -0.08], cowl: 0.055 }), box: [-1.62, -0.38, 0.84, 1.32], border: 0.016 },
      { kind: 'lamp', f: P => csmax(ell(P[0], P[2]), 0.38 - P[1], 0.012), box: [1.56, 2.16, 0.38, 0.90], depth: 0.056, dir: [-0.52, -0.84, -0.1], floor: CMAT.black },
      { kind: 'open', f: smile, box: [1.96, 2.38, 0.34, 0.46], depth: 0.036, dir: [-1, 0, 0], floor: CMAT.grille },
      { kind: 'open', f: front(mouth), box: [1.75, 2.38, 0.10, 0.30], depth: 0.11, dir: [-1, 0, 0], floor: CMAT.grille },
      { kind: 'open', f: front(duct), box: [1.70, 2.38, 0.10, 0.32], depth: 0.10, dir: [-1, 0, 0], floor: CMAT.grille },
      { kind: 'lamp', f: rear(tlight), box: [-2.40, -1.70, 0.62, 0.78], depth: 0.048, dir: [1, 0, 0], floor: CMAT.black, tint: [0.82, 0.25, 0.25] },
      { kind: 'open', f: rear(grille), box: [-2.40, -1.70, 0.74, 0.85], depth: 0.032, dir: [1, 0, 0], floor: CMAT.grille },
      { kind: 'open', f: rear(rvent), box: [-2.40, -1.70, 0.28, 0.64], depth: 0.045, dir: [1, 0, 0], floor: CMAT.grille },
      cutTips(0.195, 0, 0.044, 0.105, 0.038),
      { kind: 'hole', f: rear(dif), box: [-2.40, -1.60, 0.0, 0.28], depth: 0.035, dir: [1, 0, 0] },
    ];
  },
  seams(P, o) {
    const [x, y, z] = P, N = CT3;
    o[0] = o[1] = 1;
    if (z > 0.6 && y < 1.0 && Math.abs(x) < 1.1) o[0] = N._door(x, y);
    if (x > 0.90 && z < 0.70) o[1] = N._hood(x, z);
    else if (x < -1.45 && y > 0.76) o[1] = N._lid(x, z);
    return o;
  },
  _door: cpoly([[-0.34, 0.19], [0.76, 0.19], [0.74, 0.77], [-0.48, 0.835], [-0.44, 0.45]], 0.03),
  _hood: cpoly([[0.20, -1], [2.11, -1], [2.11, 0.30], [1.99, 0.43], [1.74, 0.50], [1.15, 0.545], [0.20, 0.56]], 0.035),
  _lid: cpoly([[-2.05, -1], [-1.50, -1], [-1.50, 0.46], [-1.96, 0.44], [-2.05, 0.38]], 0.025),
  mirror: [[0.58, 0.825, 0.94], [0.63, 0.75], [0.125, 0.082, 0.19], { arm: CMAT.paint, sq: 0.50 }],
  lamps(ctx) {
    const { sk } = ctx;
    // PDLS housing: bold upper bi-xenon projector + lower projector + recessed satin shroud ring + 4 LED dots
    const lo = sk.top(1.90, 0.667), hi = sk.top(1.815, 0.679);
    carProjector(ctx, [lo[0] - 0.024, lo[1] - 0.034, lo[2]], 0.021, 0.16, -0.06);
    carProjector(ctx, [hi[0] - 0.024, hi[1] - 0.030, hi[2]], 0.036, 0.16, -0.06);
    const oval = [], seg = ctx.q.lite ? 14 : 30;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU, u = Math.cos(a) * 0.136, v = Math.sin(a) * 0.102;
      oval.push([1.845 + u * 0.990 + v * 0.14, 0.675 - u * 0.14 + v * 0.990]);
    }
    carGuide(ctx, 'top', oval, -0.018, 0.0022, CMAT.satin);
    if (!ctx.q.lite) for (const [dx, dz] of [[0.048, -0.044], [0.048, 0.044], [-0.048, -0.044], [-0.048, 0.044]])
      carGuide(ctx, 'top', [[1.810 + dx, 0.679 + dz], [1.818 + dx, 0.679 + dz]], -0.016, 0.0042, CMAT.drl);
    // dark-housed outer bumper DRL bars with slim crisp LED signature right above outer intakes
    const dn = ctx.q.lite ? 3 : 8, dzs = Array.from({ length: dn + 1 }, (_, k) => lerp(0.495, 0.775, k / dn));
    carGuide(ctx, 'front', dzs.map((z, k) => [lerp(0.268, 0.288, k / dn), z]), 0.003, 0.0085, CMAT.black, 0.008);
    carGuide(ctx, 'front', dzs.map((z, k) => [lerp(0.270, 0.290, k / dn), z]), 0.0044, 0.0026, CMAT.drl, 0.004);
    // slim angular rear taillights following curved rear quarter contour + horizontal inboard reflectors
    const tzs = [0.39, 0.50, 0.61, 0.72, 0.825];
    if (ctx.q.lite && !ctx.q.far) {
      carGuide(ctx, 'rear', [0, 0.14, 0.29, 0.43].map(z => [0.79, z]), 0.001, 0.015, CMAT.grille, 0.005);
      carGuide(ctx, 'rear', [0.355, 0.41, 0.455, 0.50, 0.55].map(y => [y, 0.798 - 2.4 * (y - 0.455) * (y - 0.455)]), 0.001, 0.012, CMAT.black, 0.005);
      carGuide(ctx, 'rear', [0.0, 0.16, 0.34, 0.52, 0.69].map(z => [0.205, z]), 0.001, 0.044, CMAT.black, 0.005);
    }
    carGuide(ctx, 'rear', tzs.map(z => [0.720, z]).concat([[0.710, 0.865], [0.686, 0.842], [0.684, 0.70], [0.684, 0.56]]), -0.008, 0.0055, CMAT.tail, 0.018);
    carGuide(ctx, 'rear', tzs.map(z => [0.702, z]), -0.011, 0.0038, CMAT.tail, 0.016);
    carGuide(ctx, 'rear', [[0.686, 0.440], [0.686, 0.560]], -0.012, 0.005, CMAT.reverse, 0.018);
    carGuide(ctx, 'rear', [[0.312, 0.52], [0.312, 0.69]], 0.004, 0.0065, CMAT.tail, 0.012);
  },
  parts(ctx) {
    const { mb, sk, sh, q } = ctx;
    // restrained GT3 matte-black front chin lip splitter + tapered painted/black side skirts
    carLip(ctx, 1.66, 3, [0.096, 0.128], (t, p) => (0.016 + 0.012 * smooth(0.35, 0.78, p[2])) * smooth(1.66, 1.82, p[0]), CMAT.black);
    carLip(ctx, -0.84, 0.84, [0.106, 0.138], t => 0.022 * smooth(0, 0.12, t) * smooth(1, 0.88, t), CMAT.paint);
    carLip(ctx, -0.84, 0.84, [0.098, 0.108], t => 0.024 * smooth(0, 0.12, t) * smooth(1, 0.88, t), CMAT.black);
    // amber front side-marker bar ahead of front wheel arch
    carSticker(ctx, 'side', [1.62, 1.78, 0.34, 0.40], (a, b) => cbox(a - 1.70, b - 0.37, 0.056, 0.009, 0.004), 0.003, CMAT.amber, { nu: 6, nv: 3 });
    // vertical gloss-black B-pillar divider clipped strictly inside side-glass boundary
    const sg = CT3._sideGlass(sh);
    carSticker(ctx, 'side', [-0.26, -0.09, 0.80, 1.24], (a, b) => Math.max(cbox(a + 0.175 - 0.09 * (b - 0.81), b - 1.00, 0.022, 0.25, 0.002), sg([a, b, sk.side(a, b)[2]]) + 0.002), 0.002, CMAT.gloss, { nu: 6, nv: 12, rim: 0.002 });
    carSticker(ctx, 'side', [-0.36, -0.14, 0.71, 0.77], (a, b) => cbox(a + 0.25, b - 0.740, 0.088, 0.012, 0.008), 0.008, CMAT.paint, { nu: 8, nv: 4 });
    // twin black ram-air intake mesh pods on rear engine decklid
    if (!q.far) {
      for (const zc of [0.14, 0.28]) {
        carSticker(ctx, 'top', [-1.86, -1.52, zc - 0.055, zc + 0.055], (a, b) => cbox(a + 1.69, b - zc, 0.14, 0.042, 0.010), 0.005, CMAT.grille, { nu: 6, nv: 4, rim: 0.004 });
      }
    }
    // flush matte-black lower rear valence apron (cut clear around twin exhausts) + undertray diffuser + twin exhausts
    carSticker(ctx, 'rear', [0.145, 0.260, 0.0, 0.72], (a, b) => Math.max(cbox(a - 0.202, b, 0.056, 0.71, 0.014), 0.006 - cbox(a - 0.195, b, 0.046, 0.108, 0.038)), 0.0025, CMAT.black, { nu: 8, nv: 24, rim: 0.004 });
    carDiffuser(ctx, { x: -1.62, y: [0.145, 0.195], z: 0.68, fins: [0.16, 0.34, 0.52], low: 0.168, mat: CMAT.black });
    carExhaust(mb, sk.rear(0.195, 0.052)[0] - 0.004, 0.195, 0.052, 0.040, 0.040, m => m.mat(CM.ALLOY, 0).color(0.055, 0.056, 0.06), 0.08);
  },
  centre(ctx) {
    const { mb, sk } = ctx;
    carWipers(ctx, [[0.46, -0.16, 0.96, 0.92], [-0.14, -0.68, 0.98, 0.86]]);
    // elephant-eagle crest above curved smile vent + POYONE CT3 rear script & plate
    carBadge(ctx, 'top', 2.075, 0, 0.054, 0.062, CAT_CT3_B, (s, t) => [t, 1 - s]);
    carDecal(mb, -1, sk.rear(0.728, 0)[0] - 0.005, 0.728, 0.25, 0.068, CAT_CT3_S, 1);
    carPlate(mb, -1, sk.rear(0.450, 0)[0] - 0.006, 0.450, CAT_CT3_P, 0.44);
  },
  wing(ctx) {
    const { mb, sk, q } = ctx, x = -2.06, y = 1.070;
    // full-width cambered GT3 rear wing blade
    carWing(mb, q.far ? [[-0.81, x - 0.025, y + 0.008, 0.2, 0.021], [0, x + 0.015, y - 0.004, 0.25, 0.027], [0.81, x - 0.025, y + 0.008, 0.2, 0.021]] : [
      [-0.81, x - 0.025, y + 0.008, 0.20, 0.021],
      [-0.48, x, y, 0.24, 0.025],
      [0, x + 0.015, y - 0.004, 0.25, 0.027],
      [0.48, x, y, 0.24, 0.025],
      [0.81, x - 0.025, y + 0.008, 0.20, 0.021],
    ], CMAT.paint, 0.14);
    for (const s of [-1, 1]) {
      // sculpted swept body-color GT3 pylons integrated from rear ducktail shelf
      const z = s * 0.40, fA = sk.top(-1.62, 0.40)[1] - 0.008, fB = sk.top(-1.90, 0.40)[1] - 0.008;
      const pyl = t => {
        const yy = lerp(lerp(fA, fB, 0.5), y - 0.002, t), x0 = lerp(-1.62, x + 0.09, t), x1 = lerp(-1.92, x - 0.095, t), w = lerp(0.015, 0.009, t), xm = (x0 + x1) * 0.5;
        return [[x0, yy, z], [xm + (x0 - xm) * 0.3, yy, z + w], [x1, yy, z + w * 0.5], [x1, yy, z - w * 0.5], [xm + (x0 - xm) * 0.3, yy, z - w]];
      };
      CMAT.paint(mb);
      carLoft(mb, (q.far ? [0, 1] : [0, 0.35, 0.7, 1]).map(pyl), { smooth: !q.far, cap1: true });
      // contoured swept body-color GT3 endplates with clean black outer accent
      const ez = s * 0.812, ey = y + 0.008;
      const ep = (d, ym) => [
        [x + 0.10, ey - 0.024 * ym, ez + d], [x + 0.02, ey - 0.032 * ym, ez + d],
        [x - 0.15, ey - 0.010 * ym, ez + d], [x - 0.17, ey + 0.052 * ym, ez + d],
        [x - 0.04, ey + 0.046 * ym, ez + d], [x + 0.08, ey + 0.022 * ym, ez + d],
      ];
      CMAT.paint(mb);
      carLoft(mb, [ep(-s * 0.009, 1), ep(s * 0.005, 1)], { cap0: true, cap1: true });
      if (!q.far) {
        CMAT.black(mb);
        carLoft(mb, [ep(s * 0.005, 0.92), ep(s * 0.009, 0.88)], { cap0: true, cap1: true });
      }
    }
  },
};
