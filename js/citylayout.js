//# allFunctionsCalledOnLoad
/* ================================================================
   CITY_LAYOUT — fonte única do desenho urbano (dados + máscara espacial).
   PURO: sem THREE, sem DOM, sem Math.random. Determinístico e testável
   (node:test). Consumido por js/structures.js (gera ruas/prédios/props),
   por game.js (pintura do terreno) e pela grama (via cityGrassFactor).

   Coordenadas: LOCAIS = relativas ao centro da cidade (+x leste, +z sul).
   Funções expostas trabalham em coordenadas de MUNDO (subtraem o centro).

   CONTRATO MULTIPLAYER/EVENTO: os CENTROS dos 12 lotes (LOTS) espelham
   js/structures.js e city-destruction-protocol.js. Não mova centros de lote
   sem atualizar os três — o evento de destruição mira por eles.
   ================================================================ */

// centro fixo do distrito (espelho de CITY em js/terrain.js)
export const CITY_CENTER = { x: -340, z: 130 };
export const CITY_RADIUS = 95;

// núcleo pavimentado: dentro disso a grama só brota em canteiros/parques
export const CORE_RADIUS = 58;
// além disso a grama volta suavemente (borda verde ao redor da cidade)
export const GRASS_FADE0 = 56, GRASS_FADE1 = 82;

/* 12 lotes: centro (ox,oz) + largura + altura + arquétipo + fachada voltada.
   Os centros são o CONTRATO; largura/altura/arquétipo são livres.
   face: direção da entrada — 'N'|'S'|'E'|'O' (norte=-z, sul=+z, leste=+x).
   pele: o material da fachada (js/urbano.js); cor: o tom dele neste prédio.
   terreo: o que há no térreo dos que não têm sala; acento: a cor do letreiro e do toldo;
   nome: o que o letreiro diz. Os térreos com sala são as lojas mobiliadas, e o nome
   delas é o da loja (js/mobilia-cidade.js): uma loja, um letreiro. */
export const LOTS = [
  { ox: -34, oz: -28, w: 11, h: 22, arch: 'office',  face: 'E', pele: 'vidro', cor: 0xd2e6f2, terreo: 'saguao', acento: 0x2c3038, nome: 'HOTEL NEXUS' },
  { ox: -16, oz: -34, w: 12, h: 16, arch: 'resid',   face: 'S', pele: 'tijolo', cor: 0xffffff, acento: 0x27566b },
  { ox: 4,   oz: -30, w: 10, h: 26, arch: 'office',  face: 'S', pele: 'concreto', cor: 0xf4efe4, terreo: 'loja', acento: 0x7a2f2a, nome: 'LIVRARIA' },
  { ox: 38,  oz: -26, w: 13, h: 18, arch: 'commerc', face: 'S', pele: 'reboco', cor: 0xffd9a0, acento: 0x8a3b2c },
  { ox: -40, oz: -2,  w: 10, h: 14, arch: 'service', face: 'E', pele: 'tijolo', cor: 0xd8c0b0, terreo: 'oficina', acento: 0x31506b, nome: 'OFICINA' },
  { ox: -38, oz: 44,  w: 12, h: 20, arch: 'resid',   face: 'N', pele: 'reboco', cor: 0xf2b8a0, acento: 0x3f5f3a },
  { ox: -14, oz: 42,  w: 11, h: 24, arch: 'office',  face: 'N', pele: 'vidro', cor: 0xf0d2a8, terreo: 'loja', acento: 0x2d4a3e, nome: 'CAFÉ CENTRAL' },
  { ox: 8,   oz: 44,  w: 12, h: 15, arch: 'commerc', face: 'N', pele: 'tijolo', cor: 0xffe2c4, terreo: 'loja', acento: 0xa8432c, nome: 'PADARIA SOL' },
  { ox: 40,  oz: 8,   w: 11, h: 19, arch: 'corner',  face: 'O', pele: 'reboco', cor: 0xffffff, terreo: 'loja', acento: 0x24466e, nome: 'MODA & CIA' },
  { ox: 42,  oz: 42,  w: 13, h: 28, arch: 'office',  face: 'O', pele: 'concreto', cor: 0xdde6ea, acento: 0x9a6a1f },
  { ox: -44, oz: 18,  w: 9,  h: 12, arch: 'service', face: 'E', pele: 'reboco', cor: 0xb4cad6, terreo: 'oficina', acento: 0x8a5a22, nome: 'BORRACHARIA' },
  { ox: 16,  oz: -8,  w: 9,  h: 13, arch: 'commerc', face: 'O', pele: 'tijolo', cor: 0xf0a890, terreo: 'loja', acento: 0x3c6b46, nome: 'SORVETES' },
];

