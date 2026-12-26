/* ================================================================
   O BAÚ DA MANSÃO (js/interact.js, js/pickups.js, js/recompensa.js e, no headset,
   js/xr/xrinteract.js), em Node, no
   morro de verdade da semente: a sala, os pisos e as paredes de js/favela.js.

   Medido antes, por um validador que dominou o morro duas vezes (42 abates): o baú deu
   colete tático +100 e 68 balas, o mesmo que um baú de estrada; e, trancado, a tela
   dizia "USAR ABRIR BAÚ" durante a luta com o chefe.

   ÂNCORAS: a bolsa do jogador, a reserva de cada arma e o que está escrito na tela.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { mundoComPisos, importar } = require('./helpers/piso-node');

const DT = 1 / 60, INERTE = new Proxy({}, { get: () => () => {} });
let THREE, criarJogo, criarBolsa, criarLetreiro, saqueDaMansao, NOME, W;
before(async () => {
  globalThis.window = globalThis;
  THREE = await import('three');
  ({ createInteract: criarJogo } = await importar('interact.js')); ({ createPickups: criarBolsa } = await importar('pickups.js')); ({ saqueDaMansao } = await importar('recompensa.js'));
  ({ createXrInteract: criarLetreiro } = await importar('xr/xrinteract.js'));
  W = await mundoComPisos(); NOME = W.morro.baus.find(b => b.chave === 'favela-chefe');
});

/* o jogador ao lado do baú da sala, com `falta` homens de pé no morro e a bolsa que o caso pedir */
function cena({ falta = 0, bolsa = {}, vida = 60 } = {}) {
  const spot = { x: NOME.x, y: NOME.y, z: NOME.z }, keys = {}, justPressed = new Set(), falas = [], avisos = [], ganhos = [], G = { falta, pts: 0 };
  const el = () => ({ style: { setProperty() {} }, classList: { toggle() {} }, innerHTML: '' }), prompt = el();
  /* o arsenal do jogo (js/weapons.js): três abertas, a bazuca, a plasma, a faca e as duas dos segredos trancadas */
  const arma = (name, magSize, o = {}) => ({ name, magSize, mag: magSize, reserve: 0, locked: false, ...o });
  const arsenal = [arma('FUZIL', 30), arma('ESCOPETA', 6), arma('DMR', 8), arma('BAZUCA', 1, { rocket: true, locked: true }), arma('PLASMA', 42, { locked: true }), arma('FACA', 1, { melee: true, locked: true }), arma('SNIPER', 10, { locked: true })];
  const inventory = { medkits: 0, medkitsMax: 3, nades: 0, nadesMax: 5, meat: 0, meatMax: 5, ...bolsa };
  const Structures = { chestSpots: [spot], collide: W.entrega.collide, city: { getState: () => 'intact' }, bazookaSpot: { x: 9e3, y: 0, z: 9e3 } };
  const player = { pos: new THREE.Vector3(), dead: false, health: vida, maxHealth: 100, armor: 0, armorMax: 50, healPool: 0 }, scene = new THREE.Scene();
  const P = criarBolsa({ ...W.entrega, SFX: INERTE, scene, Structures, showBanner() {}, centerMsg: x => falas.push(x), getGun: () => arsenal[0], updateAmmoHUD() {}, updateInvHUD() {}, updateArmorHUD() {}, player, inventory, arsenal,
    addScore: n => { G.pts += n; }, ganhar: l => ganhos.push(...l.map(([k]) => k)), avisar: a => avisos.push(a), liberarArma: i => (arsenal[i].locked ? (arsenal[i].locked = false, arsenal[i].name) : '') });
  const fachos = []; const farol = P.farol; P.farol = (k, pos, a) => { fachos.push(!!pos); return farol(k, pos, a); };
  const J = criarJogo({ ...W.entrega, SFX: INERTE, scene, csmMat: o => new THREE.MeshStandardMaterial(o), Structures, ui: { prompt, invList: el() }, centerMsg: x => falas.push(x), arsenal, unlockWeapon() {}, updateInvHUD() {}, state: {}, keys, justPressed, player, inventory,
    Car: { nearest: () => ({ d: 99 }) }, Heli: { group: { position: new THREE.Vector3(9e3, 0, 9e3) } }, tryToggleCar() {}, usar: () => 'E', Pickups: P });
  spot.trancado = () => (G.falta ? `BAÚ TRANCADO · FALTAM ${G.falta}` : ''); spot.saque = () => saqueDaMansao({ arsenal, inventory });
  let t = 0;
  const passar = (s, tecla = false) => { for (let i = 0, n = Math.max(1, Math.round(s / DT)); i < n; i++) { if (tecla && !keys.KeyE) justPressed.add('KeyE'); keys.KeyE = tecla; t += DT; J.update(DT, t); P.update(DT, t); justPressed.clear(); } };
  /* ao lado dele, de pé no piso da sala */
  const livre = (x, z) => { const q = { x, y: spot.y, z }; W.entrega.collide(q, 0.42, 1.7); return Math.hypot(q.x - x, q.z - z) < 0.02 && Math.abs(W.entrega.groundAt(x, z, spot.y + 0.3) - spot.y) < 0.1; };
  const a = [...Array(24)].map((_, i) => i * Math.PI / 12).find(a => livre(spot.x + Math.sin(a) * 1.3, spot.z + Math.cos(a) * 1.3));
  player.pos.set(spot.x + Math.sin(a) * 1.3, spot.y, spot.z + Math.cos(a) * 1.3); passar(0.1);
  return { spot, G, J, P, player, inventory, arsenal, falas, avisos, ganhos, fachos, prompt, passar, usar: () => { passar(0.1, true); passar(0.1); }, tela: () => (prompt.style.opacity === '0' ? '' : prompt.innerHTML) };
}

