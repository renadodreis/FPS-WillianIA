/* ================================================================
   A BALA SÓ PARA NO QUE ESTÁ NA TELA, TAMBÉM DE LONGE.

   A mobília das cabanas, ruínas, bases, paradas e lojas (THREE.LOD em
   js/structures.js) segura bala a qualquer distância, e só era desenhada a menos
   de 70 m (lojas, 50): de 80 a 150 m, 221 de 7 644 tiros (2,9 %) paravam numa
   varanda, numa mesa ou num balcão que não estava na tela, com 1 a 7 m de vão
   atrás, onde cabe um inimigo.

   ÂNCORA: os triângulos que o renderer desenharia para quem atira dali — o nível
   de cada LOD é o que o próprio three escolhe com a câmera no olho do atirador.
   Porta 4218.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

/* AUTOCONTIDA: roda na página */
async function medir(distancias) {
  const G = window.__game, MP = window.__MP, T = MP.THREE;
  await G.Structures.castle.ready;
  MP.renderer.setAnimationLoop(null); MP.scene.updateMatrixWorld(true);
  const lods = []; MP.scene.traverse(o => { if (o.isLOD && /^(recheioDaParada|loja-)/.test(o.name)) lods.push(o); });
  const RAIO = 13, v = [0, 1, 2].map(() => new T.Vector3());
  // cada lugar: o que se desenha sempre e, à parte, a mobília dele
  const lugares = lods.flatMap(l => (l.userData.centros || [l.position]).map(p => ({ l, x: p.x, y: p.y, z: p.z, fixo: [], movel: [] })));
  MP.scene.traverse(o => {
    const m = o.material; if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry.attributes.position) return;
    let dono = null;
    for (let p = o; p; p = p.parent) {
      if (lods.includes(p)) { dono = p; continue; }
      if (p.isCamera || p.isBone || (!p.visible && !lods.includes(p.parent))) return;
    }
    if (Array.isArray(m) || m.transparent || m.isShaderMaterial) return;
    const p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i += 3) {
      v.forEach((q, j) => q.fromBufferAttribute(p, ix ? ix.getX(i + j) : i + j).applyMatrix4(o.matrixWorld));
      for (const w of lugares) if (v.some(q => Math.hypot(q.x - w.x, q.z - w.z) < RAIO + 4)) (dono ? w.movel : w.fixo).push(...v.flatMap(q => q.toArray()));
    }
  });
  const malha = l => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(l, 3)); g.computeBoundingSphere(); const m = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })); m.updateMatrixWorld(true); return m; };
  const rc = new T.Raycaster(), o = new T.Vector3(), d = new T.Vector3(), cam = new T.PerspectiveCamera();
  let semente = 11; const sorte = () => (semente = (semente * 1664525 + 1013904223) >>> 0) / 4294967296;
  const perto = (m, L) => { rc.set(o, d); rc.near = 0; rc.far = L; const h = rc.intersectObject(m, false)[0]; return h ? h.distance : Infinity; };
  const out = { lugares: lugares.length, mobilia: 0, por: {} };
  for (const D of distancias) out.por[D] = { tiros: 0, noMovel: 0, noAr: 0, ex: [] };
  for (const w of lugares) {
    if (!w.movel.length) continue;
    out.mobilia++;
    const fixo = malha(w.fixo), movel = malha(w.movel);
    for (const D of distancias) {
      const r = out.por[D];
      for (let i = 0; i < 1100; i++) {
        const g = sorte() * 2 * Math.PI, x = w.x + Math.cos(g) * D, z = w.z + Math.sin(g) * D, ax = w.x + (sorte() - 0.5) * 16, az = w.z + (sorte() - 0.5) * 16;
        o.set(x, MP.groundAt(x, z, 100) + 1.62, z);
        d.set(ax, MP.groundAt(ax, az, w.y + 1.5) + 0.2 + sorte() * 1.7, az).sub(o); const L = d.length() + 6; d.normalize();
        const b = MP.rayBlockedAt(o, d, L); if (b > L - 0.01 || Math.hypot(o.x + d.x * b - w.x, o.z + d.z * b - w.z) > RAIO) continue;   // parou antes, ou não parou
        r.tiros++;
        if (Math.abs(perto(movel, L) - b) > 0.2) continue;             // não foi a mobília que segurou
        r.noMovel++;
        cam.position.copy(o); cam.updateMatrixWorld(true); w.l.update(cam);
        if (!w.l.levels[0].object.visible && Math.min(perto(fixo, L), L) - b > 0.35) { r.noAr++; if (r.ex.length < 3) r.ex.push([w.x | 0, w.z | 0, +b.toFixed(1)]); }
      }
    }
  }
  return out;
}

describe('de longe a bala também só para no que está na tela', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  it('nenhum tiro de 75 a 185 m para em mobília que não se desenha', async t => {
    const h = await bootGame({ port: 4218 }); let r;
    try { r = await h.play(medir, [75, 130, 185]); } finally { await h.close(); }
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.mobilia >= 20, `só ${r.mobilia} lugares com mobília achados`);
    for (const [D, q] of Object.entries(r.por)) {
      assert.ok(q.tiros > 800 && q.noMovel > 40, `cenário a ${D} m: ${q.tiros} tiros, ${q.noMovel} na mobília`);
      assert.equal(q.noAr, 0, `a ${D} m, ${q.noAr} de ${q.tiros} tiros pararam em móvel que não está na tela: ${JSON.stringify(q.ex)}`);
    }
    assert.deepEqual(h.pageErrors, []);
  });
});
