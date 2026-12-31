/* ================================================================
   O GUINCHO (js/guincho.js): no solo, veículo destruído ou afogado volta à vaga.
     - depois de dois minutos e meio, inteiro, na pose de fábrica, com a cor de fábrica;
     - nunca à vista, perto do jogador, nem em cima de outro carro: espera;
     - online não volta; o JOGAR DE NOVO recomeça a conta;
     - no jogo: o carro do posto explode de verdade, some, volta pousado na vaga, e dá para entrar e sair
       dirigindo; o helicóptero volta ao heliponto e aceita piloto.
   ÂNCORA: a cena e a física do jogo (grupo desenhado, corpo no mundo, metros andados), não o estado da frota.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { importar } = require('./helpers/piso-node.js');

let Gu;
before(async () => { Gu = await importar('guincho.js'); });
const vet = (x = 0, y = 0, z = 0, w = 1) => ({ x, y, z, w, set(a, b, c, d = 1) { Object.assign(this, { x: a, y: b, z: c, w: d }); }, copy(o) { Object.assign(this, { x: o.x, y: o.y, z: o.z, w: o.w }); } });
const carro = (x, z) => { const b = {}; for (const k of ['position', 'previousPosition', 'interpolatedPosition', 'quaternion', 'previousQuaternion', 'interpolatedQuaternion', 'velocity', 'angularVelocity', 'force', 'torque']) b[k] = vet(); b.position.set(x, 1, z); return { chassisBody: b, destruido: false, afogado: false }; };
function monta() {
  const c = { solo: true, visto: () => false, pintou: 0, player: { dead: false, pos: { x: 0, y: 0, z: 0 } } }, carros = [carro(200, 0), carro(230, 0)], Heli = {};
  c.carros = carros; c.itens = [...carros, Heli].map(ref => ({ ref, estado: 'inteiro', get pose() { return ref === Heli ? { x: 0, y: 1, z: 300 } : ref.chassisBody.position; } }));
  c.Car = { vehicles: carros, atual: carros[1], wake() {}, pintar: () => c.pintou++ };
  c.G = Gu.criarGuincho({ Car: c.Car, Heli, player: c.player, dirigindo: () => (c.dirige === false ? null : c.Car.atual), solo: () => c.solo, visto: (...p) => c.visto(...p), vagas: () => ({ veiculos: [{ pos: [200, 1, 0], quat: [0, 0, 0, 1] }, { pos: [230, 1, 0], quat: [0, 1, 0, 0] }], heli: [0, 1, 300] }),
    Veiculos: { itens: c.itens, devolver(it) { it.estado = 'inteiro'; it.ref.destruido = false; } } });
  c.passa = s => { for (let t = 0; t < s; t += 0.25) c.G.update(0.25); };
  c.quebra = i => { c.itens[i].estado = 'destruido'; c.itens[i].ref.destruido = true; if (carros[i]) carros[i].chassisBody.position.set(500, 1, 500); };
  return c;
}

describe('A conta', () => {
  it('volta à vaga depois de dois minutos e meio, com a cor de fábrica; o outro carro não é tocado', () => {
    const c = monta(); c.carros[0].tinta = 0xff0000; c.quebra(0); c.passa(148); assert.equal(c.itens[0].estado, 'destruido', 'cedo');
    c.passa(5); assert.equal(c.itens[0].estado, 'inteiro'); assert.deepEqual([c.carros[0].chassisBody.position.x, c.carros[0].chassisBody.interpolatedPosition.x], [200, 200]);
    assert.equal(c.pintou, 1); assert.equal(c.carros[0].tinta, undefined); assert.equal(c.G.esperando, 0);
  });
  it('à vista, perto ou com a vaga tomada, espera; liberou, volta', () => {
    for (const [prende, solta] of [[c => { c.visto = x => x > 190 && x < 210; }, c => { c.visto = () => false; }], [c => { c.player.pos.x = 130; }, c => { c.player.pos.x = 0; }],
      [c => { c.carros[1].chassisBody.position.set(203, 1, 1); }, c => { c.carros[1].chassisBody.position.set(230, 1, 0); }]]) {
      const c = monta(); c.quebra(0); prende(c); c.passa(200); assert.equal(c.itens[0].estado, 'destruido'); solta(c); c.passa(2); assert.equal(c.itens[0].estado, 'inteiro');
    }
  });
  it('o afogado volta quando ninguém o vê; quem está nele, ou o tirou da água, não perde o carro', () => {
    const c = monta(), p = c.carros[0].chassisBody.position; p.set(40, -8, 0); c.carros[0].afogado = true; c.passa(200); assert.equal(p.x, 40, 'sumiu a 40 m do jogador');
    c.player.pos.x = -100; c.passa(2); assert.equal(p.x, 200);
    const d = monta(), q = d.carros[1].chassisBody.position; q.set(400, -8, 0); d.carros[1].afogado = true; d.passa(200); assert.equal(q.x, 400, 'levou o carro de quem dirige');
    const e = monta(), r = e.carros[0].chassisBody.position; r.set(400, -8, 0); e.carros[0].afogado = true; e.passa(100); e.carros[0].afogado = false; e.passa(2); e.carros[0].afogado = true; e.passa(100); assert.equal(r.x, 400, 'somou as duas vezes');
  });
  /* medido antes (jogo, semente 424242): o carro afogado de quem saiu dele e foi embora nunca voltava, porque `Car.atual` é o
     ÚLTIMO carro dirigido, não quem está nele; a 1 134 m da vaga, a vaga ficava vazia até o jogador dirigir outro carro */
  it('o afogado de quem saiu dele e foi embora volta também; o de quem está ao volante, não', () => {
    for (const dirige of [false, true]) {
      const c = monta(); c.dirige = dirige; const p = c.carros[1].chassisBody.position; p.set(400, -8, 0); c.carros[1].afogado = true; c.passa(200);
      assert.equal(p.x, dirige ? 400 : 230, dirige ? 'levou o carro de quem dirige' : 'o afogado de quem saiu ficou na água');
    }
  });
  it('online não volta, nem com o jogador morto; o JOGAR DE NOVO recomeça a conta', () => {
    const c = monta(); c.solo = false; c.quebra(0); c.passa(400); assert.equal(c.itens[0].estado, 'destruido');
    const d = monta(); d.player.dead = true; d.quebra(0); d.passa(400); assert.equal(d.itens[0].estado, 'destruido');
    const e = monta(); e.quebra(0); e.passa(140); e.G.recomecar(); e.passa(100); assert.equal(e.itens[0].estado, 'destruido');
  });
});

