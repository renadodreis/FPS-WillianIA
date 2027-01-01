/* ================================================================
   O FRETE DO CELEIRO (js/frete.js, quem trabalha em js/civis.js).
     - quem entrega está em pé no celeiro, e dali se vai pela pista às três paradas, uma mais longe que a outra;
     - batida e pouso forte quebram ovo, na medida; andar e raspar, não;
     - paga pelos ovos inteiros, só parado no pátio certo; tempo, morte e ovo quebrado acabam com o frete;
     - sem ninguém, longe, ao volante, voando ou online, não oferece;
     - no headset, o letreiro e a mão fazem o mesmo que a tecla;
     - no jogo: a tecla, os ovos na tela e no radar, a batida de verdade no carro e o pagamento na bolsa.
   ÂNCORA: a física do carro e o pixel do radar, não a conta do módulo.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');
const { cidadeReal, naCidade } = require('./helpers/cidade-node');

let Fr, W, lugares, casa;
before(async () => {
  W = await mundoComPisos(424242);
  Fr = await importar('frete.js');
  const feitas = (await importar('paradas.js')).paradasDe(W.pista, W.t.heightAt).lugares;
  lugares = W.pista.paradas.map((p, i) => ({ ...feitas[i], hx: p.hx, hz: p.hz }));
  casa = lugares.find(l => l.tipo === 'celeiro');
});
const monta = ({ solo = true, quem } = {}) => {
  const c = { disse: [], tela: null, pago: [], quebrou: 0, kmh: 0, ev: { batida: 0, pouso: 0 }, state: {}, solo, player: { dead: false, pos: { x: casa.x + 1, y: casa.y, z: casa.z + 1 } } };
  c.civil = { alive: true, estado: 'ROTINA', L: { x: casa.x, y: casa.y, z: casa.z }, group: { position: { x: casa.x, z: casa.z } } };
  c.F = Fr.criarFrete({ lugares, Estrada: W.pista, player: c.player, state: c.state, quem: () => (quem === undefined ? c.civil : quem), eventos: () => c.ev, kmh: () => c.kmh, solo: () => c.solo,
    creditar: (itens, pts) => { c.pago.push({ itens, pts }); return `+${pts} pts`; }, avisar: m => c.disse.push(m), banner: m => c.disse.push(`${m.titulo} ${m.sub}`), som: { quebrou: () => c.quebrou++ }, mostrar: (n, s) => { c.tela = [n, s]; } });
  c.passa = s => { for (let t = 0; t < s; t += 0.05) c.F.update(0.05); };
  c.oferta = () => c.F.servico({ x: casa.x + 1, y: casa.y, z: casa.z + 1 });
  c.pega = () => { const s = c.oferta(); assert.ok(s && !s.acao.leitura, 'não ofereceu'); s.acao.fn(); };
  c.bate = (batida, pouso = 0) => { c.state.driving = true; c.ev = { batida, pouso }; c.F.update(0.05); c.ev = { batida: 0, pouso: 0 }; c.passa(1); };
  c.vai = (tipo, dx = 0) => { const l = lugares.find(q => q.tipo === tipo); c.player.pos = { x: l.x + dx, y: l.y, z: l.z }; };
  return c;
};

describe('Quem entrega', () => {
  it('está em pé no celeiro, um só, e não é emprestado ao trânsito', async () => {
    const P = await naCidade(await cidadeReal()), a = P.lista.filter(c => c.frete);
    assert.equal(a.length, 1); assert.ok(Math.abs(a[0].x - casa.x) < casa.hx && Math.abs(a[0].z - casa.z) < casa.hz);
  });
  it('manda ao posto, à oficina e à lanchonete, com tempo para ir a 40 km/h pela pista', () => {
    const c = monta(), m = [];
    for (const tipo of ['posto', 'oficina', 'lanchonete', 'posto']) {
      assert.match(c.oferta().acao.txt, new RegExp(tipo.toUpperCase())); c.pega(); c.passa(0.1);
      m.push(c.tela[1]); c.vai(tipo); c.passa(0.1); assert.equal(c.F.carga, null, tipo); c.passa(21); c.vai('celeiro');
    }
    // a régua é a pista andada ponto a ponto, não o s do módulo
    const P = W.pista.circuito.pontos, perto = l => P.reduce((b, p, i) => (Math.hypot(p.x - l.x, p.z - l.z) < Math.hypot(P[b].x - l.x, P[b].z - l.z) ? i : b), 0);
    ['posto', 'oficina', 'lanchonete'].forEach((tipo, k) => {
      let a = perto(casa), soma = 0, total = 0; const b = perto(lugares.find(l => l.tipo === tipo));
      P.forEach((p, i) => { const q = P[(i + 1) % P.length]; total += Math.hypot(q.x - p.x, q.z - p.z); });
      for (; a !== b; a = (a + 1) % P.length) { const q = P[(a + 1) % P.length]; soma += Math.hypot(q.x - P[a].x, q.z - P[a].z); }
      const d = Math.min(soma, total - soma), ms = d / (m[k] - 20);
      assert.ok(ms > 3 && ms < 14, `${tipo}: ${d.toFixed(0)} m em ${m[k]} s`);
    });
    assert.equal(m[3], m[0]);
  });
});

describe('Os ovos', () => {
  it('quebram na batida e no pouso forte, na medida; raspar e andar, não', () => {
    const c = monta(); c.pega(); c.bate(2.4); c.bate(0, 4); assert.equal(c.F.carga.ovos, 12);
    c.bate(4); assert.equal(c.F.carga.ovos, 11); c.bate(9); assert.equal(c.F.carga.ovos, 7); c.bate(0, 7); assert.equal(c.F.carga.ovos, 5);
    assert.equal(c.quebrou, 3); assert.match(c.disse.at(-1), /Restam 5/);
    c.bate(30); assert.equal(c.F.carga, null); assert.match(c.disse.at(-1), /todos os ovos/); assert.equal(c.pago.length, 0);
  });
  it('a mesma batida, em quadros seguidos, conta uma vez; a pé a batida do carro largado não conta', () => {
    const c = monta(); c.pega(); c.state.driving = true; c.ev = { batida: 5, pouso: 0 }; for (let i = 0; i < 6; i++) c.F.update(1 / 60);
    assert.equal(c.F.carga.ovos, 10); c.state.driving = false; c.passa(2); assert.equal(c.F.carga.ovos, 10);
  });
});

describe('A entrega', () => {
  it('paga parado no pátio certo, pelos ovos inteiros, e na terceira vem o colete', () => {
    const c = monta(); c.pega(); c.state.driving = true; c.kmh = 60; c.vai('lanchonete'); c.passa(1); assert.ok(c.F.carga, 'pagou no pátio errado');
    c.vai('posto'); c.passa(1); assert.ok(c.F.carga, 'pagou passando a 60 km/h');
    c.vai('posto', 40); c.kmh = 0; c.passa(1); assert.ok(c.F.carga, 'pagou fora do pátio');
    c.vai('posto'); c.passa(0.2); assert.equal(c.F.carga, null); assert.deepEqual(c.tela, [0, 0]); assert.match(c.disse.at(-1), /NENHUM OVO QUEBRADO/);
    c.state.driving = false; c.vai('celeiro'); const e = c.oferta().acao; assert.equal(e.leitura, true, 'ofereceu na hora'); assert.match(e.txt, /^MAIS OVOS EM 0:(19|20)$/); c.passa(10); assert.match(c.oferta().acao.txt, /0:(09|10)$/); c.oferta().acao.fn(); assert.equal(c.F.carga, null, 'a leitura entregou'); c.passa(11); assert.match(c.oferta().acao.txt, /LEVAR OVOS/);
    c.pega(); c.bate(9); c.state.driving = false; c.vai('oficina'); c.passa(0.2); c.passa(21); c.vai('celeiro'); c.pega(); c.vai('lanchonete'); c.passa(0.2);
    assert.equal(c.pago.length, 3); assert.ok(c.pago[0].pts > c.pago[1].pts && c.pago[0].itens.length > c.pago[1].itens.length);
    assert.deepEqual(c.pago.map(p => p.itens.some(i => i[0] === 'colete2')), [false, false, true]);
  });
  it('voando por cima não entrega; o tempo, a morte e o JOGAR DE NOVO acabam com o frete', () => {
    const c = monta(); c.pega(); c.vai('posto'); c.state.flying = true; c.passa(1); assert.ok(c.F.carga);
    c.vai('posto', 200); c.passa(400); assert.equal(c.F.carga, null); assert.match(c.disse.at(-1), /tempo/); assert.equal(c.pago.length, 0);
    for (const fim of [d => { d.player.dead = true; }, d => { d.F.recomecar(); assert.deepEqual(d.tela, [0, 0], 'no menu o quadro não roda: os ovos ficavam na tela'); }, d => { d.solo = false; }]) { const d = monta(); d.pega(); d.passa(0.1); assert.equal(d.tela[0], 12); fim(d); d.passa(0.1); assert.equal(d.F.carga, null); assert.deepEqual(d.tela, [0, 0]); }
  });
  it('sem ninguém, longe, ao volante, voando, com frete na mão ou online, não oferece', () => {
    for (const m of [{ alive: false }, { estado: 'FOGE' }, { group: { position: { x: casa.x + 4, z: casa.z } } }]) { const c = monta(); Object.assign(c.civil, m); assert.equal(c.oferta().acao.leitura, true); }
    assert.equal(monta({ quem: null }).oferta(), null); assert.equal(monta({ solo: false }).oferta(), null);
    const c = monta(); assert.equal(c.F.servico({ x: casa.x + 4, y: casa.y, z: casa.z }), null); assert.equal(c.F.servico({ x: casa.x, y: casa.y + 3, z: casa.z }), null);
    for (const k of ['driving', 'flying']) { c.state[k] = true; assert.equal(c.oferta(), null); c.state[k] = false; }
    c.pega(); assert.equal(c.oferta(), null);
  });
});

describe('No headset', () => {
  it('o letreiro diz o que o X faz, e a mão apontada pega os ovos', async () => {
    globalThis.window = globalThis;
    const T = await import('three'), { createInteract } = await importar('interact.js'), { createXrInteract } = await importar('xr/xrinteract.js');
    const nada = new Proxy({}, { get: () => () => {} }), el = () => ({ style: { setProperty() {} }, classList: { toggle() {} }, innerHTML: '' }), DT = 1 / 72;
    const c = monta(), scene = new T.Scene(), mao = new T.Object3D(), keys = {}, justPressed = new Set(); scene.add(mao);
    const player = c.player; player.pos = new T.Vector3(casa.x + 1.2, casa.y, casa.z + 0.4);
    const longe = { group: { position: new T.Vector3(9e3, 0, 9e3) } }, Car = { nearest: () => ({ d: 9e3 }) }, Structures = { chestSpots: [], collide() {}, city: { getState: () => 'intact' }, bazookaSpot: { x: 9e3, y: 0, z: 9e3 } }, cabeca = v => v.copy(player.pos);
    const win = { KeyboardEvent: class { constructor(type, o) { this.type = type; this.code = o.code; } }, dispatchEvent(e) { if (e.type === 'keydown') { justPressed.add(e.code); keys[e.code] = true; } else keys[e.code] = false; } };
    const J = createInteract({ ...W.entrega, SFX: nada, scene, csmMat: () => null, Structures, ui: { prompt: el(), invList: el() }, centerMsg() {}, arsenal: [{}, {}, {}, { locked: false }], updateInvHUD() {}, state: c.state, keys, justPressed, player, inventory: {}, Car, Heli: longe, tryToggleCar() {}, cabecaXR: cabeca, foraXR: () => 0, getFrete: () => c.F });
    const M = createXrInteract({ THREE: T, scene, player, state: c.state, heightAt: W.t.heightAt, Structures, Car, Heli: longe, arsenal: [], win, cabecaXR: cabeca, foraXR: () => 0, verboDoBau: J.verboDoBau, escolhaDoUsar: () => J.alvoDoUsar() });
    mao.position.copy(player.pos).setY(player.pos.y + 1.2);
    mao.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(mao.position, new T.Vector3(casa.x, player.pos.y, casa.z), new T.Vector3(0, 1, 0)));
    let t = 0; const quadros = (s, grip) => { for (let i = 0; i < s / DT; i++) { M.update({ maoRaio: mao, fontes: [{ handedness: 'left', gamepad: { axes: [0, 0, 0, 0], buttons: [{}, { pressed: grip }, {}, {}, {}, {}] } }], dt: DT }); t += DT; J.update(DT, t); c.F.update(DT); justPressed.clear(); } };
    quadros(0.1, false); assert.equal(M.estado().alvo && M.estado().alvo.txt, 'LEVAR OVOS: POSTO');
    quadros(0.5, true); quadros(0.3, false); assert.equal(c.F.carga && c.F.carga.ovos, 12);
  });
});

describe('No jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29899, online: false }); });
  after(async () => { if (h) await h.close(); });
  it('USAR, os ovos na tela e no radar, a batida de verdade quebra, e parar no posto paga na bolsa', async () => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, Q = window.QA, F = G.Frete, a = G.Civis.list.find(c => c.L.frete), texto = () => { const p = document.getElementById('prompt'); return p.style.opacity === '1' ? p.textContent : ''; };
      const ov = document.getElementById('invOvos'), cv = [...document.querySelectorAll('#minimapWrap canvas')].pop();
      const casca = () => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 255 && d[i + 1] === 243 && d[i + 2] === 214) n++; return n; };
      Q.reset(a.L.x - 7, a.L.z + 9); Q.tick(20); const fora = texto(), antes = casca(), some = ov.hidden;
      G.player.pos.set(a.L.x + 1.3, MP.groundAt(a.L.x + 1.3, a.L.z, a.L.y + 1), a.L.z); G.player.vel.set(0, 0, 0); G.camera.lookAt(a.L.x, a.L.y + 1.2, a.L.z); Q.tick(3); const convite = texto();
      G.keys.KeyE = true; MP.justPressed.add('KeyE'); Q.tick(1); G.keys.KeyE = false; const depois = texto(); Q.tick(20);
      const tela = !ov.hidden && ov.textContent, radar = casca();
      const v = G.Car.vehicles.find(q => Math.hypot(q.group.position.x - a.L.x, q.group.position.z - a.L.z) < 20), c = v.group.position;
      G.player.pos.set(c.x, MP.groundAt(c.x, c.z + 2.6, c.y + 1), c.z + 2.6); Q.tick(2); G.tryToggleCar(); Q.tick(90);
      return { fora, antes, some, convite, depois, tela, radar, dirige: G.state.driving && G.Car.atual === v, inteiros: F.carga.ovos };
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.fora, ''); assert.equal(r.antes, 0); assert.equal(r.some, true); assert.match(r.convite, /LEVAR OVOS: POSTO/); assert.equal(r.depois, '', 'usou e o convite ficou');
    assert.match(r.tela, /12 · \d:\d\d/); assert.ok(r.radar > 20, `${r.radar} pixels`); assert.equal(r.dirige, true); assert.equal(r.inteiros, 12, 'entrar no carro quebrou ovo');
    const f = await h.play(p => {
      const { G, MP } = window.QA, Q = window.QA, F = G.Frete, b = G.Car.atual.chassisBody, a = G.Civis.list.find(c => c.L.frete), fx = Math.sin(a.L.giro), fz = Math.cos(a.L.giro);
      const poe = (x, z, dx, dz, v) => { b.wakeUp(); b.position.set(x, MP.groundAt(x, z, p.y + 2) + 1.1, z); b.quaternion.setFromEuler(0, Math.atan2(-dz, dx), 0); b.velocity.set(dx * v, 0, dz * v); b.angularVelocity.set(0, 0, 0); };
      // de encontro à parede do celeiro, ao lado do portão, a 10 m/s
      poe(a.L.x - fz * 4.7 - fx * 5, a.L.z + fx * 4.7 - fz * 5, fx, fz, 10); let forte = 0; for (let i = 0; i < 90; i++) { Q.tick(1); forte = Math.max(forte, G.Car.atual.eventos.batida); }
      const ovos = F.carga && F.carga.ovos, tela = document.getElementById('invOvos').textContent, ponto = () => +document.getElementById('scoreVal').textContent, pts = ponto(), bala = G.arsenal.reduce((n, w) => n + (w.reserve || 0), 0);
      // no pátio do posto: passando não paga; parado, sim
      poe(p.x - 14, p.z + 13, 1, 0, 9); Q.tick(20); const passando = !!F.carga; b.velocity.set(0, 0, 0); Q.tick(30);
      return { forte, ovos, tela, passando, fim: F.carga, feitas: F.feitas, some: document.getElementById('invOvos').hidden, pts: ponto() - pts, bala: G.arsenal.reduce((n, w) => n + (w.reserve || 0), 0) - bala, lugar: [b.position.x - p.x, b.position.z - p.z], aviso: document.getElementById('banner').innerHTML + JSON.stringify(G.Tela.estado()) };
    }, { ...lugares.find(l => l.tipo === 'posto') });
    console.log('      ' + JSON.stringify(f));
    assert.ok(f.forte > 4, `bateu a ${f.forte} m/s`); assert.ok(f.ovos > 0 && f.ovos < 12, `${f.ovos} ovos`); assert.match(f.tela, new RegExp(`${f.ovos} · `));
    assert.equal(f.passando, true, 'pagou passando'); assert.equal(f.fim, null); assert.equal(f.feitas, 1); assert.equal(f.some, true); assert.ok(f.pts >= f.ovos * 50, `${f.pts} pontos`); assert.ok(f.bala > 0); assert.match(f.aviso, /FRETE ENTREGUE/);
    assert.deepEqual(h.pageErrors || [], []);
  });
  /* medido antes: VOLTAR AO MENU com ovos e lanche deixava "🥚 12 · 0:43" e o lanche na tela do menu (e da sala), com o
     frete já zerado: o `recomecar` esperava o quadro seguinte para apagar, e no menu o quadro não roda */
  it('voltar ao menu com ovos e lanche apaga os dois relógios na hora', async () => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, Q = window.QA, $ = id => document.getElementById(id), ov = $('invOvos'), la = $('invLanche');
      const em = (x, z, y, o) => { G.player.pos.set(x, MP.groundAt(x, z, y + 1), z); G.player.vel.set(0, 0, 0); Q.tick(2); G.camera.position.set(x, G.player.pos.y + 1.62, z); G.camera.lookAt(o.x, o.y + 1.2, o.z); Q.tick(2); };
      const usar = () => { G.keys.KeyE = true; MP.justPressed.add('KeyE'); Q.tick(1); G.keys.KeyE = false; Q.tick(1); };
      if (G.state.driving) G.tryToggleCar(); Q.tick(30); G.Frete.recomecar(); G.Lanchonete.recomecar();   // o caso de cima entregou: o celeiro espera 20 s
      const a = G.Civis.list.find(c => c.L.frete); em(a.L.x + 1.3, a.L.z, a.L.y, a.L); usar(); Q.tick(45);   // usou: o aperto se cala por 0,6 s
      const b = G.Civis.list.find(c => c.L.atende === 'lanche'), f = { x: Math.sin(b.L.giro), z: Math.cos(b.L.giro) }; em(b.L.x + f.x * 2.45, b.L.z + f.z * 2.45, b.L.y, b.L); usar(); Q.tick(120);
      const antes = [!ov.hidden, !la.hidden, !!G.Frete.carga, G.Lanchonete.alimentado()];
      G.voltarAoMenu(); Q.tick(10);
      const menu = [!ov.hidden, !la.hidden, G.state.started];
      G.startGame(); G.setPaused(false); Q.tick(2);
      return { antes, menu };
    });
    console.log('      ' + JSON.stringify(r));
    assert.deepEqual(r.antes, [true, true, true, true], 'cenário: sem ovos ou sem lanche'); assert.deepEqual(r.menu, [false, false, false], 'relógio de antes na tela do menu');
    assert.deepEqual(h.pageErrors || [], []);
  });
});
