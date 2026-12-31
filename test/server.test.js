/* ================================================================
   QA — suite BDD do servidor Battle Royale (node --test).
   Cada teste sobe um servidor NOVO em porta própria com knobs de
   teste (COUNTDOWN_S=1, FLY_TIME=2, BR_FAST=1) pra rodar rápido.
   Rode com: npm test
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
let nextPort = 21000 + (process.pid % 500) * 10;

function spawnServer(env = {}) {
  const port = nextPort++;
  const rankFile = env.RANK_FILE || path.join(os.tmpdir(),
    `fps-server-rank-${process.pid}-${port}-${Date.now()}.json`);
  const removeRankFile = !env.RANK_FILE;
  const proc = spawn(process.execPath, [SERVER], {
    env: {
      ...process.env, PORT: String(port), HOST_CODE: 'QA123',
      COUNTDOWN_S: '1', NEXT_IN_S: '60',
      GAS_DEFAULT: 'classica', // legado assume gás clássico; modos têm testes próprios
      RANK_FILE: rankFile, ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('servidor não subiu')), 5000);
    proc.stdout.on('data', d => {
      if (String(d).includes('Servidor BR no ar')) {
        clearTimeout(to);
        res({
          port, proc,
          stop: () => new Promise(resolve => {
            const done = () => {
              if (removeRankFile) fs.rmSync(rankFile, { force: true });
              resolve();
            };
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
// coletor: registra ANTES de agir, evita corrida de eventos no mesmo tick
const collect = (sock, ev) => { const arr = []; sock.on(ev, d => arr.push(d)); return arr; };

/* sobe servidor + n clientes, host = cliente 0, e começa a partida */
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
  const ms = await Promise.all(started);
  return { srv, clients, plan: ms[0].plan };
}

/* assumir um veículo exige estar ao lado dele na pose que o servidor conhece */
async function aoLado(c, plan, id) {
  const v = plan.veiculos.find(x => String(x.v) === String(id));
  c.s.emit('state', { pos: [v.pos[0] + 2, v.pos[1], v.pos[2]], rotY: 0 });
  await sleep(120);
}

/* BAÚ (2026-12): só abre o que está na lista do `init`, e a quem está ao lado dele
   na pose que o servidor conhece. Antes estes casos inventavam a chave */
const bauDe = (c, letra) => c.init.baus.find(b => b.key.startsWith(letra));
async function noBau(c, bau) {
  c.s.emit('state', { pos: [bau.x + 1, bau.y, bau.z], rotY: 0 });
  await sleep(120);
}