describe('trancado, ele não convida', () => {
  it('diz quantos faltam, sem tecla e sem acender o USAR; apertar assim mesmo responde como se abre', () => {
    const c = cena({ falta: 12 });
    assert.equal(c.tela(), 'BAÚ TRANCADO · FALTAM 12'); assert.notEqual(c.prompt.style.opacity, '1', "com '1' a caixa recebe o dedo"); assert.equal(c.J.podeUsar(), false, 'é o que acende o botão USAR no celular');
    assert.equal(c.fachos.at(-1), false, 'o facho dourado chama para um baú que não abre');
    c.usar(); assert.equal(c.spot.cheio, true); assert.match(c.falas.at(-1), /trancado.*domine o morro/i);
    c.G.falta = 3; c.passar(0.1); assert.equal(c.tela(), 'BAÚ TRANCADO · FALTAM 3');
  });
  it('dominado o morro, na mesma hora ele convida e o facho acende', () => {
    const c = cena({ falta: 1 }); c.G.falta = 0; c.passar(0.1);
    assert.match(c.tela(), /^<b>E<\/b> .*ABRIR BAÚ$/); assert.equal(c.prompt.style.opacity, '1'); assert.equal(c.J.podeUsar(), true); assert.equal(c.fachos.at(-1), true);
  });
});

