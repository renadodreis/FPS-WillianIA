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
  /* O PRÊMIO NA FAIXA, por fora: o tamanho com que cada item do Pickups.spawn nasceu, e quem o
     recolheu pelo objeto (a VoltaDaPista; o ímã de quem anda a pé recolhe por dentro do pickups.js,
     e no motorista de mentira também puxa quem dirige) com que tamanho */
  const nasceu = new Map(), faixa = [], spawn = Pickups.spawn, recolher = Pickups.recolher;
  Pickups.spawn = (...a) => { const p = spawn(...a); if (p) nasceu.set(p, { escala: p.root.scale.x, t: state.gameTime }); return p; };
  Pickups.recolher = (p, ...a) => {
    const n = nasceu.get(p);           // a idade conta a mesma vida: o pool reusa a peça que o ímã recolheu
    if (n && Math.abs(state.gameTime - n.t - p.age) < 0.1) faixa.push({ tipo: p.type, porte: p.root.scale.x / n.escala, t: state.gameTime });
    nasceu.delete(p); return recolher(p, ...a);
  };
  const P = player.pos, carro = { destruido: false, group: { position: P } };
  const V = VP.criarVoltaDaPista({ Estrada: E, player, state, Pickups, avisar: (h, ms) => A.dizer(h, ms), ocupada: A.ocupada, addScore() {}, sorte: jogo.rand });
  const frota = { postos: 0, tirados: 0, por(i, c, sumiu) { frota.postos++; return { vida: 100, c, sumiu }; }, tirar() { frota.tirados++; } };
  /* o que o game.js liga: o procurado, a missão do morro, e quem anda pela rua (civis e robôs) */
  const extra = { procurado: false, missao: false, luta: false, gente: [] }, carros = [carro];
  const Ev = EV.criarEventos({ ...jogo.comum, atracoes: [], Enemies: jogo.Enemies, Estrada: E, lugares: E.paradas.map((p, i) => ({ ...L[i], hx: p.hx, hz: p.hz })), semente: semente + sorteio * 977, frota, carros,
    avisar: (h, ms, o) => A.dizer(h, ms, { nivel: 2, ...o }), calar() {}, frente: () => M.frente, Pickups, naPista: V.soltar,
    procurado: () => extra.procurado, emMissao: () => extra.missao, emLuta: () => extra.luta, gente: () => extra.gente });
  if (semNovos) { const c = Ev.comecar; const passo = Ev.diretor.passo; Ev.diretor.passo = (dt, l, te, ap) => passo(dt, l, te, ap, false); void c; }
  const M = { jogo, Ev, E, V, A, Pickups, falas, pegos, faixa, frota, VO, extra, carros, RITMO: EV.RITMO_EVENTO, player, state, s: s0, v: 0, lado: 1.9, kmh, freou: 0, frente: { x: 0, z: -1 },
    lugar(s, lado) { const q = E.pontoEm(s), x = q.tx * sentido, z = q.tz * sentido; return { x: q.x - z * lado, z: q.z + x * lado, tx: x, tz: z, curva: q.curva }; },
    passo(dt = DT) {
      /* motorista: curva a no máximo 4 m/s² de lado; freia só pelo que está na FAIXA dele e é sólido */
      const a = M.lugar(M.s + sentido * 25, M.lado), quer = Math.min(M.kmh / 3.6, Math.sqrt(4 / Math.max(1e-4, Math.abs(a.curva))));
      let freio = 0;
      for (const c of Ev.cena.carros) if (c.on) {
        const dx = c.position.x - P.x, dz = c.position.z - P.z, u = dx * M.frente.x + dz * M.frente.z, q = E.em(c.position.x, c.position.z);
        const w = u > 12 && q.via === E.em(P.x, P.z).via ? Math.abs(q.lado * sentido - M.lado) : Math.abs(dx * M.frente.z - dz * M.frente.x);   // pela pista: na saída da curva, "em frente" é o mato. No cruzamento, o caminhão parado na rua do lado não está na faixa; e de perto vale a reta: a 3,8 m de lado, na outra faixa, a pista lhe dava 1,7 m por um quadro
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
/* o prêmio da pista é do tamanho de quem passa de carro (o item a pé, a 24 m do volante, é um
   ponto) e entra pela VoltaDaPista, passando por cima, e não pelo ímã de quem está a pé */
const noVolante = (faixa, n) => {
  assert.ok(faixa.length >= n, `só ${faixa.length} de ${n} prêmios entraram pela faixa`);
  for (const f of faixa) assert.ok(f.porte >= 2, `${f.tipo} do tamanho de item a pé (×${f.porte.toFixed(2)})`);
};
/* abre `tipo` assim que couber, andando */
const abrir = (M, tipo) => { let ev = null; M.ate(90, () => (ev = ev || M.Ev.comecar(tipo))); return ev; };

test('bloqueio: monta-se fora da vista, com reta para ver, avisa antes, e furar não segura o carro e paga na faixa', async t => {
  for (const [semente, sentido] of [[424242, 1], [777, -1], [1, 1]]) {
    const M = await volante(semente, { sentido }); M.ate(4);
    const ev = abrir(M, 'bloqueio'); assert.ok(ev, `semente ${semente}: não montou`);
    const P = M.player.pos, d0 = Math.hypot(ev.cx - P.x, ev.cz - P.z), v0 = M.v, C = M.Ev.cena.barreira;
    assert.ok(d0 > 180 && ev.gente.length === 3, `${d0.toFixed(0)} m, ${ev.gente.length} soldados`);
    let avisou = null; M.pegos.length = 0; M.faixa.length = 0;
    M.ate(40, () => { if (avisou === null && M.falas.some(f => /BLOQUEIO NA PISTA/.test(f.h))) avisou = Math.hypot(ev.cx - P.x, ev.cz - P.z); return C.quebrou; });
    assert.ok(C.quebrou, 'o carro passou e a madeira ficou em pé'); assert.ok(avisou > 100, `avisou a ${avisou} m`);
    M.ate(20, () => ev.fim); M.ate(8);
    t.diagnostic(`${semente}: montou a ${d0.toFixed(0)} m, avisou a ${avisou.toFixed(0)} m, v ${v0.toFixed(1)} m/s, freou ${M.freou.toFixed(2)} s, pegou ${M.pegos.map(p => p.m).join(', ')} | na faixa ${M.faixa.map(f => `${f.tipo} ×${f.porte.toFixed(2)}`).join(', ')}`);
    assert.equal(ev.fim, 'ganhou'); assert.equal(M.freou, 0, 'teve de frear');
    assert.ok(M.pegos.length >= 2, 'o prêmio não chegou');
    noVolante(M.faixa, 2);
  }
});

/* ele só cabia em uns 5 pontos da volta, sempre os mesmos, e dirigindo 11 minutos se via um */
test('bloqueio: cabe em vários lugares da volta, e em todos se passa sem frear', async t => {
  const onde = [];
  for (const sentido of [1, -1]) {
    const M = await volante(424242, { sentido }), L = M.E.comprimento;
    for (let s = 0; s < L; s += 40) {
      M.s = s; M.v = 18; M.freou = 0; M.ate(1.2);
      const ev = M.Ev.comecar('bloqueio'); if (!ev) continue;
      const aqui = ((ev.s % L) + L) % L, novo = !onde.some(o => o.sentido === sentido && Math.abs(o.s - aqui) < 100);
      if (novo) { onde.push({ s: aqui, sentido }); M.freou = 0; M.ate(45, () => ev.fim); assert.equal(ev.fim, 'ganhou', `em ${aqui.toFixed(0)}`); assert.equal(M.freou, 0, `freou em ${aqui.toFixed(0)}`); }
      M.Ev.recomecar();
    }
  }
  t.diagnostic(onde.map(o => `${o.sentido > 0 ? '+' : '-'}${o.s.toFixed(0)}`).join(' '));
  assert.ok(onde.length >= 9, `só ${onde.length} lugares`);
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
    const ev = abrir(M, 'fuga'); assert.ok(ev, 'não abriu'); M.pegos.length = 0; M.faixa.length = 0;
    let vaoMin = 1e9, nasceu = null;
    M.ate(120, () => { if (ev.fase === 'fugindo' || ev.fase === 'embora') { nasceu = nasceu || ev.u - ev.eu; vaoMin = Math.min(vaoMin, ev.u - ev.eu); } return ev.fim; });
    t.diagnostic(`${kmh} km/h: nasceu a ${nasceu && nasceu.toFixed(0)} m, vão mínimo ${vaoMin.toFixed(1)} m, freou ${M.freou.toFixed(2)} s (pior ${M.freioPior.toFixed(1)} m/s²), ${ev.cargas} caixas em ${ev.t.toFixed(0)} s, pegou ${M.pegos.map(p => p.m).join(', ')} | na faixa ${M.faixa.map(f => `${f.tipo} ×${f.porte.toFixed(2)}`).join(', ')}`);
    assert.equal(ev.cargas, 3); assert.equal(ev.fim, 'ganhou'); assert.equal(M.freou, 0, 'o caminhão obrigou a frear');
    assert.ok(nasceu > 100 && vaoMin > 6, 'colou no para-choque'); assert.ok(M.pegos.length >= 3, 'caixa que caiu e não deu para pegar');
    noVolante(M.faixa, 3);
  }
});

/* parado na faixa, o pisca-alerta (como o do trânsito, CTB art. 40 V): o caminhão ultrapassado espera quem o fechou, e
   andando não pisca. O desenho lê `B.alerta` (js/eventosdesenho.js) */
test('carga em fuga: fechado na faixa, o caminhão para e acende o pisca-alerta; andando, nunca', async () => {
  const M = await volante(424242, { kmh: 80 }); M.ate(6);
  const ev = abrir(M, 'fuga'); assert.ok(ev, 'não abriu'); M.ate(27, () => ev.fase === 'fugindo');
  const B = M.Ev.cena.carros.find(c => c.on); let andando = 0;
  M.ate(8, () => { if (B.alerta && ev.v > 1) andando++; return false; });
  assert.equal(andando, 0, 'o caminhão andando com o pisca-alerta');
  /* o jogador para 12 m à frente dele, na faixa dele, com ele a 8 m/s: a 4 m/s² ele para em 8 m (mais depressa ele passa
     por dentro de quem o fechou, e isso é outro assunto) */
  ev.v = 8; M.s += ev.u - ev.eu + 12; M.v = 0; M.kmh = 0; M.lado = M.E.em(B.position.x, B.position.z).lado;
  const em = []; M.ate(6, () => { em.push([+M.state.gameTime.toFixed(2), +ev.v.toFixed(2), !!B.alerta]); return false; });
  const parouEm = em.find(e => e[1] < 0.6), acendeu = em.find(e => e[2]);
  assert.ok(parouEm && acendeu, `parou ${JSON.stringify(parouEm)}, pisca-alerta ${JSON.stringify(acendeu)}, fim ${JSON.stringify(em.at(-1))}`);
  assert.ok(acendeu[0] - parouEm[0] >= 1.9, `acendeu ${(acendeu[0] - parouEm[0]).toFixed(2)} s depois de parar: quem só freia não pisca`);
  assert.ok(em.at(-1)[2], 'parado e apagou');
});

/* o comboio fica até 75 s parado na faixa, e de noite só as lanternas vermelhas o mostravam, iguais às de quem anda */
test('comboio: parado na faixa, os três caminhões acendem o pisca-alerta; andando, nunca', async () => {
  const M = await volante(424242, { kmh: 0 }); let viu = 0;
  for (let s = 0; s < M.E.comprimento && viu < 2; s += 180) {
    M.Ev.recomecar(); M.s = s; M.v = 0; M.kmh = 0; M.ate(0.5);
    const ev = M.Ev.comecar('comboio'); if (!ev) continue;
    const C = M.Ev.cena.carros; let andando = 0, parouEm = null, acendeu = null;
    M.ate(90, () => { if (ev.v > 1 && C.some(c => c.alerta)) andando++; if (ev.fase === 'parado' && parouEm === null) parouEm = M.state.gameTime; if (parouEm !== null && C.every(c => c.on && c.alerta)) acendeu = M.state.gameTime; return ev.fim || acendeu !== null; });
    if (parouEm === null) continue;
    viu++; assert.equal(andando, 0, `s ${s}: andando com o pisca-alerta`);
    assert.ok(acendeu !== null, `s ${s}: parado na faixa e sem pisca-alerta`);
    assert.ok(acendeu - parouEm >= 1 && acendeu - parouEm < 4, `s ${s}: acendeu ${(acendeu - parouEm).toFixed(2)} s depois de parar`);
  }
  assert.ok(viu >= 2, `cenário: só ${viu} comboios pararam`);
});

/* ele pode nascer a até 420 m e era dado por perdido a 330: "alcance o caminhão" e "o caminhão
   escapou" saíam juntos. Pontos da volta em que ele nasce longe assim, medidos por fora */
test('carga em fuga: quando ele nasce longe, ainda dá para alcançar e pegar as três caixas', async t => {
  let longe = 0;
  for (const [semente, sentido, s] of [[424242, 1, 880], [424242, -1, 1320], [777, 1, 1480], [31337, -1, 1360]]) {
    const M = await volante(semente, { sentido, kmh: 84 }); M.s = s; M.v = 20; M.ate(1.2);
    const ev = M.Ev.comecar('fuga'); assert.ok(ev, 'não abriu'); M.ate(27, () => ev.fase === 'fugindo');
    const vao = ev.u - ev.eu; if (vao > 335) longe++;
    M.ate(130, () => ev.fim); t.diagnostic(`${semente}@${s}: nasceu a ${vao.toFixed(0)} m, ${ev.cargas} caixas, ${ev.fim}`);
    assert.equal(ev.fim, 'ganhou', `${semente}@${s}, nascido a ${vao.toFixed(0)} m`); assert.equal(M.freou, 0, 'obrigou a frear');
  }
  assert.ok(longe >= 3, `cenário: só ${longe} nasceram longe`);
});

/* "COMBOIO VAI PARAR a 320 m atrás", e 6 s depois ele sumia: quem dirige não volta */
test('dirigindo, comboio, invasão e suprimento nascem à frente, e nenhum avisa para sumir logo', async t => {
  for (const [semente, sentido] of [[424242, 1], [424242, -1], [777, 1]]) {
    const M = await volante(semente, { sentido, kmh: 80 }), P = M.player.pos, conta = {};
    for (const tipo of ['comboio', 'invasao', 'suprimento']) for (let s = 0; s < M.E.comprimento; s += 180) {
      M.Ev.recomecar(); M.s = s; M.v = 20; M.freou = 0; M.ate(1.2);
      const ev = M.Ev.comecar(tipo); if (!ev) continue;
      const c = conta[tipo] ||= { n: 0, atras: 0, some: 0, freou: 0 }; c.n++;
      if ((ev.x - P.x) * M.frente.x + (ev.z - P.z) * M.frente.z < 0) c.atras++;
      if (M.ate(8, () => ev.fim)) c.some++;
      if (tipo === 'suprimento') { M.falas.length = 0; M.ate(30, () => ev.fim); for (const f of M.falas) if (/ atrás/.test(f.h)) c.tarde = (c.tarde || 0) + 1; }
      if (tipo === 'comboio') { M.ate(25, () => ev.fim); if (M.freou) c.freou++; }
    }
    t.diagnostic(`${semente}/${sentido}: ${JSON.stringify(conta)}`);
    for (const [tipo, c] of Object.entries(conta)) assert.deepEqual([c.atras, c.some, c.tarde || 0], [0, 0, 0], `${tipo} em ${semente}/${sentido}: ${JSON.stringify(c)}`);
    assert.ok(conta.comboio.n >= 5 && conta.invasao.n >= 3 && conta.suprimento.n >= 12, `cenário: ${JSON.stringify(conta)}`);
  }
});

/* ele parava, descia cinco soldados e dizia "COMBOIO PAROU" para quem só vinha na outra mão: cruzar já
   dava mais de 1 s a menos de 22 m. Quem para ao lado, ou fica na cola, continua sendo percebido */
test('cruzar com o comboio, ou passar por ele parado, não é ataque; parar ao lado é', async t => {
  const M = await volante(424242, { kmh: 72 }), P = M.player.pos, perto = () => Math.min(...M.Ev.cena.carros.filter(c => c.on).map(c => Math.hypot(c.position.x - P.x, c.position.z - P.z)));
  const conta = { passou: 0, brigou: 0, parou: 0, reagiu: 0 };
  for (let s = 0; s < M.E.comprimento && conta.passou < 6; s += 180) {
    M.Ev.recomecar(); M.s = s; M.v = 20; M.kmh = 72; M.ate(1.2);
    const ev = M.Ev.comecar('comboio'); if (!ev) continue;
    let chegou = false; M.ate(60, () => { const d = perto(); if (d < 12) chegou = true; return ev.fase === 'briga' || ev.fim || (chegou && d > 40); });
    if (!chegou) continue;
    conta.passou++; if (ev.fase === 'briga') conta.brigou++;
  }
  for (let s = 0; s < M.E.comprimento && conta.parou < 3; s += 180) {
    M.Ev.recomecar(); M.s = s; M.v = 20; M.kmh = 72; M.ate(1.2);
    const ev = M.Ev.comecar('comboio'); if (!ev || !M.ate(60, () => ev.fase === 'briga' || ev.fim || perto() < 15) || ev.fase === 'briga' || ev.fim) continue;
    conta.parou++; const c = M.Ev.cena.carros.find(k => k.on);
    for (let i = 0; i < 90 && ev.fase !== 'briga'; i++) { P.x = c.position.x + 9; P.z = c.position.z; M.jogo.passo(DT); M.player.health = 100; M.state.driving = false; M.Ev.update(DT); }
    M.state.driving = true; if (ev.fase === 'briga') conta.reagiu++;
  }
  t.diagnostic(JSON.stringify(conta));
  assert.ok(conta.passou >= 4 && conta.parou >= 2, `cenário: ${JSON.stringify(conta)}`);
  assert.equal(conta.brigou, 0, `${conta.brigou} de ${conta.passou} comboios atacaram quem só passou`); assert.equal(conta.reagiu, conta.parou, 'parou ao lado e ninguém reagiu');
});

test('a rua não fica com sobra: o caminhão some fora da vista e a frota devolve o que tomou', async () => {
  const M = await volante(424242); M.ate(4);
  for (const tipo of ['fuga', 'bloqueio', 'fuga']) { const ev = abrir(M, tipo); assert.ok(ev, tipo); M.ate(150, () => ev.fim); }
  M.ate(60, () => !M.Ev.cena.carros.some(c => c.on || c.item) && !M.Ev.cena.barreira.on);
  assert.equal(M.frota.postos, M.frota.tirados);
  /* JOGAR DE NOVO com o bloqueio montado e a madeira em pé, à vista: a varredura não a tiraria */
  const ev = abrir(M, 'bloqueio'), C = M.Ev.cena;
  assert.ok(ev && C.barreira.on && !C.barreira.quebrou, 'cenário: o bloqueio não montou');
  M.Ev.recomecar();
  assert.deepEqual([C.barreira.on, C.carros.some(c => c.on || c.item), M.Ev.atual], [false, false, null], 'sobrou peça do bloqueio');
  assert.ok(M.Ev.comecar('bloqueio'), 'depois do recomecar o bloqueio não monta mais');
});

/* 420 s de volante. VAZIO é o segundo sem nada à vista para pegar, seguir ou
   cumprir: item na pista a menos de 90 m (é quando o facho aparece), parada a
   menos de 60 m, evento aberto a menos de 260 m, ou um aviso na tela. */
async function volta(semente, semNovos, sorteio) {
  const M = await volante(semente, { sorteio, semNovos }), P = M.player.pos;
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
/* Um segundo a mais num evento muda a hora e o lugar de todos os seguintes: a mesma semente com outro sorteio dava de
   98 a 133 s de vazio (medido em 14 voltas, antes e depois do posto novo). Por isso a régua é a média de seis voltas. */
test('sete minutos de volante: com os eventos da pista sobra pouco mais da metade do vazio, e ninguém freia', async t => {
  const V = [];
  for (const semente of [424242, 777, 1]) for (const sorteio of [semente % 97, 4]) {
    const a = await volta(semente, true, sorteio), b = await volta(semente, false, sorteio);
    t.diagnostic(`${semente}/${sorteio}: vazio ${a.vazio.toFixed(0)} → ${b.vazio.toFixed(0)} s de 420, maior trecho ${a.maior.toFixed(0)} → ${b.maior.toFixed(0)} s, itens pegos ${a.pegos} → ${b.pegos}, freou ${b.freou.toFixed(1)} s | ${a.tipos.join(' ')} → ${b.tipos.join(' ')}`);
    assert.ok(b.vazio < a.vazio * 0.75, `vazio de ${b.vazio.toFixed(0)} s, contra ${a.vazio.toFixed(0)}`);
    assert.equal(b.freou, 0, 'um evento obrigou a frear'); assert.ok(b.pegos > a.pegos);
    V.push([a.vazio, b.vazio]);
  }
  const [a, b] = [0, 1].map(k => V.reduce((s, v) => s + v[k], 0) / V.length);
  assert.ok(b < 130 && b < a * 0.65, `vazio médio de ${b.toFixed(0)} s, contra ${a.toFixed(0)}`);
});

/* ONDE ELE NASCE, medido por fora do produto: relevo a cada 0,5 m e tronco/pedra
   (círculo de bala, na faixa de altura dele) na reta do olho de quem vem na faixa (1,2 m, a 1,9 m do eixo)
   ao alto da madeira. Em 424242 um bloqueio se via de 110 m, sumia atrás de uma
   lombada de 80 a 30 m e reaparecia em cima do carro. A pista passa a 95 m da
   cidade, e serra e morro (s 1115 a 1745) são curva do começo ao fim: a regra da
   reta já os deixa de fora, e aqui isso se cobra. */
async function lugaresDoBloqueio(sementes) {
  const CL = await importar('citylayout.js'), out = [];
  for (const semente of sementes) for (const sentido of [1, -1]) {
    const M = await volante(semente, { sentido }), hA = M.jogo.t.heightAt, obst = M.jogo.comum.obstaclesNear;
    for (let s0 = 0; s0 < M.E.comprimento; s0 += 180) {
      M.Ev.recomecar(); M.s = s0; M.v = 18; M.ate(2);
      const ev = M.Ev.comecar('bloqueio'); if (!ev) continue;
      const em = (u, l) => M.lugar(ev.s + ev.dir * u, l), b = em(0, M.VO.BLOQUEIO.LADO), yb = hA(b.x, b.z) + 0.98;
      const oculto = [110, 80, 50, 30].filter(d => {
        const a = em(-d, 1.9), ya = hA(a.x, a.z) + 1.2, n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5);
        for (let i = 1; i < n; i++) {
          const k = i / n, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k, y = ya + (yb - ya) * k;
          if (hA(x, z) > y) return true;
          for (const o of obst(x, z)) if (o.bala !== false && Math.hypot(o.x - x, o.z - z) < o.r * 0.8 && y < (Number.isFinite(o.y1) ? o.y1 : hA(o.x, o.z) + 3.4) && !(y < o.y0)) return true;
        }
        return false;
      });
      /* as peças pelo que o evento pôs no mundo: a madeira, os caminhões, a gente; e o desvio */
      const c = em(0, 0), C = M.Ev.cena, pecas = [C.barreira, ...C.carros.filter(k => k.on).map(k => k.position), ...ev.gente.map(e => e.group.position), em(-16, 7.4), em(16, 7.4)];
      /* o carro abandonado e o ponto de ônibus da beira da pista (Estrada.avulsos): o desenho, não a colisão */
      const avulso = Math.min(...M.E.avulsos.map(a => Math.min(...pecas.map(p => Math.hypot(a.x - p.x, a.z - p.z)))));
      out.push({ semente, sentido, s: Math.round(ev.s), oculto, serra: M.E.serra(c.x, c.z), morro: !!(hA.favela && hA.favela.dentro(c.x, c.z, 60)), cidade: pecas.some(p => CL.cityCategory(p.x, p.z)), avulso: Math.round(avulso) });
    }
  }
  return out;
}
test('bloqueio: de 110 m até 30 m quem vem na faixa vê a madeira; nunca na serra, no morro, na cidade ou junto de carro abandonado', async t => {
  const L = await lugaresDoBloqueio([424242, 777, 1, 31337]);
  t.diagnostic(`${L.length} bloqueios: ${L.map(l => `${l.semente}/${l.sentido}@${l.s}${l.oculto.length ? ' oculto ' + l.oculto : ''}${l.avulso <= 20 ? ' avulso a ' + l.avulso : ''}`).join(', ')}`);
  assert.ok(L.length >= 30, `cenário: só ${L.length} bloqueios`);
  for (const l of L) {
    assert.deepEqual(l.oculto, [], `${l.semente}/${l.sentido} em s ${l.s}: escondido a ${l.oculto} m`);
    assert.ok(l.serra < 3 && !l.morro && !l.cidade, JSON.stringify(l));
    assert.ok(l.avulso > 20, `${l.semente}/${l.sentido} em s ${l.s}: carro abandonado ou ponto de ônibus a ${l.avulso} m`);
  }
});

test('bloqueio: não nasce em cima de carro parado, de civil nem de robô da patrulha', async t => {
  const M = await volante(424242); M.ate(4);
  const longe = (p, ev) => Math.hypot(p.x - ev.cx, p.z - ev.cz);
  let ev = M.Ev.comecar('bloqueio'); assert.ok(ev, 'cenário');
  const ali = { x: ev.cx, z: ev.cz }, P = M.player.pos, r = [];
  /* a régua: sem ninguém, depois do recomecar ele volta ao mesmo lugar. Sem ela, "nenhum" nos
     três passava também quando o recomecar deixava a madeira ligada e nada montava mais */
  M.Ev.recomecar(); ev = M.Ev.comecar('bloqueio');
  assert.ok(ev && longe(ali, ev) < 1, `sem ninguém, o bloqueio ${ev ? 'foi a ' + longe(ali, ev).toFixed(1) + ' m' : 'não montou'}`);
  for (const como of ['carro', 'civil', 'robô']) {
    M.Ev.recomecar(); M.extra.gente = []; M.carros.length = 1;
    const coisa = { alive: true, destruido: false, group: { position: new M.jogo.THREE.Vector3(ali.x, 0, ali.z) } };
    if (como === 'carro') M.carros.push(coisa); else M.extra.gente = [coisa];
    ev = M.Ev.comecar('bloqueio');
    r.push(`${como}: ${ev ? longe(ali, ev).toFixed(0) + ' m' : 'nenhum'}`);
    assert.ok(!ev || longe(ali, ev) > 20, `${como}: o bloqueio nasceu a ${ev && longe(ali, ev).toFixed(1)} m dele`);
    void P;
  }
  t.diagnostic(r.join(', '));
});

/* medido antes: enquanto procurava onde nascer (até 25 s), o evento guardava o lugar do JOGADOR, e o losango vermelho
   ficava em cima dele no radar, sem nada ali */
test('carga em fuga: no radar só depois de o caminhão existir, e em cima dele', async () => {
  const M = await volante(424242, { kmh: 80 }), ev = (M.ate(20), abrir(M, 'fuga')); assert.ok(ev, 'não abriu');
  const ve = () => { const onde = []; M.Ev.pintar(new Proxy({}, { get: (_, k) => (k === 'translate' ? (x, y) => onde.push([x, y]) : () => {}), set: () => true }), 84, 240, 0, 0); return onde; };
  let antes = 0; M.ate(27, () => { if (ev.fase === 'saindo') { antes++; assert.deepEqual(ve(), [], 'losango sem caminhão'); } return ev.fase === 'fugindo'; });
  assert.ok(antes > 0, 'cenário: nasceu na hora'); assert.equal(ev.fase, 'fugindo');
  const [[x, y]] = ve(), c = M.Ev.cena.carros.find(q => q.on).position, dx = c.x - M.player.pos.x, dz = c.z - M.player.pos.z;
  assert.ok(Math.hypot(x, y) > 10 && Math.abs(Math.atan2(y, x) - Math.atan2(dz, dx)) < 0.05, `losango em ${x}, ${y}; caminhão em ${dx}, ${dz}`);
});

test('procurado ou na missão do morro, ninguém monta bloqueio nem caminhão em fuga; livre, monta', async t => {
  const conta = async (o, s = 150) => {
    const M = await volante(777); Object.assign(M.extra, o);
    const tipos = []; let ult = null;
    M.ate(s, () => { const ev = M.Ev.atual; if (ev && ev !== ult) { ult = ev; tipos.push(ev.tipo); } return false; });
    return { tipos, comeca: ['bloqueio', 'fuga'].map(tp => { M.Ev.recomecar(); return !!M.Ev.comecar(tp); }) };
  };
  const livre = await conta({}), proc = await conta({ procurado: true }), mis = await conta({ missao: true });
  t.diagnostic(JSON.stringify({ livre, proc, mis }));
  assert.ok(livre.tipos.some(tp => M_VOLANTE.includes(tp)) && livre.comeca.every(Boolean), 'cenário: livre não veio nenhum');
  for (const [nome, r] of [['procurado', proc], ['missão', mis]]) {
    assert.ok(!r.tipos.some(tp => M_VOLANTE.includes(tp)), `${nome}: ${r.tipos}`);
    assert.deepEqual(r.comeca, [false, false], `${nome}: começou`);
  }
});
const M_VOLANTE = ['bloqueio', 'fuga'];

/* Calados os da pista, quem dirige procurado ou na missão volta ao ritmo de quem anda a pé:
   o respiro inteiro entre um evento e o outro. Com o respiro de quem dirige no lugar, o diretor
   caía na fila comum a cada 27 a 66 s (8, 6 e 7 eventos em 7 min, contra 2, 2 e 3 a pé) */
test('procurado ou na missão, ao volante, os eventos comuns vêm no ritmo de quem anda a pé', async t => {
  const r = [];
  for (const semente of [424242, 777, 1]) for (const quieto of ['procurado', 'missao']) {
    const M = await volante(semente, { sorteio: semente % 97 }), D = M.Ev.diretor, R = M.RITMO.RESPIRO_S[0];
    M.extra[quieto] = true;
    const eventos = []; let ult = null;
    M.ate(420, () => {
      const ev = M.Ev.atual;
      if (ev !== ult) { if (ult) eventos[eventos.length - 1].fim = D.relogio; if (ev) eventos.push({ tipo: ev.tipo, ini: D.relogio }); ult = ev; }
      return false;
    });
    const vaos = eventos.slice(1).map((e, i) => e.ini - eventos[i].fim);
    r.push(`${semente}/${quieto}: ${eventos.map(e => `${e.tipo}@${e.ini.toFixed(0)}`).join(' ')} | vão ${vaos.map(v => v.toFixed(0)).join(',')}`);
    for (const v of vaos) assert.ok(v >= R - 2 * DT, `${semente}/${quieto}: o próximo veio ${v.toFixed(1)} s depois do fim, contra ${R} s a pé`);
  }
  t.diagnostic(r.join('; '));
});

/* dirigindo, o respiro encolhe (o `cedo` do diretor); a calma do morro não: 20 s depois de
   tomado, como a pé (test/eventos-diretor) */
test('dirigindo, depois do assalto ao morro o próximo evento também espera os 20 s da calma', async t => {
  const r = [];
  for (const semente of [424242, 777, 1]) {
    const M = await volante(semente), D = M.Ev.diretor;
    M.ate(300, () => D.feitos >= 1 && !M.Ev.atual);
    assert.ok(D.cedo > 0, 'cenário: o respiro de quem dirige não encolheu');
    M.extra.luta = true; M.ate(3); M.extra.luta = false;
    const t0 = D.relogio, n = D.feitos; let veio = null;
    M.ate(120, () => { if (D.feitos > n) veio = D.relogio - t0; return veio !== null; });
    r.push(`${semente}: cedo ${D.cedo.toFixed(1)} s, veio ${veio && veio.toFixed(1)} s depois`);
    assert.ok(veio !== null && veio >= 20 - 2 * DT, `${semente}: o próximo veio ${veio} s depois do assalto`);
  }
  t.diagnostic(r.join('; '));
});
