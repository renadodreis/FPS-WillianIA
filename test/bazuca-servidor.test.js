/* ================================================================
   BAZUCA NO SERVIDOR (fase 2): o teto por tipo só existe JUNTO com o balde
   de detonações (laudo das armas, T4). Teto de 200 em jogador e 600 no golem
   para o foguete; 3 fichas, uma de volta a cada 2,6 s; a mesma detonação
   fere várias vítimas com uma ficha, cada vítima uma vez. Granada intocada.
   Tetos por jogador (95 por tiro, 520/s, 12/s) intocados.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

/* o preparo (servidor por caso, jogadores, partida) mora em test/helpers/servidor-socket.js */
const { connect, sleep, collect, playing, posicionar } = require('./helpers/servidor-socket.js');

describe('bazuca: teto por tipo e balde de detonações', () => {
  it('o foguete tira até 200; a granada continua em 130', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    await posicionar(a, b, 0, 6);
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 9999, kind: 'BAZUCA', impactPos: [5, 2, 0] });
    await sleep(300);
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 9999, kind: 'GRANADA', impactPos: [5.5, 2, 0] });
    await sleep(300);
    assert.deepEqual(hits.map(h => [h.weapon, h.dmg]), [['BAZUCA', 200], ['GRANADA', 130]]);
  });

  it('a quarta detonação imediata é recusada; a mesma detonação não fere a mesma vítima duas vezes', async t => {
    const { clients } = await playing(t, 3);
    const [a, b, c] = clients;
    await posicionar(a, b, 0, 6);
    c.s.emit('state', { pos: [7, 2, 0], rotY: 0 });
    await sleep(200);
    const hb = collect(b.s, 'youWereHit'), hc = collect(c.s, 'youWereHit');
    // a mesma detonação em duas vítimas (uma ficha), e repetida na mesma (recusada)
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 60, kind: 'BAZUCA', impactPos: [6, 2, 0] });
    a.s.emit('explosionHit', { targetId: c.init.id, dmg: 60, kind: 'BAZUCA', impactPos: [6.2, 2, 0] });
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 60, kind: 'BAZUCA', impactPos: [6, 2, 0] });
    await sleep(350);
    assert.equal(hb.length, 1, 'a mesma detonação feriu a mesma vítima duas vezes');
    assert.equal(hc.length, 1, 'a segunda vítima da mesma detonação ficou sem dano');
    // mais três detonações distintas na hora: só cabem duas (sobraram 2 fichas)
    for (const x of [3, 4, 5]) a.s.emit('explosionHit', { targetId: b.init.id, dmg: 60, kind: 'BAZUCA', impactPos: [x, 2, 0] });
    await sleep(350);
    assert.equal(hb.length, 3, `detonações aceitas na vítima: ${hb.length} (esperado 1 + 2)`);
    // 2,6 s depois volta uma ficha
    await sleep(2700);
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 60, kind: 'BAZUCA', impactPos: [4.5, 2, 0] });
    await sleep(300);
    assert.equal(hb.length, 4, 'a ficha não voltou depois de 2,6 s');
  });

  it('lataria: o mesmo balde do jogador, e a mesma detonação vale uma vez por veículo', async t => {
    const { clients, srv } = await playing(t, 2);
    const [a, b] = clients;
    const olho = await connect(srv.port);   // o init da partida em curso traz a frota
    t.after(() => olho.s.close());
    const v = (olho.init.veiculos || []).find(x => x.tipo === 'caminhao') || (olho.init.veiculos || [])[0];
    assert.ok(v && Array.isArray(v.pos), `init sem veículos: ${JSON.stringify(olho.init.veiculos)}`);
    const junto = dx => [v.pos[0] + dx, v.pos[1] + 1, v.pos[2]];
    a.s.emit('state', { pos: junto(20), rotY: 0 });
    b.s.emit('state', { pos: junto(4), rotY: 0 });
    await sleep(250);
    const hp = collect(b.s, 'vehicleHp'), hb = collect(b.s, 'youWereHit');
    // UMA detonação: o veículo e o jogador ao lado com uma ficha; repetida no veículo, recusada
    a.s.emit('vehicleBlast', { v: v.v, dmg: 20, kind: 'BAZUCA', impactPos: junto(2) });
    a.s.emit('explosionHit', { targetId: b.init.id, dmg: 20, kind: 'BAZUCA', impactPos: junto(2) });
    a.s.emit('vehicleBlast', { v: v.v, dmg: 20, kind: 'BAZUCA', impactPos: junto(2) });
    await sleep(350);
    assert.equal(hp.length, 1, `a mesma detonação contou ${hp.length} vezes no veículo`);
    assert.equal(hb.length, 1);
    // as duas fichas que sobraram vão em jogador; a lataria fica sem nenhuma
    for (const x of [5, 6]) a.s.emit('explosionHit', { targetId: b.init.id, dmg: 20, kind: 'BAZUCA', impactPos: junto(x) });
    await sleep(300);
    a.s.emit('vehicleBlast', { v: v.v, dmg: 20, kind: 'BAZUCA', impactPos: junto(-2) });
    await sleep(300);
    assert.equal(hb.length, 3);
    assert.equal(hp.length, 1, 'balde vazio e a lataria levou o foguete');
  });

  it('golem: o foguete com o ponto da explosão tira até 600; sem ele, 150', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    await posicionar(a, b, 0, 6);
    const hp = collect(b.s, 'bossHp');
    a.s.emit('bossHit', { dmg: 9999 });
    await sleep(250);
    a.s.emit('bossHit', { dmg: 9999, kind: 'BAZUCA', impactPos: [3, 2, 0] });
    await sleep(250);
    a.s.emit('bossHit', { dmg: 9999, kind: 'BAZUCA', impactPos: [999, 2, 0] });   // longe demais de quem atirou: teto de sempre
    await sleep(250);
    assert.ok(hp.length >= 3, `bossHp: ${JSON.stringify(hp)}`);
    const max = hp[0].max, perdas = hp.map((h, i) => (i ? hp[i - 1].hp : max) - h.hp);
    assert.deepEqual(perdas.slice(0, 3), [150, 600, 150]);
  });
});
