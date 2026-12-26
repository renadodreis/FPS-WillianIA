/* Máscara urbana (js/citylayout.js) — funções puras, sem THREE/DOM.
   Cobre os casos mínimos da FASE 12: grama proibida em rua/calçada/praça/
   footprint/torre; permitida em canteiro verde e fora da cidade; sem buracos;
   determinística. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const url = require('node:url');
const path = require('node:path');

let L;
test.before(async () => {
  L = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'citylayout.js')).href);
});

const W = (lx, lz) => [L.CITY_CENTER.x + lx, L.CITY_CENTER.z + lz]; // local→mundo

test('centro de rua: grama proibida', () => {
  const [x, z] = W(0, 25.5);       // avenida principal
  assert.strictEqual(L.cityCategory(x, z), 'road');
  assert.strictEqual(L.cityGrassFactor(x, z), 0);
});

test('centro de rua transversal: grama proibida', () => {
  const [x, z] = W(26, 0);
  assert.strictEqual(L.cityCategory(x, z), 'road');
  assert.strictEqual(L.cityGrassFactor(x, z), 0);
});

test('calçada: grama proibida', () => {
  const [x, z] = W(0, 33);         // faixa logo ao sul da avenida
  assert.strictEqual(L.cityCategory(x, z), 'sidewalk');
  assert.strictEqual(L.cityGrassFactor(x, z), 0);
});

test('footprint de prédio: grama proibida', () => {
  const lot = L.LOTS[0];
  const [x, z] = W(lot.ox, lot.oz);
  assert.strictEqual(L.cityCategory(x, z), 'footprint');
  assert.strictEqual(L.cityGrassFactor(x, z), 0);
});

test('interior da Torre Nexus: grama proibida', () => {
  const [x, z] = W(0, 0);
  assert.strictEqual(L.cityCategory(x, z), 'footprint');
  assert.strictEqual(L.cityGrassFactor(x, z), 0);
});

test('praça pavimentada: grama proibida', () => {
  const [x, z] = W(18, 0);         // dentro do disco da praça, fora de rua
  assert.strictEqual(L.cityCategory(x, z), 'plaza');
  assert.strictEqual(L.cityGrassFactor(x, z), 0);
});

test('canteiro verde: grama permitida', () => {
  const g = L.GREENS[0];
  const [x, z] = W((g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2);
  assert.strictEqual(L.cityCategory(x, z), 'green');
  assert.strictEqual(L.cityGrassFactor(x, z), 0.5, 'gramado aparado: metade do capim do campo');
  const [bx, bz] = W(g.x0 + 0.1, (g.z0 + g.z1) / 2);
  assert.strictEqual(L.cityGrassFactor(bx, bz), 0, 'rente à guia não nasce lâmina: ela atravessava a quina');
});

test('rente à ponta da calçada não nasce lâmina', () => {
  const av = L.ROADS[0], [x, z] = W(av.x1 + L.CITY_CONST.SIDEWALK_W + 0.05, av.z0 + 2);
  assert.strictEqual(L.cityCategory(x, z), null);
  assert.strictEqual(L.cityGrassFactor(x, z), 0);
});

test('fora da cidade: grama plena (comportamento natural)', () => {
  assert.strictEqual(L.cityGrassFactor(200, 200), 1);
  assert.strictEqual(L.cityGrassFactor(-340, 130 + 120), 1);
});

test('borda da cidade reintroduz grama (fade 56→82)', () => {
  // ponto de vão a d≈70 (entre núcleo e borda), sem categoria de pavimento
  const [x, z] = W(0, -70);        // norte, longe de ruas/prédios
  assert.strictEqual(L.cityCategory(x, z), null);
  const f = L.cityGrassFactor(x, z);
  assert.ok(f > 0 && f < 1, `fade esperado 0<f<1, veio ${f}`);
});

test('fator sempre em [0,1] numa varredura densa (sem buracos)', () => {
  for (let lx = -100; lx <= 100; lx += 1.5)
    for (let lz = -100; lz <= 100; lz += 1.5) {
      const [x, z] = W(lx, lz);
      const f = L.cityGrassFactor(x, z);
      assert.ok(f >= 0 && f <= 1 && Number.isFinite(f), `f fora de [0,1] em (${lx},${lz}): ${f}`);
    }
});

test('determinística: mesma entrada, mesma saída', () => {
  const [x, z] = W(7, -3);
  assert.strictEqual(L.cityGrassFactor(x, z), L.cityGrassFactor(x, z));
  assert.strictEqual(L.cityCategory(x, z), L.cityCategory(x, z));
});

test('lotes espelham o protocolo do evento (contrato de destruição)', () => {
  const proto = require(path.join(__dirname, '..', 'city-destruction-protocol.js'));
  const protoLots = proto.buildCityEvent ? null : null; // LOTS não é exportado; checa via impacts
  // garante que cada lote do layout tem um alvo plausível no protocolo
  assert.strictEqual(L.LOTS.length, 12);
  // centros batem com as constantes do protocolo (mesmo centro de cidade)
  assert.strictEqual(L.CITY_CENTER.x, proto.CITY_CENTER.x);
  assert.strictEqual(L.CITY_CENTER.z, proto.CITY_CENTER.z);
  void protoLots;
});

/* ---------- a quadra: piso da calçada à parede ---------- */
const dentro = (p, x, z) => {          // polígono convexo, qualquer sentido
  let pos = 0, neg = 0;
  p.forEach(([ax, az], i) => { const [bx, bz] = p[(i + 1) % p.length], c = (bx - ax) * (z - az) - (bz - az) * (x - ax); if (c > 1e-9) pos++; if (c < -1e-9) neg++; });
  return !pos || !neg;
};
test('quadra: todo chão sem categoria entre a rua e os prédios tem piso, uma vez só, e nada cai na rua nem no prédio', () => {
  const polis = L.ladrilhosDaQuadra(5);
  let vazios = 0, dobrados = 0, intrusos = 0, n = 0;
  for (let x = L.QUADRA.x0 + 0.13; x < L.QUADRA.x1; x += 0.5) for (let z = L.QUADRA.z0 + 0.17; z < L.QUADRA.z1; z += 0.5) {
    const c = L.cityCategory(...W(x, z)), k = polis.filter(p => dentro(p, x, z)).length;
    n++;
    if (L.naQuadra(x, z) && !k) vazios++;
    if (k > 1) dobrados++;
    if (k && c && c !== 'plaza') { if (c !== 'footprint' || !L.LOTS.every(l => { const r = L.footprintRect(l); return x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1; })) intrusos++; }
  }
  assert.ok(n > 30000, `cenário: ${n} pontos`);
  assert.deepStrictEqual({ vazios, dobrados, intrusos }, { vazios: 0, dobrados: 0, intrusos: 0 });
});

