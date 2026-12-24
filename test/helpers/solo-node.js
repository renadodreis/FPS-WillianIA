/* ================================================================
   O SOLO INTEIRO EM NODE: relevo, paredes, árvores e pedras de verdade (as
   mesmas fontes do cliente) e os módulos de inimigo de verdade, sem página.
   Dez minutos de jogo rodam em segundos, então ritmo, percurso e amontoado se
   medem em TEMPO DE JOGO, sem o relógio da máquina no meio.
   ================================================================ */
'use strict';
const { mundoReal, comEstruturas, importar } = require('./pve-mundo');
const Bots = require('../../scripts/bots.js');

const lcg = s0 => { let s = s0 >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
const _obst = new Map();
/* as árvores e pedras entram na MESMA grade do cliente (`addObstacle`, js/terrain.js) */
async function obstaculosDe(semente, t, plano) {
  if (!_obst.has(semente)) {
    const { solidos } = await Bots.createBotObstacles(semente, t, plano);
    for (const { x, z, r, ...meta } of solidos) t.addObstacle(x, z, r, meta);
    _obst.set(semente, { solidos, perto: t.obstaclesNear });
  }
  return _obst.get(semente);
}

/* Node não tem página: o GLB do esqueleto falha (assíncrono) e o corpo fica sem
   malha. `modelReady` à mão deixa-o vivo; a 1ª atualização o põe em casa */
function esqueletosSemMalha(THREE, criar) {
  THREE.DefaultLoadingManager.setURLModifier(() => 'data:application/octet-stream;base64,');
  try { const S = criar(); S.modelReady = true; return S; } finally { THREE.DefaultLoadingManager.setURLModifier(undefined); }
}

async function criarSolo({ semente = 424242, sorteio = 7, noite = 0, inimigos = 12, camps = true } = {}) {
  const THREE = await import('three');
  const U = await importar('utils.js');
  const { t, mundo, paredes } = await mundoReal(semente);
  const S = await comEstruturas(paredes);
  S.sites = mundo.plano.sites; S.baseSites = mundo.plano.bases.map(b => ({ x: b.cx ?? b.x, z: b.cz ?? b.z }));
  if (camps) S.enemyCamps = mundo.plano.campsNexus.map(c => ({ ...c }))
    .concat(...mundo.plano.bases.map(b => b.guardas.map(g => ({ x: g.x, z: g.z, army: true }))));
  const obst = await obstaculosDe(semente, t, mundo.plano);
  const prng = lcg(sorteio);
  const rand = (a = 1, b) => (b === undefined ? prng() * a : a + prng() * (b - a));
  const player = { pos: new THREE.Vector3(0, t.heightAt(0, 0), 0), vel: new THREE.Vector3(), dead: false, crouchT: 0,
    health: 100, maxHealth: 100, armor: 0, armorMax: 50 };
  const state = { flying: false, driving: false, started: true, gameTime: 0 }, golpes = [], caidos = [], extraTargets = [], abates = [];
  const lastShotInfo = { pos: new THREE.Vector3(), t: -99 };
  const Pickups = { drop: (p, a) => caidos.push({ x: p.x, z: p.z, a }), spawn: (p, tipo) => caidos.push({ x: p.x, z: p.z, tipo }) };
  const mudo = new Proxy({}, { get: () => () => {} });
  const scene = new THREE.Scene();
  const Env = { nightK: noite };
  const comum = { CFG: { ENEMY_COUNT: inimigos, WORLD_SIZE: 1100, VIEW_DIST: 420 }, clamp: U.clamp, lerp: U.lerp, damp: U.damp, rand, TAU: U.TAU,
    _v1: U._v1, _v2: U._v2, _v3: U._v3, heightAt: t.heightAt, groundAt: (x, z) => t.heightAt(x, z), retaNoRelevo: t.retaNoRelevo || null,
    slopeAt: t.slopeAt, terrainNormal: (x, z, o) => o.set(0, 1, 0), WATER_LEVEL: t.WATER_LEVEL, obstaclesNear: obst.perto,
    SFX: mudo, FX: mudo, scene, csmMat: m => m, Structures: S, addScore() {}, addKillFeed: m => abates.push(m), player,
    playerDamage(d, de, causa) { golpes.push({ d, t: state.gameTime, causa: causa && causa.type }); player.health -= d; },
    addTrauma() {}, Car: { speedKmh: () => 0, group: { position: new THREE.Vector3(1e6, 0, 1e6) } }, Pickups,
    knuckleMat: new THREE.MeshStandardMaterial(), lastShotInfo, Chars: null, state, extraTargets, Env, MFlags: {}, worldSeed: semente };
  const { createEnemies } = await importar('enemies.js');
  const { createSkeletons } = await importar('skeletons.js');
  const { createNight } = await importar('night.js');
  const Enemies = createEnemies(comum), Night = createNight(comum);
  const warn = console.warn; console.warn = () => {};      // o aviso do GLB que não existe aqui
  const Skeletons = esqueletosSemMalha(THREE, () => createSkeletons(comum));
  setTimeout(() => { console.warn = warn; }, 50);
  return { THREE, U, t, mundo, S, obst, player, state, Env, Enemies, Night, Skeletons, golpes, caidos, abates, lastShotInfo, comum, rand,
    passo(dt) {
      state.gameTime += dt; const g = state.gameTime;
      Enemies.update(dt, g); Skeletons.update(dt, g); Night.update(dt, g);
    } };
}
module.exports = { criarSolo, esqueletosSemMalha, lcg };
