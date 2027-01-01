/* A BALA NA BOMBA DO POSTO (js/posto.js `bala`), em Node puro, semente 424242.
   O ponto de impacto é o que o tiro do jogador devolve na parede: aqui ele sai de
   uma reta contra as paredes de js/paredes.js (a bomba é caixa sólida lá), não
   do centro que o posto guarda — a âncora é a caixa desenhada.
     - tiro que para na bomba tira vida; o que para na coluna ao lado, não;
     - no zero ela estoura uma vez, fica queimada na malha e fuma por ~20 s;
     - JOGAR DE NOVO devolve a cor; fora do solo, a bala não conta.
   Vermelho visto: com `bala` devolvendo sem descontar, o caso 1 acusa vida 160. */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert');

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const vetor = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } });

describe('Bala na bomba do posto', () => {
  let lugar, consulta, desenho, criarPosto, POSTO;
  before(async () => {
    const { createTerrain } = await import('../js/terrain.js');
    const P = await import('../js/paredes.js'), D = await import('../js/paradas.js');
    ({ criarPosto, POSTO } = await import('../js/posto.js'));
    const T = createTerrain({ lerp, clamp });
    T.buildHeightGrid(1100, 220);
    const W = P.construirMundoSolido({ worldSeed: 424242, heightAt: T.heightAt, slopeAt: T.slopeAt, WATER_LEVEL: T.WATER_LEVEL, CITY: T.CITY });
    consulta = P.criarConsultaParedes(W.paredes);
    const m = D.paradasDe(T.estrada, T.heightAt);
    lugar = m.lugares.find(l => l.tipo === 'posto');
    // a malha desenhada: os vértices das caixas do posto, com cor (o que js/structures.js mescla)
    const pecas = m.pecas.filter(p => Math.abs(p.x - lugar.x) < 30 && Math.abs(p.z - lugar.z) < 20), xyz = [], rgb = [];
    for (const p of pecas) for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { xyz.push([p.x + i * p.w / 2, p.y + j * p.h / 2, p.z + k * p.d / 2]); rgb.push([0.6, 0.2, 0.15]); }
    const attr = (a) => ({ count: a.length, getX: i => a[i][0], getY: i => a[i][1], getZ: i => a[i][2], setXYZ(i, x, y, z) { a[i] = [x, y, z]; }, addUpdateRange(s, n) { this.faixa = [s, n]; }, clearUpdateRanges() {}, needsUpdate: false });
    desenho = { geometry: { attributes: { position: attr(xyz), color: attr(rgb) } }, rgb };
  });

  /* o tiro sai a `dx` m da bomba, ao longo da ilha, na altura `h`, e para onde as paredes param */
  function tiro(b, dx, h) {
    const a = { x: b.x + dx, y: lugar.y + h, z: b.z }, f = { x: b.x - dx, y: lugar.y + h, z: b.z };
    const n = 400;
    for (let i = 1; i <= n; i++) {
      const p = { x: a.x + (f.x - a.x) * i / n, y: a.y + (f.y - a.y) * i / n, z: a.z + (f.z - a.z) * i / n };
      if (consulta.segmentoBloqueado(a, p)) return p;
    }
    return null;
  }

  it('a bala que para na bomba tira vida; na coluna da cobertura, não', () => {
    let explodiu = 0;
    const posto = criarPosto({ lugar, worldSeed: 424242, state: {}, getGrenades: () => ({ explode() { explodiu++; } }), vetor, solo: () => true, malha: () => desenho, FX: { spawnParticle() {} }, agora: () => 0 });
    const b = posto.bombas[0], p = tiro(b, 3, 1.2);
    assert.ok(p && Math.abs(p.x - b.x) < 0.4, `a reta não parou na bomba (${p && p.x.toFixed(2)})`);
    assert.equal(posto.bala(p, 30), true);
    assert.equal(b.vida, POSTO.VIDA_BOMBA - 30);
    const coluna = { x: lugar.x - 13.5 + 0.22, y: lugar.y + 2, z: lugar.z + 2.2 };   // face da coluna da cobertura
    assert.equal(posto.bala(coluna, 30), false);
    assert.equal(posto.bombas.reduce((s, q) => s + q.vida, 0), 4 * POSTO.VIDA_BOMBA - 30);
    assert.equal(explodiu, 0);
  });

  it('no zero estoura uma vez, fica queimada, fuma uns 20 s e JOGAR DE NOVO a devolve', () => {
    let explodiu = 0, fumaca = [], t = 0;
    const posto = criarPosto({ lugar, worldSeed: 424242, state: {}, getGrenades: () => ({ explode() { explodiu++; } }), vetor, solo: () => true, malha: () => desenho, FX: { spawnParticle: (p, v) => fumaca.push([t, p.y, v.y]) }, agora: () => t });
    const b = posto.bombas[1], p = tiro(b, -3, 1.0);
    for (let i = 0; i < 10; i++) posto.bala(p, 35);
    assert.equal(explodiu, 1, 'estourou mais de uma vez (ou nenhuma)');
    assert.ok(b.estourou);
    const minhas = b.cores.ids;
    assert.ok(minhas.length >= 16, `só ${minhas.length} vértices da bomba na malha`);
    assert.ok(minhas.every(i => desenho.rgb[i][0] < 0.12), 'a bomba não ficou queimada');
    for (t = 0; t < 30; t += 1 / 30) posto.update();
    const ultima = Math.max(...fumaca.map(f => f[0]));
    assert.ok(fumaca.length > 100 && ultima > 18 && ultima <= 20.05, `fumaça: ${fumaca.length} partículas, a última em ${ultima.toFixed(1)} s`);
    assert.ok(fumaca.every(f => f[1] >= lugar.y + 1.8 && f[2] > 0), 'a fumaça não sai do alto da bomba subindo');
    posto.recomecar();
    assert.ok(minhas.every(i => Math.abs(desenho.rgb[i][0] - 0.6) < 1e-9), 'JOGAR DE NOVO não devolveu a cor');
    assert.equal(b.vida, POSTO.VIDA_BOMBA);
  });

  it('fora do solo a bala não conta', () => {
    const posto = criarPosto({ lugar, worldSeed: 424242, state: {}, vetor, solo: () => false, malha: () => desenho });
    const b = posto.bombas[2];
    assert.equal(posto.bala({ x: b.x, y: lugar.y + 1, z: b.z + 0.42 }, 200), false);
    assert.equal(b.vida, POSTO.VIDA_BOMBA);
  });

  /* na partida online ela vai ao servidor (test/posto-servidor): a bomba, o dano e a arma; a vida daqui não muda */
  it('online a bala na bomba vai ao servidor, e a coluna não', () => {
    const pedidos = [], rede = { bombaBala: (i, dano, arma) => pedidos.push([i, dano, arma]), bombaExplosao() {} };
    const posto = criarPosto({ lugar, worldSeed: 424242, state: {}, vetor, solo: () => false, malha: () => desenho, Veiculos: { itens: [], rede } });
    const b = posto.bombas[2], p = tiro(b, 3, 1.2);
    assert.equal(posto.bala(p, 26, 'FUZIL'), true);
    assert.equal(posto.bala({ x: lugar.x - 13.5 + 0.22, y: lugar.y + 2, z: lugar.z + 2.2 }, 26, 'FUZIL'), false);
    assert.deepEqual(pedidos, [[2, 26, 'FUZIL']]);
    assert.equal(b.vida, POSTO.VIDA_BOMBA, 'online a vida mudou na tela');
  });
});