/* =============== LOBBY E ANFITRIÃO =============== */
describe('Lobby e anfitrião', () => {
  it('dado um jogador novo, quando conecta, então recebe init do lobby sem host', async t => {
    const srv = await spawnServer(); t.after(() => srv.stop());
    const { s, init } = await connect(srv.port); t.after(() => s.close());
    assert.equal(init.mode, 'br');
    assert.equal(init.phase, 'LOBBY');
    assert.equal(init.hostId, null);
    assert.ok(Number.isFinite(init.worldSeed));
  });

  it('dado um nick com HTML, quando entra na sala, então o roster sai sanitizado', async t => {
    const srv = await spawnServer(); t.after(() => srv.stop());
    const { s } = await connect(srv.port); t.after(() => s.close());
    const rosters = collect(s, 'roster');
    s.emit('hello', { nick: '<img src=x>Zé' });
    await sleep(300);
    const nick = rosters[rosters.length - 1].players[0].nick;
    assert.ok(!/[<>&"']/.test(nick), `sobrou caractere perigoso: ${nick}`);
    assert.ok(nick.length <= 14);
  });

  it('dado o nick digitado letra a letra (hello por tecla), então só anuncia a entrada uma vez', async t => {
    const srv = await spawnServer(); t.after(() => srv.stop());
    const a = await connect(srv.port); t.after(() => a.s.close());
    const b = await connect(srv.port); t.after(() => b.s.close());
    const chats = collect(b.s, 'chat');
    for (const n of ['W', 'Wi', 'Wil', 'Will', 'Willi']) a.s.emit('hello', { nick: n });
    await sleep(400);
    const entradas = chats.filter(m => m.sys && m.msg.includes('entrou'));
    assert.ok(entradas.length <= 2, `chat spammado: ${entradas.length} anúncios`); // a própria entrada de B conta 1
  });

  it('dado um jogador comum, quando pede pra iniciar, então nada acontece', async t => {
    const srv = await spawnServer(); t.after(() => srv.stop());
    const { s } = await connect(srv.port); t.after(() => s.close());
    const counts = collect(s, 'countdown');
    s.emit('requestStart');
    await sleep(600);
    assert.equal(counts.length, 0);
  });

  it('dado o código do anfitrião, quando errado nega e quando certo (minúsculo) aceita', async t => {
    const srv = await spawnServer(); t.after(() => srv.stop());
    const { s, init } = await connect(srv.port); t.after(() => s.close());
    const bad = await ack(s, 'claimHost', { code: 'NOPE' });
    assert.equal(bad.ok, false);
    const rosters = collect(s, 'roster');
    const good = await ack(s, 'claimHost', { code: 'qa123' });
    assert.equal(good.ok, true);
    await sleep(200);
    assert.equal(rosters[rosters.length - 1].hostId, init.id);
  });

  it('dado o host, quando inicia, então vem countdown e matchStart com plano completo', async t => {
    const { plan } = await playing(t, 2);
    assert.ok(plan.ship && Array.isArray(plan.ship.from) && plan.ship.flyTime > 0);
    assert.equal(plan.zone.length, 5);
    assert.ok(plan.boss.hp > 0);
  });

  it('dado que o host caiu, então ninguém herda o posto', async t => {
    const srv = await spawnServer(); t.after(() => srv.stop());
    const a = await connect(srv.port);
    const b = await connect(srv.port); t.after(() => b.s.close());
    await ack(a.s, 'claimHost', { code: 'QA123' });
    const rosters = collect(b.s, 'roster');
    a.s.close();
    await sleep(400);
    assert.equal(rosters[rosters.length - 1].hostId, null);
  });

  it('dado que a sala esvaziou na contagem, então volta pro lobby sem partida vazia', async t => {
    const srv = await spawnServer(); t.after(() => srv.stop());
    const a = await connect(srv.port);
    await ack(a.s, 'claimHost', { code: 'QA123' });
    a.s.emit('requestStart');
    await sleep(200);
    a.s.close(); // host some no meio da contagem
    await sleep(1600); // contagem de 1s dispara com sala vazia
    const b = await connect(srv.port); t.after(() => b.s.close());
    assert.equal(b.init.phase, 'LOBBY');
  });
});

/* =============== ESTADO E MOVIMENTO =============== */
describe('Estado e movimento', () => {
  it('dado um state válido, então os outros recebem playerUpdate com o carro', async t => {
    const { clients, plan } = await playing(t, 2);
    const [a, b] = clients;
    const carro = plan.veiculos.find(v => String(v.v) === '2');
    const pos = [carro.pos[0] + 1, carro.pos[1], carro.pos[2]];
    await aoLado(a, plan, 2);
    assert.equal((await ack(a.s, 'enterCar', { idx: 2 })).ok, true);
    const upds = collect(b.s, 'playerUpdate');
    const iv = setInterval(() => a.s.emit('state', { pos, rotY: 0.5, car: 2 }), 60);
    t.after(() => clearInterval(iv));
    await sleep(500);
    const mine = upds.filter(u => u.id === a.init.id);
    assert.ok(mine.length > 0, 'nenhum playerUpdate chegou');
    assert.deepEqual(mine[mine.length - 1].pos, pos);
    assert.equal(mine[mine.length - 1].car, 2);
  });

  it('dado um bot armado, então replica marca e arma para os clientes', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    a.s.emit('hello', { nick: 'BotQA', bot: true });
    const upds = collect(b.s, 'playerUpdate');
    // playerUpdate é volatile por projeto; bots reais enviam estado contínuo.
    // Um pacote único no mesmo tick do hello pode ser legitimamente descartado.
    const iv = setInterval(() =>
      a.s.emit('state', { pos: [2, 2, 2], rotY: 0, heldWeapon: 'FUZIL' }), 60);
    t.after(() => clearInterval(iv));
    await sleep(350);
    const mine = upds.filter(u => u.id === a.init.id).at(-1);
    assert.ok(mine, 'estado do bot não chegou');
    assert.equal(mine.bot, true);
    assert.equal(mine.heldWeapon, 'FUZIL');
  });

  it('dado um jogador agachado e parado, então os outros recebem a postura no playerUpdate', async t => {
    // postura replicada: o boneco remoto agacha, as esferas de acerto descem
    // e os bots leem o mesmo campo (test/postura-*.test.js)
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    const upds = collect(b.s, 'playerUpdate');
    let crouch = 1;
    const iv = setInterval(() => a.s.emit('state', { pos: [4, 2, 4], rotY: 0, crouch }), 60);
    t.after(() => clearInterval(iv));
    await sleep(500);
    const agachado = upds.filter(u => u.id === a.init.id).at(-1);
    assert.ok(agachado, 'nenhum playerUpdate chegou');
    assert.equal(agachado.crouch, 1, `postura agachada não chegou: ${JSON.stringify(agachado.crouch)}`);
    crouch = 0.5;
    await sleep(400);
    assert.equal(upds.filter(u => u.id === a.init.id).at(-1).crouch, 0.5, 'postura intermediária não passou como veio');
    crouch = undefined; // cliente antigo, sem o campo
    await sleep(400);
    assert.equal(upds.filter(u => u.id === a.init.id).at(-1).crouch, 0, 'state sem postura tem de chegar EM PÉ (0)');
  });

  it('dado um state com posição inválida (não numérica), então ele é descartado', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    a.s.emit('state', { pos: [10, 5, 10], rotY: 0 });
    await sleep(200);
    const upds = collect(b.s, 'playerUpdate');
    const iv = setInterval(() => a.s.emit('state', { pos: ['abc', 5, 10], rotY: 0 }), 60);
    t.after(() => clearInterval(iv));
    await sleep(500);
    assert.equal(upds.filter(u => u.id === a.init.id).length, 0, 'posição inválida passou pelo servidor');
  });

  it('dado um jogador morto, então o state dele não é repassado (avatar-marionete)', async t => {
    const { clients } = await playing(t, 3);
    const [a, b] = clients;
    await ack(a.s, 'died', {});
    const upds = collect(b.s, 'playerUpdate');
    const iv = setInterval(() => a.s.emit('state', { pos: [5, 5, 5], rotY: 0 }), 60);
    t.after(() => clearInterval(iv));
    await sleep(500);
    assert.equal(upds.filter(u => u.id === a.init.id).length, 0, 'morto pilotou avatar');
  });

  it('dada uma posição absurda, então ela é clampada aos limites do mundo', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    const upds = collect(b.s, 'playerUpdate');
    const iv = setInterval(() => a.s.emit('state', { pos: [99999, 9999, -99999], rotY: 0 }), 60);
    t.after(() => clearInterval(iv));
    await sleep(500);
    const mine = upds.filter(u => u.id === a.init.id);
    assert.ok(mine.length > 0);
    assert.deepEqual(mine[mine.length - 1].pos, [1100, 600, -1100]);
  });
});

