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

/* COM A CIDADE CAÍDA: de quantas de 24 direções, a 3 m e da altura do olho, se vê cada
   baú dela entre as ruínas DESENHADAS. O entulho é só desenho (InstancedMesh sem
   colisor): nenhuma lista de paredes sabe que ele existe. */
const vistosNaRuina = modo => {
  const G = window.__game, MP = window.__MP, T = MP.THREE, C = G.Structures.city.center, ruina = MP.scene.getObjectByName('cidadeDestruida'), r = new T.Raycaster(), o = new T.Vector3(), d = new T.Vector3();
  const pecas = ruina.children.filter(m => m.isMesh && m.name !== 'chaoRuinas' && m.geometry.type !== 'PlaneGeometry');
  ruina.updateMatrixWorld(true); for (const m of pecas) if (m.isInstancedMesh) m.computeBoundingSphere();   // a esfera do culling é de antes
  const lista = modo === 'solo' ? G.Structures.chestSpots.map(s => ({ key: 'solo', x: s.x, z: s.z, g: s.mesh })) : window.__BR_debug.crates;
  return lista.filter(b => Math.hypot(b.x - C.x, b.z - C.z) < 95).map(b => {
    let vistos = 0;
    for (let k = 0; k < 24; k++) {
      const x = b.x + Math.sin(k * Math.PI / 12) * 3, z = b.z + Math.cos(k * Math.PI / 12) * 3;
      o.set(x, MP.heightAt(x, z) + 1.62, z); d.set(b.x, b.g.position.y + 0.4, b.z).sub(o); r.far = d.length(); r.set(o, d.normalize());
      if (!r.intersectObjects(pecas, false).length) vistos++;
    }
    return { key: b.key, x: +(b.x - C.x).toFixed(1), z: +(b.z - C.z).toFixed(1), vistos };
  });
};

/* ABERTO, DE ONDE SE VÊ O OURO: das 24 direções a 1,2 m em que o jogo deixa ficar de
   pé, em quantas ao menos um quarto do topo da pilha não está atrás da tampa. */
const ouroAVista = modo => {
  const G = window.__game, MP = window.__MP, T = MP.THREE, r = new T.Raycaster(), o = new T.Vector3(), d = new T.Vector3();
  const lista = modo === 'solo' ? G.Structures.chestSpots.map((s, i) => ({ key: 'solo ' + i, g: s.mesh, lid: s.arte.lid })) : window.__BR_debug.crates;
  return lista.map(({ key, g, lid }) => {
    const antes = lid.rotation.x, { x, y, z } = g.position, pilha = []; let lugares = 0, veem = 0;
    lid.rotation.x = -1.15; g.updateMatrixWorld(true);
    for (const a of [-0.24, -0.12, 0, 0.12, 0.24]) for (const b of [-0.1, 0, 0.1]) pilha.push(new T.Vector3(a, 0.42, b).applyMatrix4(g.matrixWorld));
    for (let k = 0; k < 24; k++) {
      const p = { x: x + Math.sin(k * Math.PI / 12) * 1.2, y: 0, z: z + Math.cos(k * Math.PI / 12) * 1.2 }, chao = p.y = G.groundAt(p.x, p.z, y + 0.3), q = { ...p };
      G.Structures.collide(q, 0.42, 1.7); if (Math.abs(chao - y) > 0.65 || Math.hypot(q.x - p.x, q.z - p.z) > 0.02) continue;
      lugares++; o.set(p.x, chao + 1.62, p.z);
      if (pilha.filter(v => { d.copy(v).sub(o); r.far = d.length() - 0.05; r.set(o, d.normalize()); return !r.intersectObjects(g.children, false).length; }).length >= pilha.length / 4) veem++;
    }
    lid.rotation.x = antes; return { key, lugares, veem };
  });
};
module.exports = { quinasDosBaus, pior, vistosNaRuina, ouroAVista };
