/* ================================================================
   USOU, APAGOU: o botão USAR sai da tela quando não há mais o que usar ali.

   O relato (dono, no celular, 26/12/2026): "usar um baú... e o botão usar continua na
   tela... na verdade pra qualquer item". Medido na versão do ar: aberto o baú do solo, o
   USAR virava GUARDAR ITENS NO BAÚ e ficava aceso enquanto o jogador estivesse ali; e, no
   carro, a caixa SAIR DO VEÍCULO ficava no meio da tela a viagem inteira.

   RÉGUAS: o que está PINTADO, quadro a quadro, desde que o dedo saiu (helpers/toque.js);
   e a bolsa do jogador. O dedo é o do Chrome (Input.dispatchTouchEvent). A regra do baú,
   passo a passo e sem navegador, é de test/xr-bau-solo.test.js.
   Portas 29651 (solo) e 29652 (partida).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const { sleep, TELAS, celular, criarDedos, instalarTela } = require('./helpers/toque.js');
const { instalarLevar } = require('./helpers/levar');

const pular = !CHROME && 'Chrome não encontrado', BOTAO = '.tcBtn[data-act="use"]';

/* roda na página: a linha do tempo do que se vê, a partir da saída do dedo */
function instalar() {
  const G = window.__game, P = window.__MP.player, T = window.TELA, L = { de: 0, l: [] };
  const $ = s => document.querySelector(s), texto = e => (T.visivel(e) ? e.innerText.replace(/\s+/g, ' ').trim() : '');
  const ler = () => ({ botao: texto($('.tcBtn[data-act="use"]')), aviso: texto($('#prompt')), br: /BAÚ/.test($('#brHint')?.textContent || '') ? texto($('#brHint')) : '' });
  (function quadro() {
    requestAnimationFrame(quadro); if (!L.de) return;
    const n = ler(), k = JSON.stringify(n); if (!L.l.length || L.l[L.l.length - 1].k !== k) L.l.push({ ms: Math.round(performance.now() - L.de), k, ...n });
  })();
  addEventListener('pointerup', () => { if (L.arma) { L.arma = false; L.l = []; L.de = performance.now(); } }, true);
  P.invulnUntil = Infinity;
  for (const e of G.Enemies.list) { e.alive = false; if (e.group) e.group.visible = false; }
  window.U = { ler, armar() { L.arma = true; }, colher() { const l = L.l.map(({ k, ...o }) => o); L.de = 0; return l; },
    /* de pé ao lado do alvo, no primeiro lado livre de onde ele convida, olhando para ele; `lados`: quantos se tentam */
    async ir({ x, y, z }, d = 1.7, lados = 16) {
      for (let k = 0; k < 16 && lados > 0; k++) {
        const a = k / 16 * Math.PI * 2, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, Y = G.groundAt(X, Z, y + 1.2), c = { x: X, y: Y, z: Z };
        if (Math.abs(Y - y) > 0.9) continue; G.Structures.collide(c, 0.42, 1.7); if (Math.hypot(c.x - X, c.z - Z) > 0.05) continue;
        P.pos.set(X, Y, Z); P.vel.set(0, 0, 0); P.yaw = Math.atan2(X - x, Z - z); await new Promise(f => setTimeout(f, 500)); lados--; if (ler().botao) return true;
      }
      return false;
    },
    /* a passos curtos: um salto só não é ir embora */
    async andar(x, z) { const de = P.pos.clone(); for (let k = 1; k <= 12; k++) { const X = de.x + (x - de.x) * k / 12, Z = de.z + (z - de.z) * k / 12; P.pos.set(X, G.groundAt(X, Z, 999), Z); P.vel.set(0, 0, 0); await new Promise(f => setTimeout(f, 30)); } await new Promise(f => setTimeout(f, 250)); },
  };
}
const conta = l => l.map(o => `${o.ms} ms ${o.botao || 'sem botão'}${o.aviso ? ` "${o.aviso}"` : ''}${o.br ? ` "${o.br}"` : ''}`).join(' · ');
/* quanto do trecho [de, ate) passou com `qual` na tela */
function aceso(l, qual, de, ate) { let s = 0; l.forEach((o, i) => { if (o[qual]) s += Math.max(0, Math.min(ate, l[i + 1] ? l[i + 1].ms : ate) - Math.max(de, o.ms)); }); return s; }

