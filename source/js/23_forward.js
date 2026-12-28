// Famílias diretas (passe de transparentes sobre o HDR, profundidade só leitura): vidro, partículas.
// def: { src (define VIn, vert(), shade()), blend, defs, buffers, cull, topology }
function mkFwdFamily(name, def) {
  const fam = { name, def, pipe: null };
  const defs = Object.assign({}, SH_DEFS, def.defs || {}); defs.PASS_FWD = '';
  WGSL['__fwd_' + name] = `#include common\n#include gbuf\n#include ${def.src}\n#include entry_fwd\n`;
  const code = wgslPP('__fwd_' + name, defs), mod = mkShader('__fwd_' + name, defs), bgls = reflectBGLs(code);
  bgls[0] = R.bgl0; bgls[2] = R.bgl2; fam.bgls = bgls;
  R.pending.push(G.dev.createRenderPipelineAsync({
    label: name, layout: G.dev.createPipelineLayout({ bindGroupLayouts: bgls }),
    vertex: { module: mod, entryPoint: 'vs', buffers: def.buffers || [VLAYOUT] },
    fragment: { module: mod, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend: def.blend }] },
    primitive: { topology: def.topology || 'triangle-list', cullMode: def.cull || 'none', frontFace: 'ccw' },
    depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: def.depthCompare || 'greater-equal' },
  }).then(p => { fam.pipe = p; }));
  return fam;
}
// bind group de iluminação (grupo 3) compartilhado pelas famílias diretas
function fwdBindGroup(fam) {
  const V = R.view;
  return G.dev.createBindGroup({ layout: fam.bgls[3], entries: [{ binding: 0, resource: V.env }, { binding: 1, resource: V.shadow }, { binding: 2, resource: V.shadowS }, { binding: 3, resource: R.sCmp }, { binding: 4, resource: V.depth }] });
}
// Glass set: every mesh is drawn twice (multiply, then add). The two pipelines are shared by all sets.
const GLASS_FAM = { mul: null, add: null, bg: null };
function glassInit() {
  const F = GLASS_FAM, keep = { srcFactor: 'zero', dstFactor: 'one' }; if (F.mul) return;
  F.mul = mkFwdFamily('glassMul', { src: 'glass', defs: { GLASS_MUL: '', DENT: '' }, blend: { color: { srcFactor: 'dst', dstFactor: 'zero' }, alpha: keep } });
  F.add = mkFwdFamily('glassAdd', { src: 'glass', defs: { GLASS_ADD: '', DENT: '' }, blend: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: keep } });
}
class GlassSet {
  constructor() { glassInit(); this.items = []; this.visible = true; }
  add_(mesh, slot) { this.items.push({ vb: mesh.vb, ib: mesh.ib, count: mesh.count, slot: slot || 0 }); }
  draw(pass) {
    const F = GLASS_FAM; if (!this.visible || !F.mul.pipe || !F.add.pipe) return;
    pass.setBindGroup(3, F.bg || (F.bg = fwdBindGroup(F.mul)));
    for (let k = 0; k < 2; k++) {
      pass.setPipeline(k ? F.add.pipe : F.mul.pipe);
      for (let i = 0; i < this.items.length; i++) { const it = this.items[i]; R.dyn2[0] = it.slot * 256; pass.setBindGroup(2, R.objBG, R.dyn2, 0, 1); pass.setVertexBuffer(0, it.vb); pass.setIndexBuffer(it.ib, 'uint32'); pass.drawIndexed(it.count); }
    }
  }
}
