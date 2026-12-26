/* PRAÇA: chão plano e aberto, N soldados de js/enemies.js em volta de um jogador
   que não reage. Relógio de jogo, sorteio por semente. Serve para medir o ritmo do
   tiroteio e quem pensa a cada quadro. */
'use strict';
const { importar, comEstruturas } = require('./pve-mundo');

async function praca(N, { semente = 0, raio = [14, 23], sabem = true, planos = null, deps = {} } = {}) {
  const THREE = await import('three'), U = await importar('utils.js'), { createEnemies } = await importar('enemies.js'), { diretorDe } = await importar('mente.js');
  const S = await comEstruturas([]); S.enemyCamps = planos || [];
  let s = 90001 + semente * 7919;
  const prng = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rand = (a = 1, b) => (b === undefined ? prng() * a : a + prng() * (b - a)), nada = () => {}, mudo = new Proxy({}, { get: () => nada });
  const player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), dead: false, crouchT: 0, health: 1e9, maxHealth: 100, armor: 0 };
  const P = { THREE, U, player, S, t: 0, golpes: [], tiros: [], tracos: [], buscas: 0, state: {} };
  /* quem anda pergunta pelas paredes num quadrado de 16 m; a busca de rota (js/passo.js), num de 34 */
  const volta = S.paredesEmVolta; S.paredesEmVolta = (x0, x1, z0, z1, f) => { if (x1 - x0 > 20) P.buscas++; volta(x0, x1, z0, z1, f); };
  P.E = createEnemies({ CFG: { ENEMY_COUNT: planos ? 0 : N, WORLD_SIZE: 1100, VIEW_DIST: 420 }, clamp: U.clamp, lerp: U.lerp, rand, TAU: U.TAU, _v1: U._v1,
    heightAt: () => 0, groundAt: () => 0, slopeAt: () => 0, terrainNormal: (x, z, o) => o.set(0, 1, 0), WATER_LEVEL: -50, obstaclesNear: () => [],
    SFX: new Proxy({}, { get: (_, k) => (k === 'enemyShot' ? () => P.tiros.push(P.t) : nada) }),
    FX: { ...mudo, burst: nada, spawnTracer: (a, b) => P.tracos.push({ t: P.t, a: a.clone(), b: b.clone() }) },
    scene: new THREE.Scene(), csmMat: m => m, Structures: S, addScore: nada, addKillFeed: nada, player, playerDamage: d => P.golpes.push([P.t, d]), addTrauma: nada,
    Car: { speedKmh: () => 0, group: { position: new THREE.Vector3(1e6, 0, 1e6) } }, Pickups: { drop: nada, spawn: nada }, lastShotInfo: { pos: new THREE.Vector3(), t: -99 },
    state: P.state, worldSeed: 77 + semente, ...deps });
  P.D = diretorDe(player);
  P.E.list.forEach((e, i) => {
    const a = i / N * 6.2832 + prng() * 0.2, r = raio[0] + prng() * (raio[1] - raio[0]);
    e.nextBurst = 0;
    if (!planos) {                                       // quem tem posto nasce nele; os outros, em volta do jogador, com a ronda ali
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      e.group.position.set(x, 0, z); e.home = { x, z }; e.yaw = e.passo.yaw = Math.atan2(-x, -z);
      e.waypoints = [0, 1, 2, 3].map(k => ({ x: x + Math.cos(a + k * 1.57) * 8, z: z + Math.sin(a + k * 1.57) * 8 }));
    }
    if (sabem) { e.fsm = 'PERSEGUIR'; e.losT = 0; e.lastKnown.copy(player.pos); }
  });
  P.passo = (segundos, cada = null, dt = 1 / 60) => { for (const fim = P.t + segundos; P.t < fim - 1e-9;) { P.t += dt; P.E.update(dt, P.t); if (cada && cada(P.t) === false) break; } };
  return P;
}
/* mediana, menor e maior */
const resumo = v => { const o = [...v].sort((a, b) => a - b); return { med: o[o.length >> 1], min: o[0], max: o[o.length - 1] }; };
module.exports = { praca, resumo };
