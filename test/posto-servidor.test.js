/* ================================================================
   A BOMBA DO POSTO NA PARTIDA ONLINE — a autoridade é do SERVIDOR (server.js `estourarBomba`,
   js/veiculo-vida.js BOMBA), como a vida do carro.

   Antes ela só estourava na tela de quem jogou a granada, e por isso virou enfeite intocável
   online. Agora a bala e o estilhaço vão pelo `vehicleHit` e pelo `vehicleBlast` (com `bomba` no
   lugar de `v`), pelas MESMAS travas e o MESMO orçamento; ela estoura para todos (`bombaEstourou`,
   uma vez), fere em volta pela regra da explosão de veículo com o crédito para quem atirou, tira
   da lataria dos carros ao lado e das outras bombas; a cadeia termina; estourada não abastece (o
   servidor diz por quê); quem entra no meio recebe o estado no `init`; a partida seguinte começa
   com elas inteiras.

   Âncora: as bombas da semente saem do relevo montado AQUI por outro caminho (o das bombas do
   cliente, js/paradas.js via `bombasDaPista`), e os números da regra se contam à mão: 160 de vida,
   26 do fuzil (o 7º tiro estoura), a reta 110·(1 − d/5) + 20 do estilhaço.
   Servidor na porta do sistema (PORT=0), um por caso (balde e partida não passam de um ao outro).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { spawnServer, connect, once, ack, sleep, collect } = require('./helpers/servidor-socket');

const SEED = 424242;
const ENV = { WORLD_SEED: String(SEED), VEICULO_QUEIMA_S: '1' };
let VV, bombas, frota;
before(async () => {
  const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const { createTerrain } = await import('../js/terrain.js'), P = await import('../js/paredes.js');
  VV = await import('../js/veiculo-vida.js');
  const antes = Math.random; Math.random = P.mulberry32(SEED);   // o relevo do servidor, não um qualquer
  let T;
  try { T = createTerrain({ lerp, clamp }); T.buildHeightGrid(1100, 220); } finally { Math.random = antes; }
  const W = P.construirMundoSolido({ worldSeed: SEED, heightAt: T.heightAt, slopeAt: T.slopeAt, WATER_LEVEL: T.WATER_LEVEL, CITY: T.CITY });
  bombas = VV.bombasDaPista(T.heightAt); frota = VV.frotaDoPlano(W.plano, T.heightAt);
  assert.equal(bombas.length, 4, 'a semente não tem as quatro bombas');
});
const centro = b => [b.x, b.y + 1, b.z];
const ao = (b, dx, dz = 0) => [b.x + dx, b.y, b.z + dz];

/* um servidor novo, `n` jogadores (cada um com nick QA<i>) e a partida começada */
async function partida(t, n, env = {}) {
  const srv = await spawnServer({ ...ENV, ...env }, 'fps-posto');
  t.after(() => srv.stop());
  const cs = [];
  for (let i = 0; i < n; i++) {
    const c = await connect(srv.port);
    c.s.emit('hello', { nick: 'QA' + i });
    cs.push(c); t.after(() => c.s.close());
  }
  const começou = cs.map(c => once(c.s, 'matchStart'));
  await ack(cs[0].s, 'claimHost', { code: 'QA123' });
  cs[0].s.emit('requestStart');
  await Promise.all(começou);
  return { srv, cs };
}
const onde = (c, pos, extra = {}) => c.s.emit('state', { pos, rotY: 0, heldWeapon: 'FUZIL', ...extra });
async function tiros(c, n, payload, gap = 110) { for (let i = 0; i < n; i++) { c.s.emit('vehicleHit', payload); await sleep(gap); } }
async function estilhacos(c, n, payload, gap = 350) { for (let i = 0; i < n; i++) { c.s.emit('vehicleBlast', payload); await sleep(gap); } }

