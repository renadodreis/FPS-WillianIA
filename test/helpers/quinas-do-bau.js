/* As quatro quinas do fundo de cada baú contra o chão DESENHADO: raio para baixo em
   toda a cena, e não a lista de pavimentos que o js/chestmodel.js usa para assentar.
   Roda na página: h.play(quinasDosBaus, 'solo' | 'br').
   `quinas`: chão menos quina, em metros (positivo: enterrada; null: nada embaixo).
   `torto`: graus entre o baú e a vertical. */
'use strict';
const quinasDosBaus = modo => {
  const MP = window.__MP, T = MP.THREE, out = [], alvos = [];
  const lista = modo === 'solo' ? window.QA.G.Structures.chestSpots.map(s => ({ key: `(${s.x.toFixed(0)}, ${s.z.toFixed(0)})`, g: s.mesh })) : window.__BR_debug.crates;
  const baus = new Set(lista.map(b => b.g));
  MP.scene.updateMatrixWorld(true);
  MP.scene.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return;
    for (let p = o; p; p = p.parent) if (!p.visible || baus.has(p)) return;
    if (o.material.transparent || /facho|agua|sky|ceu/i.test(o.name)) return;
    alvos.push(o);
  });
  const r = new T.Raycaster(), v = new T.Vector3(), cima = new T.Vector3(); r.far = 3;
  for (const b of lista) {
    const quinas = [[0.44, 0.29], [-0.44, 0.29], [0.44, -0.29], [-0.44, -0.29]].map(([x, z]) => {
      v.set(x, 0, z).applyMatrix4(b.g.matrixWorld); const y = v.y;
      r.set(v.clone().setY(y + 1.2), new T.Vector3(0, -1, 0));
      const p = r.intersectObjects(alvos, false)[0]; return p ? +(p.point.y - y).toFixed(3) : null;
    });
    cima.set(0, 1, 0).applyQuaternion(b.g.quaternion);
    out.push({ key: b.key, x: +b.g.position.x.toFixed(1), z: +b.g.position.z.toFixed(1), quinas, torto: +(Math.acos(Math.min(1, cima.y)) * 180 / Math.PI).toFixed(1) });
  }
  return out;
};
const pior = b => Math.max(...b.quinas.map(q => Math.abs(q ?? 9)));
module.exports = { quinasDosBaus, pior };
