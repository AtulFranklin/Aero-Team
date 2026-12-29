// Traffic and parked cars: low detail bodies from the car kernel, wheels baked in (the shader rolls them), one object slot per car.
const tcBase = {
  flare: 0.01,
  flareW: 0.09,
  side: [
    [
      0,
      [
        [0.12, -0.08],
        [0.26, -0.01, 0.08],
        [0.46, -0.024, 0.14],
        [0.78, 0, 0.1],
        [1.05, -0.06],
      ],
    ],
  ],
  over: [
    [
      0,
      [
        [0, 0],
        [0.4, 0, 0.3],
        [0.95, -0.045],
      ],
    ],
  ],
  sweepF: [
    [
      0,
      [
        [0, 0],
        [0.15, 0, 0.14],
        [0.55, 0.07, 0.25],
        [0.8, 0.22, 0.14],
        [0.97, 0.52],
      ],
    ],
  ],
  sweepR: [
    [
      0,
      [
        [0, 0],
        [0.15, 0, 0.14],
        [0.6, 0.035, 0.28],
        [0.82, 0.12, 0.13],
        [0.97, 0.36],
      ],
    ],
  ],
  bowl: [
    [1, 0.24],
    [0.2, 0.22, 0.4],
    [-0.8, -0.05, 0.4],
    [-2, -0.06],
  ],
  crown: [
    [
      0,
      [
        [0, 0],
        [0.2, 0, 0.2],
        [0.75, -0.035],
      ],
    ],
  ],
  kEdge: [
    [2, 0.09],
    [-2, 0.08],
  ],
  kCab: [
    [1, 0.08],
    [-2, 0.09],
  ],
  kJoin: [
    [1, 0.03],
    [-1, 0.03],
    [-2, 0.05],
  ],
  kFront: 0.1,
  kRear: 0.09,
  kNose: 0.07,
  kTail: 0.06,
};
// d: [door front, middle, rear] x, hood and tailgate cut lines; w: window [sill front, sill rear, rear limit, slope]
const tcSpec = o =>
  Object.assign({}, tcBase, o, {
    archR: o.R + 0.04,
    cabin: [0, 0],
    belt: o.top.map(p => [p[0], p[1] - 0.05, 0.1]),
    cuts({ sh }) {
      const dark = m => m.mat(CM.GLOSS, 1).color(0.012, 0.014, 0.016),
        front = f => P => Math.max(f(P[2], P[1]), 1.2 - P[0]),
        rear = f => P => Math.max(f(P[2], P[1]), P[0] + 1.2),
        F = o.face,
        B = o.back;
      return [
        { kind: 'flat', mat: dark, f: cutScreen(sh, { side: 0.055, head: o.head, cowl: 0.025 }), box: [-0.5, 2, 0.8, 2.2] },
        {
          kind: 'flat',
          mat: dark,
          f: cutSideGlass(sh, {
            sill: [
              [1, o.w[0]],
              [-2, o.w[1]],
            ],
            top: 0.06,
            front: o.w[4] || [1.1, -1.0],
            rear: [o.w[2], o.w[3]],
            r: 0.03,
          }),
          box: [-3, 2, 0.8, 2.2],
        },
        { kind: 'flat', mat: dark, f: cutBacklight(sh, { side: 0.1, head: o.tailHead, end: P => o.tailSill - P[1] }), box: [-3, -0.6, 0.8, 2.2] },
        { kind: 'flat', mat: CMAT.grille, f: front(cpoly(F.grille, 0.02)), box: [1.4, 3, 0.1, 1.2] },
        { kind: 'flat', mat: CMAT.black, f: front(cpoly(F.low, 0.02)), box: [1.4, 3, 0.1, 1.2] },
        { kind: 'flat', mat: CMAT.drl, edge: 0.022, f: P => Math.max(cpoly(F.lamp, 0.015)(P[2], P[1]), F.back - P[0]), box: [1.2, 3, 0.4, 1.3] },
        { kind: 'flat', mat: CMAT.tail, edge: 0.012, f: P => Math.max(cpoly(B.lamp, 0.015)(P[2], P[1]), P[0] - B.back), box: [-3, -1.4, 0.4, 1.7] },
        { kind: 'flat', mat: CMAT.black, f: rear(cpoly(B.low, 0.02)), box: [-3, -1.4, 0.1, 0.6] },
      ];
    },
    seams(P, q) {
      const [x, y, z] = P;
      q[0] = q[1] = 1;
      if (z > 0.6 && y > o.sill + 0.05 && x < o.d[0] + 0.3 && x > o.d[2] - 0.3) {
        // both side doors, split at the middle pillar
        const d = Math.max(Math.abs(x - (o.d[0] + o.d[2]) / 2) - (o.d[0] - o.d[2]) / 2, y - o.w[0] + 0.004, o.sill + 0.09 - y);
        q[0] = d;
        if (d < 0) q[1] = x - o.d[1];
      }
      if (x > o.d[0] && y > o.top[1][1] - 0.04) q[1] = Math.max(z - 0.72, x - o.nose[1][1] + 0.12);
      else if (x < o.d[2] - 0.3 && y > o.back.low[2][1] + 0.12 && z < 0.8) q[1] = z - 0.68;
      return q;
    },
  });
