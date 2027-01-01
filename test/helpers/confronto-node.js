/* O MOTORISTA ARMADO EM NODE: o relevo e as paredes de verdade (test/helpers/pve-mundo.js), o soldado de
   js/enemies.js com a mente de js/confronto.js, e um carro, um trânsito e um jogador que o teste dirige.
   Relógio de jogo e sorteio por semente. O corpo é o de js/corpos.js (espécie civil), sem tela. */
'use strict';
const { mundoReal, comEstruturas, importar } = require('./pve-mundo');

/* um lugar aberto e plano, longe de parede: o carro no meio, o jogador a `d` m dele */
function achaLugar(M, S) {
  let melhor = null;
  for (let x = -480; x <= 480; x += 24) for (let z = -480; z <= 480; z += 24) {
    const h = M.t.heightAt(x, z);
    if (h < M.t.WATER_LEVEL + 1.5 || S.walls.some(w => w.x0 < x + 45 && w.x1 > x - 45 && w.z0 < z + 45 && w.z1 > z - 45)) continue;
    let pior = 0; for (let k = -30; k <= 30; k += 6) for (let j = -30; j <= 30; j += 6) pior = Math.max(pior, Math.abs(M.t.heightAt(x + k, z + j) - h));
    if (!melhor || pior < melhor.pior) melhor = { x, z, pior };
  }
  if (!melhor || melhor.pior > 3) throw new Error('sem lugar plano: ' + JSON.stringify(melhor));
  return melhor;
}

async function palcoDoConfronto({ semente = 1 } = {}) {
  const M = await mundoReal(424242), THREE = await import('three'), U = await importar('utils.js');
  const { createEnemies } = await importar('enemies.js'), { diretorDe } = await importar('mente.js'), { criarConfronto } = await importar('confronto.js'), { linhaLivre } = await importar('aihelpers.js');
  const S = await comEstruturas(M.paredes); S.enemyCamps = [];
  let s = 70001 + semente * 7919;
  const prng = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rand = (a = 1, b) => (b === undefined ? prng() * a : a + prng() * (b - a)), nada = () => {}, mudo = new Proxy({}, { get: () => nada });
  const heightAt = M.t.heightAt, groundAt = (x, z) => heightAt(x, z);
  const player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), dead: false, crouchT: 0, health: 1e9, maxHealth: 100, armor: 0 };
  const P = { THREE, player, S, t: 0, golpes: [], avisos: [], pontos: 0, drops: 0, crimes: 0, civis: [], tiro: { pos: new THREE.Vector3(), t: -99 }, state: { driving: false, flying: false } };
  const mundo = { Structures: S, heightAt, retaNoRelevo: M.t.retaNoRelevo };
  P.E = createEnemies({ CFG: { ENEMY_COUNT: 0, WORLD_SIZE: 1100, VIEW_DIST: 420 }, clamp: U.clamp, lerp: U.lerp, rand, TAU: U.TAU, _v1: U._v1,
    heightAt, groundAt, retaNoRelevo: M.t.retaNoRelevo, slopeAt: M.t.slopeAt, terrainNormal: (x, z, o) => o.set(0, 1, 0), WATER_LEVEL: M.t.WATER_LEVEL, obstaclesNear: () => [], SFX: mudo,
    FX: { ...mudo, burst: nada, spawnTracer: nada }, scene: new THREE.Scene(), csmMat: m => m, Structures: S, addScore: n => { P.pontos += n; }, addKillFeed: nada, player, addTrauma: nada,
    playerDamage: d => { P.golpes.push([P.t, d]); player.health -= d; }, Car: { speedKmh: () => 0, group: { position: new THREE.Vector3(1e6, 0, 1e6) }, chassisBody: { velocity: new THREE.Vector3() } },
    Pickups: { drop: nada, spawn: nada }, lastShotInfo: P.tiro, state: P.state, Veiculos: { meu: () => null, raio: () => null, acertarBala: nada }, worldSeed: 91 + semente });
  P.D = diretorDe(player);
  const L = achaLugar(M, S), y = heightAt(L.x, L.z);
  /* o carro parado, olhando +X: o que js/confronto.js lê dele é a pose */
  const v = { cfg: { name: 'ESPORTIVO GT' }, destruido: false, chassisBody: { position: new THREE.Vector3(L.x, y + 0.56, L.z), quaternion: new THREE.Quaternion(), velocity: new THREE.Vector3() }, vehicle: { wheelInfos: [] } };
  P.v = v; P.L = { x: L.x, y, z: L.z };
  const Transito = { rodando: [], casas: new Map([[v, {}]]), parar: nada };
  const Civis = { descer: (x, y, z, dx, dz, modo = 'foge') => { P.civis.push(modo); return { modo }; } };
  const olho = new THREE.Vector3(), alvo = new THREE.Vector3();
  /* o jogador vê o ponto: até 90 m, por cima do relevo e entre as paredes (não importa para onde olha) */
  const ve = (x, y, z) => { olho.copy(player.pos); olho.y += 1.62; alvo.set(x, y, z); return olho.distanceTo(alvo) < 90 && linhaLivre(olho, alvo, mundo); };
  P.K = criarConfronto({ Enemies: P.E, Civis, Transito, Car: { atual: null }, Veiculos: { itens: [{ ref: v, tipo: 'esportivo', vida: 1, vidaMax: 1 }] }, player, state: P.state, groundAt, ve,
    lastShotInfo: P.tiro, avisar: a => P.avisos.push({ t: P.t, ...a }), addScore: n => { P.pontos += n; }, Pickups: { drop: () => { P.drops++; } }, procurado: { abateu: q => { if (q === 'civil') P.crimes++; } },
    diretor: P.D, semente: 0xC0 + semente });
  P.por = (x, z) => { player.pos.set(x, heightAt(x, z), z); return player.pos; };
  P.passo = (segundos, cada = null, dt = 1 / 30) => { for (const fim = P.t + segundos; P.t < fim - 1e-9;) { P.t += dt; P.K.update(dt, P.t); P.E.update(dt, P.t); if (cada && cada(P.t, dt) === false) break; } };
  /* o motorista desce do lado de quem dirige, com o jogador em (px, pz) */
  P.descer = (motivo, c = {}) => P.K.descer(L.x, y, L.z - 1.9, player.pos.x, player.pos.z, v, motivo, c);
  P.atirar = (dano, cabeca = false) => { P.tiro.pos.copy(player.pos); P.tiro.t = P.t; const e = P.K.e; return e.damage(dano, e.group.position.clone().setY(e.group.position.y + 1.2), new THREE.Vector3(1, 0, 0), cabeca); };
  return P;
}
module.exports = { palcoDoConfronto };
