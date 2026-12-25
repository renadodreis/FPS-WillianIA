/* ================================================================
   BAZUCA LETAL — palavras do dono: "amplie raio/dano em área (deve ser
   altamente letal contra humanos, muito eficaz contra robôs)".

   Tudo DE VERDADE em Node: os soldados de js/enemies.js (o `damage()` deles,
   com a placa e o reator do robô), a explosão de js/grenades.js e o foguete
   de js/rockets.js com as esferas de acerto de js/corpo.js — as mesmas da
   bala. Nada do dano é copiado para cá: o teste só conta quem caiu.
   O que a régua cobra (briefing da frente, aceite 3): todo humano morre a
   ≤ 4 m, o robô no acerto direto ou a ≤ 3 m; roda de 8 a 3,5 m, 7 mortos;
   o Dono do Morro em 2 a 3 foguetes.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { praca } = require('./helpers/tiroteio-node');
const { importar } = require('./helpers/pve-mundo');

const nada = () => {};
async function palco(planos) {
  const P = await praca(planos.length, { planos, sabem: false });
  const { createGrenades } = await importar('grenades.js');
  const { createRockets } = await importar('rockets.js');
  const { criarCorpo } = await importar('corpo.js');
  const { THREE } = P;
  P.E.list.forEach((e, i) => {
    const pl = planos[i];
    e.group.position.set(pl.x, 0, pl.z);
    e.yaw = e.passo.yaw = pl.yaw; e.group.rotation.y = pl.yaw;
    e.group.updateMatrixWorld(true);
  });
  global.window = global.window || {};
  const G = createGrenades({
    clamp: (v, a, b) => Math.min(b, Math.max(a, v)), rand: (a, b) => (a + b) / 2, _v1: new THREE.Vector3(),
    heightAt: () => -100, groundAt: () => -100, terrainNormal: nada, rayBlockedAt: () => Infinity,
    SFX: { explosion: nada, throwNade: nada, bounce: nada }, FX: { spawnParticle: nada }, scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(), updateInvHUD: nada, state: {}, player: { pos: new THREE.Vector3(500, 0, 500), vel: new THREE.Vector3() },
    playerDamage: nada, addTrauma: nada, recoil: { kickRot: 0 }, inventory: { nades: 0 },
    Car: { chassisBody: { position: { x: 900, y: 0, z: 900 }, wakeUp: nada, applyImpulse: nada } },
    Enemies: P.E, Bosses: [], extraTargets: [],
  });
  const R = createRockets({
    rand: (a, b) => (a + b) / 2, _v1: new THREE.Vector3(), _v2: new THREE.Vector3(), heightAt: () => -100, FX: { spawnParticle: nada },
    scene: new THREE.Scene(), Structures: { segBlocked: () => false, rayHit: () => Infinity }, player: { pos: new THREE.Vector3() },
    Enemies: P.E, Grenades: G, Boss: { alive: false }, Bosses: [], extraTargets: [], Corpo: criarCorpo(THREE),
  });
  return { P, G, R, THREE };
}
/* a roda: alvo i no ângulo i/n, olhando para o centro (ou de costas) */
function roda(tipos, r) {
  return tipos.map((t, i) => {
    const a = i / tipos.length * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const yaw = Math.atan2(-x, -z) + (t.costas ? Math.PI : 0);
    return { x, z, yaw, tipo: t.pesado ? 'pesado' : 'soldado', placa: t.placa || 0, volta: false, saque: false, vida: t.vida, suit: t.suit };
  });
}
const SOLDADO = {}, COLETE = { placa: 40 }, EXEC = { suit: true }, ROBO = { pesado: true }, ROBO_COSTAS = { pesado: true, costas: true };

