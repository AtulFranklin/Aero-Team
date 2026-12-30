// Bakes the solar atmospheric scattering lookup table: u = azimuth relative to sun (0..PI), v = elevation (0..0.5 full sky, 0.5..1 foreground to clouds).
#include fsq
#include util
#include atmos
@group(0) @binding(0) var<uniform> F: Frame;
@fragment fn fs(in: FsV) -> @location(0) vec4f {
  let cloud = in.uv.y >= 0.5;
  let v = select(in.uv.y * 2.0, (in.uv.y - 0.5) * 2.0, cloud);
  let t = 1.0 - v;
  let el = SKY_EL0 + SKY_ELR * pow(max(t, 0.0), 1.5);
  let phi = in.uv.x * PI;
  let sun = F.sunDir.xyz;
  let sl = length(sun.xz);
  let sh = select(vec2f(-1.0, 0.0), sun.xz / max(sl, 1e-4), sl > 1e-4);
  let sr = vec2f(-sh.y, sh.x);
  let dh = sh * cos(phi) + sr * sin(phi);
  let ce = cos(el);
  let d = vec3f(dh.x * ce, sin(el), dh.y * ce);
  var tmax = 1e9;
  if (cloud) {
    if (d.y > 0.002) {
      let o = vec3f(0.0, RP + 40.0, 0.0);
      tmax = min(raySphere(o, d, RP + 2400.0).y, 90000.0);
    } else {
      tmax = 90000.0;
    }
  }
  return atmosphere(d, sun, 40.0, tmax);
}
