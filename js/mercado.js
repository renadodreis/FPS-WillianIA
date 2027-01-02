//# allFunctionsCalledOnLoad
/* ================================================================
   O MERCADO DA BEIRA DA CIDADE (mercado.glb), peça por peça.

   O modelo é todo no mesmo plano, e o lugar dele é uma encosta: de um lado o
   estrado ficava até 1 m no ar, com caixotes e potes boiando em volta. E o que
   segurava corpo e bala era um cilindro no meio de uma barraca de 9 × 12 m:
   entrava-se pelas pontas dela, e o tiro parava no vão aberto da frente.

   Aqui ficam a medida das peças, no eixo do modelo (altura de 7 m), e contas
   puras, iguais no cliente e no Node:
     assentamento     quanto desce cada peça solta, e até onde vai a base
     assentarVertices desce as peças soltas na malha
     baseDoMercado    as caixas de pedra debaixo do estrado
     solidosDoMercado círculos para o corpo, caixas e troncos para a bala
   A âncora do teste é o GLB (test/mercado-chao.test.js).
   ================================================================ */

/* o que está preso ao chão do mercado: o estrado e o armário baixo [x0, x1, z0, z1] */
const PRESO = [-4.46, 3.04, -4.66, 4.58];
const R = 0.58;   // meio lado do caixote
/* as peças que pousam na areia, cada uma no seu chão. Caixote: [x, z, graus, y0, y1]; `sobre`: apoiado
   nesses dois; pote: { x, z, r, ang: os graus das quinas (seis ou quatro lados), perfil: [[raio, y], ...] } */
