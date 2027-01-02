/* ================================================================
   O ZELADOR — quem encerra o servidor e o navegador de um teste que MORREU.

   O teste encerra os dois no `after`. Quando ele morre antes (tempo esgotado,
   Ctrl+C, a bateria cancelada, `kill -9`), nada rodava: o servidor ficava com a
   porta fixa do arquivo, e a rodada seguinte lia isso como regressão. Numa
   máquina de trabalho sobraram 6 navegadores e 2 servidores, um deles por 42 h.

   Um `sh` por processo de teste, fora do grupo dele, lê de um cano os números do
   que foi aberto e fechado. O sistema fecha o cano quando o teste morre, seja
   como for, e o zelador encerra o que sobrou. Antes de encerrar confere que
   aquele número ainda é um servidor ou um navegador sem tela. Sem /proc
   (macOS) não faz nada.

   `spawn` tem a mesma chamada do node: quem sobe o servidor à mão troca só o
   require. `cuidar(processo)` é para o navegador, que o puppeteer abre.
   ================================================================ */
'use strict';
const { spawn: abrir } = require('node:child_process');

const VIGIA = `trap '' INT TERM HUP; l=''
meu() { c=$(tr '\\0' ' ' < "/proc/$1/cmdline" 2>/dev/null) || return 1; case "$c" in *server.js*|*--headless*) return 0;; esac; return 1; }
while read -r op p; do case "$op" in
  +) l="$l $p";;
  -) n=''; for q in $l; do [ "$q" = "$p" ] || n="$n $q"; done; l=$n;;
esac; done
for p in $l; do meu "$p" && kill "$p" 2>/dev/null; done
[ -n "$l" ] && sleep 3
for p in $l; do meu "$p" && kill -9 "$p" 2>/dev/null; done
exit 0`;
let vigia = null;

function diz(op, pid) {
  if (!vigia) {
    vigia = abrir('/bin/sh', ['-c', VIGIA], { detached: true, stdio: ['pipe', 'ignore', 'ignore'] });
    vigia.on('error', () => {}); vigia.stdin.on('error', () => {});   // sem `sh`, fica como era
    vigia.unref(); vigia.stdin.unref();
    /* o `node --test` morto deixa o processo do arquivo vivo, falando sozinho: ele sai, e o cano fecha */
    if (process.env.NODE_TEST_CONTEXT) { const pai = process.ppid; setInterval(() => { if (process.ppid !== pai) process.exit(1); }, 2000).unref(); }
  }
  vigia.stdin.write(`${op} ${pid}\n`);
}
function cuidar(proc) {
  if (!proc || !proc.pid) return proc;
  const { pid } = proc; diz('+', pid); proc.once('exit', () => diz('-', pid));
  return proc;
}

module.exports = { cuidar, spawn: (...a) => cuidar(abrir(...a)) };
