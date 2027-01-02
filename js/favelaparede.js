//# allFunctionsCalledOnLoad
/* ================================================================
   AS PAREDES DA FAVELA: cada face de cada caixa do dado, com a pele do lugar
   onde ela está.

   Nenhuma caixa ganha nem perde um centímetro aqui: o que se vê é o que segura
   bala. O que muda é a cara (tijolo, reboco, tinta, azulejo), escolhida pela
   casa, pelo andar, pelo lado e por estar dentro ou fora.
   ================================================================ */
import { E, clamp, sorteio } from './favelaobra.js';
import { PELE as P, TRACO as T, CIMENTO } from './pelefavela.js';
import { uvDaArte, JANELAS_COMUNS } from './favelaatlas.js';

/* ---------------- paleta ---------------- */
const TIJOLO = [0xcf7a4c, 0xd98a5a, 0xc46c42, 0xd08a62, 0xbd6540];
export const PINTADA = [0xd98a5a, 0xe0b45c, 0x66a0b8, 0x76aa86, 0xc8685c, 0xddd2b6, 0x9379ad, 0x467fa6, 0xe2c08e, 0xb5483d, 0x4f9270, 0xe9e2d0, 0xd9799c, 0xf0c84a, 0x3f93a0, 0xe58a3c];
const BARRADO = [0x7a3f34, 0x3b5a72, 0x4a5a48, 0x6b6660, 0x8a4a2c, 0x35506a, 0x5a4a6a];
const CINTA = { pele: P.CONCRETO, cor: 0xaca393 };

/* ---------------- o jeito de cada casa ---------------- */
/* a do chefe é outra arquitetura: térreo de pedra escura, a caixa branca pousada em cima, linha escura em cada
   laje, deque de madeira e guarda-corpo de vidro. O branco é um cinza quente: mais claro, o sol e a névoa comem a casa */
const RICO = { pele: P.LISO, cor: 0xcbc4b6 }, MOLEDO = { pele: P.PEDRA, cor: 0x7d7263 };
const MANSAO = { sem: 9, tij: 0xcbc4b6, frente: [MOLEDO, RICO], lado: [MOLEDO, RICO], base: MOLEDO, cinta: { pele: P.LISO, cor: 0x2b2e32 }, topo: { pele: P.LISO, cor: 0x2b2e32 }, laje: [P.MADEIRA, 0x8f6440], piso: [P.CIMENTO, 0xa9a396], dentro: 0xdcd5c8 };
/* o térreo dela, cômodo por cômodo (`comodos`, js/favela.js): piso, forro, a barra da parede até `ate` m, o resto dela e
   o painel da parede do norte, onde fica a TV */
const COMODO = {
  garagem: { piso: [P.CIMENTO, 0x8d9296], forro: [P.LISO, 0xd5d0c4], barra: [P.LISO, 0x3a4046], ate: 1, parede: [P.LISO, 0xd2ccbf] },
  sala: { piso: [P.XADREZ, 0xb89c74, T.POLIDO], forro: [P.MADEIRA, 0x9a6a40], barra: [P.LISO, 0xb98a2c, T.METAL], ate: 0.14, parede: [P.LISO, 0xd8b488], painel: [P.MADEIRA, 0x6b3a20] },
  cozinha: { piso: [P.XADREZ, 0x47636a, T.POLIDO], forro: [P.LISO, 0xe2dccd], barra: [P.AZULEJO, 0xe6ebe6], ate: 1.5, parede: [P.LISO, 0xd9954c] },
};
const comodoEm = (c, z) => c.comodos.find(q => z < q.z1 + 0.1) || c.comodos[c.comodos.length - 1];      // a divisa é o meio da parede
const liso = (pele, cor, barrado = 0) => ({ pele, cor, barrado });
const PROPRIO = {
  mansao: MANSAO,
  igreja: { sem: 60, tij: 0xe9eef0, frente: [liso(P.PINTURA, 0xd6ccb6, 0x4f86a8)], lado: [liso(P.PINTURA, 0xd6ccb6, 0x4f86a8)], base: { pele: P.PEDRA, cor: 0xa39a8c }, topo: liso(P.PINTURA, 0x4f86a8), laje: [P.FIBRO, 0xb0503a], piso: [P.XADREZ, 0x3b5a72], dentro: 0xf0e8d6 },
  bar: { sem: 130, tij: 0xf0c84a, frente: [liso(P.TIJOLO_PINTADO, 0xf0b820, 0x2f7f4a)], lado: [liso(P.TIJOLO_PINTADO, 0xf0b820, 0x2f7f4a)], base: { pele: P.CONCRETO, cor: 0xa39a8c }, topo: CINTA, laje: [P.LAJE, 0xa8a195], piso: [P.XADREZ, 0x7a2a20], dentro: 0xe6d6a8 },
};
/* a laje em que se anda tem dono: caco de cerâmica, vermelhão, verde de quadra ou o cimento cru */
const PISAVEL = [[P.PEDRA, 0xa84a30, T.GIRA], [P.LAJE, 0xa8a195], [P.CIMENTO, 0x9c4a38], [P.PEDRA, 0xb8683e, T.GIRA], [P.CIMENTO, 0x4f8560], [P.LAJE, 0xb9ae9c]];
/* como a casa comum se acabou: a frente ganha tinta, o lado fica no tijolo, e o
   andar de cima é mais novo que o de baixo */
