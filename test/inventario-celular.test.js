/* ================================================================
   O INVENTÁRIO SÓ ABRE QUANDO O JOGADOR ABRE — pedido do dono: "o inventário fica
   aberto sobrepondo a tela durante o gameplay… deve iniciar fechado/recolhido em um
   botão discreto. Deve abrir apenas sob demanda, com opção clara de fechar".

   Antes (medido no 6530f5e, 844×390): aberto, ele cobria a vida, o minimapa, a
   missão e os itens (36,9 % da tela no solo, 40,8 % no Battle Royale), não recebia o
   dedo, não tinha como fechar a não ser no mesmo INV, e continuava aberto ao entrar
   no carro, voar, pausar e morrer.

   Aqui o dedo é o do Chrome (test/helpers/toque.js) e "aberto" é o que está
   DESENHADO (caixa, opacidade e `elementFromPoint`), não a classe do CSS. O efeito
   das células é medido no jogo: vida, inventário, arma na mão, mira.

   Portas: 29102 (solo), 29103 (Battle Royale), 29105 (computador).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness.js');
const { sleep, TELAS, celular, criarDedos, instalarTela, virar } = require('./helpers/toque.js');

/* roda na página: a bandeja como o jogador a vê */
function instalar() {
  const T = window.TELA, $ = id => document.getElementById(id);
  window.BAND = {
    ler() {
      const p = $('invPanel'), vis = T.visivel(p), G = window.__game;
      const cels = vis ? [...document.querySelectorAll('#invPanel .invCel')].filter(T.visivel) : [];
      const c = vis && T.caixa(p);
      return { aberta: vis, cels: cels.length, pausado: !!G.state.paused, arma: G.arsenal.indexOf(G.gun),
        caixa: c, parte: c ? (c.r - c.l) * (c.b - c.t) / (innerWidth * innerHeight) * 100 : 0,
        dentro: !c || (c.l >= 0 && c.t >= 0 && c.r <= innerWidth && c.b <= innerHeight),
        cruz: c ? T.area(c, { l: innerWidth / 2 - 16, r: innerWidth / 2 + 16, t: innerHeight / 2 - 16, b: innerHeight / 2 + 16 }) : 0 };
    },
    cel: id => T.centro(`.invCel[data-cel="${id}"]`),
  };
}
const preparar = h => h.play(() => {
  const G = window.__game, MP = window.__MP;
  MP.player.invulnUntil = Infinity;
  for (const e of G.Enemies.list) { e.alive = false; if (e.group) e.group.visible = false; }
  G.Passos.pular();
  Object.assign(G.inventory, { meat: 2, medkits: 2, nades: 3 }); MP.updateInvHUD();
});
const INV = '.tcBtn[data-act="inv"]';