const SEIS = [-150, -90, -30, 30, 90, 150], QUATRO = [-150, -60, 30, 120];
const SOLTAS = [
  { pote: { x: 2.525, z: -5.415, r: 0.96, ang: SEIS, perfil: [[0.66, 0.22], [0.66, 0.32], [0.55, 0.41], [0.96, 0.79], [0.96, 1.01], [0.75, 1.24], [0.33, 1.42], [0.27, 1.77], [0.45, 2.19]] } },
  { pote: { x: 3.72, z: -4.2, r: 0.86, ang: QUATRO, perfil: [[0.75, 0.12], [0.86, 0.21], [0.65, 0.48], [0.65, 0.82], [0.86, 1.09], [0.75, 1.18], [0.3, 1.49], [0.52, 1.79], [0.52, 1.86]] } },
  { caixote: [-0.305, -5.115, 50, 0.03, 1.19] }, { caixote: [-1.81, -5.01, 70, 0.03, 1.19] },
  { caixote: [-1, -5.09, 19, 1.23, 2.39], sobre: [2, 3] },
  { caixote: [-0.305, 5.555, 50, 0.03, 1.19] },
  { pote: { x: 1.135, z: 4.96, r: 0.52, ang: SEIS, perfil: [[0.36, 0.06], [0.3, 0.31], [0.52, 0.81], [0.52, 1.08], [0.4, 1.38], [0.18, 1.61], [0.14, 2.06], [0.25, 2.6]] } },
  { pote: { x: 1.24, z: -4.99, r: 0.46, ang: [-128, -52, 52, 128], perfil: [[0.35, 0.15], [0.35, 0.83], [0.34, 1.27], [0.16, 1.48], [0.28, 1.85]] } },
];
/* a barraca: [x0, x1, y0, y1, z0, z1] */
const BARRACA = [
  [-2.69, 3.04, 0.5, 0.96, -4.31, 4.3],                                              // estrado
  [-4.16, -2.41, 0, 1.31, -4.62, 4.54], [-4.46, -4.16, 1.13, 1.31, -4.5, 4.42], [-4.46, -4.16, 0, 0.17, -4.5, 4.42],   // armário baixo
  [1.99, 2.93, 0.96, 1.92, -2.66, 2.89], [1.91, 3.01, 1.81, 1.99, -2.89, 3.11],      // os três balcões, com o tampo
  [-1.83, 2.12, 0.96, 1.92, 3.24, 4.17], [-2.02, 2.25, 1.81, 1.99, 3.18, 4.29],
  [-1.86, 2.09, 0.96, 1.92, -3.98, -3.04], [-2.02, 2.25, 1.81, 1.99, -4.06, -2.96],
  ...[[-2.57, -2.06, 6.64], [2.36, 2.87, 6.39]].flatMap(([a, b, y]) => [[a, b, 0.88, y, -4.18, -3.67], [a, b, 0.88, y, 3.67, 4.18]]),   // os quatro postes
  [-2.1, -1.35, 6.09, 6.66, -4.58, 4.53], [2.49, 2.74, 5.28, 5.71, -4.58, 4.53], [-2.47, -2.22, 5.28, 5.71, -4.58, 4.53],               // vigas
  [-2.85, 3.3, 5.66, 6.09, -4.05, -3.79], [-2.85, 3.3, 5.66, 6.09, 3.8, 4.06],
  ...[[0.42, 2.98, 0.14, 3.26], [-2.81, -0.25, -3.09, 0.03]].flatMap(([a, b, c, d]) => [   // as duas vitrines: fundo, lados, prateleiras, moldura
    [-4.13, -3.84, 1.56, 4.97, a, b], [-3.84, -2.81, 1.56, 4.97, a, a + 0.16], [-3.84, -2.81, 1.56, 4.97, b - 0.16, b],
    [-3.84, -2.81, 1.56, 1.68, a, b], [-3.84, -2.81, 2.58, 2.82, a, b], [-3.84, -2.81, 3.72, 3.96, a, b], [-3.84, -2.81, 4.85, 4.97, a, b],
    [-4.27, -2.68, 1.27, 1.59, c, d], [-4.27, -2.68, 4.97, 5.34, c, d],
    ...[-4.23, -2.88].flatMap(x => [[x, x + 0.155, 1.24, 5.04, c + 0.12, c + 0.31], [x, x + 0.155, 1.24, 5.04, d - 0.35, d - 0.16]])]),
];
const NO_BALCAO = { x: -1.33, z: 3.735, ang: [-153, -59, 28, 122], perfil: [[0.46, 1.98], [0.39, 2.15], [0.46, 2.5], [0.36, 2.55], [0.18, 2.66], [0.31, 2.84]] };   // o pote de cima
const NO_ARMARIO = [[-3.7, 3.89, 23, 2.56, 3.71], [-3.76, 4.17, 81, 1.34, 2.5]];       // caixotes em cima do armário
/* o toldo, ondulado: [x, topo], com 8 cm de pano */
const TOLDO = [[-2.61, 6.65], [-1.83, 6.78], [-1.05, 6.69], [-0.5, 6.58], [0.6, 6.46], [2.31, 6.41], [2.76, 6.45], [3.21, 6.32], [3.67, 5.78]];

const rad = g => g * Math.PI / 180;
/* `r`: o lugar (planejarPois: x, z, ry); o ponto do modelo no mundo */
const noMundo = (r, x, z) => [r.x + x * Math.cos(r.ry) + z * Math.sin(r.ry), r.z - x * Math.sin(r.ry) + z * Math.cos(r.ry)];
const quinas = (x, z, giro, a) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => [x + a * (i * Math.cos(giro) - k * Math.sin(giro)), z + a * (i * Math.sin(giro) + k * Math.cos(giro))]);
const anel = (p, raio, y) => p.ang.map(g => [p.x + Math.cos(rad(g)) * raio, y, p.z + Math.sin(rad(g)) * raio]);

/* `move[i]`: quanto a peça solta i sai do lugar do modelo, em x, y e z. Ela desce até o canto mais baixo do
   chão dela; o caixote de cima acompanha os dois de baixo e, se a encosta os deixou em degrau, vai para o meio
   do mais alto. `fundo`: a cota do chão mais baixo debaixo do estrado, em relação ao centro */
