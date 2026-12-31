/* ================================================================
   A TELA É DO JOGO — pedido do dono: "A visão de jogo no mobile está comprometida…
   Recomponha o HUD mobile com área de toque confortável, layout responsivo e campo
   de visão livre".

   Antes (medido no 6530f5e): em 844×390 o HUD tomava 23,4 % da tela no solo e
   27,6 % no Battle Royale com o jogador parado, 25,6 % dirigindo e 40,8 % com o
   inventário; o aviso de interação ficava EM CIMA da cruz (960 px² dos 32 × 32 px,
   784 em 667×375); e no computador o contador de munição caía em cima do
   velocímetro do helicóptero (10 250 px²).

   Como mede:
   · em seis telas × os estados em que o HUD muda: os 32 × 32 px da cruz sem nada
     desenhado e com o dedo mirando ali, 0 px² de sobreposição entre tudo o que se
     lê e se toca, todo alvo ≥ 44 px e nada fora da tela. O pior caso é o CHEIO:
     faixa, mensagem, abates, chefe, morro, estrelas e itens ganhos juntos;
   · a parte da tela que o HUD toma sai da FOTO: a mesma tela com fundo preto e com
     fundo branco, e o que muda menos que o fundo é HUD (opacidade > 4 %).

   Portas: 29100 (solo e computador), 29101 (Battle Royale).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness.js');
const { sleep, TELAS, celular, criarDedos, instalarTela, virar, margens } = require('./helpers/toque.js');

const V = TELAS['844x390'];
/* o iPhone deitado perde 44 a 59 px de CADA lado e 21 embaixo; em pé, aberto pela
   tela de início, 47 em cima e 34 embaixo */
const ENTALHES = {
  'entalhe 844x390': [V, { left: 47, right: 47, bottom: 21 }], 'entalhe 932x430': [{ width: 932, height: 430 }, { left: 59, right: 59, bottom: 21 }],
  'entalhe 812x375': [{ width: 812, height: 375 }, { left: 44, right: 44, bottom: 21 }], 'entalhe 390x844': [TELAS['390x844'], { top: 47, bottom: 34 }],
};

