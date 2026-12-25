/* ================================================================
   TELHADOS DO CAMPO — cabana e torre de vigia. Dado PURO: os triângulos que
   js/structures.js desenha são os que seguram bala (js/obstaculos.js).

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
import { dimensoesCabana } from './paredes.js';
import { TOWER } from './watchtower.js';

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

/* os telhados das construções de uma semente (`sitios`: js/paredes.js) */
export function telhadosDoCampo(sitios, heightAt) {
  const em = s => ({ x: s.x, z: s.z, y: heightAt(s.x, s.z) });
  return [
    ...sitios.filter(s => s.type === 'torre').map(s => telhadoDaTorre(em(s))),
    ...cabanasDe(sitios).filter(c => c.flip !== null).map(c => telhadoDaCabana({ ...em(c), flip: c.flip })),
  ];
}
