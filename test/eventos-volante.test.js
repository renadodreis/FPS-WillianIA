/* ================================================================
   EVENTOS DE QUEM DIRIGE (js/eventosvolante.js), em Node, com relevo, pista,
   paredes, soldados e itens de verdade. O motorista de mentira anda na faixa
   da direita e freia como gente; o que se cobra é o pedido do dono ("mais
   eventos") sem cobrar do estômago: nada na frente dele sem reta para ver, e
   nenhuma freada.
   ================================================================ */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarSolo } = require('./helpers/solo-node');
const { importar } = require('./helpers/pve-mundo');

const DT = 1 / 36;
async function volante(semente, { sorteio = 7, kmh = 70, s0 = 300, sentido = 1, semNovos = false } = {}) {
  const jogo = await criarSolo({ semente, sorteio }), { t, player, state } = jogo;
  const { pistaDoRelevo } = await importar('estrada.js'), { paradasDe } = await importar('paradas.js');
  const EV = await importar('eventos.js'), VO = await importar('eventosvolante.js'), VP = await importar('voltadapista.js');
  const { createPickups } = await importar('pickups.js'), { criarAvisos } = await importar('xr/xravisos.js');
  const E = pistaDoRelevo(t.heightAt), L = paradasDe(E, t.heightAt).lugares;
  const falas = [], pegos = [];
  Object.assign(player, { healPool: 0, armorMax: 50 });
  const inventory = { nades: 0, nadesMax: 5, medkits: 0, medkitsMax: 3, meat: 0, meatMax: 6 }, arma = { magSize: 30, mag: 30, reserve: 0 };
  let n = 0;
  const A = criarAvisos({ agora: () => state.gameTime * 1000, mostrar: h => { falas.push({ h, t: state.gameTime }); return ++n; } });
  const Pickups = createPickups({ heightAt: t.heightAt, groundAt: jogo.comum.groundAt, SFX: { pickup() {} }, scene: new jogo.THREE.Scene(), Structures: { sites: [], baseSites: [] }, showBanner() {},
    centerMsg: m => pegos.push({ m, t: state.gameTime }), getGun: () => arma, updateAmmoHUD() {}, updateInvHUD() {}, updateArmorHUD() {}, player, inventory });
  const P = player.pos, carro = { destruido: false, group: { position: P } };
  const V = VP.criarVoltaDaPista({ Estrada: E, player, state, Pickups, avisar: (h, ms) => A.dizer(h, ms), ocupada: A.ocupada, addScore() {}, sorte: jogo.rand });
  const frota = { postos: 0, tirados: 0, por(i, c, sumiu) { frota.postos++; return { vida: 100, c, sumiu }; }, tirar() { frota.tirados++; } };
  const Ev = EV.criarEventos({ ...jogo.comum, atracoes: [], Enemies: jogo.Enemies, Estrada: E, lugares: E.paradas.map((p, i) => ({ ...L[i], hx: p.hx, hz: p.hz })), semente: semente + sorteio * 977, frota, carros: [carro],
    avisar: (h, ms, o) => A.dizer(h, ms, { nivel: 2, ...o }), calar() {}, frente: () => M.frente, Pickups, naPista: V.soltar });
  if (semNovos) { const c = Ev.comecar; const passo = Ev.diretor.passo; Ev.diretor.passo = (dt, l, te, ap) => passo(dt, l, te, ap, false); void c; }
  const M = { jogo, Ev, E, V, A, Pickups, falas, pegos, frota, VO, RITMO: EV.RITMO_EVENTO, player, state, s: s0, v: 0, lado: 1.9, kmh, freou: 0, frente: { x: 0, z: -1 },
    lugar(s, lado) { const q = E.pontoEm(s), x = q.tx * sentido, z = q.tz * sentido; return { x: q.x - z * lado, z: q.z + x * lado, tx: x, tz: z, curva: q.curva }; },
    passo(dt = DT) {
      /* motorista: curva a no máximo 4 m/s² de lado; freia só pelo que está na FAIXA dele e é sólido */
      const a = M.lugar(M.s + sentido * 25, M.lado), quer = Math.min(M.kmh / 3.6, Math.sqrt(4 / Math.max(1e-4, Math.abs(a.curva))));
      let freio = 0;
      for (const c of Ev.cena.carros) if (c.on) {
        const dx = c.position.x - P.x, dz = c.position.z - P.z, u = dx * M.frente.x + dz * M.frente.z, w = Math.abs(E.em(c.position.x, c.position.z).lado * sentido - M.lado);   // pela pista: na saída da curva, "em frente" é o mato
        const vc = Ev.atual && Ev.atual.tipo === 'fuga' ? Ev.atual.v : 0, aperta = M.v - vc;
        if (u > 0 && u < 120 && w < 2.4 && aperta > 0) freio = Math.max(freio, aperta * aperta / (2 * Math.max(0.3, u - 5.6)));
      }
      M.freioPior = Math.max(M.freioPior || 0, freio);
      M.v += Math.max(-(freio > 2.5 ? 8 : 4) * dt, Math.min(4 * dt, (freio > 2.5 ? 0 : quer) - M.v)); if (freio > 2.5) M.freou += dt;
      M.s += sentido * M.v * dt;
      const q = M.lugar(M.s, M.lado); P.set(q.x, 0, q.z); P.y = t.heightAt(q.x, q.z); M.frente.x = q.tx; M.frente.z = q.tz;
      jogo.passo(dt); player.health = 100; Ev.update(dt); V.update(dt); Pickups.update(dt, state.gameTime); A.update();
    },
    ate(s, f) { for (let i = 0; i < s / DT; i++) { M.passo(); if (f && f()) return true; } return !f; } };
  state.driving = true;
  return M;
}
module.exports = { volante, DT };
/* abre `tipo` assim que couber, andando */
const abrir = (M, tipo) => { let ev = null; M.ate(90, () => (ev = ev || M.Ev.comecar(tipo))); return ev; };

