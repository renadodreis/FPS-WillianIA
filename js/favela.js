//# allFunctionsCalledOnLoad
/* ================================================================
   MORRO DO VAGALUME: a favela como DADO PURO.

   Sem three, sem DOM, sem sorteio do mundo: relevo, casas, lajes, escadas,
   mansão, guardas e caminhos saem destes números, e o cliente, o servidor e os
   bots montam a mesma coisa (a planta é uma só; o que muda com a semente é a
   cota da pista na entrada e, com ela, a fundação das casas da frente).

   O MORRO. Dois quarteirões em degraus de 10 m (talude de 5 m a 40°, patamar de
   5 m), cada degrau 4,2 m acima do outro, e o do sul meio degrau defasado do do
   norte. Tudo cabe nos nós da grade de 5 m do relevo (js/terrain.js). A casa
   fica SOBRE o talude: a frente dá para o beco de cima, os fundos descem até o
   de baixo. Beco é o que sobra entre duas fileiras.

   EIXOS. x cresce para leste, morro acima; z cresce para o sul, ao longo da
   pista. `lado` 0 de um beco é encostado na fileira de baixo; 1, na de cima.
   Por dentro as cotas são relativas à entrada; tudo que sai daqui é ABSOLUTO.
   ================================================================ */

import { moveisDaFavela, caixaNoMundo, TIPOS } from './favelamoveis.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const suave = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* o mesmo gerador de js/paredes.js, que importa este arquivo */
function sorteio(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export const FAVELA = Object.freeze({
  NOME: 'MORRO DO VAGALUME',
  EIXO: { x: 440, z: 22 },                 // o ponto da pista que dá a cota zero
  Z0: -38, Z1: 88.4, MARGEM: 26,           // de muro a muro; além dele, a grota e o mato
  GROTA: 6,                                // a vala dos dois lados: sem ela o barranco vizinho passava por cima do muro
  PISTA: [12.6, 18],                       // a mistura só começa depois do platô da pista
  RECUO: 11.5,                             // nada construído mais perto do eixo
  TOPO: 25.2, PISO: 0.08, ANDAR: 2.9, LAJE: 0.16, ESP: 0.18,
});
const F = FAVELA, G = 5, T = F.TOPO;

/* onde a construção pode começar, por z: o x máximo a 11,5 m do eixo em 200 sementes */
const FRENTE = [[-60, 490.3], [-50, 486.3], [-45, 483.8], [-40, 481.3], [-35, 478.8], [-30, 476.3], [-25, 473.8], [-20, 471.3], [-15, 468.8], [-10, 466.3], [-5, 463.8],
  [0, 461], [5, 458.8], [10, 456.3], [15, 454.3], [20, 453], [25, 452.3], [30, 452.5], [35, 453.8], [40, 455.8], [45, 458], [50, 460.5], [55, 463.3], [60, 465.8], [65, 468.5],
  [70, 471.3], [75, 473.8], [80, 476.5], [85, 479.3], [90, 481.8], [110, 489.8]];
export function frenteEm(z) {
  let k = 1; while (k < FRENTE.length - 1 && FRENTE[k][0] < z) k++;
  const [za, xa] = FRENTE[k - 1], [zb, xb] = FRENTE[k];
  return xa + (xb - xa) * clamp((z - za) / (zb - za), 0, 1) + 0.6;
}

/* ---------------- o relevo ---------------- */
const NORTE = { 465: 0, 470: 4.2, 475: 4.2, 480: 8.4, 485: 8.4, 490: 12.6, 495: 12.6, 500: 16.8, 505: 16.8, 510: 21, 515: 21 };
const SUL = { 465: 2.1, 470: 2.1, 475: 6.3, 480: 6.3, 485: 10.5, 490: 10.5, 495: 14.7, 500: 14.7, 505: 18.9, 510: 18.9, 515: 23.1, 520: 23.1 };
/* Onde o morro começa em cada linha da grade: [até z, x]. Dali para a pista nenhum nó sobe.
   A grade é de 5 m, então um degrau de 4 a 12 m leva 5 m de rampa: ela fica DEBAIXO da
   primeira casa ou do arrimo. Com ela à mostra, a beira da estrada virava pirâmides. */
const PE_DO_MORRO = [[-35, 490], [-30, 485], [-15, 480], [-5, 475], [45, 455], [50, 470], [60, 475], [70, 480], [80, 485], [Infinity, 490]];
const peDoMorro = z => PE_DO_MORRO.find(p => z <= p[0])[1];
/* quatro nós de x = 470, por z, debaixo da viela da N2 e da casa S2.6: [mínimo, máximo] da cota.
   Onde a pista desce muito, a rampa que chega ao piso passava de 54° e segurava quem anda por
   cima dele (js/passo.js, o barranco); onde ela sobe muito, a terra entrava na casa */
const CALCO = { '-10': [-2.2, 4], '-5': [-2.2, 4], 55: [-0.6, 5.8], 60: [-0.6, 5.8] };
/* a mata atrás da mansão: um cocuruto só, fora do centro, que cai para os lados */
const mata = z => 5 + 10 * Math.exp(-(((z - 38) / 24) ** 2)) + 2.2 * Math.sin(z * 0.11 + 1) + 1.3 * Math.sin(z * 0.27);
/* cota dos nós da grade (múltiplos de 5), relativa à pista na entrada */
function no(x, z) {
  if (x <= 460) return 0;
  if (x >= 540) return T + mata(z) * (x === 545 ? 0.66 : x > 545 ? 1 : z < 10 || z > 40 ? 0.2 : 0);      // atrás da mansão a mata só sobe depois do muro
  if ((z === 20 || z === 25) && x <= 515) return x > 485 && x < 500 ? 10.5 : 0.42 * (x - 460);      // a escadaria (25 m), o adro da capela, e ela de novo até o alto
  if (z <= 20) return NORTE[x] ?? T;
  if (z >= 60 && x >= 485 && x <= 500) return 12.6;     // o campinho
  return SUL[x] ?? (z <= 50 ? T : 23.1);
}

export function criarFavela({ base, pista }) {
  const y0 = pista.em(F.EIXO.x, F.EIXO.z).y;
  function nivel(x, z) {
    const i = Math.floor(x / G) * G, j = Math.floor(z / G) * G, u = (x - i) / G, v = (z - j) / G;
    if (u === 0 && v === 0) return no(i, j);
    const a = no(i, j), d = no(i + G, j), b = no(i, j + G), c = no(i + G, j + G);
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  }
  const alem = z => Math.max(F.Z0 - z, z - F.Z1, 0);          // metros para fora do muro
  /* 0 a 1: quanto o morro manda no relevo dali */
  const peso = (x, z) => { const e = x < peDoMorro(z) || alem(z) >= F.MARGEM ? { d: 0 } : pista.em(x, z); return (e ? suave(e.d, F.PISTA[0], F.PISTA[1]) : 1) * (1 - suave(alem(z), 9, F.MARGEM)); };
  /* quanto cada NÓ da grade sobe além do relevo de antes; entre eles vale o triângulo da malha */
  const nos = new Map();
  const subidaDoNo = (x, z) => {
    if (x < peDoMorro(z) || alem(z) >= F.MARGEM) return x === 470 && CALCO[z] ? clamp(base(x, z) - y0, ...CALCO[z]) + y0 - base(x, z) : 0;
    const k = x * 4096 + z; if (nos.has(k)) return nos.get(k);
    const w = peso(x, z);
    const h = w > 0 ? (y0 + nivel(x, clamp(z, F.Z0, F.Z1)) - F.GROTA * suave(alem(z), 2, 9) - base(x, z)) * w : 0;
    nos.set(k, h); return h;
  };
  const subida = (x, z) => {
    if (x <= 450 || alem(z) >= F.MARGEM + G) return 0;
    const i = Math.floor(x / G) * G, j = Math.floor(z / G) * G, u = (x - i) / G, v = (z - j) / G;
    if (u === 0 && v === 0) return subidaDoNo(i, j);
    const d = subidaDoNo(i + G, j), b = subidaDoNo(i, j + G);
    if (u + v <= 1) { const a = subidaDoNo(i, j); return a + (d - a) * u + (b - a) * v; }
    const c = subidaDoNo(i + G, j + G); return c + (b - c) * (1 - u) + (d - c) * (1 - v);
  };
  const altura = (x, z) => base(x, z) + subida(x, z);
  /* a cor do pico nevado não vale no que o morro subiu, nem a do barranco na encosta que ele moldou: atrás da mansão o relevo
     de antes já era mais alto, e ali ele só cortou o talude. O nó ao lado conta: a rampa começa nele */
  const serra = (x, z) => Math.max(0, subida(x, z)), moldou = (x, z) => [[0, 0], [G, 0], [0, G], [0, -G]].some(([a, b]) => peso(x + a, z + b) > 0);
  const dentro = (x, z, folga = 0) => {
    if (x < 450 - folga || z < F.Z0 - 2 - folga || z > F.Z1 + 2 + folga) return false;
    const e = pista.em(x, z);
    return !e || e.d > F.RECUO - 1 - folga;
  };
  /* chão pelado, que js/faveladesenho.js pinta: uma faixa por metro de z, do fim do acostamento até a mata. Com faixa de
     5 m a curva da pista deixava 160 m² de mato em pé no cimento do largo */
  const nus = [], norte = F.Z0 - 0.1, sul = F.Z1, muros = [norte, sul - 0.3], faixa = (x0, x1, z0, z1) => ({ x0, x1, z0, z1 });
  /* o primeiro x a 5,2 m do eixo, do lado do morro: encosta no asfalto */
  const beira = z => { let x = 440; while (x < 500) { const e = pista.em(x, z); if (!e || (e.lado > 0 && e.d > 5.2)) break; x += 0.5; } return Math.max(445, x); };
  for (let z = norte, a = beira(z); z < sul; z += 1) {
    const z1 = Math.min(z + 1, sul), b = beira(z1), x0 = Math.max(a, b), q = nus[nus.length - 1]; a = b;
    if (q && q.x0 === x0) q.z1 = z1; else nus.push(faixa(x0, 537.4, z, z1));
  }
  for (const z of muros) nus.push(faixa(537.4, 539.6, z, z + 0.3));
  /* atrás da mansão e no muro da divisa, que segue até a borda do mapa: ali não se planta enfeite, mas o mato também não nasce */
  const fundos = [faixa(537.4, 539.6, norte, sul), ...muros.map(z => faixa(539.6, 549.8, z, z + 0.3))];
  return { FAVELA: F, y0, altura, serra, moldou, dentro, nus, fundos, pista };
}

/* ---------------- a planta ---------------- */
/* Os becos: um corredor de 2,1 m que anda encostado numa fileira ou na outra.
   `lados`: [a partir de z, lado]. Na troca os dois corredores se abrem 1 m para cada
   lado; entre eles sobram 0,4 m de parede, e é essa sobra que corta a visada (com os
   corredores encostados via-se 58 m por dentro da quina). */
const LARGO = 2.1, FOLGA = 0.2, QUINA = 1, LADO = [5.2, 7.7];
const BECOS = {
  N1: { xr: 465, y: 4.2, z0: -10, z1: 20, lados: [[-99, 1], [6.5, 0]] },
  N2: { xr: 475, y: 8.4, z0: -25, z1: 20, lados: [[-99, 1], [-12, 0], [6.5, 1]] },
  N3: { xr: 485, y: 12.6, z0: -37, z1: 19.8, lados: [[-99, 0], [-16, 1], [2, 0]] },
  N4: { xr: 495, y: 16.8, z0: -37, z1: 22.5, lados: [[-99, 1], [-20, 0], [-8, 1], [4.9, 0]] },
  N5: { xr: 505, y: 21, z0: -37, z1: 25.2, lados: [[-99, 0], [-24.2, 1], [-4, 0], [10, 1]] },
  S1: { xr: 460, y: 2.1, z0: 25, z1: 45, lados: [[-99, 0], [38.5, 1]] },
  S2: { xr: 470, y: 6.3, z0: 25, z1: 60, lados: [[-99, 1], [38.5, 0], [47.5, 1]] },
  S3: { xr: 480, y: 10.5, z0: 35.6, z1: 57.8, lados: [[-99, 1], [47.5, 0]] },
  S4: { xr: 490, y: 14.7, z0: 30.5, z1: 57, lados: [[-99, 1], [42, 0]] },
  S5: { xr: 500, y: 18.9, z0: 25.4, z1: 88, lados: [[-99, 0], [42, 1], [56, 0], [72, 1]] },
  S6: { xr: 510, y: 23.1, z0: 25.4, z1: 88, lados: [[-99, 1], [35.6, 0], [47.9, 1]] },
};
/* onde o beco sai no meio da escadaria [beco, z da boca], e onde a ponta dele é ladeira
   até o lugar em que dá [beco, z em que começa, z em que acaba, cota em que acaba] */
const BOCAS = [['N1', 20], ['N2', 20], ['N4', 20], ['N5', 20], ['S1', 25], ['S2', 25], ['S5', 25.4]];
const LADEIRAS = [['S3', 55, 60, 12.6], ['S4', 55, 60, 12.6]];
const ladoEm = (b, z) => { let l = 0; for (const [z0, v] of b.lados) if (z >= z0) l = v; return l; };
const meioDoBeco = (b, z) => b.xr + LADO[ladoEm(b, z)] + LARGO / 2;
/* as duas faces do beco no trecho [z0, z1]: na quina valem as duas aberturas */
function facesDoBeco(b, z0, z1) {
  let o = Infinity, l = -Infinity;
  for (const z of [z0 + 0.01, (z0 + z1) / 2, z1 - 0.01]) for (const dz of [-QUINA, 0, QUINA]) {
    const v = LADO[ladoEm(b, z + dz)];
    o = Math.min(o, v); l = Math.max(l, v + LARGO);
  }
  return [b.xr + o, b.xr + l];
}

/* As fileiras, de norte a sul: [z final, tipo]. Tipo: o número de andares, e
   'e' porta aberta · 'm' laje que se pisa, com mureta · 's' escada de fora até a
   laje · 'b' casa baixa, de frente para o beco de baixo · 'p' porta na ponta sul,
   longe da boca do beco · 'v' viela. */
const FILEIRAS = [
  { id: 'N1', xr: 465, a: 0, cima: 'N1', z: -10, casas: [[-7, '3'], [-4.2, '2'], [2.7, '3'], [5.3, 'v'], [12.4, '2'], [20, '2e']] },
  { id: 'N2', xr: 475, a: 4.2, baixo: 'N1', cima: 'N2', z: -25, casas: [[-19.5, '3'], [-13.2, '2'], [-9.3, '1e'], [-6.7, 'v'], [0.6, '1ms'], [7.7, '1me'], [13.8, '1m'], [20, '1m']] },
  { id: 'N3', xr: 485, a: 8.4, baixo: 'N2', cima: 'N3', z: -37, casas: [[-30.5, '2'], [-23.3, '1e'], [-20.7, 'v'], [-14.8, '3'], [-10.8, '2'], [-5, '2'], [0.8, '1me'], [5.3, '1m'], [10.8, '1m'], [16.4, '3']] },
  { id: 'N4', xr: 495, a: 12.6, baixo: 'N3', cima: 'N4', z: -37, casas: [[-29, '2'], [-21.2, '1me'], [-17.2, '1m'], [-11.3, '1m'], [-5.4, '1me'], [-2.8, 'v'], [3.8, '1m'], [9.6, '3'], [14.6, '2'], [19.6, '1e']] },
  { id: 'N5', xr: 505, a: 16.8, baixo: 'N4', cima: 'N5', z: -37, casas: [[-33.3, '1'], [-30.7, 'v'], [-23.2, '2'], [-18.8, '1m'], [-9.2, '1me'], [-5.2, '2'], [0.2, '1'], [5.95, '1e'], [11.2, '1'], [15.4, '2'], [19.6, '1']] },
  { id: 'N6', xr: 515, a: 21, baixo: 'N5', z: -25.2, casas: [[-18.5, '2'], [-14.7, 'v'], [-8.6, '1e'], [-2.8, '1'], [3, 'b'], [8.8, 'b'], [14, 'b'], [19.6, 'b'], [25.2, 'b']] },
  { id: 'S1', xr: 460, a: 0, cima: 'S1', z: 25, casas: [[32, '1ms'], [39.7, '1me'], [42.3, 'v'], [45, '2']] },
  { id: 'S2', xr: 470, a: 2.1, baixo: 'S1', cima: 'S2', z: 25, casas: [[30, '1m'], [32.6, 'v'], [37.3, '1ms'], [43, '1me'], [48.7, '1m'], [55.5, '3'], [60, '2e']] },
  { id: 'S3', xr: 480, a: 6.3, baixo: 'S2', cima: 'S3', z: 35.6, casas: [[39.7, '1'], [46.3, '2e'], [52.4, '2'], [55, 'v'], [59.8, '2'], [64.5, '1'], [71, '1e'], [80, '2']] },
  { id: 'S4', xr: 490, a: 10.5, baixo: 'S3', cima: 'S4', z: 25.4, casas: [[30.5, '2'], [35.6, '1e'], [40.8, '1'], [48.7, '2'], [51.3, 'v'], [57, '1']] },
  { id: 'S5', xr: 500, a: 14.7, baixo: 'S4', cima: 'S5', z: 25.4, casas: [[32.7, '1ep'], [35.3, 'v'], [43.2, '1ms'], [49, '1m'], [54.8, '1me'], [61, '2'], [67, '1'], [73.2, '2'], [81.7, '1'], [84.3, 'v'], [88, '1']] },
  { id: 'S6', xr: 510, a: 18.9, baixo: 'S5', cima: 'S6', z: 25.4, casas: [[33, '1'], [40.8, '1e'], [49, '1ms'], [57.2, '2'], [60.7, '1'], [63.3, 'v'], [70.8, '1e'], [79, '2'], [88, '1']] },
];
/* As da beira da estrada: [z de cada divisa], x do fundo e a altura que cada uma busca.
   A pista desce ou sobe até 5 m entre a entrada e as pontas, conforme a semente: o
   térreo delas é na calçada em frente, e o que muda é o número de andares. */
const RUA = [
  { z: [-37.8, -34.4, -31, -28.1, -25], x1: 484.8, topos: [8.5, 11.3, 14.2, 11.3] },
  { z: [-16, -13, -10], x1: 474.8, topos: [10, 7.1] },
  { z: [45, 48.4, 52, 55.5, 59], x1: 469.8, topos: [10.8, 5, 7.9, 10.2] },
  { z: [60, 66], x0: 472.6, x1: 479.8, topos: [12.1] },
  { z: [66, 69.8, 74.5, 77.4, 80], x1: 479.8, topos: [10.2, 13, 7.3, 13.1] },
];
/* fora de fileira: a de trás da capela, as de baixo do mirante e as do alto */
const AVULSAS = [
  { id: 'C1', x: [495.4, 500.2], z: [19.6, 25.4], a: 10.5, b: 16.8, cod: '1' },
  { id: 'M1', x: [512.3, 519.85], z: [-37.8, -31.5], a: 21, b: 25.2, cod: 'b' },
  { id: 'M2', x: [512.3, 519.85], z: [-31.5, -25.2], a: 21, b: 25.2, cod: 'b' },
  { id: 'P1', x: [517.3, 519.85], z: [36.6, 42.4], a: 23.1, b: 23.1, cod: '1' },             // barracos encostados no muro da mansão
  { id: 'P2', x: [517.3, 519.85], z: [42.4, 46.9], a: 23.1, b: 23.1, cod: '1' },
  { id: 'P3', x: [517.7, 520.4], z: [73.6, 78.2], a: 23.1, b: 23.1, cod: '1' },
  { id: 'S7.1', x: [522.8, 530.4], z: [50.4, 57], a: 23.1, b: 23.1, cod: '2' },
  { id: 'S7.2', x: [522.4, 530.4], z: [57, 63.4], a: 23.1, b: 23.1, cod: '1e' },
  { id: 'S7.3', x: [519.7, 532.9], z: [63.4, 70.2], a: 23.1, b: 23.1, cod: '2' },
  { id: 'S7.4', x: [522.4, 530.4], z: [70.2, 77.4], a: 23.1, b: 23.1, cod: '1' },
  { id: 'S7.5', x: [524.2, 529.6], z: [81.2, 88], a: 23.1, b: 23.1, cod: '2' },
  { id: 'S7.6', x: [529.6, 535], z: [82.4, 88], a: 23.1, b: 23.1, cod: '1' },
];

/* ---------------- a obra: o que todas as partes usam ----------------
   Cota relativa à entrada para dentro; `y0 +` só na hora de guardar. */
function abrirObra(fav, heightAt) {
  const y0 = fav.y0, pecas = [], pisos = [], telhados = [], nos = [], arestas = [], cobertos = [];
  const chao = (x, z) => heightAt(x, z) - y0;
  /* o que se pisa ao ar livre: o relevo, ou o aterro e os degraus que o cobrem */
  const solo = (x, z) => cobertos.reduce((y, q) => (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 ? Math.max(y, q.em ? q.em(z) : q.y) : y), chao(x, z));
  let dona = null;                         // a casa que está sendo levantada: vai em `casa` de cada peça
  const caixa = (x0, x1, a, b, z0, z1, parte, extra) => {
    if (x1 - x0 < 1e-3 || b - a < 1e-3 || z1 - z0 < 1e-3) return;
    pecas.push({ x0, x1, y0: y0 + a, y1: y0 + b, z0, z1, parte, ...(dona === null ? null : { casa: dona }), ...extra });
  };
  /* ---- o grafo dos caminhos ---- */
  const achado = new Map();
  const ponto = (x, z, y = solo(x, z)) => {
    const k = `${Math.round(x * 10)},${Math.round(z * 10)},${Math.round(y * 2)}`;
    if (!achado.has(k)) { achado.set(k, nos.length); nos.push({ x, y: y0 + y, z }); }
    return achado.get(k);
  };
  const liga = (a, b, tipo) => { if (a !== b && !arestas.some(e => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a))) arestas.push([a, b, tipo]); return b; };
  const trilha = (tipo, ...ps) => ps.reduce((a, b) => liga(a, b, tipo));
  /* laje fina: segura bala e vista; o corpo pisa no piso dela e não esbarra na borda */
  const fina = (x0, x1, a, b, z0, z1, parte) => caixa(x0, x1, a, b, z0, z1, parte, { noCollide: true });
  const piso = (x0, x1, z0, z1, y) => pisos.push({ x0, x1, z0, z1, y: y0 + y });
  const teto = (x0, x1, z0, z1, y) => telhados.push({ x0, x1, z0, z1, y: y0 + y });
  const medir = (x0, x1, z0, z1, f, de = chao) => {
    let m = f === Math.min ? Infinity : -Infinity;
    const nx = Math.ceil((x1 - x0) / 0.5) || 1, nz = Math.ceil((z1 - z0) / 0.5) || 1;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) m = f(m, de(x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz));
    return m;
  };
  const fundo = (x0, x1, z0, z1) => medir(x0, x1, z0, z1, Math.min) - 0.3;      // o pé da fundação
  const cume = (x0, x1, z0, z1) => medir(x0, x1, z0, z1, Math.max);
  const rente = (x0, x1, z0, z1) => medir(x0, x1, z0, z1, Math.max, solo);
  const calcada = (x0, z0, z1) => rente(x0 - 0.6, x0, z0, z1);      // a cota do que passa em frente a esta parede
  /* a do meio dela: o terraço do vizinho ou a ponta do talude não puxam o térreo para 2 a 6 m acima da rua */
  const passeio = (x0, z0, z1) => Array.from({ length: 11 }, (_, k) => solo(x0 - 0.3, z0 + (z1 - z0) * (k + 1) / 12)).sort((p, q) => p - q)[5];
  /* chão cheio por baixo: onde a grade de 5 m não consegue pôr o relevo na cota */
  const aterro = (x0, x1, z0, z1, y) => { caixa(x0, x1, fundo(x0, x1, z0, z1), y, z0, z1, 'aterro'); piso(x0, x1, z0, z1, y); cobertos.push({ x0, x1, z0, z1, y }); };
  /* parede com vãos: `eixo` é o do comprimento, `fixo` o centro da espessura */
  const parede = (eixo, a0, a1, fixo, u0, u1, vaos = [], esp = F.ESP, parte = 'parede') => {
    const pc = (a, b, u, v) => (eixo === 'x' ? caixa(a, b, u, v, fixo - esp / 2, fixo + esp / 2, parte) : caixa(fixo - esp / 2, fixo + esp / 2, u, v, a, b, parte));
    let a = a0;
    for (const v of vaos) { pc(a, v.a, u0, u1); pc(v.a, v.b, u0, v.y0); pc(v.a, v.b, v.y1, u1); a = v.b; }
    pc(a, a1, u0, u1);
  };
  /* Escada: rampa para o pé, degraus para a bala e o olho. O corpo não sente o degrau:
     `passo.livre` olha 3 m à frente na cota de quem anda, e caixa maciça ali é parede
     que ninguém sobe. `sobe` é a face para onde se sobe; `base` a faz maciça até lá
     (sem ela é laje solta); `guarda` fecha, só para o corpo, os lados por onde se
     entraria debaixo dela, e `fecha`, a ponta alta. O patamar no fim é plano: quem
     chega já está na cota de cima antes de encostar no que vem depois. */
  const escada = ({ x0, x1, z0, z1 }, sobe, a, b, { base = null, guarda = '', patamar = 1.05, fecha = false } = {}) => {
    const emX = sobe === 'L' || sobe === 'O', mais = sobe === 'L' || sobe === 'S', p = emX ? x0 : z0, q = emX ? x1 : z1;
    const r0 = mais ? p : p + patamar, r1 = mais ? q - patamar : q, h0 = mais ? a : b, h1 = mais ? b : a;
    const fatia = (u, v, ya, yb, parte, extra) => (emX ? caixa(u, v, ya, yb, z0, z1, parte, extra) : caixa(x0, x1, ya, yb, u, v, parte, extra));
    const no = (u, y) => (emX ? ponto(u, (z0 + z1) / 2, y) : ponto((x0 + x1) / 2, u, y));
    pisos.push({ x0: emX ? r0 : x0, x1: emX ? r1 : x1, z0: emX ? z0 : r0, z1: emX ? z1 : r1, ramp: true, axis: emX ? 'x' : 'z', y0: y0 + h0, y1: y0 + h1 });
    if (emX) piso(mais ? r1 : p, mais ? q : r0, z0, z1, b); else piso(x0, x1, mais ? r1 : p, mais ? q : r0, b);
    const n = Math.max(3, Math.round((b - a) / 0.37)), nc = { noCollide: true }, L = r1 - r0, em = k => h0 + (h1 - h0) * k / n;
    // no desenho cada caixa vira dois degraus, o de trás meio espelho acima (js/favelaparede.js): um quarto acima do pé da rampa, o corpo anda no meio dos dois
    for (let i = 0; i < n; i++) { const y = Math.min(em(i), em(i + 1)) + (b - a) / n / 4; fatia(r0 + L * i / n, r0 + L * (i + 1) / n, base === null ? y - 0.2 : base, y, 'degrau', nc); }
    fatia(mais ? r1 : p, mais ? q : r0, base === null ? b - 0.16 : base, b, base === null ? 'passarela' : 'degrau', nc);
    for (const f of guarda) {                // no lado de fora da faixa, com o topo rente à rampa
      const d = { L: [x1, x1 + 0.08], O: [x0 - 0.08, x0], N: [z0 - 0.08, z0], S: [z1, z1 + 0.08] }[f];
      const g = (u, v, y) => (emX ? caixa(u, v, base, y, d[0], d[1], 'vao', { noBullet: true }) : caixa(d[0], d[1], base, y, u, v, 'vao', { noBullet: true }));
      for (let i = 0, k; i < n; i = k) { k = Math.min(n, i + (i ? 3 : 2)); g(r0 + L * i / n, r0 + L * k / n, Math.min(em(i), em(k))); }
      g(mais ? r1 : p, mais ? q : r0, b - 0.02);
    }
    if (fecha) { const u = mais ? q : p - 0.1; fatia(u, u + 0.1, base, b - 0.2, 'parede'); }
    const pe = mais ? p - 0.65 : q + 0.65, aoPe = emX ? solo(pe, (z0 + z1) / 2) : solo((x0 + x1) / 2, pe);
    return { get pe() { return no(pe, Math.abs(aoPe - a) < 0.9 ? aoPe : a); }, get topo() { return no(mais ? q - patamar / 2 : p + patamar / 2, b); } };
  };
  /* um passo do lado de fora da porta: o corpo sobe nele antes de encostar na fundação */
  const soleira = (x0, x1, z0, z1, y) => { piso(x0, x1, z0, z1, y); fina(x0, x1, Math.min(y - 0.12, fundo(x0, x1, z0, z1)), y, z0, z1, 'soleira'); };

  /* onde a rota entra ou sai de cada beco; `rotas` liga as paradas em ordem de z */
  const paradas = Object.fromEntries(Object.keys(BECOS).map(k => [k, new Set()]));
  const noBeco = (id, z) => { paradas[id].add(z); return ponto(meioDoBeco(BECOS[id], z), z); };

  return { fav, y0, chao, pecas, pisos, telhados, nos, arestas, paradas, caixa, fina, piso, teto, fundo, cume, calcada, passeio, rente, cobertos, aterro, parede, escada, soleira, ponto, liga, trilha, noBeco,
    sob(id, fn) { const antes = dona; dona = id; const r = fn(); dona = antes; return r; } };
}
/* vão ou janela, na cota do mundo. Faces: N = −z, S = +z, L = +x (morro acima), O = −x (vista da pista) */
const vao = (O, face, a, b, y, h) => (face === 'N' || face === 'S' ? { face, x0: a, x1: b, y0: O.y0 + y, y1: O.y0 + y + h } : { face, z0: a, z1: b, y0: O.y0 + y, y1: O.y0 + y + h });

