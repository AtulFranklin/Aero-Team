// Race signs made of light: chevrons, gates and markers. colour is premultiplied, uv.y runs along the strip.
struct VIn { @location(0) pos: vec3f, @location(1) uv: vec2f, @location(2) col: vec4f }
fn vert(in: VIn) -> VSOut {
  var o: VSOut;
  o.wpos = in.pos; o.pwpos = in.pos; o.nrm = vec3f(0.0, 1.0, 0.0); o.uv = in.uv; o.mat = 0u; o.col = in.col; o.ext = vec4f(0.0);
  return o;
}
fn shade(in: V2F, ff: bool) -> vec4f {
  let e = abs(in.uv.x); let w = max(fwidth(in.uv.x), 1e-4);
  let edge = 1.0 - smoothstep(1.0 - w * 1.5 - 0.06, 1.0, e);
  let sweep = 0.75 + 0.25 * sin(in.uv.y * 5.0 - F.camPos.w * 6.0);
  let a = in.col.a * edge;
  return vec4f(in.col.rgb * a * sweep * 8.0, a * 0.7);
}
