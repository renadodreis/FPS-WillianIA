/* O RADAR DESENHA MESMO COM OS MODELOS NA FILA (index.html `__radarCedo`; game.js, MiniMap). São 4 KB, e
   pedidos pelo jogo entravam atrás dos modelos: no 4G de 4 Mbit o mapa só aparecia 8 s depois do toque.
     - o pedido sai antes de qualquer modelo, uma vez só, e o radar desenha com ele;
     - se o do começo falha, o jogo pede de novo e o radar desenha.
   ÂNCORA: os pedidos que o navegador faz e os pixels do radar na tela.
   REINJEÇÃO: sem o pedido do index.html, ele sai depois dos modelos. Portas 29907 e 29908. */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

/* conta os workers do radar e, se pedido, manda o primeiro para um arquivo que não existe */
const conta = falha => `(() => { const W = window.Worker; let falta = ${falha}; window.__radares = 0;
  window.Worker = function (u, o) { const meu = String(u).includes('minimap-worker'); if (meu) window.__radares++; return new W(meu && falta-- > 0 ? 'js/nao-existe.js' : u, o); }; })();`;

async function sobe(t, port, falha) {
  const h = await bootGame({ port, online: false, initScripts: [conta(falha)] });
  t.after(() => h.close());
  return h.play(async () => {
    /* o canvas foi entregue ao worker: `drawImage` lê o que ele desenhou de verdade */
    const cv = document.getElementById('minimap'), k = document.createElement('canvas'); k.width = k.height = 60;
    const g = k.getContext('2d', { willReadFrequently: true }); let pintados = 0;
    for (let i = 0; i < 60 && pintados < 40; i++) {
      window.QA.tick(8); await new Promise(r => setTimeout(r, 60));
      g.clearRect(0, 0, 60, 60); g.drawImage(cv, 0, 0, 60, 60);
      pintados = 0; const d = g.getImageData(0, 0, 60, 60).data; for (let j = 3; j < d.length; j += 4) if (d[j] > 20) pintados++;
    }
    const quando = n => { const e = performance.getEntriesByType('resource').find(r => r.name.split('?')[0].endsWith(n)); return e ? Math.round(e.startTime) : null; };
    return { radares: window.__radares, pintados, radar: quando('/minimap-worker.js'), modelo: Math.min(...performance.getEntriesByType('resource').filter(r => r.name.includes('.glb')).map(r => Math.round(r.startTime))) };
  });
}

describe('O radar vem antes dos modelos', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  it('é pedido antes de qualquer modelo, uma vez só, e desenha', async t => {
    const r = await sobe(t, 29907, 0); t.diagnostic(JSON.stringify(r));
    assert.ok(r.radar !== null && r.radar < r.modelo, JSON.stringify(r));
    assert.equal(r.radares, 1); assert.ok(r.pintados >= 40, JSON.stringify(r));
  });
  it('caiu o do começo: o jogo pede de novo, e o radar desenha', async t => {
    const r = await sobe(t, 29908, 1); t.diagnostic(JSON.stringify(r));
    assert.equal(r.radares, 2); assert.ok(r.pintados >= 40, JSON.stringify(r));
  });
});