/* medido no headset emulado: o letreiro sobre o baú trancado saía verde e com o X, a mesma cara de "ABRIR BAÚ" */
describe('no headset, o letreiro em cima do baú', () => {
  /* o que foi pintado na placa, com a cor de cada texto, e a cor do anel no chão */
  function headset(c) {
    let pintado = [];
    const papel = { clearRect() { pintado = []; }, fillRect() {}, beginPath() {}, arc() {}, fill() {}, fillText(t) { pintado.push(`${t} ${this.fillStyle}`); } };
    const scene = new THREE.Scene(), win = { document: { createElement: () => ({ getContext: () => papel }) } };
    const X = criarLetreiro({ THREE, scene, player: c.player, state: {}, heightAt: W.entrega.heightAt, Structures: { chestSpots: [c.spot] }, arsenal: c.arsenal, win, despachar: false, verboDoBau: c.J.verboDoBau });
    return { ver() { c.passar(0.1); X.update({ dt: DT }); const anel = scene.getObjectByName('xrInteracaoMarcador').children.find(o => o.geometry.type === 'RingGeometry'); return [pintado, anel.material.color.getHexString()]; } };
  }
  const longe = c => { c.player.pos.x += 5; };

  it('trancado: diz quantos faltam, em laranja e sem o X, ao lado dele e de longe', () => {
    const c = cena({ falta: 12 }), H = headset(c), so = n => [[`BAÚ TRANCADO · FALTAM ${n} #ffd7a0`], 'ffb347'];
    assert.deepEqual(H.ver(), so(12)); c.G.falta = 3; assert.deepEqual(H.ver(), so(3)); longe(c); assert.deepEqual(H.ver(), so(3));
  });
  it('dominado o morro: verde e com o X; de longe, pede para chegar perto', () => {
    const c = cena(), H = headset(c);
    assert.deepEqual(H.ver(), [['X #0b1420', 'ABRIR BAÚ #9dffb8'], '5ce27a']); longe(c); assert.deepEqual(H.ver(), [['ABRIR BAÚ (aproxime-se) #ffd7a0'], 'ffb347']);
  });
});

describe('o saque de quem dominou o morro', () => {
  const reservas = c => c.arsenal.map(w => w.reserve);
  it('bolsa vazia: colete pesado, kits e granadas no máximo, munição em todas as armas, a BAZUCA aberta, e um aviso com nome', () => {
    const c = cena(); c.usar(); c.passar(4);
    assert.equal(c.spot.cheio, false, 'cenário: não abriu');
    assert.deepEqual([c.player.armor, c.inventory.medkits, c.inventory.nades], [150, 3, 5]);
    assert.equal(c.arsenal[3].locked, false, 'a bazuca continua trancada'); assert.deepEqual(c.arsenal.map(w => w.locked).slice(4), [true, true, true], 'abriu arma que é de outro prêmio ou de segredo');
    const r = reservas(c); assert.ok(r[0] >= 120 && r[1] >= 24 && r[2] >= 32 && r[3] >= 4, `reservas ${r}`); assert.deepEqual(r.slice(4), [0, 0, 0]);
    assert.equal(c.avisos.length, 1); assert.equal(c.avisos[0].titulo, 'TESOURO DO MORRO'); assert.match(c.avisos[0].sub, /BAZUCA/); assert.ok(c.G.pts >= 1000);
    assert.equal(c.P.actives().filter(p => p.premio).length, 0, 'sobrou prêmio no chão');
  });
  it('na segunda vitória, com a BAZUCA já aberta: oito foguetes e o dobro da munição, ditos no aviso', () => {
    const c = cena(); c.usar(); c.passar(4); const antes = reservas(c), pts = c.G.pts;
    c.J.recomecar(); c.passar(0.1); c.usar(); c.passar(4); const veio = reservas(c).map((n, i) => n - antes[i]);
    assert.ok(veio[0] >= 240 && veio[1] >= 48 && veio[2] >= 64 && veio[3] === 8, `ganhou ${veio}`); assert.match(c.avisos.at(-1).sub, /\+8 foguetes/); assert.ok(c.G.pts - pts >= 3000);
  });
  it('uma vez por conquista: dez minutos depois ele não se encheu de novo', () => {
    const c = cena(); c.usar(); c.passar(2); for (let i = 0; i < 60; i++) c.passar(10);
    assert.equal(c.spot.cheio, false, 'encheu sozinho: 3 000 pontos e oito foguetes a cada cinco minutos');
  });
  it('de bolsa cheia nada fica no chão nem se perde', () => {
    const c = cena({ bolsa: { medkits: 3, nades: 5 }, vida: 100 }); c.player.armor = c.player.armorMax = 150;
    c.usar(); c.passar(16); assert.equal(c.P.actives().filter(p => p.premio).length, 0); assert.ok(c.G.pts > 1000, 'o que não coube virou nada');
  });
});
