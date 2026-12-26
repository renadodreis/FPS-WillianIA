/* ================================================================
   CARRO VIRADO DESVIRA; DEBAIXO D'ÁGUA O MOTOR MORRE (js/fisicacarro.js,
   js/car.js), no laço real do jogo.

   ÂNCORAS: o "em pé" é o eixo de cima do GRUPO DESENHADO do carro (o que a
   tela mostra), não o corpo do cannon; a água é a lâmina WATER_LEVEL do
   relevo e o fundo do lago sai do relevo em Node (heightAt da semente).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos } = require('./helpers/piso-node.js');

describe('carro: desvira e afoga', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, W;
  before(async () => {
    W = await mundoComPisos(424242);
    h = await bootGame({ port: 29444 });
    await h.page.evaluate(() => {
      window.emPe = v => { const T = window.QA.MP.THREE; return new T.Vector3(0, 1, 0).applyQuaternion(v.group.getWorldQuaternion(new T.Quaternion())).y; };
      /* o carro `nome` parado em (x, z), girado `rola` rad em torno do próprio eixo comprido, com o motorista dentro */
      window.poe = (nome, x, z, rola) => {
        const { G, MP } = window.QA, T = MP.THREE, v = G.Car.vehicles.find(c => c.cfg.name === nome), b = v.chassisBody;
        window.QA.reset(x - 4, z);
        if (G.state.driving) G.tryToggleCar(true);
        b.position.set(x, MP.groundAt(x, z, 999) + 0.6, z);
        const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), rola).premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), 0.6));
        b.quaternion.set(q.x, q.y, q.z, q.w); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.wakeUp();
        window.QA.tick(20);
        G.player.pos.set(x, MP.groundAt(x, z + 2, 999), z + 2);
        G.tryToggleCar(true);
        return v;
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  /* entrar num carro virado já o desvirava (game.js `tryToggleCar`); o que faltava era capotar DIRIGINDO */
  it('capotado com o motorista dentro, de rodas para cima: em pé em até 2 s, no mesmo lugar e no mesmo rumo', async () => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, T = MP.THREE, v = window.poe('BUGGY', 40, 40, 0), b = v.chassisBody;
      const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI).premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), 0.6));
      b.position.y += 0.4; b.quaternion.set(q.x, q.y, q.z, q.w); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
      window.QA.tick(1);
      const dirigindo = G.state.driving, x0 = b.position.x, z0 = b.position.z, antes = window.emPe(v);
      const serie = [];
      for (let i = 0; i < 8; i++) { window.QA.tick(15); serie.push(+window.emPe(v).toFixed(3)); }
      const f = new T.Vector3(1, 0, 0).applyQuaternion(v.group.getWorldQuaternion(new T.Quaternion()));
      const out = { dirigindo, antes, serie, rumo: Math.atan2(-f.z, f.x), anda: Math.hypot(v.chassisBody.position.x - x0, v.chassisBody.position.z - z0) };
      G.tryToggleCar(true);
      return out;
    });
    console.log(`      em pé a cada 0,25 s: ${r.serie.join(' ')}; rumo ${r.rumo.toFixed(2)}, andou ${r.anda.toFixed(2)} m`);
    assert.equal(r.dirigindo, true, 'cenário: não embarcou no carro virado');
    assert.ok(r.antes < -0.9, `cenário: o carro não estava de rodas para cima (${r.antes})`);
    assert.ok(r.serie[7] > 0.95, `2 s depois o carro não está em pé: ${r.serie.join(' ')}`);
    assert.ok(Math.abs(r.rumo - 0.6) < 0.25 || Math.abs(Math.abs(r.rumo - 0.6) - Math.PI) < 0.25, `o rumo mudou: ${r.rumo.toFixed(2)}`);
    assert.ok(r.anda < 1.5, `desvirou longe: ${r.anda.toFixed(2)} m`);
  });

  it('no fundo do lago o motor morre (e avisa); no seco, com o mesmo pedal, o carro anda', async () => {
    const lago = { x: -176, z: -440 }, fundo = W.t.heightAt(lago.x, lago.z), agua = W.t.WATER_LEVEL;
    assert.ok(fundo < agua - 2, `cenário: o lago tem ${(agua - fundo).toFixed(2)} m`);
    const r = await h.play(L => {
      const { G, MP } = window.QA, mede = (x, z) => {
        const v = window.poe('BUGGY', x, z, 0), b = v.chassisBody, x0 = b.position.x, z0 = b.position.z;
        G.keys.KeyW = true; window.QA.tick(120); G.keys.KeyW = false;
        const out = { dirigindo: G.state.driving, anda: Math.hypot(b.position.x - x0, b.position.z - z0), afogado: !!v.afogado, y: b.position.y, aviso: document.getElementById('centerMsg')?.textContent || '' };
        G.tryToggleCar(true);
        return out;
      };
      return { seco: mede(40, 40), lago: mede(L.x, L.z), aguaNoJogo: MP.WATER_LEVEL };
    }, lago);
    console.log(`      2 s de pedal: no seco ${r.seco.anda.toFixed(1)} m, no lago ${r.lago.anda.toFixed(2)} m (chassi a ${r.lago.y.toFixed(2)}, água a ${agua})`);
    assert.equal(r.seco.dirigindo && r.lago.dirigindo, true, 'cenário: não embarcou');
    assert.ok(r.seco.anda > 5, `no seco o carro não andou: ${r.seco.anda.toFixed(2)} m`);
    assert.ok(r.lago.y < agua, `cenário: o chassi não está debaixo d'água (${r.lago.y.toFixed(2)})`);
    assert.equal(r.lago.afogado, true);
    assert.ok(r.lago.anda < 1, `debaixo d'água o carro andou ${r.lago.anda.toFixed(2)} m`);
  });
});