/* ---------------- o casario ---------------- */
function levantarCasas(O) {
  const dado = sorteio(0xFA7E1A), casas = [], porId = new Map(), vielas = [];
  /* janelas de uma face, uma a cada ~2,6 m, com falhas */
  const janelas = (c, face, a, b, y) => {
    const n = Math.floor((b - a) / 2.6), passo = (b - a) / Math.max(1, n);
    for (let i = 0; i < n; i++) {
      if (dado() < 0.2) continue;
      const m = a + passo * (i + 0.5), w = 0.45 + dado() * 0.3, q = vao(O, face, m - w, m + w, y + 1, 1.15);
      if (emFrente(c, face, m - w, m + w) < y + 0.9 && !c.portas.some(p => cruzam(p, q))) c.janelas.push(q);
    }
  };
  /* a cota do que passa rente a este trecho da parede, e a porta de enfeite. Ela é no chão em frente dela, e não na cota
     do andar: na rua a calçada desce ao longo da casa e a porta ficava até 1,4 m no alto. Sem chão até 2 m abaixo do
     andar é vão no vazio, e o desenho faz dele janela */
  const emFrente = (c, face, a, b) => (face === 'L' ? O.rente(c.x1, c.x1 + 0.5, a, b) : face === 'O' ? O.rente(c.x0 - 0.5, c.x0, a, b) : face === 'N' ? O.rente(a, b, c.z0 - 0.5, c.z0) : O.rente(a, b, c.z1, c.z1 + 0.5));
  const cruzam = (p, q) => p.face === q.face && p.y0 < q.y1 && p.y1 > q.y0 && (p.z0 === undefined ? p.x0 < q.x1 && p.x1 > q.x0 : p.z0 < q.z1 && p.z1 > q.z0);
  const portinha = (c, face, zc, w, y, h) => {
    const g = emFrente(c, face, zc - w, zc + w), r = Math.max(g, y - g > 2 ? y : Math.min(y, g + F.PISO)), p = vao(O, face, zc - w, zc + w, r, h);
    if (O.y0 + r + h < c.laje && !c.janelas.some(q => cruzam(p, q))) c.portas.push(p);
  };
  function casa({ id, x0, x1, z0, z1, a, b, cod, cima = null, livres = { N: true, S: true }, uso = 'casa', rua = false, topo: busca = null }) {
    if (rua) a = busca ? O.passeio(x0, z0, z1) : O.calcada(x0, z0, z1);
    if (busca) { b = a; cod = String(Math.max(1, Math.round((busca - a) / F.ANDAR))); }
    const baixa = cod === 'b', n = baixa ? 1 : parseInt(cod, 10), entravel = cod.includes('e'), temEscada = cod.includes('s');
    const yF = (baixa ? a : b) + F.PISO, topo = yF + F.ANDAR * n, base = O.fundo(x0, x1, z0, z1), L = z1 - z0, e = F.ESP / 2;
    const c = { id, x0, x1, z0, z1, y0: O.y0 + yF, yBase: O.y0 + base, andares: [], laje: O.y0 + topo, porta: null, portas: [], janelas: [],
      entravel, pisavel: cod.includes('m'), uso, livres, semente: Math.floor(dado() * 0xffffffff) >>> 0 };
    const fundos = !baixa && b - a > 2.6, k0 = Math.max(1, Math.round((b - a) / F.ANDAR));      // os andares dos fundos, com porta para o beco de baixo ou para a rua
    if (fundos) for (let k = 0; k < k0; k++) c.andares.push({ y0: O.y0 + a + F.PISO + (b - a) * k / k0, y1: O.y0 + a + F.PISO + (b - a) * (k + 1) / k0 });
    for (let k = 0; k < n; k++) c.andares.push({ y0: O.y0 + yF + F.ANDAR * k, y1: O.y0 + yF + F.ANDAR * (k + 1) });
    const xv = temEscada ? x1 - 1.2 : x1;
    if (entravel) {
      O.caixa(x0, x1, base, yF, z0, z1, 'fundacao'); O.piso(x0, x1, z0, z1, yF);
      const h1 = yF + F.ANDAR - F.LAJE, aoSul = cod.includes('p'), zp = aoSul ? z1 - 1.9 : z0 + 0.55, zj = aoSul ? z0 + 0.65 : z1 - 1.75, zm = (z0 + z1) / 2;
      const jan = L > 6 ? [[z0 + L * 0.2 - 0.1, z0 + L * 0.2 + 1.3], [z1 - L * 0.2 - 1.3, z1 - L * 0.2 + 0.1]] : [[zm - 0.75, zm + 0.75]];
      O.parede('z', z0, z1, x0 + e, yF, h1, jan.map(([p, q]) => ({ a: p, b: q, y0: yF + 0.95, y1: yF + 2.1 })));
      for (const [p, q] of jan) c.janelas.push(vao(O, 'O', p, q, yF + 0.95, 1.15));
      const frente = [{ a: zp, b: zp + 1.35, y0: yF, y1: yF + 2.15 }];
      if (L > 4.6) { frente.push({ a: zj, b: zj + 1.1, y0: yF + 1, y1: yF + 2.1 }); c.janelas.push(vao(O, 'L', zj, zj + 1.1, yF + 1, 1.1)); }
      O.parede('z', z0, z1, x1 - e, yF, h1, frente.sort((p, q) => p.a - q.a));
      for (const z of [z0 + e, z1 - e]) O.parede('x', x0 + F.ESP, x1 - F.ESP, z, yF, h1);
      const xm = x1 - x0 > 7 ? x0 + (x1 - x0) * 0.48 : null;  // casa funda: a parede do meio dá o segundo cômodo
      if (xm) O.parede('z', z0 + F.ESP, z1 - F.ESP, xm, yF, h1, [{ a: z1 - 1.85, b: z1 - 0.5, y0: yF, y1: yF + 2.15 }], 0.14);
      O.fina(x0, x1, h1, yF + F.ANDAR, z0, z1, 'laje');
      if (n > 1) O.caixa(x0, x1, yF + F.ANDAR, topo, z0, z1, 'casa');
      c.porta = vao(O, 'L', zp, zp + 1.35, yF, 2.15);
      const zc = zp + 0.675;
      c.fora = cima && zc < BECOS[cima].z1 ? O.noBeco(cima, zc) : O.ponto(x1 + 1.2, zc);
      c.sala = O.trilha('chao', c.fora, O.ponto(x1 - 1.35, zc, yF), O.ponto(xm ? (xm + x1) / 2 : (x0 + x1) / 2, zm + 0.3, yF));
      if (xm) c.quarto = O.trilha('chao', c.sala, O.ponto(xm + 0.95, z1 - 1.175, yF), O.ponto(xm - 0.95, z1 - 1.175, yF), O.ponto((x0 + xm) / 2, zm, yF));
    } else {
      O.caixa(x0, xv, base, topo, z0, z1, 'casa');
      if (cima && !temEscada) { const zc = z0 + 1.2 + dado() * Math.max(0, L - 2.4); portinha(c, 'L', zc, 0.5, yF, 2.1); }
    }
    if (fundos || baixa || busca) { const zc = z0 + 1 + dado() * Math.max(0, L - 2); portinha(c, 'O', zc, 0.45, a + F.PISO, 2.05); }
    for (const q of c.andares) {
      const y = q.y0 - O.y0, terreo = Math.abs(y - yF) < 0.01;
      if (!(entravel && terreo)) janelas(c, 'O', z0 + 0.3, z1 - 0.3, y);
      if (y > yF + 0.1) janelas(c, 'L', z0 + 0.3, z1 - 0.3, y);
      if (livres.N && !(entravel && terreo)) janelas(c, 'N', x0 + 0.5, xv - 0.5, y);
      if (livres.S && !(entravel && terreo)) janelas(c, 'S', x0 + 0.5, xv - 0.5, y);
    }
    O.piso(x0, xv, z0, z1, topo);
    if (c.pisavel) c.telha = { x0, x1: xv, z0, z1, y: topo, vaos: [] };
    if (temEscada) {                        // sobe para o sul, encostada na parede do beco; o patamar entrega na laje
      const q = { x0: xv, x1, z0: z1 - Math.min(6, L), z1 }, r = O.escada(q, 'S', O.rente(xv, x1, q.z0 - 0.6, q.z0 - 0.1), topo, { base, guarda: 'L', patamar: 1.15, fecha: true });
      c.telha.vaos.push(['L', z1 - 1.25, z1]); c.escada = q;
      O.trilha('escada', O.noBeco(cima, q.z0 - 0.65), r.pe, r.topo, O.ponto(xv - 0.9, z1 - 0.575, topo));
    }
    casas.push(c); porId.set(id, c);
    return c;
  }

  for (const f of FILEIRAS) {
    const cima = f.cima && BECOS[f.cima], baixo = f.baixo && BECOS[f.baixo], b = cima ? cima.y : T;
    let z = f.z, i = 0;
    f.casas.forEach(([zf, cod], k) => {
      const z0 = z, z1 = z = zf;
      if (cod === 'v') { vielas.push({ f, z0, z1, zc: (z0 + z1) / 2, x0: f.xr, x1: f.xr + 5, a: f.a, b }); return; }
      if (cod === '-') return;
      let x0 = baixo ? (z0 > baixo.z0 - 0.1 ? facesDoBeco(baixo, z0, z1)[1] : f.xr - FOLGA) : f.xr - 0.6;
      let x1 = cima ? facesDoBeco(cima, z0, z1)[0] : f.xr + (cod === 'b' ? 4.85 : 5.4);
      if (f.id === 'S5' && z0 > 57) x0 = f.xr - FOLGA;                            // a parede do campinho
      if (f.id === 'S4' && !i) x1 = f.xr + 9.8;                                   // fecha a ponta do beco
      x0 = Math.max(x0, frenteEm(z0), frenteEm(z1));
      const viz = d => { const v = f.casas[k + d]; return !v || v[1] === 'v' || v[1] === '-'; };
      const id = `${f.id}.${++i}`;
      O.sob(id, () => casa({ id, x0, x1, z0, z1, a: f.a, b: f.id === 'S3' && z0 > 59 ? 12.6 : b, cod, cima: f.cima, livres: { N: viz(-1), S: viz(1) }, rua: !f.baixo }));
    });
  }
  for (const v of AVULSAS) O.sob(v.id, () => casa({ id: v.id, x0: Math.max(v.x[0], frenteEm(v.z[0]), frenteEm(v.z[1])), x1: v.x[1], z0: v.z[0], z1: v.z[1], a: v.a, b: v.b, cod: v.cod }));
  let r = 0;
  for (const q of RUA) q.topos.forEach((topo, i) => { const id = `R${++r}`, z0 = q.z[i], z1 = q.z[i + 1]; O.sob(id, () => casa({ id, x0: q.x0 || Math.max(frenteEm(z0), frenteEm(z1)), x1: q.x1, z0, z1, rua: true, topo })); });
  const de = id => { const c = porId.get(id); if (!c) throw new Error(`favela: a casa ${id} não existe`); return c; };
  return { casas, vielas, casa, de };
}