describe('bazuca contra a tropa de verdade (js/enemies.js)', () => {
  it('roda de 8 (4 soldados, 2 de colete, 2 robôs, um de costas): mortos por raio', async () => {
    const tipos = [SOLDADO, SOLDADO, SOLDADO, SOLDADO, COLETE, COLETE, ROBO, ROBO_COSTAS];
    const mortos = {};
    for (const r of [1.5, 2.5, 3.5, 4.5, 6]) {
      const { P, G, THREE } = await palco(roda(tipos, r));
      G.explode(new THREE.Vector3(0, 0.05, 0), 'BAZUCA');
      mortos[r] = P.E.list.filter(e => !e.alive).length;
    }
    assert.equal(mortos[3.5], 7, `roda a 3,5 m: ${JSON.stringify(mortos)}`);
    assert.equal(mortos[1.5], 8);
    assert.equal(mortos[2.5], 8);
    assert.ok(mortos[4.5] >= 6, `a 4,5 m os humanos ainda caem: ${mortos[4.5]}`);
  });

  it('todo humano morre a 4 m; robô de frente a 3 m', async () => {
    const humanos = await palco(roda([SOLDADO, COLETE, EXEC, SOLDADO, COLETE, EXEC], 4));
    humanos.G.explode(new humanos.THREE.Vector3(0, 0.05, 0), 'BAZUCA');
    assert.deepEqual(humanos.P.E.list.map(e => e.alive), [false, false, false, false, false, false],
      `vida que sobrou: ${humanos.P.E.list.map(e => Math.round(e.health))}`);
    const robos = await palco(roda([ROBO, ROBO, ROBO], 3));
    robos.G.explode(new robos.THREE.Vector3(0, 0.05, 0), 'BAZUCA');
    assert.equal(robos.P.E.list.filter(e => e.alive).length, 0, `robô a 3 m: ${robos.P.E.list.map(e => Math.round(e.health))}`);
  });

  it('a granada continua a mesma: a 3,5 m ninguém do colete pra cima cai', async () => {
    const { P, G, THREE } = await palco(roda([COLETE, EXEC, ROBO], 3.5));
    G.explode(new THREE.Vector3(0, 0.05, 0), 'GRANADA');
    assert.equal(P.E.list.filter(e => e.alive).length, 3, `vida: ${P.E.list.map(e => Math.round(e.health))}`);
  });

  it('foguete mirado no peito e na cabeça do robô estoura NELE e mata, de 8 a 33 m', async () => {
    for (const d of [8, 15, 25, 33]) for (const y of [1.1, 1.75]) {
      const { P, R, THREE } = await palco([{ x: d, z: 0, yaw: Math.PI / 2, tipo: 'pesado', volta: false, saque: false }]);
      const e = P.E.list[0];
      R.fire(new THREE.Vector3(0, y, 0), new THREE.Vector3(1, 0, 0));
      for (let i = 0; i < 120 && e.alive; i++) R.update(1 / 60);
      assert.equal(e.alive, false, `robô a ${d} m mirado a ${y} m: sobrou ${Math.round(e.health)}`);
    }
  });

  it('Dono do Morro (1 400 + 300 de placa): 3 foguetes no corpo, 2 na cabeça', async () => {
    const { CLASSE } = await importar('corpoforma.js');
    const chefe = { x: 12, z: 0, yaw: Math.PI / 2, tipo: 'soldado', vida: 1400, placa: 300, classe: CLASSE.CHEFE | CLASSE.BLINDAGEM, escala: 1.18, volta: false, saque: false };
    for (const [onde, y, esperado] of [['corpo', 1.1, 3], ['cabeca', 1.95, 2]]) {
      const { P, R, THREE } = await palco([chefe]);
      const e = P.E.list[0];
      let n = 0;
      while (e.alive && n < 8) {
        R.fire(new THREE.Vector3(0, y, 0), new THREE.Vector3(1, 0, 0)); n++;
        for (let i = 0; i < 60; i++) R.update(1 / 60);
      }
      assert.equal(n, esperado, `chefe no(a) ${onde}: ${n} foguetes`);
    }
  });
});
