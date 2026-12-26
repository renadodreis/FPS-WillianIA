/* js/explosivo.js — a tabela única de dano de área. Puro (sem three).
   O que a régua do dono cobra da bazuca, em número: todo humano morre a ≤ 4 m,
   o robô no acerto direto ou a ≤ 3 m, chefes caem com 2 a 5 foguetes, e a
   granada continua exatamente como era. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const url = require('node:url');
const path = require('node:path');

let X;
test.before(async () => {
  X = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'explosivo.js')).href);
});

/* a vida como js/enemies.js a desconta: a placa da farda segura metade do golpe
   até quebrar; a do plano (chefe) segura o golpe inteiro */
function sobra({ vida, placa = 0, placaInteira = false }, dano) {
  let d = dano;
  if (placa > 0) { const seg = Math.min(placa, placaInteira ? d : d * 0.5); d -= seg; }
  return vida - d;
}
const SOLDADO = { vida: 100 }, COLETE = { vida: 100, placa: 40 }, EXECUTIVO = { vida: 120 }, ROBO = { vida: 180 };
const DONO = { vida: 1400, placa: 300, placaInteira: true };

test('granada: a conta de antes, número a número', () => {
  for (const d of [0, 1, 2.5, 4, 6, 7.4]) {
    assert.equal(X.danoDaExplosao({ kind: 'GRANADA', d, alvo: 'humano' }), Math.round(135 * (1 - d / 7.5) + 25), `inimigo a ${d}`);
    assert.equal(X.danoDaExplosao({ kind: 'GRANADA', d, alvo: 'bicho' }), Math.round(120 * (1 - d / 7.5) + 20), `bicho a ${d}`);
    assert.equal(X.danoDaExplosao({ kind: 'GRANADA', d, alvo: 'jogador' }), Math.round(110 * (1 - d / 7.5) + 20), `jogador a ${d}`);
    assert.equal(X.danoDaExplosao({ kind: 'GRANADA', d, alvo: 'chefe' }), Math.round(110 * (1 - d / 9.5) + 20), `chefe a ${d}`);
  }
  for (const d of [0, 1, 3, 6]) assert.equal(X.danoDaExplosao({ kind: 'GRANADA', d, alvo: 'eu' }), Math.round(55 * (1 - d / 6.5)));
  assert.equal(X.danoDaExplosao({ kind: 'GRANADA', d: 7.5, alvo: 'humano' }), 0);
});

test('bazuca mata todo humano a 4 m e o robô a 3 m; a 3,5 m o robô de frente aguenta', () => {
  for (const d of [0, 1, 2, 3, 3.5, 4]) {
    const dano = X.danoDaExplosao({ kind: 'BAZUCA', d, alvo: 'humano' });
    for (const [nome, alvo] of [['soldado', SOLDADO], ['colete', COLETE], ['executivo', EXECUTIVO]])
      assert.ok(sobra(alvo, dano) <= 0, `${nome} a ${d} m sobra ${sobra(alvo, dano)} (dano ${dano})`);
  }
  for (const d of [0, 1, 2, 3]) {
    const dano = X.danoDaExplosao({ kind: 'BAZUCA', d, alvo: 'robo' });
    assert.ok(sobra(ROBO, dano) <= 0, `robô a ${d} m sobra ${sobra(ROBO, dano)}`);
  }
  const a35 = X.danoDaExplosao({ kind: 'BAZUCA', d: 3.5, alvo: 'robo' });
  assert.ok(sobra(ROBO, a35) > 0, `robô de frente a 3,5 m: ${a35}`);
  assert.ok(sobra(ROBO, a35 * 1.6) <= 0, `robô de costas a 3,5 m: ${a35 * 1.6}`);
  assert.ok(X.danoDaExplosao({ kind: 'BAZUCA', d: 0, alvo: 'robo', direto: true }) >= 180);
});

test('roda de 8 a 3,5 m (4 soldados, 2 de colete, 2 robôs, um de costas): 7 mortos', () => {
  const dano = X.danoDaExplosao({ kind: 'BAZUCA', d: 3.5, alvo: 'humano' });
  const roda = [SOLDADO, SOLDADO, SOLDADO, SOLDADO, COLETE, COLETE];
  let mortos = roda.filter(a => sobra(a, dano) <= 0).length;
  const robo = X.danoDaExplosao({ kind: 'BAZUCA', d: 3.5, alvo: 'robo' });
  if (sobra(ROBO, robo) <= 0) mortos++;        // de frente
  if (sobra(ROBO, robo * 1.6) <= 0) mortos++;  // de costas: o reator
  assert.equal(mortos, 7);
});

test('chefes: foguetes que cada um pede no acerto direto', () => {
  const corpo = X.danoDaExplosao({ kind: 'BAZUCA', alvo: 'chefe', direto: true, parte: 'body' });
  const cabeca = X.danoDaExplosao({ kind: 'BAZUCA', alvo: 'chefe', direto: true, parte: 'head' });
  const propria = X.danoDaExplosao({ kind: 'BAZUCA', alvo: 'chefe', direto: true, parte: 'core', cabecaPropria: true });
  // Colosso 2 800, núcleo ×1,5 dentro de js/boss.js
  assert.equal(Math.ceil(2800 / corpo), 5);
  assert.equal(Math.ceil(2800 / (propria * 1.5)), 4);
  // Visitante 1 200, cabeça ×1,4 dentro de js/alien.js
  assert.equal(Math.ceil(1200 / corpo), 2);
  // Dono do Morro: 1 400 + 300 de placa que segura o golpe inteiro
  const tiros = d => { let v = 0, n = 0; while (sobra(DONO, v) > 0) { v += d; n++; } return n; };
  assert.equal(tiros(corpo), 3);
  assert.equal(tiros(cabeca), 2);
  // golem do BR: 4 200
  assert.equal(Math.ceil(4200 / corpo), 7);
});

