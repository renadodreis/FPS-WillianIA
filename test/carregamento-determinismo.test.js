/* ================================================================
   QA — o boot mais rápido tem que produzir o MESMO MUNDO.

   Contexto: game.js monta o mundo inteiro de forma síncrona no escopo do
   módulo, e o CLAUDE.md deste repo é taxativo — a ORDEM de consumo do
   Math.random seedado é contrato. Cortar o tempo até o primeiro frame
   (ver scripts/vr-baseline.js) só é seguro se o corte for feito por
   FATIAMENTO (pontos de `await` entre statements que já existiam, sem
   reordenar nem inserir consumo novo) — nunca por reordenar quem chama
   `rand()`/`Math.random()` primeiro.

   Este teste é a rede: sobe o jogo com a MESMA seed de sempre (424242,
   a mesma do scripts/vr-baseline.js) e compara um retrato do mundo —
   castelo, sítios, clareiras de vaga, vagas de veículo, TODOS os
   inimigos, boss, alien e cinco amostras de altura — contra os valores
   capturados ANTES de qualquer fatiamento (fingerprint-before.json,
   gerado direto de window.__game na branch refatoracao, HEAD 36022f1).

   Por que estes campos e não a grama: o conteúdo de cada chunk de grama
   vem de um RNG LOCAL por (worldSeed,cx,cz) — não do stream global — e
   por isso NÃO denuncia um deslocamento do stream (ver js/grass.js,
   comentário de `legacyConsume`). Os 12 inimigos de patrulha e o alien
   continuam lendo `rand()` direto do stream global: se qualquer coisa
   ANTES deles ganhar ou perder uma chamada, a posição de pelo menos um
   destes muda. Castelo, sítios, clareiras, vagas, guardas das bases/Torre
   e o boss vêm do sorteio PRÓPRIO das construções (js/paredes.js, desde
   2026-09-28): denunciam mudança no planejador ou no relevo, não no stream.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

const SEED = '424242';

/* Retrato de REFERÊNCIA da seed 424242. Reproduzir: bootGame({ port,
   worldSeed: '424242', autoStart: false }) e a função `retrato()` logo
   adiante.

   RECAPTURADO em 2026-09-28, na mudança aprovada pelo dono em que as
   construções passaram a sortear num PRNG próprio (js/paredes.js) e a não
   consumir mais NADA do stream seedado. Por isso mudaram, UMA vez:
   castelo/boss, os 20 sítios rurais, clareiras das torres, os 2 caminhões,
   os 16 guardas (Torre + bases) — sorteio novo — e os 12 inimigos de
   patrulha + o alien — o stream global depois das construções encurtou
   5.923 sorteios. `heightSamples` e a cidade NÃO mudaram (o relevo e a
   grama nascem antes; prova medida no relatório da entrega e em
   test/paridade-semente/paredes-paridade.js). O retrato anterior (fingerprint do HEAD
   36022f1) está no histórico do git deste arquivo. Três capturas
   seguidas deram o mesmo retrato byte a byte.

   RECAPTURADO de novo em 2026-09-28, na mudança aprovada pelo dono em que
   árvores, pedras e cactos passaram a sortear em PRNG próprio
   (js/obstaculos.js) para os bots os enxergarem (B7). A vegetação deixou de
   consumir o stream seedado: ele encurtou 7.756 sorteios na 424242, e
   mudaram UMA vez os 12 inimigos de patrulha e o alien (leem `rand()` do
   stream depois da vegetação). Castelo, sítios, clareiras, vagas, os 16
   guardas, boss e `heightSamples` NÃO mudaram — o prefixo do stream até a
   vegetação (terreno + grama, 1.588.093 sorteios) saiu idêntico chave a
   chave (sonda do relatório). Três capturas seguidas: mesmo retrato byte a
   byte.

   RECAPTURADO em 2026-12-24, com a estrada em volta do mapa (pedido do dono).
   A estrada não consome sorteio do stream, mas muda o CHÃO, e o que nasce no
   mundo recusa asfalto, parada e inclinação: o castelo (e o boss), 2 torres,
   1 ruína e 1 base caíram no sorteio seguinte; as recusas das flores mudaram
   de número, e com elas os 12 inimigos de patrulha e o alien; as 7 paradas
   entraram na lista de sítios. Cidade, Torre e a outra base não mudaram. Três
   capturas seguidas: mesmo retrato byte a byte.

   2026-12-25: a guarnição do Morro do Vagalume (pedido do dono) entrou no FIM da lista
   de inimigos, e o chefe dela (js/chefe.js) logo antes. Não saem do sorteio, e sim dos
   postos da planta (js/favela.js), e o retrato acima não mudou uma vírgula: aqui os dois
   se medem separados.

   Também 2026-12-25: os lugares passam de 28 a 30. O mercado e o refúgio na árvore entram
   na lista quando o modelo 3D deles chega (o lugar é da semente), e o retrato saía antes ou
   depois disso conforme a demora do boot: com o morro deu 29. Agora ele espera os dois.

   2027-01-01: o motorista que desce armado (js/confronto.js, um soldado guardado) é o último da lista,
   depois da patrulha. Os do sorteio não mudaram.

   2027-01-01: o caminhão do celeiro estaciona 3,9 m mais longe da parede (test/carro-nao-prende);
   nenhum outro número mudou.

   Fase 2 (2026-12-25, frente ARMAS): o DISCO do Visitante passou a segurar bala e corpo no
   servidor e nos bots, e para eles o reconstruírem o lugar dele saiu do stream para um
   sorteio PRÓPRIO da semente (js/navecaida.js). O laço antigo continua no js/alien.js
   gastando o mesmo do stream (ele é o último a ler o stream no boot; depois dele só os UUIDs
   do three): só o `alien` mudou (-356.76, -149.41 -> -330.89, -169.54). O lugar novo é o
   mesmo que o Node calcula pela semente (scratch da frente: -336.9, -175.5, +6 m da casa). */
