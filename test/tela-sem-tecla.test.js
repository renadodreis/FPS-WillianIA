/* ================================================================
   QA — quem joga no celular ou no headset nunca lê tecla de computador.

   Varre os textos que CHEGAM à tela, não o código: um passeio pelo jogo no
   celular (menu, ajustes, sala, baú, carro, helicóptero, atrações, segredos,
   arma trancada, pausa, morte) e outro no headset, onde tudo é canvas. Cada
   parada tem de ter mostrado o texto dela: passeio que não vê nada não prova.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatchInShip } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');
const { sleep, TELAS, celular, criarDedos, instalarTela } = require('./helpers/toque.js');
const { COLETOR, doComputador } = require('./helpers/textos-da-tela.js');

const pular = !CHROME && 'Chrome não encontrado';

describe('a régua', () => {
  it('separa tecla de botão da tela, de botão do Touch e de português', () => {
    for (const t of ['E ENTRAR — BUGGY', 'NA NAVE — [ESPAÇO] pra pular', '[F] comer', '+ carne (F para comer)', 'tecla 4 para equipar', 'Baú: segure E para guardar', 'WASD voa · mouse mira', 'clique na tela pra capturar o mouse', 'R: recarregar'])
      for (const a of ['toque', 'quest']) assert.equal(doComputador(t, a), true, `${a}: passou "${t}"`);
    for (const t of ['USAR ABRIR BAÚ', 'NA NAVE — botão ⇧ pra pular', 'A MELODIA CERTA', 'O cofre abriu — USAR para pegar', 'MIRANTE DA SERRA', 'DIA & NOITE', 'N', 'Baú: segure USAR para guardar o que sobra', 'O CHEFE CAIU', 'COLETE TÁTICO +100', 'FUZIL "VAGALUME"'])
      assert.equal(doComputador(t, 'toque'), false, `acusou à toa "${t}"`);
    for (const t of ['X', 'NA NAVE — A pra pular', 'Esquerdo: voa · A: sobe', 'Direito ↓: desce · X: sai', 'Aperte Y para recarregar', 'Clique o analógico', 'DESBLOQUEADA · B: trocar de arma'])
      assert.equal(doComputador(t, 'quest'), false, `acusou à toa "${t}"`);
    assert.equal(doComputador('O cofre abriu — X para pegar', 'toque'), true, 'o botão do headset no celular também é controle que não existe');
  });
  it('nenhum primeiro passo do celular ou do headset cita tecla', async () => {
    const { PASSOS, OCASIOES } = await import('../js/primeirospassos.js');
    const c = { tecla: () => { throw new Error('perguntou tecla'); }, botao: a => (a === 'use' ? 'USAR' : '◉'), e: { missao: 'Elimine 6 inimigos', missaoDist: 40 } };
    let n = 0;
    for (const p of [...PASSOS, ...OCASIOES]) for (const a of ['toque', 'quest']) for (const q of [p[a], p.sub]) { const t = typeof q === 'function' ? q(c) : q; if (!t) continue; n++; assert.equal(doComputador(t, a), false, `${a}, passo ${p.id}: "${t}"`); }
    assert.ok(n > 25, `só ${n} textos`);
  });
});

const onde = (h, s) => h.play(s => { window.__TX.onde = s; }, s);
const usar = (h, ms = 90) => h.page.keyboard.press('e', { delay: ms });
/* o mesmo passeio nos dois aparelhos; o aperto entra pela tecla, que é o que o botão da tela e o X escrevem */
async function passear(h) {
  const L = await h.play(() => {
    const G = window.__game, S = G.Structures, perto = o => [o.x + 1.2, o.z, o.y];
    const v = G.Car.vehicles[0].group.position, H = G.Heli.group.position, T = G.MapToys.spots, C = G.Cannon.spot || G.Cannon.pos;
    window.__MP.player.invulnUntil = Infinity; for (const e of G.Enemies.list) if (!e.plan) { e.alive = false; if (e.group) e.group.visible = false; }
    return [['baú', ...perto(S.chestSpots[0])], ['bazuca', ...perto(S.bazookaSpot)], ['carro', v.x + 3, v.z, v.y], ['helicóptero', H.x + 3, H.z, H.y], ['canhão', ...perto(C)], ['fogos', ...perto(T.fireworks)]];
  });
  for (const [nome, x, z, y] of L) {
    await onde(h, nome);
    await h.play(([x, z, y]) => { const P = window.__MP.player; P.pos.set(x, window.__MP.groundAt(x, z, (Number.isFinite(y) ? y : 900) + 1.2), z); P.vel.set(0, 0, 0); }, [x, z, y]);
    await sleep(500);
    if (nome === 'baú') {
      await h.play(() => { const I = window.__game.inventory; I.medkits = I.nades = 3; I.meat = 1; });
      const ir = d => h.play(([x, z, y]) => { const P = window.__MP.player; P.pos.set(x, window.__MP.groundAt(x, z, y + 1.2), z); P.vel.set(0, 0, 0); }, [x + d, z, y]);
      await usar(h); await sleep(900); await ir(14); await sleep(300); await ir(0); await sleep(500); await usar(h); await sleep(900); await usar(h, 1000); await sleep(700);   // abre · vai e volta · toque: como se guarda · segura: guarda
    } else {
      await usar(h); await sleep(nome === 'helicóptero' ? 1500 : 700);
      if (await h.play(() => window.__game.state.driving || window.__game.state.flying)) { await h.play(() => { const G = window.__game; for (const i of G.Veiculos.itens) if (i.vida > 0) G.Veiculos.aplicarVida(i.id, i.vida * 0.2); }); await sleep(500); await h.play(() => window.__game.tryToggleCar()); }
    }
  }
  await onde(h, 'segredos e armas');
  await h.play(async () => {
    const G = window.__game, MP = window.__MP, e = ms => new Promise(f => setTimeout(f, ms)), P = MP.player;
    P.pos.set(60, MP.groundAt(60, 60, 999), 60); G.Tela.limpar(); G.Avisos.limpar();
    for (const f of [() => G.Secrets.breakLock(), () => G.unlockWeapon(4), () => { G.arsenal[6].locked = true; G.switchWeapon(6); }, () => G.Pickups.spawn(P.pos.clone(), 'meat')]) { f(); await e(2600); }
  });
  await onde(h, 'pausa'); await h.play(() => (window.__game.XR.presenting ? window.__game.XRUI.abrir('pausa') : window.__game.setPaused(true))); await sleep(700);
  await h.play(() => { const G = window.__game; if (G.XR.presenting) G.XRUI.fechar(); G.setPaused(false); }); await h.page.waitForFunction('!window.__game.state.paused', { timeout: 5000 });
  await onde(h, 'morte'); await h.play(() => { const P = window.__MP.player; P.invulnUntil = 0; P.armor = 0; window.__MP.playerDamage(9999, null); }); await sleep(4200);
}
function conferir(t, r, aparelho, vistos) {
  const todos = [...(aparelho === 'quest' ? [] : r.dom), ...r.tela];
  t.diagnostic(`${todos.length} textos diferentes na tela`);
  assert.deepEqual(todos.filter(x => doComputador(x.t, aparelho)).map(x => `[${x.onde}] ${x.t}`), [], 'texto com controle que o aparelho não tem');
  for (const re of vistos) assert.ok(todos.some(x => re.test(x.t)), `o passeio não viu ${re}`);
}

