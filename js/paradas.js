//# allFunctionsCalledOnLoad
/* ================================================================
   O QUE A ESTRADA TEM DE SÓLIDO — a ponte, as paradas e os móveis da pista.
   Dado PURO.

     - CAIXAS alinhadas aos eixos ({ w, h, d, x, y, z, cor, solida }): vão para a
       lista de paredes (js/paredes.js: corpo, roda, bala, visada do bot e
       servidor) e js/structures.js desenha as MESMAS peças.
     - MALHAS (o que é inclinado ou acompanha a curva: telhado de duas águas,
       guarda-corpo, placa, poste): triângulos no mundo, que são o que se
       desenha E o que segura bala (js/obstaculos.js, `retaNaMalha`).

   Cada parada é montada em coordenadas LOCAIS, com a frente para +z (a pista),
   e girada em quartos de volta: parede é caixa alinhada, não gira de verdade.
   Vão de porta e de janela é vão mesmo: não há vidro para a bala atravessar
   sem o jogador ver.
   ================================================================ */
const peca = (w, h, d, x, y, z, cor, solida = true) => ({ w, h, d, x, y, z, cor, solida });
const deAte = (x0, x1, y0, y1, z0, z1, cor, solida = true) =>
  peca(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, cor, solida);

import { kitDaMobilia, casa, dePerto, lojaDoPosto, lanchonete, oficina } from './mobilia-estrada.js';

const CONCRETO = 0x8b8a84, CONCRETO_ESCURO = 0x6c6b66;

/* A PONTE: tabuleiro, barreira de concreto dos dois lados e três pares de
   pilares até o fundo do lago. O topo do tabuleiro fica 2 cm acima do aterro
   das cabeceiras, para a roda passar de um ao outro sem degrau. */
export const TOPO_DA_PONTE = 0.02;
export function pecasDaPonte(p, heightAt) {
  const y = p.y + TOPO_DA_PONTE, M = p.MEIA, out = [];
  out.push(deAte(p.x0, p.x1, y - p.ESPESSURA, y, p.z - M, p.z + M, CONCRETO));
  for (const l of [-1, 1]) {
    const a = p.z + l * M, b = a - l * 0.28;
    out.push(deAte(p.x0 - 6, p.x1 + 6, y - 0.4, y + 0.82, Math.min(a, b), Math.max(a, b), CONCRETO));
  }
  for (const k of [0.3, 0.5, 0.7]) {
    const x = p.x0 + (p.x1 - p.x0) * k;
    for (const l of [-3.4, 3.4]) out.push(deAte(x - 0.7, x + 0.7, heightAt(x, p.z + l) - 1.5, y - p.ESPESSURA - 0.6, p.z + l - 0.7, p.z + l + 0.7, CONCRETO_ESCURO));
    out.push(deAte(x - 0.9, x + 0.9, y - p.ESPESSURA - 0.6, y - p.ESPESSURA, p.z - M + 0.4, p.z + M - 0.4, CONCRETO_ESCURO));
  }
  return out;
}
/* o que se pisa: { x0, x1, z0, z1, y } para o groundAt */
export const pisoDaPonte = p => ({ x0: p.x0, x1: p.x1, z0: p.z - p.MEIA, z1: p.z + p.MEIA, y: p.y + TOPO_DA_PONTE });

/* ---------------- montagem local → mundo ---------------- */
const GIRO = { S: [1, 0], L: [0, 1], N: [-1, 0], O: [0, -1] };   // cos, sen do quarto de volta
function canteiro(p) {
  const [c, s] = GIRO[p.frente], emPe = c !== 0;
  const mundo = (lx, lz) => ({ x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c });
  const out = { pecas: [], pisos: [], telhados: [], letreiros: [], luzes: [], malhas: [], patios: [], vagas: [], sucatas: [], vidros: [] };
  const caixa = (x0, x1, y0, y1, z0, z1, cor, solida = true) => {
    const m = mundo((x0 + x1) / 2, (z0 + z1) / 2), a = Math.abs(x1 - x0), b = Math.abs(z1 - z0);
    const q = peca(emPe ? a : b, y1 - y0, emPe ? b : a, m.x, p.y + (y0 + y1) / 2, m.z, cor, solida);
    out.pecas.push(q);
    return q;
  };
  /* laje: barra bala e se pisa (`piso`), mas não empurra corpo. Coisa miúda
     (pneu, banqueta, pé de mesa), teto, tablado e degrau são lajes: caixa que empurra cuspiria pela parede quem pula embaixo
     e não deixaria subir no degrau (a regra da escada da Torre Nexus) */
  const laje = (...a) => { const q = caixa(...a); q.laje = true; return q; };
  const retangulo = (x0, x1, z0, z1) => {
    const a = mundo(x0, z0), b = mundo(x1, z1);
    return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) };
  };
  /* pátio asfaltado: desenhado com o pavimento da pista (js/estradadesenho.js).
     Onde não há pátio o chão é o terreno batido (js/biomes.js, `beiraK`) */
  const patio = (x0, x1, z0, z1) => out.patios.push({ ...retangulo(x0, x1, z0, z1), y: p.y });
  const piso = (x0, x1, z0, z1, y) => out.pisos.push({ ...retangulo(x0, x1, z0, z1), y: p.y + y });
  const telhado = (x0, x1, z0, z1, y) => out.telhados.push({ ...retangulo(x0, x1, z0, z1), y: p.y + y });
  /* parede com vãos: `vaos` = [{ a, b, y0, y1 }] ao longo dela. eixo 'x' corre
     em x com z fixo; 'z', o contrário */
  function parede(eixo, a0, a1, fixo, y0, y1, cor, vaos = [], esp = 0.22) {
    const pc = (a, b, u, v) => {
      if (b - a < 1e-3 || v - u < 1e-3) return;
      if (eixo === 'x') caixa(a, b, u, v, fixo - esp / 2, fixo + esp / 2, cor); else caixa(fixo - esp / 2, fixo + esp / 2, u, v, a, b, cor);
    };
    let a = a0;
    for (const v of vaos) { pc(a, v.a, y0, y1); pc(v.a, v.b, y0, v.y0); pc(v.a, v.b, v.y1, y1); a = v.b; if (v.y0 >= 0.4) vidro(eixo, v, fixo); }
    pc(a, a1, y0, y1);
  }
  /* O VIDRO DA JANELA (js/quebraveis.js): não é peça. Não segura bala, corpo nem visada, como o vão
     que sempre foi; 1 cm para dentro de cada lado, debaixo da moldura (que entra 1,2 cm no vão) */
  function vidro(eixo, v, fixo) {
    const e = 0.006, x0 = eixo === 'x' ? v.a + 0.01 : fixo - e, x1 = eixo === 'x' ? v.b - 0.01 : fixo + e;
    const z0 = eixo === 'x' ? fixo - e : v.a + 0.01, z1 = eixo === 'x' ? fixo + e : v.b - 0.01, m = mundo((x0 + x1) / 2, (z0 + z1) / 2);
    const a = x1 - x0, b = z1 - z0;
    out.vidros.push({ w: emPe ? a : b, h: v.y1 - v.y0 - 0.02, d: emPe ? b : a, x: m.x, y: p.y + (v.y0 + v.y1) / 2, z: m.z });
  }
  const letreiro = (texto, x, y, z, w, h, atras = false) => { const m = mundo(x, z); out.letreiros.push({ texto, x: m.x, y: p.y + y, z: m.z, w, h, nx: (atras ? -1 : 1) * s, nz: (atras ? -1 : 1) * c }); };
  /* letreiro virado para o lado: `para` 1 olha para +x, -1 para -x */
  const letreiroDeLado = (texto, x, y, z, w, h, para) => { const m = mundo(x, z); out.letreiros.push({ texto, x: m.x, y: p.y + y, z: m.z, w, h, nx: para * c, nz: -para * s }); };
  /* MALHA: triângulos em coordenadas locais. `soDesenho`: enfeite rente a outra malha, que
     já segura a bala (js/obstaculos.js pula) */
  const malha = (cor, tris, soDesenho = false) => { const m = { cor, tris: tris.map(([x, y, z]) => { const q = mundo(x, z); return [q.x, p.y + y, q.z]; }) }; if (soDesenho) m.soDesenho = true; out.malhas.push(m); return m; };
  /* VAGA de um carro que se dirige (js/veiculo-vida.js, vagasDaPista). `ry` local: PI/2 olha para o fundo, -PI/2 para a pista */
  const vaga = (tipo, x, z, ry) => { const a = mundo(x, z), b = mundo(x + Math.cos(ry), z - Math.sin(ry)); out.vagas.push({ tipo, x: a.x, z: a.z, ry: Math.atan2(a.z - b.z, b.x - a.x) }); };
  const luz = (x0, x1, y0, y1, z0, z1, cor) => { const q = caixa(x0, x1, y0, y1, z0, z1, cor, false); out.pecas.pop(); out.luzes.push(q); };
  /* prisma de base triangular (telhado de duas águas), cumeeira em x */
  function duasAguas(x0, x1, z0, z1, y, alto, cor) {
    const zc = (z0 + z1) / 2, v = (x, h, z) => { const m = mundo(x, z); return [m.x, p.y + h, m.z]; };
    const A = v(x0, y, z0), B = v(x0, y, z1), C = v(x0, y + alto, zc), D = v(x1, y, z0), E = v(x1, y, z1), F = v(x1, y + alto, zc);
    // e se anda nele: quem cai do helicóptero pisa na telha, não no forro
    const eixo = emPe ? 'z' : 'x';
    for (const [za, zb, ya, yb] of [[z0, zc, y, y + alto], [zc, z1, y + alto, y]]) {
      const cresce = mundo(0, zb)[eixo] > mundo(0, za)[eixo];
      out.pisos.push({ ...retangulo(x0, x1, za, zb), ramp: true, axis: eixo, y0: p.y + (cresce ? ya : yb), y1: p.y + (cresce ? yb : ya) });
    }
    out.malhas.push({ cor, tris: [A, B, C, D, F, E, B, E, F, B, F, C, D, A, C, D, C, F, A, D, E, A, E, B] });
  }
  /* a mobília (js/mobilia-estrada.js): casca e recheio entram na MESMA lista de peças */
  const mobilia = () => kitDaMobilia(mundo, emPe, p.y, out.pecas);
  return { ...out, p, caixa, laje, patio, piso, telhado, parede, letreiro, letreiroDeLado, malha, vaga, luz, duasAguas, mundo, mobilia };
}

