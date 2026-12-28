// walking people: one body mesh, instanced. mat.x = bone, mat.y = colour slot. pose comes from the walk phase in the vertex stage
// bones: 0 trunk | 1 2 thighs | 3 4 shins | 5 6 upper arms | 7 8 forearms   slots: 0 skin | 1 top | 2 trousers | 3 shoes | 4 hair | 5 backpack | 6 cap | 7 long hair
struct VIn { @location(0) pos: vec3f, @location(1) nrm: vec4f, @location(2) uv: vec2f, @location(3) mat: vec4u, @location(4) col: vec4f, @location(5) at: vec4f, @location(6) gait: vec4f, @location(7) vel: vec4f }
fn pick(k: f32, a: vec3f, b: vec3f, c: vec3f, d: vec3f) -> vec3f { return select(select(a, b, k > 0.25), select(c, d, k > 0.75), k > 0.5); }
fn bend(p: ptr<function, vec3f>, n: ptr<function, vec3f>, pivot: f32, a: f32) {   // swing in the walking plane, + = forward
  let c = cos(a); let s = sin(a); let y = (*p).y - pivot; let z = (*p).z; (*p).y = pivot + y * c + z * s; (*p).z = z * c - y * s;
  let ny = (*n).y; let nz = (*n).z; (*n).y = ny * c + nz * s; (*n).z = nz * c - ny * s;
}
fn vert(in: VIn) -> VSOut {
  var o: VSOut; var p = in.pos; var n = in.nrm.xyz; let bone = in.mat.x; let slot = in.mat.y; let seed = in.gait.w; let amp = in.gait.y;
  let has = array<f32, 3>(step(fract(seed * 7.3), 0.3), step(fract(seed * 3.9), 0.16), step(0.52, fract(seed * 5.1))); if (slot > 4u && has[slot - 5u] < 0.5) { p = vec3f(0.0, 1.2, 0.0); }
  let left = (bone & 1u) == 1u; let ph = in.gait.x + select(PI, 0.0, left); let hip = 0.46 * amp * sin(ph); let knee = -(0.06 + 0.95 * amp * max(cos(ph), 0.0));
  if (bone == 3u || bone == 4u) { bend(&p, &n, 0.5, knee); }
  if (bone >= 1u && bone <= 4u) { bend(&p, &n, 0.93, hip + 0.05); }
  if (bone == 7u || bone == 8u) { bend(&p, &n, 1.14, 0.2 + 0.35 * amp); }
  if (bone >= 5u) { bend(&p, &n, 1.42, -0.42 * amp * sin(ph) + 0.03 * sin(F.camPos.w * 1.3 + seed * 40.0)); }
  p.y += 0.022 * amp * cos(2.0 * in.gait.x); p.x += 0.018 * amp * sin(in.gait.x) * step(0.9, p.y); p *= vec3f(0.94 + 0.16 * fract(seed * 9.7), 1.0, 0.96 + 0.12 * fract(seed * 2.3)) * in.gait.z;
  let c = cos(in.at.w); let s = sin(in.at.w);   // yaw: 0 looks along +x
  o.wpos = in.at.xyz + vec3f(p.z * c + p.x * s, p.y, p.z * s - p.x * c); o.pwpos = o.wpos - vec3f(in.vel.x, 0.0, in.vel.y) * F.misc.x;
  o.nrm = vec3f(n.z * c + n.x * s, n.y, n.z * s - n.x * c);
  let k = fract(seed * vec3f(13.7, 17.9, 23.3)); var col = pick(k.x, vec3f(0.46, 0.29, 0.21), vec3f(0.3, 0.17, 0.11), vec3f(0.52, 0.36, 0.27), vec3f(0.13, 0.075, 0.05));
  if (slot == 1u) { col = mix(pick(k.y, vec3f(0.05, 0.06, 0.08), vec3f(0.36, 0.34, 0.3), vec3f(0.24, 0.05, 0.04), vec3f(0.06, 0.12, 0.2)), pick(k.z, vec3f(0.3, 0.2, 0.1), vec3f(0.08, 0.13, 0.09), vec3f(0.5, 0.48, 0.44), vec3f(0.12, 0.12, 0.13)), step(0.5, fract(seed * 31.0)));
    }
  if (slot == 2u) { col = pick(k.z, vec3f(0.035, 0.045, 0.075), vec3f(0.03, 0.03, 0.033), vec3f(0.2, 0.16, 0.11), vec3f(0.09, 0.1, 0.11)); }
  if (slot == 3u) { col = select(vec3f(0.03, 0.025, 0.022), vec3f(0.45), k.y > 0.7); }
  if (slot == 4u || slot == 7u) { col = pick(fract(seed * 41.0), vec3f(0.018, 0.013, 0.01), vec3f(0.07, 0.035, 0.018), vec3f(0.2, 0.12, 0.05), vec3f(0.16, 0.15, 0.14)); }
  if (slot == 5u || slot == 6u) { col = pick(k.x, vec3f(0.04, 0.05, 0.06), vec3f(0.22, 0.12, 0.05), vec3f(0.06, 0.1, 0.07), vec3f(0.2, 0.04, 0.03)); }
  o.uv = in.uv; o.mat = slot; o.col = vec4f(col, in.col.a); o.ext = vec4f(in.pos, seed); return o;
}
fn surf(in: V2F, ff: bool) -> Surface {
  var s = surfDefault(normalize(in.nrm)); let q = in.ext.xy * 2.3 + in.ext.zz * vec2f(1.7, 0.4) + in.ext.w * 9.0; let a = textureSample(tNoise, sLin, q * 0.8); let b = textureSample(tNoise, sLin, q * 3.1);
  let cloth = f32(in.mat == 1u || in.mat == 2u); s.albedo = in.col.rgb * mix(1.0, 0.72 + 0.45 * a.r + 0.12 * b.g, cloth); s.rough = mix(0.55, 0.92, cloth); s.sss = 0.05;
  s.normal = normalize(s.normal + (vec3f(a.r, a.g, b.r) - 0.5) * 0.35 * cloth); s.ao = in.col.a * mix(0.75, 1.0, smoothstep(0.0, 0.8, in.ext.y)); return s;
}
