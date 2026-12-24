/* ================================================================
   QA — NADA TAMPA A VISÃO.

   O DEFEITO (relato do dono): "armas que tampam a visão, miras que estão
   tapadas"; "a 12 é a arma mais bugada, tapa toda a visão, mira zoada". Medido
   antes, pelo olho direito: a 12 cobria 9,9 % da vista no quadril; o fuzil
   mirando tapava 44 % do miolo da vista e 60 % do alvo a 10 m; a DMR, 71 %.

   O TETO sai de arma real na mesma pose, que é o que os jogos de tiro de VR
   usam (Pavlov, Onward e Contractors modelam em escala 1:1; docs/vr/
   referencia-arma-mira.md). Um fuzil de 5 cm de largura a 40 cm do olho são
   7° de vista. E a mira é de ver ATRAVÉS: o que se quer acertar aparece.
     quadril   ≤ 6 % da vista de cada olho, e NADA no círculo central de 20°
     mirando   ≤ 10 % da vista de cada olho
     o alvo    olho dominante vê ≥ 85 % do tronco a 10 e a 25 m;
               o outro olho, ≥ 85 % também (é ele que mantém o alvo à vista)
     inteira   nada de coronha cortada pelo plano próximo, com o chão aparecendo
               por dentro (com a 12 no olho direito eram 2,2 % da vista; o
               0,15 % é a fresta de chanfro do guarda-mato, não corte)
   O LANÇADOR tem teto próprio (6,5 e 12 %): o tubo de 7 cm vai no ombro,
   colado à bochecha, e enche o canto de baixo do lado dele. O miolo da vista e
   o alvo seguem a regra de todos. Eram 21,6 % no quadril e 21,9 % mirando.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { montar } = require('./helpers/vista-arma');

const TETO = { quadril: 6, miolo: 0, mirando: 10, tronco: 85, oca: 0.15 }, NO_OMBRO = { ...TETO, quadril: 6.5, mirando: 12 };
const ARMAS = [0, 1, 2, 3, 4, 5, 6, 7];

describe('a arma não tampa a visão', () => {
  let B;
  before(async () => { B = await montar(ARMAS); });
  for (const i of ARMAS) {
    it(`arma ${i}: cabe no teto, nos dois olhos, no quadril e mirando`, () => {
      const teto = i === 3 ? NO_OMBRO : TETO, g = B.arsenal[i], quadril = B.pose(i, false).slice(), mirando = B.pose(i, true), f = v => v.toFixed(1), ruins = [];
      assert.equal(g.modelStatus, 'ready');
      assert.ok(quadril.length > 9000 && mirando.length > 9000, 'a arma não foi desenhada: nada seria medido');
      ['esquerdo', 'direito'].forEach((olho, e) => {
        const q = B.cobre(quadril, e), m = B.cobre(mirando, e);
        console.log(`      ${g.name.padEnd(20)} olho ${olho.padEnd(8)} quadril ${f(q.vista)} % (miolo ${f(q.centro)}) · mirando ${f(m.vista)} % (miolo ${f(m.centro)})`);
        if (q.vista > teto.quadril) ruins.push(`${olho}: no quadril tapa ${f(q.vista)} % da vista`);
        if (q.centro > teto.miolo) ruins.push(`${olho}: no quadril entra ${f(q.centro)} % no miolo`);
        if (m.vista > teto.mirando) ruins.push(`${olho}: mirando tapa ${f(m.vista)} % da vista`);
        const oc = B.oca(mirando, e);
        if (oc > teto.oca) ruins.push(`${olho}: mirando, a arma aparece cortada e oca em ${f(oc)} % da vista`);
        for (const D of g.melee ? [] : [10, 25]) {
          const a = B.alvo(mirando, e, D);
          console.log(`        alvo a ${D} m: vê ${f(a.tronco)} % do tronco, ${f(a.corpo)} % do corpo`);
          if (a.tronco < teto.tronco) ruins.push(`${olho}: a ${D} m vê só ${f(a.tronco)} % do tronco do alvo`);
        }
      });
      assert.deepEqual(ruins, []);
    });
  }
});
