'use strict';
const { it } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame } = require('./helpers/harness');

it('outros jogadores emitem passos por distância percorrida, sem denunciar agachados, saltos ou correções de rede', async () => {
  const h = await bootGame({ port: 3796 });
  try {
    const contagem = await h.play(async () => {
      const { MP } = window.QA;
      await MP.SFX.init();
      const pos = MP.player.pos.clone();
      pos.y = MP.groundAt(pos.x, pos.z, pos.y);
      const ator = { group: { position: pos }, alive: true, car: -1, crouch: 0 };
      const original = MP.SFX.step;
      let n = 0;
      MP.SFX.step = (run, p, piso) => { if (p === pos && piso) n++; };
      try {
        function andar(metros) {
          if (!MP.somDosPassos) return 0;
          const antes = n;
          for (let i = 0; i < 60; i++) MP.somDosPassos(ator, metros / 60, 1 / 60);
          return n - antes;
        }
        const normal = andar(6);
        ator.crouch = 1;
        const agachado = andar(2);
        ator.crouch = 0;
        const saltoRede = andar(100);
        pos.y += 5;
        const ar = andar(6);
        return { normal, agachado, saltoRede, ar };
      } finally { MP.SFX.step = original; }
    });
    assert.ok(contagem.normal >= 2 && contagem.normal <= 4);
    assert.equal(contagem.agachado + contagem.saltoRede + contagem.ar, 0);
  } finally { await h.close(); }
});
