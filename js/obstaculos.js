//# allFunctionsCalledOnLoad
/* ================================================================
   OBSTÁCULOS — o que barra a bala FORA das construções, como DADO PURO:
   árvores, pedras, cactos, a tenda do acampamento e os POIs (mercado,
   refúgio na árvore, barris).

   Sem THREE, sem DOM, sem Math.random. É o irmão de js/paredes.js: o
   cliente (game.js, js/amb.js) desenha e registra no `obstaclesNear` o que
   este módulo descreve, e os bots (scripts/bots.js) chamam EXATAMENTE a
   mesma função em Node, só com a semente e o relevo — por isso enxergam as
   mesmas pedras e árvores que o jogador (critério B7 de docs/mobile).

   ── Por que existe ───────────────────────────────────────────────
   Árvores, pedras e cactos nasciam do `Math.random` GLOBAL seedado, no
   ponto em que o stream estava depois de terreno + grama + construções
   (~1,59 milhão de sorteios na semente 424242). O Node não reconstrói
   isso, e o bot via e atirava através de pedra (33 de 41 pares no laudo
   070502f) e de árvore (21 de 23) — a vítima recusava o dano por cobertura
   (`youWereHit` → `rayBlockedAt`), mas o traçante batia na pedra na frente
   do jogador: é a sensação de wallhack.

   Agora cada família sorteia num PRNG PRÓPRIO derivado só da semente, e o
   stream global não é mais consumido aqui. Consequências:
     • obstáculos = f(semente, relevo, sítios das construções);
     • árvores, pedras e cactos mudaram de lugar UMA vez para cada semente
       (decisão do dono, 2026-09-28, a mesma aceita para os prédios);
     • o stream global encurtou: tudo que o consome DEPOIS da vegetação
       (flores, pickups, inimigos, bichos, noite, alien…) também mudou uma
       vez. Terreno, grama, construções e baús não mudaram (nascem antes ou
       têm sorteio próprio) — prova no relatório da entrega e em
       test/paridade-semente/obstaculos-paridade.js;
     • os POIs já tinham sorteio próprio (0xBEEF) e continuam no MESMO
       lugar; o que muda é que a planta deles sai daqui, síncrona, e as
       árvores passam a evitá-los ao nascer (antes nasciam dentro, eram
       apagadas da tela quando o GLB chegava e o colisor ficava lá,
       invisível, barrando bala).

   ── Contrato ─────────────────────────────────────────────────────
   `construirObstaculos` devolve `solidos` — a lista {x, z, r, category,
   sourceId} que o cliente registra com `addObstacle` — e o que cada família
   precisa para ser desenhada. test/paridade-semente/obstaculos-paridade.js sobe o jogo
   real e compara a grade do `obstaclesNear` com o Node, obstáculo a
   obstáculo (1e-6). As medidas dos GLBs dos POIs (PROPS) são ESPELHO: o
   cliente usa a medida real para o colisor, então se o GLB mudar a
   paridade acusa.

   ── A regra da bala ──────────────────────────────────────────────
   `rayBlockedAt` (game.js) barra o raio num círculo de raio r·√0,8 em torno
   do obstáculo, só até 3,4 m acima do chão do ponto (BALA). A consulta dos
   bots (`criarConsultaObstaculos`) usa a MESMA regra; as duas são contínuas
   (o cliente amostrava a cada 1,6 m e a bala passava por metade dos cactos
   e árvores). Única diferença: no cliente o cilindro que CONTÉM a origem não
   barra a reta (granada no pé do tronco). A paridade mede isso contra o
   `rayBlockedAt` de verdade.
   ================================================================ */
import { mulberry32, sementeNormalizada, medirSitioCastelo, aterroDoPe } from './paredes.js';
import { planejarAtracoes } from './maptoys-core.js';
import { pistaDoRelevo } from './estrada.js';
import { favelaDoRelevo } from './favela.js';
import { paradasDe, moveisDe } from './paradas.js';
import { pegadasDoMundo, criarChaoLimpo, disco } from './chaolimpo.js';
import { telhadosDoCampo } from './telhados.js';
import { sitioDoDisco, CASCO } from './navecaida.js';
import { solidosDoMercado } from './mercado.js';

const TAU = Math.PI * 2;

/* ---------------- sorteios próprios ----------------
   Os sais separam estes streams dos outros derivados da semente (baús
   0xC0FFEE, POIs 0xBEEF, escombros 0xC1DADE, detalhe 0xB111D5, construções
   0xED1F1C, plano da partida 0x9E3779B9, cidade 0xC17DE57). Uma família por
   stream: mexer nas pedras não move árvore nem cacto. */
export const SAL_ARVORES = 0xA2B0E5;
export const SAL_PEDRAS = 0x9ED2A5;
export const SAL_CACTOS = 0xCAC705;
export const SAL_POIS = 0xBEEF;      // o de sempre (era o `poiSeed` do game.js)

const rngDe = (worldSeed, sal) => mulberry32((sementeNormalizada(worldSeed) ^ sal) >>> 0);
export const rngArvores = worldSeed => rngDe(worldSeed, SAL_ARVORES);
export const rngPedras = worldSeed => rngDe(worldSeed, SAL_PEDRAS);
export const rngCactos = worldSeed => rngDe(worldSeed, SAL_CACTOS);
export const rngPois = worldSeed => rngDe(worldSeed, SAL_POIS);

const sorteador = rng => (a = 1, b) => (b === undefined ? rng() * a : a + rng() * (b - a));

/* ---------------- constantes ---------------- */
export const VEGETACAO = Object.freeze({
  LIMITE: 0.47,            // × WORLD_SIZE: faixa onde árvore/pedra/cacto nascem
  PISTA_LIVRE_M: 4,        // do asfalto e das paradas ao tronco mais perto
  CIDADE_LIVRE_M: 92,      // nada de vegetação no distrito urbano
  ARVORE_LIVRE_M: 1.5,     // da pegada de uma construção ao pé da árvore (js/chaolimpo.js)
  CACTOS_MAX: 160,         // capacidade da InstancedMesh dos cactos (game.js)
});
/* ESPELHO de RIGID_CLEAR_RADIUS (js/castle.js, `excludesGuardRoute`): a rota
   do Golem não tem colisor rígido. castle.js importa THREE + GLTFLoader e o
   Node não o carrega; a paridade lê `Structures.castle.rigidClearRadius`. */
export const CASTELO_ROTA_LIVRE_M = 49;

/* a regra do `rayBlockedAt` (game.js): círculo r·√0,8, até 3,4 m do chão */
export const BALA = Object.freeze({ FATOR_R2: 0.8, TETO_M: 3.4 });
/* FAIXA ABSOLUTA: o obstáculo com `y1` (fatia de tronco) barra só com a
   altura da bala em [y0, y1), no MUNDO — não "até 3,4 m acima do chão do
   ponto". Exata e sem relevo: o tronco deslocado do pivô não depende do
   chão debaixo dele. Devolve o trecho do parâmetro u da reta y + dy·u que
   fica na faixa. */
export function trechoNaFaixa(y, dy, y0, y1) {
  if (Math.abs(dy) < 1e-12) return y >= y0 && y < y1 ? [-Infinity, Infinity] : [Infinity, -Infinity];
  const u0 = (y0 - y) / dy, u1 = (y1 - y) / dy;
  return u0 < u1 ? [u0, u1] : [u1, u0];
}

/* tenda em A do acampamento inicial (js/amb.js) */
export const TENDA = Object.freeze({ x: 5.6, z: -4.2, r: 1.3,
  // o acampamento se assenta no chão de (2, −2) (js/amb.js, campY); a cumeeira
  // da tenda em A fica 1,234 m acima (plano 1,5 × 2,3 girado 0,96 rad, +0,62)
  CAMPO: Object.freeze({ x: 2, z: -2 }), CUMEEIRA: 1.234 });
/* a faixa de altura da tenda: do chão do acampamento até a cumeeira */
export function faixaDaTenda(heightAt) {
  const campY = heightAt(TENDA.CAMPO.x, TENDA.CAMPO.z);
  return { y0: campY - 50, y1: campY + TENDA.CUMEEIRA };
}

/* Medidas dos GLBs dos POIs na escala do jogo — ESPELHO do que
   Scenery.prop mede (`meia` = max(size.x, size.z) / 2 com a altura pedida).
   O cliente registra o colisor com a medida REAL; se o arquivo mudar, a
   paridade acusa. */