/* =============== COMBATE =============== */
describe('Combate', () => {
  it('dado um tiro, então a vítima recebe o dano com teto de 95 e o nick do atirador', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    const hit = once(b.s, 'youWereHit');
    a.s.emit('shotHit', { targetId: b.init.id, dmg: 500, weapon: 'FUZIL', fromPos: [0, 0, 0] });
    const d = await hit;
    assert.equal(d.dmg, 95);
    assert.equal(d.shooterNick, 'QA0');
  });

  it('dado um tiro válido, então replica o disparo para efeito visual', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    const fired = collect(b.s, 'playerFired');
    a.s.emit('shotHit', { targetId: b.init.id, dmg: 20, weapon: 'FUZIL', fromPos: [0, 1.5, 0] });
    await sleep(350);
    assert.equal(fired.length, 1, 'evento visual não foi replicado');
    const d = fired[0];
    assert.equal(d.shooterId, a.init.id);
    assert.equal(d.targetId, b.init.id);
    assert.equal(d.weapon, 'FUZIL');
  });

  it('dado um disparo que errou, então replica o visual sem causar dano', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    a.s.emit('state', { pos: [0, 2, 0], rotY: 0, heldWeapon: 'DMR' });
    b.s.emit('state', { pos: [20, 2, 0], rotY: 0 });
    await sleep(250);
    const fired = collect(b.s, 'playerFired');
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('shotFired', {
      weapon: 'DMR', fromPos: [0, 3.5, 0], toPos: [20, 3, 1],
    });
    await sleep(350);
    assert.equal(fired.length, 1, 'erro de pontaria ficou invisível');
    assert.equal(fired[0].weapon, 'DMR');
    assert.equal(hits.length, 0, 'disparo visual causou dano');
  });

  it('rejeita origem forjada longe da posição autoritativa do atirador', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    a.s.emit('state', { pos: [0, 2, 0], rotY: 0, heldWeapon: 'FUZIL' });
    b.s.emit('state', { pos: [10, 2, 0], rotY: 0 });
    await sleep(250);
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('shotHit', {
      targetId: b.init.id, dmg: 20, weapon: 'FUZIL', fromPos: [500, 2, 0],
    });
    await sleep(350);
    assert.equal(hits.length, 0, 'origem falsa contornou cobertura/validação do servidor');
  });

  it('dado um atirador morto, então os tiros dele são ignorados', async t => {
    const { clients } = await playing(t, 3);
    const [a, , c] = clients;
    await ack(a.s, 'died', {}); // A morre
    const hits = collect(c.s, 'youWereHit');
    a.s.emit('shotHit', { targetId: c.init.id, dmg: 50, weapon: 'FUZIL', fromPos: [0, 0, 0] });
    await sleep(400);
    assert.equal(hits.length, 0, 'morto atirou');
  });

  it('dada uma vítima já morta, então o tiro nela é ignorado', async t => {
    const { clients } = await playing(t, 3);
    const [a, b] = clients;
    await ack(b.s, 'died', {});
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('shotHit', { targetId: b.init.id, dmg: 50, weapon: 'FUZIL', fromPos: [0, 0, 0] });
    await sleep(400);
    assert.equal(hits.length, 0);
  });

  it('dado flood de 20 tiros num segundo, então no máximo 12 passam', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    const hits = collect(b.s, 'youWereHit');
    for (let i = 0; i < 20; i++)
      a.s.emit('shotHit', { targetId: b.init.id, dmg: 10, weapon: 'FUZIL', fromPos: [0, 0, 0] });
    await sleep(600);
    assert.ok(hits.length <= 12, `passaram ${hits.length}`);
    assert.ok(hits.length >= 10, `só ${hits.length} chegaram`);
  });

  it('dado alvo além do alcance máximo, então o servidor rejeita o tiro', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    a.s.emit('state', { pos: [0, 2, 0], rotY: 0 });
    b.s.emit('state', { pos: [500, 2, 0], rotY: 0 });
    await sleep(250);
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('shotHit', { targetId: b.init.id, dmg: 20, weapon: 'FUZIL', fromPos: [0, 2, 0] });
    await sleep(350);
    assert.equal(hits.length, 0, 'tiro atravessou 500m do mapa');
  });

  it('dadas as armas novas dos assets (SNIPER/RAJADA), então o dano passa na validação', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    a.s.emit('state', { pos: [0, 2, 0], rotY: 0, heldWeapon: 'SNIPER "AGULHA"' });
    b.s.emit('state', { pos: [200, 2, 0], rotY: 0 });
    await sleep(250);
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('shotHit', { targetId: b.init.id, dmg: 46, weapon: 'SNIPER "AGULHA"', fromPos: [0, 3.5, 0] });
    await sleep(350);
    assert.equal(hits.length, 1, 'sniper nova foi rejeitada pelo servidor');
    assert.equal(hits[0].weapon, 'SNIPER');
    // rajada usa o código ESCOPETA: alcance de 120m vale pra ela
    a.s.emit('shotHit', { targetId: b.init.id, dmg: 30, weapon: 'ESCOPETA "RAJADA"', fromPos: [0, 3.5, 0] });
    await sleep(350);
    assert.equal(hits.length, 1, 'rajada a 200m deveria ser rejeitada (código ESCOPETA = 120m)');
  });

  it('dada faca fora do alcance corpo a corpo, então o servidor rejeita o dano', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    a.s.emit('state', { pos: [0, 2, 0], rotY: 0, heldWeapon: 'FACA "AURORA"' });
    b.s.emit('state', { pos: [12, 2, 0], rotY: 0 });
    await sleep(250);
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('shotHit', { targetId: b.init.id, dmg: 24, weapon: 'FACA "AURORA"', fromPos: [0, 2, 0] });
    await sleep(350);
    assert.equal(hits.length, 0, 'faca causou dano a 12m');
  });

  it('dado atirador ainda em queda, então o servidor rejeita o tiro', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    a.s.emit('state', { pos: [0, 30, 0], rotY: 0, chute: true });
    b.s.emit('state', { pos: [2, 30, 0], rotY: 0, chute: true });
    await sleep(250);
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('shotHit', { targetId: b.init.id, dmg: 20, weapon: 'FUZIL', fromPos: [0, 30, 0] });
    await sleep(350);
    assert.equal(hits.length, 0, 'jogador atirou durante a queda');
  });

  it('dada uma morte com killer, então a kill é creditada com colocação', async t => {
    const { clients } = await playing(t, 3);
    const [a, b] = clients;
    // crédito de kill exige um acerto validado recente: A precisa ter atingido
    // B antes do `died`.
    a.s.emit('shotHit', { targetId: b.init.id, dmg: 40, weapon: 'FUZIL', fromPos: [0, 1.5, 0] });
    await sleep(200);
    const killed = once(a.s, 'playerKilled');
    const res = await ack(b.s, 'died', { killerId: a.init.id, weapon: 'FUZIL' });
    const k = await killed;
    assert.equal(k.killerId, a.init.id);
    assert.equal(k.killerKills, 1);
    assert.equal(res.placement, 3); // morreu com 3 vivos = #3
  });

  it('dada morte por animal, então não anuncia gás nem credita atacante antigo', async t => {
    const { clients } = await playing(t, 3);
    const [a, b] = clients;
    const killed = once(a.s, 'playerKilled');
    await ack(b.s, 'died', {
      killerId: a.init.id,
      weapon: 'FUZIL',
      byZone: true,
      cause: { type: 'animal' },
    });
    const k = await killed;
    assert.equal(k.killerId, null);
    assert.equal(k.byZone, false);
    assert.equal(k.cause, 'animal');
  });

  it('dada morte por gás, então a causa tipada prevalece', async t => {
    const { clients } = await playing(t, 3);
    const [a, b] = clients;
    const killed = once(a.s, 'playerKilled');
    await ack(b.s, 'died', { byZone: false, cause: { type: 'gas' } });
    const k = await killed;
    assert.equal(k.killerId, null);
    assert.equal(k.byZone, true);
    assert.equal(k.cause, 'gas');
  });

  it('dado um suicídio (killerId = eu mesmo), então não credita kill', async t => {
    const { clients } = await playing(t, 3);
    const [a] = clients;
    const killed = once(a.s, 'playerKilled');
    await ack(a.s, 'died', { killerId: a.init.id, weapon: 'GRANADA' });
    const k = await killed;
    assert.equal(k.killerKills, 0);
    assert.equal(k.killerId, null);
  });

  it('dado um espectador apontado como killer, então ele não ganha a kill', async t => {
    const { srv, clients } = await playing(t, 2);
    const [a, b] = clients;
    const spec = await connect(srv.port); t.after(() => spec.s.close());
    assert.equal(spec.init.phase, 'PLAYING'); // entrou no meio: espectador
    const killed = once(a.s, 'playerKilled');
    await ack(b.s, 'died', { killerId: spec.init.id, weapon: 'FUZIL' });
    const k = await killed;
    assert.equal(k.killerId, null, 'espectador levou a kill');
  });

  it('dado o último vivo, então a partida termina com ranking ordenado', async t => {
    const { clients } = await playing(t, 3);
    const [a, b, c] = clients;
    const endP = once(a.s, 'matchEnd');
    // crédito exige acerto validado: A atinge C e B antes de cada morte
    a.s.emit('shotHit', { targetId: c.init.id, dmg: 40, weapon: 'FUZIL', fromPos: [0, 1.5, 0] });
    a.s.emit('shotHit', { targetId: b.init.id, dmg: 40, weapon: 'FUZIL', fromPos: [0, 1.5, 0] });
    await sleep(200);
    await ack(c.s, 'died', { killerId: a.init.id, weapon: 'FUZIL' });
    await ack(b.s, 'died', { killerId: a.init.id, weapon: 'FUZIL' });
    const end = await endP;
    assert.equal(end.winner.id, a.init.id);
    assert.equal(end.winner.kills, 2);
    assert.deepEqual(end.ranking.map(r => r.placement), [1, 2, 3]);
    assert.equal(end.ranking[0].nick, 'QA0');
  });
});

  /* a lista saía antes de o servidor recontar: o painel dizia 3 vivos com dois na partida */
  it('depois de cada morte, a lista diz tantos vivos quantos mostra: morte, inatividade e saída', async t => {
    const { clients } = await playing(t, 5, { BR_FAST: '1', FLY_TIME: '1' });
    const [a, b, parado, d, e] = clients, listas = collect(a.s, 'roster'), mortes = collect(a.s, 'playerKilled');
    const iv = setInterval(() => { for (const c of [a, d, e]) c.s.emit('state', { pos: [5, 5, 5], rotY: 0 }); }, 200);
    t.after(() => clearInterval(iv));
    await ack(b.s, 'died', { cause: { type: 'gas' } });
    for (let i = 0; i < 100 && mortes.length < 2; i++) await sleep(100);
    assert.deepEqual(mortes.map(m => m.victimId), [b.init.id, parado.init.id], 'cenário: o parado não caiu por inatividade');
    e.s.disconnect(); await sleep(300);
    assert.deepEqual([...new Set(listas.map(l => l.aliveCount))], [4, 3, 2]);
    for (const l of listas) assert.equal(l.aliveCount, l.players.filter(p => p.alive && !p.spectator).length, 'o total não é o da lista');
  });

  it('dados os dois últimos morrendo juntos, então ainda sai um vencedor coerente', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    const endP = once(a.s, 'matchEnd');
    a.s.emit('died', { killerId: b.init.id, weapon: 'GRANADA' }); // troca mútua,
    b.s.emit('died', { killerId: a.init.id, weapon: 'GRANADA' }); // sem await no meio
    const end = await endP;
    assert.ok(end.winner, 'partida terminou "sem sobreviventes" com gente no ranking');
    const primeiro = end.ranking.find(r => r.placement === 1);
    assert.equal(end.winner.nick, primeiro.nick, 'vencedor difere do #1 do ranking');
  });

