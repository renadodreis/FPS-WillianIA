/* ================================================================
   A LOJA DO POSTO (js/loja.js, o balcão de js/paradas.js e o vendedor de js/civis.js).
     - oferece o que mais falta e cabe, entre o que os pontos pagam; diz o preço antes;
     - o que se paga é o que entra na bolsa, e os pontos nunca ficam negativos;
     - sem vendedor, longe, no carro ou online, não vende;
     - no headset o letreiro diz o mesmo que a tecla; no jogo, a tecla compra.
   ÂNCORA: o balcão é a caixa desenhada (paredes da semente), não o retângulo do módulo.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');
const { cidadeReal, naCidade } = require('./helpers/cidade-node');

let Lo, La, lugar, W;
before(async () => {
  W = await mundoComPisos(424242); Lo = await importar('loja.js'); La = await importar('lanchonete.js');
  lugar = (await importar('paradas.js')).paradasDe(W.pista, W.t.heightAt).lugares.find(l => l.tipo === 'posto');
});
const monta = ({ pontos = 5000, solo = true, player = {}, bolsa = {}, arma = {}, vendedor } = {}) => {
  const b = lugar.balcao, c = { pontos, veio: [], disse: [], state: {} };
  c.player = { health: 100, maxHealth: 100, armor: 150, dead: false, pos: { x: (b.x0 + b.x1) / 2, y: lugar.y + 0.08, z: (b.z0 + b.z1) / 2 }, ...player };
  c.inventory = { medkits: 3, medkitsMax: 3, nades: 5, nadesMax: 5, meat: 0, meatMax: 6, ...bolsa };
  c.arma = { mag: 30, reserve: 300, magSize: 30, ...arma };
  c.civil = { alive: true, estado: 'ROTINA', L: { x: 0, z: 0 }, group: { position: { x: 0, z: 0 } } };
  /* a bolsa de verdade tem teste próprio (js/pickups.js); aqui basta que o item entre */
  const creditar = itens => itens.map(([tipo]) => { c.veio.push(tipo); if (tipo === 'med') c.inventory.medkits++; else if (tipo === 'nade') c.inventory.nades += 2; else if (tipo === 'ammo') c.arma.reserve += 75; else c.player.armor = 100; return `+ ${tipo}`; }).join();
  c.L = Lo.criarLoja({ lugar, player: c.player, state: c.state, inventory: c.inventory, arma: () => c.arma, pontos: () => c.pontos, cobrar: p => { c.pontos -= p; }, creditar, vendedor: () => (vendedor === undefined ? c.civil : vendedor), avisar: m => c.disse.push(m), solo: () => solo });
  c.ve = () => { const s = c.L.servico(c.player.pos); return s && s.acao; };
  return c;
};

describe('O balcão da conveniência', () => {
  it('é a caixa desenhada, e o retângulo não passa dela', () => {
    const b = lugar.balcao, caixas = W.S.walls.filter(w => w.x1 > b.x0 + 0.2 && w.x0 < b.x1 - 0.2 && w.z1 > b.z0 + 0.2 && w.z0 < b.z1 - 0.2 && Math.abs(w.y1 - lugar.y - 1.12) < 0.03);
    assert.equal(caixas.length, 1, 'o tampo');
    for (const k of ['x0', 'x1', 'z0', 'z1']) assert.ok(Math.abs(caixas[0][k] - b[k]) < 0.02, `${k}: ${caixas[0][k]} e ${b[k]}`);
  });
  it('o vendedor está em pé atrás dele, virado para a loja, e não dentro de móvel nem do baú', async () => {
    const a = (await naCidade(await cidadeReal())).lista.filter(c => c.atende === 'loja'), b = lugar.balcao; assert.equal(a.length, 1);
    const d = La.ateOBalcao(b, a[0].x, a[0].z); assert.ok(d > 0.3 && d < 1.2, `a ${d} m`); assert.ok(Math.abs(a[0].y - lugar.y - 0.08) < 0.1, 'no piso');
    const l = Math.abs(b.x1 - b.x0) < Math.abs(b.z1 - b.z0) ? 'x' : 'z', olha = { x: Math.sin(a[0].giro), z: Math.cos(a[0].giro) };
    assert.ok(olha[l] * ((l === 'x' ? b.x0 + b.x1 : b.z0 + b.z1) / 2 - a[0][l]) > 0, 'de costas para o freguês');
    const dentro = W.S.walls.filter(w => !w.noCollide && a[0].x > w.x0 - 0.2 && a[0].x < w.x1 + 0.2 && a[0].z > w.z0 - 0.2 && a[0].z < w.z1 + 0.2 && w.y0 < a[0].y + 1.7 && w.y1 > a[0].y + 0.2);
    assert.deepEqual(dentro.map(w => w.parte || w.tag || 1), []); assert.ok(Math.hypot(a[0].x - lugar.bau.x, a[0].z - lugar.bau.z) > 1, 'em cima do baú');
  });
});

