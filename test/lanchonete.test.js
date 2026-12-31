/* ================================================================
   A LANCHONETE QUE SERVE (js/lanchonete.js, o balcão de js/paradas.js e o atendente de js/civis.js).
     - o atendente está atrás do balcão desenhado, e do lado do freguês se alcança o pedido;
     - pediu: a vida enche e a recuperação fica mais cedo e mais depressa, por três minutos;
     - sem atendente, longe, no carro ou online, não serve; servido, não convida de novo;
     - no headset, o letreiro e a mão fazem o mesmo que a tecla;
     - no jogo, com a tecla e o relógio dele: o aviso, a vida, a bolsa na tela e o JOGAR DE NOVO.
   ÂNCORA: o balcão é a caixa desenhada (paredes da semente), não o retângulo do módulo.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');
const { cidadeReal, naCidade } = require('./helpers/cidade-node');
const { tampoEhOBalcao, atendeAtras } = require('./helpers/balcao.js');

let La, lugar, W;
before(async () => {
  W = await mundoComPisos(424242);
  La = await importar('lanchonete.js');
  lugar = (await importar('paradas.js')).paradasDe(W.pista, W.t.heightAt).lugares.find(l => l.tipo === 'lanchonete');
});
const passa = (c, s) => { for (let t = 0; t < s; t += 1 / 60) c.L.update(1 / 60); };
const monta = ({ solo = true, atendente } = {}) => {
  const b = lugar.balcao, c = { disse: [], tela: [], comeu: 0, player: { healPool: 0, dead: false, pos: { x: (b.x0 + b.x1) / 2, y: lugar.y + 0.08, z: (b.z0 + b.z1) / 2 } }, state: {} };
  c.civil = { alive: true, estado: 'ROTINA', L: { x: 0, z: 0 }, group: { position: { x: 0, z: 0 } } };
  c.L = La.criarLanchonete({ lugar, player: c.player, state: c.state, solo: () => solo, atendente: () => (atendente === undefined ? c.civil : atendente), avisar: m => c.disse.push(m), som: () => c.comeu++, mostrar: s => c.tela.push(s) });
  c.pede = () => { const s = c.L.servico(c.player.pos); assert.ok(s && !s.acao.leitura, 'não ofereceu'); s.acao.fn(); };
  return c;
};

describe('O balcão', () => {
  it('é a caixa desenhada, e o retângulo não passa dela', () => tampoEhOBalcao(W.S.walls, lugar, 1.16));
  it('o atendente está em pé atrás dele, a um passo, virado para o salão', async () => {
    const P = await naCidade(await cidadeReal());
    const a = P.lista.filter(c => c.atende === 'lanche');
    assert.equal(a.length, 1);
    atendeAtras(La.ateOBalcao, lugar, a[0]);
  });
});

describe('O lanche', () => {
  it('fica pronto em um segundo e meio, enche a vida e dura três minutos', () => {
    const c = monta(); assert.equal(c.L.regenera().TAXA, 14); assert.equal(c.L.regenera().ATRASO_S, 5);
    c.pede(); passa(c, 1.3); assert.equal(c.player.healPool, 0, 'cedo');
    passa(c, 0.4); assert.equal(c.player.healPool, 100); assert.equal(c.comeu, 1);
    assert.ok(c.L.regenera().TAXA > 14 && c.L.regenera().ATRASO_S < 5);
    assert.equal(c.L.servico(c.player.pos).acao.leitura, true, 'convidou quem acabou de comer');
    passa(c, 121); assert.ok(c.L.servico(c.player.pos), 'a cozinha não abriu de novo');
    passa(c, 62); assert.equal(c.L.regenera().TAXA, 14, 'passou de três minutos'); assert.equal(c.tela.at(-1), 0);
  });
  it('servido, o balcão diz quando a cozinha volta, em vez de se calar', () => {
    /* medido antes: depois do lanche o balcão ficava 120 s sem nada na tela, e o aperto não fazia nada */
    const c = monta(), txt = () => c.L.servico(c.player.pos).acao;
    c.pede(); passa(c, 0.5); assert.equal(txt().leitura, true); assert.match(txt().txt, /SAINDO/);
    passa(c, 1.2); assert.equal(txt().leitura, true); assert.equal(txt().txt, 'LANCHE DE NOVO EM 1:59');
    passa(c, 60); assert.equal(txt().txt, 'LANCHE DE NOVO EM 0:59'); assert.ok(txt().txt.length <= 26, 'cabe no letreiro do headset');
    c.civil.alive = false; assert.match(txt().txt, /NINGUÉM/, 'quem morreu não volta em minuto nenhum'); c.civil.alive = true;
    passa(c, 60); assert.equal(txt().txt, 'PEDIR UM LANCHE');
  });
  it('quem vai embora antes de ficar pronto não come, e pode pedir de novo', () => {
    const c = monta(); c.pede(); c.player.pos.x += 30; passa(c, 3); assert.equal(c.player.healPool, 0); assert.equal(c.comeu, 0);
    c.player.pos.x -= 30; c.pede(); passa(c, 2); assert.equal(c.comeu, 1);
  });
  /* medido antes (jogo, semente 424242): pediu, o atendente morreu ou fugiu do tiro, e 1,5 s depois o lanche saía
     igual, com a vida cheia e o balcão já dizendo "NINGUÉM NO BALCÃO" */
  it('o atendente que morre ou foge com o pedido aberto não serve, e a cozinha não cobra a espera', () => {
    for (const m of [{ alive: false }, { estado: 'FOGE' }, { group: { position: { x: 3, z: 0 } } }]) {
      const c = monta(); c.pede(); passa(c, 0.5); Object.assign(c.civil, m); passa(c, 2);
      assert.equal(c.player.healPool, 0, `serviu sem atendente: ${JSON.stringify(m)}`); assert.equal(c.comeu, 0); assert.ok(!c.L.alimentado());
      assert.match(c.disse.at(-1), /sem lanche/i, 'não disse por quê'); assert.ok(c.disse.at(-1).length <= 26, 'não cabe no letreiro do headset');
      Object.assign(c.civil, { alive: true, estado: 'ROTINA', group: { position: { x: 0, z: 0 } } }); c.pede(); passa(c, 2); assert.equal(c.comeu, 1, 'voltou e não serviu');
    }
  });
  it('atrás do balcão, onde fica o baú, não se pede: o segundo toque no baú pedia um lanche', () => {
    const c = monta(), b = lugar.balcao, raso = Math.abs(b.x1 - b.x0) < Math.abs(b.z1 - b.z0) ? 'x' : 'z', q = lugar.bau, meio = (b[raso + '0'] + b[raso + '1']) / 2;
    c.civil.L = { ...c.player.pos, [raso]: meio + Math.sign(q[raso] - meio) }; c.civil.group.position = c.civil.L;
    for (const lado of [1, -1]) assert.equal(!!c.L.servico({ ...c.player.pos, [raso]: meio + lado * Math.sign(q[raso] - meio) * 0.9 }), lado < 0, lado > 0 ? 'atendeu do lado do baú' : 'não atendeu o freguês');
  });
  it('sem atendente, longe, noutro andar, ao volante ou online, não serve', () => {
    for (const m of [{ alive: false }, { estado: 'FOGE' }, { group: { position: { x: 3, z: 0 } } }]) {
      const c = monta(); Object.assign(c.civil, m); assert.equal(c.L.servico(c.player.pos).acao.leitura, true, JSON.stringify(m));
    }
    assert.equal(monta({ atendente: null }).L.servico(monta().player.pos).acao.leitura, true);
    assert.equal(monta({ solo: false }).L.servico(monta().player.pos), null);
    const c = monta(); for (const p of [{ x: 12 }, { z: 12 }, { y: 3.2 }]) assert.equal(c.L.servico({ x: c.player.pos.x + (p.x || 0), y: c.player.pos.y + (p.y || 0), z: c.player.pos.z + (p.z || 0) }), null);
    c.state.driving = true; assert.equal(c.L.servico(c.player.pos), null);
  });
  it('morrer acaba com o efeito, e o JOGAR DE NOVO também', () => {
    for (const fim of [c => { c.player.dead = true; passa(c, 0.1); }, c => { c.L.recomecar(); assert.equal(c.tela.at(-1), 0, 'no menu o quadro não roda: o relógio ficava na tela'); passa(c, 0.1); }]) { const c = monta(); c.pede(); passa(c, 2); assert.ok(c.L.alimentado()); fim(c); assert.ok(!c.L.alimentado()); }
  });
});

