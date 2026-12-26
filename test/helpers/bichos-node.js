/* O MUNDO DOS BICHOS EM NODE: relevo, paredes, árvores e pedras de verdade (as mesmas fontes
   do cliente), o morro e as paradas, o chão que se pisa (pisos do morro e das paradas, a regra
   do js/terrain.js numa grade de 8 m) e o js/animals.js de verdade. */
'use strict';
const { mundoReal, comEstruturas, importar } = require('./pve-mundo');
const Bots = require('../../scripts/bots.js');
const lcg = s0 => { let s = s0 >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
async function mundoDosBichos(semente = 424242) {
  const THREE = await import('three');
  const U = await importar('utils.js');
  const { t, mundo, paredes } = await mundoReal(semente);
  const S = await comEstruturas(paredes);
  if (!t._comObst) { const { solidos } = await Bots.createBotObstacles(semente, t, mundo.plano); for (const { x, z, r, ...meta } of solidos) t.addObstacle(x, z, r, meta); t._comObst = true; }
  const F = await importar('favela.js'), PA = await importar('paradas.js');
  const morro = F.montadaDe(t.heightAt);
  const pisos = [...(morro ? morro.pisos : []), ...PA.paradasDe(t.estrada, t.heightAt).pisos];
  const casas = new Map(), k = (i, j) => i * 4096 + j;
  for (const p of pisos) for (let i = Math.floor(p.x0 / 8); i <= Math.floor(p.x1 / 8); i++) for (let j = Math.floor(p.z0 / 8); j <= Math.floor(p.z1 / 8); j++) { const c = k(i, j); if (!casas.has(c)) casas.set(c, []); casas.get(c).push(p); }
  const groundAt = (x, z, y = Infinity) => {
    let g = t.heightAt(x, z);
    for (const p of casas.get(k(Math.floor(x / 8), Math.floor(z / 8))) || []) {
      if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
      const u = !p.ramp ? 0 : p.axis === 'x' ? (x - p.x0) / (p.x1 - p.x0) : (z - p.z0) / (p.z1 - p.z0), topo = p.ramp ? p.y0 + (p.y1 - p.y0) * u : p.y;
      if (topo > g && topo <= y + 0.65) g = topo;
    }
    return g;
  };
  const prng = lcg(semente ^ 77);
  const rand = (a = 1, b) => (b === undefined ? prng() * a : a + prng() * (b - a));
  const player = { pos: new THREE.Vector3(5000, 0, 5000), vel: new THREE.Vector3(), dead: false, crouchT: 0, health: 100, armor: 0 };
  const golpes = [], extraTargets = [], drops = [];
  const lastShotInfo = { pos: new THREE.Vector3(), t: -99 };
  const state = { flying: false, driving: false };
  const carros = [];
  const { createAnimals } = await importar('animals.js');
  const scene = new THREE.Scene();
  const A = createAnimals({ clamp: U.clamp, rand, TAU: U.TAU, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY,
    scene, csmMat: m => m, addScore() {}, player, playerDamage: (d, de, c) => { golpes.push({ d, c }); }, extraTargets, Pickups: { spawn: (p, tp) => drops.push({ ...p, tp }) },
    Structures: S, obstaclesNear: t.obstaclesNear, SFX: null, state, groundAt, estrada: t.estrada, lastShotInfo, carros, morro, paradas: t.estrada.paradas });
  return { THREE, U, t, S, paredes, morro, A, player, golpes, extraTargets, drops, lastShotInfo, state, carros, groundAt, scene };
}
module.exports = { mundoDosBichos };