const ANTES = {
  castle: { x: -213.69, z: -288.33 },
  sitesCount: 30,
  sites: [
    { type: 'forte', x: -213.69, z: -288.33, r: 28 },
    { type: 'torre', x: 85.49, z: 333.15, r: 5 },
    { type: 'torre', x: 335.91, z: 181.43, r: 5 },
    { type: 'torre', x: 61.29, z: -93.43, r: 5 },
    { type: 'torre', x: -253.9, z: -269.21, r: 5 },
    { type: 'torre', x: -87.33, z: 319.02, r: 5 },
    { type: 'torre', x: 235.84, z: -91.04, r: 5 },
    { type: 'cabana', x: 166.19, z: 330.73, r: 6.5 },
    { type: 'cabana', x: -182.52, z: -334.06, r: 6.5 },
    { type: 'cabana', x: -184.87, z: -57.75, r: 6.5 },
    { type: 'cabana', x: -92.51, z: 61.42, r: 6.5 },
    { type: 'cabana', x: 21.67, z: -181.53, r: 6.5 },
    { type: 'cabana', x: 259.73, z: 301.78, r: 6.5 },
    { type: 'ruína', x: 368.05, z: 108.57, r: 5.5 },
    { type: 'ruína', x: 266.21, z: -20.37, r: 5.5 },
    { type: 'ruína', x: -166.87, z: -7.76, r: 5.5 },
    { type: 'ruína', x: -226.95, z: -107.38, r: 5.5 },
    { type: 'ruína', x: 175.05, z: 387.77, r: 5.5 },
    { type: 'cidade', x: -340, z: 130, r: 88 },
    { type: 'base', x: -102.17, z: -284.21, r: 22 },
    { type: 'base', x: 244.9, z: -207.38, r: 22 },
    { type: 'parada', x: 150, z: 458, r: 17 },
    { type: 'parada', x: -20, z: 460, r: 15 },
    { type: 'parada', x: 330, z: 458, r: 17 },
    { type: 'parada', x: -462, z: 250, r: 17 },
    { type: 'parada', x: 80, z: -468, r: 17 },
    { type: 'parada', x: -240, z: -468, r: 15 },
    { type: 'parada', x: 452.26, z: 128, r: 13 },
    { type: 'mercado', x: -236, z: 112, r: 9.37 },
    { type: 'refúgio', x: 312.38, z: -161.39, r: 8.7 },
  ],
  towerClearings: [
    { x: 88.09, z: 332.55 },
    { x: 338.51, z: 180.83 },
    { x: 63.89, z: -94.03 },
    { x: -251.3, z: -269.81 },
    { x: -84.73, z: 318.42 },
    { x: 238.44, z: -91.64 },
  ],
  carSpots: [
    { type: 'sport', x: -326, z: 156 },
    { type: 'sport2', x: -348, z: 156 },
    { type: 'sport', x: -314, z: 114 },
    { type: 'truck', x: -102.17, z: -288.21 },
    { type: 'truck', x: 244.9, z: -211.38 },
    // as vagas das paradas da estrada (js/paradas.js, `vaga`), no fim: não gastam o sorteio do mundo
    { type: 'sport2', x: 159.8, z: 458.9 },
    { type: 'truck', x: 336, z: 469.9 },
    { type: 'sport2', x: -465.4, z: 244.2 },   // 249,8 → 244,2: saiu da frente da garagem que pinta (js/oficina.js)
    { type: 'buggy', x: 84.5, z: -473.6 },
  ],
  enemiesCount: 28,
  enemies: [
    { x: 140.75, z: 374.4, fsm: 'PATRULHA', alive: true },
    { x: -271.19, z: 327.09, fsm: 'PATRULHA', alive: true },
    { x: 213.02, z: 374.24, fsm: 'PATRULHA', alive: true },
    { x: -260.34, z: -79.69, fsm: 'PATRULHA', alive: true },
    { x: 123.23, z: 319.47, fsm: 'PATRULHA', alive: true },
    { x: 71.24, z: -184.55, fsm: 'PATRULHA', alive: true },
    { x: 195.86, z: -37.74, fsm: 'PATRULHA', alive: true },
    { x: -141.86, z: -327.36, fsm: 'PATRULHA', alive: true },
    { x: 139.02, z: 300.19, fsm: 'PATRULHA', alive: true },
    { x: -240.69, z: 386.16, fsm: 'PATRULHA', alive: true },
    { x: 173.73, z: -94.29, fsm: 'PATRULHA', alive: true },
    { x: -429.12, z: -82.23, fsm: 'PATRULHA', alive: true },
    { x: -337, z: 126.31, fsm: 'PATRULHA', alive: true },
    { x: -335.37, z: 131.44, fsm: 'PATRULHA', alive: true },
    { x: -337, z: 128.28, fsm: 'PATRULHA', alive: true },
    { x: -336.36, z: 125.82, fsm: 'PATRULHA', alive: true },
    { x: -337, z: 133.54, fsm: 'PATRULHA', alive: true },
    { x: -336.41, z: 127.54, fsm: 'PATRULHA', alive: true },
    { x: -337, z: 130.9, fsm: 'PATRULHA', alive: true },
    { x: -337.03, z: 128.03, fsm: 'PATRULHA', alive: true },
    { x: -102.62, z: -281.35, fsm: 'PATRULHA', alive: true },
    { x: -107.48, z: -286.14, fsm: 'PATRULHA', alive: true },
    { x: -100, z: -283.35, fsm: 'PATRULHA', alive: true },
    { x: -101.16, z: -290.11, fsm: 'PATRULHA', alive: true },
    { x: 253.19, z: -203.14, fsm: 'PATRULHA', alive: true },
    { x: 239, z: -208.8, fsm: 'PATRULHA', alive: true },
    { x: 234.93, z: -209.75, fsm: 'PATRULHA', alive: true },
    { x: 241.28, z: -206.15, fsm: 'PATRULHA', alive: true },
  ],
  boss: { x: -213.69, z: -288.33 },
  alien: { x: -330.89, z: -169.54 },
  // as duas últimas sobem 2 e 5 cm: a beira larga da serra (js/estrada.js, `serra`)
  heightSamples: [2.53, 4.4, 0.74, -1.08, 40.54],
};