/* roda na página */
function instalar() {
  const $ = id => document.getElementById(id), G = window.__game, MP = window.__MP;
  const css = document.createElement('style');
  css.textContent = `html.fundo canvas:not(#minimap):not(#brZoneMap) { visibility: hidden !important; }
    html.fundo, html.fundo body { background: var(--fundoTeste) !important; }
    html.fundo :is(#vignette, #damageFlash, #healLow, #waterTint, #healFx, #gasTint, #launchFx, #scope) { visibility: hidden !important; }
    html.comChefe #bossWrap { opacity: 1 !important; }
    :where(.ganho) { color: #fff; background: rgba(8,12,18,.78); font-size: 15px; font-weight: 700; letter-spacing: .5px; white-space: nowrap; border-left: 4px solid; padding: 4px 11px; }
    :where(html.mobile) .ganho { font-size: 12px; padding: 3px 8px; }`;   // o cartão de js/avisosdetela.js, nas medidas dele
  document.head.appendChild(css);
  const canto = document.createElement('i'); canto.id = 'cantoTeste';   // onde a margem do aparelho começa
  canto.style.cssText = 'position:fixed;left:env(safe-area-inset-left,0px);top:env(safe-area-inset-top,0px)'; document.body.append(canto);
  /* os itens ganhos são de js/avisosdetela.js; aqui interessa o LUGAR deles, que
     no index.html vem antes do #brToast (o style.css conta com isso) */
  if (!$('itensGanhos')) { const e = document.createElement('div'); e.id = 'itensGanhos'; e.style.cssText = 'position:fixed;display:flex;flex-wrap:wrap'; if ($('brToast')) $('brToast').before(e); else document.body.append(e); }
  window.CENA = {
    fundo(cor) { document.documentElement.classList.toggle('fundo', !!cor); document.documentElement.style.setProperty('--fundoTeste', cor || ''); },
    base() {
      for (let i = 0; i < 8; i++) G.arsenal[i].locked = i > 2;
      G.switchWeapon(1); G.switchWeapon(0);
      Object.assign(G.inventory, { meat: 2, medkits: 1, nades: 3 }); MP.updateInvHUD(); MP.updateSlotsHUD();
      MP.player.health = 100; MP.updateHealthHUD();
      MP.player.pos.set(60, MP.groundAt(60, 60, 999), 60); MP.player.vel.set(0, 0, 0); MP.camera.rotation.set(0, 0, 0);
    },
    limpar() {
      window.CENA.cheio(false);
      G.Tela.limpar();   // a fila de avisos também: quem espera a vez entraria no meio da foto seguinte
      for (const id of ['killfeed', 'brChatLog', 'brToast']) if ($(id)) $(id).innerHTML = '';
      const h = $('brHint'); if (h && /NA NAVE/.test(h.innerText)) h.style.display = 'none';
      G.Inventario.fechar(); G.Touch.leque(false);
    },
    /* tudo o que o jogo pode dizer AO MESMO TEMPO, nos textos mais compridos que ele
       escreve de verdade (a missão, a fala e o prêmio do dono do morro, o olheiro) */
    cheio(on) {
      const ig = $('itensGanhos'), br = document.documentElement.classList.contains('brsala');
      document.documentElement.classList.toggle('comChefe', on);
      ig.innerHTML = on ? ['+120 munição', '+2 kits médicos', '+2 granadas', 'ARMADURA DO GUARDIÃO +150'].map(t => `<span class="ganho">${t}</span>`).join('') : '';
      ig.classList.toggle('show', on); ig.style.opacity = on ? 1 : 0;
      $('morroInfo').textContent = 'MORRO · FALTAM 34'; $('morroInfo').hidden = !on || br;   // o morro é do solo
      $('procurado').dataset.nivel = '3'; $('procuradoTempo').textContent = '2:30'; $('procurado').hidden = !on;
      for (const [id, txt] of [['invLanche', '2:41'], ['invRacha', '2º · 1910 m']]) { $(id).children[1].textContent = txt; $(id).hidden = !on || br; }   // os relógios da estrada: no celular não apareciam
      $('missionText').textContent = on ? 'Invada o Morro do Vagalume e elimine o chefe' : 'Elimine 6 inimigos';
      if (!on) return;
      MP.showBanner(br ? 'GOLEM ELIMINADO<small>o baú lendário está no facho dourado</small>'
        : '“QUEM DEIXOU ESSE AÍ SUBIR?”<small>DONO DO MORRO · primeiro quebre o colete · dois seguranças a caminho</small>', 60000);
      MP.centerMsg(br ? 'Partida em andamento — você entra na próxima!' : 'Olheiro calado: faltam 5 · depois, sem foguete', 60000);
      for (let i = 0; i < 5; i++) MP.addKillFeed(`<b>Recruta123${i}</b> ☠ BotDoServidor${i}`);
      if (br) {
        $('brToast').innerHTML = '<div class="rar-raro">🔫 ESCOPETA "TROVÃO" · raro</div><div>📦 +30 munição</div><div>✚ kit médico</div>';
        $('brChatLog').innerHTML = [1, 2, 3].map(i => `<div><b>Recruta${i}</b> mensagem de tamanho médio no chat ${i}</div>`).join('');
      }
    },
  };
  for (const e of G.Enemies.list) { e.alive = false; if (e.group) e.group.visible = false; }
  MP.player.invulnUntil = Infinity;
  G.Passos.pular();
}

