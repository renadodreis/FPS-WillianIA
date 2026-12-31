/* ================================================================
   A LUNETA DO MIRANTE (js/luneta.js, a peça de js/paradas.js).
     - o ponto do serviço é a luneta desenhada, e do tablado se alcança;
     - marca os baús cheios mais perto, e não o trancado, o vazio nem o que se vê dali;
     - a marca aponta para o baú no radar, some quando ele abre e quando o tempo acaba;
     - longe, embaixo do tablado, ao volante ou online, nada;
     - no headset, o letreiro e a mão fazem o mesmo que a tecla;
     - no jogo: a tecla, o aviso, o amarelo no radar, abrir o baú e o JOGAR DE NOVO.
   ÂNCORA: a caixa desenhada (paredes da semente) e o pixel do radar, não a conta do módulo.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');

let Lu, lugar, W;
before(async () => {
  W = await mundoComPisos(424242);
  Lu = await importar('luneta.js');
  lugar = (await importar('paradas.js')).paradasDe(W.pista, W.t.heightAt).lugares.find(l => l.tipo === 'mirante');
});
const monta = (baus, solo = true) => {
  const c = { disse: [], state: {}, baus }, l = lugar.luneta;
  c.pe = { x: l.x + 0.9, y: l.piso, z: l.z };
  c.L = Lu.criarLuneta({ lugar, state: c.state, baus: () => baus, solo: () => solo, avisar: m => c.disse.push(m) });
  c.passa = s => { for (let t = 0; t < s; t += 0.1) c.L.update(0.1); };
  c.radar = (eu = l, yaw = 0) => { const v = []; let p = null; const nada = () => {}; c.L.pintar({ save: nada, restore: nada, rotate: nada, scale: nada, beginPath: nada, rect: nada, fill: nada, stroke: nada, moveTo: nada, lineTo: nada, fillRect: nada, translate(x, y) { p = [x, y]; v.push(p); } }, 84, 95, eu, yaw); return v; };
  return c;
};
const bau = (dx, dz, mais = {}) => ({ x: lugar.luneta.x + dx, z: lugar.luneta.z + dz, cheio: true, ...mais });

describe('A luneta', () => {
  it('é a peça desenhada, sobre o tablado em que se pisa', () => {
    const l = lugar.luneta, corpo = W.S.walls.filter(w => l.x > w.x0 && l.x < w.x1 && l.z > w.z0 && l.z < w.z1 && l.y > w.y0 && l.y < w.y1);
    assert.equal(corpo.length, 1, 'não há luneta ali'); assert.ok(corpo[0].x1 - corpo[0].x0 < 0.6 && corpo[0].z1 - corpo[0].z0 < 0.6);
    let pe = 0; for (let a = 0; a < 6.28; a += 0.2) { const x = l.x + Math.cos(a) * 1.1, z = l.z + Math.sin(a) * 1.1; if (Math.abs(W.entrega.groundAt(x, z, l.piso + 0.3) - l.piso) < 0.05) pe++; }
    assert.ok(pe > 10, `só ${pe} lados com piso`);
  });
  it('marca os quatro baús cheios mais perto, e não o trancado, o vazio nem o que se vê dali', () => {
    const certos = [bau(60, 0), bau(0, -90), bau(-200, 10), bau(30, 300)];
    const c = monta([bau(500, 0), bau(8, 4), certos[2], bau(40, 0, { fechado: true }), certos[0], bau(50, 0, { cheio: false }), certos[3], certos[1], bau(900, 0)]);
    c.L.servico(c.pe).acao.fn(); assert.deepEqual(c.L.marcados, certos); assert.match(c.disse[0], /4 baús/);
    const de = c.L.servico(c.pe).acao; assert.equal(de.leitura, true, 'usou e o convite ficou'); assert.equal(de.txt, 'LUNETA DE NOVO EM 0:30', 'calada, sem dizer quando volta');
    c.passa(20); assert.equal(c.L.servico(c.pe).acao.txt, 'LUNETA DE NOVO EM 0:10');
    c.passa(11); assert.equal(c.L.servico(c.pe).acao.leitura, undefined); assert.equal(c.L.servico(c.pe).acao.txt, 'OLHAR NA LUNETA');
  });
  it('a marca aponta para o baú, some quando ele abre e quando o tempo acaba', () => {
    const a = bau(60, 0), b = bau(0, -400), c = monta([a, b]); assert.equal(c.radar().length, 0); c.L.servico(c.pe).acao.fn();
    const [pa, pb] = c.radar(); assert.ok(Math.abs(pa[0] - 60 / 95 * 84) < 0.1 && Math.abs(pa[1]) < 0.1, `${pa}`); assert.ok(pb[1] < -60 && pb[1] > -84 && Math.abs(pb[0]) < 0.1, `fora do radar: ${pb}`);
    a.cheio = false; c.passa(0.2); assert.equal(c.radar().length, 1);
    a.cheio = true; c.passa(0.2); assert.equal(c.radar().length, 1, 'encheu de novo e a marca voltou sozinha');
    c.passa(241); assert.equal(c.radar().length, 0);
  });
  it('sem baú cheio, diz; longe, embaixo do tablado, ao volante ou online, não convida', () => {
    const c = monta([]); c.L.servico(c.pe).acao.fn(); assert.match(c.disse[0], /nenhum/);
    const d = monta([]); for (const p of [{ x: 3 }, { z: 3 }, { y: -1.6 }]) assert.equal(d.L.servico({ x: d.pe.x + (p.x || 0), y: d.pe.y + (p.y || 0), z: d.pe.z + (p.z || 0) }), null);
    d.state.driving = true; assert.equal(d.L.servico(d.pe), null); assert.equal(monta([], false).L.servico(d.pe), null);
  });
});

/* um lado da luneta com o tablado embaixo */
const lado = () => { const l = lugar.luneta; for (let a = 0; a < 6.28; a += 0.2) { const px = Math.cos(a) * 1.1, pz = Math.sin(a) * 1.1; if (Math.abs(W.entrega.groundAt(l.x + px, l.z + pz, l.piso + 0.3) - l.piso) < 0.05) return { px, pz }; } };

