/* ================================================================
   QA — A ARMA COMO MÁQUINA: o que salta, o que anda e quanto custa.

   Em Node, com os módulos de verdade (test/helpers/vista-arma.js). Os defeitos
   que estes casos seguram, medidos antes:
     · o estojo saía para a direita da CÂMERA: com a arma deitada na mão do
       headset ele nascia andando para dentro dela;
     · a 12 de bomba cuspia o estojo no tiro, com a telha ainda na frente;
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
  const estojos = () => { const l = []; cena.traverse(o => { if (o.name === 'estojo' && o.visible) l.push(o); }); return l; };
  const passa = (s, g) => { for (let k = 0; k < Math.round(s * 100); k++) B.WeaponRig.update(0.01, 1, g, 0); };
  const limpa = g => passa(1.6, g);

  for (const [nome, rola] of [['em pé', 0], ['deitada para a esquerda', Math.PI / 2], ['de cabeça para baixo', Math.PI]])
    it(`o estojo sai pela DIREITA DA ARMA, com ela ${nome}`, () => {
      const g = B.arsenal[0]; limpa(g); B.pose(0, false);
      const raiz = g.group.parent; raiz.rotation.z += rola; raiz.updateMatrixWorld(true);
      B.WeaponRig.ejectShell(g);
      const [e] = estojos(); assert.ok(e, 'nenhum estojo saiu');
      const p0 = e.position.clone(); passa(0.05, g);
      const v = e.position.clone().sub(p0).multiplyScalar(20);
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
