/* ================================================================
   NA PRAÇA DA TORRE O PÉ PISA NO DESENHO. O pátio de asfalto, a calçada e o
   disco da praça são desenhados planos na cota da cidade (js/structures.js:
   asfalto com topo a 0,14 m, calçada a 0,11 m, disco a 0,08 m), mas andava-se
   no relevo, até 0,36 m abaixo deles no lado oeste (semente 424242) — e o
   banco, pousado no desenho, ficava 0,275 m acima do pé de quem senta nele.
   A régua daqui é o DESENHO, escrito à mão a partir das cotas da malha (o
   relevo vale onde passa do desenho, porque ele aparece por cima):
     • o chão em que se anda (js/paredes.js, chaoDaPraca, que vai pro groundAt)
       é o desenho, ponto a ponto;
     • nada do mobiliário da praça flutua sobre o chão em que se anda, nem
       afunda nele; o assento do banco fica a 0,45 m dele.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const Bots = require('../scripts/bots.js');
const importar = f => import(url.pathToFileURL(path.join(__dirname, '..', 'js', f)).href);

describe('praça: o pé no desenho', () => {
  it('o chão da praça é o desenho, e o mobiliário pousa nele', async () => {
    const P = await importar('paredes.js'), CL = await importar('citylayout.js');
    for (const s of [424242, 7, 777123, 99]) {
      const t = await Bots.createBotTerrain(s);
      const m = P.construirMundoSolido({ worldSeed: s, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
      const { cx, cz, gy } = m.cidade, chao = P.chaoDaPraca(t.heightAt, cx, cz, gy);
      const desenho = (x, z) => { const c = CL.cityCategory(x, z); return c === 'road' ? gy + 0.14 : c === 'sidewalk' ? gy + 0.11 : Math.max(gy + 0.08, t.heightAt(x, z) + 0.04); };
      const pe = (x, z) => Math.max(t.heightAt(x, z), chao(x, z));   // o groundAt: o mais alto
      let pior = 0;
      for (let x = -22; x <= 22; x += 0.7) for (let z = -22; z <= 22; z += 0.7) {
        if (x * x + z * z > 22.5 * 22.5 || (Math.abs(x) < 9.6 && Math.abs(z) < 9.6)) continue;
        pior = Math.max(pior, Math.abs(pe(cx + x, cz + z) - Math.max(desenho(cx + x, cz + z), t.heightAt(cx + x, cz + z))));
      }
      assert.ok(pior < 1e-9, `${s}: o pé fica a ${pior.toFixed(3)} m do desenho da praça`);
      for (const p of m.cidade.acabamento.praca) {
        const a = p.w ? p.w / 2 : p.r, b = p.d ? p.d / 2 : p.r;
        let ar = -Infinity;   // a maior folga entre a base desenhada e o chão, nos cantos e no meio
        for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) ar = Math.max(ar, (p.y - p.h / 2) - pe(p.x + u * a * 0.98, p.z + v * b * 0.98));
        assert.ok(ar <= 0, `${s}: peça da praça em (${(p.x - cx).toFixed(1)}, ${(p.z - cz).toFixed(1)}) com a base ${ar.toFixed(3)} m acima do chão`);
        assert.ok(ar > -0.6, `${s}: peça enterrada ${(-ar).toFixed(2)} m`);
        if (p.w === 2.4) {   // banco: o assento
          const assento = (p.y + p.h / 2) - pe(p.x, p.z);
          assert.ok(assento > 0.42 && assento < 0.5, `${s}: assento do banco a ${assento.toFixed(3)} m do chão`);
        }
      }
    }
  });
});