/* ---------------- os arrimos: onde o morro encosta na rua sem casa na frente ----------------
   Terraço cheio, com a face no recuo da pista em trechos de 2 a 3 m, parapeito e
   contrafortes, sempre pelo menos 1,3 m acima da calçada. O do campinho é alto: até a
   metade ele engrossa (`pe`: quanto) e o contraforte para ali, senão ele corta ao meio,
   para quem passa na pista, o mural que está pintado na metade de cima. */
const ARRIMOS = [
  { z: [-25, -16], n: 3, x1: 474.8, topo: 4.2, pe: 0, pele: 'pedra' },
  { z: [59, 66], n: 3, x1: 472.6, topo: 3.2, pe: 0, pele: 'pedra' },
  { z: [80, 88.1], n: 3, x1: 490.2, topo: 12.6, pe: 0.4, pele: 'concreto' },
];
function erguerArrimos(O) {
  const lista = [];
  for (const { z: [za, zb], n, x1, topo: quer, pele, pe } of ARRIMOS) {
    const partes = Array.from({ length: n }, (_, i) => { const z0 = za + (zb - za) * i / n, z1 = za + (zb - za) * (i + 1) / n, xf = Math.max(frenteEm(z0), frenteEm(z1)); return { z0, z1, xf, rua: O.calcada(xf, z0, z1) }; });
    const topo = Math.max(quer, ...partes.map(p => Math.max(p.rua + 1.3, O.cume(p.xf, x1, p.z0, p.z1))));      // acima da calçada e da terra que ele segura
    partes.forEach(({ z0, z1, xf, rua }, i) => {
      const x0 = xf + pe, base = O.fundo(xf - 0.6, xf + 1, z0, z1), h = rua + (topo - rua) * 0.5;
      const muro = (x, xx, a, b) => { O.caixa(x, xx, a, b, z0, z1, 'arrimo', { pele }); lista.push({ face: 'O', x, z0, z1, y0: O.y0 + a, y1: O.y0 + b, pele }); };
      if (pe) muro(xf, x0, base, h);
      muro(x0, x0 + 0.3, base, topo + 0.95); if (x1 - x0 > 0.5) O.aterro(x0 + 0.3, x1, z0, z1, topo);
      for (const zc of i === n - 1 ? [z0 + 0.3, z1 - 0.3] : [z0 + 0.3]) {                           // o contraforte
        O.caixa(xf - 0.45, x0, base, pe ? h : topo - 0.35, zc - 0.25, zc + 0.25, 'contraforte', { pele });
      }
    });
  }
  const canto = [475.05, 476.1, -26.1, -25];     // entre a casa R4 e o terraço
  O.caixa(canto[0], canto[1], O.fundo(...canto), O.cume(...canto) + 0.8, canto[2], canto[3], 'arrimo', { pele: 'pedra' });
  O.aterro(472.7, 475, -10, 0, 4.2);             // a ponta norte do beco N1: ali o relevo ainda está subindo
  return lista;
}

