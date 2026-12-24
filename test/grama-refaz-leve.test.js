/* ================================================================
   QA — refazer a grama não pode parar o headset (js/grass.js).

   Num salto (renascer, canhão, queda) o tapete inteiro muda de lugar: 169
   pedaços de mil lâminas. Na cidade cada quadro disso custava ~20 ms num PC,
   e no Quest o jogo parava. Aqui se conta TRABALHO, não tempo: a régua não
   depende da carga da máquina. Node puro, sem navegador.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

describe('refazer a grama', () => {
  let THREE, C, cria;
  before(async () => {
    THREE = await import('three');
    C = await import('../js/citylayout.js');
    const { createGrass } = await import('../js/grass.js');
    cria = (vr, cobra = () => {}) => {
      const scene = new THREE.Scene(), carro = new THREE.Vector3(), feitos = [];
      let laminas = 0;
      const POR = 20, N = 13;
      const grama = createGrass({
        CFG: { GRASS_CHUNKS: N, GRASS_TOTAL: N * N * POR, GRASS_CHUNK_SIZE: 10, GRASS_HEIGHT: 0.95, WIND_STRENGTH: 0.55 },
        rand: (a, b) => (b === undefined ? a * 0.5 : (a + b) / 2), TAU: Math.PI * 2,
        heightAt: (x, z) => { if (laminas++ % POR === 0) { feitos.push([Math.round(x / 10), Math.round(z / 10)]); cobra(); } return 2; },
        biomeAt: () => 0.1, WATER_LEVEL: -5, simplex: { noise: () => 0 }, scene,
        sunDir: new THREE.Vector3(0, 1, 0), CITY: C.CITY_CENTER, VOLCANO: null, clearings: [],
        cityGrassFactor: C.cityGrassFactor, emXR: () => vr,
      });
      const anda = (x, z) => { const antes = feitos.length; grama.update(new THREE.Vector3(x, 0, z), carro, 0); return feitos.length - antes; };
      return { grama, anda, feitos };
    };
  });

  it('na cidade, a lâmina não refaz a conta do tamanho de cada prédio', () => {
    const { grama, anda } = cria(false);
    let lidas = 0;
    const lote = C.LOTS[0], w = lote.w;
    Object.defineProperty(lote, 'w', { configurable: true, get: () => { lidas++; return w; } });
    try {
      do anda(C.CITY_CENTER.x, C.CITY_CENTER.z); while (grama.pendentes);
    } finally { Object.defineProperty(lote, 'w', { configurable: true, writable: true, value: w }); }
    assert.equal(lidas, 0, `o tamanho do mesmo prédio foi lido ${lidas} vezes num salto`);
  });

  it('salto com movimento (45 m/s): cada pedaço é preenchido uma vez, e nunca para um lugar já deixado', () => {
    const { grama, anda, feitos } = cria(true);
    feitos.length = 0;
    let velhos = 0, x = 500;
    for (let q = 0; q < 72 * 6; q++) {
      x += 45 / 72;
      const n = anda(x, 0), c = Math.round(x / 10);
      for (const [cx] of feitos.slice(feitos.length - n)) if (Math.abs(cx - c) > 7) velhos++;
    }
    while (grama.pendentes) anda(x, 0);
    const unicos = new Set(feitos.map(String)).size;
    assert.ok(unicos > 200, `o salto não refez grama (${unicos})`);
    assert.equal(feitos.length, unicos, `${feitos.length} preenchimentos para ${unicos} pedaços`);
    assert.equal(velhos, 0, `${velhos} pedaços preenchidos longe do jogador`);
  });

  it('no salto em VR o quadro tem teto de tempo, e o que está perto vem primeiro', () => {
    const agora = performance.now;
    let t = 0;
    performance.now = () => t;
    try {
      const { grama, anda, feitos } = cria(true, () => { t += 2; });   // 2 ms por pedaço: headset
      feitos.length = 0;
      let pior = 0;
      do pior = Math.max(pior, anda(500, 300)); while (grama.pendentes);
      assert.equal(feitos.length, 169, `o tapete não se completou: ${feitos.length}`);
      assert.ok(pior <= 2, `${pior} pedaços (${pior * 2} ms) num quadro só`);
      const d = feitos.map(([x, z]) => Math.hypot(x - 50, z - 30));
      assert.ok(Math.max(...d.slice(0, 9)) < 1.5, `os 9 primeiros foram até ${Math.max(...d.slice(0, 9)).toFixed(1)} células do jogador`);
    } finally { performance.now = agora; }
  });
});
