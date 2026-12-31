/* ================================================================
   AS PEÇAS DA OFICINA (js/pecas.js): pneu de terra, motor forte e blindagem.
     - paradas na garagem, oferecidas uma por vez; quem compra é a buzina, um toque por peça;
     - sem pontos, não; quem já vinha buzinando, não; fora da garagem, andando ou online, não;
     - cada uma muda a física ou a vida do carro de verdade, e a máxima é a mesma;
     - é do carro: destruído ou JOGAR DE NOVO, volta de fábrica.
   REINJEÇÕES (cada uma derruba o caso dela): `solta` ignorada, um toque segurado leva as três;
   `pecaDe` sempre 1, os três casos do jogo; `pecas` guardada no `devolver`, o carro novo já vem com elas.
   Porta 21896.
   ================================================================ */
'use strict';
/* global D */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { pista } = require('./helpers/pista.js');

let Pe; before(async () => { Pe = await import('../js/pecas.js'); });
const monta = (pontos = 5000) => {
  const c = { pontos, buz: false, disse: [], v: {} };
  c.P = Pe.criarPecas({ pontos: () => c.pontos, cobrar: p => { c.pontos -= p; }, buzinando: () => c.buz, avisar: m => c.disse.push(m) });
  c.passa = s => { for (let t = 0; t < s; t += 1 / 60) c.P.update(c.v, 1 / 60); };
  c.toca = (s = 0.3) => { c.buz = true; c.passa(s); c.buz = false; c.passa(3); };
  c.tem = () => Object.keys(c.v.pecas || {}).join();
  return c;
};

describe('A compra', () => {
  it('uma por toque, a mais barata primeiro, até o carro ficar completo', () => {
    const c = monta(); c.passa(3); assert.equal(c.disse[0], 'Buzine: pneu de terra · 300 pts');
    const vistos = []; for (let i = 0; i < 5; i++) { c.toca(); vistos.push([c.tem(), c.pontos]); }
    assert.deepEqual(vistos.slice(0, 3), [['pneu', 4700], ['pneu,motor', 4200], ['pneu,motor,blindagem', 3400]]); assert.deepEqual(vistos[4], vistos[2], 'completo, cobrou de novo');
  });
  it('segurar a buzina não leva outra, e quem já chegou buzinando não compra', () => {
    const a = monta(); a.passa(3); a.toca(12); assert.equal(a.tem(), 'pneu');
    const b = monta(); b.buz = true; b.passa(8); assert.equal(b.tem(), ''); b.buz = false; b.passa(0.1); b.toca(); assert.equal(b.tem(), 'pneu');
  });
  it('sem pontos diz quanto falta e não cobra; a oferta que saiu da tela não compra', () => {
    const a = monta(120); a.passa(3); assert.equal(a.disse[0], 'Pneu de terra: faltam 180 pts'); a.toca(); assert.deepEqual([a.tem(), a.pontos], ['', 120]);
    const b = monta(); b.passa(3); b.P.calar(); b.toca(0.3); assert.equal(b.tem(), '');
  });
  it('JOGAR DE NOVO tira de todos', () => {
    const c = monta(); c.passa(3); c.toca(); const v = c.v; c.v = {}; c.passa(3); c.toca(); c.P.recomecar(); assert.deepEqual([v.pecas, c.v.pecas, c.P.instaladas], [undefined, undefined, 0]);
  });
});

describe('Na pista de provas', () => {
  const NOMES = ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR'];
  const giro = (Q, n, pecas) => { const v = Q.por(n, { x: -300, z: 120, kmh: 45 }); v.pecas = pecas; const f = Q.roda(v, 3, t => ({ gas: t % 0.3 < 0.15 ? 1 : 0, dir: 1 })).slice(60); let g = 0;   // pelo RUMO do caminho, não pelo giro do carro: rodando na grama ele gira muito e não vira
    for (let i = 12; i < f.length; i += 12) { const a = f[i - 12], b = f[i], c = f[Math.min(i + 12, f.length - 1)], r1 = Math.atan2(b.z - a.z, b.x - a.x), r2 = Math.atan2(c.z - b.z, c.x - b.x); g += Math.abs(Math.atan2(Math.sin(r2 - r1), Math.cos(r2 - r1))) * b.kmh / 3.6 / 0.2; }
    return g / (f.length / 12 - 1); };
  const freia = (Q, n, pecas) => { const v = Q.por(n, { x: -300, z: 120, kmh: 60 }); v.pecas = pecas; const f = Q.roda(v, 9, () => ({ freio: 1 })), i = f.findIndex(q => q.vf < 0.5); assert.ok(i > 0, n); return f[i].x + 300; };
  it('pneu de terra segura mais na curva e na freada fora do asfalto; no asfalto é o mesmo', async () => {
    for (const piso of ['grama', 'terra', 'asfalto']) {
      const Q = await pista({ pisoFixo: piso });
      for (const n of NOMES) {
        const a = giro(Q, n), b = giro(Q, n, { pneu: true }), c = freia(Q, n), d = freia(Q, n, { pneu: true }), oque = `${n}, ${piso}: curva ${a.toFixed(2)} e ${b.toFixed(2)} m/s², para em ${c.toFixed(1)} e ${d.toFixed(1)} m`;
        if (piso === 'asfalto') { assert.ok(Math.abs(b - a) < a * 0.03 && Math.abs(d - c) < 1, oque); continue; }
        assert.ok(b > a * 1.1, oque);
        if (piso === 'grama' || n === 'ESPORTIVO GT') assert.ok(d < c * 0.96, oque);   // na terra o limite dos outros dois já é o freio
      }
    }
  });
  it('motor forte, com tanque cheio, não passa da máxima do carro', async () => {
    const Q = await pista({ pisoFixo: 'asfalto' });
    for (const n of NOMES) { const v = Q.por(n, { x: -500, z: 120 }); v.potencia = 1.3 * Pe.pecaDe({ pecas: { motor: true } }, 'motor'); const f = Q.roda(v, 14, () => ({ gas: 1 })); assert.ok(Math.max(...f.map(q => q.kmh)) < v.cfg.maxKmh * 1.03, n); }
  });
});