describe('A venda', () => {
  it('oferece o que mais falta, com o preço; comprou, cobra isso e passa ao próximo', () => {
    const c = monta({ bolsa: { medkits: 0, nades: 4 }, player: { armor: 100 } }); assert.equal(c.ve().txt, 'COMPRAR KIT · 300 PTS');
    c.ve().fn(); assert.equal(c.pontos, 4700); assert.deepEqual(c.veio, ['med']); assert.match(c.disse[0], /restam 4700 pts/);
    for (let i = 0; i < 12 && c.ve() && !/MUNIÇÃO/.test(c.ve().txt); i++) c.ve().fn();
    assert.equal(c.inventory.medkits, 3); assert.equal(c.veio.filter(v => v === 'nade').length, 1); assert.match(c.ve().txt, /MUNIÇÃO/, 'de bolsa cheia, resta a munição');
  });
  it('sem pontos para o que mais falta, oferece o que dá para pagar; sem para nada, diz quanto falta e não vende', () => {
    const c = monta({ pontos: 200, player: { armor: 0 }, arma: { mag: 0, reserve: 60 } }); assert.match(c.ve().txt, /^COMPRAR MUNIÇÃO/);
    const d = monta({ pontos: 100, player: { armor: 0 }, bolsa: { medkits: 0 }, arma: { mag: 0, reserve: 0 } }), a = d.ve(); assert.equal(a.txt, 'MUNIÇÃO: FALTAM 50 PTS'); assert.equal(a.leitura, true); a.fn(); assert.equal(d.pontos, 100); assert.deepEqual(d.veio, []);
  });
  it('nunca vende o que não cabe nem deixa os pontos negativos: mil bolsas sorteadas', () => {
    let x = 7; const r = n => (x = (x * 48271) % 2147483647) % n;
    for (let i = 0; i < 1000; i++) {
      const c = monta({ pontos: r(1200), player: { health: 20 + r(81), armor: r(151) }, bolsa: { medkits: r(4), nades: r(6) }, arma: { mag: r(31), reserve: r(200), melee: r(5) === 0 } }), a = c.ve(); if (!a) continue;
      const tinha = { p: c.pontos, m: c.inventory.medkits, n: c.inventory.nades, h: c.player.health }; a.fn(); assert.ok(c.pontos >= 0 && a.txt.length <= 26, `${a.txt} (${a.txt.length}), ${c.pontos}`);
      if (!a.leitura) assert.ok(c.veio.length === 1 && c.pontos < tinha.p); if (c.veio[0] === 'nade') assert.ok(tinha.n < 5); if (c.veio[0] === 'med') assert.ok(tinha.m < 3 || tinha.h < 100); if (c.veio[0] === 'ammo') assert.ok(!c.arma.melee);
    }
  });
  it('atrás do balcão, onde fica o baú, não se compra: o segundo toque no baú gastava os pontos', () => {
    const c = monta(), b = lugar.balcao, raso = Math.abs(b.x1 - b.x0) < Math.abs(b.z1 - b.z0) ? 'x' : 'z', q = lugar.bau, meio = (b[raso + '0'] + b[raso + '1']) / 2;
    c.civil.L = { ...c.player.pos, [raso]: meio + Math.sign(q[raso] - meio) }; c.civil.group.position = c.civil.L;
    for (const lado of [1, -1]) assert.equal(!!c.L.servico({ ...c.player.pos, [raso]: meio + lado * Math.sign(q[raso] - meio) * 0.9 }), lado < 0, lado > 0 ? 'atendeu do lado do baú' : 'não atendeu o freguês');
  });
  it('sem vendedor, longe, noutro andar, ao volante, morto ou online, não vende', () => {
    for (const m of [{ alive: false }, { estado: 'FOGE' }, { group: { position: { x: 3, z: 0 } } }]) { const c = monta(); Object.assign(c.civil, m); assert.equal(c.ve().txt, 'NINGUÉM NO CAIXA'); assert.equal(c.ve().leitura, true); }
    assert.equal(monta({ solo: false }).ve(), null); assert.equal(monta({ player: { dead: true } }).ve(), null); const c = monta(); c.state.driving = true; assert.equal(c.ve(), null);
    const d = monta(); for (const p of [{ x: 12 }, { y: 3.2 }]) assert.equal(d.L.servico({ x: d.player.pos.x + (p.x || 0), y: d.player.pos.y + (p.y || 0), z: d.player.pos.z }), null);
  });
});

