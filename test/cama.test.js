/* ================================================================
   AS CAMAS DAS CASAS DA ESTRADA (js/cama.js, js/paradas.js, js/mobilia-estrada.js).
     - são seis, cada retângulo em cima da cama desenhada, e de um lado dela se fica em pé;
     - de noite e sem luta, convida; de dia, longe, ao volante ou online, não; com inimigo em cima, diz por quê;
     - a hora só salta com a tela toda fechada, a vida enche, e a tela abre de novo;
     - no headset, o letreiro e a mão fazem o mesmo que a tecla;
     - no jogo: a tecla, o escuro, o dia claro na cena, e os zumbis da noite se vão.
   ÂNCORA: as caixas desenhadas (paredes da semente) e a luz da cena, não o relógio do módulo.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');

let Ca, W, camas, cabeDePe;
/* onde se fica em pé, encostado na cama */
const beira = c => {
  for (const d of [0.5, 0.7, 0.9]) for (let i = 0; i <= 10; i++) for (const [x, z] of [[c.x0 + (c.x1 - c.x0) * i / 10, c.z0 - d], [c.x0 + (c.x1 - c.x0) * i / 10, c.z1 + d], [c.x0 - d, c.z0 + (c.z1 - c.z0) * i / 10], [c.x1 + d, c.z0 + (c.z1 - c.z0) * i / 10]])
    if (Math.abs(W.entrega.groundAt(x, z, c.y + 0.3) - c.y) < 0.1 && cabeDePe(W.entrega, x, c.y, z)) return { x, y: c.y, z };
  return null;
};
before(async () => {
  W = await mundoComPisos(424242); Ca = await importar('cama.js'); ({ cabeDePe } = await importar('entrega.js'));
  camas = (await importar('paradas.js')).paradasDe(W.pista, W.t.heightAt).lugares.flatMap(l => l.camas || []);
});
const monta = ({ solo = true, noite = 1 } = {}) => {
  const c = { solo, k: 0, visto: [], disse: [], graca: 0, piscou: 0, Env: { nightK: noite, tod: 0.95 }, state: { gameTime: 100 }, player: { dead: false, healPool: 0, lastDamageT: -99, pos: beira(camas[0]) }, combate: { atacantes: 0, graca: s => { c.graca = s; } }, tiro: { t: -99 } };
  c.C = Ca.criarCamas({ camas, Env: c.Env, player: c.player, state: c.state, combate: c.combate, tiro: c.tiro, avisar: m => c.disse.push(m.titulo), solo: () => c.solo, cortina: k => { c.k = k; }, piscar: () => c.piscou++ });
  c.passa = s => { for (let t = 0; t < s; t += 1 / 60) { const antes = c.Env.tod; c.C.update(1 / 60); c.state.gameTime += 1 / 60; if (c.Env.tod !== antes) c.visto.push(c.k); } };
  c.oferta = () => c.C.servico(c.player.pos);
  return c;
};

describe('As camas', () => {
  it('são seis, em cima das desenhadas, e dá para ficar em pé ao lado de cada uma', () => {
    assert.equal(camas.length, 6);
    for (const c of camas) {
      const dentro = W.S.walls.filter(w => w.x0 > c.x0 - 0.1 && w.x1 < c.x1 + 0.1 && w.z0 > c.z0 - 0.1 && w.z1 < c.z1 + 0.1 && w.y0 >= c.y - 0.05 && w.y1 < c.y + 0.7);
      const area = Math.max(0, ...dentro.map(w => (w.x1 - w.x0) * (w.z1 - w.z0))), toda = (c.x1 - c.x0) * (c.z1 - c.z0);
      assert.ok(area > toda * 0.85, `cama em ${c.x0.toFixed(0)},${c.z0.toFixed(0)}: desenho de ${area.toFixed(2)} m² em ${toda.toFixed(2)}`);
      assert.ok(beira(c), `ninguém cabe ao lado da cama em ${c.x0.toFixed(0)},${c.z0.toFixed(0)}`);
    }
  });
});

