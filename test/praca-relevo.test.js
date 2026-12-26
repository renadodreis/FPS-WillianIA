/* ================================================================
   A PRAÇA DA TORRE POUSA NO RELEVO. O mobiliário da praça (bancos,
   floreira, hidrante, lixeira) nascia na cota da cidade: o banco oeste ficava
   0,24 a 0,27 m no ar na semente 424242 e o leste afundava 0,24 m na 777123.
   Medido contra o relevo do servidor (Bots.createBotTerrain), não contra a
   conta do código: a base de cada peça toca o chão debaixo dela, e o assento
   do banco, onde o civil senta (js/civis.js, bancoEm), fica a 0,45 m do chão.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const Bots = require('../scripts/bots.js');

describe('praça no relevo', () => {
  it('nada da praça flutua nem afunda; o assento do banco a 0,45 m do chão', async () => {
    const P = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'paredes.js')).href);
    for (const s of [424242, 7, 777123, 99]) {
      const t = await Bots.createBotTerrain(s);
      const m = P.construirMundoSolido({ worldSeed: s, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
      for (const p of m.cidade.acabamento.praca) {
        const a = p.w ? p.w / 2 : p.r, b = p.d ? p.d / 2 : p.r;
        let ar = 0;   // a maior folga entre a base desenhada e o chão, nos cantos e no meio
        for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) ar = Math.max(ar, (p.y - p.h / 2) - t.heightAt(p.x + u * a * 0.98, p.z + v * b * 0.98));
        assert.ok(ar <= 0, `${s}: peça da praça em (${(p.x - m.cidade.cx).toFixed(1)}, ${(p.z - m.cidade.cz).toFixed(1)}) com a base ${ar.toFixed(3)} m acima do chão`);
        assert.ok(ar > -0.6, `${s}: peça enterrada ${(-ar).toFixed(2)} m`);
        if (p.w === 2.4) {   // banco: o assento
          const assento = (p.y + p.h / 2) - t.heightAt(p.x, p.z);
          assert.ok(assento > 0.42 && assento < 0.5, `${s}: assento do banco a ${assento.toFixed(3)} m do chão`);
        }
      }
    }
  });
});
