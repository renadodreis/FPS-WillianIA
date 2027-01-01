/* A conta de js/frentedocaminhao.js, sem jogo: a vista pela ROTA (na curva, quem está na faixa fica fora da reta da
   cabine), de lataria a lataria, e a freada que cabe no alcance. O laço do jogo está em test/caminhao-na-faixa. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const importar = async () => import('../js/frentedocaminhao.js');
/* uma rota em arco de raio `r` (reta se r = Infinity), um ponto a cada 2 m, partindo de (0, 0) para +x */
function rota(r, metros = 300) {
  const n = metros / 2 + 1, R = new Float32Array(n * 7);
  for (let i = 0; i < n; i++) {
    const s = i * 2, a = r === Infinity ? 0 : s / r;
    R[i * 7] = r === Infinity ? s : r * Math.sin(a); R[i * 7 + 2] = r === Infinity ? 0 : r * (1 - Math.cos(a)); R[i * 7 + 6] = 1;
  }
  return R;
}
/* o ponto a `s` m pela rota e `w` m para a direita dela (a direita de quem vai no rumo (tx, tz) é (−tz, tx)) */
function em(r, s, w) {
  if (r === Infinity) return { x: s, z: w };
  const a = s / r, tx = Math.cos(a), tz = Math.sin(a);
  return { x: r * Math.sin(a) - tz * w, z: r * (1 - Math.cos(a)) + tx * w };
}

test('na curva de 60 m, o carro parado na faixa a 40 m se vê, e o da outra faixa não', async () => {
  const F = await importar(), R = rota(60), out = {};
  /* o caminhão em u = 10 (para-choque em 12,5); o meio do esportivo 40 m de lataria adiante: 12,5 + 40 + 1,82 */
  const p = em(60, 12.5 + 40 + 1.82, 0);
  const lista = [F.candidatoDoCarro({}, { group: { position: { x: p.x, y: 0, z: p.z } }, cfg: { name: 'ESPORTIVO GT', mass: 420 } }, 'carro')];
  const d = F.naFaixa(R, 10, 0, 90, lista, 1, 16, out);
  assert.ok(d, 'não viu o carro da faixa');
  assert.ok(Math.abs(d.m - 40) < 0.6, `lataria a lataria ${d.m.toFixed(2)} m, e são 40`);
  /* a reta da cabine: a 50 m pela curva de 60 m o carro está a ~20 m de lado da reta, muito fora dos 2,6 m de antes */
  const lado = Math.abs(p.z - 0);
  assert.ok(lado > 10, `o cenário não é curva (${lado.toFixed(1)} m da reta)`);
  const q = em(60, 12.5 + 40 + 1.82, -3.8);
  lista[0] = F.candidatoDoCarro({}, { group: { position: { x: q.x, y: 0, z: q.z } }, cfg: { name: 'ESPORTIVO GT', mass: 420 } }, 'carro');
  assert.equal(F.naFaixa(R, 10, 0, 90, lista, 1, 16, {}), null, 'viu o carro da outra faixa');
  assert.ok(F.naFaixa(R, 10, F.CAMINHAO.OUTRA, 90, lista, 1, 16, {}), 'desviado para a outra faixa, não o viu');
});

test('o alcance cabe na freada: parado, ele para a FOLGA da lataria; quem vem de frente conta o que anda', async () => {
  const F = await importar(), C = F.CAMINHAO;
  for (const v of [9.5, 16, 25, 38]) {
    const A = F.alcance(v, 0);
    /* do alcance, freando a FREIO depois da reação, sobra a FOLGA */
    const sobra = A - C.REAGE_S * v - v * v / (2 * C.FREIO);
    assert.ok(Math.abs(sobra - C.FOLGA) < 1e-9, `a ${v} m/s sobram ${sobra}`);
    assert.ok(F.limite(A - C.REAGE_S * v, 0, v) >= v - 1e-9, `a ${v} m/s o limite no alcance já manda frear`);
    assert.ok(F.alcance(v, -15) > A + 15 * (v / C.FREIO), `quem vem de frente a 15 m/s não conta`);
  }
  assert.equal(F.limite(C.FOLGA, 0, 16), 0, 'na folga ele tem de estar parado');
});

test('a batida tira do caminhão o que o carro ganhou colado nele, na razão das massas; a pé, o atropelamento', async () => {
  const F = await importar(), memo = new Map(), ref = {};
  const d = { m: 0.1, vo: 0, quem: 'carro', ref, massa: 340 };
  assert.equal(F.bater(16, d, 0, memo, () => {}), 16, 'no primeiro quadro não há de onde medir');
  d.vo = 10;
  const v = F.bater(16, d, 1 / 60, memo, () => {});
  assert.ok(Math.abs(v - (16 - 10 * 340 / F.CAMINHAO.MASSA)) < 1e-9, `${v}`);
  let dano = 0; const pe = { m: 0, vo: 0, quem: 'pe', ref: {}, massa: 80 };
  F.bater(16, pe, 0, memo, x => { dano = x; });
  assert.ok(dano >= 90, `a 58 km/h o atropelamento deu ${dano}`);
  dano = 0; F.bater(16, pe, 0.2, memo, x => { dano = x; });
  assert.equal(dano, 0, 'encostado, o golpe se repetiu antes do intervalo');
});