/* % da tela com HUD: opacidade de cada pixel pelo par preto/branco */
async function tomado(h) {
  const foto = async cor => { await h.play(c => window.CENA.fundo(c), cor); await sleep(80); return sharp(await h.page.screenshot()).removeAlpha().raw().toBuffer(); };
  const k = await foto('#000'), w = await foto('#fff');
  await h.play(() => window.CENA.fundo(null));
  let n = 0;
  for (let i = 0; i < k.length; i += 3) if (1 - (w[i] + w[i + 1] + w[i + 2] - k[i] - k[i + 1] - k[i + 2]) / 765 > 0.04) n++;
  return 300 * n / k.length;
}

const defeitos = c => [...c.pequenos.map(x => `alvo pequeno: ${x}`), ...c.bate.map(x => `sobreposição: ${x}`), ...c.cruz.map(x => `na cruz: ${x}`), ...c.fora.map(x => `fora da tela: ${x}`)];

/* passa pelas telas, põe cada estado e confere; devolve os defeitos */
async function percorrer(h, d, telas, estados) {
  const ruins = [], cdp = await h.page.target().createCDPSession();
  for (const nome of telas) {
    const [vp, margem] = ENTALHES[nome] || [TELAS[nome]];
    await margens(cdp, margem); await virar(h, d, vp);
    const canto = await h.play(() => { const r = document.getElementById('cantoTeste').getBoundingClientRect(); return [r.left, r.top]; });
    assert.deepEqual(canto, margem ? [margem.left || 0, margem.top || 0] : [0, 0], `cenário: a margem de ${nome} não entrou`);
    for (const [est, por, tirar] of estados) {
      await h.play(() => { window.CENA.limpar(); window.CENA.base(); }); await sleep(120);
      await por(); await sleep(260);
      const c = await h.play(() => ({ ...window.TELA.conferir(), pausado: window.__game.state.paused }));
      assert.equal(c.pausado, false, `cenário: ${nome}/${est} está pausado`);
      for (const x of defeitos(c)) ruins.push(`${nome}/${est} ${x}`);
      if (tirar) { await tirar(); await sleep(200); }
    }
  }
  await margens(cdp);
  return ruins;
}
/* a parte da tela que o HUD toma de quem ANDA: o dedo no analógico, de verdade. Sem ele a
   conta sai menor: é o estado em que se joga, e o que o disco cheio do analógico velava */
async function andando(h, d, vp) {
  await h.page.setViewport(celular(vp)); await sleep(350);
  for (let i = 0; i < 4 && await h.play(() => window.__game.state.paused); i++) { await d.tap(19, vp.width * 0.6, 60); await sleep(300); }
  await h.play(() => { window.CENA.limpar(); window.CENA.base(); });
  const fala = () => h.play(() => ['banner', 'centerMsg', 'killfeed', 'itensGanhos'].some(id => { const e = document.getElementById(id); return window.TELA.visivel(e) && e.textContent.trim(); }));
  for (let i = 0; i < 60 && await fala(); i++) await sleep(200);
  const c = await h.play(() => window.TELA.centro('#tcMove'));
  await d.down(1, c.x, c.y); await d.puxar(1, 10, -32); await sleep(450);
  const r = await h.play(() => ({ dedo: document.getElementById('tcMove').classList.contains('on'), v: Math.hypot(window.__MP.player.vel.x, window.__MP.player.vel.z), pequenos: window.TELA.conferir().pequenos }));
  r.toma = await tomado(h);
  await d.up(1);
  assert.ok(r.dedo && r.v > 1, `cenário: o dedo no analógico não anda (${r.v.toFixed(1)} m/s)`);
  assert.equal(await fala(), false, 'cenário: um aviso entrou na foto');
  assert.deepEqual(r.pequenos, [], 'o desenho encolheu e levou o alvo junto');
  return r.toma;
}
/* a barra do chefe e a faixa, com o que o jogo diz com ela acesa */
async function barraEFaixa(h, d, falas) {
  const ruins = [];
  for (const nome of ['667x375', '844x390', '915x412']) {
    await virar(h, d, TELAS[nome]);
    for (const [titulo, sub] of falas) {
      await h.play((t, s) => { window.CENA.limpar(); document.documentElement.classList.add('comChefe'); window.__MP.showBanner(`${t}<small>${s}</small>`, 60000); }, titulo, sub); await sleep(500);
      const r = await h.play(() => { const T = window.TELA, b = document.getElementById('bossWrap'), f = document.getElementById('banner'); return { veem: T.visivel(b) && T.visivel(f), diz: f.textContent, vao: T.caixa(f).t - T.caixa(b).b, pilulas: Math.max(0, ...[...document.querySelectorAll('#brTop .pill')].filter(T.visivel).map(p => T.caixa(p).b)), topo: T.caixa(b).t, bate: T.conferir().bate }; });
      assert.ok(r.veem && r.diz.includes(titulo), `cenário: ${nome} "${titulo}" — ${JSON.stringify(r)}`);
      if (r.vao < 6) ruins.push(`${nome} "${titulo}": a faixa a ${r.vao.toFixed(0)} px da barra`);
      if (r.topo < r.pilulas) ruins.push(`${nome}: a barra começa ${(r.pilulas - r.topo).toFixed(0)} px dentro dos contadores`);
      ruins.push(...r.bate.map(x => `${nome} "${titulo}": ${x}`));
    }
    await h.play(() => { document.documentElement.classList.remove('comChefe'); window.CENA.limpar(); });
  }
  return ruins;
}
const voltar = async (h, d) => { await h.page.setViewport(celular(V)); await sleep(350); for (let i = 0; i < 4 && await h.play(() => window.__game.state.paused); i++) { await d.tap(19, 420, 60); await sleep(300); } };

