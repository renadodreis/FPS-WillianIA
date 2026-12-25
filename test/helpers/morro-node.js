/* O MORRO EM NODE: o relevo, os pisos, as paredes e o grafo da favela de verdade
   (js/favela.js), com js/enemies.js, js/guarnicao.js e um jogador que o teste dirige.
   Relógio de jogo, sorteio por semente. `raiz`: de onde vem a favela (o repo). */
'use strict';
const path = require('node:path');
const { importar, comEstruturas } = require('./pve-mundo');

const mundos = new Map();
/* o painel do headset tem duas linhas, e a de baixo leva 26 letras (`avisar`, game.js): ele corta no ' · ', e o que vem antes
   dele tem de caber. "o dono do morro espera no andar de cima, de colete" saía espremido a 55 % da largura */
function cabeNoPainel(a) {
  for (const [q, s] of [['título', a.titulo], ['subtítulo', (a.sub || '').split(' · ')[0]]]) if (s.length > 26) throw new Error(`o ${q} "${s}" tem ${s.length} letras, e no headset cabem 26`);
  return a;
}
async function morroReal(raiz = path.join(__dirname, '..', '..')) {
  if (!mundos.has(raiz)) mundos.set(raiz, (async () => {
    const Bots = require(path.join(raiz, 'scripts/bots.js'));
    const t = await Bots.createBotTerrain(424242), F = await import(path.join(raiz, 'js/favela.js')), P = await import(path.join(raiz, 'js/paredes.js'));
    const morro = F.montadaDe(t.heightAt);
    if (!morro) return null;
    const mundo = P.construirMundoSolido({ worldSeed: 424242, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
    return { morro, heightAt: t.heightAt, slopeAt: t.slopeAt, retaNoRelevo: t.retaNoRelevo, paredes: P.paredesDoJogo(mundo), pisos: morro.pisos, dentro: t.heightAt.favela.dentro, WATER_LEVEL: t.WATER_LEVEL };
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

/* o veículo do jogador, com as caixas e a vida de verdade (js/veiculo-vida.js), composto nas
   paredes como o game.js faz. `P.V.balas`: cada bala na lataria, de onde veio e onde parou */
async function veiculoNoMorro(P, tipo, g, q, dentro) {
  const VV = await importar('veiculo-vida.js'), T = VV.TIPOS[tipo], raioDoMundo = P.S.rayHit, seg = P.S.segBlocked;
  const item = { id: 1, tipo, vida: T.vida, vidaMax: T.vida, inteiro: true, pose: { get x() { return g.x; }, get y() { return g.y; }, get z() { return g.z; }, q } }, itens = [item];
  Object.assign(P.V, { item, balas: [], meu: () => (dentro() ? item : null), raio: (o, d, m, ig = null) => VV.raioNaFrota(o, d, m, itens, ig),
    acertarBala(it, dano, arma, ponto, de) { P.V.balas.push({ t: P.t, dano, ponto: ponto.clone(), de: de.clone() }); if (it.inteiro && (it.vida -= VV.danoDeBalaNoVeiculo(arma, dano)) <= 0) { it.inteiro = false; P.V.queimou = P.t; } } });
  P.S.rayHit = (o, d, m, ig = null) => { const h = VV.raioNaFrota(o, d, m, itens, ig); return Math.min(raioDoMundo(o, d, m), h ? h.t : Infinity); };
  P.S.segBlocked = (a, b, ig = null) => seg(a, b) || !!VV.segmentoNaFrota(a, b, itens, ig);
  return T;
}
/* um carro parado ou andando */
async function carroNoMorro(P, tipo, x, z, giro = 0) {
  const g = P.Car.group.position, T = await veiculoNoMorro(P, tipo, g, new P.THREE.Quaternion().setFromAxisAngle(new P.THREE.Vector3(0, 1, 0), giro), () => P.state.driving);
  P.estacionar = (cx, cz) => { g.set(cx, P.groundAt(cx, cz, 1e3) + T.acimaDoChao, cz); P.player.pos.set(cx, P.M.heightAt(cx, cz), cz); };
  P.estacionar(x, z); P.state.driving = true;
  return P.V.item;
}
/* o helicóptero: `P.voar(x, y, z)` põe o trem de pouso ali e, como js/heli.js, o jogador no
   chão que está debaixo dele */
async function helicopteroNoMorro(P) {
  await veiculoNoMorro(P, 'heli', P.heli, new P.THREE.Quaternion(), () => P.state.flying);
  P.voar = (x, y, z) => { P.state.flying = true; P.heli.set(x, y, z); P.player.pos.set(x, P.groundAt(x, z, y), z); };
  return P.V.item;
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
  P.Car = Car; P.heli = new THREE.Vector3(1e6, 0, 1e6);
  P.E = createEnemies({ CFG: { ENEMY_COUNT: 0, WORLD_SIZE: 1100, VIEW_DIST: 420 }, clamp: U.clamp, lerp: U.lerp, rand, TAU: U.TAU, _v1: U._v1,
    heightAt: M.heightAt, groundAt, retaNoRelevo: M.retaNoRelevo, slopeAt: M.slopeAt, terrainNormal: (x, z, o) => o.set(0, 1, 0), WATER_LEVEL: M.WATER_LEVEL, obstaclesNear: () => [], SFX: mudo,
    FX: { ...mudo, burst: nada, spawnTracer: (a, b) => P.tracos.push({ t: P.t, a: a.clone(), b: b.clone() }) },
    scene: new THREE.Scene(), csmMat: m => m, Structures: S, addScore: n => { P.pontos += n; }, addKillFeed: nada, player, addTrauma: nada,
    playerDamage: d => { P.golpes.push([P.t, d]); player.health -= d; },   // o diretor (js/mente.js) mede a pressão pela vida que cai
    Car, Pickups: { drop: nada, spawn: nada }, lastShotInfo: P.tiro, state: P.state, Veiculos: P.V, worldSeed: 77 + semente, ...deps });
  P.D = diretorDe(player);
  const { linhaLivre } = await importar('aihelpers.js');
  P.linhaLivre = (a, b) => linhaLivre(a, b, { Structures: S, heightAt: M.heightAt, retaNoRelevo: M.retaNoRelevo });
  P.G = criarGuarnicao({ morro: M.morro, Enemies: P.E, player, state: P.state, Car, Structures: S, groundAt, lastShotInfo: P.tiro, dentro: M.dentro, semente, heli: P.heli, voo: () => P.heli.y - M.heightAt(P.heli.x, P.heli.z),
    rojao: { soltar: q => P.rojoes.push({ t: P.t, x: q.x, y: q.y, z: q.z }), update: nada, recomecar: nada }, avisar: a => P.avisos.push({ t: P.t, ...cabeNoPainel(a) }), addScore: n => { P.pontos += n; }, ...guarnicao });
  P.por = (x, z, y = M.heightAt(x, z)) => { player.pos.set(x, groundAt(x, z, y + 0.1), z); return player.pos; };
  if (onde) P.por(onde.x, onde.z, onde.y);
  P.passo = (segundos, cada = null, dt = 1 / 60) => { for (const fim = P.t + segundos; P.t < fim - 1e-9;) { P.t += dt; P.G.update(dt, P.t); P.E.update(dt, P.t); if (cada && cada(P.t, dt) === false) break; } };
  return P;
}
/* AS QUATRO SUBIDAS, do largo à sala do chefe: o caminho mais curto com as bocas das
   outras fechadas (as mesmas de test/favela-caminhos.test.js) */
const NORTE = [519, 538, -14, 12], SUL = [519, 538, 44, 62], ESCADARIA = [461, 473, 19, 26], VIELA_N = [460, 472, -1, 9], VIELA_S = [459, 468, 36, 46], MEIO = [499, 512, 20, 60];
const FECHADO = { norte: [ESCADARIA, VIELA_S, SUL], escadaria: [VIELA_N, VIELA_S, NORTE], sul: [ESCADARIA, VIELA_N, NORTE], campinho: [VIELA_N, NORTE, MEIO] };
async function subida(M, nome) {
  const { criarRotas } = await importar('rota.js'), { nos, arestas } = M.morro.caminhos, L = M.morro.guardas.find(g => g.tipo === 'portao' && Math.abs(g.z - 22.5) < 3);
  const cruza = ([a, b]) => { for (let k = 0; k <= 1.001; k += 0.1) { const x = nos[a].x + (nos[b].x - nos[a].x) * k, z = nos[a].z + (nos[b].z - nos[a].z) * k; if (FECHADO[nome].some(q => x > q[0] && x < q[1] && z > q[2] && z < q[3])) return true; } return false; };
  const R = criarRotas({ nos, arestas: arestas.filter(a => !cruza(a)) }, { chao: 1, escada: 1, laje: 1 });
  return R.rota(L.no, M.morro.chefe.no).map(i => nos[i]);
}
/* um passo do jogador rumo a `q`, no chão em que ele está; true = chegou */
function andar(P, q, vel, dt) {
  const p = P.player.pos, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
  if (d < 0.3) return true;
  const k = Math.min(1, vel * dt / d);
  p.x += dx * k; p.z += dz * k; p.y = P.groundAt(p.x, p.z, p.y + 0.1);
  return false;
}
/* quem ele vê primeiro, a até `ate` m. O relevo conta: do pé do terraço não se vê quem está em cima dele */
function aVista(P, ate = 45) {
  const olho = P._olho || (P._olho = new P.THREE.Vector3()), alvo = P._alvo || (P._alvo = new P.THREE.Vector3()); let m = null, md = ate;
  olho.copy(P.player.pos); olho.y += 1.62;
  for (const e of P.G.tropa) {
    if (!e.alive) continue;
    const d = e.group.position.distanceTo(P.player.pos); if (d >= md) continue;
    alvo.copy(e.group.position); alvo.y += 1.35;
    if (P.linhaLivre(olho, alvo)) { m = e; md = d; }
  }
  return m;
}
/* um tiro do jogador, que o morro ouve */
function atirar(P, e, dano) { P.tiro.pos.copy(P.player.pos); P.tiro.t = P.t; return e.damage(dano, e.group.position.clone(), new P.THREE.Vector3(1, 0, 0), false); }

module.exports = { morroReal, cabeNoPainel, noMorro, carroNoMorro, helicopteroNoMorro, chaoSobre, subida, andar, aVista, atirar };
