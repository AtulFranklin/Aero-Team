// Fixed showcase poses (1-6 hotkeys and capture API): 3 static car views + 3 replay moments.
const POSES = [
  { nome: 'Front 3/4', tipo: 'carro', s: 160, d: -1.0, yaw: 3.75, olho: [5.1, 1.22, -3.4], alvo: [0.1, 0.56, 0], fov: 0.48 },
  { nome: 'Rear 3/4 V10', tipo: 'carro', s: 160, d: -1.0, yaw: 0.61, olho: [-5.1, 1.48, 3.4], alvo: [-0.15, 0.60, 0], fov: 0.48 },
  { nome: 'Side Profile', tipo: 'carro', s: 160, d: -1.0, yaw: 2.1, olho: [0.6, 0.62, -5.4], alvo: [0.05, 0.56, 0], fov: 0.56 },
  { nome: 'Chase Esses', tipo: 'volta', t: 24.0, cam: 0 },
  { nome: 'TV Lago Hairpin', tipo: 'volta', t: 80.0, cam: 2 },
  { nome: 'Bonnet Lake Straight', tipo: 'volta', t: 104.0, cam: 1 },
];
function poseApply(i) {
  const P = POSES[i];
  GS.fxOn = true;
  if (P.tipo === 'carro') {
    gameRestart(); vehicleReset(P.s, P.d, P.yaw); GS.frozen = true; GS.freeCam = true; GS.poseOrb = true; GS.alpha = 1; gamePose();
    const o = P.olho, a = P.alvo, dx = o[0] - a[0], dy = o[1] - a[1], dz = o[2] - a[2], dr = Math.hypot(dx, dz), pc = GS.poseCam;
    pc[0] = a[0]; pc[1] = a[1]; pc[2] = a[2]; pc[3] = Math.atan2(dz, dx); pc[4] = Math.atan2(dy, dr); pc[5] = Math.hypot(dr, dy); pc[6] = P.fov;
    poseCamera(); GS.cut = true;
    RT[2] = 1 / 60; for (let k = 0; k < 60; k++) { gameTick(true); renderFrame(); }
  } else {
    const keepCar = typeof CAR_IDX !== 'undefined' ? CAR_IDX : 0;
    if (typeof carSelect === 'function') carSelect(0); if (typeof vehicleSetCar === 'function') vehicleSetCar(0);
    GS.frozen = false; GS.freeCam = false; const was = GS.replayOn; GS.replayOn = true; gameRestart(); GS.cam = P.cam; GS.cut = true;
    const n = Math.round(P.t * 60), warm = 45; RT[2] = 1 / 60;
    for (let k = 0; k < n; k++) { const camKeep = GS.cam; gameTick(true); GS.cam = P.cam; if (k >= n - warm) renderFrame(); }
    GS.replayOn = was;
    if (typeof carSelect === 'function') carSelect(keepCar); if (typeof vehicleSetCar === 'function') vehicleSetCar(keepCar);
  }
}