describe('usou, apagou: no solo', { skip: pular }, () => {
  let h, d;
  const play = (f, ...a) => h.play(f, ...a);
  before(async () => {
    h = await bootGame({ port: 29651, query: '?mobile=1', online: false, viewport: celular(TELAS['800x360']) });
    d = criarDedos(await h.page.target().createCDPSession());
    await play(instalarTela); await play(() => window.__game.Passos.pular()); await play(instalar);
  });
  after(async () => { if (h) await h.close(); });
  /* toca o USAR e devolve o que se viu nos `ms` seguintes */
  const usar = async (ms, segura = 0) => {
    const c = await play(s => window.TELA.centro(s), BOTAO); assert.ok(c, 'cenário: o USAR não está na tela');
    await play(() => window.U.armar()); await d.tap(1, c.x, c.y, segura || 80); await sleep(ms); return play(() => window.U.colher());
  };
  const bau = () => play(() => { const s = window.__game.Structures.chestSpots.find(s => Math.hypot(s.x - 5, s.z - 0.5) < 3); return { x: s.x, y: s.mesh.position.y, z: s.z }; });
  const bolsa = () => play(() => { const i = window.__game.inventory; return [i.medkits, i.nades, i.meat]; });
  const por = b => play(b => { const i = window.__game.inventory; [i.medkits, i.nades, i.meat] = b; window.__MP.updateInvHUD(); }, b);

  it('o baú: aberto, o botão e o aviso saem na hora e não voltam enquanto se fica ali', async () => {
    const b = await bau(); await por([1, 3, 0]); assert.ok(await play(b => window.U.ir(b), b), 'cenário: o baú não convidou');
    assert.match((await play(() => window.U.ler())).aviso, /ABRIR BAÚ/);
    const l = await usar(2500); console.log('      ' + conta(l));
    assert.ok(await play(() => window.__game.Structures.chestSpots.some(s => !s.cheio)), 'cenário: o baú não abriu');
    assert.equal(aceso(l, 'botao', 120, 2500), 0, 'o USAR continua na tela depois de usado'); assert.equal(aceso(l, 'aviso', 200, 2500), 0, 'o aviso continua na tela');
  });

  it('o baú vazio só convida quem foi embora e voltou, e com o que fazer: guardar, de bolsa cheia; pegar de volta', async () => {
    const b = await bau(), sair = (m = 14) => play((b, m) => window.U.andar(b.x + m, b.z), b, m), voltar = lados => play((b, n) => window.U.ir(b, 1.7, n), b, lados);
    await por([1, 3, 0]); await sair(); assert.equal(await voltar(2), false, 'sem nada a guardar, ele convidou');
    await por([3, 3, 2]); await sair(); assert.ok(await voltar(), 'de bolsa cheia, quem volta não consegue guardar'); assert.match((await play(() => window.U.ler())).aviso, /GUARDAR ITENS/);
    const g = await usar(1500, 900); assert.deepEqual(await bolsa(), [1, 1, 0], 'segurar não guardou');
    assert.equal(aceso(g, 'botao', 120, 1500), 0, `guardou e o botão continua: ${conta(g)}`);
    await sair(5); assert.equal(await voltar(2), false, 'foi só até 5 m, e o baú já usado voltou a convidar');
    await sair(); assert.ok(await voltar(), 'quem volta não consegue pegar o que guardou'); assert.match((await play(() => window.U.ler())).aviso, /PEGAR O QUE GUARDEI/);
    const p = await usar(1500); assert.deepEqual(await bolsa(), [3, 3, 2], 'não devolveu o que estava guardado'); assert.equal(aceso(p, 'botao', 120, 1500), 0, `pegou e o botão continua: ${conta(p)}`);
  });

  it('cada outra coisa do mapa: usou, o botão sai em até 0,12 s e não volta', async () => {
    const alvos = await play(() => { const G = window.__game, S = G.Structures, T = G.MapToys, y = (x, z) => G.groundAt(x, z, 999), a = T.gallery.leverPos, f = T.fireworks.pos, c = G.Cannon.pos || G.Cannon.spot || G.Cannon.group.position;
      return [['a bazuca', S.bazookaSpot, 1.7], ['a alavanca', { x: a.x, y: y(a.x, a.z), z: a.z }, 1.7], ['os fogos', { x: f.x, y: y(f.x, f.z), z: f.z }, 2.2], ['o canhão', { x: c.x, y: y(c.x, c.z), z: c.z }, 2.6]].map(([nome, p, d]) => ({ nome, p: { x: p.x, y: p.y, z: p.z }, d })); });
    for (const a of alvos) {
      assert.ok(await play(a => window.U.ir(a.p, a.d), a), `cenário: ${a.nome} não convidou`);
      const l = await usar(1600); console.log(`      ${a.nome}: ${conta(l)}`); assert.equal(aceso(l, 'botao', 120, 1500), 0, `${a.nome}: usou e o botão continua`);
    }
  });

  for (const [nome, onde] of [['no carro', 'Car'], ['no helicóptero', 'Heli']]) it(`${nome}: o botão diz SAIR, a caixa some entre 3,5 e 4,7 s, o botão tira de lá e um segundo toque não põe de volta`, async () => {
    await play(async onde => { const G = window.__game, v = onde === 'Car' ? G.Car.vehicles[0].group.position : G.Heli.group.position; await window.U.ir({ x: v.x, y: G.groundAt(v.x, v.z, 999), z: v.z }, 2.8); }, onde);
    const antes = await play(() => window.U.ler()); assert.match(antes.aviso, onde === 'Car' ? /^USAR ENTRAR/ : /^USAR PILOTAR/, `cenário: "${antes.aviso}"`); assert.equal(antes.botao, 'USAR');
    const l = await usar(6000), dentro = () => play(() => !!(window.__game.state.driving || window.__game.state.flying)); console.log('      ' + conta(l));
    assert.ok(await dentro(), 'cenário: não entrou'); const fim = l[l.length - 1];
    assert.ok(aceso(l, 'aviso', 500, 3500) > 2900, `a caixa que ensina a sair não deu tempo de ler: ${conta(l)}`); assert.equal(aceso(l, 'aviso', 4700, 6000), 0, 'a caixa continua no meio da tela'); assert.equal(fim.botao, 'SAIR');
    assert.ok(l.filter(o => o.aviso).slice(1).every(o => /^SAIR D/.test(o.aviso)), `a caixa cita outro botão: ${conta(l)}`);
    const c = await play(s => window.TELA.centro(s), BOTAO); await play(() => window.U.armar()); await d.tap(1, c.x, c.y); await sleep(70); await d.tap(1, c.x, c.y); await sleep(1100);
    const s = await play(() => window.U.colher()); console.log('      saiu: ' + conta(s)); assert.equal(await dentro(), false, 'dois toques no SAIR tiraram do veículo e puseram de volta');
    const f = await play(() => window.U.ler()); assert.equal(f.botao, 'USAR', '0,6 s depois ele não convida a entrar de novo'); assert.match(f.aviso, /ENTRAR|PILOTAR/);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});

describe('usou, apagou: na partida online, com a rede lenta', { skip: pular }, () => {
  let h, d, bot;
  const play = (f, ...a) => h.play(f, ...a);
  before(async () => {
    h = await bootGame({ port: 29652, query: '?mobile=1', viewport: celular(TELAS['800x360']), extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300' } });
    bot = await startBRMatch(h, { flags: { cidade: false, gas: 'off' } });
    d = criarDedos(await h.page.target().createCDPSession());
    await play(instalarTela); await play(instalarLevar); await play(instalar);
    await play(() => { const s = window.__MP.socket, ws = s.io.engine.transport.ws, chega = ws.onmessage, R = window.R = { ms: 0, pedidos: 0 };
      ws.onmessage = e => (R.ms ? setTimeout(() => chega.call(ws, e), R.ms) : chega.call(ws, e)); s.onAnyOutgoing(ev => { if (ev === 'openChest') R.pedidos++; }); });
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('o baú: o botão e a dica saem no toque, sem esperar a resposta, e outro toque ali não pede de novo', async () => {
    await play(async () => { const G = window.__game, P = window.__MP.player.pos, c = window.__BR_debug.crates.filter(o => !o.opened && o.key !== 'torre').sort((p, q) => Math.hypot(p.x - P.x, p.z - P.z) - Math.hypot(q.x - P.x, q.z - P.z))[0], s = Math.sin(c.dado.ry), z = Math.cos(c.dado.ry);
      window.BAU = c; await window.__levar(c.x + s * 1.3, G.groundAt(c.x + s * 1.3, c.z + z * 1.3, c.g.position.y + 0.6), c.z + z * 1.3); await new Promise(f => setTimeout(f, 400)); });
    const c = await play(s => window.TELA.centro(s), BOTAO); assert.ok(c, 'cenário: o USAR não acendeu ao lado do baú'); assert.match((await play(() => window.U.ler())).br, /ABRIR BAÚ/);
    await play(() => { window.R.ms = 1200; window.U.armar(); }); await d.tap(1, c.x, c.y); await sleep(350); await d.tap(1, c.x, c.y); await sleep(1700);
    const l = await play(() => { window.R.ms = 0; return window.U.colher(); }), r = await play(() => ({ aberto: window.BAU.opened, pedidos: window.R.pedidos })); console.log(`      ${conta(l)}; ${JSON.stringify(r)}`);
    assert.deepEqual(r, { aberto: true, pedidos: 1 }); assert.equal(aceso(l, 'botao', 120, 1900), 0, 'o USAR esperou a resposta do servidor na tela'); assert.equal(aceso(l, 'br', 250, 1900), 0, 'a dica esperou a resposta');
  });

  it('com um carro ao lado do baú: o segundo toque, a 0,3 s, não entra nele; depois de 0,6 s, entra', async () => {
    const carro = await play(async () => { const G = window.__game, P = window.__MP.player.pos, v = G.Car.vehicles.find(v => v.cfg.name === 'BUGGY');
      const livre = (x, z, y, r) => { const c = { x, y, z }; G.Structures.collide(c, r, 1.7); return Math.hypot(c.x - x, c.z - z) < 0.05; };
      for (const c of window.__BR_debug.crates.filter(o => !o.opened && o.key !== 'torre').sort((p, q) => Math.hypot(p.x - P.x, p.z - P.z) - Math.hypot(q.x - P.x, q.z - P.z))) {
        const s = Math.sin(c.dado.ry), z = Math.cos(c.dado.ry), y = c.g.position.y, X = c.x + s * 1.3, Z = c.z + z * 1.3, CX = c.x + s * 4.4, CZ = c.z + z * 4.4;
        if (!livre(X, Z, G.groundAt(X, Z, y + 0.6), 0.42) || !livre(CX, CZ, G.groundAt(CX, CZ, y + 0.6), 1.6) || Math.abs(G.groundAt(CX, CZ, 999) - y) > 0.6) continue;
        window.BAU = c; await window.__levar(X, G.groundAt(X, Z, y + 0.6), Z);
        const b = v.chassisBody; b.position.set(CX, G.groundAt(CX, CZ, 999) + 1.1, CZ); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.quaternion.setFromAxisAngle({ x: 0, y: 1, z: 0 }, c.dado.ry); b.wakeUp(); await new Promise(f => setTimeout(f, 1200));
        return { d: +G.Car.nearest(P, true).d.toFixed(2), convite: window.U.ler().br, alcanca: G.Car.nearest(P, true).v === v };
      }
      return null; });
    assert.ok(carro && carro.d < 4.5 && carro.alcanca && /ABRIR BAÚ/.test(carro.convite), `cenário: ${JSON.stringify(carro)}`);
    const dirige = () => play(() => !!window.__game.state.driving), c = await play(s => window.TELA.centro(s), BOTAO);
    await play(() => window.U.armar()); await d.tap(1, c.x, c.y); await sleep(200); await d.tap(1, c.x, c.y); await sleep(150);
    assert.equal(await dirige(), false, 'abriu o baú, e o segundo toque entrou no carro'); await sleep(450);
    const l = await play(() => window.U.colher()); console.log('      ' + conta(l)); assert.ok(await play(() => window.BAU.opened), 'cenário: o baú não abriu');
    assert.equal(aceso(l, 'botao', 120, 550), 0, 'o botão acendeu antes de 0,6 s'); assert.equal(l[l.length - 1].botao, 'USAR', 'o carro ao lado não convidou');
    /* o carro veio até aqui só neste aparelho: o servidor o tem no lugar de origem e recusaria a posse em 22 ms */
    await play(() => { const s = window.__MP.socket, de = s.timeout; s.timeout = ms => { const f = de.call(s, ms); return { emit: (ev, ...a) => (ev === 'enterCar' ? a[a.length - 1](null, { ok: true }) : f.emit(ev, ...a)) }; }; window.desfaz = () => { s.timeout = de; }; });
    await d.tap(1, c.x, c.y); await sleep(300); assert.equal(await dirige(), true, 'passados os 0,6 s, o toque não entrou no carro');
    await play(() => { window.__game.tryToggleCar(); window.desfaz(); });
  });

  it('recusado pelo servidor, o convite volta', async () => {
    await play(async () => { const c = window.__BR_debug.crates.find(o => !o.opened && o.key !== 'torre'), s = window.__MP.socket, de = s.timeout.bind(s);
      s.timeout = ms => { const f = de(ms); return { emit: (ev, ...a) => (ev === 'openChest' ? setTimeout(() => a[a.length - 1](null, { ok: false }), 60) : f.emit(ev, ...a)) }; };
      window.BAU = c; const e = Math.sin(c.dado.ry), z = Math.cos(c.dado.ry); await window.__levar(c.x + e * 1.3, window.__game.groundAt(c.x + e * 1.3, c.z + z * 1.3, c.g.position.y + 0.6), c.z + z * 1.3); await new Promise(f => setTimeout(f, 400)); });
    const c = await play(s => window.TELA.centro(s), BOTAO); assert.ok(c, 'cenário: o USAR não acendeu'); await play(() => window.U.armar()); await d.tap(1, c.x, c.y); await sleep(1600);
    const l = await play(() => window.U.colher()); console.log('      ' + conta(l)); assert.equal(aceso(l, 'botao', 120, 600), 0); assert.ok(l[l.length - 1].botao, 'recusado, o USAR não voltou e o baú ficou sem como abrir');
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
