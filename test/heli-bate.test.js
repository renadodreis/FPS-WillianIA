/* ================================================================
   PILOTADO, O HELICÓPTERO BATE NO QUE É SÓLIDO.

   O dono: "corrigir bugs de física/interação do helicóptero". Ele só batia em
   parede (`Structures.collide`): voando baixo atravessava tronco, pedra, cacto e
   tenda, descia até o fundo do lago e, subindo, atravessava a cobertura do posto.
   E, colado na parede, o velocímetro seguia marcando a velocidade cheia.

   Aqui o módulo real, com o mundo de mentira do tamanho certo: o que se mede é
   onde a fuselagem fica, quadro a quadro, contra a posição do obstáculo.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const THREE = require('three');
const { importar } = require('./helpers/pve-mundo');

let createHeli;
before(async () => { ({ createHeli } = await importar('heli.js')); });

function voo({ obstaculos = [], chao = () => 0, agua = -Infinity, y = 2, collide = () => {}, laje = null } = {}) {
  const state = { flying: true, paused: false }, keys = {}, tremores = [];
  const heli = createHeli({
    CFG: { WORLD_SIZE: 2000 }, clamp: (x, a, b) => Math.max(a, Math.min(b, x)),
    damp: (x, q, k, dt) => q + (x - q) * Math.exp(-k * dt),
    _v1: new THREE.Vector3(), groundAt: chao, heightAt: chao, nivelDaAgua: agua,
    obstaclesNear: () => obstaculos, tremer: k => tremores.push(k),
    SFX: { heliUpdate() {} }, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
    csmMat: m => m, Structures: { heliSpot: { x: 0, y: 0, z: 0 }, collide },
    ui: { speedVal: {} }, state, keys, mouse: {},
    player: { pos: new THREE.Vector3(), vel: new THREE.Vector3() }, getMove: () => ({ active: false }),
  });
  // a laje por cima: o que a reta para cima encontra (js/veiculos.js liga isto ao mundo)
  if (laje !== null) heli.teto = (o, d, ate) => (laje > o.y && laje - o.y < ate ? laje - o.y : Infinity);
  heli.group.position.set(0, y, 0);
  const rastro = [];
  const step = (s, fps = 60) => { for (let i = 0; i < Math.round(s * fps); i++) { heli.update(1 / fps, i / fps); rastro.push(heli.group.position.clone()); } };
  const vai = () => Math.hypot(heli.vel.x, heli.vel.z);
  return { heli, keys, step, rastro, tremores, vai, p: heli.group.position };
}
/* os do jogo (js/obstaculos.js): o tronco em fatias, a pedra em círculo do corpo + malha da bala */
const tronco = (x, z, r = 0.5) => Array.from({ length: 12 }, (_, i) => ({ x, z, r, sourceId: 'tree', category: 'rigid', y0: i * 0.3, y1: i === 11 ? 3.4 : (i + 1) * 0.3 }));
const pedra = (x, z, r, alto) => [{ x, z, r: r * 0.8, sourceId: 'rock', category: 'rigid', bala: false }, { x, z, r, sourceId: 'rock', category: 'rigid', corpo: false, malha: [], y0: -0.5, y1: alto }];
const perto = (rastro, x, z) => Math.min(...rastro.map(q => Math.hypot(q.x - x, q.z - z)));

