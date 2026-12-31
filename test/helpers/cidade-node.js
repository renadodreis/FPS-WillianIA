/* ================================================================
   A CIDADE VIVA EM NODE: relevo, pisos, paredes, árvores e pedras de verdade
   (as mesmas fontes do cliente: js/terrain.js `groundAt` com as plataformas que
   o game.js empilha, js/paredes.js, js/obstaculos.js), os civis de verdade
   (js/civis.js), o procurado e a patrulha. Relógio de jogo; o teste dirige o
   jogador, o tiro e o carro.
   ================================================================ */
'use strict';
const { importar, comEstruturas } = require('./pve-mundo');
const { cabeNoPainel } = require('./morro-node');
const Bots = require('../../scripts/bots.js');

const mundos = new Map();
async function cidadeReal(semente = 424242) {
  if (!mundos.has(semente)) mundos.set(semente, (async () => {
    const [Par, Castelo, Torre, Paradas, Estrada, Favela] = await Promise.all(['paredes', 'castle', 'watchtower', 'paradas', 'estrada', 'favela'].map(n => importar(n + '.js')));
    const t = await Bots.createBotTerrain(semente);
    const mundo = Par.construirMundoSolido({ worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
    const { plano: lugares, cidade } = mundo, pista = Estrada.pistaDoRelevo(t.heightAt), morro = Favela.montadaDe(t.heightAt);
    /* o que se pisa: a mesma lista que scripts/bots.js (createBotBody) empilha, como o cliente */
    const topo = v => ({ x0: v.x - v.w / 2, x1: v.x + v.w / 2, z0: v.z - v.d / 2, z1: v.z + v.d / 2, y: v.y + v.h / 2, city: true });
    t.platforms.push(...Castelo.castleGeometry({ center: lugares.forte, heightAt: t.heightAt }).walkSurfaces, ...lugares.torres.flatMap(o => Torre.towerPlatforms(o.x, o.z, o.y)), ...lugares.cabanas.flatMap(c => Par.pisosDaCabana(c, t.heightAt)),
      ...cidade.nexus.ops.filter(o => o.plataforma).map(o => o.plataforma),
      ...cidade.lotes.map(l => topo(l.volume)), ...cidade.lotes.flatMap(l => (l.interior ? [topo(l.interior.cobertura[0])] : [])),
      ...(pista ? [Paradas.pisoDaPonte(pista.ponte), ...Paradas.paradasDe(pista, t.heightAt).pisos] : []), ...(morro ? morro.pisos : []));
    const { solidos, pisosDasPedras } = await Bots.createBotObstacles(semente, t, lugares);
    t.platforms.push(...pisosDasPedras);   // o topo das pedras baixas
    for (const { x, z, r, ...meta } of solidos) t.addObstacle(x, z, r, meta);
    const paredes = Par.paredesDoJogo(mundo);
    const paradas = pista ? Paradas.paradasDe(pista, t.heightAt) : null;
    return { t, mundo, paredes, pista, morro, paradas, lugares: paradas ? paradas.lugares : [] };
  })());
  return mundos.get(semente);
}

/* o jogo: civis e procurado; `inimigos`, a lista de js/enemies.js com a patrulha (e `tropa`, a
   guarnição do morro), as mesmas peças e dublês de test/helpers/morro-node.js */
async function naCidade(M, { onde = null, inimigos = false, tropa = false, semente = 3 } = {}) {
  const THREE = await import('three');
  const C = await importar('civis.js'), { criarProcurado } = await importar('procurado.js');
  const S = await comEstruturas(M.paredes);
  const groundAt = (x, z, y = 1e3) => M.t.groundAt(x, z, y);
  const { civis: lista, recusas } = C.lugaresDosCivis({ lugares: M.lugares, morro: M.morro, groundAt, heightAt: M.t.heightAt, walls: M.paredes, obstaculos: M.t.obstaclesNear, estrada: M.pista, WATER_LEVEL: M.t.WATER_LEVEL });
  const scene = new THREE.Scene();
  const player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), dead: false, crouchT: 0, health: 100, maxHealth: 100 };
  const P = { THREE, M, S, groundAt, player, t: 0, avisos: [], feed: [], pontos: 0, alvos: [], solo: true, olho: new THREE.Vector3(), frente: new THREE.Vector3(0, 0, -1), lista, recusas, C,
    state: { driving: false, flying: false }, tiro: { pos: new THREE.Vector3(), t: -99 } };
  P.Car = { speedKmh: () => Math.hypot(P.Car.chassisBody.velocity.x, P.Car.chassisBody.velocity.z) * 3.6, group: { position: new THREE.Vector3(1e6, 0, 1e6) }, chassisBody: { velocity: new THREE.Vector3() } };
  P.W = criarProcurado({ avisar: a => P.avisos.push({ t: P.t, ...cabeNoPainel(a) }), ativo: () => P.solo, addScore: n => { P.pontos += n; } });
  const livre = (a, b) => !S.segBlocked(a, b) && M.t.retaNoRelevo(a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z, 1) >= 1;
  P.ve = C.criarVista({ olho: () => P.olho, frente: () => P.frente, livre });
  if (inimigos) await comInimigos(P, { tropa, semente });
  P.Civis = C.criarCivis({ THREE, scene, Structures: S, obstaclesNear: M.t.obstaclesNear, heightAt: M.t.heightAt, groundAt, WATER_LEVEL: M.t.WATER_LEVEL, estrada: M.pista, lista, player, state: P.state, Car: P.Car, Enemies: P.E || null, lastShotInfo: P.tiro, alvos: P.alvos,
    procurado: P.W, ve: P.ve, addKillFeed: h => P.feed.push(h), ativo: () => P.solo, semente });
  P.por = (x, z, y = 1e3) => { player.pos.set(x, groundAt(x, z, y), z); P.olho.set(player.pos.x, player.pos.y + 1.62, player.pos.z); return player.pos; };
  P.olhar = (x, y, z) => P.frente.set(x - P.olho.x, y - P.olho.y, z - P.olho.z).normalize();
  if (onde) P.por(onde.x, onde.z);
  else P.por(1e4, 1e4);
  P.atirar = () => { P.tiro.pos.copy(player.pos); P.tiro.t = P.t; };
  P.passo = (segundos, cada = null, dt = 1 / 60) => {
    for (const fim = P.t + segundos; P.t < fim - 1e-9;) {
      P.t += dt; P.Civis.update(dt, P.t); P.W.update(dt, { morto: player.dead });
      if (P.Patrulha) P.Patrulha.update(dt, P.t);
      if (P.G) P.G.update(dt, P.t);
      if (P.E) P.E.update(dt, P.t);
      if (cada && cada(P.t, dt) === false) break;
    }
  };
  return P;
}

