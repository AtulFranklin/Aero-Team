// what grows and stands in the suburbs besides the houses
// tree positions for the vegetation system: [x, z, scale, archetype]
function suburbTrees() {
  const out = [],
    rnd = mkRng(60601);
  // street trees on the verge, clear of driveways and junctions
  for (const r of ROADS.list)
    if (r.kind === RK.SUBURB)
      for (const side of [-1, 1])
        for (let s = 9 + rnd() * 5; s < r.L - 6; s += 11 + rnd() * 7) {
          const p = roadAt(r, s),
            d = side * (r.hw + 1.1),
            x = p[0] - p[4] * d,
            z = p[2] + p[3] * d,
            q = side * (r.hw + SUB.walk + 1.5);
          if (cityDist(x, z) > 3 && rnd() < 0.85 && subMaskAt(p[0] - p[4] * q, p[2] + p[3] * q) !== SM_PAVED)
            out.push([x, z, 0.62 + rnd() * 0.3, rnd() < 0.75 ? 1 : 4]);
        }
  // garden trees: one at the back, some in front away from the drive
  for (const l of ROADS.suburb.lots) {
    const [f, , back] = l.half,
      put = (x, z, s) => out.push([...lotPoint(l, x, z), s, rnd() < 0.7 ? 1 : 0]);
    if (rnd() < 0.6 && l.depth - l.set - PLANS[l.plan].d > 8) put(-back * 0.62, -l.depth + 4, 0.7 + rnd() * 0.35);
    if (rnd() < 0.4) put(-Math.sign(l.gx) * (f - 3.2), -3, 0.55 + rnd() * 0.3);
  }
  return out;
}
