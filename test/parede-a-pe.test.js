/* ================================================================
   PAREDE NO SERVIDOR (laudo online-13), pelo socket, sem navegador.

   (a) Quem passa a pé por dentro de uma parede é CONTADO no log ([PAREDE]),
       sem recusa nem punição: a posição segue para os outros e ninguém sai.
       Quem anda rente à mesma parede não é contado.
   (b) O espólio, como o baú (test/bau-ve.test.js), só sai para quem o vê:
       pela parede, recusado; do lado de onde se vê, entregue.

   A parede é uma da semente, achada pelo trecho do próprio server.js
   (test/helpers/solo-do-servidor.js): muro da cidade, maciço, com chão plano
   e livre dos dois lados.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { io } = require('socket.io-client');
const { soloDoServidor } = require('./helpers/solo-do-servidor.js');

const SEMENTE = 424242, PASSO_S = 0.05, VEL = 6;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ouvir = (c, ev, ms = 20000) => new Promise((ok, nao) => {
  const t = setTimeout(() => nao(new Error(`${ev} não chegou em ${ms} ms`)), ms);
  c.s.once(ev, d => { clearTimeout(t); ok(d); });
});
const pede = (c, ev, d) => new Promise((ok, nao) => c.s.timeout(4000).emit(ev, d, (e, r) => (e ? nao(e) : ok(r))));

async function servidor(t) {
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: '0', HOST_CODE: 'QA123', COUNTDOWN_S: '1', FLY_TIME: '2', NEXT_IN_S: '60', WORLD_SEED: String(SEMENTE),
      RANK_FILE: path.join(os.tmpdir(), `fps-parede-${process.pid}-${Date.now()}.json`) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => proc.kill());
  const srv = { log: '', err: '' };
  proc.stderr.on('data', d => { srv.err += d; });
  return new Promise((ok, nao) => {
    const to = setTimeout(() => nao(new Error('servidor não subiu: ' + srv.err)), 15000);
    proc.stdout.on('data', d => { srv.log += d; const m = /http:\/\/localhost:(\d+)/.exec(srv.log); if (m && !srv.porta) { srv.porta = +m[1]; clearTimeout(to); ok(srv); } });
  });
}
async function entra(t, porta) {
  const s = io(`http://localhost:${porta}`, { transports: ['websocket'] }); t.after(() => s.close());
  return { s, init: await new Promise(r => s.once('init', r)) };
}
async function partida(t) {
  const srv = await servidor(t), a = await entra(t, srv.porta), b = await entra(t, srv.porta);
  [a, b].forEach((q, i) => q.s.emit('hello', { nick: 'AB'[i] }));
  const comeca = Promise.all([a, b].map(q => ouvir(q, 'matchStart')));
  await pede(a, 'claimHost', { code: 'QA123' }); a.s.emit('requestStart'); await comeca;
  /* o servidor monta o sólido da semente sem pressa (adiantarMundo): espera ele no log */
  for (let i = 0; i < 100 && !/\[SOLO\]/.test(srv.log); i++) await sleep(100);
  return { srv, a, b };
}
/* anda de `de` a `para` a 6 m/s, 20 pacotes por segundo; devolve as posições mandadas */
async function andar(c, de, para) {
  const L = Math.hypot(para[0] - de[0], para[2] - de[2]), n = Math.max(1, Math.ceil(L / (VEL * PASSO_S))), foi = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, pos = [de[0] + (para[0] - de[0]) * k, de[1] + (para[1] - de[1]) * k, de[2] + (para[2] - de[2]) * k];
    c.s.emit('state', { pos, rotY: 0 }); foi.push(pos); await sleep(PASSO_S * 1000);
  }
  return foi;
}