/* ---------------- peças que se repetem ---------------- */
const VIDRO_ESCURO = 0x11171d, PNEU = 0x17181a, FERRUGEM = 0x7a4327, MADEIRA = 0x7a5a3a, MADEIRA_ESCURA = 0x54402c, CAL = 0xc9c3b4;
/* prisma: o `perfil` convexo no plano (x, y), anti-horário visto de +z, entre zA e zB. `funil(y)`
   estreita a largura com a altura (a cabine fecha para cima) */
function prisma(perfil, zA, zB, funil = () => 1) {
  const n = perfil.length, zc = (zA + zB) / 2, m = (zB - zA) / 2, t = [];
  const v = (i, l) => { const [x, y] = perfil[i % n]; return [x, y, zc + l * m * funil(y)]; };
  for (let i = 1; i + 1 < n; i++) t.push(v(0, 1), v(i, 1), v(i + 1, 1), v(0, -1), v(i + 1, -1), v(i, -1));
  for (let i = 0; i < n; i++) t.push(v(i, 1), v(i, -1), v(i + 1, -1), v(i, 1), v(i + 1, -1), v(i + 1, 1));
  return t;
}
const roda = (x, y, r, n = 12) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
/* mancha ou tampa no chão: um disco torto, a `y` do pátio */
const disco = (x, y, z, r, n = 12, torto = 0) => Array.from({ length: n }, (_, i) => {
  const v = j => { const a = j % n / n * Math.PI * 2, q = r * (1 + torto * Math.sin(a * 3 + x * 7) + torto * 0.6 * Math.sin(a * 5 + z)); return [x + Math.cos(a) * q, y, z + Math.sin(a) * q * (torto ? 0.8 : 1)]; };
  return [[x, y, z], v(i + 1), v(i)];
}).flat();

/* CARRO LARGADO, comprido em x; `capo` diz para que lado é a frente. Eram três caixotes
   empilhados sobre calços. O desenho é malha (sedã velho: caixa de roda, cabine que fecha para
   cima, colunas, para-choques) e segura a bala; o corpo e a roda dos outros carros batem em duas
   caixas que não se desenham. O que falta em cada um (roda, tampa, vidro) sai do lugar dele. */
const FUNIL = y => 1 - 0.22 * Math.max(0, y - 0.88) / 0.5, VIDRO_SUJO = 0x2b343a, CROMO = 0x85888a, ARO = 0x5d6062;
function sucata(k, x, z, cor, capo = 1) {
  const q = Math.abs(Math.round(x * 13 + z * 7 + k.p.x * 3 + k.p.z * 5)) % 4, vira = t => t.map(([a, y, b]) => [x + a * capo, y, z + b * capo]);   // meia-volta, não espelho: a face não vira do avesso
  const poe = (c, tris, so = true) => k.malha(c, vira(tris), so);
  k.sucatas.push({ ...k.mundo(x, z), y: k.p.y });   // o aviso de que ela não anda (js/interact.js) a acha por aqui
  const junta = (...l) => l.flat(1);
  // lataria: o casco e, por cima do vidro, teto e colunas
  poe(cor, junta(prisma([[-2.0, 0.36], [1.94, 0.32], [2.05, 0.5], [1.98, 0.76], [0.92, 0.87], [-1.18, 0.91], [-1.98, 0.86], [-2.07, 0.62]], -0.83, 0.83),
    prisma([[-0.98, 1.365], [0.2, 1.355], [0.08, 1.43], [-0.86, 1.44]], -0.83, 0.83, FUNIL)), false);
  // vidro: um deles perdeu o para-brisa, e se vê o banco
  poe(VIDRO_SUJO, prisma([[-1.36, 0.89], [0.78, 0.87], [0.19, 1.36], [-0.97, 1.37]], -0.8, 0.8, FUNIL), false);
  const coluna = (a, b, c, d) => prisma([[a, 0.88], [b, 0.88], [d, 1.38], [c, 1.38]], -0.825, 0.825, FUNIL);
  poe(cor, junta(coluna(0.74, 0.86, 0.14, 0.25), coluna(-0.36, -0.24, -0.38, -0.28), coluna(-1.46, -1.16, -1.03, -0.82)), false);
  // caixas de roda, pneus e aros; murcho, o pneu assenta. Um fica no cepo
  const eixos = [1.28, -1.3], pneus = [], aros = [], bocas = [];
  eixos.forEach((a, i) => [-1, 1].forEach((l, j) => {
    const falta = q === i * 2 + j, zb = l * 0.86, faixa = (m, n) => (l > 0 ? [m, n] : [-n, -m]);
    bocas.push(...prisma(roda(a, 0.42, 0.38).map(([u, y]) => [u, Math.max(0.35, y)]), ...faixa(0.7, 0.838)));   // o arco, só na lataria
    if (falta) return void k.laje(x + a * capo - 0.16, x + a * capo + 0.16, 0, 0.36, z + zb * capo * 0.8 - 0.13, z + zb * capo * 0.8 + 0.13, 0x8a5a48);
    pneus.push(...prisma(roda(a, 0.3, 0.31).map(([u, y]) => [u, Math.max(0.03, y)]), ...faixa(0.68, 0.88)));
    aros.push(...prisma(roda(a, 0.31, 0.17, 8), ...faixa(0.8, 0.892)));
  }));
  poe(0x0d0e0f, bocas); poe(PNEU, pneus, false); poe(ARO, aros);
  // para-choques, grade, faróis e lanternas
  poe(CROMO, junta(prisma([[1.98, 0.4], [2.13, 0.4], [2.13, 0.54], [1.98, 0.54]], -0.8, 0.8), prisma([[-2.14, 0.42], [-1.98, 0.42], [-1.98, 0.56], [-2.14, 0.56]], -0.8, 0.8)), false);
  poe(0x1b1d1f, prisma([[1.9, 0.56], [2.055, 0.56], [2.025, 0.72], [1.9, 0.72]], -0.42, 0.42));
  for (const l of [-1, 1]) poe(q % 2 && l > 0 ? 0x1b1d1f : 0xb9b7a6, prisma([[1.9, 0.57], [2.062, 0.57], [2.032, 0.72], [1.9, 0.72]], l * 0.62 - 0.13, l * 0.62 + 0.13));
  poe(0x6a1c17, junta(...[-1, 1].map(l => prisma([[-2.075, 0.64], [-1.9, 0.64], [-1.9, 0.79], [-2.045, 0.79]], l * 0.6 - 0.18, l * 0.6 + 0.18))));
  // ferrugem no para-lama, no capô e na porta: chapa 1 cm acima da lataria
  poe(FERRUGEM, junta(prisma([[0.62, 0.38], [0.86, 0.36], [0.8, 0.66], [0.66, 0.72], [0.55, 0.55]], -0.838, 0.838),
    prisma([[-0.75, 0.38], [-0.4, 0.37], [-0.46, 0.5], [-0.7, 0.56]], -0.836, 0.836), prisma([[1.1, 0.79], [1.62, 0.74], [1.62, 0.808], [1.1, 0.862]], -0.5 + q * 0.12, 0.1 + q * 0.12)));
  if (q > 1) poe(cor, prisma([[0.96, 0.9], [1.0, 0.87], [1.55, 1.62], [1.51, 1.65]], -0.68, 0.68), false);   // capô aberto
  const corpo = (...a) => { const c = k.caixa(...a, cor); c.soCorpo = c.oculta = true; };
  corpo(x - 2.05, x + 2.05, 0.3, 0.86, z - 0.84, z + 0.84);
  corpo(x - 0.2 * capo - 1.0, x - 0.2 * capo + 1.0, 0.86, 1.4, z - 0.72, z + 0.72);
}
const pilhaDePneus = (k, x, z, n = 4) => { for (let i = 0; i < n; i++) k.caixa(x - 0.34, x + 0.34, i * 0.24, i * 0.24 + 0.22, z - 0.34, z + 0.34, PNEU); };
/* casa: quatro paredes com vãos, laje, platibanda ou duas águas, piso */
function salao(k, x0, x1, z0, z1, alto, cor, { frente = [], fundo = [], esq = [], dir = [], pisoCor = 0x8a8072, laje = 0x5a5752, platibanda = 0.5 }) {
  k.parede('x', x0, x1, z1, 0, alto, cor, frente); k.parede('x', x0, x1, z0, 0, alto, cor, fundo);
  k.parede('z', z0 + 0.11, z1 - 0.11, x0 + 0.11, 0, alto, cor, esq); k.parede('z', z0 + 0.11, z1 - 0.11, x1 - 0.11, 0, alto, cor, dir);
  k.caixa(x0 - 0.03, x1 + 0.03, -0.3, 0.08, z0 - 0.03, z1 + 0.03, pisoCor, false);   // rodapé: no plano da parede os dois piscavam
  k.laje(x0 - 0.15, x1 + 0.15, alto, alto + 0.22, z0 - 0.15, z1 + 0.15, laje);
  k.telhado(x0, x1, z0, z1, alto);
  k.piso(x0 - 0.15, x1 + 0.15, z0 - 0.15, z1 + 0.15, alto + 0.22);
  if (platibanda) {
    const t = alto + 0.22, u = t + platibanda;
    k.caixa(x0 - 0.15, x1 + 0.15, t, u, z1, z1 + 0.15, cor); k.caixa(x0 - 0.15, x1 + 0.15, t, u, z0 - 0.15, z0, cor);
    k.caixa(x0 - 0.15, x0, t, u, z0, z1, cor); k.caixa(x1, x1 + 0.15, t, u, z0, z1, cor);
  }
}
const porta = (c, l = 1.3, h = 2.15) => ({ a: c - l / 2, b: c + l / 2, y0: 0, y1: h });
const janela = (c, l, y0 = 0.95, y1 = 2.0) => ({ a: c - l / 2, b: c + l / 2, y0, y1 });

