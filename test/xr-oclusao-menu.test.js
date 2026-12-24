/* ================================================================
   QA — A PARTIDA COMEÇA COM O MAPA PRONTO PARA A AJUDA DE MIRA.

   O DEFEITO. A grade do que a tela desenha só se montava com a partida rodando.
   Malha pendente tampa todo alvo, então nos primeiros segundos no meio do mapa a
   ajuda recusava inimigo que estava na tela (4 de 9 tiros, com o processador 4x
   mais lento). No menu do VR ela tem tempo de sobra.
   ================================================================ */
'use strict';
const { it } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

it('no menu do VR, antes de começar, as malhas do mapa ficam prontas', { skip: !CHROME && 'Chrome não encontrado' }, async t => {
  const h = await bootEmVR(bootGame, { port: 28437, emJogo: false });
  try {
    const r = await h.play(async () => {
      const O = window.__game.Oclusao, le = () => ({ malhas: O.estado().malhas, pendentes: O.pendentes, comecou: window.__game.state.started });
      const t0 = performance.now(); let v = le();
      while (performance.now() - t0 < 60000 && !(v.malhas > 100 && v.pendentes === 0)) { await new Promise(ok => setTimeout(ok, 250)); v = le(); }
      return { ...v, s: +((performance.now() - t0) / 1000).toFixed(1) };
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.comecou, false, 'cenário: a partida já tinha começado');
    assert.ok(r.malhas > 100, `só ${r.malhas} malhas registradas no menu`);
    assert.equal(r.pendentes, 0, `${r.pendentes} malhas ainda tampam tudo`);
  } finally { await h.close(); }
});