/* ---------------- as bocas dos becos na escadaria ----------------
   A escadaria é a rampa do relevo, e a grade de 5 m não sabe parar a rampa na parede: a
   terra entra no beco plano em cunha, até 2 m de altura no lado de cima. Degraus de parede
   a parede a cobrem. O pé sobe por uma rampa no meio dos que se veem, dois por caixa e um
   antes da primeira (js/favelaparede.js), e chega 10 cm abaixo do último: do lado de baixo
   da boca, a soleira já é o degrau mais alto que se sobe andando. */
function degrausDasBocas(O) {
  const nc = { noCollide: true };
  const rampa = (x0, x1, a, b, ya, yb) => { O.pisos.push({ x0, x1, z0: a, z1: b, ramp: true, axis: 'z', y0: O.y0 + ya, y1: O.y0 + yb }); O.cobertos.push({ x0, x1, z0: a, z1: b, em: z => ya + (yb - ya) * (z - a) / (b - a) }); };
  const plano = (x0, x1, a, b, y) => { O.piso(x0, x1, a, b, y); O.cobertos.push({ x0, x1, z0: a, z1: b, y }); };
  /* do beco N3 ao adro, 2,1 m abaixo: degraus largos ao lado da capela, estreitos entre as casas */
  for (let k = 0; k < 6; k++) {
    const fora = k > 1, a = fora ? 16.4 + 0.9 * (k - 2) : 15 + 0.7 * k, b = a + (fora ? 0.9 : 0.7), x0 = fora ? 486.1 : 490.2;
    O.caixa(x0, 492.3, O.fundo(x0, 492.3, a, b), O.cume(x0, 492.3, a, a), a, b, 'degrau', nc);
  }
  plano(490.2, 492.3, 15, 15.7, 12.6); rampa(486.1, 492.3, 15.7, 20.3, 12.57, 10.63);
  const adro = { id: 'N3', x0: 490.2, x1: 492.3, z0: 15, z1: 20, y0: O.y0 + BECOS.N3.y, y1: O.y0 + 10.5 };
  return [adro, ...BOCAS.map(([id, z]) => {
    const { y } = BECOS[id], s = z > 22 ? 1 : -1, xm = meioDoBeco(BECOS[id], z), x0 = xm - LARGO / 2, x1 = xm + LARGO / 2;
    const cunha = d => O.cume(x0, x1, z + s * d, z + s * d) - y, entre = (d, e) => (s > 0 ? [z + d, z + e] : [z - e, z - d]);       // d: metros beco adentro
    const H = cunha(0); let alto = 0; while (cunha(alto + 0.1) > H - 0.02) alto += 0.1;       // o trecho em que a cunha não desce
    let fim = alto; while (cunha(fim) > 0.02) fim += 0.1;
    if (alto < 0.3) alto = 0;
    const n = Math.round(H / 0.34), passo = (fim - alto) / n, cai = cunha(alto + passo) / (fim - alto - passo);
    for (let k = 0; k < n; k++) {
      const d = k === n - 1 ? 0 : fim - passo * (k + 1), [a, b] = entre(d, fim - passo * k);
      O.caixa(x0, x1, O.fundo(x0, x1, a, b), y + cunha(d), a, b, 'degrau', nc);
    }
    const pe = fim + passo / 2, em = H - 0.1, raso = pe - em / cai + passo / 4, base = cai * passo / 4;
    rampa(x0, x1, ...entre(raso, pe), y + (s > 0 ? em : base), y + (s > 0 ? base : em)); plano(x0, x1, ...entre(0, raso), y + em);
    if (id === 'S1') { plano(x0 - 1.2, x0, ...entre(0, raso), y + em); O.caixa(x0 - 1.2, x0, O.fundo(x0 - 1.2, x0, z, z + 1), y + H, z, z + 1, 'degrau', nc); }       // o pé da escada da S1.1
    const [z0, z1] = entre(0, fim);
    return { id, x0, x1, z0, z1, y0: O.y0 + y, y1: O.y0 + y + H };
  })];
}

/* ---------------- as lajes: passarela por cima do beco, escada na fachada, prancha ---------------- */
function ligarLajes(O, C) {
  /* Da laje de uma fileira à da de cima: passarela sobre o beco e, na parede da casa
     da frente, a escada que sobe os 4,2 m. `z` é o meio da passarela, `dir` o lado
     para onde se sobe. 2,8 m livres embaixo. */
  function subida(deLaje, paraLaje, z, dir) {
    const A = C.de(deLaje).telha, B = C.de(paraLaje).telha, xf = B.x0, zi = z + dir * 0.6, zt = zi + dir * 5, zl = zt + dir * 1.2;
    O.fina(A.x1, xf, A.y - 0.14, A.y, z - 0.6, z + 0.6, 'passarela'); O.piso(A.x1 - 0.1, xf, z - 0.6, z + 0.6, A.y); O.teto(A.x1, xf, z - 0.6, z + 0.6, A.y);
    const [p, q] = dir > 0 ? [zt, zl] : [zl, zt], r = O.escada({ x0: xf - 1.15, x1: xf + 0.1, z0: Math.min(zi, zl), z1: Math.max(zi, zl) }, dir > 0 ? 'S' : 'N', A.y, B.y, { patamar: 1.2 });
    A.vaos.push(['L', z - 0.6, z + 0.6]); B.vaos.push(['O', p, q]);
    O.trilha('laje', O.ponto(A.x1 - 0.9, z, A.y), O.ponto(xf - 0.575, z, A.y), r.topo, O.ponto(B.x0 + 0.9, (p + q) / 2, B.y));
  }
  /* de laje a laje da mesma fileira, por cima da viela */
  function prancha(a, b, x) {
    const A = C.de(a).telha, B = C.de(b).telha;
    O.fina(x - 0.6, x + 0.6, A.y - 0.1, A.y, A.z1 - 0.1, B.z0 + 0.1, 'prancha'); O.piso(x - 0.6, x + 0.6, A.z1 - 0.2, B.z0 + 0.2, A.y); O.teto(x - 0.6, x + 0.6, A.z1, B.z0, A.y);
    A.vaos.push(['S', x - 0.6, x + 0.6]); B.vaos.push(['N', x - 0.6, x + 0.6]);
    O.trilha('laje', O.ponto(x, A.z1 - 0.9, A.y), O.ponto(x, B.z0 + 0.9, B.y));
  }
  subida('N2.6', 'N3.8', 13, -1);
  subida('N3.6', 'N4.6', -3.2, 1);
  subida('N4.2', 'N5.3', -28, 1);
  prancha('N4.5', 'N4.6', 499);
  prancha('S2.1', 'S2.2', 471.5);
  /* a ponte de zinco sobre a escadaria: das lajes do sul às do norte, 2,1 m acima */
  { const A = C.de('S2.1').telha, B = C.de('N2.7').telha, x = 475;
    O.escada({ x0: x - 0.65, x1: x + 0.65, z0: 19.95, z1: 25.05 }, 'N', A.y, B.y, { patamar: 1.35 }); O.teto(x - 0.65, x + 0.65, 20, 25, B.y);
    A.vaos.push(['N', x - 0.65, x + 0.65]); B.vaos.push(['S', x - 0.65, x + 0.65]);
    O.trilha('laje', O.ponto(x, 25.9, A.y), O.ponto(x, 20.65, B.y), O.ponto(x, 19.1, B.y)); }
  /* a última: da laje da N5 ao talude da viela da N6, com o vão debaixo dela cheio */
  { const A = C.de('N5.4').telha, y = A.y, x1 = 515 + (y - 21) / 0.84;
    O.fina(A.x1, 515, y - 0.14, y, -18.4, -17.2, 'passarela'); O.caixa(515, x1, O.fundo(515, x1, -18.4, -17.2), y, -18.4, -17.2, 'passarela');
    O.piso(A.x1 - 0.1, x1 + 0.4, -18.4, -17.2, y); O.teto(A.x1, x1, -18.4, -17.2, y);
    A.vaos.push(['L', -18.4, -17.2]);
    O.trilha('laje', O.ponto(A.x1 - 0.9, -17.8, y), O.ponto(x1 - 0.3, -17.8, y), O.ponto(522.2, -17, T)); }

  /* mureta de 0,9 m em toda borda de laje que se pisa, menos onde alguém chega e onde
     a laje do vizinho continua */
  const mureta = 0.9, e = 0.14;
  const vizinhas = C.casas.filter(c => c.telha);
  for (const c of vizinhas) O.sob(c.id, () => {
    const t = c.telha, { x0, x1, z0, z1, y } = t;
    const cobre = (face, a, b) => {          // tira da borda o que já é passagem, vizinho no mesmo nível ou parede mais alta
      const furos = t.vaos.filter(v => v[0] === face).map(v => [v[1], v[2]]);
      for (const o of C.casas) {
        if (o === c || (o.telha ? o.telha.y : o.laje - O.y0) < y - 0.1) continue;
        const ox1 = o.telha ? o.telha.x1 : o.x1;
        if (face === 'N' && Math.abs(o.z1 - z0) < 0.05) furos.push([o.x0, ox1]);
        if (face === 'S' && Math.abs(o.z0 - z1) < 0.05) furos.push([o.x0, ox1]);
      }
      furos.sort((p, q) => p[0] - q[0]);
      let u = a; const out = [];
      for (const [p, q] of furos) { if (p > u + 0.25) out.push([u, Math.min(p, b)]); u = Math.max(u, q); }
      if (b > u + 0.25) out.push([u, b]);
      return out;
    };
    for (const [a, b] of cobre('O', z0, z1)) O.caixa(x0, x0 + e, y, y + mureta, a, b, 'mureta');
    for (const [a, b] of cobre('L', z0, z1)) O.caixa(x1 - e, x1, y, y + mureta, a, b, 'mureta');
    for (const [a, b] of cobre('N', x0 + e, x1 - e)) O.caixa(a, b, y, y + mureta, z0, z0 + e, 'mureta');
    for (const [a, b] of cobre('S', x0 + e, x1 - e)) O.caixa(a, b, y, y + mureta, z1 - e, z1, 'mureta');
  });
  /* a rota anda de laje em laje: liga os pontos de cada uma ao meio dela, e o meio ao da vizinha */
  for (const c of vizinhas) {
    const t = c.telha, y = O.y0 + t.y, xm = (t.x0 + t.x1) / 2, zm = (t.z0 + t.z1) / 2;
    const meio = c.meio = O.ponto(xm, zm, t.y);
    O.nos.forEach((p, i) => { if (i !== meio && Math.abs(p.y - y) < 0.05 && p.x > t.x0 && p.x < t.x1 && p.z > t.z0 && p.z < t.z1) O.liga(i, meio, 'laje'); });
  }
  for (const c of vizinhas) for (const o of vizinhas) if (Math.abs(o.telha.z0 - c.telha.z1) < 0.05 && Math.abs(o.telha.y - c.telha.y) < 0.05) O.liga(c.meio, o.meio, 'laje');
}