/* ---------------- o posto, peça por peça ---------------- */
const AMARELO = 0xd9a520, TINTA = 0xb7b4aa, BORRACHA = 0x141516;
/* os pilares da cobertura do posto (meia largura 0,22): o frentista (js/frentista.js) dá a volta neles */
const PILARES_DO_POSTO = [[-13.5, 2.2], [-13.5, 8.8], [-0.5, 2.2], [-0.5, 8.8]];
/* A BOMBA: o corpo é UMA caixa (é ela que js/posto.js conhece); o resto é chapa rente a ele, na mesma
   malha, para queimar junto. Cada carro para de um lado dela, em x: visor, teclas, bico e mangueira nos dois */
function bomba(k, x, z, cor, claro) {
  k.caixa(x - 0.3, x + 0.3, 0.16, 1.75, z - 0.42, z + 0.42, cor);
  k.caixa(x - 0.32, x + 0.32, 1.75, 1.9, z - 0.46, z + 0.46, claro);
  k.caixa(x - 0.33, x + 0.33, 0.16, 0.27, z - 0.45, z + 0.45, 0x3a3c3e, false);
  k.caixa(x - 0.307, x + 0.307, 0.98, 1.7, z - 0.427, z + 0.427, claro, false);
  for (const l of [-1, 1]) {
    const f = (a, b, y0, y1, z0, z1, c) => k.caixa(Math.min(x + l * a, x + l * b), Math.max(x + l * a, x + l * b), y0, y1, z + z0, z + z1, c, false);
    f(0.3, 0.322, 1.24, 1.66, -0.25, 0.25, VIDRO_ESCURO);
    k.letreiroDeLado('BOMBA', x + l * 0.325, 1.45, z, 0.46, 0.38, l);
    [0x3f8a4a, AMARELO, 0x2f5d8c].forEach((c, i) => f(0.3, 0.32, 1.06, 1.17, -0.2 + i * 0.15, -0.1 + i * 0.15, c));
    for (const d of [-1, 1]) {   // o bico no coldre e a mangueira, que sai do alto e faz a barriga
      const g = (a, b, y0, y1, u, v, c) => f(a, b, y0, y1, Math.min(d * u, d * v), Math.max(d * u, d * v), c);
      g(0.3, 0.345, 0.66, 0.96, 0.27, 0.4, 0x2a2d30);
      g(0.345, 0.4, 0.78, 1.0, 0.305, 0.365, d > 0 ? 0x3f8a4a : 0x2f5d8c); g(0.35, 0.385, 0.6, 0.8, 0.32, 0.35, CROMO);
      g(0.3, 0.4, 1.62, 1.66, 0.385, 0.42, BORRACHA); g(0.375, 0.41, 0.42, 1.62, 0.385, 0.42, BORRACHA);
      g(0.375, 0.41, 0.385, 0.42, 0.2, 0.42, BORRACHA); g(0.375, 0.41, 0.42, 0.56, 0.2, 0.235, BORRACHA); g(0.375, 0.41, 0.56, 0.595, 0.2, 0.35, BORRACHA);
    }
  }
}
/* o que se pinta e o que pinga no chão: setas, vagas, tampas dos tanques, óleo */
function chaoDoPosto(k) {
  const Y = 0.075, risco = (x0, x1, z0, z1, c = TINTA) => k.caixa(x0, x1, 0.05, Y, z0, z1, c, false);
  for (let x = 8.4; x <= 19.7; x += 2.8) risco(x - 0.06, x + 0.06, -1.6, 3.2);                       // vagas da loja
  for (const x of [-14.6, -7, 0.6]) {                                                                 // seta de cada faixa das bombas
    risco(x - 0.09, x + 0.09, 11.8, 13.4);
    k.malha(TINTA, [[x - 0.38, Y, 11.9], [x + 0.38, Y, 11.9], [x, Y, 11.05]], true);
  }
  for (const [i, c] of [0x3f8a4a, AMARELO, 0x2f5d8c].entries()) {                                     // as bocas dos tanques
    k.malha(0x55585a, disco(4.8 + i * 1.5, Y, 14.2, 0.46), true); k.malha(c, disco(4.8 + i * 1.5, Y + 0.008, 14.2, 0.3), true);
  }
  for (const [x, z, r] of [[-13, 5.4, 0.8], [-8.2, 4.4, 0.55], [-5.8, 7.4, 0.7], [-1, 4.6, 0.9], [11.3, 0.6, 0.6], [16.6, 1.5, 0.75], [-1.6, 13, 0.6]])
    k.malha(0x15161a, disco(x, Y - 0.005, z, r, 14, 0.16), true);
}
/* calibrador de pneu e torneira */
function arEAgua(k, x, z) {
  k.caixa(x - 0.5, x + 0.5, 0, 0.14, z - 0.4, z + 0.4, 0x9a988f, false);
  k.caixa(x - 0.22, x + 0.22, 0.14, 1.5, z - 0.16, z + 0.16, 0x2f5d8c);
  k.caixa(x - 0.17, x + 0.17, 1.06, 1.4, z + 0.16, z + 0.175, 0xe4e2da, false); k.caixa(x - 0.02, x + 0.1, 1.2, 1.23, z + 0.175, z + 0.185, 0xb3261e, false);
  for (const [r, y] of [[0.17, 0.5], [0.13, 0.56], [0.09, 0.62]]) k.caixa(x - r, x + r, y, y + 0.04 + (0.17 - r) * 2, z + 0.16, z + 0.2 + (0.17 - r) * 0.6, BORRACHA, false);
  k.caixa(x + 0.22, x + 0.3, 0.86, 0.9, z - 0.03, z + 0.03, CROMO, false);
  k.caixa(x - 0.42, x + 0.42, 1.5, 1.86, z - 0.05, z + 0.05, 0x9a2f22);
  k.letreiro('AR E AGUA', x, 1.68, z + 0.06, 0.78, 0.3); k.letreiro('AR E AGUA', x, 1.68, z - 0.06, 0.78, 0.3, true);
}
/* LAVA-RÁPIDO: túnel ao longo de z que os três carros atravessam (o caminhão tem 3,1 m) */
export const LAVA = Object.freeze({ MEIA: 2.5, FUNDO: 4.4, ALTO: 3.7 });
function lavaRapido(k, x, z) {
  const { MEIA: m, FUNDO: f, ALTO: a } = LAVA, AZUL = 0x2f6d94, CLARO = 0xd8d4c8;
  for (const l of [-1, 1]) {
    k.parede('z', z - f, z + f, x + l * m, 0, a, CLARO, [{ a: z - 2.6, b: z - 0.5, y0: 1.2, y1: 2.5 }, { a: z + 0.5, b: z + 2.6, y0: 1.2, y1: 2.5 }]);
    k.caixa(x + l * m - 0.125, x + l * m + 0.125, 0, 0.5, z - f - 0.012, z + f + 0.012, AZUL, false);
    // escovas em pé, rentes à parede: o desenho é a escova, e ela segura a bala
    for (const [d, c] of [[-3.3, 0xb3392e], [3.3, 0x2f6d94]]) {
      const cx = x + l * (m - 0.42);
      k.malha(c, prisma2(cx, z + d, 0.3, 0.3, 2.9, 10));
      k.malha(0x55585a, prisma2(cx, z + d, 0.06, 0.02, a, 6), true);
    }
    k.caixa(x + l * (m - 0.32) - 0.05, x + l * (m - 0.32) + 0.05, 0.02, 0.12, z - f + 0.4, z + f - 0.4, AMARELO, false);   // a guia do pneu
  }
  k.laje(x - m - 0.2, x + m + 0.2, a, a + 0.28, z - f - 0.15, z + f + 0.15, CLARO); k.piso(x - m - 0.2, x + m + 0.2, z - f - 0.15, z + f + 0.15, a + 0.28); k.telhado(x - m, x + m, z - f, z + f, a);
  k.caixa(x - m - 0.22, x + m + 0.22, a - 0.35, a + 0.4, z + f + 0.16, z + f + 0.24, AZUL);
  k.letreiro('LAVA-RAPIDO', x, a + 0.03, z + f + 0.25, 4.6, 0.58);
  k.caixa(x - m + 0.11, x + m - 0.11, a - 0.12, a - 0.04, z - 0.06, z + 0.06, 0x6c6f72, false);   // o cano dos esguichos
  k.luz(x - 1.6, x + 1.6, a - 0.06, a, z - 2, z - 1.7, 0xe8f4ff); k.luz(x - 1.6, x + 1.6, a - 0.06, a, z + 1.7, z + 2, 0xe8f4ff);
}
/* coluna de `n` lados em pé, de y0 a y1 */
function prisma2(x, z, r, y0, y1, n) {
  const t = [], v = (i, y) => { const a = (i % n) / n * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; };
  for (let i = 0; i < n; i++) t.push(v(i, y0), v(i, y1), v(i + 1, y1), v(i, y0), v(i + 1, y1), v(i + 1, y0), [x, y1, z], v(i + 1, y1), v(i, y1), [x, y0, z], v(i, y0), v(i + 1, y0));
  return t;
}

