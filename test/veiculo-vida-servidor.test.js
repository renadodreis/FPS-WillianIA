/* ================================================================
   VEÍCULO COM VIDA — a autoridade do SERVIDOR.

   Decisão do dono (2026-09-28): "carro pode segurar tiro, mas não... pra
   sempre!!". A vida mora no servidor (todos veem o mesmo): o cliente, ou o
   bot, reporta o acerto na lataria (`vehicleHit`, `vehicleBlast`); o
   servidor confere, desconta e difunde (`vehicleHp`), e com a vida em zero
   anuncia a queima (`vehicleBurning`: o veículo para de proteger) e, depois
   dela, a explosão (`vehicleExploded`): quem ficou dentro morre (crédito a
   quem destruiu), quem está perto leva dano pela distância.

   Âncora: os números da regra (js/veiculo-vida.js) contados à mão aqui —
   30 tiros de fuzil no buggy, 1 foguete — e a frota que o servidor anuncia
   conferida contra a que o processo dos BOTS monta da mesma semente por
   outro caminho (createBotTerrain + createBotSolids).
   Porta do sistema (PORT=0).
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const url = require('node:url');
const { io } = require('socket.io-client');

const SERVER = path.join(__dirname, '..', 'server.js');
const SEED = 424242;
let vez = 0;

function spawnServer(env = {}) {
  const rankFile = path.join(os.tmpdir(), `fps-veiculo-rank-${process.pid}-${vez++}-${Date.now()}.json`);
  const proc = spawn(process.execPath, [SERVER], {
    env: { ...process.env, PORT: '0', HOST_CODE: 'QA123', COUNTDOWN_S: '1', NEXT_IN_S: '60',
      GAS_DEFAULT: 'classica', WORLD_SEED: String(SEED), VEICULO_QUEIMA_S: '1', RANK_FILE: rankFile, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('servidor não subiu')), 8000);
    /* a porta é do sistema (PORT=0) e sai no log: fixa, duas cópias do projeto ao mesmo tempo a disputavam */
    let log = '';
    proc.stdout.on('data', d => {
      const m = (log += d).match(/Servidor BR no ar em http:\/\/localhost:(\d+)/);
      if (m && !proc.subiu) {
        proc.subiu = true; clearTimeout(to);
        res({ port: +m[1], proc, stop: () => new Promise(r => {
          const done = () => { fs.rmSync(rankFile, { force: true }); r(); };
          if (proc.exitCode !== null) return done();
          proc.once('exit', done); proc.kill();
        }) });
      }
    });
    let err = '';
    proc.stderr.on('data', d => { err = (err + d).slice(-1500); });
    proc.on('exit', c => rej(new Error('servidor morreu cedo, código ' + c + (err ? '\n' + err : ''))));
  });
}
const connect = port => {
  const s = io(`http://localhost:${port}`, { transports: ['websocket'], reconnection: false });
  return new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('sem init')), 5000);
    s.once('init', init => { clearTimeout(to); res({ s, init }); });
  });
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
  const ms = await Promise.all(started);
  return { srv, clients, plan: ms[0].plan };
}
const veic = (plan, id) => plan.veiculos.find(v => String(v.v) === String(id));
const perto = (v, dx = 6, dz = 0) => [v.pos[0] + dx, v.pos[1], v.pos[2] + dz];
/* assumir um veículo exige estar ao lado dele na pose que o servidor conhece */
async function aoLado(c, v) { c.s.emit('state', { pos: perto(v, 2), rotY: 0 }); await sleep(120); }
/* N acertos espaçados (cabem na cadência e no orçamento de 1 s) */
async function rajada(sock, n, payload, gapMs = 110) {
  for (let i = 0; i < n; i++) { sock.emit('vehicleHit', payload); await sleep(gapMs); }
}

describe('a frota que o servidor anuncia', () => {
  it('plan.veiculos: a frota da semente, vida cheia, e a MESMA que o processo dos bots monta por outro caminho', async t => {
    const { plan } = await playing(t, 1);
    const VV = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'veiculo-vida.js')).href);
    const Par = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'paredes.js')).href);
    const Bots = require('../scripts/bots.js');
    const terrain = await Bots.createBotTerrain(SEED);
    const plano = Par.construirMundoSolido({ worldSeed: SEED, heightAt: terrain.heightAt, slopeAt: terrain.slopeAt,
      WATER_LEVEL: terrain.WATER_LEVEL, CITY: terrain.CITY }).plano;
    const esperado = VV.frotaDoPlano(plano, terrain.heightAt);
    assert.deepEqual(plan.veiculos.map(v => [v.v, v.tipo]), esperado.map(f => [f.id, f.tipo]));
    for (const [i, v] of plan.veiculos.entries()) {
      const e = esperado[i];
      assert.ok(Math.hypot(v.pos[0] - e.x, v.pos[1] - e.y, v.pos[2] - e.z) < 1e-6, `${v.v}: ${v.pos} × ${[e.x, e.y, e.z]}`);
      assert.equal(v.vida, VV.TIPOS[v.tipo].vida);
      assert.equal(v.estado, 'inteiro');
    }
  });
});

