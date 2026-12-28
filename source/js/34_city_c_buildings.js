// buildings: shell mesh (walls, cornices, shop glass, roofs) and a short-range detail mesh (sills, mullions, rails)
const CTM = {
  FACADE: 1,
  SHOP: 2,
  CURTAIN: 3,
  GROUND: 4,
  STONE: 5,
  PAINT: 6,
  SIGN: 7,
  SIGNAL: 8,
  GLOW: 9,
  AWNING: 10,
  WALL: 11,
  HEDGE: 12,
  WATER: 13,
  SHUTTER: 14,
  GLASS: 15,
  ROOF: 16,
};
const WALL = { BRICK: 0, STUCCO: 1, STONE: 2, CONCRETE: 3, PAINTED: 4, SIDING: 5, BATTEN: 6, METAL: 7 };
const ROOF = { SHINGLE: 0, CLAY: 1, METAL: 2 };
const WIN = { SASH: 0, WIDE: 1, ARCH: 2, LOFT: 3, FRENCH: 4, RIBBON: 5, SQUARE: 6, SMALL: 7 };
const SHOP_H = 4.4,
  PARAPET = 0.95;
// cornice 0 flat .. 3 heavy, balcony / escape = chance, cols = wall colours
const HOUSE_STYLES = [
  {
    wall: WALL.BRICK,
    win: WIN.SASH,
    bay: 2.5,
    fh: 3.25,
    cornice: 2,
    escape: 0.55,
    cols: [
      [0.2, 0.085, 0.06],
      [0.24, 0.125, 0.085],
      [0.15, 0.075, 0.06],
      [0.27, 0.185, 0.125],
    ],
  },
  {
    wall: WALL.BRICK,
    win: WIN.ARCH,
    bay: 2.7,
    fh: 3.7,
    cornice: 2,
    pilasters: 1,
    cols: [
      [0.21, 0.1, 0.07],
      [0.17, 0.105, 0.085],
      [0.32, 0.25, 0.18],
    ],
  },
  {
    wall: WALL.STONE,
    win: WIN.SASH,
    bay: 2.6,
    fh: 3.6,
    cornice: 3,
    pilasters: 1,
    cols: [
      [0.42, 0.38, 0.31],
      [0.35, 0.33, 0.3],
      [0.46, 0.43, 0.37],
    ],
  },
  {
    wall: WALL.STUCCO,
    win: WIN.FRENCH,
    bay: 2.9,
    fh: 3.35,
    cornice: 1,
    balcony: 0.8,
    cols: [
      [0.45, 0.41, 0.34],
      [0.38, 0.32, 0.27],
      [0.36, 0.36, 0.34],
      [0.5, 0.48, 0.43],
      [0.4, 0.34, 0.25],
    ],
  },
  {
    wall: WALL.BRICK,
    win: WIN.LOFT,
    bay: 4.4,
    fh: 4.0,
    cornice: 1,
    pilasters: 1,
    cols: [
      [0.18, 0.09, 0.07],
      [0.23, 0.155, 0.11],
      [0.13, 0.1, 0.09],
    ],
  },
  {
    wall: WALL.CONCRETE,
    win: WIN.RIBBON,
    bay: 3.4,
    fh: 3.5,
    cornice: 0,
    cols: [
      [0.34, 0.33, 0.315],
      [0.42, 0.41, 0.39],
      [0.24, 0.24, 0.245],
    ],
  },
  {
    wall: WALL.PAINTED,
    win: WIN.SASH,
    bay: 2.4,
    fh: 3.2,
    cornice: 2,
    escape: 0.4,
    cols: [
      [0.42, 0.41, 0.38],
      [0.16, 0.185, 0.21],
      [0.27, 0.29, 0.26],
      [0.33, 0.21, 0.17],
      [0.085, 0.09, 0.095],
    ],
  },
  {
    wall: WALL.STUCCO,
    win: WIN.SQUARE,
    bay: 3.1,
    fh: 3.3,
    cornice: 0,
    balcony: 0.6,
    cols: [
      [0.48, 0.47, 0.45],
      [0.29, 0.285, 0.28],
      [0.4, 0.35, 0.29],
    ],
  },
  { wall: WALL.CONCRETE, win: WIN.SQUARE, bay: 2.8, fh: 3.4, cornice: 0, glass: 1, cols: [[0.38, 0.375, 0.36]] },
  // old town: plaster fronts under steep tiled roofs
  {
    wall: WALL.STUCCO,
    win: WIN.SASH,
    bay: 2.3,
    fh: 2.95,
    cornice: 0,
    pitched: 1,
    cols: [
      [0.47, 0.4, 0.29],
      [0.42, 0.27, 0.19],
      [0.5, 0.47, 0.4],
      [0.3, 0.36, 0.33],
      [0.46, 0.35, 0.2],
    ],
  },
];
const m4at = (x, y, z, ax, az, nx, nz) => m4basis(m4(), ax, 0, az, 0, 1, 0, nx, 0, nz, x, y, z);

