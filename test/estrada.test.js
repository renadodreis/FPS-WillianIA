/* A ESTRADA, em Node puro: traçado, rampa, continuidade do relevo, nada em
   cima dela, e o Math.random semeado intocado. */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert');

function semear(seed) {
  let s = seed >>> 0, n = 0;
  const orig = Math.random;
  Math.random = () => {
    n++; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => { Math.random = orig; return n; };
}
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SEMENTES = [424242, 987654, 1, 777, 205895, 934443, 102948, 95029];

describe('A estrada em volta do mapa', () => {
  let createTerrain, M, P, O, CFG;
  const cache = new Map();
  const mundo = seed => {
    if (!cache.has(seed)) {
      const solta = semear(seed), T = createTerrain({ lerp, clamp });
      const sorteios = solta();
      T.buildHeightGrid(1100, 220);
      cache.set(seed, { T, E: T.estrada, sorteios });
    }
    return cache.get(seed);
  };
  before(async () => {
    ({ createTerrain } = await import('../js/terrain.js'));
    M = await import('../js/estrada.js'); P = await import('../js/paredes.js'); O = await import('../js/obstaculos.js');
    ({ CFG } = await import('../js/config.js'));
  });

  it('não consome o Math.random semeado: só os 256 números do simplex', () => {
    assert.equal(mundo(424242).sorteios, 256);
  });

  it('fecha a volta, dentro do mundo, com raio, rampa e crista de estrada', () => {
    for (const s of SEMENTES) {
      const { E } = mundo(s);
      assert.ok(E.comprimento > 3300 && E.comprimento < 3900, `${s}: volta de ${E.comprimento}`);
      for (const via of E.vias) {
        const V = via.pontos, n = V.length;
        for (let i = 0; i < n; i++) {
          if (!via.fechado && (i < 1 || i > n - 2)) continue;
          const p = V[i], a = V[(i + n - 1) % n], b = V[(i + 1) % n];
          assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) < 515, `${s}: pista em ${p.x},${p.z}, fora do alcance do jogador`);
          assert.ok(Math.abs(p.k) < 1 / 42, `${s}: raio ${(1 / Math.abs(p.k)).toFixed(1)} m em ${p.x | 0},${p.z | 0}`);
          const rampa = Math.abs(b.y - a.y) / (2 * via.passo), crista = Math.abs(b.y - 2 * p.y + a.y) / via.passo ** 2;
          assert.ok(rampa < 0.125, `${s}: rampa de ${(rampa * 100).toFixed(1)} % em ${p.x | 0},${p.z | 0}`);
          // a 118 km/h (o carro mais veloz) crista de R < v²/g = 110 m tira a roda do chão
          assert.ok(crista < 1 / 200, `${s}: crista de ${(1 / crista).toFixed(0)} m em ${p.x | 0},${p.z | 0}`);
          assert.ok(p.y > -5 + 2, `${s}: pista a ${(p.y + 5).toFixed(2)} m da água`);
        }
      }
    }
  });

  it('a grade de 5 m carrega a pista: o chão sob o pneu é o do projeto, e nenhum triângulo fura o asfalto', () => {
    for (const s of SEMENTES) {
      const { T, E } = mundo(s);
      let pior = 0;
      for (const p of E.circuito.pontos) {
        if (Math.abs(p.x - (E.ponte.x0 + E.ponte.x1) / 2) < 75 && p.z < -480) continue;   // vão da ponte
        if (E.ramais.some(r => { const f = r.pontos[r.pontos.length - 1]; return Math.hypot(p.x - f.x, p.z - f.z) < 40; })) continue;
        for (const l of [-5, -2.5, 0, 2.5, 5]) pior = Math.max(pior, Math.abs(T.heightAt(p.x - p.tz * l, p.z + p.tx * l) - (p.y - p.e * l)));
      }
      assert.ok(pior < 0.12, `${s}: o relevo desvia ${pior.toFixed(3)} m do perfil`);
      const m = M.malhaDaPista(E, T.heightAt);
      let folga = Infinity;
      for (let t = 0; t < m.idx.length; t += 3) {
        const [a, b, c] = [m.idx[t] * 3, m.idx[t + 1] * 3, m.idx[t + 2] * 3];
        for (const [u, v] of [[1 / 3, 1 / 3], [0.5, 0], [0, 0.5], [0.5, 0.5]]) {
          const w = 1 - u - v, q = k => m.pos[a + k] * w + m.pos[b + k] * u + m.pos[c + k] * v;
          const E2 = E.em(q(0), q(2));
          if (!E2 || E2.d > 4.9) continue;
          folga = Math.min(folga, q(1) - T.heightAt(q(0), q(2)));
        }
      }
      assert.ok(folga > 0.005, `${s}: o chão chega a ${folga.toFixed(3)} m do asfalto`);
    }
  });

  it('nada nasce na pista nem nas paradas, e o ramal entra na transversal da cidade', () => {
    for (const s of SEMENTES) {
      const { T, E } = mundo(s);
      const a = { worldSeed: s, heightAt: T.heightAt, slopeAt: T.slopeAt, WATER_LEVEL: T.WATER_LEVEL, CITY: T.CITY };
      const W = P.construirMundoSolido(a);
      W.paredes.forEach((p, i) => {
        if (p.city || /^(ponte|parada)/.test(W.origens[i])) return;
        for (const x of [p.x0, p.x1]) for (const z of [p.z0, p.z1])
          assert.ok(!E.dentro(x, z, 1), `${s}: ${W.origens[i]} na pista (${x | 0}, ${z | 0})`);
      });
      const Ob = O.construirObstaculos({ ...a, biomeAt: T.biomeAt, noise: (x, z) => T.simplex.noise(x, z), VOLCANO: T.VOLCANO,
        sitios: W.plano.sites, WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT });
      for (const o of Ob.solidos) if (!o.pista) assert.ok(!E.dentro(o.x, o.z, 0.5), `${s}: ${o.sourceId} na pista (${o.x | 0}, ${o.z | 0})`);
      const rua = T.heightAt(T.CITY.x, T.CITY.z) + 0.14;
      for (const r of E.ramais) {
        const p = r.pontos[0];
        assert.ok(Math.abs(p.y + 0.05 - rua) < 0.02, `${s}: ramal a ${(p.y + 0.05 - rua).toFixed(2)} m do asfalto da cidade`);
      }
    }
  });

  /* a grama pergunta por LÂMINA: mil por pedaço, 169 pedaços num salto. Quem não
     toca a pista não pode perguntar nada, e quem toca tem de ouvir a mesma resposta. */
  it('o pedaço de grama ouve a mesma pista do em()/semMato(), e o que está longe não consulta nada', async () => {
    const ALC = M.PISTA.MEIA + 3.5, MEIO = CFG.GRASS_CHUNK_SIZE / 2;
    for (const s of [424242, 1]) {
      const { E } = mundo(s);
      let perto = 0, longe = 0;
      for (let k = 0; k < 6000; k++) {
        const cx = ((k * 137.51) % 1060) - 530, cz = ((k * 91.17) % 1060) - 530, p = E.pedaco(cx, cz, MEIO, ALC);
        for (let j = 0; j < 9; j++) {
          const x = cx + (((j * 0.37) % 1) * 2 - 1) * MEIO, z = cz + (((j * 0.61) % 1) * 2 - 1) * MEIO, q = E.em(x, z);
          const d = q && q.d < ALC ? q.d : Infinity, dp = p ? p.d(x, z) : Infinity;
          assert.ok(d === dp || (d === Infinity && dp >= ALC), `${s}: em ${x.toFixed(1)},${z.toFixed(1)} a lâmina ouve ${dp} e a pista está a ${d}`);
          assert.equal(!!p && p.semMato(x, z), E.semMato(x, z), `${s}: chão pelado diferente em ${x.toFixed(1)},${z.toFixed(1)}`);
          if (d < ALC) perto++;
        }
        if (!p) longe++;
      }
      assert.ok(perto > 500, `só ${perto} pontos perto da pista: o caso não mede nada`);
      assert.ok(longe > 4000, `só ${longe} de 6000 pedaços livres da consulta`);
    }
    // e a grama usa o pedaço: nenhuma pergunta por lâmina à pista inteira
    const THREE = await import('three'), { createGrass } = await import('../js/grass.js');
    const { T, E } = mundo(424242), antes = { em: E.em, semMato: E.semMato, naParada: E.naParada, pedaco: E.pedaco };
    let laminas = 0, pedacos = 0;
    for (const k of ['em', 'semMato', 'naParada']) E[k] = (...a) => { laminas++; return antes[k](...a); };
    E.pedaco = (...a) => { pedacos++; return antes.pedaco(...a); };
    try {
      const g = createGrass({ CFG, rand: (a, b) => (b === undefined ? 0.5 * a : (a + b) / 2), TAU: Math.PI * 2, heightAt: T.heightAt, biomeAt: T.biomeAt,
        WATER_LEVEL: T.WATER_LEVEL, simplex: T.simplex, scene: new THREE.Scene(), sunDir: new THREE.Vector3(0, 1, 0), CITY: T.CITY, VOLCANO: T.VOLCANO });
      for (let i = 0; i < 60; i++) g.update(new THREE.Vector3(150, 0, 455), new THREE.Vector3(), 0);
    } finally { Object.assign(E, antes); }
    assert.ok(pedacos >= CFG.GRASS_CHUNKS ** 2, `${pedacos} pedaços perguntaram pela pista`);
    assert.equal(laminas, 0, `${laminas} consultas à pista inteira`);
  });

  /* navegador e Node discordam no ÚLTIMO dígito das contas. O que muda de lugar
     com 1e-9 m de diferença nasce num canto no jogo e noutro no servidor e nos
     bots: as setas da curva saíam a 27 cm uma da outra, e a bala do jogador
     parava numa placa que o bot não tinha. */
  it('nada muda de lugar com o último dígito: guarda-corpo, placas e postes iguais a 1e-6 com s ± 1e-9', async () => {
    const PA = await import('../js/paradas.js');
    for (const s of SEMENTES.slice(0, 4)) {
      const { T, E } = mundo(s);
      const com = eps => PA.moveisDaPista({ ...E, pontoEm: (q, via) => E.pontoEm(q + eps, via) }, T.heightAt).malhas;
      const a = com(-1e-9), b = com(1e-9);
      assert.equal(a.length, b.length, `${s}: ${a.length} e ${b.length} peças`);
      assert.ok(a.length > 50, `${s}: só ${a.length} peças`);
      let pior = 0, fora = 0;
      a.forEach((m, i) => { const d = m.tris.reduce((x, v, j) => Math.max(x, Math.hypot(v[0] - b[i].tris[j][0], v[1] - b[i].tris[j][1], v[2] - b[i].tris[j][2])), 0); if (d > 1e-6) fora++; pior = Math.max(pior, d); });
      assert.equal(fora, 0, `${s}: ${fora} de ${a.length} peças andam até ${pior.toFixed(3)} m`);
    }
  });

  it('a pista passa por mais de um bioma, sobe a serra e tem a ponte sobre água', () => {
    for (const s of SEMENTES) {
      const { T, E } = mundo(s);
      const b = new Set(E.circuito.pontos.map(p => { const v = T.biomeAt(p.x, p.z); return v < -0.2 ? 'deserto' : v > 0.34 ? 'floresta' : 'campo'; }));
      assert.ok(b.size >= 2, `${s}: só ${[...b]}`);
      const ys = E.circuito.pontos.map(p => p.y);
      assert.ok(Math.max(...ys) - Math.min(...ys) > 15, `${s}: desnível de ${(Math.max(...ys) - Math.min(...ys)).toFixed(1)} m`);
      const x = (E.ponte.x0 + E.ponte.x1) / 2;
      assert.ok(T.heightAt(x, E.ponte.z) < T.WATER_LEVEL - 2, `${s}: a ponte está sobre chão seco (${T.heightAt(x, E.ponte.z).toFixed(1)})`);
    }
  });
});