describe('No headset', () => {
  it('o letreiro diz o que o X faz na luneta, e a mão apontada olha nela', async () => {
    globalThis.window = globalThis;
    const T = await import('three'), { createInteract } = await importar('interact.js'), { createXrInteract } = await importar('xr/xrinteract.js');
    const nada = new Proxy({}, { get: () => () => {} }), el = () => ({ style: { setProperty() {} }, classList: { toggle() {} }, innerHTML: '' }), DT = 1 / 72;
    const c = monta([bau(60, 0)]), l = lugar.luneta, scene = new T.Scene(), mao = new T.Object3D(), keys = {}, justPressed = new Set(); scene.add(mao);
    const p = lado(), player = { healPool: 0, dead: false, pos: new T.Vector3(l.x + p.px, l.piso, l.z + p.pz) };
    const longe = { group: { position: new T.Vector3(9e3, 0, 9e3) } }, Car = { nearest: () => ({ d: 9e3 }) }, Structures = { chestSpots: [], collide() {}, city: { getState: () => 'intact' }, bazookaSpot: { x: 9e3, y: 0, z: 9e3 } }, cabeca = v => v.copy(player.pos);
    const win = { KeyboardEvent: class { constructor(type, o) { this.type = type; this.code = o.code; } }, dispatchEvent(e) { if (e.type === 'keydown') { justPressed.add(e.code); keys[e.code] = true; } else keys[e.code] = false; } };
    const J = createInteract({ ...W.entrega, SFX: nada, scene, csmMat: () => null, Structures, ui: { prompt: el(), invList: el() }, centerMsg() {}, arsenal: [{}, {}, {}, { locked: false }], updateInvHUD() {}, state: c.state, keys, justPressed, player, inventory: {}, Car, Heli: longe, tryToggleCar() {}, cabecaXR: cabeca, foraXR: () => 0, getLuneta: () => c.L });
    const M = createXrInteract({ THREE: T, scene, player, state: c.state, heightAt: W.t.heightAt, Structures, Car, Heli: longe, arsenal: [], win, cabecaXR: cabeca, foraXR: () => 0, verboDoBau: J.verboDoBau, escolhaDoUsar: () => J.alvoDoUsar() });
    mao.position.copy(player.pos).setY(player.pos.y + 1.2); const alvo = new T.Vector3(l.x, player.pos.y, l.z);
    mao.quaternion.setFromRotationMatrix(new T.Matrix4().lookAt(mao.position, alvo, new T.Vector3(0, 1, 0)));
    let t = 0; const quadros = (s, grip) => { for (let i = 0; i < s / DT; i++) { M.update({ maoRaio: mao, fontes: [{ handedness: 'left', gamepad: { axes: [0, 0, 0, 0], buttons: [{}, { pressed: grip }, {}, {}, {}, {}] } }], dt: DT }); t += DT; J.update(DT, t); c.L.update(DT); justPressed.clear(); } };
    quadros(0.1, false); const a = M.estado().alvo;
    assert.equal(a && a.txt, 'OLHAR NA LUNETA');
    quadros(0.5, true); quadros(0.5, false); assert.equal(c.L.marcados.length, 1);
  });
});