/* ---------------- os lugares: largo, bar, mototáxi, praça, capela, campinho, mirante ---------------- */
function fazerLugares(O, C) {
  const { caixa, fina, piso, teto, parede, soleira, ponto, trilha } = O, marcos = {}, frades = [];
  const frade = (x, z) => { const y = O.chao(x, z); caixa(x - 0.15, x + 0.15, y - 0.3, y + 0.85, z - 0.15, z + 0.15, 'frade'); frades.push({ x, z, y: O.y0 + y }); };
  const bloco = (x0, x1, z0, z1, h, parte = 'barricada') => caixa(x0, x1, O.fundo(x0, x1, z0, z1), O.cume(x0, x1, z0, z1) + h, z0, z1, parte);
  /* fachada do bar, mercearia, capela: devolve a casa para a lista, como as outras */
  const edificio = (id, uso, x0, x1, z0, z1, y, altura, base) => {
    const c = { id, x0, x1, z0, z1, y0: O.y0 + y, yBase: O.y0 + base, andares: [{ y0: O.y0 + y, y1: O.y0 + y + altura }], laje: O.y0 + y + altura, porta: null, portas: [], janelas: [],
      entravel: true, pisavel: false, uso, livres: { N: true, S: true }, semente: 0xBA12 + C.casas.length };
    C.casas.push(c); return c;
  };

  /* carro não passa das bocas: dois frades na escadaria, blocos nas vielas da frente (1,46 m livres) */
  for (const z of [21.6, 23.4]) frade(460.35, z);
  for (const [x0, x1] of [[460.2, 462.3], [462.3, 464.4]]) caixa(x0, x1, O.fundo(x0, x1, 19.75, 20), O.cume(x0, x1, 19.75, 20) + 0.95, 19.75, 20, 'mureta');
  O.aterro(460.6, 464.4, 15.4, 19.75, 1.9);      // o canteiro entre a escadaria e a primeira casa: ali o relevo sobe em cunha
  for (const v of C.vielas) if (v.f.id === 'N1' || v.f.id === 'S1') for (const [a, b] of [[v.z0, v.zc - 0.73], [v.zc + 0.73, v.z1]]) bloco(v.x0 + 0.2, v.x0 + 0.65, a, b, 0.95, 'bloco');

  /* o bar: balcão para a pista, porta para a escadaria */
  O.sob('BAR', () => {
    const x0 = 454.6, x1 = 459.4, z0 = 27.6, z1 = 34.4, y = O.cume(x0, x1, z0, z1) + 0.06, h = 2.86, base = O.fundo(x0, x1, z0, z1), e = 0.09;
    const c = edificio('BAR', 'bar', x0, x1, z0, z1, y, h + 0.16, base);
    caixa(x0, x1, base, y, z0, z1, 'fundacao'); piso(x0, x1, z0, z1, y);
    parede('z', z0, z1, x0 + e, y, y + h, [{ a: z0 + 0.9, b: z1 - 0.9, y0: y + 1.02, y1: y + 2.35 }]);
    parede('z', z0, z1, x1 - e, y, y + h);
    parede('x', x0 + F.ESP, x1 - F.ESP, z0 + e, y, y + h, [{ a: x0 + 2.4, b: x0 + 3.9, y0: y, y1: y + 2.2 }]);
    parede('x', x0 + F.ESP, x1 - F.ESP, z1 - e, y, y + h);
    soleira(x0 + 2.2, x0 + 4.1, z0 - 0.6, z0, y);
    const rua = O.cume(x0 + 2.2, x0 + 4.1, z0 - 1, z0 - 0.6);
    if (y - rua > 0.3) soleira(x0 + 2.2, x0 + 4.1, z0 - 1, z0 - 0.6, (y + rua) / 2);      // na ladeira a porta ficava a até 0,67 m da rua, mais que o passo: só se entrava pulando
    fina(x0 - 0.9, x1, y + h, y + h + 0.16, z0 - 0.5, z1, 'laje'); piso(x0 - 0.9, x1, z0 - 0.5, z1, y + h + 0.16); teto(x0 - 0.9, x1, z0 - 0.5, z1, y + h + 0.16);
    caixa(x0 + 0.75, x0 + 1.3, y, y + 1.08, z0 + 1.6, z1 - 0.9, 'balcao');
    c.porta = vao(O, 'N', x0 + 2.4, x0 + 3.9, y, 2.2); c.janelas.push(vao(O, 'O', z0 + 0.9, z1 - 0.9, y + 1.02, 1.33));
    c.sala = trilha('chao', ponto(x0 + 3.15, z0 - 1.5), ponto(x0 + 3.15, z0 + 1.1, y), ponto(x0 + 2.9, (z0 + z1) / 2 + 0.3, y));
  });
  /* ponto de mototáxi: coberta de telha em quatro postes */
  { const x0 = 458.9, x1 = 463.3, z0 = 8.4, z1 = 13, y = O.cume(x0, x1, z0, z1);
    for (const x of [x0 + 0.1, x1 - 0.1]) for (const z of [z0 + 0.1, z1 - 0.1]) caixa(x - 0.08, x + 0.08, O.chao(x, z) - 0.3, y + 2.5, z - 0.08, z + 0.08, 'poste');
    fina(x0 - 0.3, x1 + 0.3, y + 2.5, y + 2.62, z0 - 0.3, z1 + 0.3, 'telha'); piso(x0 - 0.3, x1 + 0.3, z0 - 0.3, z1 + 0.3, y + 2.62); teto(x0 - 0.3, x1 + 0.3, z0 - 0.3, z1 + 0.3, y + 2.62);
    marcos.mototaxi = { x0, x1, z0, z1, y: O.y0 + y }; }

  /* A PRAÇA: o alto da escadaria, com a laje da casa de baixo servindo de mirante */
  O.sob('PRACA', () => {
    const x0 = 479.8, x1 = 485.2, z0 = 25, z1 = 35.6, y = 10.52, base = O.fundo(x0, x1, z0, z1);
    const c = edificio('PRACA', 'praca', x0, x1, z0, z1, 6.3 + F.PISO, y - 6.3 - F.PISO, base);
    c.entravel = false; c.pisavel = true; c.portas.push(vao(O, 'O', 27, 28.1, 6.38, 2.1), vao(O, 'O', 33, 34, 6.38, 2.1)); c.janelas.push(vao(O, 'O', 29, 30.2, 7.4, 1.2), vao(O, 'O', 31, 32.2, 7.4, 1.2));
    caixa(x0, x1, base, y, z0, z1, 'casa'); piso(x0, x1 + 0.4, z0, z1, y);
    caixa(x0, x0 + 0.16, y, y + 0.95, z0, z1, 'mureta'); caixa(x0 + 0.16, 484, y, y + 0.95, z0, z0 + 0.16, 'mureta'); caixa(x0 + 0.16, 483.4, y, y + 0.95, z1 - 0.16, z1, 'mureta');
  });
  bloco(484.8, 486.1, 16.4, 20, 0.3, 'canteiro');            // fecha a boca do beco N2 do lado do adro, onde o relevo despenca
  bloco(486.3, 488.1, 29.6, 31.4, 0.55, 'canteiro'); bloco(481.6, 483.6, 30.4, 31, 0.5, 'banco');
  marcos.praca = { x0: 479.8, x1: 489.8, z0: 25, z1: 35.6, y: O.y0 + 10.52 };
  O.sob('CAPELA', () => {
    const x0 = 489, x1 = 495, z0 = 20, z1 = 25, y = 10.58, h = 3.6, e = 0.11, E = 0.22, base = O.fundo(x0, x1, z0, z1), zc = (z0 + z1) / 2;
    const c = edificio('CAPELA', 'igreja', x0, x1, z0, z1, y, h, base);
    caixa(x0, x1, base, y, z0, z1, 'fundacao'); piso(x0, x1, z0, z1, y);
    parede('z', z0, z1, x0 + e, y, y + h + 1.5, [{ a: zc - 0.8, b: zc + 0.8, y0: y, y1: y + 2.45 }], E); parede('z', z0, z1, x1 - e, y, y + h, [], E);
    for (const z of [z0 + e, z1 - e]) parede('x', x0 + E, x1 - E, z, y, y + h, [{ a: x0 + 2.6, b: x0 + 3.6, y0: y + 1.2, y1: y + 2.6 }], E);
    fina(x0, x1, y + h, y + h + 0.16, z0, z1, 'laje'); piso(x0, x1, z0, z1, y + h + 0.16);
    caixa(x1 - 1.15, x1 - 0.45, y, y + 0.95, zc - 0.8, zc + 0.8, 'altar');
    c.porta = vao(O, 'O', zc - 0.8, zc + 0.8, y, 2.45); for (const f of ['N', 'S']) c.janelas.push(vao(O, f, x0 + 2.6, x0 + 3.6, y + 1.2, 1.4));
    c.sala = trilha('chao', ponto(486.9, zc), ponto(x0 + 1.3, zc, y), ponto(x0 + 2.9, zc, y));
  });

  /* O CAMPINHO e a escada do paredão, que leva dele ao beco do alto */
  marcos.campinho = { x0: 485.4, x1: 498.5, z0: 61, z1: 79.8, y: O.y0 + 12.6, gols: [{ x: 492, z: 62.4, giro: 0 }, { x: 492, z: 78.6, giro: Math.PI }] };
  const paredao = O.escada({ x0: 498.55, x1: 499.8, z0: 70.4, z1: 81.7 }, 'S', 12.6, 18.92, { base: 12.3, guarda: 'O' });
  caixa(498.55, 505.2, O.fundo(498.55, 505.2, 81.7, 84.3), 18.92, 81.7, 84.3, 'casa'); piso(498.55, 505.4, 81.7, 84.3, 18.92);
  caixa(498.55, 498.7, 18.92, 19.82, 81.7, 84.3, 'mureta'); caixa(498.7, 499.8, 18.92, 19.82, 84.16, 84.3, 'mureta');

  /* O MIRANTE: no canto do norte, por cima das lajes, com a torre do olheiro */
  { const y = T, x0 = 520.9, x1 = 524.3, z0 = -34.6, z1 = -31.2, h = 3.1;
    caixa(519.85, 520.1, y - 1.6, y + 1, -37.8, -25.2, 'mureta');
    for (const x of [x0 + 0.12, x1 - 0.12]) for (const z of [z0 + 0.12, z1 - 0.12]) caixa(x - 0.12, x + 0.12, O.chao(x, z) - 0.3, y + h - 0.16, z - 0.12, z + 0.12, 'poste');
    fina(x0, x1, y + h - 0.16, y + h, z0, z1, 'laje'); piso(x0, x1, z0, z1, y + h);
    const r = O.escada({ x0: x1 - 1.2, x1, z0: z1, z1: z1 + 6 }, 'N', y, y + h, { base: y - 0.5, guarda: 'OL', fecha: true });
    caixa(x0, x0 + 0.12, y + h, y + h + 0.9, z0, z1, 'mureta'); caixa(x0 + 0.12, x1, y + h, y + h + 0.9, z0, z0 + 0.12, 'mureta');
    caixa(x1 - 0.12, x1, y + h, y + h + 0.9, z0 + 0.12, z1, 'mureta'); caixa(x0 + 0.12, x1 - 1.2, y + h, y + h + 0.9, z1 - 0.12, z1, 'mureta');
    marcos.mirante = { x0: 520.1, x1: 530, z0: -37.6, z1: -25.4, y: O.y0 + T, torre: { x0, x1, z0, z1, y: O.y0 + T + h } };
    marcos.vigiaPe = r.pe; marcos.vigia = trilha('escada', r.pe, r.topo, ponto(x1 - 0.6, z1 - 0.9, y + h), ponto((x0 + x1) / 2, (z0 + z1) / 2, y + h)); }

  /* O BAILE: o paredão de som corta o alto do norte ao meio, e o palco olha para o portão */
  caixa(527.9, 534.4, T - 0.4, T + 3, -25.4, -24.4, 'som'); caixa(529.2, 533.2, T - 0.4, T + 0.5, -24.4, -22.2, 'palco'); piso(529.2, 533.2, -24.4, -22.2, T + 0.5);
  caixa(530.4, 532, T + 0.5, T + 1.45, -23.8, -23.2, 'mesadesom'); bloco(535.4, 537.2, -20.8, -17.6, 2.5, 'barraca');
  marcos.baile = { x0: 521, x1: 537, z0: -24.4, z1: -8, y: O.y0 + T };

  /* COBERTURA nos lugares largos: jérsei de concreto, tonel e entulho na altura do peito */
  const B = [[467.6, 468.3, 20.15, 21.7], [473, 473.7, 23.25, 24.85], [479.7, 480.4, 20.15, 21.7],
    [455.2, 457.4, 20.9, 21.5], [453.6, 454.2, 15, 17.2], [457.2, 457.8, 37.6, 39.4], [464.3, 466.3, 43.2, 43.8],
    [488.8, 490.4, 66.2, 66.9], [495.8, 496.5, 71.2, 73], [488.6, 489.3, 76.4, 78.2], [495.4, 497, 81.2, 81.9],
    [520.9, 522.2, 57.4, 58], [517.9, 519.2, 81.6, 82.2], [530.8, 532.4, 75.4, 76],
    [524.6, 526.4, -12.4, -11.8], [528.4, 529, -20.6, -18.8], [533, 534.8, -15.2, -14.6], [523, 523.6, -7.4, -5.6], [529.4, 531.2, -5.4, -4.8]];
  for (const [x0, x1, z0, z1] of B) { const r = Math.max(0, frenteEm(z0) - x0, frenteEm(z1) - x0); bloco(x0 + r, x1 + r, z0, z1, 1.05); }   // no largo, o recuo da pista
  marcos.largo = { x0: 445, x1: 458.6, z0: 21.55, z1: 24.2, y: O.y0 + O.chao(457.3, 22.5) };      // por onde o carro chega até a escadaria
  return { marcos, frades, paredao };
}

