'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');

describe('Harness BR — prontidão do cliente dinâmico',
  { skip: !CHROME && 'Chrome não encontrado' }, () => {
    it('não inicia a rodada antes de br-game registrar o listener de matchStart', async () => {
      let h, bot, soltar;
      /* PORTEIRA, não relógio: o br-game.js fica preso até o teste soltar (60 s
         é só o teto). Eram 60 s parados de propósito. */
      const porteira = new Promise(r => { soltar = r; });
      try {
        h = await bootGame({
          port: 3299,
          extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '120' },
          delayRequests: [{ fragment: '/br-game.js', ms: 60000, ate: porteira }],
        });
        const readyBeforeStart = await h.play(() => !!window.__BR_debug);
        assert.equal(readyBeforeStart, false,
          'pré-condição inválida: br-game terminou antes do início controlado');

        /* o início é pedido COM o br-game preso, e ele só chega depois que a
           contagem (1 s) já teria acabado: quem pedisse o início sem esperar o
           ouvinte do matchStart perderia a partida aqui, como perdia com 60 s. */
        const inicio = startBRMatch(h);
        inicio.catch(() => {});
        // eslint-disable-next-line fps/espera-fixa-longa -- é a AUSÊNCIA que se prova: a janela tem de passar da contagem de 1 s do servidor
        await new Promise(r => setTimeout(r, 4000));
        assert.equal(await h.play(() => !!window.__BR_debug), false,
          'pré-condição inválida: br-game chegou antes de a porteira abrir');
        soltar();
        bot = await inicio;
        const state = await h.play(() => ({
          phase: window.__BR_debug && window.__BR_debug.S.phase,
          hasPlan: !!(window.__BR_debug && window.__BR_debug.S.plan),
        }));
        assert.deepEqual(state, { phase: 'PLAY', hasPlan: true });
      } finally {
        if (soltar) soltar();
        if (bot) bot.close();
        if (h) await h.close();
      }
    });
  });
