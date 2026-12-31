/* ================================================================
   QA — protocolo dedicado de dano explosivo no BR (explosionHit).
   Antes, granada/bazuca viajavam por shotHit com a arma EQUIPADA e a
   posição do atirador: granada com FACA era rejeitada pelo alcance de
   4 m e a vítima checava cobertura do atirador (falso bloqueio).
   O evento de destruição da cidade (MÍSSEIS/cause "city") é do
   SERVIDOR e nunca entra por este canal — cliente não forja mísseis.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

/* o preparo (servidor por caso, jogadores, partida) mora em test/helpers/servidor-socket.js */
const { once, ack, sleep, collect, playing, posicionar } = require('./helpers/servidor-socket.js');

describe('Explosivos — protocolo dedicado (explosionHit)', () => {
  it('dada granada com FACA equipada, então o splash fere além do alcance corpo a corpo', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    await posicionar(a, b, 0, 30);
    const hit = once(b.s, 'youWereHit');
    a.s.emit('explosionHit', {
      targetId: b.init.id, dmg: 80, kind: 'GRANADA', impactPos: [28, 2, 0],
    });
    const d = await hit;
    assert.equal(d.dmg, 80);
    assert.equal(d.weapon, 'GRANADA', 'feed deve mostrar a granada, não a arma equipada');
    assert.deepEqual(d.fromPos, [28, 2, 0], 'cobertura da vítima deve partir do IMPACTO');
    assert.equal(d.shooterId, a.init.id, 'kill de explosivo continua creditada ao atirador');
  });

  it('dada bazuca de longo alcance, então o impacto distante do atirador é aceito', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    await posicionar(a, b, 0, 252);
    const hit = once(b.s, 'youWereHit');
    a.s.emit('explosionHit', {
      targetId: b.init.id, dmg: 60, kind: 'BAZUCA', impactPos: [250, 2, 0],
    });
    const d = await hit;
    assert.equal(d.weapon, 'BAZUCA');
  });

  it('dada vítima fora do raio do splash, então o servidor rejeita o dano', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    await posicionar(a, b, 0, 30);
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('explosionHit', {
      targetId: b.init.id, dmg: 80, kind: 'GRANADA', impactPos: [0, 2, 0],
    });
    await sleep(350);
    assert.equal(hits.length, 0, 'splash feriu a 30m do impacto');
  });

  it('dado impacto de granada forjado longe do atirador, então o servidor rejeita', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    await posicionar(a, b, 0, 200);
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('explosionHit', {
      targetId: b.init.id, dmg: 80, kind: 'GRANADA', impactPos: [200, 2, 0],
    });
    await sleep(350);
    assert.equal(hits.length, 0, 'granada "voou" 200m');
  });

  it('dado tipo desconhecido (ex.: MÍSSEIS do evento da cidade), então o servidor rejeita', async t => {
    const { clients } = await playing(t, 2);
    const [a, b] = clients;
    await posicionar(a, b, 0, 5);
    const hits = collect(b.s, 'youWereHit');
    for (const kind of ['MÍSSEIS', 'city', 'NUKE', '', null]) {
      a.s.emit('explosionHit', { targetId: b.init.id, dmg: 80, kind, impactPos: [4, 2, 0] });
    }
    await sleep(350);
    assert.equal(hits.length, 0, 'cliente forjou explosão que não é granada/bazuca');
  });

  /* "dano explosivo acima do teto → 130" é cobrado em test/bazuca-servidor.test.js
     ("o foguete tira até 200; a granada continua em 130"), junto com o teto do
     foguete: o teto da granada em 140, ou a granada com o teto do foguete,
     reprovam os dois casos; o foguete com o teto da granada só o de lá via. */

  it('dado atirador morto, então a explosão dele é ignorada', async t => {
    const { clients } = await playing(t, 3);
    const [a, b] = clients;
    await posicionar(a, b, 0, 6);
    await ack(a.s, 'died', {});
    const hits = collect(b.s, 'youWereHit');
    a.s.emit('explosionHit', {
      targetId: b.init.id, dmg: 80, kind: 'GRANADA', impactPos: [5, 2, 0],
    });
    await sleep(350);
    assert.equal(hits.length, 0, 'morto explodiu granada');
  });
});