export const PROPS = Object.freeze({
  mercado: Object.freeze({ altura: 7, meia: 6.37004667679303 }),
  /* o refúgio é uma ILHA de pedra com a casa na árvore em cima: apoiada na ponta de baixo, o gramado
     dela ficava 3 m no ar. `afunda` põe o gramado rente ao chão. `corpo` é o círculo das raízes com a
     escada, até a cumeeira da casa (`topo`); `fatias` é o tronco e a casa para a bala — [x, z, raio
     desenhado, até que altura do chão], no eixo do modelo. As raízes são arcos vazados: até 1 m a
     bala passa entre elas (test/refugio-chao.test.js) */
  refugio: Object.freeze({ altura: 13, meia: 5.695140938972557, afunda: 3, topo: 7.55, corpo: Object.freeze([-0.1, -0.3, 1.3]),
    fatias: Object.freeze([[0, 0, 0, 1], [-0.16, -0.19, 0.45, 1.25], [-0.11, -0.19, 0.49, 1.55], [-0.13, -0.14, 0.44, 1.8], [-0.08, -0.14, 0.36, 2.05], [-0.04, -0.14, 0.34, 3.05],
      [-0.04, -0.08, 0.38, 4.1], [0.04, -0.26, 0.48, 4.5], [-0.02, -0.32, 0.75, 5.3], [-0.08, -0.26, 1.1, 6.35], [-0.04, -0.34, 1.4, 6.9], [-0.04, -0.29, 1.2, 7.5]]) }),
  /* barril: a altura é a do GLB (Scenery.prop, game.js); o raio DESENHADO,
     medido por raios na malha a 20/50/80 % da altura, é 0,34–0,41 (média
     0,37) — 0,42 põe a bala a 0,376 e o corpo onde o CANNON já estava
     (BARRIL_R). Era 0,55: a caixa do modelo girado, 12 cm mais larga que o
     barril (test/malha-desenhada/cacto-colisor.js). */
  barril: Object.freeze({ r: 0.42, altura: 1.05 }),
});
/* os sólidos do refúgio `r` (planejarPois) no mundo: o tronco para o corpo, as fatias para a bala */
function solidosDoRefugio(r, chao) {
  const { corpo, fatias, topo } = PROPS.refugio, c = Math.cos(r.ry), sn = Math.sin(r.ry);
  const em = (x, z) => ({ x: r.x + x * c + z * sn, z: r.z - x * sn + z * c, category: 'rigid', sourceId: 'refúgio' });
  let y0 = chao;
  return [{ ...em(corpo[0], corpo[1]), r: corpo[2], bala: false, corpoAte: chao + topo },
    ...fatias.map(([x, z, raio, ate]) => { const y1 = chao + ate, o = { ...em(x, z), r: raio / Math.sqrt(BALA.FATOR_R2), corpo: false, y0, y1 }; y0 = y1; return o; }).filter(o => o.r)];
}
/* colisor-círculo de cada família (o cliente registra com estas contas) */
export const raioDaArvore = s => 0.45 * s;

/* ---------------- árvore: o MODELO e os TRONCOS ----------------
   De perto (< 70 m) cada árvore é um de quatro GLBs (game.js,
   `treeVariantMeshes`, na ordem de ARVORE.MODELOS), e o tronco deles NÃO
   fica no pivô: na retorcida está a ~1 m do centro, o bosquete tem três em
   fila, e o quarto modelo são duas MUDAS a ±2,2 m (caule de ~10 cm até
   0,8 m e folhas até 1,25 m) com o meio vazio. O colisor era um círculo de
   0,45·s no pivô para todas: o jogador atravessava o tronco desenhado e
   batia num pilar invisível, a bala idem, e o bot (mesma lista) via e
   atirava através do tronco.

   TRONCOS[v]: os troncos do modelo v, cada um em FATIAS de altura
   [dx, dz, r, até] em coordenadas do modelo (escala 1, pivô no chão, antes
   do giro): centro, raio da MADEIRA e topo da fatia (null = até o teto da
   bala). O tronco afina (a retorcida vai de r 0,44 a 0,26 entre 0,5 e
   1,8 m) e inclina (o pinheiro do bosquete deita ~0,4 m nesse trecho): um
   círculo só erra 10–15 cm numa ponta ou na outra, e fatia de 0,6 m ainda
   erra ±13 cm no pinheiro. Fatias de 0,3 m; cada uma é o círculo que
   melhor reproduz a SILHUETA dos cortes da faixa (largura projetada em 16
   direções — a caixa do contorno superestima a base com raízes). ESPELHO dos GLBs, medido
   cortando a geometria assada (Scenery.bakedGeometry, altura normalizada)
   por planos horizontais a cada 0,1 m; test/malha-desenhada/arvores-colisor.js varre
   a MALHA desenhada e acusa se o modelo mudar. Raízes e moitas abaixo de
   0,5 m ficam de fora; muda é folha, não madeira: não segura bala nem
   corpo.

   O colisor guarda r_madeira/√BALA.FATOR_R2: a regra da bala (r·√0,8) cai
   exatamente na casca, e o corpo do jogador para ~4 cm antes dela.

   Qual modelo e qual escala eram decididos no game.js DEPOIS do GLB chegar
   (e o colisor não sabia); agora são dado da árvore (planejarArvores), pelo
   número da candidata e o bioma, sem sorteio — o stream não muda. */
export const ARVORE = Object.freeze({
  MODELOS: Object.freeze(['giant_low_poly_tree', 'low_poly_tree_with_twisting_branches',
    'low_poly__tree_assets', 'low_poly_tree_log_and_stump']),
  TRONCOS: Object.freeze([
    // gigante
    [[[-0.08, 0.43, 0.61, 0.8], [-0.08, 0.39, 0.54, 1.1], [-0.08, 0.35, 0.51, 1.4], [-0.08, 0.30, 0.48, 1.7], [-0.08, 0.25, 0.45, null]]],
    // retorcida
    [[[0.14, -1.00, 0.44, 0.8], [0.15, -1.04, 0.37, 1.1], [0.12, -1.05, 0.31, 1.4], [0.08, -1.04, 0.26, 1.7], [0.06, -1.02, 0.26, null]]],
    // bosquete: árvore seca, pinheiro, árvore vermelha e o toco de galho da seca (raio 0: até ali não há madeira)
    [[[3.25, -0.10, 0.405, 0.8], [3.05, -0.01, 0.357, 1.1], [3.08, -0.04, 0.309, 1.4], [3.19, -0.07, 0.267, 1.7], [3.30, 0.11, 0.219, null]],
      [[0.67, 0.03, 0.394, 0.8], [0.67, 0.04, 0.349, 1.1], [0.53, 0.04, 0.309, 1.4], [0.34, 0.05, 0.278, 1.7], [0.27, 0.04, 0.232, null]],
      [[-3.39, 0.13, 0.322, 0.8], [-3.40, 0.02, 0.249, 1.1], [-3.40, -0.09, 0.200, 1.4], [-3.40, -0.18, 0.161, 1.7], [-3.51, -0.22, 0.172, null]],
      [[3.52, 0.12, 0, 1.15], [3.52, 0.12, 0.08, 1.27], [3.67, 0.16, 0.08, 1.4]]],
    // mudas
    [],
  ].map(troncos => Object.freeze(troncos.map(fatias => Object.freeze(fatias.map(f => Object.freeze(f))))))),
  /* PÉS: o que cada modelo encosta no chão — disco [dx, dz, r, y] (raiz, toco e
     caule; `y` é a altura da base dele no modelo), medido nas ilhas da malha.
     O bosquete são três árvores e um toco em 8 m de fila: com a altura do pivô,
     87 dos 105 da semente 424242 tinham um pé a mais de 30 cm no ar, o pior a
     2,5 m (`assentar`) */
  PES: Object.freeze([
    [[-0.08, 0.5, 0.75, 0]],
    [[0.11, -0.92, 0.54, 0]],
    [[-3.42, 0.27, 0.8, 0], [-1.23, 0.05, 0.55, 0.11], [0.7, 0.05, 0.9, 0.11], [3.2, -0.4, 0.95, 0.11]],
    [[0, -2.2, 0.45, 0], [0, 2.1, 0.45, 0]],
  ]),
  ALCANCE: 4.3,           // do pivô à borda do pé mais distante (o bosquete)
  DESNIVEL_MAX: 0.7,      // bosquete em chão mais torto que isto vira a retorcida, de um pé só
  /* o tronco em que a árvore procedural de LONGE fica (-1: nenhuma — de
     longe não se desenha árvore grande onde de perto há muda) */
  PRINCIPAL: Object.freeze([0, 0, 1, -1]),
  AFUNDA: 0.15,   // a instância desce 15 cm no chão (game.js, rebucketTrees)
});
/* campo: retorcidas; floresta: bosquetes densos; 1 em 12 mudas; a
   gigante é marco raro (1 em 40, só em bioma de mata) */
