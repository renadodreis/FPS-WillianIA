/* ================================================================
   O HELICÓPTERO SEM PILOTO, NA TELA (js/heli.js com a regra de
   js/veiculo-vida.js HELI_SOLTO): quem sai no ar deixa o helicóptero
   descer a 6 m/s até o chão que sustenta, em tempo de JOGO (pausa não
   desce); largado rápido no ar, ele bate e explode ao tocar o chão.
   O servidor e os bots: test/heli-sem-piloto.test.js.

   ÂNCORAS: a conta escrita aqui (y0 − 6·t) e o piso do heliponto e da rua
   pelo mundo da semente em Node (test/helpers/piso-node.js `piso`).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos } = require('./helpers/piso-node.js');

describe('helicóptero sem piloto na tela', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, W;
  before(async () => {
    W = await mundoComPisos(424242);
    h = await bootGame({ port: 29442 });
  });
  after(async () => { if (h) await h.close(); });

  /* embarca no heliponto, leva o helicóptero a (x, y, z) com a velocidade `vel` e sai (pulando, no ar) */
  const voarESair = `window.voarESair = (x, y, z, vel) => {
    const { G } = window.QA, H = G.Heli, s = G.Structures.heliSpot;
    window.__BR_active = false;   // solo: a batida é conta local
    window.QA.reset(s.x + 2, s.z + 2);
    G.player.pos.set(s.x + 2, s.y, s.z + 2);
    if (!H.tryEnter()) return { entrou: false };
    H.group.position.set(x, y, z); H.group.updateMatrixWorld(true);
    H.vel.set(vel, 0, 0);
    const saiu = H.exit(true);
    return { entrou: true, saiu, voando: G.state.flying, y0: H.group.position.y };
  };`;

  it('largado devagar 25 m acima do heliponto: desce a 6 m/s, para na pausa, e assenta no heliponto inteiro', async () => {
    await h.page.evaluate(voarESair);
    const r = await h.play(() => {
      const { G } = window.QA, H = G.Heli, s = G.Structures.heliSpot;
      const a = window.voarESair(s.x, s.y + 25, s.z, 0);
      window.QA.tick(60);
      const y1 = H.group.position.y;
      G.state.paused = true; window.QA.tick(60); const yPausa = H.group.position.y; G.state.paused = false;
      window.QA.tick(400);
      const it = G.Veiculos.porId('heli');
      return { ...a, s, y1, yPausa, yFim: H.group.position.y, estado: it.estado };
    });
    const pouso = W.piso(r.s.x, r.s.z, r.y0) + 0.05;
    console.log(`      largado a ${r.y0.toFixed(2)}: 1 s depois ${r.y1.toFixed(2)} (a conta: ${(r.y0 - 6).toFixed(2)}), pousou a ${r.yFim.toFixed(2)} (o heliponto: ${pouso.toFixed(2)})`);
    assert.equal(r.entrou && r.saiu && !r.voando, true, `não embarcou e saiu: ${JSON.stringify(r)}`);
    assert.ok(Math.abs(r.y1 - (r.y0 - 6)) < 0.15, `1 s depois de largado está a ${r.y1.toFixed(2)}, a conta pede ${(r.y0 - 6).toFixed(2)}`);
    assert.ok(Math.abs(r.yPausa - r.y1) < 1e-6, `desceu ${(r.y1 - r.yPausa).toFixed(2)} m com o jogo em pausa`);
    assert.ok(Math.abs(r.yFim - pouso) < 0.02, `assentou a ${r.yFim.toFixed(2)}, o heliponto pede ${pouso.toFixed(2)}`);
    assert.equal(r.estado, 'inteiro', 'largado devagar, explodiu');
  });

  it('largado a 20 m/s 30 m acima da rua: bate no chão e explode', async () => {
    await h.page.evaluate(voarESair);
    const { CITY } = W.t, x = CITY.x + 140, z = CITY.z - 60;
    const chao = Math.max(W.piso(x, z, 999), -5);
    const r = await h.play(L => {
      const { G } = window.QA, H = G.Heli;
      const a = window.voarESair(L.x, L.chao + 30, L.z, 20);
      const it = G.Veiculos.porId('heli');
      window.QA.tick(240);
      const aos4 = it.estado;
      window.QA.tick(120);
      return { ...a, aos4, aos6: it.estado, y: H.group.position.y };
    }, { x, z, chao });
    console.log(`      largado a ${(r.y0 - chao).toFixed(1)} m do chão: aos 4 s ${r.aos4}, aos 6 s ${r.aos6}`);
    assert.equal(r.entrou && r.saiu, true, `não embarcou e saiu: ${JSON.stringify(r)}`);
    assert.equal(r.aos4, 'inteiro', 'explodiu antes de chegar ao chão (30 m a 6 m/s são 5 s)');
    assert.equal(r.aos6, 'destruido', `não explodiu ao bater: ${JSON.stringify(r)}`);
  });
});