/* profundidade fixa (determinística) por lote — antes vinha de rand(0.8,1.1).
   Mantida estável pra colisão/telhado/máscara casarem em todos os clientes. */
export function lotDepth(lot) { return +(lot.w * 0.95).toFixed(2); }

/* ruas em coordenadas LOCAIS {x0,x1,z0,z1}. Centros mantêm as linhas antigas
   (avenida em z=+26, transversal em x=+26): threads pelos vãos entre prédios. */
export const ROADS = [
  { id: 'avenida', x0: -34, x1: 52, z0: 20, z1: 31 },  // principal, leste-oeste (11 larg)
  { id: 'cross',   x0: 21,  x1: 31, z0: -34, z1: 52 }, // transversal, norte-sul (10 larg)
  { id: 'apron',   x0: -13, x1: 13, z0: 9,  z1: 31 },  // liga porta sul da torre à avenida
];
const SIDEWALK_W = 2.4;   // largura da calçada que borda cada rua
/* os postes das duas entradas: um par na beira da estrada, depois do fim da calçada da
   transversal (js/paredes.js). `hx`: para onde vai o braço (1,4 m). No pé e debaixo do
   braço não nasce capim: a lâmina saía pela base e crescia debaixo da luminária */
export const POSTES_DAS_ENTRADAS = Object.freeze([60, -43].flatMap(z => [-1, 1].map(s =>
  Object.freeze({ x: s < 0 ? ROADS[1].x0 - SIDEWALK_W - 0.5 : ROADS[1].x1 + SIDEWALK_W + 0.5, z, hx: -s }))));
const LIVRE_DO_POSTE = 0.6;
const noPeDoPoste = (lx, lz) => POSTES_DAS_ENTRADAS.some(p => Math.abs(lz - p.z) < LIVRE_DO_POSTE
  && (lx - p.x) * p.hx > -LIVRE_DO_POSTE && (lx - p.x) * p.hx < 1.4 + LIVRE_DO_POSTE);
const CURB_H = 0.16;      // altura do meio-fio

// praça: disco pavimentado ao redor da Torre Nexus (entrada desobstruída)
export const PLAZA = { r: 23 };
// canteiros verdes (grama permitida) — locais e pequenos
export const GREENS = [
  { x0: -19, x1: -11, z0: -17, z1: -9 },  // canteiro NO da praça
  { x0: 10,  x1: 18,  z0: -17, z1: -13.4 }, // canteiro NE da praça: para antes da loja do lote 11 e do toldo dela
  { x0: -31, x1: -19.4, z0: -15, z1: 1 }, // pracinha verde a oeste (lote livre), a uma guia do canteiro NO
];

/* a QUADRA: o piso que vai da calçada até a parede dos prédios. Era terra com
   capim entre a rua e a fachada. Fora dela, o chão natural. */
export const QUADRA = { x0: -53, x1: 53, z0: -42, z1: 52 };
// o ramal norte da estrada passa por aqui: faixa de rolamento, nada por cima
const RAMAL_N = { x0: 19, x1: 33, z0: -42, z1: -34 };

/* ---------- helpers de geometria (locais) ---------- */
function inRect(lx, lz, r) { return lx >= r.x0 && lx <= r.x1 && lz >= r.z0 && lz <= r.z1; }
function inRectPad(lx, lz, r, p) { return lx >= r.x0 - p && lx <= r.x1 + p && lz >= r.z0 - p && lz <= r.z1 + p; }

export function footprintRect(lot, pad = 0) {
  const d = lotDepth(lot);
  return { x0: lot.ox - lot.w / 2 - pad, x1: lot.ox + lot.w / 2 + pad,
    z0: lot.oz - d / 2 - pad, z1: lot.oz + d / 2 + pad };
}

// torre no centro (footprint 18×18)
const TOWER_HALF = 9;

