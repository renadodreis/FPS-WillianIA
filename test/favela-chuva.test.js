/* ================================================================
   A CHUVA NO MORRO: debaixo de peça não chove, no beco aberto chove.

   O telhado climático (js/cover.js) é a regra que esconde a gota; aqui ele é
   montado como o jogo monta (game.js: pisos com área de teto, os telhados do
   morro pelos fieldRoofs do js/structures.js) e medido contra as PEÇAS do
   morro (js/favela.js), que são o que se desenha, caixa por caixa
   (js/faveladesenho.js) — não contra a lista de telhados, que é o conserto.

   Antes: 2 300 de 18 167 pontos debaixo de peça descobertos na 424242
   (cobertura 704, puxadinho 843, sacada 492, guarita 100, laje 30...).
   Controle: no beco, longe de qualquer peça por cima, a chuva continua.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const Bots = require('../scripts/bots.js');

const JS = path.join(__dirname, '..', 'js');
const importar = f => import(url.pathToFileURL(path.join(JS, f)).href);
let F, createCover;
before(async () => { F = await importar('favela.js'); ({ createCover } = await importar('cover.js')); });

async function morro(semente) {
  const t = await Bots.createBotTerrain(semente), H = t.heightAt, m = F.montadaDe(H), C = createCover();
  for (const p of m.pisos) {                      // game.js, o laço das lajes
    if (p.ramp || p.superficie || (p.x1 - p.x0) * (p.z1 - p.z0) < 6) continue;
    C.addRoofRect({ x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, roofY: p.y, sourceId: 'slab' });
  }
  for (const r of m.telhados) C.addRoofRect({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, roofY: r.y, sourceId: 'campo' });
  return { H, m, C };
}

for (const semente of [424242, 777]) {
  describe(`chuva no morro, semente ${semente}`, () => {
    it('debaixo de toda peça larga com vão embaixo, nenhuma gota', async () => {
      const { H, m, C } = await morro(semente);
      let n = 0;
      const ruins = {};
      for (const p of m.pecas) {
        if (p.noBullet || p.x1 - p.x0 < 0.5 || p.z1 - p.z0 < 0.5) continue;
        const y = p.y0 - 1;                          // um metro abaixo da peça, onde a gota se vê
        for (let x = p.x0 + 0.1; x < p.x1 - 0.05; x += 0.4) for (let z = p.z0 + 0.1; z < p.z1 - 0.05; z += 0.4) {
          if (y < H(x, z) + 0.2) continue;
          n++;
          if (!C.isCovered(x, y, z)) ruins[p.parte] = (ruins[p.parte] || 0) + 1;
        }
      }
      assert.ok(n > 10000, `cenário: só ${n} pontos debaixo de peça`);
      assert.deepEqual(ruins, {}, `pontos descobertos debaixo de peça, por parte: ${JSON.stringify(ruins)}`);
    });

    it('no beco aberto a chuva continua', async () => {
      const { m, C } = await morro(semente);
      let livres = 0, chove = 0;
      for (const q of m.caminhos.nos) {
        const y = q.y + 1.5;
        if (m.pecas.some(p => !p.noBullet && q.x > p.x0 - 0.3 && q.x < p.x1 + 0.3 && q.z > p.z0 - 0.3 && q.z < p.z1 + 0.3 && p.y1 > y)) continue;
        livres++;
        if (!C.isCovered(q.x, y, q.z)) chove++;
      }
      assert.ok(livres > 100, `cenário: só ${livres} pontos de caminho a céu aberto`);
      assert.ok(chove / livres > 0.97, `a chuva sumiu de ${livres - chove} de ${livres} pontos de beco a céu aberto`);
    });
  });
}
