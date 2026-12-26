/* ================================================================
   BAZUCA NO SERVIDOR (fase 2): o teto por tipo só existe JUNTO com o balde
   de detonações (laudo das armas, T4). Teto de 200 em jogador e 600 no golem
   para o foguete; 3 fichas, uma de volta a cada 2,6 s; a mesma detonação
   fere várias vítimas com uma ficha, cada vítima uma vez. Granada intocada.
   Tetos por jogador (95 por tiro, 520/s, 12/s) intocados.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { io } = require('socket.io-client');

const SERVER = path.join(__dirname, '..', 'server.js');
/* PORT=0: o sistema escolhe uma porta livre e o servidor a anuncia no log
   (a faixa fixa antiga caía na faixa efêmera do Linux, 32768–60999, e uma
   conexão de saída qualquer derrubava o boot com EADDRINUSE) */
let nServidor = 0;

function spawnServer(env = {}) {
  const rankFile = path.join(os.tmpdir(),
    `fps-explosion-rank-${process.pid}-${nServidor++}-${Date.now()}.json`);
  const proc = spawn(process.execPath, [SERVER], {
    env: {
      ...process.env, PORT: '0', HOST_CODE: 'QA123',
      COUNTDOWN_S: '1', NEXT_IN_S: '60', GAS_DEFAULT: 'classica',
      RANK_FILE: rankFile, ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('servidor não subiu')), 5000);
    let saida = '', subiu = false;
    proc.stdout.on('data', d => {
      if (subiu) return;                       // o resto do log não interessa (o pipe segue lido)
      saida += d;
      const m = /Servidor BR no ar em http:\/\/localhost:(\d+)/.exec(saida);
      if (m) {
        subiu = true;
        clearTimeout(to);
        res({
          port: Number(m[1]), proc,
          stop: () => new Promise(resolve => {
            const done = () => { fs.rmSync(rankFile, { force: true }); resolve(); };
            if (proc.exitCode !== null) return done();
            proc.once('exit', done);
            proc.kill();
          }),
        });
      }
    });
    /* o stderr do servidor é LIDO (pipe cheio trava o processo) e vai junto
       na falha: "morreu cedo, código 1" sozinho não diz se foi porta ocupada
       ou exceção no boot — já custou triagem às cegas */
    let stderrFim = '';
    proc.stderr.on('data', d => { stderrFim = (stderrFim + d).slice(-1500); });
    proc.on('exit', c => rej(new Error('servidor morreu cedo, código ' + c + (stderrFim ? '\n' + stderrFim : ''))));
  });
}

const connect = port => {
  const s = io(`http://localhost:${port}`, { transports: ['websocket'] });
  return new Promise(res => s.once('init', init => res({ s, init })));
};
const once = (sock, ev) => new Promise(res => sock.once(ev, res));
const ack = (sock, ev, data) => new Promise((res, rej) =>
  sock.timeout(3000).emit(ev, data, (err, d) => (err ? rej(err) : res(d))));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const collect = (sock, ev) => { const arr = []; sock.on(ev, d => arr.push(d)); return arr; };

async function playing(t, n, env = {}) {
  const srv = await spawnServer(env);
  t.after(() => srv.stop());
  const clients = [];
  for (let i = 0; i < n; i++) {
    const c = await connect(srv.port);
    c.s.emit('hello', { nick: 'QA' + i });
    clients.push(c);
    t.after(() => c.s.close());
  }
  const started = clients.map(c => once(c.s, 'matchStart'));
  await ack(clients[0].s, 'claimHost', { code: 'QA123' });
  clients[0].s.emit('requestStart');
  await Promise.all(started);
  return { srv, clients };
}

/* posiciona atirador e vítima no chão do mundo autoritativo */
async function posicionar(a, b, ax, bx) {
  a.s.emit('state', { pos: [ax, 2, 0], rotY: 0, heldWeapon: 'FACA' });
  b.s.emit('state', { pos: [bx, 2, 0], rotY: 0 });
  await sleep(250);
}


