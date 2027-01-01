/* ================================================================
   QUEM ESTÁ AO VOLANTE (OU NO MANCHE) CAI DA REDE — o servidor, os outros e os bots.

   A queda involuntária guarda o personagem (server.js RECONEXAO_S), e até aqui guardava também o
   veículo EXATAMENTE onde chegou a última pose: o carro a 20 m/s parava seco, o helicóptero ficava
   no ar, e na volta os dois saltavam até a tela de quem caiu (122 m para o carro, medido). Agora,
   MS sem pose de quem está dentro é veículo sem ninguém (js/veiculo-vida.js SEM_REDE): o carro ROLA
   até parar (FREIO_MS2) e o helicóptero desce (HELI_SOLTO), e o servidor repassa isso no
   `playerUpdate` de quem caiu, o pacote que já existe. Na volta, longe da pose do servidor, a pose
   dele é recusada SEM punição e o servidor diz onde o veículo ficou (`carRola` com `teu`).

   ÂNCORAS, nenhuma do código testado: a conta do carro à mão (v²/2a com 20 m/s e 7 m/s²: 28,57 m),
   a altura largada e 6 m/s, o que o OUTRO jogador recebe no fio, o espelho do bot (scripts/bots.js,
   o mesmo código que roda) e a punição lida no objeto do servidor (helpers/espia-estado.js).
   Servidor na porta do sistema (PORT=0), um por caso.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { io } = require('socket.io-client');
const { spawnServer, sleep } = require('./helpers/servidor-socket');
const Bots = require('../scripts/bots.js');

const FORA_MS = 6000, SEED = 424242;
const FLAGS = { cidade: false, gas: 'off', golem: false, animais: false };

async function servidor(t) {
  const arq = path.join(os.tmpdir(), `espia-volante-${process.pid}-${Date.now()}.txt`); fs.writeFileSync(arq, '');
  const srv = await spawnServer({ WORLD_SEED: String(SEED), GAS_DEFAULT: 'off', FLY_TIME: '2', NEXT_IN_S: '300', ESPIA_ESTADO: arq,
    NODE_OPTIONS: '--require ' + path.join(__dirname, 'helpers', 'espia-estado.js') }, 'fps-volante');
  t.after(() => srv.stop());
  srv.ler = () => fs.readFileSync(arq, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  return srv;
}
const entra = (porta, opts = {}) => {
  const s = io(`http://localhost:${porta}`, { transports: ['websocket'], forceNew: true, ...opts });
  return new Promise((ok, nao) => { const to = setTimeout(() => nao(new Error('sem init')), 4000); s.once('init', d => { clearTimeout(to); ok({ s, init: d }); }); });
};
/* A cai da rede (reconecta sozinho depois de FORA_MS, com a recuperação do socket.io); B é "os outros" */
async function partida(t, srv) {
  const a = await entra(srv.port, { reconnectionDelay: FORA_MS, reconnectionDelayMax: FORA_MS, randomizationFactor: 0 });
  const b = await entra(srv.port, { reconnection: false });
  t.after(() => { a.s.close(); b.s.close(); });
  a.s.emit('hello', { nick: 'A' }); b.s.emit('hello', { nick: 'B' });
  await new Promise((ok, nao) => a.s.timeout(4000).emit('claimHost', { code: 'QA123' }, (e, d) => (e || !d || !d.ok ? nao(new Error('claimHost')) : ok())));
  a.s.emit('setFlags', FLAGS); await sleep(200);
  const comeca = [a, b].map(c => new Promise(ok => c.s.once('matchStart', ok)));
  a.s.emit('requestStart');
  const [ms] = await Promise.all(comeca);
  return { a, b, plan: ms.plan };
}
/* o que o servidor tem do veículo agora (o `init` de quem chega) */
async function doServidor(porta, id) {
  const { s, init } = await entra(porta, { reconnection: false }); s.close();
  return init.veiculos.find(v => String(v.v) === String(id));
}
const d2 = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
const d3 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
/* punição do anti-teleporte de `id` desde `desde` (a do cenário, antes, não conta) */
function punicao(srv, id, desde) {
  const L = srv.ler().filter(x => x.q === 'strikes' && x.id === id), base = (L.filter(x => x.em < desde).at(-1) || { n: 0 }).n;
  return L.filter(x => x.em >= desde).map(x => x.n - base).filter(n => n > 0);
}