/* ---------------- os muros: a divisa do morro e o da mansão ---------------- */
function erguerMuros(O) {
  /* muro em trechos, com o topo `alto` acima do chão mais alto dos dois lados: ninguém pula.
     Na divisa conta também o chão a 3 m: a encosta de fora sobe, e quem corre de lá passava por cima */
  const muro = (x0, x1, z0, z1, alto, parte = 'muro', trecho = 4.2) => {
    const emX = x1 - x0 > z1 - z0, L = emX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(L / trecho));
    for (let i = 0; i < n; i++) {
      const u = L * i / n, v = L * (i + 1) / n, [a, b, c, d] = emX ? [x0 + u, x0 + v, z0, z1] : [x0, x1, z0 + u, z0 + v];
      const longe = parte === 'divisa' && a > 488 ? O.cume(a - 3, b + 3, c - 3, d + 3) + 1.9 : -99;
      O.caixa(a, b, O.fundo(a, b, c, d), Math.max(longe, O.cume(a - 0.6, b + 0.6, c - 0.6, d + 0.6) + alto), c, d, parte);
    }
  };
  for (const [z0, z1] of [[-38.1, -37.8], [88.1, 88.4]]) { muro(frenteEm(z0), 539.6, z0, z1, 2.6, 'divisa'); muro(539.6, 549.8, z0, z1, 2.6, 'divisa', 5.1); }       // até a borda do mapa: o jogador para em x 539, o carro não
  O.caixa(517.4, 519.85, 22.5, 25.8, 25.2, 25.4, 'muro');       // a ponta do beco S6
  muro(535, 535.25, 50.15, 82.4, 2.6, 'muro', 8);                          // o arrimo da mata, a leste do último beco
  muro(533, 535, 59.6, 59.85, 2.4); muro(472.3, 472.7, 4.5, 5.5, 2.4); muro(502.3, 502.7, -7, -5.4, 2.4);      // muros de ponta: cortam a visada do pátio e das bocas de viela
  const y = T + 2.9;
  O.caixa(519.85, 520.1, O.fundo(519.85, 520.1, 0, 50), y, -0.15, 50.15, 'muro');
  muro(537.4, 537.65, -0.15, 50.15, 2.6, 'muro', 8);      // por trás ninguém entra, e quem pular do telhado para o mato sai pelo alto do norte
  for (const [z0, z1, a, b] of [[-0.15, 0.1, 533.2, 536.6], [49.9, 50.15, 531, 534.4]]) {
    const base = Math.min(O.fundo(520.1, 537.4, z0, z1), T - 0.8);
    O.caixa(520.1, a, base, y, z0, z1, 'muro'); O.caixa(b, 537.4, base, y, z0, z1, 'muro');
    for (const x of [a - 0.25, b - 0.25]) O.caixa(x, x + 0.5, T - 0.5, y + 0.4, z0 - 0.12, z1 + 0.12, 'pilar');
    O.fina(a - 0.25, b + 0.25, y + 0.4, y + 0.62, z0 - 0.2, z1 + 0.2, 'verga');
  }
  return [{ x0: 533.2, x1: 536.6, z: 0, y: O.y0 + T }, { x0: 531, x1: 534.4, z: 50, y: O.y0 + T }];
}

/* ---------------- a torre: a caixa-d'água do morro, no canto do terreno da mansão ----------------
   O marco da estrada: as casas da frente tapam a mansão de quase todo o asfalto, e o
   reservatório, 13 m acima do telhado dela, passa por cima de todas. O pé é a casa de
   bombas, mais alta que o pulo: sem piso, quem subisse nela afundava. */
const TORRE = Object.freeze({ x: 522.2, z: 2.2, BASE: 2.1, PE: T + 2.7, VAO: 1.75, PERNA: 0.25, COPA: 3.4, y0: T + 19.4, y1: T + 24 });
function erguerTorre(O) {
  const { x, z, BASE, PE, VAO, PERNA, COPA, y0, y1 } = TORRE, quadro = r => [x - r, x + r], [cx0, cx1] = quadro(COPA), [cz0, cz1] = [z - COPA, z + COPA];
  O.caixa(...quadro(BASE), O.fundo(...quadro(BASE), z - BASE, z + BASE), PE, z - BASE, z + BASE, 'torre');
  for (const a of [-VAO, VAO]) for (const b of [-VAO, VAO]) O.caixa(x + a - PERNA, x + a + PERNA, PE, y0, z + b - PERNA, z + b + PERNA, 'torre');
  O.caixa(...quadro(0.4), PE, y0, z - 0.4, z + 0.4, 'torre');       // a prumada
  for (const y of [T + 8, T + 13.5]) O.fina(...quadro(VAO + 0.35), y, y + 0.22, z - VAO - 0.35, z + VAO + 0.35, 'torre');
  O.caixa(cx0, cx1, y0, y1, cz0, cz1, 'reservatorio'); O.piso(cx0, cx1, cz0, cz1, y1);
  O.caixa(x - 0.1, x + 0.1, y1, y1 + 4.5, z - 0.1, z + 0.1, 'mastro');
  return { x, z, y: O.y0 + y1 + 4.5, copa: { x0: cx0, x1: cx1, y0: O.y0 + y0, y1: O.y0 + y1, z0: cz0, z1: cz1 } };
}

/* ---------------- a mansão do chefe ---------------- */
const MANSAO = Object.freeze({ x0: 525, x1: 536.4, z0: 13, z1: 35, PE: 3.3, E: 0.25 });
function erguerMansao(O, C) {
  const { caixa, fina, piso, teto, parede, ponto, trilha } = O, { x0, x1, z0, z1, PE, E } = MANSAO, e = E / 2;
  const g = T + 0.08, f1 = g + PE, f2 = f1 + PE, base = O.fundo(x0, x1, z0, z1), v = (a, b, y0, y1) => ({ a, b, y0, y1 });
  const c = { id: 'MANSAO', x0, x1, z0, z1, y0: O.y0 + g, yBase: O.y0 + base, andares: [{ y0: O.y0 + g, y1: O.y0 + f1 }, { y0: O.y0 + f1, y1: O.y0 + f2 }], laje: O.y0 + f2, porta: vao(O, 'O', 23.6, 26, g, 2.5),
    portas: [vao(O, 'N', 528.4, 532.4, g, 2.5), vao(O, 'S', 526.8, 528.4, g, 2.4), vao(O, 'O', 24, 26.4, f1, 2.5)], janelas: [], entravel: true, pisavel: true, uso: 'mansao', livres: { N: true, S: true }, semente: 0xC4EF,
    comodos: [['garagem', z0 + E, 19.5], ['sala', 19.7, 30.1], ['cozinha', 30.3, z1 - E]].map(([nome, r, s]) => ({ nome, x0: x0 + E, x1: x1 - E, z0: r, z1: s })) };      // o térreo, de norte a sul: quem o mobília e o pinta lê daqui
  C.casas.push(c);
  const jan = (face, a, b, y, h) => { c.janelas.push(vao(O, face, a, b, y, h)); return v(a, b, y, y + h); };
  return O.sob('MANSAO', () => {
    caixa(x0, x1, base, g, z0, z1, 'fundacao'); piso(x0, x1, z0, z1, g); O.soleira(x0 - 0.9, x0, 23.3, 26.3, g);
    /* térreo: garagem ao norte, sala no meio, cozinha ao sul */
    let a = g, b = f1 - 0.2;
    parede('z', z0, z1, x0 + e, a, b, [jan('O', 15, 17.4, a + 1.3, 0.9), v(23.6, 26, a, a + 2.5), jan('O', 31, 33.6, a + 0.9, 1.4)], E);
    parede('z', z0, z1, x1 - e, a, b, [], E); caixa(x1, 537.4, base, T + 2.9, z0, z1, 'muro');      // encostada no arrimo: não há fresta para ninguém cair
    parede('x', x0 + E, x1 - E, z0 + e, a, b, [v(528.4, 532.4, a, a + 2.5)], E);
    parede('x', x0 + E, x1 - E, z1 - e, a, b, [v(526.8, 528.4, a, a + 2.4), jan('S', 530.6, 533.6, a + 0.9, 1.4)], E);
    parede('x', x0 + E, x1 - E, 19.6, a, b, [v(526, 527.5, a, a + 2.3)], 0.2);
    parede('x', x0 + E, x1 - E, 30.2, a, b, [v(527.4, 529.6, a, a + 2.4)], 0.2);
    for (const z of [22.2, 27.2]) caixa(529.6, 530, a, b, z - 0.2, z + 0.2, 'pilar');
    /* a escada: sobe para o norte, encostada na parede do morro */
    const e1 = O.escada({ x0: 534.1, x1: x1 - E, z0: 22.6, z1: 28.5 }, 'N', g, f1, { base: g, guarda: 'O', fecha: true });
    caixa(533.86, 534.02, g, f1 - 0.2, 22.5, 26.6, 'parede');
    /* 1º andar: laje com o poço da escada */
    for (const [p, q, r, s, mais = 0] of [[x0, 533.9, z0, z1], [533.9, x1, z0, 22.6, 1.05], [533.9, x1, 28.6, z1]]) { fina(p, q, f1 - 0.2, f1, r, s, 'laje'); piso(p, q, r, s + mais, f1); }      // o do norte leva junto o patamar da escada
    a = f1; b = f2 - 0.2;
    parede('z', z0, z1, x0 + e, a, b, [jan('O', 15, 18, a + 0.9, 1.4), v(24, 26.4, a, a + 2.5), jan('O', 28.6, 32.6, a + 0.55, 1.9)], E);
    parede('z', z0, z1, x1 - e, a, b, [jan('L', 30.6, 33, a + 0.95, 1.3)], E);
    parede('x', x0 + E, x1 - E, z0 + e, a, b, [jan('N', 533.4, 535.2, a + 0.95, 1.3)], E);
    parede('x', x0 + E, x1 - E, z1 - e, a, b, [jan('S', 527.4, 531, a + 0.9, 1.4)], E);
    parede('x', x0 + E, 533.9, 21, a, b, [v(526.6, 528.2, a, a + 2.3)], 0.2);          // a porta da sala do chefe, longe da escada
    parede('z', 21.1, 28.6, 533.8, a, b, [], 0.2);
    parede('x', 533.9, x1 - E, 28.7, a, b, [], 0.2);
    caixa(530.4, 530.9, a, b, 25.6, 26.1, 'pilar'); caixa(530.4, 530.9, a, b, 31, 31.5, 'pilar');
    caixa(527.6, 530, a, a + 0.95, 31.4, 32.4, 'mesa'); 
    for (const [p, q, h, r, s] of [[528.8, 529.36, 0.44, 23.2, 24.4], [529.36, 529.6, 0.9, 23, 24.6], [528.8, 529.36, 0.62, 23, 23.2], [528.8, 529.36, 0.62, 24.4, 24.6]]) caixa(p, q, a, a + h, r, s, 'sofa');
    /* escada da cobertura, no corredor do norte */
    const e2 = O.escada({ x0: 527.2, x1: 533, z0: z0 + E, z1: z0 + E + 1.4 }, 'L', f1, f2, { base: f1, guarda: 'S', fecha: true });
    caixa(529.6, 533.1, f1, f2 - 0.2, z0 + E + 1.48, z0 + E + 1.6, 'parede');
    /* a cobertura */
    const cx0 = x0 - 0.4, cx1 = x1 + 0.4, cz0 = z0 - 0.4, cz1 = z1 + 0.4, p0 = 527.2, p1 = 533, q1 = z0 + E + 1.6;
    for (const [p, q, r, s] of [[cx0, p0, cz0, cz1], [p0, p1, q1, cz1], [p1, cx1, cz0, cz1]]) { fina(p, q, f2 - 0.2, f2, r, s, 'laje'); piso(p, q, r, s, f2); }
    fina(p0, p1, f2 - 0.2, f2, cz0, z0 + E - 0.05, 'laje');
    for (const [p, q, r, s] of [[cx0, cx0 + 0.16, cz0, cz1], [cx1 - 0.16, cx1, cz0, cz1], [cx0 + 0.16, cx1 - 0.16, cz0, cz0 + 0.16], [cx0 + 0.16, cx1 - 0.16, cz1 - 0.16, cz1], [p0 - 0.14, p0 + 5, q1, q1 + 0.14], [p0 - 0.14, p0, cz0 + 0.16, q1]]) caixa(p, q, f2, f2 + 1, r, s, 'mureta');
    { const qa = 527.6, qb = 535.4, qc = 17.6, qd = 27.6, qy = f2 + 2.9;            // o quiosque: a sombra e o cimo da silhueta
      for (const x of [qa + 0.15, qb - 0.15]) for (const z of [qc + 0.15, (qc + qd) / 2, qd - 0.15]) caixa(x - 0.15, x + 0.15, f2, qy - 0.18, z - 0.15, z + 0.15, 'pilar');
      caixa(qb - 1.9, qb - 0.3, f2, f2 + 1.05, 21.2, 24, 'balcao');
      fina(qa - 0.5, qb + 0.5, qy - 0.18, qy, qc - 0.5, qd + 0.5, 'laje'); piso(qa - 0.5, qb + 0.5, qc - 0.5, qd + 0.5, qy); caixa(532, 534.6, qy, qy + 2.1, 24, 26.6, 'caixadagua'); }
    caixa(526.4, 528.4, f2, f2 + 1.05, 31.6, 32.4, 'churrasqueira'); caixa(531.4, 533.8, f2, f2 + 0.55, 30.6, 31.4, 'banco');
    /* a sacada, de frente para o morro, e a escada dela para o jardim */
    const s0 = 522.2, sa = 17, sb = 33;
    fina(s0, x0, f1 - 0.2, f1, sa, sb, 'laje'); piso(s0, x0, sa, sb, f1); teto(s0, x0, sa, sb, f1);
    caixa(s0, s0 + 0.16, f1, f1 + 0.95, sa, sb, 'mureta'); caixa(s0 + 0.16, x0, f1, f1 + 0.95, sa, sa + 0.16, 'mureta'); caixa(523.5, x0, f1, f1 + 0.95, sb - 0.16, sb, 'mureta');
    for (const z of [sa + 0.3, 21.6, 28, sb - 0.3]) caixa(s0 + 0.05, s0 + 0.35, O.chao(s0 + 0.2, z) - 0.3, f1 - 0.2, z - 0.15, z + 0.15, 'pilar');
    const pe = O.cume(s0, 523.5, 38.8, 39.6), e3 = O.escada({ x0: s0, x1: 523.5, z0: sb, z1: 39.4 }, 'N', pe, f1, { base: O.fundo(s0, 523.5, sb, 39.4), guarda: 'OL', fecha: true });
    /* jardim: piscina de borda alta e a cerca-viva que não deixa ver de portão a portão */
    for (const [p, q, r, u] of [[520.1, 523.2, 9.2, 9.9], [522.4, 525, 12.3, 13], [520.1, 521.6, 41.6, 42.3], [523.4, 525.4, 43.4, 44]]) caixa(p, q, O.fundo(p, q, r, u), O.cume(p, q, r, u) + 1.75, r, u, 'cercaviva');
    /* a piscina é um bloco para o desenho e para a bala, que para na água. O corpo pisa na borda, mais baixa que o passo
       (0,65 m), e desce até o fundo, no chão do jardim: com piso no bloco inteiro andava-se por cima da água */
    const agua = T + 0.6, borda = 0.35, naAgua = (x, z) => x > 526 + borda && x < 533.6 - borda && z > 39.6 + borda && z < 46.4 - borda;
    fina(526, 533.6, T - 0.6, agua, 39.6, 46.4, 'piscina'); O.pisos.push({ x0: 526, x1: 533.6, z0: 39.6, z1: 46.4, superficie: (x, z) => (naAgua(x, z) ? -Infinity : O.y0 + agua) });

    /* ---- os caminhos de dentro ---- */
    const hall = ponto(527, 24.8, g), pe1 = ponto(531.9, 29.2, g), sala = ponto(527.4, 25.2, f1), centro = ponto(527.4, 28.8, f1), corredor = ponto(526.3, 18.2, f1);
    const porta = ponto(523.8, 24.8), portaoN = ponto(534.9, 2.2), portaoS = ponto(532.7, 47.8), jardim = ponto(524.4, 47.6), patio = ponto(524.3, 38.2), frente = ponto(524.1, 6.5);
    trilha('chao', porta, hall, ponto(531.9, 24.8, g), pe1, e1.pe); trilha('escada', e1.pe, e1.topo);
    trilha('chao', e1.topo, ponto(535.1, 18.2, f1), corredor, ponto(527.4, 19.4, f1), ponto(527.4, 22.6, f1), sala, centro, ponto(532.2, 29.9, f1), ponto(534.8, 32.2, f1));
    trilha('chao', portaoN, ponto(534.4, 6.5), ponto(530.4, 9.4), ponto(530.4, 11.2), ponto(530.4, 16, g), ponto(526.75, 17.9, g), ponto(526.75, 21.4, g), hall);
    trilha('chao', ponto(530.4, 9.4), frente, ponto(524.1, 11.1), ponto(521.2, 11.1), ponto(521.2, 24.8), porta, ponto(524.2, 31), patio, ponto(524.4, 41), ponto(522.5, 42.9), ponto(522.5, 45), jardim, portaoS);
    trilha('chao', patio, ponto(527.6, 37.2), ponto(527.6, 33, g), ponto(528.5, 31.6, g), ponto(528.5, 28.8, g), pe1);
    trilha('escada', ponto(524.4, 41), e3.pe, e3.topo); const sacada = ponto(523.7, 19.4, f1);
    trilha('chao', e3.topo, ponto(523, 31.9, f1), ponto(523.7, 25.2, f1), sala); trilha('chao', ponto(523.7, 25.2, f1), sacada);
    trilha('escada', corredor, e2.pe, e2.topo); const cobertura = trilha('laje', e2.topo, ponto(534.3, 13.95, f2), ponto(534.6, 18, f2), ponto(530, 24, f2));
    return { casa: c, g, f1, f2, portaoN, portaoS, jardim, hall, frente, sala, centro, sacada, cobertura, sala_: { x0: x0 + E, x1: 533.7, z0: 21.1, z1: z1 - E, y: O.y0 + f1, canto: { x0: 533.7, x1: x1 - E, z0: 28.8, z1: z1 - E } } };      // `canto`: o vão depois da escada, onde fica o baú
  });
}

