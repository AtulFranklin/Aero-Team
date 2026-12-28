// crash damage on car bodies. corner amounts 0..1: O.p0.w front left, O.p3.y front right, O.p3.z rear left, O.p3.w rear right
fn dentAmount(p: vec3f) -> f32 {
  let right = sat(0.5 + p.z * 0.7);
  let front = mix(O.p0.w, O.p3.y, right) * smoothstep(0.55, 2.1, p.x);
  let rear = mix(O.p3.z, O.p3.w, right) * smoothstep(0.55, 2.1, -p.x);
  return front + rear;
}
// crushed inwards from the ends, with folds across the panels
fn dentMove(p: vec3f, a: f32) -> vec3f {
  let f1 = sin(p.z * 7.3 + p.y * 5.1 + 1.3) * sin(p.y * 9.0 - p.z * 3.7 + p.x * 4.0);
  let f2 = sin(p.x * 8.5 + p.z * 4.2) * cos(p.z * 6.1 - p.x * 2.3 + 0.7);
  return a * vec3f(-sign(p.x) * (0.18 + 0.05 * f1), 0.065 * f2 * smoothstep(0.35, 0.8, p.y), -p.z * (0.05 + 0.07 * f1));
}
// folds tilt the light on the panels
fn dentNormal(p: vec3f, n: vec3f, a: f32) -> vec3f {
  let t = vec3f(cos(p.x * 8.5 + p.z * 4.2), 0.0, cos(p.z * 7.3 + p.y * 5.1 + 1.3)) + 0.5 * vec3f(sin(p.y * 17.0 + p.z * 9.0), cos(p.x * 14.0), sin(p.x * 15.0 - p.y * 8.0));
  return normalize(n + 0.42 * a * t);
}
