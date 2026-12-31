/* O BALCÃO DE SERVIÇO — as duas cobranças que a lanchonete e a loja do
   posto faziam linha a linha (test/lanchonete.test.js, test/loja-posto.test.js).

   `tampoEhOBalcao`: dentro do retângulo `lugar.balcao` há UMA caixa de
   parede com o topo a `altura` m do piso, e o retângulo é ela (2 cm).
   `atendeAtras`: quem atende está a um passo dele (0,3 a 1,2 m), no piso, e
   de costas para o balcão — virado para quem chega. */
'use strict';
const assert = require('node:assert/strict');

function tampoEhOBalcao(paredes, lugar, altura) {
  const b = lugar.balcao;
  const caixas = paredes.filter(w => w.x1 > b.x0 + 0.2 && w.x0 < b.x1 - 0.2 && w.z1 > b.z0 + 0.2 && w.z0 < b.z1 - 0.2 &&
    Math.abs(w.y1 - lugar.y - altura) < 0.03);
  assert.equal(caixas.length, 1, 'o tampo');
  for (const k of ['x0', 'x1', 'z0', 'z1']) assert.ok(Math.abs(caixas[0][k] - b[k]) < 0.02, `${k}: ${caixas[0][k]} e ${b[k]}`);
}

function atendeAtras(ateOBalcao, lugar, a) {
  const b = lugar.balcao;
  const d = ateOBalcao(b, a.x, a.z);
  assert.ok(d > 0.3 && d < 1.2, `a ${d} m do balcão`);
  assert.ok(Math.abs(a.y - lugar.y - 0.08) < 0.1, 'no piso');
  const l = Math.abs(b.x1 - b.x0) < Math.abs(b.z1 - b.z0) ? 'x' : 'z', olha = { x: Math.sin(a.giro), z: Math.cos(a.giro) };
  const meio = (l === 'x' ? b.x0 + b.x1 : b.z0 + b.z1) / 2;
  assert.ok(olha[l] * (meio - a[l]) > 0, 'de costas para o balcão: virado para dentro, não para quem chega');
}

module.exports = { tampoEhOBalcao, atendeAtras };
