/* ================================================================
   MORRO DO VAGALUME: O DESENHO, em 40 sementes.

   Mede a malha que vai para a placa de vídeo (test/helpers/favela-desenho.js),
   não a lista de móveis que a gerou.

   Mutantes, com o número que este arquivo deu:
   1. `mato` sem olhar o eixo (js/favelaenfeites.js): bananeira do outro lado da
      estrada, a -18,96 m;
   2. `poe` sem o recuo (js/favelamoveis.js): guarda-sol a 10,19 m do eixo;
   3. `chao` sem o corte pela beira (js/faveladesenho.js): cimento em cima do
      asfalto e até -19,62 m, do lado de lá;
   4. `bulbo` de seis lados (js/favelalugares.js): 61 134 triângulos;
   5. ponta de cone com dois triângulos por gomo (js/favelaobra.js): 67 868
      triângulos sem área;
   6. sem `K.empata` (js/favelaparede.js): 633 pares de faces no mesmo plano;
   7. vidro da carrocinha sem a peça do atlas (js/favelapecas.js): 64 faces
      lendo o canto da folha;
   8. `fachadas` sorteando no `Math.random`: 419 827 números da semente;
   9. face descartada com só um pedaço dela tapado (`K.tapada` valendo 1): 21 686 de 40 018 retas param numa parede que não aparece;
   10. `parede` esticando o pedaço vizinho de outra altura: 34 de 40 030;
   11. sem emendar os pedaços da mesma parede, nem descartar a costa do móvel
      encostado: 60 117 triângulos na semente 2484178312 (hoje 58 065);
   12. `fecha` sem soltar os vetores dela: 9,5 MB de rascunho presos;
   13. móvel fora da casca (`abriga` sempre falso, js/favelapecas.js): 284 de 833 retas param no ar, no PC (hoje 9 de 558);
   14. `scene.add` antes da tinta (js/faveladesenho.js): seis malhas na cena com a textura vazia, casa preta; sem o worker,
      a página pinta tudo (`respostas` 0 em test/favela-arte-tela).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { favelaDesenhada, eixoDaPista, doEixo, importar } = require('./helpers/favela-desenho.js');

const semente = k => (k === 39 ? 1476478184 : k ? (Math.imul(k + 11, 0x9E3779B1) ^ 0x5bd1e995) >>> 0 : 424242);      // a última é a mais pesada de 300 sorteadas
/* duas faces planas na mesma cota (3 mm), viradas para o mesmo lado, de cara diferente e sem folga de profundidade: piscam quando a câmera anda */
const JUNTAS = 0.003;

function medir(malhas) {
  const r = { tri: 0, vertices: 0, maiorMalha: 0, ruins: 0, brigas: [], semPeca: [] }, faces = [];
  for (const m of malhas) {
    const g = m.geometry, I = g.index.array, P = g.attributes.position.array, N = g.attributes.normal.array, T = g.attributes.aPele.array, C = g.attributes.color.array;
    r.tri += I.length / 3; r.vertices = Math.max(r.vertices, P.length / 3); r.maiorMalha = Math.max(r.maiorMalha, I.length / 3);
    for (const v of P) if (!Number.isFinite(v)) r.ruins++;
    for (let i = 0; i < N.length; i += 4) if (!N[i] && !N[i + 1] && !N[i + 2]) r.ruins++;            // normal zero vira NaN na tela, e o brilho espalha o NaN
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], e = [0, 1, 2].map(k => P[b + k] - P[a + k]), f = [0, 1, 2].map(k => P[c + k] - P[a + k]);
      if (Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) < 1e-7) r.ruins++;
    }
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3;
      if (I[i + 3] !== I[i] || I[i + 4] !== I[i + 2]) continue;                                      // só o retângulo: dois triângulos com a diagonal em comum
      const vs = [I[i], I[i + 1], I[i + 2], I[i + 5]], k = [0, 1, 2].find(q => vs.every(v => Math.abs(P[v * 3 + q] - P[a + q]) < 5e-4)); i += 3;
      if (k === undefined) continue;
      const U = vs.map(v => P[v * 3 + (k + 1) % 3]), V = vs.map(v => P[v * 3 + (k + 2) % 3]), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V);
      if (!vs.every((v, q) => Math.min(U[q] - u0, u1 - U[q]) < 2e-3 && Math.min(V[q] - v0, v1 - V[q]) < 2e-3)) continue;
      const n = vs[0] * 4; faces.push({ k, s: N[n + k] > 0 ? 1 : -1, p: P[a + k], u0, u1, v0, v1, rente: T[n + 3] & 1, cara: [T[n], C[n], C[n + 1], C[n + 2]], m: m.name });
    }
  }
  const por = new Map();
  for (const q of faces) for (let i = Math.floor(q.u0 / 6); i <= q.u1 / 6; i++) { const c = `${q.k},${q.s},${i}`; if (!por.has(c)) por.set(c, []); por.get(c).push(q); }
  for (const l of por.values()) {
    l.sort((a, b) => a.p - b.p);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j].p - l[i].p < JUNTAS; j++) {
      const a = l[i], b = l[j];
      if (a.rente !== b.rente || (a.cara[0] === b.cara[0] && [1, 2, 3].every(q => Math.abs(a.cara[q] - b.cara[q]) < 12))) continue;
      const u = [Math.max(a.u0, b.u0), Math.min(a.u1, b.u1)], v = [Math.max(a.v0, b.v0), Math.min(a.v1, b.v1)];
      if (u[1] - u[0] > 0.02 && v[1] - v[0] > 0.02) r.brigas.push(`${a.m} ${'xyz'[a.k]} ${a.p.toFixed(2)}, ${'xyz'[(a.k + 1) % 3]} ${u.map(q => q.toFixed(2))}, ${'xyz'[(a.k + 2) % 3]} ${v.map(q => q.toFixed(2))}`);
    }
  }
  return r;
}