describe('textos que chegam à tela', { skip: pular, timeout: 280000 }, () => {
  it('celular, solo: do menu à morte', async t => {
    const h = await bootGame({ port: 29108, query: '?mobile=1', online: false, autoStart: false, viewport: celular(TELAS['844x390']), initScripts: [COLETOR] });
    try {
      const d = criarDedos(await h.page.target().createCDPSession()); await h.play(instalarTela);
      const toca = async s => { const c = await h.play(s => window.TELA.centro(s), s); assert.ok(c, `cenário: ${s} não está na tela`); await d.tap(1, c.x, c.y); await sleep(500); };
      const rolar = s => h.play(async s => { for (const q of document.querySelectorAll('details')) q.open = true; for (const q of document.querySelectorAll(s)) if (q.getClientRects().length) { q.scrollIntoView({ block: 'center' }); await new Promise(f => setTimeout(f, 90)); } }, s);
      await onde(h, 'ajustes'); await toca('#btnSettings'); await rolar('#overlay .srow, #overlay .shead'); await rolar('#btnBack'); await toca('#btnBack');
      await onde(h, 'sala'); await toca('#btnMulti'); await sleep(700); await rolar('.brKeys, .brKeys span, .brH, #brCfgBtn'); await rolar('#btnMpBack'); await toca('#btnMpBack');
      await onde(h, 'começo'); await h.play(() => window.__game.forceStart()); await sleep(1500);
      await passear(h);
      conferir(t, await h.play(() => window.__TX.tudo()), 'toque', [/JOGAR SOLO/, /Segundo ATIRAR à esquerda/, /dedo à esquerda anda/, /USAR ABRIR BAÚ/, /segure USAR para guardar/, /USAR ENTRAR — /, /Analógico voa/, /DANO CRÍTICO|Veículo danificado/,
        /USAR SER DISPARADO/, /USAR SOLTAR FOGOS/, /USAR para pegar/, /toque no cartão da arma/, /Arma trancada/, /\+ carne$/, /toque na tela para voltar/, /VOCÊ MORREU/]);
      assert.deepEqual(h.pageErrors, []);
    } finally { await h.close(); }
  });

  it('celular, partida: da nave ao espectador', async t => {
    const h = await bootGame({ port: 29109, query: '?mobile=1', autoStart: false, viewport: celular(TELAS['844x390']), extraEnv: { COUNTDOWN_S: '1', FLY_TIME: '40' }, flags: { cidade: false }, initScripts: [COLETOR] });
    let bot = null;
    try {
      bot = await startBRMatchInShip(h); await onde(h, 'nave'); await sleep(900);
      await h.page.keyboard.press('Space', { delay: 80 }); await onde(h, 'queda'); await sleep(1200);
      await h.page.keyboard.press('Space', { delay: 80 }); await onde(h, 'paraquedas'); await sleep(900);
      const ate = c => h.play(c => { const P = window.__MP.player, k = window.__bau = window.__bau || window.__BR_debug.crates.find(q => !q.opened); P.invulnUntil = 1e12; P.pos.set(k.x + 1.2, window.__MP.groundAt(k.x + 1.2, k.z, k.g.position.y + 2) + c, k.z); P.vel.set(0, 0, 0); }, c);
      await onde(h, 'chão'); await ate(2); await h.page.waitForFunction('window.__BR_debug.S.phase === "PLAY"', { timeout: 20000 });
      await onde(h, 'baú'); await ate(0.4); await sleep(900); await usar(h); await sleep(2200);
      await onde(h, 'morte'); await h.play(() => { const P = window.__MP.player; P.invulnUntil = 0; P.armor = 0; window.__MP.playerDamage(9999, null); });
      await h.page.waitForFunction(() => { const b = document.getElementById('btnAssistir'); if (b && b.getClientRects().length) b.click(); return [...window.__TX.dom.values()].some(x => /ESPECTA/.test(x.t)); }, { timeout: 20000, polling: 300 });
      conferir(t, await h.play(() => window.__TX.tudo()), 'toque', [/NA NAVE — botão . pra pular/, /caindo — botão . abre o paraquedas/, /paraquedas aberto/, /USAR — ABRIR BAÚ/, /ESPECTA/]);
      assert.deepEqual(h.pageErrors, []);
    } finally { if (bot) bot.close(); await h.close(); }
  });

  it('headset, solo: o painel, o pulso e os avisos', async t => {
    const h = await bootEmVR(o => bootGame({ ...o, online: false }), { port: 29110, emJogo: false, initScripts: [COLETOR] });
    try {
      await sleep(1200); await onde(h, 'começo'); await h.play(() => window.__game.forceStart()); await sleep(1500);
      await passear(h);
      conferir(t, await h.play(() => window.__TX.tudo()), 'quest', [/MAIS AJUSTES/, /^X$/, /^ABRIR BAÚ/, /segure X/, /ENTRAR — /, /Esquerdo: voa/, /X: sai/, /SER DISPARADO/, /X para/, /B: trocar de arma/, /Arma trancada/, /^RETOMAR$/, /VOCÊ MORREU/]);
      assert.deepEqual(h.pageErrors, []);
    } finally { await h.close(); }
  });
});
