'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('Ataques autônomos — direção e cobertura', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  const PORT = 3185;
  before(async () => { h = await bootGame({ port: PORT }); });
  after(async () => { if (h) await h.close(); });

  it('cano do soldado aponta para o alvo durante a rajada', async () => {
    const probe = await h.play(() => {
      const { G, MP } = window.QA;
      window.QA.reset(30, 30);
      const enemy = G.Enemies.list[0];
      for (const other of G.Enemies.list) other.alive = other === enemy;
      enemy.group.position.set(30, G.heightAt(30, 42), 42);
      enemy.fsm = 'ATAQUE';
      enemy.lastKnown.copy(MP.player.pos);
      enemy.burstLeft = 0; enemy.avisoAte = 0;
      enemy.nextBurst = 0;
      // o ciclo de verdade (aviso, arma ao ombro, rajada), medido em CADA quadro com clarão
      const t0 = 1e4, m = new MP.THREE.Matrix4(), gunPos = new MP.THREE.Vector3(), gunForward = new MP.THREE.Vector3(), dots = [];
      for (let i = 0; i < 360 && dots.length < 12; i++) {
        enemy.group.position.set(30, G.heightAt(30, 42), 42);
        G.Enemies.update(1 / 60, t0 + i / 60);
        if (!enemy.corpo.pose.fogo) continue;
        enemy.group.updateMatrixWorld(true);
        const target = MP.player.pos.clone(); target.y += 1.1;
        enemy.corpo.esferas();                                // pose de agora; osso 13 = arma, cano em +Z
        m.multiplyMatrices(enemy.group.matrixWorld, enemy.corpo.ossos[13]);
        gunPos.setFromMatrixPosition(m); gunForward.setFromMatrixColumn(m, 2).normalize();
        dots.push(gunForward.dot(target.sub(gunPos).normalize()));
      }
      return { pior: Math.min(...dots), n: dots.length };
    });
    assert.ok(probe.n >= 6, `só ${probe.n} quadros com clarão: a rajada não saiu`);
    assert.ok(probe.pior > 0.9, `cano fora do alvo: dot=${probe.pior.toFixed(3)}`);
  });

  it('plasma do Visitante não atravessa estrutura', async () => {
    const result = await h.play(() => {
      const { G, MP } = window.QA;
      const alien = G.Alien;
      window.QA.reset(alien.pos().x + 12, alien.pos().z);
      alien.state.alive = true;
      alien.state.active = true;
      alien.state.nextShot = 0;
      const before = MP.player.health;
      const original = G.Structures.segBlocked;
      G.Structures.segBlocked = () => true;
      window.__BR_alien = true;
      for (let i = 0; i < 600; i++) window.QA.tick(1);
      G.Structures.segBlocked = original;
      window.__BR_alien = false;
      return { before, after: MP.player.health };
    });
    assert.ok(result.after >= result.before - 0.1,
      `plasma atravessou parede: ${result.before} → ${result.after}`);
  });

  it('Visitante não pisca nem persegue através de uma estrutura', async () => {
    const moved = await h.play(() => {
      const { G, MP } = window.QA;
      const alien = G.Alien;
      window.__BR_alien = true;
      alien.state.alive = true;
      alien.state.active = true;
      alien.state.blinkT = 0;
      MP.player.dead = false;
      MP.player.pos.set(alien.pos().x + 12, alien.pos().y, alien.pos().z);
      const before = alien.pos().clone();
      const original = G.Structures.segBlocked;
      G.Structures.segBlocked = () => true;
      try {
        alien.update(0.1, 1);
      } finally {
        G.Structures.segBlocked = original;
        window.__BR_alien = false;
      }
      return Math.hypot(before.x - alien.pos().x, before.z - alien.pos().z);
    });
    assert.ok(moved < 0.05, `Visitante atravessou a estrutura (${moved.toFixed(2)}m)`);
  });

  it('orbe do Colosso não atravessa estrutura', async () => {
    const result = await h.play(() => {
      const { G, MP } = window.QA;
      const boss = G.Boss;
      window.__BR_alien = false;
      window.QA.reset(boss.pos().x + 20, boss.pos().z);
      boss.state.alive = true;
      boss.state.active = true;
      boss.state.nextVolley = 0;
      boss.state.nextOrb = 0;
      const before = MP.player.health;
      const original = G.Structures.segBlocked;
      G.Structures.segBlocked = () => true;
      for (let i = 0; i < 180; i++) boss.update(1 / 60, i / 60);
      G.Structures.segBlocked = original;
      return { before, after: MP.player.health };
    });
    assert.ok(result.after >= result.before - 0.1,
      `orbe atravessou parede: ${result.before} → ${result.after}`);
  });

  it('pisão do Colosso não causa dano através de estrutura', async () => {
    const result = await h.play(() => {
      const { G, MP } = window.QA;
      const boss = G.Boss;
      window.__BR_alien = false;
      window.QA.reset(boss.pos().x + 3, boss.pos().z);
      const P = MP.player;
      P.health = 100; P.armor = 0; P.invulnUntil = 0; P.dead = false;
      boss.state.alive = true;
      boss.state.active = true;
      boss.state.stompT = 0;
      boss.state.stompHit = false;
      const before = P.health;
      const original = G.Structures.segBlocked;
      G.Structures.segBlocked = () => true;
      try {
        for (let i = 0; i < 80; i++) boss.update(1 / 60, i / 60);
      } finally {
        G.Structures.segBlocked = original;
      }
      return { before, after: P.health };
    });
    assert.equal(result.after, result.before,
      `pisão atravessou parede: ${result.before} → ${result.after}`);
  });
});