export function jeitoDaCasa(c) {
  if (PROPRIO[c.uso]) return PROPRIO[c.uso];
  const r = sorteio(c.semente ^ 0xCA5A), sem = Math.floor(r() * 256), tij = TIJOLO[Math.floor(r() * TIJOLO.length)], pinta = PINTADA[Math.floor(r() * PINTADA.length)], outra = PINTADA[Math.floor(r() * PINTADA.length)];
  const andar = k => {
    const q = r(), novo = k > 0 ? 0.40 : 0.22;
    if (q < novo) return { pele: P.TIJOLO, cor: tij, colunas: true };
    if (q < novo + 0.10) return { pele: P.CONCRETO, cor: 0xb4aa9a };
    if (q < novo + 0.20) return { pele: P.TIJOLO_PINTADO, cor: k ? outra : pinta };
    if (q < novo + 0.26 && k === 0) return { pele: P.AZULEJO, cor: [0xcfe0e4, 0xe6dcc2, 0x9cc4b8, 0xe2b9a4][Math.floor(r() * 4)] };
    return { pele: P.PINTURA, cor: k && r() < 0.6 ? outra : pinta, barrado: r() < 0.5 ? BARRADO[Math.floor(r() * BARRADO.length)] : 0 };
  };
  const frente = c.andares.map((_, k) => andar(k));
  const lado = frente.map(f => (r() < 0.5 ? f : r() < 0.72 ? { pele: P.TIJOLO, cor: tij, colunas: true } : { pele: P.CONCRETO, cor: 0xa79d8d }));
  const pe = r();
  return {
    sem, tij, frente, lado, topo: sem % 3 ? { pele: P.TIJOLO, cor: tij } : { pele: P.CONCRETO, cor: 0xb0a797 },
    base: pe < 0.34 ? { pele: P.PEDRA, cor: 0x9a9184 } : pe < 0.62 ? { pele: P.CONCRETO, cor: 0xa39a8c } : pe < 0.84 ? { pele: P.TIJOLO, cor: tij, colunas: true } : { pele: P.PINTURA, cor: pinta },
    laje: c.pisavel ? PISAVEL[c.semente % PISAVEL.length] : r() < 0.62 ? [P.LAJE, 0xa8a195] : r() < 0.5 ? [P.CIMENTO, 0x9c4a38] : [P.LAJE, 0xb9ae9c],
    piso: [[P.XADREZ, 0x6a3a30], [P.AZULEJO, 0xc9b896], [P.CIMENTO, 0xa4483a], [P.MADEIRA, 0xa87a4c]][Math.floor(r() * 4)],
    dentro: [0xd9cba6, 0x9cc2b4, 0xe0b48c, 0xaebfd4, 0xe4d7c0, 0xd8a29a][Math.floor(r() * 6)],
  };
}

/* faixas de uma fachada, de baixo para cima: [y0, y1, acabamento]. Na encosta o
   primeiro andar é o dos fundos, na cota do beco de baixo */
function faixas(c, j, lado) {
  if (j.faixas && j.faixas.get(c)) return j.faixas.get(c)[lado === 'O' || lado === 'L' ? 0 : 1];
  const pe = c.andares[0].y0, feitas = [j.frente, j.lado].map(abs => {
    const out = [[-1e3, pe - 0.22, j.base], [pe - 0.22, pe, { pele: P.CONCRETO, cor: 0xb0a797 }]];
    c.andares.forEach((a, k) => {
      const f = abs[Math.min(k, abs.length - 1)], cinta = a.y1 - 0.2;
      if (f.barrado) out.push([a.y0, a.y0 + 1.02, { pele: f.pele, cor: f.barrado }], [a.y0 + 1.02, cinta, f]); else out.push([a.y0, cinta, f]);
      if (j.cinta || f.colunas || f.pele === P.CONCRETO) out.push([cinta, a.y1, j.cinta || CINTA]); else out[out.length - 1][1] = a.y1;
    });
    out.push([c.laje, 1e3, j.topo]);                               // mureta da laje
    return out;
  });
  (j.faixas = j.faixas || new WeakMap()).set(c, feitas);
  return feitas[lado === 'O' || lado === 'L' ? 0 : 1];
}
/* a faixa daquela altura: [de, até, acabamento] */
export const faixaEm = (c, j, lado, y) => faixas(c, j, lado).find(q => y >= q[0] && y < q[1]);

/* ---------------- a obra ---------------- */
const NAO_E_CASA = new Set(['degrau', 'passarela', 'prancha', 'soleira', 'balcao', 'altar', 'mesa', 'sofa', 'caixadagua', 'churrasqueira', 'piscina', 'banco', 'canteiro', 'poste', 'telha', 'bloco', 'frade', 'barricada', 'divisa', 'muro', 'verga', 'pilar', 'cercaviva', 'som', 'palco', 'mesadesom', 'barraca', 'arrimo', 'contraforte', 'aterro']);
/* Escada solta: o degrau do dado tem de 32 a 41 cm, altura de joelho, porque ele é caixa de bala e o corpo anda numa rampa.
   No desenho cada um vira dois: a metade da frente na altura da caixa, a de trás meio espelho acima. O passo fica nos 17 cm
   da escadaria grande, e o pé, que segue a rampa, a no máximo 10 cm do degrau que se vê */
