/* ================================================================
   QA — A VINHETA NA TELA, NÃO NA VARIÁVEL.

   O DEFEITO: `abertura` é o COSSENO do ângulo onde o escuro começa (1 fecha
   tudo), e o `update` escrevia 1 para "aberto". Parado, a vista escurecia do
   centro até preto a 49°; correndo, abria. Túnel permanente no headset, a
   paisagem sumida, e a suíte verde: todo caso lia `conforto.tunel`, que
   valia 0 como devia.

   A ÂNCORA: o MESMO quadro desenhado duas vezes, com e sem a malha, e a razão
   de luz por ângulo a partir do eixo óptico de cada olho.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const PORT = 4134;

describe('vinheta de conforto, em pixels', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT });
    await h.play(() => {
      const MP = window.__MP, R = MP.renderer, S = MP.scene, gl = R.getContext();
      const orig = R.render.bind(R);
      let pedido = null;
      const ler = () => {
        const w = gl.drawingBufferWidth, a = gl.drawingBufferHeight, b = new Uint8Array(w * a * 4);
        gl.readPixels(0, 0, w, a, gl.RGBA, gl.UNSIGNED_BYTE, b);
        return { w, a, b };
      };
      R.render = (s, c) => {
        orig(s, c);
        if (!pedido || s !== S) return;
        const f = pedido; pedido = null;
        const malha = MP.camera.children.find(o => o.name === 'xrComfort');
        const com = ler();
        malha.material.visible = false; orig(s, c);
        const sem = ler();
        malha.material.visible = true;
        // o viewport REAL de um olho: sem estéreo ligado o IWER dá a tela toda
        // ao esquerdo e largura ZERO ao direito
        const cam = R.xr.getCamera().cameras.find(k => k.viewport.z > 0);
        const v = cam.viewport, p = cam.projectionMatrix.elements;
        const x0 = v.x, larg = v.z, alt = v.w;
        const faixas = {};
        for (let y = 0; y < alt; y += 3) for (let x = 0; x < larg; x += 3) {
          const dx = ((2 * x / larg - 1) + p[8]) / p[0], dy = ((2 * y / alt - 1) + p[9]) / p[5];
          const g = Math.atan(Math.hypot(dx, dy)) * 180 / Math.PI;
          const i = ((y + v.y) * com.w + x0 + x) * 4;
          const L = q => q.b[i] + q.b[i + 1] + q.b[i + 2];
          if (L(sem) < 60) continue;                  // pixel já escuro não mede nada
          const k = Math.floor(g / 10) * 10;
          const o = faixas[k] = faixas[k] || { com: 0, sem: 0, n: 0 };
          o.com += L(com); o.sem += L(sem); o.n++;
        }
        f(Object.fromEntries(Object.entries(faixas).filter(([, o]) => o.n > 30).map(([k, o]) => [k, +(o.com / o.sem).toFixed(3)])));
      };
      window.__vinheta = () => new Promise(f => { pedido = f; });
    });
  });
  after(async () => { if (h) await h.close(); });

  it('PARADO a vista é inteira: a malha não tira luz de ângulo nenhum', async t => {
    const r = await h.play(async () => { await window.__A.espera(1500); return window.__vinheta(); });
    t.diagnostic(JSON.stringify(r));
    assert.ok(Object.keys(r).length >= 4, 'cenário: faltou ângulo iluminado para medir');
    for (const [g, k] of Object.entries(r))
      assert.ok(k > 0.98, `parado, a ${g}° do centro sobra ${(k * 100).toFixed(0)} % da luz`);
  });

  it('ANDANDO a periferia fecha e o centro fica livre', async t => {
    const r = await h.play(async () => {
      window.__A.stick('left', 0, -1); await window.__A.espera(1200);
      const v = await window.__vinheta();
      window.__A.stick('left', 0, 0);
      return v;
    });
    t.diagnostic(JSON.stringify(r));
    for (const g of [0, 10, 20]) assert.ok(r[g] > 0.98, `andando, a ${g}° sobra ${(r[g] * 100).toFixed(0)} % da luz: o túnel comeu o centro`);
    const angulos = Object.keys(r).map(Number), fim = Math.max(...angulos);
    assert.ok(fim >= 50, `cenário: só mediu até ${fim}°`);
    assert.ok(r[50] < 0.5, `andando, a 50° ainda passa ${(r[50] * 100).toFixed(0)} % da luz: não há vinheta`);
  });

  it('PAROU de andar: a vista volta inteira em 1 s', async () => {
    const r = await h.play(async () => { await window.__A.espera(1100); return window.__vinheta(); });
    for (const [g, k] of Object.entries(r)) assert.ok(k > 0.98, `1,1 s depois de parar, a ${g}° sobra ${(k * 100).toFixed(0)} %`);
  });
});