test('BR: jogador sem colete morre a 4,26 m; acerto direto mata colete cheio', () => {
  const absorve = (armor, d) => { const a = Math.min(armor, d * 0.7); return d - a; }; // js/hitfeel-core.js armorAbsorb
  assert.ok(X.danoDaExplosao({ kind: 'BAZUCA', d: 4.26, alvo: 'jogador' }) >= 100);
  assert.ok(X.danoDaExplosao({ kind: 'BAZUCA', d: 4.6, alvo: 'jogador' }) < 100);
  const direto = X.danoDaExplosao({ kind: 'BAZUCA', d: 1.0, alvo: 'jogador' });
  assert.equal(direto, 200);
  assert.ok(absorve(100, direto) >= 100 - 1e-9, `colete 100: ${absorve(100, direto)}`);
  assert.equal(X.danoDaExplosao({ kind: 'BAZUCA', d: 0, alvo: 'eu' }), 55, 'em si mesmo não mudou');
});

test('lataria: a reta que js/veiculos.js calcula, com o raio do tipo', () => {
  for (const kind of ['GRANADA', 'BAZUCA']) {
    const { raio, max } = X.linhaDoVeiculo(kind);
    for (const d of [0, 1, 3, 6]) assert.equal(X.danoDaExplosao({ kind, d, alvo: 'veiculo' }), Math.round(max * (1 - d / raio) + 20), `${kind} a ${d}`);
  }
  assert.deepEqual(X.linhaDoVeiculo('GRANADA'), { raio: 7.5, max: 110 });
  assert.deepEqual(X.linhaDoVeiculo('BAZUCA'), { raio: 9, max: 110 });
});

test('a bomba do posto: mais que uma granada em volta, e quem a estoura de perto paga por isso', () => {
  for (const d of [0, 2, 4, 6]) assert.ok(X.danoDaExplosao({ kind: 'POSTO', d, alvo: 'humano' }) > X.danoDaExplosao({ kind: 'GRANADA', d, alvo: 'humano' }), `inimigo a ${d} m`);
  assert.ok(X.danoDaExplosao({ kind: 'POSTO', d: 3, alvo: 'humano' }) >= 100, 'o soldado sem colete a 3 m sobrevive à bomba');
  assert.ok(X.danoDaExplosao({ kind: 'POSTO', d: 3, alvo: 'robo' }) < 180, 'o robô inteiro (180) não cai da bomba a 3 m');
  assert.ok(X.danoDaExplosao({ kind: 'POSTO', d: 1, alvo: 'eu' }) >= 100, 'encostado na bomba que estoura, o jogador sai andando');
  assert.ok(X.danoDaExplosao({ kind: 'POSTO', d: 5, alvo: 'eu' }) < 60, 'a 5 m a bomba mata sem dar chance');
  const { raio, max } = X.linhaDoVeiculo('POSTO');
  for (const d of [0, 1, 3, 6]) assert.equal(X.danoDaExplosao({ kind: 'POSTO', d, alvo: 'veiculo' }), Math.round(max * (1 - d / raio) + 20), `lataria a ${d}`);
});

test('raio por tipo e o bit de chefe é o de js/corpoforma.js', async () => {
  assert.equal(X.raioDaExplosao('GRANADA'), 9.5);
  assert.equal(X.raioDaExplosao('BAZUCA'), 9.5);
  const { CLASSE } = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'corpoforma.js')).href);
  assert.equal(X.CLASSE_CHEFE, CLASSE.CHEFE);
  assert.equal(X.alvoDoInimigo({ veste: CLASSE.CHEFE | CLASSE.BLINDAGEM }), 'chefe');
  assert.equal(X.alvoDoInimigo({ veste: CLASSE.SOLDADO, heavy: true }), 'robo');
  assert.equal(X.alvoDoInimigo({ veste: CLASSE.SOLDADO | CLASSE.COLETE }), 'humano');
});

test('distância ao corpo: ao eixo do pé até o alto, ou à superfície da esfera', () => {
  const pe = { x: 0, y: 10, z: 0 };
  const esf = [{ c: { x: 0, y: 11, z: 0 }, r: 0.3 }, { c: { x: 0, y: 11.6, z: 0 }, r: 0.2 }];
  assert.equal(X.distanciaAoCorpo({ x: 4, y: 10, z: 0 }, pe, esf), 4);           // no chão, a 4 m
  assert.equal(X.distanciaAoCorpo({ x: 0, y: 11.5, z: 3 }, pe, esf), 3);         // na altura do peito
  assert.ok(Math.abs(X.distanciaAoCorpo({ x: 0, y: 13.8, z: 0 }, pe, esf) - 2) < 1e-9); // acima da cabeça (topo 11,8)
  assert.ok(Math.abs(X.distanciaAoCorpo({ x: 2, y: 11, z: 0 }, pe, esf, true) - 1.7) < 1e-9);
  assert.equal(X.distanciaAoCorpo({ x: 3, y: 14, z: 0 }, pe, []), 5);
});