/* =============== LOOT =============== */
describe('Cache HTTP (atualizações chegam nos jogadores)', () => {
  it('identifica inequivocamente o processo recém-criado para o harness', async t => {
    const token = `qa-${process.pid}-${Date.now()}`;
    const srv = await spawnServer({ QA_BOOT_TOKEN: token });
    t.after(() => srv.stop());
    const response = await fetch(`http://localhost:${srv.port}/`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-qa-boot-token'), token,
      'readiness não distingue este processo de um servidor velho na porta');
  });

  it('dado o código do jogo, então revalida sempre; modelos pesados podem cachear', async t => {
    // bug de playtest: sem cache-control da origem, o Cloudflare/navegador
    // seguravam js antigo por 4h — deploy no ar e jogador vendo carro velho
    const srv = await spawnServer(); t.after(() => srv.stop());
    for (const [p, mime] of [
      ['/', /text\/html/],
      ['/game.js', /javascript|ecmascript/],
      ['/js/car.js', /javascript|ecmascript/],
      ['/js/castle.js', /javascript|ecmascript/],
      ['/br-game.js', /javascript|ecmascript/],
    ]) {
      const response = await fetch(`http://localhost:${srv.port}${p}`);
      assert.equal(response.status, 200, `asset de runtime inexistente: ${p}`);
      assert.match(response.headers.get('content-type') || '', mime, `${p} com MIME incorreto`);
      const cc = response.headers.get('cache-control') || '';
      assert.match(cc, /no-cache/, `${p} sem no-cache (ficaria 4h preso no edge/navegador): "${cc}"`);
    }
    for (const modelPath of [
      '/assets/models/Ve%C3%ADculos/mazda-rx7.v2.glb',
      '/assets/models/boss-castle.v2.optimized.glb',
    ]) {
      const modelRes = await fetch(`http://localhost:${srv.port}${modelPath}`);
      assert.equal(modelRes.status, 200, `modelo inexistente: ${modelPath}`);
      assert.match(modelRes.headers.get('content-type') || '', /model\/gltf-binary|application\/octet-stream/,
        `${modelPath} sem MIME binário`);
      assert.equal(Buffer.from(await modelRes.arrayBuffer()).subarray(0, 4).toString('ascii'), 'glTF',
        `${modelPath} não respondeu um GLB`);
      const glb = modelRes.headers.get('cache-control') || '';
      assert.match(glb, /max-age=[1-9]/, `${modelPath} sem cache longo: "${glb}"`);
    }
    for (const sourcePath of [
      '/assets/models/boss-castle.v1.glb',
      '/assets/models//boss-castle.v1.glb',
      '/assets/models/%62oss-castle.v1.glb',
      '/assets/models/boss-castle.v1%2Eglb',
      '/assets/models/%2Fboss-castle.v1.glb',
      '/assets/models/boss-castle%2Ev1%2Eglb',
    ]) {
      const sourceRes = await fetch(`http://localhost:${srv.port}${sourcePath}`);
      assert.equal(sourceRes.status, 404,
        `fonte autoral local do castelo ficou baixável por ${sourcePath}`);
    }
  });
});