const TC_SPECS = [
  tcSpec({
    name: 'hatch',
    L: 2.6,
    R: 0.315,
    track: 1.53,
    sill: 0.17,
    rim: 0.215,
    hw: 0.1,
    d: [0.78, -0.28, -1.02],
    plan: [
      [2.1, 0.8],
      [1.7, 0.865, 0.3],
      [0.8, 0.885, 0.4],
      [-1.2, 0.89, 0.4],
      [-2.1, 0.835],
    ],
    top: [
      [2.2, 0.8],
      [1.88, 0.875, 0.12],
      [0.9, 0.985, 0.4],
      [-1.9, 1.04, 0.4],
      [-2.2, 1.04],
    ],
    nose: [
      [0.14, 1.97],
      [0.22, 2.03, 0.04],
      [0.55, 2.05, 0.1],
      [0.8, 1.99, 0.06],
      [0.95, 1.75],
    ],
    tail: [
      [0.14, -1.9],
      [0.3, -1.96, 0.05],
      [0.7, -1.98, 0.12],
      [1.0, -1.955, 0.1],
      [1.5, -1.8],
    ],
    roof: [
      [1.8, 0.47],
      [0.2, 1.475, 0.32],
      [-1.45, 1.455, 0.2],
      [-2.05, 0.9],
    ],
    cabW: [
      [1.2, 0.79],
      [0, 0.8, 0.4],
      [-2.1, 0.735],
    ],
    tumble: [
      [
        0,
        [
          [0.95, 0],
          [1.05, -0.02, 0.1],
          [1.5, -0.155],
        ],
      ],
    ],
    head: [0.22, 0.06],
    tailHead: [-1.56, 0],
    tailSill: 1.06,
    w: [0.985, 1.035, -1.4, 0.35],
    face: {
      grille: [
        [-1, 0.6],
        [0.42, 0.6],
        [0.46, 0.7],
        [-1, 0.7],
      ],
      low: [
        [-1, 0.24],
        [0.55, 0.24],
        [0.62, 0.42],
        [-1, 0.42],
      ],
      lamp: [
        [0.47, 0.665],
        [0.84, 0.7],
        [0.84, 0.82],
        [0.52, 0.775],
      ],
      back: 1.56,
    },
    back: {
      lamp: [
        [0.6, 0.78],
        [0.9, 0.78],
        [0.9, 1.02],
        [0.66, 1.02],
      ],
      back: -1.62,
      low: [
        [-1, 0.1],
        [0.6, 0.1],
        [0.66, 0.34],
        [-1, 0.34],
      ],
    },
  }),
  tcSpec({
    name: 'sedan',
    L: 2.78,
    R: 0.325,
    track: 1.57,
    sill: 0.17,
    rim: 0.225,
    hw: 0.105,
    d: [0.72, -0.34, -1.08],
    plan: [
      [2.4, 0.82],
      [1.95, 0.88, 0.3],
      [0.8, 0.905, 0.4],
      [-1.4, 0.91, 0.4],
      [-2.5, 0.845],
    ],
    top: [
      [2.5, 0.78],
      [2.1, 0.85, 0.12],
      [0.8, 0.975, 0.4],
      [-1.9, 1.045, 0.4],
      [-2.6, 1.05],
    ],
    nose: [
      [0.14, 2.22],
      [0.22, 2.29, 0.04],
      [0.55, 2.32, 0.1],
      [0.78, 2.26, 0.06],
      [0.95, 2.0],
    ],
    tail: [
      [0.14, -2.3],
      [0.32, -2.38, 0.05],
      [0.7, -2.41, 0.12],
      [1.0, -2.4, 0.06],
      [1.2, -2.38],
    ],
    roof: [
      [1.6, 0.52],
      [0.04, 1.46, 0.32],
      [-0.95, 1.435, 0.35],
      [-1.95, 0.955],
    ],
    cabW: [
      [1.2, 0.8],
      [0, 0.805, 0.4],
      [-1.0, 0.79, 0.4],
      [-2.0, 0.66],
    ],
    tumble: [
      [
        0,
        [
          [0.95, 0],
          [1.05, -0.022, 0.1],
          [1.45, -0.185],
        ],
      ],
    ],
    head: [0.04, 0.06],
    tailHead: [-1.12, -0.05],
    tailSill: 1.075,
    w: [0.985, 1.03, -1.42, 0.9],
    face: {
      grille: [
        [-1, 0.54],
        [0.46, 0.54],
        [0.53, 0.7],
        [-1, 0.7],
      ],
      low: [
        [-1, 0.23],
        [0.6, 0.23],
        [0.66, 0.38],
        [-1, 0.38],
      ],
      lamp: [
        [0.56, 0.655],
        [0.86, 0.675],
        [0.86, 0.785],
        [0.57, 0.755],
      ],
      back: 1.8,
    },
    back: {
      lamp: [
        [0.46, 0.8],
        [0.9, 0.8],
        [0.9, 0.95],
        [0.46, 0.93],
      ],
      back: -2.02,
      low: [
        [-1, 0.1],
        [0.62, 0.1],
        [0.68, 0.32],
        [-1, 0.32],
      ],
    },
  }),
  tcSpec({
    name: 'suv',
    L: 2.75,
    R: 0.365,
    track: 1.62,
    sill: 0.25,
    rim: 0.25,
    hw: 0.115,
    d: [0.76, -0.34, -1.05],
    plan: [
      [2.3, 0.86],
      [1.9, 0.92, 0.3],
      [0.8, 0.94, 0.4],
      [-1.4, 0.945, 0.4],
      [-2.4, 0.895],
    ],
    top: [
      [2.4, 0.95],
      [2.08, 1.02, 0.12],
      [0.9, 1.115, 0.4],
      [-1.9, 1.17, 0.4],
      [-2.6, 1.18],
    ],
    side: [
      [
        0,
        [
          [0.18, -0.06],
          [0.34, -0.004, 0.08],
          [0.56, -0.026, 0.14],
          [0.92, 0, 0.1],
          [1.2, -0.05],
        ],
      ],
    ],
    nose: [
      [0.2, 2.18],
      [0.3, 2.25, 0.05],
      [0.65, 2.28, 0.1],
      [0.95, 2.245, 0.06],
      [1.1, 2.0],
    ],
    tail: [
      [0.2, -2.2],
      [0.36, -2.28, 0.05],
      [0.75, -2.32, 0.12],
      [1.15, -2.29, 0.1],
      [1.7, -2.1],
    ],
    roof: [
      [1.8, 0.64],
      [0.16, 1.695, 0.32],
      [-1.7, 1.69, 0.22],
      [-2.4, 1.02],
    ],
    cabW: [
      [1.2, 0.84],
      [0, 0.85, 0.4],
      [-2.4, 0.795],
    ],
    tumble: [
      [
        0,
        [
          [1.08, 0],
          [1.18, -0.02, 0.1],
          [1.7, -0.155],
        ],
      ],
    ],
    head: [0.2, 0.06],
    tailHead: [-1.82, 0],
    tailSill: 1.2,
    w: [1.125, 1.165, -1.78, 0.3],
    face: {
      grille: [
        [-1, 0.62],
        [0.5, 0.62],
        [0.56, 0.86],
        [-1, 0.86],
      ],
      low: [
        [-1, 0.32],
        [0.62, 0.32],
        [0.68, 0.48],
        [-1, 0.48],
      ],
      lamp: [
        [0.62, 0.8],
        [0.92, 0.815],
        [0.92, 0.925],
        [0.63, 0.905],
      ],
      back: 1.78,
    },
    back: {
      lamp: [
        [0.62, 0.92],
        [0.95, 0.92],
        [0.95, 1.1],
        [0.62, 1.08],
      ],
      back: -1.95,
      low: [
        [-1, 0.18],
        [0.7, 0.18],
        [0.76, 0.46],
        [-1, 0.46],
      ],
    },
  }),
  tcSpec({
    name: 'van',
    L: 3.2,
    R: 0.345,
    track: 1.66,
    sill: 0.22,
    rim: 0.215,
    hw: 0.11,
    d: [1.16, 0.2, -0.95],
    plan: [
      [2.5, 0.87],
      [2.1, 0.945, 0.3],
      [1.0, 0.975, 0.4],
      [-2.6, 0.98, 0.3],
      [-3.0, 0.965],
    ],
    top: [
      [2.6, 1.03],
      [2.32, 1.1, 0.1],
      [1.5, 1.25, 0.3],
      [-2.6, 1.28, 0.4],
      [-3, 1.28],
    ],
    side: [
      [
        0,
        [
          [0.16, -0.05],
          [0.3, -0.006, 0.08],
          [0.6, -0.018, 0.14],
          [1.0, 0, 0.12],
          [1.3, -0.02],
        ],
      ],
    ],
    nose: [
      [0.18, 2.34],
      [0.28, 2.42, 0.05],
      [0.65, 2.45, 0.1],
      [1.0, 2.4, 0.06],
      [1.2, 2.1],
    ],
    tail: [
      [0.18, -2.7],
      [0.32, -2.74, 0.04],
      [0.9, -2.75, 0.3],
      [2.2, -2.7],
    ],
    roof: [
      [2.2, 0.78],
      [0.95, 2.035, 0.3],
      [0.2, 2.05, 0.4],
      [-2.62, 2.04, 0.1],
      [-2.9, 1.98],
    ],
    cabW: [
      [1.6, 0.9],
      [0.5, 0.93, 0.4],
      [-2.8, 0.945],
    ],
    tumble: [
      [
        0,
        [
          [1.25, 0],
          [1.35, -0.012, 0.1],
          [2.05, -0.135],
        ],
      ],
    ],
    kRear: 0.06,
    kTail: 0.06,
    kJoin: [
      [1.4, 0.05],
      [0.5, 0.1],
      [-2.6, 0.12],
    ],
    head: [1.12, 0.06],
    tailHead: [-2.62, 0],
    tailSill: 1.32,
    w: [1.225, 1.24, 0.24, 0.02, [1.72, -0.95]],
    face: {
      grille: [
        [-1, 0.66],
        [0.52, 0.66],
        [0.56, 0.84],
        [-1, 0.84],
      ],
      low: [
        [-1, 0.28],
        [0.6, 0.28],
        [0.66, 0.46],
        [-1, 0.46],
      ],
      lamp: [
        [0.6, 0.8],
        [0.92, 0.82],
        [0.92, 1.03],
        [0.64, 1.0],
      ],
      back: 1.95,
    },
    back: {
      lamp: [
        [0.84, 0.8],
        [1.0, 0.8],
        [1.0, 1.25],
        [0.84, 1.25],
      ],
      back: -2.55,
      low: [
        [-1, 0.1],
        [0.8, 0.1],
        [0.8, 0.32],
        [-1, 0.32],
      ],
    },
  }),
];
const TC_PAINTS = [
  [0.52, 0.53, 0.54],
  [0.3, 0.31, 0.33],
  [0.045, 0.046, 0.05],
  [0.72, 0.72, 0.71],
  [0.1, 0.12, 0.16],
  [0.03, 0.075, 0.2],
  [0.34, 0.025, 0.022],
  [0.16, 0.15, 0.13],
  [0.045, 0.11, 0.075],
];

