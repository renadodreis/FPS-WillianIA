/* ================================================================
   A TEXTURA QUE SÓ O SHADER CONHECE SOBE NO MENU (js/prewarm.js).

   O aquecimento acha textura nas propriedades do material e em
   `material.uniforms`. Quem a entregava só dentro do `onBeforeCompile` ficava
   de fora: as telhas da cidade subiam se o menu calhasse de mostrar a cidade, e
   a tinta e o nome dos bonecos, no quadro em que o primeiro jogador aparecia.

   ÂNCORA: os uniforms do programa que o three ligou (o que o shader LÊ, e não
   onde o material o guarda) e as chamadas que criam textura na placa.
   Porta 28533.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness.js');

const OLHEIRO = `(() => { const P = WebGL2RenderingContext.prototype; window.__criadas = [];
  for (const n of ['texStorage2D', 'texStorage3D']) { const f = P[n]; P[n] = function (...a) { window.__criadas.push(a.slice(3).join('x')); return f.apply(this, a); }; } })();`;

describe('textura de shader sobe no menu', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, bot;
  before(async () => {
    h = await bootGame({ port: 28533, autoStart: false, initScripts: [OLHEIRO], extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '900', GAS_DEFAULT: 'off' } });
    await h.page.waitForFunction('!!window.__BR_debug', { timeout: 60000 });
    await h.play(async () => {                         // dois segundos seguidos sem nada na fila
      const st = () => window.__game.prewarm.stats, t = performance.now();
      for (let q = 0; q < 20 && performance.now() - t < 60000;) { await new Promise(f => setTimeout(f, 100)); const s = st(); q = s.runs && !s.queued ? q + 1 : 0; }
    });
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('com o menu sem desenhar nada, o aquecimento sozinho sobe o que os shaders leem', async t => {
    const r = await h.play(() => {
      const MP = window.__MP, R = MP.renderer, lidas = {}, porSubir = new Set();
      MP.scene.traverse(o => { for (const m of [].concat(o.material || [])) {
        const u = R.properties.get(m).uniforms || {};
        for (const k in u) {
          const x = u[k] && u[k].value; if (!x || !x.isTexture) continue;
          const de = o.name || m.name || m.type; (lidas[k] = lidas[k] || []).push(de);
          if (!R.properties.get(x).__webglTexture) porSubir.add(`${de}: ${k}`);
        }
      } });
      return { lidas, porSubir: [...porSubir], quadros: R.info.render.frame };
    });
    t.diagnostic(`${JSON.stringify(Object.fromEntries(Object.entries(r.lidas).map(([k, v]) => [k, v.length])))}; por subir: ${r.porSubir.join(', ') || 'nenhuma'}`);
    for (const k of ['uSolo', 'uTelhas', 'uBonecos', 'uNomes']) assert.ok(r.lidas[k], `cenário: nenhum shader da cena lê ${k}`);
    // a de cada TIPO de inimigo (js/corpos.js: 44 × 8 pixels) nasce vazia e sobe com o primeiro dele
    assert.deepEqual(r.porSubir.filter(q => !q.endsWith(': uCorpos')), [], 'texturas que ficaram para o meio da partida');
  });

  it('o primeiro jogador que aparece não cria textura nenhuma na placa', async t => {
    bot = await startBRMatch(h, { golem: false, ciclo: 'dia', cidade: false, animais: false, alien: false });
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, D = window.__BR_debug, R = MP.renderer, T = MP.THREE, cam = MP.camera, alvo = new T.WebGLRenderTarget(320, 180), p = MP.player.pos, f = new T.Vector3();
      G.player.invulnUntil = 1e12;
      const quadro = () => { const a = R.getRenderTarget(); R.setRenderTarget(alvo); R.render(MP.scene, cam); R.setRenderTarget(a); };
      window.QA.tick(2); cam.getWorldDirection(f); f.y = 0; f.normalize(); quadro(); quadro();
      for (let i = 0; i < 3; i++) {
        const x = p.x + f.x * (8 + i * 2), z = p.z + f.z * (8 + i * 2);
        for (const o of MP.socket.listeners('playerUpdate')) o({ id: 'falso' + i, nick: 'Boneco' + i, colors: ['#3366aa', '#884422', '#222831', '#ffd76a'], pos: [x, G.heightAt(x, z), z], rotY: 0, heldWeapon: 'FUZIL', crouch: 0, bot: true, t: performance.now() });
      }
      window.QA.tick(2); const antes = window.__criadas.length; quadro();
      const nomes = D.Bonecos.raiz.children.find(m => m.name === 'bonecosNomes'), saida = { criadas: window.__criadas.slice(antes), corpos: D.Bonecos.malha.geometry.instanceCount, nomes: nomes.visible ? nomes.geometry.instanceCount : 0 };
      alvo.dispose(); return saida;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.corpos >= 3 && r.nomes >= 3, `cenário: ${r.corpos} corpos e ${r.nomes} nomes no quadro`);
    assert.deepEqual(r.criadas, [], 'texturas criadas no quadro em que o jogador apareceu');
  });
});