describe('ao volante, sem rede', () => {
  it('o carro a 20 m/s rola até parar (v²/2a), o mesmo no servidor, no outro e no bot; de volta ele reencaixa sem salto nem punição', async t => {
    const srv = await servidor(t), { a, b, plan } = await partida(t, srv), idA = a.s.id;
    const carros = plan.veiculos.filter(v => v.tipo !== 'heli'), car = carros.find(v => v.tipo === 'esportivo') || carros[0];
    const fx = Math.cos(car.ry), fz = -Math.sin(car.ry), V = 20;
    let tEnvio = Math.round(performance.now());
    const manda = async (d, ms = 50) => { tEnvio += ms; a.s.emit('state', { rotY: car.ry, t: tEnvio, ...d }); await sleep(ms); };
    for (let i = 0; i < 8; i++) await manda({ pos: [car.pos[0] + Math.sin(car.ry) * 2.5, car.pos[1], car.pos[2] + Math.cos(car.ry) * 2.5] });
    const r = await new Promise(ok => a.s.timeout(3000).emit('enterCar', { idx: car.v }, (e, d) => ok(e ? null : d)));
    assert.ok(r && r.ok !== false, `não entrou no carro: ${JSON.stringify(r)}`);
    const w = Bots.createBotWorld(); Bots.applyVehicleFleet(w, plan.veiculos);
    const ups = []; b.s.on('playerUpdate', d => { if (d.id === idA) ups.push({ em: Date.now(), pos: d.pos }); Bots.observeVehicleFromUpdate(w, d); });
    let p = car.pos.slice();
    for (let i = 0; i < 40; i++) { p = [p[0] + fx * V * 0.05, p[1], p[2] + fz * V * 0.05]; await manda({ pos: p, car: car.v }); }
    const pQueda = p.slice(), tQueda = Date.now();
    const caiu = new Promise(ok => a.s.once('disconnect', ok));
    a.s.io.engine.close();
    await caiu;   // o servidor vê 'transport close': queda involuntária, o personagem fica guardado
    const viu = [];
    for (let k = 0; k < 4; k++) { await sleep(1000); viu.push(d2((await doServidor(srv.port, car.v)).pos, pQueda)); }
    const esperado = V * V / (2 * 7);   // 28,57 m
    const sv = await doServidor(srv.port, car.v), bot = w.vehicleById.get(String(car.v)).pose;
    assert.ok(viu[0] > 5, `1 s depois da queda o carro do servidor não tinha saído do lugar: ${viu.map(n => n.toFixed(2))}`);
    assert.ok(Math.abs(d2(sv.pos, pQueda) - esperado) < 0.6, `o carro do servidor não rolou ${esperado.toFixed(2)} m: ${viu.map(n => n.toFixed(2))} → ${d2(sv.pos, pQueda).toFixed(2)}`);
    assert.ok(Math.hypot(bot.x - sv.pos[0], bot.z - sv.pos[2]) < 0.6, `o bot tem o carro em outro lugar: ${Math.hypot(bot.x - sv.pos[0], bot.z - sv.pos[2]).toFixed(2)} m do servidor`);
    assert.ok(ups.length && d2(ups.at(-1).pos, sv.pos) < 0.6, 'o outro não recebeu o carro rolando');
    // o personagem está dentro dele: para a zona, o acerto e quem entra no meio, ele está onde o carro parou
    const { s: chega, init } = await entra(srv.port, { reconnection: false }); chega.close();
    const eu = init.players.find(x => x.id === idA);
    assert.ok(eu && d3(eu.pos, sv.pos) < 1, `o servidor tem o personagem em ${eu && eu.pos}, e o carro em ${sv.pos}`);
    // a volta: a tela dele seguiu dirigindo sem rede e manda de onde está
    await new Promise(ok => (a.s.connected ? ok() : a.s.once('connect', ok)));
    assert.equal(a.s.id, idA, 'a volta não recuperou a sessão');
    /* o que ficou no caminho (rede muda: o TCP entrega na volta) é de ANTES, pelo relógio dele, e a tela seguia
       dirigindo: uma dessas poses cai perto de onde o carro parou. Nenhuma vale, nem a de perto */
    const tQ = tEnvio, velhas = [];
    for (let k = -2; k <= 6; k++) velhas.push([sv.pos[0] + fx * 1.5 * k, sv.pos[1], sv.pos[2] + fz * 1.5 * k]);
    for (const [i, q] of velhas.entries()) { a.s.emit('state', { rotY: car.ry, t: tQ + 50 * (i + 1), pos: q, car: car.v }); await sleep(50); }
    await sleep(200);
    const depoisDasVelhas = await doServidor(srv.port, car.v);
    assert.ok(d2(depoisDasVelhas.pos, sv.pos) < 0.3, `a pose velha que chegou na volta levou o carro ${d2(depoisDasVelhas.pos, sv.pos).toFixed(2)} m`);
    tEnvio = tQ + (Date.now() - tQueda);   // o relógio dele andou enquanto a rede estava fora
    const antes = ups.length, tVolta = Date.now();
    p = [pQueda[0] + fx * V * (tVolta - tQueda) / 1000, p[1], pQueda[2] + fz * V * (tVolta - tQueda) / 1000];
    let encaixe = null;
    a.s.on('carRola', d => { if (d.teu && !encaixe) { encaixe = d; p = d.pos.slice(); } });   // o cliente reencaixa onde o servidor diz
    for (let i = 0; i < 30; i++) await manda({ pos: p, car: car.v });
    await sleep(300);
    assert.ok(encaixe, 'o servidor não disse onde o carro ficou');
    assert.ok(d3(encaixe.pos, sv.pos) < 0.3, `o reencaixe não foi onde o carro parou: ${d3(encaixe.pos, sv.pos).toFixed(2)} m`);
    const saltos = ups.slice(Math.max(1, antes - 1)).map((u, i, L) => (i ? d3(u.pos, L[i - 1].pos) : 0));
    assert.ok(ups.length > antes + 10, `o outro não voltou a receber o carro: ${ups.length - antes}`);
    assert.ok(Math.max(...saltos) <= 2, `o outro viu o carro saltar ${Math.max(...saltos).toFixed(2)} m na volta`);
    assert.deepEqual(punicao(srv, idA, tQueda), [], 'a queda e a volta custaram punição do anti-teleporte');
  });

  /* num celular lento o quadro leva 150 ms e o `state` sai a cada 50: a pose vem repetida duas vezes e anda 3 m na terceira. O último par
     de poses dizia 0, e o carro parava seco para os outros enquanto a tela dele rolava */
  it('num aparelho lento (a pose anda a cada três pacotes) o carro rola como a 20 m/s', async t => {
    const srv = await servidor(t), { a, plan } = await partida(t, srv);
    const carros = plan.veiculos.filter(v => v.tipo !== 'heli'), car = carros.find(v => v.tipo === 'esportivo') || carros[0];
    const fx = Math.cos(car.ry), fz = -Math.sin(car.ry);
    let tEnvio = Math.round(performance.now());
    const manda = async d => { tEnvio += 50; a.s.emit('state', { rotY: car.ry, t: tEnvio, ...d }); await sleep(50); };
    for (let i = 0; i < 8; i++) await manda({ pos: [car.pos[0] + Math.sin(car.ry) * 2.5, car.pos[1], car.pos[2] + Math.cos(car.ry) * 2.5] });
    await new Promise(ok => a.s.timeout(3000).emit('enterCar', { idx: car.v }, ok));
    let p = car.pos.slice();
    for (let i = 0; i < 39; i++) { if (i % 3 === 0) p = [p[0] + fx * 3, p[1], p[2] + fz * 3]; await manda({ pos: p, car: car.v }); }
    const caiu = new Promise(ok => a.s.once('disconnect', ok)); a.s.io.engine.close(); await caiu;
    let andou = 0;
    for (let k = 0, antes = -1; k < 24 && (andou < 1 || andou - antes > 0.05); k++) { antes = andou; await sleep(500); andou = d2((await doServidor(srv.port, car.v)).pos, p); }
    t.diagnostic(`rolou ${andou.toFixed(2)} m`);
    assert.ok(andou > 17 && andou < 40, `a 20 m/s ele rola 28,57 m, e rolou ${andou.toFixed(2)}`);
  });

  it('o helicóptero no ar desce a 6 m/s, o mesmo no servidor, no outro e no bot; de volta ele reencaixa sem salto nem punição', async t => {
    const srv = await servidor(t), { a, b, plan } = await partida(t, srv), idA = a.s.id;
    await Bots.loadVehicleRules();
    const terreno = await Bots.createBotTerrain(SEED), solidos = await Bots.createBotSolids(SEED, terreno);
    const heli = plan.veiculos.find(v => v.v === 'heli'), [hx, hy, hz] = heli.pos;
    let tEnvio = Math.round(performance.now());
    const manda = async (d, ms = 60) => { tEnvio += ms; a.s.emit('state', { rotY: 0, t: tEnvio, ...d }); await sleep(ms); };
    const w = Bots.createBotWorld(); w.terrain = terreno; w.solids = solidos; Bots.applyVehicleFleet(w, plan.veiculos);
    const ups = []; b.s.on('playerUpdate', d => { if (d.id === idA) ups.push({ em: Date.now(), pos: d.pos }); Bots.observeVehicleFromUpdate(w, d); });
    for (let i = 0; i < 6; i++) await manda({ pos: [hx + 2, hy - 0.05, hz + 2] });
    let p = [hx, hy + 0.5, hz];
    for (let i = 0; i < 4; i++) await manda({ pos: p, heli: true });
    for (let i = 1; i <= 75; i++) { p = [hx, hy + 0.5 + 30 * i / 75, hz]; await manda({ pos: p, heli: true }); }
    for (let i = 0; i < 6; i++) await manda({ pos: p, heli: true });
    const y0 = p[1], tQueda = Date.now();
    const caiu = new Promise(ok => a.s.once('disconnect', ok));
    a.s.io.engine.close();
    await caiu;   // o servidor vê 'transport close': queda involuntária, o personagem fica guardado
    const viu = [];
    for (let k = 0; k < 4; k++) { await sleep(1000); const sv = await doServidor(srv.port, 'heli'); Bots.heliSemPiloto(w, Date.now()); viu.push({ y: sv.pos[1], bot: w.vehicleById.get('heli').pose.y, em: Date.now() }); }
    const ult = viu.at(-1), taxa = (viu[1].y - ult.y) / ((ult.em - viu[1].em) / 1000);
    assert.ok(y0 - ult.y > 15, `o helicóptero ficou no ar: ${viu.map(v => v.y.toFixed(2))} (largado a ${y0.toFixed(2)})`);
    assert.ok(Math.abs(taxa - 6) < 1, `não desceu a 6 m/s: ${taxa.toFixed(2)} m/s`);
    for (const v of viu) assert.ok(Math.abs(v.bot - v.y) < 0.8, `o bot tem o helicóptero em outra altura: ${v.bot.toFixed(2)} contra ${v.y.toFixed(2)} do servidor`);
    assert.ok(ups.length && Math.abs(ups.at(-1).pos[1] - ult.y) < 0.8, 'o outro não recebeu o helicóptero descendo');
    await new Promise(ok => (a.s.connected ? ok() : a.s.once('connect', ok)));
    assert.equal(a.s.id, idA, 'a volta não recuperou a sessão');
    const sv = await doServidor(srv.port, 'heli'), antes = ups.length;
    tEnvio += Date.now() - tQueda;   // o relógio dele andou enquanto a rede estava fora
    let encaixe = null;
    a.s.on('carRola', d => { if (d.teu && !encaixe) { encaixe = d; p = [d.pos[0], d.pos[1] + 0.5, d.pos[2]]; } });   // a tela dele seguiu pairando onde estava
    for (let i = 0; i < 20; i++) await manda({ pos: p, heli: true });
    await sleep(300);
    assert.ok(encaixe, 'o servidor não disse onde o helicóptero ficou');
    assert.ok(Math.abs(encaixe.pos[1] - sv.pos[1]) < 1.5, `o reencaixe não foi na altura do servidor: ${encaixe.pos[1].toFixed(2)} contra ${sv.pos[1].toFixed(2)}`);
    const saltos = ups.slice(Math.max(1, antes - 1)).map((u, i, L) => (i ? d3(u.pos, L[i - 1].pos) : 0));
    assert.ok(ups.length > antes + 8, `o outro não voltou a receber o helicóptero: ${ups.length - antes}`);
    assert.ok(Math.max(...saltos) <= 2, `o outro viu o helicóptero saltar ${Math.max(...saltos).toFixed(2)} m na volta`);
    assert.deepEqual(punicao(srv, idA, tQueda), [], 'a queda e a volta custaram punição do anti-teleporte');
  });

  /* EM SEGUNDO PLANO com a conexão viva o navegador solta um `state` por segundo (janela minimizada, jogo sem som). Com o meio
     segundo de quem caiu, o helicóptero que pairava descia até o chão, para todos e para o dono (27,6 m, medido). E quem
     cala de vez, com a conexão aberta (a rede muda), desce do mesmo jeito, sem pulo para os outros */
  it('conexão viva e um `state` por segundo: o helicóptero fica no ar; calou de vez, desce sem pulo', async t => {
    const srv = await servidor(t), { a, b, plan } = await partida(t, srv), idA = a.s.id;
    const heli = plan.veiculos.find(v => v.v === 'heli'), [hx, hy, hz] = heli.pos;
    let tEnvio = Math.round(performance.now());
    const manda = async (d, ms = 60) => { tEnvio += ms; a.s.emit('state', { rotY: 0, t: tEnvio, ...d }); await sleep(ms); };
    const ups = [], teu = []; b.s.on('playerUpdate', d => { if (d.id === idA) ups.push({ em: Date.now(), pos: d.pos }); });
    a.s.on('carRola', d => { if (d.teu) teu.push(d); });
    for (let i = 0; i < 6; i++) await manda({ pos: [hx + 2, hy - 0.05, hz + 2] });
    let p = [hx, hy + 0.5, hz];
    for (let i = 0; i < 4; i++) await manda({ pos: p, heli: true });
    for (let i = 1; i <= 50; i++) { p = [hx, hy + 0.5 + 20 * i / 50, hz]; await manda({ pos: p, heli: true }); }
    for (let i = 0; i < 6; i++) await manda({ pos: p, heli: true });
    const viu = [];
    for (let k = 0; k < 5; k++) { await manda({ pos: p, heli: true }, 1000); viu.push((await doServidor(srv.port, 'heli')).pos[1]); }
    for (const y of viu) assert.ok(Math.abs(y - p[1]) < 0.3, `o helicóptero desceu com o piloto no ar e a conexão viva: ${viu.map(n => n.toFixed(2))} (pairava a ${p[1].toFixed(2)})`);
    assert.equal(teu.length, 0, 'o servidor puxou de volta quem só estava em segundo plano');
    // e agora ele se cala de vez, com a conexão aberta
    const n = ups.length; let y = p[1];
    for (let k = 0; k < 24 && p[1] - y <= 6; k++) { await sleep(250); y = (await doServidor(srv.port, 'heli')).pos[1]; }
    const desceu = ups.slice(n - 1).map((u, i, L) => (i ? d3(u.pos, L[i - 1].pos) : 0));
    assert.ok(a.s.connected, 'cenário: a conexão caiu');
    assert.ok(p[1] - y > 6, `calado de vez, ele ficou no ar: ${y.toFixed(2)} (pairava a ${p[1].toFixed(2)})`);
    assert.ok(Math.max(...desceu) < 1.5, `os outros viram o helicóptero pular ${Math.max(...desceu).toFixed(2)} m`);
  });
});