const TC_WEIGHT = [5, 6, 5, 3];
// types: the four commuters, then the player models as rare sport traffic
const TC_ALL = TC_SPECS.concat(CAR_LIST.map(c => c.spec));
const tcStyle = {
  n: 5,
  dish: 0.03,
  hub: 0.07,
  face: [0.32, 0.33, 0.345],
  barrel: [0.09, 0.09, 0.095],
  arms: [
    [
      [0.2, 0, 0.032],
      [1, 0, 0.024],
    ],
  ],
};

// q.far: parked and distant version with plain discs for wheels
function tcMesh(type, far, taxi) {
  const S = TC_ALL[type],
    sport = type >= TC_SPECS.length,
    hy = S.drop || 0,
    mb = new MeshBuilder(1 << 13);
  const q = far
    ? { cell: sport ? 0.34 : 0.46, rows: sport ? 9 : 7, rowsLow: sport ? 4 : 3, sub: 2, bend: 0.6 }
    : { cell: sport ? 0.13 : 0.178, rows: sport ? 18 : 15, rowsLow: sport ? 8 : 7, sub: 2, bend: 0.9 };
  const ctx = carBuildShell(S, mb, null, Object.assign(q, { lite: true, far }));
  carUnderbody(ctx, far ? 4 : 8);
  if (sport) {
    S.lamps(ctx);
    carMirror(ctx, ...S.mirror);
  } else {
    const m = ctx.sk.side(S.d[0] - 0.1, S.w[0] - 0.02);
    carMirror(ctx, [m[0], m[1] + 0.08, m[2] + 0.1], [0, 0.5], [0.11, 0.13, 0.19]);
  }
  mb.mirror(0, 0, 2);
  if (S.paints) for (let v = 0; v < mb.nv; v++) if (mb.u8[v * VSTRIDE + 28] === CM.PAINT && mb.u8[v * VSTRIDE + 31] === 0) mb.u8[v * VSTRIDE + 31] = 1;
  if (S.wing) S.wing(ctx);
  const yf = sport ? S.plateY[0] : 0.5,
    yr = sport ? S.plateY[1] : 0.6;
  carDecal(mb, 1, Math.max(ctx.sk.front(yf, 0)[0], ctx.sk.front(yf - 0.048, 0)[0]) + 0.01, yf, 0.42, 0.095, catPlate(CAT_CITY));
  carDecal(mb, -1, ctx.sk.rear(yr, 0)[0] - 0.01, yr, 0.42, 0.095, catPlate(CAT_CITY));
  if (taxi) tcSign(mb, ctx.sk.top(-0.2, 0)[1]);
  carDrop(S, mb);
  for (let i = 0; i < 4; i++) {
    const v0 = mb.nv,
      hw = S.hw || (i < 2 ? S.hwF : S.hwR);
    mb.push(m4translate(m4(), ((i < 2 ? 1 : -1) * S.L) / 2, S.R, ((i & 1 ? 1 : -1) * S.track) / 2));
    if (!(i & 1)) mb.push(m4rotY(m4(), PI));
    if (far) {
      mb.push(m4rotY(m4(), -PI / 2));
      mb.mat(CM.TIRE, 255).color(0.02, 0.02, 0.021);
      carLathe(
        mb,
        [
          [-hw, S.R, 1],
          [hw, S.R, 1],
          [hw, S.R, 1],
          [hw, S.rim, 0],
        ],
        12,
      );
      mb.mat(CM.UNDER).color(0.02, 0.02, 0.022);
      carLathe(
        mb,
        [
          [hw - 0.02, S.rim, 1],
          [hw - 0.05, 0, 0],
        ],
        8,
      );
      mb.mat(CM.ALLOY).color(...tcStyle.face);
      for (let a = 0; a < 5; a++) {
        const t = (a / 5) * TAU,
          c = Math.cos(t),
          n = Math.sin(t),
          P = (r, h) => [hw - 0.012, c * r - n * h, n * r + c * h];
        carQuadUp(mb, P(-0.03, -0.035), P(S.rim, -0.028), P(S.rim, 0.028), P(-0.03, 0.035));
      }
      mb.pop();
    } else carWheel(mb, null, S.wheel || tcStyle, S.R, S.rim, hw, true);
    if (!(i & 1)) mb.pop();
    mb.pop();
    for (let v = v0; v < mb.nv; v++) mb.u8[v * VSTRIDE + 30] = i + 1;
  }
  return mb;
}
const carQuadUp = (mb, a, b, c, d) => mb.quad(...a, ...b, ...c, ...d);
// lit roof sign
function tcSign(mb, y) {
  const x = 0.065,
    y0 = y + 0.022,
    y1 = y + 0.135,
    z = 0.22,
    t = CAT_TAXI,
    c = -0.2;
  CMAT.black(mb);
  mb.box(c, y + 0.008, 0, 0.16, 0.03, 0.46);
  mb.mat(CM.DECAL, 2).color(1, 1, 1);
  for (const s of [1, -1])
    mb.quad(c + s * x, y0, s * z, c + s * x, y0, -s * z, c + s * 0.04, y1, -s * z, c + s * 0.04, y1, s * z, t[0], t[3], t[2], t[1]);
  CMAT.gloss(mb);
  mb.quad(c - 0.04, y1, z, c + 0.04, y1, z, c + 0.04, y1, -z, c - 0.04, y1, -z);
  for (const s of [1, -1]) mb.quad(c - s * x, y0, s * z, c + s * x, y0, s * z, c + s * 0.04, y1, s * z, c - s * 0.04, y1, s * z);
}

