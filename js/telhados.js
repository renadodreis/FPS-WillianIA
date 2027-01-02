//# allFunctionsCalledOnLoad
/* ================================================================
   TELHADOS DO CAMPO — cabana, torre de vigia e barraca da base militar. Dado PURO: os
   triângulos que js/structures.js desenha são os que seguram bala (js/obstaculos.js).

   Cabana: as duas águas estavam com o giro trocado — um V aberto para o céu,
   com a beira furando o forro por dentro da sala.
   Torre: o cone nascia 0,81 m acima do tampo, na cintura de quem sobe. O olho
   ficava DENTRO dele, invisível de fora e vendo tudo, e chovia no tampo. Agora
   são quatro águas ocas sobre postes, com a beira 2,7 m acima do tampo: quem
   pula encostado no guarda-corpo não enfia o olho na telha (o pulo leva o olho
   a 3,3 m, e a água sobe para o meio).

   Cada malha é { cor, tris: [[x, y, z], ...] de três em três, pecas: [n, ...] }:
   peças convexas e fechadas, faces para fora, que se sobrepõem — `pecas` diz
   quantos triângulos tem cada uma (js/obstaculos.js, `dentroDaMalha`).
   ================================================================ */
import { alturaDaCabana, dimensoesCabana } from './paredes.js';
import { TOWER, towerSteps, towerSurfaces } from './watchtower.js';
import { BARRACAS, BOCA, REDE } from './base-militar.js';

const TELHA = 0xa84f35, CUMEEIRA = 0x8a3f2b, TABUA = 0x8a6238, MADEIRA = 0x6b4a2e, PEDRA = 0x6e6a63;

/* prisma entre `a` e `b`, o mesmo polígono convexo em dois lugares; as faces
   saem para fora qualquer que seja o sentido em que o polígono foi escrito */
function prisma(a, b) {
  const [ux, uy, uz, vx, vy, vz, wx, wy, wz] = [a[1], a[2], b[0]].flatMap(q => q.map((v, k) => v - a[0][k]));
  if (wx * (uy * vz - uz * vy) + wy * (uz * vx - ux * vz) + wz * (ux * vy - uy * vx) < 0) { a = [...a].reverse(); b = [...b].reverse(); }
  const t = [];
  for (let i = 1; i < a.length - 1; i++) t.push(a[0], a[i + 1], a[i], b[0], b[i], b[i + 1]);
  a.forEach((p, i) => { const j = (i + 1) % a.length; t.push(p, a[j], b[j], p, b[j], b[i]); });
  return t;
}
const emX = (x0, x1, perfil) => prisma(perfil.map(([z, y]) => [x0, y, z]), perfil.map(([z, y]) => [x1, y, z]));
const caixa = (x0, x1, y0, y1, z0, z1) => emX(x0, x1, [[z0, y0], [z0, y1], [z1, y1], [z1, y0]]);
const malha = (cor, pecas) => ({ cor, tris: pecas.flat(), pecas: pecas.map(p => p.length / 3) });

/* as cabanas da semente e o lado comprido de cada uma: a planta alterna
   (js/paredes.js) e, com as seis de pé, a ordem diz qual. Se um sorteio falhou
   não dá para saber (`flip` null) */
export function cabanasDe(sitios) {
  const l = sitios.filter(s => s.type === 'cabana');
  return l.map((s, i) => ({ x: s.x, z: s.z, flip: l.length === 6 ? i % 2 === 0 : null }));
}

const CAIMENTO = 0.52, TELHA_ESP = 0.16;      // 27°, o do desenho que estava virado
export function telhadoDaCabana({ x, y, z, flip }) {
  const { W, D, H } = dimensoesCabana(flip);
  const forro = y + H + 0.44, borda = D / 2 + 0.4, beira = borda + 0.22;   // a telha passa 22 cm do forro
  const baixo = d => forro + (borda - d) * CAIMENTO, topo = baixo(0) + TELHA_ESP, a = W / 2 + 0.55;
  const agua = l => emX(x - a, x + a, [[z, baixo(0)], [z, topo], [z + l * beira, baixo(beira) + TELHA_ESP], [z + l * beira, baixo(beira)]]);
  const oitao = xx => emX(xx - 0.06, xx + 0.06, [[z - borda, forro], [z, baixo(0)], [z + borda, forro]]);
  /* frechal: a parede acaba 11 cm abaixo do forro, e quem olhava pela porta via
     um risco de céu no alto da parede do fundo */
  const px = W / 2 + 0.17, pz = D / 2 + 0.17, viga = (x0, x1, z0, z1) => caixa(x + x0, x + x1, y + H + 0.1, forro - 0.16, z + z0, z + z1);
  const frechal = [viga(-px, px, -pz, 0.34 - pz), viga(-px, px, pz - 0.34, pz), viga(-px, 0.34 - px, -pz, pz), viga(px - 0.34, px, -pz, pz)];
  // a chaminé de js/paredes.js acabava rente à telha: esta a veste e passa 40 cm da cumeeira
  const cx = x + W * 0.28, cz = z - D * 0.18, boca = topo + 0.4;
  return {
    malhas: [
      malha(TELHA, [agua(1), agua(-1)]),
      malha(CUMEEIRA, [caixa(x - a - 0.04, x + a + 0.04, topo - 0.1, topo + 0.05, z - 0.14, z + 0.14)]),
      malha(TABUA, [oitao(x - W / 2), oitao(x + W / 2)]),
      malha(MADEIRA, frechal),
      malha(PEDRA, [caixa(cx - 0.26, cx + 0.26, forro, boca, cz - 0.26, cz + 0.26), caixa(cx - 0.32, cx + 0.32, boca - 0.16, boca, cz - 0.32, cz + 0.32)]),
    ],
    clima: [{ x0: x - a, x1: x + a, z0: z - beira, z1: z + beira, roofY: forro }],
    fumaca: { x: cx, y: boca + 0.1, z: cz },
  };
}