/* POSTE DE PÁTIO: madeira, braço para o lado `para` e a lâmpada debaixo dele. Até 6 lâmpadas por parada: é quantas quem se mexe ouve (js/luzassada.js) */
function posteDeLuz(k, x, z, para) {
  k.caixa(x - 0.09, x + 0.09, -0.3, 4.6, z - 0.09, z + 0.09, MADEIRA_ESCURA);
  const l = d => x + para * d;
  k.laje(Math.min(l(0.09), l(1.7)), Math.max(l(0.09), l(1.7)), 4.32, 4.42, z - 0.05, z + 0.05, MADEIRA_ESCURA);
  k.luz(Math.min(l(0.7), l(1.6)), Math.max(l(0.7), l(1.6)), 4.24, 4.32, z - 0.16, z + 0.16, 0xffe2b0);
}

/* ---------------- as paradas ---------------- */
const retangulo = (a, b) => ({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) });
const MONTAR = {
  /* POSTO: cobertura com duas ilhas de bomba, loja em que se entra (o baú fica
     atrás do balcão), totem de preço que se vê da reta inteira */
  posto(k) {
    k.patio(-27, 27, -14, 16.9);
    const V = 0x9a2f22, B = 0xd8d4c8;
    k.laje(-17, 3, 4.7, 5.35, 0, 11, B); k.telhado(-17, 3, 0, 11, 4.7); k.piso(-17, 3, 0, 11, 5.35);
    k.caixa(-17.06, 3.06, 4.86, 5.12, -0.06, 11.06, V, false);
    for (const [x, z] of PILARES_DO_POSTO) k.caixa(x - 0.22, x + 0.22, 0, 4.7, z - 0.22, z + 0.22, B);
    for (const x of [-10.5, -3.5]) {
      k.caixa(x - 0.7, x + 0.7, 0, 0.16, 2.4, 8.6, 0x9a988f, false);
      for (const l of [-1, 1]) for (let i = 0; i < 5; i++) k.caixa(x + l * 0.705 - 0.02, x + l * 0.705 + 0.02, 0.02, 0.145, 2.5 + i * 1.24, 3.12 + i * 1.24, AMARELO, false);   // meio-fio pintado
      for (const z of [3.9, 7.1]) bomba(k, x, z, V, B);
      // nas pontas da ilha, o balizador que o carro acerta antes da bomba; no meio, o lixo e o rodo
      for (const z of [2.62, 8.38]) { k.caixa(x - 0.11, x + 0.11, 0.16, 1.05, z - 0.11, z + 0.11, AMARELO); for (const y of [0.42, 0.78]) k.caixa(x - 0.115, x + 0.115, y, y + 0.14, z - 0.115, z + 0.115, 0x17181a, false); }
      k.caixa(x - 0.24, x + 0.24, 0.16, 0.98, 5.26, 5.74, 0x2f5d74); k.caixa(x - 0.26, x + 0.26, 0.98, 1.05, 5.24, 5.76, 0x23272b, false); k.caixa(x - 0.245, x + 0.245, 0.7, 0.86, 5.36, 5.64, 0xe4e2da, false);
      k.luz(x - 0.5, x + 0.5, 4.64, 4.7, 3, 8, 0xfff2d8);
    }
    chaoDoPosto(k);
    k.vaga('esportivo', 9.8, 0.9, Math.PI / 2);
    arEAgua(k, 4.8, -4.9);   // ao lado dos pneus: diante da loja, com o carro na vaga, fechava um bolso
    lavaRapido(k, -22.4, -5.4);
    // loja
    salao(k, 8, 20, -12, -4, 3.3, B, { frente: [janela(10.6, 3.4, 0.7, 2.4), porta(14, 1.6, 2.3), janela(17.4, 3.4, 0.7, 2.4)], fundo: [porta(18.6, 1.2)], esq: [janela(-8, 2, 1.1, 2.1)], platibanda: 0.8 });
    k.caixa(7.8, 20.2, 3.5, 4.0, -3.98, -3.8, V, false);
    k.caixa(9, 12.6, 0, 1.05, -10.2, -9.6, 0x6b4a34);                   // balcão
    k.laje(9, 12.6, 1.05, 1.12, -10.3, -9.5, 0x35322e);
    for (const z of [-7.6]) { k.caixa(11, 16.6, 0, 1.45, z - 0.3, z + 0.3, 0x8c8f94); for (const y of [0.35, 0.8, 1.25]) k.caixa(11.08, 16.54, y, y + 0.19, z - 0.36, z + 0.36, [0xa3662c, 0x3f6d8c, 0x7b8f3a][Math.round(y * 2) % 3], false); }
    k.caixa(13.42, 17.38, 0, 2.1, -11.8, -11.3, 0x59626b);  // geladeiras: o corpo; as portas e as latas são de js/mobilia-estrada.js
    k.luz(10.5, 17.5, 3.22, 3.3, -8.6, -8.2, 0xe8f4ff);
    k.luz(10.5, 17.5, 3.36, 3.43, -3.88, -3.5, 0xe8f4ff);       // debaixo da faixa da fachada: a porta e a vaga do esportivo
    lojaDoPosto(k.mobilia());
    k.letreiro('CONVENIÊNCIA', 14, 3.75, -3.78, 5.2, 0.62);
    k.letreiro('POSTO SERRA AZUL', -7, 5.0, 11.09, 9, 0.5);
    // totem
    k.caixa(21.6, 22, 0, 6.4, 13.6, 14, 0x8b8a84); k.caixa(23.8, 24.2, 0, 6.4, 13.6, 14, 0x8b8a84);
    k.caixa(21.4, 24.4, 2.6, 6.6, 13.55, 14.05, V);
    k.letreiro('PRECOS', 22.9, 4.6, 14.07, 2.7, 3.7); k.letreiro('PRECOS', 22.9, 4.6, 13.53, 2.7, 3.7, true);
    sucata(k, -13.2, -11.4, 0x5c6f6a); pilhaDePneus(k, 6.6, -4.2, 5); pilhaDePneus(k, 6.6, -5.1, 3);
    k.caixa(-26.6, -26.3, 0, 2.1, -13.6, 4, 0xa39c8b); k.caixa(-15.2, 26.6, 0, 2.1, -13.9, -13.6, 0xa39c8b);   // aberto atrás do lava-rápido: o carro atravessa o túnel e sai pelos fundos (a 3,8 m do muro, não virava)
    // as quatro bombas (js/posto.js: consertar segurando USAR, explodir) e as prateleiras da loja
    return { bau: k.mundo(11, -11), balcao: retangulo(k.mundo(9, -10.3), k.mundo(12.6, -9.5)), loja: k.mundo(14, -7), lava: k.mundo(-22.4, -5.4), bombas: [[-10.5, 3.9], [-10.5, 7.1], [-3.5, 3.9], [-3.5, 7.1]].map(([x, z]) => k.mundo(x, z)),
      prateleiras: [k.mundo(12.2, -7.0), k.mundo(15.4, -7.0), k.mundo(15.4, -8.2)], pilares: PILARES_DO_POSTO.map(([x, z]) => k.mundo(x, z)) };
  },
  /* LANCHONETE (o balcão serve: js/lanchonete.js): salão comprido de janela corrida, balcão, mesas fixas */
  lanchonete(k) {
    k.patio(-20, 20, -14, 16.9);
    const A = 0x2f7f86, B = 0xd9d2c0;
    salao(k, -8, 8, -11, -3, 3.1, B, { frente: [janela(-5, 4.4, 0.85, 2.3), porta(0, 1.7, 2.3), janela(5, 4.4, 0.85, 2.3)], fundo: [porta(-6.4, 1.2)], esq: [janela(-7, 3, 0.95, 2.2)], dir: [janela(-7, 3, 0.95, 2.2)], pisoCor: 0x9a4a3c, platibanda: 0.9 });
    k.caixa(-8, -0.85, 0, 0.8, -2.89, -2.86, A, false); k.caixa(0.85, 8, 0, 0.8, -2.89, -2.86, A, false); k.caixa(-8.2, 8.2, 3.2, 3.5, -2.84, -2.8, A, false);
    k.caixa(-4.6, 6.6, 0, 1.08, -8.6, -8, A); k.laje(-4.7, 6.7, 1.08, 1.16, -8.7, -7.9, 0xb9b6ae);
    for (let x = -4; x <= 6; x += 1.25) { k.laje(x - 0.05, x + 0.05, 0, 0.62, -7.45, -7.35, 0x8b8a84); k.laje(x - 0.2, x + 0.2, 0.62, 0.72, -7.6, -7.2, 0x9a2f22); }
    for (const x of [-6, -3.4, 3.4, 6]) { k.caixa(x - 0.55, x + 0.55, 0.68, 0.76, -5.4, -4, 0xb9b6ae); k.laje(x - 0.08, x + 0.08, 0, 0.68, -4.8, -4.6, 0x6c6b66); }
    lanchonete(k.mobilia());
    k.luz(-6, 6, 3.02, 3.1, -7, -6.6, 0xffe2b0);
    k.letreiro('LANCHONETE', 0, 3.85, -2.78, 7.4, 0.9);
    // mesas de fora, com cobertura para quem chega atirando
    for (const x of [-12, 12]) { k.caixa(x - 1, x + 1, 0.7, 0.8, -1.2, 0.2, MADEIRA); k.caixa(x - 0.5, x + 0.5, 0, 0.7, -0.7, -0.3, MADEIRA_ESCURA); for (const z of [-1.8, 0.5]) k.caixa(x - 1, x + 1, 0, 0.45, z, z + 0.35, MADEIRA); 
      // o vão entre o banco e o tampo, só para o corpo: a roda subia no banco e o caminhão encalhava no tampo
      const c = k.caixa(x - 0.98, x + 0.98, 0, 0.78, -1.62, 0.67, MADEIRA); c.soCorpo = c.oculta = true; }
    for (let x = -9; x <= 9; x += 3) k.caixa(x - 0.06, x + 0.06, 0.05, 0.07, 3, 8, 0xb7b4aa, false);
    k.vaga('buggy', -4.5, 5.6, Math.PI / 2); posteDeLuz(k, -10.2, 4, 1);
    k.luz(-6, 6, 3.1, 3.18, -2.86, -2.5, 0xffe2b0);            // a da porta, debaixo da faixa
    sucata(k, 15, 5, 0x8a7440); sucata(k, -14.5, 10.5, 0x7d3a32, -1);
    k.caixa(9.5, 11.7, 0, 1.3, -10.6, -9.2, 0x3f5b41);            // caçamba de lixo
    k.caixa(17.6, 18, 0, 7, 13.4, 13.8, 0x8b8a84); k.caixa(15.6, 20, 5.2, 7.2, 13.35, 13.85, A);
    k.letreiro('CAFE', 17.8, 6.2, 13.87, 4, 1.7); k.letreiro('CAFE', 17.8, 6.2, 13.33, 4, 1.7, true);
    return { bau: k.mundo(5.6, -9.4), balcao: retangulo(k.mundo(-4.7, -8.7), k.mundo(6.7, -7.9)) };
  },
  /* OFICINA: galpão com dois portões abertos, bancada, elevador com carro */
  oficina(k) {
    k.patio(-22, 22, -17, 16.9);
    const C = 0x7f8a8c;
    salao(k, -9, 7, -13, -3, 4.4, C, { frente: [{ a: -8, b: -3.6, y0: 0, y1: 3.4 }, { a: -2.4, b: 2, y0: 0, y1: 3.4 }, porta(4.8, 1.3)], fundo: [janela(-5.5, 2, 1.4, 2.4), porta(4.8, 1.2)], esq: [janela(-8, 3, 1.4, 2.6)], pisoCor: 0x56534e, laje: 0x6b7072, platibanda: 0.6 });
    k.caixa(-9, 7, 3.5, 3.75, -2.89, -2.86, 0xc07a22, false);
    k.parede('z', -12.8, -3.2, 2.9, 0, 3.2, 0x9aa09f, [porta(-5, 1.3)]);        // escritório
    k.caixa(-8.6, -3.2, 0, 0.95, -12.8, -12.1, MADEIRA); k.laje(-8.7, -3.1, 0.95, 1.03, -12.85, -12, 0x3a3a3a);
    // elevador: dois postes e o carro no alto (cobertura de quem está de pé)
    for (const x of [-7.5, -4.1]) k.caixa(x - 0.14, x + 0.14, 0, 2.6, -8.2, -7.8, 0xc07a22);
    k.caixa(-6.65, -4.95, 1.55, 2.05, -10, -5.9, 0x37556e); k.caixa(-6.5, -5.1, 2.05, 2.55, -9, -6.9, 0x37556e);
    pilhaDePneus(k, 1.9, -11.6, 6); pilhaDePneus(k, 1.1, -11.9, 4); pilhaDePneus(k, -10.4, -4, 5);
    k.caixa(4, 6.4, 0, 0.78, -9.6, -8.7, MADEIRA);
    k.luz(-6, -1, 4.32, 4.4, -8.2, -7.9, 0xfff0cc); k.luz(4, 6.2, 4.32, 4.4, -8.2, -7.9, 0xfff0cc);
    // os refletores dos portões, presos na testeira: é onde o carro espera
    for (const x of [-5.8, -0.2]) k.luz(x - 0.9, x + 0.9, 3.8, 3.9, -2.86, -2.4, 0xfff0cc);
    oficina(k.mobilia());
    k.letreiro('OFICINA · BORRACHARIA', -1, 4.72, -2.78, 9.5, 0.75); k.letreiro('PINTURA E CONSERTO', -0.2, 3.6, -2.76, 3, 0.3);
    // atrás do galpão passa gente, não carro: no corredor de 3,5 m ele entrava e não virava
    // (a sucata de um lado, os engradados e o contêiner do outro)
    k.caixa(5.4, 7, 0, 1.2, -16.5, -14.8, MADEIRA); k.caixa(5.5, 6.9, 1.2, 1.9, -16.4, -15.1, MADEIRA_ESCURA);
    // pátio: contêineres em L e sucata
    k.caixa(8.6, 14.7, 0, 2.6, -16.4, -14, FERRUGEM); k.piso(8.6, 14.7, -16.4, -14, 2.6);
    k.caixa(19.2, 21.6, 0, 2.6, -14.4, -8.3, 0x3d5a73); k.piso(19.2, 21.6, -14.4, -8.3, 2.6);
    k.vaga('esportivo', -5.8, 3.4, -Math.PI / 2);   // diante do elevador: a garagem da direita fica livre para entrar (js/oficina.js)
    sucata(k, 17, -15.2, 0x6d6a5a); sucata(k, 17, -13.3, 0x733c2c, -1);
    sucata(k, -11.2, -15.4, 0x4f5f4a); sucata(k, -18.7, 7.5, 0x8b8578, -1);   // tudo encostado: a 4 e a 6,8 m do muro ou do galpão, o carro entrava de ponta e não virava
    k.caixa(-21.7, -21.4, 0, 1.9, -16.6, 8, 0x8c8371); k.caixa(-21.7, 21.7, 0, 1.9, -16.9, -16.6, 0x8c8371);
    return { bau: k.mundo(5.6, -11.6), box: k.mundo(-0.2, -7.6) };
  },
  /* CASAS: três, cada uma com sala e quarto; telhado de duas águas */
  casas(k) {
    const cores = [0xc7b186, 0x9fb3b0, 0xb98a78], telha = [0x7c3f2b, 0x6a4636, 0x5d3b30];
    let bau; const camas = [];
    [-20, 0, 20].forEach((x, i) => {
      const f = i % 2 ? -1 : 1, z0 = i === 1 ? -11 : -9, z1 = z0 + 8, X = v => x + v * f, ord = a => a.map(v => ({ ...v, a: Math.min(X(v.a), X(v.b)), b: Math.max(X(v.a), X(v.b)) })).sort((p, q) => p.a - q.a);
      salao(k, x - 5, x + 5, z0, z1, 2.8, cores[i], { frente: ord([janela(-2.8, 1.8), porta(0.4), janela(3.2, 1.5)]), fundo: ord([janela(-2.6, 1.6), porta(2.6, 1.1)]), esq: [janela(z0 + 5, 1.6)], dir: [janela(z0 + 3, 1.6)], pisoCor: 0x7c6a52, platibanda: 0 });
      k.duasAguas(x - 5.7, x + 5.7, z0 - 0.7, z1 + 0.7, 3.0, 2.1, telha[i]);
      k.parede('z', z0 + 0.2, z1 - 0.2, X(1.7), 0, 2.8, 0xb8b0a0, [porta(z0 + 5.4, 1.1)], 0.16);
      // varanda
      k.caixa(x - 5, x + 5, 0, 0.12, z1 + 0.1, z1 + 2.2, 0x8d8779, false);
      /* quatro esteios: com três (vão de 4,5 m), o buggy e o esportivo entravam na varanda de lado e, entre a parede e os
         esteios, não viravam mais (test/carro-nao-prende). A 2,9 m, carro nenhum entra; gente, sim */
      for (const a of [-4.7, -1.57, 1.57, 4.7]) k.caixa(x + a - 0.09, x + a + 0.09, 0, 2.6, z1 + 1.9, z1 + 2.08, MADEIRA_ESCURA);
      k.laje(x - 5.1, x + 5.1, 2.6, 2.74, z1 + 0.1, z1 + 2.3, telha[i]); k.telhado(x - 5, x + 5, z1, z1 + 2.2, 2.6);
      // dentro: cozinha, mesa com quatro cadeiras, sala com sofá e TV, quarto
      casa(k.mobilia(), x, i);
      /* quintal sem cerca entre as casas: ela sobrava a 4,2 m de uma parede e a 5,6 da outra, e o carro que entrava
         atravessado não girava mais; no meio do vão (4,9 de cada lado) ainda prendia 17 de 60 (test/quintal-carro) */
      k.caixa(X(-3.9) - 0.9, X(-3.9) + 0.9, 0, 1, z0 - 1.4, z0 - 0.4, 0x6b5a38);   // atrás da casa, não no vão: a 7 m da outra casa, o caminhão entrava e não virava
      k.laje(x + 6.6, x + 6.72, 0, 1.1, 11.4, 11.52, MADEIRA_ESCURA); k.laje(x + 6.45, x + 6.87, 1.1, 1.4, 11.3, 11.62, 0x9a2f22);
      k.luz(X(-1.6) - 0.3, X(-1.6) + 0.3, 2.74, 2.8, z0 + 3.4, z0 + 4, 0xffd9a0);
      k.luz(X(0.4) - 0.25, X(0.4) + 0.25, 2.54, 2.6, z1 + 0.9, z1 + 1.3, 0xffd9a0);   // a da varanda
      if (i === 1) bau = k.mundo(X(3.9), z0 + 1.4);   // no quarto, na frente do guarda-roupa
      camas.push({ ...retangulo(k.mundo(X(4.76), z0 + 4.85), k.mundo(X(2.76), z0 + 6.25)), y: k.p.y + 0.08 });   // a de js/mobilia-estrada.js: nela se dorme (js/cama.js)
    });
    sucata(k, -11, 5.6, 0x586f7c);
    return { bau, camas };
  },
  /* CELEIRO: portões abertos nos dois topos, feno em degraus até o mezanino */
  celeiro(k) {
    const V = 0x7d2c22, H = 0xb79a4a, W = 0xd6d0c2;
    k.parede('x', -7, 7, 1, 0, 5.4, V, [{ a: -2.4, b: 2.4, y0: 0, y1: 3.9 }], 0.24); k.parede('x', -7, 7, -13, 0, 5.4, V, [{ a: -2, b: 2, y0: 0, y1: 3.2 }], 0.24);
    k.parede('z', -12.88, 0.88, -6.88, 0, 5.4, V, [janela(-6, 1.6, 1.2, 2.2)], 0.24); k.parede('z', -12.88, 0.88, 6.88, 0, 5.4, V, [janela(-9, 1.6, 3.6, 4.6)], 0.24);
    k.duasAguas(-7.6, 7.6, -13.8, 1.8, 5.4, 3.4, 0x4c4a47); k.telhado(-7, 7, -13, 1, 5.4);
    for (const [a, b] of [[-2.7, -2.4], [2.4, 2.7]]) k.caixa(a, b, 0, 4.2, 1.12, 1.16, W, false);
    k.caixa(-2.7, 2.7, 3.9, 4.2, 1.12, 1.16, W, false);
    // mezanino e a escada de fardos
    k.laje(-6.7, 6.7, 2.75, 2.95, -12.8, -8.2, MADEIRA); k.piso(-6.7, 6.7, -12.8, -8.2, 2.95);
    // à esquerda, um rente à parede e outro ao portão: no meio do vão, o carro batia nele em diagonal e não virava
    for (const x of [-6.6, -2.55, 3.2]) k.caixa(x - 0.14, x + 0.14, 0, 2.75, -8.5, -8.2, MADEIRA_ESCURA);
    for (let i = 0; i < 5; i++) {
      const z1 = -2.7 - i, z0 = i === 4 ? -8.2 : z1 - 1, t = 0.59 * (i + 1);
      k.laje(4.7, 6.7, 0, t, z0, z1, H); k.piso(4.7, 6.7, z0, z1, t);
      if (i) k.caixa(4.6, 4.7, 0, t - 0.59, z0, z1, H);        // o lado da pilha segura o corpo
    }
    k.caixa(4.7, 6.7, 0, 2.7, -8.3, -8.2, H);
    k.caixa(-6.6, -4.6, 0, 1.2, -4, -1.6, H); k.caixa(-6.4, -5, 1.2, 2, -3.4, -2, H); k.caixa(-5.6, -3.4, 2.95, 3.9, -12.4, -11.2, H);
    k.caixa(2.4, 6.7, 0, 1.2, -12.76, -8.6, H);   // feno debaixo do mezanino, atrás da escada: entre o esteio, a pilha e a parede, o carro ficava num vão de 4,4 m
    k.luz(-1, 1, 5.2, 5.28, -6.4, -6, 0xffdca0); k.luz(-1, 1, 5.2, 5.28, -2.6, -2.2, 0xffdca0);
    k.luz(-0.8, 0.8, 4.3, 4.4, 1.12, 1.6, 0xffdca0);           // e o do portão, por fora
    // lá fora: fardos soltos, carroça, cocho e a caixa d'água
    /* nenhum vão em que o carro entre de ponta e não vire mais (test/carro-nao-prende): a vaga do caminhão fica a 8 m da
       parede (a 4,2 m, não se virava; tapada com fardos, sobrava um bolso em diagonal entre eles, o poste e o caminhão), o
       fardo de lado encosta no celeiro e o da frente, no outro */
    for (const [x, z] of [[11, 3], [11.2, 4.4], [7.95, -3], [-12, 5]]) k.caixa(x - 0.8, x + 0.8, 0, 1.15, z - 0.6, z + 0.6, H);
    k.caixa(-13.6, -10.4, 0.55, 0.75, -4, -2.2, MADEIRA); k.caixa(-13.6, -10.4, 0.75, 1.25, -4, -3.9, MADEIRA); k.caixa(-13.6, -10.4, 0.75, 1.25, -2.3, -2.2, MADEIRA);
    k.laje(-13.4, -12.6, 0, 0.9, -4.12, -4.02, PNEU); k.laje(-13.4, -12.6, 0, 0.9, -2.18, -2.08, PNEU);
    // a caixa d'água, a 8 m da parede, e o bebedouro entre os pés: o carro entrava ali em diagonal e não virava
    for (const x of [15.2, 18.8]) for (const z of [-11.8, -8.2]) k.caixa(x - 0.14, x + 0.14, 0, 5.2, z - 0.14, z + 0.14, MADEIRA_ESCURA);
    k.caixa(16.1, 17.9, 0, 0.62, -10.9, -9.1, 0x8b8a84); k.caixa(16.2, 17.8, 0.62, 0.625, -10.8, -9.2, 0x3d6f86, false);
    k.laje(15, 19, 5.2, 5.4, -12, -8, MADEIRA); k.caixa(15.3, 18.7, 5.4, 7.9, -11.7, -8.3, 0x7f878b); k.piso(15.3, 18.7, -11.7, -8.3, 7.9);
    k.vaga('caminhao', 6, 11.9, -Math.PI / 2); posteDeLuz(k, 10.2, 9.4, -1);
    sucata(k, -13.5, 11.5, 0x4c5e3a);
    return { bau: k.mundo(-5.6, -10) };
  },
  /* MIRANTE: tablado sobre a descida, cobertura, banco e placa */
  mirante(k) {
    k.patio(-15, 15, -9, 12.8);
    // tablado a um degrau do chão: o olho passa por cima do capim da encosta
    const D = 0.6;
    k.laje(-7, 7, -0.6, D, -12.4, -8, MADEIRA); k.piso(-7, 7, -12.4, -8, D);
    for (const [a, b] of [[-7, -0.4], [0.4, 7]]) k.caixa(a, b, D, D + 0.85, -12.4, -12.24, 0x8b8a84);
    k.caixa(-0.4, 0.4, D, D + 0.45, -12.4, -12.24, 0x8b8a84);
    for (const a of [-7, 6.84]) k.caixa(a, a + 0.16, D, D + 0.85, -12.24, -8, 0x8b8a84);
    // na frente, três passagens de gente: pelo tablado, que é laje, o carro entrava e ficava preso entre a luneta e os esteios
    for (const [a, b] of [[-7, -4.3], [-3, -0.7], [0.7, 3], [4.3, 7]]) k.caixa(a, b, 0, D + 0.85, -8.02, -7.86, 0x8b8a84);
    for (const x of [-4.4, 4.4]) for (const z of [-11.4, -7.6]) k.caixa(x - 0.1, x + 0.1, 0.1, 3.6, z - 0.1, z + 0.1, MADEIRA_ESCURA);
    k.duasAguas(-5.2, 5.2, -12.2, -6.8, 3.6, 1.2, 0x5d3b30); k.telhado(-4.6, 4.6, -12, -7, 3.6);
    for (const x of [-2.6, 2.6]) { k.caixa(x - 0.8, x + 0.8, D, D + 0.44, -9.4, -9, MADEIRA); k.caixa(x - 0.8, x + 0.8, D + 0.44, D + 0.9, -9.08, -9, MADEIRA); }
    k.caixa(-0.09, 0.09, D, D + 1, -11.6, -11.42, 0x5a6470); k.caixa(-0.22, 0.22, D + 1, D + 1.3, -11.75, -11.27, 0x5a6470);   // luneta
    k.laje(-0.13, 0.13, D + 1.03, D + 1.26, -12.1, -11.75, 0x39424c); k.laje(-0.09, 0.09, D + 1.06, D + 1.22, -12.12, -12.1, 0x9fd0e0); k.laje(-0.08, 0.08, D + 1.08, D + 1.22, -11.27, -11.12, 0x23292f);   // o cano, a lente e a ocular
    k.letreiro('MIRANTE', -10.5, 1.95, 6.09, 3.4, 0.9); k.caixa(-12.3, -8.7, 1.4, 2.5, 5.9, 6.06, 0x4a5b3f);
    for (const x of [-12, -9]) k.caixa(x - 0.09, x + 0.09, 0, 1.4, 5.92, 6.04, MADEIRA_ESCURA);
    k.caixa(9.6, 11.4, 0, 0.75, -3, -1.6, 0x7b776d); k.caixa(12, 13, 0, 1.1, 0.4, 1.6, 0x7b776d); k.caixa(-13.4, -11.8, 0, 0.9, -5, -3.6, 0x7b776d);
    sucata(k, 8, 8.6, 0x566a80);
    // de noite: a cobertura, a placa e o baú (era a única parada sem lâmpada nenhuma)
    k.luz(-1, 1, 3.52, 3.6, -9.7, -9.3, 0xffdca0); k.luz(-11.6, -9.4, 2.5, 2.57, 6, 6.32, 0xffdca0); posteDeLuz(k, 12.4, -7.6, -1);
    return { bau: k.mundo(8.6, -7), luneta: { ...k.mundo(0, -11.5), piso: k.p.y + D, y: k.p.y + D + 1.15 } };
  },
  /* PONTO DE ÔNIBUS: abrigo de alvenaria à beira da pista */
  onibus(k) {
    k.caixa(-2.6, 2.6, -0.5, 0.06, -1.5, 1.2, 0x8b8a84, false);
    k.caixa(-2.2, 2.2, -0.4, 2.35, -1.3, -1.12, CAL); k.caixa(-2.2, -2.02, -0.4, 2.35, -1.12, 0.3, CAL); k.caixa(2.02, 2.2, -0.4, 2.35, -1.12, 0.3, CAL);
    k.laje(-2.5, 2.5, 2.35, 2.52, -1.5, 1, 0x3f6d8c); k.piso(-2.5, 2.5, -1.5, 1, 2.52); k.telhado(-2.4, 2.4, -1.4, 0.9, 2.35);
    k.caixa(-1.8, 1.8, 0.42, 0.52, -1.12, -0.62, MADEIRA); for (const x of [-1.5, 1.5]) k.laje(x - 0.1, x + 0.1, 0, 0.42, -1.1, -0.7, 0x8b8a84);
    k.letreiro('ONIBUS', 0, 2.2, 1.02, 1.6, 0.36);
    return {};
  },
  sucata(k) { sucata(k, 0, 0, k.p.cor, k.p.capo); return {}; },
};