describe('No headset', () => {
  it('o letreiro diz o que o X faz no balcão, e a mão apontada compra', async () => {
    globalThis.window = globalThis;
    const T = await import('three'), { createInteract } = await importar('interact.js'), { createXrInteract } = await importar('xr/xrinteract.js');
    const nada = new Proxy({}, { get: () => () => {} }), el = () => ({ style: { setProperty() {} }, classList: { toggle() {} }, innerHTML: '' }), DT = 1 / 72;
    for (const presente of [true, false]) {
      const c = monta({ vendedor: presente ? undefined : null, bolsa: { medkits: 0 } }), b = lugar.balcao, scene = new T.Scene(), mao = new T.Object3D(), keys = {}, justPressed = new Set(); scene.add(mao);
      const player = c.player; player.pos = new T.Vector3((b.x0 + b.x1) / 2, lugar.y + 0.08, (b.z0 + b.z1) / 2);
      const raso = Math.abs(b.x1 - b.x0) < Math.abs(b.z1 - b.z0) ? 'x' : 'z'; player.pos[raso] = b[raso + '1'] + 0.9; c.civil.L = { ...player.pos, [raso]: b[raso + '0'] - 0.7 }; c.civil.group.position = c.civil.L;
      const longe = { group: { position: new T.Vector3(9e3, 0, 9e3) } }, Car = { nearest: () => ({ d: 9e3 }) }, Structures = { chestSpots: [], collide() {}, city: { getState: () => 'intact' }, bazookaSpot: { x: 9e3, y: 0, z: 9e3 } }, cabeca = v => v.copy(player.pos);
      const win = { KeyboardEvent: class { constructor(type, o) { this.type = type; this.code = o.code; } }, dispatchEvent(e) { if (e.type === 'keydown') { justPressed.add(e.code); keys[e.code] = true; } else keys[e.code] = false; } };
      const J = createInteract({ ...W.entrega, SFX: nada, scene, csmMat: () => null, Structures, ui: { prompt: el(), invList: el() }, centerMsg() {}, arsenal: [{}, {}, {}, { locked: false }], updateInvHUD() {}, state: c.state, keys, justPressed, player, inventory: {}, Car, Heli: longe, tryToggleCar() {}, cabecaXR: cabeca, foraXR: () => 0, getLoja: () => c.L });
      const M = createXrInteract({ THREE: T, scene, player, state: c.state, heightAt: W.t.heightAt, Structures, Car, Heli: longe, arsenal: [], win, cabecaXR: cabeca, foraXR: () => 0, verboDoBau: J.verboDoBau, escolhaDoUsar: () => J.alvoDoUsar() });
      mao.position.copy(player.pos).setY(player.pos.y + 1.2); const alvo = player.pos.clone(); alvo[raso] = b[raso + '1'];
      mao.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(mao.position, alvo, new T.Vector3(0, 1, 0)));
      let t = 0; const quadros = (s, grip) => { for (let i = 0; i < s / DT; i++) { M.update({ maoRaio: mao, fontes: [{ handedness: 'left', gamepad: { axes: [0, 0, 0, 0], buttons: [{}, { pressed: grip }, {}, {}, {}, {}] } }], dt: DT }); t += DT; J.update(DT, t); justPressed.clear(); } };
      quadros(0.1, false); const a = M.estado().alvo;
      assert.equal(a && a.txt, presente ? 'COMPRAR KIT · 300 PTS' : 'NINGUÉM NO CAIXA');
      quadros(0.5, true); quadros(2, false); assert.deepEqual([c.veio, c.pontos], presente ? [['med'], 4700] : [[], 5000]);
    }
  });
});