/* ---------------- os caminhos: vielas, becos com suas quinas, escadaria e pátios ---------------- */
function tracarRotas(O, C, L, X) {
  const { ponto, trilha, noBeco } = O;
  for (const v of C.vielas) {
    if (v.f.id === 'S5' && v.z0 > 60) continue;                     // é a chegada da escada do paredão, plana
    const z = v.f.id === 'N6' ? -15.95 : v.zc;                      // a passarela ocupa um lado desta
    v.no = [v.f.baixo ? noBeco(v.f.baixo, z) : ponto(v.x0 - 2.2, z), v.f.cima ? noBeco(v.f.cima, z) : ponto(v.x1 + 3.4, z)];
    trilha('escada', ...v.no);
  }
  /* pontas dos becos que dão em algum lugar */
  const boca = { N1: noBeco('N1', 18.2), N2: noBeco('N2', 18.1), N3: noBeco('N3', 15.4), N4: noBeco('N4', 18), N5: noBeco('N5', 18), S1: noBeco('S1', 26.6), S2: noBeco('S2', 26.6),
    S3: noBeco('S3', 37), S3s: noBeco('S3', 56.5), S4s: noBeco('S4', 54), S5: noBeco('S5', 27), S5s: noBeco('S5', 83), S6: noBeco('S6', 62), S6s: noBeco('S6', 71.8) };
  for (const [id, b] of Object.entries(BECOS)) {
    const zs = [...O.paradas[id]], trocas = b.lados.slice(1).map(l => l[0]).filter(z => z > b.z0 && z < b.z1);
    let antes = null;
    for (const z of [...new Set([...zs, ...trocas])].sort((p, q) => p - q)) {
      if (trocas.includes(z)) {              // a quina: atravessa de um corredor para o outro
        const p = ponto(meioDoBeco(b, z - 0.01), z), q = ponto(meioDoBeco(b, z), z);
        if (antes !== null) trilha('chao', antes, p); trilha('chao', p, q); antes = q;
      } else { const p = ponto(meioDoBeco(b, z), z); if (antes !== null) trilha('chao', antes, p); antes = p; }
    }
  }
  /* a escadaria, com as bocas dos becos dos dois lados */
  const E = x => ponto(x, 22.5), largo = ponto(457.3, 22.5), alto = E(486.9);
  trilha('escada', largo, E(462.6), E(466.4), E(471.4), E(478.6), E(483.6), alto);
  trilha('chao', boca.S1, E(466.4)); trilha('chao', boca.N1, E(471.4)); trilha('chao', boca.S2, E(478.6)); trilha('chao', boca.N2, E(483.6));
  /* o largo: mototáxi e viela do norte, bar e viela do sul */
  trilha('chao', largo, ponto(458.5, 21), ponto(457.9, 15.4), ponto(461.1, 14.6), ponto(461.1, 7), C.vielas.find(v => v.f.id === 'N1').no[0]);
  const bar = C.casas.find(c => c.id === 'BAR'), porta = ponto(bar.x0 + 3.15, bar.z0 - 1.5);
  trilha('chao', largo, porta, ponto(452.9, 26.1), ponto(452.9, 35.9), C.vielas.find(v => v.f.id === 'S1').no[0]);
  /* praça, e a ligação dela com os becos do norte */
  const praca = ponto(485, 27.6, 10.52);
  trilha('chao', alto, praca, ponto(485, 33.2, 10.52), ponto(488.6, 34), boca.S3); trilha('chao', praca, ponto(481.4, 28, 10.52));
  trilha('escada', alto, ponto(486.9, 18.1), ponto(491.4, 18.1), boca.N3);
  /* a emenda dos dois quarteirões no alto: N4, S5 e N5 */
  trilha('escada', boca.N4, ponto(501.4, 22.5), ponto(506.4, 22.5), ponto(513.6, 22.5), boca.N5); trilha('chao', ponto(506.4, 22.5), boca.S5);
  /* campinho e paredão */
  const campo = ponto(492, 74);
  trilha('chao', boca.S3s, ponto(487.4, 59.4), ponto(488, 65), C.de('S3.6').fora, campo, ponto(496.9, 68.2), L.paredao.pe); trilha('escada', boca.S4s, ponto(496.4, 60), ponto(496.9, 68.2)); trilha('chao', ponto(487.4, 59.4), ponto(496.4, 60));
  trilha('escada', L.paredao.pe, L.paredao.topo, ponto(499.25, 82.9, 18.92), ponto(503.4, 83, 18.92), boca.S5s); trilha('chao', campo, ponto(494.6, 80), ponto(494.4, 84.6));
  /* os dois altos e os portões da mansão */
  const sul = boca.S6s, norte = ponto(527.2, -15.95), esquina = ponto(532.7, 79.4);
  trilha('chao', sul, ponto(521.4, 71.9), ponto(521.4, 79.6), ponto(526.4, 79.4), esquina, ponto(533.85, 70.8), ponto(533.85, 62.8), C.de('S7.2').fora, ponto(532.7, 53), X.portaoS); trilha('chao', ponto(521.4, 79.6), ponto(520.3, 86));
  trilha('chao', C.vielas.find(v => v.f.id === 'N6').no[1], norte, ponto(533.4, -8.6), ponto(534.9, -2.4), X.portaoN);
  trilha('chao', C.vielas.find(v => v.f.id === 'N6').no[1], C.de('N6.2').fora);
  trilha('chao', norte, ponto(526.6, -23.4), L.marcos.vigiaPe); trilha('chao', ponto(526.6, -23.4), ponto(528, -31.5));
  return { largo, alto, praca, campo, sul, norte, mirante: ponto(528, -31.5), porta };
}

/* ---------------- quem está lá dentro ---------------- */
function porGente(O, C, L, X, R) {
  const perto = (x, z, y = O.chao(x, z)) => { let m = 0, md = Infinity; O.nos.forEach((p, i) => { const d = Math.hypot(p.x - x, p.z - z) + 3 * Math.abs(p.y - O.y0 - y); if (d < md) { md = d; m = i; } }); return m; };
  const em = (no, extra) => ({ x: O.nos[no].x, y: O.nos[no].y, z: O.nos[no].z, ...extra, no });
  const laje = id => em(C.de(id).meio, { tipo: 'laje' });
  const guardas = [
    ...['S1.1', 'S1.2', 'S2.2', 'S2.4', 'N2.4', 'N2.6', 'N3.7', 'N4.2', 'N4.5', 'N5.4', 'S5.3', 'S6.3'].map(laje),
    ...[[471.4, 11], [474, -4], [481.4, -2], [483.6, -20], [493.6, -6], [491.4, -28], [501.4, -12], [503.6, -30], [513.6, -13], [513.6, 18], [478.6, 34], [476.4, 44], [488.6, 34], [496.4, 47], [508.6, 48], [506.4, 64], [516.2, 41],
      [492, 74], [518.8, 71.8], [533.85, 70.8], [527.2, -15.95]].map(([x, z]) => em(perto(x, z), { tipo: 'ronda' })),
    em(L.marcos.vigia, { tipo: 'vigia' }), em(perto(481.4, 28, 10.52), { tipo: 'vigia' }), em(perto(499.6, 83, 18.92), { tipo: 'vigia' }),
    em(R.largo, { tipo: 'portao' }), em(X.portaoN, { tipo: 'portao' }), em(X.portaoS, { tipo: 'portao' }), em(X.hall, { tipo: 'ronda' }), em(X.jardim, { tipo: 'ronda' }),
  ];
  const moradores = C.casas.filter(c => c.sala !== undefined && c.id !== 'MANSAO').map(c => em(c.quarto ?? c.sala));
  const chefe = { ...em(X.centro), sala: X.sala_, recuos: [em(X.sacada), em(X.cobertura), em(X.jardim)] };
  const canto = id => { const c = C.de(id); return { x: c.x0 + 0.95, y: c.y0, z: c.z0 + 1 }; };
  const baus = [{ x: 535.3, y: O.y0 + X.f1, z: 33.8, chave: 'favela-chefe' }, { ...canto('N3.2'), chave: 'favela-norte' }, { ...canto('S6.6'), chave: 'favela-sul' }];
  return { guardas, moradores, chefe, baus };
}

/* ---------------- onde um móvel não pode ficar ----------------
   Os móveis vêm de fora (js/favelamoveis.js). A planta diz onde um deles fecharia o
   morro: em volta da reta de cada rota, nos vãos de porta, em cima das escadas, nas
   bocas, na chegada do carro, no posto de quem mora ou vigia e em volta dos baús.
   A folga da rota é medida, não gosto: com o morro cheio de caixas encostadas nela, o
   passo real dos inimigos (corpo de 0,42 m) trava a 0,50 m e não trava a 0,55. */