/* uma montagem por pista: paredes, obstáculos e desenho leem a mesma lista */
export const paradasDe = (E, heightAt) => E.montadas || (E.montadas = montarParadas(E, heightAt));
export const moveisDe = (E, heightAt) => E.moveis || (E.moveis = moveisDaPista(E, heightAt));

/* o móvel desenhado que não é chapa rente a um sólido (lata na gôndola, armário
   na parede, travesseiro) segura a bala ele mesmo: a regra de
   test/estrada-paradas.test.js — cada canto a até 12 cm de um sólido, ou piso */
/* `piso` é a cota do canteiro, não o relevo: o heightAt do cliente e o do Node
   diferem no centímetro, e uma peça rente ao limiar mudava de lado (paridade) */
function firmarSoltas(recheio, pecas, piso) {
  // folga de 1 mm PARA DENTRO: peça desenhada a 12 cm exatos de um sólido decidia
  // pelo último bit da cota do lugar, e o cliente e o Node firmavam peças diferentes
  const solidas = pecas.filter(q => q.solida), E = 1e-3, M = 0.12 - E;
  let perto = [];
  const longe = (x, y, z) => { for (const q of perto) if (Math.hypot(Math.max(0, Math.abs(x - q.x) - q.w / 2), Math.max(0, Math.abs(y - q.y) - q.h / 2), Math.max(0, Math.abs(z - q.z) - q.d / 2)) <= M) return false; return true; };
  for (const p of recheio) {
    if (p.solida || p.y + p.h / 2 < piso + 0.22 - E) continue;
    perto = solidas.filter(q => Math.abs(p.x - q.x) <= (p.w + q.w) / 2 + M && Math.abs(p.y - q.y) <= (p.h + q.h) / 2 + M && Math.abs(p.z - q.z) <= (p.d + q.d) / 2 + M);
    let solta = false;
    for (let i = -1; i <= 1 && !solta; i++) for (let j = -1; j <= 1 && !solta; j++) for (let k = -1; k <= 1 && !solta; k++) solta = longe(p.x + i * p.w / 2, p.y + j * p.h / 2, p.z + k * p.d / 2);
    if (solta) { p.solida = true; p.laje = true; solidas.push(p); }
  }
}

