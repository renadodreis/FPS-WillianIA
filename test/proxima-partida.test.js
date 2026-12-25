/* ================================================================
   A TROCA DE PARTIDA, no servidor de verdade: o mapa da próxima é montado durante a
   tela de resultado, a semente dele não sai do servidor antes do `nextMatch`, e
   quando ele sai não sobra conta nenhuma. Antes a conta começava ali: 2,2 a 3,3 s de
   servidor parado numa vCPU, com a sala inteira recarregando.

   RÉGUAS: o que o servidor manda é lido no cliente, pacote a pacote; a conta é o tempo
   de CPU do processo dele (/proc), que a carga da máquina não muda.
   ================================================================ */
'use strict';
const { it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { io } = require('socket.io-client');

const dorme = ms => new Promise(r => setTimeout(r, ms));
const cpuMs = pid => { const c = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' '); return (+c[11] + +c[12]) * 10; };   // em centésimos

it('o mapa da próxima fica pronto na tela de resultado, e a semente só sai no nextMatch', { skip: process.platform !== 'linux' && 'lê /proc', timeout: 90000 }, async t => {
  const proc = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, PORT: '0', HOST_CODE: 'QA123', COUNTDOWN_S: '1', FLY_TIME: '2', NEXT_IN_S: '10', WORLD_SEED: '424242', RANK_FILE: path.join(os.tmpdir(), `fps-proxima-${process.pid}.json`) } });
  t.after(() => proc.kill());
  const porta = await new Promise(ok => proc.stdout.on('data', d => { const m = /http:\/\/localhost:(\d+)/.exec(String(d)); if (m) ok(+m[1]); }));
  const ouvido = [];      // tudo o que o servidor disse a qualquer um, com a hora
  const entra = async nick => {
    const s = io(`http://localhost:${porta}`, { transports: ['websocket'] }), c = { s, nick }; t.after(() => s.close());
    s.onAny((ev, ...d) => { ouvido.push([performance.now(), nick, ev, JSON.stringify(d)]); c[ev] = d[0]; });
    while (!c.init) await dorme(10);
    c.resposta = await s.timeout(5000).emitWithAck('hello', { nick }); ouvido.push([performance.now(), nick, 'resposta do hello', JSON.stringify(c.resposta)]);
    return c;
  };
  const espera = async (c, ev, ms) => { for (let i = 0; i < ms / 10 && !c[ev]; i++) await dorme(10); assert.ok(c[ev], `${ev} não chegou a ${c.nick}`); };
  const a = await entra('Ana'), b = await entra('Bia');
  await a.s.timeout(5000).emitWithAck('claimHost', { code: 'QA123' });
  const pronta = cpuMs(proc.pid); a.s.emit('requestStart'); await espera(b, 'matchStart', 8000);
  a.s.emit('died', { cause: { type: 'environment' } }); await espera(b, 'matchEnd', 4000);
  const naTela = await entra('Caio');          // chega com o resultado na tela
  assert.deepEqual([naTela.init.worldSeed, naTela.resposta.worldSeed, naTela.init.phase], [424242, 424242, 'ENDED']);
  assert.deepEqual(naTela.init.baus, a.init.baus, 'os baús de quem chegou não são os da partida que acabou');
  await espera(b, 'nextMatch', 15000);
  const saiu = performance.now(), noResultado = cpuMs(proc.pid) - pronta, semente = b.nextMatch.worldSeed, zero = cpuMs(proc.pid);
  const vazou = ouvido.filter(([, , ev, txt]) => ev !== 'nextMatch' && txt.includes(String(semente)));
  assert.ok(ouvido.length > 20 && semente !== 424242, 'cenário: nada foi ouvido');
  assert.deepEqual(vazou, [], 'a semente da próxima saiu antes da hora');

  const depois = await entra('Duda'), esperou = performance.now() - saiu; await dorme(1500);
  const conta = cpuMs(proc.pid) - zero;
  console.log(`      na partida e no resultado, ${noResultado} ms de CPU; depois do nextMatch, ${conta} ms; quem entrou em seguida esperou ${esperou.toFixed(0)} ms`);
  assert.equal(depois.init.worldSeed, semente); assert.notDeepEqual(depois.init.baus, a.init.baus); assert.ok(depois.init.baus.length >= 60);
  assert.ok(noResultado > 500, 'cenário: o mapa da próxima não foi montado na tela de resultado');
  assert.ok(conta < 400, `sobrou ${conta} ms de conta para depois do nextMatch`);
});
