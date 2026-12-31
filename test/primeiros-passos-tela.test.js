/* ================================================================
   PRIMEIROS PASSOS NA TELA — PC, celular e partida online, com o teclado, o
   mouse e o dedo do navegador. O headset está em xr-dicas-controles.test.js.

   O que se lê é o CARTÃO desenhado (#passos com área na tela), e o que se
   aciona é a entrada de verdade: tecla remapeada, clique, toque por
   `Input.dispatchTouchEvent`.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatchInShip } = require('./helpers/harness');

const dorme = ms => new Promise(r => setTimeout(r, ms));
const pular = !CHROME && 'Chrome não encontrado';

/* o texto do cartão como o jogador o vê, ou null */
const cartao = h => h.play(() => {
  const el = document.getElementById('passos');
  if (!el || !el.offsetWidth || getComputedStyle(el).visibility === 'hidden') return null;
  return el.innerText.replace(/\s+/g, ' ').trim();
});
/* 8 s, e o teto de um passo é 10 ou mais: se o próximo chegou, foi porque o
   jogador FEZ o anterior, e não porque ele desistiu */
async function espera(h, re, ms = 8000) {
  let t = null;
  for (const fim = Date.now() + ms; Date.now() < fim; await dorme(80)) { t = await cartao(h); if (t && re.test(t)) return t; }
  assert.fail(`esperava ${re} no cartão; está "${t}"`);
}
const preparar = h => h.play(() => { window.__game.player.invulnUntil = 1e9; window.__game.forceStart(); });

describe('primeiros passos no PC', { skip: pular }, () => {
  let h;
  before(async () => {
    // o jogador que trocou W por I: a dica e o jogo têm de falar da MESMA tecla
    h = await bootGame({ port: 3890, online: false, autoStart: false,
      initScripts: ["try { localStorage.setItem('callofai_keys', JSON.stringify({ moveForward: 'KeyI' })); } catch (e) {}"] });
  });
  after(async () => { if (h) await h.close(); });

  it('antes da partida não há cartão, nem elemento dele', async () => {
    assert.equal(await h.play(() => !!document.getElementById('passos')), false);
  });

  it('ensina com a tecla do jogador e só avança quando ele anda', async () => {
    await preparar(h);
    await espera(h, /olhar em volta/, 15000);
    await h.play(async () => {
      const c = window.__game.camera; c.rotation.order = 'YXZ';
      for (let i = 0; i < 25; i++) { c.rotation.y += 0.05; await new Promise(r => setTimeout(r, 16)); }
    });
    const t = await espera(h, /Ande com/);
    assert.match(t, /Ande com I A S D/, 'a dica não usa a tecla remapeada');
    await h.page.keyboard.down('w'); await dorme(1500); await h.page.keyboard.up('w');   // a tecla velha, que não anda mais
    assert.match(await cartao(h), /Ande com/, 'avançou por tecla apertada, sem o jogador sair do lugar');
    await h.page.keyboard.down('i'); await dorme(1500); await h.page.keyboard.up('i');
    await espera(h, /para atirar/);
  });

  it('a mensagem do jogo tira a dica da tela, e ela volta', async () => {
    await h.play(() => window.__MP.centerMsg('⚠ MÍSSEIS SE APROXIMANDO DA CIDADE', 1500));
    for (let i = 0; i < 12; i++) { assert.equal(await cartao(h), null, 'a dica falou junto com o aviso dos mísseis'); await dorme(100); }
    await espera(h, /para atirar/, 4000);
  });

  it('atirar, mirar, recarregar e trocar de arma, com mouse e teclado', async () => {
    await h.page.mouse.click(400, 300, { delay: 90 });
    await espera(h, /para mirar/);
    await h.page.mouse.down({ button: 'right' }); await dorme(800); await h.page.mouse.up({ button: 'right' });
    await espera(h, /R para recarregar/);
    await h.page.keyboard.press('r', { delay: 60 });
    await espera(h, /Troque de arma/);
    await h.page.keyboard.press('2', { delay: 60 });
    await espera(h, /pula · CTRL agacha/);
  });

  it('no menu a dica some; de volta ao jogo, H pula tudo e fica guardado; rever recomeça', async () => {
    await h.play(() => window.__game.setPaused(true)); await dorme(300);
    assert.equal(await cartao(h), null, 'a dica ficou por cima do menu');
    await h.play(() => window.__game.setPaused(false));
    await espera(h, /H pula as dicas/);
    await h.page.keyboard.press('h');
    await dorme(300);
    const r = await h.play(() => ({ guardado: JSON.parse(localStorage.getItem('callofai_passos')).pc.length, falta: window.__game.Passos.falta('pc', 'solo') }));
    assert.equal(await cartao(h), null);
    assert.ok(r.guardado > 0 && r.falta === false, JSON.stringify(r));
    await h.play(() => window.__game.Passos.rever());
    await espera(h, /olhar em volta/);
  });

  it('o último passo diz a missão e onde ela está', async () => {
    await h.play(() => { const P = window.__game.Passos, g = localStorage; P.pular();
      const v = JSON.parse(g.getItem('callofai_passos')); v.pc = v.pc.filter(x => x !== 'missao'); g.setItem('callofai_passos', JSON.stringify(v)); });
    // relê o guardado como numa visita nova
    await h.page.reload({ waitUntil: 'domcontentloaded' });
    await h.page.waitForFunction('!!window.__game && !!window.__MP', { timeout: 90000 });
    await preparar(h);
    const t = await espera(h, /MISSÃO/, 20000);
    assert.match(t, /Elimine 6 inimigos/);
    const m = /estrela dourada no radar, a (\d+) m/.exec(t);
    assert.ok(m, `sem o lugar: "${t}"`);
    const perto = await h.play(() => { const G = window.__game, P = G.player.pos;
      return Math.min(...G.Enemies.list.filter(e => e.alive).map(e => Math.hypot(e.group.position.x - P.x, e.group.position.z - P.z))); });
    assert.ok(Math.abs(+m[1] - perto) < 15, `a dica diz ${m[1]} m e o inimigo mais perto está a ${perto.toFixed(1)} m`);
  });
});

