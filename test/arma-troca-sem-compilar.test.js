/* ================================================================
   QA — trocar de arma não compila shader no meio da partida.

   Programa novo é quadro parado: no headset, dezenas de milissegundos cada. As
   armas da armaria dividem UM material (js/acabamento.js), e o que falta é
   linkado no menu (js/prewarm.js). Arma nova com material próprio quebra isso
   sem ninguém ver no monitor. Aqui se anda pelo caminho do jogador — menu,
   partida, cada arma na mão e um tiro — no monitor e dentro do VR, e quem conta
   é o three (`renderer.info.programs`).

   São duas proteções, e cada uma tem a sua régua: o aquecimento (troca e tiro
   sem programa novo) e o material dividido. Só com a primeira, uma peça com
   material próprio passa: o menu compila tudo antes, e a conta vai para o
   carregamento (medido: 102 programas a mais, 216 → 318).
   ================================================================ */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR, runtimeEmulado } = require('./helpers/iwer.js');

const dorme = ms => new Promise(r => setTimeout(r, ms));

describe('trocar de arma não compila shader', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h;
  after(async () => { if (h) await h.close(); });

  for (const vr of [false, true]) it(vr ? 'dentro do VR' : 'no monitor', async t => {
    if (h) await h.close();
    h = vr
      ? await bootEmVR(bootGame, { port: 28114, emJogo: false })
      : await bootGame({ port: 28115, autoStart: false, initScripts: [runtimeEmulado()] });
    // o harness desliga o desenho; aqui ele é o que se mede
    await h.play(() => { delete window.__MP.composer.render; });
    await dorme(5000);                                   // o menu é a janela segura do prewarm
    await h.play(() => { window.__game.forceStart(); window.__game.player.invulnUntil = Infinity; });
    await dorme(4000);
    const r = await h.play(async () => {
      const G = window.__game, R = window.__MP.renderer, espera = ms => new Promise(f => setTimeout(f, ms));
      const novos = n => R.info.programs.slice(n).map(p => p.name || p.type), saida = [];
      let desenhos = 0;
      const d = R.renderBufferDirect;
      R.renderBufferDirect = function (c, s, g, m, o) {
        for (let p = o; p; p = p.parent) if (p === G.gun.group) { desenhos++; break; }
        return d.apply(this, arguments);
      };
      const ordem = [...G.arsenal.keys()].filter(i => G.arsenal[i] !== G.gun);
      ordem.push(G.arsenal.indexOf(G.gun));
      for (const i of ordem) {
        const p0 = R.info.programs.length, g0 = R.info.memory.geometries;
        G.arsenal[i].locked = false; desenhos = 0;
        G.switchWeapon(i);
        await espera(900);
        const troca = novos(p0), p1 = R.info.programs.length;
        // o gatilho do jogo, não o tiro à mão: `fire` só sai pelo laço de sempre
        const v0 = G.gun.lastShot, gatilho = v => {
          if (G.XR.presenting) window.__xrEmulado.controllers.right.updateButtonValue('trigger', v);
          else G.mouse.shooting = G.mouse.clicked = !!v;
        };
        gatilho(1);
        await espera(150);
        gatilho(0);
        await espera(450);
        const atirou = G.gun.lastShot !== v0;
        saida.push({ arma: G.gun.name, naMao: G.gun === G.arsenal[i], desenhos, atirou, troca, tiro: novos(p1), geometrias: R.info.memory.geometries - g0 });
      }
      R.renderBufferDirect = d;
      const materiais = new Set();
      for (const a of G.arsenal) a.group.traverse(o => { if (o.userData.importedWeaponModel && o.material) materiais.add(o.material.uuid); });
      return { materiais: materiais.size, vr: G.XR.presenting, total: R.info.programs.length, saida };
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.vr, vr, 'cenário: a sessão não é a que o caso mede');
    assert.ok(r.saida.length >= 8, `cenário: só ${r.saida.length} armas`);
    assert.ok(r.materiais > 0 && r.materiais <= 2, `as peças das armas usam ${r.materiais} materiais: cada um é programa a mais no carregamento`);
    for (const a of r.saida) {
      assert.ok(a.naMao && a.desenhos > 0, `cenário: ${a.arma} não foi desenhada`);
      assert.ok(a.atirou, `cenário: ${a.arma} não atirou`);
      assert.deepEqual(a.troca, [], `${a.arma}: a troca compilou ${a.troca.length} programas`);
    }
    const tiros = r.saida.flatMap(a => a.tiro);
    assert.ok(tiros.length <= 2, `os tiros compilaram ${tiros.length} programas: ${tiros}`);
  });
});
