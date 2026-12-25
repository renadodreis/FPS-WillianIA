/* ================================================================
   NO PC, OS CARTÕES DO BAÚ NÃO COBREM A LISTA DE ARMAS (laudo online-11).

   O #brToast ficava a 190 px da base, fixo; a lista de armas (#slots) nasce a
   108 px e cresce para cima. Com 5 ou 6 armas, numa janela de 960 × 540, o kit
   médico e a munição ficavam em cima das linhas de cima da lista. Agora os
   cartões se apoiam no topo dela.

   RÉGUA: os retângulos que a página DESENHA (getBoundingClientRect) de cada
   cartão e de cada linha da lista, com o baú aberto pela tecla E no jogo de
   verdade. Porta 4228.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const { instalarLevar } = require('./helpers/levar');

const dorme = ms => new Promise(r => setTimeout(r, ms));

describe('cartões do baú e lista de armas', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h, bot;
  before(async () => {
    h = await bootGame({ port: 4228, viewport: { width: 960, height: 540 }, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300' } });
    bot = await startBRMatch(h, { flags: { cidade: false, gas: 'off', golem: false } });
    await h.play(instalarLevar);
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('com seis armas, nenhum cartão em cima de linha da lista, e eles ficam logo acima dela', async t => {
    const medidas = [];
    for (const n of [6, 2]) {
      const key = await h.play(async n => {
        const G = window.__game;
        G.arsenal.forEach((w, i) => { w.locked = i >= n; });
        G.switchWeapon(1); G.switchWeapon(0);
        const P = window.__MP.player.pos, c = window.__BR_debug.crates.filter(o => !o.opened && o.key !== 'torre')
          .sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
        const s = Math.sin(c.dado.ry), z = Math.cos(c.dado.ry);
        await window.__levar(c.x + s * 1.3, G.groundAt(c.x + s * 1.3, c.z + z * 1.3, c.g.position.y + 0.6), c.z + z * 1.3);
        await new Promise(r => setTimeout(r, 300));
        return c.key;
      }, n);
      await h.page.keyboard.press('e');
      await h.page.waitForFunction(k => window.__BR_debug.crates.find(o => o.key === k).opened && document.querySelectorAll('#brToast div').length > 0, { timeout: 8000 }, key);
      await dorme(400);
      const m = await h.play(() => {
        const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
        const cartoes = [...document.querySelectorAll('#brToast div')].map(R), linhas = [...document.querySelectorAll('#slots .slot')].map(R);
        const sobre = [];
        cartoes.forEach((a, i) => linhas.forEach((b, j) => {
          const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), hh = Math.min(a.b, b.b) - Math.max(a.t, b.t);
          if (w > 0 && hh > 0) sobre.push([i, j + 1, Math.round(w * hh)]);
        }));
        const topoLista = Math.min(...linhas.map(b => b.t)), baseCartoes = Math.max(...cartoes.map(a => a.b));
        return { cartoes: cartoes.length, linhas: linhas.length, sobre, folga: Math.round(topoLista - baseCartoes) };
      });
      medidas.push({ n, ...m });
    }
    t.diagnostic(JSON.stringify(medidas));
    const [seis, duas] = medidas;
    assert.ok(seis.linhas === 6 && seis.cartoes >= 1, `cenário: ${seis.linhas} linhas, ${seis.cartoes} cartões`);
    assert.deepEqual(seis.sobre, [], 'cartão em cima de linha da lista (cartão, linha, px²)');
    assert.ok(seis.folga >= 0 && seis.folga <= 24, `com seis armas os cartões ficam a ${seis.folga} px do topo da lista`);
    assert.deepEqual(duas.sobre, [], 'com duas armas, cartão em cima da lista');
  });
});
