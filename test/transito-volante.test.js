/* ================================================================
   O TRÂNSITO VISTO POR QUEM DIRIGE (js/transito.js): ele vem ao encontro, e desvia de quem está na contramão.

   Mora fora de test/transito porque são dez minutos de volante: juntos passavam do limite do arquivo, e separados
   rodam ao mesmo tempo.
   REINJEÇÕES: `rumo` que devolve 0, o carro nasce atrás e quase ninguém cruza; sem o desvio, batem de frente.
   Porta 29912.
   ================================================================ */
'use strict';
/* global D */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME } = require('./helpers/harness');
const { palcoDoTransito } = require('./helpers/transito-pagina');

describe('O trânsito visto por quem dirige', { skip: !CHROME && 'Chrome não encontrado', timeout: 280000 }, () => {
  let h;
  before(async () => { h = await palcoDoTransito(29912); });
  after(async () => { if (h) await h.close(); });

  /* `min` minutos ao volante a 75 km/h, com o carro a `faixa` m do eixo (1,9: a mão dele; 0: no meio; -1,9: na contramão).
     Devolve quantos carros nasceram, a que distância passaram (o mais perto, centro a centro), e as batidas com eles (o evento da
     física e o carro a menos de 8 m), com o lugar dele na pista naquela hora (m do eixo, na mão dele) */
  const aoVolante = (min, faixa) => h.play(async (min, faixa) => {
    const G = D.G, E = D.E, M = await import('/js/transito.js'), v = G.Car.vehicles[0], b = v.chassisBody, T = D.MP.THREE, era = [b.position.clone(), b.quaternion.clone()];
    const racha = G.Racha.update; G.Racha.update = () => {};   // o racha tiraria um deles da conta
    while (D.Tr.rodando.length) { D.Tr.ligado = false; D.Tr.ligado = true; }
    /* o carro que os casos de antes deixaram na pista (o tomado do motorista fica onde parou) volta para a vaga: quem guia aqui não ultrapassa */
    for (const [k, c] of D.Tr.casas) if (!k.destruido && k !== v) { const o = k.chassisBody; o.position.set(c.x, c.y, c.z); o.quaternion.set(0, c.qy, 0, c.qw); o.velocity.set(0, 0, 0); o.angularVelocity.set(0, 0, 0); o.previousPosition.copy(o.position); o.interpolatedPosition.copy(o.position); o.previousQuaternion.copy(o.quaternion); o.interpolatedQuaternion.copy(o.quaternion); }
    const dir = 1, s0 = 500, a = E.pontoEm(s0), g = Math.atan2(-a.tz * dir, a.tx * dir), q = { s: s0, lado: 0, d: 0, faixa }, cmd = {};
    D.por(s0, 6); G.Car.wake(v); b.position.set(a.x - a.tz * dir * 1.9, D.MP.heightAt(a.x - a.tz * dir * 1.9, a.z + a.tx * dir * 1.9) + 1, a.z + a.tx * dir * 1.9);
    b.quaternion.set(0, Math.sin(g / 2), 0, Math.cos(g / 2)); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
    b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
    window.QA.tick(20); D.P.pos.set(b.position.x + 1.6 * a.tz * dir, b.position.y, b.position.z - 1.6 * a.tx * dir); G.tryToggleCar();
    const it = G.Veiculos.itens.find(i => i.ref === v), vel = [];
    const o = { vida: it && +(it.vida / it.vidaMax).toFixed(2), semMotor: !!v.semMotor, dentro: G.state.driving && G.Car.atual === v, carros: 0, viu: 0, aVista: [], m: 0, batidas: [], buz: 0, presos: 0 }, vis = new Map(); D.buz = 0; let ultima = -99, preso = 0;
    for (let i = 0; i < 60 * 60 * min && G.state.driving; i++) {
      M.projetar(E, q.s, b.position.x, b.position.z, q);
      let livre = Infinity; if (faixa > 1) for (const k of G.Car.vehicles) if (k !== v && !k.destruido) livre = Math.min(livre, M.naFrente(E, q, dir, k.chassisBody.position.x, k.chassisBody.position.z, 2.4, 99) - 2.4);   // fora da mão, quem dirige não tira o pé
      const f = new T.Vector3(1, 0, 0).applyQuaternion(b.quaternion), n = Math.hypot(f.x, f.z);
      M.guiar(E, q, dir, b.position.x, b.position.z, f.x / n, f.z / n, Math.hypot(b.velocity.x, b.velocity.z), 75 / 3.6, livre, cmd, 5, 6, 99);
      G.keys.KeyW = cmd.gas > 0.05; G.keys.KeyS = cmd.gas < -0.3; G.keys.KeyA = cmd.esterco > 0.08; G.keys.KeyD = cmd.esterco < -0.08;
      const x0 = b.position.x, z0 = b.position.z; window.QA.tick(1); o.m += Math.hypot(b.position.x - x0, b.position.z - z0);
      /* quem guia aqui não dá ré: depois de uma batida, encostado no outro, ficava ali até o fim (1 em 9 voltas, com e sem mudança
         no trânsito). A batida já está na conta; 3 s parado, ele segue de 25 m adiante */
      if ((preso = i > 300 && b.velocity.length() < 1 ? preso + 1 : 0) > 180) { preso = 0; o.presos++; q.s += 25; const k = E.pontoEm(q.s), x = k.x - k.tz * faixa, z = k.z + k.tx * faixa, r = Math.atan2(-k.tz, k.tx);
        b.position.set(x, Math.max(D.MP.heightAt(x, z), E.em(x, z).y) + 1, z); b.quaternion.set(0, Math.sin(r / 2), 0, Math.cos(r / 2)); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
        b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion); }
      if (i % 600 === 0) vel.push(Math.round(b.velocity.length() * 3.6));
      for (const c of D.Tr.rodando) {
        const p = c.v.chassisBody.position, d = Math.hypot(p.x - b.position.x, p.z - b.position.z);
        if (!vis.has(c)) { vis.set(c, d); o.carros++; if (D.aVista(p)) o.aVista.push(d.toFixed(0)); }
        vis.set(c, Math.min(vis.get(c), d));
        const e = v.eventos; if (e && e.batida > 1 && d < 8 && i - ultima > 30) { ultima = i; o.batidas.push([+(i / 60).toFixed(1), +e.batida.toFixed(1), c.v.cfg.name, +(c.q.lado * c.dir).toFixed(1)]); }
      }
    }
    o.min = [...vis.values()].map(d => +d.toFixed(1)); o.viu = o.min.filter(d => d < 40).length; o.km = +(o.m / 1000).toFixed(1); o.buz = D.buz; o.vel = vel.join(',');
    for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) G.keys[k] = false;
    G.keys.Space = true; for (let i = 0; i < 300 && b.velocity.length() > 0.5; i++) window.QA.tick(1); G.keys.Space = false;
    if (G.state.driving) G.tryToggleCar();
    G.Racha.update = racha; b.position.copy(era[0]); b.quaternion.copy(era[1]); b.velocity.set(0, 0, 0); window.QA.tick(5);
    return o;
  }, min, faixa);

  /* quem dirige a 75 km/h: o carro que nasce atrás dele, na mesma mão, anda a 47–61 km/h e nunca o alcança. Medido antes do conserto:
     14 de 18 nasciam assim (a vista do jogador recusava a frente, e a de trás sempre servia), e só 4 cruzaram com ele em 6 minutos */
  it('ao volante, o trânsito vem ao encontro de quem dirige, e não nasce à vista', async () => {
    const r = await aoVolante(4, 1.9);
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.dentro && r.km > 4, `não dirigiu: ${JSON.stringify(r)}`);
    assert.deepEqual(r.aVista, [], 'nasceu na cara de quem dirige');
    assert.ok(r.carros >= 6 && r.viu / r.carros >= 0.7, `cruzaram com quem dirige ${r.viu} de ${r.carros}: ${JSON.stringify(r)}`);
  });

  /* quem dirige no meio da pista ou na contramão: o motorista que vem freava na faixa dele e esperava a batida. Medido antes, a 80 km/h
     em 4 minutos: no meio, 4 batidas em 13 carros (2 a 27–29 m/s); na contramão, 7 em 9 (6 de frente, a 27–28 m/s). Quem guia aqui
     não tira o pé e, na curva, sai do lugar até 3 m: a batida que conta é a de quem ficou NA FAIXA (no acostamento, foi o jogador
     que foi buscá-lo). Depois do conserto, em 6 voltas de 3 min: uma batida assim, de um caminhão (vira devagar) com quem saiu da
     mão de repente na curva; antes, de 3 a 8 por volta. A distância em que passam é centro a centro: na mão de cada um, 3,8 m */
  it('quem vem na contramão: o motorista buzina e encosta, e ninguém bate nele de frente', async () => {
    /* no meio, ele sai do lado e passa longe (antes: 2,2 m, raspando); na contramão o acostamento só deixa 2,2 m entre os centros */
    for (const [faixa, longe] of [[-1.9, 2], [0.01, 3.5]]) {
      const r = await aoVolante(3, faixa), perto = r.min.filter(d => d < 15).sort((a, b) => a - b), meio = perto[perto.length >> 1];
      console.log('      ' + JSON.stringify({ faixa, ...r, aVista: undefined, meio }));
      assert.ok(r.dentro, 'não entrou no carro');
      const naFaixa = r.batidas.filter(b => Math.abs(b[3] - 1.9) < 1.2);
      assert.ok(naFaixa.length <= 1, `com o carro a ${faixa} m do eixo, batidas em quem estava na faixa: ${JSON.stringify(naFaixa)}`);
      assert.ok(r.dentro && r.km > 2.5 && perto.length >= 5, `cenário: ${JSON.stringify(r)}`);
      assert.ok(meio >= longe, `com o carro a ${faixa} m do eixo, passaram a ${perto} m`);
      assert.ok(r.buz > perto.length * 10, `não buzinou: ${r.buz} quadros para ${perto.length} carros`);
    }
  });
});
