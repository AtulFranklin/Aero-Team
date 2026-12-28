// Race panel: position, distance left and gap, the round map, prompts, countdown and result card. Text only changes when it has to.
const RH_REACH = 260, // metres from the middle of the map to its rim
  RH_REACH_RACE = 330,
  RH_SCALE = 0.45, // pixels per metre of the drawn world
  RH_FAR = 1.5; // blips further out than this share are left out
const RH_ROAD = 'rgba(255,255,255,.5)',
  RH_WATER = 'rgba(86,150,200,.42)',
  RH_CIRCUIT = 'rgba(255,255,255,.28)',
  RH_ROUTE = '#f5b81c',
  RH_RIVAL = '#ff6b35',
  RH_FIELD = '#dfe6ee'; // cars on the circuit
const RH = { on: false, map: null, g: null, world: null, size: 0, tick: 0, text: {}, el: {} };
function raceHudInit() {
  for (const id of ['race', 'pos', 'left', 'gap', 'ask', 'big', 'dark', 'card']) RH.el[id] = $(id);
  RH.map = $('map');
  RH.g = RH.map.getContext('2d');
  raceHudSize();
  addEventListener('resize', raceHudSize);
  raceLoad();
}
function raceHudSize() {
  const dpr = devicePixelRatio || 1,
    css = Math.round(Math.min(Math.max(innerHeight * 0.21, 110), 230));
  RH.size = RH.map.width = RH.map.height = Math.round(css * dpr);
  RH.map.style.width = RH.map.style.height = css + 'px';
}
function raceHudShow(on) {
  RH.on = on;
  RH.map.style.display = on ? 'block' : 'none';
  if (on) return;
  for (const id of ['ask', 'big', 'card']) hudText(id, '');
  RH.el.race.style.display = 'none';
  hudDark(0);
}
// writes a line once, an empty one hides its box
function hudText(id, text) {
  if (RH.text[id] === text) return;
  RH.text[id] = text;
  const el = RH.el[id];
  el.textContent = text;
  if (id !== 'pos' && id !== 'left' && id !== 'gap') el.style.display = text ? 'block' : 'none';
}
function hudDark(a) {
  if (RH.text.dark === a) return;
  RH.text.dark = a;
  RH.el.dark.style.opacity = a;
}

