/* Virar espectador, renascer, trocar de quem se assiste: a vista muda de lugar
   de um quadro para o outro. Em VR isso tem de acontecer no ESCURO. Medido antes:
   864 m num quadro com a tela clara. ÂNCORA: pixel do quadro desenhado logo
   depois do salto, contra o de antes.  Porta 27445. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

describe('salto de cenário em VR', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 27445 }); });
  after(async () => { if (h) await h.close(); });
  it('o primeiro quadro no lugar novo é escuro, e a imagem volta', async () => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, P = MP.player, o = MP.renderer.render, gl = MP.renderer.getContext();
      P.invulnUntil = 1e9; await window.__A.espera(600);
      const l = [], px = new Uint8Array(4);
      MP.renderer.render = function (s, c) {
        const x = o.apply(this, arguments);
        if (s === MP.scene && c === MP.camera) {
          let soma = 0; const w = gl.drawingBufferWidth, a = gl.drawingBufferHeight;
          for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { gl.readPixels((w * i / 8) | 0, (a * j / 8) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); soma += px[0] + px[1] + px[2]; }
          l.push({ x: c.matrixWorld.elements[12], luz: soma / 147 });
        }
        return x;
      };
      await window.__A.espera(300);
      P.pos.set(P.pos.x + 200, G.groundAt(P.pos.x + 200, P.pos.z, 999), P.pos.z);
      await window.__A.espera(900);
      MP.renderer.render = o;
      const k = l.findIndex((q, i) => i && Math.abs(q.x - l[i - 1].x) > 100);
      return { k, antes: k > 0 && l[k - 1].luz, salto: k > 0 && l[k].luz, fim: l.at(-1).luz };
    });
    assert.ok(r.k > 0, 'o salto não aconteceu');
    assert.ok(r.antes > 40 && r.fim > 40, `sem imagem para comparar (${r.antes}, ${r.fim})`);
    assert.ok(r.salto < r.antes * 0.1, `o lugar novo apareceu claro: ${r.salto.toFixed(0)} de luz contra ${r.antes.toFixed(0)}`);
  });
});
