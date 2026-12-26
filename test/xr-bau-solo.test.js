/* ================================================================
   O BAÚ DO SOLO NO HEADSET: o marcador (js/xr/xrinteract.js) e a tecla
   (js/interact.js) juntos, em Node, no relevo e nas casas da semente.

   Medido antes: os três baús do Morro do Vagalume ficam no piso da casa e a
   marca saía no relevo, 3,38 a 4,28 m embaixo dele. Apontar e segurar a
   empunhadura não abria nenhum, a 1,2, 1,6, 2,0 e 2,3 m. E dois toques no X
   deixavam a bolsa com 1 kit, 1 granada e 0 carnes de 3, 4 e 2.

   E ao lado de um carro: com um baú a até 9 m o letreiro dizia "GUARDAR ITENS NO
   BAÚ (aproxime-se)" e a mão não entrava no carro, que é o que o X fazia.

   ÂNCORAS: o baú DESENHADO (`s.mesh`), a bolsa e se o baú abriu. O ouvinte de
   teclado é a mesma conta do game.js: descer põe em `justPressed`, subir solta.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { mundoComPisos, importar } = require('./helpers/piso-node');

const DT = 1 / 72, INERTE = new Proxy({}, { get: () => () => {} });
let THREE, criarJogo, criarMao, NO_TOUCH, W;
before(async () => {
  globalThis.window = globalThis;
  THREE = await import('three');
  ({ createInteract: criarJogo } = await importar('interact.js')); ({ createXrInteract: criarMao } = await importar('xr/xrinteract.js')); ({ NO_TOUCH } = await importar('primeirospassos.js'));
  W = await mundoComPisos();
});

/* um baú só; o jogador em `z + d`, no piso `y`. `carro`/`heli`: um deles a tantos metros do jogador, do outro lado;
   `volante`: entrar põe ao volante, e o mesmo X tira */