describe('Loot', () => {
  it('dado um baú, então abre uma única vez e avisa os outros', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients, bau = bauDe(a, 'c');
    const openedEv = once(b.s, 'chestOpened');
    await noBau(a, bau);
    const r1 = await ack(a.s, 'openChest', { key: bau.key });
    assert.equal(r1.ok, true);
    assert.ok(Array.isArray(r1.items) && r1.items.length > 0);
    assert.equal((await openedEv).key, bau.key);
    await noBau(b, bau);
    const r2 = await ack(b.s, 'openChest', { key: bau.key });
    assert.equal(r2.ok, false);
    assert.equal(r2.opened, true);
  });

  it('dado o baú do heliponto (torre), então entrega a BAZUCA como recompensa do topo', async t => {
    const { clients } = await playing(t, 2);
    const [a] = clients;
    await noBau(a, bauDe(a, 'torre'));
    const r = await ack(a.s, 'openChest', { key: 'torre' });
    assert.equal(r.ok, true);
    const arma = r.items.find(it => it.type === 'weapon');
    assert.ok(arma, 'baú do heliponto veio sem arma');
    assert.equal(arma.weapon, 3, 'recompensa do topo deveria ser a BAZUCA (índice 3)');
    assert.ok(arma.ammo >= 3, 'bazuca sem munição');
  });

  it('dado o fim da partida, então o lobby seguinte não herda os baús da rodada anterior', async t => {
    const rankFile = path.join('/tmp', `fps-chest-reset-${process.pid}-${Date.now()}.json`);
    const { clients, srv } = await playing(t, 2, { NEXT_IN_S: '1', RANK_FILE: rankFile });
    const [a, b] = clients, bau = bauDe(a, 'c');
    await noBau(a, bau);
    const opened = await ack(a.s, 'openChest', { key: bau.key });
    assert.equal(opened.ok, true);

    const nextMatch = once(a.s, 'nextMatch');
    a.s.emit('died', { killerId: b.init.id, weapon: 'QA' });
    const next = await nextMatch;
    assert.ok(Number.isInteger(next.worldSeed), 'nextMatch não informou a seed do mapa novo aos bots persistentes');

    const reloaded = await connect(srv.port);
    t.after(() => reloaded.s.close());
    assert.equal(reloaded.init.phase, 'LOBBY');
    assert.deepEqual(reloaded.init.openedChests, [],
      'o init do lobby recarregado ainda trouxe baús abertos da partida encerrada');
  });

  it('dado o baú do boss, então só abre depois da morte e o GOLEM revive na rodada seguinte', async t => {
    const { clients, srv } = await playing(t, 2, { NEXT_IN_S: '1' });
    const [a, b] = clients;
    const early = await ack(a.s, 'openChest', { key: 'boss' });
    assert.equal(early.ok, false, 'baú do boss abriu com o boss vivo');
    const deadEv = once(b.s, 'bossDead');
    // orçamento anti-cheat de 1200 dano/s no boss: os 4200 hp exigem ~4s de tiros espaçados
    const shooter = (async () => {
      for (let i = 0; i < 60; i++) { a.s.emit('bossHit', { dmg: 150 }); await sleep(120); }
    })();
    const { bau } = await deadEv;
    await shooter.catch(() => {});
    await noBau(a, bau);
    const late = await ack(a.s, 'openChest', { key: 'boss' });
    assert.equal(late.ok, true);
    assert.equal(late.items[0].rarity, 'lendário');
    const next = once(b.s, 'nextMatch');
    await ack(a.s, 'died', { killerId: b.init.id, weapon: 'FUZIL', cause: { type: 'player' } });
    await next;
    const reloaded = await connect(srv.port);
    t.after(() => reloaded.s.close());
    assert.equal(reloaded.init.bossDead, false, 'GOLEM continuou morto na rodada seguinte');
  });

  it('dado um drop de morte, então só vale um por vida', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    const drops = collect(b.s, 'dropSpawn');
    a.s.emit('deathDrop', { pos: [1, 0, 1], items: [{ type: 'med' }] });
    a.s.emit('deathDrop', { pos: [2, 0, 2], items: [{ type: 'med' }] }); // spam
    a.s.emit('died', { cause: { type: 'environment' } }); // loot de morte sai na morte
    a.s.emit('deathDrop', { pos: [3, 0, 3], items: [{ type: 'med' }] }); // spam depois de morto
    await sleep(400);
    assert.equal(drops.length, 1, `spawnou ${drops.length} drops`);
  });

  it('dado um espectador, então ele não consegue queimar baú dos vivos', async t => {
    const { srv } = await playing(t, 2);
    const spec = await connect(srv.port); t.after(() => spec.s.close());
    await noBau(spec, bauDe(spec, 'c'));   // ao lado do baú: a recusa é por ser espectador
    const res = await ack(spec.s, 'openChest', { key: bauDe(spec, 'c').key });
    assert.equal(res.ok, false, 'espectador abriu baú');
  });

  it('dado um item malicioso no drop, então o servidor sanitiza formato e limites', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    const dropEv = once(b.s, 'dropSpawn');
    a.s.emit('deathDrop', {
      pos: [1, 0, 1],
      items: [
        { type: 'weapon<script>', weapon: 99, ammo: 999999, amount: -5, rarity: '<b>x', extra: 'y'.repeat(50000) },
        { type: 'ammo', amount: 60 },
        'lixo', null,
      ],
    });
    a.s.emit('died', { cause: { type: 'environment' } }); // loot de morte sai na morte
    const drop = await dropEv;
    for (const it of drop.items) {
      assert.ok(Object.keys(it).every(k => ['type', 'weapon', 'ammo', 'amount', 'rarity'].includes(k)),
        'campo desconhecido vazou: ' + JSON.stringify(Object.keys(it)));
      assert.ok(!/[<>]/.test(it.type + (it.rarity || '')), 'HTML vazou no item');
      if (it.ammo !== undefined) assert.ok(it.ammo <= 300);
      if (it.weapon !== undefined) assert.ok(it.weapon >= 0 && it.weapon <= 5);
    }
    // tipo fora da lista conhecida é descartado inteiro, junto com o lixo
    assert.equal(drop.items.length, 1, 'itens-lixo deviam ser descartados');
  });

  it('dado um drop no chão, então só pega quem está perto — e uma vez só', async t => {
    const { clients } = await playing(t, 3);
    const [a, b, c] = clients;
    const dropEv = once(b.s, 'dropSpawn');
    // o loot nasce onde o SERVIDOR viu o jogador morrer
    a.s.emit('state', { pos: [50, 0, 50], rotY: 0 });
    await sleep(150);
    a.s.emit('deathDrop', { pos: [50, 0, 50], items: [{ type: 'med' }] });
    a.s.emit('died', { cause: { type: 'environment' } });
    const drop = await dropEv;
    // B está longe (pos padrão 0,0,0 → 70m do drop)
    const far = await ack(b.s, 'takeDrop', { id: drop.id });
    assert.equal(far.ok, false, 'pegou de longe');
    // B anda até perto e pega
    b.s.emit('state', { pos: [49, 0, 49], rotY: 0 });
    await sleep(250);
    const near = await ack(b.s, 'takeDrop', { id: drop.id });
    assert.equal(near.ok, true);
    // C chega depois: já era
    c.s.emit('state', { pos: [50, 0, 50], rotY: 0 });
    await sleep(250);
    const gone = await ack(c.s, 'takeDrop', { id: drop.id });
    assert.equal(gone.ok, false);
  });
});

