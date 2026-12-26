/* ================================================================
   QA — A ARMA COMO MÁQUINA: o que salta, o que anda e quanto custa.

   Em Node, com os módulos de verdade (test/helpers/vista-arma.js). Os defeitos
   que estes casos seguram, medidos antes:
     · o estojo saía para a direita da CÂMERA: com a arma deitada na mão do
       headset ele nascia andando para dentro dela;
     · a 12 de bomba cuspia o estojo no tiro, com a telha ainda na frente;
     · cada estojo no ar era uma malha (16 desenhos a mais no tiroteio): hoje é uma
       malha instanciada por tipo, e o caso conta as malhas e os desenhos;
     · cada arma era 1 a 6 malhas de 700 a 38 000 triângulos vindas da rede.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { montar } = require('./helpers/vista-arma');

const TODAS = [0, 1, 2, 3, 4, 5, 6, 7];
describe('a arma como máquina', () => {
  let B, T, cena;
  before(async () => {
    B = await montar(TODAS); T = B.T;
    cena = B.arsenal[0].group; while (cena.parent) cena = cena.parent;
  });
  /* o que está DESENHADO: cada instância visível das malhas de estojo que estão na cena
     (a posição sai da matriz da instância, a forma da geometria da malha) */
  const estojos = () => {
    const l = [];
    cena.traverse(o => {
      if (!/^estojos/.test(o.name) || !o.isInstancedMesh || !o.visible) return;
      for (let i = 0; i < o.count; i++) {
        const m = new T.Matrix4(); o.getMatrixAt(i, m);
        l.push({ position: new T.Vector3().setFromMatrixPosition(m), geometry: o.geometry });
      }
    });
    return l;
  };
  const passa = (s, g) => { for (let k = 0; k < Math.round(s * 100); k++) B.WeaponRig.update(0.01, 1, g, 0); };
  const limpa = g => passa(1.6, g);

  for (const [nome, rola] of [['em pé', 0], ['deitada para a esquerda', Math.PI / 2], ['de cabeça para baixo', Math.PI]])
    it(`o estojo sai pela DIREITA DA ARMA, com ela ${nome}`, () => {
      const g = B.arsenal[0]; limpa(g); B.pose(0, false);
      const raiz = g.group.parent; raiz.rotation.z += rola; raiz.updateMatrixWorld(true);
      B.WeaponRig.ejectShell(g);
      const [e] = estojos(); assert.ok(e, 'nenhum estojo saiu');
      const p0 = e.position.clone(); passa(0.05, g);
      assert.equal(estojos().length, 1);
      const v = estojos()[0].position.clone().sub(p0).multiplyScalar(20);
      v.y += 9.8 * 0.03;                     // desconta a queda destes 5 passos
      const lado = v.dot(new T.Vector3(1, 0, 0).applyQuaternion(g.group.getWorldQuaternion(new T.Quaternion())));
      raiz.rotation.z -= rola;
      assert.ok(lado > 1.5, `o estojo anda ${lado.toFixed(2)} m/s para a direita da arma`);
    });

  it('a 12 de bomba só cospe o cartucho com a telha atrás; a automática, no tiro', () => {
    for (const [i, na_hora] of [[1, false], [7, true]]) {
      const g = B.arsenal[i]; limpa(g); B.pose(i, false);
      B.WeaponRig.ejectShell(g);
      assert.equal(estojos().length > 0, na_hora, `${g.name}: no instante do tiro`);
      passa(0.25, g);
      assert.equal(estojos().length, 1, `${g.name}: 0,25 s depois`);
      const c = estojos()[0].geometry; c.computeBoundingBox();
      assert.ok(c.boundingBox.max.z - c.boundingBox.min.z > 0.055, 'estojo de fuzil saindo de uma 12');
    }
  });

  it('16 estojos no ar são DOIS desenhos (um por tipo), não 16', () => {
    const fuz = B.arsenal[0], doze = B.arsenal[7]; limpa(fuz); B.pose(0, false);
    for (let k = 0; k < 12; k++) B.WeaponRig.ejectShell(fuz);
    B.pose(7, false);
    for (let k = 0; k < 4; k++) B.WeaponRig.ejectShell(doze);
    passa(0.02, fuz);
    assert.equal(estojos().length, 16, 'os 16 estojos no ar');
    let malhas = 0, nos = 0;
    cena.traverse(o => { if (o.isMesh && o.visible && /estojo/.test(o.name)) { malhas++; nos += o.isInstancedMesh ? 1 : 0; } });
    assert.equal(malhas, 2, `${malhas} malhas de estojo desenhadas`);
    assert.equal(nos, 2, 'as duas são instanciadas');
    // o 17º recicla o mais antigo: continua 16, continua 2
    B.WeaponRig.ejectShell(fuz); passa(0.02, fuz);
    assert.equal(estojos().length, 16);
    limpa(fuz);
    assert.equal(estojos().length, 0, 'acabou o tempo de vida e sobrou estojo');
  });

  it('cada arma cabe em 4 malhas de um material só (a cruz da luneta à parte) e 5 500 triângulos', () => {
    const mats = new Set();
    for (const i of TODAS) {
      const g = B.arsenal[i]; let n = 0, tri = 0;
      g.group.traverse(o => {
        if (!o.isMesh || !/^forja-/.test(o.name)) return;
        n++; tri += o.geometry.attributes.position.count / 3; mats.add(o.material.uuid);
      });
      console.log(`      ${g.name.padEnd(20)} ${n} malhas, ${tri} triângulos`);
      assert.ok(n >= 1 && n <= 4 && tri > 1000 && tri <= 5500, `${g.name}: ${n} malhas, ${tri} triângulos`);
    }
    assert.equal(mats.size, 1, 'as armas deixaram de dividir o material');
  });
});