export function modeloDaArvore(i, bio) {
  return (i % 40 === 0 && bio > 0.3) ? 0
    : (i % 12 === 0) ? 3
      : bio > 0.34 ? (i % 2 ? 1 : 2) : (i % 3 === 0 ? 2 : 1);
}
/* muda não vira gigante; a gigante é imponente (pelo índice: sem sorteio) */
export function escalaDoModelo(i, modelo, s) {
  return modelo === 3 ? 0.8 + (i % 5) * 0.1 : modelo === 0 ? 1.2 + (i % 5) * 0.1 : s;
}
/* as fatias de tronco de uma árvore no MUNDO: { x, z, rMadeira, y0, y1,
   tronco } — y0/y1 alturas absolutas. A base da instância é o chão do pivô
   menos AFUNDA; a primeira fatia desce até bem abaixo do chão e a última
   sobe até o teto da bala acima do chão do pivô. Giro do three:
   (x, z) → (x cos + z sen, −x sen + z cos). */
export function troncosDaArvore(a) {
  const c = Math.cos(a.rot), sn = Math.sin(a.rot), base = a.y - ARVORE.AFUNDA;
  const out = [];
  ARVORE.TRONCOS[a.modelo].forEach((fatias, tronco) => {
    let y0 = a.y - 50;
    for (const [dx, dz, r, ate] of fatias) {
      const y1 = ate === null ? a.y + BALA.TETO_M : base + ate * a.s;
      if (r) out.push({ x: a.x + (dx * c + dz * sn) * a.s, z: a.z + (-dx * sn + dz * c) * a.s, rMadeira: r * a.s, y0, y1, tronco });
      y0 = y1;
    }
  });
  return out;
}
/* os pés da árvore no mundo (o mesmo giro dos troncos) */
export function pesDaArvore(a) {
  const c = Math.cos(a.rot), sn = Math.sin(a.rot);
  return ARVORE.PES[a.modelo].map(([dx, dz, r, y]) => ({ x: a.x + (dx * c + dz * sn) * a.s, z: a.z + (-dx * sn + dz * c) * a.s, r: r * a.s, y: y * a.s }));
}
/* ASSENTAR: o modelo é rígido e o chão não é plano. Primeiro o giro: entre 24,
   o mais perto do sorteado que deixa os pés na mesma altura a menos de 10 cm do
   melhor — em ladeira a fila do bosquete acompanha a curva de nível. Depois a
   altura: desce até o pé mais baixo encostar em toda a volta. `serve(a)` diz se
   a árvore pode ficar assim. Sem sorteio: o stream é o mesmo. */
function assentar(a, heightAt, serve) {
  let b = a;
  if (ARVORE.PES[a.modelo].length > 1) {
    const giros = [];
    for (let k = 0; k < 24; k++) {
      const g = { ...a, rot: a.rot + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * TAU / 24 };
      const ys = pesDaArvore(g).map(p => heightAt(p.x, p.z) - p.y);
      giros.push({ g, desnivel: Math.max(...ys) - Math.min(...ys) });
    }
    const melhor = [...giros].sort((p, q) => p.desnivel - q.desnivel).find(q => serve(q.g)).desnivel;
    b = giros.find(q => q.desnivel <= melhor + 0.1 && serve(q.g)).g;
    if (melhor > ARVORE.DESNIVEL_MAX && serve({ ...a, modelo: 1 })) b = { ...a, modelo: 1 };
  }
  let base = b.y - ARVORE.AFUNDA;
  for (const p of pesDaArvore(b)) for (let i = 0; i < 8; i++)
    base = Math.min(base, heightAt(p.x + Math.cos(i * TAU / 8) * p.r * 0.7, p.z + Math.sin(i * TAU / 8) * p.r * 0.7) - p.y);
  return { ...b, y: base + ARVORE.AFUNDA };
}
export const raioDaPedra = s => s * 0.8;

/* ---------------- pedra: a FORMA desenhada ----------------
   A pedra do game.js é um IcosahedronGeometry(1, 1) do three (cada face
   em 4: cantos e pontos médios, tudo no raio 1) deformado pelo simplex do
   terreno (n = 1 + ruído·0,28; y × 0,78), escalado (s·scX, s, s·scZ),
   girado (rX, rY, rZ, ordem XYZ) e posto em (x, y, z). O colisor era UM
   círculo de 0,8·s no centro, até 3,4 m do chão: a bala parava a 0,72·s
   enquanto a pedra desenhada ia de ~0,6·s a 1,66·s conforme o eixo (a
   borda visível não segurava bala), e a bala que passava POR CIMA de uma
   pedra baixa parava no ar (test/malha-desenhada/pedras-colisor.js).

   Agora a BALA usa a pedra de verdade: os MESMOS 80 triângulos,
   reconstruídos aqui (sem three) com a mesma deformação e a mesma matriz, e
   a reta é cortada contra eles (Möller–Trumbore) — exato, reentrância
   inclusive. Fatia em altura não serve (a pedra é domo: o contorno encolhe
   rápido perto do topo) e casco convexo tapa as reentrâncias (bala parando
   no ar até 25 cm fora da pedra). O CORPO continua com o círculo de sempre
   (`bala: false`); a malha não empurra ninguém (`corpo: false`). */
const ICO_T = (1 + Math.sqrt(5)) / 2;
const ICO_V = [-1, ICO_T, 0, 1, ICO_T, 0, -1, -ICO_T, 0, 1, -ICO_T, 0, 0, -1, ICO_T, 0, 1, ICO_T,
  0, -1, -ICO_T, 0, 1, -ICO_T, ICO_T, 0, -1, ICO_T, 0, 1, -ICO_T, 0, -1, -ICO_T, 0, 1];
const ICO_F = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
  3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
/* os 80 triângulos da pedra-base, deformados, com a normal para FORA
   (coordenadas do modelo) — a subdivisão do PolyhedronGeometry: cantos e
   pontos médios de cada face, projetados no raio 1 */
