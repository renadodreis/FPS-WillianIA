/* ================================================================
   O HELICÓPTERO SEM PILOTO DESCE E POUSA (ou bate, se vinha rápido) — a
   mesma conta no servidor, nos bots e no cliente (js/veiculo-vida.js
   HELI_SOLTO). Antes ele ficava parado no ar onde o piloto saiu, para
   sempre: cobertura flutuante para a bala e a visada de todos.

   Aqui, sem navegador: o servidor de verdade (PORT=0, semente 424242), um
   piloto por socket, e o espelho dos bots alimentado pelo `playerUpdate`
   que um cliente recebe — o que o bot real recebe. A altura que o servidor
   guarda é lida no `init` de quem entra (`veiculos`).
   ÂNCORAS independentes: a conta da descida escrita aqui (6 m/s a partir da
   última pose), e o chão do heliponto pelo mundo da semente em Node
   (test/helpers/piso-node.js `piso`, o mesmo do cliente).
   O cliente (js/heli.js) está em test/heli-sem-piloto-jogo.test.js.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { io } = require('socket.io-client');
const Bots = require('../scripts/bots.js');
const { mundoComPisos, importar } = require('./helpers/piso-node.js');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const ouvir = (c, ev, ms = 20000) => new Promise((ok, nao) => {
  const t = setTimeout(() => nao(new Error(`${ev} não chegou em ${ms} ms`)), ms);
  c.s.once(ev, d => { clearTimeout(t); ok(d); });
});
const pede = (c, ev, d) => new Promise((ok, nao) => c.s.timeout(4000).emit(ev, d, (e, r) => (e ? nao(e) : ok(r))));

async function servidor(t) {
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: '0', HOST_CODE: 'QA123', COUNTDOWN_S: '1', FLY_TIME: '2', NEXT_IN_S: '60', WORLD_SEED: '424242', GAS_DEFAULT: 'classica',
      RANK_FILE: path.join(os.tmpdir(), `fps-heli-solto-${process.pid}-${Date.now()}.json`) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => proc.kill());
  let log = ''; proc.stderr.on('data', d => { log += d; });
  return new Promise((ok, nao) => {
    const to = setTimeout(() => nao(new Error('servidor não subiu: ' + log)), 15000);
    proc.stdout.on('data', d => { const m = /http:\/\/localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(to); ok(+m[1]); } });
  });
}
async function entra(t, porta) {
  const s = io(`http://localhost:${porta}`, { transports: ['websocket'] }); t.after(() => s.close());
  return { s, init: await new Promise(r => s.once('init', r)) };
}
async function partida(t) {
  const porta = await servidor(t), a = await entra(t, porta), b = await entra(t, porta), c = await entra(t, porta);
  [a, b, c].forEach((q, i) => q.s.emit('hello', { nick: 'ABC'[i] }));
  const comeca = Promise.all([a, b, c].map(q => ouvir(q, 'matchStart')));
  await pede(a, 'claimHost', { code: 'QA123' }); a.s.emit('requestStart');
  const ms = await comeca;
  return { porta, a, b, c, plan: ms[0].plan };
}
const manda = async (c, d, ms = 60) => { c.s.emit('state', { rotY: 0, ...d }); await sleep(ms); };
/* o piloto: chega a pé ao lado, sobe `sobe` m na vertical e anda `anda` m em +x a `ms` m/s; devolve a última pose e a hora */
async function voa(c, heli, sobe, anda, vel) {
  const [hx, hy, hz] = heli.pos;
  for (let i = 0; i < 6; i++) await manda(c, { pos: [hx + 2, hy - 0.05, hz + 2] });
  let p = [hx, hy + 0.5, hz];
  for (let i = 0; i < 4; i++) await manda(c, { pos: p, heli: true });
  const nv = Math.ceil(sobe / 0.4), nh = anda > 0 ? Math.round(anda / (vel * 0.06)) : 0;   // sem pacote repetido: parado no fim é pairar
  for (let i = 1; i <= nv; i++) { p = [hx, hy + 0.5 + sobe * i / nv, hz]; await manda(c, { pos: p, heli: true }); }
  for (let i = 1; i <= nh; i++) { p = [hx + anda * i / nh, p[1], hz]; await manda(c, { pos: p, heli: true }); }
  const t0 = Date.now() - 60;   // a hora da última pose de piloto (o último `manda` dormiu 60 ms depois dela)
  c.s.emit('state', { pos: [p[0], p[1] - 0.1, p[2]], rotY: 0 });   // saiu: o pacote seguinte já não diz `heli`
  return { p, t0 };
}