function lancesSoltos(pecas) {
  const D = pecas.filter(p => p.parte === 'degrau' || p.parte === 'passarela'), m = new Map(), encosta = (a, b) => Math.abs(a - b) < 0.03, junto = (a, b, e) => Math.min(a[e + 1], b[e + 1]) - Math.max(a[e + 0], b[e + 0]) > 0.9;
  /* só quem encosta conta (3 cm): a busca é na grade, na ordem da lista. Degrau contra degrau, todos, era o passo mais longo do morro */
  const G = 2, grade = new Map(), celulas = (p, f) => { for (let i = Math.floor((p.x0 - 0.05) / G); i <= Math.floor((p.x1 + 0.05) / G); i++) for (let j = Math.floor((p.z0 - 0.05) / G); j <= Math.floor((p.z1 + 0.05) / G); j++) f(i * 4096 + j); };
  D.forEach((q, k) => celulas(q, c => { if (!grade.has(c)) grade.set(c, []); grade.get(c).push(k); }));
  for (const p of D) {
    let para = '', h = 0, pe = true, antes = 0;                        // o último degrau está mais perto do patamar: vale o espelho do lance
    const perto = new Set(); celulas(p, c => { for (const k of grade.get(c)) perto.add(k); });
    for (const k of [...perto].sort((a, b) => a - b)) {
      const q = D[k];
      const d = q.y1 - p.y1, l = junto(p, q, 'z') ? (encosta(p.x1, q.x0) ? 'L' : encosta(p.x0, q.x1) ? 'O' : '') : junto(p, q, 'x') ? (encosta(p.z1, q.z0) ? 'S' : encosta(p.z0, q.z1) ? 'N' : '') : '';
      if (!l || Math.abs(d) < 0.24 || Math.abs(d) > 0.5) continue;
      if (d > 0) { para = l; h = d; } else { pe = false; antes = -d; }
    }
    if (para) m.set(p, { para, h: Math.max(h, antes), pe });
  }
  return m;
}
const OPOSTA = { L: 'O', O: 'L', S: 'N', N: 'S' };
function emDois(b, l, f, u0, u1, v0, v1, { para, h }) {
  const emX = para === 'L' || para === 'O', mais = para === 'L' || para === 'S', m = emX ? (b.x0 + b.x1) / 2 : (b.z0 + b.z1) / 2, s = h / 2;
  if (l === 'B' || l === para) return [[f, u0, u1, v0, v1]];
  if (l === OPOSTA[para]) return [[f, u0, u1, v0, v1], [m, u0, u1, v1, v1 + s]];
  if (l === 'T') return emX ? [[mais ? f : f + s, u0, m, v0, v1], [mais ? f + s : f, m, u1, v0, v1]] : [[mais ? f : f + s, u0, u1, v0, m], [mais ? f + s : f, u0, u1, m, v1]];
  return [[f, u0, m, v0, mais ? v1 : v1 + s], [f, m, u1, v0, mais ? v1 + s : v1]];
}
/* o primeiro espelho de quem sobe da terra do beco também se parte: um calço de meia altura encostado nele, de parede a parede.
   Na laje e na ponte o primeiro já tem meia altura */
