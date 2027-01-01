/* ================================================================
   A IMAGEM NÃO CONGELA NA PRIMEIRA VEZ. Entrar em VR trocava a chave de todos os
   programas de uma vez (68 a 126 num punhado de quadros, até 1,3 s parado na cara
   de quem está de headset; 189 programas e 23 texturas medidos em 001e26c, depois
   de 20 s de menu), e sentar no carro mandava textura e geometria novas à placa.
   Tudo isso tem de sair antes, no menu do monitor, em fatias.

   A régua é o que NASCE na placa (programa linkado, textura reservada), contado na
   API do WebGL antes de qualquer script do jogo: não depende da máquina nem do
   código testado. O pior quadro sai só no log.

   Depois da entrada, a partida do solo passa por tudo o que a missão do Morro do
   Vagalume trouxe e que aparece no headset: o morro com a tropa e o chefe (e a
   barra dele), becos, lajes e móveis, o fuzil de ouro, civis e a patrulha, avisos,
   os veículos (com a linha da vida), tiro, estojos, granada e a queda da cidade.
   No BR, da sala ao chão; e o boneco da sala para de ser desenhado no headset.
   E quem entra em VR assim que a página abre, como no Quest: quem aquece é o menu do headset.
   Portas 28492, 28494 e 28571.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { runtimeEmulado, bootEmVR } = require('./helpers/iwer.js');
const { io } = require('socket.io-client');

/* entra antes de qualquer script: conta na API da placa, não no three */
const CONTADOR = `(() => {
  const P = WebGL2RenderingContext.prototype, src = new WeakMap(), partes = new WeakMap();
  const N = window.__nasce = { prog: [], tex: [], pior: 0 };
  const em = (n, f) => { const o = P[n]; P[n] = function (...a) { f.call(this, a); return o.apply(this, a); }; };
  em('shaderSource', a => src.set(a[0], a[1]));
  em('attachShader', a => partes.set(a[0], [...(partes.get(a[0]) || []), a[1]]));
  em('linkProgram', a => { const s = (partes.get(a[0]) || []).map(x => src.get(x) || '').join('\\n'), d = k => (s.match(new RegExp('#define ' + k + ' (.*)')) || [])[1] || '?';
    N.prog.push(d('SHADER_TYPE') + '/' + d('SHADER_NAME') + ' ' + [...new Set(s.match(/#define (USE_\\w+|DOUBLE_SIDED|FLIP_SIDED|OPAQUE)/g) || [])].map(k => k.slice(8)).join('+')); });
  em('texStorage2D', a => N.tex.push(a[3] + 'x' + a[4]));
  em('texStorage3D', a => N.tex.push(a[3] + 'x' + a[4] + 'x' + a[5]));
  /* o boneco da sala tem contexto próprio: quantos desenhos saem nele */
  N.previa = 0; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) em(n, function () { if (this.canvas && this.canvas.id === 'brPreview') N.previa++; });
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(t => { const a = performance.now(); try { cb(t); } finally { N.pior = Math.max(N.pior, performance.now() - a); } });
  window.__desde = () => { const r = { prog: N.prog.splice(0), tex: N.tex.splice(0), pior: Math.round(N.pior) }; N.pior = 0; return r; };
})();`;