test('bloqueio: monta-se fora da vista, com reta para ver, avisa antes, e furar não segura o carro e paga na faixa', async t => {
  for (const [semente, sentido] of [[424242, 1], [777, -1], [1, 1]]) {
    const M = await volante(semente, { sentido }); M.ate(4);
    const ev = abrir(M, 'bloqueio'); assert.ok(ev, `semente ${semente}: não montou`);
    const P = M.player.pos, d0 = Math.hypot(ev.cx - P.x, ev.cz - P.z), v0 = M.v, C = M.Ev.cena.barreira;
    assert.ok(d0 > 180 && ev.gente.length === 3, `${d0.toFixed(0)} m, ${ev.gente.length} soldados`);
    let avisou = null; M.pegos.length = 0;
    M.ate(40, () => { if (avisou === null && M.falas.some(f => /BLOQUEIO NA PISTA/.test(f.h))) avisou = Math.hypot(ev.cx - P.x, ev.cz - P.z); return C.quebrou; });
    assert.ok(C.quebrou, 'o carro passou e a madeira ficou em pé'); assert.ok(avisou > 100, `avisou a ${avisou} m`);
    M.ate(20, () => ev.fim); M.ate(8);
    t.diagnostic(`${semente}: montou a ${d0.toFixed(0)} m, avisou a ${avisou.toFixed(0)} m, v ${v0.toFixed(1)} m/s, freou ${M.freou.toFixed(2)} s, pegou ${M.pegos.map(p => p.m).join(', ')}`);
    assert.equal(ev.fim, 'ganhou'); assert.equal(M.freou, 0, 'teve de frear');
    assert.ok(M.pegos.length >= 2, 'o prêmio não chegou');
  }
});

test('bloqueio: pelo acostamento passa livre e sem prêmio; a pé, sem inimigo, a carga do caminhão paga', async t => {
  const M = await volante(424242); M.ate(4);
  let ev = abrir(M, 'bloqueio'); assert.ok(ev);
  M.lado = 7.4; M.ate(60, () => ev.fim);
  assert.equal(ev.fim, 'contornou'); assert.equal(M.Ev.cena.barreira.quebrou, 0); assert.equal(M.freou, 0, 'o desvio não está livre');
  const N = await volante(777); N.ate(4); ev = abrir(N, 'bloqueio'); assert.ok(ev);
  N.ate(40, () => Math.hypot(ev.cx - N.player.pos.x, ev.cz - N.player.pos.z) < 60);
  N.state.driving = false; for (const e of ev.gente.slice()) e.damage(9999, e.group.position, { x: 1, y: 0, z: 0 }, false);
  const c = N.Ev.cena.carros[2], P = N.player.pos, antes = N.Pickups.actives().length;
  P.set(c.position.x - Math.sin(c.yaw) * 5, 0, c.position.z - Math.cos(c.yaw) * 5); P.y = N.jogo.t.heightAt(P.x, P.z);
  for (let i = 0; i < 80 && !ev.fim; i++) { N.jogo.passo(1 / 20); N.Ev.update(1 / 20); }
  t.diagnostic(`${ev.fim}, ${N.Pickups.actives().length - antes} itens`);
  assert.equal(ev.fim, 'ganhou'); assert.equal(N.Pickups.actives().length - antes, 4);
  assert.ok(N.falas.some(f => /BLOQUEIO DOMINADO/.test(f.h)));
});