describe('Dormir', () => {
  it('a hora salta uma vez, com a tela toda fechada; a vida enche e a tela abre', () => {
    const c = monta(); assert.equal(c.oferta().acao.txt, 'DORMIR ATÉ AMANHECER'); c.oferta().acao.fn(); assert.equal(c.oferta(), null, 'convidou quem já dorme');
    c.passa(0.4); assert.ok(c.k > 0.3 && c.k < 0.9); assert.equal(c.Env.tod, 0.95); assert.equal(c.player.healPool, 0);
    c.passa(3); assert.deepEqual(c.visto, [1], 'o céu mudou à vista'); assert.ok(c.Env.tod > 0.25 && c.Env.tod < 0.4); assert.equal(c.player.healPool, 100);
    assert.equal(c.k, 0, 'a tela ficou fechada'); assert.equal(c.piscou, 1); assert.ok(c.graca > 0); assert.deepEqual(c.disse, ['BOM DIA']);
  });
  it('de dia, longe, noutro andar, ao volante, voando ou online, não convida', () => {
    assert.equal(monta({ noite: 0 }).oferta(), null); assert.equal(monta({ solo: false }).oferta(), null);
    const c = monta(), p = c.player.pos; for (const [x, y] of [[4, 0], [0, 3]]) assert.equal(c.C.servico({ x: p.x + x, y: p.y + y, z: p.z + x }), null);
    for (const k of ['driving', 'flying']) { c.state[k] = true; assert.equal(c.oferta(), null); c.state[k] = false; } assert.ok(c.oferta());
  });
  it('com inimigo em cima, ferido ou atirando há pouco, só diz por quê', () => {
    for (const faz of [c => { c.combate.atacantes = 1; }, c => { c.player.lastDamageT = 97; }, c => { c.tiro.t = 97; }]) { const c = monta(); faz(c); assert.equal(c.oferta().acao.leitura, true); assert.match(c.oferta().acao.txt, /INIMIGO/); }
  });
  it('morrer ou JOGAR DE NOVO no meio do sono abre a tela', () => {
    for (const fim of [c => { c.player.dead = true; }, c => c.C.recomecar()]) { const c = monta(); c.oferta().acao.fn(); c.passa(0.5); fim(c); c.passa(0.1); assert.equal(c.k, 0); assert.equal(c.Env.tod, 0.95); assert.equal(c.C.dormindo, false); }
  });
});

describe('No headset', () => {
  it('o letreiro diz o que o X faz, e a mão apontada deita', async () => {
    globalThis.window = globalThis;
    const T = await import('three'), { createInteract } = await importar('interact.js'), { createXrInteract } = await importar('xr/xrinteract.js');
    const nada = new Proxy({}, { get: () => () => {} }), el = () => ({ style: { setProperty() {} }, classList: { toggle() {} }, innerHTML: '' }), DT = 1 / 72;
    const c = monta(), b = camas[0], scene = new T.Scene(), mao = new T.Object3D(), keys = {}, justPressed = new Set(); scene.add(mao);
    const player = c.player; player.pos = new T.Vector3(player.pos.x, player.pos.y, player.pos.z);
    const longe = { group: { position: new T.Vector3(9e3, 0, 9e3) } }, Car = { nearest: () => ({ d: 9e3 }) }, Structures = { chestSpots: [], collide() {}, city: { getState: () => 'intact' }, bazookaSpot: { x: 9e3, y: 0, z: 9e3 } }, cabeca = v => v.copy(player.pos);
    const win = { KeyboardEvent: class { constructor(type, o) { this.type = type; this.code = o.code; } }, dispatchEvent(e) { if (e.type === 'keydown') { justPressed.add(e.code); keys[e.code] = true; } else keys[e.code] = false; } };
    const J = createInteract({ ...W.entrega, SFX: nada, scene, csmMat: () => null, Structures, ui: { prompt: el(), invList: el() }, centerMsg() {}, arsenal: [{}, {}, {}, { locked: false }], updateInvHUD() {}, state: c.state, keys, justPressed, player, inventory: {}, Car, Heli: longe, tryToggleCar() {}, cabecaXR: cabeca, foraXR: () => 0, getCamas: () => c.C });
    const M = createXrInteract({ THREE: T, scene, player, state: c.state, heightAt: W.t.heightAt, Structures, Car, Heli: longe, arsenal: [], win, cabecaXR: cabeca, foraXR: () => 0, verboDoBau: J.verboDoBau, escolhaDoUsar: () => J.alvoDoUsar() });
    mao.position.copy(player.pos).setY(player.pos.y + 1.2);
    mao.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(mao.position, new T.Vector3(Math.max(b.x0, Math.min(b.x1, player.pos.x)), player.pos.y, Math.max(b.z0, Math.min(b.z1, player.pos.z))), new T.Vector3(0, 1, 0)));
    let t = 0; const quadros = (s, grip) => { for (let i = 0; i < s / DT; i++) { M.update({ maoRaio: mao, fontes: [{ handedness: 'left', gamepad: { axes: [0, 0, 0, 0], buttons: [{}, { pressed: grip }, {}, {}, {}, {}] } }], dt: DT }); t += DT; J.update(DT, t); c.C.update(DT); justPressed.clear(); } };
    quadros(0.1, false); assert.equal(M.estado().alvo && M.estado().alvo.txt, 'DORMIR ATÉ AMANHECER');
    quadros(0.5, true); quadros(2, false); assert.deepEqual(c.disse, ['BOM DIA']);
  });
});