export function formaDaPedra(noise) {
  const unit = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  const meio = (a, b) => unit([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  const def = v => { const n = 1 + noise(v[0] * 1.7 + 9, v[1] * 1.7 - 4 + v[2]) * 0.28; return [v[0] * n, v[1] * n * 0.78, v[2] * n]; };
  const vert = i => unit(ICO_V.slice(i * 3, i * 3 + 3));
  const tris = [];
  for (let f = 0; f < 20; f++) {
    const a = vert(ICO_F[3 * f]), b = vert(ICO_F[3 * f + 1]), c = vert(ICO_F[3 * f + 2]);
    const ab = meio(a, b), bc = meio(b, c), ca = meio(c, a);
    for (const t of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) {
      // normal para fora (a esfera-base: fora = mesmo lado do centroide)
      const [p, q, r] = t, u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const fora = n[0] * (p[0] + q[0] + r[0]) + n[1] * (p[1] + q[1] + r[1]) + n[2] * (p[2] + q[2] + r[2]) > 0;
      tris.push((fora ? [p, q, r] : [p, r, q]).map(def));
    }
  }
  return tris;
}
/* a pedra no MUNDO: a matriz do three (escala, Euler XYZ, posição) →
   Float64Array [ax, ay, az, bx, by, bz, cx, cy, cz, ...] */
export function malhaDaPedra(tris, p) {
  return malhaNoMundo(tris, { x: p.x, y: p.y, z: p.z, sx: p.s * p.scX, sy: p.s, sz: p.s * p.scZ, rX: p.rX, rY: p.rY, rZ: p.rZ });
}
/* malha do modelo → mundo, pela matriz do three: escala, Euler XYZ, posição */
export function malhaNoMundo(tris, { x: px, y: py, z: pz, sx, sy, sz, rX = 0, rY = 0, rZ = 0 }) {
  const p = { x: px, y: py, z: pz };
  const a = Math.cos(rX), b = Math.sin(rX), c = Math.cos(rY), d = Math.sin(rY), e = Math.cos(rZ), f = Math.sin(rZ);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  const m = [c * e, af + be * d, bf - ae * d, -c * f, ae - bf * d, be + af * d, d, -b * c, a * c];
  const out = new Float64Array(tris.length * 9);
  let o = 0, r = 0, ymin = Infinity, ymax = -Infinity;
  for (const t of tris) for (const v of t) {
    const x = v[0] * sx, y = v[1] * sy, z = v[2] * sz;
    const wx = m[0] * x + m[3] * y + m[6] * z + p.x, wy = m[1] * x + m[4] * y + m[7] * z + p.y, wz = m[2] * x + m[5] * y + m[8] * z + p.z;
    out[o++] = wx; out[o++] = wy; out[o++] = wz;
    r = Math.max(r, Math.hypot(wx - p.x, wz - p.z)); ymin = Math.min(ymin, wy); ymax = Math.max(ymax, wy);
  }
  return { tris: out, raio: r, ymin, ymax };
}
/* reta o + t·d × malha fechada: o primeiro t > 0 em que ela cruza a
   superfície e se ali ela ENTRA (face de frente) ou SAI (a origem está
   dentro). null se não cruza. Möller–Trumbore, frente e verso. */
export function retaNaMalha(tris, ox, oy, oz, dx, dy, dz) {
  let best = Infinity, entra = true;
  for (let i = 0; i < tris.length; i += 9) {
    const e1x = tris[i + 3] - tris[i], e1y = tris[i + 4] - tris[i + 1], e1z = tris[i + 5] - tris[i + 2];
    const e2x = tris[i + 6] - tris[i], e2y = tris[i + 7] - tris[i + 1], e2z = tris[i + 8] - tris[i + 2];
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det, tx = ox - tris[i], ty = oy - tris[i + 1], tz = oz - tris[i + 2];
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t <= 0 || t >= best) continue;
    best = t;
    // normal (e1 × e2) contra a direção: entra; a favor: sai
    entra = (e1y * e2z - e1z * e2y) * dx + (e1z * e2x - e1x * e2z) * dy + (e1x * e2y - e1y * e2x) * dz < 0;
  }
  return best === Infinity ? null : { t: best, entra };
}
/* o ponto está DENTRO da malha fechada? (a reta para cima sai por uma face).
   Com `pecas` (quantos triângulos cada peça convexa tem): dentro de ALGUMA. */
export function dentroDaMalha(tris, x, y, z, pecas = null) {
  if (!pecas) { const h = retaNaMalha(tris, x, y, z, 0, 1, 0); return !!h && !h.entra; }
  for (let i = 0, o = 0; i < pecas.length; o += pecas[i++] * 9) {
    const h = retaNaMalha(tris.subarray(o, o + pecas[i] * 9), x, y, z, 0, 1, 0);
    if (h && !h.entra) return true;
  }
  return false;
}
/* o TOPO da malha fechada em (x, z): onde a reta que desce de cima entra nela; -Infinity fora */
export function topoDaMalha(m, x, z) {
  const h = retaNaMalha(m.tris, x, m.ymax + 1, z, 0, -1, 0);
  return h && h.entra ? m.ymax + 1 - h.t : -Infinity;
}
/* a malha como PISO, no formato das `platforms` (js/terrain.js `groundAt`, server.js `superficieSob`):
   a caixa que a cerca e a superfície de cima */
export function pisoDaMalha(m) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < m.tris.length; i += 3) {
    x0 = Math.min(x0, m.tris[i]); x1 = Math.max(x1, m.tris[i]); z0 = Math.min(z0, m.tris[i + 2]); z1 = Math.max(z1, m.tris[i + 2]);
  }
  return { x0, x1, z0, z1, y: m.ymax, superficie: (x, z) => topoDaMalha(m, x, z), pedra: true };
}
/* o que a RODA sente da malha. A roda do RaycastVehicle é um raio vertical pelo centro dela: na
   quina da pedra o chão debaixo dele sobe 0,3 m em 5 cm, a mola fecha num quadro e o carro salta
   (26° de inclinação numa pedra de 15 cm a 45 km/h, medido), e a 30 km/h a quina sobe mais que o
   raio alcança num passo: ele nasce DENTRO da pedra e a roda cai no chão debaixo dela (0,5 m dentro,
   medido). A roda de verdade encosta na quina antes e sobe rolando. Aqui: (1) a superfície que o
   centro de uma BOLA de raio `raio` percorre rolando por cima da malha, rebaixada de `raio` (rolling
   ball) — é onde a roda redonda toca —, e (2) nenhuma subida mais íngreme que `rampa` (m por m): a
   quina vira rampa curta, a roda chega nela um pouco antes e nunca sobe mais que o raio alcança.
   Grade de `passo` m; `alturas[i * nx + j]` em (x0 + j·passo, z0 + i·passo), -Infinity onde nada toca */
export function perfilDaRoda(m, { raio = 0.25, rampa = 1, passo = 0.1 } = {}) {
  const p = pisoDaMalha(m), folga = raio + Math.max(0, m.ymax - m.ymin) / rampa, x0 = p.x0 - folga, z0 = p.z0 - folga;
  const nx = Math.ceil((p.x1 + folga - x0) / passo) + 1, nz = Math.ceil((p.z1 + folga - z0) / passo) + 1;
  const topo = new Float64Array(nx * nz), alturas = new Float64Array(nx * nz).fill(-Infinity);
  topo.fill(-Infinity);
  for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
    const x = x0 + j * passo, z = z0 + i * passo;
    if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) topo[i * nx + j] = topoDaMalha(m, x, z);
  }
  const k = Math.floor(raio / passo), viz = [];
  for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) {
    const d2 = (a * a + b * b) * passo * passo;
    if (d2 <= raio * raio) viz.push(a, b, Math.sqrt(raio * raio - d2) - raio);
  }
  for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) {
    const x = x0 + j * passo, z = z0 + i * passo;
    if (x < p.x0 - raio || x > p.x1 + raio || z < p.z0 - raio || z > p.z1 + raio) continue;   // a bola não alcança a pedra
    let h = -Infinity;
    for (let v = 0; v < viz.length; v += 3) {
      const ii = i + viz[v], jj = j + viz[v + 1];
      if (ii < 0 || jj < 0 || ii >= nz || jj >= nx) continue;
      const t = topo[ii * nx + jj] + viz[v + 2];
      if (t > h) h = t;
    }
    alturas[i * nx + j] = h;
  }
  /* a rampa: dilatação por cone em duas varreduras (métrica de 8 vizinhos) */
  const reto = rampa * passo, diag = rampa * passo * Math.SQRT2;
  const puxa = (i, j, di, dj, c) => {
    const ii = i + di, jj = j + dj;
    if (ii < 0 || jj < 0 || ii >= nz || jj >= nx) return;
    const t = alturas[ii * nx + jj] - c;
    if (t > alturas[i * nx + j]) alturas[i * nx + j] = t;
  };
  for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) { puxa(i, j, -1, -1, diag); puxa(i, j, -1, 0, reto); puxa(i, j, -1, 1, diag); puxa(i, j, 0, -1, reto); }
  for (let i = nz - 1; i >= 0; i--) for (let j = nx - 1; j >= 0; j--) { puxa(i, j, 1, 1, diag); puxa(i, j, 1, 0, reto); puxa(i, j, 1, -1, diag); puxa(i, j, 0, 1, reto); }
  return { x0, z0, passo, nx, nz, alturas };
}
export const RAIO_CACTO = 0.35;

/* ---------------- cacto: a FORMA desenhada ----------------
   O saguaro do game.js é tronco (cilindro 0,18→0,23 × 2,4, 9 lados), capa
   (esfera 0,18) e dois braços (cotovelo deitado + ponta em pé, 7 lados),
   escalado por s (0,7–1,5) e girado (0, rY, rZ). O colisor era um cilindro
   de 0,35 (bala a 0,31) até 3,4 m: largo demais para o tronco fino, sem os
   braços (a 0,34–0,56·s do eixo) e parando bala no ar acima do topo. Agora
   a bala usa os MESMOS cilindros e a mesma esfera, gerados aqui no layout
   de vértices do three (CylinderGeometry / SphereGeometry), como a pedra. */
