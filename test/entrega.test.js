/* ================================================================
   ONDE O PRÊMIO CAI (js/entrega.js), no mundo inteiro em Node.

   O defeito: a armadura do Colosso e os 5 itens dele nasciam debaixo do pátio em
   400 de 400 sementes, e os do comboio parado na ponte iam para o fundo do rio.
   A régua (test/helpers/piso-node.js) é outra conta: lê as listas de paredes,
   pisos, árvores e pedras à mão e INUNDA a pé a partir da fonte.

   MUTANTE: `T_MUTANTE=relevo` troca o groundAt do mundo entregue pelo heightAt —
   é o defeito de antes.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { mundoComPisos, sorteador, importar } = require('./helpers/piso-node');

const SEMENTES = [424242, 1, 7, 99, 555], N = 6;

/* fontes de cada tipo: onde alguém pode mesmo morrer (em pé, no seco) */
function fontes(M, tipo, quantas, rnd) {
  const { t, mundo, castelo, pista } = M, F = mundo.plano.forte, y0 = castelo.placement.floorY, c = mundo.cidade, V = t.VOLCANO, out = [];
  const de = {
    patio: () => { const x = F.x + (rnd() * 2 - 1) * 15, z = F.z + (rnd() * 2 - 1) * 15; return [x, z, y0]; },
    muralha: () => { const x = F.x + (rnd() * 2 - 1) * 24, z = F.z + (rnd() * 2 - 1) * 24, y = M.piso(x, z, 999); return y > y0 + 2 && [x, z, y]; },
    nexus: () => { const x = c.cx + (rnd() * 2 - 1) * 8.5, z = c.cz + (rnd() * 2 - 1) * 8.5, y = M.piso(x, z, c.gy + rnd() * 34); return y > c.gy + 3 && [x, z, y]; },
    ponte: () => { const p = pista.ponte, x = p.x0 + rnd() * (p.x1 - p.x0), z = p.z + (rnd() * 2 - 1) * 3.4, y = M.piso(x, z, 999); return y - t.heightAt(x, z) > 2 && [x, z, y]; },
    vulcao: () => { const a = rnd() * 6.283, r = 20 + rnd() * 70, x = V.x + Math.cos(a) * r, z = V.z + Math.sin(a) * r; return Math.abs(x) < 540 && Math.abs(z) < 540 && [x, z, 999]; },
    parada: () => { const p = pista.paradas[Math.floor(rnd() * pista.paradas.length)], x = p.x + (rnd() * 2 - 1) * p.hx, z = p.z + (rnd() * 2 - 1) * p.hz; return [x, z, t.heightAt(x, z) + 0.6]; },
    base: () => { const b = mundo.plano.bases[Math.floor(rnd() * mundo.plano.bases.length)], x = (b.cx ?? b.x) + (rnd() * 2 - 1) * 20, z = (b.cz ?? b.z) + (rnd() * 2 - 1) * 20; return [x, z, t.heightAt(x, z) + 0.6]; },
    mapa: () => { const x = (rnd() * 2 - 1) * 520, z = (rnd() * 2 - 1) * 520; return t.slopeAt(x, z) <= 0.8 && [x, z, 999]; },
  }[tipo];
  for (let i = 0; i < 6000 && out.length < quantas; i++) {
    const p = de(); if (!p) continue;
    const [x, z, alto] = p, y = M.piso(x, z, alto);
    if (y >= t.WATER_LEVEL + 0.2 && M.livre(x, y, z)) out.push({ x, y, z });
  }
  return out;
}

