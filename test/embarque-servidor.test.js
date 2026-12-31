/* ================================================================
   EMBARCAR NO SERVIDOR: a mesma regra do cliente (js/saida-veiculo.js) —
   o pé a até 2,2 m do piso do veículo (com meio metro de folga pela pose
   atrasada) e a visada do peito à lataria, de onde o jogador esteve A PÉ no
   último segundo e meio. O cliente honesto nunca pede o que a tela recusa;
   o desonesto (pedido forjado do 10º andar, ou de dentro de um prédio) é
   recusado aqui.

   Os lugares saem do mundo da semente em Node (test/helpers/piso-node.js),
   a mesma semente do servidor. Porta livre (PORT=0).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { io } = require('socket.io-client');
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
      RANK_FILE: path.join(os.tmpdir(), `fps-embarque-${process.pid}-${Date.now()}.json`) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => proc.kill());
  let log = ''; proc.stderr.on('data', d => { log += d; });
  return new Promise((ok, nao) => {
    const to = setTimeout(() => nao(new Error('servidor não subiu: ' + log)), 15000);
    proc.stdout.on('data', d => { const m = /http:\/\/localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(to); ok(+m[1]); } });
  });
}
async function partida(t) {
  const porta = await servidor(t), todos = [];
  for (let i = 0; i < 3; i++) {
    const s = io(`http://localhost:${porta}`, { transports: ['websocket'] }); t.after(() => s.close());
    todos.push({ s, init: await new Promise(r => s.once('init', r)) });
  }
  todos.forEach((q, i) => q.s.emit('hello', { nick: 'ABC'[i] }));
  const comeca = Promise.all(todos.map(q => ouvir(q, 'matchStart')));
  await pede(todos[0], 'claimHost', { code: 'QA123' }); todos[0].s.emit('requestStart');
  const ms = await comeca;
  return { clientes: todos, plan: ms[0].plan };
}
/* `n` pacotes de estado a 60 ms (o servidor guarda o rastro de 1,6 s) */
async function manda(c, n, d) { for (let i = 0; i < n; i++) { c.s.emit('state', { rotY: 0, ...d }); await sleep(60); } }
/* anda em passos de até 2 m (abaixo do anti-teleporte) de `de` até `para` */
async function anda(c, de, para, extra = {}) {
  const L = Math.hypot(para[0] - de[0], para[1] - de[1], para[2] - de[2]), n = Math.max(1, Math.ceil(L / 2));
  for (let i = 1; i <= n; i++) await manda(c, 1, { pos: de.map((v, k) => v + (para[k] - v) * i / n), ...extra });
}