const TC_TAXI = TC_ALL.length; // mesh index of the sedan with the roof sign
const TCARS = {
  types: TC_ALL.map((S, i) => {
    return {
      name: S.name.length < 6 ? S.name : S.key,
      halfL: Math.max(...S.nose.map(p => p[1]), ...S.tail.map(p => -p[1])),
      halfW: 0.02 + Math.max(...S.plan.map(p => p[1])),
      h: S.H || Math.max(...S.roof.map(p => p[1])),
      L: S.L,
      R: S.R,
      sport: i >= TC_SPECS.length,
      paints: S.paints,
      weight: TC_WEIGHT[i] || 1,
    };
  }),
  cars: [],
  near: [],
  far: [],
  farSrc: [],
  parked: null,
  queue: null,
  // near and far mesh of one type, built once
  _far(i) {
    return TCARS.farSrc[i] || (TCARS.farSrc[i] = tcMesh(i === TC_TAXI ? 1 : i, true, i === TC_TAXI));
  },
  _farMesh(i) {
    return TCARS.far[i] || (TCARS.far[i] = TCARS._far(i).upload());
  },
  _need(i) {
    TCARS._farMesh(i);
    if (!TCARS.near[i]) TCARS.near[i] = tcMesh(i === TC_TAXI ? 1 : i, false, i === TC_TAXI).upload();
  },
  // the rest is built one mesh at a time in the gaps between frames
  _idle() {
    const i = TCARS.queue.shift();
    if (i === undefined) return;
    TCARS._need(i);
    setTimeout(TCARS._idle, 60);
  },
  pool(n) {
    while (TCARS.cars.length < n) TCARS.cars.push({ slot: objSlot(), mesh: 0, on: false, fresh: true });
    if (TCARS.queue) return;
    TCARS.queue = [0, 1, 2, 3, TC_TAXI, ...CAR_LIST.map((_, i) => TC_SPECS.length + i)];
    R.drawables.push({
      draw(pass, ctx) {
        TCARS.draw(pass, ctx);
      },
    });
    if (typeof setTimeout === 'function' && !GAME.capture) setTimeout(TCARS._idle, 60);
  },
  set(k, type, r, g, b, taxi) {
    const c = TCARS.cars[k],
      S = TC_ALL[type],
      p = objParams(c.slot);
    c.mesh = taxi ? TC_TAXI : type;
    c.fresh = true;
    TCARS._need(c.mesh);
    p[0] = 0;
    p[1] = 0;
    p[2] = 1;
    p[3] = p[13] = p[14] = p[15] = 0; // no damage yet
    p[4] = r;
    p[5] = g;
    p[6] = b;
    p[7] = 1;
    p[8] = S.L / 2;
    p[9] = S.R;
    p[10] = S.track / 2;
  },
  show(k, on) {
    const c = TCARS.cars[k];
    if (!c) return;
    if (on && !c.on) c.fresh = true;
    c.on = on;
  },
  lights(k, brake, head) {
    const p = objParams(TCARS.cars[k].slot);
    p[0] = brake;
    p[2] = head;
  },
  place(k, M, spin, steer) {
    const c = TCARS.cars[k],
      m = objModel(c.slot),
      p = objParams(c.slot),
      v = objPrev(c.slot);
    v.set(c.fresh ? M : m);
    m.set(M);
    c.fresh = false;
    p[11] = spin % TAU;
    p[12] = steer;
  },
  damage(k, D) {
    damageShow(objParams(TCARS.cars[k].slot), D);
  },
  draw(pass, ctx) {
    if (ctx.kind === KIND.SHADOW && ctx.cascade === 3) return;
    const pipe = CAR_GPU.fam.pipe[ctx.kind],
      D = R.objData;
    let set = false;
    if (!pipe) return;
    for (let i = 0; i < TCARS.cars.length; i++) {
      const c = TCARS.cars[i];
      if (!c.on) continue;
      const o = c.slot * 64;
      SQ[0] = D[o + 12];
      SQ[1] = D[o + 13] + 0.8;
      SQ[2] = D[o + 14];
      SQ[3] = 3.2;
      if (!sphereQ(ctx.planes, ctx.nPlanes)) continue;
      const dx = SQ[0] - ctx.cx,
        dz = SQ[2] - ctx.cz,
        d2 = dx * dx + dz * dz;
      if (d2 > 490000 || (ctx.kind === KIND.SHADOW && d2 > 40000)) continue;
      if (!set) {
        pass.setPipeline(pipe);
        pass.setBindGroup(3, carBind());
        set = true;
      }
      const m = (d2 > 3600 ? TCARS.far : TCARS.near)[c.mesh];
      R.dyn2[0] = c.slot * 256;
      pass.setBindGroup(2, R.objBG, R.dyn2, 0, 1);
      pass.setVertexBuffer(0, m.vb);
      pass.setIndexBuffer(m.ib, 'uint32');
      pass.drawIndexed(m.count);
    }
  },
  // parked cars: list = [{ x, y, z, yaw, pitch, seed }]. the distant body of each type, one instance per car
  bakeParked(list) {
    if (!list || !list.length) return null;
    const cars = list.map(c => {
      const rng = mkRng((c.seed | 0) + 17),
        q = rng(),
        type = q < 0.33 ? 0 : q < 0.68 ? 1 : q < 0.9 ? 2 : q < 0.95 ? 3 : 4 + Math.floor(rng() * CAR_LIST.length),
        pal = TCARS.types[type].paints || CAR_PAINTS,
        rgb = type > 3 ? pal[Math.floor(rng() * pal.length)].rgb : TC_PAINTS[Math.floor(rng() * TC_PAINTS.length)],
        car = { x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch || 0, type, rgb, slot: 0, gone: false };
      solidAdd(c.x, c.z, 2.6, SOLID_PARKED, car);
      return car;
    });
    return (TCARS.parked = new ParkedSet(cars));
  },
  // hides or restores one parked car
  parkedShow(car, on) {
    car.gone = !on;
    TCARS.parked.write(car);
  },
};
// instances sorted by type and place, drawn in runs of neighbours that share a culling sphere
const PARK_FLOATS = 8, // x, y, z, heading, slope, paint
  PARK_RUN = 6,
  PARK_CELL = 90,
  PARK_FAR = 240;
