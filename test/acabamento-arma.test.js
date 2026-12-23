/* ================================================================
   QA — ACABAMENTO DE ARMA (js/acabamento.js), sem navegador.

   A quina gasta e o sulco escuro saem do ângulo entre as faces. As âncoras são
   sólidos de resposta conhecida: num cubo toda aresta é quina; na dobra de um
   L há UM sulco; a diagonal que só corta uma face plana não é aresta nenhuma.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

describe('acabamento de arma pela geometria', () => {
  let THREE, acabarArma, MATERIAIS;
  before(async () => {
    THREE = await import('three');
    ({ acabarArma, MATERIAIS } = await import('../js/acabamento.js'));
  });
  const malha = geo => new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
  /* a distância interpolada no ponto de baricêntricas b do triângulo t */
  const noPonto = (attr, t, b) => Math.min(...[0, 1, 2].map(c =>
    [0, 1, 2].reduce((s, v) => s + b[v] * attr.getComponent(t * 3 + v, c), 0)));

  it('cubo de 20 cm: a distância até a quina é a medida na régua, e não há sulco', () => {
    const m = acabarArma(malha(new THREE.BoxGeometry(2, 2, 2)), { metros: 0.1 });
    const g = m.geometry, q = g.attributes.aQuina, s = g.attributes.aSulco, P = g.attributes.position;
    let medidos = 0;
    for (let t = 0; t < P.count / 3; t++) for (const b of [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.1, 0.8, 0.1]]) {
      const p = [0, 1, 2].map(c => [0, 1, 2].reduce((a, v) => a + b[v] * P.getComponent(t * 3 + v, c), 0));
      // régua: nas duas coordenadas da face, quanto falta para o lado mais perto.
      // O triângulo só conhece os 2 lados dele: compara quando o mais perto é dele
      const livre = p.map(Math.abs).filter(v => v < 0.999).map(v => (1 - v) * 0.1);
      const d = noPonto(q, t, b);
      assert.ok(livre.some(v => Math.abs(v - d) < 1e-5), `tri ${t}: ${d} m contra ${livre}`);
      assert.ok(noPonto(s, t, b) > 0.5, 'cubo não tem sulco');
      medidos++;
    }
    assert.equal(medidos, 36);
  });

  it('perfil em L: a dobra de dentro é sulco, as de fora são quina', () => {
    const f = new THREE.Shape([[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]].map(p => new THREE.Vector2(...p)));
    const g = acabarArma(malha(new THREE.ExtrudeGeometry(f, { depth: 1, bevelEnabled: false })), { metros: 0.1 }).geometry;
    const P = g.attributes.position, q = g.attributes.aQuina, s = g.attributes.aSulco;
    let sulcos = 0;
    for (let t = 0; t < P.count / 3; t++) for (let k = 0; k < 3; k++) {
      if (s.getComponent(t * 3 + k, k) === 1) continue;     // 1 = aresta sem sulco
      const [a, b] = [(k + 1) % 3, (k + 2) % 3].map(v => [P.getX(t * 3 + v), P.getY(t * 3 + v)]);
      assert.deepEqual([a, b], [[1, 1], [1, 1]], 'sulco fora da dobra de dentro');
      sulcos++;
    }
    assert.equal(sulcos, 2, 'a dobra de dentro tem uma face de cada lado');
    assert.ok([...q.array].some(v => v !== 1), 'o L ficou sem quina');
  });

  it('peças soltas recebem materiais diferentes numa malha só', () => {
    const a = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), b = new THREE.BoxGeometry(1, 1, 1).translate(5, 0, 0).toNonIndexed();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a.attributes.position.array, ...b.attributes.position.array], 3));
    g.computeVertexNormals();
    const r = acabarArma(malha(g), { porIlha: cx => (cx.min.x > 2 ? 'aco' : 'polimero') }).geometry.attributes.aAcab;
    assert.ok(Math.abs(r.getX(0) - MATERIAIS.polimero.metal) < 1e-6);
    assert.ok(Math.abs(r.getX(r.count - 1) - MATERIAIS.aco.metal) < 1e-6);
  });

  it('não gasta o sorteio seedado do mundo', () => {
    const m = malha(new THREE.BoxGeometry(1, 1, 1)), R = Math.random;
    let n = 0;
    Math.random = () => { n++; return R(); };
    try { acabarArma(m); } finally { Math.random = R; }
    assert.equal(n, 0);
  });
});