function calco(b, { para, h }, heightAt) {
  const emX = para === 'L' || para === 'O', mais = para === 'L' || para === 'S', f = emX ? (mais ? b.x0 : b.x1) : mais ? b.z0 : b.z1, d = mais ? -0.36 : 0.36, [a0, a1] = emX ? [b.z0, b.z1] : [b.x0, b.x1], y = b.y1 - h / 2;
  // no terreno entre dois terraços o chão cai de lado: quem decide é o meio do degrau, e o calço desce até o canto mais baixo
  const [chao, meio] = [0.1, 0.5, 0.9].map(k => (emX ? heightAt(f + d, a0 + (a1 - a0) * k) : heightAt(a0 + (a1 - a0) * k, f + d))).sort((p, q) => p - q); if (y - meio < 0.1 || y - meio > 0.6) return [];
  const [q0, q1] = [Math.min(f, f + d), Math.max(f, f + d)], pe = chao - 0.1; return [[OPOSTA[para], f + d, a0, a1, pe, y], emX ? ['T', y, q0, q1, a0, a1] : ['T', y, a0, a1, q0, q1], [emX ? 'N' : 'O', a0, q0, q1, pe, y], [emX ? 'S' : 'L', a1, q0, q1, pe, y]];
}
export function* paredes(K) {
  const { casca, B, pecas, heightAt, flanco, jardim } = K, campo = (K.montada.marcos || {}).campinho, vez = [0, 0], lances = lancesSoltos(pecas);
  yield;
  const sobem = rasantes(pecas, heightAt);
  K.pes = new Map();                                                // onde começou cada face que escurece no pé: a pichação por cima repete a sombra dela
  const fora = [Math.min(...pecas.map(p => p.z0)), Math.max(...pecas.map(p => p.z1))];       // as duas pontas do morro
  let feitas = 0;
  yield;
  for (const b of pecas) {
    if (++feitas % 16 === 0) yield;
    if (b.noBullet) continue;                                       // só segura o corpo: não há o que ver
    const o = casca[B((b.z0 + b.z1) / 2)], c = K.dona(b), j = c && K.jeitos.get(c), avulsa = !c || NAO_E_CASA.has(b.parte), sobe = sobem.has(b) ? SOBE : 0;
    const noCampo = campo && b.x0 > campo.x0 && b.x1 < campo.x1 && b.z0 > campo.z0 && b.z1 < campo.z1, bar = b.parte === 'barricada' && (noCampo ? DA_QUADRA : BARRICADA)[vez[+!!noCampo]++ % (noCampo ? 4 : 5)];
    const lance = lances.get(b), como = [!!(j && j.cinta) && (b.y0 > c.laje - 0.1 ? 2 : 1), !!jardim && b.z1 > jardim.z0 - 1 && b.z0 < jardim.z1 + 0.1 && b.x0 > jardim.x0 - 1, heightAt, !!c && deDentro(c, b)];
    if (lance && lance.pe) { o.rente = 0; for (const q of calco(b, lance, heightAt)) peca(o, b, ...q, ...como); }
    for (const l of 'LONSTB') {
      const x = l === 'L' || l === 'O', y = l === 'T' || l === 'B';
      const u0 = x ? b.z0 : b.x0, u1 = x ? b.z1 : b.x1, v1 = y ? b.z1 : b.y1 + sobe, f = l === 'L' ? b.x1 : l === 'O' ? b.x0 : l === 'S' ? b.z1 : l === 'N' ? b.z0 : l === 'T' ? b.y1 + sobe : b.y0;
      let v0 = y ? b.z0 : b.y0, h = -Infinity;
      if (!y) {                                                     // o que está debaixo da terra não se desenha
        h = Infinity; for (let i = 0; i <= 4; i++) { const q = u0 + (u1 - u0) * i / 4; h = Math.min(h, x ? heightAt(f + (l === 'L' ? 0.05 : -0.05), q) : heightAt(q, f + (l === 'S' ? 0.05 : -0.05))); }
        if (v1 < h) continue;
        v0 = Math.max(v0, h - 0.25);
      } else if (l === 'B' && f < Math.max(heightAt(b.x0, b.z0), heightAt(b.x1, b.z1), heightAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2))) continue;
      const capa = v1 - v0 < 1e-3 ? 2 : K.tapada(b, l, u0, u1, v0, v1); if (capa === 2) continue;
      o.rente = K.empata(b, l, u0, u1, v0, v1) ? T.RENTE : 0;
      const partes = lance ? emDois(b, l, f, u0, u1, v0, v1, lance) : [[f, u0, u1, v0, v1]];
      if (l === 'O' && flanco && Math.abs(f - flanco.x) < 0.02 && u0 > flanco.z0 - 0.1 && u1 < flanco.z1 + 0.1) {        // o mural do campinho, degrau por degrau
        const [a0, a1, a2, a3] = uvDaArte('muralGol'), s = u => a0 + (a2 - a0) * (u - flanco.z0) / (flanco.z1 - flanco.z0), t = v => a1 + (a3 - a1) * clamp((v - flanco.y0) / (flanco.y1 - flanco.y0), 0, 1);
        for (const [f_, a, b_, d, e] of partes) o.face(l, f_, a, b_, d, e, E(P.SOBRE + P.CONCRETO, 0xa39a8c, { luz: 0.1 }), [s(a), t(d), s(b_), t(e)], true);
        continue;
      }
      if (j && j.cinta && b.parte === 'mureta') { guardaDeVidro(o, l, f, u0, u1, v0, v1); continue; }
      if (b.parte === 'divisa' && ((l === 'N' && f < fora[0] + 0.01) || (l === 'S' && f > fora[1] - 0.01))) { avesso(o, b, l, f, u0, u1, v0, v1, heightAt); continue; }
      if (bar) { barricada(o, bar, l, f, u0, u1, v0, v1, vez[0] * 31 & 255); continue; }
      if (avulsa) { K.pes.set([b.parte + l, b.x0, b.y0, b.z0].join(), v0); for (const q of partes) peca(o, b, l, ...q, ...como); continue; }
      const m = (u0 + u1) / 2, d = l === 'L' || l === 'S' ? 0.1 : -0.1, px = x ? f + d : m, pz = y ? (v0 + v1) / 2 : x ? m : f + d;
      const dentro = c.entravel && px > c.x0 && px < c.x1 && pz > c.z0 && pz < c.z1 && (y ? f : v0) < c.laje - 0.05;
      if (y) { deitada(o, c, j, l, f, u0, u1, v0, v1, dentro); continue; }
      if (dentro) { interna(o, c, j, l, f, u0, u1, v0, v1); continue; }
      // fachada: faixas por andar e coluna de concreto na quina do que é tijolo
      const a0 = x ? c.z0 : c.x0, a1 = x ? c.z1 : c.x1; let pe = v0;
      for (const [y0, y1, a] of faixas(c, j, l)) {
        const p0 = Math.max(Math.min(y0, pe), v0), p1 = Math.min(y1, v1);
        if (p1 - p0 < 0.004) continue;
        if (p1 < h + 0.15 && p1 < v1 - 0.004) continue;             // desta faixa só sobra um filete fora da terra: a de cima desce
        pe = Infinity;
        if (capa && K.tapada(b, l, u0, u1, p0, p1) === 2) continue;
        const funda = p0 < c.andares[0].y0 - 0.02, e = E(a.pele, a.cor, { sem: j.sem, ao0: funda ? AO_FUNDO : 1, ao: 1 });
        if (funda) { const k = c.id + l; if (!K.pes.has(k)) K.pes.set(k, []); K.pes.get(k).push([u0, u1, p0, p1]); }
        if (!a.colunas || p1 - p0 < 0.5) { o.parede(l, f, u0, u1, p0, p1, e); continue; }
        const col = E(P.CONCRETO, 0xaca393, { sem: j.sem }), q0 = clamp(a0 + 0.2, u0, u1), q1 = clamp(a1 - 0.2, u0, u1);
        for (const [a_, b_, cara] of [[u0, q0, col], [q0, q1, e], [q1, u1, col]]) if (b_ > a_ + 1e-3 && !(capa && K.tapada(b, l, a_, b_, p0, p1) === 2)) o.parede(l, f, a_, b_, p0, p1, cara);
      }
    }
  }
  for (const o of casca) o.rente = 0;
}
/* pilar, degrau e balcão debaixo do teto recebem a luz da casa; sem isso pegavam a da lâmpada azul da piscina, do outro lado da parede */
const deDentro = (c, b) => c.entravel && b.x0 > c.x0 - 0.01 && b.x1 < c.x1 + 0.01 && b.z0 > c.z0 - 0.01 && b.z1 < c.z1 + 0.01 && b.y0 > c.y0 - 0.3 && b.y1 < c.laje + 0.02;
/* laje, piso e teto de uma casa */
function deitada(o, c, j, l, f, u0, u1, v0, v1, dentro) {
  const quiosque = j.cinta && f > c.laje + 1;                       // a coberta do alto: forro de ripa que acende, e em cima o heliponto
  if (dentro && c.comodos && (l === 'T' ? Math.abs(f - c.y0) < 0.1 : Math.abs(f - c.andares[1].y0 + 0.2) < 0.1)) {
    c.comodos.forEach((q, i, t) => { const a = i ? Math.max(v0, q.z0 - 0.1) : v0, b = t[i + 1] ? Math.min(v1, q.z1 + 0.1) : v1, [p, cor, tr = 0] = COMODO[q.nome][l === 'T' ? 'piso' : 'forro']; if (b > a) o.face(l, f, u0, u1, a, b, E(p, cor, { sem: j.sem, tr: T.DENTRO | tr, luz: 0.5 }), null, true); });
    return;
  }
  if (l === 'B') { o.face(l, f, u0, u1, v0, v1, dentro ? j.cinta && f > c.laje - 0.5 ? E(P.MADEIRA, 0x7a4a2a, { tr: T.DENTRO, luz: 0.42 }) : E(P.LISO, 0xe2dccd, { sem: j.sem, tr: T.DENTRO, luz: 0.5 }) : quiosque ? E(P.MADEIRA, 0xa8743f, { luz: 0.07 }) : E(P.CONCRETO, 0xa39a8c, { sem: j.sem, ao: 0.7 }), null, true); return; }
  const [p, cor, giro = 0] = quiosque ? [P.CONCRETO, 0x6d6a66] : !dentro ? j.laje : j.cinta && f > c.y0 + 1 ? [P.XADREZ, 0x2a2d31] : Math.abs(f - c.y0) < 0.1 || j.cinta ? j.piso : [P.CIMENTO, 0xb3a996];
  o.face(l, f, u0, u1, v0, v1, E(p, cor, { sem: j.sem, tr: dentro ? T.DENTRO | (p === P.XADREZ && j.cinta ? T.POLIDO : 0) : giro, luz: dentro ? 0.42 : 0 }), null, true);
}
/* parede vista de dentro do cômodo: tinta clara e o rodapé gasto */
function interna(o, c, j, l, f, u0, u1, v0, v1) {
  if (c.comodos && v0 < c.andares[1].y0 - 0.1) {
    const x = l === 'L' || l === 'O', batente = u1 - u0 < 0.3, dele = comodoEm(c, x ? (u0 + u1) / 2 : f + (l === 'S' ? 0.1 : -0.1)), tr = T.DENTRO;
    c.comodos.forEach((q, i, t) => {
      const corta = x && !batente, a = corta && i ? Math.max(u0, q.z0 - 0.1) : u0, b = corta && t[i + 1] ? Math.min(u1, q.z1 + 0.1) : u1, k = COMODO[q.nome], m = clamp(c.y0 + k.ate, v0, v1), [pele, cor] = (l === 'S' && k.painel) || k.parede; if (b - a < 0.01 || (!corta && q !== dele)) return;
      if (m > v0 + 1e-3) o.parede(l, f, a, b, v0, m, E(k.barra[0], k.barra[1], { tr: tr | (k.barra[2] || 0), luz: 0.5 }));
      if (v1 > m + 1e-3) o.parede(l, f, a, b, m, v1, E(pele, cor, { tr, luz: 0.6 }));
    });
    return;
  }
  if (j.cinta) {                                                    // mansão: branca, e no andar do chefe a parede do trono é de madeira
    const nobre = l === 'O' && f > c.x1 - 4 && v0 > c.y0 + 2.5, r = clamp(v0 + 0.14, v0, v1);
    o.parede(l, f, u0, u1, v0, r, E(P.LISO, nobre ? 0xb98a2c : 0x33373b, { tr: T.DENTRO | (nobre ? T.METAL : 0), luz: 0.5 }));
    if (v1 > r + 1e-3) o.parede(l, f, u0, u1, r, v1, nobre ? E(P.MADEIRA, 0x6b3a20, { tr: T.DENTRO, luz: 0.6 }) : E(P.LISO, j.dentro, { tr: T.DENTRO, luz: 0.62 }));
    return;
  }
  const azulejo = c.uso === 'bar' || (c.uso === 'casa' && j.sem % 3 === 0), m = clamp(azulejo ? c.y0 + 1.15 : v0, v0, v1);     // só o azulejo tem barra
  if (m > v0 + 1e-3) o.parede(l, f, u0, u1, v0, m, E(P.AZULEJO, 0xd9e2e0, { sem: j.sem + 40, tr: T.DENTRO, luz: 0.34, ao0: 0.72 }));
  if (v1 > m + 1e-3) o.parede(l, f, u0, u1, m, v1, E(P.PINTURA, j.dentro, { sem: j.sem + 40, tr: T.DENTRO, luz: 0.5, ao0: azulejo ? 1 : 0.74 }));
}