class ParkedSet {
  constructor(cars) {
    const cell = c => Math.floor(c.x / PARK_CELL) * 1000 + Math.floor(c.z / PARK_CELL);
    this.cars = cars.slice().sort((a, b) => a.type - b.type || cell(a) - cell(b) || a.z - b.z);
    this.fam = mkFamily('carsParked', {
      src: 'mat_car',
      defs: { PARKED: '' },
      noCube: true,
      buffers: [
        VLAYOUT,
        {
          arrayStride: PARK_FLOATS * 4,
          stepMode: 'instance',
          attributes: [
            { shaderLocation: 5, offset: 0, format: 'float32x4' },
            { shaderLocation: 6, offset: 16, format: 'float32x4' },
          ],
        },
      ],
    });
    this.data = new Float32Array(cars.length * PARK_FLOATS);
    this.runs = [];
    this.cars.forEach((c, i) => {
      c.slot = i;
      this.fill(c);
      const r = this.runs[this.runs.length - 1];
      if (r && r.type === c.type && r.n < PARK_RUN && cell(this.cars[r.first]) === cell(c)) r.n++;
      else this.runs.push({ type: c.type, first: i, n: 1, x: 0, y: 0, z: 0, rad: 0 });
    });
    for (const r of this.runs) this.bound(r);
    this.meshes = TCARS.types.map((_, i) => (this.runs.some(r => r.type === i) ? TCARS._farMesh(i) : null));
    this.vb = mkBuf(this.data.byteLength, BU.V, this.data);
    R.drawables.push(this);
  }
  fill(c) {
    this.data.set([c.x, c.gone ? -9999 : c.y, c.z, c.yaw, c.pitch, ...c.rgb], c.slot * PARK_FLOATS);
  }
  write(c) {
    this.fill(c);
    G.dev.queue.writeBuffer(this.vb, c.slot * PARK_FLOATS * 4, this.data, c.slot * PARK_FLOATS, PARK_FLOATS);
  }
  bound(r) {
    const L = this.cars.slice(r.first, r.first + r.n);
    for (const k of ['x', 'y', 'z']) r[k] = L.reduce((s, c) => s + c[k], 0) / r.n + (k === 'y' ? 0.8 : 0);
    r.rad = 3 + Math.max(...L.map(c => Math.hypot(c.x - r.x, c.y + 0.8 - r.y, c.z - r.z)));
  }
  draw(pass, ctx) {
    const pipe = this.fam.pipe[ctx.kind],
      still = ctx.kind === KIND.SHADOW && ctx.cascade === 3; // the static map wants every car
    let type = -1,
      first = 0,
      n = 0;
    if (!pipe) return;
    for (const r of this.runs) {
      SQ[0] = r.x;
      SQ[1] = r.y;
      SQ[2] = r.z;
      SQ[3] = r.rad;
      const dx = r.x - ctx.cx,
        dz = r.z - ctx.cz,
        reach = PARK_FAR + r.rad;
      if ((!still && dx * dx + dz * dz > reach * reach) || !sphereQ(ctx.planes, ctx.nPlanes)) continue;
      if (r.type === type && first + n === r.first) {
        n += r.n;
        continue;
      }
      if (n) pass.drawIndexed(this.meshes[type].count, n, 0, 0, first);
      if (type < 0) this.begin(pass, pipe);
      if (r.type !== type) {
        type = r.type;
        pass.setVertexBuffer(0, this.meshes[type].vb);
        pass.setIndexBuffer(this.meshes[type].ib, 'uint32');
      }
      first = r.first;
      n = r.n;
    }
    if (n) pass.drawIndexed(this.meshes[type].count, n, 0, 0, first);
  }
  begin(pass, pipe) {
    pass.setPipeline(pipe);
    R.dyn2[0] = 0;
    pass.setBindGroup(2, R.objBG, R.dyn2, 0, 1);
    pass.setBindGroup(3, carBind());
    pass.setVertexBuffer(1, this.vb);
  }
}
