/* ================================================================
   NENHUMA SOMBRA COMPILA DEPOIS DO JOGAR.

   Cada jeito de fazer sombra (malha comum, com textura, instanciada, com ossos)
   tem um programa só dele, por contagem de luzes, e entrar em VR muda a
   contagem. `renderer.compile` não os alcança: no menu, o aquecimento
   (js/prewarm.js) prepara pela chave os de quem projeta sombra ou a liga no
   meio da partida (`userData.sombraDepois`, as peças dos eventos), e passa um de
   cada tipo pelo mapa de sombra de verdade (`sombras`). Faltando um, a primeira
   malha daquele jeito que entrasse na vista parava o quadro no meio da partida:
   a travada do suprimento, 1 em 4 rodadas de test/eventos-vr.test.js.

   Depois do JOGAR o jogador passa pela cidade, pela pista, pelo morro e por um
   suprimento, com duas caixas de teste na frente.

   No fim, o preço: um programa de sombra ligado do zero, com o processador da
   página 1x e 4x mais lento. Informação, sem cobrança. Porta 28518.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

/* desde o PRIMEIRO quadro: quem desenha sombra no menu e quem a compila depois do JOGAR */
const ESPIA = `(() => { const T = window.__THREE_DEVTOOLS__ = new EventTarget(); T.addEventListener('observe', e => {   // o three anuncia aqui o renderizador que nasce
  const R = e.detail; if (!R.isWebGLRenderer || window.__F) return;
  const F = window.__F = { noMenu: 0, pediu: [], daCaixa: 0 }, d = R.renderBufferDirect;
  R.renderBufferDirect = function (c, s, g, m, o) {
    if (!m.isMeshDepthMaterial) return d.apply(this, arguments);
    if (!window.__MP || !window.__MP.state.started) { F.noMenu++; return d.apply(this, arguments); }
    if (/^caixa-de-teste/.test(o.name)) F.daCaixa++;
    const n = R.info.programs.length, t = performance.now(); d.apply(this, arguments);
    if (R.info.programs.length > n) F.pediu.push({ quem: (o.name || o.type) + ' em ' + (o.parent && (o.parent.name || o.parent.type)) + ', ' + o.geometry.type + (o.isInstancedMesh ? ', instância' : '') + (o.isSkinnedMesh ? ', ossos' : '') + (m.map ? ', textura' : ''), ms: +(performance.now() - t).toFixed(2) });
  };
}); })()`;
const bootar = async o => {
  const j = await bootGame({ ...o, online: false, autoStart: false, initScripts: [...(o.initScripts || []), ESPIA] });
  await j.play(() => { delete window.__MP.composer.render; });   // o harness desliga o desenho do monitor; aqui ele é a medida
  return j;
};
async function partida(h) {
  await h.page.waitForFunction('window.__game.EventosVista.pronto', { timeout: 60000 });
  await new Promise(f => setTimeout(f, 5000));
  return h.play(async () => {
    const F = window.__F, G = window.__game, MP = window.__MP, T = MP.THREE, P = MP.player, espera = ms => new Promise(f => setTimeout(f, ms));
    const s = { noMenu: F.noMenu };
    G.forceStart(); P.invulnUntil = 1e9; G.Env.tod = 0.42; await espera(600);
    const px = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); px.needsUpdate = true;
    const caixas = [null, px].map((map, i) => { const c = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ map })); c.name = 'caixa-de-teste' + i; c.castShadow = true; MP.scene.add(c); return c; });
    const vai = async (x, z, y = 999) => { P.pos.set(x, G.groundAt(x, z, y), z); P.vel.set(0, 0, 0); caixas.forEach((c, i) => c.position.set(x + i * 2 - 1, P.pos.y + 1, z - 4)); await espera(700); };
    for (const [x, z] of [[P.pos.x, P.pos.z], [0, 0], [150, 400]]) await vai(x, z);
    const M = G.Structures.favela.montada;   // o morro: casas, lajes, móveis, a tropa
    if (M) { await vai(449, 22.5); await vai(485, 30); await vai(M.chefe.x, M.chefe.z - 5.5, M.chefe.y + 0.3); }
    await vai(0, 40);
    let ev = null; for (let i = 0; i < 40 && !ev; i++) ev = G.Eventos.comecar('suprimento');
    s.evento = !!ev; for (let i = 0; ev && i < 1200 && ev.fase !== 'chao'; i++) G.Eventos.update(0.05);
    if (ev) await vai(ev.x + 9, ev.z + 9);
    await espera(1500); s.daCaixa = F.daCaixa; s.pediu = F.pediu.slice(); s.morro = !!M; for (const c of caixas) MP.scene.remove(c);
    return s;
  });
}
function cobrar(t, r) {
  t.diagnostic(JSON.stringify(r));
  assert.ok(r.noMenu > 0 && r.daCaixa > 0 && r.evento && r.morro, 'cenário');
  assert.deepEqual(r.pediu.map(p => p.quem), [], 'sombra compilada no meio da partida');
}

describe('sombra preparada no menu', { skip: !CHROME && 'Chrome não encontrado', timeout: 270000 }, () => {
  it('em VR; e quanto custa ligar um no meio da partida', async t => {
    const h = await bootEmVR(bootar, { port: 28518, emJogo: false });
    try {
      const r = await partida(h), cdp = await h.page.createCDPSession(), preco = {};
      for (const x of [1, 4]) {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: x });
        preco[`${x}x`] = await h.play(async x => {
          const MP = window.__MP, T = MP.THREE, P = MP.player, F = window.__F, espera = ms => new Promise(f => setTimeout(f, ms)), ms = [];
          for (let i = 0; i < 5; i++) {                              // `defines` diferente: chave que ninguém preparou
            const m = new T.MeshDepthMaterial(); m.defines = { PROVA: `${x}${i}` };
            const c = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial()); c.name = 'prova'; c.castShadow = true; c.customDepthMaterial = m;
            c.position.set(P.pos.x, P.pos.y + 1, P.pos.z - 4); const n = F.pediu.length; MP.scene.add(c);
            for (let k = 0; k < 40 && F.pediu.length === n; k++) await espera(50);
            if (F.pediu.length > n) ms.push(F.pediu[F.pediu.length - 1].ms); MP.scene.remove(c); await espera(100);
          }
          return ms.sort((a, b) => a - b);
        }, x);
      }
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      t.diagnostic(`ms da chamada que liga um programa de sombra: ${JSON.stringify(preco)}`);
      cobrar(t, r);
    } finally { await h.close(); }
  });
  it('no monitor', async t => {
    const h = await bootar({ port: 28518 });
    try { cobrar(t, await partida(h)); } finally { await h.close(); }
  });
});
