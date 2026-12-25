/* ================================================================
   MORRO DO VAGALUME: O ACABAMENTO, em três sementes.

   Cada caso é um defeito que um jogador viu e fotografou andando pelo morro.
   ÂNCORA: a malha que vai para a placa de vídeo (test/helpers/favela-desenho.js)
   e, para a luz, o mapa que o shader lê. A lista de móveis só entra para dizer
   ONDE olhar, e as caixas da planta, o que há atrás.

   Contra a árvore de antes do conserto (989a198) os 20 casos caem, na semente 424242:
   1. térreo do chefe: 125 m² de cimento no chão, 38 triângulos da altura do rodapé à da porta (hoje 0 m² e 744);
   2. 226 triângulos lá dentro com a luz da rua;
   3. 9 pedaços de LED e de quadro no ar;
   4. 15 dos 25 metros da escadaria no escuro, o pior com 0,000 (hoje 0,125);
   5. 512 pontos de terra entre o pórtico e as casas;
   6. 36 pontos de chão sem tinta;
   7. 36 de 396 pontos do pé dos baús com 8 a 10 cm de tinta por cima;
   8. degrau de 32 a 41 cm em 143 lugares, e o pé de quem para na escada a mais de 12 cm do degrau que se vê em 564 de 1 587 pontos;
   9. dois caracóis que não chegam a laje nenhuma;
   10. 274 folhas de palmeira que somem de trás, 49 dentro da mansão;
   11. 202 das 400 retas pelo balcão do bar param no lado de dentro da parede;
   12. a caixa-d'água do heliponto lisa nos 60 pontos;
   13. 286 das 1 440 retas até o mural param num contraforte (hoje 0 a 2);
   14. cinco vielas de 12 sem cor, e a mesma pichação a 1,6 m dela mesma;
   15. muros soltos e barricadas de uma tinta só, sem arte;
   16. nada no céu do sul; 17. 108 lâmpadas sem um cm² aceso para quem está embaixo;
   18. 24 de 24 triângulos de caco no corte de 40 cm; 19. nenhuma das 47 parabólicas com pé: 43 tinham uma haste que acabava 80 cm
   acima da laje; 20. rejunte: 6,77 % da pele numa mancha só (hoje 0,43 %).

   Mutantes, um a um, na árvore de hoje:
   a. `temTerra` pelo peso do ponto, e não pelo que a tela interpola (js/faveladesenho.js): 3 folhas na calçada; sem olhar a terra, 32;
   b. `tapado` sem o piso do quintal (js/favelaenfeites.js): capim saindo do cimento em (489,9; 85,5);
   c. `rasantes` só com o terraço que encosta na tinta (js/favelaparede.js): fresta de 4,5 cm em 9 pontos; `cimentado` sem os
      terraços (js/faveladesenho.js): terra cortada em linha reta na beira do cimento em 15 pontos;
   d. sem `calco`: primeiro degrau de 38 cm; sem `lancesSoltos`: 143 de 32 a 41 cm, e sem o patamar nele: o pé 13 cm acima do último
      degrau, em 19 pontos; a caixa no meio da rampa, e não um quarto de espelho acima do pé dela (`escada`, js/favela.js): o pé até
      18 cm dentro do degrau, em 414 pontos; a rampa das bocas de beco e a da capela como eram (`degrausDasBocas`): 155 e 58;
   e. `longarinas` sempre em z (js/faveladesenho.js): 9 retas batem na viga atravessada no pé da escada da cobertura;
   f. palmeira a 1 m da casa (js/favelamoveis.js): 49 folhas dentro dela;
   g. contraforte até o alto (js/favela.js): 286 retas;
   h. `nova` sem olhar o que há por perto (js/favelafachada.js): a mesma arte a 1,6 m;
   i. cúpula e planta de dentro sem DENTRO: 36 e 54 triângulos na luz da rua; j. sem os pratos da escadaria: 15 metros no escuro;
   k. pé da parabólica a 85 cm da laje (js/favelaenfeites.js): 105 pés no ar.
   l. sem a rampa das escadarias largas (`montar`, js/favela.js): a bota dentro do degrau em 4 369 de 7 150 pontos, até 31 cm.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const Bots = require('../scripts/bots.js');
const { favelaDesenhada, leitura, eixoDaPista, doEixo, importar } = require('./helpers/favela-desenho.js');

const SEMENTES = [424242, 777, 1174428396];
const dentro = (b, x, z, e = 0) => x > b.x0 - e && x < b.x1 + e && z > b.z0 - e && z < b.z1 + e;
const passos = (a, b, d) => Array.from({ length: Math.max(0, Math.ceil((b - a) / d)) }, (_, i) => a + i * d);
const lados = b => [['x', b.x0, -1], ['x', b.x1, 1], ['z', b.z0, -1], ['z', b.z1, 1]];

describe('Morro do Vagalume: o acabamento', () => {
  const M = []; let P, T, uvDaArte, cartazes;
  /* em toda semente: `f` devolve a lista do que está errado */
  const nada = (f, n = 6) => { for (const q of M) { const l = f(q); assert.deepEqual(l.slice(0, n), [], `semente ${q.s}: ${l.length} casos`); } };
  const onde = (q, p) => `(${p[0].toFixed(1)}, +${(p[1] - q.y0).toFixed(1)}, ${p[2].toFixed(1)})`;
  before(async () => {
    ({ PELE: P, TRACO: T } = await importar('pelefavela.js')); const At = await importar('favelaatlas.js'); uvDaArte = At.uvDaArte; cartazes = Object.keys(At.arranjo().pecas).filter(n => /^[pc][A-Z]{3,}/.test(n));
    for (const s of SEMENTES) {
      const { t, m, desenho, malhas } = await favelaDesenhada(s, { guarda: false, tinta: true }), H = t.heightAt, L = leitura(malhas), mansao = m.casas.find(c => c.uso === 'mansao');
      const caixas = m.pecas.filter(p => !p.noBullet && !p.movel).concat(desenho.moveis.flatMap(q => (q.caixas || []).filter(c => !c.noBullet)));
      const solido = (p, e = 0.01) => caixas.some(b => dentro(b, p[0], p[2], e) && p[1] > b.y0 - e && p[1] < b.y1 + e);
      /* quanto cimento a tela mostra no ponto: -1 sem tinta (ou a própria folha), 0 terra, 1 cimento, 2 outra pele */
      const cimento = (x, z, teto = H(x, z) + 0.13) => { const [y, r, w] = L.piso(x, z, teto); return !r || r.pele === P.LISO || y < H(x, z) - 0.03 ? -1 : r.pele === P.TERRA ? (r.bits & T.GIRA ? w : 0) : r.pele === P.CIMENTO ? 1 : 2; };
      M.push({ s, t, m, desenho, H, y0: H.favela.y0, L, mansao, solido, cimento, eixo: eixoDaPista(t) });
    }
  });

  it('o térreo do chefe é casa de gente: piso e forro de casa, sala e cozinha com o que usar', t => {
    for (const { s, L, mansao: c } of M) {
      const sala = { x0: c.x0 + 0.4, x1: c.x1 - 0.4, z0: c.z0 + 8.2, z1: c.z1 - 0.4 }, nela = L.todos.filter(r => dentro(sala, r.meio[0], r.meio[2])), area = f => nela.filter(f).reduce((a, r) => a + r.area, 0), cru = r => [P.CIMENTO, P.CONCRETO, P.LAJE].includes(r.pele);
      const chao = area(r => r.n[1] > 0.9 && Math.abs(r.meio[1] - c.y0) < 0.12 && cru(r)), forro = area(r => r.n[1] < -0.9 && Math.abs(r.meio[1] - c.y0 - 3) < 0.4 && r.pele === P.MADEIRA), cheia = nela.filter(r => r.meio[1] > c.y0 + 0.1 && r.meio[1] < c.y0 + 2.3 && Math.max(...r.v.map(v => v[1])) < c.y0 + 2.6).length;
      t.diagnostic(`${s}: ${chao.toFixed(0)} m² de piso cru, ${forro.toFixed(0)} m² de forro de madeira, ${cheia} triângulos entre o rodapé e a porta`);
      assert.ok(chao < 3, `semente ${s}: ${chao.toFixed(0)} m² de cimento no chão da sala`); assert.ok(forro > 60, `semente ${s}: ${forro.toFixed(0)} m² de forro`); assert.ok(cheia > 400, `semente ${s}: sala vazia, ${cheia} triângulos`);
    }
  });
  it('dentro da mansão tudo pega a luz da casa, e não a da rua', () => nada(q => {
    const { L, mansao: c } = q;
    return L.todos.filter(r => dentro(c, r.meio[0], r.meio[2], -0.3) && r.meio[1] > c.y0 + 0.02 && r.meio[1] < c.laje - 0.03 && !r.luz && !(r.bits & (T.DENTRO | T.SEMPRE))).map(r => `pele ${r.pele} ${onde(q, r.meio)}`);
  }));
  it('fita de LED, quadro e emblema da sala do chefe têm parede atrás, na folha inteira', () => nada(q => {
    const { L, m, mansao: c, solido } = q, artes = ['quadro', 'emblema'].map(uvDaArte), pendurado = r => (r.pele === P.LISO && r.bits & T.SEMPRE) || artes.some(([a, b, d, e]) => r.uv.every(([u, v]) => u > a - 1e-4 && u < d + 1e-4 && v > b - 1e-4 && v < e + 1e-4));
    const f = L.todos.filter(r => Math.abs(r.n[1]) < 0.1 && r.meio[1] > m.chefe.sala.y && r.meio[1] < c.laje && dentro(c, r.meio[0], r.meio[2], 0.1) && pendurado(r)); assert.ok(f.length > 20, `cenário: ${f.length} faces`);
    return f.filter(r => [[0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8]].some(w => { const p = [0, 1, 2].map(k => w[0] * r.v[0][k] + w[1] * r.v[1][k] + w[2] * r.v[2][k]); return ![0.03, 0.08, 0.14].some(d => solido(p.map((v, k) => v - r.n[k] * d))); })).map(r => onde(q, r.meio));
  }));
  it('à noite a escadaria se lê inteira: nenhum metro dela no escuro', t => {
    for (const { s, m, desenho, L, H } of M) {
      /* a conta do shader (js/pelefavela.js), sobre o mapa que ele lê */
      const { uLuzes, uLuzO } = desenho.uniforms, { data: D, width: W } = uLuzes.value.image, O = uLuzO.value, suave = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
      const luz = (x, y, z) => { const q = (Math.floor((z - O.z) / 0.6) * W + Math.floor((x - O.x) / 0.6)) * 4, dy = y - O.y - D[q + 3] / 4; return ((D[q] / 255) ** 2 * 0.2126 + (D[q + 1] / 255) ** 2 * 0.7152 + (D[q + 2] / 255) ** 2 * 0.0722) * Math.exp(-dy * dy * (dy > 0 ? 0.45 : 0.03)) * (1 - suave(-0.5, 0.2, dy)) * 2.7; };
      for (const e of m.escadarias.filter(q => q.uso !== 'viela')) {
        const l = passos(e.x0 + 0.5, e.x1, 1).map(x => Math.max(...[0.25, 0.5, 0.75].map(k => { const z = e.z0 + (e.z1 - e.z0) * k; return luz(x, L.piso(x, z, H(x, z) + 0.6)[0], z); })));
        t.diagnostic(`${s} ${e.uso}: o metro mais escuro tem ${Math.min(...l).toFixed(3)}`); assert.equal(l.filter(v => v < 0.1).length, 0, `semente ${s}, ${e.uso}: ${l.filter(v => v < 0.1).length} de ${l.length} metros abaixo de 0,1`);
      }
    }
  });
  it('do pórtico às casas só há cimento, e nenhum pé de mato nasce nele', () => {
    nada(q => {
      const { m, H, eixo, solido, cimento } = q, pontos = passos(446, 465, 0.5).flatMap(x => passos(4, 42, 0.5).map(z => [x, z]));
      for (const c of m.casas) if (c.x0 > 452 && c.x0 < 466) for (const z of passos(c.z0 + 0.2, c.z1, 0.5)) for (const d of [0.4, 1, 1.8, 2.6, 3.4]) pontos.push([c.x0 - d, z]);
      const l = pontos.filter(([x, z]) => doEixo(eixo, x, z) > 6.5 && !solido([x, H(x, z) + 0.3, z], 0.2)); assert.ok(l.length > 1800, `cenário: ${l.length} pontos`);
      return l.filter(p => cimento(...p) < 0.5 && cimento(...p) >= 0).map(p => p.join('; '));
    });
    let pes = 0; nada(({ L, H, cimento }) => {
      const l = [], ja = new Set();
      for (const r of L.todos) {                                                       // folha de capim ou de muda: verde, estreita, com o pé no chão
        const [a, b, c] = r.cor, Y = r.v.map(p => p[1]), p = r.v[Y.indexOf(Math.min(...Y))], k = `${Math.round(p[0] / 0.8)},${Math.round(p[2] / 0.8)}`;
        if (r.pele !== P.LISO || b < a * 1.05 || b < c * 2 || r.area > 0.12 || Math.max(...Y) - p[1] < 0.3 || Math.abs(p[1] - H(p[0], p[2])) > 0.13 || ja.has(k)) continue;
        ja.add(k); pes++; if (cimento(p[0], p[2], Math.max(...Y)) >= 0.5) l.push(`${p[0].toFixed(1)}; ${p[2].toFixed(1)}`);
      }
      return l;
    }); assert.ok(pes > 90, `cenário: ${pes} pés de mato`);
  });
  it('o chão em que se pisa está pintado, sem fresta na beira do terraço', () => {
    nada(({ m, H, L, eixo }) => {                                                      // 9,6 m do eixo: antes disso é acostamento, do relevo
      const G = 4, grade = new Map(), casas = m.casas, l = []; for (const b of m.pecas) if (!b.noBullet) for (let i = Math.floor(b.x0 / G); i <= b.x1 / G; i++) for (let k = Math.floor(b.z0 / G); k <= b.z1 / G; k++) { const c = i * 4096 + k; if (!grade.has(c)) grade.set(c, []); grade.get(c).push(b); }
      for (const x of passos(Math.min(...casas.map(c => c.x0)) + 0.12, Math.max(...casas.map(c => c.x1)), 0.25)) for (const z of passos(Math.min(...casas.map(c => c.z0)) + 0.12, Math.max(...casas.map(c => c.z1)), 0.25)) {
        const h = H(x, z); if (doEixo(eixo, x, z) < 9.6 || (grade.get(Math.floor(x / G) * 4096 + Math.floor(z / G)) || []).some(b => dentro(b, x, z) && b.y0 < h + 1.7 && b.y1 > h - 0.02)) continue;
        if (L.piso(x, z, h + 0.3)[0] < h - 0.02) l.push(`${x.toFixed(1)}; ${z.toFixed(1)}`);
      }
      return l;
    });
    let beiras = 0; nada(({ m, L, H, cimento }) => {                                   // e a terra não começa em linha reta na beira do cimento dele
      const aterros = m.pecas.filter(p => p.parte === 'aterro');
      return aterros.flatMap(p => lados(p).flatMap(([eixo, f, s]) => [0.1, 0.3, 0.5, 0.7, 0.9].flatMap(k => {
        const em = d => (eixo === 'x' ? [f + s * d, p.z0 + (p.z1 - p.z0) * k] : [p.x0 + (p.x1 - p.x0) * k, f + s * d]), fora = em(0.1), segue = aterros.some(q => q !== p && dentro(q, ...fora) && Math.abs(q.y1 - p.y1) < 1e-3) || [0.05, 0.3].every(d => Math.abs(H(...em(d)) - p.y1) < 0.03);
        if (!segue || m.pecas.some(b => b !== p && b.parte !== 'aterro' && !b.noBullet && dentro(b, ...fora, 0.1) && b.y0 < p.y1 + 0.1 && b.y1 > p.y1 + 0.02)) return [];       // só onde o chão continua na mesma cota
        beiras++; const [a, b] = [-0.01, 0.01].map(d => L.piso(...em(d), p.y1 + 0.2)[0]), [de, c] = [-0.05, 0.05].map(d => cimento(...em(d), p.y1 + 0.2)), onde = em(0).map(q => q.toFixed(1)).join('; '); return Math.abs(a - b) > 0.02 ? [`${onde}: ${(Math.abs(a - b) * 100).toFixed(1)} cm`] : de === 1 && c >= 0 && c < 0.5 ? [`${onde}: terra`] : [];
      })));
    }); assert.ok(beiras > 30, `cenário: ${beiras} pontos de beira`);
  });
  it('a tinta do chão não cobre o pé de nenhum baú', async () => {                    // ela passa 4 cm do relevo, em toda parte
    let n = 0; const l = [];
    for (const s of [520, 527, 530, 532]) {
      const { t, malhas } = await favelaDesenhada(s, { guarda: false }), L = leitura(malhas);
      for (const b of (await Bots.createBotWorldGeometry(s)).baus) if (t.heightAt.favela.dentro(b.x, b.z, 2)) for (const u of [-0.4, 0, 0.4]) for (const v of [-0.25, 0, 0.25]) {
        const x = b.x + u * Math.cos(b.ry) + v * Math.sin(b.ry), z = b.z - u * Math.sin(b.ry) + v * Math.cos(b.ry), sobra = L.piso(x, z, b.y + 0.3)[0] - b.y; n++; if (sobra > 0.06) l.push(`semente ${s}: ${(sobra * 100).toFixed(0)} cm em ${x.toFixed(1)}; ${z.toFixed(1)}`);
      }
    }
    assert.ok(n > 350, `cenário: ${n} pontos`); assert.deepEqual(l.slice(0, 6), [], `${l.length} de ${n} pontos`);
  });
  it('degrau de casa é degrau, e nada desenhado atravessa a escada', () => {
    const lances = ({ m }) => m.pisos.filter(r => r.ramp && m.pecas.some(p => p.parte === 'degrau' && p.x0 > r.x0 - 0.1 && p.x1 < r.x1 + 0.1 && p.z0 > r.z0 - 0.1 && p.z1 < r.z1 + 0.1)).map(r => { const X = r.axis === 'x', [a, b, c, d] = X ? [r.x0, r.x1, r.z0, r.z1] : [r.z0, r.z1, r.x0, r.x1]; return { r, a, b, em: (q, k = 0.5) => (X ? [q, c + (d - c) * k] : [c + (d - c) * k, q]), y: q => r.y0 + (r.y1 - r.y0) * Math.max(0, Math.min(1, (q - a) / (b - a))) }; });
    nada(q => lances(q).flatMap(({ a, b, em, y, r }) => {
      const sobe = r.y1 > r.y0, l = []; let ant = null;                                 // do chão de antes do pé até o último piso
      for (const u of sobe ? passos(a - 0.6, b, 0.03) : passos(a, b + 0.6, 0.03)) { const p = em(u), h = Math.max(q.H(...p), q.L.piso(...p, y(u) + 0.45)[0]); if (ant !== null && Math.abs(h - ant) > 0.3) l.push(`${(Math.abs(h - ant) * 100).toFixed(0)} cm em ${p.map(v => v.toFixed(1)).join('; ')}`); ant = h; }
      return l;
    }));
    // o corpo anda na rampa: o pé de quem para no meio da escada, de casa ou de boca de beco, fica no degrau que se vê
    nada(q => lances(q).flatMap(({ a, b, em, y }) => passos(a + 0.03, b, 0.06).flatMap(u => { const [x, z] = em(u), d = q.L.piso(x, z, y(u) + 0.6)[0] - y(u); return Math.abs(d) > 0.12 && !q.solido([x, y(u) + 1, z]) ? [`o degrau está ${(d * 100).toFixed(0)} cm do pé em ${x.toFixed(1)}; ${z.toFixed(1)}`] : []; })));
    nada(q => lances(q).flatMap(({ a, b, em, r }) => passos(0.2, 0.85, 0.1).flatMap(k => passos(0.4, 1.8, 0.15).flatMap(h => {          // de 40 cm antes do pé até o alto, paralelo à subida: só se bate no que o corpo também sente
      const [o, p] = (r.y1 > r.y0 ? [a - 0.4, b - 0.05] : [b + 0.4, a + 0.05]).map(u => { const [x, z] = em(u, k); return [x, r.y0 + (r.y1 - r.y0) * (u - a) / (b - a) + h, z]; }), D = Math.hypot(...p.map((v, i) => v - o[i])), [d, quem] = q.L.reta(o, p.map((v, i) => (v - o[i]) / D), D); return quem && !q.solido(o.map((v, i) => v + (p[i] - v) / D * d), 0.05) ? [`pele ${quem.pele} a ${(d - 0.4).toFixed(1)} m do pé, ${onde(q, quem.meio)}`] : [];
    }))));
  });
  it('na escadaria larga e na viela, a bota fica no degrau que se vê, e não dentro dele', t => {
    for (const q of M) {
      const { s, m, H, L, solido } = q, l = [];
      const pe = (x, z) => { let g = H(x, z); for (const p of m.pisos) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) { const y = p.ramp ? p.y0 + (p.y1 - p.y0) * (p.axis === 'x' ? (x - p.x0) / (p.x1 - p.x0) : (z - p.z0) / (p.z1 - p.z0)) : p.y; if (y > g && y <= H(x, z) + 0.65) g = y; } return g; };
      for (const e of m.escadarias) for (const x of passos(e.x0 + 0.03, e.x1, 0.07)) for (const k of [0.15, 0.35, 0.5, 0.65, 0.85]) {
        const z = e.z0 + 0.45 + (e.z1 - e.z0 - 0.9) * k, y = pe(x, z), d = L.piso(x, z, y + 0.6)[0] - y; if (![0.3, 1, 1.7].some(h => solido([x, y + h, z]))) l.push([Math.abs(d), `${(d * 100).toFixed(0)} cm na ${e.uso} em ${x.toFixed(1)}; ${z.toFixed(1)}`]);
      }
      l.sort((a, b) => b[0] - a[0]); const fora = l.filter(v => v[0] > 0.12);
      t.diagnostic(`${s}: ${l.length} pontos em ${m.escadarias.length} escadarias, pior ${l[0][1]}`); assert.ok(m.escadarias.length > 10, 'cenário'); assert.deepEqual(fora.slice(0, 4).map(v => v[1]), [], `semente ${s}: ${fora.length} de ${l.length} pontos`);
    }
  });
  it('a escada que se põe como móvel leva a algum piso', () => nada(({ m, desenho }) => desenho.moveis.filter(q => {
    const alturas = [...new Set((q.caixas || []).map(c => +c.y1.toFixed(2)))].sort((a, b) => a - b), sobe = alturas.slice(1).filter((v, i) => v - alturas[i] > 0.15 && v - alturas[i] < 0.5).length > 4, c = sobe && q.caixas.reduce((a, b) => (b.y1 > a.y1 ? b : a));
    return sobe && !m.casas.some(k => dentro(k, (c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2, 0.9) && Math.abs(k.laje - c.y1) < 0.7);
  }).map(q => `${q.tipo} em ${q.x.toFixed(1)}; ${q.z.toFixed(1)}`)));
  it('a palmeira tem folha dos dois lados, e nenhuma entra na casa', () => {
    let folhas = 0; nada(({ m, desenho, L }) => desenho.moveis.filter(q => q.tipo === 'palmeira').flatMap(q => L.todos.filter(r => r.bits & T.VENTO && r.meio[1] > q.y + 3.5 && Math.hypot(r.meio[0] - q.x, r.meio[2] - q.z) < 3.2).flatMap(r => {
      folhas++; const l = [], v = r.meio.map((p, k) => p - r.n[k] * 0.04);
      if (L.reta(v, r.n, 0.08)[0] >= 0.08) l.push(`some vista de trás em ${r.meio.map(p => p.toFixed(1)).join('; ')}`);
      if (r.v.some(p => m.casas.some(c => dentro(c, p[0], p[2], -0.02) && p[1] < c.laje + 0.9))) l.push(`dentro de casa em ${r.meio.map(p => p.toFixed(1)).join('; ')}`);
      return l;
    }))); assert.ok(folhas > 2000, `cenário: ${folhas} triângulos de folha`);
  });
  it('pelo balcão do bar se vê o bar, e não o lado de dentro da parede', () => nada(({ m, L }) => {
    const c = m.casas.find(q => q.uso === 'bar'), j = c.janelas.find(q => q.face === 'O' && q.z1 - q.z0 > 2), l = [];
    for (let i = 0.5; i < 40; i++) for (let k = 0.5; k < 10; k++) { const z = j.z0 + (j.z1 - j.z0) * i / 40, y = j.y0 + (j.y1 - j.y0) * k / 10; if (L.reta([c.x0 - 0.6, y, z], [1, 0, 0], 0.95)[1]) l.push(`${z.toFixed(1)}; ${y.toFixed(1)}`); }
    return l;
  }));
  it('pano de janela não esconde ninguém: a bala e a vista do soldado passam por ele', t => {
    for (const { s, m, L, solido } of M) {
      let n = 0, pior = 0, onde = '';
      for (const c of m.casas) if (c.entravel && c.uso !== 'bar') for (const j of [...c.janelas, ...(c.portas || []).filter(q => q.y0 > c.y0 + 2)]) {
        const x = j.face === 'L' || j.face === 'O', f = { L: c.x1, O: c.x0, S: c.z1, N: c.z0 }[j.face], d = j.face === 'L' || j.face === 'S' ? -1 : 1, a = x ? j.z0 : j.x0, b = x ? j.z1 : j.x1, y = j.y0 + (j.y1 - j.y0) * 0.4;
        const tapa = u => !!L.reta(x ? [f - d * 0.02, y, u] : [u, y, f - d * 0.02], x ? [d, 0, 0] : [0, 0, d], 0.2)[1];
        if (solido(x ? [f + d * 0.06, y, (a + b) / 2] : [(a + b) / 2, y, f + d * 0.06])) continue;      // vão que outra casa fechou
        n++; for (let u = a + 0.01, tira = 0; u < b; u += 0.02) { tira = tapa(u) ? tira + 0.02 : 0; if (tira > pior) { pior = tira; onde = `${c.id} ${j.face}`; } }
      }
      t.diagnostic(`${s}: ${n} vãos, tira de pano mais larga ${pior.toFixed(2)} m (${onde})`);
      assert.ok(n > 20, `cenário: ${n} vãos`); assert.ok(pior <= 0.15, `semente ${s}: ${pior.toFixed(2)} m de pano num vão de ${onde}`);
    }
  });
  it('a caixa-d\'água do heliponto é vestida: nada de caixa lisa em cima da mansão', () => nada(({ m, L, mansao }) => {
    const b = m.pecas.find(p => p.parte === 'caixadagua' && dentro(mansao, p.x0, p.z0) && p.y0 > mansao.laje), l = [];
    for (const [eixo, f, s] of lados(b)) for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const k of [0.2, 0.5, 0.8]) {
      const y = b.y0 + (b.y1 - b.y0) * k, [o, d] = eixo === 'x' ? [[f + s * 0.5, y, b.z0 + (b.z1 - b.z0) * u], [-s, 0, 0]] : [[b.x0 + (b.x1 - b.x0) * u, y, f + s * 0.5], [0, 0, -s]], [, r] = L.reta(o, d, 0.6);
      if (!r || r.pele === P.LISO) l.push(`${eixo} ${f.toFixed(1)}, ${u}; ${k}`);
    }
    return l;
  }));
  it('de frente e de esguelha, o que tapa o mural do arrimo é só o pano do lado', t => {
    const [a, b, c, d] = uvDaArte('muralLuz'), noMural = r => r.uv.every(([u, v]) => u > a - 1e-4 && u < c + 1e-4 && v > b - 1e-4 && v < d + 1e-4);
    for (const { s, m, H, L } of M) {
      const f = L.todos.filter(noMural), X = [0, 1, 2].map(k => f.flatMap(r => r.v.map(p => p[k]))), contra = m.pecas.filter(p => p.parte === 'contraforte'), [x0, x1, y0, y1, z0, z1] = X.flatMap(l => [Math.min(...l), Math.max(...l)]); let n = 0, ve = 0, corta = 0;
      for (const [ox, oz] of [[463, 84], [467, 76], [474, 92], [463, 70]]) for (let i = 0.5; i < 30; i++) for (let k = 0.5; k < 12; k++) {
        const o = [ox, H(ox, oz) + 1.62, oz], z = z0 + (z1 - z0) * i / 30, face = f.find(r => Math.min(...r.v.map(p => p[2])) <= z && Math.max(...r.v.map(p => p[2])) >= z), p = [face.v[0][0] - 0.004, y0 + (y1 - y0) * k / 12, z], D = Math.hypot(...p.map((v, j) => v - o[j])), [h, r] = L.reta(o, p.map((v, j) => (v - o[j]) / D), D + 0.2);
        n++; if (r && noMural(r)) ve++; else if (r) { const q = o.map((v, j) => v + (p[j] - v) / D * h); if (contra.some(e => dentro(e, q[0], q[2], 0.02) && q[1] < e.y1 + 0.02)) corta++; }
      }
      t.diagnostic(`${s}: ${ve} de ${n} retas dão no mural, ${corta} num contraforte; ${(x1 - x0).toFixed(1)} x ${(y1 - y0).toFixed(1)} x ${(z1 - z0).toFixed(1)} m`); assert.ok(corta < n * 0.005, `semente ${s}: ${corta} de ${n}`); assert.ok(y1 - y0 > 3 && ve > n * 0.6, `semente ${s}: ${ve} de ${n} retas, ${(y1 - y0).toFixed(1)} m de altura`);
    }
  });
  it('toda viela tem espelho pintado, e a mesma arte não se repete na esquina', t => {
    nada(({ m, L, H }) => m.escadarias.filter(q => q.uso === 'viela').map((v, i) => [i + 1, L.todos.filter(r => r.n[0] < -0.9 && dentro(v, r.meio[0], r.meio[2]) && r.area > 0.05 && r.area < 0.6 && Math.abs(r.meio[1] - H(r.meio[0], r.meio[2])) < 0.4).filter(r => { const q = r.cor.map(k => (k / 255) ** 2); return Math.max(...q) - Math.min(...q) > 0.15; }).length]).filter(([, n]) => n < 6).map(([i, n]) => `viela ${i}: ${n} espelhos com cor`));
    for (const { s, L } of M) {
      const uv = cartazes.map(n => [n, uvDaArte(n)]), l = [];
      for (const r of L.todos) { const u = r.uv.map(q => q[0]), v = r.uv.map(q => q[1]), q = uv.find(([, k]) => [Math.min(...u) - k[0], Math.max(...u) - k[2], Math.min(...v) - k[1], Math.max(...v) - k[3]].every(e => Math.abs(e) < 1e-3)); if (q && Math.abs(r.n[1]) < 0.3 && !l.some(o => o.arte === q[0] && Math.hypot(...o.em.map((e, k) => e - r.meio[k])) < 1.3)) l.push({ arte: q[0], em: r.meio }); }
      const pares = l.flatMap((p, i) => l.slice(i + 1).filter(q => q.arte === p.arte && Math.abs(q.em[1] - p.em[1]) < 3).map(q => [Math.hypot(p.em[0] - q.em[0], p.em[2] - q.em[2]), p.arte])).sort((p, q) => p[0] - q[0]);
      t.diagnostic(`${s}: ${new Set(l.map(q => q.arte)).size} desenhos em ${l.length} lugares; os iguais mais perto, a ${pares[0][0].toFixed(1)} m (${pares[0][1]})`);
      assert.ok(new Set(l.map(q => q.arte)).size >= 16, `semente ${s}: ${new Set(l.map(q => q.arte)).size} desenhos`); assert.ok(pares[0][0] > 3.8, `semente ${s}: ${pares[0][1]} a ${pares[0][0].toFixed(1)} m dele mesmo`);
    }
  });
  it('muro solto tem o padrão de luz, e barricada de quadra é pintada, cada uma do seu jeito', () => {
    for (const { s, m, L } of M) {
      const cara = b => { const f = L.todos.filter(r => dentro(b, r.meio[0], r.meio[2], 0.06) && r.meio[1] > b.y0 && r.meio[1] < b.y1 + 0.02 && Math.abs(r.n[1]) < 0.3); const arte = f.filter(r => r.pele >= P.JANELA); return { arte: arte.length, tons: new Set(f.map(r => `${r.pele} ${r.cor}`)).size, jeito: [...new Set(arte.map(r => [0, 1].map(k => Math.min(...r.uv.map(q => q[k])).toFixed(2)).join()))].sort().join(' ') }; };
      const quadra = m.marcos.campinho, muros = m.pecas.filter(p => p.parte === 'muro' && Math.max(p.x1 - p.x0, p.z1 - p.z0) < 2.2).map(cara), barr = m.pecas.filter(p => p.parte === 'barricada' && dentro(quadra, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2)).map(cara);
      assert.ok(muros.length > 2 && barr.length > 2, `cenário: ${muros.length} muros, ${barr.length} barricadas`);
      assert.ok(muros.every(q => q.arte > 3 && q.tons > 2), `semente ${s}: muro pelado, triângulos de arte ${muros.map(q => q.arte)}, tintas ${muros.map(q => q.tons)}`);
      assert.ok(barr.every(q => q.arte > 3) && new Set(barr.map(q => q.jeito)).size === barr.length, `semente ${s}: triângulos de arte ${barr.map(q => q.arte)}, ${new Set(barr.map(q => q.jeito)).size} pinturas em ${barr.length} barricadas`);
    }
  });
  it('de 200 m ao sul, na estrada, a pipa diz onde é o morro', t => {
    for (const { s, H, y0, L } of M) {
      const f = L.todos.filter(r => r.meio[1] > y0 + 38 && r.meio[2] > 60 && Math.abs(r.n[2]) > 0.3); assert.ok(f.length, `semente ${s}: nada no céu do sul`);
      const [X, Y] = [0, 1].map(k => f.flatMap(r => r.v.map(p => p[k]))), z = f[0].meio[2], alvo = [(Math.min(...X) + Math.max(...X)) / 2, (Math.min(...Y) + Math.max(...Y)) / 2, z], altura = Math.max(...Y) - Math.min(...Y);
      const olho = [467, H(467, z + 200) + 1.62, z + 200], livre = passos(0.01, 0.99, 0.01).every(k => H(olho[0] + (alvo[0] - olho[0]) * k, olho[2] + (alvo[2] - olho[2]) * k) < olho[1] + (alvo[1] - olho[1]) * k), graus = Math.atan(altura / 200) * 180 / Math.PI;
      t.diagnostic(`${s}: ${altura.toFixed(1)} m de altura a +${(alvo[1] - y0).toFixed(0)} m, ${graus.toFixed(2)}° de lá`); assert.ok(livre, `semente ${s}: o relevo tapa a pipa`); assert.ok(graus > 1, `semente ${s}: ${graus.toFixed(2)}°`);
    }
  });
  it('lâmpada de porta acende para quem está embaixo, e pedestal de leão não é branco puro', () => {
    nada(({ desenho, L }) => desenho.lampadas.filter(q => q.raio === 5.5 && q.forca === 0.75).map(q => [q, L.todos.filter(r => Math.hypot(r.meio[0] - q.x, r.meio[2] - q.z) < 0.32 && Math.abs(r.meio[1] - q.y) < 0.35 && r.luz > 230 && r.n[1] < -0.5).reduce((a, r) => a - r.area * r.n[1], 0)]).filter(([, a]) => a < 0.02).map(([q, a]) => `${q.x.toFixed(1)}; ${q.z.toFixed(1)}: ${(a * 1e4).toFixed(0)} cm² acesos`));
    nada(({ desenho, L }) => desenho.moveis.filter(q => q.tipo === 'leao').flatMap(q => L.todos.filter(r => Math.hypot(r.meio[0] - q.x, r.meio[2] - q.z) < 0.8 && r.meio[1] > q.y && r.meio[1] < q.y + 0.6 && !(r.bits & T.METAL) && Math.min(...r.cor.map(v => (v / 255) ** 2)) > 0.6).map(r => r.cor.join())));
  });
  it('o piso de caco é caco: em cima das lajes a pedra vem no corte miúdo', () => {
    let n = 0; nada(({ m, L }) => L.todos.filter(r => r.n[1] > 0.95 && r.pele === P.PEDRA && m.casas.some(c => c.pisavel && Math.abs(r.meio[1] - c.laje) < 0.35 && dentro(c, r.meio[0], r.meio[2]))).filter(r => { n++; return !(r.bits & T.GIRA); }).map(r => r.meio.map(v => v.toFixed(1)).join('; '))); assert.ok(n > 40, `cenário: ${n} triângulos`);
  });
  it('a parabólica tem pé, e ele chega à laje ou à mureta', () => {
    const no = p => p.map(v => v.toFixed(2)).join(); let n = 0;
    nada(({ desenho, L }) => {                                                          // o prato: 12 triângulos num vértice só, 6 de cada lado, com 36 a 50 cm de raio
      const leque = new Map(), f = desenho.malhas.find(m => m.name === 'favelaFios').geometry.attributes.position.array, pes = new Map();
      for (const r of L.todos) r.v.forEach((v, i) => { const k = no(v), q = leque.get(k) || { v, n: 0, s: [0, 0, 0], raio: 0 }; q.n++; q.s = q.s.map((w, j) => w + r.n[j]); q.raio = Math.max(q.raio, Math.hypot(...r.v[(i + 1) % 3].map((w, j) => w - v[j]))); leque.set(k, q); });
      for (let i = 0; i < f.length; i += 3) { const k = no([f[i], f[i + 1], f[i + 2]]), j = i % 6 ? i - 3 : i + 3; if (leque.has(k)) pes.set(k, [...(pes.get(k) || []), [f[j], f[j + 1], f[j + 2]]]); }
      return [...leque].filter(([, q]) => q.n === 12 && Math.hypot(...q.s) < 1e-3 && q.raio > 0.36 && q.raio < 0.52).flatMap(([k, q]) => { n++; const p = pes.get(k); return !p ? [`sem pé em ${k}`] : p.filter(b => Math.abs(b[1] - L.piso(b[0], b[2], b[1] + 0.12)[0]) > 0.05).map(b => `pé no ar em ${no(b)}`); });
    }); assert.ok(n > 60, `cenário: ${n} pratos`);
  });
  it('a folhagem é folha em cima de folha, sem rejunte em volta', async t => {
    const { pintaPeles, PELE, LADO } = await importar('favelapeles.js'), g = pintaPeles(); let d; for (let q; !(q = g.next()).done || !(d = q.value););
    const v = Array.from({ length: LADO * LADO }, (_, i) => d[(PELE.FOLHA * LADO * LADO + i) * 4]), limite = [...v].sort((a, b) => a - b)[v.length >> 1] * 0.8, dono = new Int32Array(v.length).fill(-1); let maior = 0;
    v.forEach((c, i) => {                                                              // a maior mancha escura ligada, com a telha emendando nela mesma
      if (c >= limite || dono[i] >= 0) return;
      const fila = [i]; dono[i] = i; for (const q of fila) { const x = q % LADO, y = (q - x) / LADO; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const w = (y + b + LADO) % LADO * LADO + (x + a + LADO) % LADO; if (v[w] < limite && dono[w] < 0) { dono[w] = i; fila.push(w); } } }
      maior = Math.max(maior, fila.length);
    });
    t.diagnostic(`a maior mancha escura ligada tem ${(100 * maior / v.length).toFixed(2)} % da pele`); assert.ok(maior < v.length * 0.015, `rejunte: ${(100 * maior / v.length).toFixed(2)} % da pele numa mancha só`);
  });
});
