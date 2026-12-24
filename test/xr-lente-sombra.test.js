/* ================================================================
   QA — EM VR, MIRAR E CORRER NÃO REFAZEM A SOMBRA.

   O DEFEITO: applyFpsCamera animava o fov de monitor (75 → 85 correndo, 26 na
   luneta) também dentro da sessão. O three reescreve a projeção com a lente
   antes de desenhar, então a imagem não mudava; mas as cascatas de sombra eram
   refeitas a cada quadro da animação, e terminavam do tamanho do cone da
   luneta: o resto do olho ficava sem sombra enquanto se mirava.

   A ÂNCORA é a câmera de sombra de cada cascata (a que desenha o mapa), lida
   a cada quadro, contra a largura do que a LENTE mostra.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

describe('a sombra não segue a mira em VR', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 4138 });
    await h.play(async () => {
      const G = window.__game, R = window.__MP.renderer, S = window.__MP.scene, A = window.__A, cam = window.__MP.camera;
      const larguras = () => G.csmDebug.sombras.map(s => +(s.camera.right - s.camera.left).toFixed(1));
      /* medido DEPOIS do render, onde a projeção é a da lente */
      window.__medir = async (ms, durante) => {
        const vistas = new Map(), orig = R.render; let n = 0;
        R.render = function (s, c) { orig.call(this, s, c); if (s === S) { n++; const l = larguras(); vistas.set(l.join('/'), l); } };
        await durante(); await A.espera(ms);
        R.render = orig;
        const P = cam.projectionMatrix.elements;
        return { n, vistas: [...vistas.values()], meia: [1 / P[0], 1 / P[5]], fov: cam.fov };
      };
      await A.espera(2500);
    });
  });
  after(async () => { if (h) await h.close(); });

  for (const [nome, mao, botao] of [['MIRANDO', 'left', 'trigger'], ['CORRENDO', 'left', 'stick']]) {
    it(`${nome}: as cascatas ficam do tamanho que tinham`, async () => {
      const r = await h.play(async (mao, botao) => {
        const A = window.__A;
        const antes = await window.__medir(300, async () => {});
        const nela = await window.__medir(1500, async () => {
          if (botao === 'stick') A.stick(mao, 0, -1); else A.botao(mao, botao, 1);
        });
        const st = window.__game.state, ads = window.__game.XRArma && window.__game.XRArma.estado ? window.__game.XRArma.estado().ads : null;
        A.solta(); await A.espera(700);
        return { antes, nela, ads, correndo: st.sprinting };
      }, mao, botao);
      console.log(`      ${nome}: ${r.nela.n} quadros, cascatas ${JSON.stringify(r.antes.vistas)} -> ${JSON.stringify(r.nela.vistas)} (ads ${r.ads})`);
      assert.ok(r.nela.n > 20, `sonda cega: ${r.nela.n} quadros`);
      assert.equal(r.antes.vistas.length, 1, 'parado, a cascata já mudava sozinha');
      assert.deepEqual(r.nela.vistas, r.antes.vistas, `as cascatas mudaram de tamanho ${r.nela.vistas.length} vezes`);
    });
  }

  it('ao sair do VR o campo de visão do monitor volta', async () => {
    const fov = await h.play(async () => {
      const cam = window.__MP.camera, naLente = cam.fov;
      await window.__MP.renderer.xr.getSession().end();
      await new Promise(f => setTimeout(f, 2500));
      return { naLente, depois: cam.fov, aspecto: cam.aspect };
    });
    console.log(`      fov na lente ${fov.naLente.toFixed(1)}, no monitor ${fov.depois.toFixed(1)}`);
    assert.ok(Math.abs(fov.naLente - 75) > 3, `cenário: a lente já tinha o fov do monitor (${fov.naLente})`);
    assert.ok(Math.abs(fov.depois - 75) < 0.5, `voltou ao monitor com ${fov.depois}`);
  });
});