export function assentamento(r, heightAt) {
  const chao = heightAt(r.x, r.z), alt = (x, z) => heightAt(...noMundo(r, x, z)) - chao;
  const move = SOLTAS.map(({ pote, caixote: c }) => {
    const pes = pote ? [[pote.x, pote.z], ...anel(pote, pote.perfil[0][0], 0).map(p => [p[0], p[2]])] : quinas(c[0], c[1], rad(c[2]), R);
    return [0, Math.min(...pes.map(p => alt(...p))) - (pote ? pote.perfil[0][1] : c[3]) - 0.02, 0];
  });
  SOLTAS.forEach(({ caixote: c, sobre }, i) => {
    if (!sobre) return;
    const [a, b] = sobre.map(k => move[k][1]), alto = SOLTAS[sobre[a > b ? 0 : 1]].caixote, degrau = Math.abs(a - b) > 0.06;
    move[i] = [degrau ? alto[0] - c[0] : 0, Math.max(a, b), degrau ? alto[1] - c[1] : 0];
  });
  let fundo = 0;
  const [x0, x1, z0, z1] = PRESO;
  for (let i = 0; i <= 8; i++) for (let k = 0; k <= 8; k++) fundo = Math.min(fundo, alt(x0 - 0.1 + (x1 - x0 + 0.2) * i / 8, z0 - 0.1 + (z1 - z0 + 0.2) * k / 8));
  return { chao, move, fundo: fundo - 0.15 };
}

/* o contorno de cada peça solta vista de cima, e se o ponto cai nele, com 2 cm de folga. Pelo círculo em volta
   dela, um pote levava a quina do vizinho e o caixote deixava a dele no lugar: os dois desciam rasgados */
const CONTORNO = SOLTAS.map(({ pote, caixote: c }) => (pote ? anel(pote, pote.r, 0).map(p => [p[0], p[2]]) : quinas(c[0], c[1], rad(c[2]), R)));
const dentro = (L, x, z) => L.every(([ax, az], i) => { const [bx, bz] = L[(i + 1) % L.length], ex = bx - ax, ez = bz - az; return ex * (z - az) - ez * (x - ax) > -0.02 * Math.hypot(ex, ez); });
/* de que peça solta é o vértice, ou −1. O pote da quina passa rente ao estrado: o que é do estrado fica */
function pecaDe(x, y, z) {
  if (y > 2.65) return -1;
  const estrado = x < 3.045 && x > PRESO[0] - 0.01 && z > -4.315 && z < 4.31;
  return SOLTAS.findIndex(({ pote, caixote: c }, i) => (pote ? !estrado : y > c[3] - 0.02 && y < c[4] + 0.02) && dentro(CONTORNO[i], x, z));
}
/* `xyz`: posições seguidas, no eixo do modelo; mexe no próprio arranjo */
export function assentarVertices(xyz, { move }) {
  for (let i = 0; i < xyz.length; i += 3) { const g = pecaDe(xyz[i], xyz[i + 1], xyz[i + 2]); if (g >= 0) for (let k = 0; k < 3; k++) xyz[i + k] += move[g][k]; }
  return xyz;
}

/* as caixas de pedra, no eixo do modelo: um degrau em volta de tudo e o enchimento do estrado */
export const baseDoMercado = ({ fundo }) => [[PRESO[0] - 0.1, PRESO[1] + 0.12, fundo, 0.04, PRESO[2] - 0.1, PRESO[3] + 0.12], [-2.45, 2.9, 0.04, 0.5, -4.16, 4.15]];