/* ---------------- o que não é parede de casa ---------------- */
const DENTRO = { tr: T.DENTRO, luz: 0.5 };
export const AO_PE = 0.86, AO_FUNDO = 0.80, SOBE = 0.045;               // a parede avulsa e a fundação escurecem no pé; a tinta do chão fica 4,5 cm acima do relevo
export const MURO_NOBRE = 0xb9b1a1, vaosDoMuro = l => Math.max(1, Math.round(l / 5)), PILAR = 0.42;      // a hera de js/favelalugares.js é colada em cima desta tinta, entre um pilar e outro
/* as mesmas partes na mansão, [na casa, na cobertura]: nada de azulejo de boteco no terraço do chefe */
const DEGRAU_NOBRE = [P.LISO, 0xcbc4b6, P.LISO, 0x4a4d50], ACO = [P.LISO, 0x2b2e32, P.LISO, 0x2b2e32], ARDOSIA = [P.PEDRA, 0x6a635a, P.LISO, 0x26292c];
const NOBRE = { degrau: [DEGRAU_NOBRE, DEGRAU_NOBRE], passarela: [DEGRAU_NOBRE, DEGRAU_NOBRE], pilar: [[P.PEDRA, 0x8a7d6a, P.LISO, 0x2b2e32], [P.MADEIRA, 0x6b4327, P.LISO, 0x2b2e32]], balcao: [ARDOSIA, ARDOSIA], churrasqueira: [ARDOSIA, ARDOSIA], banco: [ACO, [P.MADEIRA, 0x6b4327, P.LISO, 0xe4dccb]], caixadagua: [ACO, [P.MADEIRA, 0x7a4c2c, P.LISO, 0x2b2e32]] };
/* parte → [pele e cor do lado, pele e cor de cima, opções] */
const CARA = {
  degrau: [P.CONCRETO, 0xaca393, P.CIMENTO, 0xb8ad9a], passarela: [P.CONCRETO, 0xb0a797, P.CIMENTO, 0xa99f8e], soleira: [P.CIMENTO, 0xb0a797, P.CIMENTO, 0xb8ad9a],
  prancha: [P.MADEIRA, 0x9a7048, P.MADEIRA, 0x9a7048], frade: [P.LISTRA, 0xd8392b, P.LISO, 0xd8392b, { tr: T.GIRA }], bloco: [P.LISTRA, 0xf0b820, P.CONCRETO, 0xb0a797],
  balcao: [P.AZULEJO, 0x2f8f5a, P.MADEIRA, 0x6e4a2c, DENTRO], altar: [P.MADEIRA, 0x7a5232, P.LISO, 0xf4efe2, DENTRO], mesa: [P.MADEIRA, 0x4a2614, P.LISO, 0x3a1e10, { tr: T.DENTRO | T.POLIDO, luz: 0.5 }], sofa: [P.LISO, 0x7a1420, P.LISO, 0x8f1a28, DENTRO],
  poste: [P.MADEIRA, 0x7a5632, P.MADEIRA, 0x7a5632], telha: [P.ZINCO, 0xb0a89a, P.ZINCO, 0xb9a48c], canteiro: [P.AZULEJO, 0x2f7fb0, P.TERRA, 0x6a4a2c], banco: [P.AZULEJO, 0xe0a83a, P.CIMENTO, 0xb8ad9a],
  contraforte: [P.CONCRETO, 0xa09686, P.CONCRETO, 0xaca393], aterro: [P.CONCRETO, 0xa79d8d, P.CIMENTO, CIMENTO],
  divisa: [P.TIJOLO_PINTADO, 0xcfc5b2, P.CONCRETO, 0xa39a8c], muro: [P.LISO, MURO_NOBRE, P.LISO, 0x3a3d41], pilar: [P.LISO, 0xcbc4b6, P.LISO, 0xd2a437], verga: [P.LISO, 0xcbc4b6, P.LISO, 0x3a3d41],
  caixadagua: [P.LISO, 0xc4bdb0, P.LAJE, 0xa8a195], churrasqueira: [P.TIJOLO, 0xb5613c, P.LISO, 0x55585a], piscina: [P.AZULEJO, 0xdfe8e6, P.LISO, 0xd0cabd],
  torre: [P.PEDRA, 0x7d7263, P.LAJE, 0xa8a195], reservatorio: [P.PINTURA, 0xe8a018, P.CIMENTO, 0x5f7f9a, { luz: 0.2 }], mastro: [P.LISTRA, 0xd8392b, P.LISO, 0xd8392b, { tr: T.GIRA }],
  cercaviva: [P.FOLHA, 0x4f8a3c, P.FOLHA, 0x66a548], palco: [P.LISO, 0x1a1a20, P.MADEIRA, 0x4a3426], mesadesom: [P.LISO, 0x1d1d24, P.LISO, 0x2a2a34], barraca: [P.MADEIRA, 0x8a4f2c, P.ZINCO, 0xa9b0b2], som: [P.LISO, 0x17171c, P.LISO, 0x17171c],
};
/* o terraço pequeno do arrimo é quintal, de terra de planta; o grande é de cimento */
export const deQuintal = b => b.parte === 'aterro' && (b.x1 - b.x0) * (b.z1 - b.z0) < 20;
const QUINTAL = [P.CONCRETO, 0xa79d8d, P.TERRA, 0x8a6242];
/* o que segura o morro na beira da pista: pedra, ou concreto; o contraforte é sempre concreto */
const ARRIMO = { pedra: [P.PEDRA, 0x968a7a, P.CONCRETO, 0xaca393], concreto: [P.CONCRETO, 0xb2a898, P.CONCRETO, 0xaca393] };
/* pele e cor do lado de uma peça avulsa: quem cola desenho em cima repete a tinta dela */
export const tintaAvulsa = b => (b.parte === 'arrimo' ? ARRIMO[b.pele] : CARA[b.parte]);
/* O avesso da última fileira é o morro que vê quem vem pela estrada: era um muro liso de 14 m. Andar por andar,
   tijolo entre colunas ou tinta, cinta de concreto, e a janela de quem mora ali */
