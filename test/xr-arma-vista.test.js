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
               e, da cabeça aos pés a 25 m, ≥ 75 %: o pé da massa, com 8 mm,
               cobria as duas pernas (eram 65 % com qualquer mira aberta)
     miolo     mirando com mira aberta, ≤ 15 % do círculo central de 20° do
               olho que mira: a caixa da 12, 4,5 cm abaixo da linha, tapava 21,7 %
               (com luneta não vale: ela é o miolo, e quem a mede é o furo)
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

const TETO = { quadril: 6, miolo: 0, mirando: 10, tronco: 85, corpo: 75, miolo20: 15, oca: 0.15 }, NO_OMBRO = { ...TETO, quadril: 6.5, mirando: 12 };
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
        if (e === 1 && ![2, 6].includes(i) && m.centro > teto.miolo20) ruins.push(`${olho}: mirando tapa ${f(m.centro)} % do miolo`);
        const oc = B.oca(mirando, e);
        if (oc > teto.oca) ruins.push(`${olho}: mirando, a arma aparece cortada e oca em ${f(oc)} % da vista`);
        for (const D of g.melee ? [] : [10, 25]) {
          const a = B.alvo(mirando, e, D);
          console.log(`        alvo a ${D} m: vê ${f(a.tronco)} % do tronco, ${f(a.corpo)} % do corpo`);
          if (D === 25 && a.corpo < teto.corpo) ruins.push(`${olho}: a 25 m vê só ${f(a.corpo)} % do corpo do alvo`);
          if (a.tronco < teto.tronco) ruins.push(`${olho}: a ${D} m vê só ${f(a.tronco)} % do tronco do alvo`);
        }
      });
      assert.deepEqual(ruins, []);
    });
  }

  /* O dono: "miras que estão tapadas". A luneta era um tubo reto de 25 a 29 cm
     com a ocular a 20 cm do olho: a ponta de lá, vista em perspectiva, deixava
     47 % do diâmetro, e o resto era o avesso cinza do tubo em cima do alvo.
     O tamanho por fora não pode crescer para comprar o furo: o teto é o que o
     tubo antigo ocupava (tangente 0,1135 na DMR e 0,1160 na AGULHA) + 2 %. */
  for (const [i, fora] of [[2, 0.1135], [6, 0.1160]]) {
    it(`arma ${i}: o furo da luneta é ≥ 80 % do que ela ocupa na vista do olho que mira`, () => {
      const m = B.luneta(B.pose(i, true), 1), pc = m.furo / m.fora * 100;
      console.log(`      ${B.arsenal[i].name}: furo ${pc.toFixed(1)} % do diâmetro · tangente furo ${m.furo.toFixed(4)}, fora ${m.fora.toFixed(4)}`);
      assert.ok(m.furo > 0 && m.fora > m.furo, 'a luneta não está em volta do centro da vista: nada medido');
      assert.ok(pc >= 80, `o furo tem ${pc.toFixed(1)} % do diâmetro`);
      assert.ok(m.fora <= fora * 1.02, `a luneta cresceu na tela: ${m.fora.toFixed(4)} contra ${fora}`);
    });
  }

  /* A parede de dentro dos furos (polegar da DMR, coronha da AGULHA, todo
     guarda-mato) saía do avesso: face de costas não se desenha, e pelo furo
     via-se através da madeira. O volume com sinal acusa: parede virada soma em
     vez de descontar. Quadrado de 4 × 4 com furo de 2 × 2 e 1 de espessura: 12. */
  it('peça com furo é fechada e com a face para fora, venha o contorno em que sentido vier', async () => {
    const { perfil } = await import('../js/armaria.js');
    const fora = [[0, 0], [4, 0], [4, 4], [0, 4]], furo = [[1, 1], [3, 1], [3, 3], [1, 3]];
    for (const a of [fora, [...fora].reverse()]) for (const b of [furo, [...furo].reverse()]) {
      const g = perfil(a, 1, { ch: 0, furos: [b] }), p = g.attributes.position, V = [0, 1, 2].map(() => new B.T.Vector3());
      let vol = 0;
      for (let i = 0; i < p.count; i += 3) { V.forEach((v, k) => v.fromBufferAttribute(p, i + k)); vol += V[0].dot(V[1].cross(V[2])) / 6; }
      assert.ok(Math.abs(vol - 12) < 1e-3, `volume ${vol.toFixed(2)} em vez de 12: a parede do furo está do avesso`);
    }
  });
});