describe('No jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29901, online: false }); });
  after(async () => { if (h) await h.close(); });
  it('o carro do posto e o helicóptero explodem, somem, voltam à vaga, e dá para usar os dois', async () => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, Q = window.QA; await G.Car.ready; MP.renderer.setAnimationLoop(null); G.player.invulnUntil = 1e12;
      for (const e of G.Enemies.list) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; } G.Eventos.diretor.passo = () => null;
      const v = G.Car.vehicles[6], b = v.chassisBody, naCena = o => { for (; o; o = o.parent) if (o === MP.scene) return true; return false; };
      Q.reset(b.position.x + 200, b.position.z - 30); Q.tick(30);
      const casa = b.position.clone(), heli = G.Heli.group.position.clone(), itens = G.Veiculos.itens, i = itens.find(q => q.ref === v), ih = itens.find(q => q.ref === G.Heli);
      G.Veiculos.queimar(i.id); G.Veiculos.queimar(ih.id); Q.tick(60 * 6);
      const sumiu = !naCena(v.group) && !b.world && G.Heli.group.visible === false;
      // o relógio do guincho sozinho: dois minutos e meio de jogo inteiro não cabem no teste
      Q.reset(-300, 0); for (let k = 0; k < 149; k++) G.Guincho.update(1); const cedo = i.estado + ih.estado; for (let k = 0; k < 6; k++) G.Guincho.update(1); Q.tick(90);
      const volta = { cena: naCena(v.group), mundo: !!b.world, longe: b.position.distanceTo(casa), desenho: v.group.position.distanceTo(casa), vida: i.vida / i.vidaMax, heli: G.Heli.group.position.distanceTo(heli), heliVe: G.Heli.group.visible };
      const p = b.position; G.player.pos.set(p.x, MP.groundAt(p.x, p.z + 2.6, p.y + 1), p.z + 2.6); Q.tick(3); G.tryToggleCar(); Q.tick(60); const dirige = G.state.driving && G.Car.atual === v, x0 = p.x, z0 = p.z;
      let andou = 0; for (const k of ['KeyW', 'KeyS']) { G.keys[k] = true; for (let n = 0; n < 150; n++) { Q.tick(1); andou = Math.max(andou, Math.hypot(p.x - x0, p.z - z0)); } G.keys[k] = false; }   // de frente há a loja
      b.velocity.set(0, 0, 0); G.keys.Space = true; Q.tick(40); G.keys.Space = false; G.tryToggleCar(); Q.tick(20);
      const g = G.Heli.group.position; G.player.pos.set(g.x + 3, MP.groundAt(g.x + 3, g.z, g.y + 1), g.z); Q.tick(3); G.tryToggleCar(); Q.tick(10); const voa = G.state.flying; G.keys.Space = true; Q.tick(150); G.keys.Space = false;
      return { sumiu, cedo, ...volta, dirige, andou, voa, subiu: g.y - heli.y };
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.sumiu, true); assert.equal(r.cedo, 'destruidodestruido'); assert.ok(r.cena && r.mundo && r.vida === 1 && r.heliVe);
    assert.ok(r.longe < 0.6 && r.desenho < 0.6, `a ${r.longe} m da vaga, desenhado a ${r.desenho} m`); assert.ok(r.heli < 0.6, `helicóptero a ${r.heli} m`);
    assert.equal(r.dirige, true); assert.ok(r.andou > 3, `andou ${r.andou} m`); assert.equal(r.voa, true); assert.ok(r.subiu > 1, `subiu ${r.subiu} m`);
    assert.deepEqual(h.pageErrors || [], []);
  });
  /* medido antes: o carro jogado no lago por quem saiu dele e foi embora ficava a 1 134 m da vaga para sempre (`Car.atual` é o último dirigido) */
  it('o carro que afogou com o jogador, largado no lago, volta à vaga quando ele vai embora', async () => {
    const r = await h.play(() => {
      const { G, MP } = window.QA, Q = window.QA, v = G.Car.vehicles[6], b = v.chassisBody;
      G.restartMatch(); Q.tick(30);   // o caso de cima tirou o carro da vaga: o JOGAR DE NOVO o devolve à pose de fábrica
      let agua = null; for (let x = -500; x < 500 && !agua; x += 8) for (let z = -500; z < 500; z += 8) if ([[0, 0], [6, 0], [-6, 0], [0, 6]].every(([a, c]) => MP.heightAt(x + a, z + c) < -7.5)) { agua = { x, z }; break; }
      const casa = b.position.clone(); G.player.pos.set(b.position.x, MP.groundAt(b.position.x, b.position.z + 2.6, b.position.y + 1), b.position.z + 2.6); Q.tick(3); G.tryToggleCar(); Q.tick(10);
      const dirigiu = G.state.driving && G.Car.atual === v;
      G.Car.wake(v); b.position.set(agua.x, MP.heightAt(agua.x, agua.z) + 1.1, agua.z); b.velocity.set(0, 0, 0); b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); Q.tick(150);
      const afogou = v.afogado; G.tryToggleCar(); Q.tick(5); const saiu = !G.state.driving;
      Q.reset(-300, -300); for (let k = 0; k < 160; k++) G.Guincho.update(1); Q.tick(30);
      return { dirigiu, afogou, saiu, ultimo: G.Car.atual === v, longe: +b.position.distanceTo(casa).toFixed(2), afogado: v.afogado };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.dirigiu && r.afogou && r.saiu && r.ultimo, `cenário: ${JSON.stringify(r)}`);
    assert.ok(r.longe < 0.6, `ficou no lago, a ${r.longe} m da vaga`); assert.equal(r.afogado, false);
    assert.deepEqual(h.pageErrors || [], []);
  });
});