const FOLGA_DO_MOVEL = Object.freeze({ rota: 0.6, boca: 1.5, posto: 0.7, bau: 1, porta: 0.9 });
const PE = 0.12, CABECA = 1.95, RC = 4;          // o que o pé ignora, o inimigo de pé, e o lado da casa da grade
const reservas = new WeakMap();
function reservar(montada, fav, heightAt) {
  const grade = new Map(), casa = (x, z) => Math.floor(x / RC) * 4096 + Math.floor(z / RC);
  const guarda = q => { for (let i = Math.floor(q.x0 / RC); i <= Math.floor(q.x1 / RC); i++) for (let j = Math.floor(q.z0 / RC); j <= Math.floor(q.z1 / RC); j++) { const k = i * 4096 + j; if (!grade.has(k)) grade.set(k, []); grade.get(k).push(q); } };
  const zona = (motivo, x0, x1, z0, z1, y, y1 = y) => guarda({ motivo, x0, x1, z0, z1, y0: y + PE, y1: y1 + CABECA });
  const roda = (motivo, x, z, r, y, y1 = y) => guarda({ motivo, x, z, r, x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0: y + PE, y1: y1 + CABECA });
  const pisos = new Map(); for (const q of montada.pisos) for (let i = Math.floor(q.x0 / RC); i <= Math.floor(q.x1 / RC); i++) for (let j = Math.floor(q.z0 / RC); j <= Math.floor(q.z1 / RC); j++) { const k = i * 4096 + j; if (!pisos.has(k)) pisos.set(k, []); pisos.get(k).push(q); }
  const altoEm = (q, x, z) => (q.ramp ? q.y0 + (q.y1 - q.y0) * (q.axis === 'x' ? (x - q.x0) / (q.x1 - q.x0) : (z - q.z0) / (q.z1 - q.z0)) : q.y);
  const chao = (x, z, y) => { let m = heightAt(x, z); for (const q of pisos.get(casa(x, z)) || []) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) { const h = altoEm(q, x, z); if (h > m && h <= y + 0.65) m = h; } return m; };

  const { nos, arestas } = montada.caminhos, f = FOLGA_DO_MOVEL;
  /* na ladeira vale o piso mais baixo de 3 m em volta: é de lá que o inimigo olha para a frente */
  const linha = (motivo, A, B) => {
    const n = Math.max(1, Math.ceil(Math.hypot(B.x - A.x, B.z - A.z) / 0.3)), em = [], cota = []; let y = A.y;
    for (let k = 0; k <= n; k++) { const x = A.x + (B.x - A.x) * k / n, z = A.z + (B.z - A.z) * k / n; em.push([x, z]); cota.push(y = chao(x, z, y)); }
    em.forEach(([x, z], k) => roda(motivo, x, z, f.rota, Math.min(...cota.slice(Math.max(0, k - 10), k + 11)), cota[k]));
  };
  for (const [a, b] of arestas) linha('rota', nos[a], nos[b]);
  /* o lance inteiro, de parede a parede e da cota do PÉ para cima: quem vai subir olha 3 m
     à frente na altura em que está, e uma caixa debaixo dos degraus parece parede. E o pé,
     com folga para os lados: quem erra o primeiro degrau passa reto pelo beco */
  for (const q of montada.pisos) if (q.ramp) {
    const emX = q.axis === 'x', L = emX ? q.x1 - q.x0 : q.z1 - q.z0, n = Math.ceil(L / 0.5), pe = Math.min(q.y0, q.y1);
    const fatia = (u, v, lado, h) => (emX ? zona('escada', q.x0 + u, q.x0 + v, q.z0 - lado, q.z1 + lado, pe, h) : zona('escada', q.x0 - lado, q.x1 + lado, q.z0 + u, q.z0 + v, pe, h));
    for (let k = 0; k < n; k++) fatia(L * k / n, L * (k + 1) / n, 0, q.y0 + (q.y1 - q.y0) * (k + 0.5) / n);
    if (q.y0 < q.y1) fatia(-1.3, 0, 0.45, pe); else fatia(L, L + 1.3, 0.45, pe);
  }
  for (const c of montada.casas) if (c.entravel) for (const v of [c.porta, ...(c.uso === 'mansao' ? c.portas : [])]) {
    if (!v) continue;
    const aoZ = v.z0 !== undefined, l = v.face === 'L' ? c.x1 : v.face === 'O' ? c.x0 : v.face === 'S' ? c.z1 : c.z0;
    if (aoZ) zona('porta', l - f.porta, l + f.porta, v.z0, v.z1, v.y0); else zona('porta', v.x0, v.x1, l - f.porta, l + f.porta, v.y0);
  }
  for (const p of montada.entradas) roda('boca', p.x, p.z, f.boca, p.y);
  for (const p of [...montada.guardas, ...montada.moradores, montada.chefe, ...montada.chefe.recuos]) roda('posto', p.x, p.z, f.posto, p.y);
  for (const p of montada.baus) {                                          // o baú e a chegada nele
    const de = nos.reduce((m, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z) + 9 * Math.abs(q.y - p.y); return d < m[0] ? [d, q] : m; }, [Infinity, null])[1];
    roda('baú', p.x, p.z, f.bau, p.y); linha('baú', de, p);
  }
  const l = montada.marcos.largo; zona('carro', l.x0, l.x1, l.z0, l.z1, l.y - 0.6, l.y + 0.6);
  return { grade, fav };
}
/* O que esta caixa atrapalharia ('rota', 'escada', 'porta', 'boca', 'posto', 'baú', 'carro',
   'pista'), ou null. Vale para toda caixa, também a que só segura bala: quem anda não
   atravessa coisa desenhada. O que está rente ao chão ou acima da cabeça passa. */
export function estorvoDoMovel(montada, { x0, x1, y0, y1, z0, z1 }) {
  let r = reservas.get(montada); if (typeof r === 'function') reservas.set(montada, r = r());
  if (z0 < F.Z0 || z1 > F.Z1 || x0 < 450) return 'pista';
  if (x0 < 500) for (const z of [z0, z1]) { const e = r.fav.pista.em(x0, z); if (e && (e.d < F.RECUO || e.lado < 0)) return 'pista'; }      // o eixo dobra para longe do morro: o mais perto é sempre um canto
  for (let i = Math.floor(x0 / RC); i <= Math.floor(x1 / RC); i++) for (let j = Math.floor(z0 / RC); j <= Math.floor(z1 / RC); j++) for (const q of r.grade.get(i * 4096 + j) || []) {
    if (q.y0 >= y1 || q.y1 <= y0 || q.x0 >= x1 || q.x1 <= x0 || q.z0 >= z1 || q.z1 <= z0) continue;
    if (q.r === undefined || (q.x - Math.max(x0, Math.min(x1, q.x))) ** 2 + (q.z - Math.max(z0, Math.min(z1, q.z))) ** 2 < q.r * q.r) return q.motivo;
  }
  return null;
}
export const livreParaMovel = (montada, caixa) => estorvoDoMovel(montada, caixa) === null;

/* dois pisos na mesma cota viram um só quando um cabe no outro, quando juntos são um retângulo, ou quando um chega
   ao fim do outro só por cima do que já é piso: é o patamar da escada, entre a laje dela e a da casa ao lado */
/* a escadaria larga: quantos degraus, a sobra de cada lado e o topo do degrau em cima do relevo. O desenho (js/faveladesenho.js) e o piso leem daqui */
export const degrausDaEscadaria = q => Math.max(1, Math.round((q.y1 - q.y0) / (q.uso === 'principal' ? 0.15 : 0.18)));
export const folgaDaEscadaria = q => (q.uso === 'principal' ? 0.45 : 0.02);
export function topoDaEscadaria(q, x, heightAt) {
  const f = folgaDaEscadaria(q), z0 = q.z0 + f, z1 = q.z1 - f;
  return Math.max(heightAt(x, z0 + 0.05), heightAt(x, (z0 + z1) / 2), heightAt(x, z1 - 0.05)) + 0.05;
}
function juntarPisos(pisos) {
  const igual = (a, b) => Math.abs(a - b) < 1e-6;
  const ePiso = (y, x0, x1, z0, z1) => pisos.filter(q => !q.ramp && igual(q.y, y) && q.z0 <= z0 && q.z1 >= z1 - 1e-6).sort((a, b) => a.x0 - b.x0).reduce((x, q) => (q.x0 <= x + 1e-6 ? Math.max(x, q.x1) : x), x0) >= x1 - 1e-6;
  for (let i = 0; i < pisos.length; i++) for (let j = 0; j < pisos.length; j++) {
    const a = pisos[i], b = pisos[j];
    if (i === j || a.ramp || b.ramp || !igual(a.y, b.y)) continue;
    const cabe = b.x0 >= a.x0 && b.x1 <= a.x1 && b.z0 >= a.z0 && b.z1 <= a.z1 + 1e-6;
    if (igual(a.x0, b.x0) && igual(a.x1, b.x1) && b.z0 >= a.z0 && b.z0 <= a.z1 + 1e-6) a.z1 = Math.max(a.z1, b.z1);
    else if (igual(a.z0, b.z0) && igual(a.z1, b.z1) && b.x0 >= a.x0 && b.x0 <= a.x1 + 1e-6) a.x1 = Math.max(a.x1, b.x1);
    else if (b.x0 >= a.x0 && b.x1 <= a.x1 + 1e-6 && b.z0 < a.z0 && ePiso(a.y, a.x0, a.x1, b.z0, a.z0)) a.z0 = b.z0;
    else if (!cabe) continue;
    pisos.splice(j, 1); if (j < i) i--; j = -1;
  }
}

function montar(fav, heightAt) {
  const O = abrirObra(fav, heightAt), arrimos = erguerArrimos(O), bocas = degrausDasBocas(O), C = levantarCasas(O);
  ligarLajes(O, C);
  const L = fazerLugares(O, C), portoes = erguerMuros(O), torre = erguerTorre(O), X = erguerMansao(O, C), R = tracarRotas(O, C, L, X), g = porGente(O, C, L, X, R), y0 = O.y0;
  const vias = [];                         // o pavimento dos becos, trecho a trecho: só desenho
  for (const [id, b] of Object.entries(BECOS)) {
    const q = bocas.find(p => p.id === id), l = LADEIRAS.find(p => p[0] === id), za = q && q.z0 > 22 ? q.z1 : b.z0, zb = q && q.z0 < 22 ? q.z0 : l ? l[1] : b.z1;      // só o trecho plano
    const zs = [za, ...b.lados.slice(1).map(p => p[0]).filter(z => z > za && z < zb), zb];
    for (let i = 1; i < zs.length; i++) { const m = meioDoBeco(b, (zs[i - 1] + zs[i]) / 2); vias.push({ id, x0: m - LARGO / 2, x1: m + LARGO / 2, z0: zs[i - 1] - (i > 1 ? QUINA : 0), z1: zs[i] + (i < zs.length - 1 ? QUINA : 0), y: y0 + b.y }); }
  }
  const ladeiras = LADEIRAS.map(([id, z0, z1, y]) => { const m = meioDoBeco(BECOS[id], z0); return { id, x0: m - LARGO / 2, x1: m + LARGO / 2, z0, z1, eixo: 'z', y0: y0 + BECOS[id].y, y1: y0 + y }; });
  const escadarias = [{ x0: 460, x1: 485, z0: 20, z1: 25, eixo: 'x', y0, y1: y0 + 10.5, uso: 'principal' },
    { x0: 500.2, x1: 514.8, z0: 20, z1: 25, eixo: 'x', y0: y0 + 16.88, y1: y0 + 23.02, uso: 'alto' },
    ...C.vielas.filter(v => !(v.f.id === 'S5' && v.z0 > 60)).map(v => ({ x0: v.x0, x1: v.x1, z0: v.z0, z1: v.z1, eixo: 'x', y0: y0 + (v.f.baixo ? v.a : O.cume(v.x0, v.x0, v.z0, v.z1)), y1: y0 + v.b, uso: 'viela' }))];
  juntarPisos(O.pisos);
  /* os degraus largos ficam por cima do relevo, e quem andava nele tinha a bota 14 cm dentro deles (até 31): o corpo anda numa
     rampa no meio dos degraus, como nas escadas de casa. O relevo ali é reto, então basta uma por escadaria */
  for (const q of escadarias) {
    const alto = [q.x0, q.x1].map(x => topoDaEscadaria(q, x, heightAt)), meio = (alto[1] - alto[0]) / degrausDaEscadaria(q) / 2;
    O.pisos.push({ x0: q.x0, x1: q.x1, z0: q.z0, z1: q.z1, ramp: true, axis: 'x', y0: alto[0] + meio, y1: alto[1] + meio, escadaria: true });
  }
  const montada = { pecas: O.pecas, pisos: O.pisos, telhados: O.telhados, casas: C.casas, caminhos: { nos: O.nos, arestas: O.arestas }, ...g, nus: fav.nus,
    lugar: { x: 497, z: 25, r: 68, nome: F.NOME }, vias, escadarias, bocas, ladeiras, arrimos, frades: L.frades, marcos: { ...L.marcos, torre }, portoes, entradas: [{ x: 460, z: 22.5 }, { x: 464.5, z: 4 }, { x: 459.5, z: 41 }].map(p => ({ ...p, y: heightAt(p.x, p.z) })) };
  reservas.set(montada, () => reservar(montada, fav, heightAt));
  montada.moveis = moveisDaFavela(montada, heightAt, q => livreParaMovel(montada, q));
  for (const m of montada.moveis) {
    for (const q of m.caixas) montada.pecas.push({ parte: m.tipo, movel: true, ...q });
    const t = TIPOS[m.tipo].topo; if (!t) continue;
    const { x0, x1, z0, z1, y1 } = caixaNoMundo([t[0], t[1], 0, t[4], t[2], t[3]], m.x, m.y, m.z, m.giro); montada.pisos.push({ x0, x1, z0, z1, y: y1, movel: true });
  }
  /* TELHADO CLIMÁTICO (js/cover.js) de toda peça com vão embaixo: cobertura, sacada, guarita, puxadinho, passarela, verga.
     A chuva só conhecia a laje das casas e as cobertas: debaixo do toldo, da sacada e do puxadinho chovia (2 300 de
     18 167 pontos debaixo de peça na semente 424242, test/favela-chuva.test.js). O vazado (noBullet) deixa passar */
  for (const p of montada.pecas) if (temVaoEmbaixo(p, heightAt)) montada.telhados.push({ x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, y: p.y1 });
  /* o que só segura bala não sustenta ninguém: o servidor tira do chão dele (montarSolo), senão o piloto que passa rente à telha conta como a pé */
  for (const p of montada.pecas) if (p.noCollide) p.soBala = true;
  /* o miolo, a mais de 3,5 m de onde um veículo chega: não vira corpo da física deles, que custa a cada passo em qualquer ponto do mapa */
  for (const p of montada.pecas) if (p.x0 > Math.max(468, frenteEm(p.z0) + 6, frenteEm(p.z1) + 6) && p.x1 < 534 && p.z0 > F.Z0 + 7 && p.z1 < F.Z1 - 7) p.semCarro = true;
  return montada;
}

const prontas = new WeakMap();
/* a favela deste relevo (null se ele não a tem), como pistaDoRelevo em js/estrada.js */
/* peça larga (meio metro nos dois lados) com ar embaixo onde cabe gota: é teto para a chuva */
function temVaoEmbaixo(p, heightAt) {
  return !p.noBullet && p.x1 - p.x0 >= 0.5 && p.z1 - p.z0 >= 0.5 && p.y0 - 1 > heightAt((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2) + 0.3;
}
export const favelaDoRelevo = heightAt => (heightAt && heightAt.favela) || null;
/* e ela montada em cima do relevo pronto: a mesma lista para o cliente, o servidor e os bots */
export function montadaDe(heightAt) {
  const fav = favelaDoRelevo(heightAt);
  if (!fav) return null;
  if (!prontas.has(fav)) prontas.set(fav, montar(fav, heightAt));
  return prontas.get(fav);
}
