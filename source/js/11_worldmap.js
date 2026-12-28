// Mapas do mundo na GPU (em volta do circuito): altura (r32float, 1 m/texel) e zonas (rgba8, 1 m/texel).
// zona: R = distância à borda do asfalto ([-8,+24] m → 0..1) | G = brita (distância assinada à borda, ±8 m; >0.5 = dentro)
//       B = grama alta/rústica 0..1 (0 = aparada junto à pista) | A = piso de concreto/boxes (distância assinada ±8 m; >0.5 = dentro)
const WM = { height: null, zone: null, x0: 0, z0: 0, sx: 1, sz: 1, zw: 0, zh: 0, zdata: null };
function worldMapBuild() {
  const dev = G.dev;
  WM.x0 = HF.x0; WM.z0 = HF.z0; WM.sx = HF.w - 1; WM.sz = HF.h - 1;
  WM.height = mkTex(HF.w, HF.h, 'r32float', TU.TB | TU.CD);
  dev.queue.writeTexture({ texture: WM.height }, HF.d, { bytesPerRow: HF.w * 4 }, [HF.w, HF.h]);
  const zw = WM.zw = HF.w, zh = WM.zh = HF.h, z = WM.zdata = new Uint8Array(zw * zh * 4), loc = new Float64Array(4), rq = new Float64Array(6);
  const enc = (v, lo, hi) => Math.round(sat((v - lo) / (hi - lo)) * 255);
  for (let j = 0; j < zh; j++) for (let i = 0; i < zw; i++) {
    const x = WM.x0 + i, zz = WM.z0 + j, o = (j * zw + i) * 4;
    if (inCityBox(x, zz, 0)) { z[o] = 255; z[o + 1] = 0; z[o + 2] = z[o + 3] = 255 - Math.round(255 * lawnShare(x, zz)); continue; }
    const onT = trackFarDist(x, zz) <= 70, onR = roadSampleQ(x, zz, rq) && rq[0] - rq[2] <= 28;
    const sub = subMaskAt(x, zz);
    const shore = riverEdge(x, zz);
    if (!onT && !onR && !sub && shore > 14) { z[o] = 255; z[o + 1] = 0; z[o + 2] = 255; z[o + 3] = 0; continue; }
    let edgeD = 30, grv = -8, roughD = 5, conc = -8;
    if (onT) {
      trackLocate(x, zz, -1, loc); const d = loc[1], ad = Math.abs(d), i0 = loc[2], f = loc[3], hw = TRK.hw, left = d < 0;
      edgeD = Math.min(edgeD, ad - hw);
      const g = trkAt(left ? TRK.gravL : TRK.gravR, i0, f), g0 = hw + 2.4;
      grv = g > 1 ? Math.min(ad - g0, g0 + g - ad) : -8;
      const bar = trkAt(left ? TRK.barL : TRK.barR, i0, f);
      roughD = Math.min(roughD, ad - bar);
      const s = loc[0], sr = s > TRK.L / 2 ? s - TRK.L : s, p = TRK.pit;
      if (!left) {
        const e = Math.min(1, (sr - p.s0) / 45, (p.s1 - sr) / 45), d0 = lerp(hw, p.laneD0, sat(e)), d1 = lerp(hw + 4.5, p.laneD1, sat(e));
        let ct = Math.min(d - d0, d1 - d, (sr - p.s0) * 0.25, (p.s1 - sr) * 0.25);
        ct = Math.max(ct, Math.min(d - p.laneD1 + 0.5, p.padD1 - d, sr - (p.bldS0 - 25), p.bldS1 + 25 - sr));
        conc = Math.max(conc, ct);
      } else conc = Math.max(conc, Math.min(-d - (hw + 3.2), d - (TRK.stand.d1 - 8), sr - (TRK.stand.s0 - 12), TRK.stand.s1 + 12 - sr));
    }
    if (onR) {
      const rd = rq[0] - rq[2];
      edgeD = Math.min(edgeD, rd);
      roughD = Math.min(roughD, rd - 6.0);
      if (rq[3] === RK.SUBURB) conc = Math.max(conc, Math.min(rd - SUB.verge, SUB.walk - rd));
    }
    grv = Math.max(grv, 5 + 7 * (vnoise(x * 0.05, zz * 0.05) - 0.5) - shore);   // gravel beach
    if (sub > SM_ROAD) roughD = -1;
    if (sub === SM_PAVED) conc = 1;
    z[o] = enc(edgeD, -8, 24);
    z[o + 1] = enc(grv, -8, 8);
    z[o + 2] = enc(roughD, -1.0, 5.0);
    z[o + 3] = enc(conc, -8, 8);
  }
  WM.zone = mkTex(zw, zh, 'rgba8unorm', TU.TB | TU.CD);
  dev.queue.writeTexture({ texture: WM.zone }, z, { bytesPerRow: zw * 4 }, [zw, zh]);
}
// share of lawn in the metre around a point, keeps bed edges straight
function lawnShare(x, z) {
  let n = 0;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (cityMaskAt(x - 0.375 + i * 0.25, z - 0.375 + j * 0.25) === MK_LAWN) n++;
  return n / 16;
}