const TODOS = ['vr0', 'vr4', 'vr2', 'pos0', 'pos4', 'pos2'];
/* No menu do monitor até o aquecimento assentar, e daí o botão ENTRAR EM VR. */
async function menuEEntrar(h) {
  const pronto = await h.play(async ids => {
    delete window.__MP.composer.render;   // com pixels: é o desenho que pede programa
    /* como em produção: o jogo só liga esta bandeira quando a partida do BR começa, e o
       harness a liga no boot */
    window.__BR_active = false;
    const G = window.__game, W = G.prewarm, t0 = performance.now();
    await G.Car.ready;
    const ok = () => G.VistaVeiculo.preparado && W.pronto(ids) && G.LoteCena.lotes.length > 0 && !G.Structures.favela.desenho.falta;
    let desde = 0;
    while (performance.now() - t0 < 90000) {
      await new Promise(r => setTimeout(r, 200));
      if (!ok()) desde = 0; else if (!desde) desde = performance.now(); else if (performance.now() - desde > 6000) break;
    }
    window.__desde();
    return { s: Math.round((performance.now() - t0) / 1000), assentou: !!desde, stats: W.stats, lotes: G.LoteCena.lotes.length };
  }, TODOS);
  console.log(`      menu: ${JSON.stringify(pronto)}`);
  await h.page.waitForFunction("!!document.getElementById('btnVR')", { timeout: 60000 });
  await h.page.click('#btnVR');
  await h.page.waitForFunction('window.__game.XR.presenting === true', { timeout: 60000, polling: 50 });
  return { ...await h.play(async () => { await window.__A.espera(3000); return window.__desde(); }), assentou: pronto.assentou };
}
const contar = o => { for (const k in o) if (o[k].prog) console.log(`      ${k}: ${o[k].prog.length} programas ${o[k].prog.join(', ')} · ${o[k].tex.length} texturas ${o[k].tex.join(' ')} · pior ${o[k].pior} ms`); };
const nasceu = (o, prefixos, que) => Object.entries(o).filter(([k]) => prefixos.some(p => k.startsWith(p))).flatMap(([k, v]) => (v[que] || []).map(x => `${k}: ${x}`));