/* os retângulos prontos: a grama consulta isto POR LÂMINA, e refazer a conta (com o
   `toFixed` do lotDepth) a cada consulta era metade do custo dela na cidade */
const PREDIOS = LOTS.map(lot => footprintRect(lot, 0.6));

/* categorias em coordenadas LOCAIS (barato: só retângulos/discos) */
function localCategory(lx, lz) {
  // torre e prédios: footprint (sem grama, chão sob prédio)
  if (Math.abs(lx) <= TOWER_HALF + 0.5 && Math.abs(lz) <= TOWER_HALF + 0.5) return 'footprint';
  for (const r of PREDIOS) if (inRect(lx, lz, r)) return 'footprint';
  return pavimento(lx, lz);
}
/* o piso desenhado em (lx, lz), sem olhar prédio: encostado na parede ele continua */
export function pavimento(lx, lz) {
  // canteiros verdes têm prioridade sobre a praça/asfalto
  for (const g of GREENS) if (inRect(lx, lz, g)) return 'green';
  // ruas (asfalto)
  for (const r of ROADS) if (inRect(lx, lz, r)) return 'road';
  // calçadas: faixa ao redor das ruas
  for (const r of ROADS) if (inRectPad(lx, lz, r, SIDEWALK_W)) return 'sidewalk';
  // praça pavimentada ao redor da torre
  if (Math.hypot(lx, lz) <= PLAZA.r) return 'plaza';
  return null; // solo urbano comum (nem pavimento nem verde definido)
}
/* piso da quadra em (lx, lz): dentro dela e em nenhuma das outras categorias */
export function naQuadra(lx, lz) { return inRect(lx, lz, QUADRA) && !inRect(lx, lz, RAMAL_N) && localCategory(lx, lz) === null; }
/* A quadra em polígonos [[x, z], ...] LOCAIS que não cruzam nem os triângulos do
   relevo (células de `grade` m em coordenadas de MUNDO, diagonal b–d) nem o
   contorno de rua, calçada, canteiro ou prédio: cada um é plano sobre o chão.
   Cada célula do relevo só se parte nas linhas que passam por ELA. */