function cilindroDoThree(rTopo, rBase, h, lados) {
  const aro = (y, r) => Array.from({ length: lados + 1 }, (_, i) => { const t = i / lados * TAU; return [r * Math.sin(t), y, r * Math.cos(t)]; });
  const cima = aro(h / 2, rTopo), baixo = aro(-h / 2, rBase), tris = [];
  for (let i = 0; i < lados; i++) {
    tris.push([cima[i], baixo[i], cima[i + 1]], [baixo[i], baixo[i + 1], cima[i + 1]]);
    tris.push([[0, h / 2, 0], cima[i], cima[i + 1]], [[0, -h / 2, 0], baixo[i + 1], baixo[i]]);
  }
  return tris;
}
function esferaDoThree(r, larg, alt) {
  const g = [];
  for (let iy = 0; iy <= alt; iy++) {
    const v = iy / alt, linha = [];
    for (let ix = 0; ix <= larg; ix++) {
      const u = ix / larg;
      linha.push([-r * Math.cos(u * TAU) * Math.sin(v * Math.PI), r * Math.cos(v * Math.PI), r * Math.sin(u * TAU) * Math.sin(v * Math.PI)]);
    }
    g.push(linha);
  }
  const tris = [];
  for (let iy = 0; iy < alt; iy++) for (let ix = 0; ix < larg; ix++) {
    const a = g[iy][ix + 1], b = g[iy][ix], c = g[iy + 1][ix], d = g[iy + 1][ix + 1];
    if (iy !== 0) tris.push([a, b, d]);
    if (iy !== alt - 1) tris.push([b, c, d]);
  }
  return tris;
}
/* peça convexa: move (deita se preciso) e vira as faces para FORA do centro dela */
function pecaFora(tris, { deita = false, dx = 0, dy = 0, dz = 0 }) {
  const mv = v => (deita ? [-v[1] + dx, v[0] + dy, v[2] + dz] : [v[0] + dx, v[1] + dy, v[2] + dz]);   // rotateZ(π/2)
  const m = tris.map(t => t.map(mv));
  let cx = 0, cy = 0, cz = 0, n = 0;
  for (const t of m) for (const v of t) { cx += v[0]; cy += v[1]; cz += v[2]; n++; }
  cx /= n; cy /= n; cz /= n;
  return m.map(([p, q, r]) => {
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const fora = nn[0] * ((p[0] + q[0] + r[0]) / 3 - cx) + nn[1] * ((p[1] + q[1] + r[1]) / 3 - cy) + nn[2] * ((p[2] + q[2] + r[2]) / 3 - cz) >= 0;
    return fora ? [p, q, r] : [p, r, q];
  });
}
/* os triângulos do cacto-base (escala 1), peça a peça como no game.js.
   `pecas` = quantos triângulos cada peça tem: as peças se SOBREPÕEM (a capa
   entra no tronco, o cotovelo entra no tronco), então "dentro" é dentro de
   alguma peça, não a paridade da união (dentroDaMalha) */
export function formaDoCacto() {
  const pecas = [
    pecaFora(cilindroDoThree(0.18, 0.23, 2.4, 9), { dy: 1.2 }),
    pecaFora(esferaDoThree(0.18, 9, 6), { dy: 2.4 }),
    pecaFora(cilindroDoThree(0.1, 0.1, 0.5, 7), { deita: true, dx: 0.34, dy: 1.15 }),
    pecaFora(cilindroDoThree(0.1, 0.1, 0.85, 7), { dx: 0.56, dy: 1.6 }),
    pecaFora(cilindroDoThree(0.09, 0.09, 0.4, 7), { deita: true, dx: -0.3, dy: 1.55 }),
    pecaFora(cilindroDoThree(0.09, 0.09, 0.6, 7), { dx: -0.47, dy: 1.88 }),
  ];
  const tris = pecas.flat();
  tris.pecas = pecas.map(p => p.length);
  return tris;
}
export function sitioDoProp(x, z, meia, type) { return { x, z, r: meia + 3, type }; }

/* ---------------- POIs ----------------
   A MESMA conta que morava no bloco assíncrono do game.js, com o MESMO
   sorteio (0xBEEF) e a mesma ordem: busca do refúgio (2 por tentativa),
   giro do refúgio, giro de cada barril. `sitios` são os das construções
   (Structures.sites antes do mercado). */
export function planejarPois({ worldSeed, heightAt, slopeAt, biomeAt, WATER_LEVEL, sitios, rng, medidas = PROPS }) {
  const rand = sorteador(rng || rngPois(worldSeed));
  const cidade = sitios.find(s => s.type === 'cidade');
  const mx = cidade ? cidade.x + cidade.r + 16 : 60, mz = cidade ? cidade.z - 18 : 60;
  const mercado = { x: mx, z: mz, ry: 0.4, meia: medidas.mercado.meia };
  mercado.sitio = sitioDoProp(mx, mz, mercado.meia, 'mercado');
  const ocupados = sitios.concat([mercado.sitio], sitiosDaPista(heightAt));

  // refúgio na árvore: primeiro canto de floresta plano que achar
  let tx = 0, tz = 0;
  for (let i = 0; i < 300; i++) {
    const a = rand(TAU), r = rand(150, 420);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (biomeAt(x, z) > 0.4 && slopeAt(x, z) < 0.3 && heightAt(x, z) > WATER_LEVEL + 1.5 &&
        !ocupados.some(s => Math.hypot(x - s.x, z - s.z) < s.r + 20)) { tx = x; tz = z; break; }
  }
  let refugio = null;
  if (tx || tz) {
    refugio = { x: tx, z: tz, ry: rand(TAU), meia: medidas.refugio.meia };
    refugio.sitio = sitioDoProp(tx, tz, refugio.meia, 'refúgio');
  }
  // barris: cobertura leve perto dos POIs; sem refúgio, os 3 dele não existem
  const spots = [[mx + 5, mz + 4], [mx - 6, mz + 2], [mx + 3, mz - 6]];
  if (refugio) spots.push([tx + 4, tz + 2], [tx - 3, tz - 4], [tx + 2, tz - 5]);
  const barris = spots.map(([x, z]) => ({ x, z, ry: rand(TAU) }));
  return { mercado, refugio, barris, sitios: refugio ? [mercado.sitio, refugio.sitio] : [mercado.sitio] };
}

function solidoDaMalha({ tris, pecas, som }, familia = { sourceId: 'pista', pista: true }) {
  const t = new Float64Array(tris.length * 3);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  tris.forEach((v, i) => {
    t.set(v, i * 3);
    x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); z0 = Math.min(z0, v[2]); z1 = Math.max(z1, v[2]);
  });
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  let r = 0;
  for (const v of tris) r = Math.max(r, Math.hypot(v[0] - x, v[2] - z));
  return { x, z, r: r + 1e-6, category: 'rigid', ...familia, corpo: false, malha: t, ...(pecas ? { pecas } : {}), ...(som ? { som } : {}), y0, y1 };
}
/* o que a bala que parou em `p` acertou: o material que toca, ou null (chão, parede). O círculo de quem tem malha envolve a peça
   inteira, e o chão ao lado dela cai dentro: ali quem responde é o triângulo, a menos de 3 cm do ponto. */
