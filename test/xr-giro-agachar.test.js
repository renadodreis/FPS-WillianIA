/* O analógico direito gira (lado) e agacha (baixo). Um gesto, um verbo: descer o
   polegar torto não pode girar a vista, e girar com ele meio caído tem de girar. */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

describe('agachar e girar no mesmo analógico', () => {
  let turn, input;
  before(async () => { turn = await import('../js/xr/xrturn.js'); input = await import('../js/xr/xrinput.js'); });
  const fontes = (x, y) => [{ handedness: 'right', gamepad: { axes: [0, 0, x, y], buttons: [] } }];
  const polar = (graus, r = 1) => [r * Math.sin(graus * Math.PI / 180), r * Math.cos(graus * Math.PI / 180)]; // 0° = para baixo

  /* o gesto inteiro: desce em 80 ms, segura 300 ms, volta */
  function gesto(graus, modo) {
    const g = turn.criarGiroXR(), e = input.criarEntradaXR();
    g.preferir({ modo });
    let agachou = false;
    for (let i = 0; i < 40; i++) {
      const r = i < 6 ? i / 6 : i < 28 ? 1 : Math.max(0, 1 - (i - 28) / 6);
      const f = fontes(...polar(graus, r));
      g.atualizar(1 / 72, turn.eixoDeGiro(f));
      agachou = e.ler(f).agachar || agachou;
    }
    return { giro: Math.abs(g.yaw) * 180 / Math.PI, agachou };
  }
  for (const modo of ['suave', 'passos']) {
    for (const fora of [0, 15, 28, -28]) {
      it(`${modo}: descer o polegar a ${fora}° do eixo agacha e não gira`, () => {
        const r = gesto(fora, modo);
        assert.ok(r.giro < 1, `agachar girou a vista ${r.giro.toFixed(1)}°`);
        assert.ok(r.agachou, 'não agachou');
      });
    }
    it(`${modo}: girar com o polegar 30° caído gira igual ao polegar reto`, () => {
      const r = gesto(60, modo), reto = gesto(90, modo);
      assert.equal(r.agachou, false);
      assert.ok(r.giro > reto.giro * 0.8, `girou ${r.giro.toFixed(1)}° contra ${reto.giro.toFixed(1)}°`);
    });
  }
});