describe('entrar em VR e jogar o solo sem compilar nada', { skip: !CHROME && 'Chrome não encontrado', timeout: 330000 }, () => {
  let h, o, nota;
  before(async () => {
    h = await bootGame({ port: 28492, autoStart: false, online: false, initScripts: [CONTADOR, runtimeEmulado()] });
    const entrar = await menuEEntrar(h);
    ({ r: o, nota } = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, P = MP.player, A = window.__A, r = {}, nota = {};
      const zz = A.espera, marca = async (nome, ms) => { if (ms) await zz(ms); r[nome] = window.__desde(); };
      const leva = (x, z, y = null) => { P.pos.set(x, MP.groundAt(x, z, y === null ? 999 : y + 0.3) + 0.02, z); P.vel.set(0, 0, 0); };
      const atira = v => A.botao('right', 'trigger', v);
      const vivo = setInterval(() => { P.invulnUntil = 1e12; if (!P.dead) P.health = P.maxHealth; }, 100);
      G.forceStart(); G.Env.tod = 0.42; G.Env.weather = 'limpo';
      await marca('começar a partida', 4000);
      G.avisoVR('AVISO DE TESTE', 2000); await marca('aviso no headset', 1500);

      /* o morro: pórtico, tiroteio na escadaria (tiro e estojos dos dois lados), a tropa cai */
      const F = G.Structures.favela.montada, C = F.chefe, e = G.Chefe.e;
      for (const w of G.arsenal) w.locked = false;
      leva(449, 22.5); await marca('morro: pórtico', 2500);
      leva(471.4, 22.5); atira(1); await marca('morro: tiroteio na escadaria, estojos', 4000); atira(0);
      const mata = s => { const p = s.group.position.clone(); p.y += 1.3; for (let i = 0; i < 80 && s.alive; i++) s.damage(80, p, new T.Vector3(0.6, 0, 0.8), false); };
      for (const s of G.Morro.tropa.filter(q => q.alive).sort((a, b) => a.group.position.distanceTo(P.pos) - b.group.position.distanceTo(P.pos)).slice(0, 6)) mata(s);
      await marca('morro: a tropa cai', 2500);
      for (const n of F.caminhos.nos.filter((_, i) => i % 60 === 0)) { leva(n.x, n.z, n.y); await zz(300); }
      await marca('morro: becos, lajes, casas e móveis');
      /* o chefe acorda e a barra dele aparece no headset; as fases, a morte, o prêmio e o fuzil de ouro */
      leva(C.x, C.z - 5.5, C.y); await zz(1500); nota.chefeAcordou = G.Chefe.fase > 0;
      nota.barraNoHeadset = !!G.BarraChefe.chefe;
      const bate = n => { const p = e.group.position.clone(); p.y += 1.3; for (let i = 0; i < n && e.alive; i++) e.damage(25, p, new T.Vector3(0, 0, 1), false); };
      atira(1); bate(13); await zz(2000); bate(20); await zz(3000); bate(20); await zz(3000); atira(0);
      for (let k = 0; k < 6 && e.alive; k++) { bate(40); await zz(600); }
      nota.chefeCaiu = !e.alive; await marca('morro: chefe, fases e a barra dele', 2500);
      for (const q of G.Pickups.actives().filter(i => i.premio)) { const p = q.root.position; leva(p.x, p.z, p.y); await zz(400); }
      const t = G.Chefe.trofeu && G.Chefe.trofeu.noChao; if (t) { leva(t.x, t.z, C.y); await zz(1500); }
      nota.ouro = G.arsenal[0].name; G.switchWeapon(0); atira(1); await marca('morro: prêmio e fuzil de ouro atirando', 2000); atira(0);

      /* civis e a patrulha que vem atrás de quem mata um deles */
      const naCidade = c => Math.hypot(c.group.position.x, c.group.position.z - 40);   // a patrulha nasce na rua
      const civil = G.Civis.list.filter(c => c.alive && !c.sumiu).sort((a, b) => naCidade(a) - naCidade(b))[0];
      const cp = civil.group.position; leva(cp.x + 4, cp.z + 3, cp.y); await zz(1200);
      civil.damage(999, cp.clone().setY(cp.y + 1.2), new T.Vector3(1, 0, 0), false, 'tiro');
      for (let i = 0; i < 24 && !G.Patrulha.vivos; i++) await zz(500);   // chega de 6 a 8 s depois do crime
      nota.patrulha = G.Patrulha.vivos; await marca('civis e patrulha', 2500);

      /* todas as armas atirando, e a granada */
      for (let i = 0; i < G.arsenal.length; i++) { G.switchWeapon(i); atira(1); await zz(700); atira(0); await zz(150); }
      G.switchWeapon(0); await marca('todas as armas, estojos');
      G.inventory.nades = 5; MP.justPressed.add('KeyG'); await marca('granada', 3300);

      /* chegar perto, sentar (linha da vida no headset: o veículo apanha) e sair */
      const casa = { p: G.Heli.group.position.clone(), q: G.Heli.group.quaternion.clone() };
      nota.dentro = [];
      for (const n of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR', 'HELI']) {
        const heli = n === 'HELI', V = heli ? null : G.Car.vehicles.find(v => v.cfg.name === n), g = heli ? G.Heli.group : V.group;
        if (heli) { g.position.copy(casa.p); g.quaternion.copy(casa.q); G.Heli.vel.set(0, 0, 0); }
        const p = g.position; P.pos.set(p.x + 2.6, G.groundAt(p.x + 2.6, p.z, 999), p.z); P.vel.set(0, 0, 0);
        await marca(`chegar perto: ${n}`, 1200);
        G.tryToggleCar(); await zz(600);
        nota.dentro.push(heli ? G.state.flying : G.state.driving);
        const meu = G.Veiculos.meu(); if (meu) try { G.Veiculos.acertarBala(meu, 15, 'FUZIL', new T.Vector3(p.x, p.y + 0.5, p.z)); } catch (x) { nota.bala = String(x); }
        await zz(900); nota.vida = nota.vida || !!(meu && meu.vida < meu.vidaMax);
        await marca(`sentar: ${n}`);
        G.tryToggleCar(); await marca(`sair: ${n}`, 700);
      }

      /* a cidade cai, e o jogador anda na ruína */
      leva(-300, 60); await zz(400);
      window.__CityDestruction.sync({ eventId: 'aquece', seed: 7, state: 'intact', cinematicStartedAt: Date.now() - 5000, impactAt: Date.now() + 3500 });
      await marca('cidade cai', 12000);
      leva(-340, 118); await marca('anda na ruína', 3000);
      clearInterval(vivo);
      return { r, nota };
    }));
    o = { 'entrar em VR': entrar, ...o };
    contar(o); console.log(`      notas: ${JSON.stringify(nota)}`);
  });
  after(async () => { if (h) await h.close(); });

  const nada = (prefixos, que) => assert.deepEqual(nasceu(o, prefixos, que), []);
  it('cenário: o menu assentou, o chefe caiu, a barra dele veio, o fuzil é de ouro, a patrulha veio, sentou em todos e o veículo apanhou', () => {
    assert.ok(o['entrar em VR'].assentou, 'o aquecimento do menu não assentou em 90 s');
    assert.deepEqual([nota.chefeAcordou, nota.barraNoHeadset, nota.chefeCaiu, nota.vida], [true, true, true, true], JSON.stringify(nota));
    assert.match(nota.ouro, /OURO/i); assert.ok(nota.patrulha > 0, `patrulha ${nota.patrulha}`);
    assert.deepEqual(nota.dentro, [true, true, true, true]);
  });
  it('entrar em VR não compila programa nem reserva textura', () => { nada(['entrar em VR'], 'prog'); nada(['entrar em VR'], 'tex'); });
  it('do JOGAR à ruína da cidade, nenhum programa', () => nada(['começar', 'aviso', 'morro', 'civis', 'todas', 'granada', 'chegar', 'sentar', 'sair', 'cidade', 'anda'], 'prog'));
  it('sentar pela primeira vez não reserva textura', () => nada(['sentar'], 'tex'));
  it('sem erro de página', () => assert.deepEqual(h.pageErrors, []));
});

