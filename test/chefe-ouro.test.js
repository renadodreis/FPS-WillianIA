/* ================================================================
   O FUZIL DE OURO (js/fuzildeouro.js), o troféu do dono do morro.

   O dono pediu arma dourada como prêmio. Ela é o fuzil do jogador com outra pele, pente e
   dano: aqui se mede que a malha fica mesmo dourada (em área de triângulo, não na lista de
   materiais), que nada dela muda de forma, que o que está no chão chega à mão de quem passa
   perto, demora ou vai embora, e que na partida online o fuzil volta a ser o de fábrica.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { importar } = require('./helpers/pve-mundo');
const { fuzilDoJogador } = require('./helpers/luta-chefe');

/* quanto da ÁREA da malha é ouro: metal de verdade, e mais vermelho que verde que azul */
function douradoEm(meshes) {
  let ouro = 0, tudo = 0;
  for (const { geometry: g } of meshes) {
    const p = g.attributes.position.array, c = g.attributes.color.array, a = g.attributes.aAcab.array;
    for (let i = 0; i < p.length; i += 9) {
      const u = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], v = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
      const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; tudo += area;
      if (a[i] > 0.8 && c[i] > 0.4 && c[i] > 1.3 * c[i + 1] && c[i + 1] > 2 * c[i + 2]) ouro += area;
    }
  }
  return ouro / tudo;
}
const malhas = o => { const m = []; o.traverse(q => { if (q.isMesh) m.push(q); }); return m; };
const retrato = ms => ms.map(m => Object.fromEntries(Object.entries(m.geometry.attributes).map(([k, a]) => [k, a.array.slice()])));

async function palco() {
  const THREE = await import('three'), { criarFuzilDeOuro, ...M } = await importar('fuzildeouro.js'), scene = new THREE.Scene();
  const arma = { name: 'FUZIL "VAGALUME"', magSize: 30, mag: 12, reserve: 60, dmg: 30, group: await fuzilDoJogador() }, V = { farois: [], ganhos: [], avisos: [], hud: 0 };
  const F = criarFuzilDeOuro({ arma, scene, farol: (k, p) => V.farois.push(p), ganhar: l => V.ganhos.push(l.map(([, n, diz]) => diz(n))), avisar: a => V.avisos.push(a), atualizar: () => V.hud++ });
  const player = { pos: new THREE.Vector3(0, 0, 0), dead: false }, passa = (s, voando) => { for (let i = 0; i < s * 60 && F.noChao; i++) F.update(1 / 60, player, voando); };
  return { THREE, scene, arma, F, V, M, player, passa };
}

describe('O fuzil de ouro', () => {
  it('na mão fica dourado, sem mudar de forma, com 45 no pente e 36 de dano; fora do solo volta igual ao de fábrica', async () => {
    const { arma, F, M, player, passa } = await palco(), ms = malhas(arma.group), antes = retrato(ms);
    assert.ok(douradoEm(ms) < 0.01); F.largar({ x: 1, y: 0, z: 0 }); assert.ok(douradoEm(ms) < 0.01, 'dourou antes de pegar'); player.pos.set(1, 0, 0); passa(3);
    assert.ok(F.tem); const parte = douradoEm(ms); assert.ok(parte > 0.45 && parte < 0.65, `${(parte * 100).toFixed(0)} % da área em ouro`);
    ms.forEach((m, i) => { for (const k of ['position', 'normal', 'aQuina', 'aSulco']) assert.deepEqual(m.geometry.attributes[k].array, antes[i][k], 'mudou a forma'); });
    assert.deepEqual([arma.name, arma.magSize, arma.mag, arma.dmg, arma.reserve], [M.NOME, 45, 45, 36, 150]);
    F.vestir(false); assert.deepEqual([arma.name, arma.magSize, arma.mag, arma.dmg, arma.reserve], ['FUZIL "VAGALUME"', 30, 30, 30, 165], 'na partida online o dano e o pente são os de todos');
    assert.deepEqual(retrato(ms), antes);
    F.vestir(true); assert.equal(arma.dmg, 36); assert.ok(douradoEm(ms) > 0.45);
    /* do solo à partida online sem recarregar a página: o br-game.js tranca, zera a reserva e enche o pente, e só depois o fuzil troca de pele */
    Object.assign(arma, { locked: true, reserve: 0, mag: arma.magSize }); F.vestir(false); assert.deepEqual([arma.mag, arma.reserve], [30, 0], 'começa a partida online com bala que ninguém mais tem');
  });

  it('no chão é uma malha só, dourada, com facho; voa para quem chega perto, e não para quem passa longe ou voando', async () => {
    const { scene, F, V, player, passa } = await palco(); player.pos.set(6, 0, 0); F.largar({ x: 0, y: 2, z: 0 }); player.pos.y = 2;
    assert.equal(scene.children.length, 1); assert.ok(F.malha.visible && douradoEm([F.malha]) > 0.45); assert.deepEqual(V.farois, [{ x: 0, y: 2, z: 0 }]);
    passa(3); assert.ok(F.noChao, 'pegou a 6 m'); assert.ok(F.malha.position.y > 2.8 && F.malha.position.y < 3.1, 'no piso');
    player.pos.x = 2; passa(2, true); assert.ok(F.noChao, 'pegou do helicóptero');
    passa(1.5); assert.ok(!F.noChao && F.tem && !F.malha.visible); assert.equal(V.farois.at(-1), null, 'o facho ficou aceso');
    assert.ok(V.avisos.some(a => a.titulo === 'FUZIL DE OURO' && /45/.test(a.sub))); assert.deepEqual(V.ganhos, [['FUZIL DE OURO', '+90 munição']]); assert.ok(V.hud > 0);
  });

  it('não se perde: quem demora recebe em 14 s, quem foi embora em 4; morto, espera', async () => {
    for (const [x, morto, deve] of [[10, false, 14], [60, false, 4], [10, true, Infinity]]) {
      const { F, player } = await palco(); player.pos.set(x, 0, 0); player.dead = morto; F.largar({ x: 0, y: 0, z: 0 }); let t = 0;
      while (F.noChao && t < 30) { F.update(1 / 60, player); t += 1 / 60; }
      if (deve === Infinity) assert.ok(F.noChao && !F.tem, 'morto recebeu'); else assert.ok(F.tem && Math.abs(t - deve) < 0.2, `a ${x} m levou ${t.toFixed(1)} s`);
    }
  });

  it('JOGAR DE NOVO limpa o chão e deixa o troféu, de pente cheio; o segundo vira munição', async () => {
    const { arma, F, V, player, passa } = await palco(); F.largar({ x: 0, y: 0, z: 0 }); passa(3); arma.mag = 30;      // o game.js repõe o pente do começo, que era de 30
    F.recomecar(); assert.ok(F.tem && arma.mag === 45 && arma.dmg === 36);
    const n = arma.reserve; F.largar({ x: 9, y: 0, z: 0 }); F.recomecar(); assert.ok(!F.noChao && !F.malha.visible && arma.reserve === n, 'sobrou da partida anterior');
    F.largar({ x: 0, y: 0, z: 0 }); passa(3); assert.equal(arma.reserve, n + 90); assert.equal(V.avisos.length, 1, 'avisou arma nova duas vezes'); assert.equal(player.dead, false);
  });
});
