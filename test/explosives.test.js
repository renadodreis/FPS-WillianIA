'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');

describe('Explosivos — cobertura e alvos PvE', () => {
  it('bazuca detona ao atingir animal/esqueleto do registro de alvos', async () => {
    const oldWindow = global.window;
    global.window = {};
    try {
      const { createRockets } = await import('../js/rockets.js');
      let explosions = 0;
      const target = {
        alive: true, enabled: true,
        pos: () => new THREE.Vector3(3.4, 0, 0),
      };
      const rockets = createRockets({
        rand: (lo, hi) => (lo + hi) / 2,
        _v1: new THREE.Vector3(), _v2: new THREE.Vector3(),
        heightAt: () => -100,
        FX: { spawnParticle() {} }, scene: new THREE.Scene(),
        Structures: { segBlocked: () => false },
        player: { pos: new THREE.Vector3(100, 0, 100) },
        Enemies: { list: [] }, Grenades: { explode() { explosions++; } },
        Boss: { alive: false }, Bosses: [], extraTargets: [target],
      });
      rockets.fire(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0));
      rockets.update(0.1, 0.1);
      assert.equal(explosions, 1, 'foguete atravessou o alvo PvE sem detonar');
    } finally {
      global.window = oldWindow;
    }
  });

  it('onda de choque não empurra o carro através de parede', async () => {
    const oldWindow = global.window;
    global.window = {};
    try {
      const { createGrenades } = await import('../js/grenades.js');
      const makeCase = blocked => {
        const impulses = [];
        const grenades = createGrenades({
          clamp: (v, a, b) => Math.min(b, Math.max(a, v)),
          rand: (lo, hi) => (lo + hi) / 2,
          _v1: new THREE.Vector3(),
          heightAt: () => -100, terrainNormal: () => {},
          rayBlockedAt: () => (blocked ? 0.5 : Infinity),
          SFX: { explosion() {}, throwNade() {}, bounce() {} },
          FX: { spawnParticle() {} },
          scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
          updateInvHUD() {}, state: {},
          player: { pos: new THREE.Vector3(100, 0, 100), vel: new THREE.Vector3() },
          playerDamage() {}, addTrauma() {}, recoil: { kickRot: 0 },
          inventory: { nades: 0 },
          Car: { chassisBody: { position: { x: 5, y: 0, z: 0 }, wakeUp() {}, applyImpulse: v => impulses.push(v) } },
          Enemies: { list: [] }, Bosses: [], extraTargets: [], groundAt: () => -100,
        });
        grenades.explode(new THREE.Vector3(0, 0, 0));
        return impulses;
      };
      assert.equal(makeCase(true).length, 0, 'onda de choque empurrou o carro através da parede');
      assert.equal(makeCase(false).length, 1, 'carro em campo aberto não sentiu a explosão');
    } finally {
      global.window = oldWindow;
    }
  });

  it('bazuca posiciona a explosão antes da face da parede', async () => {
    const oldWindow = global.window;
    global.window = {};
    try {
      const { createRockets } = await import('../js/rockets.js');
      let explosionX = null;
      const rockets = createRockets({
        rand: (lo, hi) => (lo + hi) / 2,
        _v1: new THREE.Vector3(), _v2: new THREE.Vector3(),
        heightAt: () => -100,
        FX: { spawnParticle() {} }, scene: new THREE.Scene(),
        Structures: { segBlocked: () => true, rayHit: () => 1 },
        player: { pos: new THREE.Vector3(100, 0, 100) },
        Enemies: { list: [] }, Grenades: { explode(p) { explosionX = p.x; } },
        Boss: { alive: false }, Bosses: [], extraTargets: [],
      });
      rockets.fire(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0));
      rockets.update(0.1, 0.1);
      assert.ok(explosionX !== null, 'parede não detonou a bazuca');
      assert.ok(explosionX <= 1,
        `explosão nasceu depois da parede (x=${explosionX})`);
    } finally {
      global.window = oldWindow;
    }
  });

  /* O DEFEITO (test/veiculo-vida-jogo, 2026-12-24): a bazuca dava 51 de dano em
     quem estava ATRÁS do caminhão inteiro, conforme onde caía o passo de 28 cm
     do foguete. Aqui o foguete e a explosão DE VERDADE contra a caixa de
     verdade, com o caminhão inclinado como nas encostas do mapa e o tiro
     saindo de 400 distâncias. Sem o conserto, 457 dos 1 600 tiros passam (a 15°,
     todos). */
  it('o caminhão inteiro cobre quem está atrás dele, de qualquer distância e inclinação', async () => {
    const oldWindow = global.window;
    global.window = {};
    try {
      const { createRockets } = await import('../js/rockets.js');
      const { createGrenades } = await import('../js/grenades.js');
      const { raioNaFrota } = await import('../js/veiculo-vida.js');
      const vaza = [];
      let tiros = 0, abertos = 0;
      for (const graus of [0, 3.3, 8, 15]) {
        const caminhao = { tipo: 'caminhao', inteiro: true, pose: { x: 0, y: 0, z: 0,
          q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(graus)) } };
        const reta = (o, d, max) => { const h = raioNaFrota(o, d, max, [caminhao]); return h ? h.t : Infinity; };
        const feridos = [];
        const alvo = { alive: true, enabled: true, pos: () => new THREE.Vector3(0.6, 0, -4.2), damage: d => feridos.push(d) };
        const comum = { rand: (a, b) => (a + b) / 2, _v1: new THREE.Vector3(), _v2: new THREE.Vector3(), heightAt: () => -100,
          FX: { spawnParticle() {} }, scene: new THREE.Scene(), player: { pos: new THREE.Vector3(0, 0, 60), vel: new THREE.Vector3() },
          Enemies: { list: [] }, Bosses: [], extraTargets: [alvo] };
        const Grenades = createGrenades({ ...comum, clamp: THREE.MathUtils.clamp, terrainNormal() {}, rayBlockedAt: reta,
          SFX: { explosion() {} }, camera: new THREE.PerspectiveCamera(), updateInvHUD() {}, state: {}, playerDamage() {}, addTrauma() {},
          recoil: {}, inventory: {}, groundAt: () => -100,
          Car: { chassisBody: { position: { x: 99, y: 0, z: 0 }, wakeUp() {}, applyImpulse() {} } } });
        const Rockets = createRockets({ ...comum, Grenades, Boss: { alive: false }, extraTargets: [],
          Structures: { rayHit: reta, segBlocked: (a, b) => { const d = b.clone().sub(a), L = d.length(); return reta(a, d.normalize(), L) < L; } } });
        const atirar = z => {
          feridos.length = 0;
          const de = new THREE.Vector3(-0.8, 0.9, z);
          Rockets.fire(de, new THREE.Vector3(0.2, 0.6, 0).sub(de).normalize());
          for (let k = 0; k < 40; k++) Rockets.update(1 / 60, 0);
          return feridos.length;
        };
        for (let i = 0; i < 400; i++) { tiros++; if (atirar(9 + i * 0.00141)) vaza.push(`${graus}° a ${(9 + i * 0.00141).toFixed(3)} m`); }
        caminhao.inteiro = false;            // controle: sem o caminhão o mesmo alvo é ferido
        Grenades.explode(new THREE.Vector3(0, 0.6, 1.1)); abertos += feridos.length;
      }
      assert.ok(abertos >= 4, `controle: sem o caminhão só ${abertos} de 4 explosões feriram o alvo`);
      assert.deepEqual(vaza.slice(0, 8), [], `${vaza.length} de ${tiros} foguetes feriram através do caminhão`);
    } finally {
      global.window = oldWindow;
    }
  });

  it('explosão embaixo de uma laje fina não fere o andar de cima', async () => {
    const { origemDoEstilhaco, SOBE } = await import('../js/estilhaco.js');
    const laje = 0.05;                       // o teto está a 5 cm do ponto da explosão
    const o = origemDoEstilhaco({ x: 1, y: 2, z: 3 }, {}, (p, d, max) => (laje < max ? laje : Infinity));
    assert.ok(o.y < 2 + laje, `a origem foi para ${o.y}, além do teto em ${2 + laje}`);
    assert.equal(origemDoEstilhaco({ x: 1, y: 2, z: 3 }, {}, () => Infinity).y, 2 + SOBE);
  });
});