export function montarParadas(E, heightAt) {
  const out = { pecas: [], pisos: [], telhados: [], letreiros: [], luzes: [], malhas: [], patios: [], vagas: [], sucatas: [], lugares: [], recheios: [] };
  for (const p of [...E.paradas, ...E.avulsos]) {
    const k = canteiro({ ...p, y: p.y ?? heightAt(p.x, p.z) }), extra = MONTAR[p.tipo](k);
    for (const c of ['pecas', 'pisos', 'telhados', 'letreiros', 'luzes', 'malhas', 'patios', 'vagas', 'sucatas']) for (const x of k[c]) out[c].push(x);
    out.lugares.push({ tipo: p.tipo, x: p.x, z: p.z, y: k.p.y, frente: p.frente, ...extra });
    const recheio = k.pecas.filter(q => q.recheio);
    firmarSoltas(recheio, k.pecas, k.p.y);
    const desenho = k.pecas.filter(dePerto);        // o que js/structures.js só desenha de perto
    if (desenho.length) out.recheios.push({ x: p.x, z: p.z, y: k.p.y, pecas: recheio, desenho, vidros: k.vidros });
  }
  return out;
}

/* ================================================================
   OS MÓVEIS DA PISTA: guarda-corpo onde há queda, placas e postes de luz da
   rede (sem lâmpada: são eles que levam o fio). `malhas` se desenha e segura
   bala; `circulos` segura o corpo; `corpos` são caixas giradas para a roda e o
   chassi (js/estradadesenho.js cria os corpos do cannon).
   ================================================================ */