/* retas contra a malha desenhada e contra as CAIXAS que seguram a bala, de célula em célula.
   `reta(o, d, ate)` dá [metros até a face, metros até a caixa, a caixa] */
function tracador(malhas, caixas) {
  const G = 3, chave = (i, j, k) => i * 4194304 + j * 2048 + k, grade = new Map(), pisos = [], celula = o => grade.get(chave(...o.map(v => Math.floor(v / G)))) || [];
  const poe = (lo, hi, q) => { const [a, b] = [lo, hi].map(l => l.map(v => Math.floor(v / G))); for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) for (let k = a[2]; k <= b[2]; k++) { const c = chave(i, j, k); if (!grade.has(c)) grade.set(c, []); grade.get(c).push(q); } };
  for (const q of malhas) {
    const P = q.geometry.attributes.position.array, I = q.geometry.index.array;
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => P.subarray(I[i + k] * 3, I[i + k] * 3 + 3)), e = [0, 1, 2].map(k => b[k] - a[k]), f = [0, 1, 2].map(k => c[k] - a[k]), tri = { a, e, f };
      poe([0, 1, 2].map(k => Math.min(a[k], b[k], c[k])), [0, 1, 2].map(k => Math.max(a[k], b[k], c[k])), tri);
      if (e[2] * f[0] - e[0] * f[2] > 0.6) pisos.push(tri);
    }
  }
  for (const b of caixas) if (!b.noBullet) poe([b.x0, b.y0, b.z0], [b.x1, b.y1, b.z1], b);
  const cruz = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], pt = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], E = 1e-6;
  const naFace = (o, d, { a, e, f }) => { const p = cruz(d, f), det = pt(e, p); if (det < 1e-9) return Infinity; const w = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = pt(w, p) / det, q = cruz(w, e), v = pt(d, q) / det, h = pt(f, q) / det; return u < -E || v < -E || u + v > 1 + E || h < 1e-4 ? Infinity : h; };
  const naCaixa = (o, d, b) => { let lo = 0, hi = Infinity; [[b.x0, b.x1], [b.y0, b.y1], [b.z0, b.z1]].forEach((l, k) => { const [p, q] = l.map(v => (v - o[k]) / (d[k] || 1e-12)); lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); }); return lo < hi && lo > 0 ? lo : Infinity; };
  return {
    pisos, dentro: o => celula(o).some(b => !b.a && o[0] > b.x0 && o[0] < b.x1 && o[1] > b.y0 && o[1] < b.y1 && o[2] > b.z0 && o[2] < b.z1),
    reta(o, d, ate) {
      let face = ate, caixa = ate, qual = null; const i = o.map(v => Math.floor(v / G)), passo = d.map(v => Math.abs(G / (v || 1e-12))), sai = i.map((q, k) => ((q + (d[k] > 0 ? 1 : 0)) * G - o[k]) / (d[k] || 1e-12));
      for (let h = 0; h < Math.min(ate, Math.max(face, caixa));) {
        for (const q of grade.get(chave(...i)) || []) if (q.a) face = Math.min(face, naFace(o, d, q)); else { const w = naCaixa(o, d, q); if (w < caixa) { caixa = w; qual = q; } }
        const k = sai.indexOf(Math.min(...sai)); h = sai[k]; sai[k] += passo[k]; i[k] += d[k] > 0 ? 1 : -1;
      }
      return [face, caixa, qual];
    },
  };
}
/* o relevo corta a reta antes de `ate`? */
const enterra = (t, o, d, ate, passo = 0.3) => { for (let h = passo; h < ate; h += passo) if (t.heightAt(o[0] + d[0] * h, o[2] + d[2] * h) > o[1] + d[1] * h - 0.05) return true; return false; };
const dado = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