const AVESSO = [[P.TIJOLO, 0xcf7a4c], [P.CONCRETO, 0xa79d8d], [P.TIJOLO, 0xc46c42], [P.PINTURA, 0x66a0b8], [P.TIJOLO, 0xd98a5a], [P.PINTURA, 0xe0b45c], [P.TIJOLO, 0xbd6540], [P.TIJOLO_PINTADO, 0x76aa86], [P.PINTURA, 0xc8685c]];
function avesso(o, b, l, f, u0, u1, v0, v1, chao) {
  const r = sorteio(Math.floor(b.x0 * 131)), d = l === 'S' ? 0.012 : -0.012, sem = Math.floor(r() * 256), k0 = Math.floor(r() * AVESSO.length), cinta = E(P.CONCRETO, 0xaca393, { sem }), y2 = v1 - 0.45;
  o.parede(l, f, u0, u1, y2, v1, cinta);
  for (let y1 = y2, k = 0; y1 > v0 + 0.01; k++) {
    const y0 = y1 - 2.9 > v0 + 0.8 ? y1 - 2.9 : v0, [pele, cor] = AVESSO[(k0 + k * 4) % AVESSO.length], e = E(pele, cor, { sem, ao0: y0 === v0 ? 0.8 : 1 }), m = Math.max(y0, y1 - 0.2);
    o.parede(l, f, u0, u1, y0, m, e); o.parede(l, f, u0, u1, m, y1, cinta);
    for (const u of [u0 + 1.2, u0 + 3.1]) {
      const y = y0 + 1.05, comum = r() < 0.45, w = comum ? 0.55 : 0.34, h = comum ? 0.98 : 0.5;
      if (y1 - y0 < 2.4 || u + w > u1 - 0.2 || r() < 0.3 || Math.max(chao(u - w, f + d * 20), chao(u + w, f + d * 20)) > y - 0.3) continue;
      o.face(l, f + d, u - w, u + w, comum ? y : y + 0.5, (comum ? y : y + 0.5) + h, E(P.JANELA, [0xffa43c, 0xffc98a, 0xffb95e, 0xbfd8ff][Math.floor(r() * 4)], { luz: r() < 0.65 ? 0.5 + r() * 0.4 : 0, sem: Math.floor(r() * 256), tr: T.RENTE }), uvDaArte(comum ? JANELAS_COMUNS[Math.floor(r() * JANELAS_COMUNS.length)] : r() < 0.5 ? 'jBasculante' : 'jCobogo'));
    }
    y1 = y0;
  }
  if (v1 - v0 > 3.6) o.face(l, f + d * 0.8, u0, u0 + 0.26, v0, y2, E(P.CONCRETO, 0xaca393, { sem, tr: T.RENTE }));
}
/* o guarda-corpo da mansão: painel de vidro fumê com corrimão de aço. É opaco de propósito: segura bala */
function guardaDeVidro(o, l, f, u0, u1, v0, v1) {
  if (l === 'T' || u1 - u0 < 0.3) { o.face(l, f, u0, u1, v0, v1, E(P.LISO, l === 'T' ? 0xaab1b5 : 0x2f3f46, { tr: T.METAL }), null, true); return; }
  if (l === 'B') return;
  const n = Math.max(1, Math.round((u1 - u0) / 1.7)), a = (u1 - u0) / n;
  for (let i = 0; i < n; i++) o.face(l, f, u0 + a * i, u0 + a * (i + 1), v0, v1, E(P.JANELA, 0x9fe8ff, { luz: 0.5, sem: i * 31 }), uvDaArte('guarda'), true);
}
/* barricada é coisa que se junta num beco, e na quadra, coisa de quadra: a arte dos lados e a pele de cima */
const BARRICADA = [['bCaixote', P.MADEIRA, 0x8a6238], ['bEngradado', P.LISO, 0x2a1c10], [null, P.CONCRETO, 0xb0a797, P.LISTRA, 0xf0b820], ['bPneu', P.LISO, 0x1b1b1d], [null, P.TIJOLO, 0xb5613c, P.TIJOLO, 0xc46c42]], DA_QUADRA = [['bEngradado', P.LISO, 0x2a1c10], ['som', P.LISO, 0x17171c], ['bPneu', P.LISO, 0x1b1b1d], ['som', P.LISO, 0x17171c]], MODULO = { bEngradado: [0.45, 4], bPneu: [0.6, 3] };
function barricada(o, [arte, topo, cor, pele, tinta], l, f, u0, u1, v0, v1, sem) {
  if (l === 'T') { o.face(l, f, u0, u1, v0, v1, E(topo, cor, { sem }), null, true); return; }
  if (l === 'B') return;
  const y0 = Math.min(v0 + 0.2, v1 - 0.4);                          // os 20 cm de baixo estão na terra
  if (!arte) { o.parede(l, f, u0, u1, v0, v1, E(pele, tinta, { sem, ao0: AO_PE })); return; }
  if (arte === 'som') { paredao(o, l, f, u0, u1, y0, v1); return; }
  const [a, b, c, d] = uvDaArte(arte), [m, n] = MODULO[arte] || [1, 1], parte = Math.min(1, Math.max(1, Math.round((u1 - u0) / m)) / n);      // módulo inteiro: engradado não sai cortado
  o.face(l, f, u0, u1, y0, v1, E(P.PORTA, 0x9c9c9c, { ao0: AO_PE }), [a, b, a + (c - a) * parte, d], true);
}
/* muro solto no meio do beco era pedra sem motivo. É o padrão de luz do morro: alvenaria pintada, telhadinho e a fileira de
   relógios dos dois lados; os fios que saem dele são de js/favelaenfeites.js */