describe('helicóptero sem piloto: servidor e bots', () => {
  let W, VV, terreno, solidos;
  before(async () => {
    [W, VV] = await Promise.all([mundoComPisos(424242), importar('veiculo-vida.js')]);
    terreno = await Bots.createBotTerrain(424242);
    solidos = await Bots.createBotSolids(424242, terreno);
    await Bots.loadVehicleRules();
  });
  const mundoDoBot = plan => {
    const w = Bots.createBotWorld();
    w.terrain = terreno; w.solids = solidos;
    Bots.applyVehicleFleet(w, plan.veiculos);
    return w;
  };

  it('a regra: 6 m/s da última pose até 0,05 m sobre o apoio (como nasce no heliponto); bate se vinha a ≥ 14 m/s e ≥ 3 m no ar', () => {
    assert.equal(VV.alturaDoHeliSolto(30, 2, 0), 18);
    assert.equal(VV.alturaDoHeliSolto(30, 10, 0), 0.05);
    assert.equal(VV.alturaDoHeliSolto(30, -1, 0), 30);
    assert.equal(VV.apoioDoHeli(-12, -5), -5, 'sobre a água o apoio é a lâmina d\'água');
    assert.equal(VV.heliSoltoBate(30, 20, 0), true);
    assert.equal(VV.heliSoltoBate(30, 10, 0), false, 'devagar pousa');
    assert.equal(VV.heliSoltoBate(2, 20, 0), false, 'baixo pousa');
  });

  it('largado devagar 25 m acima do heliponto: desce a 6 m/s no servidor e no bot, e pousa no heliponto', async t => {
    const { porta, a, b, plan } = await partida(t);
    const heli = plan.veiculos.find(v => v.v === 'heli'), bot = mundoDoBot(plan);
    b.s.on('playerUpdate', d => Bots.observeVehicleFromUpdate(bot, d));
    const { p, t0 } = await voa(a, heli, 25, 0, 0);
    const pouso = W.piso(p[0], p[2], p[1]) + 0.05;   // assentado como nasce
    assert.ok(Math.abs(pouso - heli.pos[1]) < 0.02, `o pouso (${pouso.toFixed(2)}) não é onde ele nasce no heliponto (${heli.pos[1].toFixed(2)})`);
    await sleep(2000);
    const d = await entra(t, porta), agora = Date.now();
    const noServidor = d.init.veiculos.find(v => v.v === 'heli').pos[1];
    Bots.heliSemPiloto(bot, agora);
    const noBot = bot.vehicleById.get('heli').pose.y, conta = p[1] - 6 * (agora - t0) / 1000;
    console.log(`      largado a ${p[1].toFixed(2)} m: ${((agora - t0) / 1000).toFixed(2)} s depois, servidor ${noServidor.toFixed(2)}, bot ${noBot.toFixed(2)}, conta ${conta.toFixed(2)}`);
    assert.ok(noServidor < p[1] - 6, `o servidor deixou o helicóptero no ar: ${noServidor.toFixed(2)} (largado a ${p[1].toFixed(2)})`);
    assert.ok(Math.abs(noServidor - conta) < 1.2, `servidor fora da conta: ${noServidor.toFixed(2)} contra ${conta.toFixed(2)}`);
    assert.ok(Math.abs(noBot - conta) < 0.2, `bot fora da conta: ${noBot.toFixed(2)} contra ${conta.toFixed(2)}`);
    await sleep(3500);
    const e = await entra(t, porta), fim = Date.now();
    Bots.heliSemPiloto(bot, fim);
    const h = e.init.veiculos.find(v => v.v === 'heli');
    assert.equal(h.estado, 'inteiro', 'largado devagar, explodiu');
    assert.ok(Math.abs(h.pos[1] - pouso) < 0.05, `o servidor pousou a ${h.pos[1].toFixed(2)}, o heliponto pede ${pouso.toFixed(2)}`);
    assert.ok(Math.abs(bot.vehicleById.get('heli').pose.y - pouso) < 0.05, `o bot pousou a ${bot.vehicleById.get('heli').pose.y.toFixed(2)}, o heliponto pede ${pouso.toFixed(2)}`);
  });

  it('largado a 20 m/s no ar: bate no chão e explode, e o bot o tira do mundo pelo evento', async t => {
    const { a, b, plan } = await partida(t);
    const heli = plan.veiculos.find(v => v.v === 'heli'), bot = mundoDoBot(plan);
    b.s.on('playerUpdate', d => Bots.observeVehicleFromUpdate(bot, d));
    b.s.on('vehicleExploded', d => Bots.vehicleOut(bot, d));
    const explodiu = ouvir(b, 'vehicleExploded', 25000);
    const { p, t0 } = await voa(a, heli, 12, 30, 20);
    const apoio = Math.max(W.piso(p[0], p[2], p[1]), -5), previsto = (p[1] - apoio - 0.05) / 6;
    assert.ok(p[1] - apoio >= 3, 'cenário: largado baixo');
    const ev = await explodiu, s = (Date.now() - t0) / 1000;
    console.log(`      largado a ${(p[1] - apoio).toFixed(1)} m do chão: explodiu ${s.toFixed(2)} s depois (a conta: ${previsto.toFixed(2)} s)`);
    assert.equal(ev.v, 'heli');
    assert.ok(Math.abs(s - previsto) < 0.6, `explodiu fora da hora: ${s.toFixed(2)} s contra ${previsto.toFixed(2)}`);
    assert.ok(Math.abs(ev.pos[1] - (apoio + 0.05)) < 0.6, `explodiu a ${ev.pos[1].toFixed(2)}, o chão está a ${apoio.toFixed(2)}`);
    assert.equal(bot.vehicleById.get('heli').inteiro, false);
  });
});
