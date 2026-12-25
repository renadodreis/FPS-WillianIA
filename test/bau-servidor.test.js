/* ================================================================
   BAÚS DA PARTIDA NO SERVIDOR. A lista sai da semente e vai no `init`; o baú abre a
   quem está ao lado dele; o do heliponto acompanha a queda da Torre; o do golem
   nasce fora do corpo; o espólio leva as oito armas. Sem navegador, porta livre.

   Onde cada baú fica (piso, visada, acesso) é de test/baus.test.js; a tela, de
   test/br-saque.test.js.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { io } = require('socket.io-client');
const { rollChest, mulberry32 } = require('../server.js');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const ouvir = (c, ev, ms = 20000) => new Promise((ok, nao) => {
  const t = setTimeout(() => nao(new Error(`${ev} não chegou em ${ms} ms`)), ms);
  c.s.once(ev, d => { clearTimeout(t); ok(d); });
});
const pede = (c, ev, d) => new Promise((ok, nao) => c.s.timeout(4000).emit(ev, d, (e, r) => (e ? nao(e) : ok(r))));

async function servidor(t, env = {}) {
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: '0', HOST_CODE: 'QA123', COUNTDOWN_S: '1', FLY_TIME: '2', NEXT_IN_S: '60', WORLD_SEED: '424242',
      RANK_FILE: path.join(os.tmpdir(), `fps-bau-${process.pid}-${Date.now()}.json`), ...env },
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
async function partida(t, env, trio) {
  const porta = await servidor(t, env), a = await entra(t, porta), b = await entra(t, porta), c = trio && await entra(t, porta), todos = [a, b, c].filter(Boolean);
  todos.forEach((q, i) => q.s.emit('hello', { nick: 'ABC'[i] }));
  const comeca = Promise.all(todos.map(q => ouvir(q, 'matchStart')));
  await pede(a, 'claimHost', { code: 'QA123' }); a.s.emit('requestStart'); await comeca;
  return { porta, a, b, c };
}
/* o jogador em (x, y, z), na pose que o servidor aceita; 350 ms: o intervalo entre dois baús */
const vai = async (c, x, y, z) => { c.s.emit('state', { pos: [x, y, z], rotY: 0 }); await sleep(350); };