/* O que segura o corpo e a vista alcança está desenhado? De olhos em cima do piso do morro, onde uma caixa da casa
   para a reta tem de haver face a 5 cm dela, ou antes */
function buracos({ malhas, t, m }, n) {
  const { pisos, dentro, reta } = tracador(malhas, m.pecas.filter(b => !b.movel)), sorteio = dado(77), r = { retas: 0, furos: [] };
  while (r.retas < n) {
    const q = pisos[Math.floor(sorteio() * pisos.length)], [u, v] = [sorteio(), sorteio()].sort((a, b) => a - b), o = [0, 1, 2].map(k => q.a[k] + q.e[k] * u + q.f[k] * (1 - v)); o[1] += 0.5 + sorteio() * 1.2;
    if (dentro(o) || t.heightAt(o[0], o[2]) > o[1] - 0.2 || reta(o, [0, -1, 0], 3)[0] > 1.75) continue;
    for (let j = 0; j < 12; j++) {
      const az = sorteio() * Math.PI * 2, el = (sorteio() - 0.45) * 1.6, d = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)], [face, caixa, qual] = reta(o, d, 50);
      if (caixa >= 50 || enterra(t, o, d, caixa)) continue;
      r.retas++; if (face > caixa + 0.05) r.furos.push(`${qual.parte} em (${o.map((w, k) => (w + d[k] * caixa).toFixed(1))}), visto de (${o.map(w => w.toFixed(1))})`);
    }
  }
  return r;
}
/* Da estrada, de `de` a `ate` metros: quem está agachado atrás de cada móvel ao ar livre, e a tela mostra, leva a bala?
   A malha é a que o jogo desenha daquela distância */
async function abrigos(celular, de, ate, leve = false) {
  const THREE = await import('three'), { t, m, desenho } = await favelaDesenhada(semente(0), { guarda: false, celular }), cam = new THREE.PerspectiveCamera(75), r = { vistas: 0, noAr: {} };
  cam.position.set(Math.min(...m.casas.map(c => c.x0)) - ate, m.lugar.y || 25, m.lugar.z); cam.updateMatrixWorld(true); desenho.update(cam, 0, 0, leve, 1);
  const { reta } = tracador(desenho.malhas.filter(q => q.isMesh && q.visible), m.pecas.concat(desenho.moveis.flatMap(q => q.caixas.map(c => ({ ...c, dono: q.tipo })))));
  for (const q of desenho.moveis) for (const c of q.dentro ? [] : q.caixas) {
    const larga = Math.max(c.x1 - c.x0, c.z1 - c.z0); if (c.noBullet || c.y1 - c.y0 < 0.4 || larga < 0.5) continue;
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
    for (let x = 340; x <= 410; x += 10) for (let z = -100; z <= 150; z += 10) {
      const o = [x, t.heightAt(x, z) + 1.62, z], D = Math.hypot(cx - x, cz - z), e = larga / 2 + 0.45; if (D < de || D > ate) continue;
      for (const h of [0.35, 0.75, 1.05]) {
        const p = [cx + (cx - x) / D * e, c.y0 + h, cz + (cz - z) / D * e], L = Math.hypot(...p.map((v, k) => v - o[k])), d = p.map((v, k) => (v - o[k]) / L); if (enterra(t, o, d, L, 1)) continue;
        const [face, caixa, qual] = reta(o, d, L); if (face < L) continue;
        r.vistas++; if (caixa < L) { const k = qual.dono || qual.parte; r.noAr[k] = (r.noAr[k] || 0) + 1; }
      }
    }
  }
  return r;
}