// a partir do tampo e do centro: meia-largura e altura da beira, altura do telhado, eixo dos postes
const TORRE = { ABA: 2.12, BEIRA: 2.71, ALTO: 1.9, POSTE: 1.76 };
export function telhadoDaTorre({ x, y, z }) {
  const tampo = y + TOWER.H + TOWER.DECK_T / 2, { ABA: r, ALTO: alto, POSTE: p } = TORRE;
  const b = tampo + TORRE.BEIRA, viga = b + (r - p) * alto / r;   // onde a água passa por cima do poste
  const aguas = (de, ate) => [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]].map(([ax, az, bx, bz]) => {
    const tri = dy => [[x + ax * r, b + dy, z + az * r], [x + bx * r, b + dy, z + bz * r], [x, b + alto + dy, z]];
    return prisma(tri(de), tri(ate));
  });
  const lados = [-p, p];
  return {
    malhas: [
      malha(TABUA, aguas(0, 0.05)),      // por baixo é tábua: é o que vê quem está no tampo
      malha(TELHA, aguas(0.05, 0.16)),
      malha(MADEIRA, [
        ...lados.flatMap(a => lados.map(c => caixa(x + a - 0.09, x + a + 0.09, tampo, viga, z + c - 0.09, z + c + 0.09))),
        ...lados.map(c => caixa(x - p, x + p, viga - 0.18, viga, z + c - 0.07, z + c + 0.07)),
        ...lados.map(a => caixa(x + a - 0.07, x + a + 0.07, viga - 0.18, viga, z - p, z + p)),
      ]),
    ],
    // o telhado é oco: em degraus, para não chover entre a beira e a ponta dele
    clima: [0, 1, 2, 3].map(i => { const m = r * (1 - i / 4); return { x0: x - m, x1: x + m, z0: z - m, z1: z + m, roofY: b + alto * i / 4 }; }),
  };
}

/* BARRACA de lona comprida em x: parede de 1,05 m, duas águas, a ponta de `boca` aberta. Cada quina
   assenta no chão dela, como quem arma uma barraca na encosta; a saia desce 60 cm. Era um par de
   tábuas cruzadas em X, sem fundo e sem nada dentro */