function cena(bau, d, dy = 0, { carro = 0, heli = 0, volante = false } = {}) {
  const { heightAt } = W.entrega, spot = { x: bau.x, z: bau.z, ...(bau.y === undefined ? {} : { y: bau.y }) }, keys = {}, justPressed = new Set(), falas = [];
  const win = { KeyboardEvent: class { constructor(type, o) { this.type = type; this.code = o.code; } },
    dispatchEvent(e) { if (e.type === 'keydown') { if (!keys[e.code]) justPressed.add(e.code); keys[e.code] = true; } else keys[e.code] = false; } };
  const scene = new THREE.Scene(), mao = new THREE.Object3D(); scene.add(mao);
  const inventory = { medkits: 3, medkitsMax: 3, nades: 4, nadesMax: 5, meat: 2, meatMax: 5 }, el = () => ({ style: { setProperty() {} }, classList: { toggle() {} }, innerHTML: '' });
  const Structures = { chestSpots: [spot], collide: W.entrega.collide, city: { getState: () => 'intact' }, bazookaSpot: { x: 9e3, y: 0, z: 9e3 } };
  const player = { pos: new THREE.Vector3(), dead: false }, cabeca = v => v.copy(player.pos), entrou = [], state = {};
  const Car = { nearest: P => (carro ? { v: buggy, d: P.distanceTo(buggy.group.position) } : { d: 99 }) }, buggy = { cfg: { name: 'BUGGY' }, group: { position: new THREE.Vector3() } }, Heli = { group: { position: new THREE.Vector3(9e3, 0, 9e3) } };
  const J = criarJogo({ ...W.entrega, SFX: INERTE, scene, csmMat: o => new THREE.MeshStandardMaterial(o), Structures,
    ui: { prompt: el(), invList: el() }, centerMsg: x => falas.push(x), arsenal: [{}, {}, {}, { locked: false }], unlockWeapon() {}, updateInvHUD() {}, state, keys, justPressed, player, inventory,
    Car, Heli, tryToggleCar: () => { entrou.push(1); if (volante) state.driving = !state.driving; }, usar: () => NO_TOUCH.use, cabecaXR: cabeca, foraXR: () => 0, Pickups: { drop() {}, farol() {} } });
  const M = criarMao({ THREE, scene, player, state, heightAt, Structures, Car, Heli, arsenal: [], win, cabecaXR: cabeca, foraXR: () => 0, verboDoBau: J.verboDoBau, escolhaDoUsar: () => J.alvoDoUsar() });
  const piso = spot.y ?? heightAt(spot.x, spot.z);
  player.pos.set(spot.x, piso + dy, spot.z + d);
  if (carro) buggy.group.position.set(spot.x, piso + dy, spot.z + d + carro);
  if (heli) Heli.group.position.set(spot.x, piso + dy, spot.z + d + heli);
  /* o punho a 1,2 m do chão, na direção do baú DESENHADO */
  const de = new THREE.Vector3(spot.x + 0.2, piso + dy + 1.2, spot.z + d - 0.3), para = spot.mesh.position.clone().setY(spot.mesh.position.y + 0.35);
  mao.position.copy(de); mao.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(de, para, new THREE.Vector3(0, 1, 0)));
  let agora = 0;
  /* a ordem do game.js: a ponte do X, a mão, a tecla, e a limpeza no fim do quadro */
  function quadros(s, { x = false, grip = false } = {}) {
    for (let i = 0, n = Math.round(s / DT); i < n; i++) {
      if (x !== !!quadros.x) { win.dispatchEvent({ type: x ? 'keydown' : 'keyup', code: 'KeyE' }); quadros.x = x; }
      M.update({ maoRaio: mao, fontes: [{ handedness: 'left', gamepad: { axes: [0, 0, 0, 0], buttons: [{}, { pressed: grip }, {}, {}, {}, {}] } }], dt: DT });
      agora += DT; J.update(DT, agora); justPressed.clear();
    }
  }
  quadros(0.1);
  /* para longe, e de volta ao mesmo lugar */
  const voltar = (m = 12) => { player.pos.z += m; quadros(0.1); player.pos.z -= m; quadros(0.7); };
  return { spot, win, state, quadros, voltar, guardados: J.chest, falas, inventory, entrou, apontar(p) { mao.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(mao.position, p, new THREE.Vector3(0, 1, 0))); }, buggy, Heli, bolsa: () => [inventory.medkits, inventory.nades, inventory.meat], alvo: () => M.estado().alvo, encostar() { mao.position.copy(spot.mesh.position).setY(spot.mesh.position.y + 0.4); } };
}

describe('o baú do morro abre pela mão', () => {
  it('a marca sai no piso do baú desenhado, e apontar e segurar abre, de 0,8 a 2,3 m', () => {
    for (const b of W.morro.baus) for (const d of [0.8, 1.2, 1.6, 2, 2.3]) {
      const c = cena(b, d), a = c.alvo();
      assert.ok(Math.abs(a.pos[1] - c.spot.mesh.position.y) < 0.1, `${b.chave}: marca a ${(a.pos[1] - c.spot.mesh.position.y).toFixed(2)} m do baú`);
      assert.equal(a.txt, 'ABRIR BAÚ'); assert.ok(a.acionavel);
      c.quadros(1, { grip: true }); assert.equal(c.spot.cheio, false, `${b.chave} a ${d} m: 1 s de empunhadura apontada e o baú não abriu`);
    }
  });
  it('de outro andar a marca não promete: verde é onde o X abre', () => {
    for (const b of W.morro.baus) for (const dy of [-4.2, -3.4, -2.5, -1.8, 0, 1.8, 2.5, 3.4]) {
      const c = cena(b, 1.5, dy), verde = c.alvo() && c.alvo().acionavel;
      c.quadros(0.1, { x: true }); assert.equal(!!verde, !c.spot.cheio, `${b.chave}, ${dy} m: marca ${verde ? 'verde' : 'laranja'} e o X ${c.spot.cheio ? 'não abre' : 'abre'}`);
    }
    const longe = cena(W.morro.baus[0], 3, -12); assert.equal(longe.alvo(), null, 'marcou um baú 12 m acima');
  });
});

