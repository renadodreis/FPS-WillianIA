/* O MORRO EM NODE: o relevo, os pisos, as paredes e o grafo da favela de verdade
   (js/favela.js), com js/enemies.js, js/guarnicao.js e um jogador que o teste dirige.
   Relógio de jogo, sorteio por semente. `raiz`: de onde vem a favela (o repo). */
'use strict';
const path = require('node:path');
const { importar, comEstruturas } = require('./pve-mundo');

const mundos = new Map();
async function morroReal(raiz = path.join(__dirname, '..', '..')) {
  if (!mundos.has(raiz)) mundos.set(raiz, (async () => {
    const Bots = require(path.join(raiz, 'scripts/bots.js'));
    const t = await Bots.createBotTerrain(424242), F = await import(path.join(raiz, 'js/favela.js')), P = await import(path.join(raiz, 'js/paredes.js'));
    const morro = F.montadaDe(t.heightAt);
    if (!morro) return null;
    const mundo = P.construirMundoSolido({ worldSeed: 424242, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
    return { morro, heightAt: t.heightAt, slopeAt: t.slopeAt, paredes: P.paredesDoJogo(mundo), pisos: morro.pisos, dentro: t.heightAt.favela.dentro, WATER_LEVEL: t.WATER_LEVEL };
  })());
  return mundos.get(raiz);
}

/* a regra do js/terrain.js, numa grade de 8 m */
function chaoSobre(heightAt, pisos) {
  const casas = new Map(), k = (i, j) => i * 4096 + j;
  for (const p of pisos) for (let i = Math.floor(p.x0 / 8); i <= Math.floor(p.x1 / 8); i++) for (let j = Math.floor(p.z0 / 8); j <= Math.floor(p.z1 / 8); j++) { const c = k(i, j); if (!casas.has(c)) casas.set(c, []); casas.get(c).push(p); }
  return (x, z, y) => {
    let g = heightAt(x, z);
    for (const p of casas.get(k(Math.floor(x / 8), Math.floor(z / 8))) || []) {
      if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
      const u = !p.ramp ? 0 : p.axis === 'x' ? (x - p.x0) / (p.x1 - p.x0) : (z - p.z0) / (p.z1 - p.z0), topo = p.ramp ? p.y0 + (p.y1 - p.y0) * u : p.y;
      if (topo > g && topo <= y + 0.65) g = topo;
    }
    return g;
  };
}

/* um carro parado ou andando, com as caixas e a vida de verdade (js/veiculo-vida.js),
   composto nas paredes como o game.js faz */
async function carroNoMorro(P, tipo, x, z, giro = 0) {
  const VV = await importar('veiculo-vida.js'), T = VV.TIPOS[tipo], q = new P.THREE.Quaternion().setFromAxisAngle(new P.THREE.Vector3(0, 1, 0), giro), g = P.Car.group.position;
  const item = { id: 1, tipo, vida: T.vida, vidaMax: T.vida, inteiro: true, pose: { get x() { return g.x; }, get y() { return g.y; }, get z() { return g.z; }, q } };
  const itens = [item], raioDoMundo = P.S.rayHit, seg = P.S.segBlocked;
  Object.assign(P.V, { item, balas: [], meu: () => (P.state.driving ? item : null), raio: (o, d, m, ig = null) => VV.raioNaFrota(o, d, m, itens, ig),
    acertarBala(it, dano, arma, ponto) { P.V.balas.push({ t: P.t, dano, ponto: ponto.clone() }); if (it.inteiro && (it.vida -= VV.danoDeBalaNoVeiculo(arma, dano)) <= 0) { it.inteiro = false; P.V.queimou = P.t; } } });
  P.S.rayHit = (o, d, m, ig = null) => { const h = VV.raioNaFrota(o, d, m, itens, ig); return Math.min(raioDoMundo(o, d, m), h ? h.t : Infinity); };
  P.S.segBlocked = (a, b, ig = null) => seg(a, b) || !!VV.segmentoNaFrota(a, b, itens, ig);
  P.estacionar = (cx, cz) => { g.set(cx, P.groundAt(cx, cz, 1e3) + T.acimaDoChao, cz); P.player.pos.set(cx, P.M.heightAt(cx, cz), cz); };
  P.estacionar(x, z); P.state.driving = true;
  return item;
}

async function noMorro(M, { semente = 1, onde = null, deps = {}, guarnicao = {} } = {}) {
  const THREE = await import('three'), U = await importar('utils.js'), { createEnemies } = await importar('enemies.js'), { diretorDe } = await importar('mente.js'), { criarGuarnicao } = await importar('guarnicao.js');
  const S = await comEstruturas(M.paredes); S.enemyCamps = [];
  let s = 90001 + semente * 7919;
  const prng = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rand = (a = 1, b) => (b === undefined ? prng() * a : a + prng() * (b - a)), nada = () => {}, mudo = new Proxy({}, { get: () => nada });
  const groundAt = chaoSobre(M.heightAt, M.pisos), player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), dead: false, crouchT: 0, health: 1e9, maxHealth: 100, armor: 0 };
  const P = { THREE, player, S, M, groundAt, t: 0, golpes: [], tracos: [], avisos: [], pontos: 0, rojoes: [], V: { meu: () => null, raio: () => null, acertarBala() {} }, state: { driving: false, flying: false }, tiro: { pos: new THREE.Vector3(), t: -99 } };
  const Car = { speedKmh: () => P.kmh || 0, group: { position: new THREE.Vector3(1e6, 0, 1e6) }, chassisBody: { velocity: new THREE.Vector3() } };
  P.Car = Car;
  P.E = createEnemies({ CFG: { ENEMY_COUNT: 0, WORLD_SIZE: 1100, VIEW_DIST: 420 }, clamp: U.clamp, lerp: U.lerp, rand, TAU: U.TAU, _v1: U._v1,
    heightAt: M.heightAt, groundAt, slopeAt: M.slopeAt, terrainNormal: (x, z, o) => o.set(0, 1, 0), WATER_LEVEL: M.WATER_LEVEL, obstaclesNear: () => [], SFX: mudo,
    FX: { ...mudo, burst: nada, spawnTracer: (a, b) => P.tracos.push({ t: P.t, a: a.clone(), b: b.clone() }) },
    scene: new THREE.Scene(), csmMat: m => m, Structures: S, addScore: n => { P.pontos += n; }, addKillFeed: nada, player, playerDamage: d => { P.golpes.push([P.t, d]); player.health -= d; },   // o diretor (js/mente.js) mede a pressão pela vida que cai
     addTrauma: nada,
    Car, Pickups: { drop: nada, spawn: nada }, lastShotInfo: P.tiro, state: P.state, Veiculos: P.V, worldSeed: 77 + semente, ...deps });
  P.D = diretorDe(player);
  P.G = criarGuarnicao({ morro: M.morro, Enemies: P.E, player, state: P.state, Car, Structures: S, groundAt, lastShotInfo: P.tiro, dentro: M.dentro, semente,
    rojao: { soltar: q => P.rojoes.push({ t: P.t, x: q.x, y: q.y, z: q.z }), update: nada, recomecar: nada }, avisar: a => P.avisos.push({ t: P.t, ...a }), addScore: n => { P.pontos += n; }, ...guarnicao });
  P.por = (x, z, y = M.heightAt(x, z)) => { player.pos.set(x, groundAt(x, z, y + 0.1), z); return player.pos; };
  if (onde) P.por(onde.x, onde.z, onde.y);
  P.passo = (segundos, cada = null, dt = 1 / 60) => { for (const fim = P.t + segundos; P.t < fim - 1e-9;) { P.t += dt; P.G.update(dt, P.t); P.E.update(dt, P.t); if (cada && cada(P.t, dt) === false) break; } };
  return P;
}
module.exports = { morroReal, noMorro, carroNoMorro, chaoSobre };
