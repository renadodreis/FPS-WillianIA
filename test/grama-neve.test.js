/* O CAPIM RAREIA NO PICO NEVADO (js/grass.js). A cor do chão vira neve de 21 m
   para cima, e o capim alto e verde cobria tudo. Mede a altura gravada na matriz
   de cada lâmina, com o chão em cota conhecida. Node puro. */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

describe('capim na neve', () => {
  let THREE, createGrass;
  before(async () => { THREE = await import('three'); ({ createGrass } = await import('../js/grass.js')); });

  /* altura média das lâminas (m) num mapa plano na cota `y`, com `serra` metros vindos da estrada */
  const altura = (y, serra = null) => {
    const N = 5, POR = 200, scene = new THREE.Scene(), heightAt = () => y;
    if (serra !== null) heightAt.pista = { serra: () => serra, pedaco: () => null, PISTA: { MEIA: 4.4 } };
    const g = createGrass({
      CFG: { GRASS_CHUNKS: N, GRASS_TOTAL: N * N * POR, GRASS_CHUNK_SIZE: 10, GRASS_HEIGHT: 0.95, WIND_STRENGTH: 0.55 },
      rand: (a, b) => (b === undefined ? a * 0.5 : (a + b) / 2), TAU: Math.PI * 2, heightAt, biomeAt: () => 0.1,
      WATER_LEVEL: -5, simplex: { noise: () => 0 }, scene, sunDir: new THREE.Vector3(0, 1, 0), CITY: null, VOLCANO: null, clearings: [],
    });
    do g.update(new THREE.Vector3(500, 0, 500), new THREE.Vector3(), 0); while (g.pendentes);
    let soma = 0, n = 0;
    scene.traverse(m => {
      if (!m.isInstancedMesh) return;
      const a = m.instanceMatrix.array;
      for (let i = 0; i < m.count; i++) { soma += Math.hypot(a[i * 16 + 4], a[i * 16 + 5], a[i * 16 + 6]); n++; }
    });
    assert.ok(n >= 1000, `só ${n} lâminas`);
    return soma / n;
  };

  it('cheio até 20 m, pela metade no meio, quase nada na neve; a serra da estrada segue verde', () => {
    const [baixo, vinte, meio, neve, serra] = [altura(2), altura(20), altura(22), altura(27), altura(30, 12)];
    assert.ok(baixo > 0.8, `campo com ${baixo.toFixed(2)} m de capim`);
    assert.ok(Math.abs(vinte - baixo) < 1e-6, 'a 20 m o capim já mudou');
    assert.ok(meio > baixo * 0.2 && meio < baixo * 0.8, `a 22 m: ${meio.toFixed(2)} m`);
    assert.ok(neve < baixo * 0.06, `na neve sobram ${neve.toFixed(2)} m de capim`);
    assert.ok(Math.abs(serra - baixo) < 1e-6, `o morro da estrada perdeu capim: ${serra.toFixed(2)} m`);
  });
});