/* AUTOCONTIDA de propósito (ver test/boot-robustez.test.js): o puppeteer
   serializa só o corpo desta função, chamar um helper de fora vira
   ReferenceError DENTRO da página. */
function retrato() {
  const G = window.__game;
  const r2 = n => Math.round(n * 100) / 100;
  const pos2 = o => ({ x: r2(o.x), z: r2(o.z) });
  const L = G.Enemies.list, doStream = L.indexOf(G.Chefe.e);   // depois do chefe: a guarnição, os guardas da torre e a patrulha, nenhum do sorteio
  return {
    castle: pos2(G.Structures.castle.center),
    sitesCount: G.Structures.sites.length,
    sites: G.Structures.sites.map(s => ({ type: s.type, x: r2(s.x), z: r2(s.z), r: r2(s.r) })),
    towerClearings: G.Structures.towerClearings.map(pos2),
    carSpots: G.Structures.carSpots.map(s => ({ type: s.type, x: r2(s.x), z: r2(s.z) })),
    enemiesCount: doStream,
    enemies: L.slice(0, doStream).map(e => ({ x: r2(e.group.position.x), z: r2(e.group.position.z), fsm: e.fsm, alive: e.alive })),
    boss: pos2(G.Boss.pos()),
    alien: pos2(G.Alien.pos()),
    heightSamples: [[0, 0], [55, 55], [-120, 40], [220, -160], [420, -420]]
      .map(([x, z]) => r2(G.heightAt(x, z))),
  };
}