describe('a bomba do posto, online', () => {
  it('a bala estoura a bomba para TODOS, uma vez, fere quem está perto com o crédito de quem atirou, e pega a vizinha', async t => {
    const { srv, cs } = await partida(t, 3);
    const [a, b, c] = cs, b0 = bombas[0];
    onde(a, ao(b0, 20)); onde(b, ao(b0, 0, -2)); onde(c, ao(b0, 40));
    await sleep(200);
    const estB = collect(b.s, 'bombaEstourou'), estC = collect(c.s, 'bombaEstourou'), hitB = collect(b.s, 'youWereHit'), hitC = collect(c.s, 'youWereHit'), hitA = collect(a.s, 'youWereHit');
    const tiro = { bomba: 0, dmg: 26, weapon: 'FUZIL', fromPos: ao(b0, 20) };
    await tiros(a, 6, tiro); await sleep(150);
    assert.equal(estC.length, 0, 'estourou antes do 7º tiro de fuzil (6 × 26 = 156 de 160)');
    await tiros(a, 1, tiro); await sleep(250);
    assert.deepEqual(estC.map(e => [e.b, e.by]), [[0, a.init.id]], `quem estava longe não viu o estouro: ${JSON.stringify(estC)}`);
    assert.deepEqual(estB.map(e => e.b), [0]);
    assert.ok(estC[0].pos.every((v, k) => Math.abs(v - centro(b0)[k]) < 1e-6), `o estouro não foi na bomba: ${estC[0].pos}`);
    // a 2 m: 10 + 110·(1 − 2/8) = 92,5 → 93 (a explosão de veículo); a 20 e a 40 m, nada
    assert.deepEqual(hitB.map(h => [h.weapon, h.shooterId, h.dmg]), [['POSTO', a.init.id, VV.danoDaExplosaoDoVeiculo(2)]]);
    assert.equal(VV.danoDaExplosaoDoVeiculo(2), 93);
    assert.deepEqual([hitA.length, hitC.length], [0, 0], 'a explosão feriu quem estava longe');
    // estourada, mais tiro não faz nada
    await tiros(a, 4, tiro); await sleep(200);
    assert.equal(estC.length, 1, 'a bomba estourou de novo');
    // a vizinha, a 3,2 m, levou 110·(1 − 3,2/5) + 20 = 60: com 100, 3 tiros (78) não a estouram, o 4º (104) sim
    const tiro1 = { ...tiro, bomba: 1 };
    await sleep(900); await tiros(a, 3, tiro1); await sleep(200);
    assert.equal(estC.length, 1, 'a vizinha estourou com 78 (a explosão tirou mais que 60?)');
    await tiros(a, 1, tiro1); await sleep(250);
    assert.deepEqual(estC.map(e => e.b), [0, 1], 'a explosão não tirou vida da vizinha (ela aguentou 104)');
    // o crédito: quem morreu disso diz quem o feriu, e o servidor viu
    const morte = once(c.s, 'playerKilled');
    b.s.emit('died', { killerId: a.init.id, weapon: 'POSTO', cause: { type: 'player' } });
    const m = await morte;
    assert.deepEqual([m.victimId, m.killerId], [b.init.id, a.init.id], `a eliminação não foi para quem estourou a bomba: ${JSON.stringify(m)}`);
    // quem entra no meio já recebe as duas estouradas
    const d = await connect(srv.port);
    t.after(() => d.s.close());
    assert.deepEqual(d.init.bombas.map(q => q.estourou), [true, true, false, false], `init: ${JSON.stringify(d.init.bombas)}`);
    assert.ok(d.init.bombas[0].haS > 0.5 && d.init.bombas[0].haS < 10, `há quanto tempo: ${d.init.bombas[0].haS}`);
  });

  it('o estilhaço: granada perto tira a reta dela (duas a 1 m); a 5,5 m e o pedido acima da reta não contam; o foguete tira o dobro', async t => {
    const { cs } = await partida(t, 3);
    const [a, , c] = cs, b0 = bombas[0], b3 = bombas[3];
    onde(a, ao(b0, 20)); onde(c, ao(b0, 60));
    await sleep(200);
    const est = collect(c.s, 'bombaEstourou');
    const [x, y, z] = centro(b0);
    // a 5,5 m, fora do raio (5): três "130" não tiram nada — tirassem, a 1ª granada de 1 m abaixo a estouraria
    await estilhacos(a, 3, { bomba: 0, dmg: 130, kind: 'GRANADA', impactPos: [x + 5.5, y, z] });
    // a 4 m a reta dá 42: o pedido de 130 é cortado. Três (126) não estouram
    await estilhacos(a, 3, { bomba: 0, dmg: 130, kind: 'GRANADA', impactPos: [x - 4, y, z] });
    await sleep(200);
    assert.equal(est.length, 0, 'o servidor confiou no dano pedido (ou no raio do veículo)');
    // a 1 m, 108: a primeira leva 126 + 108 = 234 ≥ 160
    await estilhacos(a, 1, { bomba: 0, dmg: 108, kind: 'GRANADA', impactPos: [x, y, z + 1] });
    await sleep(200);
    assert.deepEqual(est.map(e => e.b), [0], `granada a 1 m: ${JSON.stringify(est)}`);
    // o foguete a 3 m: 64 × 2 = 128 num, 256 em dois (sem o dobro, 128: não estouraria)
    const [x3, y3, z3] = centro(b3);
    // (pedido duas vezes de uma vez: a mesma detonação conta uma por bomba)
    await estilhacos(a, 2, { bomba: 3, dmg: 64, kind: 'BAZUCA', impactPos: [x3 + 3, y3, z3] }, 0); await sleep(500);
    assert.equal(est.length, 1, 'um foguete a 3 m, repetido, estourou a bomba inteira');
    await estilhacos(a, 1, { bomba: 3, dmg: 64, kind: 'BAZUCA', impactPos: [x3 + 3, y3, z3] }, 300);
    assert.deepEqual(est.map(e => e.b), [0, 3], 'dois foguetes a 3 m não estouraram a bomba (o dobro do foguete)');
  });

  it('as MESMAS travas do tiro em veículo: cadência dividida com a lataria, alcance e origem', async t => {
    const { cs } = await partida(t, 4);
    const [a, longe, c, perto] = cs, b0 = bombas[0], gt = frota.find(v => v.tipo === 'esportivo' && Math.hypot(v.x - b0.x, v.z - b0.z) < 40);
    // cada um no lugar desde o primeiro pacote (mudar de lugar de uma vez é teleporte, e o servidor não aceitaria)
    onde(a, ao(b0, 20)); onde(c, ao(b0, 60)); onde(longe, ao(b0, 0, 330)); onde(perto, ao(b0, 0, 300));
    await sleep(200);
    const est = collect(c.s, 'bombaEstourou'), hp = collect(c.s, 'vehicleHp');
    // 12 acertos no carro no mesmo segundo enchem a cadência: os 7 da bomba que vêm logo depois não contam
    await tiros(a, 12, { v: gt.id, dmg: 26, weapon: 'FUZIL' }, 20);
    await tiros(a, 7, { bomba: 0, dmg: 26, weapon: 'FUZIL' }, 20);
    await sleep(300);
    assert.equal(hp.filter(h => h.v === gt.id).length, 12, 'o carro não levou os 12');
    assert.equal(est.length, 0, 'a bomba tem cadência própria (estourou com a janela cheia)');
    // origem longe de quem atira, e atirador fora do alcance (320 m + a bomba): nada
    await sleep(1100);
    await tiros(a, 8, { bomba: 0, dmg: 26, weapon: 'FUZIL', fromPos: ao(b0, 30) });
    await tiros(longe, 8, { bomba: 0, dmg: 26, weapon: 'FUZIL' });
    await sleep(200);
    assert.equal(est.length, 0, 'contou o tiro de origem forjada ou de fora do alcance');
    await tiros(perto, 7, { bomba: 0, dmg: 26, weapon: 'FUZIL' });
    await sleep(250);
    assert.deepEqual(est.map(e => [e.b, e.by]), [[0, perto.init.id]], 'dentro do alcance, os 7 tiros não estouraram a bomba');
  });

  /* bomba → carro → bomba: a 0 estoura, o carro na pista entre as ilhas queima e explode, e a explosão dele estoura a 3
     (a 7,7 m da 0, fora do alcance dela). Quem ficou no carro morre, e a eliminação é de quem estourou a primeira */
  it('a cadeia bomba, carro, bomba estoura cada uma uma vez e termina; a morte no carro é de quem atirou', async t => {
    const { cs } = await partida(t, 4);
    const [a, b, c, d] = cs, b0 = bombas[0], b3 = bombas[3];
    const i = frota.findIndex(v => v.tipo === 'esportivo' && Math.hypot(v.x - b0.x, v.z - b0.z) < 40), carro = frota[i];
    const lane = [(b0.x + b3.x) / 2, carro.y, (b0.z + b3.z) / 2];   // a pista entre as duas ilhas
    const pes = { a: ao(b0, 20, -12), b: ao(b0, 45), c: ao(b0, 60), d: [carro.x + 2, carro.y, carro.z] };
    let dirigindo = -1;
    const laco = setInterval(() => { onde(a, pes.a); onde(b, pes.b); onde(c, pes.c); onde(d, pes.d, { car: dirigindo }); }, 50);
    t.after(() => clearInterval(laco));
    await sleep(600);
    assert.equal((await ack(d.s, 'enterCar', { idx: i })).ok, true, 'não entrou no carro');
    dirigindo = i;
    for (const alvo of [[lane[0] + 8, lane[1], carro.z], lane]) {   // a 20 m/s, em passos que o servidor aceita
      const de = [...pes.d], n = Math.ceil(Math.hypot(alvo[0] - de[0], alvo[2] - de[2]));
      for (let k = 1; k <= n; k++) { pes.d = de.map((v, e) => v + (alvo[e] - v) * k / n); await sleep(50); }
    }
    await sleep(300);
    const ev = [], marca = n => d2 => ev.push([n, d2.b ?? d2.v]);
    c.s.on('bombaEstourou', marca('bomba')); c.s.on('vehicleBurning', marca('queima')); c.s.on('vehicleExploded', marca('explode'));
    const hp = collect(c.s, 'vehicleHp'), mortes = collect(c.s, 'playerKilled');
    // o carro fica com menos do que a bomba 0 tira dele (a reta 'POSTO' na lataria, ×3), e a 3 com menos do que o carro tira dela
    const L = (await import('../js/explosivo.js')).linhaDoVeiculo('POSTO');
    const dl = VV.distanciaAoVeiculo({ x: b0.x, y: b0.y + 1, z: b0.z }, { x: lane[0], y: lane[1], z: lane[2], yaw: 0 }, carro.tipo);
    const daBomba = VV.danoExplosivoNoVeiculo('POSTO', Math.round(L.max * (1 - dl / L.raio) + 20));
    const doCarro = VV.tetoNaBomba(Math.hypot(lane[0] - b3.x, lane[1] - (b3.y + 1), lane[2] - b3.z));
    assert.ok(daBomba > 100 && doCarro > 20, `a geometria do caso mudou: bomba→carro ${daBomba}, carro→bomba ${doCarro}`);
    let vida = VV.TIPOS[carro.tipo].vida;
    while (vida > daBomba) {
      if (vida - 390 > daBomba / 2) b.s.emit('vehicleBlast', { v: i, dmg: 130, kind: 'GRANADA', impactPos: [lane[0] + 3, lane[1], lane[2]] });
      else b.s.emit('vehicleHit', { v: i, dmg: 26, weapon: 'FUZIL' });
      await sleep(350);
      vida = hp.filter(h => h.v === i).at(-1)?.vida ?? vida;
    }
    assert.ok(vida > 0 && vida <= daBomba, `o carro ficou com ${vida}`);
    const k = Math.ceil((VV.BOMBA.VIDA - doCarro) / 26);
    assert.ok(k * 26 < VV.BOMBA.VIDA, 'a bomba 3 estouraria no preparo');
    await tiros(a, k, { bomba: 3, dmg: 26, weapon: 'FUZIL' }); await sleep(1100);
    assert.deepEqual(ev, [], `algo estourou no preparo: ${JSON.stringify(ev)}`);
    await tiros(a, 7, { bomba: 0, dmg: 26, weapon: 'FUZIL' });
    for (const ate = Date.now() + 5000; ev.length < 4 && Date.now() < ate;) await sleep(50);
    assert.deepEqual(ev, [['bomba', 0], ['queima', i], ['explode', i], ['bomba', 3]], `a cadeia: ${JSON.stringify(ev)}`);
    const mD = mortes.find(m => m.victimId === d.init.id);
    assert.ok(mD, 'quem ficou no carro não morreu na explosão dele');
    assert.equal(mD.killerId, a.init.id, 'a morte no carro não foi de quem estourou a bomba');
    clearInterval(laco);
    // eslint-disable-next-line fps/espera-fixa-longa -- provar que NADA mais acontece: duas queimas do servidor (VEICULO_QUEIMA_S=1) no relógio dele
    await sleep(2000);
    assert.equal(ev.length, 4, `a cadeia não terminou: ${JSON.stringify(ev)}`);
  });

  it('estourada não abastece: o servidor diz por quê; e a partida seguinte começa com as bombas inteiras', async t => {
    const { srv, cs } = await partida(t, 3, { NEXT_IN_S: '1' });
    const [a, b, c] = cs, b3 = bombas[3];
    const i = frota.findIndex(v => v.tipo === 'esportivo' && Math.hypot(v.x - b3.x, v.z - b3.z) < 40), carro = frota[i];
    const pes = { a: [carro.x + 2, carro.y, carro.z], b: ao(b3, 25, -10), c: ao(b3, 60) };
    let dirigindo = -1;
    const laco = setInterval(() => { onde(a, pes.a, { car: dirigindo }); onde(b, pes.b); onde(c, pes.c); }, 50);
    t.after(() => clearInterval(laco));
    await sleep(600);
    assert.equal((await ack(a.s, 'enterCar', { idx: i })).ok, true);
    dirigindo = i;
    const alvo = [b3.x + 2.6, carro.y, b3.z], de = [...pes.a], n = Math.ceil(Math.hypot(alvo[0] - de[0], alvo[2] - de[2]));
    for (let k = 1; k <= n; k++) { pes.a = de.map((v, e) => v + (alvo[e] - v) * k / n); await sleep(50); }
    // eslint-disable-next-line fps/espera-fixa-longa -- a régua é o relógio do servidor: parado há TANQUE.CONFERE_S (2 s)
    await sleep(2300);
    assert.deepEqual(await ack(a.s, 'abastecer', { v: i }), { ok: true }, 'inteira, a bomba não atendeu');
    const est = collect(c.s, 'bombaEstourou');
    await tiros(b, 7, { bomba: 3, dmg: 26, weapon: 'FUZIL' }); await sleep(300);
    assert.deepEqual(est.map(e => e.b), [3]);
    // eslint-disable-next-line fps/espera-fixa-longa -- o carro apanhou da explosão: a conta do parado (2 s, relógio do servidor) recomeça
    await sleep(2300);
    assert.deepEqual(await ack(a.s, 'abastecer', { v: i }), { ok: false, motivo: 'estourada' }, 'a estourada atendeu (ou não disse por quê)');
    // acaba a partida, e a seguinte nasce com as quatro inteiras
    clearInterval(laco);
    const proxima = once(a.s, 'nextMatch');
    for (const s of [a, b]) s.s.emit('died', { cause: { type: 'environment' } });
    await proxima;
    const começou = once(a.s, 'matchStart');
    await ack(a.s, 'claimHost', { code: 'QA123' }).catch(() => {});
    for (const s of cs) s.s.emit('hello', { nick: 'QA' });
    a.s.emit('requestStart');
    await começou;
    const e = await connect(srv.port);
    t.after(() => e.s.close());
    assert.deepEqual(e.init.bombas.map(q => q.estourou), [false, false, false, false], `a partida seguinte: ${JSON.stringify(e.init.bombas)}`);
  });
});