describe('No headset', () => {
  it('o letreiro diz o que o X faz no balcão, e a mão apontada pede o lanche', async () => {
    globalThis.window = globalThis;
    const T = await import('three'), { createInteract } = await importar('interact.js'), { createXrInteract } = await importar('xr/xrinteract.js');
    const nada = new Proxy({}, { get: () => () => {} }), el = () => ({ style: { setProperty() {} }, classList: { toggle() {} }, innerHTML: '' }), DT = 1 / 72;
    for (const presente of [true, false]) {
      const c = monta({ atendente: presente ? undefined : null }), b = lugar.balcao, scene = new T.Scene(), mao = new T.Object3D(), keys = {}, justPressed = new Set(); scene.add(mao);
      const player = c.player; player.pos = new T.Vector3((b.x0 + b.x1) / 2, lugar.y + 0.08, (b.z0 + b.z1) / 2);
      const raso = Math.abs(b.x1 - b.x0) < Math.abs(b.z1 - b.z0) ? 'x' : 'z'; player.pos[raso] = b[raso + '1'] + 0.9; c.civil.L = { ...player.pos, [raso]: b[raso + '0'] - 0.7 }; c.civil.group.position = c.civil.L;
      const longe = { group: { position: new T.Vector3(9e3, 0, 9e3) } }, Car = { nearest: () => ({ d: 9e3 }) }, Structures = { chestSpots: [], collide() {}, city: { getState: () => 'intact' }, bazookaSpot: { x: 9e3, y: 0, z: 9e3 } }, cabeca = v => v.copy(player.pos);
      const win = { KeyboardEvent: class { constructor(type, o) { this.type = type; this.code = o.code; } }, dispatchEvent(e) { if (e.type === 'keydown') { justPressed.add(e.code); keys[e.code] = true; } else keys[e.code] = false; } };
      const J = createInteract({ ...W.entrega, SFX: nada, scene, csmMat: () => null, Structures, ui: { prompt: el(), invList: el() }, centerMsg() {}, arsenal: [{}, {}, {}, { locked: false }], updateInvHUD() {}, state: c.state, keys, justPressed, player, inventory: {}, Car, Heli: longe, tryToggleCar() {}, cabecaXR: cabeca, foraXR: () => 0, getLanchonete: () => c.L });
      const M = createXrInteract({ THREE: T, scene, player, state: c.state, heightAt: W.t.heightAt, Structures, Car, Heli: longe, arsenal: [], win, cabecaXR: cabeca, foraXR: () => 0, verboDoBau: J.verboDoBau, escolhaDoUsar: () => J.alvoDoUsar() });
      mao.position.copy(player.pos).setY(player.pos.y + 1.2); const alvo = player.pos.clone(); alvo[raso] = b[raso + '1'];
      mao.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(mao.position, alvo, new T.Vector3(0, 1, 0)));
      let t = 0; const quadros = (s, grip) => { for (let i = 0; i < s / DT; i++) { M.update({ maoRaio: mao, fontes: [{ handedness: 'left', gamepad: { axes: [0, 0, 0, 0], buttons: [{}, { pressed: grip }, {}, {}, {}, {}] } }], dt: DT }); t += DT; J.update(DT, t); c.L.update(DT); justPressed.clear(); } };
      quadros(0.1, false); const a = M.estado().alvo;
      assert.equal(a && a.txt, presente ? 'PEDIR UM LANCHE' : 'NINGUÉM NO BALCÃO');
      quadros(0.5, true); quadros(2, false); assert.equal(c.comeu, presente ? 1 : 0);
    }
  });
});

