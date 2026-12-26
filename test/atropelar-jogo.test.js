/* ================================================================
   ATROPELAR NA TELA: a fiação de js/atropelar.js no laço do game.js.
   O buggy dirigido encosta o para-choque num soldado e num bicho de verdade
   (Enemies.list, extraTargets) e o que se mede é a vida e a pose deles.
   A conta (lataria, dano pela velocidade) está em test/atropelar.test.js.
   ÂNCORA: a caixa desenhada do carro (Box3 do grupo, no referencial dele):
   depois do golpe o corpo tem de estar fora dela.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('atropelar no jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29443 }); });
  after(async () => { if (h) await h.close(); });

  /* põe o buggy dirigido em (x, z) olhando para +X a `kmh`, o alvo 0,25 m à frente da caixa desenhada, e roda `n` quadros */
  const atropela = `window.atropela = (alvo, kmh, n) => {
    const { G, MP } = window.QA, T = MP.THREE;
    const v = G.Car.vehicles.find(c => c.cfg.name === 'BUGGY'), b = v.chassisBody;
    const x = 40, z = 40, y = MP.groundAt(x, z, 999);
    window.QA.reset(x - 3, z);
    b.position.set(x, y + 0.6, z); b.quaternion.set(0, 0, 0, 1); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.wakeUp();
    window.QA.tick(30);
    G.player.pos.set(x, y, z + 1.6);
    if (!G.state.driving) G.tryToggleCar();
    const caixa = new T.Box3().setFromObject(v.group), frente = caixa.max.x;
    alvo.group.position.set(frente + 0.25, MP.groundAt(frente + 0.25, b.position.z, 999), b.position.z);
    b.velocity.set(kmh / 3.6, 0, 0);
    const antes = { vida: alvo.health ?? alvo.hp, x: alvo.group.position.x };
    for (let i = 0; i < n; i++) { b.velocity.x = Math.max(b.velocity.x, kmh / 3.6 * 0.9); window.QA.tick(1); }
    const caixa2 = new T.Box3().setFromObject(v.group), p = alvo.group.position;
    const dentro = p.x > caixa2.min.x - 0.2 && p.x < caixa2.max.x + 0.2 && p.z > caixa2.min.z - 0.2 && p.z < caixa2.max.z + 0.2;
    const out = { dirigindo: G.state.driving, antes, vida: alvo.health ?? alvo.hp, vivo: alvo.alive, dentro, frente, px: p.x, carro: caixa2.max.x };
    if (G.state.driving) G.tryToggleCar(true);
    return out;
  };`;

  it('soldado: a 14 km/h leva golpe sem morrer e sai da frente; a 40 km/h morre', async () => {
    await h.page.evaluate(atropela);
    const r = await h.play(() => {
      const { G } = window.QA;
      const e = G.Enemies.list.find(x => x.alive && !x.plan) || G.Enemies.list[0];
      for (const o of G.Enemies.list) if (o !== e) o.alive = false;
      e.alive = true; e.health = 100; e.colete = 0;
      const devagar = window.atropela(e, 14, 6);
      e.alive = true; e.health = 100; e.colete = 0;
      const rapido = window.atropela(e, 40, 6);
      return { devagar, rapido };
    });
    console.log(`      14 km/h: vida ${r.devagar.antes.vida} → ${r.devagar.vida}, vivo ${r.devagar.vivo}; 40 km/h: vivo ${r.rapido.vivo}`);
    assert.equal(r.devagar.dirigindo, true, 'cenário: não embarcou');
    assert.ok(r.devagar.vivo && r.devagar.vida < 100 && r.devagar.vida > 0, `a 14 km/h: ${JSON.stringify(r.devagar)}`);
    assert.equal(r.devagar.dentro, false, `o soldado ficou dentro do carro: ${JSON.stringify(r.devagar)}`);
    assert.equal(r.rapido.vivo, false, `a 40 km/h o soldado sobreviveu: ${JSON.stringify(r.rapido)}`);
  });

  it('bicho (extraTargets) a 40 km/h: morre atropelado', async () => {
    await h.page.evaluate(atropela);
    const r = await h.play(() => {
      const { G } = window.QA, a = G.Animals.list[0];
      a.alive = true; a.enabled = true; a.hp = 40;
      return window.atropela(a, 40, 6);
    });
    assert.equal(r.dirigindo, true);
    assert.equal(r.vivo, false, `o bicho sobreviveu: ${JSON.stringify(r)}`);
  });
});