describe('Helicóptero pilotado: tronco, pedra, água e teto', () => {
  it('voando baixo a 97 km/h, para no tronco (30 e 60 quadros) e não treme sem parar', () => {
    for (const fps of [30, 60]) {
      const v = voo({ obstaculos: tronco(40, 0) });
      v.keys.KeyW = true; v.step(4, fps);
      assert.ok(perto(v.rastro, 40, 0) > 1.8, `a ${fps} quadros a fuselagem chegou a ${perto(v.rastro, 40, 0).toFixed(2)} m do tronco`);
      assert.ok(v.p.x < 40, `atravessou: parou em x ${v.p.x.toFixed(1)}`);
      assert.ok(v.vai() < 3, `encostado no tronco, ainda a ${v.vai().toFixed(1)} m/s`);
      assert.equal(v.tremores.length, 1, `a batida tremeu ${v.tremores.length} vezes`);
    }
  });

  it('por cima da copa passa reto; na altura da copa, não', () => {
    const alto = voo({ obstaculos: tronco(40, 0), y: 12 });
    alto.keys.KeyW = true; alto.step(4);
    assert.ok(alto.p.x > 60 && Math.abs(alto.p.z) < 0.01, `voando a 12 m foi desviado: ${alto.p.x.toFixed(1)}, ${alto.p.z.toFixed(2)}`);
    const copa = voo({ obstaculos: tronco(40, 0), y: 5 });
    copa.keys.KeyW = true; copa.step(4);
    assert.ok(copa.p.x < 40, `a 5 m do chão atravessou a árvore (x ${copa.p.x.toFixed(1)})`);
  });

  it('a pedra barra na altura DELA: rente ao chão para, acima dela passa, e dá para pousar em cima', () => {
    const baixo = voo({ obstaculos: pedra(40, 0, 1.6, 1.4), y: 0.55 });
    baixo.keys.KeyW = true; baixo.step(4);
    assert.ok(baixo.p.x < 40 && perto(baixo.rastro, 40, 0) > 2.9, `entrou na pedra: ${perto(baixo.rastro, 40, 0).toFixed(2)} m`);
    const acima = voo({ obstaculos: pedra(40, 0, 1.6, 1.4), y: 2 });
    acima.keys.KeyW = true; acima.step(4);
    assert.ok(acima.p.x > 60, 'a 2 m do chão, uma pedra de 1,4 m segurou o helicóptero no ar');
    const pousa = voo({ obstaculos: pedra(0, 0, 1.6, 1.4), y: 6 });
    pousa.keys.ControlLeft = true; pousa.step(3);
    assert.ok(Math.abs(pousa.p.x) < 0.01 && pousa.p.y > 1.4 && pousa.p.y < 1.8, `descendo sobre a pedra: ${pousa.p.x.toFixed(2)}, y ${pousa.p.y.toFixed(2)}`);
  });

  it('o telhado e o guarda-corpo (malha comprida, só da bala) não viram um círculo invisível', () => {
    const v = voo({ obstaculos: [{ x: 40, z: 0, r: 9, sourceId: 'telhado', corpo: false, malha: [], y0: 0, y1: 5 }, { x: 60, z: 0, r: 12, sourceId: 'pista', corpo: false, malha: [], y0: 0, y1: 1 }] });
    v.keys.KeyW = true; v.step(4);
    assert.ok(v.p.x > 70, `parou no ar em x ${v.p.x.toFixed(1)}`);
  });

  it('no lago ele fica em cima da água', () => {
    const v = voo({ chao: () => -6, agua: 0, y: 5 });
    v.keys.ControlLeft = true; v.step(4);
    assert.ok(v.p.y >= 0.5 && v.p.y < 0.7, `mergulhou: y ${v.p.y.toFixed(2)} com a água em 0`);
    assert.ok(Math.abs(v.heli.altura()) < 0.05, `o altímetro mede o fundo do lago: ${v.heli.altura().toFixed(2)} m`);
  });

  it('subindo debaixo da cobertura do posto, para nela', () => {
    const v = voo({ y: 0.55, laje: 5.35 });
    v.keys.Space = true; v.step(4);
    assert.ok(v.p.y > 2 && v.p.y + 2.35 <= 5.42, `o rotor passou da laje: ${(v.p.y + 2.35).toFixed(2)} m contra 5,35`);
    assert.ok(Math.abs(v.heli.vel.y) < 0.2, 'continua empurrando a laje');
  });

  it('na parede a velocidade morre, e de lado ele desliza', () => {
    const parede = p => { if (p.x > 20) p.x = 20; };
    const v = voo({ collide: parede });
    v.keys.KeyW = true; v.step(4);
    assert.ok(v.vai() < 1.5, `parado na parede e marcando ${(v.vai() * 3.6).toFixed(0)} km/h`);
    const d = voo({ collide: parede });
    d.keys.KeyA = true; d.step(0.5); d.keys.KeyA = false; d.keys.KeyW = true; d.step(4);
    assert.ok(Math.abs(d.p.z) > 20, `de viés, travou na parede em vez de deslizar (z ${d.p.z.toFixed(1)})`);
  });
});