/* =============== ANTI-CHEAT =============== */
describe('Anti-cheat', () => {
  it('dado martelar códigos de anfitrião, então o socket entra em cooldown', async t => {
    const srv = await spawnServer({ CLAIM_COOLDOWN_MS: '900' }); t.after(() => srv.stop());
    const { s } = await connect(srv.port); t.after(() => s.close());
    for (let i = 0; i < 6; i++) await ack(s, 'claimHost', { code: 'CHUTE' + i });
    const bloqueado = await ack(s, 'claimHost', { code: 'QA123' }); // certo, mas em cooldown
    assert.equal(bloqueado.ok, false, 'força bruta passou pelo cooldown');
    await sleep(1100);
    const depois = await ack(s, 'claimHost', { code: 'QA123' });
    assert.equal(depois.ok, true, 'cooldown não abriu depois da janela');
  });


  it('dado um teleporte impossível, então o servidor descarta a posição (speedhack)', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    for (let i = 0; i < 3; i++) { a.s.emit('state', { pos: [1, 2, 3], rotY: 0 }); await sleep(80); }
    const upds = collect(b.s, 'playerUpdate');
    for (let i = 0; i < 5; i++) { a.s.emit('state', { pos: [800, 2, 3], rotY: 0 }); await sleep(80); }
    await sleep(300);
    const jumped = upds.filter(u => u.id === a.init.id && u.pos[0] > 700);
    assert.equal(jumped.length, 0, 'teleporte de 800m foi aceito');
  });

  it('dado dano acima do orçamento (520/s), então o excedente é descartado', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    const hits = collect(b.s, 'youWereHit');
    for (let i = 0; i < 12; i++)
      a.s.emit('shotHit', { targetId: b.init.id, dmg: 95, weapon: 'FUZIL', fromPos: [0, 0, 0] });
    await sleep(500);
    const total = hits.reduce((s, h) => s + h.dmg, 0);
    assert.ok(total <= 520, `passaram ${total} de dano num segundo`);
    assert.ok(total >= 380, `orçamento cortou demais: ${total}`);
  });

  it('dada arma que não existe no jogo, então o servidor descarta o dano inteiro', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('shotHit', { targetId: b.init.id, dmg: 40, weapon: 'HACK', fromPos: [0, 0, 0] });
    await sleep(350);
    assert.equal(hits.length, 0, 'arma inventada causou dano');
  });

  it('dado flag de nave forjado fora da rota, então o estado é rejeitado e vira inatividade', async t => {
    const { clients, plan } = await playing(t, 2, { BR_FAST: '1', FLY_TIME: '2' });
    const [a, b] = clients;
    const z0 = plan.zone[0];
    const iv = setInterval(() => {
      a.s.emit('state', { pos: [z0.cx, 5, z0.cz], rotY: 0 });
      b.s.emit('state', { pos: [900, 250, 900], rotY: 0, ship: true }); // "nave" longe da rota
    }, 150);
    t.after(() => clearInterval(iv));
    const k = await once(a.s, 'playerKilled');
    assert.equal(k.victimId, b.init.id);
    assert.equal(k.byZone, false, 'nave forjada foi tratada como gás');
    assert.equal(k.weapon, 'INATIVIDADE', 'estado forjado deveria virar AFK');
  });

  it('dado farm automatizado de baús, então há intervalo mínimo entre aberturas', async t => {
    // semente fixa: em 2% dos mapas há parede entre os dois baús, e o servidor recusa com razão
    const { clients } = await playing(t, 2, { WORLD_SEED: process.env.T_SEMENTE || '424242' });
    const [a] = clients, B = a.init.baus;
    // dois baús ao alcance do mesmo ponto: o que é recusado cedo tem de abrir depois, do mesmo lugar
    let par = null;
    for (const p of B) for (const q of B) if (!par && p !== q && Math.hypot(p.x - q.x, p.z - q.z) < 9 && Math.abs(p.y - q.y) < 3) par = [p, q];
    assert.ok(par, 'cenário inválido: nenhum par de baús ao alcance do mesmo ponto');
    await noBau(a, par[0]);
    const r1 = await ack(a.s, 'openChest', { key: par[0].key });
    assert.equal(r1.ok, true);
    const r2 = await ack(a.s, 'openChest', { key: par[1].key }); // < 300ms depois
    assert.equal(r2.ok, false, 'abriu 2 baús em <300ms');
    await sleep(400);
    const r3 = await ack(a.s, 'openChest', { key: par[1].key });
    assert.equal(r3.ok, true);
  });
});