/* A partida do BR muda a conta de luzes duas vezes (a nave chega com 4, e sai) e
   traz peças que o menu não tinha: nave, baús, gás. */
describe('a partida do BR em VR, da sala ao chão, sem compilar nada', { skip: !CHROME && 'Chrome não encontrado', timeout: 280000 }, () => {
  let h, dono, o, previaNaTela, previaNoVr;
  before(async () => {
    h = await bootGame({ port: 28494, autoStart: false, initScripts: [CONTADOR, runtimeEmulado()],
      extraEnv: { HOST_CODE: 'QA123', COUNTDOWN_S: '3', FLY_TIME: '8', NEXT_IN_S: '300', CITY_DESTRUCTION_DELAY_MS: '600000' } });
    await h.page.waitForFunction("window.__BR_debug && window.__BR_debug.S.phase === 'LOBBY' && window.__MP.socket.connected && window.__MP_lobby", { timeout: 90000 });
    /* a sala aberta, como o jogador a abre: é ali que a nave é montada (fora da cena) */
    await h.play(() => window.__MP_lobby.show());
    const previa = () => h.play(async () => { window.__nasce.previa = 0; await new Promise(r => setTimeout(r, 1500)); return window.__nasce.previa; });
    previaNaTela = await previa();
    o = { 'entrar em VR': await menuEEntrar(h) };
    previaNoVr = await previa();
    dono = io(`http://localhost:${h.port}`, { transports: ['websocket'] });
    await new Promise(r => dono.once('init', r));
    dono.emit('hello', { nick: 'Dono' });
    await new Promise(r => setTimeout(r, 300));
    await new Promise((ok, no) => dono.timeout(4000).emit('claimHost', { code: 'QA123' }, (e, d) => (e || !d || !d.ok ? no(new Error('claimHost')) : ok())));
    dono.emit('requestStart');
    /* cada fase leva o que nasceu desde a anterior, e PLAY ganha 4 s de chão */
    for (let antes = 'pedido', fim = Date.now() + 90000, chao = 0; Date.now() < fim && !(chao && Date.now() > chao);) {
      dono.emit('state', { pos: [60, 300, 60], rotY: 0, ship: true });
      const v = await h.play(() => ({ fase: window.__BR_debug.S.phase, ...window.__desde() })), k = `fase ${v.fase}`;
      const q = o[k] || (o[k] = { prog: [], tex: [], pior: 0 });
      q.prog.push(...v.prog); q.tex.push(...v.tex); q.pior = Math.max(q.pior, v.pior);
      if (v.fase !== antes) { antes = v.fase; if (v.fase === 'PLAY') chao = Date.now() + 4000; }
      await new Promise(r => setTimeout(r, 250));
    }
    contar(o);
  });
  after(async () => { if (dono) dono.close(); if (h) await h.close(); });
  it('passou pela nave, pela queda e pelo chão', () => { for (const f of ['SHIP', 'FALL', 'PLAY']) assert.ok(o[`fase ${f}`], `${f} não veio: ${Object.keys(o)}`); });
  it('entrar em VR com a sala aberta não compila programa', () => assert.deepEqual(nasceu(o, ['entrar'], 'prog'), []));
  /* ninguém vê a tela do monitor de headset na cara: era um segundo contexto de vídeo desenhando */
  it('o boneco da sala é desenhado no monitor e para no headset', () => {
    assert.ok(previaNaTela > 0, `cenário: o boneco não foi desenhado com a sala aberta no monitor (${previaNaTela})`);
    assert.equal(previaNoVr, 0, `${previaNoVr} desenhos do boneco da sala em 1,5 s de headset`);
  });
  it('da contagem ao chão não compila programa', () => assert.deepEqual(nasceu(o, ['fase'], 'prog'), []));
  it('sem erro de página', () => assert.deepEqual(h.pageErrors, []));
});

