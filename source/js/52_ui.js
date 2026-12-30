// Interface do jogo aberto por uma pessoa (GAME.ui): tela de início, pausa, benchmark, volta roteirizada para assistir,
// poses, teclas de ferramenta e leitura do controle. Nas ferramentas de trabalho/ (captura, poses, teste, medição) nada
// disto é ligado: sem menu, sem painel, sem som.
const ST = { INICIO: 0, JOGO: 1, PAUSA: 2, BENCH: 3, FITA: 4, RESULT: 5, POSE: 6, MAP: 7 };
const UI = { st: ST.INICIO, back: ST.JOGO, mapBack: ST.JOGO, el: null, tag: null, res: null, b0: null, b1: null, bench: null, benchN: 0, padPrev: 0, padN: 0, pose: -1, stats: false, warm: false, car: 0, swatches: [], drvBtns: [], carBtns: [], timeBtns: [], tmh: null, drvTm: 0 };
const $ = id => document.getElementById(id);
function uiDriveSet(rwd) {
  VEH.rwd = rwd ? 1 : 0;
  for (let i = 0; i < UI.drvBtns.length; i++) UI.drvBtns[i].className = i === VEH.rwd ? 'on' : '';
  if (typeof HUD !== 'undefined') HUD.K[7] = -9;
  try { localStorage.setItem('aero-drivetrain', VEH.rwd ? '1' : '0'); } catch (e) {}
  uiToast(VEH.rwd ? 'Drivetrain: RWD (rear only, loose)' : 'Drivetrain: AWD (30/70, grip)');
}
// short note at the bottom of the screen, only while driving
function uiToast(text) {
  if (UI.st !== ST.JOGO || !UI.tag) return;
  clearTimeout(UI.drvTm); UI.tag.textContent = text; UI.tag.style.display = 'block';
  UI.drvTm = setTimeout(() => { if (UI.st === ST.JOGO && UI.tag) UI.tag.style.display = 'none'; }, 1800);
}
// peak power from the torque curve, for the spec line
function carSpecLine(i) {
  const s = CAR_SPECS[i], keep = VP.tq; let kw = 0; VP.tq = s.tq;
  for (let x = 2; x <= s.redline / 1000; x += 0.1) kw = Math.max(kw, engineTorque(x) * x * 1000 / 9549);
  VP.tq = keep; return s.engine + ' - ' + Math.round(kw * 1.341 / 5) * 5 + ' hp - ' + s.m + ' kg';
}
function uiCarSet(idx, keepDrv) {
  if (raceOn() && idx !== UI.car) raceQuit();   // picked in the pause menu
  UI.car = CAR_LIST[idx] ? idx : 0;
  if (typeof carSelect === 'function') carSelect(UI.car);
  if (typeof vehicleSetCar === 'function') vehicleSetCar(UI.car);
  for (let i = 0; i < UI.carBtns.length; i++) UI.carBtns[i].className = i === UI.car ? 'on' : '';
  uiPaintUpdate();
  try { localStorage.setItem('aero-car', String(UI.car)); } catch (e) {}
  if (UI.spec) UI.spec.textContent = carSpecLine(UI.car);
  if (HUD.cg) hudLayout();   // red zone of the dial moves with the car
  if (!keepDrv) uiDriveSet(0);   // every car starts in awd, T switches
  uiToast(CAR_LIST[UI.car].name + ' - ' + carSpecLine(UI.car));
  if (typeof renderFrame === 'function' && GAME.ready && UI.st !== ST.JOGO) { if (typeof gamePose === 'function') gamePose(); renderFrame(); }
}
function uiPaintUpdate() {
  const c = carObj(); if (!c || !c.paintRGB) return;
  const pal = (c.spec && c.spec.paints) || CAR_PAINTS, pr = c.paintRGB, tp = c.topRGB;
  for (let i = 0; i < UI.swatches.length; i++) {
    const sw = UI.swatches[i]; sw.className = i === c.paintIdx ? 'on' : ''; sw.title = pal[i].name; sw.style.background = pal[i].css;
  }
  const f = FR.data; if (f) { f[FO.car2 + 1] = pr[0]; f[FO.car2 + 2] = pr[1]; f[FO.car2 + 3] = pr[2]; }
  if (c.slotBody && typeof objParams === 'function' && typeof R !== 'undefined' && R.objData) {
    const p = objParams(c.slotBody); p[4] = pr[0]; p[5] = pr[1]; p[6] = pr[2]; p[7] = 1; p[8] = tp[0]; p[9] = tp[1]; p[10] = tp[2]; p[11] = c.spec && c.spec.paints ? -2 : 0;
  }
}
function uiPaintSet(i) {
  for (const c of CAR_LIST) c.setPaint(i);
  uiPaintUpdate(); try { localStorage.setItem('aero-paint', String(carObj().paintIdx)); } catch (e) {}
}
function uiTimeUpdate() {
  if (typeof TIME === 'undefined') return;
  const idx = TIME_MODES.indexOf(TIME.mode);
  for (let i = 0; i < UI.timeBtns.length; i++) UI.timeBtns[i].className = i === idx ? 'on' : '';
  if (UI.tmh) UI.tmh.textContent = TIME.mode === 'cycle' ? 'Time of Day · ' + TIME_LABELS[0] + ' (' + timeFormat(TIME.hour) + ')' : 'Time of Day · ' + TIME_LABELS[idx < 0 ? 0 : idx];
}
function uiTimeSet(mode) {
  if (typeof timeSetMode === 'function') timeSetMode(mode, true);
  uiTimeUpdate();
  const idx = typeof TIME !== 'undefined' ? TIME_MODES.indexOf(TIME.mode) : 0;
  uiToast('Time: ' + (TIME_LABELS[idx] || mode));
  if (typeof renderFrame === 'function' && GAME.ready && UI.st !== ST.JOGO) {
    if (typeof gamePose === 'function') gamePose();
    R.cam.first = true; R.debug = 1;
    renderFrame(); R.debug = 0; renderFrame();
  }
}
function uiInit() {
  UI.el = $('ui'); UI.tag = $('tag'); UI.res = $('res'); UI.b0 = $('b0'); UI.b1 = $('b1');
  hudInit(); raceHudInit(); raceMenuInit(); uiWarmup();
  try { const p = +localStorage.getItem('aero-paint'); if (p > 0) for (const c of CAR_LIST) c.setPaint(p); } catch (e) {}
  try { const c = +localStorage.getItem('aero-car'); if (CAR_LIST[c]) UI.car = c; } catch (e) {}
  try { const t = localStorage.getItem('aero-traffic'); if (t !== null && TF_MODES[+t] !== undefined) TRAFFIC.mode = +t; } catch (e) {}
  try { const d = +localStorage.getItem('aero-drivetrain'); if (d === 0 || d === 1) VEH.rwd = d; } catch (e) {}
  const cw = $('cars'); UI.spec = $('spec');
  if (cw) {
    for (let i = 0; i < CAR_LIST.length; i++) {
      const bt = document.createElement('button');
      bt.type = 'button'; bt.textContent = CAR_LIST[i].name; bt.title = carSpecLine(i);
      bt.onclick = () => uiCarSet(i, false);
      cw.appendChild(bt); UI.carBtns.push(bt);
    }
  }
  const pw = $('paints');
  if (pw && typeof CAR_PAINTS !== 'undefined') {
    for (let i = 0; i < CAR_PAINTS.length; i++) {
      const bt = document.createElement('button');
      bt.type = 'button'; bt.title = CAR_PAINTS[i].name; bt.style.background = CAR_PAINTS[i].css;
      bt.onclick = () => { uiPaintSet(i); renderFrame(); };
      pw.appendChild(bt); UI.swatches.push(bt);
    }
    uiPaintUpdate();
  }
  const dw = $('drives');
  if (dw) {
    for (let i = 0; i < 2; i++) {
      const bt = document.createElement('button');
      bt.type = 'button';
      bt.textContent = i ? 'RWD - Drift' : 'AWD - Grip';
      bt.title = i ? 'Rear-Wheel Drive (0/100 + LSD)' : 'All-Wheel Drive (30/70)';
      bt.onclick = () => uiDriveSet(i);
      dw.appendChild(bt); UI.drvBtns.push(bt);
    }
    uiCarSet(UI.car, true);
    uiDriveSet(VEH.rwd);
  }
  const tw = $('times'); UI.tmh = $('tmh');
  if (tw && typeof TIME_MODES !== 'undefined') {
    for (let i = 0; i < TIME_MODES.length; i++) {
      const bt = document.createElement('button');
      bt.type = 'button'; bt.textContent = TIME_LABELS[i];
      bt.title = i === 0 ? 'Full 24h day/night cycle every 1 hour (30m day, 30m night)' : 'Fixed time of day: ' + TIME_LABELS[i];
      bt.onclick = () => uiTimeSet(TIME_MODES[i]);
      tw.appendChild(bt); UI.timeBtns.push(bt);
    }
    uiTimeUpdate();
  }
  UI.b0.onclick = () => { if (UI.st === ST.INICIO) { sndStart(); uiSet(ST.JOGO); } else uiResume(); };
  UI.b1.onclick = () => benchStart();
  addEventListener('keydown', uiKey);
  document.addEventListener('visibilitychange', () => { if (document.hidden && (UI.st === ST.JOGO || UI.st === ST.FITA || UI.st === ST.BENCH)) uiPause(); });
  addEventListener('gamepadconnected', padCount); addEventListener('gamepaddisconnected', padCount);
  const h = $('hint'); if (h) h.style.display = 'none';
  uiSet(ST.INICIO);
}
function uiSet(st) {
  const menu = st === ST.INICIO || st === ST.PAUSA || st === ST.RESULT;
  if (!menu && st !== ST.MAP) GS.roam = st === ST.JOGO;
  UI.st = st; UI.el.style.display = menu ? 'flex' : 'none'; UI.el.className = st === ST.INICIO ? 'ini' : '';
  UI.b0.textContent = st === ST.INICIO ? 'Drive' : st === ST.RESULT ? 'Resume Driving' : 'Resume';
  UI.b1.style.display = st === ST.INICIO ? 'none' : ''; UI.b1.textContent = st === ST.RESULT ? 'Repeat Benchmark' : 'Benchmark';
  UI.res.style.display = st === ST.RESULT ? 'block' : 'none';
  UI.tag.textContent = st === ST.BENCH ? 'Benchmark: 60 s Showcase Lap - Esc cancels' : st === ST.FITA ? 'AI Showcase - R take wheel - Esc menu' : st === ST.POSE ? 'Pose ' + (UI.pose + 1) + ' - ' + POSES[UI.pose].nome + ' - 1-6 switch - Esc drive' : '';
  UI.tag.style.display = UI.tag.textContent ? 'block' : 'none';
  hudShow(st === ST.JOGO || st === ST.FITA || (st === ST.PAUSA && UI.back !== ST.BENCH));
  raceHudShow(st === ST.JOGO); if (menu) { raceMenuFill(); uiTimeUpdate(); }
  if (typeof worldMapShow === 'function') worldMapShow(st === ST.MAP);
  sndRun(st === ST.JOGO || st === ST.FITA || st === ST.BENCH);
  if (menu) UI.b0.focus(); else { UI.b0.blur(); if (st === ST.MAP && typeof worldMapFocus === 'function') worldMapFocus(); }
  _lastT = 0;
}
function uiMap(on) {
  if (on) {
    if (UI.st === ST.MAP || UI.st === ST.BENCH) return;
    UI.mapBack = UI.st;
    if (typeof GS !== 'undefined') GS.held = 0;
    uiSet(ST.MAP);
  } else if (UI.st === ST.MAP) uiSet(UI.mapBack);
}
function uiPause() { if (UI.st === ST.BENCH) benchStop(); UI.back = UI.st === ST.FITA ? ST.FITA : ST.JOGO; uiSet(ST.PAUSA); }
function uiResume() {
  if (UI.st === ST.RESULT || UI.st === ST.POSE) uiDrive(); else if (UI.st === ST.PAUSA) uiSet(UI.back);
}
function uiDrive() { GS.frozen = false; GS.freeCam = false; GS.replayOn = false; if (typeof carSelect === 'function') carSelect(UI.car); if (typeof vehicleSetCar === 'function') vehicleSetCar(UI.car); gameHome(); uiSet(ST.JOGO); }
function uiReplay() { if (!GS.replay) return; GS.frozen = false; GS.freeCam = false; GS.replayOn = true; if (typeof carSelect === 'function') carSelect(0); if (typeof vehicleSetCar === 'function') vehicleSetCar(0); gameRestart(); uiSet(ST.FITA); }
function uiPose(i) { if (UI.st === ST.BENCH) benchStop(); UI.pose = i; poseApply(i); GS.replayOn = false; uiSet(ST.POSE); }
function uiTraffic() {
  const name = trafficMode(TRAFFIC.mode + 1); try { localStorage.setItem('aero-traffic', String(TRAFFIC.mode)); } catch (e) {}
  uiToast('Traffic and people: ' + name);
}
function uiKey(e) {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const c = e.code, st = UI.st;
  if (c === 'KeyM') { uiMap(st !== ST.MAP); if (e.preventDefault) e.preventDefault(); return; }
  if (c === 'KeyU') { sndMute(!SND.mute); uiToast(SND.mute ? 'Audio muted' : 'Audio unmuted'); return; }
  if (st === ST.MAP) { if (c === 'Escape') { uiMap(false); if (e.preventDefault) e.preventDefault(); } return; }
  if (c === 'KeyT') { uiDriveSet(VEH.rwd ? 0 : 1); return; }
  if (c === 'KeyG' && raceOn()) { uiToast('The car stays until the race is over'); return; }
  if (c === 'KeyG') { uiCarSet((UI.car + 1) % CAR_LIST.length, false); return; }
  if (c === 'KeyN') { uiTraffic(); return; }
  if (c === 'KeyO' && typeof TIME_MODES !== 'undefined') { uiTimeSet(TIME_MODES[(TIME_MODES.indexOf(TIME.mode) + 1) % TIME_MODES.length]); return; }
  if (c === 'KeyP') { uiPaintSet(carObj().paintIdx + 1); return; }
  if (c === 'KeyJ') { UI.stats = !UI.stats; hudStats(UI.stats); if (st !== ST.BENCH) perfAttach(UI.stats, 12); return; }
  if (st === ST.INICIO) return;
  if (c === 'Escape') { if (st === ST.JOGO || st === ST.FITA || st === ST.BENCH) uiPause(); else uiResume(); e.preventDefault(); }
  else if (c === 'KeyB') benchStart();
  else if (c === 'KeyF') uiReplay();
  else if (c === 'KeyR' && st === ST.FITA) uiDrive();
  else if (c.length === 6 && c.startsWith('Digit') && c[5] >= '1' && c[5] <= '6') uiPose(+c[5] - 1);
}
function benchStart() {
  if (!GS.replay || UI.st === ST.INICIO) return;
  GS.frozen = false; GS.freeCam = false; GS.replayOn = true; if (typeof carSelect === 'function') carSelect(0); if (typeof vehicleSetCar === 'function') vehicleSetCar(0); gameRestart(); UI.bench = null; UI.benchN++; UI.res.innerHTML = '<h2>Benchmark · running…</h2>';
  perfAttach(true, 1); perfStart(); uiSet(ST.BENCH);
}
function benchStop() { PERF.rec = false; perfAttach(UI.stats, 12); GS.replayOn = false; }
function benchEnd() {
  const id = UI.benchN; PERF.rec = false; uiSet(ST.RESULT);
  setTimeout(() => {
    if (id !== UI.benchN || UI.st !== ST.RESULT) return;
    const r = perfReport(), stat = a => { a = a.slice(5).filter(x => x > 0).sort((p, q) => p - q); const n = a.length; return n ? { n, media: a.reduce((p, q) => p + q, 0) / n, p99: a[Math.min(n - 1, Math.round(0.99 * (n - 1)))], max: a[n - 1], acima: a.filter(x => Math.round(x * 10) > 167).length } : null; };
    const q = stat(r.raf), g = PERF.qs ? stat(r.gpu) : null, f = x => x.toFixed(2);
    benchStop(); gameRestart();
    UI.bench = { frames: r.n, frame_ms: q, gpu_ms: g, fps: q ? 1000 / q.media : 0, over_16_7: q ? q.acima : 0, gpu_over_16_7: g ? g.acima : null, tick: 3600, resolution: G.W + 'x' + G.H };
    const row = (n, s) => '<tr><th>' + n + '</th>' + (s ? '<td>' + f(s.media) + '</td><td>' + f(s.p99) + '</td><td>' + f(s.max) + '</td>' : '<td colspan=3>unavailable in this browser</td>') + '</tr>';
    UI.res.innerHTML = '<h2>Benchmark · 60 s showcase · ' + G.W + 'x' + G.H + '</h2><table><tr><th></th><th>avg (ms)</th><th>p99 (ms)</th><th>max (ms)</th></tr>' + row('Frame time', q) + row('GPU time', g) + '</table>' +
      '<p>' + (q ? q.acima + ' of ' + q.n + ' frames exceeded 16.7 ms' + (g ? ' · ' + g.acima + ' exceeded 16.7 ms GPU' : '') + ' · ' + f(1000 / q.media) + ' fps avg' : '') + '</p>';
  }, 400);
}
// ---- controle (Gamepad API, layout padrão). Só é consultado enquanto houver um controle ligado.
function padCount() { let n = 0; const l = navigator.getGamepads ? navigator.getGamepads() : []; for (let i = 0; i < l.length; i++) if (l[i] && l[i].connected) n++; UI.padN = n; if (!n) { GS.padKeys = 0; UI.padPrev = 0; } }
// A API devolve um retrato novo dos controles a cada consulta (vetor e números criados pelo navegador): fica isolado aqui.
const PADR = new Float64Array(3), PADB = new Int32Array(1);
function apiGamepad() {
  const l = navigator.getGamepads(); let p = null;
  for (let i = 0; i < l.length; i++) { const g = l[i]; if (g && g.connected && (!p || (g.mapping === 'standard' && p.mapping !== 'standard'))) p = g; }
  if (!p) { PADB[0] = -1; return; }
  const b = p.buttons, n = b.length; let m = 0; for (let i = 0; i < n && i < 16; i++) if (b[i].pressed) m |= 1 << i;
  PADB[0] = m; PADR[0] = n > 7 ? b[7].value : 0; PADR[1] = n > 6 ? b[6].value : 0; PADR[2] = p.axes.length ? p.axes[0] : 0;
}
// traduz a leitura do controle (PADB, PADR) para as mesmas teclas do jogo + valores analógicos (PADV)
function padPoll() { apiGamepad(); padApply(); }
function padApply() {
  const m = PADB[0]; if (m < 0) { GS.padKeys = 0; return; }
  let k = K_PAD | K_PADS, x = PADR[2]; const rt = PADR[0], lt = PADR[1], ax = x < 0 ? -x : x;
  PADV[0] = rt < 0.04 ? 0 : rt; PADV[1] = lt < 0.04 ? 0 : lt;
  if (ax < 0.12) x = 0; else { const u = (ax - 0.12) / 0.88; x = (x < 0 ? -1 : 1) * u * (0.45 + 0.55 * u); }   // zona morta + curva suave no centro
  PADV[2] = x;
  if (rt > 0.06) k |= K_W; if (lt > 0.06) k |= K_S;
  if (m & 1) k |= K_SPACE; if (m & 8) k |= K_C; if (m & 4) k |= K_R; if (m & 32) k |= K_V; if (m & 2) k |= K_H;
  GS.padKeys = k;
  const edge = m & ~UI.padPrev; UI.padPrev = m;
  if (edge & 516) padMenu(edge);
}
// botões de menu do controle, na borda: Start abre/fecha o menu; X assume o volante durante a volta roteirizada
function padMenu(edge) {
  if (UI.warm) return;
  if (edge & 512) { if (UI.st === ST.MAP) uiMap(false); else if (UI.st === ST.JOGO || UI.st === ST.FITA || UI.st === ST.BENCH) uiPause(); else if (UI.st !== ST.INICIO) uiResume(); }
  else if (UI.st === ST.FITA) uiDrive();
}
// Aquece o JIT das funções novas que rodam uma vez por quadro (controle, painel, estatísticas): são baratas, e sem isto o V8
// levaria dezenas de segundos de jogo para otimizá-las — rodando até lá no interpretador, que aloca a cada conta.
// (A parte do som que lê a simulação, sndControl, é aquecida junto com a física em gameWarmup.)
function uiWarmup() {
  const H = HUD, g = H.g, s = H.s, sc = document.createElement('canvas'); sc.width = sc.height = 4; const x = sc.getContext('2d'), V = H.V, rt3 = RT[3];
  const po = PERF.on; UI.warm = true; H.g = H.s = x; PERF.on = true;
  for (let i = 0; i < 6000; i++) {
    PADB[0] = i % 97 === 0 ? -1 : (i * 7919) & 0xffff; PADR[0] = (i % 50) / 49; PADR[1] = (i % 31) / 60; PADR[2] = Math.sin(i * 0.7); padApply();
    if (i % 2) continue;
    V[0] = (i * 7) % 3600; V[1] = (i * 13) % 9000; V[2] = i % 7; V[3] = i & 1; hudDraw(); hudRead();
    RT[3] = 300 + i % 300; PERF.live[0] = i % 4 ? i % 40 : 0; hudStatsFrame();
  }
  H.g = g; H.s = s; H.K.fill(-9); H.acc.fill(0); RT[3] = rt3; PERF.live[0] = 0; GS.padKeys = 0; UI.padPrev = 0; PADB[0] = -1; PERF.on = po; UI.warm = false;
}
// chamado no começo de cada quadro; devolve true quando o jogo está parado num menu (não simula nem renderiza)
function uiFrame() {
  if (UI.padN) padPoll();
  const st = UI.st;
  return st === ST.INICIO || st === ST.PAUSA || st === ST.RESULT || st === ST.POSE || st === ST.MAP;
}
// chamado depois de simular e renderizar o quadro
function uiAfter() {
  const st = UI.st;
  if (st === ST.BENCH) { if (GS.tick60 >= 3600) benchEnd(); }
  else {
    if (st === ST.FITA && GS.tick60 >= GS.replay.length) { GS.replayOn = false; uiSet(ST.JOGO); }
    if (HUD.vis) hudFrame();
    raceHudFrame();
    if (VEH.dmgNew) { VEH.dmgNew = false; uiToast('Damage ' + Math.round(damageTotal(VEH.dmg) * 100) + '% - R repairs'); }
  }
  if (HUD.stats) hudStatsFrame();
  sndFrame();
}
