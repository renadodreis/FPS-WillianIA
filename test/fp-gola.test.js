/* O CORPO VISTO DE CIMA NÃO PODE SER OCO. Em VR a pessoa olha para baixo, e o
   tronco aparecia por dentro: a gola que ficava perto demais do olho era apagada
   e nada tampava o buraco (98,8 % do corpo na vista era avesso).

   Puro: o GLB do disco, a conta do js/fpgola.js, e raios do olho contra a malha. */
'use strict';
const { it, before } = require('node:test');
const assert = require('node:assert/strict');
const { montarCorpo } = require('./helpers/corpo-node');

const RAIO = 0.30;
let T, E, antes, depois, raiz;

/* triângulos em espaço da raiz, na pose de descanso */
function malha() {
  const t = [], v = new T.Vector3();
  raiz.updateMatrixWorld(true);
  raiz.traverse(m => {
    if (!m.isSkinnedMesh) return;
    const P = m.geometry.attributes.position, I = m.geometry.index.array, w = [];
    for (let i = 0; i < P.count; i++) w.push(v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).clone());
    for (let k = 0; k < I.length; k += 3) t.push([w[I[k]], w[I[k + 1]], w[I[k + 2]]]);
  });
  return t;
}

/* o que a pessoa vê olhando 45° e 75° para baixo: quantos raios batem no avesso */
function avesso(tris) {
  const p = new T.Vector3(), n = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), ray = new T.Ray(E.clone(), new T.Vector3());
  let dentro = 0, corpo = 0;
  for (const graus of [-45, -75]) {
    const R = new T.Matrix4().makeRotationX(graus * Math.PI / 180);
    for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) {
      ray.direction.set(x / 18, y / 18, -1).transformDirection(R);
      let best = Infinity, hit = null;
      for (const t of tris) if (ray.intersectTriangle(t[0], t[1], t[2], false, p)) { const d = p.distanceTo(E); if (d < best) { best = d; hit = t; } }
      if (!hit) continue;
      corpo++;
      n.crossVectors(a.subVectors(hit[1], hit[0]), b.subVectors(hit[2], hit[0]));
      if (n.dot(ray.direction) > 0) dentro++;
    }
  }
  return { corpo, frac: dentro / corpo };
}

before(async () => {
  const C = await montarCorpo({ raio: RAIO, antesDaGola: c => {
    T = c.T; raiz = c.raiz; E = c.olho;
    antes = malha().filter(t => t.every(p => p.distanceTo(E) >= RAIO));   // o corte antigo: some o triângulo
  } });
  raiz = C.raiz; depois = malha();
});

it('a régua enxerga o defeito: com o corte antigo o tronco aparece por dentro', () => {
  const r = avesso(antes);
  assert.ok(r.corpo > 400 && r.frac > 0.9, `avesso em ${(100 * r.frac).toFixed(1)} % de ${r.corpo} raios`);
});

it('olhando para baixo, nenhum raio entra no corpo', () => {
  const r = avesso(depois);
  assert.ok(r.corpo > 400, `só ${r.corpo} raios acharam corpo`);
  assert.equal(r.frac, 0, `${(100 * r.frac).toFixed(1)} % do corpo na vista é o avesso do tronco`);
});

it('e nada chega mais perto do olho do que a bolha manda', () => {
  const tri = new T.Triangle(), p = new T.Vector3();
  let min = Infinity;
  for (const t of depois) { tri.set(...t); min = Math.min(min, tri.closestPointToPoint(E, p).distanceTo(E)); }
  assert.ok(min > RAIO * 0.97, `malha a ${min.toFixed(3)} da raiz, bolha de ${RAIO}`);
});
