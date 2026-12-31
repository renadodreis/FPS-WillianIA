/* O CARRO QUE SOBE NÃO SOME (js/fisicacarro.js, `segurar`). Parado e sem pedal, o carro de quem dirige é
   segurado pelas rodas, cada uma com a parte q.N/somaN do impulso. Subindo (um tranco, uma explosão, o quique
   de uma batida) as quatro rodas ainda encostam no chão sem carregar peso nenhum: era 0/0, o impulso saía NaN,
   o carro ia para NaN e o quadro inteiro parava no som do motor ("setTargetAtTime ... non-finite").
   Medido antes do conserto, nesta pista: de 1 a 3 m/s para cima, o esportivo some a partir de 1 m/s e os outros
   dois a partir de 2. A corrida de botões (macaco, semente 539) parava assim 5 de 5 vezes.
   ÂNCORA: a posição do corpo da física e onde ele estava assentado na pista plana. REINJEÇÃO: sem o
   `if (!(somaN > 0))`, 7 dos 9 casos viram NaN (o buggy e o caminhão a 1 m/s ainda assentam). Sem navegador. */
'use strict';
const { it, before } = require('node:test');
const assert = require('node:assert/strict');
const { pista } = require('./helpers/pista.js');

let P;
before(async () => { P = await pista({ pisoFixo: 'asfalto' }); });

it('parado, um tranco para cima: os três carros voltam ao chão, nas quatro rodas, sem virar NaN', () => {
  const casos = [];
  for (const n of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) for (const sobe of [1, 2, 3]) {
    const v = P.por(n, { x: 0, z: 0 }), b = v.chassisBody, y0 = b.position.y;
    b.velocity.set(0.3, sobe, 0.1);
    const f = P.roda(v, 2, () => ({}));
    const ruim = f.findIndex(q => ![q.x, q.y, q.z].every(Number.isFinite)), fim = f[f.length - 1];
    casos.push({ n, sobe, ruim, chao: fim.chao, dy: +(b.position.y - y0).toFixed(3), tomba: +fim.tomba.toFixed(1), kmh: +fim.kmh.toFixed(2) });
  }
  for (const c of casos) {
    assert.equal(c.ruim, -1, `${c.n} a ${c.sobe} m/s para cima virou NaN no quadro ${c.ruim}: ${JSON.stringify(casos)}`);
    assert.equal(c.chao, 4, `${c.n} a ${c.sobe} m/s: não voltou às quatro rodas: ${JSON.stringify(c)}`);
    assert.ok(Math.abs(c.dy) < 0.1 && Math.abs(c.tomba) < 3 && c.kmh < 1, `${c.n} a ${c.sobe} m/s não assentou onde estava: ${JSON.stringify(c)}`);
  }
});
