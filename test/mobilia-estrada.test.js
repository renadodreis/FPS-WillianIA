/* A MOBÍLIA DAS PARADAS (js/mobilia-estrada.js), em Node puro, semente 424242:
     - todo salão tem forro claro debaixo da laje (era 0x5a5752, quase preto de dia);
     - as seis casas têm cozinha, mesa com cadeiras, sofá e quarto; a loja, prateleira
       e geladeira; a lanchonete, balcão e bancos; a oficina, o carro na vaga;
     - o móvel segura a bala (a reta que atravessa o sofá para nele);
     - o recheio custa pouco: no máximo 500 caixas de bala novas.
   Âncora: as peças DESENHADAS (a lista que js/structures.js desenha), lidas pela
   posição e pela cor, contra a parede que js/paredes.js monta.
   Vermelho visto: sem `forro(...)` na casa, o caso 1 acusa as seis casas sem forro. */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert');

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

describe('Mobília das paradas', () => {
  let T, E, D, W, consulta;
  before(async () => {
    const { createTerrain } = await import('../js/terrain.js');
    const P = await import('../js/paredes.js');
    D = await import('../js/paradas.js');
    T = createTerrain({ lerp, clamp });
    T.buildHeightGrid(1100, 220);
    E = T.estrada;
    W = P.construirMundoSolido({ worldSeed: 424242, heightAt: T.heightAt, slopeAt: T.slopeAt, WATER_LEVEL: T.WATER_LEVEL, CITY: T.CITY });
    consulta = P.criarConsultaParedes(W.paredes);
  });
  const montada = () => D.paradasDe(E, T.heightAt);
  // as casas: o centro de cada sala em mundo (local: x ± 20, z0..z0+8, frente das paradas 'S' ou 'N')
  const casas = () => montada().lugares.filter(l => l.tipo === 'casas').flatMap(l => [-20, 0, 20].map((x, i) => {
    const z0 = i === 1 ? -11 : -9, g = l.frente === 'S' ? 1 : -1;
    return { x: l.x + x * g, z: l.z + (z0 + 4) * g, y: l.y, hx: 4.9, hz: 3.9 };
  }));
  const dentro = (p, c) => Math.abs(p.x - c.x) < c.hx && Math.abs(p.z - c.z) < c.hz;

  it('todo salão tem forro claro rente à laje', () => {
    const { pecas } = montada(), sem = [];
    const saloes = [...casas().map(c => ({ ...c, alto: 2.8, nome: 'casa' })),
      ...montada().lugares.filter(l => l.tipo !== 'casas' && ['posto', 'lanchonete', 'oficina'].includes(l.tipo)).map(l => ({ nome: l.tipo, l }))];
    for (const s of saloes) {
      let c = s;
      if (s.l) {
        const r = { posto: [8, 20, -12, -4, 3.3], lanchonete: [-8, 8, -11, -3, 3.1], oficina: [-9, 7, -13, -3, 4.4] }[s.nome], l = s.l;
        const m = ({ S: (x, z) => [x, z], N: (x, z) => [-x, -z], O: (x, z) => [-z, x], L: (x, z) => [z, -x] })[l.frente];
        const [ax, az] = m((r[0] + r[1]) / 2, (r[2] + r[3]) / 2), [wx, wz] = m(r[1] - r[0], r[3] - r[2]);
        c = { x: l.x + ax, z: l.z + az, y: l.y, hx: Math.abs(wx) / 2 - 0.3, hz: Math.abs(wz) / 2 - 0.3, alto: r[4], nome: s.nome };
      }
      const forro = pecas.filter(p => p.cor === 0xe6e1d4 && dentro(p, c) && Math.abs(p.y + p.h / 2 - (c.y + c.alto)) < 0.02);
      const area = forro.reduce((a, p) => a + p.w * p.d, 0), sala = 4 * c.hx * c.hz;
      if (area < 0.8 * sala) sem.push(`${c.nome} em ${c.x | 0},${c.z | 0}: ${(area / sala * 100).toFixed(0)} % de forro`);
    }
    assert.equal(saloes.length, 9);
    assert.deepEqual(sem, []);
  });

  it('cada casa tem cozinha, mesa com quatro cadeiras, sofá e quarto', () => {
    const { pecas } = montada(), falta = [];
    for (const c of casas()) {
      const aqui = pecas.filter(p => p.recheio && dentro(p, c));
      const conta = (w, h, d) => aqui.filter(p => Math.abs(p.h - h) < 0.01 && (Math.abs(p.w - w) < 0.01 && Math.abs(p.d - d) < 0.01 || Math.abs(p.w - d) < 0.01 && Math.abs(p.d - w) < 0.01)).length;
      const itens = { 'assento de cadeira': conta(0.4, 0.04, 0.4), fogão: conta(0.6, 0.88, 0.55), geladeira: conta(0.66, 1.66, 0.6), 'cama de casal': conta(1.4, 0.22, 1.93), 'guarda-roupa': conta(1.4, 2.05, 0.55), 'assento do sofá': conta(2.1, 0.32, 0.84) };
      for (const [k, n] of Object.entries(itens)) if (n < (k === 'assento de cadeira' ? 4 : 1)) falta.push(`casa ${c.x | 0},${c.z | 0}: ${k} ${n}`);
    }
    assert.equal(casas().length, 6);
    assert.deepEqual(falta, []);
  });

  it('a loja tem geladeira de cinco portas, a lanchonete bancos e a oficina a garagem vazia', () => {
    const { recheios } = montada(), por = t => recheios.find(r => r.x === montada().lugares.find(l => l.tipo === t).x).pecas;
    const tem = (lista, w, h, d) => lista.some(p => Math.abs(p.h - h) < 0.01 && (Math.abs(p.w - w) < 0.01 && Math.abs(p.d - d) < 0.01 || Math.abs(p.w - d) < 0.01 && Math.abs(p.d - w) < 0.01));
    assert.ok(tem(por('posto'), 4, 2.15, 0.6), 'loja sem a geladeira de 5 portas');
    assert.equal(por('lanchonete').filter(p => Math.abs(p.h - 0.42) < 0.01 && Math.abs(Math.max(p.w, p.d) - 1.1) < 0.01).length, 8, 'lanchonete: 8 bancos');
    // a garagem é de quem chega dirigindo (js/oficina.js, test/oficina): na faixa do carro só o que é riscado no chão
    const box = montada().lugares.find(l => l.tipo === 'oficina').box, na = por('oficina').filter(p => Math.abs(p.x - box.x) - p.w / 2 < 3.5 && Math.abs(p.z - box.z) - p.d / 2 < 1.4 && p.h > 0.03);
    assert.deepEqual(na.map(p => [p.x - box.x, p.z - box.z, p.h]), []);
  });

  it('a reta que atravessa o sofá e a geladeira para neles', () => {
    const { pecas } = montada(), presas = [];
    for (const c of casas()) {
      const aqui = pecas.filter(p => p.recheio && p.solida && !p.laje && dentro(p, c) && p.h > 0.3);
      for (const p of aqui) {
        const y = p.y, ao = p.w < p.d ? 'x' : 'z';
        const a = { x: p.x, y, z: p.z }, b = { x: p.x, y, z: p.z };
        if (ao === 'x') { a.x -= p.w / 2 + 0.02; b.x += p.w / 2 + 0.02; } else { a.z -= p.d / 2 + 0.02; b.z += p.d / 2 + 0.02; }
        if (!consulta.segmentoBloqueado(a, b)) presas.push(`${p.cor.toString(16)} em ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
      }
    }
    assert.deepEqual(presas, []);
  });

  it('a cabana: a bala passa pelas duas janelas e para na tora; o meio da sala, onde nasce o item, fica livre', async () => {
    const P = await import('../js/paredes.js');
    for (const flip of [false, true]) {
      const pecas = P.pecasCabana(0, 0, 0, flip), paredes = pecas.filter(p => p.solida).map(p => P.caixaDaPeca(p, p.laje ? { noCollide: true } : null));
      const c = P.criarConsultaParedes(paredes), { W, D } = P.dimensoesCabana(flip), xf = -(1.2 + (W - 1.2) / 2) / 2;
      const tiro = (a, b) => c.segmentoBloqueado(a, b);
      assert.equal(tiro({ x: W / 2 + 1, y: 1.5, z: 0 }, { x: W / 2 - 0.5, y: 1.5, z: 0 }), false, 'janela da lateral fechada');
      assert.equal(tiro({ x: xf, y: 1.5, z: D / 2 + 1 }, { x: xf, y: 1.5, z: D / 2 - 0.5 }), false, 'janela da frente fechada');
      assert.equal(tiro({ x: W / 2 + 1, y: 0.7, z: 0 }, { x: W / 2 - 0.5, y: 0.7, z: 0 }), true, 'peitoril não segura bala');
      assert.equal(tiro({ x: W / 2 + 1, y: 1.5, z: 1.2 }, { x: W / 2 - 0.5, y: 1.5, z: 1.2 }), true, 'pano ao lado da janela não segura bala');
      const corpo = paredes.filter(w => !w.noCollide && w.y1 > 0.3 && w.y0 < 1.8 && w.x1 - w.x0 < W);
      assert.ok(!corpo.some(w => Math.hypot(Math.max(w.x0, Math.min(0, w.x1)), Math.max(w.z0, Math.min(0, w.z1))) < 0.8), 'móvel no meio da sala');
      const cores = new Set(pecas.filter(p => p.recheio).map(p => p.cor));
      for (const [nome, cor] of [['cama', 0x8d3a2a], ['lareira', 0x8b857a], ['brasa', 0xff8a2e]]) assert.ok(cores.has(cor), `cabana sem ${nome}`);
    }
  });

  it('a ruína: topo quebrado, coluna caída e acampamento, e o ponto do item (x + 1, z + 1) livre', async () => {
    const P = await import('../js/paredes.js');
    for (const alturas of [[1.4, 1.6, 0.8, 1.2], [2.2, 1.0, 1.4, 0.7]]) {
      const pecas = P.pecasRuina(0, 0, 0, alturas), corpo = pecas.filter(p => p.solida && !p.laje).map(p => P.caixaDaPeca(p));
      const topos = pecas.filter(p => p.solida && Math.abs(p.z + 2) < 0.25 && p.y - p.h / 2 > 0.7 + alturas[0] / 2 - 0.01).map(p => +(p.y + p.h / 2).toFixed(2));
      assert.ok(new Set(topos).size >= 3, `topo do muro do fundo liso: ${topos}`);
      assert.ok(pecas.some(p => p.solida && p.x - p.w / 2 > 3 && p.d > 1.5 && p.h < 0.8), 'sem a coluna caída');
      assert.ok(pecas.some(p => p.recheio && p.cor === 0x2a211a), 'sem a fogueira do acampamento');
      assert.ok(!corpo.some(w => Math.hypot(Math.max(w.x0 - 1, 0, 1 - w.x1), Math.max(w.z0 - 1, 0, 1 - w.z1)) < 0.45 && w.y1 > 0.3), 'móvel em cima do ponto do item');
    }
  });

  it('o recheio das paradas custa no máximo 400 caixas de bala', () => {
    const n = montada().recheios.reduce((a, r) => a + r.pecas.filter(p => p.solida).length, 0);
    assert.ok(n > 300 && n <= 400, `${n} caixas de bala no recheio`);
  });
});
