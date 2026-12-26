/* ================================================================
   A VIDA DO COLOSSO, DO VISITANTE E DO GOLEM NO HEADSET (js/xr/xrbarra.js), em Node.

   Lá a barra da página não existe, e a deles só existia nela. A régua são os corpos de
   verdade, vértice por vértice (os chifres do Colosso passam meio metro das esferas de
   acerto dele, e a primeira altura escolhida pelas esferas cruzava os dois), e o ângulo
   que a barra ocupa no olho.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { criarPalco } = require('./helpers/inimigo-node');
const { importar } = require('./helpers/pve-mundo');

describe('a barra de vida dos chefes grandes no headset', () => {
  let T, B, barra; const chefes = [];
  before(async () => {
    const P = await criarPalco(), U = await importar('utils.js'), nada = () => {}, mudo = new Proxy({}, { get: () => nada }); T = P.THREE;
    const player = { pos: new T.Vector3(), vel: new T.Vector3(), dead: false }, S = { segBlocked: () => false, rayHit: () => Infinity, collide: nada, walls: [], FORT_POS: { x: 0, z: 0 }, castle: null };
    const caixa = { registrar: c => chefes.push(c) };
    const comum = { clamp: U.clamp, damp: U.damp, lerp: U.lerp, rand: (a = 1, b) => (b === undefined ? a : (a + b) / 2), TAU: U.TAU, _v1: U._v1, _v2: U._v2, heightAt: () => 0, groundAt: () => 0, slopeAt: () => 0, biomeAt: () => -1, WATER_LEVEL: -50, CITY: { x: 9999, z: 9999 }, SFX: mudo, FX: mudo, scene: P.scene, csmMat: m => m,
      addScore: nada, addKillFeed: nada, showBanner: nada, player, playerDamage: nada, addTrauma: nada, Bosses: [], Pickups: mudo, MFlags: {}, setTimeScale: nada, Structures: S, state: { gameTime: 0 }, extraTargets: [], obstaclesNear: () => [], ui: null, Chars: null, barra: caixa };
    const boss = (await importar('boss.js')).createBoss(comum), alien = (await importar('alien.js')).createAlien(comum), golem = (await importar('golem.js')).criarGolem({ THREE: T, scene: P.scene, heightAt: () => 0 });
    caixa.registrar({ id: 'golem', vida: () => 300, max: () => 1200, pos: () => golem.group.position }); boss.state.hp = boss.state.hpMax * 0.6; alien.state.hp = alien.state.hpMax;
    /* até onde vai o desenho, em luta: o Visitante é um GLB, que em Node não abre, e vale a esfera da cabeça */
    const v = new T.Vector3(), malhas = g => { let m = 0; g.updateMatrixWorld(true); g.traverse(o => { const a = o.isMesh && o.geometry.attributes.position; if (a) for (let i = 0; i < a.count; i++) m = Math.max(m, v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).y - g.position.y); }); return m; };
    let braco = 0; for (let i = 0; i < 240; i++) { if (i === 120) golem.bater(); golem.passo(1 / 60, { murroEm: i < 120 ? 0.3 : 9 }); if (i % 5 === 0) for (const q of P.desenho(golem.corpo).v) braco = Math.max(braco, q.y); }
    const topos = { colosso: malhas(boss.group), visitante: Math.max(...alien.hitSpheres().map(e => e.c.y + e.r)), golem: braco }; for (const c of chefes) c.topo = topos[c.id];
    B = await importar('xr/xrbarra.js'); barra = B.criarBarraNoMundo({ scene: P.scene });
  });
  const peca = i => { const m = new T.Matrix4(), p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); barra.malha.getMatrixAt(i, m); m.decompose(p, q, s); return { p, s, x: new T.Vector3().setFromMatrixColumn(m, 0).normalize() }; };

  it('fica acima da cabeça, com 6° ou mais de largura, e mostra quanto resta', t => {
    assert.deepEqual(chefes.map(c => c.id).sort(), Object.keys(B.ALTO).sort());
    for (const c of chefes) for (const d of [5, 9, 20, 60]) {   // a matriz é float32: a 300 m da origem o lugar arredonda 0,02 mm
      const pe = c.pos(), olho = new T.Vector3(pe.x + d * 0.6, pe.y + 1.62, pe.z + d * 0.8); barra.update(c, olho); const [fundo, resta] = [peca(0), peca(1)], topo = c.topo;
      assert.ok(barra.malha.visible && barra.onde().distanceTo(fundo.p) < 1e-4 && fundo.p.y - fundo.s.y / 2 > topo, `${c.id} a ${d} m: barra a ${fundo.p.y} m, desenho até ${topo.toFixed(2)} m`);
      const graus = 2 * Math.atan(fundo.s.x / 2 / fundo.p.distanceTo(olho)) * 180 / Math.PI; assert.ok(graus > 5.9 && graus < 12, `${c.id} a ${d} m: ${graus.toFixed(1)}°`);
      assert.ok(Math.abs(resta.s.x / fundo.s.x * 0.94 / 0.9 - c.vida() / c.max()) < 0.01, 'a parte cheia não é a vida que resta');
      const ponta = q => q.p.dot(q.x) - q.s.x / 2; assert.ok(ponta(resta) - ponta(fundo) > 0 && ponta(resta) - ponta(fundo) < 0.04 * fundo.s.x, 'o que resta não está colado à esquerda');
      if (d === 20) t.diagnostic(`${c.id}: desenho até ${topo.toFixed(2)} m, barra a ${fundo.p.y.toFixed(2)} m; a 20 m ela tem ${graus.toFixed(1)}°`);
    }
  });
  it('sem chefe acordado, ou com o dono do morro, que tem a dele, ela some', () => {
    const olho = new T.Vector3(3, 1.6, 9); barra.update(chefes[0], olho); assert.ok(barra.onde());
    for (const c of [null, { ...chefes[0], id: 'favela' }]) { barra.update(c, olho); assert.equal(barra.onde(), null); assert.equal(barra.malha.visible, false); }
  });
});