const PEGADAS = LOTS.map(lot => footprintRect(lot, 0));
const CALCADAS = ROADS.map(r => ({ x0: r.x0 - SIDEWALK_W, x1: r.x1 + SIDEWALK_W, z0: r.z0 - SIDEWALK_W, z1: r.z1 + SIDEWALK_W }));
export function ladrilhosDaQuadra(grade) {
  const recortes = [QUADRA, RAMAL_N, ...PEGADAS, ...GREENS, ...CALCADAS], out = [];
  const pisa = (r) => {
    const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2;
    if (!inRect(x, z, QUADRA) || inRect(x, z, RAMAL_N) || PEGADAS.some(p => inRect(x, z, p)) ||
        GREENS.some(g => inRect(x, z, g)) || CALCADAS.some(c => inRect(x, z, c))) return false;
    // a praça é um disco: o ladrilho cortado pela borda dela entra inteiro
    return Math.max(Math.abs(r.x0), Math.abs(r.x1)) ** 2 + Math.max(Math.abs(r.z0), Math.abs(r.z1)) ** 2 > PLAZA.r ** 2;
  };
  const passos = (q0, q1, c) => { const l = []; for (let k = Math.floor((q0 + c) / grade); k * grade < q1 + c; k++) l.push([Math.max(q0, k * grade - c), Math.min(q1, (k + 1) * grade - c)]); return l; };
  for (const [cx0, cx1] of passos(QUADRA.x0, QUADRA.x1, CITY_CENTER.x)) for (const [cz0, cz1] of passos(QUADRA.z0, QUADRA.z1, CITY_CENTER.z)) {
    const xs = [cx0, cx1], zs = [cz0, cz1];
    for (const r of recortes) {
      if (r.x0 >= cx1 || r.x1 <= cx0 || r.z0 >= cz1 || r.z1 <= cz0) continue;
      for (const x of [r.x0, r.x1]) if (x > cx0 + 1e-6 && x < cx1 - 1e-6 && !xs.includes(x)) xs.push(x);
      for (const z of [r.z0, r.z1]) if (z > cz0 + 1e-6 && z < cz1 - 1e-6 && !zs.includes(z)) zs.push(z);
    }
    xs.sort((p, q) => p - q); zs.sort((p, q) => p - q);
    for (let j = 1; j < zs.length; j++) {
      let ult = null;
      for (let i = 1; i < xs.length; i++) {
        const r = { x0: xs[i - 1], x1: xs[i], z0: zs[j - 1], z1: zs[j] };
        if (!pisa(r)) { ult = null; continue; }
        if (ult) ult.x1 = r.x1; else out.push(ult = r);
      }
    }
  }
  const polis = [];
  for (const r of out) {
    const ox = Math.floor((r.x0 + r.x1 + 2 * CITY_CENTER.x) / 2 / grade) * grade - CITY_CENTER.x;
    const oz = Math.floor((r.z0 + r.z1 + 2 * CITY_CENTER.z) / 2 / grade) * grade - CITY_CENTER.z;
    const lado = ([x, z]) => (x - ox) + (z - oz) - grade, cantos = [[r.x0, r.z0], [r.x0, r.z1], [r.x1, r.z1], [r.x1, r.z0]];
    for (const s of [-1, 1]) {
      const p = [];
      for (let i = 0; i < 4; i++) {
        const a = cantos[i], b = cantos[(i + 1) % 4], fa = lado(a) * s, fb = lado(b) * s;
        if (fa >= 0) p.push(a);
        if ((fa > 1e-9 && fb < -1e-9) || (fa < -1e-9 && fb > 1e-9)) { const t = fa / (fa - fb); p.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      }
      if (p.length > 2 && Math.abs(p.reduce((q, [x, z], i) => { const [u, v] = p[(i + 1) % p.length]; return q + x * v - u * z; }, 0)) > 1e-4) polis.push(p);
    }
  }
  return polis;
}

/* ================= API de MUNDO ================= */
export function cityCategory(x, z) { return localCategory(x - CITY_CENTER.x, z - CITY_CENTER.z); }
/* o que a RODA pisa: a quadra entre a calçada e os prédios é piso duro como ela */
export const pisoDaRoda = (x, z) => cityCategory(x, z) || (naQuadra(x - CITY_CENTER.x, z - CITY_CENTER.z) ? 'sidewalk' : null);

export function isCityPaved(x, z) {
  const c = cityCategory(x, z);
  return c === 'road' || c === 'sidewalk' || c === 'plaza';
}
export function isCityRoad(x, z) { return cityCategory(x, z) === 'road'; }
export function isCitySidewalk(x, z) { return cityCategory(x, z) === 'sidewalk'; }
export function isCityFootprint(x, z) { return cityCategory(x, z) === 'footprint'; }

/* o canteiro é gramado: metade da altura do capim do campo. E rente à laje não nasce
   lâmina, porque ela se inclina e atravessava a quina da calçada */
const GRAMADO = 0.5, RENTE = 0.3;
/* fator de grama [0..1] consultado pela grama por lâmina.
   0 = colapsa (asfalto/calçada/praça/footprint); 1 = grama cheia.
   Núcleo urbano é pelado; canteiro = GRAMADO; borda 56→82 volta ao verde. */
export function cityGrassFactor(x, z) {
  const lx = x - CITY_CENTER.x, lz = z - CITY_CENTER.z;
  const d = Math.hypot(lx, lz);
  if (d > GRASS_FADE1 + 8) return 1;              // fora da influência urbana
  const cat = localCategory(lx, lz);
  if (cat === 'green') return GREENS.some(g => inRectPad(lx, lz, g, -RENTE)) ? GRAMADO : 0;   // canteiro: capim aparado, longe da guia
  if (cat || naQuadra(lx, lz)) return 0;          // pavimento ou footprint: sem grama
  for (const r of ROADS) if (inRectPad(lx, lz, r, SIDEWALK_W + RENTE)) return 0;
  if (noPeDoPoste(lx, lz)) return 0;
  // vão urbano sem categoria: pelado no núcleo, volta suave na borda
  if (d <= GRASS_FADE0) return 0;
  return Math.min(1, (d - GRASS_FADE0) / (GRASS_FADE1 - GRASS_FADE0));
}

export const CITY_CONST = { SIDEWALK_W, CURB_H, TOWER_HALF };
