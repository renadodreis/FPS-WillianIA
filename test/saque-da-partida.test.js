/* ================================================================
   O QUE SAI DO BAÚ E DO ESPÓLIO, na partida online: entra na bolsa e o cartão diz
   só o que entrou (criarSaque, js/bausdapartida.js). Node puro.

   A régua é a bolsa antes e depois; o cartão é conferido contra ela.
   No jogo de verdade, pelo teclado e lendo o HUD: test/br-saque.test.js.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

describe('Saque da partida online', () => {
  let criarSaque;
  before(async () => { ({ criarSaque } = await import(pathToFileURL(path.join(__dirname, '..', 'js', 'bausdapartida.js')).href)); });

  /* quem nasce de faca, como no BR: oito armas trancadas menos a 5 */
  function mundo({ kits = 0, granadas = 0, colete = 0, vida = 100, armas = [] } = {}) {
    const arsenal = ['FUZIL', 'ESCOPETA', 'DMR', 'BAZUCA', 'PLASMA', 'FACA', 'AGULHA', 'RAJADA'].map((name, i) => ({ name, melee: i === 5, locked: i !== 5 && !armas.includes(i), magSize: 30, mag: 30, reserve: 0 }));
    const inventory = { medkits: kits, medkitsMax: 3, nades: granadas, nadesMax: 5 }, player = { health: vida, maxHealth: 100, armor: colete, armorMax: 50, healPool: 0 };
    let mao = arsenal[armas.length ? armas[0] : 5];
    const s = criarSaque({ arsenal, inventory, player, armaNaMao: () => mao, equipar: i => { mao = arsenal[i]; } });
    return { arsenal, inventory, player, s, mao: () => mao.name, balas: () => arsenal.reduce((n, a) => n + a.reserve, 0) };
  }
  const txt = r => r.cartoes.map(c => c.txt).join(' | ');

  it('o baú do golem diz +50 a quem só veste 50, e não os 100 que vêm nele', () => {
    const w = mundo(), r = w.s.receber([{ type: 'weapon', rarity: 'lendário', weapon: 4, ammo: 160 }, { type: 'armor', amount: 100 }, { type: 'med' }, { type: 'med' }]);
    console.log('      ' + txt(r) + '  //  ' + r.resumo);
    assert.equal(w.player.armor, 50); assert.match(txt(r), /\+50 armadura/); assert.ok(!/100/.test(txt(r) + r.resumo), 'o cartão promete o dobro do que entrou');
    assert.equal(w.inventory.medkits, 2); assert.match(txt(r), /2 kits médicos/);
    assert.deepEqual([w.mao(), w.arsenal[4].locked, w.arsenal[4].reserve], ['PLASMA', false, 160]);
    assert.equal(r.resumo, 'PLASMA · +50 armadura · 2 kits');
  });

  it('com colete a 30, diz +20; cheio, diz que está cheio e não conta no headset', () => {
    const w = mundo({ colete: 30 });
    assert.match(txt(w.s.receber([{ type: 'armor', amount: 50 }])), /\+20 armadura/); assert.equal(w.player.armor, 50);
    const r = w.s.receber([{ type: 'armor', amount: 50 }]); assert.match(txt(r), /armadura cheia/); assert.equal(r.resumo, '');
  });

  it('a munição achada de faca na mão vai com a primeira arma (sumia)', () => {
    const w = mundo(), a = w.s.receber([{ type: 'ammo', amount: 64 }]);
    assert.match(txt(a), /\+64 munição para a primeira arma/); assert.equal(w.balas(), 0); assert.equal(w.s.guardada, 64);
    const b = w.s.receber([{ type: 'weapon', weapon: 0, ammo: 90, rarity: 'raro' }]);
    assert.equal(w.arsenal[0].reserve, 154, 'as 64 balas não chegaram à arma'); assert.match(txt(b), /\+64 munição/); assert.equal(w.s.guardada, 0);
  });

  it('de faca na mão, a munição que já espera não é contada de novo a cada baú (o segundo colete repetia "+24 munição")', () => {
    const w = mundo(), diz = l => txt(w.s.receber(l));
    assert.match(diz([{ type: 'ammo', amount: 24 }]), /\+24 munição para a primeira arma/);
    assert.equal(diz([{ type: 'armor', amount: 50 }]), '🛡 +50 armadura'); assert.equal(diz([{ type: 'ammo', amount: 40 }]), '📦 +40 munição para a primeira arma');
    assert.equal(w.s.guardada, 64); w.s.receber([{ type: 'weapon', weapon: 0, ammo: 50 }]); assert.equal(w.arsenal[0].reserve, 114);
  });

  it('kit e granada que não cabem não são prometidos; ferido, o kit vira vida', () => {
    const w = mundo({ kits: 3, granadas: 5 }), r = w.s.receber([{ type: 'med' }, { type: 'nade' }]);
    assert.deepEqual([w.inventory.medkits, w.inventory.nades, w.player.healPool], [3, 5, 0]);
    assert.match(txt(r), /kits cheios 3\/3/); assert.match(txt(r), /granadas cheias 5\/5/); assert.equal(r.resumo, '');
    const f = mundo({ kits: 3, vida: 40 }), q = f.s.receber([{ type: 'med' }]);
    assert.equal(f.player.healPool, 30); assert.match(txt(q), /\+ vida/);
    const g = mundo({ granadas: 4 }), p = g.s.receber([{ type: 'nade' }, { type: 'nade' }]); assert.equal(g.inventory.nades, 5); assert.match(txt(p), /\+ granada$/);
  });

  it('a arma que já se tem vira munição dela, e o cartão diz isso', () => {
    const w = mundo({ armas: [0] }), r = w.s.receber([{ type: 'weapon', weapon: 0, ammo: 90, rarity: 'raro' }]);
    assert.equal(w.arsenal[0].reserve, 90); assert.equal(txt(r), '📦 +90 munição · FUZIL'); assert.equal(r.resumo, '+90 munição');
  });

  it('o espólio de quem tinha tudo cabe nas duas linhas do headset (26 letras cada)', () => {
    const w = mundo(), r = w.s.receber([0, 1, 2, 6, 7].map(weapon => ({ type: 'weapon', weapon, ammo: 90 })).concat([{ type: 'ammo', amount: 60 }, { type: 'armor', amount: 50 }, { type: 'med' }]));
    console.log('      ' + r.resumo);
    assert.ok([0, 1, 2, 6, 7].every(i => !w.arsenal[i].locked), 'arma do espólio que não abriu'); assert.match(r.resumo, /^5 armas/); assert.ok(r.resumo.length <= 54, `${r.resumo.length} letras`);
  });

  it('são no máximo cinco cartões, com as armas no primeiro: é o que a tela guarda', () => {
    const tudo = [0, 1, 2, 3, 4, 6, 7].map(weapon => ({ type: 'weapon', weapon, ammo: 90 })).concat(['ammo', 'armor', 'med', 'med', 'med', 'med', 'nade'].map(type => ({ type })));
    for (const armas of [[], [0], [0, 1, 2, 3, 4, 6]]) {
      const w = mundo({ armas, vida: 60 }), antes = w.balas(), r = w.s.receber(tudo); console.log('      ' + txt(r));
      assert.ok(r.cartoes.length <= 5, `${r.cartoes.length} cartões`); if (armas.length < 6) assert.match(r.cartoes[0].txt, /^🔫 .*BAZUCA/);
      assert.equal(w.balas() - antes, 7 * 90 + 30); assert.deepEqual([w.inventory.medkits, w.player.healPool, w.player.armor, w.inventory.nades], [3, 30, 50, 1]);
    }
  });

  /* No headset o baú é desenhado duas vezes e fica fora do lote do cenário: até 14 deles à vista a 260 m eram 56 comandos, 1,5 ms do quadro */
  it('longe, o baú sai do desenho: a 260 m na tela, a 120 m no headset', async () => {
    const { criarBausDaPartida } = await import(pathToFileURL(path.join(__dirname, '..', 'js', 'bausdapartida.js')).href), { Scene } = await import('three');
    let xr = false; const B = criarBausDaPartida({ scene: new Scene(), csmMat: m => m, groundAt: () => 0, emXR: () => xr });
    B.montar([100, 150, 280].map(x => ({ key: 'b' + x, x, y: 0, z: 0, ry: 0 })));
    const vistos = () => { B.ver({ x: 0, y: 0, z: 0 }); return B.lista.map(b => b.g.visible); };
    assert.deepEqual(vistos(), [true, true, false]); xr = true; assert.deepEqual(vistos(), [true, false, false]); xr = false; assert.deepEqual(vistos(), [true, true, false]);
  });
});
