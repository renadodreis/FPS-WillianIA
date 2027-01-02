/* A CIDADE CAI ENQUANTO O MORRO REGISTRA O QUE QUEBRA (js/quebraveis.js, `doMorro`).
   O registro leva dezenas de quadros e guarda paredes por índice. A cidade destruída tira as paredes dela da lista viva:
   o índice passava a apontar para outra parede, ou para nenhuma, e o erro parava o laço do jogo.
   Aqui o registro roda de novo na página, com a cidade caindo em cada etapa dele, e tem de dar o de sempre. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame, CHROME } = require('./helpers/harness.js');

describe('a cidade cai enquanto o morro registra o que quebra', { skip: !CHROME && 'Chrome não encontrado', timeout: 120000 }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: 21944, online: false });
    r = await h.play(async () => {
      const G = window.__game, S = G.Structures, { THREE } = window.__MP;
      for (let i = 0; i < 1500 && !G.Quebra.estado().morro; i++) window.QA.tick(1);
      const { criarQuebraveis } = await import('/js/quebraveis.js');
      const ordem = S.walls.slice();      // restaurada, a cidade volta no FIM da lista, e a queda seguinte não deslocaria mais ninguém
      const rodada = cai => {
        const Q = criarQuebraveis({ scene: new THREE.Scene(), Structures: S, csmMat: m => m, FX: {}, SFX: {}, groundAt: () => 0, rayBlockedAt: () => false, camera: new THREE.PerspectiveCamera() });
        const antes = S.walls.length;
        let n = 0, erro = null, tirou = 0;
        try {
          for (; n < 2000 && !Q.estado().morro; n++) {
            if (n === cai) { S.city.destroy(); tirou = antes - S.walls.length; }
            Q.update(1 / 60);
          }
        } catch (e) { erro = String(e); }
        const e = Q.estado();
        if (cai >= 0) { S.city.restore(); S.walls.splice(0, S.walls.length, ...ordem); }
        return { cai, quadros: n, tirou, erro, pronto: e.morro, objetos: e.objetos, descartados: e.descartados, lugares: e.lugares, paredes: S.walls.length };
      };
      const inteira = rodada(-1);
      return { jogo: G.Quebra.estado().morro, inteira, caindo: [1, 3, 8, Math.round(inteira.quadros / 2)].map(rodada) };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('o registro é o mesmo em qualquer quadro em que ela caia', () => {
    assert.ok(r.jogo && r.inteira.pronto && r.inteira.quadros > 20 && r.inteira.lugares > 50, JSON.stringify(r.inteira));
    for (const c of r.caindo) {
      assert.ok(c.tirou > 300, `a cidade não caiu: ${JSON.stringify(c)}`);
      assert.deepEqual([c.erro, c.objetos, c.descartados, c.lugares], [null, r.inteira.objetos, r.inteira.descartados, r.inteira.lugares], JSON.stringify({ c, inteira: r.inteira }));
    }
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
