/* O ROJÃO DO OLHEIRO (js/rojao.js): sobe, estoura no alto, some, e não custa nada parado. */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { importar } = require('./helpers/pve-mundo');

async function cena() {
  const THREE = await import('three'), { criarRojao } = await importar('rojao.js'), scene = new THREE.Scene(), sons = [];
  const J = criarRojao({ scene, SFX: { explosion: () => sons.push('estouro'), cannonWind: () => sons.push('assobio') } });
  /* os grãos desenhados: onde estão, e o mais forte da cor */
  const graos = () => { const m = new THREE.Matrix4(), v = new THREE.Vector3(), r = []; for (let i = 0; i < J.malha.count; i++) { J.malha.getMatrixAt(i, m); v.setFromMatrixPosition(m); r.push({ x: v.x, y: v.y, z: v.z, cor: Math.max(J.malha.instanceColor.getX(i), J.malha.instanceColor.getY(i)) }); } return r; };
  return { THREE, J, scene, sons, graos };
}

describe('Rojão do olheiro', () => {
  it('sobe mais de 20 m, estoura três vezes acima do branco e some em menos de 7 s', async () => {
    const { J, sons, graos } = await cena(); assert.equal(J.malha.visible, false);
    J.soltar({ x: 100, y: 40, z: -5 });
    let alto = 0, largo = 0, forte = 0, t = 0;
    for (; t < 10 && (t < 1 || J.malha.visible); t += 1 / 60) {
      J.update(1 / 60); const G = graos();
      for (const g of G) { alto = Math.max(alto, g.y - 40); largo = Math.max(largo, Math.hypot(g.x - 100, g.z + 5)); }
      if (G.length > 20) forte = Math.max(forte, G.map(g => g.cor).sort((a, b) => a - b)[G.length >> 1]);      // o do meio: uma brasa só não faz clarão
    }
    assert.ok(alto > 20 && alto < 60, `subiu ${alto.toFixed(1)} m`); assert.ok(largo > 8, `abriu ${largo.toFixed(1)} m`);
    assert.ok(forte > 4, `clarão ${forte}: o brilho do pós só pega cor acima do branco`);
    assert.deepEqual(sons, ['assobio', 'estouro', 'estouro', 'estouro']);
    assert.ok(t < 7 && !J.malha.visible && J.malha.count === 0, `ainda desenhado depois de ${t.toFixed(1)} s`);
  });
  it('é uma malha só, sem luz e sem mexer no sorteio do mundo', async () => {
    const R = Math.random; let n = 0, luz = 0; Math.random = () => { n++; return R(); };
    try { const { J, scene } = await cena(); J.soltar({ x: 0, y: 0, z: 0 }); for (let i = 0; i < 200; i++) J.update(1 / 60); scene.traverse(o => { if (o.isLight) luz++; }); assert.equal(scene.children.length, 1); assert.equal(J.malha.material.toneMapped, false); }
    finally { Math.random = R; }
    assert.equal(luz, 0, 'luz nova recompila todos os shaders'); assert.equal(n, 4, `consumiu ${n} números do sorteio (4 são do UUID da cena)`);
  });
  it('JOGAR DE NOVO apaga o que está no ar', async () => {
    const { J, sons } = await cena(); J.soltar({ x: 0, y: 0, z: 0 }); for (let i = 0; i < 30; i++) J.update(1 / 60);
    assert.ok(J.malha.count > 0); J.recomecar(); assert.ok(!J.malha.visible && !J.noAr);
    for (let i = 0; i < 120; i++) J.update(1 / 60); assert.ok(!sons.includes('estouro'), 'o rojão da partida passada estourou na nova');
  });
});