const SOM = { rock: 'pedra', 'pe-da-rampa': 'terra', tree: 'madeira', cactus: 'terra', tent: 'terra', barrel: 'madeira', mercado: 'madeira', telhado: 'madeira', pista: 'pedra' };
function tocaAMalha(m, { x, y, z }, folga = 0.03) {
  for (let i = 0; i < m.length; i += 9) {
    if (Math.max(m[i], m[i + 3], m[i + 6]) < x - folga || Math.min(m[i], m[i + 3], m[i + 6]) > x + folga
      || Math.max(m[i + 1], m[i + 4], m[i + 7]) < y - folga || Math.min(m[i + 1], m[i + 4], m[i + 7]) > y + folga
      || Math.max(m[i + 2], m[i + 5], m[i + 8]) < z - folga || Math.min(m[i + 2], m[i + 5], m[i + 8]) > z + folga) continue;
    const ax = m[i + 3] - m[i], ay = m[i + 4] - m[i + 1], az = m[i + 5] - m[i + 2], bx = m[i + 6] - m[i], by = m[i + 7] - m[i + 1], bz = m[i + 8] - m[i + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    if (Math.abs((x - m[i]) * nx + (y - m[i + 1]) * ny + (z - m[i + 2]) * nz) <= folga * Math.hypot(nx, ny, nz)) return true;
  }
  return false;
}
export function materialDoObstaculo(perto, p) {
  for (const o of perto) {
    if (o.y1 === undefined || o.bala === false || p.y < o.y0 - 0.01 || p.y > o.y1 + 0.01) continue;
    if ((p.x - o.x) ** 2 + (p.z - o.z) ** 2 > (o.r + 0.01) ** 2 || (o.malha && !tocaAMalha(o.malha, p))) continue;
    return o.som || SOM[o.sourceId] || 'pedra';
  }
  return null;
}
/* a estrada como lista de sítios: refúgio, canhão e atrações fogem dela */
const sitiosDaPista = heightAt => { const p = pistaDoRelevo(heightAt); return p ? p.sitios : []; };

/* ---------------- vegetação ---------------- */

/* o que decide QUANTOS nascem é o relevo de antes do Morro do Vagalume (js/terrain.js):
   o morro só tira o que cairia nele, sem empurrar a lista do resto do mapa */
const relevoDoSorteio = heightAt => heightAt.antesDaFavela || heightAt;

/* cidade, vulcão e rota do castelo: o lugar conta no teto do laço, mas nada
   nasce ali (antes nascia com escala 0,0001 a 100 m debaixo do chão). A pegada
   das construções (`chao`, js/chaolimpo.js) conta igual: 31 % das sementes
   tinham pedra dentro de uma base militar, e 10 % um tronco na cama elástica */
function criarExclusao({ CITY, VOLCANO, sitios, pista, favela }) {
  const forte = sitios.find(s => s.type === 'forte');
  return (x, z, folga = 0) => (!!pista && pista.dentro(x, z, VEGETACAO.PISTA_LIVRE_M + folga)) || (!!favela && favela.dentro(x, z, 2 + folga)) ||
    (CITY && Math.hypot(x - CITY.x, z - CITY.z) < VEGETACAO.CIDADE_LIVRE_M + folga) ||
    (VOLCANO && Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r + folga) ||
    (!!forte && Math.hypot(x - forte.x, z - forte.z) <= CASTELO_ROTA_LIVRE_M + folga);
}

/* variação de cor por região: verdes, outono dourado e tons profundos */
const tintaDaArvore = cv => (cv > 0.45 ? 0xffaa58 : cv > 0.3 ? 0xffd98a : cv < -0.45 ? 0x7ddf9a : 0xffffff);

/* Árvores: bosques pelo ruído, floresta bem mais densa, nada em barranco,
   areia ou deserto, nem a menos de r + 4 m de construção ou POI. A árvore é
   o MODELO, não o pivô: os troncos (até ~5 m dele no bosquete) também
   respeitam o spawn, as exclusões e as construções. O modelo sai do número
   da candidata (`contadas`), que não muda quando outra é excluída — o
   índice na lista mudava, e excluir uma árvore trocaria o modelo de todas
   as seguintes. Nada disso consome sorteio: o stream é o mesmo. */
export function planejarArvores({ rng, heightAt, slopeAt, biomeAt, noise, sitios, exclui, chao, WORLD_SIZE, TREE_COUNT }) {
  const rand = sorteador(rng);
  const lim = WORLD_SIZE * VEGETACAO.LIMITE, antes = relevoDoSorteio(heightAt);
  const arvores = [];
  let contadas = 0, tries = 0;
  while (contadas < TREE_COUNT && tries++ < TREE_COUNT * 30) {
    const x = rand(-lim, lim), z = rand(-lim, lim);
    if (Math.hypot(x, z) < 26) continue;                       // longe do spawn
    if (slopeAt(x, z, antes) > 0.5) continue;                  // sem árvore em barranco
    if (antes(x, z) < 0.8) continue;                           // nem na areia
    const bio = biomeAt(x, z);
    if (bio < -0.18) continue;                                 // deserto: sem árvores
    if (noise(x * 0.006 + 50, z * 0.006 - 80) < (bio > 0.34 ? -0.3 : 0.05)) continue;
    let perto = false;
    for (const st of sitios) if (Math.hypot(x - st.x, z - st.z) < st.r + 4) { perto = true; break; }
    if (perto) continue;
    const s = rand(0.75, 1.5), rot = rand(TAU);
    const n = contadas++;
    if (exclui(x, z) || slopeAt(x, z) > 0.5) continue;         // o talude novo do morro também é barranco
    const modelo = modeloDaArvore(n, bio), y = heightAt(x, z);
    const a = { x, y, z, s: escalaDoModelo(n, modelo, s), rot, modelo, tint: tintaDaArvore(noise(x * 0.004 - 90, z * 0.004 + 60)) };
    const estorva = (px, pz, folga) => Math.hypot(px, pz) < 26 + folga || exclui(px, pz, folga)
      || sitios.some(st => Math.hypot(px - st.x, pz - st.z) < st.r + 4 + folga);
    // longe de tudo (o disco que cerca o modelo em qualquer giro) não se pergunta pé a pé
    const cerca = ARVORE.ALCANCE * a.s, longe = !estorva(x, z, cerca) && !chao.toca(x, z, cerca + VEGETACAO.ARVORE_LIVRE_M);
    const serve = b => longe || (!troncosDaArvore(b).some(t => estorva(t.x, t.z, 0))
      && !pesDaArvore(b).some(p => chao.toca(p.x, p.z, p.r + VEGETACAO.ARVORE_LIVRE_M)));
    if (serve(a)) arvores.push(assentar(a, heightAt, serve));
  }
  return arvores;
}

/* Pedras: icosaedro deformado; só a partir de s > 1,1 viram colisor. */
export function planejarPedras({ rng, heightAt, exclui, chao, WORLD_SIZE, ROCK_COUNT }) {
  const rand = sorteador(rng);
  const lim = WORLD_SIZE * VEGETACAO.LIMITE;
  const pedras = [];
  let postas = 0, tries = 0;
  while (postas < ROCK_COUNT && tries++ < ROCK_COUNT * 20) {
    const x = rand(-lim, lim), z = rand(-lim, lim);
    if (Math.hypot(x, z) < 18) continue;
    const s = Math.pow(rng(), 2.2) * 2.6 + 0.35;
    const rX = rand(-0.3, 0.3), rY = rand(TAU), rZ = rand(-0.3, 0.3);
    const scX = rand(0.8, 1.3), scZ = rand(0.8, 1.3);
    postas++;
    if (exclui(x, z) || chao.toca(x, z, 1.28 * s * Math.max(scX, scZ))) continue;   // a deformação vai até 1,28 (formaDaPedra)
    pedras.push({ x, y: heightAt(x, z) - s * 0.3, z, s, rX, rY, rZ, scX, scZ, solida: s > 1.1 });
  }
  return pedras;
}

/* Cactos saguaro no deserto: "vegetação macia" — barram o jogador e a bala,
   não o carro (sem corpo Cannon, de propósito). */
export function planejarCactos({ rng, heightAt, slopeAt, biomeAt, WATER_LEVEL, exclui, chao, WORLD_SIZE }) {
  const rand = sorteador(rng);
  const lim = WORLD_SIZE * VEGETACAO.LIMITE, antes = relevoDoSorteio(heightAt);
  const cactos = [];
  let n = 0, tries = 0;
  while (n < VEGETACAO.CACTOS_MAX && tries++ < 4000) {
    const x = rand(-lim, lim), z = rand(-lim, lim);
    if (biomeAt(x, z) > -0.25 || slopeAt(x, z, antes) > 0.4) continue;
    if (antes(x, z) < WATER_LEVEL + 0.5) continue;             // cacto não nasce no lago
    const rY = rand(TAU), rZ = rand(-0.06, 0.06), s = rand(0.7, 1.5);
    n++;
    if (exclui(x, z) || chao.toca(x, z, 0.7 * s)) continue;     // o braço vai a 0,66·s
    cactos.push({ x, y: heightAt(x, z), z, s, rY, rZ });
  }
  return cactos;
}

/* ---------------- tudo junto ----------------
   `sitios`: Structures.sites das construções (js/paredes.js, `plano.sites`).
   `noise(x, z)`: o simplex do terreno (o mesmo de biomeAt).
   `rngs` é opcional ({ arvores, pedras, cactos, pois }): existe para o teste
   de paridade provar que um sorteio a mais num lado aparece. */
export function construirObstaculos({ worldSeed, heightAt, slopeAt, biomeAt, noise, WATER_LEVEL, CITY, VOLCANO,
  sitios, WORLD_SIZE, TREE_COUNT, ROCK_COUNT, rngs = {} }) {
  for (const [nome, fn] of [['heightAt', heightAt], ['slopeAt', slopeAt], ['biomeAt', biomeAt], ['noise', noise]])
    if (typeof fn !== 'function') throw new Error(`construirObstaculos: ${nome} ausente`);
  for (const [nome, v] of [['WATER_LEVEL', WATER_LEVEL], ['WORLD_SIZE', WORLD_SIZE], ['TREE_COUNT', TREE_COUNT], ['ROCK_COUNT', ROCK_COUNT]])
    if (!Number.isFinite(v)) throw new Error(`construirObstaculos: ${nome} ausente`);
  if (!Array.isArray(sitios) || !sitios.some(s => s.type === 'cidade'))
    throw new Error('construirObstaculos: sítios das construções ausentes');
  const semente = sementeNormalizada(worldSeed);
  const construcoes = sitios.map(s => ({ x: s.x, z: s.z, r: s.r, type: s.type }));
  const pois = planejarPois({ worldSeed: semente, heightAt, slopeAt, biomeAt, WATER_LEVEL, sitios: construcoes, rng: rngs.pois });
  // canhão e atrações: evitam construções E POIs (os sítios da semente, não os
  // de `Structures.sites`, que ganham o mercado quando o GLB dele chega)
  const pista = pistaDoRelevo(heightAt), moveis = pista && moveisDe(pista, heightAt);
  const atracoes = planejarAtracoes({ sitios: construcoes.concat(pois.sitios, sitiosDaPista(heightAt)), heightAt, slopeAt, WATER_LEVEL, CITY });
  // o chão pelado do morro e o muro dele (js/favela.js), pendurados no relevo como a pista
  const morro = favelaDoRelevo(heightAt), pegadas = pegadasDoMundo({ sitios: construcoes, pois, atracoes, pista, heightAt, extras: morro ? [...morro.nus, ...morro.fundos] : [] });
  // o poste da rede fica além da faixa livre da pista: em 1 de 4 sementes uma
  // árvore nascia em volta dele. Só a vegetação de porte foge; o capim no pé fica
  const postes = moveis ? moveis.circulos.filter(c => c.y1 - c.y0 > 3).map(c => disco('poste', c.x, c.z, c.r)) : [];
  // e o casco do disco caído (js/navecaida.js): cacto saía pela lataria
  const nave = sitioDoDisco({ worldSeed: semente, heightAt, biomeAt, WATER_LEVEL, CITY, VOLCANO, sitios: construcoes });
  const exclui = criarExclusao({ CITY, VOLCANO, sitios: construcoes, pista, favela: morro }), chao = criarChaoLimpo(pegadas.concat(postes, disco('disco voador', nave.x, nave.z, CASCO.r)));
  const arvores = planejarArvores({ rng: rngs.arvores || rngArvores(semente), heightAt, slopeAt, biomeAt, noise,
    sitios: construcoes.concat(pois.sitios), exclui, chao, WORLD_SIZE, TREE_COUNT });
  const forte = construcoes.find(s => s.type === 'forte'), aterro = forte && aterroDoPe(medirSitioCastelo({ center: { x: forte.x, z: forte.z }, heightAt }), heightAt);
  if (aterro) pegadas.push({ nome: 'pé da rampa do castelo', x0: aterro.x0, x1: aterro.x1, z0: aterro.z0, z1: aterro.z1, margem: 0 });
  const pedras = planejarPedras({ rng: rngs.pedras || rngPedras(semente), heightAt, exclui, chao, WORLD_SIZE, ROCK_COUNT });
  const cactos = planejarCactos({ rng: rngs.cactos || rngCactos(semente), heightAt, slopeAt, biomeAt, WATER_LEVEL, exclui, chao, WORLD_SIZE });

  const solidos = [];
  const aBala = Math.sqrt(BALA.FATOR_R2);
  for (const a of arvores) {
    for (const t of troncosDaArvore(a)) solidos.push({ x: t.x, z: t.z, r: t.rMadeira / aBala, category: 'rigid', sourceId: 'tree', y0: t.y0, y1: t.y1 });
  }
  const formaPedra = formaDaPedra(noise), pisosDasPedras = [];
  for (const p of pedras) {
    if (!p.solida) {
      /* a pedra BAIXA (s ≤ 1,1: até ~0,6 m acima do chão e 1,6 m de raio) não tinha nada: bala,
         visada, pé e roda passavam por dentro. A bala e a visada param na malha desenhada (como na
         grande); o corpo não bate nela, PISA (`pisosDasPedras`, a superfície de cima); a roda sobe
         nela (game.js). Parede de joelho prenderia quem anda e faria o carro bater do nada */
      const m = malhaDaPedra(formaPedra, p);
      solidos.push({ x: p.x, z: p.z, r: m.raio, category: 'rigid', sourceId: 'rock', corpo: false, malha: m.tris, y0: m.ymin, y1: m.ymax, seixo: true });
      pisosDasPedras.push(pisoDaMalha(m));
      continue;
    }
    // corpo: o círculo de sempre; bala: a malha da pedra desenhada
    solidos.push({ x: p.x, z: p.z, r: raioDaPedra(p.s), category: 'rigid', sourceId: 'rock', bala: false });
    const m = malhaDaPedra(formaPedra, p);
    solidos.push({ x: p.x, z: p.z, r: m.raio, category: 'rigid', sourceId: 'rock', corpo: false, malha: m.tris, y0: m.ymin, y1: m.ymax });
  }
  if (aterro) {   // o pé da rampa do castelo: terra em que se pisa, como a pedra baixa (js/paredes.js, `aterroDoPe`)
    const m = solidoDaMalha({ tris: aterro.tris }, { sourceId: 'pe-da-rampa' });
    solidos.push({ ...m, corpo: false, seixo: true, passoDaRoda: 0.25 });
    pisosDasPedras.push(pisoDaMalha({ tris: m.malha, ymax: m.y1 }));
  }
  const formaCacto = formaDoCacto();
  for (const c of cactos) {
    // corpo: o círculo de sempre; bala: a malha do cacto desenhado
    solidos.push({ x: c.x, z: c.z, r: RAIO_CACTO, category: 'softVegetation', sourceId: 'cactus', bala: false });
    const m = malhaNoMundo(formaCacto, { x: c.x, y: c.y, z: c.z, sx: c.s, sy: c.s, sz: c.s, rY: c.rY, rZ: c.rZ });
    solidos.push({ x: c.x, z: c.z, r: m.raio, category: 'softVegetation', sourceId: 'cactus', corpo: false, malha: m.tris, pecas: formaCacto.pecas, y0: m.ymin, y1: m.ymax });
  }
  // tenda e barril: o cilindro para no TOPO desenhado (antes subia até 3,4 m e
  // a bala que passava por cima deles parava no ar)
  solidos.push({ x: TENDA.x, z: TENDA.z, r: TENDA.r, category: 'rigid', sourceId: 'tent', ...faixaDaTenda(heightAt) });
  /* mercado: o CORPO bate na borda do estrado, até o topo desenhado (`corpoAte`: com a
     faixa da bala, quem caía do helicóptero ficava 67–150 ms DENTRO dele, laudo b92a932);
     a BALA, na barraca aberta como se vê (js/mercado.js) */
  const mercado = solidosDoMercado(pois.mercado, heightAt);
  solidos.push(solidoDaMalha({ tris: mercado.pecas.flat(2), pecas: mercado.pecas.map(p => p.length) }, { sourceId: 'mercado' }));
  for (const c of mercado.circulos) solidos.push({ x: c.x, z: c.z, r: c.r, category: 'rigid', sourceId: 'mercado', bala: false, corpoAte: c.topo });
  if (pois.refugio) solidos.push(...solidosDoRefugio(pois.refugio, heightAt(pois.refugio.x, pois.refugio.z)));
  for (const b of pois.barris) {
    const chao = heightAt(b.x, b.z);
    solidos.push({ x: b.x, z: b.z, r: PROPS.barril.r, category: 'rigid', sourceId: 'barrel', y0: chao - 50, y1: chao + PROPS.barril.altura });
  }
  // telhado de cabana e de torre de vigia: a malha desenhada (só bala)
  for (const { malhas } of telhadosDoCampo(construcoes, heightAt))
    solidos.push(solidoDaMalha({ tris: malhas.flatMap(m => m.tris), pecas: malhas.flatMap(m => m.pecas) }, { sourceId: 'telhado' }));
  // a estrada: guarda-corpo, placa, poste e telhado inclinado são a malha
  // desenhada (só bala); o corpo bate no poste e na linha do guarda-corpo, que
  // se PULA (`corpoAte` baixo: acima de 0,7 m do pé dele o corpo passa)
  if (pista) {
    for (const m of [...paradasDe(pista, heightAt).malhas.filter(m => !m.soDesenho), ...moveis.malhas]) solidos.push(solidoDaMalha(m));
    for (const c of moveis.circulos) solidos.push({ x: c.x, z: c.z, r: c.r, category: 'rigid', sourceId: 'pista-corpo', bala: false, pista: true,
      y0: c.y0, y1: c.y1, ...(c.y1 - c.y0 < 3 ? { corpoAte: c.y0 } : {}) });
  }
  return { semente, pois, arvores, pedras, cactos, solidos, atracoes, pegadas, pisosDasPedras };
}

/* só as atrações (o bot monta as paredes sem precisar da vegetação): a MESMA
   conta do `construirObstaculos` — POIs da semente, depois as atrações */
export function atracoesDaSemente({ worldSeed, heightAt, slopeAt, biomeAt, WATER_LEVEL, CITY, sitios }) {
  const construcoes = sitios.map(s => ({ x: s.x, z: s.z, r: s.r, type: s.type }));
  const pois = planejarPois({ worldSeed: sementeNormalizada(worldSeed), heightAt, slopeAt, biomeAt, WATER_LEVEL, sitios: construcoes });
  return planejarAtracoes({ sitios: construcoes.concat(pois.sitios, sitiosDaPista(heightAt)), heightAt, slopeAt, WATER_LEVEL, CITY });
}

/* ---------------- consulta: segmento × cilindros ----------------
   A regra do `rayBlockedAt`, contínua: o segmento a→b é barrado por um
   obstáculo se passa DENTRO do círculo de raio r·√0,8 (estrito) num ponto
   que está a menos de 3,4 m acima do chão daquele ponto — ou, na fatia de
   tronco (y0/y1), com a altura dentro da faixa absoluta dela. Começar dentro do
   cilindro também barra (o bot que atravessou uma pedra andando não enxerga
   de dentro dela, como com as paredes).

   `heightAt` é o relevo; `grade` ({ half, cell, segs }, a do terreno) torna a
   conta da altura EXATA: dentro de uma célula o chão é um plano por
   triângulo (js/terrain.js), então a folga "reta − chão" é linear por
   trechos, com quebra só onde a reta cruza x, z ou a diagonal da grade —
   basta testar as pontas da corda e esses cruzamentos. Sem grade, amostra a
   cada 0,25 m.

   Os obstáculos moram numa grade uniforme (célula de 8 m), em toda célula que
   o quadrado envolvente do círculo toca; a reta percorre só as células por
   onde passa (Amanatides & Woo) — ~15 células num segmento de 100 m. */
export function criarConsultaObstaculos(todos, { heightAt, grade = null, celula = 8 } = {}) {
  if (typeof heightAt !== 'function') throw new Error('criarConsultaObstaculos: heightAt ausente');
  // o que só segura CORPO (`bala: false`, o círculo da pedra) não entra; `orig`
  // devolve o índice em `todos` (quemBarra)
  const orig = [], solidos = [];
  todos.forEach((o, i) => { if (o.bala !== false) { orig.push(i); solidos.push(o); } });
  const n = solidos.length;
  const ox = new Float64Array(n), oz = new Float64Array(n), oR2 = new Float64Array(n);
  const oY0 = new Float64Array(n), oY1 = new Float64Array(n).fill(NaN);   // faixa absoluta (NaN: regra do teto)
  let rMax = 0;
  for (let i = 0; i < n; i++) {
    const o = solidos[i];
    // malha (pedra): o círculo é o que CERCA a pedra — raio cheio, sem o fator da bala
    ox[i] = o.x; oz[i] = o.z; oR2[i] = o.malha ? o.r * o.r : o.r * o.r * BALA.FATOR_R2;
    if (Number.isFinite(o.y1)) { oY0[i] = o.y0; oY1[i] = o.y1; }
    rMax = Math.max(rMax, Math.sqrt(oR2[i]));
  }
  const cel = celula, celulas = new Map();
  const chave = (i, j) => (i + 32768) * 65536 + (j + 32768);
  for (let k = 0; k < n; k++) {
    const R = Math.sqrt(oR2[k]);
    const i0 = Math.floor((ox[k] - R) / cel), i1 = Math.floor((ox[k] + R) / cel);
    const j0 = Math.floor((oz[k] - R) / cel), j1 = Math.floor((oz[k] + R) / cel);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const c = chave(i, j);
      let l = celulas.get(c);
      if (!l) { l = []; celulas.set(c, l); }
      l.push(k);
    }
  }
  const visto = new Uint32Array(n);
  let marca = 0;

  /* há ponto da reta em [ta, tb] com folga (y − chão) < TETO? */
  function abaixoDoTeto(a, dx, dy, dz, ta, tb) {
    const folga = t => a.y + dy * t - heightAt(a.x + dx * t, a.z + dz * t) < BALA.TETO_M;
    if (folga(ta) || folga(tb)) return true;
    if (grade) {
      const inv = 1 / grade.cell;
      const fx = t => (a.x + dx * t + grade.half) * inv, fz = t => (a.z + dz * t + grade.half) * inv;
      const familias = [[fx(ta), fx(tb)], [fz(ta), fz(tb)], [fx(ta) + fz(ta), fx(tb) + fz(tb)]];
      for (const [u0, u1] of familias) {
        if (u1 === u0) continue;
        const lo = Math.min(u0, u1), hi = Math.max(u0, u1);
        for (let m = Math.floor(lo) + 1; m < hi; m++) if (folga(ta + (tb - ta) * (m - u0) / (u1 - u0))) return true;
      }
      return false;
    }
    const passos = Math.ceil(Math.hypot(dx, dz) * (tb - ta) / 0.25);
    for (let i = 1; i < passos; i++) if (folga(ta + (tb - ta) * i / passos)) return true;
    return false;
  }

  /* o obstáculo k barra o segmento a→b (d = b − a)? */
  function barra(k, a, dx, dy, dz) {
    const ml = solidos[k].malha;
    if (ml) {                                     // pedra: a malha, exata; nascer dentro também barra
      const h = retaNaMalha(ml, a.x, a.y, a.z, dx, dy, dz);
      return !!h && (h.t < 1 || !h.entra);
    }
    const cx = a.x - ox[k], cz = a.z - oz[k];
    const A = dx * dx + dz * dz, B = cx * dx + cz * dz, C = cx * cx + cz * cz - oR2[k];
    let ta, tb;
    if (A < 1e-12) {
      if (C >= 0) return false;
      ta = 0; tb = 1;
    } else {
      const disc = B * B - A * C;
      if (disc <= 0) return false;
      const sq = Math.sqrt(disc);
      ta = Math.max(0, (-B - sq) / A); tb = Math.min(1, (-B + sq) / A);
      if (ta >= tb) return false;
    }
    if (!Number.isNaN(oY1[k])) {
      const [lo, hi] = trechoNaFaixa(a.y, dy, oY0[k], oY1[k]);
      return Math.max(ta, lo) < Math.min(tb, hi);
    }
    return abaixoDoTeto(a, dx, dy, dz, ta, tb);
  }

  /* percorre as células da reta 2D a→b; `visita(k)` true interrompe */
  function percorrer(a, b, visita) {
    if (!n) return false;
    if (++marca === 0xFFFFFFFF) { visto.fill(0); marca = 1; }
    const dx = b.x - a.x, dz = b.z - a.z;
    let i = Math.floor(a.x / cel), j = Math.floor(a.z / cel);
    const iFim = Math.floor(b.x / cel), jFim = Math.floor(b.z / cel);
    const si = dx > 0 ? 1 : dx < 0 ? -1 : 0, sj = dz > 0 ? 1 : dz < 0 ? -1 : 0;
    const tdx = si ? Math.abs(cel / dx) : Infinity, tdz = sj ? Math.abs(cel / dz) : Infinity;
    let tmx = si > 0 ? ((i + 1) * cel - a.x) / dx : si < 0 ? (i * cel - a.x) / dx : Infinity;
    let tmz = sj > 0 ? ((j + 1) * cel - a.z) / dz : sj < 0 ? (j * cel - a.z) / dz : Infinity;
    for (let guarda = 0; guarda < 100000; guarda++) {
      const l = celulas.get(chave(i, j));
      if (l) for (const k of l) {
        if (visto[k] === marca) continue;
        visto[k] = marca;
        if (visita(k)) return true;
      }
      if (i === iFim && j === jFim) return false;
      if (tmx < tmz) { if (tmx > 1) return false; i += si; tmx += tdx; }
      else { if (tmz > 1) return false; j += sj; tmz += tdz; }
    }
    return false;
  }

  /* a reta a→b passa por um obstáculo antes de chegar em b */
  function segmentoBloqueado(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    return percorrer(a, b, k => barra(k, a, dx, dy, dz));
  }
  /* o ponto está DENTRO de um cilindro que barra bala */
  function contem(p) {
    const l = celulas.get(chave(Math.floor(p.x / cel), Math.floor(p.z / cel)));
    if (!l) return false;
    for (const k of l) {
      const cx = p.x - ox[k], cz = p.z - oz[k];
      if (cx * cx + cz * cz >= oR2[k]) continue;
      if (solidos[k].malha) { if (dentroDaMalha(solidos[k].malha, p.x, p.y, p.z, solidos[k].pecas)) return true; continue; }
      if (Number.isNaN(oY1[k]) ? p.y - heightAt(p.x, p.z) < BALA.TETO_M : p.y >= oY0[k] && p.y < oY1[k]) return true;
    }
    return false;
  }
  /* quem barrou (diagnóstico dos testes): índice em `solidos`, ou -1 */
  function quemBarra(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    let achou = -1;
    percorrer(a, b, k => (barra(k, a, dx, dy, dz) ? ((achou = orig[k]), true) : false));
    return achou;
  }
  return { n, rMax, celulas: celulas.size, segmentoBloqueado, contem, quemBarra };
}
