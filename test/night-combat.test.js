'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

async function makeNight({ segBlocked = () => false, obstaclesNear = () => [] } = {}) {
  const THREE = await import('three');
  const { createNight } = await import('../js/night.js');
  const damage = [];
  const player = { pos: new THREE.Vector3(1, 0, 0), dead: false };
  const night = createNight({
    rand: () => 0,
    TAU: Math.PI * 2,
    heightAt: () => 0,
    WATER_LEVEL: -10,
    SFX: { whisper() {}, groan() {} },
    scene: new THREE.Scene(),
    csmMat: material => material,
    Structures: { segBlocked, collide() {} },
    obstaclesNear,
    addScore() {},
    addKillFeed() {},
    state: { started: false },
    player,
    playerDamage: (...args) => damage.push(args),
    extraTargets: [],
    Pickups: { drop() {} },
    Env: { nightK: 0.6 },
    MFlags: {},
  });

  function activate(ghost) {
    for (const creature of night.list) {
      creature.alive = false;
      creature.group.visible = false;
    }
    const creature = night.list.find(candidate => candidate.ghost === ghost);
    creature.alive = true;
    creature.hp = 100;
    creature.hitT = 0;
    creature.group.visible = true;
    creature.group.position.set(0, 0, 0);
    return creature;
  }

  return { night, player, damage, activate };
}

/* o golpe tem anúncio (0,35 a 0,6 s): 3 s de jogo parado ao lado bastam para levar */
function tresSegundos(night) { for (let i = 1; i <= 180; i++) night.update(1 / 60, i / 60); }

describe('Criaturas da noite — contato físico', () => {
  it('controle: sem nada no meio, zumbi e fantasma acertam quem fica parado', async () => {
    for (const ghost of [false, true]) {
      const { night, damage, activate } = await makeNight();
      activate(ghost);
      tresSegundos(night);
      assert.ok(damage.length > 0, `${ghost ? 'fantasma' : 'zumbi'} não acertou nem de perto`);
    }
  });

  it('zumbi e fantasma não acertam através de uma estrutura', async () => {
    for (const ghost of [false, true]) {
      const { night, damage, activate } = await makeNight({ segBlocked: () => true });
      activate(ghost);

      tresSegundos(night);

      assert.equal(damage.length, 0, `${ghost ? 'fantasma' : 'zumbi'} atravessou a estrutura`);
    }
  });

  it('zumbi e fantasma não acertam através de árvore ou pedra circular', async () => {
    for (const ghost of [false, true]) {
      const { night, damage, activate } = await makeNight({
        obstaclesNear: () => [{ x: 0.5, z: 0, r: 0.3 }],
      });
      activate(ghost);

      tresSegundos(night);

      assert.equal(damage.length, 0, `${ghost ? 'fantasma' : 'zumbi'} atravessou o obstáculo`);
    }
  });

  it('mantém posição e rotação finitas quando criatura e jogador têm o mesmo X/Z', async () => {
    const { night, player, activate } = await makeNight();
    const zombie = activate(false);
    player.pos.set(0, 10, 0);

    night.update(1 / 60, 0);

    assert.ok(Number.isFinite(zombie.group.position.x), 'posição X virou NaN');
    assert.ok(Number.isFinite(zombie.group.position.z), 'posição Z virou NaN');
    assert.ok(Number.isFinite(zombie.group.rotation.y), 'rotação virou NaN');
  });
});

/* Medido na página (mato, noite, 15 m, headset): com a pele clara do retrato ele
   separava 7,6 de L* do mato, contra 11,4 do boneco antigo; com 22 % da luz, 11,6. */
describe('O zumbi de longe é um vulto, e de perto tem cara', () => {
  it('pele e roupa escurecem com a distância e voltam', async () => {
    const { night, player, activate } = await makeNight(), z = activate(false), luz = () => z.corpo.tinta.g, V = {};
    for (const d of [3, 8, 15, 40, 3.5]) { player.pos.set(d, 0, 0); z.group.position.set(0, 0, 0); night.update(1 / 60, 1); V[d] = luz(); }
    assert.ok(V[15] < V[3] * 0.25 && V[40] === V[15], `a 15 m a pele tem ${(V[15] / V[3] * 100).toFixed(0)} % da luz de perto (máximo 25 %)`);
    assert.ok(V[8] > V[15] && V[8] < V[3], 'o escurecer não é gradual'); assert.equal(V[3.5], V[3], 'de perto não voltou');
  });
});
