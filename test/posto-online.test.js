/* ================================================================
   A BOMBA DO POSTO NUMA PARTIDA COM DOIS NAVEGADORES (o servidor de verdade, pelo laço real).

   A atira de verdade na bomba 0, de 12 m (o fuzil do arsenal, o `fire()` do jogo e o caminho do BR até o
   `vehicleHit`), e joga uma granada ao lado da bomba 2 (o `explode` de js/grenades.js, que chega
   à bomba pelo `__BR_splash`). Em B, que não fez nada, as duas estouram: a queima na malha, a
   fumaça, e a vida dele cai pelo `youWereHit` do servidor (a explosão de veículo a 2 m: 93).
   Quem abre a página DEPOIS (C) já vê as duas queimadas, pelo `init`.

   Antes: em B as quatro seguiam inteiras, e só A via o estouro (medido na rodada anterior com
   duas granadas). Âncora do que se vê: as cores do trecho da bomba na malha 'estruturas' de CADA
   página, e a vida do jogador B, lidas no navegador dele.
   Porta 3660 (deslocada por QA_PORTAS).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORTA = 3660 + (+process.env.QA_PORTAS || 0);

/* abre outra página do mesmo navegador no mesmo servidor, até o lobby (ou a partida) */
async function outraPagina(h, fase) {
  const s = await h.browser.target().createCDPSession();
  const { targetId } = await s.send('Target.createTarget', { url: 'about:blank', newWindow: true });
  const alvo = await h.browser.waitForTarget(t => (t._getTargetInfo && t._getTargetInfo().targetId === targetId) || t._targetId === targetId);
  const p = await alvo.page();
  p.on('pageerror', e => console.error('  [pageerror outra]', e.message));
  // desde o primeiro script, como o harness faz na página dele: a reconexão em partida recarregaria a página no meio
  await p.evaluateOnNewDocument(() => { window.__MP_reload = () => {}; });
  let navegou = 0;
  p.on('framenavigated', f => { if (f === p.mainFrame() && navegou++ > 1) console.error('  [outra página recarregou]', f.url()); });
  await p.setViewport({ width: 640, height: 360 });
  await p.goto(`http://localhost:${h.port}/?tier=baixo`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const naFase = fase ? `window.__BR_debug.S.phase === ${JSON.stringify(fase)}` : 'window.__MP_init.phase === "PLAYING"';
  await p.waitForFunction(`window.__BR_debug && window.__BR_debug.S && ${naFase} && window.__MP_init && window.__MP.socket && window.__MP_init.id === window.__MP.socket.id && window.__game && window.__game.Posto`, { timeout: 90000 });
  return p;
}
/* anda pelo servidor, em passos que o anti-teleporte aceita (1,8 m a cada 50 ms), pelo chão */
const levar = (page, x, z) => page.evaluate(async (x, z) => {
  const MP = window.__MP, P = MP.player.pos, x0 = P.x, z0 = P.z, n = Math.max(1, Math.ceil(Math.hypot(x - x0, z - z0) / 1.8));
  for (let i = 1; i <= n; i++) {
    const nx = x0 + (x - x0) * i / n, nz = z0 + (z - z0) * i / n;
    P.set(nx, MP.groundAt(nx, nz, window.__game.heightAt(nx, nz) + 1.5), nz); MP.player.vel.set(0, 0, 0);   // o chão, não o teto da cobertura
    await new Promise(r => setTimeout(r, 50));
  }
}, x, z);
/* o que a página vê das bombas: estouradas, a cor do trecho na malha e a fumaça que falta */
const vista = page => page.evaluate(() => {
  const P = window.__game.Posto, g = window.__MP.scene.getObjectByName('estruturas').geometry, cor = g.attributes.color, t = performance.now() / 1000;
  return P.bombas.map(b => ({ estourou: b.estourou, fuma: b.fumacaAte > t,
    queimada: !!(b.cores && b.cores.ids.length >= 16 && b.cores.ids.every(i => cor.getX(i) < 0.12 && cor.getY(i) < 0.12)) }));
});

describe('a bomba do posto com dois navegadores', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, B, C, bot, b0, b2;
  before(async () => {
    h = await bootGame({ port: PORTA, viewport: { width: 640, height: 360 }, extraEnv: { HOST_CODE: 'QUEDALIVRE' } });
    B = await outraPagina(h, 'LOBBY');
    bot = await startBRMatch(h, { flags: { cidade: false, bots: 0, ciclo: 'dia', golem: false, animais: false, alien: false } });
    await B.waitForFunction('window.__BR_debug.S.plan', { timeout: 30000 });
    await B.evaluate(() => { const S = window.__BR_debug.S; S.phase = 'PLAY'; window.__BR_freeze = false; const MP = window.__MP; MP.player.pos.set(36, MP.groundAt(36, 30, 999), 30); MP.player.vel.set(0, 0, 0); });
    [b0, , b2] = await h.play(() => window.__game.Posto.bombas.map(b => ({ x: b.x, y: b.y, z: b.z })));
    await sleep(1500);
    // A a 12 m ao sul da bomba 0 (a leste a bomba 2 fica na frente); B encostado nela, 2 m a oeste (as bombas são da
    // semente: as mesmas nas duas páginas)
    await Promise.all([levar(h.page, b0.x, b0.z - 12), levar(B, b0.x - 2, b0.z)]);
    await sleep(1200);
  });
  after(async () => {
    if (bot) bot.close();
    for (const p of [C, B]) if (p) await p.close().catch(() => {});
    if (h) await h.close();
  });

  it('o tiro de A estoura a bomba 0 na tela de B também, e fere B pelo servidor', async () => {
    assert.deepEqual((await vista(B)).map(q => q.estourou), [false, false, false, false], 'a partida não começou com as bombas inteiras');
    const antes = await B.evaluate(() => { const P = window.__game.player; P.health = P.maxHealth; return P.health; });
    await h.play(() => { const G = window.__game, g = G.arsenal[0]; G.player.invulnUntil = 1e12; g.locked = false; g.mag = g.magSize; g.reloading = false; G.switchWeapon(0); });
    await sleep(600);
    const disparos = await h.play(async (b) => {
      const G = window.__game;
      const mira = () => window.QA.aimAt(b.x, b.y + 1.1, b.z);
      mira(); await new Promise(r => setTimeout(r, 300));
      const g = G.arsenal[0], mag0 = g.mag, t0 = performance.now();
      G.mouse.shooting = true;
      while (!G.Posto.bombas[0].estourou && performance.now() - t0 < 8000) { mira(); await new Promise(r => setTimeout(r, 30)); }
      G.mouse.shooting = false;
      return mag0 - g.mag;
    }, b0);
    await B.waitForFunction('window.__game.Posto.bombas[0].estourou', { timeout: 5000 }).catch(() => {});
    const vB = await vista(B), vA = await vista(h.page);
    console.log(`      A disparou ${disparos}; em B: ${JSON.stringify(vB[0])}`);
    assert.ok(disparos >= 7 && disparos < 30, `A disparou ${disparos} tiros`);
    assert.equal(await h.play(() => window.__game.gun.name), 'FUZIL "VAGALUME"');
    assert.deepEqual(vB[0], { estourou: true, fuma: true, queimada: true }, 'em B a bomba 0 não estourou');
    assert.deepEqual(vA[0], { estourou: true, fuma: true, queimada: true }, 'em A a bomba 0 não estourou');
    assert.deepEqual(vB.slice(1).map(q => q.estourou), [false, false, false], 'estourou outra bomba em B');
    await sleep(400);
    const depois = await B.evaluate(() => window.__game.player.health);
    assert.ok(antes - depois >= 80 && antes - depois <= 100, `B perdeu ${antes - depois} de vida a 2 m da bomba (a explosão de veículo dá 93)`);
  });

  /* a 1 m da bomba 2, do lado de fora da ilha: a 3 (a 4,2 m) leva 38 de cada e 60 do estouro da 2, 136 de 160 */
  it('a granada de A ao lado da bomba 2 a estoura para B (duas a 1 m)', async () => {
    for (let k = 0; k < 2; k++) {
      await h.play(b => { const G = window.__game; G.Grenades.explode(G.player.pos.clone().set(b.x, b.y + 1, b.z - 1), 'GRANADA'); }, b2);
      await sleep(500);
    }
    await B.waitForFunction('window.__game.Posto.bombas[2].estourou', { timeout: 5000 }).catch(() => {});
    const vB = await vista(B);
    assert.deepEqual(vB.map(q => q.estourou), [true, false, true, false], `em B: ${JSON.stringify(vB)}`);
    assert.ok(vB[2].queimada && vB[2].fuma, 'em B a bomba 2 não queimou');
  });

  it('quem entra no meio (C) já vê as duas queimadas', async () => {
    C = await outraPagina(h, null);
    await sleep(800);
    const vC = await vista(C);
    assert.deepEqual(vC.map(q => [q.estourou, q.queimada]), [[true, true], [false, false], [true, true], [false, false]], `em C: ${JSON.stringify(vC)}`);
  });
});
