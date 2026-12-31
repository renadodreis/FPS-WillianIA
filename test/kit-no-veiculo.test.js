/* ================================================================
   O KIT MÉDICO CURA AO VOLANTE E NO HELICÓPTERO.

   O DEFEITO (medido, 2026-12-31). Dirigindo, o celular mantém o ✚ na tela
   (style.css, situação `dirige`: os botões que não servem somem, o kit fica).
   Tocado, ele GASTAVA o kit (2 → 1) e a vida ficava parada: 40 → 40 → 40 → 40
   em 2,8 s, com `healPool` 65 guardado e a borda verde da cura acesa. A cura
   só vinha ao sair do carro, porque ela morava no `playerUpdate`, que não roda
   em veículo (game.js, `tick`). No PC o Q fazia o mesmo.

   ÂNCORA: a vida do jogador e o número de kits, depois de um toque de verdade
   (`Input.dispatchTouchEvent`) no ✚ desenhado; o controle é o mesmo toque a pé.
   Porta 4272.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { criarDedos } = require('./helpers/toque.js');

const PORT = 4272;
const sleep = ms => new Promise(r => setTimeout(r, ms));

describe('kit médico dentro do veículo (celular)', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h, dedos;
  before(async () => {
    h = await bootGame({ port: PORT, online: false, query: '?mobile=1',
      viewport: { width: 780, height: 360, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } });
    dedos = criarDedos(await h.page.target().createCDPSession());
    await h.play(async () => { await window.__game.Car.ready; });
  });
  after(async () => { if (h) await h.close(); });

  /* entra (ou não) no veículo, fere o jogador e devolve o centro do ✚ desenhado */
  const preparar = onde => h.play(async onde => {
    const G = window.__game, MP = window.__MP, Q = window.QA;
    const alvo = onde === 'heli' ? G.Heli.group.position : onde === 'carro' ? G.Car.vehicles[6].group.position : null;
    if (alvo) Q.reset(alvo.x + (onde === 'heli' ? 4 : 3.4), alvo.z + 0.5); else Q.reset(40, 40);
    if (alvo) { G.tryToggleCar(); await new Promise(r => setTimeout(r, 600)); }
    G.inventory.medkits = 2; MP.player.healPool = 0;
    MP.player.health = 40; MP.player.lastDamageT = G.state.gameTime;   // a regeneração fica de fora da conta
    G.updateInvHUD && G.updateInvHUD();
    await new Promise(r => setTimeout(r, 300));
    const b = document.querySelector('.tcBtn[data-act="med"]'), r = b.getBoundingClientRect();
    const c = { x: r.left + r.width / 2, y: r.top + r.height / 2 }, topo = document.elementFromPoint(c.x, c.y);
    return { ...c, meu: !!topo && (topo === b || b.contains(topo)), dentro: G.state.driving || G.state.flying, vida: MP.player.health };
  }, onde);
  const ler = () => h.play(() => ({ vida: Math.round(window.__MP.player.health), kits: window.__game.inventory.medkits }));

  for (const onde of ['a pé', 'carro', 'heli']) {
    it(`${onde}: tocar o ✚ gasta um kit e a vida sobe em menos de 2 s`, async () => {
      const a = await preparar(onde);
      assert.equal(a.dentro, onde !== 'a pé', `cenário: ${onde} e dentro=${a.dentro}`);
      assert.ok(a.meu, `cenário: o ✚ não está na tela ${onde}`);
      await dedos.tap(1, a.x, a.y);
      const ate = Date.now() + 2000; let d = await ler();
      while (Date.now() < ate && (d.kits !== 1 || d.vida < 95)) { await sleep(60); d = await ler(); }
      console.log(`  ${onde}: vida ${a.vida} → ${d.vida}, kits 2 → ${d.kits}`);
      assert.equal(d.kits, 1, 'o toque não gastou o kit');
      assert.ok(d.vida >= 95, `${onde}: gastou o kit e a vida ficou em ${d.vida}`);
      if (a.dentro) await h.play(() => window.__game.tryToggleCar(true));
      await sleep(600);
    });
  }
  /* a mesma causa: a recuperação de sempre (5 s sem levar dano) também morava no `playerUpdate`, e uma viagem inteira
     pela estrada não devolvia um ponto de vida */
  for (const onde of ['a pé', 'carro', 'heli']) {
    it(`${onde}: sem kit, 5 s depois do último dano a vida volta sozinha; antes disso, não`, async () => {
      const a = await preparar(onde); assert.equal(a.dentro, onde !== 'a pé', 'cenário');
      const r = await h.play(async () => {
        const G = window.__game, P = window.__MP.player, espera = s => new Promise(ok => { const t0 = G.state.gameTime, k = setInterval(() => { if (G.state.gameTime - t0 >= s) { clearInterval(k); ok(); } }, 30); });
        P.healPool = 0; P.health = 40; P.lastDamageT = G.state.gameTime; await espera(1.5); const cedo = P.health;
        P.lastDamageT = G.state.gameTime - 6; await espera(1.5); return { cedo, depois: P.health };
      });
      console.log(`  ${onde}: 40 → ${r.cedo.toFixed(0)} (cedo) → ${r.depois.toFixed(0)}`);
      if (a.dentro) await h.play(() => window.__game.tryToggleCar(true));
      await sleep(600);
      assert.equal(r.cedo, 40); assert.ok(r.depois > 52, `${onde}: a vida ficou em ${r.depois}`);
    });
  }
  it('sem erro na página', () => assert.deepEqual(h.pageErrors, []));
});
