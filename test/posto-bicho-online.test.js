/* ================================================================
   A BOMBA DO POSTO QUE O SERVIDOR ESTOURA FERE O BICHO DESTA TELA (partida online, laço real).

   Online o dano da bomba em jogador e veículo é do servidor (`bombaEstourou`); bicho, inimigo e chefe
   só existem na tela de cada um, e o cliente só desenhava o estouro: o cachorro do posto, encostado
   na bomba, saía com a vida cheia (45 → 45, medido), e no solo a mesma bomba o mata (45 → −163).
   Na partida online não há inimigo comum vivo (o `Enemies.update` não roda no BR: 0 a 60 m da
   bomba), mas o cachorro do posto está lá (a 13 m dela, com os animais ligados, o padrão da sala).

   Âncora: a vida do bicho que o jogo guarda, e a bomba estourada pelo servidor (o host por socket
   atira nela pelo `vehicleHit`, como qualquer jogador). Porta 4652 (deslocada por QA_PORTAS).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));

describe('a bomba do posto online e o bicho desta tela', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h, host;
  before(async () => {
    h = await bootGame({ port: 4652, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300', FLY_TIME: '40' } });
    host = await startBRMatch(h, { flags: { cidade: false, golem: false, animais: true, alien: false, ciclo: 'dia' } });
  });
  after(async () => { if (host) host.close(); if (h) await h.close(); });

  it('o cachorro a 1,6 m da bomba morre quando o servidor a estoura, e o que está a 12 m não', async t => {
    const b0 = await h.play(() => { const b = window.__game.Posto.bombas[0]; return { x: b.x, y: b.y, z: b.z }; });
    const cena = await h.play(b => {
      const G = window.__game, caes = G.extraTargets.filter(a => a.especie === 'cachorro' && a.alive && a.enabled);
      if (caes.length < 2) return { caes: caes.length };
      caes.sort((p, q) => Math.hypot(p.pos().x - b.x, p.pos().z - b.z) - Math.hypot(q.pos().x - b.x, q.pos().z - b.z));
      const [perto, longe] = caes, onde = (a, dx) => { a.pausa = 1e9; a.group.position.set(b.x + dx, window.__MP.groundAt(b.x + dx, b.z, b.y + 1), b.z); };
      onde(perto, 1.6);
      onde(longe, -12);   // fora do raio da bomba (9 m, js/explosivo.js POSTO)
      window.__caes = [perto, longe];
      return { caes: caes.length, vida: [perto.hp, longe.hp], longe: Math.hypot(longe.pos().x - b.x, longe.pos().z - b.z) };
    }, b0);
    assert.ok(cena.caes >= 2, `cenário: ${cena.caes} cachorros vivos na partida`);
    // o host atira na bomba de 20 m, pelo caminho de qualquer jogador (as travas do servidor valem)
    const de = [b0.x, b0.y + 0.1, b0.z - 20];
    const t0 = Date.now(); while (Date.now() - t0 < 1300) { host.emit('state', { pos: de, rotY: 0, heldWeapon: 'FUZIL' }); await sleep(50); }
    for (let i = 0; i < 9; i++) { host.emit('vehicleHit', { bomba: 0, dmg: 26, weapon: 'FUZIL', fromPos: de }); await sleep(120); }
    await h.page.waitForFunction('window.__game.Posto.bombas[0].estourou', { timeout: 8000, polling: 50 });
    await sleep(400);
    const fim = await h.play(() => window.__caes.map(a => ({ hp: a.hp, vivo: a.alive })));
    t.diagnostic(`cachorro a 1,6 m: ${cena.vida[0]} → ${fim[0].hp}; a ${cena.longe.toFixed(1)} m: ${cena.vida[1]} → ${fim[1].hp}`);
    assert.equal(fim[0].vivo, false, `o cachorro encostado na bomba saiu com ${fim[0].hp} de vida`);
    assert.equal(fim[1].hp, cena.vida[1], 'o estouro feriu o cachorro a 12 m');
  });
});