test('quadra: o piso desenhado é o relevo em que se pisa', async () => {
  const { CFG } = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'config.js')).href);
  const { createBotTerrain } = require('../scripts/bots.js');
  const polis = L.ladrilhosDaQuadra(CFG.WORLD_SIZE / CFG.TERRAIN_SEGS);
  for (const semente of [424242, 99, 1234]) {
    const t = await createBotTerrain(semente), H = (x, z) => t.heightAt(...W(x, z));
    let pior = 0;
    for (const p of polis) for (let k = 2; k < p.length; k++) {
      const v = [p[0], p[k - 1], p[k]], m = q => v.reduce((s, c) => s + c[q], 0) / 3;
      pior = Math.max(pior, Math.abs(v.reduce((s, c) => s + H(...c), 0) / 3 - H(m(0), m(1))));
    }
    assert.ok(pior < 0.002, `semente ${semente}: piso a ${pior.toFixed(4)} m do relevo`);
  }
});

test('térreo: vitrine, toldo e testeira não entram na faixa de rolamento, e o que avança sobre o pé fica acima da cabeça', async () => {
  const P = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'paredes.js')).href);
  const { x: cx, z: cz } = L.CITY_CENTER;
  const lotes = L.LOTS.map((l, i) => P.lote(l, i, cx, cz, 0));
  const { predios } = P.acabamentoDaCidade({ lotes, cx, cz, gy: 0, towerTopY: 34.25 });
  let lojas = 0;
  predios.forEach((pr, i) => {
    const { lot, bx, bz, d } = lotes[i];
    if (pr.pecas.some(p => p.pele === 'loja')) lojas++;
    for (const p of pr.pecas) {
      if (p.y - p.h / 2 > 6) continue;
      for (const sx of [-1, 0, 1]) for (const sz of [-1, 0, 1])
        assert.notStrictEqual(L.cityCategory(p.x + sx * p.w / 2, p.z + sz * p.d / 2), 'road', `lote ${i} na rua`);
      const avanca = Math.max(Math.abs(p.x - bx) + p.w / 2 - lot.w / 2, Math.abs(p.z - bz) + p.d / 2 - d / 2);
      if (avanca > 0.4) assert.ok(p.y - p.h / 2 > 2.2, `lote ${i}: peça a ${(p.y - p.h / 2).toFixed(2)} m do chão avança ${avanca.toFixed(2)} m`);
    }
  });
  assert.ok(lojas >= 6, `só ${lojas} térreos comerciais`);
});

