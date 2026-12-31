/* AS PARADAS E OS MÓVEIS DA PISTA, em Node puro, com a semente de sempre:
     - quem vem da pista ENTRA a pé em cada construção e chega ao baú;
     - o que se desenha sólido segura a bala, e o vão deixa passar;
     - nada disso fica em cima do asfalto. */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert');

const RAIO = 0.42, ALTURA = 1.8, DEGRAU = 0.65;   // o corpo do jogador (game.js) e o degrau do groundAt
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function semear(seed) {
  let s = seed >>> 0;
  const orig = Math.random;
  Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => { Math.random = orig; };
}

describe('Paradas e móveis da estrada', () => {
  let T, E, W, Ob, D, consultaP, consultaO, moveis;
  before(async () => {
    const { createTerrain } = await import('../js/terrain.js');
    const P = await import('../js/paredes.js'), O = await import('../js/obstaculos.js'), { CFG } = await import('../js/config.js');
    D = await import('../js/paradas.js');
    const solta = semear(424242);
    T = createTerrain({ lerp, clamp }); solta();
    T.buildHeightGrid(1100, 220);
    E = T.estrada;
    const a = { worldSeed: 424242, heightAt: T.heightAt, slopeAt: T.slopeAt, WATER_LEVEL: T.WATER_LEVEL, CITY: T.CITY };
    W = P.construirMundoSolido(a);
    Ob = O.construirObstaculos({ ...a, biomeAt: T.biomeAt, noise: (x, z) => T.simplex.noise(x, z), VOLCANO: T.VOLCANO,
      sitios: W.plano.sites, WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT });
    consultaP = P.criarConsultaParedes(W.paredes);
    consultaO = O.criarConsultaObstaculos(Ob.solidos, { heightAt: T.heightAt });
    moveis = D.moveisDe(E, T.heightAt);
  });

  /* a regra do Structures.collide: caixa sem noCollide, na faixa de altura do corpo */
  const bate = (perto, x, y, z) => perto.some(w => {
    if (y + ALTURA < w.y0 || y >= w.y1 - 0.12) return false;
    const nx = clamp(x, w.x0, w.x1), nz = clamp(z, w.z0, w.z1);
    return (x - nx) ** 2 + (z - nz) ** 2 < RAIO * RAIO;
  });

  it('da pista se entra a pé em cada parada e se chega ao baú', () => {
    const { lugares, pisos } = D.paradasDe(E, T.heightAt);
    const comBau = lugares.filter(l => l.bau);
    assert.equal(comBau.length, 7);
    for (const l of comBau) {
      const R = 34, passo = 0.25, N = Math.round(2 * R / passo) + 1;
      const perto = W.paredes.filter(w => !w.noCollide && w.x1 > l.x - R - 1 && w.x0 < l.x + R + 1 && w.z1 > l.z - R - 1 && w.z0 < l.z + R + 1);
      const chao = (x, z, y) => { let g = T.heightAt(x, z); for (const p of pisos) if (!p.ramp && x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && p.y <= y + DEGRAU && p.y > g) g = p.y; return g; };
      const visto = new Uint8Array(N * N), fila = [];
      const ini = E.pontoEm(E.paradas.find(p => p.x === l.x && p.z === l.z).s, E.circuito);
      const pi = Math.round((ini.x - l.x + R) / passo), pj = Math.round((ini.z - l.z + R) / passo);
      assert.ok(pi >= 0 && pi < N && pj >= 0 && pj < N, `${l.tipo}: a pista passa a mais de ${R} m`);
      fila.push([pi, pj, T.heightAt(ini.x, ini.z)]); visto[pj * N + pi] = 1;
      let chegou = false;
      for (let k = 0; k < fila.length && !chegou; k++) {
        const [i, j, y] = fila[k];
        if (Math.hypot(i * passo - R + l.x - l.bau.x, j * passo - R + l.z - l.bau.z) < 1.2) chegou = true;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const u = i + a, v = j + b;
          if (u < 0 || v < 0 || u >= N || v >= N || visto[v * N + u]) continue;
          const x = u * passo - R + l.x, z = v * passo - R + l.z, g = chao(x, z, y);
          if (g > y + DEGRAU || bate(perto, x, g, z)) continue;
          visto[v * N + u] = 1; fila.push([u, v, g]);
        }
      }
      assert.ok(chegou, `${l.tipo} (${l.x | 0}, ${l.z | 0}): não se chega ao baú a pé`);
      assert.ok(!bate(perto, l.bau.x, l.y, l.bau.z), `${l.tipo}: o baú nasce dentro de parede`);
    }
  });

  /* de noite: o que se procura numa parada tem lâmpada por perto. Mede a luz que o chão recebe (js/luzassada.js) no baú, no carro
     que se pega e na entrada, contra a do chão do posto, debaixo da cobertura. Antes o mirante não tinha lâmpada nenhuma,
     o caminhão do celeiro ficava no breu e as casas acendiam só por dentro */
  it('de noite há luz no baú, no carro que se pega e na entrada de cada parada', async t => {
    const { lugares, luzes, vagas } = D.paradasDe(E, T.heightAt), Luz = await import('../js/luzassada.js'), L = Luz.criarLuzAssada(await import('three'), luzes);
    const chega = (x, z, y) => Math.max(...L.em(x, y, z, 0, 1, 0)), r = {}, escuros = [];
    const ve = (nome, x, z, y, min = 0.06) => { const v = chega(x, z, y); r[nome] = +v.toFixed(3); if (v < min) escuros.push(`${nome}: ${v.toFixed(3)}`); };
    for (const l of lugares) {
      const perto = q => Math.hypot(q.x - l.x, q.z - l.z) < 40;
      if (l.bau) ve(`${l.tipo} baú`, l.bau.x, l.bau.z, l.y);
      vagas.filter(perto).forEach(v => ve(`${l.tipo} ${v.tipo}`, v.x, v.z, l.y));
      /* a frente olha para a pista: `lado` é o rumo dela, e a entrada fica nesse rumo */
      const p = E.paradas.find(q => q.x === l.x && q.z === l.z); if (!p) continue;
      const g = { S: 0, L: 1, N: 2, O: 3 }[p.frente] * Math.PI / 2, em = (a, b) => [l.x + a * Math.cos(g) + b * Math.sin(g), l.z - a * Math.sin(g) + b * Math.cos(g)];
      if (l.tipo === 'casas') for (const [i, a, b] of [[0, -19.6, 0], [1, -0.4, -2], [2, 20.4, 0]]) ve(`casas varanda ${i} ${l.x | 0}`, ...em(a, b), l.y + 0.12, 0.2);   // a de dentro atravessa a parede na conta, e já dava 0,09
      if (l.tipo === 'mirante') { ve('mirante luneta', ...em(0, -10.5), l.y + 0.6); ve('mirante entrada', ...em(-10.5, 7), l.y); }
      const n = luzes.filter(perto).length; assert.ok(n <= 6, `${l.tipo}: ${n} lâmpadas, e quem se mexe só ouve 6 (VIVAS)`);
    }
    t.diagnostic(JSON.stringify(r));
    assert.deepEqual(escuros, []);
  });

  it('peça desenhada sem parede é só chapa fina sobre algo sólido, ou piso', () => {
    const { pecas } = D.paradasDe(E, T.heightAt), solidas = pecas.filter(p => p.solida);
    const soltas = [];
    for (const p of pecas) {
      if (p.solida) continue;
      const chao = T.heightAt(p.x, p.z);
      if (p.y + p.h / 2 < chao + 0.22) continue;                       // calçada, laje do chão
      // cada canto da peça fica a no máximo 12 cm de um sólido
      const longe = [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => [-1, 0, 1].map(k => [p.x + i * p.w / 2, p.y + j * p.h / 2, p.z + k * p.d / 2])))
        .reduce((m, [x, y, z]) => Math.max(m, Math.min(...solidas.map(q => Math.hypot(Math.max(0, Math.abs(x - q.x) - q.w / 2), Math.max(0, Math.abs(y - q.y) - q.h / 2), Math.max(0, Math.abs(z - q.z) - q.d / 2))))), 0);
      if (longe > 0.12) soltas.push(`${p.cor.toString(16)} ${p.w.toFixed(2)}×${p.h.toFixed(2)}×${p.d.toFixed(2)} em ${p.x.toFixed(1)},${(p.y - chao).toFixed(1)},${p.z.toFixed(1)}: ${longe.toFixed(2)} m`);
    }
    assert.deepEqual(soltas, []);
  });

  it('toda parada é anunciada nos dois sentidos, à distância que a placa diz, na altura de quem passa e sem nada na frente', async () => {
    const { PINTURA, ATLAS } = await import('../js/estradadesenho.js'), noVao = p => p.x > E.ponte.x0 && p.x < E.ponte.x1 && Math.abs(p.z - E.ponte.z) < 1;
    const pista = p => (noVao(p) ? E.ponte.y : T.heightAt(p.x, p.z));
    assert.equal(E.paradas.length, 7);
    for (const q of E.paradas) for (const mao of [1, -1]) {
      const nome = 'P_' + q.tipo.toUpperCase(), quem = `${nome} para quem ${mao > 0 ? 'vai' : 'volta'}`, achadas = [];
      for (const [d, t] of [[130, nome], [100, nome + '_100']]) { const p = E.pontoEm(q.s - d * mao, E.circuito); for (const l of moveis.letreiros) if (l.texto === t && Math.hypot(l.x - p.x, l.z - p.z) < 9 && (l.nx * p.tx + l.nz * p.tz) * mao < -0.99) achadas.push([l, p, q.s - d * mao]); }
      assert.equal(achadas.length, 1, `${quem}: ${achadas.length} placas`);
      const [l, p, s] = achadas[0], alto = l.y - pista(p); assert.ok(PINTURA[l.texto], `${quem}: sem pintura`);
      assert.ok(alto > 1.5 && alto < 4, `${quem}: a placa está a ${alto.toFixed(1)} m da altura da pista`);
      let tapada = 0; const D = []; for (let d = 10; d <= 60; d += 5) D.push(d);
      for (const d of D) { const v = E.pontoEm(s - d * mao, E.circuito), olho = { x: v.x, y: pista(v) + 1.6, z: v.z }, ate = { x: l.x + l.nx * 0.3, y: l.y, z: l.z + l.nz * 0.3 }; if (consultaP.segmentoBloqueado(olho, ate) || consultaO.segmentoBloqueado(olho, ate)) tapada++; }
      assert.ok(tapada <= 2, `${quem}: tapada em ${tapada} de ${D.length} distâncias`);   // um poste passa na frente por um instante
    }
    /* no atlas ninguém pinta por cima de ninguém */
    const cel = Object.entries(PINTURA);
    for (const [i, [a, p]] of cel.entries()) {
      assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= ATLAS.L && p.y + p.h <= ATLAS.A, `${a} sai do atlas`);
      for (const [b, o] of cel.slice(i + 1)) assert.ok(p.x + p.w <= o.x || o.x + o.w <= p.x || p.y + p.h <= o.y || o.y + o.h <= p.y, `${a} por cima de ${b}`);
    }
  });

  it('telhado, guarda-corpo, placa e poste seguram a bala; por baixo do guarda-corpo ela passa', () => {
    // `soDesenho` é enfeite rente: a bala para no que está logo atrás dele, a até 12 cm (a regra das chapas, acima)
    const malhas = [...D.paradasDe(E, T.heightAt).malhas, ...moveis.malhas];
    let tiros = 0, passou = 0;
    const onde = {};
    for (const m of malhas) for (let i = 0; i < m.tris.length; i += 3) {
      const [a, b, c] = [m.tris[i], m.tris[i + 1], m.tris[i + 2]];
      const u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(...n);
      if (L < 1e-6) continue;
      const p = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3), q = p.map((w, k) => w + n[k] / L * 0.4), f = p.map((w, k) => w - n[k] / L * (m.soDesenho ? 0.12 : 0.01));
      if (m.soDesenho && p[1] < T.heightAt(p[0], p[2]) + 0.22) continue;     // pintura e mancha no chão
      if (q[1] < T.heightAt(q[0], q[2]) + 0.05 || p[1] < T.heightAt(p[0], p[2])) continue;
      tiros++;
      const de = { x: q[0], y: q[1], z: q[2] }, ate = { x: f[0], y: f[1], z: f[2] };
      if (!consultaO.segmentoBloqueado(de, ate) && !(m.soDesenho && consultaP.segmentoBloqueado(de, ate))) { passou++; onde[m.cor.toString(16)] = p.map(w => w.toFixed(2)).join(); }
    }
    assert.ok(tiros > 3000, `só ${tiros} tiros`);
    assert.equal(passou, 0, `${passou} de ${tiros} tiros atravessaram ${JSON.stringify(onde)}`);
    // por cima e por baixo da lâmina
    const g = moveis.corpos.find(c => c.hy === 0.6), y = T.heightAt(g.x, g.z);
    const atira = h => consultaO.segmentoBloqueado({ x: g.x - g.tz * 0.5, y: y + h, z: g.z + g.tx * 0.5 }, { x: g.x + g.tz * 0.5, y: y + h, z: g.z - g.tx * 0.5 });
    assert.equal(atira(0.62), true); assert.equal(atira(1.05), false);
  });

  it('na loja do posto, a bala passa pela porta e pela janela e para na parede', () => {
    const l = D.paradasDe(E, T.heightAt).lugares.find(q => q.tipo === 'posto');   // frente 'S': local = mundo
    const atira = (x, h) => consultaP.segmentoBloqueado({ x: l.x + x, y: l.y + h, z: l.z - 2.5 }, { x: l.x + x, y: l.y + h, z: l.z - 5 });
    assert.deepEqual([atira(14, 1.4), atira(10.6, 1.4), atira(12.8, 1.4), atira(10.6, 0.4), atira(14, 2.7)], [false, false, true, true, true]);
  });

  it('nenhum sólido das paradas nem dos móveis invade o asfalto', () => {
    W.paredes.forEach((p, i) => {
      if (W.origens[i] !== 'parada') return;
      for (const x of [p.x0, p.x1]) for (const z of [p.z0, p.z1]) { const q = E.em(x, z); assert.ok(!q || q.d > 5, `peça a ${q && q.d.toFixed(2)} m do eixo (${x.toFixed(1)}, ${z.toFixed(1)})`); }
    });
    for (const m of moveis.malhas) for (const v of m.tris) {
      const q = E.em(v[0], v[2]);
      // o fio e a cruzeta passam por cima; o resto, do acostamento para fora
      if (v[1] < T.heightAt(v[0], v[2]) + 5) assert.ok(!q || q.d > 5, `móvel a ${q && q.d.toFixed(2)} m do eixo (${v[0].toFixed(1)}, ${v[2].toFixed(1)})`);
    }
  });

  it('tem guarda-corpo onde a pista desce mais de 7 m na beira', () => {
    const falta = [];
    for (const p of E.circuito.pontos) for (const l of [-1, 1]) {
      if (p.vao || Math.abs(p.z - E.ponte.z) < 6 && p.x > E.ponte.x0 - 20 && p.x < E.ponte.x1 + 20) continue;
      const q = [p.x - p.tz * 20 * l, p.z + p.tx * 20 * l];
      if (T.heightAt(p.x, p.z) - Math.max(T.heightAt(...q), -5.5) < 7 || E.naParada(q[0], q[1], 14)) continue;
      if (E.ramais.some(r => { const f = r.pontos[r.pontos.length - 1]; return Math.hypot(p.x - f.x, p.z - f.z) < 30; })) continue;
      const b = [p.x - p.tz * 5.95 * l, p.z + p.tx * 5.95 * l];
      if (!moveis.corpos.some(c => Math.hypot(c.x - b[0], c.z - b[1]) < 14)) falta.push([p.x | 0, p.z | 0, l]);
    }
    assert.deepEqual(falta, []);
  });
});