describe('No jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29897, online: false }); });
  after(async () => { if (h) await h.close(); });
  it('do tablado: USAR, o aviso e os baús no radar; abrir um apaga a marca dele, e o JOGAR DE NOVO apaga todas', async () => {
    const r = await h.play(l => {
      const { G, MP } = window.QA, Q = window.QA, L = G.Luneta, texto = () => { const p = document.getElementById('prompt'); return p.style.opacity === '1' ? p.textContent : ''; };
      const cv = [...document.querySelectorAll('#minimapWrap canvas')].pop(), ouro = () => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 255 && d[i + 1] === 201 && d[i + 2] === 60 && d[i + 3] === 255) n++; return n; };
      const aqui = () => { G.player.pos.set(l.x + l.px, l.piso, l.z + l.pz); G.player.vel.set(0, 0, 0); };
      Q.reset(l.x + 20, l.z + 6); Q.tick(4); const fora = texto(), antes = ouro();
      aqui(); G.camera.lookAt(l.x, l.y, l.z); Q.tick(3); const convite = texto();
      G.keys.KeyE = true; MP.justPressed.add('KeyE'); Q.tick(1); G.keys.KeyE = false; const depois = texto(); Q.tick(20);
      const n = L.marcados.length, cheio = ouro(), b = L.marcados[0];
      G.player.pos.set(b.x + 1.2, MP.groundAt(b.x + 1.2, b.z, b.mesh.position.y + 1), b.z); Q.tick(45); G.camera.lookAt(b.x, b.mesh.position.y + 0.4, b.z); Q.tick(2); const noBau = texto();
      G.keys.KeyE = true; MP.justPressed.add('KeyE'); Q.tick(1); G.keys.KeyE = false; Q.tick(20); const n2 = L.marcados.length;
      L.recomecar(); Q.tick(20);
      return { fora, antes, convite, depois, n, cheio, noBau, n2, fim: ouro() };
    }, { ...lugar.luneta, ...lado() });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.fora, ''); assert.equal(r.antes, 0); assert.match(r.convite, /OLHAR NA LUNETA/); assert.equal(r.depois, '', 'usou e o convite ficou');
    assert.ok(r.n >= 2 && r.n <= 4, `${r.n} baús`); assert.ok(r.cheio > r.n * 8, `${r.cheio} pixels`); assert.match(r.noBau, /ABRIR BAÚ/); assert.equal(r.n2, r.n - 1); assert.equal(r.fim, 0);
    assert.deepEqual(h.pageErrors || [], []);
  });
});