const LONA = 0x6f7754, LONA_CLARA = 0x7d8560, BEIRA = 1.05, SAIA = 0.6;
export function barracaMilitar({ x, z, comp, larg, boca, cruz, heightAt }) {
  const X = [x - comp / 2, x + comp / 2], Z = [z - larg / 2, z + larg / 2], g = X.map(a => Z.map(b => heightAt(a, b)));
  // o chão incha entre os quatro cantos (até 30 cm): a lona sobe o mesmo tanto, senão o olho de quem está dentro encosta nela
  let bojo = 0;
  for (let i = 0; i <= 12; i++) for (let k = 0; k <= 8; k++) { const u = i / 12, v = k / 8; bojo = Math.max(bojo, heightAt(X[0] + comp * u, Z[0] + larg * v) - ((g[0][0] * (1 - v) + g[0][1] * v) * (1 - u) + (g[1][0] * (1 - v) + g[1][1] * v) * u)); }
  const beira = g.map(l => l.map(h => h + BEIRA + bojo)), cume = g.map(l => Math.max((l[0] + l[1]) / 2 + 2.6, Math.max(...l) + 2.1) + bojo);
  /* o ponto da água do lado `j`: `t` ao longo da barraca (0 a 1), `v` da beira (0) ao cume (1) */
  const agua = (j, t, v) => [X[0] + (X[1] - X[0]) * t, (beira[0][j] + (cume[0] - beira[0][j]) * v) * (1 - t) + (beira[1][j] + (cume[1] - beira[1][j]) * v) * t, Z[j] + (z - Z[j]) * v];
  const sobe = (tri, dy) => tri.map(([a, b, c]) => [a, b + dy, c]);
  // pano de quatro pontas na água: dois triângulos, porque na encosta ele torce
  const pano = (j, t0, t1, v0, v1, de, ate) => { const q = [agua(j, t0, v0), agua(j, t1, v0), agua(j, t1, v1), agua(j, t0, v1)]; return [[q[0], q[1], q[2]], [q[0], q[2], q[3]]].map(tri => prisma(sobe(tri, de), sobe(tri, ate))); };
  const dentro = [[0, 1], [1, -1]], frente = boca > 0 ? 1 : 0, fundo = 1 - frente;
  const lado = ([j, s]) => { const f = c => [[X[0], g[0][j] - SAIA, c], [X[1], g[1][j] - SAIA, c], [X[1], beira[1][j], c], [X[0], beira[0][j], c]]; return prisma(f(Z[j]), f(Z[j] + s * 0.05)); };
  // a ponta `i` fechada entre z = a e z = b, com o alto na linha das águas
  const alto = (i, c) => { const j = c < z ? 0 : 1; return beira[i][j] + (cume[i] - beira[i][j]) * (1 - Math.abs(c - z) / (larg / 2)); }, pe = (i, c) => g[i][0] + (g[i][1] - g[i][0]) * (c - Z[0]) / larg - SAIA;
  const ponta = (i, perfil) => { const s = i ? -0.05 : 0.05, f = a => perfil.map(([c, h]) => [a, h, c]); return prisma(f(X[i]), f(X[i] + s)); };
  const a = z - BOCA / 2, b = z + BOCA / 2;
  const portas = [ponta(frente, [[Z[0], pe(frente, Z[0])], [Z[0], beira[frente][0]], [a, alto(frente, a)], [a, pe(frente, a)]]), ponta(frente, [[Z[1], pe(frente, Z[1])], [Z[1], beira[frente][1]], [b, alto(frente, b)], [b, pe(frente, b)]]),
    ponta(frente, [[a, alto(frente, a)], [z, cume[frente]], [b, alto(frente, b)]])];
  const viga = prisma([[X[0], cume[0] - 0.12, z - 0.04], [X[0], cume[0] - 0.12, z + 0.04], [X[0], cume[0] - 0.02, z + 0.04], [X[0], cume[0] - 0.02, z - 0.04]],
    [[X[1], cume[1] - 0.12, z - 0.04], [X[1], cume[1] - 0.12, z + 0.04], [X[1], cume[1] - 0.02, z + 0.04], [X[1], cume[1] - 0.02, z - 0.04]]);
  const malhas = [
    malha(LONA, [...dentro.map(lado), ponta(fundo, [[Z[0], pe(fundo, Z[0])], [Z[0], beira[fundo][0]], [z, cume[fundo]], [Z[1], beira[fundo][1]], [Z[1], pe(fundo, Z[1])]]), ...portas]),
    malha(LONA_CLARA, [0, 1].flatMap(j => pano(j, -0.03, 1.03, -0.1, 1, 0, 0.05))),
    malha(MADEIRA, [viga]),
  ];
  if (cruz) {      // a cruz vermelha da enfermaria, nas duas águas
    malhas.push(malha(0xe8e6de, [0, 1].flatMap(j => pano(j, 0.36, 0.64, 0.18, 0.86, 0.05, 0.065))));
    malhas.push(malha(0xb3261e, [0, 1].flatMap(j => [...pano(j, 0.46, 0.54, 0.26, 0.78, 0.065, 0.08), ...pano(j, 0.4, 0.6, 0.42, 0.62, 0.065, 0.08)])));
  }
  const maior = Math.max(...beira.flat()), topo = Math.max(...cume);
  return { malhas, clima: [0, 1, 2].map(i => { const m = larg / 2 * (1 - i / 3); return { x0: X[0], x1: X[1], z0: z - m, z1: z + m, roofY: maior + (topo - maior) * (i + 0.5) / 3 }; }) };
}

export const redeDaBase = (s, heightAt) => redeDeCamuflagem({ ...REDE, x: s.x + REDE.x, z: s.z + REDE.z, heightAt });
export const barracasDaBase = (s, heightAt) => BARRACAS.map(b => barracaMilitar({ ...b, x: s.x + b.x, z: s.z + b.z, heightAt }));

/* REDE DE CAMUFLAGEM sobre quatro paus (js/base-militar.js): pano furado, a bala passa e não chove
   embaixo. Três verdes, triângulo a triângulo */
