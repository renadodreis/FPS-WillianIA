/* A LATARIA DESENHADA de um carro, para os testes que medem quem chega perto dele (test/frentista, test/frentista-transito).
   `await h.play(LATARIA)` instala na página `window.__lataria(v)`, que devolve, no referencial do chassi (o do grupo do carro),
   a caixa que envolve as malhas e os TRIÂNGULOS delas numa grade de 0,2 m no chão:

   - `esfera(q, r, e)`: da esfera (centro `q` no chassi, raio `r`, escala `e` do grupo) até a superfície; negativa, dentro.
     Longe da caixa (15 cm), a distância à caixa basta (ela nunca é maior que a da superfície), e perto o valor vai até 0,15;
   - `ate(q, r)`: do ponto `q` à superfície, olhando até `r` (além disso, Infinity).

   A caixa sozinha não é a lataria: as rodas do caminhão saem 0,37 m do lado dele e a lona 0,6 m da traseira, e o bico do
   frentista "a menos de 6 cm da caixa" estava de 14 a 30 cm no ar (o esportivo, o buggy e o caminhão, de lado). E o
   `cfg.half` do corpo físico também não: sobra até 0,39 m fora do desenho entre as rodas do caminhão. A esfera que entra
   no desenho passa pela superfície: a menos de um raio dela em algum quadro (ninguém anda um raio num quadro). */
'use strict';

const LATARIA = () => {
  const T = window.__MP.THREE, inv = new T.Matrix4(), m = new T.Matrix4(), bb = new T.Box3(), a = new T.Vector3(), tri = new T.Triangle(), cp = new T.Vector3();
  window.__lataria = v => {
    const cx = new T.Box3(), tris = [], grade = new Map(), GR = 0.2, chave = (i, j) => i * 100003 + j;
    v.group.updateWorldMatrix(true, true); inv.copy(v.group.matrixWorld).invert();
    v.group.traverse(o => {   // as malhas do carro; não o corpo de quem dirige, que é esqueleto
      if (!o.isMesh || o.isSkinnedMesh || !o.geometry || !o.visible) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      m.multiplyMatrices(inv, o.matrixWorld); bb.copy(o.geometry.boundingBox).applyMatrix4(m); cx.union(bb);
      const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count;
      for (let i = 0; i < n; i++) tris.push(a.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(m).clone());
    });
    for (let t = 0; t < tris.length; t += 3) {
      const p = tris[t], q = tris[t + 1], r = tris[t + 2];
      for (let i = Math.floor(Math.min(p.x, q.x, r.x) / GR); i <= Math.floor(Math.max(p.x, q.x, r.x) / GR); i++) {
        for (let j = Math.floor(Math.min(p.z, q.z, r.z) / GR); j <= Math.floor(Math.max(p.z, q.z, r.z) / GR); j++) {
          const k = chave(i, j); if (!grade.has(k)) grade.set(k, []); grade.get(k).push(t);
        }
      }
    }
    const ate = (q, r) => {
      let d = Infinity; const vistos = new Set();
      for (let i = Math.floor((q.x - r) / GR); i <= Math.floor((q.x + r) / GR); i++) {
        for (let j = Math.floor((q.z - r) / GR); j <= Math.floor((q.z + r) / GR); j++) {
          for (const t of grade.get(chave(i, j)) || []) {
            if (vistos.has(t)) continue; vistos.add(t);
            tri.set(tris[t], tris[t + 1], tris[t + 2]); tri.closestPointToPoint(q, cp);
            const e = cp.distanceTo(q); if (e < d) d = e;   // triângulo degenerado dá NaN, e fica de fora
          }
        }
      }
      return d;
    };
    cx.ate = ate;
    cx.esfera = (q, r, e) => { const k = cx.distanceToPoint(q) * e - r; return k > 0.15 ? k : Math.min(0.15, ate(q, (r + 0.15) / e) * e - r); };
    return cx;
  };
};

module.exports = { LATARIA };
