/* ================================================================
   A CHUVA NAS CONSTRUÇÕES DO CAMPO: paradas da estrada, cabanas, torres de vigia,
   ruínas e bases militares. Debaixo de peça larga não chove; a céu aberto chove.

   O telhado climático (js/cover.js) é montado como o jogo monta (js/structures.js
   põe `climaDoCampo` nos fieldRoofs; game.js, as lajes) e medido contra as PEÇAS que
   se desenham, uma a uma, em Node. É a régua do morro (test/favela-chuva.test.js).

   Vermelho visto (só os telhados e as lajes das paradas, como era), pontos debaixo de
   peça descobertos: 424242, torre 447, cabana 144, parada 58, ruína 38, e 3 778 no que
   a base ganhou; 777, torre 455, cabana 144, parada 58, ruína 35 e base 3 684.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const Bots = require('../scripts/bots.js');

let P, D, T, C, TV;
before(async () => { [P, D, T, C, TV] = await Promise.all(['paredes', 'paradas', 'telhados', 'cover', 'watchtower'].map(n => import(`../js/${n}.js`))); });

async function campo(semente) {
  const t = await Bots.createBotTerrain(semente), H = t.heightAt;
  const m = P.construirMundoSolido({ worldSeed: semente, heightAt: H, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
  const paradas = D.paradasDe(t.estrada, H), ceu = C.createCover();
  for (const p of paradas.pisos) if (!p.ramp && !p.superficie && (p.x1 - p.x0) * (p.z1 - p.z0) >= 6) ceu.addRoofRect({ ...p, roofY: p.y });
  const clima = T.climaDoCampo({ plano: m.plano, pecas: m.pecas, paradas, heightAt: H });
  for (const r of clima) ceu.addRoofRect(r);
  const de = { parada: m.pecas.paradas, cabana: m.pecas.cabanas.flat(), torre: m.pecas.torres.flat().concat(m.plano.torres.flatMap(q => TV.towerSteps(q.x, q.z, q.y))),
    ruina: m.pecas.ruinas.flat(), base: m.pecas.bases.flat().concat(m.pecas.quarteis.flatMap(q => q.pecas)) };
  const pecas = Object.entries(de).flatMap(([onde, l]) => l.filter(p => !p.oculta).map(p => ({ ...p, onde })));
  return { H, m, ceu, clima, pecas };
}

for (const semente of [424242, 777]) describe(`chuva no campo, semente ${semente}`, () => {
  let W; before(async () => { W = await campo(semente); });

  it('debaixo de toda peça larga com vão embaixo, nenhuma gota', () => {
    const ruins = {}; let n = 0, mal = 0;
    for (const p of W.pecas) {
      if (p.w < 0.5 || p.d < 0.5) continue;
      const y = p.y - p.h / 2 - 1;                       // um metro abaixo da peça, onde a gota se vê
      for (let x = p.x - p.w / 2 + 0.1; x < p.x + p.w / 2 - 0.05; x += 0.4) for (let z = p.z - p.d / 2 + 0.1; z < p.z + p.d / 2 - 0.05; z += 0.4) {
        if (y < W.H(x, z) + 0.2) continue;
        n++; if (!W.ceu.isCovered(x, y, z)) { mal++; ruins[p.onde] = (ruins[p.onde] || 0) + 1; }
      }
    }
    console.log(`      ${mal} de ${n} pontos debaixo de peça descobertos; ${W.clima.length} retângulos`);
    assert.ok(n > 5000, `cenário: só ${n} pontos`); assert.deepEqual(ruins, {});
  });

  it('dentro da barraca e debaixo da rede da base, nenhuma gota', async () => {
    const B = await import('../js/base-militar.js');
    for (const b of W.m.plano.bases) for (const q of [...B.BARRACAS, B.REDE]) for (const u of [-1.5, 0, 1.5]) {
      const x = b.x + q.x + u, z = b.z + q.z; assert.ok(W.ceu.isCovered(x, W.H(x, z) + 1, z), `chove em (${q.x + u}, ${q.z}) da base`);
    }
  });

  it('a céu aberto, em volta das mesmas construções, a chuva continua', () => {
    let livres = 0, chove = 0;
    const lugares = [...W.m.plano.bases, ...W.m.plano.torres, ...W.m.plano.cabanas, ...W.m.plano.ruinas, ...W.m.plano.sites.filter(s => s.bau)];
    for (const l of lugares) for (let i = -14; i <= 14; i++) for (let k = -14; k <= 14; k++) {
      const x = l.x + i * 1.5, z = l.z + k * 1.5, y = W.H(x, z) + 1.5;
      // longe meio metro de toda peça que passe por cima
      if (W.pecas.some(p => Math.abs(x - p.x) < p.w / 2 + 0.6 && Math.abs(z - p.z) < p.d / 2 + 0.6 && p.y + p.h / 2 > y)) continue;
      if (W.clima.some(r => r.telhado && x > r.x0 - 0.6 && x < r.x1 + 0.6 && z > r.z0 - 0.6 && z < r.z1 + 0.6)) continue;
      livres++; if (!W.ceu.isCovered(x, y, z)) chove++;
    }
    console.log(`      chove em ${chove} de ${livres} pontos a céu aberto`);
    assert.ok(livres > 5000, `cenário: só ${livres} pontos`); assert.ok(chove / livres > 0.98);
  });
});