describe('primeiros passos no celular', { skip: pular }, () => {
  let h, cdp;
  before(async () => {
    h = await bootGame({ port: 3892, online: false, autoStart: false, query: '?mobile=1',
      viewport: { width: 780, height: 360, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } });
    cdp = await h.page.createCDPSession();
  });
  after(async () => { if (h) await h.close(); });
  const toque = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  async function arrasta(x, y, dx, dy, segura) {
    await toque('touchStart', { x, y });
    for (let i = 1; i <= 12; i++) { await toque('touchMove', { x: x + dx * i / 12, y: y + dy * i / 12 }); await dorme(16); }
    await dorme(segura); await toque('touchEnd');
  }
  async function aperta(sel, ms = 100) {
    const p = await h.page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await toque('touchStart', p); await dorme(ms); await toque('touchEnd');
  }
  const aceso = () => h.play(() => [...document.querySelectorAll('.passoAlvo')].map(e => e.dataset.act || e.id));

  it('o dedo olha, anda e atira; o botão da vez acende; a dica não cobre botão', async () => {
    await preparar(h);
    await espera(h, /Arraste o dedo/, 15000);
    await arrasta(560, 90, -220, 0, 50);
    await espera(h, /analógico da esquerda/);
    assert.deepEqual(await aceso(), ['tcMove']);
    await arrasta(100, 270, 0, -40, 1700);
    assert.match(await espera(h, /para atirar/), /◉/, 'a dica não mostra o botão que está na tela');
    assert.deepEqual(await aceso(), ['fire']);
    const cobre = await h.play(() => {
      const a = document.getElementById('passos').getBoundingClientRect();
      return [...document.querySelectorAll('#tcBtns .tcBtn, #tcMove, .tcArma, #minimapWrap, #healthWrap')].filter(e => {
        const b = e.getBoundingClientRect();
        return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      }).map(e => e.dataset.act || e.id || e.className);
    });
    assert.deepEqual(cobre, [], 'o cartão cobre o que o jogador precisa ver ou tocar');
    await aperta('[data-act=fire]');
    await espera(h, /MIRA para mirar/);
  });

  it('PULAR responde ao dedo', async () => {
    await aperta('#passos button', 60);
    await dorme(400);
    assert.equal(await cartao(h), null);
    assert.deepEqual(await aceso(), []);
    assert.equal(await h.play(() => window.__game.Passos.falta('toque', 'solo')), false);
  });
});

