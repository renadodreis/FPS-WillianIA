/* A rede entre o aparelho e o servidor do jogo, que cai como a de verdade cai:
     corta()    os dois lados veem a conexão fechar
     cala()     ninguém fecha e nada passa (elevador, túnel); na volta chega o que ficou no caminho
     troca()    só o aparelho vê fechar (Wi-Fi → 4G): o servidor segue com a velha aberta
     enterra()  a velha emudece para sempre, e quem chega de novo passa
     volta()    a rede voltou */
'use strict';
const net = require('node:net');

function abrirTunel({ destino, porta = 0 }) {
  const pares = new Set(); let aberto = true, mudo = false;
  const parar = p => { p.c.pause(); p.u.pause(); };
  const srv = net.createServer(c => {
    if (!aberto) { T.tentativas.push(Date.now()); c.destroy(); return; }
    const p = { c, u: net.connect(destino, '127.0.0.1'), solto: false }; pares.add(p);
    p.c.on('data', d => { if (p.u.writable) p.u.write(d); });
    p.u.on('data', d => { if (p.c.writable) p.c.write(d); });
    p.c.on('close', () => { if (!p.solto) { pares.delete(p); p.u.destroy(); } });
    p.u.on('close', () => { pares.delete(p); p.c.destroy(); });
    for (const s of [p.c, p.u]) s.on('error', () => {});
    if (mudo) parar(p);
  });
  const T = {
    tentativas: [],       // quando alguém bateu na porta com a rede fora
    corta() { aberto = false; for (const p of pares) { p.c.destroy(); p.u.destroy(); } },
    cala() { mudo = true; for (const p of pares) parar(p); },
    troca() { aberto = false; for (const p of pares) { p.solto = true; p.c.destroy(); } },
    enterra() { for (const p of pares) { p.solto = true; parar(p); } },
    volta() { aberto = true; mudo = false; for (const p of pares) if (!p.solto) { p.c.resume(); p.u.resume(); } },
    fecha() { srv.close(); for (const p of pares) { p.c.destroy(); p.u.destroy(); } },
  };
  return new Promise(res => { srv.listen(porta, '127.0.0.1', () => { T.porta = srv.address().port; res(T); }); });
}

module.exports = { abrirTunel };