describe('bazuca: teto por tipo e balde de detonações', () => {
  it('o foguete tira até 200; a granada continua em 130', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    await posicionar(a, b, 0, 6);
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 9999, kind: 'BAZUCA', impactPos: [5, 2, 0] });
    await sleep(300);
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 9999, kind: 'GRANADA', impactPos: [5.5, 2, 0] });
    await sleep(300);
    assert.deepEqual(hits.map(h => [h.weapon, h.dmg]), [['BAZUCA', 200], ['GRANADA', 130]]);
  });

  it('a quarta detonação imediata é recusada; a mesma detonação não fere a mesma vítima duas vezes', async t => {
    const { clients } = await playing(t, 3);
    const [a, b, c] = clients;
    await posicionar(a, b, 0, 6);
    c.s.emit('state', { pos: [7, 2, 0], rotY: 0 });
    await sleep(200);
    const hb = collect(b.s, 'youWereHit'), hc = collect(c.s, 'youWereHit');
    // a mesma detonação em duas vítimas (uma ficha), e repetida na mesma (recusada)
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 60, kind: 'BAZUCA', impactPos: [6, 2, 0] });
    a.s.emit('explosionHit', { targetId: c.init.id, dmg: 60, kind: 'BAZUCA', impactPos: [6.2, 2, 0] });
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 60, kind: 'BAZUCA', impactPos: [6, 2, 0] });
    await sleep(350);
    assert.equal(hb.length, 1, 'a mesma detonação feriu a mesma vítima duas vezes');
    assert.equal(hc.length, 1, 'a segunda vítima da mesma detonação ficou sem dano');
    // mais três detonações distintas na hora: só cabem duas (sobraram 2 fichas)
    for (const x of [3, 4, 5]) a.s.emit('explosionHit', { targetId: b.init.id, dmg: 60, kind: 'BAZUCA', impactPos: [x, 2, 0] });
    await sleep(350);
    assert.equal(hb.length, 3, `detonações aceitas na vítima: ${hb.length} (esperado 1 + 2)`);
    // 2,6 s depois volta uma ficha
    await sleep(2700);
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 60, kind: 'BAZUCA', impactPos: [4.5, 2, 0] });
    await sleep(300);
    assert.equal(hb.length, 4, 'a ficha não voltou depois de 2,6 s');
  });

  it('lataria: o mesmo balde do jogador, e a mesma detonação vale uma vez por veículo', async t => {
    const { clients, srv } = await playing(t, 2);
    const [a, b] = clients;
    const olho = await connect(srv.port);   // o init da partida em curso traz a frota
    t.after(() => olho.s.close());
    const v = (olho.init.veiculos || []).find(x => x.tipo === 'caminhao') || (olho.init.veiculos || [])[0];
    assert.ok(v && Array.isArray(v.pos), `init sem veículos: ${JSON.stringify(olho.init.veiculos)}`);
    const junto = dx => [v.pos[0] + dx, v.pos[1] + 1, v.pos[2]];
    a.s.emit('state', { pos: junto(20), rotY: 0 });
    b.s.emit('state', { pos: junto(4), rotY: 0 });
    await sleep(250);
    const hp = collect(b.s, 'vehicleHp'), hb = collect(b.s, 'youWereHit');
    // UMA detonação: o veículo e o jogador ao lado com uma ficha; repetida no veículo, recusada
    a.s.emit('vehicleBlast', { v: v.v, dmg: 20, kind: 'BAZUCA', impactPos: junto(2) });
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 20, kind: 'BAZUCA', impactPos: junto(2) });
    a.s.emit('vehicleBlast', { v: v.v, dmg: 20, kind: 'BAZUCA', impactPos: junto(2) });
    await sleep(350);
    assert.equal(hp.length, 1, `a mesma detonação contou ${hp.length} vezes no veículo`);
    assert.equal(hb.length, 1);
    // as duas fichas que sobraram vão em jogador; a lataria fica sem nenhuma
    for (const x of [5, 6]) a.s.emit('explosionHit', { targetId: b.init.id, dmg: 20, kind: 'BAZUCA', impactPos: junto(x) });
    await sleep(300);
    a.s.emit('vehicleBlast', { v: v.v, dmg: 20, kind: 'BAZUCA', impactPos: junto(-2) });
    await sleep(300);
    assert.equal(hb.length, 3);
    assert.equal(hp.length, 1, 'balde vazio e a lataria levou o foguete');
  });

  it('golem: o foguete com o ponto da explosão tira até 600; sem ele, 150', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    await posicionar(a, b, 0, 6);
    const hp = collect(b.s, 'bossHp');
    a.s.emit('bossHit', { dmg: 9999 });
    await sleep(250);
    a.s.emit('bossHit', { dmg: 9999, kind: 'BAZUCA', impactPos: [3, 2, 0] });
    await sleep(250);
    a.s.emit('bossHit', { dmg: 9999, kind: 'BAZUCA', impactPos: [999, 2, 0] });   // longe demais de quem atirou: teto de sempre
    await sleep(250);
    assert.ok(hp.length >= 3, `bossHp: ${JSON.stringify(hp)}`);
    const max = hp[0].max, perdas = hp.map((h, i) => (i ? hp[i - 1].hp : max) - h.hp);
    assert.deepEqual(perdas.slice(0, 3), [150, 600, 150]);
  });
});