describe('campo de visão no celular: solo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, d;
  const play = (fn, ...a) => h.play(fn, ...a);
  const tocar = async sel => { const c = await play(s => window.TELA.centro(s), sel); assert.ok(c, `${sel} não está na tela`); await d.tap(7, c.x, c.y); };
  const noCarro = () => play(() => { window.__game.teleportToCar(); });
  const dirigir = async on => { if (on) { await noCarro(); await sleep(250); } await play(on => { if (window.__game.state.driving !== on) window.__game.tryToggleCar(); }, on); await sleep(300); };
  const voar = async on => {
    if (!on) return play(() => { if (window.__game.state.flying) window.__game.Heli.exit(); });
    /* o helicóptero fica no ar onde a tela anterior o largou */
    await play(() => { const H = window.__game.Heli.group.position, MP = window.__MP; MP.player.pos.set(H.x + 2.5, Math.max(H.y - 1, MP.groundAt(H.x + 2.5, H.z, 999)), H.z); MP.player.vel.set(0, 0, 0); window.__game.tryToggleCar(); window.__game.keys.Space = true; });
    await sleep(900); await play(() => { window.__game.keys.Space = false; });
    assert.equal(await play(() => window.__game.state.flying), true, 'cenário: não decolou');
  };
  before(async () => {
    h = await bootGame({ port: 29100, query: '?mobile=1', online: false, viewport: celular(V) });
    d = criarDedos(await h.page.target().createCDPSession());
    await play(instalarTela); await play(instalar);
  });
  after(async () => { if (h) await h.close(); });

  it('em seis telas, a pé, no carro, voando, com tudo aceso, com a bandeja e com o leque: cruz livre, nada se sobrepõe, todo alvo ≥ 44 px', async t => {
    const ruins = await percorrer(h, d, Object.keys(TELAS), [
      ['a pé', async () => {}],
      ['relógio da estrada', async () => { await play(() => window.CENA.cheio(true));
        const ve = () => play(() => ['invLanche', 'invOvos', 'invRacha'].filter(i => window.TELA.visivel(document.getElementById(i))).join());
        assert.equal(await ve(), 'invRacha', 'com o lanche e o racha, o celular mostra o racha');
        await play(() => { document.getElementById('invRacha').hidden = true; }); assert.equal(await ve(), 'invLanche', 'o tempo do lanche não aparece no celular'); }],
      ['a carona com tudo aceso', async () => { await play(() => { window.CENA.cheio(true); document.getElementById('invRacha').hidden = true; const c = document.getElementById('invCarona'); c.children[1].textContent = '5★ · 1:20'; c.hidden = false; });
        assert.equal(await play(() => ['invLanche', 'invCarona'].filter(i => window.TELA.visivel(document.getElementById(i))).join()), 'invCarona', 'com o lanche e a carona, o celular mostra a carona'); },
      () => play(() => { document.getElementById('invCarona').hidden = true; })],
      ['ao lado do carro', noCarro],
      ['dirigindo', () => dirigir(true), () => dirigir(false)],
      ['voando', () => voar(true), () => voar(false)],
      ['tudo aceso', () => play(() => window.CENA.cheio(true))],
      ['tudo aceso ao lado do carro', async () => { await noCarro(); await play(() => window.CENA.cheio(true)); }],
      ['bandeja', () => tocar('.tcBtn[data-act="inv"]')],
      ['bandeja com tudo aceso', async () => { await play(() => window.CENA.cheio(true)); await tocar('.tcBtn[data-act="inv"]'); }],
      ['leque', () => tocar('.tcBtn[data-act="swap"]')],
    ]);
    t.diagnostic(`${Object.keys(TELAS).length * 11} telas conferidas`);
    assert.deepEqual(ruins, [], ruins.join('\n'));
  });

  it('com o entalhe do iPhone, deitado e em pé, vale o mesmo', async t => {
    const ruins = await percorrer(h, d, Object.keys(ENTALHES), [
      ['a pé', async () => {}],
      ['tudo aceso', () => play(() => window.CENA.cheio(true))],
      ['tudo aceso ao lado do carro', async () => { await noCarro(); await play(() => window.CENA.cheio(true)); }],
      ['bandeja com tudo aceso', async () => { await play(() => window.CENA.cheio(true)); await tocar('.tcBtn[data-act="inv"]'); }],
      ['leque com tudo aceso', async () => { await play(() => window.CENA.cheio(true)); await tocar('.tcBtn[data-act="swap"]'); }],
    ]);
    t.diagnostic(`${Object.keys(ENTALHES).length * 5} telas conferidas`);
    assert.deepEqual(ruins, [], ruins.join('\n'));
  });

  it('em 844×390 o HUD toma ≤ 20 % da tela parado, ≤ 15 % dirigindo e ≤ 34 % com o inventário', async t => {
    await voltar(h, d);
    const n = {};
    const parar = async () => { await play(() => { window.CENA.limpar(); window.CENA.base(); }); await sleep(500); await play(() => { document.getElementById('centerMsg').style.opacity = '0'; }); await sleep(300); };
    await parar(); n.parado = await tomado(h);
    await tocar('.tcBtn[data-act="inv"]'); await sleep(250); n.inventario = await tomado(h);
    await play(() => window.__game.Inventario.fechar());
    await dirigir(true); await play(() => window.CENA.limpar()); await sleep(1500); n.dirigindo = await tomado(h);
    await dirigir(false);
    t.diagnostic(Object.entries(n).map(([k, v]) => `${k} ${v.toFixed(1)} %`).join(' · '));
    assert.ok(n.parado > 8, `cenário: ${n.parado.toFixed(1)} % — a foto não viu o HUD`);
    assert.ok(n.parado <= 20, `parado o HUD toma ${n.parado.toFixed(1)} %`);
    assert.ok(n.dirigindo <= 15, `dirigindo o HUD toma ${n.dirigindo.toFixed(1)} %`);
    assert.ok(n.inventario <= 34, `com o inventário aberto o HUD toma ${n.inventario.toFixed(1)} %`);
  });

  /* antes: 24,0 % em 667×375 e 18,8 % em 844×390 — os botões pintavam o alvo inteiro e o
     analógico em uso era um disco cheio */
  it('andando com o dedo no analógico, o HUD toma ≤ 17 % do telefone pequeno (667×375) e ≤ 15 % do 844×390', async t => {
    const a = await andando(h, d, TELAS['667x375']), b = await andando(h, d, V);
    t.diagnostic(`667×375 ${a.toFixed(1)} % · 844×390 ${b.toFixed(1)} %`);
    assert.ok(a > 8 && b > 6, 'cenário: a foto não viu o HUD');
    assert.ok(a <= 17, `em 667×375 o HUD de quem anda toma ${a.toFixed(1)} %`);
    assert.ok(b <= 15, `em 844×390 o HUD de quem anda toma ${b.toFixed(1)} %`);
  });

  it('a barra do chefe e a faixa não disputam o lugar, com as falas do dono do morro e os prêmios', async () => {
    const ruins = await barraEFaixa(h, d, [['“AGORA É SÉRIO!”', 'DONO DO MORRO · primeiro quebre o colete · dois seguranças a caminho'],
      ['COLETE JÁ ERA', 'agora é na carne · caiu munição no chão'], ['MISSÃO CONCLUÍDA', 'O Visitante · PLASMA "ZÊNITE" · +800 pts'], ['COLOSSO DESPERTOU', 'destrua o núcleo brilhante no peito']]);
    assert.deepEqual(ruins, [], ruins.join('\n'));
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});

describe('campo de visão no celular: Battle Royale', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, d, bot;
  const play = (fn, ...a) => h.play(fn, ...a);
  const tocar = async sel => { const c = await play(s => window.TELA.centro(s), sel); assert.ok(c, `${sel} não está na tela`); await d.tap(7, c.x, c.y); };
  const noBau = () => play(() => { const c = window.__BR_debug.crates.find(k => !k.opened), P = window.__MP.player; P.pos.set(c.x + 1.2, c.g.position.y, c.z); P.vel.set(0, 0, 0); });
  before(async () => {
    h = await bootGame({ port: 29101, query: '?mobile=1', viewport: celular(V), extraEnv: { COUNTDOWN_S: '1' } });
    d = criarDedos(await h.page.target().createCDPSession());
    await play(instalarTela);
    bot = await startBRMatch(h, { flags: { cidade: false } });
    await play(instalar);
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('em seis telas, a pé, no baú, com tudo aceso, com a bandeja e com o leque: cruz livre, nada se sobrepõe, todo alvo ≥ 44 px', async t => {
    const ruins = await percorrer(h, d, Object.keys(TELAS), [
      ['a pé', async () => {}],
      ['no baú', noBau],
      ['ao lado do carro', () => play(() => { window.__game.teleportToCar(); })],
      ['tudo aceso', () => play(() => window.CENA.cheio(true))],
      ['tudo aceso no baú', async () => { await noBau(); await play(() => window.CENA.cheio(true)); }],
      ['bandeja com tudo aceso', async () => { await play(() => window.CENA.cheio(true)); await tocar('.tcBtn[data-act="inv"]'); }],
      ['leque com tudo aceso', async () => { await play(() => window.CENA.cheio(true)); await tocar('.tcBtn[data-act="swap"]'); }],
    ]);
    t.diagnostic(`${Object.keys(TELAS).length * 7} telas conferidas`);
    assert.deepEqual(ruins, [], ruins.join('\n'));
  });

  it('com o entalhe do iPhone, deitado e em pé, vale o mesmo', async t => {
    const ruins = await percorrer(h, d, Object.keys(ENTALHES), [
      ['no baú', noBau],
      ['tudo aceso', () => play(() => window.CENA.cheio(true))],
      ['tudo aceso no baú', async () => { await noBau(); await play(() => window.CENA.cheio(true)); }],
      ['tudo aceso ao lado do carro', async () => { await play(() => { window.__game.teleportToCar(); }); await play(() => window.CENA.cheio(true)); }],
      ['bandeja com tudo aceso', async () => { await play(() => window.CENA.cheio(true)); await tocar('.tcBtn[data-act="inv"]'); }],
    ]);
    t.diagnostic(`${Object.keys(ENTALHES).length * 5} telas conferidas`);
    assert.deepEqual(ruins, [], ruins.join('\n'));
  });

  /* antes: 26,9 % em 667×375, com o gás marcado no mapa e no contador */
  it('andando com o dedo no analógico, o HUD da partida toma ≤ 20 % do telefone pequeno e ≤ 17 % do 844×390', async t => {
    const a = await andando(h, d, TELAS['667x375']), b = await andando(h, d, V);
    t.diagnostic(`667×375 ${a.toFixed(1)} % · 844×390 ${b.toFixed(1)} %`);
    assert.ok(a <= 20, `em 667×375 o HUD de quem anda toma ${a.toFixed(1)} %`);
    assert.ok(b <= 17, `em 844×390 o HUD de quem anda toma ${b.toFixed(1)} %`);
  });

  it('a barra do chefe, os contadores e a faixa: cada um no seu lugar', async () => {
    const ruins = await barraEFaixa(h, d, [['O VISITANTE', 'algo saiu dos destroços...'], ['GOLEM ELIMINADO', 'o baú lendário está no facho dourado']]);
    assert.deepEqual(ruins, [], ruins.join('\n'));
  });

  it('em 844×390 o HUD da partida toma ≤ 20 % da tela parado; e quem assiste vê o jogo', async t => {
    await voltar(h, d);
    await play(() => { window.CENA.limpar(); window.CENA.base(); }); await sleep(900);
    const parado = await tomado(h);
    await play(() => window.__BR_debug.spect()); await sleep(1500);
    await play(() => window.CENA.limpar());
    const assiste = await tomado(h), c = await play(() => window.TELA.conferir());
    t.diagnostic(`parado ${parado.toFixed(1)} % · assistindo ${assiste.toFixed(1)} %`);
    assert.ok(parado > 8, 'cenário: a foto não viu o HUD');
    assert.ok(parado <= 20, `parado o HUD da partida toma ${parado.toFixed(1)} %`);
    assert.ok(assiste <= 14, `assistindo o HUD toma ${assiste.toFixed(1)} %`);
    assert.deepEqual(defeitos(c), []);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});

describe('velocímetro e munição no computador', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29100, online: false, viewport: { width: 1280, height: 720 } }); await h.play(instalarTela); await h.play(instalar); });
  after(async () => { if (h) await h.close(); });

  it('voando, o velocímetro fica AO LADO da munição (a arma do helicóptero precisa dos dois)', async () => {
    await h.play(() => { const G = window.__game, H = G.Heli.group.position, MP = window.__MP; MP.player.pos.set(H.x + 2.5, MP.groundAt(H.x + 2.5, H.z, 999), H.z); G.tryToggleCar(); });
    await sleep(700);
    for (const vp of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
      await h.page.setViewport(vp); await sleep(250);
      const r = await h.play(() => { const T = window.TELA, a = document.getElementById('speedo'), b = document.getElementById('ammoWrap');
        return { voa: window.__game.state.flying, veem: T.visivel(a) && T.visivel(b), px: T.area(T.caixa(a), T.caixa(b)), dentro: T.caixa(a).l >= 0 && T.caixa(b).r <= innerWidth }; });
      assert.equal(r.voa && r.veem, true, `cenário: voando ${r.voa}, os dois na tela ${r.veem}`);
      assert.equal(Math.round(r.px), 0, `${vp.width}: velocímetro e munição se cobrem em ${Math.round(r.px)} px²`);
      assert.equal(r.dentro, true, `${vp.width}: um dos dois sai da tela`);
    }
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