// ---------- map ----------
// every road drawn once, the map only turns and moves this picture
function worldPicture() {
  const k = RH_SCALE,
    c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = Math.ceil((TRK.bx1 - TRK.bx0 + 80) * k);
  c.height = Math.ceil((TRK.bz1 - TRK.bz0 + 80) * k);
  g.setTransform(k, 0, 0, k, (40 - TRK.bx0) * k, (40 - TRK.bz0) * k);
  g.lineCap = g.lineJoin = 'round';
  mapWater(g);
  g.strokeStyle = RH_CIRCUIT;
  g.lineWidth = 15;
  g.beginPath();
  for (let i = 0; i <= TRK.N; i += 6) g.lineTo(TRK.x[i % TRK.N], TRK.z[i % TRK.N]);
  g.closePath();
  g.stroke();
  g.strokeStyle = RH_ROAD;
  for (const r of ROADS.list.concat(ROADS.pads)) {
    g.lineWidth = Math.max(7, r.hw * 1.35);
    g.beginPath();
    for (const p of r.pts) g.lineTo(p[0], p[2]);
    g.stroke();
  }
  for (const J of ROADS.junctions)
    for (const a of J.arms) {
      const p = linkAt(ROADS.list[a.ri], a.s);
      g.lineWidth = Math.max(7, ROADS.list[a.ri].hw * 1.35);
      g.beginPath();
      g.moveTo(J.x, J.z);
      g.lineTo(p.x, p.z);
      g.stroke();
    }
  return c;
}
function mapWater(g) {
  const [x0, z0, w0] = RIVER_LINE[0],
    far = [];
  g.fillStyle = RH_WATER;
  g.beginPath();
  g.arc(x0, z0, w0, PI / 2, PI * 1.5);
  for (let x = x0; x < TRK.bx1 + 80; x += 20) {
    riverLineQ(x, _rv);
    g.lineTo(x, _rv[0] - _rv[2]);
    far.push([x, _rv[0] + _rv[2]]);
  }
  for (const p of far.reverse()) g.lineTo(...p);
  g.fill();
}
function mapDraw() {
  const S = RH.size,
    g = RH.g,
    A = RACE,
    R = A.route,
    racing = !!R && A.st !== RS.OVER;
  if (!RH.world) RH.world = worldPicture();
  const k = S / 2 / (racing ? RH_REACH_RACE : RH_REACH);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, S, S);
  g.save();
  g.beginPath();
  g.arc(S / 2, S / 2, S / 2 - 1, 0, TAU);
  g.fillStyle = 'rgba(9,11,14,.62)';
  g.fill();
  g.clip();
  // world to map, the car points up
  const c = Math.cos(-GS.yaw - PI / 2) * k,
    s = Math.sin(-GS.yaw - PI / 2) * k;
  g.setTransform(c, s, -s, c, S / 2 - c * GS.cx + s * GS.cz, S / 2 - s * GS.cx - c * GS.cz);
  g.drawImage(RH.world, TRK.bx0 - 40, TRK.bz0 - 40, RH.world.width / RH_SCALE, RH.world.height / RH_SCALE);
  if (racing) mapRoute(g, R, k);
  mapBlips(g, k);
  g.restore();
  g.setTransform(1, 0, 0, 1, S / 2, S / 2);
  mapArrow(g, S * 0.055);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.lineWidth = Math.max(1, S * 0.008);
  g.strokeStyle = 'rgba(255,255,255,.3)';
  g.beginPath();
  g.arc(S / 2, S / 2, S / 2 - g.lineWidth, 0, TAU);
  g.stroke();
}
function mapArrow(g, r) {
  g.beginPath();
  g.moveTo(0, -r);
  g.lineTo(r * 0.72, r * 0.8);
  g.lineTo(0, r * 0.4);
  g.lineTo(-r * 0.72, r * 0.8);
  g.closePath();
  g.fillStyle = '#fff';
  g.fill();
}
// the way still to go, the next gate and the finish
function mapRoute(g, R, k) {
  const i0 = routeIdx(R, RACE.s),
    i1 = routeIdx(R, R.finish);
  g.strokeStyle = RH_ROUTE;
  g.lineWidth = 3.4 / k;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  for (let i = i0; i <= i1; i += 2) g.lineTo(R.X[i], R.Z[i]);
  g.lineTo(R.X[i1], R.Z[i1]);
  g.stroke();
  const at = (s, r, fill) => {
    g.beginPath();
    g.arc(routeVal(R, R.X, s), routeVal(R, R.Z, s), r / k, 0, TAU);
    g.fillStyle = fill;
    g.fill();
  };
  at(R.finish, 7, '#111');
  at(R.finish, 5, '#fff');
  if (RACE.gate < RACE.gates.length - 1) at(RACE.gates[RACE.gate], 4, RH_ROUTE);
}
function mapBlips(g, k) {
  const r = (RH.size * 0.034) / k,
    reach = (RH.size / 2 / k) * RH_FAR;
  const dot = (c, size, fill) => {
    if (Math.abs(c.x - GS.cx) > reach || Math.abs(c.z - GS.cz) > reach) return;
    g.beginPath();
    g.arc(c.x, c.z, size * 1.35, 0, TAU);
    g.fillStyle = '#111';
    g.fill();
    g.beginPath();
    g.arc(c.x, c.z, size, 0, TAU);
    g.fillStyle = fill;
    g.fill();
  };
  if (CIRCUIT.on && RACE.st === RS.OFF) for (const c of CIRCUIT.cars) if (c.pit !== PIT.STAND) dot(c, r * 0.75, RH_FIELD);
  for (const c of TRAFFIC.cars) if (c.live && (c.race || (RACE.st === RS.OFF && isRacer(c)))) dot(c, r, c.race ? RH_RIVAL : RH_ROUTE);
}