// one building on its lot, local axes: x along the front, z out to the street
// s = shell, mid = cornices, signs, roof gear, t = close detail
class House {
  // terraces = list that collects the cafe fronts
  constructor(s, t, lot, mid, terraces) {
    this.s = s;
    this.m = mid || s;
    this.terraces = terraces || [];
    this.t = t;
    this.lot = lot;
    this.rnd = mkRng(Math.floor(lot.seed * 1e9));
  }
  pick(a) {
    return a[Math.floor(this.rnd() * a.length) % a.length];
  }
  build() {
    const l = this.lot,
      M = m4at(l.x, l.y === undefined ? ROADS.city.curbY : l.y, l.z, l.nz, -l.nx, l.nx, l.nz),
      R = this.rnd;
    this.st = HOUSE_STYLES[this.pick(l.looks)];
    this.col = this.pick(this.st.cols).map(v => v * (0.9 + 0.2 * R()));
    this.fh = this.st.fh;
    this.top = SHOP_H + l.floors * this.fh;
    this.H = this.top + (this.st.cornice ? 0.7 : 0.25) + (this.st.pitched ? 0 : PARAPET);
    this.seed = Math.max(0.01, R());
    this.trim =
      this.st.cornice === 3 || R() < 0.4
        ? this.col.map(v => v * 1.15 + 0.03)
        : this.pick([
            [0.42, 0.4, 0.36],
            [0.11, 0.115, 0.11],
            [0.26, 0.24, 0.215],
            [0.38, 0.36, 0.33],
          ]);
    this.push(M);
    const { w, d } = l,
      frames = [
        [0, 0, 1, 0, 0, 1, w],
        [w, 0, 0, -1, 1, 0, d],
        [w, -d, -1, 0, 0, -1, w],
        [0, -d, 0, 1, -1, 0, d],
      ];
    frames.forEach(([x, z, ax, az, nx, nz, len], k) => {
      const F = m4at(x, 0, z, ax, az, nx, nz);
      this.push(F);
      this.side(len, l.faces[k], k);
      this.pop();
    });
    if (this.st.pitched) this.tiledRoof(w, d);
    else this.roof(w, d);
    if (l.tall) this.tower(w, d, l.tall);
    this.pop();
  }
  push(M) {
    for (const b of new Set([this.s, this.m, this.t])) b.push(M);
  }
  pop() {
    for (const b of new Set([this.s, this.m, this.t])) b.pop();
  }
  // ---- primitives ----
  mat(b, id, c, a, bb, cc, alpha) {
    b.mat(id, a, bb, cc);
    b.color(c[0], c[1], c[2], alpha === undefined ? 1 : alpha);
    return b;
  }
  box(b, x0, x1, y0, y1, z0, z1) {
    b.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0);
  }
  // trim box without the back that sits in the wall
  slab(b, x0, x1, y0, y1, z0, z1) {
    b.quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, x1 - x0, y1 - y0);
    b.quad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 0, x1 - x0, z1 - z0);
    b.quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, 0, x1 - x0, z1 - z0);
    b.quad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 0, 0, z1 - z0, y1 - y0);
    b.quad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, 0, 0, z1 - z0, y1 - y0);
  }
  wallQuad(x0, x1, y0, y1, z, kind, c) {
    this.mat(this.s, CTM.WALL, c || this.col, kind === undefined ? this.st.wall : kind, 0, 0, this.seed).quad(
      x0,
      y0,
      z || 0,
      x1,
      y0,
      z || 0,
      x1,
      y1,
      z || 0,
      x0,
      y1,
      z || 0,
      x0,
      y0,
      x1,
      y1,
    );
  }
  windows(x0, x1, y0, floors, win, z) {
    const n = Math.max(1, Math.round((x1 - x0) / (win === WIN.SMALL ? 3 : this.st.bay))),
      bay = (x1 - x0) / n,
      fh = this.fh,
      y1 = y0 + floors * fh;
    this.mat(this.s, CTM.FACADE, this.col, this.st.wall | (win << 3), Math.round(bay * 20), Math.round(fh * 20), this.seed).quad(
      x0,
      y0,
      z || 0,
      x1,
      y0,
      z || 0,
      x1,
      y1,
      z || 0,
      x0,
      y1,
      z || 0,
      0,
      0,
      n,
      floors,
    );
    return { n, bay };
  }
  // ---- walls ----
  side(len, face, k) {
    const l = this.lot,
      st = this.st,
      fl = l.floors,
      y0 = SHOP_H;
    if (face === F_PARTY) {
      this.wallQuad(0, len, 0, this.H);
      return;
    }
    if (face === F_BACK) {
      this.windows(0, len, y0, fl, WIN.SMALL);
      this.wallQuad(0, len, this.top, this.H);
      this.wallQuad(0, len, 0, y0);
      this.mat(this.s, CTM.SHUTTER, [0.3, 0.32, 0.33]);
      if (k === 2 && len > 8) this.slab(this.s, len * 0.3, len * 0.3 + 2.8, 0, 2.9, 0, 0.05);
      return;
    }
    const m = 0.45,
      bays = st.glass ? this.glassFront(len, y0, fl) : this.windows(m, len - m, y0, fl, st.win);
    this.wallQuad(0, m, y0, this.H);
    this.wallQuad(len - m, len, y0, this.H);
    this.wallQuad(m, len - m, this.top, this.H);
    if (face === F_SHOP) this.shops(len, k);
    else this.homeFloor(len, bays);
    this.cornice(len, k);
    this.trimWork(len, m, bays, k);
  }
  glassFront(len, y0, fl) {
    const n = Math.round((len - 0.9) / 1.6),
      h = fl * this.fh,
      s = this.s,
      tint = this.pick([
        [0.32, 0.4, 0.46],
        [0.3, 0.38, 0.36],
        [0.4, 0.42, 0.44],
      ]);
    this.mat(s, CTM.CURTAIN, tint, 2, Math.round(((len - 0.9) / n) * 20), Math.round(this.fh * 20), this.seed).quad(
      0.45,
      y0,
      0,
      len - 0.45,
      y0,
      0,
      len - 0.45,
      y0 + h,
      0,
      0.45,
      y0 + h,
      0,
      0,
      0,
      len - 0.9,
      h,
    );
    this.mat(s, CTM.PAINT, [0.13, 0.13, 0.14], 110, 160);
    for (let f = 0; f <= fl; f++) this.slab(s, 0.3, len - 0.3, y0 + f * this.fh - 0.12, y0 + f * this.fh + 0.12, 0, 0.35);
    return null;
  }
  cornice(len, k) {
    const s = this.m,
      c = this.trim,
      y = this.H,
      e = this.st.cornice,
      l = this.lot,
      a = k === 0 && l.faces[3] >= F_HOME ? 0.5 : k === 1 ? 0.5 : 0,
      b = k === 0 && l.faces[1] >= F_HOME ? 0.5 : k === 3 ? 0.5 : 0;
    this.mat(s, CTM.STONE, c);
    this.slab(s, -a * 0.2, len + b * 0.2, y - 0.12, y + 0.06, -0.3, 0.1); // coping
    this.slab(s, -a * 0.3, len + b * 0.3, SHOP_H - 0.28, SHOP_H + 0.02, -0.3, e ? 0.22 : 0.1); // band over the shops
    if (!e) return;
    const y1 = y - 0.45,
      o = 0.25 + e * 0.12;
    this.slab(s, -a * o * 2, len + b * o * 2, y1, y1 + 0.2, 0, o);
    this.slab(s, -a * o * 1.5, len + b * o * 1.5, y1 - 0.22, y1, 0, o * 0.68);
    this.slab(s, -a * 0.2, len + b * 0.2, y1 - 0.8, y1 - 0.66, 0, 0.1);
    if (e < 2) return;
    this.mat(this.t, CTM.STONE, c);
    this.t.weight(0.35);
    for (let i = 0, n = Math.floor(len / 0.62); i < n; i++) {
      const x = ((i + 0.5) * len) / n;
      this.nub(x - 0.09, x + 0.09, y1 - 0.5, y1 - 0.22, o * 0.55);
    }
    this.t.weight(0);
  }
  // small block seen from the street only: front, underside and ends
  nub(x0, x1, y0, y1, z, z0) {
    const t = this.t,
      a = z0 || 0;
    t.quad(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z);
    t.quad(x0, y0, a, x1, y0, a, x1, y0, z, x0, y0, z);
    t.quad(x1, y0, z, x1, y0, a, x1, y1, a, x1, y1, z);
    t.quad(x0, y0, a, x0, y0, z, x0, y1, z, x0, y1, a);
  }
  // mullion: front and both cheeks
  stile(x0, x1, y0, y1, z0, z1) {
    const t = this.t;
    t.quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1);
    t.quad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1);
    t.quad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0);
  }
  // sills, lintels, pilasters, balconies, fire escape
  trimWork(len, m, bays, k) {
    const st = this.st,
      t = this.t,
      s = this.m,
      fl = this.lot.floors,
      R = this.rnd,
      fh = this.fh,
      c = this.trim;
    if (!bays) return;
    const { n, bay } = bays,
      wide =
        st.win === WIN.SASH
          ? 0.7
          : st.win === WIN.ARCH
            ? 0.74
            : st.win === WIN.WIDE
              ? 1.15
              : st.win === WIN.FRENCH
                ? 0
                : st.win === WIN.SQUARE
                  ? 1.0
                  : st.win === WIN.LOFT
                    ? bay / 2 - 0.3
                    : 0;
    const sill = st.win === WIN.LOFT ? 0.75 : st.win === WIN.SQUARE ? 0.6 : 0.82;
    t.weight(0.4);
    if (wide)
      for (let f = 0; f < fl; f++)
        for (let i = 0; i < n; i++) {
          const x = m + (i + 0.5) * bay,
            y = SHOP_H + f * fh;
          this.mat(t, CTM.STONE, c);
          this.nub(x - wide, x + wide, y + sill - 0.12, y + sill, 0.12);
          if (st.win === WIN.SASH && st.cornice > 1) this.nub(x - wide, x + wide, y + fh - 0.62, y + fh - 0.4, f === 0 ? 0.16 : 0.07);
          if (st.win === WIN.SASH && R() < 0.07) {
            this.mat(t, CTM.PAINT, [0.5, 0.5, 0.48], 130);
            this.slab(t, x - 0.33, x + 0.33, y + sill, y + sill + 0.42, 0, 0.36);
          }
        }
    t.weight(0);
    if (st.pilasters) {
      this.mat(s, CTM.STONE, st.wall === WALL.BRICK ? this.col.map(v => v * 0.9) : c);
      for (let i = 0; i <= n; i += st.win === WIN.LOFT ? 1 : 2) {
        const x = m + i * bay;
        this.slab(s, x - 0.22, x + 0.22, SHOP_H, this.H - 0.7, 0, 0.13);
      }
    }
    if (st.balcony && R() < st.balcony) {
      const every = R() < 0.5 ? 1 : 2,
        off = Math.floor(R() * 2);
      for (let f = every === 1 ? 0 : 1; f < fl; f++)
        for (let i = off; i < n; i += every) this.balcony(m + (i + 0.5) * bay, SHOP_H + f * fh, Math.min(bay - 0.5, 2.1), st.win === WIN.SQUARE);
    }
    if (st.escape && k === 0 && fl > 2 && R() < st.escape) this.fireEscape(m + (Math.floor(n / 2) + (n & 1 ? 0.5 : 0)) * bay, fl);
  }
  balcony(x, y, w, glass) {
    const s = this.m,
      t = this.t,
      z = 1.0;
    this.mat(s, CTM.STONE, this.trim);
    this.slab(s, x - w / 2, x + w / 2, y - 0.12, y + 0.04, 0, z);
    t.weight(0.35);
    if (glass) {
      this.mat(t, CTM.GLASS, [0.2, 0.25, 0.26]);
      this.box(t, x - w / 2, x + w / 2, y + 0.06, y + 1, z - 0.05, z - 0.02);
      this.mat(t, CTM.PAINT, [0.08, 0.08, 0.09], 90, 200);
      this.box(t, x - w / 2, x + w / 2, y + 1, y + 1.05, z - 0.07, z);
    } else this.railing(x - w / 2, x + w / 2, y + 0.04, 0, z);
    t.weight(0);
  }
  // iron railing around a ledge, bars every 14 cm on the front
  railing(x0, x1, y, z0, z1) {
    const t = this.t;
    this.mat(t, CTM.PAINT, [0.025, 0.026, 0.028], 110, 120);
    this.box(t, x0, x1, y + 0.95, y + 1.0, z1 - 0.05, z1);
    this.box(t, x0, x1, y + 0.08, y + 0.11, z1 - 0.04, z1 - 0.01);
    for (const x of [x0, x1 - 0.04]) this.box(t, x, x + 0.04, y + 0.95, y + 1, z0, z1);
    const bar = (x, z) => {
      t.quad(x - 0.012, y, z, x + 0.012, y, z, x + 0.012, y + 0.95, z, x - 0.012, y + 0.95, z);
    };
    for (let i = 0, n = Math.round((x1 - x0) / 0.16); i <= n; i++) bar(lerp(x0 + 0.012, x1 - 0.012, i / n), z1 - 0.02);
  }
  strut(ax, ay, az, bx, by, bz, r) {
    this.t.tube(
      [
        [ax, ay, az],
        [bx, by, bz],
      ],
      r,
      4,
    );
  }
  fireEscape(x, fl) {
    const t = this.t,
      w = 3.0,
      z = 1.05;
    t.weight(0.4);
    for (let f = 0; f < fl; f++) {
      const y = SHOP_H + f * this.fh + 0.1,
        sg = f & 1 ? -1 : 1;
      this.mat(t, CTM.PAINT, [0.03, 0.03, 0.032], 150, 90);
      this.box(t, x - w / 2, x + w / 2, y - 0.06, y, 0.05, z);
      this.railing(x - w / 2, x + w / 2, y, 0.05, z);
      for (const u of [-w / 2 + 0.1, w / 2 - 0.1]) this.strut(x + u, y - 0.75, 0.02, x + u, y - 0.06, z - 0.1, 0.02);
      if (f < fl - 1) for (const zz of [0.45, 0.95]) this.strut(x - sg * 1.0, y, zz, x + sg * 0.95, y + this.fh, zz, 0.028);
      if (f < fl - 1)
        for (let k = 1; k < 11; k++)
          this.box(
            t,
            x + sg * (-1.0 + (1.95 * k) / 11) - 0.09,
            x + sg * (-1.0 + (1.95 * k) / 11) + 0.09,
            y + (this.fh * k) / 11 - 0.015,
            y + (this.fh * k) / 11,
            0.45,
            0.95,
          );
    }
    for (const u of [-0.2, 0.2]) this.box(t, x + 1.08 + u, x + 1.12 + u, SHOP_H - 1.6, SHOP_H + 0.1, 0.78, 0.82);
    t.weight(0);
  }
  // ---- street level ----
  shops(len, k) {
    const R = this.rnd,
      s = this.m,
      y1 = SHOP_H - 0.28,
      n = Math.max(1, Math.round((len - 0.5) / 7.2)),
      door = k === 0 && !this.lot.tall && len > 12 ? 1.9 : 0,
      W = (len - 0.48 - door) / n,
      at = Math.floor(R() * (n + 1)),
      first = Math.floor(R() * SHOPS.length);
    let x = 0.24;
    const pier = u => {
      this.mat(s, CTM.STONE, this.trim);
      this.slab(s, u - 0.24, u + 0.24, 0, y1, -0.35, 0.1);
      this.slab(s, u - 0.29, u + 0.29, 0, 0.42, -0.35, 0.15);
    };
    for (let i = 0; i <= n; i++) {
      if (door && i === at) {
        pier(x);
        this.lobby(x, x + door);
        x += door;
      }
      pier(x);
      if (i < n) {
        this.shop(x + 0.24, W - 0.48, (first + i * 13) % SHOPS.length); // neighbours always differ
        x += W;
      }
    }
  }
  shop(x, W, idx) {
    const s = this.s,
      t = this.t,
      R = this.rnd,
      S = SHOPS[idx],
      bg = hexLin(S[2]),
      type = S[1],
      h = 3.15,
      sill = type === ST_CAFE || type === ST_FASHION || type === ST_OFFICE ? 0.28 : 0.5,
      zg = -0.28,
      seed = Math.floor(R() * 255),
      wc = Math.round(W * 10);
    const frame = lerp(0.03, 0.09, R()),
      fc = R() < 0.55 ? [frame, frame, frame * 1.05] : bg.map(v => v * 0.8 + 0.01),
      glass = () => this.mat(s, CTM.SHOP, [1, 1, 1], type, wc, seed);
    if (R() < 0.06) {
      this.mat(s, CTM.SHUTTER, [0.24, 0.27, 0.3]);
      s.quad(x, 0, zg, x + W, 0, zg, x + W, h, zg, x, h, zg, 0, 0, W, h);
      this.fascia(x, W, idx, bg, 0);
      return;
    }
    // door sits back in a small porch
    const dw = 1.15,
      dz = -1.15,
      dx = this.pick([0.35, (W - dw) / 2, W - dw - 0.35]),
      a = x + dx - 0.12,
      b = x + dx + dw + 0.12;
    const pane = (x0, x1, y0, y1, z) => {
      glass();
      s.quad(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z, x0 - x, y0, x1 - x, y1);
    };
    for (const [p, q] of [
      [x, a],
      [b, x + W],
    ]) {
      if (q - p < 0.3) {
        this.mat(s, CTM.PAINT, fc, 120);
        s.quad(p, 0, zg, q, 0, zg, q, h, zg, p, h, zg);
        continue;
      }
      pane(p, q, sill, h, zg);
      this.mat(
        s,
        CTM.PAINT,
        bg.map(v => v * 0.85),
        130,
      );
      this.slab(s, p, q, 0, sill, zg - 0.05, zg + 0.1);
      this.mat(t, CTM.PAINT, fc, 90, 60);
      t.weight(0.3);
      const m = Math.max(1, Math.round((q - p) / 1.7));
      for (let i = 0; i <= m; i++) {
        const u = clamp(lerp(p, q, i / m), p + 0.035, q - 0.035);
        this.stile(u - 0.035, u + 0.035, sill, h, zg, zg + 0.07);
      }
      this.nub(p, q, 2.42, 2.49, zg + 0.06, zg);
      this.slab(t, p, q, sill, sill + 0.06, zg, zg + 0.13);
      t.weight(0);
      if (R() < 0.4 && q - p > 1.4) {
        const r = CITY.reg['po' + Math.floor(R() * 8)] || [0, 0, 0, 0],
          u = lerp(p + 0.2, q - 0.9, R()),
          ph = 0.86;
        this.mat(t, CTM.SIGN, bg, 0);
        t.weight(0.3);
        t.quad(u, 1.0, zg + 0.012, u + 0.6, 1.0, zg + 0.012, u + 0.6, 1.0 + ph, zg + 0.012, u, 1.0 + ph, zg + 0.012, r[0], r[3], r[2], r[1]);
        t.weight(0);
      }
    }
    // porch: side glass, ceiling, door
    this.mat(s, CTM.PAINT, fc, 110);
    s.quad(a, 0, zg, a, 0, dz, a, sill, dz, a, sill, zg);
    s.quad(b, 0, dz, b, 0, zg, b, sill, zg, b, sill, dz);
    s.quad(a, h, dz, b, h, dz, b, h, zg, a, h, zg);
    s.quad(a, 2.5, dz, b, 2.5, dz, b, h, dz, a, h, dz);
    glass();
    s.quad(a, sill, zg, a, sill, dz, a, h, dz, a, h, zg, 0, sill, 0.9, h);
    s.quad(b, sill, dz, b, sill, zg, b, h, zg, b, h, dz, 0, sill, 0.9, h);
    pane(a, b, 0.12, 2.5, dz);
    this.mat(t, CTM.PAINT, fc, 90, 40);
    t.weight(0.3);
    for (const u of [a, a + 0.12, b - 0.12, b]) this.box(t, u - 0.04, u + 0.04, 0, 2.5, dz, dz + 0.07);
    this.box(t, a, b, 0, 0.16, dz, dz + 0.06);
    this.box(t, a, b, 2.42, 2.54, dz, dz + 0.08);
    this.mat(t, CTM.PAINT, [0.55, 0.45, 0.25], 60, 230);
    this.box(t, b - 0.24, b - 0.2, 0.85, 1.45, dz + 0.1, dz + 0.14);
    t.weight(0);
    this.mat(s, CTM.STONE, this.trim);
    s.quad(x, h, zg, x + W, h, zg, x + W, SHOP_H - 0.28, zg, x, SHOP_H - 0.28, zg);
    s.quad(x, h, zg, x, h, 0, x + W, h, 0, x + W, h, zg);
    this.fascia(x, W, idx, bg, 1);
    if (S[5] && R() < 0.75) this.awning(x, W, bg, S);
    if (R() < 0.6) this.blade(x + (R() < 0.5 ? 0.1 : W - 0.1), idx, bg);
    if (type === ST_CAFE && !this.lot.tall && R() < 0.7) this.terraces.push({ m: Float32Array.from(this.s.xf), x, W, col: bg });
  }
  // sign band, lettering glows when the shop is open
  fascia(x, W, idx, bg, open) {
    const s = this.m,
      r = CITY.reg['f' + idx] || [0, 0, 0, 0],
      y0 = 3.2,
      y1 = 4.02,
      z = 0.17,
      w = Math.min(5.1, W - 0.3),
      h = (w * 88) / 682,
      c = x + W / 2,
      y = (y0 + y1 - h) / 2;
    this.mat(s, CTM.PAINT, bg, 100);
    this.slab(s, x, x + W, y0, y1, -0.28, z);
    this.mat(s, CTM.SIGN, bg, open ? 62 : 6, 0);
    s.quad(c - w / 2, y, z + 0.012, c + w / 2, y, z + 0.012, c + w / 2, y + h, z + 0.012, c - w / 2, y + h, z + 0.012, r[0], r[3], r[2], r[1]);
    this.mat(
      this.t,
      CTM.PAINT,
      bg.map(v => v * 0.6 + 0.03),
      80,
      60,
    );
    this.t.weight(0.3);
    this.slab(this.t, x - 0.02, x + W + 0.02, y1, y1 + 0.07, 0, z + 0.07);
    this.slab(this.t, x - 0.02, x + W + 0.02, y0 - 0.05, y0, 0, z + 0.04);
    this.t.weight(0);
  }
  awning(x, W, bg, S) {
    const s = this.m,
      y0 = 3.18,
      y1 = 2.55,
      z0 = 0.18,
      z1 = 1.45,
      a = x + 0.1,
      b = x + W - 0.1,
      v = 0.24,
      stripe = S[0].length % 2 ? 60 : 0;
    this.mat(
      s,
      CTM.AWNING,
      bg.map(q => Math.max(q, 0.02) * 1.1),
      stripe,
      0,
      0,
      1,
    );
    const both = (...p) => {
      s.quad(...p);
      const [ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, ...uv] = p;
      s.quad(bx, by, bz, ax, ay, az, dx, dy, dz, cx, cy, cz, uv[2], uv[1], uv[0], uv[3]);
    };
    both(a, y1, z1, b, y1, z1, b, y0, z0, a, y0, z0, 0, 0, b - a, 1.4);
    both(a, y1 - v, z1, b, y1 - v, z1, b, y1, z1, a, y1, z1, 0, 0, b - a, v);
    for (const u of [a, b]) {
      const i = s.v(u, y1, z1, u === a ? -1 : 1, 0, 0, 0, 0),
        j = s.v(u, y0, z0, u === a ? -1 : 1, 0, 0, 0, 0),
        k = s.v(u, y1, z0, u === a ? -1 : 1, 0, 0, 0, 0);
      s.tri(i, j, k);
      s.tri(i, k, j);
    }
  }
  // hanging sign, readable from both ways along the street
  blade(x, idx, bg) {
    const s = this.m,
      r = CITY.reg['b' + idx] || [0, 0, 0, 0],
      y = 3.35,
      h = 0.8,
      z0 = 0.28,
      z1 = z0 + h,
      e = 0.05;
    this.mat(s, CTM.SIGN, bg, 70, 12);
    s.quad(x + e, y, z1, x + e, y, z0, x + e, y + h, z0, x + e, y + h, z1, r[0], r[3], r[2], r[1]);
    s.quad(x - e, y, z0, x - e, y, z1, x - e, y + h, z1, x - e, y + h, z0, r[0], r[3], r[2], r[1]);
    this.mat(s, CTM.PAINT, [0.03, 0.03, 0.03], 100, 150);
    s.quad(x - e, y, z1, x + e, y, z1, x + e, y + h, z1, x - e, y + h, z1);
    s.quad(x - e, y, z0, x + e, y, z0, x + e, y, z1, x - e, y, z1);
    s.quad(x - e, y + h, z1, x + e, y + h, z1, x + e, y + h, z0, x - e, y + h, z0);
    this.slab(s, x - 0.03, x + 0.03, y + h, y + h + 0.06, 0, z1);
  }
  // street door to the flats above
  lobby(x0, x1) {
    const s = this.s,
      a = x0 + 0.24,
      b = x1 - 0.24,
      z = -0.7,
      c = this.pick([
        [0.05, 0.12, 0.09],
        [0.2, 0.03, 0.03],
        [0.04, 0.06, 0.12],
        [0.1, 0.06, 0.035],
      ]);
    this.mat(s, CTM.STONE, this.trim);
    s.quad(a, 0, 0, a, 0, z, a, 3.3, z, a, 3.3, 0);
    s.quad(b, 0, z, b, 0, 0, b, 3.3, 0, b, 3.3, z);
    s.quad(a, 3.3, z, b, 3.3, z, b, 3.3, 0, a, 3.3, 0);
    this.slab(s, x0, x1, 3.3, SHOP_H - 0.28, -0.7, 0.12);
    this.mat(s, CTM.PAINT, c, 60, 0, 120);
    s.quad(a, 0, z, b, 0, z, b, 2.3, z, a, 2.3, z);
    this.mat(s, CTM.GLOW, [1, 0.78, 0.5], 58);
    s.quad(a, 2.36, z, b, 2.36, z, b, 3.1, z, a, 3.1, z);
    this.mat(
      this.t,
      CTM.PAINT,
      c.map(v => v * 0.6),
      60,
    );
    this.t.weight(0.3);
    for (const [u, v] of [
      [0.3, 1.05],
      [1.25, 2.1],
    ])
      for (const w of [0.12, 0.54]) this.slab(this.t, lerp(a, b, w), lerp(a, b, w + 0.34), u, v, z, z + 0.03);
    this.t.weight(0);
    this.mat(s, CTM.STONE, [0.36, 0.35, 0.33]);
    this.slab(s, a, b, 0, 0.15, z, 0.25);
  }
  // ground floor of houses without shops: windows, stoop and door
  homeFloor(len, bays) {
    const s = this.s,
      n = bays ? bays.n : Math.max(1, Math.round(len / 3)),
      bay = (len - 0.9) / n,
      di = Math.floor(this.rnd() * n);
    this.wallQuad(0, len, 0, 0.75);
    this.mat(s, CTM.STONE, this.trim);
    this.slab(s, 0, len, 0.68, 0.82, 0, 0.08);
    const h = SHOP_H - 0.75,
      fh = this.fh;
    this.fh = h;
    for (const [a, b] of [
      [0, di],
      [di + 1, n],
    ])
      if (b > a) {
        const st = this.st.bay;
        this.st = { ...this.st, bay };
        this.windows(0.45 + a * bay, 0.45 + b * bay, 0.75, 1, this.st.win === WIN.FRENCH ? WIN.SASH : this.st.win);
        this.st = { ...this.st, bay: st };
      }
    this.fh = fh;
    this.wallQuad(0, 0.45, 0.75, SHOP_H);
    this.wallQuad(len - 0.45, len, 0.75, SHOP_H);
    const x = 0.45 + di * bay,
      c = x + bay / 2,
      dc = this.pick([
        [0.04, 0.09, 0.07],
        [0.25, 0.04, 0.03],
        [0.05, 0.08, 0.16],
        [0.35, 0.24, 0.06],
      ]);
    this.wallQuad(x, c - 0.62, 0.75, SHOP_H);
    this.wallQuad(c + 0.62, x + bay, 0.75, SHOP_H);
    this.wallQuad(c - 0.62, c + 0.62, 3.3, SHOP_H);
    this.mat(s, CTM.PAINT, dc, 50, 0, 140);
    s.quad(c - 0.62, 0.75, 0.01, c + 0.62, 0.75, 0.01, c + 0.62, 2.95, 0.01, c - 0.62, 2.95, 0.01);
    this.mat(s, CTM.GLOW, [1, 0.8, 0.55], 50);
    s.quad(c - 0.62, 2.95, 0.01, c + 0.62, 2.95, 0.01, c + 0.62, 3.3, 0.01, c - 0.62, 3.3, 0.01);
    this.mat(s, CTM.STONE, this.trim);
    this.slab(s, c - 0.85, c - 0.62, 0.75, 3.45, 0, 0.16);
    this.slab(s, c + 0.62, c + 0.85, 0.75, 3.45, 0, 0.16);
    this.slab(s, c - 1, c + 1, 3.4, 3.65, 0, 0.4);
    this.mat(s, CTM.STONE, [0.33, 0.31, 0.29]);
    for (let k = 0; k < 4; k++) this.slab(s, c - 0.95, c + 0.95, 0, 0.75 - k * 0.19, 0, 0.55 + k * 0.3);
  }
  // ---- roof ----
  roof(w, d) {
    const s = this.m,
      t = this.t,
      R = this.rnd,
      y = this.H - PARAPET,
      H = this.H,
      l = this.lot;
    this.mat(
      this.s,
      CTM.GROUND,
      this.pick([
        [0.2, 0.2, 0.2],
        [0.34, 0.33, 0.31],
        [0.13, 0.13, 0.14],
      ]),
      3,
    );
    this.s.quad(0, y, 0, w, y, 0, w, y, -d, 0, y, -d);
    // inner side and top of the parapet
    const c = this.col.map(v => v * 0.8),
      q = 0.3;
    this.mat(s, CTM.STONE, c);
    s.quad(w - q, y, -q, q, y, -q, q, H, -q, w - q, H, -q);
    s.quad(q, y, -d + q, w - q, y, -d + q, w - q, H, -d + q, q, H, -d + q);
    s.quad(q, y, -q, q, y, -d + q, q, H, -d + q, q, H, -q);
    s.quad(w - q, y, -d + q, w - q, y, -q, w - q, H, -q, w - q, H, -d + q);
    s.quad(0, H, 0, w, H, 0, w, H, -q, 0, H, -q);
    s.quad(0, H, -d + q, w, H, -d + q, w, H, -d, 0, H, -d);
    s.quad(0, H, -q, q, H, -q, q, H, -d + q, 0, H, -d + q);
    s.quad(w - q, H, -q, w, H, -q, w, H, -d + q, w - q, H, -d + q);
    if (l.tall) return;
    const spot = m => [lerp(m, w - m, R()), -lerp(m, d - m, R())];
    if (w > 6) {
      const [x, z] = spot(2.6);
      this.mat(s, CTM.STONE, c);
      this.box(s, x - 1.4, x + 1.4, y, y + 2.5, z - 1.7, z + 1.7);
      this.mat(s, CTM.PAINT, [0.12, 0.13, 0.14], 120, 80);
      this.slab(s, x - 0.45, x + 0.45, y, y + 2, z + 1.7, z + 1.74);
    }
    for (let k = 0, n = 1 + Math.floor(R() * 3); k < n; k++) {
      const [x, z] = spot(1.6),
        a = 0.6 + R() * 0.7,
        b = 0.5 + R() * 0.5,
        h = 0.8 + R() * 0.7;
      this.mat(s, CTM.PAINT, [0.42, 0.43, 0.43], 130, 120);
      this.box(s, x - a, x + a, y + 0.2, y + 0.2 + h, z - b, z + b);
      this.mat(t, CTM.PAINT, [0.05, 0.05, 0.05], 120);
      t.cyl(x, y + 0.2 + h, z, b * 0.7, y + 0.3 + h, b * 0.7, 10, false, true);
    }
    if (this.st.cornice && l.floors > 3 && R() < 0.4) {
      const [x, z] = spot(2.4);
      this.waterTank(x, y, z);
    }
    for (let k = 0; k < 3; k++) {
      const [x, z] = spot(1);
      this.mat(t, CTM.PAINT, [0.3, 0.3, 0.3], 120, 150);
      t.cyl(x, y, z, 0.09, y + 0.9 + R(), 0.09, 6, false, true);
    }
    if (l.faces[0] >= F_HOME && w > 11 && l.floors < 6 && l.floors > 2 && R() < 0.13) this.billboard(w / 2, y, -1.4);
  }
  // steep roof with its ridge along the street, dormers and chimney stacks
  tiledRoof(w, d) {
    const s = this.s,
      R = this.rnd,
      y = this.H,
      e = 0.42,
      rise = Math.min(4.6, d * 0.36 + R() * 0.8),
      m = -d / 2,
      drop = (rise * e) / (d / 2),
      clay = this.pick([
        [0.24, 0.1, 0.06],
        [0.2, 0.085, 0.055],
        [0.15, 0.1, 0.08],
        [0.1, 0.1, 0.11],
      ]),
      len = Math.hypot(d / 2 + e, rise + drop);
    this.mat(s, CTM.ROOF, clay, ROOF.CLAY);
    s.quad(0, y - drop, e, w, y - drop, e, w, y + rise, m, 0, y + rise, m, 0, 0, w, len);
    s.quad(w, y - drop, -d - e, 0, y - drop, -d - e, 0, y + rise, m, w, y + rise, m, 0, 0, w, len);
    this.mat(s, CTM.STONE, this.trim);
    s.quad(0, y - drop - 0.16, e, w, y - drop - 0.16, e, w, y - drop, e, 0, y - drop, e);
    s.quad(0, y - drop - 0.16, 0, w, y - drop - 0.16, 0, w, y - drop - 0.16, e, 0, y - drop - 0.16, e);
    this.mat(s, CTM.WALL, this.col, this.st.wall, 0, 0, this.seed);
    for (const [x, a, b] of [
      [0, -d, 0],
      [w, 0, -d],
    ]) {
      const n = x ? 1 : -1;
      s.tri(s.v(x, y, a, n, 0, 0, a, y), s.v(x, y, b, n, 0, 0, b, y), s.v(x, y + rise, m, n, 0, 0, m, y + rise));
    }
    const n = w > 7 && R() < 0.7 ? (w > 10 ? 2 : 1) : 0;
    for (let i = 0; i < n; i++) this.dormer(((i + 0.5) * w) / n, y, rise / (d / 2), clay);
    this.mat(s, CTM.WALL, [0.2, 0.09, 0.065], WALL.BRICK, 0, 0, this.seed);
    this.box(s, 0.2, 0.95, y + rise * 0.55, y + rise + 1.3, m - 0.9, m + 0.3);
  }
  dormerWall() {
    return this.st.wall;
  }
  // window under its own small gable, slope = rise per metre of the roof it sits in
  dormer(x, y, slope, clay) {
    const s = this.s,
      z = -0.7,
      y0 = y + slope * 0.7 - 0.1,
      h = 1.35,
      back = -(0.7 + (h + 0.7) / slope),
      hw = 0.7;
    this.mat(s, CTM.WALL, this.col, this.dormerWall(), 0, 0, this.seed);
    s.quad(x - hw, y0, z, x + hw, y0, z, x + hw, y0 + h, z, x - hw, y0 + h, z, 0, 0, 1.4, h);
    s.tri(s.v(x - hw, y0 + h, z, 0, 0, 1, 0, h), s.v(x + hw, y0 + h, z, 0, 0, 1, 1.4, h), s.v(x, y0 + h + 0.65, z, 0, 0, 1, 0.7, h + 0.65));
    for (const u of [-1, 1]) {
      const a = [x + u * hw, y0, z],
        b = [x + u * hw, y0, back];
      if (u > 0) s.quad(...a, ...b, b[0], y0 + h, b[2], a[0], y0 + h, a[2], 0, 0, z - back, h);
      else s.quad(...b, ...a, a[0], y0 + h, a[2], b[0], y0 + h, b[2], 0, 0, z - back, h);
    }
    this.mat(s, CTM.PAINT, [0.5, 0.49, 0.45], 110);
    s.quad(x - 0.48, y0 + 0.12, z + 0.03, x + 0.48, y0 + 0.12, z + 0.03, x + 0.48, y0 + h, z + 0.03, x - 0.48, y0 + h, z + 0.03);
    this.mat(s, CTM.GLASS, [0.06, 0.08, 0.1]);
    for (const u of [-0.21, 0.21])
      s.quad(
        x + u - 0.18,
        y0 + 0.2,
        z + 0.04,
        x + u + 0.18,
        y0 + 0.2,
        z + 0.04,
        x + u + 0.18,
        y0 + h - 0.08,
        z + 0.04,
        x + u - 0.18,
        y0 + h - 0.08,
        z + 0.04,
      );
    this.mat(s, CTM.ROOF, clay, this.st ? ROOF.CLAY : ROOF.SHINGLE);
    const y1 = y0 + h - 0.1,
      y2 = y0 + h + 0.7;
    s.quad(x + hw + 0.15, y1, z + 0.18, x + hw + 0.15, y1, back, x, y2, back, x, y2, z + 0.18, 0, 0, z - back, 1.1);
    s.quad(x - hw - 0.15, y1, back, x - hw - 0.15, y1, z + 0.18, x, y2, z + 0.18, x, y2, back, 0, 0, z - back, 1.1);
  }
  waterTank(x, y, z) {
    const s = this.m,
      r = 1.35,
      y0 = y + 2.3;
    this.mat(s, CTM.PAINT, [0.05, 0.05, 0.055], 130, 120);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      this.box(s, x + a - 0.07, x + a + 0.07, y, y0, z + b - 0.07, z + b + 0.07);
    this.box(s, x - 1.25, x + 1.25, y0 - 0.15, y0, z - 1.25, z + 1.25);
    this.mat(s, CTM.SHUTTER, [0.16, 0.1, 0.065]);
    s.cyl(x, y0, z, r, y0 + 2.7, r * 0.96, 14, false, false);
    this.mat(s, CTM.PAINT, [0.1, 0.095, 0.09], 170);
    s.cyl(x, y0 + 2.7, z, r * 1.08, y0 + 3.7, 0.05, 14, true, false);
  }
  billboard(x, y, z) {
    const s = this.m,
      r = CITY.reg['ad' + Math.floor(this.rnd() * 6)] || [0, 0, 0, 0],
      w = 8.2,
      h = (w * 300) / 682,
      y0 = y + 2.2;
    this.mat(s, CTM.PAINT, [0.09, 0.09, 0.1], 130, 100);
    for (const u of [-3.2, 0, 3.2]) {
      this.box(s, x + u - 0.09, x + u + 0.09, y, y0 + h, z - 0.35, z - 0.17);
    }
    this.box(s, x - w / 2 - 0.12, x + w / 2 + 0.12, y0 - 0.12, y0 + h + 0.12, z - 0.17, z);
    this.mat(s, CTM.SIGN, [0, 0, 0], 26);
    s.quad(x - w / 2, y0, z + 0.01, x + w / 2, y0, z + 0.01, x + w / 2, y0 + h, z + 0.01, x - w / 2, y0 + h, z + 0.01, r[0], r[3], r[2], r[1]);
  }
  // ---- towers on top of a podium ----
  tower(w, d, h) {
    const kind = Math.floor(this.rnd() * 3),
      y = this.H - PARAPET,
      m = this.lot.faces[0] === F_BACK ? 1 : 5,
      B = [m, -d + m, w - m, -m];
    if (kind === 0) this.slabTower(B, y, h);
    else if (kind === 1) this.stoneTower(B, y, h);
    else this.facetTower(B, y, h);
  }
  ringQuads(B, y0, y1, fn) {
    const [x0, z0, x1, z1] = B;
    fn(x0, z1, x1, z1, x1 - x0, y0, y1);
    fn(x1, z1, x1, z0, z1 - z0, y0, y1);
    fn(x1, z0, x0, z0, x1 - x0, y0, y1);
    fn(x0, z0, x0, z1, z1 - z0, y0, y1);
  }
  curtain(tint, style) {
    return (ax, az, bx, bz, len, y0, y1) => {
      const n = Math.max(2, Math.round(len / 1.5)),
        f = Math.round((y1 - y0) / 3.8);
      this.mat(this.s, CTM.CURTAIN, tint, style, Math.round((len / n) * 20), Math.round(((y1 - y0) / f) * 20), this.seed).quad(
        ax,
        y0,
        az,
        bx,
        y0,
        bz,
        bx,
        y1,
        bz,
        ax,
        y1,
        az,
        0,
        0,
        len,
        y1 - y0,
      );
    };
  }
  cap(B, y, c) {
    const [x0, z0, x1, z1] = B;
    this.mat(this.s, CTM.GROUND, c || [0.2, 0.2, 0.21], 3);
    this.s.quad(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0);
  }
  plant(B, y) {
    const s = this.s,
      [x0, z0, x1, z1] = B,
      cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2,
      a = (x1 - x0) * 0.3,
      b = (z1 - z0) * 0.3;
    this.mat(s, CTM.SHUTTER, [0.3, 0.31, 0.33]);
    this.box(s, cx - a, cx + a, y, y + 4, cz - b, cz + b);
    this.mat(s, CTM.PAINT, [0.4, 0.4, 0.41], 130, 120);
    this.box(s, cx - a * 0.5, cx + a * 0.4, y + 4, y + 5.4, cz - b * 0.4, cz + b * 0.5);
  }
  spire(x, y, z, h) {
    const s = this.s;
    this.mat(s, CTM.PAINT, [0.5, 0.52, 0.54], 90, 200);
    s.cyl(x, y, z, 0.5, y + h, 0.08, 8, false, true);
    this.mat(s, CTM.GLOW, [1, 0.12, 0.06], 210);
    s.cyl(x, y + h, z, 0.22, y + h + 0.5, 0.22, 6, true, true);
  }
  slabTower(B, y, h) {
    const s = this.s,
      R = this.rnd,
      tint = this.pick([
        [0.34, 0.45, 0.55],
        [0.3, 0.42, 0.44],
        [0.42, 0.46, 0.5],
        [0.46, 0.4, 0.32],
      ]),
      cuts = h > 110 ? [0.55, 0.85, 1] : [0.8, 1];
    let b = B.slice(),
      y0 = y;
    cuts.forEach((c, i) => {
      const y1 = y + h * c;
      this.ringQuads(b, y0, y1, this.curtain(tint, 0));
      this.cap(b, y1);
      this.mat(s, CTM.PAINT, [0.16, 0.17, 0.19], 100, 170);
      for (const [x, z] of [
        [b[0], b[1]],
        [b[2], b[1]],
        [b[0], b[3]],
        [b[2], b[3]],
      ])
        this.box(s, x - 0.35, x + 0.35, y0, y1 + 1.2, z - 0.35, z + 0.35);
      this.box(s, b[0] - 0.3, b[2] + 0.3, y1 - 0.5, y1 + 0.9, b[1] - 0.3, b[1] + 0.2);
      this.box(s, b[0] - 0.3, b[2] + 0.3, y1 - 0.5, y1 + 0.9, b[3] - 0.2, b[3] + 0.3);
      this.box(s, b[0] - 0.3, b[0] + 0.2, y1 - 0.5, y1 + 0.9, b[1], b[3]);
      this.box(s, b[2] - 0.2, b[2] + 0.3, y1 - 0.5, y1 + 0.9, b[1], b[3]);
      if (i < cuts.length - 1) {
        const e = 3 + R() * 3;
        b = [b[0] + (R() < 0.6 ? e : 0), b[1] + e, b[2] - e, b[3] - (R() < 0.6 ? e : 0)];
        y0 = y1;
      }
    });
    this.plant(b, y + h);
    if (h > 140) this.spire((b[0] + b[2]) / 2, y + h + 5, (b[1] + b[3]) / 2, 24);
  }
  // masonry tower with ribs and stepped crown
  stoneTower(B, y, h) {
    const s = this.s,
      col = this.pick([
        [0.44, 0.4, 0.33],
        [0.36, 0.35, 0.33],
        [0.27, 0.19, 0.15],
      ]),
      save = [this.col, this.st, this.fh];
    this.col = col;
    this.fh = 3.6;
    let b = B.slice(),
      y0 = y;
    for (const [c, e] of [
      [0.6, 2.6],
      [0.84, 2.4],
      [1, 0],
    ]) {
      const fl = Math.max(2, Math.round((y + h * c - y0) / 3.6)),
        y1 = y0 + fl * 3.6;
      this.ringQuads(b, y0, y1, (ax, az, bx, bz, len) => {
        const ux = (bx - ax) / len,
          uz = (bz - az) / len,
          F = m4at(ax, 0, az, ux, uz, -uz, ux);
        s.push(F);
        this.st = { ...HOUSE_STYLES[2], bay: 2.9, win: WIN.SQUARE };
        const q = this.windows(0, len, y0, fl, WIN.SQUARE);
        this.mat(
          s,
          CTM.STONE,
          col.map(v => v * 1.08),
        );
        for (let i = 0; i <= q.n; i++) this.slab(s, i * q.bay - 0.28, i * q.bay + 0.28, y0, y1 + 1.4, 0, 0.42);
        this.slab(s, -0.3, len + 0.3, y1 - 0.4, y1 + 0.7, 0, 0.3);
        s.pop();
      });
      this.cap(b, y1);
      y0 = y1;
      if (e) b = [b[0] + e, b[1] + e, b[2] - e, b[3] - e];
    }
    [this.col, this.st, this.fh] = save;
    this.plant(b, y0);
    this.mat(s, CTM.GLOW, [1, 0.8, 0.5], 120);
    this.ringQuads([b[0] - 0.02, b[1] - 0.02, b[2] + 0.02, b[3] + 0.02], y0 + 0.75, y0 + 1.05, (ax, az, bx, bz, len, a, c) =>
      s.quad(ax, a, az, bx, a, bz, bx, c, bz, ax, c, az),
    );
    if (h > 120) this.spire((b[0] + b[2]) / 2, y0 + 5, (b[1] + b[3]) / 2, 18);
  }
  // eight-sided glass tower
  facetTower(B, y, h) {
    const s = this.s,
      [x0, z0, x1, z1] = B,
      c = Math.min(x1 - x0, z1 - z0) * 0.24,
      tint = this.pick([
        [0.36, 0.48, 0.56],
        [0.33, 0.44, 0.42],
      ]),
      y1 = y + h,
      P = [
        [x0 + c, z1],
        [x1 - c, z1],
        [x1, z1 - c],
        [x1, z0 + c],
        [x1 - c, z0],
        [x0 + c, z0],
        [x0, z0 + c],
        [x0, z1 - c],
      ],
      top = [],
      q = this.curtain(tint, 2);
    for (let k = 0; k < 8; k++) {
      const a = P[k],
        b = P[(k + 1) & 7];
      q(a[0], a[1], b[0], b[1], Math.hypot(b[0] - a[0], b[1] - a[1]), y, y1);
      this.mat(s, CTM.PAINT, [0.45, 0.47, 0.5], 80, 190);
      s.cyl(a[0], y, a[1], 0.22, y1 + 1.5, 0.22, 6, false, true);
    }
    this.mat(s, CTM.GROUND, [0.22, 0.22, 0.23], 3);
    for (const p of P) top.push(s.v(p[0], y1, p[1], 0, 1, 0, 0, 0));
    for (let k = 1; k < 7; k++) s.tri(top[0], top[k], top[k + 1]);
    this.plant([x0 + c, z0 + c, x1 - c, z1 - c], y1);
    if (h > 100) this.spire((x0 + x1) / 2, y1 + 5, (z0 + z1) / 2, 20);
  }
}