describe('inventário no celular: solo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, d;
  const play = (fn, ...a) => h.play(fn, ...a);
  const ler = () => play(() => window.BAND.ler());
  const onde = sel => play(s => window.TELA.centro(s), sel);
  const tocar = async (sel, id = 5) => { const c = await onde(sel); assert.ok(c, `${sel} não está na tela`); await d.tap(id, c.x, c.y); await sleep(90); return c; };
  const abrir = async () => {
    if (!(await ler()).aberta) await tocar(INV);
    const r = await ler();
    assert.equal(r.aberta, true, 'tocar INV não abriu o inventário');
    return r;
  };
  before(async () => {
    h = await bootGame({ port: 29102, query: '?mobile=1', online: false, viewport: celular(TELAS['844x390']) });
    d = criarDedos(await h.page.target().createCDPSession());
    await play(instalarTela); await play(instalar);
  });
  after(async () => { if (h) await h.close(); });

  it('nasce fechado, com um botão de ≥ 44 px, e continua fechado numa partida nova', async () => {
    assert.equal((await ler()).aberta, false, 'o jogo começa com o inventário aberto');
    const b = await play(s => window.TELA.quadrado(document.querySelector(s)), INV);
    assert.ok(b >= 44, `o botão do inventário tem ${b} px`);
    await preparar(h); await sleep(200);
    assert.equal((await ler()).aberta, false, 'fechar o cartão de primeiros passos abriu o inventário');
    await abrir();
    await play(() => window.__game.restartMatch()); await sleep(400);
    assert.equal((await ler()).aberta, false, 'a partida nova começou com o inventário aberto');
    await preparar(h);
  });

  it('aberto, é uma bandeja pequena: X de ≥ 44 px, dentro da tela, longe da cruz, e o jogo segue', async t => {
    const r = await abrir();
    const px = await play(() => [...document.querySelectorAll('#invPanel button.invCel')].filter(window.TELA.visivel).map(e => [e.dataset.cel, window.TELA.quadrado(e)]));
    t.diagnostic(`${r.parte.toFixed(1)} % da tela, ${r.cels} células, menor alvo ${Math.min(...px.map(p => p[1]))} px`);
    assert.equal(r.cels, 14, `${r.cels} células na bandeja`);
    assert.ok(px.some(p => p[0] === 'fecha'), 'a bandeja não tem X');
    for (const [c, q] of px) assert.ok(q >= 44, `célula ${c}: ${q} px`);
    assert.equal(r.dentro, true, 'a bandeja sai da tela');
    assert.equal(r.cruz, 0, 'a bandeja cobre a cruz');
    assert.ok(r.parte <= 18, `a bandeja toma ${r.parte.toFixed(1)} % da tela`);
    assert.equal(r.pausado, false, 'abrir o inventário pausou o jogo');
    /* com ela aberta, dois dedos: andar e mirar */
    const pose = () => play(() => { const P = window.__MP.player.pos, v = new window.__MP.THREE.Vector3(); window.__MP.camera.getWorldDirection(v); return { x: P.x, z: P.z, r: Math.atan2(v.x, v.z) * 180 / Math.PI }; });
    await play(() => { window.__MP.camera.rotation.set(0, 0, 0); });
    const a = await pose();
    await d.down(1, 90, 320); await d.puxar(1, 0, -60, 5, 10);
    await d.down(2, 620, 120); await d.puxar(2, -90, 0, 8, 15); await sleep(400);
    const b = await pose();
    await d.soltarTudo();
    assert.ok(Math.hypot(b.x - a.x, b.z - a.z) > 1.5, 'com a bandeja aberta o analógico não anda');
    assert.ok(Math.abs((b.r - a.r + 540) % 360 - 180) > 6, 'com a bandeja aberta a câmera não gira');
  });

  it('o dedo que ARRASTA em cima da bandeja é do jogo: vira mira e não usa a célula', async () => {
    const giro = () => play(() => { const v = new window.__MP.THREE.Vector3(); window.__MP.camera.getWorldDirection(v); return Math.atan2(v.x, v.z) * 180 / Math.PI; });
    for (const cel of ['kit', 'arma2', 'fecha']) {
      await abrir(); await sleep(60);
      await play(() => { window.__MP.camera.rotation.set(0, 0, 0); window.__MP.player.health = 40; });
      const c = await play(id => window.BAND.cel(id), cel), kits = await play(() => window.__game.inventory.medkits), g0 = await giro(), arma = (await ler()).arma;
      await d.down(2, c.x, c.y); await d.puxar(2, 90, 0, 8, 12); await sleep(60);
      const g1 = await giro();
      await d.up(2); await sleep(60);
      const r = await ler();
      assert.ok(Math.abs((g1 - g0 + 540) % 360 - 180) > 6, `arrasto a partir da célula ${cel}: a câmera girou ${Math.abs(g1 - g0).toFixed(1)}°`);
      assert.equal(await play(() => window.__game.inventory.medkits), kits, `arrasto a partir da célula ${cel} usou o kit`);
      assert.equal(r.arma, arma, `arrasto a partir da célula ${cel} trocou de arma`);
      await play(() => window.__game.Inventario.fechar());
    }
  });

  it('fecha no X, no INV, ao atirar, ao escolher a arma e sozinha em 8 s', async t => {
    await abrir();
    const x = await play(() => window.BAND.cel('fecha'));
    await d.tap(5, x.x, x.y); await sleep(80);
    assert.equal((await ler()).aberta, false, 'o X não fecha');
    await abrir(); await tocar(INV);
    assert.equal((await ler()).aberta, false, 'o INV não fecha o que abriu');
    await abrir();
    const f = await onde('.tcBtn[data-act="fire"]');
    await d.down(6, f.x, f.y); await sleep(120);
    const atirando = (await ler()).aberta;
    await d.up(6);
    assert.equal(atirando, false, 'atirar com a bandeja aberta não a fecha');
    await abrir();
    const c = await play(() => window.BAND.cel('arma2'));
    await play(() => { window.__game.arsenal[2].locked = false; }); await sleep(60);
    await d.tap(5, c.x, c.y); await sleep(100);
    const r = await ler();
    assert.equal(r.arma, 2, 'tocar a arma na bandeja não a pôs na mão');
    assert.equal(r.aberta, false, 'escolher a arma não fechou a bandeja');
    /* o relógio é o da página */
    await abrir();
    const seg = await play(() => new Promise(ok => {
      const p = document.getElementById('invPanel'), t0 = performance.now();
      const olha = () => (window.TELA.visivel(p) && performance.now() - t0 < 15000 ? setTimeout(olha, 50) : ok((performance.now() - t0) / 1000));
      olha();
    }));
    t.diagnostic(`esquecida, fechou em ${seg.toFixed(1)} s`);
    assert.ok(seg > 5 && seg < 10, `esquecida, a bandeja fechou em ${seg.toFixed(1)} s`);
  });

  it('fecha em toda troca de situação: carro, helicóptero, pausa, giro do aparelho e morte', async () => {
    const sit = () => play(() => { const S = window.__game.state; return { dirige: !!S.driving, voa: !!S.flying, pausado: !!S.paused, morto: !!window.__MP.player.dead }; });
    const casos = [
      ['entrar no carro', async () => { await play(() => { window.__game.teleportToCar(); }); await sleep(250); await play(() => window.__game.tryToggleCar()); }, s => s.dirige],
      ['sair do carro', () => play(() => window.__game.tryToggleCar()), s => !s.dirige],
      ['entrar no helicóptero', async () => { await play(() => { const H = window.__game.Heli.group.position, MP = window.__MP; MP.player.pos.set(H.x + 2.4, MP.groundAt(H.x + 2.4, H.z, 999), H.z); MP.player.vel.set(0, 0, 0); }); await sleep(300); await tocar('.tcBtn[data-act="use"]', 8); }, s => s.voa],
      ['sair do helicóptero', () => play(() => window.__game.Heli.exit()), s => !s.voa],
      ['pausar', () => tocar('.tcBtn[data-act="pause"]', 8), s => s.pausado],
    ];
    for (const [nome, faz, chegou] of casos) {
      if (nome === 'pausar') await sleep(200);
      await abrir();
      await faz(); await sleep(250);
      assert.ok(chegou(await sit()), `cenário inválido: ${nome} não aconteceu`);
      assert.equal((await ler()).aberta, false, `${nome}: a bandeja continuou aberta`);
    }
    await d.tap(9, 420, 60); await sleep(350);
    assert.equal((await sit()).pausado, false, 'cenário inválido: não retomou');
    assert.equal((await ler()).aberta, false, 'a bandeja voltou aberta da pausa');
    await abrir();
    await virar(h, d, TELAS['390x844']);
    assert.equal((await ler()).aberta, false, 'virar o aparelho deixou a bandeja aberta');
    await h.page.setViewport(celular(TELAS['844x390'])); await sleep(350);
    for (let i = 0; i < 4 && (await sit()).pausado; i++) { await d.tap(9, 420, 60); await sleep(300); }
    await abrir();
    await play(() => { window.__MP.player.invulnUntil = 0; window.__MP.playerDamage(9999, null, { type: 'environment' }); }); await sleep(250);
    assert.equal((await sit()).morto, true, 'cenário inválido: não morreu');
    assert.equal((await ler()).aberta, false, 'morrer deixou a bandeja aberta');
    await play(() => window.__game.Inventario.abrir()); await sleep(80);
    assert.equal((await ler()).aberta, false, 'morto, a bandeja ainda abre');
    /* JOGAR DE NOVO pelo botão da tela de morte, com o dedo */
    let b = null;
    for (let i = 0; i < 60 && !b; i++) { await sleep(100); b = await onde('#btnRetry'); }
    assert.ok(b, 'cenário: a tela de morte não chegou');
    await d.tap(9, b.x, b.y); await sleep(500);
    assert.deepEqual(await sit(), { dirige: false, voa: false, pausado: false, morto: false }, 'cenário: JOGAR DE NOVO não devolveu o jogo');
    assert.equal((await ler()).aberta, false, 'a partida nova começou com a bandeja aberta');
    await preparar(h);
  });

  it('as células agem: kit cura, carne alimenta, mira troca; trancada e vazia não fazem nada', async () => {
    const est = () => play(() => { const G = window.__game; return { vida: window.__MP.player.health, kits: G.inventory.medkits, carne: G.inventory.meat, mira: (G.WeaponRig.activeSight(G.gun) || {}).id, arma: G.arsenal.indexOf(G.gun) }; });
    const cel = async id => { await abrir(); const c = await play(i => window.BAND.cel(i), id); await d.tap(5, c.x, c.y); await sleep(250); };
    await play(() => { const G = window.__game; G.switchWeapon(0); G.arsenal[5].locked = true; Object.assign(G.inventory, { medkits: 1, meat: 1, nades: 0 }); window.__MP.player.health = 30; });
    await sleep(500);
    const a = await est(); await cel('kit'); const b = await est();
    assert.equal(b.kits, 0, 'tocar KIT não usou o kit');
    assert.ok(b.vida > a.vida + 3, `o kit não curou: ${a.vida.toFixed(0)} → ${b.vida.toFixed(0)}`);
    await cel('carne');
    assert.equal((await est()).carne, 0, 'tocar CARNE não comeu');
    await cel('mira');
    assert.notEqual((await est()).mira, a.mira, 'tocar MIRA não trocou a mira do fuzil');
    await cel('arma5');
    assert.equal((await est()).arma, 0, 'tocar a arma trancada a pôs na mão');
    await play(() => { window.__MP.player.health = 30; });
    const c = await est(); await cel('kit'); const e = await est();
    assert.ok(e.kits === 0 && c.kits === 0, 'kit vazio gastou o que não tinha');
    await play(() => window.__game.Inventario.fechar());
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});

describe('inventário no celular: Battle Royale', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, d, bot;
  const play = (fn, ...a) => h.play(fn, ...a);
  const ler = () => play(() => window.BAND.ler());
  const tocarInv = async () => { const c = await play(s => window.TELA.centro(s), INV); assert.ok(c, 'o INV não está na tela'); await d.tap(5, c.x, c.y); await sleep(100); };
  before(async () => {
    h = await bootGame({ port: 29103, query: '?mobile=1', viewport: celular(TELAS['844x390']), extraEnv: { COUNTDOWN_S: '1' } });
    d = criarDedos(await h.page.target().createCDPSession());
    await play(instalarTela); await play(instalar);
    bot = await startBRMatch(h, { flags: { cidade: false } });
    await preparar(h);
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('com o HUD da partida cheio, a bandeja fica por cima dele e nenhum alvo é tampado', async t => {
    for (const nome of ['667x375', '844x390', '390x844']) {
      await virar(h, d, TELAS[nome]);
      await play(() => { for (let i = 0; i < 5; i++) window.__MP.addKillFeed(`<b>Jogador${i}</b> ☠ Alvo${i}`); });
      await tocarInv();
      const r = await ler();
      assert.equal(r.aberta, true, `${nome}: INV não abriu`);
      const px = await play(() => [...document.querySelectorAll('#invPanel button.invCel')].map(e => [e.dataset.cel, window.TELA.quadrado(e)]));
      t.diagnostic(`${nome}: ${(r.caixa.r - r.caixa.l).toFixed(0)} px de largura, ${r.parte.toFixed(1)} % da tela, menor alvo ${Math.min(...px.map(p => p[1]))} px`);
      for (const [c, q] of px) assert.ok(q >= 44, `${nome}: célula ${c} com ${q} px`);
      assert.ok(r.caixa.r - r.caixa.l >= 240, `${nome}: bandeja de ${(r.caixa.r - r.caixa.l).toFixed(0)} px`);
      assert.equal(r.dentro, true, `${nome}: a bandeja sai da tela`);
      assert.equal(r.cruz, 0, `${nome}: a bandeja cobre a cruz`);
      await tocarInv();
      assert.equal((await ler()).aberta, false, `${nome}: INV não fechou`);
    }
    await h.page.setViewport(celular(TELAS['844x390'])); await sleep(350);
    for (let i = 0; i < 4 && await play(() => window.__game.state.paused); i++) { await d.tap(9, 420, 60); await sleep(300); }
  });

  it('abrir o chat fecha a bandeja; quem assiste não tem inventário, arma, nem aviso de baú', async () => {
    await tocarInv();
    assert.equal((await ler()).aberta, true, 'INV não abriu');
    const c = await play(s => window.TELA.centro(s), '.tcBtn[data-act="chat"]');
    await d.tap(6, c.x, c.y); await sleep(250);
    assert.equal(await play(() => document.activeElement && document.activeElement.id), 'brChatInput', 'cenário: o chat não abriu');
    assert.equal((await ler()).aberta, false, 'o chat abriu com a bandeja aberta');
    await play(() => document.getElementById('brChatInput').blur()); await sleep(250);
    /* em cima de um baú fechado, para o aviso ter motivo de aparecer */
    await play(() => { const c = window.__BR_debug.crates.find(k => !k.opened), P = window.__MP.player; P.pos.set(c.x + 1.2, c.g.position.y, c.z); P.vel.set(0, 0, 0); });
    await sleep(300);
    assert.equal(await play(() => !!window.__BR_bauPerto), true, 'cenário: o baú ao alcance não acendeu o aviso');
    await tocarInv();
    await play(() => window.__BR_debug.spect()); await sleep(600);
    const r = await play(() => ({ aberta: window.BAND.ler().aberta, bau: !!window.__BR_bauPerto,
      vistos: window.TELA.controles().map(e => e.dataset.act || e.id).sort(), slots: window.TELA.visivel(document.getElementById('slots')), arma: window.TELA.visivel(document.getElementById('ammoWrap')) }));
    assert.equal(r.aberta, false, 'virar espectador deixou a bandeja aberta');
    assert.equal(r.bau, false, 'espectador ainda abre baú');
    assert.equal(r.arma || r.slots, false, 'espectador com o contador da arma na tela');
    assert.deepEqual(r.vistos, ['chat', 'jump', 'pause'], 'o espectador vê botões que não servem');
    await play(() => window.__game.Inventario.abrir()); await sleep(80);
    assert.equal((await ler()).aberta, false, 'espectador ainda abre o inventário');
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});

describe('inventário no computador', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29105, online: false }); await h.play(instalarTela); });
  after(async () => { if (h) await h.close(); });
  const tecla = async code => { await h.page.keyboard.press(code); await sleep(80); };

  it('nasce fechado; TAB abre a lista e TAB a fecha', async () => {
    const aberta = () => h.play(() => window.TELA.visivel(document.getElementById('invPanel')));
    assert.equal(await aberta(), false, 'o jogo começa com o inventário aberto');
    await h.play(() => { const P = window.__MP.player; P.armorMax = 150; P.armor = 120; });
    await tecla('Tab');
    assert.equal(await aberta(), true, 'TAB não abriu');
    const lista = await h.play(() => document.getElementById('invList').innerText);
    assert.match(lista, /Kit médico[\s\S]*Granada[\s\S]*Armadura 120\/150[\s\S]*Arsenal/);
    assert.doesNotMatch(lista, /COLOSSO/, 'a bolsa diz que todo colete é do Colosso: o chefe do morro, a caixa e o comboio também deixam');
    await tecla('Tab');
    assert.equal(await aberta(), false, 'TAB não fechou');
  });

  /* a lista mostrava as oito, com cadeado nas que faltam, por cima da arma e para sempre */
  it('a lista de armas mostra só as que o jogador tem, com a da mão marcada, e some sozinha', async () => {
    const ler = () => h.play(() => ({ nomes: [...document.querySelectorAll('#slots .slot')].map(e => e.innerText.trim()), ativa: document.querySelector('#slots .slot.active')?.innerText.trim(),
      opaca: Math.max(0, ...[...document.querySelectorAll('#slots .slot')].map(e => +getComputedStyle(e).opacity)) }));
    await h.play(() => { window.__game.arsenal.forEach((w, i) => { w.locked = i > 2; }); });
    await tecla('Digit3'); await tecla('Digit2');
    const a = await ler();
    assert.deepEqual(a.nomes.map(t => t[0]), ['1', '2', '3'], a.nomes.join(' | '));
    assert.equal(a.ativa[0], '2', 'a marcada não é a da mão');
    assert.equal(a.opaca, 1, 'trocar de arma não acendeu a lista');
    await sleep(3900);
    assert.equal((await ler()).opaca, 0, 'quatro segundos depois a lista continua na tela');
  });

  /* aqui há tecla, e o aviso a ensina: a que o JOGADOR escolheu, não sempre o F */
  it('pegar carne diz a tecla de comer que está valendo', async () => {
    const pegar = () => h.play(async () => {
      const G = window.__game, P = G.player.pos;
      G.inventory.meat = 0; G.Pickups.spawn({ x: P.x, y: P.y, z: P.z }, 'meat');
      for (let i = 0; i < 40 && !G.inventory.meat; i++) window.QA.tick(1);
      const lido = ['centerMsg', 'itensGanhos'].map(id => document.getElementById(id)?.textContent || '').find(t => /carne/.test(t));
      G.inventory.meat = 0; G.MP?.updateInvHUD?.(); return lido;
    });
    assert.equal(await pegar(), '+ carne (F para comer)');
    await h.play(() => localStorage.setItem('callofai_keys', JSON.stringify({ eat: 'KeyZ' })));
    await sleep(3400);   // o aviso anterior sai da tela e o nome guardado vence
    try { assert.equal(await pegar(), '+ carne (Z para comer)'); }
    finally { await h.play(() => localStorage.removeItem('callofai_keys')); }
  });

  it('1 a 8 põem na mão as oito armas também no solo', async () => {
    await h.play(() => { for (const w of window.__game.arsenal) w.locked = false; });
    const r = [];
    for (const n of [2, 3, 4, 5, 6, 7, 8, 1]) { await tecla(`Digit${n}`); r.push([n, await h.play(() => window.__game.arsenal.indexOf(window.__game.gun) + 1)]); }
    assert.deepEqual(r.filter(([n, a]) => n !== a), [], 'tecla → arma na mão');
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
