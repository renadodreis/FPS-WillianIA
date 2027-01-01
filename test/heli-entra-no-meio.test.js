/* ================================================================
   QUEM ENTRA NO MEIO DA PARTIDA VÊ O HELICÓPTERO ONDE ELE ESTÁ.

   O `init` de quem chega com a partida rodando traz a pose de cada veículo
   (server.js `resumoDoVeiculo`). Os carros passaram a usá-la
   (js/veiculos.js `assentar`); o helicóptero não: medido com dois
   navegadores, pilotado até longe e largado, ele aparecia para quem
   recarregou no heliponto, a 114,02 m e 39,78 m acima da pose do servidor.
   E largado NO AR, o servidor o desce a 6 m/s (HELI_SOLTO) desde a hora do
   `init` — que chega antes de o mundo montar —, pelo relógio da parede.

   Partida de verdade: o servidor, um piloto por socket (com `hello`) e o
   navegador, que recarrega e entra espectador com o `init`.
   ÂNCORAS independentes do cliente: a última pose que o piloto mandou, o
   chão pelo mundo da semente em Node (test/helpers/piso-node.js) e, no ar, o
   `init` de uma conexão nova no mesmo instante (o servidor é o que os outros
   veem; a conta y − 6·t só confere que ele desce).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { CHROME, bootGame } = require('./helpers/harness');
const { mundoComPisos } = require('./helpers/piso-node.js');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const RY = 1.1;   // o rumo em que o piloto deixa o helicóptero (o de fábrica é 0)

describe('helicóptero para quem entra no meio da partida', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, W, a;
  const sockets = [];
  const entra = () => new Promise(ok => { const s = io(`http://localhost:${h.port}`, { transports: ['websocket'] }); sockets.push(s); s.once('init', d => ok({ s, init: d })); });
  /* o que o SERVIDOR tem agora: o `init` de uma conexão nova, e a hora em que chegou */
  const doServidor = async () => { const { s, init } = await entra(), t = Date.now(); s.close(); return { ...init.veiculos.find(v => v.v === 'heli'), t }; };
  const manda = async (d, ms = 60) => { a.emit('state', { rotY: 0, ...d }); await sleep(ms); };
  /* o piloto: chega a pé, embarca, vai a (x, y, z) a `vel` m/s, para e sai ali. Devolve a última pose e a hora dela */
  async function pilotar(x, y, z, vel = 16) {
    const heli = await doServidor(), [hx, hy, hz] = heli.pos;
    for (let i = 0; i < 6; i++) await manda({ pos: [hx + 2, hy - 0.05, hz + 2] });
    let p = [hx, hy + 0.5, hz];
    for (let i = 0; i < 4; i++) await manda({ pos: p, heli: true, rotY: RY });
    const n = Math.ceil(Math.hypot(x - p[0], y - p[1], z - p[2]) / (vel * 0.06)), de = p;
    for (let i = 1; i <= n; i++) { p = [de[0] + (x - de[0]) * i / n, de[1] + (y - de[1]) * i / n, de[2] + (z - de[2]) * i / n]; await manda({ pos: p, heli: true, rotY: RY }); }
    for (let i = 0; i < 6; i++) await manda({ pos: p, heli: true, rotY: RY });   // paira: largado rápido no ar ele bate e explode
    const t0 = Date.now() - 60;
    a.emit('state', { pos: [p[0], p[1] - 0.1, p[2]], rotY: 0 });   // saiu: o pacote seguinte já não diz `heli`
    return { p, t0 };
  }
  async function recarregar() {
    await h.page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
    await h.page.waitForFunction('window.__BR_debug && window.__BR_debug.S.lateJoin && window.__game && window.__game.Heli && window.__game.Veiculos', { timeout: 90000, polling: 100 });
  }
  /* logo depois de um quadro do jogo: fora dele a pose é a do quadro anterior, e a página recém-aberta fica até meio segundo sem desenhar */
  const naTela = () => h.page.evaluate(() => new Promise(ok => requestAnimationFrame(() => { const g = window.__game.Heli.group; ok({ x: g.position.x, y: g.position.y, z: g.position.z, ry: g.rotation.y, t: Date.now() }); })));

  before(async () => {
    W = await mundoComPisos(424242);
    h = await bootGame({ port: 29452, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300', FLY_TIME: '2' } });
    ({ s: a } = await entra());
    a.emit('hello', { nick: 'Piloto' });
    await new Promise((ok, nao) => a.timeout(4000).emit('claimHost', { code: 'QUEDALIVRE' }, (e, d) => (e || !d || !d.ok ? nao(new Error('claimHost')) : ok())));
    a.emit('setFlags', { cidade: false, gas: 'off' });
    await sleep(200);
    const comeca = new Promise(ok => a.once('matchStart', ok));
    a.emit('requestStart');
    await comeca;
  });
  after(async () => { for (const s of sockets) s.close(); if (h) await h.close(); });

  it('pousado longe, no rumo do piloto: o recém-chegado o vê onde o servidor o tem', async () => {
    const X = -220, Z = 200, chao = W.piso(X, Z, 999);
    const { p } = await pilotar(X, 45, Z);
    await sleep((p[1] - chao) / 6 * 1000 + 2500);   // o servidor o desce até o chão
    const sv = await doServidor();
    assert.ok(Math.abs(sv.pos[1] - (chao + 0.05)) < 0.05 && Math.hypot(sv.pos[0] - X, sv.pos[2] - Z) < 0.01, `cenário: o servidor não o pousou em (${X}, ${(chao + 0.05).toFixed(2)}, ${Z}): ${JSON.stringify(sv.pos)}`);
    await recarregar();
    for (const s of [0, 3]) {
      await sleep(s * 1000);
      const q = await naTela(), d = Math.hypot(q.x - X, q.z - Z);
      console.log(`      +${s} s: ${d.toFixed(2)} m do lugar em que o piloto o deixou, ${(q.y - chao - 0.05).toFixed(2)} m de altura a mais, rumo ${q.ry.toFixed(3)} (${RY})`);
      assert.ok(d < 0.05, `o recém-chegado o vê a ${d.toFixed(2)} m de onde o piloto o largou (em ${q.x.toFixed(1)}, ${q.z.toFixed(1)})`);
      assert.ok(Math.abs(q.y - (chao + 0.05)) < 0.05, `altura ${q.y.toFixed(2)}, o chão pede ${(chao + 0.05).toFixed(2)}`);
      assert.ok(Math.abs(q.ry - RY) < 1e-3, `rumo ${q.ry.toFixed(3)}, o piloto o deixou em ${RY}`);
    }
  });

  it('largado no ar: o recém-chegado o vê descer junto com o servidor, a 6 m/s desde que o piloto saiu', async () => {
    const X = -220, Z = 200, chao = W.piso(X, Z, 999), Y = 125;
    const { p, t0 } = await pilotar(X, Y, Z);
    await recarregar();
    const conta = t => Math.max(chao + 0.05, p[1] - 6 * (t - t0) / 1000);
    for (let i = 0; i < 4; i++) {
      /* a régua é o servidor (o que os outros veem); a conta só confere o cenário. As duas leituras têm cada uma a sua hora: a página
         recém-aberta responde até meio segundo depois do servidor, e com uma hora só isso se lia como 3 m de atraso dele */
      const [q, sv] = await Promise.all([naTela(), doServidor()]), y = sv.pos[1], naHora = Math.max(chao + 0.05, y - 6 * (q.t - sv.t) / 1000);
      if (!i) assert.ok(y - chao > 10, `cenário: a recarga levou ${((q.t - t0) / 1000).toFixed(1)} s e ele já está a ${(y - chao).toFixed(1)} m do chão`);
      console.log(`      ${((q.t - t0) / 1000).toFixed(2)} s depois de largado: ${q.y.toFixed(2)} na tela, ${naHora.toFixed(2)} no servidor nessa hora (lido ${q.t - sv.t} ms antes: ${y.toFixed(2)}, ${conta(sv.t).toFixed(2)} pela conta)`);
      assert.ok(Math.abs(y - conta(sv.t)) < 1.5, `cenário: o servidor (${y.toFixed(2)}) não desce a 6 m/s desde a saída do piloto (${conta(sv.t).toFixed(2)})`);
      assert.ok(Math.hypot(q.x - X, q.z - Z) < 0.05, `o recém-chegado o vê a ${Math.hypot(q.x - X, q.z - Z).toFixed(2)} m de onde o piloto o largou`);
      assert.ok(Math.abs(q.y - naHora) < 1.5, `na tela a ${q.y.toFixed(2)}, o servidor o tem a ${naHora.toFixed(2)} (${(q.y - naHora).toFixed(2)} m)`);
      await sleep(1200);
    }
  });
});
