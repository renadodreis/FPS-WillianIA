/* `--require` no servidor de teste (env ESPIA_ESTADO = arquivo): anota, pela biblioteca e não
   pelo jogo, cada `state` que CHEGA e cada `playerUpdate` que o servidor tenta repassar.
   Chegou e não gerou repasse nenhum = o servidor recusou. Repasse com o transporte ocupado
   (`ok: false`) = o volátil que o socket.io descarta: chegou, valeu, e o outro não viu.
   E a PUNIÇÃO do anti-teleporte de cada jogador (`strikes`), lida no objeto que o servidor guarda
   no mapa dos jogadores, a cada 50 ms em que muda: { q: 'strikes', id, n }. */
'use strict';
const path = require('node:path'), fs = require('node:fs');
const arq = process.env.ESPIA_ESTADO;
if (arq && /server\.js$/.test(process.argv[1] || '')) {
  const raiz = path.dirname(process.argv[1]);
  const { Socket } = require(path.join(raiz, 'node_modules/socket.io/dist/socket.js'));
  const { Client } = require(path.join(raiz, 'node_modules/socket.io/dist/client.js'));
  const nota = o => fs.appendFileSync(arq, JSON.stringify(o) + '\n');
  const chega = Socket.prototype.onevent;
  Socket.prototype.onevent = function (p) {
    const d = p.data; if (d && d[0] === 'state' && d[1]) nota({ q: 'chega', id: this.id, t: d[1].t });
    return chega.call(this, p);
  };
  const jogadores = [];
  const guardar = Map.prototype.set;
  // eslint-disable-next-line no-extend-native -- espião de teste: troca o `set` do Map só no processo do servidor espiado, para achar o objeto de cada jogador
  Map.prototype.set = function (k, v) {
    if (typeof k === 'string' && v && typeof v === 'object' && 'hitWindow' in v && 'zoneHp' in v) jogadores.push([k, v, 0]);
    return guardar.call(this, k, v);
  };
  setInterval(() => { for (const j of jogadores) if ((j[1].strikes || 0) !== j[2]) { j[2] = j[1].strikes || 0; nota({ q: 'strikes', id: j[0], n: j[2], em: Date.now() }); } }, 50).unref();
  const sai = Client.prototype.writeToEngine;
  Client.prototype.writeToEngine = function (e, o) {
    const s = e && typeof e[0] === 'string' ? e[0] : '';
    if (s.includes('"playerUpdate"')) { const d = JSON.parse(s.slice(s.indexOf('[')))[1]; nota({ q: 'sai', de: d.id, t: d.t, ok: !!this.conn.transport.writable }); }
    return sai.call(this, e, o);
  };
}
