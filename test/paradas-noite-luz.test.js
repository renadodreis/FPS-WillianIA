/* AS PARADAS À NOITE (js/luzassada.js): a lâmpada do teto ilumina o pátio, a bomba e a loja.
   Antes ela brilhava e não iluminava: o asfalto debaixo da cobertura do posto era preto.
   Mede a luz que sai do que está desenhado (alvo em ponto flutuante, sem a curva de tom), com o
   que cada vértice guarda e com isso apagado. A diferença é o que a lâmpada põe ali. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('Paradas à noite: a lâmpada ilumina', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: 29883, online: false });
    r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, scene = MP.scene, R = MP.renderer, E = G.Estrada;
      const p = E.paradas.find(q => q.tipo === 'posto'), S = p.frente === 'S' ? 1 : -1, y0 = G.heightAt(p.x, p.z);
      window.QA.reset(p.x + S * 8, p.z + S * 20); window.QA.tick(5);
      const alvo = new T.WebGLRenderTarget(16, 16, { type: T.FloatType }), cam = new T.PerspectiveCamera(8, 1, 0.05, 40), px = new Float32Array(16 * 16 * 4);
      // de `de` olhando para `para`, em coordenadas da parada
      const ve = (de, para) => {
        cam.position.set(p.x + S * de[0], y0 + de[1], p.z + S * de[2]); cam.up.set(0, 1, 0.001); cam.lookAt(p.x + S * para[0], y0 + para[1], p.z + S * para[2]); cam.updateMatrixWorld(true);
        const antes = R.getRenderTarget(); R.setRenderTarget(alvo); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(alvo, 0, 0, 16, 16, px); R.setRenderTarget(antes);
        let s = 0; for (let i = 0; i < px.length; i += 4) s += (px[i] + px[i + 1] + px[i + 2]) / 3; return s / 256;
      };
      const ONDE = {
        chao: [[-7, 3, 5.5], [-7, 0, 5.4]],               // o asfalto entre as duas ilhas de bomba
        teto: [[-7, 2, 5.5], [-7, 4.7, 2.5]],             // a face de baixo da cobertura
        paredeDaLoja: [[14, 1.6, -7.5], [19, 1.6, -7.5]], // por dentro
        fora: [[20, 3, 14], [20, 0, 13.9]],               // o pátio longe das lâmpadas
        costas: [[14, 1.5, -13.6], [14, 1.5, -12]],       // a parede do fundo, por fora
      };
      const malhas = []; scene.traverse(o => { if (o.isMesh && o.geometry.attributes.aLuz) malhas.push(o); });
      const hora = tod => { for (let i = 0; i < 20; i++) { G.Env.tod = tod; G.Env.weather = 'limpo'; window.QA.tick(1); } };
      const mede = () => Object.fromEntries(Object.entries(ONDE).map(([k, v]) => [k, ve(...v)]));
      const lampadas = () => {
        const com = mede(), guarda = malhas.map(m => m.geometry.attributes.aLuz.array.slice());
        malhas.forEach(m => { m.geometry.attributes.aLuz.array.fill(0); m.geometry.attributes.aLuz.needsUpdate = true; });
        const sem = mede();
        malhas.forEach((m, i) => { m.geometry.attributes.aLuz.array.set(guarda[i]); m.geometry.attributes.aLuz.needsUpdate = true; });
        return Object.fromEntries(Object.keys(com).map(k => [k, { com: com[k], sem: sem[k], lampada: com[k] - sem[k] }]));
      };
      hora(0.5); const dia = lampadas(); hora(0.0); const noite = lampadas();
      const luzes = []; scene.traverse(o => { if (o.isLight && o.visible) luzes.push(o.type); });
      return { dia, noite, malhas: malhas.map(m => m.name), luzes: luzes.length };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('debaixo da cobertura e dentro da loja se enxerga', t => {
    t.diagnostic(JSON.stringify(r.noite));
    assert.ok(r.malhas.includes('pistaMesh') && r.malhas.includes('estruturas') && r.malhas.includes('recheio'), r.malhas.join());
    assert.ok(r.noite.chao.com > 5 * r.noite.chao.sem, `asfalto: ${r.noite.chao.sem.toFixed(4)} → ${r.noite.chao.com.toFixed(4)}`);
    assert.ok(r.noite.teto.lampada > 0.02, `teto: ${r.noite.teto.lampada.toFixed(4)}`);
    assert.ok(r.noite.paredeDaLoja.com > 5 * r.noite.paredeDaLoja.sem, `parede da loja: ${r.noite.paredeDaLoja.sem.toFixed(4)} → ${r.noite.paredeDaLoja.com.toFixed(4)}`);
  });
  it('a luz não passa da parede nem chega ao pátio de longe', () => {
    for (const k of ['fora', 'costas']) assert.ok(r.noite[k].lampada < 0.1 * r.noite.paredeDaLoja.lampada, `${k}: ${r.noite[k].lampada.toFixed(4)}`);
  });
  it('de dia ela não soma nada', () => {
    for (const [k, v] of Object.entries(r.dia)) assert.ok(Math.abs(v.lampada) < 0.002, `${k}: ${v.lampada}`);
  });
});