describe('lugar do prêmio', () => {
  it('8 tipos de fonte × 5 sementes: no piso certo, no seco e alcançável a pé', { timeout: 280000 }, async t => {
    const { lugaresDeEntrega } = await importar('entrega.js'), tabela = {};
    for (const semente of SEMENTES) {
      const M = await mundoComPisos(semente), rnd = sorteador(semente ^ 0x5EED);
      const mundo = process.env.T_MUTANTE === 'relevo' ? { ...M.entrega, groundAt: (x, z) => M.t.heightAt(x, z) } : M.entrega;
      for (const tipo of ['patio', 'muralha', 'nexus', 'ponte', 'vulcao', 'parada', 'base', 'mapa']) {
        const L = tabela[tipo] ||= { fontes: 0, achou: 0, pisoErrado: 0, molhado: 0, longe: 0, colado: 0 };
        for (const f of fontes(M, tipo, 24, rnd)) {
          const q = lugaresDeEntrega({ fonte: f, para: { x: f.x + rnd() * 9 - 4.5, z: f.z + rnd() * 9 - 4.5 }, n: N, mundo });
          L.fontes++; L.achou += q.length;
          for (const a of q) {
            // no ar, enterrado, ou com outro piso logo acima (dentro do degrau de uma escada)
            if (Math.abs(M.piso(a.x, a.z, a.y + 1.5) - a.y) > 0.02) L.pisoErrado++;
            if (a.y < M.t.WATER_LEVEL - 0.25) L.molhado++;
            if (q.some(b => b !== a && Math.hypot(b.x - a.x, b.z - a.z) < 0.79)) L.colado++;
          }
          L.longe += M.inunda(f, q).filter(ok => !ok).length;
        }
      }
    }
    t.diagnostic(JSON.stringify(tabela));
    for (const [tipo, L] of Object.entries(tabela)) {
      assert.ok(L.fontes >= 60, `${tipo}: só ${L.fontes} fontes, não exercita o lugar`);
      assert.deepEqual([L.pisoErrado, L.molhado, L.longe, L.colado], [0, 0, 0, 0], `${tipo}: [piso errado, na água, inalcançável, um em cima do outro] de ${L.achou} lugares`);
      // laje e adarve estreitos podem devolver menos (o resto entra na bolsa); campo aberto não
      assert.ok(L.achou >= L.fontes * N * (['patio', 'ponte', 'mapa', 'base'].includes(tipo) ? 0.97 : 0.9), `${tipo}: ${L.achou} lugares de ${L.fontes * N}`);
    }
  });

  it('o prêmio do Colosso fica no piso do pátio em qualquer semente', { timeout: 280000 }, async t => {
    const { lugaresDeEntrega } = await importar('entrega.js'), { createBotTerrain } = require('../scripts/bots.js');
    const P = await importar('paredes.js'), Cas = await importar('castle.js'), rnd = sorteador(20261224);
    const quantas = +process.env.T_SEMENTES || 60;
    let itens = 0, fora = 0, enterroAntes = 0;
    for (let k = 0; k < quantas; k++) {
      const semente = Math.floor(rnd() * 4294967296) >>> 0, T = await createBotTerrain(semente);
      const plano = P.planejarEstruturas({ rng: P.rngEstruturas(P.sementeNormalizada(semente)), heightAt: T.heightAt, slopeAt: T.slopeAt, WATER_LEVEL: T.WATER_LEVEL, CITY: T.CITY });
      const F = plano.forte, g = Cas.castleGeometry({ center: F, heightAt: T.heightAt }), y = g.placement.floorY;
      for (const p of g.walkSurfaces) T.platforms.push(p);
      const collide = (p, r, h) => {
        for (const b of g.colliders) {
          if (b.noCollide || p.y + h < b.y0 || p.y >= b.y1 - 0.12) continue;
          const dx = p.x - Math.max(b.x0, Math.min(b.x1, p.x)), dz = p.z - Math.max(b.z0, Math.min(b.z1, p.z)), d = Math.hypot(dx, dz);
          if (d < r) { p.x += (d ? dx / d : 1) * (r - d); p.z += (d ? dz / d : 0) * (r - d); }
        }
      };
      // onde o Colosso cai: no pátio aberto, à frente da torre de menagem (z local -4,8)
      const a = rnd() * 6.283, r = 6 * Math.sqrt(rnd()), fonte = { x: F.x + Math.cos(a) * r, y, z: F.z + 4 + Math.sin(a) * r };
      const q = lugaresDeEntrega({ fonte, para: F, n: N, mundo: { ...T, groundAt: process.env.T_MUTANTE === 'relevo' ? T.heightAt : T.groundAt, collide } });
      itens += q.length;
      // a régua: o ponto está em cima de um dos pisos do castelo, e não abaixo do pátio
      fora += q.filter(p => p.y < y - 0.02 || !g.walkSurfaces.some(w => p.x >= w.x0 && p.x <= w.x1 && p.z >= w.z0 && p.z <= w.z1 && Math.abs(w.y - p.y) < 0.02)).length;
      enterroAntes += y - T.heightAt(fonte.x, fonte.z + 3) > 0.2 ? 1 : 0;
    }
    t.diagnostic(`${quantas} sementes: ${itens} itens, ${fora} fora do piso; pelo relevo a armadura ficava enterrada em ${enterroAntes}`);
    assert.ok(enterroAntes > quantas * 0.95, 'as sementes não exercitam o pátio elevado');
    assert.deepEqual([itens, fora], [quantas * N, 0], 'itens entregues e itens fora do piso do pátio');
  });

  it('laje pequena no ar: só o que cabe nela, e nada cai da beirada', async () => {
    const { lugaresDeEntrega } = await importar('entrega.js');
    /* a laje do chefe da favela: 2,4 × 2,4 m a 9 m do chão, com mureta de um lado só */
    const dentro = (x, z) => Math.abs(x) <= 1.2 && Math.abs(z) <= 1.2;
    const mundo = { heightAt: () => 0, WATER_LEVEL: -9, groundAt: (x, z, y) => (dentro(x, z) && 9 <= y + 0.65 ? 9 : 0),
      collide: (p, r) => { if (p.y > 8 && p.z > 1.1 - r) p.z = 1.1 - r; } };
    for (const [x, z] of [[0, 0], [1.1, -1.1], [-1, 0.4]]) {
      const q = lugaresDeEntrega({ fonte: { x, y: 9, z }, para: { x: 5, z: 5 }, n: 6, mundo });
      assert.ok(q.length >= 2 && q.length < 6, `fonte ${x};${z}: ${q.length} lugares numa laje de 5,8 m²`);
      for (const a of q) assert.ok(a.y === 9 && dentro(a.x, a.z), `item fora da laje: ${JSON.stringify(a)}`);
    }
  });

  it('`evita` tira o lugar livre que não serve (o caminhão do comboio)', async () => {
    const { lugaresDeEntrega } = await importar('entrega.js');
    const mundo = { heightAt: () => 0, groundAt: () => 0, collide() {} }, dentro = (x, z) => Math.abs(x) < 3 && Math.abs(z) < 1.5;
    const q = lugaresDeEntrega({ fonte: { x: 0, y: 0, z: 0 }, para: { x: 0, z: 9 }, n: 5, mundo, evita: dentro });
    assert.equal(q.length, 5);
    assert.equal(q.filter(p => dentro(p.x, p.z)).length, 0);
    assert.ok(q[0].z > 0, 'o primeiro lugar não é o do lado do jogador');
  });
});
