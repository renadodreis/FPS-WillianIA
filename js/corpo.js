//# allFunctionsCalledOnLoad
/* ================================================================
   O CORPO DESENHADO COMO ALVO.

   POR QUÊ. "Quando mira a bala não acerta os adversários". As esferas de
   acerto eram duas por bicho, escritas à mão para o boneco de caixas antigo.
   Medido por retas contra a silhueta da malha, de frente: elas cobriam 53,6 %
   do esqueleto (nada acima de 2,1 m — o crânio vai a 2,27 — e nada abaixo de
   0,6 m), 70,6 % do zumbi (zero nas pernas) e 72 % do soldado. Quase metade
   dos tiros que passavam PELO CORPO na tela não eram acerto.

   O QUE É. A malha desenhada é coberta por esferas presas ao osso (ou ao nó)
   que a move: a superfície de cada osso é repartida ao longo do eixo mais
   comprido até cada pedaço ser roliço e miúdo. Sai da GEOMETRIA, então acompanha a
   pose e qualquer remodelagem do bicho sem ninguém editar número. As esferas
   de sempre continuam mandando (cabeça e núcleo são delas): estas só
   respondem pelo que elas deixavam de fora.

   SÓ PARA IA LOCAL. Jogador remoto fica com as esferas dele, que são as que a
   vítima confere (br-game.js, `esferasDoCorpo`).

   CUSTO: a cobertura é feita uma vez por geometria; na reta, só quem está a
   menos de um corpo dela é transformado.
   ================================================================ */
import { CORPO } from './aimassist.js';

const GROSSO = 1.45;     // comprimento/largura a partir do qual o pedaço ainda é dividido
const MIUDO = 0.025;     // m: pedaço menor que isso não vira alvo
/* tamanho máximo de um pedaço, em fração da altura do bicho: malha única (o
   zumbi e o COLOSSO são assim) dava duas bolas, e a bala acertava o ar ao lado */
const GRAO = 0.115, GRAO_MIN = 0.18;
const NINGUEM = [];
const CHEIO = 1.14, FINO = 1.05;      // raio sobre a meia largura: no tronco as bolas se sobrepõem, no osso não

export function criarCorpo(THREE) {
  const moldes = new WeakMap();          // geometria → { ossos: [[indice, x, y, z, r]…] }
  const v = new THREE.Vector3(), m = new THREE.Matrix4(), c0 = new THREE.Vector3();

  function repartir(pts, esc, out, no, grao, nivel = 0) {
    const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
    for (const p of pts) for (let k = 0; k < 3; k++) { if (p[k] < a[k]) a[k] = p[k]; if (p[k] > b[k]) b[k] = p[k]; }
    const d = [0, 1, 2].map(k => (b[k] - a[k]) * esc), ord = [0, 1, 2].sort((i, j) => d[j] - d[i]);
    const [g1, g2] = ord;
    if (d[g1] < MIUDO) return;
    if (nivel < 9 && pts.length > 6 && d[g1] > 0.09 && (d[g1] > grao || d[g1] > GROSSO * Math.max(d[g2], 0.05))) {
      const meio = (a[g1] + b[g1]) / 2, folga = (b[g1] - a[g1]) * 0.03;
      repartir(pts.filter(p => p[g1] <= meio + folga), esc, out, no, grao, nivel + 1);
      repartir(pts.filter(p => p[g1] >= meio - folga), esc, out, no, grao, nivel + 1);
      return;
    }
    out.push([no, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2,
      Math.max(0.03, Math.min(0.5 * (d[g1] + d[g2]) / 2 * (d[g2] < grao * 0.6 ? FINO : CHEIO), d[g1] * 0.62)) / esc]);
  }

  /* Pontos da SUPERFÍCIE, não os vértices: caixa só tem vértice nas pontas, e
     repartida por eles vira duas bolas nas extremidades. */
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  function molde(mesh, altura) {
    const g = mesh.geometry;
    if (moldes.has(g)) return moldes.get(g);
    const pos = g.attributes.position, ix = g.index, n = ix ? ix.count : pos.count, sk = mesh.isSkinnedMesh ? mesh.skeleton : null;
    const porNo = new Map(), grao = Math.max(GRAO_MIN, altura * GRAO), malha = grao * 0.3 / (mesh.matrixWorld.getMaxScaleOnAxis() || 1);
    const dono = i => {
      let w = -1, no = -1;
      for (let k = 0; k < 4; k++) { const q = g.attributes.skinWeight.getComponent(i, k); if (q > w) { w = q; no = g.attributes.skinIndex.getComponent(i, k); } }
      return no;
    };
    const poe = (no) => {
      if (sk) v.applyMatrix4(mesh.bindMatrix).applyMatrix4(sk.boneInverses[no]);
      if (!porNo.has(no)) porNo.set(no, []);
      porNo.get(no).push([v.x, v.y, v.z]);
    };
    for (let t = 0; t + 2 < n; t += 3) {
      const i = [t, t + 1, t + 2].map(k => (ix ? ix.getX(k) : k));
      A.fromBufferAttribute(pos, i[0]); B.fromBufferAttribute(pos, i[1]); C.fromBufferAttribute(pos, i[2]);
      const nos = sk ? i.map(dono) : [-1, -1, -1];
      const p = Math.min(24, Math.max(1, Math.ceil(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)) / malha)));
      for (let a = 0; a <= p; a++) for (let b = 0; a + b <= p; b++) {
        const c = p - a - b;
        v.set(0, 0, 0).addScaledVector(A, a / p).addScaledVector(B, b / p).addScaledVector(C, c / p);
        poe(nos[a >= b && a >= c ? 0 : b >= c ? 1 : 2]);
      }
    }
    const out = [];
    for (const [no, pts] of porNo) {
      const esc = (sk ? sk.bones[no] : mesh).matrixWorld.getMaxScaleOnAxis() || 1;
      repartir(pts, esc, out, no, grao);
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
    /* inimigo instanciado (js/corpos.js) não tem malha no grupo: ele mesmo diz onde
       está o corpo que desenha, cabeça marcada. As de sempre, grossas, ficam de
       fora: somadas, metade do que contava no esqueleto era ar */
    if (alvo.corpo) { for (const s of alvo.corpo.miudas(repartir)) lista.push(s); return lista; }
    for (const s of base) lista.push(s);
    let n = 0, altura = 1.8;
    for (const s of base) altura = Math.max(altura, s.c.y + s.r - alvo.group.position.y);
    alvo.group.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position || o.userData.semCorpo) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.visible === false || (mat.transparent && mat.opacity < 0.3) || !desenhado(o, alvo.group)) return;
      const md = molde(o, altura);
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
     (origem `o`, versor `d`, até `max`) passa a menos de um corpo do bicho. `folga`:
     m a mais que quem pergunta admite entre a reta e o lugar de AGORA do bicho */
  function naReta(alvo, o, d, max = Infinity, folga = 0) {
    const g = alvo.group;
    if (!g || !g.isObject3D || alvo.semCorpo) return alvo.hitSpheres();   // alvo sem desenho: vale o que ele declara
    /* a pose de quem está longe da reta não se resolve: cada tiro perguntava aos 42 do morro */
    v.copy(g.position).sub(o);
    if (v.addScaledVector(d, -Math.max(0, Math.min(v.dot(d), max))).lengthSq() > (CORPO + folga) ** 2) return NINGUEM;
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
