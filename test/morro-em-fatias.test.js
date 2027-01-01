/* ================================================================
   A MALHA DO MORRO SAI EM FATIAS PEQUENAS (js/faveladesenho.js, `monta`).

   O gerador é gasto em fatias de poucos ms, no menu e, para quem entra cedo,
   no jogo (`morroDoQuadro`, game.js). Uma fatia nunca é menor que um passo
   dele: o chão inteiro, os doze lugares de uma vez e trinta fachadas eram
   passos de 20 a 50 ms no PC e de 40 a 90 ms num processador 4 vezes mais
   lento, cada um num quadro só.

   ÂNCORA: o relógio em volta de cada `next()` do gerador de verdade, sobre o
   relevo da semente. Contra o ruído do JIT e do coletor, cada passo vale o
   MENOR tempo dele em cinco montagens, e a medida é a parte do total. Na
   geometria, em quinze (as dez a mais param no 'malha'): com a máquina cheia
   (o test:perto roda dois navegadores e quatro arquivos puros juntos) um
   passo de 2 ms perde o processador em metade das vezes, e com cinco o
   mínimo de algum dos 259 passos ainda saía de 9 a 17 ms — 3,3 a 5,6 % em
   6 de 10 rodadas com dez cópias ao mesmo tempo; com quinze, no máximo 2,5 %.
   Números que este arquivo deu (PC, Node): antes, o maior passo era o chão, de
   7,4 a 8,7 % do morro; hoje, de 4,1 a 4,7 %. Mutante: `chao` de uma vez (sem
   o `yield` dele), 7,5 %.

   A PARTE DA PÁGINA é a geometria, até o 'malha': a tinta sai no worker
   (js/favelaoficina.js), e o maior passo do morro inteiro em Node era sempre um
   de tinta, que escondia os da geometria. No navegador, num processador 4×
   mais lento e clicando assim que o botão solta, os maiores passos da
   geometria no jogo eram de 42 a 50 ms (o primeiro dos móveis, as lajes, o
   mato, as primeiras fachadas, a fiação: cada um inteiro ou em lotes grandes)
   e o começo das paredes, 57 ms no menu (o degrau contra todos os degraus em
   `lancesSoltos`). Em Node (mínimo de quinze) eram de 3,4 a 4,0 % da
   geometria; em lotes menores, com a vizinhança do degrau na grade, de 1,1 a
   1,3 % (no navegador, até 16 ms). Mutantes: as lajes de uma vez (sem o
   `yield` delas), 3,3 e 3,8 %; `lancesSoltos` degrau contra todos, 3,2 %.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const Bots = require('../scripts/bots.js');
const { importar } = require('./helpers/favela-desenho.js');

describe('a malha do morro em fatias pequenas', { timeout: 240000 }, () => {
  let rodadas, menor, geometria;
  before(async () => {
    const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (o, k, v) => ((o[k] = v), true) });
    if (!globalThis.document) globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    const THREE = await import('three'), F = await importar('favela.js'), D = await importar('faveladesenho.js');
    const terreno = await Bots.createBotTerrain(424242), m = F.montadaDe(terreno.heightAt);
    rodadas = [];
    for (let r = 0; r < 5; r++) {
      const d = D.desenharFavela({ scene: new THREE.Scene(), montada: m, heightAt: terreno.heightAt, csmMat: x => x, celular: false }), ps = [];
      let malha = -1;
      for (let q; ;) { const a = performance.now(); q = d.monta.next(); ps.push(performance.now() - a); if (q.value === 'malha') malha = ps.length - 1; if (q.done) break; }
      rodadas.push({ ps, malha, vertices: d.malhas.reduce((s, x) => s + x.geometry.attributes.position.count, 0) });
    }
    menor = rodadas[0].ps.map((_, i) => Math.min(...rodadas.map(r => r.ps[i])));
    const mais = [];
    for (let r = 0; r < 10; r++) {
      const d = D.desenharFavela({ scene: new THREE.Scene(), montada: m, heightAt: terreno.heightAt, csmMat: x => x, celular: false }), ps = [];
      for (let q; ;) { const a = performance.now(); q = d.monta.next(); ps.push(performance.now() - a); if (q.done || q.value === 'malha') break; }
      mais.push(ps);
    }
    const ate = rodadas[0].malha + 1;
    geometria = menor.slice(0, ate).map((x, i) => Math.min(x, ...mais.map(ps => ps.length === ate ? ps[i] : Infinity)));
    geometria.iguais = mais.every(ps => ps.length === ate);
  });
  const maiorDe = (ps, t) => { const total = ps.reduce((a, b) => a + b, 0), maior = Math.max(...ps), onde = ps.indexOf(maior);
    t.diagnostic(`${ps.length} passos, ${total.toFixed(0)} ms, o maior ${maior.toFixed(1)} ms (${(100 * maior / total).toFixed(1)} %) no passo ${onde}`); return { total, maior, onde }; };

  it('nenhum passo do gerador passa de 6 % do morro inteiro, e a malha é a mesma passo a passo', t => {
    assert.ok(rodadas.every(r => r.ps.length === rodadas[0].ps.length && r.malha === rodadas[0].malha && r.vertices === rodadas[0].vertices), 'as cinco montagens não deram o mesmo morro');
    const { total, maior, onde } = maiorDe(menor, t);
    assert.ok(rodadas[0].vertices > 100000, `cenário: o morro tem ${rodadas[0].vertices} vértices`);
    assert.ok(maior <= total * 0.06, `o passo ${onde} levou ${maior.toFixed(1)} ms de ${total.toFixed(0)} (${(100 * maior / total).toFixed(1)} %)`);
  });

  it('na geometria, a parte que a página monta, nenhum passo passa de 3 % dela', t => {
    assert.ok(rodadas[0].malha > 0, 'cenário: o gerador não disse quando a geometria ficou pronta');
    assert.ok(geometria.iguais, 'as quinze montagens não chegaram ao mesmo passo da malha');
    const { total, maior, onde } = maiorDe(geometria, t);
    // juntar de novo duas ou três repartições passa por baixo dos 3 %: a contagem dos passos não (259 hoje)
    assert.ok(rodadas[0].malha >= 240, `a geometria sai em ${rodadas[0].malha} passos: alguma repartição se juntou de novo`);
    assert.ok(maior <= total * 0.03, `o passo ${onde} levou ${maior.toFixed(1)} ms de ${total.toFixed(0)} da geometria (${(100 * maior / total).toFixed(1)} %)`);
  });
});
