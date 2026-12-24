/* ================================================================
   O CORPO DESENHADO COMO ALVO.

   POR QUÊ. "Quando mira a bala não acerta os adversários". As esferas de
   acerto eram duas por bicho, escritas à mão para o boneco de caixas antigo.
   Medido por retas contra a silhueta da malha, de frente: elas cobriam 53,6 %
   do esqueleto (nada acima de 2,1 m — o crânio vai a 2,27 — e nada abaixo de
   0,6 m), 70,6 % do zumbi (zero nas pernas) e 72 % do soldado. Quase metade
   dos tiros que passavam PELO CORPO na tela não eram acerto.

   O QUE É. A malha desenhada é coberta por esferas presas ao osso (ou ao nó)
   que a move: os vértices de cada osso são repartidos ao longo do eixo mais
   comprido até cada pedaço ser roliço. Sai da GEOMETRIA, então acompanha a
   pose e qualquer remodelagem do bicho sem ninguém editar número. As esferas
   de sempre continuam mandando (cabeça e núcleo são delas): estas só
   respondem pelo que elas deixavam de fora.

   SÓ PARA IA LOCAL. Jogador remoto fica com as esferas dele, que são as que a
   vítima confere (br-game.js, `esferasDoCorpo`).

   CUSTO: a cobertura é feita uma vez por geometria; na reta, só quem está a
   menos de um corpo dela é transformado.
   ================================================================ */
const GROSSO = 1.45;     // comprimento/largura a partir do qual o pedaço ainda é dividido
const MIUDO = 0.025;     // m: pedaço menor que isso não vira alvo

export function criarCorpo(THREE) {
  const moldes = new WeakMap();          // geometria → { ossos: [[indice, x, y, z, r]…] }
  const v = new THREE.Vector3(), m = new THREE.Matrix4(), c0 = new THREE.Vector3();

  function repartir(pts, esc, out, no, nivel = 0) {
    const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
    for (const p of pts) for (let k = 0; k < 3; k++) { if (p[k] < a[k]) a[k] = p[k]; if (p[k] > b[k]) b[k] = p[k]; }
    const d = [0, 1, 2].map(k => (b[k] - a[k]) * esc), ord = [0, 1, 2].sort((i, j) => d[j] - d[i]);
    const [g1, g2] = ord;
    if (d[g1] < MIUDO) return;
    if (nivel < 7 && pts.length > 6 && d[g1] > 0.09 && d[g1] > GROSSO * Math.max(d[g2], 0.05)) {
      const meio = (a[g1] + b[g1]) / 2, folga = (b[g1] - a[g1]) * 0.08;
      repartir(pts.filter(p => p[g1] <= meio + folga), esc, out, no, nivel + 1);
      repartir(pts.filter(p => p[g1] >= meio - folga), esc, out, no, nivel + 1);
      return;
    }
    out.push([no, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2,
      Math.max(0.03, Math.min(0.5 * (d[g1] + d[g2]) / 2 * 1.12, d[g1] * 0.62)) / esc]);
  }

  function molde(mesh) {
    const g = mesh.geometry;
    if (moldes.has(g)) return moldes.get(g);
    const pos = g.attributes.position, porNo = new Map(), sk = mesh.isSkinnedMesh ? mesh.skeleton : null;
    const passo = Math.max(1, Math.floor(pos.count / 6000));
    for (let i = 0; i < pos.count; i += passo) {
      v.fromBufferAttribute(pos, i);
      let no = -1;
      if (sk) {
        let w = -1;
        for (let k = 0; k < 4; k++) { const q = g.attributes.skinWeight.getComponent(i, k); if (q > w) { w = q; no = g.attributes.skinIndex.getComponent(i, k); } }
        v.applyMatrix4(mesh.bindMatrix).applyMatrix4(sk.boneInverses[no]);
      }
      if (!porNo.has(no)) porNo.set(no, []);
      porNo.get(no).push([v.x, v.y, v.z]);
    }
    const out = [];
    for (const [no, pts] of porNo) {
      const esc = (sk ? sk.bones[no] : mesh).matrixWorld.getMaxScaleOnAxis() || 1;
      repartir(pts, esc, out, no);
    }
    moldes.set(g, out);
    return out;
  }

  const desenhado = (o, topo) => { for (let q = o; q; q = q.parent) { if (!q.visible) return false; if (q === topo) break; } return true; };
  const poca = [], lista = [];

  /* as esferas do corpo de `alvo` agora, no mundo; o vetor é reaproveitado */
  function esferas(alvo) {
    lista.length = 0;
    const base = alvo.hitSpheres(), cab = base.find(s => s.part === 'head');
    const tronco = (base.find(s => s.part !== 'head' && s.part !== 'core') || { part: 'body' }).part;
    for (const s of base) lista.push(s);
    let n = 0;
    alvo.group.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position || o.userData.semCorpo) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.visible === false || (mat.transparent && mat.opacity < 0.3) || !desenhado(o, alvo.group)) return;
      const md = molde(o);
      let atual = -2, esc = 1;
      for (const [no, x, y, z, r] of md) {
        if (no !== atual) { atual = no; m.copy(no < 0 ? o.matrixWorld : o.skeleton.bones[no].matrixWorld); esc = m.getMaxScaleOnAxis(); }
        const s = poca[n] || (poca[n] = { c: new THREE.Vector3(), r: 0, part: '' });
        n++;
        s.c.set(x, y, z).applyMatrix4(m); s.r = r * esc;
        s.part = cab && s.c.distanceTo(cab.c) < cab.r + s.r * 0.5 && s.c.y > cab.c.y - cab.r * 0.6 ? 'head' : tronco;
        lista.push(s);
      }
    });
    return lista;
  }

  /* O QUE O TIRO CONSULTA: as esferas de sempre, e as do corpo só quando a reta
     (origem `o`, versor `d`, até `max`) passa a menos de um corpo do bicho. */
  function naReta(alvo, o, d, max = Infinity) {
    const g = alvo.group;
    if (!g || !g.position || alvo.semCorpo) return alvo.hitSpheres();
    const base = alvo.hitSpheres();
    if (!base.length) return base;
    let topo = -Infinity, pe = g.position.y;
    for (const s of base) topo = Math.max(topo, s.c.y + s.r);
    c0.set(g.position.x, (topo + pe) / 2, g.position.z);
    const raio = Math.max(1, (topo - pe) * 0.75);
    v.copy(c0).sub(o);
    const p = Math.max(0, Math.min(v.dot(d), max));
    return v.addScaledVector(d, -p).lengthSq() > raio * raio ? base : esferas(alvo);
  }
  return { esferas, naReta };
}