/* o BOT perto da bomba é jogador para o servidor: leva o mesmo `youWereHit` (weapon 'POSTO', fromPos = a bomba) e
   morre dele com a eliminação de quem atirou. Como no explosivo, ele procura QUEM atirou, não a bomba */
describe('o bot ferido pela bomba', () => {
  it('morre com a eliminação de quem atirou, e procura o atirador, não a bomba', () => {
    const Bots = require('../scripts/bots.js'), w = Bots.createBotWorld(), enviados = [];
    const bot = Bots.createBotState(0, { emit: (ev, d) => enviados.push([ev, d]) });
    Object.assign(bot, { id: 'bot0', alive: true, hp: 100, x: 137.5, y: 5.3, z: 461.9 });
    w.bots.push(bot);
    Bots.observePlayerUpdate(w.observedPlayers, { id: 'humano', pos: [139.5, 5.3, 449.9], rotY: 0 });
    Bots.onBotHit(w, bot, { dmg: 60, fromPos: [139.5, 6.34, 461.9], shooterId: 'humano', weapon: 'POSTO' }, 10);
    const a = bot.aware.get('humano');
    assert.deepEqual([a.known.x, a.known.z], [139.5, 449.9], `o bot foi procurar em ${JSON.stringify(a.known)}`);
    Bots.onBotHit(w, bot, { dmg: 60, fromPos: [139.5, 6.34, 461.9], shooterId: 'humano', weapon: 'POSTO' }, 10.5);
    const morte = enviados.find(([ev]) => ev === 'died');
    assert.ok(morte && morte[1].killerId === 'humano', `a morte: ${JSON.stringify(morte)}`);
  });
});