/* No Quest quase ninguém espera no monitor. O lote dos mísseis nascia dentro da sessão, sem passar
   pelo aquecimento, e a queda da cidade parava a imagem para ligar 2 programas. No aparelho a resposta
   "há headset?" também demora: aqui ela chega depois de o jogo ter montado tudo. */
const RESPONDE_TARDE = `(() => { const x = navigator.xr, ve = x.isSessionSupported.bind(x);
  x.isSessionSupported = async m => { while (!(window.__game && window.__CityDestruction)) await new Promise(r => setTimeout(r, 50));
    await new Promise(r => setTimeout(r, 1500)); window.__respondeu = (window.__respondeu || 0) + 1; return ve(m); }; })();`;
describe('VR logo ao abrir a página: a cidade cai sem compilar nada', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h, r;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 28571, emJogo: false, online: false, initScripts: [CONTADOR, RESPONDE_TARDE] });
    r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, P = MP.player, dev = window.__xrEmulado, zz = window.__A.espera, s = {}; window.__BR_active = false;
      const t0 = performance.now(); let desde = 0, giro = 0;
      while (performance.now() - t0 < 90000) { await zz(200); if (!G.prewarm.pronto(['vr0', 'vr4', 'vr2'])) desde = 0; else if (!desde) desde = performance.now(); else if (performance.now() - desde > 3000) break; }
      s.menu = desde ? Math.round((desde - t0) / 1000) : null; window.__desde();
      const vivo = setInterval(() => { P.invulnUntil = 1e12; if (!P.dead) P.health = P.maxHealth; giro += 0.12; const q = new T.Quaternion().setFromEuler(new T.Euler(0.15, giro, 0, 'YXZ')); dev.quaternion.set(q.x, q.y, q.z, q.w); }, 60);
      G.forceStart(); G.Env.tod = 0.42; G.Env.weather = 'limpo'; await zz(6000); s.jogo = window.__desde();
      P.pos.set(-300, MP.groundAt(-300, 60, 999) + 0.02, 60); P.vel.set(0, 0, 0); await zz(400);
      window.__CityDestruction.sync({ eventId: 'quest', seed: 7, state: 'intact', cinematicStartedAt: Date.now(), impactAt: Date.now() + 8500 });
      // o lote recolhe a cada 10 s: a cena inteira (12 s) sempre apanha uma coleta; começada aos 5 s, 3 em 10 vezes não
      const doAtaque = p => { for (let k = p.o; k; k = k.parent) if (k.name === 'cityMissiles') return true; return false; };
      for (const t1 = performance.now(); performance.now() - t1 < 17000;) { await zz(100); s.noLote = s.noLote || G.LoteCena.lotes.some(l => l.partes.some(doAtaque)); }
      s.cai = window.__desde(); clearInterval(vivo); s.vr = G.XR.presenting; s.caiu = G.Structures.city.getState(); s.respondeu = window.__respondeu; return s;
    });
    contar({ 'JOGAR': r.jogo, 'a cidade cai': r.cai }); console.log(`      menu do headset pronto em ${r.menu} s`);
  });
  after(async () => { if (h) await h.close(); });
  it('do JOGAR à ruína, nenhum programa', () => {
    assert.ok(r.menu !== null && r.vr && r.noLote && r.caiu === 'destroyed' && r.respondeu, `cenário: ${JSON.stringify({ ...r, jogo: 0, cai: 0 })}`);
    assert.deepEqual(nasceu({ 'JOGAR': r.jogo, 'a cidade cai': r.cai }, ['JOGAR', 'a cidade'], 'prog'), []);
  });
  it('sem erro de página', () => assert.deepEqual(h.pageErrors, []));
});
