/* A PRIMEIRA VEZ QUE ALGUÉM SENTA num carro não pode travar o quadro: pode ser outro
   jogador, no meio do tiroteio. O corpo, a cabine e as lentes têm de estar prontos
   desde o menu. A régua do teste é o que NASCE no quadro (geometria e objeto novos
   debaixo do carro), que não depende da máquina; o tempo sai no log. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('primeira entrada no carro', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 28491, autoStart: false, flags: { cidade: false } }); });
  after(async () => { if (h) await h.close(); });

  it('o menu deixa tudo pronto, e sentar não monta nada', async () => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, QA = window.QA, V = G.VistaVeiculo;
      await G.Car.ready;
      const t0 = performance.now();
      while (V.preparado === false && performance.now() - t0 < 30000) await new Promise(ok => setTimeout(ok, 50));
      const o = { preparado: V.preparado, menu: G.state.started, carros: {} };
      G.forceStart(); MP.player.invulnUntil = 1e9;
      await new Promise(ok => setTimeout(ok, 1500));
      const T = window.__BR_takenCars = window.__BR_takenCars || new Set();
      const conta = v => { const s = new Set(); v.group.traverse(m => { s.add(m.uuid); if (m.geometry) s.add(m.geometry.uuid); }); return s; };
      const mede = n => { let p = 0; for (let i = 0; i < n; i++) { const t = performance.now(); QA.tick(1); p = Math.max(p, performance.now() - t); } return p; };
      QA.tick(60);
      for (const nome of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
        const i = G.Car.vehicles.findIndex(x => x.cfg.name === nome), v = G.Car.vehicles[i], antes = conta(v);
        const parado = mede(20);
        T.add(i); const outro = mede(3); T.delete(i); QA.tick(5);
        const p = v.group.position; MP.player.pos.set(p.x + 2.8, G.groundAt(p.x + 2.8, p.z, 999), p.z); QA.tick(5);
        G.tryToggleCar(); const eu = mede(3), dirige = G.state.driving; G.tryToggleCar(); QA.tick(10);
        o.carros[nome] = { parado: +parado.toFixed(1), outro: +outro.toFixed(1), eu: +eu.toFixed(1), dirige, novos: [...conta(v)].filter(u => !antes.has(u)).length };
      }
      return o;
    });
    console.log('      pior quadro (ms de processador, sem desenho): ' + JSON.stringify(r));
    for (const n in r.carros) {
      assert.ok(r.carros[n].dirige, `${n}: não entrou`);
      assert.equal(r.carros[n].novos, 0, `${n}: sentar criou ${r.carros[n].novos} objetos e geometrias no meio do jogo`);
    }
    assert.equal(r.preparado, true, 'o menu não preparou os carros');
    assert.equal(r.menu, false, 'preparou só depois de a partida começar');
  });
  it('sem erro de página', () => assert.deepEqual(h.pageErrors, []));
});