describe('vida, queima e explosão (autoritativas)', () => {
  it('buggy: 29 tiros de fuzil deixam 26 de vida; o 30º zera — queima, e ~1 s depois explode', async t => {
    const { clients, plan } = await playing(t, 2);
    const [a, b] = clients;
    const buggy = veic(plan, 0);
    a.s.emit('state', { pos: perto(buggy, 20), rotY: 0, heldWeapon: 'FUZIL' });
    await sleep(150);
    const hp = collect(b.s, 'vehicleHp'), queima = collect(b.s, 'vehicleBurning'), boom = collect(b.s, 'vehicleExploded');
    await rajada(a.s, 29, { v: 0, dmg: 26, weapon: 'FUZIL', fromPos: perto(buggy, 20) });
    await sleep(200);
    assert.equal(hp.at(-1) && hp.at(-1).vida, 26, `vida depois de 29 tiros: ${JSON.stringify(hp.at(-1))}`);
    assert.equal(queima.length, 0, 'queimou antes da hora');
    let tQueima = 0, tBoom = 0;
    b.s.once('vehicleBurning', () => { tQueima = Date.now(); });
    b.s.once('vehicleExploded', () => { tBoom = Date.now(); });
    a.s.emit('vehicleHit', { v: 0, dmg: 26, weapon: 'FUZIL', fromPos: perto(buggy, 20) });
    await sleep(250);
    assert.equal(queima.length, 1, 'o 30º tiro não zerou o buggy');
    assert.equal(queima[0].by, a.init.id);
    // queimando: mais tiro não muda nada — nem vida, nem o relógio da queima
    const antes = hp.length;
    await rajada(a.s, 5, { v: 0, dmg: 26, weapon: 'FUZIL' });
    assert.equal(hp.length, antes, 'veículo em chamas continuou levando dano');
    assert.equal(queima.length, 1, 'veículo em chamas voltou a "queimar" com o tiro');
    await sleep(1100);
    assert.equal(boom.length, 1, 'não explodiu depois da queima');
    assert.equal(boom[0].v, 0);
    // VEICULO_QUEIMA_S=1: explode ~1 s depois de zerar, não depois do último tiro
    assert.ok(tBoom - tQueima < 1250, `a queima durou ${tBoom - tQueima} ms (esperado ~1000)`);
  });

  it('bazuca direta: UM foguete destrói o buggy; granada tira 390', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b, c] = clients;
    const buggy = veic(plan, 0), gt = veic(plan, 1);
    a.s.emit('state', { pos: perto(buggy, 20), rotY: 0, heldWeapon: 'BAZUCA' });
    c.s.emit('state', { pos: perto(gt, 30), rotY: 0 }); // o esportivo fica na cidade
    await sleep(150);
    const queima = collect(b.s, 'vehicleBurning'), hp = collect(b.s, 'vehicleHp');
    a.s.emit('vehicleBlast', { v: 0, dmg: 130, kind: 'BAZUCA', impactPos: perto(buggy, 1.5) });
    await sleep(250);
    assert.deepEqual(queima.map(q => q.v), [0], 'um foguete não destruiu o buggy');
    c.s.emit('vehicleBlast', { v: 1, dmg: 130, kind: 'GRANADA', impactPos: perto(gt, 1) });
    await sleep(250);
    assert.equal(hp.filter(h => h.v === 1).at(-1)?.vida, 1170 - 390, `granada no esportivo: ${JSON.stringify(hp)}`);
  });

  it('quem ainda está DENTRO morre na explosão, com a eliminação creditada; quem está perto se fere; longe, nada', async t => {
    const { clients, plan } = await playing(t, 4);
    const [a, b, c, d] = clients;
    const buggy = veic(plan, 0);
    await aoLado(b, buggy);
    assert.equal((await ack(b.s, 'enterCar', { idx: 0 })).ok, true);
    b.s.emit('state', { pos: buggy.pos, rotY: 0, car: 0 });
    c.s.emit('state', { pos: perto(buggy, 3), rotY: 0 });
    d.s.emit('state', { pos: perto(buggy, 40), rotY: 0 });
    a.s.emit('state', { pos: perto(buggy, 25), rotY: 0, heldWeapon: 'BAZUCA' });
    await sleep(200);
    const mortes = collect(a.s, 'playerKilled'), hitC = collect(c.s, 'youWereHit'), hitD = collect(d.s, 'youWereHit');
    a.s.emit('vehicleBlast', { v: 0, dmg: 130, kind: 'BAZUCA', impactPos: perto(buggy, 1) });
    await sleep(1500);
    const mB = mortes.find(m => m.victimId === b.init.id);
    assert.ok(mB, `o motorista não morreu: ${JSON.stringify(mortes)}`);
    assert.equal(mB.killerId, a.init.id, 'a eliminação não foi para quem destruiu');
    assert.equal(mB.killerKills, 1);
    assert.equal(mB.weapon, 'VEÍCULO');
    assert.equal(hitC.length, 1, 'quem estava a 3 m não sentiu a explosão');
    assert.equal(hitC[0].weapon, 'VEICULO');
    assert.ok(hitC[0].dmg >= 60 && hitC[0].dmg <= 120, `dano a ~3 m: ${hitC[0].dmg}`);
    assert.equal(hitC[0].shooterId, a.init.id);
    assert.equal(hitD.length, 0, 'a explosão feriu quem estava a 40 m');
    // destruído, não há o que assumir — nem para quem está ao lado
    assert.equal((await ack(c.s, 'enterCar', { idx: 0 })).ok, false, 'assumiu um carro destruído');
  });

  /* laudo d381d29, NC-2: o carro que continua rolando depois que o motorista
     sai ficava com a pose VELHA no servidor — a 53 m de onde parou, e ninguém
     conseguia entrar de novo ("Veículo ocupado!"). Quem saiu reporta a pose do
     carro solto até ele parar; o servidor só aceita dele, na janela e com
     velocidade de carro. */
  /* uma trilha de 64 m a partir da vaga que um carro de verdade rolaria:
     sem parede no caminho, e a pose sempre no relevo da semente (o servidor
     só aceita carro solto no chão) */
  async function trilha(veh) {
    const terrain = await require('../scripts/bots.js').createBotTerrain(SEED);
    const Par = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'paredes.js')).href);
    const mundo = Par.construirMundoSolido({ worldSeed: SEED, heightAt: terrain.heightAt, slopeAt: terrain.slopeAt,
      WATER_LEVEL: terrain.WATER_LEVEL, CITY: terrain.CITY });
    const q = Par.criarConsultaParedes(Par.paredesDoJogo(mundo).filter(w => !w.noCollide));
    const [x0, y0, z0] = veh.pos, sobe = y0 - terrain.heightAt(x0, z0);
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8, ux = Math.cos(a), uz = Math.sin(a);
      const at = d => { const x = x0 + ux * d, z = z0 + uz * d; return [x, terrain.heightAt(x, z) + sobe, z]; };
      let ok = true;
      for (let d = 0; d < 64 && ok; d += 2) {
        const p = at(d), n = at(d + 2);
        if (Math.abs(n[1] - p[1]) > 1.2 || q.segmentoBloqueado({ x: p[0], y: p[1] + 0.6, z: p[2] }, { x: n[0], y: n[1] + 0.6, z: n[2] })) ok = false;
      }
      if (ok) return { at, ux, uz };
    }
    return null;
  }

  it('o carro que rolou depois que o motorista saiu segue pegável onde parou', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b, c] = clients;
    const buggy = veic(plan, 0);
    const T = await trilha(buggy);
    assert.ok(T, 'cenário: nenhuma trilha livre de 64 m a partir da vaga');
    await aoLado(a, buggy);
    assert.equal((await ack(a.s, 'enterCar', { idx: 0 })).ok, true);
    for (let k = 0; k <= 10; k++) { a.s.emit('state', { pos: T.at(2 * k), rotY: 0, car: 0 }); await sleep(100); }
    const rola = collect(b.s, 'carRola');
    a.s.emit('leaveCar', { idx: 0 });
    const lado = T.at(20); a.s.emit('state', { pos: [lado[0] - T.uz * 2, lado[1], lado[2] + T.ux * 2], rotY: 0 });
    // o carro solto rola mais 40 m (20 m/s) e para
    for (let k = 1; k <= 20; k++) { a.s.emit('carSolto', { idx: 0, pos: T.at(20 + 2 * k), rotY: 0 }); await sleep(100); }
    /* quem NÃO dirigia não mexe no carro solto — nem com pose plausível
       (2 m de lado, dentro do teto de velocidade: é a posse que recusa) */
    await sleep(150);
    const fim = T.at(60);
    c.s.emit('carSolto', { idx: 0, pos: [fim[0] - T.uz * 2, fim[1], fim[2] + T.ux * 2], rotY: 0 });
    await sleep(150);
    const perto = T.at(62);
    b.s.emit('state', { pos: perto, rotY: 0 });
    await sleep(150);
    assert.equal((await ack(b.s, 'enterCar', { idx: 0 })).ok, true, 'o carro parado 40 m adiante não aceitou quem está ao lado dele');
    // os outros recebem a pose do carro solto (e a de quem não dirigia, não)
    assert.ok(rola.length >= 15, `repassou só ${rola.length} de 20 poses do carro solto`);
    assert.ok(Math.hypot(rola.at(-1).pos[0] - fim[0], rola.at(-1).pos[2] - fim[2]) < 0.01, `última pose repassada em ${rola.at(-1).pos}`);
    const naTrilha = r => { const d = (r.pos[0] - buggy.pos[0]) * T.ux + (r.pos[2] - buggy.pos[2]) * T.uz, p = T.at(d); return Math.hypot(r.pos[0] - p[0], r.pos[2] - p[2]) < 0.05; };
    assert.ok(rola.every(r => r.idx === 0 && naTrilha(r)), 'repassou a pose de quem não dirigia');
  });

  /* dirige 20 m pela trilha (a 20 m/s) e sai com o carro rodando */
  async function dirigeESai(a, T) {
    for (let k = 0; k <= 10; k++) { a.s.emit('state', { pos: T.at(2 * k), rotY: 0, car: 0 }); await sleep(100); }
    a.s.emit('leaveCar', { idx: 0 });
    const lado = T.at(20);
    a.s.emit('state', { pos: [lado[0] - T.uz * 2, lado[1], lado[2] + T.ux * 2], rotY: 0 });
    await sleep(20);
  }

  it('carro solto: a pose com velocidade de carro vale, a que salta (teleporte) é recusada', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b] = clients;
    const buggy = veic(plan, 0), T = await trilha(buggy);
    assert.ok(T, 'cenário: nenhuma trilha livre');
    await aoLado(a, buggy);
    assert.equal((await ack(a.s, 'enterCar', { idx: 0 })).ok, true);
    await dirigeESai(a, T);
    // rola mais 12 m a 20 m/s — vale
    for (let k = 1; k <= 6; k++) { a.s.emit('carSolto', { idx: 0, pos: T.at(20 + 2 * k), rotY: 0 }); await sleep(100); }
    a.s.emit('carSolto', { idx: 0, pos: T.at(64).map((v, i) => (i === 0 ? v + 200 : v)), rotY: 0 });   // ~230 m num pacote
    await sleep(150);
    // a 2 m de onde ele PAROU e a 14 m de onde o motorista saiu: só pega se o rolar valeu e o salto não
    b.s.emit('state', { pos: T.at(34), rotY: 0 });
    await sleep(150);
    assert.equal((await ack(b.s, 'enterCar', { idx: 0 })).ok, true, 'o carro não está onde parou (rolar recusado ou salto aceito)');
  });

  it('carro solto: no ar ele CAI — subir em linha reta, ou pairar baixo, não move a pose do servidor; o pulo de verdade vale', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b] = clients;
    const buggy = veic(plan, 0), T = await trilha(buggy);
    assert.ok(T, 'cenário: nenhuma trilha livre');
    // (1) subir 4,5 m por pacote (dentro do teto de velocidade por pacote)
    await aoLado(a, buggy);
    assert.equal((await ack(a.s, 'enterCar', { idx: 0 })).ok, true);
    await dirigeESai(a, T);
    const rola = collect(b.s, 'carRola');
    const base = T.at(20);
    for (let k = 1; k <= 20; k++) { a.s.emit('carSolto', { idx: 0, pos: [base[0], base[1] + 4.5 * k, base[2]], rotY: 0 }); await sleep(100); }
    await sleep(150);
    const subiu = rola.filter(r => r.pos[1] > base[1] + 6).length;
    // (2) pairar 2,8 m acima do chão andando 3 m/s (o "escudo pairando")
    b.s.emit('state', { pos: T.at(22), rotY: 0 });
    await sleep(150);
    assert.equal((await ack(b.s, 'enterCar', { idx: 0 })).ok, true, 'o carro solto subiu no ar com a pose do servidor');
    for (let k = 0; k <= 10; k++) { b.s.emit('state', { pos: T.at(22 + 2 * k), rotY: 0, car: 0 }); await sleep(100); }
    b.s.emit('leaveCar', { idx: 0 });
    await sleep(20);
    const rola2 = collect(a.s, 'carRola');
    for (let k = 1; k <= 40; k++) {
      const p = T.at(42 + 0.3 * k);
      b.s.emit('carSolto', { idx: 0, pos: [p[0], p[1] + 2.8, p[2]], rotY: 0 });
      await sleep(100);
    }
    await sleep(150);
    const pairou = rola2.length;
    t.diagnostic(`subindo: ${subiu} de 20 poses repassadas acima de 6 m; pairando a 2,8 m: ${pairou} de 40 repassadas`);
    assert.ok(subiu <= 2, `o carro subiu pelo ar: ${subiu} poses acima de 6 m`);
    assert.ok(pairou <= 4, `o carro pairou baixo por ${pairou} de 40 pacotes (4 s)`);
  });

  it('carro solto: o pulo de verdade (parábola a 20 m/s) é aceito do começo ao fim', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b] = clients;
    const buggy = veic(plan, 0), T = await trilha(buggy);
    assert.ok(T, 'cenário: nenhuma trilha livre');
    await aoLado(a, buggy);
    assert.equal((await ack(a.s, 'enterCar', { idx: 0 })).ok, true);
    await dirigeESai(a, T);
    const rola = collect(b.s, 'carRola');
    // decola com 8 m/s para cima e cai: 1,6 s no ar, apex ~3,3 m
    /* a pose é a do instante em que sai, como no jogo: contando 0,1 s por volta, na máquina cheia a volta dura mais e o carro
       do teste caía em câmera lenta, que o servidor recusa com razão (8 de 28 no pulo forte) */
    let n = 0;
    for (let de = Date.now(), tt; (tt = (Date.now() - de) / 1000) <= 1.6;) {
      const p = T.at(20 + 20 * tt), h = Math.max(0, 8 * tt - 4.9 * tt * tt);
      a.s.emit('carSolto', { idx: 0, pos: [p[0], p[1] + h, p[2]], rotY: 0 }); n++;
      await sleep(100);
    }
    await sleep(150);
    t.diagnostic(`pulo: ${rola.length} de ${n} poses repassadas`);
    assert.ok(rola.length >= n - 1, `o pulo legítimo foi recusado: ${rola.length} de ${n}`);
  });

  it('carro solto: o pulo FORTE de verdade (perto do teto da regra) é aceito do começo ao fim', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b] = clients;
    const buggy = veic(plan, 0), T = await trilha(buggy);
    assert.ok(T, 'cenário: nenhuma trilha livre');
    const terrain = await require('../scripts/bots.js').createBotTerrain(SEED);
    await aoLado(a, buggy);
    assert.equal((await ack(a.s, 'enterCar', { idx: 0 })).ok, true);
    await dirigeESai(a, T);
    const rola = collect(b.s, 'carRola');
    /* em y ABSOLUTO (no ar o carro não acompanha a encosta): decola a 14 m/s
       (o teto da regra é 15) andando 15 m/s, até tocar o chão de novo. Com a
       subida medida pelo deslocamento do 1º pacote no ar (a regra de r8), o
       jitter a subestimava e a parábola caía antes do carro */
    const dEm = tt => Math.min(20 + 15 * tt, 63), chaoEm = tt => T.at(dEm(tt))[1];
    const v0 = 14, y0 = chaoEm(0);
    let t1 = 0.2; while (y0 + v0 * t1 - 4.9 * t1 * t1 > chaoEm(t1)) t1 += 0.001;
    let n = 0;
    for (let de = Date.now(), tt; (tt = (Date.now() - de) / 1000) < t1;) {
      const p = T.at(dEm(tt)), y = y0 + v0 * tt - 4.9 * tt * tt;
      if (tt > 0.15 && y - terrain.heightAt(p[0], p[2]) <= 1.6) { await sleep(100); continue; }
      a.s.emit('carSolto', { idx: 0, pos: [p[0], y, p[2]], rotY: 0 }); n++;
      await sleep(100);
    }
    await sleep(150);
    t.diagnostic(`pulo forte: ${rola.length} de ${n} poses repassadas`);
    assert.ok(n >= 15, `cenário: ${n} pacotes no ar`);
    assert.ok(rola.length >= n - 1, `o pulo forte legítimo foi recusado: ${rola.length} de ${n}`);
  });

  it('carro solto: depois de uma decolagem FORTE, parado no ar a 2,8 m ele cai do teto — não paira a janela inteira', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b] = clients;
    const buggy = veic(plan, 0), T = await trilha(buggy);
    assert.ok(T, 'cenário: nenhuma trilha livre');
    const terrain = await require('../scripts/bots.js').createBotTerrain(SEED);
    await aoLado(a, buggy);
    assert.equal((await ack(a.s, 'enterCar', { idx: 0 })).ok, true);
    await dirigeESai(a, T);
    const rola = collect(b.s, 'carRola');
    /* o 1º pacote no ar anda 2,5 m (subida no teto, 15 m/s) e depois o carro
       "para no ar" a 2,8 m do chão andando 0,5 m por pacote, 10 s. O teto da
       decolagem passa abaixo dele em ~3 s; reiniciar a parábola num "quique"
       entre pacotes o deixava pairar a janela inteira (laudo f672d81: 86 de
       101). O caso de "pairar baixo" sem decolagem (no ar ele CAI) não
       exercitava isso: o 1º pacote andava 0,3 m e a subida nem acontecia */
    let n = 0;
    for (let k = 1; k <= 100; k++) {
      const d = Math.min(20 + (k === 1 ? 2.5 : 2.5 + 0.5 * (k - 1)), 63), p = T.at(d);
      a.s.emit('carSolto', { idx: 0, pos: [p[0], terrain.heightAt(p[0], p[2]) + 2.8, p[2]], rotY: 0 }); n++;
      await sleep(100);
    }
    await sleep(150);
    t.diagnostic(`parado no ar a 2,8 m depois da decolagem: ${rola.length} de ${n} repassadas`);
    assert.ok(rola.length <= 40, `o carro solto pairou a 2,8 m por ${rola.length} de ${n} pacotes (10 s)`);
  });

  /* a geometria da semente, como o cliente a pisa */
  let _mundo = null;
  async function mundoDaSemente() {
    if (_mundo) return _mundo;
    const terrain = await require('../scripts/bots.js').createBotTerrain(SEED);
    const Par = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'paredes.js')).href);
    const mundo = Par.construirMundoSolido({ worldSeed: SEED, heightAt: terrain.heightAt, slopeAt: terrain.slopeAt,
      WATER_LEVEL: terrain.WATER_LEVEL, CITY: terrain.CITY });
    const paredes = Par.paredesDoJogo(mundo);
    const plats = mundo.cidade.nexus.ops.filter(op => op.plataforma).map(op => op.plataforma);
    // o chão mais alto debaixo de y: relevo, topo de parede (menos o acabamento sem corpo), plataforma
    const chao = (x, z, y) => {
      let g = terrain.heightAt(x, z);
      for (const w of paredes) {
        if (w.noCollide && w.acabamento) continue;
        if (x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && w.y1 <= y + 0.05 && w.y1 > g) g = w.y1;
      }
      for (const p of plats) {
        if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
        const top = p.ramp ? p.y0 + (p.y1 - p.y0) * Math.max(0, Math.min(1, (z - p.z0) / (p.z1 - p.z0))) : p.y;
        if (top <= y + 0.05 && top > g) g = top;
      }
      return g;
    };
    const corpo = Par.criarConsultaParedes(paredes.filter(w => !w.noCollide || !w.acabamento));
    _mundo = { terrain, mundo, paredes, chao, corpo };
    return _mundo;
  }
  /* toma o buggy, "dirige" até `pontos[0]` (o anti-teleporte re-ancora depois
     de 10 recusas), percorre os pontos a 100 ms e sai com `largar` no state */
  async function levaESai(a, buggy, pontos, solto0) {
    await aoLado(a, buggy);
    assert.equal((await ack(a.s, 'enterCar', { idx: 0 })).ok, true);
    for (let i = 0; i < 12; i++) { a.s.emit('state', { pos: pontos[0], rotY: 0, car: 0 }); await sleep(60); }
    for (const p of pontos) { a.s.emit('state', { pos: p, rotY: 0, car: 0 }); await sleep(100); }
    const fim = pontos.at(-1);
    a.s.emit('state', { pos: [fim[0] + 2.5, fim[1], fim[2]], rotY: 0, largar: 0, solto: { idx: 0, pos: solto0, rotY: 0 } });
    a.s.emit('leaveCar', { idx: 0 });
    await sleep(100);
  }

  it('carro solto: a pose do tique da SAÍDA vale (a saída vem dentro do mesmo state)', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b] = clients;
    const buggy = veic(plan, 0), T = await trilha(buggy);
    assert.ok(T, 'cenário: nenhuma trilha livre');
    const ups = collect(b.s, 'playerUpdate');
    const pontos = []; for (let k = 0; k <= 10; k++) pontos.push(T.at(2 * k));
    await levaESai(a, buggy, pontos, T.at(22));
    await sleep(150);
    const soltos = ups.filter(u => u.id === a.init.id && u.solto);
    assert.ok(soltos.length >= 1 && Math.hypot(soltos[0].solto.pos[0] - T.at(22)[0], soltos[0].solto.pos[2] - T.at(22)[2]) < 0.01,
      `o solto do tique da saída foi recusado (${soltos.length} repassados)`);
  });

  it('carro solto: a LAJE segura o casco — caindo de um andar para o de baixo através dela, recusa', async t => {
    const M = await mundoDaSemente();
    /* uma laje de andar (corpo do carro, não acabamento) com 2,5 m livres até
       o piso de baixo e céu livre por cima, onde dá para "rodar" 2 m */
    let alvo = null;
    for (const w of M.paredes) {
      if (!w.noCollide || w.acabamento || !w.city || w.y1 - w.y0 > 0.6 || (w.x1 - w.x0) < 6 || (w.z1 - w.z0) < 6) continue;
      const x = (w.x0 + w.x1) / 2, z = (w.z0 + w.z1) / 2;
      if (M.chao(x, z, w.y0 - 0.1) > w.y0 - 2.5) continue;
      const livre = [-1.5, 0, 1.5].every(dx => !M.corpo.segmentoBloqueado({ x: x + dx - 1, y: w.y1 + 1.1, z }, { x: x + dx + 1, y: w.y1 + 1.1, z })
        && !M.corpo.segmentoBloqueado({ x: x + dx, y: w.y1 + 0.3, z }, { x: x + dx, y: w.y1 + 4, z }));
      if (livre) { alvo = { x, z, y: w.y1 }; break; }
    }
    assert.ok(alvo, 'cenário: nenhuma laje com vão debaixo e céu livre');
    const { clients, plan } = await playing(t, 3);
    const [a, b] = clients;
    const rola = collect(b.s, 'carRola');
    const pontos = []; for (let k = 0; k <= 10; k++) pontos.push([alvo.x - 1 + 0.2 * k, alvo.y + 0.5, alvo.z]);
    await levaESai(a, veic(plan, 0), pontos, [alvo.x + 1.2, alvo.y + 0.5, alvo.z]);
    const ups = collect(b.s, 'playerUpdate');
    a.s.emit('carSolto', { idx: 0, pos: [alvo.x + 1.3, alvo.y - 1.4, alvo.z], rotY: 0 });   // atravessa a laje
    await sleep(250);
    const caiu = rola.concat(ups.filter(u => u.solto).map(u => u.solto)).filter(r => r.pos[1] < alvo.y - 0.5).length;
    assert.equal(caiu, 0, 'o carro solto atravessou a laje para o andar de baixo');
  });

  it('carro solto: o CASCO bate na parede — com o centro na beira da porta da Torre, recusa; centrado, passa', async t => {
    const M = await mundoDaSemente();
    const casca = M.mundo.cidade.casca, { cz } = M.mundo.cidade;
    const sul = casca.filter(c => c.z > cz + 1 && c.d < 1 && c.w > 5).sort((p, q) => p.x - q.x);
    assert.equal(sul.length, 2, 'cenário: a fachada sul da Torre não tem dois panos');
    const zPorta = sul[0].z, xa = sul[0].x + sul[0].w / 2, xb = sul[1].x - sul[1].w / 2;
    const caminho = x => {
      const out = [];
      let y = M.chao(x, zPorta + 34, 999);
      for (let d = 34; d >= -6; d -= 2) { const z = zPorta + d; y = M.chao(x, z, y + 1) + 0.5; out.push([x, y, z]); y -= 0.5; }
      return out;
    };
    // o vão por onde a reta do CENTRO passa inteira (pilar e mureta estreitam o da casca)
    const livre = x => { const P = caminho(x); return P.every((q, i) => i === 0
      || !M.corpo.segmentoBloqueado({ x: P[i - 1][0], y: P[i - 1][1] + 0.6, z: P[i - 1][2] }, { x: q[0], y: q[1] + 0.6, z: q[2] })); };
    let g0 = null, g1 = null;
    for (let x = xa; x <= xb; x += 0.01) if (livre(x)) { if (g0 === null) g0 = x; g1 = x; }
    assert.ok(g0 !== null && g1 - g0 > 2.5, `cenário: vão livre da porta ${g0}..${g1}`);
    const casos = [['beira', g0 + 0.05], ['centro', (g0 + g1) / 2]];
    const r = {};
    for (const [nome, x] of casos) {
      const P = caminho(x);
      assert.ok(livre(x), `cenário (${nome}): a reta do centro bate`);
      const { clients, plan } = await playing(t, 3);
      const [a, b] = clients;
      const rola = collect(b.s, 'carRola');
      await levaESai(a, veic(plan, 0), P.slice(0, 11), P[11]);
      for (const p of P.slice(12)) { a.s.emit('carSolto', { idx: 0, pos: p, rotY: -Math.PI / 2 }); await sleep(100); }
      await sleep(200);
      r[nome] = rola.filter(q => q.pos[2] < zPorta - 0.5).length;
    }
    t.diagnostic(`poses repassadas dentro da Torre — beira: ${r.beira}, centro: ${r.centro}`);
    assert.equal(r.beira, 0, 'com metade do carro dentro da parede, o carro solto entrou pela porta');
    assert.ok(r.centro >= 2, `centrado na porta, o carro solto não entrou (${r.centro})`);
  });

  it('carro solto: pilar mais ESTREITO que o carro, com a reta do centro passando ao lado, segura o casco', async t => {
    const M = await mundoDaSemente();
    /* os pilares do saguão da Torre (0,5 m): só os cantos deixavam o pilar
       passar ENTRE as linhas do casco (laudo f672d81). A reta do centro passa
       5 cm ao lado dele; um carro de 1,5 m de largura o engole inteiro */
    let caso = null;
    for (const op of M.mundo.cidade.nexus.ops) {
      const w = op.tipo === 'pilar' && op.parede;
      if (!w) continue;
      const x = w.x1 + 0.05, zc = (w.z0 + w.z1) / 2;
      const y0 = M.chao(x, zc, w.y0 + 1);
      if (y0 < w.y0 - 0.5) continue;
      const P = []; for (let d = 7; d >= -1; d -= 1) P.push([x, M.chao(x, zc + d, y0 + 1) + 0.5, zc + d]);
      const livre = (lat) => P.every((q, i) => i === 0 || !M.corpo.segmentoBloqueado(
        { x: P[i - 1][0] + lat, y: P[i - 1][1] + 0.6, z: P[i - 1][2] }, { x: q[0] + lat, y: q[1] + 0.6, z: q[2] }));
      // o centro passa livre; a meia-largura para o lado do pilar bate nele — e nada mais no caminho
      if (livre(0) && !livre(-0.3) && livre(0.3)) { caso = { P, zc, w }; break; }
    }
    assert.ok(caso, 'cenário: nenhum pilar do saguão com a reta do centro livre ao lado');
    const { clients, plan } = await playing(t, 3);
    const [a, b] = clients;
    const rola = collect(b.s, 'carRola');
    await levaESai(a, veic(plan, 0), caso.P.slice(0, 3), caso.P[3]);
    for (const p of caso.P.slice(4)) { a.s.emit('carSolto', { idx: 0, pos: p, rotY: Math.PI / 2 }); await sleep(100); }
    await sleep(200);
    const passou = rola.filter(q => q.pos[2] < caso.zc - 0.5).length;
    t.diagnostic(`pilar ${(caso.w.x1 - caso.w.x0).toFixed(2)} m: ${passou} poses do outro lado`);
    assert.equal(passou, 0, 'o carro solto atravessou o pilar (passou entre as linhas do casco)');
  });

  it('carro solto: entrar e sair sem dirigir não abre a janela', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b] = clients;
    const buggy = veic(plan, 0), [x0, y0, z0] = buggy.pos;
    await aoLado(a, buggy);
    assert.equal((await ack(a.s, 'enterCar', { idx: 0 })).ok, true);
    a.s.emit('leaveCar', { idx: 0 });
    await sleep(120);
    const rola = collect(b.s, 'carRola');
    for (let k = 1; k <= 6; k++) { a.s.emit('carSolto', { idx: 0, pos: [x0 + 1.5 * k, y0, z0], rotY: 0 }); await sleep(100); }
    await sleep(150);
    assert.equal(rola.length, 0, `o carro parado andou sem motorista (${rola.length} poses repassadas)`);
  });

  it('o veículo anda com quem o dirige: a pose é a do motorista arbitrado, e a de mais ninguém', async t => {
    const { clients, plan } = await playing(t, 3);
    const [a, b, c] = clients;
    const cam = veic(plan, 4); // caminhão da 1ª base
    assert.ok(cam && cam.tipo === 'caminhao', 'semente sem caminhão');
    const destino = [cam.pos[0] + 60, cam.pos[1], cam.pos[2]];
    await aoLado(b, cam);
    assert.equal((await ack(b.s, 'enterCar', { idx: 4 })).ok, true);
    // B leva o caminhão 60 m (a 20 m/s, dentro do anti-teleporte)
    for (let k = 0; k <= 30; k++) {
      b.s.emit('state', { pos: [cam.pos[0] + 2 * k, cam.pos[1], cam.pos[2]], rotY: 0.5, car: 4 });
      await sleep(100);
    }
    // DEPOIS, C (que NÃO é o motorista) diz estar no caminhão, 200 m adiante
    c.s.emit('state', { pos: [destino[0] + 200, destino[1], destino[2]], rotY: 0, car: 4, heldWeapon: 'ESCOPETA' });
    await sleep(150);
    const hp = collect(a.s, 'vehicleHp');
    // A, com escopeta (120 m), a 100 m do destino e a 160 m da vaga
    a.s.emit('state', { pos: [destino[0] + 100, destino[1], destino[2]], rotY: 0, heldWeapon: 'ESCOPETA' });
    await sleep(150);
    a.s.emit('vehicleHit', { v: 4, dmg: 88, weapon: 'ESCOPETA' });
    await sleep(250);
    assert.equal(hp.at(-1)?.vida, 1760 - 88, 'o acerto no caminhão onde o motorista o deixou foi recusado');
    // e a alegação de C (sem posse) não moveu o caminhão: de lá, fora do alcance
    c.s.emit('vehicleHit', { v: 4, dmg: 88, weapon: 'ESCOPETA' });
    await sleep(250);
    assert.equal(hp.length, 1, 'quem não dirige moveu o caminhão no servidor');
  });

  it('quem entra no meio recebe a vida e o estado de todos os veículos (init.veiculos)', async t => {
    const { srv, clients, plan } = await playing(t, 2);
    const [a] = clients;
    const buggy = veic(plan, 0);
    a.s.emit('state', { pos: perto(buggy, 20), rotY: 0 });
    await sleep(150);
    await rajada(a.s, 3, { v: 0, dmg: 26, weapon: 'FUZIL' });
    await sleep(200);
    const late = await connect(srv.port);
    t.after(() => late.s.close());
    const b0 = late.init.veiculos.find(v => v.v === 0);
    assert.ok(b0, 'init sem veículos');
    assert.equal(b0.vida, 780 - 78);
    assert.equal(b0.estado, 'inteiro');
    assert.equal(late.init.veiculos.length, plan.veiculos.length);
  });
});