describe('Baús da partida no servidor', () => {
  it('a lista é a mesma para todos, cada baú com a sua chave, e muda com o mapa', async t => {
    const { porta, a, b } = await partida(t, { NEXT_IN_S: '1' }), L = a.init.baus;
    assert.deepEqual(b.init.baus, L); assert.equal(new Set(L.map(x => x.key)).size, L.length); assert.ok(L.length >= 60, `só ${L.length} baús`);
    assert.ok(L.every(x => [x.x, x.y, x.z, x.ry].every(Number.isFinite)) && L.some(x => x.key === 'torre'));
    const proximo = ouvir(a, 'nextMatch'); a.s.emit('died', { cause: { type: 'environment' } }); await proximo;
    const c = await entra(t, porta);
    const mesmos = c.init.baus.filter(x => L.some(y => y.key === x.key && Math.hypot(x.x - y.x, x.z - y.z) < 1)).length;
    console.log(`      ${L.length} baús, ${JSON.stringify(L).length} bytes no init; no mapa seguinte, ${c.init.baus.length}, ${mesmos} no mesmo lugar`);
    assert.ok(mesmos < L.length / 4, `o mapa mudou e ${mesmos} baús ficaram`);   // a cidade não muda de lugar: até 10 coincidem (40 mapas)
  });

  it('abre a quem está perto, no andar dele; o resto não gasta o baú', async t => {
    const { a, b } = await partida(t), bau = a.init.baus.find(x => x.key.startsWith('c')), R = {};
    let avisos = 0; b.s.on('chestOpened', () => avisos++);
    await vai(a, bau.x + 14, bau.y, bau.z); R['a 14 m'] = await pede(a, 'openChest', { key: bau.key });
    await vai(a, bau.x + 11, bau.y + 6, bau.z); R['6 m acima'] = await pede(a, 'openChest', { key: bau.key });
    await vai(a, bau.x + 11, bau.y, bau.z); R['outra chave'] = await pede(a, 'openChest', { key: 'nenhum' });
    await sleep(350); assert.equal(avisos, 0, 'recusado e anunciado aos outros');
    R['a 11 m'] = await pede(a, 'openChest', { key: bau.key });
    console.log('      ' + Object.entries(R).map(([k, r]) => `${k}: ${r.ok ? 'abriu' : 'não'}`).join('; '));
    assert.deepEqual(Object.values(R).map(r => r.ok), [false, false, false, true]);
    assert.ok(R['a 11 m'].items.length > 0);
  });

  it('quem abriu e não recebeu a resposta pede de novo e leva os mesmos itens; para os outros ele já foi aberto', async t => {
    const { porta, a, b } = await partida(t), bau = a.init.baus.find(x => x.key.startsWith('c')); let avisos = 0; b.s.on('chestOpened', () => avisos++);
    await vai(a, bau.x + 1, bau.y, bau.z); await vai(b, bau.x - 1, bau.y, bau.z);
    const um = await pede(a, 'openChest', { key: bau.key }), dois = await pede(a, 'openChest', { key: bau.key }), outro = await pede(b, 'openChest', { key: bau.key });
    await vai(a, bau.x + 40, bau.y, bau.z); const longe = await pede(a, 'openChest', { key: bau.key });      // na rede engasgada ele segue andando
    assert.ok(um.ok && um.items.length); assert.deepEqual([dois, longe], [um, um]); assert.deepEqual(outro, { ok: false, opened: true }); assert.equal(avisos, 1, 'os outros ouviram que ele abriu mais de uma vez');
    const c = await entra(t, porta); assert.deepEqual(c.init.openedChests, [bau.key], 'quem entra depois recebe a lista de chaves');
  });

  it('o espólio de quem morreu também: quem o pegou leva os mesmos itens de novo, e os outros, nada', async t => {
    const { a, b, c } = await partida(t, {}, true), p = a.init.baus.find(x => x.key.startsWith('c')), dado = [{ type: 'weapon', weapon: 6, ammo: 10 }, { type: 'med' }];
    await sleep(1000); for (const [q, d] of [[a, 0], [b, 2], [c, 4]]) await vai(q, p.x + d, p.y, p.z);      // 1 s: da nave até aqui é longe
    const caiu = ouvir(b, 'dropSpawn'); a.s.emit('deathDrop', { items: dado }); a.s.emit('died', { cause: { type: 'environment' } });
    const { id } = await caiu, R = [await pede(b, 'takeDrop', { id }), await pede(b, 'takeDrop', { id }), await pede(c, 'takeDrop', { id })];
    assert.deepEqual(R.map(r => r.ok), [true, true, false]); assert.deepEqual(R[1].items, R[0].items); assert.equal(R[0].items.length, 2);
  });

  it('com a cidade destruída, o baú da Torre abre no chão onde caiu, e não onde era o telhado', async t => {
    const porta = await servidor(t, { CITY_DESTRUCTION_DELAY_MS: '600', CITY_DESTRUCTION_IMPACT_DELAY_MS: '500' }), a = await entra(t, porta), b = await entra(t, porta);
    a.s.emit('hello', { nick: 'A' }); b.s.emit('hello', { nick: 'B' });
    let caiu; const queda = new Promise(r => { caiu = r; }); a.s.on('cityDestruction', d => { if (d.state === 'destroyed') caiu(); });
    await pede(a, 'claimHost', { code: 'QA123' }); a.s.emit('requestStart'); await queda;
    const T = a.init.baus.find(x => x.key === 'torre');
    await vai(a, T.x + 1, T.y, T.z); const alto = await pede(a, 'openChest', { key: 'torre' });
    await vai(a, T.cai.x + 1, T.cai.y, T.cai.z); const chao = await pede(a, 'openChest', { key: 'torre' });
    console.log(`      telhado a ${T.y.toFixed(1)} m: ${alto.ok ? 'abriu' : 'não'}; no chão, a ${T.cai.y.toFixed(1)} m: ${chao.ok ? 'abriu' : 'não'}`);
    assert.deepEqual([alto.ok, chao.ok], [false, true]);
  });

  it('o golem caiu: todos sabem onde está o baú dele, inclusive quem entra depois', async t => {
    const { porta, a, b } = await partida(t); assert.equal(a.init.bauDoGolem, null);
    await vai(a, 0, 5, 0);
    const morte = ouvir(b, 'bossDead'), tiros = setInterval(() => a.s.emit('bossHit', { dmg: 150 }), 120); t.after(() => clearInterval(tiros));
    const { bau } = await morte; clearInterval(tiros);
    assert.equal(bau.key, 'boss'); assert.ok([bau.x, bau.y, bau.z].every(Number.isFinite));
    await vai(a, 0, 5, 0); const longe = await pede(a, 'openChest', { key: 'boss' });
    const c = await entra(t, porta); assert.deepEqual(c.init.bauDoGolem, bau);
    for (let i = 0; i < 14; i++) { a.s.emit('state', { pos: [bau.x + 1, bau.y, bau.z], rotY: 0 }); await sleep(100); }
    const perto = await pede(a, 'openChest', { key: 'boss' });
    console.log(`      baú do golem em (${bau.x}, ${bau.y}, ${bau.z}); de longe: ${longe.ok ? 'abriu' : 'não'}; ao lado: ${perto.ok ? perto.items.map(i => i.type).join(', ') : 'não'}`);
    assert.deepEqual([longe.ok, perto.ok], [false, true]); assert.equal(perto.items[0].rarity, 'lendário');
  });

  /* pedido do dono: o da mansão é o melhor do morro. Só o golem dá mais */
  it('o morro tem os seus na lista, e o da sala do chefe dá o que nenhum sorteado dá: canhão de plasma e colete cheio', async t => {
    const { a, b } = await partida(t), chave = 'favela-chefe', L = a.init.baus.filter(x => /^(favela-|m\d)/.test(x.key)), bau = L.find(x => x.key === chave);
    assert.ok(L.length >= 9 && ['favela-chefe', 'favela-norte', 'favela-sul'].every(k => L.some(x => x.key === k)), JSON.stringify(L.map(x => x.key)));
    const aberto = ouvir(b, 'chestOpened'); await vai(a, bau.x + 1, bau.y, bau.z);
    const { ok, items } = await pede(a, 'openChest', { key: chave }); assert.ok(ok); assert.equal((await aberto).key, chave);
    const tem = (l, tipo) => l.find(i => i.type === tipo) || {}, sorteados = Array.from({ length: 20000 }, (_, s) => rollChest(mulberry32(s + 1))), colete = Math.max(...sorteados.map(l => tem(l, 'armor').amount || 0));
    console.log(`      sala do chefe: ${items.map(i => `${i.type} ${i.rarity || i.amount || ''}`.trim()).join(', ')}; o maior colete de 20 mil sorteados é de ${colete}`);
    assert.deepEqual([tem(items, 'weapon').weapon, tem(items, 'weapon').rarity, tem(items, 'armor').amount], [4, 'lendário', 100]); assert.ok(tem(items, 'med').type && tem(items, 'nade').type);
    assert.ok(colete < 100 && !sorteados.some(l => tem(l, 'weapon').weapon === 4));
  });

  it('o espólio leva a sniper e a rajada (as armas 7 e 8 sumiam)', async t => {
    const { a, b } = await partida(t), caiu = ouvir(b, 'dropSpawn');
    await vai(a, 10, 5, 10);
    a.s.emit('deathDrop', { pos: [10, 5, 10], items: [{ type: 'weapon', weapon: 6, ammo: 40 }, { type: 'weapon', weapon: 7, ammo: 27 }, { type: 'weapon', weapon: 8, ammo: 9 }] });
    a.s.emit('died', { cause: { type: 'environment' } });
    const { items } = await caiu; console.log('      ' + JSON.stringify(items));
    assert.deepEqual(items.map(i => [i.weapon, i.ammo]), [[6, 40], [7, 27]]);
  });

  it('um baú em cada cinco ou seis traz granada, e nenhum vem vazio', () => {
    let com = 0; const N = 20000;
    for (let s = 1; s <= N; s++) { const L = rollChest(mulberry32(s)); assert.ok(L.length > 0); if (L.some(i => i.type === 'nade')) com++; }
    console.log(`      ${(com / N * 100).toFixed(1)} % dos baús com granada`);
    assert.ok(com / N > 0.165 && com / N < 0.195);
  });
});