describe('primeiros passos na partida online', { skip: pular }, () => {
  let h, bot;
  before(async () => { h = await bootGame({ port: 3894, autoStart: false, extraEnv: { COUNTDOWN_S: '1', FLY_TIME: '300' } }); });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  /* salta e POUSA pelo caminho do jogo, que apaga a dica da nave; só a posição é encurtada */
  async function pousar(dx) {
    await h.page.keyboard.press('Space', { delay: 60 });
    await h.page.waitForFunction('window.__BR_debug.S.phase === "FALL"', { timeout: 5000 });
    /* na nave o aviso da partida também cala a dica; na QUEDA ele some em 3 s, e
       daí em diante seguram a fase e o __BR_freeze. São duas travas: o caso só
       fica vermelho sem AS DUAS (tirar uma não muda a tela) */
    await h.page.waitForFunction('document.getElementById("brHint").style.display !== "block"', { timeout: 8000 });
    for (let i = 0; i < 20; i++) { assert.equal(await cartao(h), null, 'a dica falou na queda'); await dorme(100); }
    assert.equal(await h.play(() => window.__BR_debug.S.phase), 'FALL', 'pousou antes da medida: a queda não foi medida');
    await h.play(dx => {
      const D = window.__BR_debug, c = D.crates.find(k => !k.opened), P = window.__game.player;
      window.__bau = c; P.invulnUntil = 1e9;
      P.pos.set(c.x + dx, window.__MP.groundAt(c.x + dx, c.z, 999) + 4, c.z);
    }, dx);
    await h.page.waitForFunction('window.__BR_debug.S.phase === "PLAY"', { timeout: 15000 });
  }

  it('na nave quem fala é a partida; em terra vem o baú, e abrir o baú é o que conta', async () => {
    bot = await startBRMatchInShip(h);
    for (let i = 0; i < 25; i++) { assert.equal(await cartao(h), null, 'a dica falou por cima da nave'); await dorme(100); }
    await pousar(9);
    await espera(h, /olhar em volta/);
    await h.play(async () => {
      const c = window.__game.camera; c.rotation.order = 'YXZ';
      for (let i = 0; i < 25; i++) { c.rotation.y += 0.05; await new Promise(r => setTimeout(r, 16)); }
    });
    await espera(h, /Ande com W A S D/);
    await h.page.keyboard.down('w'); await dorme(1500); await h.page.keyboard.up('w');
    assert.match(await espera(h, /Ache um baú/), /aperte E/);
    // baú que OUTRO abriu longe daqui não é passo feito
    await h.play(() => { const D = window.__BR_debug, k = D.crates.find(c => !c.opened && c !== window.__bau); k.opened = true; });
    await dorme(500);
    assert.match(await cartao(h), /Ache um baú/);
    await h.play(() => { const c = window.__bau; window.QA.reset(c.x + 1.2, c.z); });
    // ANTES de abrir: é o único momento em que os dois teriam o que dizer
    await h.page.waitForFunction('/ABRIR BAÚ/.test(document.getElementById("brHint").innerText)', { timeout: 8000 });
    await dorme(400);
    assert.equal(await h.play(() => document.getElementById('brHint').style.display), 'block', 'sem o aviso da partida não há o que comparar');
    assert.equal(await cartao(h), null, 'a dica do tutorial brigou com a da partida');
    for (let i = 0; i < 15 && !await h.play(() => window.__bau.opened); i++) {
      await h.page.keyboard.press('e', { delay: 50 }); await dorme(700);
      const t = await cartao(h);
      const dica = await h.play(() => { const b = document.getElementById('brHint'); return b.style.display === 'block' ? b.innerText : ''; });
      assert.ok(!(t && /ABRIR BAÚ/.test(dica)), 'a dica do tutorial brigou com a da partida');
    }
    assert.equal(await h.play(() => window.__bau.opened), true, 'o servidor não abriu o baú: nada foi medido');
    await espera(h, /O gás/);
  });
});
