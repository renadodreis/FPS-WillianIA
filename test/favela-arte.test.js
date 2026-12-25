/* ================================================================
   MORRO DO VAGALUME: O DESENHO.

   Mede a malha que vai para a placa de vídeo (test/helpers/favela-desenho.js),
   não a lista de móveis que a gerou.

   Mutantes, com o número que este arquivo deu:
   1. `mato` sem olhar o eixo (js/favelaenfeites.js): bananeira do outro lado da
      estrada, a -18,96 m;
   2. `poe` sem o recuo (js/favelamoveis.js): guarda-sol a 10,19 m do eixo;
   3. `chao` sem o corte pela beira (js/faveladesenho.js): cimento em cima do
      asfalto e até -19,62 m, do lado de lá.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { favelaDesenhada, eixoDaPista, doEixo } = require('./helpers/favela-desenho.js');

const semente = k => (k ? (Math.imul(k + 11, 0x9E3779B1) ^ 0x5bd1e995) >>> 0 : 424242);

describe('Morro do Vagalume: o desenho', () => {
  it('nada de pé a menos de 11,5 m do eixo da pista, e nem tinta em cima do asfalto, em 40 sementes', async () => {
    let dePe = Infinity, tinta = Infinity, ondePe = '', ondeTinta = '';
    for (let k = 0; k < 40; k++) {
      const { t, desenho } = await favelaDesenhada(semente(k), { guarda: k === 0 }), eixo = eixoDaPista(t);
      for (const q of desenho.malhas) {
        const p = q.geometry.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          if (p[i] > 505) continue;                          // o eixo nunca passa de 490 no trecho do morro
          const d = doEixo(eixo, p[i], p[i + 2]);
          if (d >= dePe) continue;
          const onde = `semente ${semente(k)}: ${q.name} em (${p[i].toFixed(1)}, ${p[i + 1].toFixed(1)}, ${p[i + 2].toFixed(1)})`;
          if (p[i + 1] - t.heightAt(p[i], p[i + 2]) > 0.12) { dePe = d; ondePe = onde; } else if (d < tinta) { tinta = d; ondeTinta = onde; }
        }
      }
    }
    assert.ok(dePe >= 11.45, `${dePe.toFixed(2)} m do eixo: ${ondePe}`);
    assert.ok(tinta >= 5.4, `chão pintado a ${tinta.toFixed(2)} m do eixo (o asfalto vai até 5): ${ondeTinta}`);
  });
});