test('carga em fuga: alcançável pelo veículo mais lento, nunca obriga a frear, três caixas pegas passando por cima', async t => {
  for (const [kmh, semente, sentido] of [[72, 424242, 1], [118, 777, 1], [84, 1, -1]]) {
    const M = await volante(semente, { kmh, sentido }); M.ate(6);
    const ev = abrir(M, 'fuga'); assert.ok(ev, 'não abriu'); M.pegos.length = 0;
    let vaoMin = 1e9, nasceu = null;
    M.ate(120, () => { if (ev.fase === 'fugindo' || ev.fase === 'embora') { nasceu = nasceu || ev.u - ev.eu; vaoMin = Math.min(vaoMin, ev.u - ev.eu); } return ev.fim; });
    t.diagnostic(`${kmh} km/h: nasceu a ${nasceu && nasceu.toFixed(0)} m, vão mínimo ${vaoMin.toFixed(1)} m, freou ${M.freou.toFixed(2)} s (pior ${M.freioPior.toFixed(1)} m/s²), ${ev.cargas} caixas em ${ev.t.toFixed(0)} s, pegou ${M.pegos.map(p => p.m).join(', ')}`);
    assert.equal(ev.cargas, 3); assert.equal(ev.fim, 'ganhou'); assert.equal(M.freou, 0, 'o caminhão obrigou a frear');
    assert.ok(nasceu > 100 && vaoMin > 6, 'colou no para-choque'); assert.ok(M.pegos.length >= 3, 'caixa que caiu e não deu para pegar');
  }
});

test('a rua não fica com sobra: o caminhão some fora da vista e a frota devolve o que tomou', async () => {
  const M = await volante(424242); M.ate(4);
  for (const tipo of ['fuga', 'bloqueio', 'fuga']) { const ev = abrir(M, tipo); assert.ok(ev, tipo); M.ate(150, () => ev.fim); }
  M.ate(60, () => !M.Ev.cena.carros.some(c => c.on || c.item) && !M.Ev.cena.barreira.on);
  assert.equal(M.frota.postos, M.frota.tirados);
  M.Ev.recomecar(); assert.equal(M.Ev.cena.barreira.on, false);
});

/* 420 s de volante. VAZIO é o segundo sem nada à vista para pegar, seguir ou
   cumprir: item na pista a menos de 90 m (é quando o facho aparece), parada a
   menos de 60 m, evento aberto a menos de 260 m, ou um aviso na tela. */
async function volta(semente, semNovos) {
  const M = await volante(semente, { sorteio: semente % 97, semNovos }), P = M.player.pos;
  let vazio = 0, maior = 0, corre = 0; const tipos = []; let ult = null;
  M.ate(420, () => {
    const ev = M.Ev.atual; if (ev && ev !== ult) { ult = ev; tipos.push(ev.tipo); }
    const cheio = M.A.ocupada() || (ev && Math.hypot(ev.x - P.x, ev.z - P.z) < 260 && ev.fase !== 'saindo') || M.E.paradas.some(p => Math.hypot(p.x - P.x, p.z - P.z) < 60) ||
      M.Pickups.actives().some(p => Math.hypot(p.root.position.x - P.x, p.root.position.z - P.z) < 90);
    if (cheio) corre = 0; else { vazio += DT; corre += DT; maior = Math.max(maior, corre); }
    return false;
  });
  return { vazio, maior, tipos, freou: M.freou, pegos: M.pegos.length };
}
test('sete minutos de volante: com os eventos da pista sobra pouco mais da metade do vazio, e ninguém freia', async t => {
  for (const semente of [424242, 777, 1]) {
    const a = await volta(semente, true), b = await volta(semente, false);
    t.diagnostic(`${semente}: vazio ${a.vazio.toFixed(0)} → ${b.vazio.toFixed(0)} s de 420, maior trecho ${a.maior.toFixed(0)} → ${b.maior.toFixed(0)} s, itens pegos ${a.pegos} → ${b.pegos}, freou ${b.freou.toFixed(1)} s | ${a.tipos.join(' ')} → ${b.tipos.join(' ')}`);
    assert.ok(b.vazio < 130 && b.vazio < a.vazio * 0.65, `vazio de ${b.vazio.toFixed(0)} s, contra ${a.vazio.toFixed(0)}`);
    assert.equal(b.freou, 0, 'um evento obrigou a frear'); assert.ok(b.pegos > a.pegos);
  }
});
