/* ================================================================
   O PRIMEIRO TIRO DA PARTIDA NÃO LIGA PROGRAMA (estojos instanciados).

   Os estojos que saltam da arma eram uma malha cada (até 16 desenhos a mais
   no tiroteio); hoje são uma malha instanciada por tipo (js/weaponrig.js). A
   variante instanciada do material das armas é um programa à parte: se ela
   nascesse no primeiro tiro, o primeiro tiro travava. As malhas entram na cena
   no boot e o menu as aquece.

   ÂNCORA, nenhuma do código testado: o `linkProgram` do WebGL na página do
   jogador, com 12 s de menu e a partida já correndo. Medido com o defeito
   (malha posta na cena só no primeiro tiro): 1 programa no 1º tiro do fuzil.
   Porta 4227.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

const ESPIA = `(() => { const L = window.__links = [];
  for (const K of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!K) continue;
    const f = K.prototype.linkProgram; K.prototype.linkProgram = function (p) { L.push(performance.now()); return f.call(this, p); }; } })();`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

describe('estojos: o primeiro tiro não liga programa', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h, p;
  before(async () => {
    h = await bootGame({ port: 4227, autoStart: false, online: false });
    await h.page.goto('about:blank');   // a da bancada sai: a GPU é só da página do jogador
    p = await h.browser.newPage();
    await p.evaluateOnNewDocument(ESPIA);
    await p.setViewport({ width: 1280, height: 720 });
    await p.goto(`http://localhost:${h.port}/?tier=alto`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!window.__game && !!document.getElementById("btnNew") && !document.getElementById("btnNew").classList.contains("disabled")', { timeout: 120000 });
    await sleep(12000);   // 12 s de menu
    const q = await p.evaluate(() => { const r = document.getElementById('btnNew').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await p.mouse.click(q[0], q[1]);
    await p.waitForFunction('window.__game.state.started', { timeout: 20000 });
    await sleep(8000);
  });
  after(async () => { if (h) await h.close(); });

  it('fuzil e escopeta: os estojos saem, são desenhados pela malha do tipo, e nenhum programa liga', async t => {
    const r = await p.evaluate(async () => {
      const G = window.__game, out = [];
      const espera = ms => new Promise(res => setTimeout(res, ms));
      for (const i of [0, 1]) {
        G.arsenal[i].locked = false; G.switchWeapon(i); await espera(900);
        const n0 = window.__links.length;
        G.gun.mag = G.gun.magSize; G.gun.reserve = 99;
        G.mouse.clicked = true; G.mouse.shooting = true; await espera(400);
        const desenhados = G.WeaponRig.estojos().map(m => (m.visible && m.parent ? m.count : 0));
        await espera(300); G.mouse.shooting = false; G.mouse.clicked = false;
        await espera(400);
        out.push({ arma: G.gun.name, links: window.__links.length - n0, desenhados });
      }
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r[0].desenhados[0] >= 2 && r[0].desenhados[1] === 0, `fuzil: estojos desenhados ${JSON.stringify(r[0].desenhados)}`);
    assert.ok(r[1].desenhados[1] >= 1, `escopeta: estojos desenhados ${JSON.stringify(r[1].desenhados)}`);
    for (const x of r) assert.equal(x.links, 0, `${x.arma}: ${x.links} programa(s) ligado(s) no primeiro tiro`);
  });
});