/* =============== REGRAS DA SALA (FLAGS) =============== */
describe('Regras da sala (flags do anfitrião)', () => {
  it('dado um não-host mexendo nas flags, então nada muda; host muda e todos recebem', async t => {
    const srv = await spawnServer(); t.after(() => srv.stop());
    const a = await connect(srv.port); t.after(() => a.s.close());
    const b = await connect(srv.port); t.after(() => b.s.close());
    assert.equal(a.init.flags.golem, true, 'init sem flags');
    const recebidas = collect(a.s, 'flags');
    b.s.emit('setFlags', { golem: false, ciclo: 'noite' }); // B não é host
    await sleep(300);
    assert.equal(recebidas.length, 0, 'não-host alterou as regras!');
    await ack(a.s, 'claimHost', { code: 'QA123' });
    a.s.emit('setFlags', { golem: false, animais: false, ciclo: 'noite' });
    await sleep(300);
    const f = recebidas[recebidas.length - 1];
    assert.ok(f && f.golem === false && f.animais === false && f.ciclo === 'noite');
  });

  /* `syncBots` derruba o processo dos bots pra subir outro. Chamado no meio da
     partida, desconecta todos de uma vez — e cada disconnect roda checkVictory,
     então a partida ENCERRAVA na hora com vencedor arbitrário. Todas as outras
     regras já são congeladas em match.plan.flags no início; a de bots passava
     por fora. Aqui o contrato: a troca é aceita e anunciada, mas só materializa
     na próxima partida — a corrente não pode ser encerrada por causa disso. */
  it('dada a troca de bots NO MEIO da partida, então a partida não é encerrada por isso', async t => {
    const srv = await spawnServer({ COUNTDOWN_S: '1' }); t.after(() => srv.stop());
    const a = await connect(srv.port); t.after(() => a.s.close());
    a.s.emit('hello', { nick: 'HostQA' });
    await ack(a.s, 'claimHost', { code: 'QA123' });
    // sala COM bots: só assim `syncBots` tem processo pra derrubar depois
    a.s.emit('setFlags', { bots: 2 });
    const cheia = await new Promise(res => {
      const to = setTimeout(() => res(false), 15000);
      const onRoster = d => {
        if ((d.players || []).filter(p => p.bot).length >= 2) {
          clearTimeout(to); a.s.off('roster', onRoster); res(true);
        }
      };
      a.s.on('roster', onRoster);
    });
    assert.ok(cheia, 'os 2 bots não entraram na sala — cenário não montou');
    const started = once(a.s, 'matchStart');
    a.s.emit('requestStart');
    await started;
    // host + 2 bots vivos: derrubar os bots deixa 1 vivo = vitória instantânea
    const fins = collect(a.s, 'matchEnd');
    const flags = collect(a.s, 'flags');
    a.s.emit('setFlags', { bots: 4 }); // host mexe no dropdown com a partida rolando
    await sleep(1500);
    assert.equal(fins.length, 0,
      `trocar "bots" no meio da partida ENCERROU a partida (vencedor ${JSON.stringify(fins[0] && fins[0].winner)})`);
    const f = flags[flags.length - 1];
    assert.ok(f && f.bots === 4, `a escolha do host não foi anunciada: ${JSON.stringify(f)}`);
  });

  /* O PROCESSO DOS BOTS NÃO PODE MORRER CALADO. Ele era spawnado com
     `stdio: 'ignore'`: um crash do scripts/bots.js em produção (ou um
     console.warn de terreno indisponível — já aconteceu, os bots rodaram sem
     relevo) sumia sem rastro. CLAUDE.md: "falha silenciosa por construção é
     pior que falha barulhenta". O dublê escreve no stderr e sai com código 3;
     os dois têm de chegar no log do servidor. */
  it('dado o processo dos bots falhando, então o stderr e o código de saída chegam no log do servidor', async t => {
    const dubleDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fps-bots-duble-'));
    t.after(() => fs.rmSync(dubleDir, { recursive: true, force: true }));
    const duble = path.join(dubleDir, 'bots-que-quebram.js');
    fs.writeFileSync(duble, "process.stderr.write('SENTINELA-BOTS-STDERR\\n'); setTimeout(() => process.exit(3), 50);\n");
    const srv = await spawnServer({ BOTS_SCRIPT: duble }); t.after(() => srv.stop());
    let log = '';
    srv.proc.stdout.on('data', d => { log += d; });
    srv.proc.stderr.on('data', d => { log += d; });
    const a = await connect(srv.port); t.after(() => a.s.close());
    a.s.emit('hello', { nick: 'HostQA' });
    await ack(a.s, 'claimHost', { code: 'QA123' });
    a.s.emit('setFlags', { bots: 1 });
    for (let i = 0; i < 40 && !(log.includes('SENTINELA-BOTS-STDERR') && /\[BOTS\].*c[óo]digo 3/.test(log)); i++) await sleep(100);
    assert.ok(log.includes('SENTINELA-BOTS-STDERR'), `stderr do processo dos bots sumiu. Log do servidor:\n${log}`);
    assert.match(log, /\[BOTS\].*c[óo]digo 3/, `saída com erro dos bots não foi registrada. Log:\n${log}`);
  });

  it('dado GOLEM desligado, então a partida nasce com boss morto e o baú lendário não abre', async t => {
    const srv = await spawnServer(); t.after(() => srv.stop());
    const a = await connect(srv.port); t.after(() => a.s.close());
    a.s.emit('hello', { nick: 'HostQA' });
    await ack(a.s, 'claimHost', { code: 'QA123' });
    a.s.emit('setFlags', { golem: false });
    const started = once(a.s, 'matchStart');
    a.s.emit('requestStart');
    const ms = await started;
    assert.equal(ms.plan.flags.golem, false, 'flags não congelaram no plano');
    const r = await ack(a.s, 'openChest', { key: 'boss' });
    assert.equal(r.ok, false, 'baú lendário abriu sem GOLEM na sala');
  });

  it('dados bots e zumbis nas flags, então sanitiza (teto 8, booleano) e bots ENTRAM na sala', async t => {
    const srv = await spawnServer(); t.after(() => srv.stop());
    const a = await connect(srv.port); t.after(() => a.s.close());
    await ack(a.s, 'claimHost', { code: 'QA123' });
    const recebidas = collect(a.s, 'flags');
    const rosters = collect(a.s, 'roster');
    a.s.emit('setFlags', { bots: 99, zumbis: 'sim' });   // lixo
    await sleep(300);
    let f = recebidas[recebidas.length - 1];
    assert.equal(f.bots, 8, 'teto de bots não aplicou');
    assert.equal(f.zumbis, false, 'zumbis não-booleano passou');
    a.s.emit('setFlags', { bots: 2, zumbis: true });
    // processo de bots sobe e conecta — polling até 12s (máquina carregada)
    let entraram = false;
    for (let i = 0; i < 40 && !entraram; i++) {
      await sleep(300);
      const ultimo = rosters[rosters.length - 1];
      entraram = !!ultimo && ultimo.players.length >= 3;
    }
    f = recebidas[recebidas.length - 1];
    assert.equal(f.bots, 2);
    assert.equal(f.zumbis, true);
    assert.ok(entraram, 'bots não entraram na sala em 12s');
    a.s.emit('setFlags', { bots: 0 }); // desliga (mata o processo filho)
    await sleep(400);
  });

  it('dado ciclo inválido no setFlags, então é ignorado (sanitização)', async t => {
    const srv = await spawnServer(); t.after(() => srv.stop());
    const a = await connect(srv.port); t.after(() => a.s.close());
    await ack(a.s, 'claimHost', { code: 'QA123' });
    const recebidas = collect(a.s, 'flags');
    a.s.emit('setFlags', { ciclo: 'meianoite<script>', golem: 'sim' });
    await sleep(300);
    const f = recebidas[recebidas.length - 1];
    assert.equal(f.ciclo, 'auto', 'ciclo inválido passou');
    assert.equal(f.golem, true, 'golem não-booleano passou');
  });
});