describe('Morro do Vagalume: o desenho', () => {
  const M = []; let sorteios = 0, dePe = Infinity, tinta = Infinity, ondePe = '', ondeTinta = '', arteFora = [], arteRepartida = [];
  before(async () => {
    const At = await importar('favelaatlas.js'), { PELE: P } = await importar('pelefavela.js'), { L, A, pecas } = At.arranjo(), arte = Object.entries(pecas);
    for (const [i, [a, p]] of arte.entries()) for (const [b, q] of arte.slice(i + 1)) if (p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y) arteRepartida.push(`${a} em cima de ${b}`);
    for (const [n, p] of arte) if (p.x < 0 || p.y < 0 || p.x + p.w > L || p.y + p.h > A) arteRepartida.push(`${n} fora da folha`);
    for (let k = 0; k < 40; k++) {
      const pronta = await favelaDesenhada(semente(k), { guarda: false, tinta: !k }), { t, desenho, malhas, sorteios: s } = pronta, eixo = eixoDaPista(t);
      sorteios += s;
      M.push({ semente: semente(k), comandos: desenho.malhas.length, ...medir(malhas) });
      if (k % 8 === 0) M[k].buracos = buracos(pronta, 8000);
      if (k % 8 === 0) M[k].celular = medir((await favelaDesenhada(semente(k), { guarda: false, celular: true })).malhas);
      for (const q of desenho.malhas) {
        const p = q.geometry.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          if (p[i] > 505) continue;                          // o eixo nunca passa de 490 no trecho do morro
          const m = doEixo(eixo, p[i], p[i + 2]);
          if (m >= dePe) continue;
          const onde = `semente ${semente(k)}: ${q.name} em (${p[i].toFixed(1)}, ${p[i + 1].toFixed(1)}, ${p[i + 2].toFixed(1)})`;
          if (p[i + 1] - t.heightAt(p[i], p[i + 2]) > 0.12) { dePe = m; ondePe = onde; } else if (m < tinta) { tinta = m; ondeTinta = onde; }
        }
      }
      if (k < 4) for (const q of malhas) {                    // toda face com arte do atlas cai inteira dentro de UMA peça
        const g = q.geometry, U = g.attributes.uv.array, T = g.attributes.aPele.array, I = g.index.array;
        for (let i = 0; i < I.length; i += 3) {
          const pele = T[I[i] * 4]; if (pele < P.SOBRE && (pele < P.JANELA || pele > P.PORTA)) continue;
          const u = [0, 1, 2].map(j => U[I[i + j] * 2] * L), v = [0, 1, 2].map(j => (1 - U[I[i + j] * 2 + 1]) * A);
          if (!arte.some(([, r]) => Math.min(...u) > r.x && Math.max(...u) < r.x + r.w && Math.min(...v) > r.y && Math.max(...v) < r.y + r.h)) arteFora.push(`${q.name} pele ${pele} px ${Math.min(...u).toFixed(0)}-${Math.max(...u).toFixed(0)}, ${Math.min(...v).toFixed(0)}-${Math.max(...v).toFixed(0)}`);
        }
      }
    }
  });

  it('nada de pé a menos de 11,5 m do eixo da pista, e nem tinta em cima do asfalto', () => {
    assert.ok(dePe >= 11.45, `${dePe.toFixed(2)} m do eixo: ${ondePe}`);
    assert.ok(tinta >= 5.4, `chão pintado a ${tinta.toFixed(2)} m do eixo (o asfalto vai até 5): ${ondeTinta}`);
  });
  it('cabe no orçamento: 60 mil triângulos em 7 comandos, e malha que cabe no lote do VR', t => {
    const pior = c => M.reduce((a, b) => (b[c] > a[c] ? b : a));
    t.diagnostic(`triângulos: pior ${pior('tri').tri} (semente ${pior('tri').semente}); maior malha ${pior('maiorMalha').maiorMalha} triângulos e ${pior('vertices').vertices} vértices; celular ${Math.max(...M.map(q => (q.celular ? q.celular.tri : 0)))}`);
    assert.ok(pior('tri').tri <= 60000, `${pior('tri').tri} triângulos na semente ${pior('tri').semente}`);
    assert.ok(pior('comandos').comandos <= 7, `${pior('comandos').comandos} comandos`);
    assert.ok(pior('vertices').vertices < 60000, `malha de ${pior('vertices').vertices} vértices não entra no lote do VR (js/lotecena.js)`);
    assert.ok(pior('maiorMalha').maiorMalha < 80000, `malha de ${pior('maiorMalha').maiorMalha} triângulos não entra na oclusão (js/oclusao.js)`);
    for (const q of M) if (q.celular) assert.ok(q.celular.tri < q.tri - 2000, `semente ${q.semente}: celular com ${q.celular.tri} triângulos, PC com ${q.tri}`);
  });
  it('malha sã: sem NaN, normal nula nem triângulo sem área', () => assert.equal(M.reduce((n, q) => n + q.ruins, 0), 0));
  it('nada que o jogador enxergue ficou sem desenhar: parede, laje e degrau têm face onde a vista chega', t => {
    const l = M.flatMap(q => (q.buracos ? q.buracos.furos.map(b => `semente ${q.semente}: ${b}`) : [])), n = M.reduce((a, q) => a + (q.buracos ? q.buracos.retas : 0), 0); t.diagnostic(`${n} retas, ${l.length} sem desenho`);
    assert.ok(n >= 40000, `cenário: só ${n} retas`); assert.deepEqual(l.slice(0, 12), [], `${l.length} de ${n} retas param numa caixa sem desenho`);
  });
  it('nenhuma face pisca: duas tintas no mesmo plano têm ordem', t => {
    const l = M.flatMap(q => q.brigas.map(b => `semente ${q.semente}: ${b}`)); t.diagnostic(`${l.length} pares no mesmo plano`);
    assert.deepEqual(l.slice(0, 12), []);
  });
  it('a arte não se mistura: peças do atlas sem cruzar, e cada face dentro de uma só', () => {
    assert.deepEqual(arteRepartida, []); assert.deepEqual(arteFora.slice(0, 12), [], `${arteFora.length} faces`);
  });
  it('de longe o detalhe miúdo não se desenha; no headset e no celular ele some antes, e na luneta ele volta', async () => {
    const THREE = await import('three'), vistos = async (dist, { celular = false, leve = false, fov = 75 } = {}) => {
      const { desenho } = await favelaDesenhada(semente(0), { guarda: false, celular }), cam = new THREE.PerspectiveCamera(fov), miudos = desenho.malhas.filter(q => /Miudo/.test(q.name)), oeste = Math.min(...miudos.map(q => q.geometry.boundingBox.min.x)), b = miudos[0].geometry.boundingBox;
      cam.position.set(oeste - dist, b.min.y + 5, (b.min.z + b.max.z) / 2); cam.updateMatrixWorld(true); desenho.update(cam, 0, 0, leve, 1);
      return miudos.filter(q => q.visible).length;
    };
    assert.deepEqual({ perto: await vistos(20), meio: await vistos(60), longe: await vistos(90), headsetMeio: await vistos(60, { leve: true }), celularMeio: await vistos(60, { celular: true }), celularPerto: await vistos(20, { celular: true }) }, { perto: 2, meio: 2, longe: 0, headsetMeio: 0, celularMeio: 0, celularPerto: 2 });
    assert.deepEqual([await vistos(200, { fov: 26 }), await vistos(140, { fov: 26, celular: true }), await vistos(260, { fov: 26 })], [2, 2, 0], 'luneta de 26°');
  });
  it('quem se agacha atrás de um móvel do morro e aparece na tela leva o tiro: a bala não para no que sumiu de longe', async t => {
    for (const [nome, r] of [['PC a 80–120 m', await abrigos(false, 80, 120)], ['celular a 50–110 m', await abrigos(true, 50, 110)], ['headset a 50–110 m', await abrigos(false, 50, 110, true)]]) {
      const n = Object.values(r.noAr).reduce((a, b) => a + b, 0); t.diagnostic(`${nome}: ${n} de ${r.vistas} retas param no ar ${JSON.stringify(r.noAr)}`);
      assert.ok(r.vistas > 150, `cenário: só ${r.vistas} retas (${nome})`); assert.ok(n <= r.vistas * 0.03, `${nome}: ${n} de ${r.vistas} retas livres na tela param no ar: ${JSON.stringify(r.noAr)}`);
    }
  });
  it('pronto o morro, o rascunho sai da memória: sobra o que se desenha', async t => {
    require('node:v8').setFlagsFromString('--expose-gc');
    const gc = require('node:vm').runInNewContext('gc'), limpa = async () => { for (let i = 0; i < 4; i++) { gc(); await new Promise(r => { setTimeout(r, 20); }); } const m = process.memoryUsage(); return (m.arrayBuffers + m.heapUsed) / 1e6; };
    const pronta = await favelaDesenhada(semente(0), { guarda: false, tinta: true }), fica = [pronta.t, pronta.m, pronta.desenho.malhas, pronta.desenho.uniforms], antes = await limpa();
    pronta.desenho = null; const sobra = antes - await limpa(); t.diagnostic(`${sobra.toFixed(1)} MB além de ${fica[2].length} malhas e as texturas`);
    assert.ok(sobra < 3, `${sobra.toFixed(1)} MB de rascunho presos`);
  });
  /* a tinta era quase metade do tempo do morro no carregamento (js/favelaoficina.js). Os três fins da conversa, com um worker de mentira */
  it('a tinta vem de outro núcleo; se ele falhar ou calar, o morro se pinta aqui; e só entra na cena pintado', async () => {
    const { t, m, THREE } = await favelaDesenhada(semente(0)), { desenharFavela } = await importar('faveladesenho.js'), { pintaPeles } = await importar('favelapeles.js'), { arranjo } = await importar('favelaatlas.js');
    const doWorker = [new Uint8Array(256 * 256 * 4 * 16).fill(7), new Uint8Array(arranjo().L * arranjo().A * 4).fill(9)], cam = new THREE.PerspectiveCamera(), relogio = globalThis.setTimeout, avisa = console.warn;
    const g = pintaPeles(); let daqui; for (let q; !(q = g.next()).done || !(daqui = q.value););
    for (const caso of ['responde', 'falha', 'cala']) {
      let w, estoura, avisos = 0; const cena = new THREE.Scene();
      globalThis.OffscreenCanvas = class {}; globalThis.Worker = class { constructor(url, { type }) { w = this; this.url = `${url} ${type}`; } postMessage(e) { this.pedido = e; } terminate() { this.fechado = true; } };
      globalThis.setTimeout = (f, ms, ...a) => { estoura = () => f(...a); return relogio(() => {}, 0); };
      let d; try { d = desenharFavela({ scene: cena, montada: m, heightAt: t.heightAt, csmMat: x => x }); } finally { globalThis.setTimeout = relogio; delete globalThis.Worker; delete globalThis.OffscreenCanvas; }
      let q; while (!(q = d.monta.next()).done && q.value !== 'espera'); assert.equal(q.value, 'espera', caso);
      d.update(cam, 0); assert.equal(cena.children.length, 0, `${caso}: na cena sem tinta`);
      console.warn = () => { avisos++; }; try { ({ responde: () => w.onmessage({ data: doWorker }), falha: () => w.onerror(), cala: () => estoura() })[caso](); } finally { console.warn = avisa; }
      assert.equal(avisos, caso === 'responde' ? 0 : 1, `${caso}: avisos no console`);
      d.update(cam, 0); assert.equal(cena.children.length, 6, `${caso}: fora da cena`); assert.ok(w.fechado, `${caso}: o worker ficou aberto`); assert.match(w.url, /favelaoficina\.js module$/); assert.equal(w.pedido, 1);
      const [peles, atlas] = [d.uniforms.uPeles.value, d.uniforms.uAtlas.value]; assert.ok(peles.version > 0 && atlas.version > 0, `${caso}: textura que nunca sobe`);
      if (caso === 'responde') assert.deepEqual([peles.image.data === doWorker[0], atlas.image.data === doWorker[1]], [true, true]);
      else assert.ok(Buffer.from(peles.image.data.buffer).equals(Buffer.from(daqui.buffer)), `${caso}: peles trocadas`);
    }
  });
  /* o GLSL não define o resultado com a borda de cima antes da de baixo: na placa desta máquina dava certo, na do telefone é sorte */
  it('smoothstep do morro e do céu tem as bordas em ordem', () => {
    const l = ['pelefavela.js', 'faveladesenho.js', 'env.js'].flatMap(f => [...require('node:fs').readFileSync(require('node:path').join(__dirname, '../js', f), 'utf8').matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)].map(m => [f, +m[1], +m[2]]));
    assert.ok(l.length > 9, `cenário: só ${l.length} achados`); assert.deepEqual(l.filter(([, a, b]) => a >= b), []);
  });
  it('montar e pintar o morro não gasta sorteio da semente do mundo', () => assert.equal(sorteios, 0));
});