// ---------- texts ----------
const metres = m => (m < 10 ? m.toFixed(1) : Math.round(m)) + ' m';
const farLeft = m => (m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.ceil(m / 10) * 10 + ' m') + ' left';
function racePrompt() {
  const A = RACE;
  if (A.st === RS.RUN) {
    if (A.lost > 1.5) return 'Off the route - R puts you back';
    if (A.missed) return 'Missed a checkpoint - R puts you back';
    if (A.wrong > 1) return 'Wrong way';
    if (A.foeDone) return CAR_LIST[A.idx].name + ' has finished - bring it home';
    return '';
  }
  if (A.st !== RS.OFF) return '';
  if (A.call) return 'Honk again to race ' + CAR_LIST[A.call.type - RC_FIRST].name;
  return A.near ? 'Honk twice to race ' + CAR_LIST[A.near.type - RC_FIRST].name : '';
}
function raceBig() {
  const A = RACE;
  if (A.st === RS.COUNT && A.t >= RC_READY) return String(Math.max(1, 3 - Math.floor(A.t - RC_READY)));
  return A.st === RS.RUN && A.t < 1 ? 'GO' : '';
}
function raceCard() {
  const A = RACE;
  if (A.st !== RS.OVER) return '';
  const [won, lost] = raceRecord(A.idx),
    name = CAR_LIST[A.idx].name;
  return (
    (A.won ? 'You win' : 'You lose') +
    '\n' +
    (A.won ? 'Ahead of ' : 'Behind ') +
    name +
    ' by ' +
    metres(Math.abs(A.margin)) +
    '\n' +
    'Against this car: ' +
    won +
    ' won - ' +
    lost +
    ' lost'
  );
}
// two honks with nobody around get an answer
function honkAlone() {
  if (!RACE.lonely) return;
  RACE.lonely = false;
  uiToast(
    TRAFFIC.mode
      ? 'No racer close enough - look for the gold dots on the map'
      : 'Traffic is off, nobody to challenge - press N, or pick a rival in the menu',
  );
}
function raceHudFrame() {
  if (!RH.on) return;
  const A = RACE;
  hudDark(A.dark);
  hudText('ask', racePrompt());
  hudText('big', raceBig());
  hudText('card', raceCard());
  honkAlone();
  RH.tick++;
  if (RH.tick & 1) {
    mapDraw();
    return;
  }
  const run = A.st === RS.RUN || A.st === RS.COUNT;
  RH.el.race.style.display = run ? 'flex' : 'none';
  if (!run || RH.tick % 6) return;
  const gap = raceGap(),
    off = A.st === RS.RUN;
  hudText('pos', off ? (gap >= 0 ? '1st' : '2nd') : '');
  hudText('left', farLeft(raceLeft()));
  hudText('gap', off ? (gap >= 0 ? '+' : '-') + Math.round(Math.abs(gap)) + ' m' : '');
  RH.el.gap.style.color = gap >= 0 ? RH_ROUTE : RH_RIVAL;
}

// ---------- menu section ----------
function raceMenuInit() {
  const box = $('rivals');
  UI.rivals = CAR_LIST.map((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = 'Race the ' + c.name + ' right away';
    b.onclick = () => raceFromMenu(i);
    box.appendChild(b);
    return b;
  });
  $('b2').onclick = () => {
    raceQuit();
    uiSet(ST.JOGO);
    uiToast('Race over - nothing goes on the record');
  };
}
function raceMenuFill() {
  UI.rivals.forEach((b, i) => {
    const [won, lost] = raceRecord(i);
    b.innerHTML = CAR_LIST[i].name + '<small>' + won + ' won - ' + lost + ' lost</small>';
  });
  $('b2').style.display = UI.st === ST.PAUSA && raceOn() ? '' : 'none';
}
function raceFromMenu(i) {
  sndStart();
  if (UI.st !== ST.INICIO && !(UI.st === ST.PAUSA && UI.back === ST.JOGO)) uiDrive();
  raceQuit();
  uiSet(ST.JOGO);
  raceBegin(i, null);
}
