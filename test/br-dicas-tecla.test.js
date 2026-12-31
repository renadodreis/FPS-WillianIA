/* ================================================================
   QA — a dica da partida cita o controle que está na mão do jogador.

   Com pular, usar e andar remapeados, a nave dizia "[ESPAÇO]" e o baú "E",
   teclas que já não faziam nada. O aviso do veículo (e do baú do solo) seguia dizendo "E". A âncora é a tecla de verdade: a que a dica
   mostra é a que o teste aperta, e ela tem de funcionar.

   E o passo do baú dos primeiros passos: só conta o que EU abri.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatchInShip } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer.js');

const dorme = ms => new Promise(r => setTimeout(r, ms));
const guardar = mapa => `try { localStorage.setItem('callofai_keys', '${JSON.stringify(mapa)}'); } catch (e) {}`;
const MAPA = { jump: 'KeyJ', use: 'KeyB', moveForward: 'KeyI' };
const pular = !CHROME && 'Chrome não encontrado';

async function dica(h, re, ms = 8000) {
  let t = '';
  for (const fim = Date.now() + ms; Date.now() < fim; await dorme(60)) {
    t = await h.play(() => { const b = document.getElementById('brHint'); return b.style.display === 'block' ? b.innerText : ''; });
    if (re.test(t)) return t;
  }
  assert.fail(`esperava ${re} na dica da partida; está "${t}"`);
}
/* encosta num baú fechado, em terra, já na fase de jogo */
const irAoBau = h => h.play(() => {
  const D = window.__BR_debug, c = window.__bau = D.crates.find(k => !k.opened), P = window.__game.player;
  P.invulnUntil = 1e12;
  P.pos.set(c.x + 1.2, window.__MP.groundAt(c.x + 1.2, c.z, c.g.position.y + 2) + 0.5, c.z);
});

describe('dica da partida com a tecla do jogador', { skip: pular, timeout: 200000 }, () => {
  let h, bot;
  before(async () => {
    h = await bootGame({ port: 3896, autoStart: false, extraEnv: { COUNTDOWN_S: '1', FLY_TIME: '300' }, initScripts: [guardar(MAPA)] });
    bot = await startBRMatchInShip(h);
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('na nave mostra a tecla escolhida, e a troca no meio do voo aparece', async () => {
    await dica(h, /NA NAVE — \[J\] pra pular/);
    await h.play(() => localStorage.setItem('callofai_keys', JSON.stringify({ jump: 'KeyU' })));
    await dica(h, /NA NAVE — \[U\] pra pular/);
    await h.play(m => localStorage.setItem('callofai_keys', JSON.stringify(m)), MAPA);
    await dica(h, /NA NAVE — \[J\] pra pular/);
  });

  it('a tecla da dica salta, e na queda é ela que abre o paraquedas', async () => {
    await h.page.keyboard.press('j', { delay: 60 });
    await h.page.waitForFunction('window.__BR_debug.S.phase === "FALL"', { timeout: 5000 });
    await dica(h, /caindo — \[J\] abre/);
    await h.page.waitForFunction('window.__game.player.pos.y - window.__game.heightAt(window.__game.player.pos.x, window.__game.player.pos.z) < 140', { timeout: 20000 }).catch(() => {});
    await h.page.keyboard.press('j', { delay: 60 });
    await h.page.waitForFunction('window.__BR_debug.S.chuteOpen === true', { timeout: 5000 });
  });

  it('baú que OUTRO abre do meu lado não risca o passo; o meu risca', async () => {
    await irAoBau(h);
    await h.page.waitForFunction('window.__BR_debug.S.phase === "PLAY"', { timeout: 20000 });
    await irAoBau(h);
    await dica(h, /^B — ABRIR BAÚ/);
    await dorme(500);
    const deOutro = await h.play(async () => {
      const c = window.__bau, P = window.__game.player.pos, d = Math.hypot(c.x - P.x, c.z - P.z);
      for (const f of window.__MP.socket.listeners('chestOpened')) f({ key: c.key });
      await new Promise(r => setTimeout(r, 500));
      return { d, aberto: c.opened, baus: window.__game.Passos.fatos.baus };
    });
    assert.ok(deOutro.aberto && deOutro.d < 2.4, `cenário inválido: ${JSON.stringify(deOutro)}`);
    assert.equal(deOutro.baus, 0, 'o baú que outro jogador abriu contou como meu');

    await irAoBau(h);
    await dica(h, /^B — ABRIR BAÚ/);
    for (let i = 0; i < 12 && !await h.play(() => window.__bau.opened); i++) { await h.page.keyboard.press('b', { delay: 50 }); await dorme(600); }
    await dorme(300);
    assert.deepEqual(await h.play(() => [window.__bau.opened, window.__game.Passos.fatos.baus]), [true, 1], 'o baú que eu abri não contou');
  });

  it('o aviso do veículo diz a tecla escolhida, ela entra, e a troca feita ali aparece sem sair do lugar', async () => {
    await h.play(() => { const P = window.__game.player, v = window.__game.Car.vehicles[0].group.position; P.pos.set(v.x + 3, window.__MP.groundAt(v.x + 3, v.z, v.y + 1.5), v.z); P.vel.set(0, 0, 0); });
    const saltou = Date.now();
    const aviso = async re => { let t = ''; for (const fim = Date.now() + 5000; Date.now() < fim; await dorme(60)) { t = await h.play(() => { const p = document.getElementById('prompt'); return p.style.opacity === '1' ? p.innerText.replace(/\s+/g, ' ') : ''; }); if (re.test(t)) return; } assert.fail(`esperava ${re} no aviso; está "${t}"`); };
    await aviso(/^B ENTRAR — /);
    await h.play(() => localStorage.setItem('callofai_keys', JSON.stringify({ use: 'KeyU' }))); await aviso(/^U ENTRAR — /);
    await h.play(m => localStorage.setItem('callofai_keys', JSON.stringify(m)), MAPA); await aviso(/^B ENTRAR — /);
    /* quem chegou num salto tem a posição recusada por 1 s (RECUSA_ANCORA_MS, server.js), e até lá o servidor nega o carro, com razão */
    await dorme(Math.max(0, 1600 - (Date.now() - saltou)));
    await h.page.keyboard.press('b', { delay: 60 });
    await h.page.waitForFunction('window.__game.state.driving === true', { timeout: 6000 });
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});

describe('dica da partida no headset, com o teclado remapeado', { skip: pular, timeout: 200000 }, () => {
  let h, bot;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 3897, extraEnv: { COUNTDOWN_S: '1', FLY_TIME: '300' }, initScripts: [guardar(MAPA)] });
    bot = await startBRMatchInShip(h);
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('cita o botão do Touch, nunca a tecla', async () => {
    await dica(h, /NA NAVE — A pra pular/);
  });
});
