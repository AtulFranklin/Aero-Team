// city signs: invented shop names, street names and road signs painted on one canvas atlas
const CITY = { reg: {}, fam: null, bg: null }; // reg = atlas regions, fam and bg = shader family of everything built here
// room types of the shop shader
const ST_CAFE = 0,
  ST_BOOKS = 1,
  ST_GROCERY = 2,
  ST_FASHION = 3,
  ST_PHARMACY = 4,
  ST_SALON = 5,
  ST_GYM = 6,
  ST_OFFICE = 7,
  ST_RECORDS = 8,
  ST_FLOWERS = 9;
// [name, room, fascia colour, letter colour, font, awning]
const SHOPS = [
  ['Kettle & Crumb', ST_CAFE, '#1f3b33', '#f3e7c9', 'serif', 1],
  ['LOW TIDE COFFEE', ST_CAFE, '#17334d', '#e9f1f2', 'sans', 0],
  ['Marrow Lane Espresso', ST_CAFE, '#22201d', '#e0a04a', 'script', 1],
  ['The Copper Spoon', ST_CAFE, '#5a2a1c', '#f6d7a6', 'serif', 1],
  ['FLOUR HOUR', ST_CAFE, '#e9d9b8', '#7a3318', 'round', 1],
  ['Golden Crust Bakery', ST_CAFE, '#7c4a16', '#fbe7b4', 'script', 1],
  ['Paper Harbour Books', ST_BOOKS, '#26324a', '#f1e6cf', 'serif', 0],
  ['SECOND CHAPTER', ST_BOOKS, '#5c1f27', '#f4e4c4', 'serif', 1],
  ['GREENLEAF PHARMACY', ST_PHARMACY, '#f1f3ee', '#1a7a45', 'sans', 0],
  ['Corner Care Chemist', ST_PHARMACY, '#176a63', '#ffffff', 'sans', 0],
  ['SHARP & SONS BARBER', ST_SALON, '#141a24', '#f0ece2', 'cond', 1],
  ['Velvet Chair Salon', ST_SALON, '#6b2747', '#f8dbe4', 'script', 0],
  ['DAILY BASKET MARKET', ST_GROCERY, '#2f6b2a', '#fff3cf', 'round', 1],
  ['Orchard Row Grocer', ST_GROCERY, '#e6dcc4', '#3a5a22', 'serif', 1],
  ['KUMO RAMEN', ST_CAFE, '#15120f', '#ff5236', 'cond', 0],
  ['NOODLE ARCADE', ST_CAFE, '#8c1420', '#ffe08a', 'round', 0],
  ['Nonna Rosa Pizza', ST_CAFE, '#1d5a34', '#fdf6e6', 'script', 1],
  ['SLICE PARADE', ST_CAFE, '#c23a1e', '#fff4d8', 'round', 1],
  ['NEEDLE DROP RECORDS', ST_RECORDS, '#1b1626', '#f7c548', 'cond', 0],
  ['Fern & Petal', ST_FLOWERS, '#e4e8da', '#2f5c3c', 'script', 1],
  ['ALDERMOOR BANK', ST_OFFICE, '#152a44', '#dfe6ee', 'serif', 0],
  ['IRONSIDE GYM', ST_GYM, '#17191c', '#f4cf2a', 'cond', 0],
  ['Linen & Thread', ST_FASHION, '#d9d2c4', '#2b2824', 'serif', 0],
  ['NORTHWAY OUTFITTERS', ST_FASHION, '#2e3a2c', '#e9dfc4', 'cond', 0],
  ['STUDIO VANE', ST_FASHION, '#101113', '#f5f5f3', 'thin', 0],
  ['Sole District Shoes', ST_FASHION, '#7e2f22', '#f7ead6', 'sans', 0],
  ['PIXEL REPAIR', ST_RECORDS, '#103b5c', '#7fe3ff', 'round', 0],
  ['VOLT AUDIO', ST_RECORDS, '#1a1a1c', '#ff8a1e', 'cond', 0],
  ['Tin Robot Toys', ST_GROCERY, '#e2a11c', '#7a1c14', 'round', 1],
  ['SPOKE & CHAIN CYCLES', ST_RECORDS, '#243c3a', '#f2efe4', 'cond', 0],
  ['Clearview Optics', ST_PHARMACY, '#e8ecee', '#14486b', 'thin', 0],
  ['EMBER JEWELLERS', ST_FASHION, '#0f1f1c', '#e7c77a', 'serif', 0],
  ['Paws Corner', ST_GROCERY, '#2a6f8a', '#fff2d6', 'round', 1],
  ['BUBBLE LAUNDRETTE', ST_GYM, '#cfe4ea', '#1c5d86', 'round', 0],
  ['GALLERY NINE', ST_OFFICE, '#f2f1ed', '#1b1b1b', 'thin', 0],
  ['The Brass Fox', ST_CAFE, '#1c2b20', '#e2b456', 'serif', 0],
  ['BLUE LANTERN BAR', ST_CAFE, '#0e1a33', '#6fc0ff', 'cond', 0],
  ['Casa Lima Tacos', ST_CAFE, '#e06a1c', '#fff6dc', 'round', 1],
  ['SAKANA SUSHI', ST_CAFE, '#f0ece2', '#b01c1c', 'cond', 0],
  ['Haddon Street Deli', ST_GROCERY, '#7a1d1d', '#fbeccb', 'serif', 1],
  ['BOLT & TIMBER HARDWARE', ST_GROCERY, '#31415a', '#f6d34a', 'cond', 0],
  ['Jasmine Tea House', ST_CAFE, '#33513f', '#f4eccf', 'script', 1],
  ['OAK & LOOM', ST_OFFICE, '#3b2a1e', '#eadfc8', 'thin', 0],
  ['Mister Button Tailor', ST_FASHION, '#20304a', '#e8d9b0', 'serif', 1],
];
// yards and mills of the foundry quarter
const WORKS = ['KESTREL FREIGHT', 'HOLLOW STEELWORKS', 'TIDEMARK TIMBER', 'ORRIN & PIKE MOTORS', 'LOWFIELD COLD STORE', 'QUARRY LANE BREWERY'];
const streetNames = () => [...new Set([...CITY_NS, ...CITY_EW].map(q => q[4]).concat(SUB_STREETS.map(q => q[0])))];
const FONTS = {
  sans: s => `700 ${s}px "Avenir Next","Helvetica Neue",Helvetica,Arial,sans-serif`,
  thin: s => `500 ${s}px "Avenir Next","Gill Sans","Helvetica Neue",Arial,sans-serif`,
  serif: s => `700 ${s}px Didot,Baskerville,Georgia,"Times New Roman",serif`,
  script: s => `italic 700 ${s}px "Snell Roundhand","Brush Script MT",Georgia,cursive`,
  cond: s => `800 ${s}px "Avenir Next Condensed","DIN Condensed","Arial Narrow",Arial,sans-serif`,
  round: s => `800 ${s}px "Arial Rounded MT Bold","Chalkboard SE","Trebuchet MS",Verdana,sans-serif`,
};
const ATLAS_W = 2048,
  ATLAS_H = 4096;
