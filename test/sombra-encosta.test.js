/* ================================================================
   A SOMBRA COMEÇA NO PÉ, E SEM LISTRAS (js/sombra.js).

   O viés do mapa era de 0,44 m ao longo do raio: a sombra de quem está em pé
   começava 31 a 54 cm à frente da sola, no headset e no monitor. O outro lado da
   régua é o vulcão, de dois lados: com o viés pequeno e as duas faces no mapa,
   22 % da encosta iluminada vira listra. Os dois se medem na imagem.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');
const { instalarSombra } = require('./helpers/sombra-pagina');

const HORAS = [[0.5, 'alto'], [0.42, 'do meio da manhã'], [0.70, 'baixo']];

describe('a sombra encosta em quem a faz', { timeout: 280000 }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 3476 }); await h.play(instalarSombra); });
  after(async () => { if (h) await h.close(); });
  const hora = async tod => { await h.play(t => { window.__game.Env.tod = t; }, tod); await new Promise(r => setTimeout(r, 1200)); };
  async function confere(onde) {
    for (const [tod, nome] of HORAS) {
      await hora(tod);
      const r = await h.play(() => window.__sombra.pe());
      console.log(`${onde}, sol ${nome} (${r.sol.toFixed(0)}°): solta ${(r.solta * 100).toFixed(0)} cm, ${(r.perto * 100).toFixed(0)} % do primeiro meio metro`);
      assert.ok(r.pontos > 500, `pré-condição: ${r.pontos} pontos de sombra perto do pé`);
      assert.ok(r.solta < 0.2, `${onde}, sol ${nome}: a sombra começa ${(r.solta * 100).toFixed(0)} cm à frente do pé`);
      assert.ok(r.perto > 0.4, `${onde}, sol ${nome}: só ${(r.perto * 100).toFixed(0)} % da sombra das pernas aparece`);
    }
  }
  it('no headset', async () => {
    await confere('headset');
    // o mapa cobre o que as lentes mostram, e não a janela do navegador atrás delas
    const r = await h.play(() => { const c = window.__MP.renderer.xr.getCamera(), P = c.projectionMatrix.elements, far = window.__game.csmDebug.maxFar * 0.265; return { ponto: window.__sombra.metros()[0].ponto, lente: 2 * far * Math.hypot(1 / P[0], 1 / P[5]) / 1024 }; });
    console.log('ponto do mapa no headset', JSON.stringify(r));
    assert.ok(r.ponto < r.lente * 1.1, `ponto de ${(r.ponto * 100).toFixed(1)} cm; as lentes pedem ${(r.lente * 100).toFixed(1)}`);
  });

  it('o vulcão não ganha listras com o viés pequeno', async () => {
    await h.page.waitForFunction('window.__game.Volcano.modelReady', { timeout: 60000 });
    await hora(0.5);
    const r = await h.play(() => {
      const T = window.__MP.THREE, S = window.__MP.scene, V = { x: 420, z: -420, r: 114 }, d = window.__sombra.dirSol(); let malha = null;   // V: js/terrain.js
      S.traverse(o => { if (o.isMesh && o.receiveShadow && o.castShadow && !o.isInstancedMesh) { const b = new T.Box3().setFromObject(o), s = b.getSize(new T.Vector3()); if (s.x > V.r * 1.6 && Math.abs((b.min.x + b.max.x) / 2 - V.x) < 5) malha = o; } });
      const p = new T.Vector3(V.x, 0, V.z).addScaledVector(new T.Vector3(d.x, 0, d.z).normalize(), V.r * 0.6);
      const raio = new T.Raycaster(new T.Vector3(p.x, 500, p.z), new T.Vector3(0, -1, 0)); malha.updateWorldMatrix(true, true); p.y = raio.intersectObject(malha)[0].point.y;
      return { perto: window.__sombra.listras([malha], p, 18), longe: window.__sombra.listras([malha], p, 60) };
    });
    console.log('vulcão', JSON.stringify(r));
    for (const k of ['perto', 'longe']) {
      assert.ok(r[k].vista > 0.6, `pré-condição: a encosta enche ${(r[k].vista * 100).toFixed(0)} % da imagem (${k})`);
      assert.ok(r[k].listra < 0.05, `${(r[k].listra * 100).toFixed(0)} % da encosta iluminada em listras (${k})`);
    }
  });

  it('no monitor, depois de sair do headset', async () => {
    await h.play(() => window.__MP.renderer.xr.getSession().end());
    await h.page.waitForFunction('window.__game.XR.presenting === false', { timeout: 30000 });
    await new Promise(r => setTimeout(r, 1500));
    const fora = await h.play(() => { const m = window.__sombra.metros(); window.dispatchEvent(new Event('resize')); return [m, window.__sombra.metros()].map(l => l.map(q => +q.ponto.toFixed(4))); });
    assert.equal(fora[0].length, 4, 'as quatro cascatas voltaram');
    assert.deepEqual(fora[0], fora[1], 'o recorte do headset ficou no monitor');
    await confere('monitor');
  });
});