/* aterro que continua o chão ao lado, na mesma cota: o alto dele emenda na tinta do chão. 4,5 cm abaixo dela, a beira virava um tracejado */
const rasante = (b, H) => [0.25, 0.5, 0.75].some(k => { const x = b.x0 + (b.x1 - b.x0) * k, z = b.z0 + (b.z1 - b.z0) * k; return [[x, b.z0 - 0.2], [x, b.z1 + 0.2], [b.x0 - 0.2, z], [b.x1 + 0.2, z]].some(p => Math.abs(H(...p) - b.y1) < 0.03); });
/* e o terraço encostado nele, na mesma cota, sobe junto: senão a fresta só mudava de lugar */
function rasantes(pecas, H) {
  const l = pecas.filter(p => p.parte === 'aterro'), sobem = new Set(l.filter(b => rasante(b, H))), junto = (a, b) => Math.abs(a.y1 - b.y1) < 1e-3 && a.x0 < b.x1 + 0.01 && a.x1 > b.x0 - 0.01 && a.z0 < b.z1 + 0.01 && a.z1 > b.z0 - 0.01;
  for (const b of sobem) for (const a of l) if (!sobem.has(a) && junto(a, b)) sobem.add(a);       // o Set visita também quem entra no meio da volta
  return sobem;
}
export const muroSolto = b => b.parte === 'muro' && Math.max(b.x1 - b.x0, b.z1 - b.z0) < 2.2;
function padraoDeLuz(o, l, f, u0, u1, v0, v1, sem) {
  if (l === 'B') return;
  if (l === 'T') { o.face(l, f, u0, u1, v0, v1, E(P.FIBRO, 0xb0503a, { sem }), null, true); return; }
  o.parede(l, f, u0, u1, v0, v1, E(P.TIJOLO_PINTADO, 0x8fb0a8, { sem, ao0: AO_PE }));
  const d = l === 'L' || l === 'S' ? 1 : -1, n = Math.floor((u1 - u0 - 0.12) / 0.42), m = (u0 + u1) / 2; if (n < 1) return;
  o.face(l, f + d * 0.012, m - n * 0.21 - 0.04, m + n * 0.21 + 0.04, v1 - 1.52, v1 - 0.42, E(P.LISO, 0x4d5559, { tr: T.RENTE }));
  for (let i = 0; i < n; i++) for (const y of [v1 - 0.92, v1 - 1.45]) { const u = m + (i - n / 2) * 0.42 + 0.04; o.face(l, f + d * 0.024, u, u + 0.34, y, y + 0.43, E(P.PORTA, 0x9c9c9c, { tr: T.RENTE }), uvDaArte('relogio')); }
}
/* no muro do chefe, um vão a cada três é de ripa de madeira; nos outros pende a hera de js/favelalugares.js */
export const vaoDeRipa = i => i % 3 === 1;
/* embasamento de pedra que acompanha a ladeira, pilar de pedra a cada 5 m, rufo escuro e a fita de luz debaixo dele */
function muroDoChefe(o, l, f, u0, u1, v0, v1, e, chao) {
  const n = vaosDoMuro(u1 - u0), a = (u1 - u0) / n, d = l === 'L' || l === 'S' ? 0.012 : -0.012, x = l === 'L' || l === 'O', solo = u => (x ? chao(f + d * 8, u) : chao(u, f + d * 8)), pedra = E(P.PEDRA, 0x7d7263, { ao0: 0.8 }), topo = v1 - 0.16;
  for (let i = 0; i < n; i++) {
    const p = u0 + a * i, q = p + a, s = [solo(p), solo((p + q) / 2), solo(q)], m = clamp(Math.max(...s) + 0.75, v0, topo), pe = Math.max(v0, Math.min(...s) - 0.25);
    if (m > pe) o.parede(l, f, p, q, pe, m, pedra);
    if (topo > m) o.parede(l, f, p, q, m, topo, e);
    if (topo > m && a > 2) o.face(l, f + d, p, p + PILAR, m, topo, E(P.PEDRA, 0x7d7263, { tr: T.RENTE }));
    if (topo > m + 1 && a > 2 && vaoDeRipa(i)) o.face(l, f + d, p + PILAR + 0.5, q - 0.5, m + 0.12, topo - 0.22, E(P.MADEIRA, 0x7a4c2c, { tr: T.RENTE }));
  }
  if (u1 - u0 > 4) o.face(l, f + d * 1.6, u0, u1, topo - 0.09, topo - 0.03, E(P.LISO, 0xffd9a0, { luz: 0.7, tr: T.RENTE }));
  o.face(l, f, u0, u1, topo, v1, E(P.LISO, 0x3a3d41), null, true);
}
function peca(o, b, l, f, u0, u1, v0, v1, rico, nobre, chao, dentro) {
  const sem = Math.floor((b.x0 * 7.3 + b.z0 * 3.1) * 10) & 255, topo = l === 'T', lx = b.x1 - b.x0, lz = b.z1 - b.z0;
  if (muroSolto(b)) { padraoDeLuz(o, l, f, u0, u1, v0, v1, sem); return; }
  const q = b.parte === 'muro' && !nobre ? [P.PEDRA, 0x9a9184, P.CONCRETO, 0xa39a8c] : rico && NOBRE[b.parte] ? NOBRE[b.parte][rico - 1] : deQuintal(b) ? QUINTAL : tintaAvulsa(b) || CARA.degrau, op = q[4] || {};
  const tr = (op.tr || 0) | (dentro ? T.DENTRO : 0) | (b.parte === 'prancha' && lx < lz ? T.GIRA : 0), e = E(topo ? q[2] : q[0], topo ? q[3] : q[1], { sem, luz: op.luz || (dentro ? 0.5 : 0), tr, ao0: l === 'B' ? 0.7 : AO_PE, ao: l === 'B' ? 0.7 : 1 });
  if (nobre && b.parte === 'muro' && !topo && v1 - v0 > 0.5) { muroDoChefe(o, l, f, u0, u1, v0, v1, e, chao); return; }
  if (b.parte === 'reservatorio' && !topo && l !== 'B') { o.face(l, f, u0, u1, v0, v1, E(P.LETREIRO, 0xffffff, { luz: 1 }), uvDaArte('muralCopa'), true); return; }
  if (b.parte === 'torre' && !topo && l !== 'B' && lx < 1) { perna(o, b, l, f, u0, u1); return; }
  if (b.parte === 'som' && !topo && l !== 'B') { paredao(o, l, f, u0, u1, v0, v1); return; }
  if (b.parte === 'sofa' && !topo) { o.face(l, f, u0, u1, v0, v0 + 0.1, E(P.LISO, 0xb98a2c, { tr: T.DENTRO | T.METAL, luz: 0.5 })); o.face(l, f, u0, u1, v0 + 0.1, v1, E(P.SOBRE + P.LISO, q[1], DENTRO), capitone(u1 - u0), true); return; }
  o.parede(l, f, u0, u1, v0, v1, e);
  if (b.parte === 'palco' && !topo) o.face(l, f + (l === 'L' || l === 'S' ? 0.008 : -0.008), u0, u1, v1 - 0.09, v1 - 0.03, E(P.LISO, 0xff3bd0, { luz: 0.8, tr: T.RENTE }));
  if (b.parte === 'piscina' && topo) o.face('T', f + 0.006, u0 + 0.35, u1 - 0.35, v0 + 0.35, v1 - 0.35, E(P.AGUA, 0x2fb4dc, { luz: 0.6, tr: T.RENTE }));
}
/* a perna da caixa-d'água troca de cor a cada laje, como a escadaria do largo */
const PERNA = [0xd8392b, 0xf2b81f, 0x2f8f5a, 0x2466b0, 0xe8762c, 0x28a0b8];
function perna(o, b, l, f, u0, u1) { const k = Math.round(b.x0 * 3 + b.z0 * 5); [0, 0.33, 0.655].forEach((q, i, t) => { const y = a => b.y0 + (b.y1 - b.y0) * a; o.face(l, f, u0, u1, y(q), y(t[i + 1] ?? 1), E(P.AZULEJO, PERNA[(k + i * 2) % 6], { luz: 0.08 }), null, true); }); }
/* couro com botão: a parte da peça do atlas que cabe naquela largura */
function capitone(larg) { const [a, b, c, d] = uvDaArte('capitone'); return [a, b, a + (c - a) * Math.min(1, larg / 1.6), d]; }
/* o paredão do baile: caixa de som lado a lado, do chão ao alto */
function paredao(o, l, f, u0, u1, v0, v1) {
  const n = Math.max(1, Math.round((u1 - u0) / 1.05)), m = Math.max(1, Math.round((v1 - v0) / 1.12)), a = (u1 - u0) / n, b = (v1 - v0) / m;
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) o.face(l, f, u0 + a * i, u0 + a * (i + 1), v0 + b * k, v0 + b * (k + 1), E(P.LETREIRO, 0xffffff, { luz: 0.55, sem: i * 37 + k * 90, tr: T.PISCA }), uvDaArte((i + k) % 3 ? 'som' : 'som2'), true);
}