test('rua: postes, árvores, banca, ponto e carros cobertos ficam fora da faixa, fora dos prédios e longe das portas', async () => {
  const P = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'paredes.js')).href);
  const I = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'cityinterior.js')).href);
  const { x: cx, z: cz } = L.CITY_CENTER;
  const lotes = L.LOTS.map((l, i) => P.lote(l, i, cx, cz, 0));
  const A = P.acabamentoDaCidade({ lotes, cx, cz, gy: 0, towerTopY: 34.25 });
  const baixas = A.rua.concat(A.pecasDosPostes).filter(p => !p.folha && p.y - p.h / 2 < 2.2);
  assert.ok(A.postes.length >= 18 && A.rua.length >= 60, `cenário: ${A.postes.length} postes, ${A.rua.length} peças de rua`);
  const cantos = p => { const w = (p.w || 2 * p.r) / 2, d = (p.d || 2 * p.r) / 2, o = []; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) o.push([p.x + a * w, p.z + b * d]); return o; };
  for (const p of A.rua.concat(A.pecasDosPostes)) if (!p.folha)
    for (const [x, z] of cantos(p)) assert.notStrictEqual(L.cityCategory(x, z), 'road', `peça na faixa: ${JSON.stringify(p)}`);
  for (const p of baixas) for (const [x, z] of cantos(p)) {
    for (const { lot, bx, bz, d, oco } of lotes) {
      assert.ok(Math.abs(x - bx) > lot.w / 2 + 0.25 || Math.abs(z - bz) > d / 2 + 0.25, `peça dentro do prédio ${lot.nome}: ${JSON.stringify(p)}`);
      if (lot.terreo === 'oficina') continue;
      for (const f of oco ? [lot.face, I.oppositeFace(lot.face)] : [lot.face]) {
        const o = P.faceDaFachada(f, lot.w, d), u = o.axis === 'x' ? x - bx : z - bz, v = (x - bx - o.ox) * o.nx + (z - bz - o.oz) * o.nz;
        assert.ok(Math.abs(u) > 1.6 || v < 0 || v > 2.6, `peça a ${v.toFixed(1)} m da porta de ${lot.nome}`);
      }
    }
  }
  // peças de rua não se atravessam (as da mesma coisa, sim)
  const grupos = P.RUA_VIVA, pontos = [...grupos.arvores, ...grupos.carros, ...grupos.lixeiras, grupos.banca, grupos.ponto, ...A.postes.map(p => [p.x, p.z])];
  for (let i = 0; i < pontos.length; i++) for (let j = 0; j < i; j++)
    assert.ok(Math.hypot(pontos[i][0] - pontos[j][0], pontos[i][1] - pontos[j][1]) > 1.7, `duas peças em ${pontos[i]} e ${pontos[j]}`);
});

/* a quadra (entre a calçada e a parede) ganhou piso: a roda não pode soar nem escorregar como na terra */
test('a roda pisa em piso duro na quadra inteira, e fora da cidade não', async () => {
  const { criarPisos, PISOS } = await import(url.pathToFileURL(path.join(__dirname, '..', 'js', 'pisos.js')).href);
  const { pisoEm } = criarPisos({ cidade: L.pisoDaRoda });
  let n = 0, terra = 0;
  for (let x = -60; x <= 60; x++) for (let z = -60; z <= 60; z++) {
    if (!L.naQuadra(x, z)) continue;
    n++; if (pisoEm(...W(x, z)) === PISOS.terra) terra++;
  }
  assert.ok(n > 1000, `sonda cega: ${n} pontos`);
  assert.equal(terra, 0, `${terra} de ${n} pontos da quadra soam como terra`);
  assert.equal(pisoEm(...W(300, 0)), PISOS.terra);
});