describe('No jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29893, online: false }); });
  after(async () => { if (h) await h.close(); });
  it('no banco do balcão, ferido: USAR, o lanche, a vida de volta; e o tiro que espanta o atendente fecha a cozinha', async () => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, a = G.Civis.list.find(c => c.L.atende === 'lanche'), f = { x: Math.sin(a.L.giro), z: Math.cos(a.L.giro) };
      const texto = () => { const p = document.getElementById('prompt'); return p.style.opacity === '1' || p.style.opacity === '0.95' ? p.textContent : ''; };
      const la = document.getElementById('invLanche'), aqui = () => { const p = a.L; G.player.pos.set(p.x + f.x * 2.45, MP.groundAt(p.x + f.x * 2.45, p.z + f.z * 2.45, p.y + 1), p.z + f.z * 2.45); G.player.vel.set(0, 0, 0); };
      window.QA.reset(a.L.x + f.x * 14, a.L.z + f.z * 14); window.QA.tick(4);
      const fora = texto();
      aqui(); G.camera.lookAt(a.L.x, a.L.y + 1.2, a.L.z); window.QA.tick(3);
      const convite = texto(); G.player.health = 20; G.player.lastDamageT = G.state.gameTime + 1e3;      // apanhando sempre: só o lanche cura
      G.keys.KeyE = true; MP.justPressed.add('KeyE'); window.QA.tick(1); G.keys.KeyE = false;
      const depois = texto(); window.QA.tick(60); const cedo = G.player.health;
      window.QA.tick(200); const cheia = G.player.health, bolsa = !la.hidden && la.textContent;
      G.player.health = 20; G.player.lastDamageT = G.state.gameTime - 2.5; window.QA.tick(60); const bem = G.player.health - 20;
      G.Lanchonete.recomecar(); window.QA.tick(2); const semBolsa = la.hidden;
      G.player.health = 20; G.player.lastDamageT = G.state.gameTime - 2.5; window.QA.tick(60); const comum = G.player.health - 20;
      G.Civis.explodiu({ x: a.L.x + f.x * 6, z: a.L.z + f.z * 6 }); window.QA.tick(120); aqui(); window.QA.tick(2);
      return { fora, convite, depois, cedo, cheia, bolsa, bem, comum, semBolsa, espantado: texto(), estado: a.estado };
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.fora, ''); assert.match(r.convite, /PEDIR UM LANCHE/); assert.equal(r.depois, '', 'usou e o convite ficou');
    assert.ok(r.cedo < 25, 'curou antes de ficar pronto'); assert.ok(r.cheia > 99); assert.match(r.bolsa, /2:5\d/);
    assert.ok(r.bem > 20, `bem alimentado recuperou ${r.bem}`); assert.ok(r.comum < 1, `sem lanche recuperou ${r.comum}`); assert.equal(r.semBolsa, true);
    assert.match(r.espantado, /NINGUÉM/); assert.deepEqual(h.pageErrors || [], []);
  });
});
