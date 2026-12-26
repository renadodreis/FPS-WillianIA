/* ================================================================
   A EXPLOSÃO EMPURRA O CARRO — todos, não só o dirigido (js/veiculos.js
   `explosao`, que toda explosão local já chama pelo __BR_splash).
   Antes só o carro ATUAL (o último dirigido, o buggy no começo) era
   empurrado, por js/grenades.js; o caminhão parado ao lado da granada
   andava 0,02 m.
   ÂNCORA: a posição do grupo DESENHADO do carro, antes e 1 s depois, e o
   sentido (para longe do ponto da explosão, medido aqui).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('explosão empurra carro', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29448, online: false }); });
  after(async () => { if (h) await h.close(); });

  it('granada a 2 m do buggy e do caminhão parados: os dois saem para longe dela, o leve mais; a 12 m, nada', async () => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, T = MP.THREE, out = {};
      for (const [nome, d] of [['BUGGY', 2], ['CAMINHÃO MILITAR', 2], ['BUGGY', 12]]) {
        const v = G.Car.vehicles.find(c => c.cfg.name === nome), b = v.chassisBody, x = 60, z = 60;
        window.QA.reset(x - 30, z);
        b.position.set(x, MP.groundAt(x, z, 999) + 0.8, z); b.quaternion.set(0, 0, 0, 1); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.wakeUp();
        window.QA.tick(90);   // assenta e dorme
        const antes = v.group.position.clone(), lado = nome === 'BUGGY' ? 1.1 : 1.4;
        const P = new T.Vector3(x, MP.groundAt(x, z + lado + d, 999) + 0.3, z + lado + d);
        G.Grenades.explode(P, 'GRANADA');
        window.QA.tick(60);
        const depois = v.group.position, dz = depois.z - antes.z, dx = depois.x - antes.x;
        out[`${nome}@${d}`] = { anda: +Math.hypot(dx, dz).toFixed(2), paraLonge: dz < 0 };
        b.velocity.set(0, 0, 0);
      }
      return out;
    });
    console.log(`      ${JSON.stringify(r)}`);
    assert.ok(r['BUGGY@2'].anda > 0.8 && r['BUGGY@2'].paraLonge, `o buggy: ${JSON.stringify(r['BUGGY@2'])}`);
    assert.ok(r['CAMINHÃO MILITAR@2'].anda > 0.2 && r['CAMINHÃO MILITAR@2'].paraLonge, `o caminhão: ${JSON.stringify(r['CAMINHÃO MILITAR@2'])}`);
    assert.ok(r['BUGGY@2'].anda > r['CAMINHÃO MILITAR@2'].anda, 'o caminhão foi mais longe que o buggy');
    assert.ok(r['BUGGY@12'].anda < 0.1, `a 12 m o buggy andou ${r['BUGGY@12'].anda} m`);
  });
});