describe('No jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29903, online: false }); });
  after(async () => { if (h) await h.close(); });
  it('de noite, ferido, com zumbi lá fora: USAR, a tela fecha, amanhece na cena, a vida volta e o zumbi some', async () => {
    const r = await h.play(pe => {
      const { G, MP } = window.QA, Q = window.QA, texto = () => { const p = document.getElementById('prompt'); return p.style.opacity === '1' || p.style.opacity === '0.95' ? p.textContent : ''; };
      const sono = document.getElementById('sono'), luz = () => { let n = 0; MP.scene.traverse(o => { if (o.isHemisphereLight || o.isAmbientLight) n += o.intensity; }); return n; };
      const aqui = () => { G.player.pos.set(pe.x, pe.y, pe.z); G.player.vel.set(0, 0, 0); }, olha = () => G.camera.lookAt(pe.cx, pe.y + 0.5, pe.cz);
      for (const e of G.Enemies.list) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; } G.Eventos.diretor.passo = () => null;
      Q.reset(pe.x, pe.z); G.Env.tod = 0.5; aqui(); olha(); Q.tick(6); const deDia = texto(), claro = luz();
      G.Env.tod = 0.98; aqui(); olha(); Q.tick(30); const convite = texto(), escuro = G.Env.nightK, luzNoite = luz();
      const z = G.Night.list.find(c => !c.ghost); z.alive = true; z.hp = 70; z.brota = 1; z.group.visible = true; z.group.position.set(pe.x + 60, G.Structures.heightAt ? 0 : pe.y, pe.z + 30);
      G.player.health = 30; aqui(); olha(); Q.tick(1); G.keys.KeyE = true; MP.justPressed.add('KeyE'); Q.tick(1); G.keys.KeyE = false; const depois = texto();
      let max = 0, saltou = null; for (let i = 0; i < 150; i++) { const a = G.Env.tod; Q.tick(1); const op = +getComputedStyle(sono).opacity; max = Math.max(max, op); if (saltou === null && Math.abs(G.Env.tod - a) > 0.1) saltou = op; }
      Q.tick(90);
      return { deDia, claro, convite, escuro, luzNoite, depois, max, saltou, fim: +getComputedStyle(sono).opacity, toque: getComputedStyle(sono).pointerEvents, noite: G.Env.nightK, luz: luz(), vida: G.player.health, zumbi: z.alive, tod: G.Env.tod };
    }, { ...beira(camas[0]), cx: (camas[0].x0 + camas[0].x1) / 2, cz: (camas[0].z0 + camas[0].z1) / 2 });
    console.log('      ' + JSON.stringify(r));
    assert.doesNotMatch(r.deDia, /DORMIR/); assert.match(r.convite, /DORMIR ATÉ AMANHECER/); assert.ok(r.escuro > 0.9); assert.equal(r.depois, '', 'usou e o convite ficou');
    assert.ok(r.max > 0.99 && r.saltou > 0.99, `o céu trocou com a tela a ${r.saltou}`); assert.equal(r.fim, 0); assert.equal(r.toque, 'none');
    assert.ok(r.noite < 0.2, `ainda é noite: ${r.noite}`); assert.ok(r.vida > 80, `vida ${r.vida}`); assert.equal(r.zumbi, false);
    assert.deepEqual(h.pageErrors || [], []);
  });
});