/* o muro: maciço, 3 m de altura, chão plano e nada mais a 3 m dos dois lados, na linha que o cruza */
let muro;
before(async () => {
  const S = await soloDoServidor(SEMENTE), E = S.match.solo.deFe, h = S.match.solo.heightAt;
  const livre = (a, b) => [0.9, 1.4].every(y => !E.soCorpo.segmentoBloqueado({ x: a[0], y: a[1] + y, z: a[2] }, { x: b[0], y: b[1] + y, z: b[2] }));
  for (const w of E.piso) {
    if (w.noCollide || w.noBullet) continue;
    const ex = w.x1 - w.x0, ez = w.z1 - w.z0, fino = Math.min(ex, ez), longo = Math.max(ex, ez);
    if (fino < 0.2 || fino > 1 || longo < 6) continue;
    const cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2, emX = ex < ez;     // atravessa no eixo fino
    const ponto = d => (emX ? [cx + d, 0, cz] : [cx, 0, cz + d]);
    const lados = [-3, -fino / 2 - 0.5, fino / 2 + 0.5, 3].map(d => { const p = ponto(d); p[1] = S.superficieSob(p[0], p[2], h(p[0], p[2]) + 0.3); return p; });
    if (Math.max(...lados.map(p => p[1])) - Math.min(...lados.map(p => p[1])) > 0.15) continue;
    if (lados.some(p => Math.abs(p[1] - h(p[0], p[2])) > 0.05)) continue;           // chão de relevo, céu aberto
    if (w.y0 > lados[0][1] + 0.2 || w.y1 < lados[0][1] + 3) continue;
    if (!livre(lados[0], lados[1]) || !livre(lados[2], lados[3]) || livre(lados[1], lados[2])) continue;
    /* o rente: 0,6 m da face, ao longo dela */
    const fora = fino / 2 + 0.6, rente = [-2.5, 2.5].map(s => { const p = emX ? [cx - fora, 0, cz + s] : [cx + s, 0, cz - fora]; p[1] = S.superficieSob(p[0], p[2], h(p[0], p[2]) + 0.3); return p; });
    if (!livre(rente[0], rente[1]) || Math.abs(rente[0][1] - rente[1][1]) > 0.15) continue;
    muro = { w, lados, rente, S };
    break;
  }
  assert.ok(muro, 'cenário: nenhum muro da semente com os dois lados livres');
});

describe('parede no servidor', () => {
  it('(a) a pé por dentro da parede é contado no log, sem punição; rente a ela, não', async t => {
    const { srv, a, b } = await partida(t), { lados, rente } = muro;
    let ultimo = null; b.s.on('playerUpdate', d => { if (d.id === a.s.id) ultimo = d.pos; });
    await andar(a, rente[0], rente[1]); await sleep(300);
    const rentes = (srv.log.match(/\[PAREDE\]/g) || []).length;
    await andar(a, rente[1], lados[0]); await sleep(300);
    const foi = await andar(a, lados[0], lados[3]); await sleep(400);
    const linhas = srv.log.split('\n').filter(l => /\[PAREDE\]/.test(l));
    t.diagnostic(`muro ${JSON.stringify([muro.w.x0, muro.w.x1, muro.w.z0, muro.w.z1].map(v => +v.toFixed(2)))}; log: ${linhas.join(' | ') || 'nada'}`);
    assert.equal(rentes, 0, 'rente à parede foi contado');
    assert.equal(linhas.length, 1, 'quem passou por dentro da parede não foi contado (uma linha)');
    assert.match(linhas[0], /^\[PAREDE\] A .*1×/);
    assert.ok(a.s.connected, 'saiu da partida');
    assert.deepEqual(ultimo && ultimo.map(v => +v.toFixed(2)), foi[foi.length - 1].map(v => +v.toFixed(2)), 'a posição do outro lado não chegou ao outro jogador');
    assert.doesNotMatch(srv.log, /\[CHEAT\]/);
  });

  it('(b) o espólio pela parede é recusado; de onde se vê, entregue', async t => {
    const { a, b } = await partida(t), { lados } = muro;
    await sleep(500);
    await andar(a, lados[0], lados[0]); await andar(b, lados[3], lados[3]); await sleep(300);
    const caiu = ouvir(b, 'dropSpawn'); a.s.emit('deathDrop', { items: [{ type: 'med' }] }); a.s.emit('died', { cause: { type: 'environment' } });
    const { id } = await caiu;
    await sleep(1700);                                       // o rastro de antes (1,5 s) já não vale
    const pela = await pede(b, 'takeDrop', { id });
    await andar(b, lados[3], lados[2]); await andar(b, lados[2], lados[3]); await sleep(300);
    const ainda = await pede(b, 'takeDrop', { id });          // passou rente ao muro, do mesmo lado
    await andar(b, lados[3], lados[1]); await sleep(300);    // por dentro do muro: só contado, e do outro lado ele vê o espólio
    const visto = await pede(b, 'takeDrop', { id });
    t.diagnostic(`pela parede ${JSON.stringify(pela)}; do mesmo lado ${JSON.stringify(ainda)}; do lado do espólio ${visto.ok}`);
    assert.equal(pela.ok, false, 'pela parede entregou');
    assert.equal(ainda.ok, false, 'do lado errado entregou');
    assert.equal(visto.ok, true, 'de onde se vê não entregou');
  });
});
