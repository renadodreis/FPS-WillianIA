/* ================================================================
   O SOM DOS BICHOS NO JOGO — quem chama o quê, medido no js/animals.js
   de verdade (Node), com o SFX trocado por um espião que só anota.

   "O vira-lata late em silêncio": o animals.js chamava SFX.latido,
   SFX.cacarejo e SFX.ganido, que não existiam; o lobo rosnava com o
   gemido de zumbi. O som renderizado é medido em test/som-bichos.test.js;
   aqui, que cada bicho fala na hora certa e UMA vez por motivo.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { importar, randMeio } = require('./helpers/pve-mundo');

const DT = 1 / 60;
let THREE, U, createAnimals;
before(async () => {
  THREE = await import('three'); U = await importar('utils.js');
  ({ createAnimals } = await importar('animals.js'));
});

function cena({ paradas = null } = {}) {
  const sons = [];
  const SFX = new Proxy({}, { get: (_, nome) => (pos, s) => { sons.push({ nome, t, x: pos && pos.x, z: pos && pos.z, s }); return true; } });
  const player = { pos: new THREE.Vector3(9999, 0, 9999), dead: false, crouchT: 0, health: 100, armor: 0 };
  const A = createAnimals({ clamp: U.clamp, rand: randMeio, TAU: U.TAU, heightAt: () => 0, slopeAt: () => 0, WATER_LEVEL: -50,
    CITY: { x: 9999, z: 9999 }, scene: new THREE.Scene(), csmMat: m => m, addScore() {}, player, playerDamage() {},
    extraTargets: [], Pickups: { spawn() {} }, Structures: { segBlocked: () => false, collide() {}, walls: [] }, obstaclesNear: () => [],
    SFX, state: { flying: false }, estrada: null, lastShotInfo: { pos: new THREE.Vector3(), t: -99 }, carros: [], paradas });
  A.todos.forEach((a, i) => { if (a.bando) return; a.group.position.set(-6000 + i * 40, 0, -6000); a.alive = false; a.deadT = 1e9; a.voltaEm = 1e12; });
  let t = 0;
  const viver = (a, x, z, yaw = 0) => { a.alive = true; a.deadT = 0; a.hp = a.E.vida; a.group.position.set(x, 0, z); a.yaw = yaw; a.pausa = 0; return a; };
  const rodar = (s, cada) => { for (let i = 0, n = Math.round(s / DT); i < n; i++) { t += DT; A.update(DT, t); if (cada) cada(t); } };
  const de = nome => sons.filter(x => x.nome === nome);
  return { A, player, sons, de, viver, rodar };
}

describe('som dos bichos no jogo', () => {
  it('o vira-lata late para quem chega, na posição dele, em ritmo de latido', () => {
    const C = cena({ paradas: [{ tipo: 'posto', x: 0, z: 0, y: 0, hx: 10, hz: 10 }] });
    const c = C.A.miudos.find(b => b.especie === 'cachorro');
    assert.ok(c, 'cenário: a parada não ganhou cachorro');
    c.bravo = false;
    C.player.pos.set(c.group.position.x + 12, 0, c.group.position.z);
    C.rodar(6);
    const l = C.de('latido');
    assert.ok(l.length >= 4, `o cão a 12 m latiu ${l.length} vezes em 6 s`);
    for (const x of l) assert.ok(Math.hypot(x.x - c.group.position.x, x.z - c.group.position.z) < 4, 'latido longe do cão');
    for (let i = 1; i < l.length; i++) assert.ok(l[i].t - l[i - 1].t >= 0.44, `dois latidos a ${(l[i].t - l[i - 1].t).toFixed(2)} s`);
    assert.ok(Math.abs(l[0].s - c.size) < 1e-9, 'o latido não leva o tamanho do cão');
  });

  it('a galinha assustada cacareja', () => {
    const C = cena({ paradas: [{ tipo: 'celeiro', x: 0, z: 0, y: 0, hx: 10, hz: 10 }] });
    const g = C.A.miudos.find(b => b.especie === 'galinha');
    assert.ok(g, 'cenário: a parada não ganhou galinha');
    C.player.pos.set(g.group.position.x + 25, 0, g.group.position.z);
    C.rodar(1);
    g.damage(1, g.group.position, new THREE.Vector3(1, 0, 0), false);
    C.rodar(1);
    assert.ok(C.de('cacarejo').length >= 1, 'a galinha baleada fugiu calada');
  });

  it('cão baleado gane UMA vez por tiro (no laço da fuga ele repetia a cada quadro)', () => {
    const C = cena({ paradas: [{ tipo: 'posto', x: 0, z: 0, y: 0, hx: 10, hz: 10 }] });
    const c = C.A.miudos.find(b => b.especie === 'cachorro');
    c.bravo = false;
    C.player.pos.set(c.group.position.x + 20, 0, c.group.position.z);
    C.rodar(0.5);
    c.damage(5, c.group.position, new THREE.Vector3(-1, 0, 0), false);
    C.rodar(2);
    c.damage(5, c.group.position, new THREE.Vector3(-1, 0, 0), false);
    C.rodar(2);
    assert.equal(C.de('ganido').length, 2);
  });

  it('o lobo rosna antes do bote e o bote tem som próprio, não o gemido de zumbi', () => {
    const C = cena();
    const a = C.viver(C.A.todos.find(b => b.especie === 'lobo'), 30, 0, -Math.PI / 2);
    C.player.pos.set(0, 0, 0);
    C.rodar(0.5);
    a.damage(10, a.group.position, new THREE.Vector3(1, 0, 0), false);
    C.rodar(20);
    const r = C.de('rosnado'), b = C.de('bote');
    assert.ok(r.length >= 1, 'o lobo veio calado');
    assert.ok(b.length >= 1, 'a mordida saiu sem som');
    assert.ok(r[0].t < b[0].t, 'o bote veio antes do rosnado');
    assert.equal(C.de('groan').length, 0, 'o lobo ainda usa o gemido de zumbi');
  });

  it('em paz, quem puxa a matilha uiva de tempos em tempos (e o resto não)', () => {
    const C = cena();
    const lobos = C.A.todos.filter(b => b.especie === 'lobo');
    lobos.forEach((a, i) => C.viver(a, 200 + i * 6, 0));
    C.player.pos.set(0, 0, 0);
    C.rodar(150);
    const u = C.de('uivo');
    assert.ok(u.length >= 2 && u.length <= 12, `${u.length} uivos em 150 s`);
    for (let i = 1; i < u.length; i++) if (u[i].x === u[i - 1].x) assert.ok(u[i].t - u[i - 1].t >= 44);
  });
});