/* peça convexa entre dois anéis de pontos, com as faces para fora */
function casca(A, B) {
  const T = [], n = A.length, m = [0, 1, 2].map(k => [...A, ...B].reduce((s, p) => s + p[k], 0) / (2 * n));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; T.push([A[i], A[j], B[j]], [A[i], B[j], B[i]]); if (i > 1) T.push([A[0], A[i - 1], A[i]], [B[0], B[i - 1], B[i]]); }
  return T.map(([p, q, r]) => {
    const u = q.map((v, k) => v - p[k]), w = r.map((v, k) => v - p[k]), N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    return N[0] * (p[0] - m[0]) + N[1] * (p[1] - m[1]) + N[2] * (p[2] - m[2]) >= 0 ? [p, q, r] : [p, r, q];
  });
}
const caixa = ([x0, x1, y0, y1, z0, z1]) => casca(...[y0, y1].map(y => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]));
/* a face do caixote é funda entre as ripas: a bala para no meio do caminho entre as duas */
const caixote = ([x, z, g, y0, y1], [dx, dy, dz] = [0, 0, 0]) => casca(...[y0, y1].map(y => quinas(x + dx, z + dz, rad(g), R - 0.05).map(([a, b]) => [a, y + dy, b])));
const torneado = (p, sobe = 0) => p.perfil.slice(1).map((b, k) => casca(...[p.perfil[k], b].map(([raio, y]) => anel(p, raio, y + sobe))));

/* { circulos: [{ x, z, r, topo }], pecas: [[triângulo de três pontos]] } no mundo */
export function solidosDoMercado(r, heightAt) {
  const A = assentamento(r, heightAt), { chao, move } = A, circulos = [], [x0, x1, z0, z1] = PRESO;
  const poe = (x, z, raio, topo) => { const [X, Z] = noMundo(r, x, z); circulos.push({ x: X, z: Z, r: raio, topo: chao + topo }); };
  /* corpo: círculos encostados por dentro na borda do estrado, um em cada quina e um no meio */
  const D = 1.2, nx = 4, nz = 6;
  for (let i = 0; i <= nx; i++) for (const z of [z0 + D, z1 - D]) poe(x0 + D + (x1 - x0 - 2 * D) * i / nx, z, D, 7);
  for (let k = 1; k < nz; k++) for (const x of [x0 + D, x1 - D]) poe(x, z0 + D + (z1 - z0 - 2 * D) * k / nz, D, 7);
  for (const x of [x0 + 0.45, x1 - 0.45]) for (const z of [z0 + 0.45, z1 - 0.45]) poe(x, z, 0.45, 7);
  poe((x0 + x1) / 2, (z0 + z1) / 2, 2.7, 7);
  /* o topo do caixote de baixo é o da pilha, se o de cima está nele */
  const pilha = SOLTAS.findIndex(q => q.sobre), topoDe = i => SOLTAS[i].caixote[4] + move[i][1], emCima = i => SOLTAS[pilha].sobre.includes(i) && move[i][1] > move[pilha][1] - 0.07;
  SOLTAS.forEach(({ pote, caixote: c, sobre }, i) => {
    if (pote) poe(pote.x, pote.z, pote.r * 0.9, pote.perfil.at(-1)[1] + move[i][1]);
    else if (!sobre) poe(c[0], c[1], 0.66, topoDe(emCima(i) ? pilha : i));
  });
  /* bala: a barraca aberta como ela é */
  const pecas = [...baseDoMercado(A), ...BARRACA].map(caixa);
  for (const c of NO_ARMARIO) pecas.push(caixote(c));
  for (let i = 1; i < TOLDO.length; i++) {
    const [[a, ya], [b, yb]] = [TOLDO[i - 1], TOLDO[i]];
    pecas.push(casca(...[[-4.94], [4.95]].map(([z]) => [[a, ya - 0.08, z], [b, yb - 0.08, z], [b, yb, z], [a, ya, z]])));
  }
  SOLTAS.forEach(({ pote, caixote: c }, i) => pecas.push(...(pote ? torneado(pote, move[i][1]) : [caixote(c, move[i])])));
  pecas.push(...torneado(NO_BALCAO));
  return { circulos, pecas: pecas.map(T => T.map(t => t.map(([x, y, z]) => { const [X, Z] = noMundo(r, x, z); return [X, chao + y, Z]; }))) };
}