describe('No jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 21882, online: false }); });
  after(async () => { if (h) await h.close(); });
  it('no caixa: o convite com o preço, a tecla compra, os pontos descem na tela; o tiro que espanta o vendedor fecha', async t => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, a = G.Civis.list.find(c => c.L.atende === 'loja'), f = { x: Math.sin(a.L.giro), z: Math.cos(a.L.giro) }, pts = () => Number(document.getElementById('scoreVal').textContent);
      const texto = () => { const p = document.getElementById('prompt'); return p.style.opacity === '1' || p.style.opacity === '0.95' ? p.textContent : ''; };
      const aqui = () => { const x = a.L.x + f.x * 2.05, z = a.L.z + f.z * 2.05; G.player.pos.set(x, MP.groundAt(x, z, a.L.y + 1), z); G.player.vel.set(0, 0, 0); };
      const aperta = () => { G.keys.KeyE = true; MP.justPressed.add('KeyE'); window.QA.tick(1); G.keys.KeyE = false; };
      window.QA.reset(a.L.x + f.x * 14, a.L.z + f.z * 14); G.inventory.medkits = 0; G.inventory.nades = G.inventory.nadesMax; G.player.armor = 150; window.QA.tick(4); const fora = texto();
      aqui(); G.camera.lookAt(a.L.x, a.L.y + 1.2, a.L.z); window.QA.tick(3); const pobre = texto(), p0 = pts(); aperta(); const nada = [pts() - p0, G.inventory.medkits];
      G.Pickups.creditar([], 1000); window.QA.tick(50); const convite = texto(), p1 = pts(), k1 = G.inventory.medkits; aperta(); const depois = texto(), comprou = [pts() - p1, G.inventory.medkits - k1];      // a prateleira ao lado tem itens soltos
      window.QA.tick(60); const outra = texto(); const pes = G.player.pos.clone(); window.QA.tick(30); const solta = pes.distanceTo(G.player.pos);
      G.Civis.explodiu({ x: a.L.x + f.x * 6, z: a.L.z + f.z * 6 }); window.QA.tick(120); aqui(); window.QA.tick(2);
      return { fora, pobre, nada, convite, depois, comprou, outra, solta, espantado: texto(), erros: G.errors.length };
    });
    t.diagnostic(JSON.stringify(r));
    assert.doesNotMatch(r.fora, /COMPRAR|FALTAM|CAIXA/); assert.match(r.pobre, /FALTAM \d+ PTS/); assert.deepEqual(r.nada, [0, 0], 'vendeu fiado'); assert.match(r.convite, /COMPRAR KIT · 300 PTS/);
    assert.deepEqual(r.comprou, [-300, 1]); assert.equal(r.depois, '', 'usou e o convite ficou'); assert.match(r.outra, /COMPRAR/); assert.ok(r.solta < 0.05, 'o balcão empurra o freguês');
    assert.match(r.espantado, /NINGUÉM NO CAIXA/); assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors || [], []);
  });
});