describe('o letreiro do headset é o que o X faz', () => {
  const praca = { x: 5, z: 0.5 };
  it('ao lado do carro ou do helicóptero, um baú de 3 a 8 m não toma o letreiro nem a mão', () => {
    for (const [opc, txt] of [[{ carro: 3 }, 'ENTRAR — BUGGY'], [{ heli: 3.5 }, 'PILOTAR HELICÓPTERO']]) for (const d of [3, 4.5, 6, 8]) {
      const c = cena(praca, d, 0, opc), a = c.alvo();
      assert.equal(a && a.txt, txt, `baú a ${d} m`); assert.ok(a.acionavel);
      c.apontar((opc.carro ? c.buggy : c.Heli).group.position);
      c.quadros(1, { grip: true }); assert.equal(c.entrou.length, 1, `baú a ${d} m: 1 s de empunhadura apontada para ele e nada`);
      c.quadros(0.2); c.quadros(0.1, { x: true }); assert.equal(c.entrou.length, 2, `baú a ${d} m: o X não fez o que o letreiro diz`);
    }
  });
  it('com o baú ao alcance, o letreiro e o X são dele; sem nada ao alcance, o baú longe segue marcado', () => {
    const c = cena(praca, 1.5, 0, { carro: 3 }); assert.equal(c.alvo().txt, 'ABRIR BAÚ');
    c.quadros(0.1, { x: true }); assert.equal(c.spot.cheio, false); assert.equal(c.entrou.length, 0);
    const longe = cena(praca, 6, 0, { carro: 6 }).alvo(); assert.equal(longe.txt, 'ABRIR BAÚ'); assert.equal(longe.acionavel, false);
  });
});

