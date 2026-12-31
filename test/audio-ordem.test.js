/* A ORDEM DE BAIXAR OS SONS (js/amostras.js): o tiro e o passo antes da chuva, no máximo três pedidos ao
   mesmo tempo, e um que trava ou falha não segura os outros. Sem navegador: `fetch` e o contexto são dublês
   que só respondem quando o teste manda.
   REINJEÇÕES: todos de uma vez, dez pedidos abertos; a ordem alfabética, o clima vem antes dos passos. */
'use strict';
const { describe, it, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let A;
const real = globalThis.fetch;
before(async () => { A = await import('../js/amostras.js'); });
afterEach(() => { globalThis.fetch = real; });

const volta = () => new Promise(r => setImmediate(r));
function rede() {
  const R = { pedidos: [], abertos: new Map(), pico: 0 };
  globalThis.fetch = url => new Promise((ok, erro) => {
    const nome = url.split('/').pop().replace('.flac', '');
    R.pedidos.push(nome);
    R.abertos.set(nome, { chega: () => { R.abertos.delete(nome); ok({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }); }, cai: () => { R.abertos.delete(nome); erro(new Error('rede')); } });
    R.pico = Math.max(R.pico, R.abertos.size);
  });
  R.am = A.criarAmostras({ decodeAudioData: async () => ({ duration: 999 }) });
  return R;
}

describe('A fila dos sons', () => {
  it('tem todos os bancos, uma vez cada, e todos existem no disco', () => {
    assert.deepEqual([...A.ORDEM].sort(), [...new Set(Object.values(A.CORTES).map(c => c[0]))].sort());
    for (const n of A.ORDEM) assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets/audio/v1', n + '.flac')), n);
  });
  it('pede três por vez, tiro e passo primeiro, chuva por último', async () => {
    const R = rede();
    await volta();
    assert.deepEqual(R.pedidos, ['combate', 'passos', 'corpo']);
    while (R.abertos.size) { [...R.abertos.values()][0].chega(); await volta(); await volta(); }
    await R.am.pronto;
    assert.equal(R.pico, 3); assert.equal(R.pedidos.length, 10); assert.equal(R.pedidos[9], 'clima');
    assert.equal(R.am.carregados().length, 10);
  });
  it('um pedido travado e um que falha não seguram a fila', async () => {
    const R = rede();
    await volta();
    R.abertos.get('passos').cai();
    for (let i = 0; i < 30; i++) { for (const [n, p] of [...R.abertos]) if (n !== 'corpo') p.chega(); await volta(); }
    assert.deepEqual(A.ORDEM.filter(n => !R.am.carregados().includes(n)), ['passos', 'corpo']);
    assert.ok(R.am.disponivel('rifle0') && !R.am.disponivel('grass0'));
  });
});
