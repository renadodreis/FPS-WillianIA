/* O CARRO ENQUANTO O MODELO NÃO CHEGA (js/carroprovisorio.js): no lugar do tijolo no ar, um carro
   assentado no chão, do tamanho do modelo, numa malha só. Âncora: o GLB já carregado, vértice a vértice, só do que se desenha (a cabine do headset mora escondida ali, sem posição).
   REINJEÇÕES: sem o `comDrop` na roda, ela sai meio metro abaixo do chão; o caixote antigo, a base fica no ar.
   Porta 21898. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('Carro provisório', { skip: !CHROME && 'Chrome não encontrado', timeout: 90000 }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: 21898, online: false });
    r = await h.play(async () => {
      const { G, MP } = window.QA, T = MP.THREE, { silhueta } = await import('/js/carroprovisorio.js'); await G.Car.ready;
      return ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR'].map(nome => {
        const v = G.Car.vehicles.find(q => q.cfg.name === nome), p = new T.Vector3(), B = new T.Box3(); v.group.updateWorldMatrix(true, true);
        const inv = v.group.matrixWorld.clone().invert();
        v.bodyRoot.traverseVisible(m => { const a = m.isMesh && m.geometry.attributes.position; for (let i = 0; a && i < a.count; i++) B.expandByPoint(p.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv)); });
        const g = silhueta(v.cfg, 0xff0000); g.computeBoundingBox();
        const c = g.attributes.color, cores = new Set(); for (let i = 0; i < c.count; i++) cores.add([c.getX(i), c.getY(i), c.getZ(i)].map(n => n.toFixed(3)).join());
        const roda = Math.min(...v.cfg.wheelsVis.map((w, i) => w[1] + (v.cfg.comDrop || 0) - (Array.isArray(v.cfg.wheelRVis) ? v.cfg.wheelRVis[i] : v.cfg.wheelRVis)));
        return { nome, chao: roda, cores: cores.size, mod: [B.min.x, B.max.x, B.max.y, B.max.z], sil: [g.boundingBox.min.x, g.boundingBox.max.x, g.boundingBox.max.y, g.boundingBox.max.z], base: g.boundingBox.min.y, tris: g.index.count / 3 };
      });
    });
  });
  after(async () => { if (h) await h.close(); });
  it('as rodas estão no chão, o contorno é o do modelo, e há casco, vidro e borracha', () => {
    for (const c of r) {
      assert.ok(Math.abs(c.base - c.chao) < 0.02, `${c.nome}: base em ${c.base}, chão em ${c.chao}`);
      c.sil.forEach((s, i) => assert.ok(Math.abs(s - c.mod[i]) < 0.3, `${c.nome}: ${['trás', 'frente', 'teto', 'lado'][i]} em ${s.toFixed(2)}, no modelo ${c.mod[i].toFixed(2)}`));
      assert.equal(c.cores, 3, c.nome); assert.ok(c.tris < 300, `${c.nome}: ${c.tris} triângulos`);
    }
  });
  /* as lentes (farol, freio e seta) são achadas por raio na lataria, 45 a 93 ms por carro num processador 4× mais lento: uma vez
     por MODELO. REINJEÇÃO: procurando em cada carro, as malhas não são a mesma */
  it('carros do mesmo modelo dividem a malha das lentes, colada na lataria de cada um; a luz de freio é de cada carro', async () => {
    const q = await h.play(() => {
      const { G, MP } = window.QA, T = MP.THREE, R = new T.Raycaster(), por = {}; R.layers.enableAll();
      for (const v of G.Car.vehicles) {
        const t = performance.now(); while (G.Car.prepararLentes(v)); const ms = performance.now() - t, L = v.lentes; v.group.updateWorldMatrix(true, true);
        const lat = []; v.bodyRoot.traverseVisible(m => { if (m.isMesh) lat.push(m); });
        const fora = [[L.frente, 1], [L.tras, -1], ...L.seta.map(m => [m, 0])].map(([m, s]) => { const P = m.geometry.attributes.position, c = new T.Vector3(), n = new T.Vector3(); let pior = 0;
          for (let i = 0; i < P.count; i += 14) { c.fromBufferAttribute(P, i); const d = s || Math.sign(c.x); n.set(-d, 0, 0).transformDirection(v.group.matrixWorld); R.set(v.group.localToWorld(c.add(new T.Vector3(d, 0, 0))), n); const b = R.intersectObjects(lat, false)[0]; pior = Math.max(pior, b ? Math.abs(b.distance - 1.02) : 9); } return +pior.toFixed(3); });
        (por[v.cfg.name] ||= []).push({ ms: +ms.toFixed(1), fora, malhas: [L.frente, L.tras, ...L.seta].map(m => m.geometry.id).join(), freio: L.tras.material.id });
      }
      return por;
    });
    console.log('      ' + Object.entries(q).map(([n, l]) => `${n}: ${l.map(c => c.ms).join(' ')} ms, fora da lataria ${Math.max(...l.flatMap(c => c.fora))} m`).join(' · '));
    assert.ok(Object.values(q).some(l => l.length > 2), 'cenário: nenhum modelo repetido');
    for (const [nome, l] of Object.entries(q)) { assert.equal(new Set(l.map(c => c.malhas)).size, 1, nome); assert.equal(new Set(l.map(c => c.freio)).size, l.length, `${nome}: freio dividido`); for (const c of l) assert.ok(Math.max(...c.fora) < 0.02, `${nome}: lente a ${c.fora} m`); }
  });
  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