describe('embarcar no servidor: desnível e visada', () => {
  let W, SV, VV;
  before(async () => {
    W = await mundoComPisos(424242);
    [SV, VV] = await Promise.all(['saida-veiculo.js', 'veiculo-vida.js'].map(importar));
  });

  it('helicóptero: do terraço, ao lado, embarca; do 10º andar, com a laje no meio, não', async t => {
    const { clientes: [a, b, c], plan } = await partida(t);
    const heli = plan.veiculos.find(v => v.v === 'heli');
    const [hx, hy, hz] = heli.pos, terraco = hy - 0.05;
    const andar10 = W.piso(hx + 2, hz + 2, terraco - 1);
    assert.ok(terraco - andar10 > 2.7, `o 10º andar fica só ${(terraco - andar10).toFixed(2)} m abaixo`);
    const ups = []; c.s.on('playerUpdate', u => ups.push(u));
    /* A: a pé no 10º andar, depois declara pilotar */
    await manda(a, 8, { pos: [hx + 2, andar10, hz + 2] });
    await manda(a, 6, { pos: [hx, hy + 0.5, hz], heli: true });   // o piloto fica 0,4 m acima do chão (`heliNoAr`)
    /* B: a pé no terraço, ao lado, depois declara pilotar */
    await manda(b, 8, { pos: [hx + 2, terraco, hz + 2] });
    await manda(b, 6, { pos: [hx, hy + 0.5, hz], heli: true });
    await sleep(200);
    const de = id => ups.filter(u => u.id === id);
    assert.ok(de(a.init.id).length > 0 && de(b.init.id).length > 0, 'cenário inválido: sem playerUpdate');
    assert.ok(de(a.init.id).every(u => !u.heli), 'quem estava no 10º andar virou piloto através da laje');
    assert.ok(de(b.init.id).some(u => u.heli), 'quem estava ao lado no terraço não virou piloto');
  });

  /* o rastro a pé vale 1,5 s. Com a rede parada mais que isso bem no embarque, o primeiro pacote já
     chega voando e nenhum lugar a pé valia: o piloto nunca virava piloto, e os outros o viam a pé no ar */
  it('helicóptero: 2 s sem rede na hora de embarcar não tiram o piloto; do 10º andar continua não', async t => {
    const { clientes: [a, b, c], plan } = await partida(t);
    const [hx, hy, hz] = plan.veiculos.find(v => v.v === 'heli').pos, terraco = hy - 0.05;
    const andar10 = W.piso(hx + 2, hz + 2, terraco - 1), ups = [];
    c.s.on('playerUpdate', u => ups.push(u));
    await Promise.all([manda(a, 8, { pos: [hx + 2, andar10, hz + 2] }), manda(b, 8, { pos: [hx + 2, terraco, hz + 2] })]);
    await sleep(2000);
    await manda(a, 6, { pos: [hx, hy + 0.5, hz], heli: true });
    await manda(b, 6, { pos: [hx, hy + 0.5, hz], heli: true });
    await sleep(200);
    const voando = id => ups.filter(u => u.id === id).slice(-6).map(u => u.heli);
    assert.deepEqual(voando(a.init.id), Array(6).fill(false), 'quem estava no 10º andar virou piloto através da laje');
    assert.ok(voando(b.init.id).some(Boolean), 'quem estava ao lado no terraço perdeu o helicóptero pela rede');
  });

  it('carro: de dentro do prédio, com a parede no meio, não embarca; do lado de fora, sim', async t => {
    const { clientes: [a, b], plan } = await partida(t);
    /* A leva um esportivo da rua até encostar no prédio oco (em que se entra) mais perto e o larga */
    const ocos = W.mundo.cidade.lotes.filter(l => l.oco).map(l => l.volume), T = VV.TIPOS.esportivo;
    const longe = (v, l) => Math.hypot(l.x - v.pos[0], l.z - v.pos[2]);
    const carro = plan.veiculos.filter(v => v.tipo === 'esportivo').sort((p, q) => Math.min(...ocos.map(l => longe(p, l))) - Math.min(...ocos.map(l => longe(q, l))))[0];
    const [cx0, cy0, cz0] = carro.pos;
    const lote = ocos.sort((p, q) => longe(carro, p) - longe(carro, q))[0];
    const face = cz0 < lote.z ? lote.z - lote.d / 2 : lote.z + lote.d / 2, lado = cz0 < lote.z ? -1 : 1;
    const x = Math.max(lote.x - lote.w / 2 + 2.5, Math.min(lote.x + lote.w / 2 - 2.5, cx0)), z = face + lado * (-T.casco.min[2] + 0.3);
    const y = W.piso(x, z, cy0 + 1) + T.acimaDoChao, pose = { x, y, z };
    await manda(a, 4, { pos: [cx0 + 2, cy0 - T.acimaDoChao, cz0] });
    assert.equal((await pede(a, 'enterCar', { idx: +carro.v })).ok, true, 'cenário inválido: A não embarcou ao lado');
    await anda(a, [cx0, cy0, cz0], [x, y, z], { car: +carro.v });
    await manda(a, 6, { pos: [x, y, z], car: +carro.v });
    a.s.emit('leaveCar', { idx: +carro.v });
    await manda(a, 3, { pos: [x + 6, y, z + lado * 3] });
    /* o ponto de dentro: ao alcance da distância, mesmo piso, visada cortada pela fachada (régua: o mundo em Node) */
    let dentro = null;
    for (let d = 1; d < 3 && !dentro; d += 0.25) for (let dx = -1.5; dx <= 1.5 && !dentro; dx += 0.5) {
      const px = x + dx, pz = face - lado * d, py = W.piso(px, pz, y);
      if (Math.abs(py - (y + T.casco.min[1])) < 1.5 && W.livre(px, py, pz) && !SV.alcancaVeiculo({ x: px, y: py, z: pz }, pose, 'esportivo', (p, q) => W.S.segBlocked(p, q))) dentro = [px, py, pz];
    }
    assert.ok(dentro, 'sem ponto dentro do prédio com a fachada no meio');
    await anda(b, [dentro[0] + 20, dentro[1], dentro[2]], dentro);
    await manda(b, 30, { pos: dentro });   // 1,8 s parado lá dentro: o rastro de fora (1,5 s de folga) já passou
    const nao = await pede(b, 'enterCar', { idx: +carro.v });
    assert.equal(nao.ok, false, `embarcou de dentro do prédio, de ${JSON.stringify(dentro)}`); assert.ok(!nao.ocupado, 'o carro está vazio, e a recusa diz que tem dono');
    const fora = [x + 0.6, W.piso(x + 0.6, z + lado * 1.6, y), z + lado * 1.6];
    await anda(b, dentro, [dentro[0], dentro[1], face + lado * 3]);
    await anda(b, [dentro[0], dentro[1], face + lado * 3], fora);
    await manda(b, 8, { pos: fora });
    assert.equal((await pede(b, 'enterCar', { idx: +carro.v })).ok, true, 'do lado de fora não embarcou');
  });
});
