/* ================================================================
   A PAREDE INVISÍVEL SE EXPLICA (js/borda.js): aviso curto e faixa no chão.

   Quem chega a 539 m do centro para, com relevo e capim do outro lado. A faixa
   zebrada fica logo depois do limite, COLADA no relevo: a âncora é a altura
   exata da malha do terreno (heightAt interpola o triângulo desenhado, o mesmo
   do cliente: scripts/bots.js createBotTerrain), medida também no MEIO de cada
   pedaço — vértice em cima do chão com o meio enterrado seria faixa cortada.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const Bots = require('../scripts/bots.js');

const importar = f => import(url.pathToFileURL(path.join(__dirname, '..', 'js', f)).href);
let THREE, B, H;
const LADO = 1100;
before(async () => {
  THREE = await import('three'); B = await importar('borda.js');
  H = (await Bots.createBotTerrain(424242)).heightAt;
});

describe('a borda do mapa se explica', () => {
  it('a faixa fica logo depois do limite, nos quatro lados, colada no relevo', () => {
    const m = B.faixaDaBorda(THREE, { lado: LADO, segs: 220, heightAt: H }), g = m.geometry, p = g.attributes.position, ix = g.index.array, lim = LADO * B.LIMITE;
    assert.equal(lim, 539);
    let pior = 0, solta = 0, lados = new Set();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = Math.max(Math.abs(x), Math.abs(z));
      assert.ok(d > lim + 0.2 && d < lim + 0.9, `vértice a ${d.toFixed(2)} m do centro`);
      lados.add(Math.abs(x) > Math.abs(z) ? Math.sign(x) + 'x' : Math.sign(z) + 'z');
    }
    assert.equal(lados.size, 4);
    /* no meio de cada aresta e de cada triângulo */
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3();
    for (let t = 0; t < ix.length; t += 3) {
      a.fromBufferAttribute(p, ix[t]); b.fromBufferAttribute(p, ix[t + 1]); c.fromBufferAttribute(p, ix[t + 2]);
      for (const [u, v, w] of [[0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]]) {
        q.set(0, 0, 0).addScaledVector(a, u).addScaledVector(b, v).addScaledVector(c, w);
        const folga = q.y - H(q.x, q.z);
        pior = Math.min(pior, folga); if (folga > 0.3) solta++;
      }
    }
    assert.ok(pior > -0.02, `a faixa some debaixo do chão: ${(-pior * 100).toFixed(1)} cm enterrada`);
    assert.equal(solta, 0, `${solta} pontos da faixa a mais de 30 cm do chão`);
    assert.ok(ix.length / 3 < 8000, `${ix.length / 3} triângulos`);
    assert.equal(m.castShadow, false);
    assert.equal(m.visible, false, 'a faixa nasce escondida: só aparece perto da borda');
  });

  it('o aviso sai quando encosta, uma vez a cada 6 s, e a faixa só aparece por perto', () => {
    const faixa = { visible: false }, A = B.criarAvisoDaBorda({ lado: LADO, faixa }), p = { x: 400, z: 30 };
    assert.equal(A.update(p, 0), false); assert.equal(faixa.visible, false);
    p.x = 500; assert.equal(A.update(p, 1), false); assert.equal(faixa.visible, true);
    p.x = 539; assert.equal(A.update(p, 2), true, 'encostou e não avisou');
    assert.equal(A.update(p, 3), false, 'avisou de novo no mesmo empurrão');
    assert.equal(A.update(p, 7.9), false);
    assert.equal(A.update(p, 8.1), true, 'seguiu encostado e o aviso não voltou');
    p.x = 0; p.z = -539; assert.equal(A.update(p, 20), true, 'o lado norte não avisa');
    A.recomecar(); assert.equal(faixa.visible, false);
    assert.equal(A.update(p, 21), true, 'depois do JOGAR DE NOVO o aviso ficou mudo');
  });
});
