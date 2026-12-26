/* A CHUVA NA CALÇADA, em Node puro: debaixo do toldo, da marquise e das ripas da vitrine não chove; um passo
   adiante, a céu aberto, chove. O telhado climático da cidade era só o prédio com 40 cm de beira, e chovia
   debaixo do toldo das quatro lojas (js/mobilia-cidade.js) e da marquise dos outros térreos.
   E a PLANTA do telhado de um modelo (mercado, refúgio): o retângulo do modelo inteiro deixava seco o
   chão a céu aberto em volta. Âncora: o que se desenha (peças e triângulos), não js/cover.js. */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { mundoComPisos, importar } = require('./helpers/piso-node');

describe('Chuva na calçada e no telhado de modelo', () => {
  let C, T, L;
  before(async () => { [C, T, L] = await Promise.all(['cover.js', 'telhados.js', 'citylayout.js'].map(importar)); });

  for (const semente of [424242, 777]) it(`semente ${semente}: seco debaixo do que passa da fachada, chuva um passo adiante`, async () => {
    const { mundo } = await mundoComPisos(semente), { cidade } = mundo, H = 3.2, ceu = C.createCover();
    const { cx, cz } = cidade, predio = L.LOTS.map(l => { const r = L.footprintRect(l, 0.4); return { x0: cx + r.x0, x1: cx + r.x1, z0: cz + r.z0, z1: cz + r.z1, roofY: H + l.h }; });
    for (const r of [...predio, ...T.climaDaCidade(cidade)]) ceu.addRoofRect(r);
    // o que se desenha por cima da calçada: a peça do acabamento e o pano do toldo
    const pecas = cidade.acabamento.predios.flatMap(p => p.pecas).filter(p => p.y - p.h / 2 > cidade.gy + 1.9 && p.y - p.h / 2 < cidade.gy + 5)
      .map(p => ({ nome: 'peça', x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2, y: p.y - p.h / 2 }));
    const panos = cidade.lojas.map(l => {
      const v = l.malhas.filter(m => m.grupo === 'casca').flatMap(m => m.tris).filter(q => q[1] > cidade.gy + 2 && q[1] < cidade.gy + 4);
      const f = k => v.map(q => q[k]);
      return { nome: 'toldo de ' + l.nome, x0: Math.min(...f(0)), x1: Math.max(...f(0)), z0: Math.min(...f(2)), z1: Math.max(...f(2)), y: Math.min(...f(1)) };
    });
    assert.equal(panos.length, 4); assert.ok(panos.every(p => (p.x1 - p.x0) * (p.z1 - p.z0) > 8), JSON.stringify(panos));
    const molha = {}; let n = 0;
    for (const p of [...pecas, ...panos]) for (let x = p.x0 + 0.08; x <= p.x1 - 0.08; x += 0.25) for (let z = p.z0 + 0.08; z <= p.z1 - 0.08; z += 0.25) {
      if (predio.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) continue;
      n++; if (!ceu.isCovered(x, p.y - 0.8, z)) molha[p.nome] = (molha[p.nome] || 0) + 1;
    }
    assert.ok(n > 300, `cenário: só ${n} pontos na calçada`);
    assert.deepEqual(molha, {}, `chove em pontos cobertos (de ${n})`);
    // e a meio metro para fora de tudo, a rua molha
    let seco = 0, rua = 0;
    for (const r of predio) for (let u = -3.5; u <= 3.5; u += 0.5) for (const [x, z] of [[(r.x0 + r.x1) / 2 + u, r.z1 + 2.6], [(r.x0 + r.x1) / 2 + u, r.z0 - 2.6], [r.x1 + 2.6, (r.z0 + r.z1) / 2 + u], [r.x0 - 2.6, (r.z0 + r.z1) / 2 + u]]) {
      if (predio.some(q => x > q.x0 - 2.3 && x < q.x1 + 2.3 && z > q.z0 - 2.3 && z < q.z1 + 2.3)) continue;
      rua++; if (ceu.isCovered(x, H + 1.5, z)) seco++;
    }
    assert.ok(rua > 100, `cenário: só ${rua} pontos de rua`); assert.equal(seco, 0, `${seco} de ${rua} pontos da rua ficaram secos`);
  });

  it('a planta do telhado cobre debaixo da telha e deixa chover em volta, com o modelo girado', () => {
    // um galpão em L: telhado de 6 × 2 e de 2 × 6 a 4 m, e um caixote de 1 m no quintal que não é telhado
    const q = (x0, x1, z0, z1, y) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z0], [x1, y, z1], [x0, y, z1]].flat();
    const pos = new Float32Array([...q(-3, 3, -3, -1, 4), ...q(-3, -1, -1, 3, 4.6), ...q(1, 2, 1, 2, 1)]), ry = 0.7, X = 50, Z = -20, Y = 2;
    const ceu = C.createCover(); ceu.addRoofMask({ x: X, z: Z, y: Y, ry, ...C.plantaDoTelhado([{ pos }], { livre: () => 1.9 }), sourceId: 'poi' });
    const c = Math.cos(ry), s = Math.sin(ry), em = (lx, lz) => [X + lx * c + lz * s, Z - lx * s + lz * c];
    const molhado = [], seco = [];
    for (let lx = -4.5; lx <= 4.5; lx += 0.25) for (let lz = -4.5; lz <= 4.5; lz += 0.25) {
      const [x, z] = em(lx, lz), noL = (lx > -3 && lx < 3 && lz > -3 && lz < -1) || (lx > -3 && lx < -1 && lz > -1 && lz < 3);
      const fora = Math.min(Math.hypot(Math.max(-3 - lx, 0, lx - 3), Math.max(-3 - lz, 0, lz + 1)), Math.hypot(Math.max(-3 - lx, 0, lx + 1), Math.max(-1 - lz, 0, lz - 3)));
      if (noL && !ceu.isCovered(x, Y + 1.5, z)) molhado.push([lx, lz]);
      if (fora > 0.6 && ceu.isCovered(x, Y + 1.5, z)) seco.push([lx, lz]);
    }
    assert.deepEqual(molhado, [], 'chove debaixo da telha'); assert.deepEqual(seco, [], 'o quintal ficou seco');
    const [x, z] = em(0, -2); assert.equal(ceu.isCovered(x, Y + 5, z), false, 'em cima da telha é céu aberto');
    assert.ok(Math.abs(ceu.coverAt(x, Y + 1, z).roofY - (Y + 4)) < 1e-3); ceu.removeBySource('poi'); assert.equal(ceu.isCovered(x, Y + 1, z), false);
  });
});
