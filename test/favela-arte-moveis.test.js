/* ================================================================
   MORRO DO VAGALUME: O MÓVEL NÃO PRENDE NINGUÉM.

   Quem julga é o corpo do jogador numa grade (test/helpers/a-pe.js: corre, pula,
   cai da laje de cima) sobre as paredes do jogo, sem saber o que é móvel. As sementes
   são as que tinham o defeito: o canto entre as mesas e a parede do bar (1, 9 e 13) e o
   vão entre a caixa d'água e a piscininha da laje (8 e 12).

   Mutante (js/favelamoveis.js), com o número que este arquivo deu:
   1. sem `fechaCanto`: 14 lugares de onde não se volta, nas cinco sementes.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { mundoReal, importar } = require('./helpers/pve-mundo.js');
const { criarPasseio } = require('./helpers/a-pe.js');

const AREA = { x0: 425, x1: 539, z0: -62, z1: 112 };

describe('Morro do Vagalume: os móveis', () => {
  it('de todo canto em que se cai entre os móveis dá para sair', async () => {
    const presos = [];
    for (const s of [1, 8, 9, 12, 13]) {
      const F = await importar('favela.js'), { t, paredes } = await mundoReal(s), m = F.montadaDe(t.heightAt), asfalto = [];
      for (const p of m.pisos) t.platforms.push(p);
      for (let x = AREA.x0; x < AREA.x1; x += 0.5) for (let z = AREA.z0; z < AREA.z1; z += 0.5) { const e = t.heightAt.pista.em(x, z); if (e && e.d < 5) asfalto.push([x, z, t.heightAt(x, z)]); }
      const r = criarPasseio({ t, paredes: paredes.filter(b => b.x1 > 420 && b.z1 > -70 && b.z0 < 120), area: AREA }).encher(asfalto);
      assert.ok(r.estados > 60000, `semente ${s}: o passeio só alcançou ${r.estados} lugares`);
      for (const [x, z, y] of r.presos()) presos.push(`semente ${s} (${x.toFixed(1)}, ${(y - t.heightAt.favela.y0).toFixed(1)}, ${z.toFixed(1)})`);
    }
    assert.deepEqual(presos, []);
  });
});