const hexLin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));

function cityAtlasBuild() {
  const c = document.createElement('canvas');
  c.width = ATLAS_W;
  c.height = ATLAS_H;
  const g = c.getContext('2d', { willReadFrequently: true }),
    cut = [];
  const reg = (name, x, y, w, h) => {
    CITY.reg[name] = [(x + 1) / ATLAS_W, (y + 1) / ATLAS_H, (x + w - 1) / ATLAS_W, (y + h - 1) / ATLAS_H];
  };
  const text = (t, x, y, w, h, font, size, fill) => {
    let s = size;
    g.font = FONTS[font](s);
    const m = g.measureText(t).width || 1;
    if (m > w) s *= w / m;
    g.font = FONTS[font](s);
    g.fillStyle = fill;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t, x + w / 2, y + h / 2 + s * 0.04);
  };
  const panel = (name, x, y, w, h, bg, line, inset) => {
    g.fillStyle = bg;
    g.fillRect(x, y, w, h);
    if (line) {
      g.strokeStyle = line;
      g.lineWidth = inset || 5;
      g.strokeRect(x + 8, y + 8, w - 16, h - 16);
    }
    reg(name, x, y, w, h);
  };
  // shop lettering on clear ground: the wall colour comes from the mesh
  SHOPS.forEach((s, i) => {
    const x = (i % 3) * 682,
      y = Math.floor(i / 3) * 88;
    text(s[0], x + 14, y, 654, 88, s[4], 66, s[3]);
    reg('f' + i, x, y, 682, 88);
    cut.push([x, y, 682, 88, s[3]]);
    const bx = (i % 16) * 128,
      by = 1324 + Math.floor(i / 16) * 128;
    bladeIcon(g, s, bx, by);
    reg('b' + i, bx, by, 128, 128);
    cut.push([bx, by, 128, 128, s[3]]);
  });
  WORKS.forEach((t, i) => {
    const x = (i % 3) * 682,
      y = 1712 + Math.floor(i / 3) * 56;
    panel('w' + i, x, y, 682, 56, ['#16324a', '#5a1c18', '#20382a'][i % 3]);
    text(t, x + 20, y, 642, 56, 'cond', 46, '#f0ece0');
  });
  streetNames().forEach((t, i) => {
    const x = (i % 6) * 340,
      y = 2990 + Math.floor(i / 6) * 48;
    panel('st:' + t, x, y, 340, 48, '#12502f', '#f2f2ee', 3);
    text(t, x + 16, y, 308, 48, 'sans', 32, '#f7f7f2');
  });
  roadSigns(g, panel, text);
  billboards(g, panel, text);
  posters(g, panel, text);
  const im = g.getImageData(0, 0, ATLAS_W, ATLAS_H),
    d = im.data;
  // bleed the letter colour into the clear pixels so mips keep clean edges
  for (const [x, y, w, h, hex] of cut) {
    const rgb = [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16));
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const o = (j * ATLAS_W + i) * 4;
        if (d[o + 3] < 250) {
          d[o] = rgb[0];
          d[o + 1] = rgb[1];
          d[o + 2] = rgb[2];
        }
      }
  }
  const tex = mkTex(ATLAS_W, ATLAS_H, 'rgba8unorm-srgb', TU.RT | TU.TB | TU.CD, { mipLevelCount: 7 });
  G.dev.queue.writeTexture({ texture: tex }, d, { bytesPerRow: ATLAS_W * 4 }, [ATLAS_W, ATLAS_H]);
  genMips(tex, 'rgba8unorm-srgb');
  return tex;
}
// small pictogram for the hanging sign, by room type
function bladeIcon(g, s, x, y) {
  g.save();
  g.translate(x + 64, y + 64);
  g.strokeStyle = g.fillStyle = s[3];
  g.lineWidth = 7;
  g.lineCap = g.lineJoin = 'round';
  const path = (...p) => {
      g.beginPath();
      p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
      g.stroke();
    },
    ring = (cx, cy, r, fill) => {
      g.beginPath();
      g.arc(cx, cy, r, 0, TAU);
      fill ? g.fill() : g.stroke();
    };
  g.beginPath();
  g.arc(0, 0, 57, 0, TAU);
  g.lineWidth = 3;
  g.stroke();
  g.lineWidth = 7;
  switch (s[1]) {
    case ST_CAFE:
      g.beginPath();
      g.moveTo(-28, -8);
      g.lineTo(-22, 26);
      g.lineTo(14, 26);
      g.lineTo(20, -8);
      g.closePath();
      g.fill();
      ring(24, 6, 10);
      path([-12, -36], [-8, -20]);
      path([4, -36], [8, -20]);
      break;
    case ST_BOOKS:
      path([0, 26], [-34, 18], [-34, -22], [0, -14], [34, -22], [34, 18], [0, 26], [0, -14]);
      break;
    case ST_GROCERY:
      path([-34, -10], [34, -10], [24, 28], [-24, 28], [-34, -10]);
      path([-16, -10], [-6, -36], [6, -36], [16, -10]);
      break;
    case ST_FASHION:
      path([-32, 20], [0, -8], [32, 20], [-32, 20]);
      g.beginPath();
      g.arc(0, -20, 10, PI, PI * 2.4);
      g.stroke();
      break;
    case ST_PHARMACY:
      g.fillRect(-10, -32, 20, 64);
      g.fillRect(-32, -10, 64, 20);
      break;
    case ST_SALON:
      ring(-16, 22, 10);
      ring(16, 22, 10);
      path([-10, 14], [18, -34]);
      path([10, 14], [-18, -34]);
      break;
    case ST_GYM:
      path([-22, 0], [22, 0]);
      g.lineWidth = 12;
      path([-28, -18], [-28, 18]);
      path([28, -18], [28, 18]);
      break;
    case ST_OFFICE:
      path([-32, 28], [32, 28]);
      path([-34, -12], [0, -34], [34, -12], [-34, -12]);
      for (const u of [-20, 0, 20]) path([u, -4], [u, 20]);
      break;
    case ST_RECORDS:
      ring(0, 0, 36);
      ring(0, 0, 20);
      ring(0, 0, 7, true);
      break;
    default:
      for (let k = 0; k < 6; k++) ring(Math.cos((k * TAU) / 6) * 18, Math.sin((k * TAU) / 6) * 18 - 4, 11, true);
      path([0, 14], [0, 40]);
  }
  g.restore();
}
function roadSigns(g, panel, text) {
  const Y = 1830,
    big = (name, i, a, b, y = Y) => {
      const x = i * 512;
      panel(name, x, y, 512, 170, '#0f5a36', '#f4f4f0', 6);
      text(a, x + 24, y + 14, 464, 84, 'sans', 62, '#ffffff');
      text(b, x + 24, y + 92, 464, 56, 'sans', 38, '#ffffff');
    };
  big('gCity', 0, 'DOWNTOWN', 'CITY CENTRE  ↑');
  big('gTrack', 1, 'AERO CIRCUIT', 'TRACK ACCESS  ↑');
  big('gForest', 2, 'SCENIC ROUTE', 'FOREST LOOP  ↑');
  big('gWelcome', 3, 'PORT AERO', 'PLEASE DRIVE SLOWLY');
  const HY = 3720; // highway row below the street names
  big('hwBridge', 0, 'EAST HIGHWAY', 'RIVER BRIDGE  ↑', HY);
  big('hwExitR', 1, 'DOWNTOWN', 'CITY LINK  →', HY);
  big('hwExitL', 2, 'DOWNTOWN', '←  CITY LINK', HY);
  big('hwMaple', 3, 'MAPLE RIDGE', 'FERNHILL  ↑', HY);
  const HY2 = 3900; // south highway row
  big('hwSouth', 0, 'SOUTH HIGHWAY', 'WEST LOOP  ↑', HY2);
  big('hwSouthL', 1, 'SOUTH HIGHWAY', '←  WEST LOOP', HY2);
  big('hwSouthR', 2, 'SOUTH HIGHWAY', 'EAST HWY  →', HY2);
  big('hwForest', 3, 'FOREST LOOP', 'LAKESIDE  ↑', HY2);
  // small signs, clear outside the plate shape
  const y = 2010,
    at = i => i * 170,
    disc = (i, col, r) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(at(i) + 85, y + 85, r, 0, TAU);
      g.fill();
    };
  const poly = (i, n, r, rot, col) => {
    g.fillStyle = col;
    g.beginPath();
    for (let k = 0; k < n; k++) {
      const a = rot + (k / n) * TAU;
      g.lineTo(at(i) + 85 + Math.cos(a) * r, y + 85 + Math.sin(a) * r);
    }
    g.fill();
  };
  panel('stop', at(0), y, 170, 170, '#b3141b');
  poly(0, 8, 84, PI / 8, '#f4f4f0');
  poly(0, 8, 78, PI / 8, '#b3141b');
  text('STOP', at(0) + 18, y, 134, 170, 'cond', 62, '#fff');
  panel('s50', at(1), y, 170, 170, '#c4161c');
  disc(1, '#c4161c', 84);
  disc(1, '#f6f6f2', 66);
  text('50', at(1) + 30, y, 110, 170, 'sans', 82, '#111');
  panel('s80', at(2), y, 170, 170, '#c4161c');
  disc(2, '#c4161c', 84);
  disc(2, '#f6f6f2', 66);
  text('80', at(2) + 30, y, 110, 170, 'sans', 82, '#111');
  panel('noPark', at(3), y, 170, 170, '#c4161c');
  disc(3, '#c4161c', 84);
  disc(3, '#1c3f8f', 68);
  g.strokeStyle = '#c4161c';
  g.lineWidth = 16;
  g.beginPath();
  g.moveTo(at(3) + 40, y + 40);
  g.lineTo(at(3) + 130, y + 130);
  g.stroke();
  panel('park', at(4), y, 170, 170, '#1a4aa0', '#fff', 6);
  text('P', at(4), y, 170, 170, 'sans', 128, '#fff');
  panel('bus', at(5), y, 170, 170, '#1a4aa0', '#fff', 6);
  text('BUS', at(5) + 20, y, 130, 170, 'cond', 72, '#fff');
  panel('chev', at(6), y, 170, 170, '#e2a40f');
  g.strokeStyle = '#111';
  g.lineWidth = 34;
  g.lineJoin = 'miter';
  g.beginPath();
  g.moveTo(at(6) + 48, y + 10);
  g.lineTo(at(6) + 118, y + 85);
  g.lineTo(at(6) + 48, y + 160);
  g.stroke();
  panel('fuel', at(7), y, 170, 170, '#d3271c', '#fff', 6);
  text('BRISK', at(7) + 14, y, 142, 170, 'cond', 66, '#fff');
  panel('prices', at(8), y, 170, 170, '#0c0d10');
  ['95  1.72', '98  1.89', 'D   1.64'].forEach((t, k) => text(t, at(8) + 10, y + 8 + k * 52, 150, 52, 'cond', 44, '#ffd23a'));
  panel('hotel', at(9), y, 170, 170, '#0f1c2c', '#e7c77a', 6);
  text('H', at(9), y, 170, 170, 'serif', 120, '#e7c77a');
  panel('menu', at(10), y, 170, 170, '#1c1f1c', '#7a5a34', 12);
  ['today', 'soup & bread', 'iced coffee', 'plum tart'].forEach((t, k) =>
    text(t, at(10) + 20, y + 18 + k * 34, 130, 34, 'script', k ? 22 : 32, '#f1ede0'),
  );
}
function billboards(g, panel, text) {
  const ads = [
    ['LAKE HOUSE', 'weekends start here', '#1b6f8c', '#f5efd9', '#e9b04a'],
    ['NIMBUS', 'headphones with nothing in the way', '#ecd9c6', '#2a1f33', '#d3502e'],
    ['Verano Citrus', 'cold. bright. real.', '#f2b51d', '#3c5a14', '#f7f0d6'],
    ['SUMMIT RADIO', '97.4 all night', '#1a1330', '#ff5d8a', '#4fd1e0'],
    ['ATLAS TOOLS', 'built for one more job', '#c9421d', '#fff3dc', '#25272b'],
    ['OPEN AIR CINEMA', 'every friday in the park', '#12322c', '#f3d58a', '#a43a2a'],
  ];
  ads.forEach((a, i) => {
    const x = (i % 3) * 682,
      y = 2190 + Math.floor(i / 3) * 300;
    panel('ad' + i, x, y, 682, 300, a[2]);
    g.save();
    g.beginPath();
    g.rect(x, y, 682, 300);
    g.clip();
    g.fillStyle = a[4];
    if (i % 3 === 0)
      for (let k = 0; k < 5; k++) {
        g.globalAlpha = 0.35 + k * 0.13;
        g.beginPath();
        g.moveTo(x + 300 + k * 60, y + 300);
        g.quadraticCurveTo(x + 480 + k * 40, y + 60 + k * 40, x + 720, y + 130 + k * 36);
        g.lineTo(x + 720, y + 300);
        g.fill();
      }
    else if (i % 3 === 1)
      for (let k = 0; k < 4; k++) {
        g.globalAlpha = 0.9 - k * 0.2;
        g.beginPath();
        g.arc(x + 560, y + 150, 130 - k * 30, 0, TAU);
        g.fillStyle = k & 1 ? a[2] : a[4];
        g.fill();
      }
    else
      for (let k = 0; k < 7; k++) {
        g.beginPath();
        g.moveTo(x + 560, y + 150);
        g.arc(x + 560, y + 150, 190, (k * TAU) / 7, ((k + 0.5) * TAU) / 7);
        g.fill();
      }
    g.restore();
    text(a[0], x + 30, y + 60, 430, 110, i & 1 ? 'cond' : 'sans', 84, a[3]);
    text(a[1], x + 30, y + 170, 400, 50, 'thin', 34, a[3]);
  });
}
function posters(g, panel, text) {
  const p = [
    ['SALE', '-40%', '#c4161c', '#fff'],
    ['OPEN', '7 - 22', '#f3efe2', '#1c2a22'],
    ['LIVE', 'saturday', '#251a3d', '#f7c548'],
    ['NEW IN', 'spring', '#dfe6e2', '#23333a'],
    ['LUNCH', 'from 9.50', '#1f3b33', '#f3e7c9'],
    ['JAZZ', 'nights', '#0f2740', '#e2b456'],
    ['WE HIRE', 'ask inside', '#f0b429', '#1a1a1a'],
    ['CITY', 'marathon', '#0d6b7a', '#fdf6e6'],
  ];
  p.forEach((q, i) => {
    const x = i * 128,
      y = 2800;
    panel('po' + i, x, y, 128, 184, q[2]);
    text(q[0], x + 10, y + 30, 108, 60, 'cond', 52, q[3]);
    text(q[1], x + 10, y + 96, 108, 40, 'sans', 26, q[3]);
    g.fillStyle = q[3];
    g.fillRect(x + 24, y + 150, 80, 6);
  });
  panel('news', 1024, 2800, 340, 184, '#e9e6dc');
  for (let k = 0; k < 5; k++)
    for (let j = 0; j < 2; j++) {
      const x = 1034 + k * 66,
        y = 2808 + j * 88;
      g.fillStyle = ['#a3261c', '#1d4a7a', '#e0b23a', '#2c5a3a', '#4a2a5c'][(k * 2 + j) % 5];
      g.fillRect(x, y, 60, 80);
      g.fillStyle = '#f4f1e6';
      g.fillRect(x + 6, y + 6, 48, 14);
      g.fillRect(x + 6, y + 62, 30, 5);
    }
}