describe('mundo determinístico pela mesma seed (Chrome headless)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 3425, worldSeed: SEED, autoStart: false });
    await h.page.waitForFunction(() => window.__game.Structures.sites.some(s => s.type === 'refúgio'), { timeout: 60000 });
  });
  after(async () => { if (h) await h.close(); });

  it('dada a seed 424242, então castelo/sítios/clareiras/vagas/inimigos/boss/alien/altura saem BYTE A BYTE iguais ao retrato de referência', async () => {
    const depois = await h.play(retrato);
    assert.deepEqual(depois, ANTES,
      'o mundo mudou pra mesma seed — algum fatiamento/adiamento do boot ' +
      'inseriu, removeu ou reordenou consumo do rand seedado (inimigos/alien), ' +
      'ou o planejador das construções mudou (js/paredes.js: castelo/sítios/vagas)');
  });

  it('o chefe e a guarnição do morro vêm depois de todos os do sorteio, cada um no posto da planta', async () => {
    const r = await h.play(() => {
      const G = window.__game, T = G.Morro.tropa, L = G.Enemies.list, P = G.Structures.favela.montada.guardas, C = G.Structures.favela.montada.chefe, i0 = L.indexOf(G.Chefe.e), c = L[i0];
      if (!c || Math.hypot(c.group.position.x - C.x, c.group.position.z - C.z) > 0.01) return { chefe: 'fora do lugar' };
      return { total: T.length, postos: P.length, noFim: i0 === L.length - T.length - G.GuardasDaTorre.tropa.length - G.Patrulha.robos.length - 1 - 1 && L[L.length - 1] === G.Confronto.e && T.every((e, i) => L[i0 + 1 + i] === e), longe: T.map((e, i) => Math.hypot(e.group.position.x - P[i].x, e.group.position.z - P[i].z)).filter(d => d > 0.01).length };
    });
    assert.ok(r.total >= 32, `${r.total} na guarnição`);
    assert.deepEqual(r, { total: r.postos, postos: r.postos, noFim: true, longe: 0 });
  });
});