/* caixa girada: centro, meias-medidas ao longo de (tx, tz), na vertical e de lado */
function caixaGirada(cx, cy, cz, a, b, c, tx, tz, dy = 0) {
  const v = (i, j, k) => [cx + tx * a * i - tz * c * k, cy + b * j + dy * i, cz + tz * a * i + tx * c * k];
  const q = (A, B, C, D) => [A, B, C, A, C, D];
  const p = [v(-1, -1, -1), v(1, -1, -1), v(1, 1, -1), v(-1, 1, -1), v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)];
  return [q(p[0], p[3], p[2], p[1]), q(p[4], p[5], p[6], p[7]), q(p[0], p[4], p[7], p[3]), q(p[1], p[2], p[6], p[5]), q(p[3], p[7], p[6], p[2]), q(p[0], p[1], p[5], p[4])].flat();
}
export const GUARDA = Object.freeze({ LADO: 5.95, QUEDA: [[20, 4], [30, 6.5], [42, 10]], PASSO: 2, CIRCULO: 0.3 });   // QUEDA: [a tantos metros do eixo, desce mais que isto]
export const POSTE = Object.freeze({ LADO: 10.6, CADA: 15, ALTURA: 7.6, LADOS: 6, R: 0.15 });   // CADA: em pontos do eixo (45 m)

const PISTA_LIVRE = 6;   // m do eixo