/* js/enemies.js de verdade, sem soldado do mapa: só a patrulha (e a tropa do morro) */
async function comInimigos(P, { tropa, semente }) {
  const { THREE, M, S, player } = P, U = await importar('utils.js'), { createEnemies } = await importar('enemies.js'), { diretorDe } = await importar('mente.js'), { criarPatrulha } = await importar('patrulha.js');
  S.enemyCamps = [];
  let s = 70001 + semente * 7919;
  const prng = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rand = (a = 1, b) => (b === undefined ? prng() * a : a + prng() * (b - a)), nada = () => {}, mudo = new Proxy({}, { get: () => nada });
  P.golpes = []; P.feedE = []; P.V = { meu: () => null, raio: () => null, acertarBala() {} };
  player.health = 1e9; player.armor = 0;
  P.E = createEnemies({ CFG: { ENEMY_COUNT: 0, WORLD_SIZE: 1100, VIEW_DIST: 420 }, clamp: U.clamp, lerp: U.lerp, rand, TAU: U.TAU, _v1: U._v1,
    heightAt: M.t.heightAt, groundAt: P.groundAt, retaNoRelevo: M.t.retaNoRelevo, slopeAt: M.t.slopeAt, terrainNormal: (x, z, o) => o.set(0, 1, 0), WATER_LEVEL: M.t.WATER_LEVEL, obstaclesNear: M.t.obstaclesNear, SFX: mudo,
    FX: { ...mudo, burst: nada, spawnTracer: nada }, scene: new THREE.Scene(), csmMat: m => m, Structures: S, addScore: n => { P.pontos += n; }, addKillFeed: h => P.feedE.push(h), player, addTrauma: nada,
    playerDamage: d => { P.golpes.push([P.t, d]); player.health -= d; }, Car: P.Car, Pickups: { drop: nada, spawn: nada }, lastShotInfo: P.tiro, state: P.state, Veiculos: P.V, worldSeed: 77 + semente });
  P.D = diretorDe(player);
  P.rumo = 0;
  /* a mesma regra que o game.js passa: fora de prédio da cidade e de casa do morro */
  const L = await importar('citylayout.js');
  P.rua = (x, z) => !L.isCityFootprint(x, z) && !M.t.heightAt.favela.dentro(x, z, 2);
  P.Patrulha = criarPatrulha({ Enemies: P.E, procurado: P.W, player, groundAt: P.groundAt, heightAt: M.t.heightAt, WATER_LEVEL: M.t.WATER_LEVEL, ve: P.ve, rumo: () => P.rumo,
    reto: P.E.reto, rua: P.rua, diretor: P.D, ativo: () => P.solo, semente });
  if (tropa) {
    const { criarGuarnicao } = await importar('guarnicao.js');
    P.G = criarGuarnicao({ morro: M.morro, Enemies: P.E, player, state: P.state, Car: P.Car, Structures: S, groundAt: P.groundAt, lastShotInfo: P.tiro, dentro: M.t.heightAt.favela.dentro, semente,
      heli: new THREE.Vector3(1e6, 0, 1e6), voo: () => 1e6, rojao: { soltar: nada, update: nada, recomecar: nada }, avisar: nada, addScore: nada });
  }
}

module.exports = { cidadeReal, naCidade };