describe('guardar no baú é segurar, no headset também', () => {
  const praca = { x: 5, z: 0.5 };
  /* usado, ele se cala até quem usou ir embora e voltar (dono, 26/12: "o botão usar continua na tela") */
  it('usado, o letreiro some; de volta, o toque só explica, segurar 0,6 s guarda, e o toque devolve', () => {
    const c = cena(praca, 1.2), calado = oque => { assert.equal(c.alvo(), null, `${oque}, e o letreiro continua`); const b = c.bolsa(); c.quadros(0.8, { x: true }); c.quadros(0.8); assert.deepEqual(c.bolsa(), b, `${oque}: outro aperto mexeu na bolsa`); assert.equal(c.alvo(), null, `${oque}: o letreiro voltou sozinho`); };
    c.quadros(0.1, { x: true }); c.quadros(0.2); assert.equal(c.spot.cheio, false, 'o primeiro toque não abriu'); calado('aberto');
    c.voltar(8); calado('foi só até 8 m, de onde o headset ainda o marca,');
    c.voltar(); assert.equal(c.alvo().txt, 'GUARDAR ITENS NO BAÚ', 'o letreiro não diz o que o X faz');
    c.quadros(0.1, { x: true }); c.quadros(0.2); assert.deepEqual(c.bolsa(), [3, 4, 2], 'o toque tirou itens da bolsa');
    assert.match(c.falas.at(-1), /segure X/, `no headset ele disse "${c.falas.at(-1)}"`);
    c.quadros(0.8, { x: true }); c.quadros(0.1); assert.deepEqual(c.bolsa(), [1, 1, 0], 'segurar não guardou'); calado('guardado');
    c.voltar(); assert.equal(c.alvo().txt, 'PEGAR O QUE GUARDEI');
    c.quadros(0.1, { x: true }); c.quadros(0.1); assert.deepEqual(c.bolsa(), [3, 4, 2]); calado('devolvido');
  });
  it('vazio, ele só convida quem tem o que fazer ali: bolsa cheia de alguma coisa, ou algo guardado que caiba', () => {
    const c = cena(praca, 1.2); c.quadros(0.1, { x: true });
    for (const [bolsa, guardado, txt] of [[[2, 4, 4], [0, 0, 0], null], [[3, 0, 0], [0, 0, 0], 'GUARDAR ITENS NO BAÚ'], [[0, 5, 0], [0, 0, 0], 'GUARDAR ITENS NO BAÚ'], [[0, 0, 5], [0, 0, 0], 'GUARDAR ITENS NO BAÚ'],
      [[2, 4, 4], [1, 0, 0], 'PEGAR O QUE GUARDEI'], [[3, 4, 0], [2, 0, 0], 'GUARDAR ITENS NO BAÚ'], [[3, 5, 5], [0, 1, 0], 'GUARDAR ITENS NO BAÚ']]) {
      [c.inventory.medkits, c.inventory.nades, c.inventory.meat] = bolsa; [c.guardados.medkits, c.guardados.nades, c.guardados.meat] = guardado;
      c.voltar(); assert.equal(c.alvo() && c.alvo().txt, txt, `bolsa ${bolsa}, no baú ${guardado}`);
    }
  });
  it('o segundo toque, apressado, não entra no carro ao lado; 0,6 s depois o convite é dele', () => {
    const c = cena(praca, 1.2, 0, { carro: 3 }); c.quadros(0.1, { x: true }); assert.equal(c.spot.cheio, false, 'cenário: não abriu');
    for (const s of [0.1, 0.15]) { c.quadros(s); assert.equal(c.alvo(), null, `o letreiro diz "${c.alvo() && c.alvo().txt}" e o X não faz isso`); c.quadros(0.1, { x: true }); assert.equal(c.entrou.length, 0, 'abriu o baú e o segundo toque entrou no carro'); }
    c.quadros(0.3); assert.equal(c.alvo().txt, 'ENTRAR — BUGGY'); assert.ok(c.alvo().acionavel); c.quadros(0.1, { x: true }); assert.equal(c.entrou.length, 1);
  });
  it('dois toques para sair do carro não põem de volta nele; 0,6 s depois ele convida', () => {
    const c = cena({ x: 5, z: 0.5 }, 6, 0, { carro: 3, volante: true }); c.quadros(0.1, { x: true }); assert.equal(c.state.driving, true, 'cenário: não entrou'); c.quadros(1);
    c.quadros(0.1, { x: true }); assert.equal(c.state.driving, false, 'o X não tirou do carro');
    for (const s of [0.1, 0.15]) { c.quadros(s); assert.equal(c.alvo(), null, 'saiu, e o letreiro já chama de volta'); c.quadros(0.1, { x: true }); assert.equal(c.state.driving, false, 'saiu, e o segundo toque pôs de volta no carro'); }
    c.quadros(0.3); assert.equal(c.alvo().txt, 'ENTRAR — BUGGY'); c.quadros(0.1, { x: true }); assert.equal(c.state.driving, true);
  });
  it('na partida, com o pedido do baú no ar, o letreiro sai, e o do carro ao lado não toma o lugar dele', () => {
    const c = cena(praca, 1.5, 0, { carro: 3 }), bau = { g: { position: c.spot.mesh.position }, opened: false };
    Object.assign(c.win, { __BR_active: true, __BR_debug: { crates: [bau], Baus: { perto: () => bau } } }); c.quadros(0.05);
    assert.equal(c.alvo().txt, 'ABRIR BAÚ', 'cenário'); assert.ok(c.alvo().acionavel);
    c.win.__BR_bauPedido = true; c.quadros(0.05); assert.equal(c.alvo(), null, `o pedido já saiu e o letreiro diz "${c.alvo() && c.alvo().txt}"`);
  });
  it('com a mão: o aperto que abre não guarda, o aperto curto não guarda, segurar guarda', () => {
    for (const encosta of [true, false]) {
      const c = cena(praca, 1.2), onde = encosta ? 'encostada' : 'apontada';
      if (encosta) c.encostar();
      c.quadros(1.5, { grip: true }); c.quadros(0.2); assert.equal(c.spot.cheio, false, `mão ${onde}: não abriu`);
      assert.deepEqual(c.bolsa(), [3, 4, 2], `mão ${onde}: o aperto que abriu guardou`); c.voltar();
      c.quadros(0.4, { grip: true }); c.quadros(0.2); assert.deepEqual(c.bolsa(), [3, 4, 2], `mão ${onde}: 0,4 s guardou`);
      c.quadros(0.8, { grip: true }); c.quadros(0.2); assert.deepEqual(c.bolsa(), [1, 1, 0], `mão ${onde}: segurar não guardou`);
    }
  });
});