export function moveisDaPista(E, heightAt) {
  const out = { malhas: [], circulos: [], corpos: [], fios: [], letreiros: [], metrosDeGuarda: 0 };
  const boca = p => E.ramais.some(r => { const f = r.pontos[r.pontos.length - 1]; return Math.hypot(p.x - f.x, p.z - f.z) < 18; });
  const P = E.ponte;
  for (const via of E.vias) {
    const V = via.pontos, n = V.length, em = i => V[via.fechado ? (i + n * 4) % n : Math.max(0, Math.min(n - 1, i))];
    const ponto = (p, l) => ({ x: p.x - p.tz * l, z: p.z + p.tx * l });
    for (const lado of [-1, 1]) {
      const cai = V.map(p => {
        if (p.vao || boca(p) || (Math.abs(p.z - P.z) < 3 && p.x > P.x0 - 8 && p.x < P.x1 + 8)) return false;
        const g = ponto(p, lado * 12);
        if (E.naParada(g.x, g.z, 5)) return false;
        return GUARDA.QUEDA.some(([l, m]) => { const q = ponto(p, lado * l); return heightAt(p.x, p.z) - Math.max(heightAt(q.x, q.z), -5.5) > m; });
      });
      const liga = V.map((p, i) => {   // emenda buraco curto e joga fora trecho curto
        let c = 0; for (let d = -4; d <= 4; d++) if (cai[via.fechado ? (i + d + n) % n : Math.max(0, Math.min(n - 1, i + d))]) c++;
        const g = ponto(p, lado * 12);
        return c >= 4 && !p.vao && !boca(p) && !E.naParada(g.x, g.z, 5) && !(Math.abs(p.z - P.z) < 3 && p.x > P.x0 - 8 && p.x < P.x1 + 8);
      });
      for (let i = 0; i + (via.fechado ? 0 : GUARDA.PASSO) < n; i += GUARDA.PASSO) {
        if (!liga[i] || !liga[(i + GUARDA.PASSO) % n]) continue;
        const a = ponto(em(i), lado * GUARDA.LADO), b = ponto(em(i + GUARDA.PASSO), lado * GUARDA.LADO);
        const ya = heightAt(a.x, a.z), yb = heightAt(b.x, b.z), L = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
        const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, my = (ya + yb) / 2;
        const lamina = caixaGirada(mx, my + 0.62, mz, L / 2 + 0.03, 0.16, 0.035, tx, tz, (yb - ya) / 2);
        const pes = [caixaGirada(a.x - tz * lado * 0.09, ya + 0.3, a.z + tx * lado * 0.09, 0.05, 0.5, 0.05, tx, tz), caixaGirada(mx - tz * lado * 0.09, my + 0.3, mz + tx * lado * 0.09, 0.05, 0.5, 0.05, tx, tz)];
        out.malhas.push({ cor: 0x9a9d9e, som: 'metal', tris: [...lamina, ...pes.flat()], pecas: [12, 12, 12] });
        out.metrosDeGuarda += L;
        for (let k = 0; k < Math.round(L / 1.2); k++) {
          const t = (k + 0.5) / Math.round(L / 1.2), y = ya + (yb - ya) * t;
          out.circulos.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, r: GUARDA.CIRCULO, y0: y - 1, y1: y + 0.8 });
        }
        out.corpos.push({ x: mx, y: my + 0.6, z: mz, hx: L / 2 + 0.05, hy: 0.6, hz: 0.09, tx, tz, inclina: Math.atan2(yb - ya, L), guarda: true });
      }
    }
  }
  // postes da rede, por fora do circuito, com três fios
  const V = E.circuito.pontos, n = V.length, topo = [];
  for (let i = 0; i < n - 6; i += POSTE.CADA) {
    const p = V[i], fora = Math.sign((p.x * -p.tz) + (p.z * p.tx)) || 1, x = p.x - p.tz * fora * POSTE.LADO, z = p.z + p.tx * fora * POSTE.LADO;
    if (p.vao || E.naParada(x, z, 1)) { topo.push(null); continue; }
    const y = heightAt(x, z), t = [];
    const f = (k, h, r) => { const a = k / POSTE.LADOS * Math.PI * 2; return [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r]; };
    for (let k = 0; k < POSTE.LADOS; k++) {
      const A = f(k, -1, POSTE.R), B = f(k + 1, -1, POSTE.R), C = f(k + 1, POSTE.ALTURA, POSTE.R * 0.8), D = f(k, POSTE.ALTURA, POSTE.R * 0.8);
      t.push(A, C, B, A, D, C, D, [x, y + POSTE.ALTURA, z], C, A, B, [x, y - 1, z]);
    }
    const lx = -p.tz, lz = p.tx, br = caixaGirada(x, y + POSTE.ALTURA - 0.5, z, 1.1, 0.07, 0.06, lx, lz);
    out.malhas.push({ cor: 0x5b4a3a, som: 'madeira', tris: [...t, ...br], pecas: [t.length / 3, 12] });
    out.circulos.push({ x, z, r: 0.2, y0: y - 1, y1: y + POSTE.ALTURA });
    out.corpos.push({ x, y: y + 1.5, z, hx: 0.15, hy: 2, hz: 0.15, tx: 1, tz: 0, inclina: 0 });
    topo.push([-0.95, 0, 0.95].map(l => ({ x: x + lx * l * fora, y: y + POSTE.ALTURA - (l ? 0.4 : -0.05), z: z + lz * l * fora })));
  }
  topo.forEach((a, i) => {
    const b = topo[(i + 1) % topo.length];
    if (!a || !b) return;
    for (let k = 0; k < 3; k++) for (let j = 0; j < 6; j++) {
      const q = u => ({ x: a[k].x + (b[k].x - a[k].x) * u, y: a[k].y + (b[k].y - a[k].y) * u - 4 * 1.1 * u * (1 - u), z: a[k].z + (b[k].z - a[k].z) * u });
      out.fios.push(q(j / 6), q((j + 1) / 6));
    }
  });
  // placas: `lado` > 0 é a mão de quem anda no sentido de s
  const placa = (s, lado, texto, w, h, alto, via = E.circuito, verso = null) => {
    const p = E.pontoEm(s, via), x = p.x - p.tz * lado, z = p.z + p.tx * lado, d = Math.sign(lado), y = heightAt(x, z);
    const q = E.em(x, z);
    if (E.naParada(x, z, 0.5) || (q && q.d < PISTA_LIVRE)) return;   // na boca do ramal cairia no asfalto do circuito
    // a face olha para quem vem: contra o sentido de quem anda daquele lado
    const nx = -p.tx * d, nz = -p.tz * d, c = [-nz, nx], pe = [];
    for (const l of w > 1.6 ? [-w * 0.36, w * 0.36] : [0]) pe.push(caixaGirada(x + c[0] * l - nx * 0.06, y + alto / 2, z + c[1] * l - nz * 0.06, 0.045, alto / 2 + 0.5, 0.045, c[0], c[1]));
    out.malhas.push({ cor: 0x6d7174, som: 'metal', tris: [...caixaGirada(x, y + alto, z, w / 2, h / 2, 0.02, c[0], c[1]), ...pe.flat()], pecas: [12, ...pe.map(() => 12)] });
    out.letreiros.push({ texto, x: x + nx * 0.03, y: y + alto, z: z + nz * 0.03, w, h, nx, nz, fosca: true });
    if (verso) out.letreiros.push({ texto: verso, x: x - nx * 0.03, y: y + alto, z: z - nz * 0.03, w, h, nx: -nx, nz: -nz, fosca: true });
  };
  // setas nas curvas fechadas (o lado de fora, nos dois sentidos) e o limite antes delas
  for (const via of E.vias) {
    const Q = via.pontos, N = Q.length;
    let ate = -1;
    for (let i = 4; i < N - 4; i++) {
      if (Math.abs(Q[i].k) < 1 / 78 || i < ate) continue;
      let f = i; while (f < N - 4 && Math.abs(Q[f].k) >= 1 / 78 && Math.sign(Q[f].k) === Math.sign(Q[i].k)) f++;
      const dir = Math.sign(Q[i].k), m = via.passo;
      if (via.fechado) { placa((i - 16) * m, 6.9, dir > 0 ? 'CURVA_D' : 'CURVA_E', 0.95, 0.95, 2.1); placa((f + 16) * m, -6.9, dir > 0 ? 'CURVA_E' : 'CURVA_D', 0.95, 0.95, 2.1); }
      // do lado de fora, e a mesma placa serve os dois sentidos: a seta do verso é a oposta
      // `placa` mostra a frente a quem anda daquele lado (fora da curva: −dir), e
      // para quem vem no sentido de s a curva é `dir`; para o outro, −dir
      const seta = praLa => (praLa > 0 ? 'SETA_D' : 'SETA_E'), quem = -dir;
      for (let j = i + 1; j < f; j += 5) placa(j * m, 6.8 * -dir, seta(quem * dir), 0.6, 0.8, 1.25, via, seta(-quem * dir));
      ate = f + 4;
    }
  }
  const aviso = (s, lado, texto) => placa(s, lado, texto, 2.6, 1.1, 2.6);
  for (const q of E.paradas) {                 // todas servem para alguma coisa, e quem passa de carro só sabe pela placa
    for (const mao of [1, -1]) {
      /* na ponte a beira da pista é o rio, 8 m abaixo: lá a placa vem para mais perto, em terra, e diz 100 m */
      const p = E.pontoEm(q.s - 130 * mao, E.circuito), x = p.x - p.tz * 7.4 * mao, z = p.z + p.tx * 7.4 * mao, vao = E.em(x, z).y - heightAt(x, z) > 1;
      aviso(q.s - (vao ? 100 : 130) * mao, 7.4 * mao, 'P_' + q.tipo.toUpperCase() + (vao ? '_100' : ''));
    }
  }
  for (const r of E.ramais) { const f = r.pontos[r.pontos.length - 1], s = E.em(f.x, f.z).s; aviso(s - 60, 7.4, 'CIDADE'); aviso(s + 60, -7.4, 'CIDADE'); }
  for (const s of [300, 1000, 2520, 3200]) { placa(s, 6.9, 'V80', 0.8, 0.8, 2); placa(s + 40, -6.9, 'V80', 0.8, 0.8, 2); }
  return out;
}