/* =============== POSSE DE VEÍCULO =============== */
describe('Posse de veículo (arbitrada no servidor)', () => {
  it('dado dois pedidos pelo mesmo carro, então só o primeiro leva — e sair devolve', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b] = clients;
    await aoLado(a, plan, 0);
    await aoLado(b, plan, 0);
    const r1 = await ack(a.s, 'enterCar', { idx: 0 });
    assert.equal(r1.ok, true);
    const r2 = await ack(b.s, 'enterCar', { idx: 0 });
    assert.equal(r2.ok, false, 'segundo motorista levou o mesmo carro'); assert.equal(r2.ocupado, true, 'a recusa não diz que o carro tem dono');
    a.s.emit('leaveCar', { idx: 0 });
    await sleep(200);
    const r3 = await ack(b.s, 'enterCar', { idx: 0 });
    assert.equal(r3.ok, true, 'carro não foi liberado ao sair');
  });

  it('dada a morte do motorista, então o carro é liberado pros outros', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b] = clients;
    await aoLado(a, plan, 2);
    await aoLado(b, plan, 2);
    assert.equal((await ack(a.s, 'enterCar', { idx: 2 })).ok, true);
    await ack(a.s, 'died', {});
    const r = await ack(b.s, 'enterCar', { idx: 2 });
    assert.equal(r.ok, true, 'carro ficou preso com o morto');
  });
});

/* =============== ZONA AUTORITATIVA =============== */
describe('Zona autoritativa (servidor mata quem o cliente não mata)', () => {
  it('dado um jogador travado fora da zona, então o servidor o elimina e a partida termina', async t => {
    const { clients, plan } = await playing(t, 2, { BR_FAST: '1', FLY_TIME: '2' });
    const [a, b] = clients;
    const z0 = plan.zone[0];
    // A joga normal no centro; B fica parado no gás, longe do círculo.
    // (sem flag ship: nave forjada fora da rota agora é REJEITADA pelo
    // anti-cheat e viraria INATIVIDADE — caso coberto no bloco Anti-cheat)
    const iv = setInterval(() => {
      a.s.emit('state', { pos: [z0.cx, 5, z0.cz], rotY: 0 });
      b.s.emit('state', { pos: [900, 5, 900], rotY: 0 });
    }, 150);
    t.after(() => clearInterval(iv));
    const killedP = once(a.s, 'playerKilled');
    const endP = once(a.s, 'matchEnd');
    const k = await killedP;
    assert.equal(k.victimId, b.init.id);
    assert.equal(k.byZone, true);
    const end = await endP;
    assert.equal(end.winner.id, a.init.id);
  });

  it('dado um jogador AFK que parou de mandar estado, então o servidor o elimina', async t => {
    const { clients, plan } = await playing(t, 2, { BR_FAST: '1', FLY_TIME: '2' });
    const [a, b] = clients;
    const z0 = plan.zone[0];
    b.s.emit('state', { pos: [z0.cx, 5, z0.cz], rotY: 0 }); // dentro da zona… e silêncio
    const iv = setInterval(() => a.s.emit('state', { pos: [z0.cx + 3, 5, z0.cz], rotY: 0 }), 150);
    t.after(() => clearInterval(iv));
    const k = await once(a.s, 'playerKilled');
    assert.equal(k.victimId, b.init.id);
    assert.equal(k.byZone, false);
    assert.equal(k.cause, 'environment');
  });
});

/* =============== CHAT =============== */
describe('Chat', () => {
  it('dada uma mensagem, então repassa com nick, remove HTML e segura spam', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    const msgs = collect(b.s, 'chat');
    a.s.emit('chat', { msg: 'oi <script>alert(1)</script>' });
    a.s.emit('chat', { msg: 'spam imediato' }); // < 1.2s: ignorada
    await sleep(500);
    const said = msgs.filter(m => !m.sys && m.nick === 'QA0');
    assert.equal(said.length, 1, `chegaram ${said.length} mensagens`);
    assert.ok(!said[0].msg.includes('<'), 'HTML passou no chat');
  });
});
