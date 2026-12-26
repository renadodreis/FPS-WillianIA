/* ================================================================
   O CHÃO DA CIDADE É PLANO DEBAIXO DA RUA.

   O asfalto e a calçada são uma laje só, na altura do centro da cidade. O
   terreno debaixo dela guardava 5 % do relevo natural: em 40 mapas, em 28 o
   chão passava por cima do asfalto (até 0,80 m), que sumia debaixo da terra, e
   em 19 a ponta da avenida virava degrau de 0,45 a 1,22 m (parava o caminhão).

   A régua é a laje DESENHADA (o topo do asfalto, js/structures.js) contra o
   relevo que o pé, a roda, o servidor e os bots pisam (`heightAt`).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { importar } = require('./helpers/pve-mundo');
const { createBotTerrain } = require('../scripts/bots');   // o relevo da SEMENTE, na grade que a tela desenha

const SEMENTES = [777, 424242, 4228760698, 2588229163, 947697628, 3602133389, 1961601854, 321070319, 2975506080, 1334974545, 1];
const TOPO = 0.14;         // topo do asfalto acima do centro da cidade
const CALCADA = 0.11;      // topo da calçada
let mundos, C;
before(async () => {
  C = await importar('citylayout.js');
  const { x: cx, z: cz } = C.CITY_CENTER;
  mundos = [];
  for (const worldSeed of SEMENTES) {
    const t = await createBotTerrain(worldSeed);
    mundos.push({ worldSeed, gy: t.heightAt(cx, cz), h: (lx, lz) => t.heightAt(cx + lx, cz + lz), t, cx, cz });
  }
});

describe('Cidade: a rua assenta no chão', () => {
  it('na avenida inteira o chão fica debaixo do asfalto, e a menos de 0,2 m dele', () => {
    const [av] = C.ROADS, SW = C.CITY_CONST.SIDEWALK_W;
    for (const m of mundos) {
      let alto = -Infinity, fundo = Infinity;
      for (let x = av.x0 - SW; x <= av.x1 + SW; x += 0.8) for (let z = av.z0 - SW; z <= av.z1 + SW; z += 0.8) {
        const d = m.h(x, z) - m.gy; alto = Math.max(alto, d); fundo = Math.min(fundo, d);
      }
      assert.ok(alto <= CALCADA, `semente ${m.worldSeed}: a terra passa ${(alto - CALCADA).toFixed(2)} m por cima da calçada`);
      assert.ok(fundo >= TOPO - 0.2, `semente ${m.worldSeed}: a laje fica ${(TOPO - fundo).toFixed(2)} m acima do chão`);
    }
  });

  it('a saída da cidade não vira barranco: longe da estrada, rampa mediana de até 35° no pior ponto', () => {
    const piores = mundos.map(m => {
      const E = m.t.estrada, pontos = [...E.circuito.pontos, ...E.ramais.flatMap(r => r.pontos)];
      let pior = 0;
      for (let a = 0; a < 360; a += 4) for (let r = 56; r < 130; r += 3) {
        const x = m.cx + Math.cos(a * Math.PI / 180) * r, z = m.cz + Math.sin(a * Math.PI / 180) * r;
        if (pontos.some(p => Math.hypot(p.x - x, p.z - z) < 62)) continue;   // o talude da estrada é dela
        pior = Math.max(pior, m.t.slopeAt(x, z));
      }
      return pior;
    }).sort((a, b) => a - b);
    // os mesmos números de antes de aplainar: mediana 0,63, pior 0,81
    assert.ok(piores[piores.length >> 1] < 0.7 && piores.at(-1) < 0.9, `rampas: ${piores.map(p => p.toFixed(2)).join(' ')}`);
  });
});
