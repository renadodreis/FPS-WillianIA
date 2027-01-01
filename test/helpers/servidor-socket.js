/* ================================================================
   O PREPARO DOS TESTES DE SERVIDOR POR SOCKET — sem navegador.

   bazuca-servidor, br-explosion-protocol e security-regression copiavam
   este bloco quase linha a linha (spawnServer, connect, playing...). Só o
   PREPARO mora aqui: cada caso continua subindo o servidor DELE
   (`playing(t, n, env)` sobe um, e o `t.after` o derruba). Isolamento por
   caso é decisão de anti-cheat: balde, flood e estado da partida não
   passam de um caso para o outro.

   A versão que ficou é a mais estrita das cópias (a do security-regression):
   `connect` sem reconexão e com prazo para o `init`, e `playing` devolve
   também o `plan` da partida.
   ================================================================ */
'use strict';
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { io } = require('socket.io-client');

const SERVER = path.join(__dirname, '..', '..', 'server.js');
/* PORT=0: o sistema escolhe uma porta livre e o servidor a anuncia no log.
   A faixa fixa antiga (33000+) caía dentro da faixa efêmera do Linux
   (32768–60999): uma conexão de saída qualquer ocupava a porta escolhida e
   o boot morria com EADDRINUSE — "regressão real" que era colisão. */
let nServidor = 0;

/* `prefixo` dá nome ao arquivo de ranking temporário de cada servidor; quem
   passa `env.RANK_FILE` cuida do dele. */
function spawnServer(env = {}, prefixo = 'fps-socket-rank') {
  const rankFile = env.RANK_FILE || path.join(os.tmpdir(),
    `${prefixo}-${process.pid}-${nServidor++}-${Date.now()}.json`);
  const removeRankFile = !env.RANK_FILE;
  const proc = spawn(process.execPath, [SERVER], {
    env: {
      ...process.env, PORT: '0', HOST_CODE: 'QA123',
      COUNTDOWN_S: '1', NEXT_IN_S: '60', GAS_DEFAULT: 'classica',
      RANK_FILE: rankFile, ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((res, rej) => {
    /* sem subir no prazo, o processo MORRE junto: vivo, ele sobe depois, ninguém o derruba (o `t.after` é de quem
       recebeu o servidor) e o pipe dele segura o arquivo de teste aberto — medido: 709,6 s num arquivo de 56 s */
    const to = setTimeout(() => { proc.kill(); rej(new Error('servidor não subiu')); }, 5000);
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
            const done = () => { if (removeRankFile) fs.rmSync(rankFile, { force: true }); resolve(); };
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
  const s = io(`http://localhost:${port}`, { transports: ['websocket'], reconnection: false });
  return new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('sem init')), 4000);
    s.once('init', init => { clearTimeout(to); res({ s, init }); });
  });
};
const once = (sock, ev) => new Promise(res => sock.once(ev, res));
const ack = (sock, ev, data) => new Promise((res, rej) =>
  sock.timeout(3000).emit(ev, data, (err, d) => (err ? rej(err) : res(d))));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const collect = (sock, ev) => { const arr = []; sock.on(ev, d => arr.push(d)); return arr; };

/* um servidor novo, `n` jogadores e a partida começada; tudo cai no fim do caso */
async function playing(t, n, env = {}, prefixo) {
  const srv = await spawnServer(env, prefixo);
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

/* atirador e vítima no chão do mundo autoritativo, em x = ax e x = bx */
async function posicionar(a, b, ax, bx) {
  a.s.emit('state', { pos: [ax, 2, 0], rotY: 0, heldWeapon: 'FACA' });
  b.s.emit('state', { pos: [bx, 2, 0], rotY: 0 });
  await sleep(250);
}

module.exports = { SERVER, spawnServer, connect, once, ack, sleep, collect, playing, posicionar };