describe('No jogo', { skip: !CHROME && 'Chrome não encontrado', timeout: 150000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 21896, online: false });
    await h.play(async () => {
      const { G, MP } = window.QA; await G.Car.ready; MP.renderer.setAnimationLoop(null); MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Env.weather = 'limpo';
      for (const e of G.Enemies.list) { e.alive = false; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
      window.D = { G, MP, por(v, x, z, ang = 0) {
        const c = v.chassisBody; if (G.state.driving && G.Car.atual !== v) G.state.driving = false;
        window.QA.reset(x + 3, z + 3); c.position.set(x, G.heightAt(x, z) + 1.4, z); c.quaternion.set(0, Math.sin(ang / 2), 0, Math.cos(ang / 2)); c.velocity.set(0, 0, 0); c.angularVelocity.set(0, 0, 0);
        c.previousPosition.copy(c.position); c.interpolatedPosition.copy(c.position); c.wakeUp(); G.Car.setCur(v); G.state.driving = true; window.QA.tick(60);
      } };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('dirigindo até a garagem: o serviço, a oferta na tela, o toque de buzina, os pontos e a peça; andando ou lá fora, não', async () => {
    const r = await h.play(() => {
      const { G } = D, b = G.Oficina.box, v = G.Car.vehicles[6], it = G.Veiculos.itens.find(i => i.ref === v), o = {}, pts = () => Number(document.getElementById('scoreVal').textContent), toca = () => { G.mouse.clicked = true; window.QA.tick(1); G.mouse.clicked = false; window.QA.tick(200); };
      D.por(v, b.x - 13, b.z); const p0 = pts();
      toca(); o.fora = [v.pecas, pts() - p0];
      G.Tela.limpar(); G.keys.Space = true; v.chassisBody.position.x = b.x; window.QA.tick(60 * 3 + 30); G.Tela.limpar(); window.QA.tick(60 * 10); o.oferta = document.getElementById('centerMsg').textContent; o.of = G.Pecas.oferta && G.Pecas.oferta.id;
      toca(); o.uma = [Object.keys(v.pecas || {}).join(), pts() - p0]; toca(); o.duas = [Object.keys(v.pecas || {}).join(), pts() - p0]; toca(); o.tres = [Object.keys(v.pecas || {}).join(), pts() - p0]; toca(); o.quatro = pts() - p0; o.p0 = p0;
      G.keys.Space = false; G.Veiculos.devolver(it); o.novo = v.pecas === undefined; G.state.driving = false; window.QA.tick(5); return o;
    });
    assert.ok(!r.fora[0] && r.fora[1] === 0, `comprou no pátio: ${r.fora}`);
    assert.equal(r.oferta, 'Buzine: pneu de terra · 300 pts', JSON.stringify(r));
    assert.ok(r.p0 >= 1600, 'cenário: sem pontos'); assert.deepEqual([r.uma, r.duas, r.tres, r.quatro], [['pneu', -300], ['pneu,motor', -800], ['pneu,motor,blindagem', -1600], -1600]);
    assert.ok(r.novo, 'destruído, voltou com as peças');
  });

  it('motor: chega antes aos 70, com a mesma máxima; blindagem: o mesmo tiro tira menos', async () => {
    const r = await h.play(() => {
      const { G } = D, E = G.Estrada, v = G.Car.vehicles[6], b = v.chassisBody, it = G.Veiculos.itens.find(i => i.ref === v), kmh = () => Math.hypot(b.velocity.x, b.velocity.z) * 3.6, o = {};
      /* a reta mais longa da pista */
      let s0 = 0, melhor = 0; for (let s = 0, n = 0; s < E.comprimento; s += 10) { n = Math.abs(E.pontoEm(s).curva) < 1 / 900 ? n + 10 : 0; if (n > melhor) { melhor = n; s0 = s - n + 10; } }
      const a = E.pontoEm(s0), ang = Math.atan2(-a.tz, a.tx); o.reta = melhor;
      const arranca = pecas => { v.pecas = pecas; D.por(v, a.x - a.tz * 1.9, a.z + a.tx * 1.9, ang); let t70 = 0, i = 0; G.keys.KeyW = true; for (; i < 600 && !t70; i++) { window.QA.tick(1); if (kmh() > 70) t70 = i / 60; } G.keys.KeyW = false; return +t70.toFixed(2); };
      o.t70 = [arranca(undefined), arranca({ motor: true })];
      const explode = pecas => { v.pecas = pecas; G.Veiculos.aplicarVida(it.id, it.vidaMax); G.Veiculos.acertarBala(it, 40, 'FUZIL', null); return it.vidaMax - it.vida; };
      o.dano = [explode(undefined), explode({ blindagem: true })];
      v.pecas = undefined; G.Veiculos.aplicarVida(it.id, it.vidaMax); G.state.driving = false; return o;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.t70[0] > 0 && r.t70[1] > 0 && r.t70[1] < r.t70[0] * 0.93, `0–70: ${r.t70}`);
    assert.ok(r.dano[0] > 0 && Math.abs(r.dano[1] / r.dano[0] - 0.6) < 0.02, `dano: ${r.dano}`);
  });
  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