function redeDeCamuflagem({ x, z, w, d, pe, heightAt }) {
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const px = x + a * w / 2, pz = z + b * d / 2; return [px, heightAt(px, pz) + pe, pz]; });
  const alto = Math.max(...c.map(p => p[1])), meio = [x, alto + 0.5, z], entre = (p, q) => p.map((v, k) => (v + q[k]) / 2), grupos = [[], [], []];
  c.forEach((p, i) => {
    const q = c[(i + 1) % 4], pq = entre(p, q), pm = entre(p, meio), qm = entre(q, meio); pq[1] -= 0.18;      // a barra cede entre os paus
    [[p, pq, pm], [pq, q, qm], [pq, qm, pm], [pm, qm, meio]].forEach((t, k) => grupos[(i + k) % 3].push(prisma(t, t.map(([a, b, e]) => [a, b + 0.03, e]))));
  });
  return { malhas: grupos.map((l, i) => malha([0x4c5836, 0x6a7148, 0x3b472e][i], l)), clima: [{ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, roofY: alto + 0.2 }] };
}

/* os telhados das construções de uma semente (`sitios`: js/paredes.js) */
export function telhadosDoCampo(sitios, heightAt) {
  const em = s => ({ x: s.x, z: s.z, y: heightAt(s.x, s.z) });
  return [
    ...sitios.filter(s => s.type === 'torre').map(s => telhadoDaTorre(em(s))),
    ...cabanasDe(sitios).filter(c => c.flip !== null).map(c => telhadoDaCabana({ ...c, y: alturaDaCabana(c.x, c.z, c.flip, heightAt) })),
    ...sitios.filter(s => s.type === 'base').flatMap(s => barracasDaBase(s, heightAt)),
  ];
}

/* ONDE NÃO CHOVE na calçada da cidade: a cornija, a marquise, as ripas da vitrine e o toldo das lojas, o que
   passa da fachada. O prédio em si é de game.js (buildCityCover) */
export function climaDaCidade({ acabamento, lojas, gy }) {
  const passa = p => Math.min(p.w, p.d) >= 0.3 && p.y - p.h / 2 > gy + 1.9 && p.y - p.h / 2 < gy + 5;
  return [...acabamento.predios.flatMap(p => p.pecas).filter(passa).map(p => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2, roofY: p.y + p.h / 2 })), ...lojas.map(l => l.toldo)];
}

/* ONDE NÃO CHOVE no campo (js/cover.js): telhado, lona, laje de parada, e toda peça com meio metro
   ou mais nos dois lados e ar embaixo (marquise, toldo, estrado, degrau da torre de vigia). A regra é a
   do morro (js/favela.js, temVaoEmbaixo). Peça que já está debaixo de um telhado não entra duas vezes */
export function climaDoCampo({ plano, pecas, paradas, heightAt }) {
  const telhados = [
    ...plano.torres.flatMap(t => telhadoDaTorre(t).clima), ...plano.cabanas.flatMap(c => telhadoDaCabana(c).clima),
    ...plano.bases.flatMap(b => [...barracasDaBase(b, heightAt), redeDaBase(b, heightAt)].flatMap(t => t.clima)),
    ...(paradas ? paradas.telhados.map(({ x0, x1, z0, z1, y }) => ({ x0, x1, z0, z1, roofY: y })) : []),
  ].map(t => ({ ...t, telhado: true }));
  const patamares = plano.torres.flatMap(t => { const s = towerSurfaces(t.x, t.z, t.y); return [s.landingN, s.landingT].map(l => ({ x: (l.x0 + l.x1) / 2, z: (l.z0 + l.z1) / 2, y: l.y - 0.11, w: l.x1 - l.x0, h: 0.22, d: l.z1 - l.z0 })); });
  const todas = [...['torres', 'cabanas', 'ruinas', 'bases'].flatMap(k => pecas[k].flat()), ...pecas.quarteis.flatMap(q => q.pecas), ...pecas.paradas, ...patamares, ...plano.torres.flatMap(t => towerSteps(t.x, t.z, t.y))];
  const largas = todas.filter(p => !p.oculta && p.w >= 0.5 && p.d >= 0.5 && p.y - p.h / 2 - 1 > heightAt(p.x, p.z) + 0.1);
  for (const p of largas.sort((a, b) => b.w * b.d - a.w * a.d)) {
    const r = { x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2, roofY: p.y + p.h / 2 };
    if (!telhados.some(t => t.x0 <= r.x0 && t.x1 >= r.x1 && t.z0 <= r.z0 && t.z1 >= r.z1 && t.roofY >= r.roofY)) telhados.push(r);
  }
  return telhados;
}
