/* `--require` no servidor de teste (env ESPIA_ESTADO = arquivo): anota, pela biblioteca e não
   pelo jogo, cada `state` que CHEGA e cada `playerUpdate` que o servidor tenta repassar.
   Chegou e não gerou repasse nenhum = o servidor recusou. Repasse com o transporte ocupado
   (`ok: false`) = o volátil que o socket.io descarta: chegou, valeu, e o outro não viu. */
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
  const sai = Client.prototype.writeToEngine;
  Client.prototype.writeToEngine = function (e, o) {
    const s = e && typeof e[0] === 'string' ? e[0] : '';
    if (s.includes('"playerUpdate"')) { const d = JSON.parse(s.slice(s.indexOf('[')))[1]; nota({ q: 'sai', de: d.id, t: d.t, ok: !!this.conn.transport.writable }); }
    return sai.call(this, e, o);
  };
}
