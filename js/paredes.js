//# allFunctionsCalledOnLoad
/* ================================================================
   PAREDES — o mundo SÓLIDO das construções como DADO PURO.

   Sem THREE, sem DOM, sem canvas, sem Math.random. Só contas sobre
   (semente, relevo). É importável pelo Node com o que está em
   `dependencies` — o servidor e os bots (scripts/bots.js) chamam
   EXATAMENTE a mesma função que o cliente, e por isso enxergam os
   mesmos prédios que o jogador vê (critério B7 de docs/mobile).

   ── Por que existe ───────────────────────────────────────────────
   As paredes (o que `Structures.rayHit` e o `rayBlockedAt` do jogo
   consultam) nasciam do `Math.random` GLOBAL seedado, no ponto em que
   o stream estava depois de terreno + grama + ~1,6 milhão de sorteios.
   Reconstruir isso fora do navegador exigia reproduzir o boot inteiro
   — e nem o boot inteiro bastava: medido na seed 987654, duas cargas
   do MESMO código puseram os prédios em lugares diferentes, porque um
   consumidor assíncrono comeu números do stream antes das construções.
   Reproduzido: uma queda do socket durante o `await bootFase(...)` que
   separa grama e construções faz o socket.io agendar a reconexão com
   jitter (`Backoff.duration` → Math.random seedado).

   Agora as construções sorteiam num PRNG PRÓPRIO, derivado só da
   semente (`rngEstruturas`), e não consomem NADA do stream global
   (js/structures.js roda inteiro em noSeed). Consequências:
     • paredes = f(semente, relevo) — reproduzível no Node, e imunes a
       quem comer o stream global antes delas;
     • mudar/acrescentar construção não desloca mais o mundo por CONSUMO
       de sorteio. Ainda desloca por DADO: as árvores (game.js) e as
       atrações evitam `sites`, e o laço das árvores sorteia menos quando
       recusa um ponto — mover sítio mexe nelas e em tudo depois delas;
     • o layout mudou UMA vez para cada semente (decisão do dono,
       2026-09-28).

   ── Contrato ─────────────────────────────────────────────────────
   `construirMundoSolido` devolve `paredes` NA MESMA ORDEM e com os
   MESMOS números que `Structures.walls` tem ao fim de createStructures
   (castelo incluído). test/paridade-semente/paredes-paridade.js sobe o jogo real
   em várias sementes e compara caixa a caixa com o Node (1e-6).
   Quem mexer em construção sólida mexe AQUI; js/structures.js só
   desenha o que este módulo descreve.

   Formato da caixa (o mesmo de Structures.walls):
     { x0, x1, y0, y1, z0, z1 }            AABB em metros, mundo
     + city: true      → urbana (sai do mundo na destruição da cidade)
     + noCollide: true → laje: barra bala, não empurra corpo
     + noBullet: true  → grade: empurra corpo, não barra bala (o
                         `playerclip` do Source: "blocks only players")
     + castle: true    → castelo do boss (com `part`, como castle.js)
   ================================================================ */
import * as CityLayout from './citylayout.js';
import * as CityInterior from './cityinterior.js';
import { pickVaultInterior } from './secrets-core.js';
import { pistaDoRelevo } from './estrada.js';
import { favelaDoRelevo, montadaDe } from './favela.js';
import { pecasDaPonte, paradasDe } from './paradas.js';
import * as Mobilia from './mobilia-cidade.js';
import { kitDaMobilia, cabana, ruina, JANELA_DA_CABANA } from './mobilia-estrada.js';
import { acabamentoDaBase } from './base-militar.js';

const TAU = Math.PI * 2;

/* ---------------- sorteio próprio ---------------- */

/* mulberry32 — o MESMO de server.js, do cliente (game.js) e dos bots */
export function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* O sal separa este stream dos outros sorteios derivados da semente
   (baús 0xC0FFEE, POIs 0xBEEF, escombros 0xC1DADE, detalhe 0xB111D5). */
export const SAL_ESTRUTURAS = 0xED1F1C;

/* Mesma normalização do cliente para grama/POIs (game.js):
   `(worldSeed >>> 0) || 424242`. Solo sem servidor cai em 424242. */
export function sementeNormalizada(worldSeed) {
  return (Number(worldSeed) >>> 0) || 424242;
}

export function rngEstruturas(worldSeed) {
  return mulberry32((sementeNormalizada(worldSeed) ^ SAL_ESTRUTURAS) >>> 0);
}

/* ---------------- castelo: medida do sítio + colisores ----------------
   ESPELHO de js/castle.js (measureCastleSite e os `wall(...)` de
   createCastle). castle.js importa THREE + GLTFLoader e não serve para o
   servidor; até ele passar a importar daqui, os DOIS têm de concordar —
   test/paredes-puro.test.js compara a medida com a de castle.js e
   test/paridade-semente/paredes-paridade.js compara os colisores com os do jogo. */
export const CASTELO = Object.freeze({
  FOOTPRINT_HALF: 19.18,
  FLOOR_LOCAL_Y: 0.16,
  SLAB_PATIO: 0.4,
  BASE_CLEARANCE: 0.05,
  FOUNDATION_BURY: 0.25,
  GATE_HALF: 2.3,
  GATE_INNER_Z: 19.24,
  RAMP_OUTER_Z: 26.5,
  RAMP_HALF: 2,
  RAMP_EASE_FRACTION: 0.25,
  SAMPLE_STEP: 0.25,
  // aterro da rampa (fundacaoDoPortaoEAterro)
  THRESHOLD_T: 0.28,     // espessura da laje da soleira/rampa (rampGeometry e vehicleSurfaces)
  ATERRO_TRECHOS: 12,    // degraus do aterro sob a rampa
  ATERRO_SOBE: 0.1,      // collide() deixa passar quem pisa até 0,12 m abaixo do topo
  // quem sobe na rampa pelo FIM dela, vindo do terreno: raio, degrau que o
  // groundAt deixa subir (js/terrain.js: 0,65 m; o Colosso sonda 0,8 m acima
  // do corpo, js/boss.js) e a faixa em x por onde ele chega
  ATERRO_JOGADOR: { raio: 0.45, degrau: 0.65, faixa: 2 },
  ATERRO_COLOSSO: { raio: 1.6, degrau: 1.45, faixa: 2.3 - 1.5 }, // o Colosso só passa no portão a ±0,8 m do eixo
});
export const MAX_RAMPA_CASTELO_GRAUS = 30;
export const FORTE_RESERVA = Object.freeze({ x: 235, z: -215 });   // se nenhum dos 70 sorteios servir

function finito(value, label) {
  if (!Number.isFinite(value)) throw new Error(`Castelo: ${label} não é finito`);
  return value;
}

function amostraRetangulo(heightAt, cx, cz, halfX, halfZ, step = CASTELO.SAMPLE_STEP) {
  const nx = Math.max(1, Math.ceil(halfX * 2 / step));
  const nz = Math.max(1, Math.ceil(halfZ * 2 / step));
  let min = Infinity, max = -Infinity;
  for (let ix = 0; ix <= nx; ix++) {
    const x = cx - halfX + halfX * 2 * ix / nx;
    for (let iz = 0; iz <= nz; iz++) {
      const z = cz - halfZ + halfZ * 2 * iz / nz;
      const y = finito(heightAt(x, z), `heightAt(${x}, ${z})`);
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
  }
  return { min, max };
}

function progressoRampa(value) {
  const t = Math.max(0, Math.min(1, value));
  const ease = CASTELO.RAMP_EASE_FRACTION;
  const scale = 1 - ease;
  if (t < ease) return t * t / (2 * ease * scale);
  if (t > 1 - ease) {
    const remaining = 1 - t;
    return 1 - remaining * remaining / (2 * ease * scale);
  }
  return (t - ease / 2) / scale;
}

function alturaDaAproximacao(heightAt, center, floorY) {
  const C = CASTELO;
  const length = C.RAMP_OUTER_Z - C.GATE_INNER_Z;
  const outer = amostraRetangulo(heightAt, center.x, center.z + C.RAMP_OUTER_Z, C.RAMP_HALF, 0.25);
  let y = outer.max + C.BASE_CLEARANCE;
  const nz = Math.ceil(length / C.SAMPLE_STEP);
  const nx = Math.ceil(C.RAMP_HALF * 2 / C.SAMPLE_STEP);
  for (let iz = 1; iz <= nz; iz++) {
    const t = iz / nz;
    const progress = progressoRampa(t);
    const z = center.z + C.GATE_INNER_Z + length * t;
    for (let ix = 0; ix <= nx; ix++) {
      const x = center.x - C.RAMP_HALF + C.RAMP_HALF * 2 * ix / nx;
      const terrainY = finito(heightAt(x, z), `heightAt(${x}, ${z})`) + C.BASE_CLEARANCE;
      y = Math.max(y, floorY + (terrainY - floorY) / progress);
    }
  }
  return y;
}

/* A fundação do portão para quem anda no TERRENO, desde que o chão em frente
   fique mais de 0,12 m abaixo do topo dela (o degrau que o collide() perdoa).
   Com o castelo na beira do morro, e o portão do lado alto, o bicho passava por
   cima dela e entrava debaixo do pátio, até 3,2 m: 3 de 68 sementes. */
function portaoBarraPorBaixo({ center, floorY }, heightAt) {
  const C = CASTELO, meia = 0.5;
  return amostraRetangulo(heightAt, center.x, center.z + C.FOOTPRINT_HALF + 0.1, C.GATE_HALF, meia).max < floorY - C.THRESHOLD_T - 0.12;
}
/* e o maior vão entre a laje da rampa e o chão ONDE o aterro não barra (perto do
   fim ele fica baixo por causa do Colosso, veja medirAterroDaRampa) */
function vaoSobARampa(medida, heightAt) {
  const C = CASTELO, { center, originY } = medida;
  let vao = 0;
  for (const p of fundacaoDoPortaoEAterro(medida)) {
    if (!/^foundation-ramp-\d/.test(p.part)) continue;
    for (let z = p.z0 + 0.1; z < p.z1; z += 0.2) for (let x = -C.RAMP_HALF; x <= C.RAMP_HALF; x += 0.25) {
      const h = heightAt(center.x + x, center.z + z);
      if (h >= originY + p.y1 - 0.12) vao = Math.max(vao, pistaEm(medida, z) - C.THRESHOLD_T - h);
    }
  }
  return vao;
}

/* mesma saída de measureCastleSite (js/castle.js) */
export function medirSitioCastelo({ center, heightAt }) {
  if (!center || typeof center !== 'object') throw new Error('Castelo: center ausente');
  if (typeof heightAt !== 'function') throw new Error('Castelo: heightAt ausente');
  const C = CASTELO;
  const cx = finito(center.x, 'center.x'), cz = finito(center.z, 'center.z');
  const measuredCenter = { x: cx, z: cz };
  const terrain = amostraRetangulo(heightAt, cx, cz, C.FOOTPRINT_HALF, C.FOOTPRINT_HALF);
  const originY = terrain.max + C.BASE_CLEARANCE;
  const floorY = originY + C.FLOOR_LOCAL_Y;
  const foundationBottom = terrain.min - C.FOUNDATION_BURY - C.BASE_CLEARANCE;
  const approachY = alturaDaAproximacao(heightAt, measuredCenter, floorY);
  const rampSlopeDegrees = Math.atan2(
    Math.abs(floorY - approachY),
    C.RAMP_OUTER_Z - C.GATE_INNER_Z,
  ) * 180 / Math.PI;
  const rampMaxSlopeDegrees = Math.atan(
    Math.abs(floorY - approachY) /
    (C.RAMP_OUTER_Z - C.GATE_INNER_Z) /
    (1 - C.RAMP_EASE_FRACTION),
  ) * 180 / Math.PI;
  return {
    center: measuredCenter, terrain, originY, floorY, foundationBottom,
    approachY, rampSlopeDegrees, rampMaxSlopeDegrees,
    ...medirAterroDaRampa({ center: measuredCenter, heightAt }),
  };
}

/* ---------------- castelo: portão e aterro da rampa ----------------
   O anel da fundação fecha o perímetro do castelo do chão até o piso — MENOS
   o vão de ±2,30 m do portão, que precisa ficar aberto na altura de quem
   passa. Por baixo da soleira, porém, ele ficava aberto até o terreno: o
   castelo assenta no ponto MAIS ALTO da pegada, o pátio é plataforma (não
   parede) e quem anda no terreno — bicho, zumbi, soldado — entrava debaixo
   do pátio em 12 de 12 sementes medidas (vão sob a soleira até 5,14 m). E a
   rampa era uma laje de 0,28 m flutuando sobre um vazio de até 4,98 m.

   Conserto (o que o gênero faz: construção "rígida" enche a fundação até o
   chão — Minecraft Wiki, Village/Structure (old): "Village buildings and
   farms never generate 'floating', instead filling in a foundation down to
   ground level when necessary"):
     • `foundation-gate`: a fundação atravessa o portão POR BAIXO da soleira
       (topo = face de baixo da laje), o vão de passagem continua livre;
     • aterro sob a rampa, em degraus: cada trecho é um AABB do fundo até
       logo abaixo da pista. collide() deixa passar quem está a até 0,12 m
       abaixo do topo, então o topo de cada degrau desce até a pista mais
       BAIXA que um corpo do tamanho do Colosso (1,5 m) alcança encostando
       nele — quem sobe a rampa nunca é empurrado, quem anda no terreno por
       baixo é;
     • o que sobra entre o degrau e a pista vira laje `noCollide` (barra
       bala, não empurra corpo — a mesma regra das lajes da Torre Nexus).
   Resíduo medido e assumido: o Colosso sobe na rampa vindo do terreno em
   frente ao fim dela por um degrau de até 1,45 m, então os degraus que ele
   alcança dali (os últimos ~2,2 m) ficam baixos; onde o chão cai de lado sob
   o fim da rampa sobra vão de até 1,14 m (sementes 138 e 555; ≤ 0,81 m nas
   outras dez de test/predios-assentamento). Antes desse trecho, ≤ 0,42 m.
   O desenho (castle.js: saia da fundação e rampGeometry) segue estes números. */
export function medirAterroDaRampa({ center, heightAt }) {
  const C = CASTELO;
  const zi = C.FOOTPRINT_HALF, zo = C.RAMP_OUTER_Z, len = zo - zi, n = C.ATERRO_TRECHOS;
  // o chão sob o aterro, do portão ao fim da rampa
  const sob = amostraRetangulo(heightAt, center.x, center.z + zi + len / 2, C.RAMP_HALF, len / 2);
  // o chão EM FRENTE ao fim da rampa em que pisa quem vai subir nela e já
  // encosta no degrau i (jogador em toda a largura, Colosso na faixa dele);
  // null = daquele chão ninguém alcança o degrau
  const emFrente = (i, quem) => {
    const alcance = zi + len * (i + 1) / n + quem.raio - zo;
    return alcance > 0
      ? amostraRetangulo(heightAt, center.x, center.z + zo + alcance / 2, quem.faixa, alcance / 2).min
      : null;
  };
  const rampFoot = [];
  for (let i = 0; i < n; i++)
    rampFoot.push({ jogador: emFrente(i, C.ATERRO_JOGADOR), colosso: emFrente(i, C.ATERRO_COLOSSO) });
  return { rampBottom: sob.min - C.FOUNDATION_BURY - C.BASE_CLEARANCE, rampFoot };
}

/* O PÉ DA RAMPA: um aterro que sai da ponta dela, na altura dela, e morre no relevo, na frente e dos dois lados. A ponta tem uma
   altura só e o chão é torto: sobrava um degrau em todo mapa, de 0,3 a 1,5 m no lado pior, em que o carro batia e o jogador parava.
   É o relevo mais a diferença que falta, que some com a mesma curva da rampa; o comprimento é o menor que deixa a ladeira de carro.
   Devolve triângulos no mundo (face para fora). Entra em js/obstaculos.js como pedra baixa (pé, roda e bala) e se desenha com a rampa. */
export function aterroDoPe(medida, heightAt) {
  const C = CASTELO, { center: c, approachY } = medida, z0 = c.z + C.RAMP_OUTER_Z - 0.05, H = C.RAMP_HALF;
  const falta = x => approachY - heightAt(c.x + x, z0);
  let maior = 0; for (let x = -H; x <= H; x += 0.25) maior = Math.max(maior, falta(x));
  const some = d => 1 - progressoRampa(d), ladeira = L => {
    let pior = 0;
    for (let x = -H; x <= H; x += 1) for (let d = 0; d < L; d += 0.5) {
      const y = q => heightAt(c.x + x, z0 + q) + falta(x) * some(q / L);
      pior = Math.max(pior, Math.abs(y(d + 0.5) - y(d)) / 0.5);
    }
    return pior;
  };
  let L = Math.max(2, maior * 3.5);
  for (let q = L, melhor = ladeira(L); q <= 12 && melhor > 0.36; q += 0.5) { const l = ladeira(q); if (l < melhor - 0.005) { melhor = l; L = q; } }
  const F = Math.max(0.6, maior * 1.6), xs = [-H - F, -H - F / 2, -H, -H / 2, 0, H / 2, H, H + F / 2, H + F], n = Math.max(8, Math.ceil(L / 0.5));
  const ponto = (x, i) => {   // a beira entra 6 cm na terra: sem fresta e sem piscar com o relevo
    const k = some(i / n) * Math.min(1, (H + F - Math.abs(x)) / F), X = c.x + x, Z = z0 + L * i / n, h = heightAt(X, Z);
    return [X, h + falta(Math.max(-H, Math.min(H, x))) * k - 0.06 * (1 - k), Z];
  };
  const tris = [];
  for (let j = 0; j + 1 < xs.length; j++) {
    for (let i = 0; i < n; i++) { const a = ponto(xs[j], i), b = ponto(xs[j], i + 1), d = ponto(xs[j + 1], i + 1), e = ponto(xs[j + 1], i); tris.push(a, b, d, a, d, e); }
    const a = ponto(xs[j], 0), e = ponto(xs[j + 1], 0), f = p => [p[0], heightAt(p[0], p[2]) - 0.3, p[2]];   // as costas, dos lados da rampa
    tris.push(a, e, f(e), a, f(e), f(a));
  }
  return { tris, x0: c.x - H - F, x1: c.x + H + F, z0, z1: z0 + L };
}

/* altura da pista em z local (pátio/soleira até GATE_INNER_Z, rampa até
   RAMP_OUTER_Z) e o mínimo dela num intervalo: a pista é monótona em cada
   pedaço, então o mínimo está nas pontas ou na emenda */
function pistaEm(medida, zLocal) {
  const C = CASTELO;
  const t = (Math.min(zLocal, C.RAMP_OUTER_Z) - C.GATE_INNER_Z) / (C.RAMP_OUTER_Z - C.GATE_INNER_Z);
  return t <= 0 ? medida.floorY : medida.floorY + (medida.approachY - medida.floorY) * progressoRampa(t);
}
function pistaMinima(medida, z0, z1) {
  const e = CASTELO.GATE_INNER_Z;
  return Math.min(pistaEm(medida, z0), pistaEm(medida, z1), e > z0 && e < z1 ? pistaEm(medida, e) : Infinity);
}

/* peças novas da fundação, em coordenadas LOCAIS (x,z relativos ao centro,
   y relativo a originY), na ordem em que entram na lista de paredes */
export function fundacaoDoPortaoEAterro(medida) {
  const C = CASTELO, o = medida.originY;
  const FH = C.FOOTPRINT_HALF, edge0 = FH - 0.46;
  const out = [{ part: 'foundation-gate', x0: -C.GATE_HALF, x1: C.GATE_HALF,
    y0: medida.foundationBottom - o, y1: C.FLOOR_LOCAL_Y - C.THRESHOLD_T, z0: edge0, z1: FH }];
  const fundo = medida.rampBottom - o;
  const n = C.ATERRO_TRECHOS, len = C.RAMP_OUTER_Z - FH;
  for (let i = 0; i < n; i++) {
    const z0 = FH + len * i / n, z1 = FH + len * (i + 1) / n;
    const pista = pistaMinima(medida, z0, z1) - o;
    // o chão mais baixo em que pisa um corpo que encosta neste degrau sem
    // poder ser empurrado: quem está NA pista (até o Colosso, em qualquer
    // ponto dela) e, perto do fim, quem vai subir vindo do terreno em frente —
    // só de onde o degrau do groundAt alcança a pista (quem está mais embaixo
    // dá de cara com a cabeceira do aterro, e é para dar)
    const fim = pistaEm(medida, C.RAMP_OUTER_Z);
    let pe = Infinity;
    for (const [quem, y] of [[C.ATERRO_JOGADOR, medida.rampFoot[i].jogador], [C.ATERRO_COLOSSO, medida.rampFoot[i].colosso]])
      if (y !== null) pe = Math.min(pe, Math.max(y, fim - quem.degrau));
    const R = C.ATERRO_COLOSSO.raio;
    const alcance = Math.min(pistaMinima(medida, z0 - R, z1 + R), pe) - o;
    const topo = Math.min(alcance + C.ATERRO_SOBE, pista - C.THRESHOLD_T);
    if (topo - fundo >= 0.05)
      out.push({ part: `foundation-ramp-${i}`, x0: -C.RAMP_HALF, x1: C.RAMP_HALF, y0: fundo, y1: topo, z0, z1 });
    const base = Math.max(topo, fundo);
    if (pista - base >= 0.05)
      out.push({ part: `foundation-ramp-fill-${i}`, x0: -C.RAMP_HALF, x1: C.RAMP_HALF, y0: base, y1: pista, z0, z1, noCollide: true });
  }
  return out;
}

/* colisores do castelo, na ordem e com a aritmética de createCastle */
export function paredesDoCastelo(medida) {
  const C = CASTELO;
  const { x: cx, z: cz } = medida.center;
  const { originY, foundationBottom } = medida;
  const out = [];
  const wall = (part, x0, x1, y0, y1, z0, z1, extra = {}) => {
    const w = { x0: cx + x0, x1: cx + x1, y0: originY + y0, y1: originY + y1,
      z0: cz + z0, z1: cz + z1, castle: true, part, ...extra };
    for (const key of ['x0', 'x1', 'y0', 'y1', 'z0', 'z1']) finito(w[key], `${part}.${key}`);
    out.push(w);
  };
  const FH = C.FOOTPRINT_HALF;
  const bottomLocal = foundationBottom - originY;
  const edge0 = FH - 0.46;
  wall('foundation-left', -FH, -edge0, bottomLocal, C.FLOOR_LOCAL_Y, -FH, FH);
  wall('foundation-right', edge0, FH, bottomLocal, C.FLOOR_LOCAL_Y, -FH, FH);
  wall('foundation-back', -FH, FH, bottomLocal, C.FLOOR_LOCAL_Y, -FH, -edge0);
  wall('foundation-front-left', -FH, -C.GATE_HALF, bottomLocal, C.FLOOR_LOCAL_Y, edge0, FH);
  wall('foundation-front-right', C.GATE_HALF, FH, bottomLocal, C.FLOOR_LOCAL_Y, edge0, FH);
  /* O PISO DO PÁTIO barra bala. A fundação é só uma faixa de 0,46 m na
     borda e a muralha começa em y local 0 (embutida 16 cm no piso): a reta
     rasante que entrava pelo piso passava por baixo do muro e por cima da
     fundação — o piso desenhado (RB_CourtyardFloor) não tinha colisor (laudo
     de 2224bf5: 6 de 85 pares no castelo). Laje `noCollide`: barra bala e
     visada, não empurra corpo; `foundation-` fica fora do desenho de reserva. */
  wall('foundation-slab', -FH, FH, C.FLOOR_LOCAL_Y - C.SLAB_PATIO, C.FLOOR_LOCAL_Y, -FH, FH, { noCollide: true });
  for (const f of fundacaoDoPortaoEAterro(medida))
    wall(f.part, f.x0, f.x1, f.y0, f.y1, f.z0, f.z1, f.noCollide ? { noCollide: true } : {});
  wall('wall-left', -17.45, -16.55, 0, 7.1, -17.45, 17.45);
  wall('wall-right', 16.55, 17.45, 0, 7.1, -17.45, 17.45);
  wall('wall-back', -17.45, 17.45, 0, 7.1, -17.45, -16.55);
  wall('wall-front-left', -17.45, -2.3, 0, 7.1, 16.55, 17.45);
  wall('wall-front-right', 2.3, 17.45, 0, 7.1, 16.55, 17.45);
  wall('gate-pier-left', -4.1, -2.3, 0, 8.5, 16.3, 18.4);
  wall('gate-pier-right', 2.3, 4.1, 0, 8.5, 16.3, 18.4);
  wall('gate-bridge', -2.3, 2.3, 7, 8.5, 16.3, 18.4);
  const [torreE] = caixasDaTorreRedonda(-1, TORRE_REDONDA.r, 0, TORRE_REDONDA.colo), [torreD] = caixasDaTorreRedonda(1, TORRE_REDONDA.r, 0, TORRE_REDONDA.colo);
  wall('front-tower-left', torreE.x0, torreE.x1, torreE.y0, torreE.y1, torreE.z0, torreE.z1);
  wall('front-tower-right', torreD.x0, torreD.x1, torreD.y0, torreD.y1, torreD.z0, torreD.z1);
  wall('keep-left', -5, -4.1, 0, 14, -15, -5);
  wall('keep-right', 4.1, 5, 0, 14, -15, -5);
  wall('keep-back', -5, 5, 0, 14, -15.35, -14.45);
  wall('keep-front-sill', -5, 5, 0, 1.2, -5.55, -4.65, { noCollide: true });   // corpo: pecasDoCastelo
  wall('keep-front-door-left', -5, -1.2, 1.2, 4.4, -5.55, -4.65);
  wall('keep-front-door-right', 1.2, 5, 1.2, 4.4, -5.55, -4.65);
  wall('keep-front-mid', -5, 5, 4.4, 5.8, -5.55, -4.65);
  wall('keep-front-window-left', -5, -0.8, 5.8, 8.4, -5.55, -4.65);
  wall('keep-front-window-right', 0.8, 5, 5.8, 8.4, -5.55, -4.65);
  wall('keep-front-top', -5, 5, 8, 14, -5.55, -4.65);
  wall('keep-roof', -5.2, 5.2, 13.89, 14.31, -15.2, -4.8, { noCollide: true });
  for (const p of pecasDoCastelo())
    wall(p.part, p.x0, p.x1, p.y0, p.y1, p.z0, p.z1, p.noCollide ? { noCollide: true } : p.noBullet ? { noBullet: true } : {});
  return out;
}

/* ---------------- castelo: acabamento (peças que o GLB não tem) ----------------
   Coordenadas LOCAIS do castelo (y relativo a originY), na ordem em que entram
   depois do `keep-roof` — aqui e no castleGeometry de js/castle.js, que também
   as DESENHA na malha da fundação (o GLB não muda: cache imutável). */

/* Torreão: a soleira da porta fica em 1,20 e o piso de dentro em 0,36 — degrau
   de 0,84 m contra os 0,65 m que o corpo sobe: quem entrava andando só saía
   pulando (laudo da torre, 8 de 8 com pulo, 0 andando). Três degraus de 0,21 m
   no vão da porta (±1,20) levam o piso até a soleira. */
export const DEGRAUS_DO_TORREAO = Object.freeze([
  { part: 'keep-inner-step-0', y: 0.57, z0: -6.9, z1: -6.45 },
  { part: 'keep-inner-step-1', y: 0.78, z0: -6.45, z1: -6.0 },
  { part: 'keep-inner-step-2', y: 0.99, z0: -6.0, z1: -5.55 },
]);
export const PORTA_DO_TORREAO = Object.freeze({ x: 1.2, piso: 0.36, soleira: 1.2, z0: -5.55, z1: -4.65 });

/* Escada da muralha oeste: 35 degraus desenhados (GLB), 1,60 m de largura,
   espelho 0,19, piso 0,315, passo 0,28 em z (do pátio, z 7,0, para o
   patamar, z −2,52). Topo do degrau i: 0,19·(i+1). */
export const ESCADA_DA_MURALHA = Object.freeze({ x0: -15.35, x1: -13.75, n: 35, z: 7, passo: 0.28, espelho: 0.19, piso: 0.315 });
export function degrauDaEscada(i) {
  const E = ESCADA_DA_MURALHA, zc = E.z - E.passo * i;
  return { topo: E.espelho * (i + 1), z0: zc - E.piso / 2, z1: zc + E.piso / 2 };
}
/* Torre redonda da frente: cilindro de 16 lados, raio 3,00 (inscrito 2,93)
   até 9,06, com o anel da base (0..0,70) e o do topo (9,06..9,78) de raio
   3,18 (inscrito 3,11). Caixas como as do CILINDRO, no raio INSCRITO, mas 12
   em vez de 5: com 5, a reentrância entre duas quinas fica 23 cm dentro da
   parede da torre (r 3) e a reta rasante passava por ela (351 de 16 109 retas;
   com 12, 46). */
export const TORRE_REDONDA = Object.freeze({ x: 16, z: 16, r: 2.93, anel: 3.11, base: 0.7, colo: 9.06, topo: 9.78, caixas: 12 });
export function caixasDaTorreRedonda(lado, r, y0, y1) {
  const T = TORRE_REDONDA, cx = lado * T.x, out = [];
  for (let j = 0; j < T.caixas; j++) {
    const a = (j + 0.5) * Math.PI / 2 / T.caixas, fx = Math.cos(a), fz = Math.sin(a);
    out.push({ x0: cx - r * fx, x1: cx + r * fx, y0, y1, z0: T.z - r * fz, z1: T.z + r * fz });
  }
  return out;
}

/* Pátio: poço, carroça e fardos de feno (desenhados em castle.js, na malha
   da fundação), longe do eixo portão–torreão e das paredes: o Golem (r 1,5)
   e quem anda continuam com o pátio livre. Fardo: [x, z, andar]. */
export const PATIO_DO_CASTELO = Object.freeze({
  poco: { x: 11, z: -11, lado: 1.7, alto: 0.95 },
  carroca: { x: -10, z: 12 },
  feno: [[-12.6, 13.2, 0], [-12.6, 13.85, 0], [-12.6, 13.52, 1], [7.3, -12.6, 0], [7.3, -13.25, 0]],
  fardo: { x: 0.55, y: 0.5, z: 0.3 },   // meia medida
});

/* a escada em trechos de 5 degraus (o 1º começa no pátio, o último vai até
   o patamar): z do trecho, topo do degrau mais baixo e do mais alto */
export const GUARDA = Object.freeze({ altura: 1.0, espessura: 0.12 });
export function trechosDaEscada() {
  const E = ESCADA_DA_MURALHA, out = [];
  for (let i = 0; i < E.n; i += 5) {
    const a = degrauDaEscada(i), b = degrauDaEscada(Math.min(E.n, i + 5) - 1);
    out.push({ i: i / 5, z0: i + 5 >= E.n ? -2.78 : b.z0 + (E.piso - E.passo) / 2, z1: a.z1, baixo: a.topo, alto: b.topo });
  }
  return out;
}

export function pecasDoCastelo() {
  const D = PORTA_DO_TORREAO, out = [];
  // a soleira deixa de ser corpo SÓ no vão da porta (quem pisa nos degraus
  // chega a ela por cima); dos lados continua barrando quem anda rente ao chão
  out.push({ part: 'keep-front-sill-left', x0: -5, x1: -D.x, y0: 0, y1: D.soleira, z0: D.z0, z1: D.z1 });
  out.push({ part: 'keep-front-sill-right', x0: D.x, x1: 5, y0: 0, y1: D.soleira, z0: D.z0, z1: D.z1 });
  for (const d of DEGRAUS_DO_TORREAO)
    out.push({ part: d.part, x0: -D.x, x1: D.x, y0: D.piso, y1: d.y, z0: d.z0, z1: d.z1, noCollide: true });

  /* Bala = desenho (laudo da torre: 431 de 4 053 retas atravessavam pedra
     desenhada, 286 paravam no ar). Tudo laje `noCollide` (barra bala e
     visada, não muda o andar), 5 mm para dentro da pedra desenhada. */
  const laje = (part, x0, x1, y0, y1, z0, z1) =>
    out.push({ part, x0: x0 + 0.005, x1: x1 - 0.005, y0: y0 + 0.005, y1: y1 - 0.005, z0: z0 + 0.005, z1: z1 - 0.005, noCollide: true });
  /* ameia (e laje do adarve, pedestal): caixa com as 12 arestas chanfradas
     (10 cm) no GLB — vira três caixas, todas DENTRO da pedra, cada uma cheia
     num eixo e sem o chanfro nos outros dois (uma caixa cheia sobrava 7 cm
     no ar em cada aresta) */
  const CH = 0.1;
  const ameia = (part, x0, x1, y0, y1, z0, z1) => {
    laje(`${part}-x`, x0, x1, y0 + CH, y1 - CH, z0 + CH, z1 - CH);
    laje(`${part}-y`, x0 + CH, x1 - CH, y0, y1, z0 + CH, z1 - CH);
    laje(`${part}-z`, x0 + CH, x1 - CH, y0 + CH, y1 - CH, z0, z1);
  };
  // os 7 degraus de fora do torreão (blocos maciços no GLB, 3,0 × 0,38)
  for (let i = 0; i < 7; i++) {
    const zc = -2.65 - i * 0.3;
    laje(`keep-step-${i}`, -1.5, 1.5, 0, 0.18 * (i + 1), zc - 0.19, zc + 0.19);
  }
  // piso do torreão (0,16..0,36 sobre a laje do pátio)
  laje('keep-floor', -4.55, 4.55, 0.1, 0.361, -14.55, -5.45);
  // mastro do estandarte do pátio e o pedestal dele
  laje('banner-pole', 8.9, 9.1, 0.1, 7.9, 4.9, 5.1);
  ameia('banner-pedestal', 8.45, 9.55, 0, 0.44, 4.45, 5.55);

  /* Escada da muralha: era uma fita de degraus no ar (chovia debaixo, a bala
     passava entre eles). Vira MACIÇA: debaixo de cada degrau, pedra até o
     chão (desenhada na malha da fundação, castle.js). Bala: laje do chão ao
     topo de cada degrau. Corpo: de 5 em 5 degraus, um bloco que termina
     0,70 m abaixo do degrau mais baixo do trecho — quem pisa na escada nunca
     encosta nele (os pés estão acima do topo), quem anda no pátio não entra
     na pedra. Do lado do pátio, guarda-corpo VAZADO de madeira: segura o
     corpo (não cai da escada) e deixa a bala passar (`noBullet`). */
  const E = ESCADA_DA_MURALHA;
  for (let i = 0; i < E.n; i++) {
    const d = degrauDaEscada(i), zc = (d.z0 + d.z1) / 2;
    laje(`wall-stair-step-${i}`, E.x0 + 0.02, E.x1 - 0.02, 0.16, d.topo, zc - E.passo / 2, zc + E.passo / 2);   // a pedra de baixo é 2 cm mais estreita que o degrau
  }
  for (const t of trechosDaEscada()) {
    if (t.baixo - 0.7 > 0.3)
      out.push({ part: `wall-stair-mass-${t.i}`, x0: E.x0, x1: E.x1, y0: 0, y1: t.baixo - 0.7, z0: t.z0, z1: t.z1, noBullet: true });   // bala: as lajes acima
    out.push({ part: `wall-stair-rail-${t.i}`, x0: E.x1 - GUARDA.espessura, x1: E.x1, y0: t.baixo, y1: t.alto + GUARDA.altura, z0: t.z0, z1: t.z1, noBullet: true });
  }

  // porta do torreão: batentes e verga de madeira saltados da fachada, soleira
  // de pedra e as duas folhas abertas encostadas na parede de dentro
  laje('keep-door-jamb-left', -1.38, -1.2, 1.2, 4.4, -4.66, -4.56);
  laje('keep-door-jamb-right', 1.2, 1.38, 1.2, 4.4, -4.66, -4.56);
  laje('keep-door-lintel', -1.38, 1.38, 4.4, 4.6, -4.66, -4.56);
  laje('keep-door-leaf-left', -2.35, -1.2, 1.2, 4.3, -5.65, -5.56);
  laje('keep-door-leaf-right', 1.2, 2.35, 1.2, 4.3, -5.65, -5.56);
  // pátio: o poço (aro de pedra: corpo e bala), os pilares e o telhado (bala)
  const PA = PATIO_DO_CASTELO, po = PA.poco, h = po.lado / 2;
  out.push({ part: 'courtyard-well', x0: po.x - h, x1: po.x + h, y0: 0, y1: po.alto, z0: po.z - h, z1: po.z + h });
  for (const sx of [-1, 1]) laje(`courtyard-well-post-${sx < 0 ? 0 : 1}`, po.x + sx * 0.72 - 0.07, po.x + sx * 0.72 + 0.07, po.alto, 2.35, po.z - 0.07, po.z + 0.07);
  // carroça: o corpo não passa por baixo dela; a bala, só pela caixa e pela carga
  const ca = PA.carroca;
  out.push({ part: 'courtyard-cart', x0: ca.x - 1.25, x1: ca.x + 1.25, y0: 0, y1: 1.15, z0: ca.z - 0.8, z1: ca.z + 0.8, noBullet: true });
  laje('courtyard-cart-bed', ca.x - 1.2, ca.x + 1.2, 0.7, 1.15, ca.z - 0.65, ca.z + 0.65);
  laje('courtyard-cart-load', ca.x - 0.9, ca.x + 0.6, 1.15, 1.65, ca.z - 0.55, ca.z + 0.55);
  // fardos de feno: maciços
  PA.feno.forEach(([x, z, andar], k) => {
    const f = PA.fardo, y0 = 0.16 + andar * 2 * f.y;
    out.push({ part: `courtyard-hay-${k}`, x0: x - f.x, x1: x + f.x, y0: andar ? y0 : 0, y1: y0 + 2 * f.y, z0: z - f.z, z1: z + f.z });
  });

  // ameias da muralha (1,55 × 1,15 × 1,05 sobre o muro, 7,10..8,25): 13 em
  // cada lado e no fundo, 6 de cada lado do portão na frente
  for (let i = 0; i < 13; i++) {
    const c = -14.8 + i * 2.46675;
    ameia(`crenel-left-${i}`, -17.525, -16.475, 7.1, 8.255, c - 0.775, c + 0.775);
    ameia(`crenel-right-${i}`, 16.475, 17.525, 7.1, 8.255, c - 0.775, c + 0.775);
    ameia(`crenel-back-${i}`, c - 0.775, c + 0.775, 7.1, 8.255, -17.525, -16.475);
  }
  for (let i = 0; i < 6; i++) {
    const c = 3.201 + i * 2.31975;
    ameia(`crenel-front-${i}`, c - 0.775, c + 0.775, 7.1, 8.255, 16.475, 17.525);
    ameia(`crenel-front-${i + 6}`, -c - 0.775, -c + 0.775, 7.1, 8.255, 16.475, 17.525);
  }
  // piso do adarve (laje de 0,42 m que avança do muro para o pátio)
  ameia('wall-walk-left', -16.55, -15.15, 6.54, 6.96, -15.9, 15.9);
  ameia('wall-walk-right', 15.15, 16.55, 6.54, 6.96, -15.9, 15.9);
  ameia('wall-walk-back', -15.9, 15.9, 6.54, 6.96, -16.55, -15.15);
  ameia('wall-walk-front-left', -16.1, -2.3, 6.54, 6.96, 15.15, 16.55);
  ameia('wall-walk-front-right', 2.3, 16.1, 6.54, 6.96, 15.15, 16.55);
  // aduelas do arco do portão (blocos girados no GLB: a maior caixa alinhada
  // que cabe dentro de cada uma; as duas metades do arco se espelham)
  for (const [x0, x1, y0, y1] of [[2.04, 2.94, 4.871, 5.441], [1.685, 2.375, 5.689, 6.219], [1.059, 1.629, 6.16, 6.94], [0.073, 0.813, 6.579, 7.349]])
    for (const sx of [1, -1]) laje(`gate-arch-${sx < 0 ? 'l' : 'r'}-${x0}`, sx > 0 ? x0 : -x1, sx > 0 ? x1 : -x0, y0, y1, 18.34, 18.62);
  // topo do portão e as 5 ameias dele
  laje('gate-top', -4.1, 4.1, 8.43, 8.78, 16.2, 18.5);
  for (let i = 0; i < 5; i++) ameia(`crenel-gate-${i}`, -3.826 + i * 1.625, -2.674 + i * 1.625, 8.725, 9.776, 16.624, 18.076);
  // ameias do torreão: 7 de cada lado, 7 na frente e 7 no fundo
  for (let i = 0; i < 7; i++) {
    const zc = -14.2995 + i * 1.433, xc = -4.5005 + i * 1.5;
    ameia(`crenel-keep-left-${i}`, -5.725, -4.676, 14.145, 15.295, zc - 0.625, zc + 0.625);
    ameia(`crenel-keep-right-${i}`, 4.676, 5.725, 14.145, 15.295, zc - 0.625, zc + 0.625);
    ameia(`crenel-keep-back-${i}`, xc - 0.625, xc + 0.625, 14.145, 15.295, -15.725, -14.674);
    ameia(`crenel-keep-front-${i}`, xc - 0.625, xc + 0.625, 14.145, 15.295, -5.324, -4.275);
  }
  // torres redondas: corpo e anéis sem o chanfro de cima (o corpo mantém o nome `front-tower-*`
  // na 1ª caixa, em paredesDoCastelo); ameias giradas de 36° em 36° viram o
  // maior quadrado alinhado que cabe dentro delas
  const T = TORRE_REDONDA;
  for (const [lado, nome] of [[-1, 'left'], [1, 'right']]) {
    caixasDaTorreRedonda(lado, T.r, 0, T.colo).slice(1).forEach((c, k) =>
      out.push({ part: `front-tower-${nome}-${k + 1}`, ...c }));
    caixasDaTorreRedonda(lado, T.anel, 0, T.base - CH).forEach((c, k) =>
      out.push({ part: `front-tower-${nome}-base-${k}`, ...c }));
    caixasDaTorreRedonda(lado, T.anel, T.colo, T.topo - CH).forEach((c, k) =>
      out.push({ part: `front-tower-${nome}-top-${k}`, ...c }));
    for (let k = 0; k < 10; k++) {
      const a = k * Math.PI / 5, x = lado * T.x + 2.5 * Math.cos(a), z = T.z + 2.5 * Math.sin(a);
      const m = 1.15 / (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a))) / 2;
      laje(`crenel-tower-${nome}-${k}`, x - m, x + m, 9.76, 10.39, z - m, z + m);   // sem os chanfros
    }
  }
  return out;
}

/* ---------------- planta: ONDE fica cada construção ----------------
   Única dona do sorteio das construções. A ordem das chamadas ao `rng`
   é contrato ENTRE cliente e servidor (os dois rodam este código); ela
   não precisa mais casar com nada do stream global. */
export function planejarEstruturas({ rng, heightAt, slopeAt, WATER_LEVEL, CITY }) {
  if (typeof rng !== 'function') throw new Error('planejarEstruturas: rng ausente');
  const rand = (a = 1, b) => (b === undefined ? rng() * a : a + rng() * (b - a));
  const sites = [];   // {x, z, r, type} — mesma ordem de Structures.sites

  const pista = pistaDoRelevo(heightAt), favela = favelaDoRelevo(heightAt);
  function clearOf(x, z, need = 16, cityNeed = 100, longeDaPista = 9) {
    if (Math.hypot(x, z) < 42) return false;
    if (Math.hypot(x - CITY.x, z - CITY.z) < cityNeed) return false;
    if (heightAt(x, z) < WATER_LEVEL + 1.5) return false; // nada construído dentro de lago
    for (const s of sites) if (Math.hypot(x - s.x, z - s.z) < s.r + need) return false;
    if (pista && pista.dentro(x, z, longeDaPista)) return false;   // nada nasce no asfalto nem numa parada
    if (favela && favela.dentro(x, z, longeDaPista)) return false;
    return true;
  }
  /* acha pontos planos e sem sobreposição: consome SEMPRE 2 × tries */
  function flatSpot(rMin, rMax, tries = 70, options = {}) {
    const { need = 16, cityNeed = 100, longeDaPista = 9, accept = null } = options;
    let best = null, bestS = 1e9;
    for (let i = 0; i < tries; i++) {
      const a = rand(TAU), r = rand(rMin, rMax);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!clearOf(x, z, need, cityNeed, longeDaPista)) continue;
      const s = slopeAt(x, z) + slopeAt(x + 6, z) + slopeAt(x, z + 6) + slopeAt(x - 6, z) + slopeAt(x, z - 6);
      if (s >= bestS) continue;
      const candidate = { x, z };
      if (accept && !accept(candidate)) continue;
      bestS = s;
      best = candidate;
    }
    return best;
  }

  // O disco de ruínas urbanas (88 m), a órbita (30 m) e o corpo do Golem
  // (1,5 m) exigem 119,5 m. Rampa acima de 30° também é recusada, com a
  // mesma medida que monta os colisores do castelo.
  const forte = flatSpot(290, 410, 70, {
    cityNeed: 120, longeDaPista: 40,   // a rampa e a órbita do Golem não cruzam a estrada
    accept: c => {
      const m = medirSitioCastelo({ center: c, heightAt });
      return m.rampMaxSlopeDegrees <= MAX_RAMPA_CASTELO_GRAUS && portaoBarraPorBaixo(m, heightAt) && vaoSobARampa(m, heightAt) <= 1.15;
    },
  }) || { ...FORTE_RESERVA };
  sites.push({ x: forte.x, z: forte.z, r: 28, type: 'forte' });

  const torres = [], cabanas = [], ruinas = [], bases = [];
  for (let i = 0; i < 6; i++) {
    const p = flatSpot(90, 470);
    if (!p) continue;
    sites.push({ x: p.x, z: p.z, r: 5, type: 'torre' });
    torres.push({ x: p.x, z: p.z, y: heightAt(p.x, p.z) });
  }
  for (let i = 0; i < 6; i++) {
    const p = flatSpot(70, 440);
    if (!p) continue;
    sites.push({ x: p.x, z: p.z, r: 6.5, type: 'cabana' });
    cabanas.push({ x: p.x, z: p.z, y: alturaDaCabana(p.x, p.z, i % 2 === 0, heightAt), flip: i % 2 === 0 });
  }
  for (let i = 0; i < 5; i++) {
    const p = flatSpot(80, 460);
    if (!p) continue;
    sites.push({ x: p.x, z: p.z, r: 5.5, type: 'ruína' });
    const alturas = [rand(1.1, 2.4), rand(0.9, 2.6), rand(0.6, 1.1), rand(0.8, 1.6)];
    ruinas.push({ x: p.x, z: p.z, y: heightAt(p.x, p.z), alturas });
  }

  const cx = CITY.x, cz = CITY.z, gy = heightAt(cx, cz);
  sites.push({ x: cx, z: cz, r: 88, type: 'cidade' });
  // inimigos de terno em andares alternados da Torre Nexus
  const campsNexus = [];
  for (let k = 1; k <= NEXUS.NF; k++) if (k % 2 === 0 && k < NEXUS.NF) {
    campsNexus.push({ x: cx + 3, z: cz + rand(-4, 4), suit: true, floorY: gy + k * NEXUS.FH });
    campsNexus.push({ x: cx + rand(0, 5), z: cz + rand(-5, 5), suit: true, floorY: gy + k * NEXUS.FH });
  }

  // fort.r (28) + need (30) = 58 m: cobre a órbita e o envelope máximo
  // ±21 × ±15 m das paredes da base.
  for (let i = 0; i < 2; i++) {
    const p = flatSpot(130, 380, 70, { need: 30, longeDaPista: 26 });
    if (!p) continue;
    sites.push({ x: p.x, z: p.z, r: 22, type: 'base' });
    const guardas = [];
    for (let g = 0; g < 4; g++) guardas.push({ x: p.x + rand(-12, 12), z: p.z + rand(-8, 8) });
    bases.push({ x: p.x, z: p.z, y: heightAt(p.x, p.z), guardas, caminhaoRy: rand(TAU) });
  }

  // as paradas da estrada entram por ÚLTIMO: quem lê a lista pela ordem não muda
  // (`bau`: onde o baú da partida fica, dentro da construção)
  if (pista) {
    const lugares = paradasDe(pista, heightAt).lugares;
    pista.paradas.forEach((p, i) => sites.push({ x: p.x, z: p.z, r: Math.min(p.hx, p.hz), type: 'parada', parada: p.tipo, bau: lugares[i].bau || null }));
  }

  return { forte, torres, cabanas, ruinas, cidade: { x: cx, z: cz, gy }, campsNexus, bases, sites };
}

/* ---------------- peças: O QUE cada construção é ----------------
   Uma peça é uma caixa alinhada {w,h,d,x,y,z} (centro + medidas) com cor
   e `solida`. js/structures.js desenha TODAS; as sólidas viram parede. */
const peca = (w, h, d, x, y, z, cor, solida = true) => ({ w, h, d, x, y, z, cor, solida });

/* a MESMA conta de sbox/cityBox em js/structures.js */
export function caixaDaPeca(p, extra) {
  const b = { x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y - p.h / 2, y1: p.y + p.h / 2,
    z0: p.z - p.d / 2, z1: p.z + p.d / 2 };
  return extra ? Object.assign(b, extra) : b;
}

/* ---------------- assentamento: nada flutua, nada que precisa aparecer afunda ----------------
   Cada construção nasce na altura do terreno no CENTRO dela. Em encosta a
   caixa ficava acima do chão numa ponta — medido em 12 sementes: muro de
   base até 8,20 m no ar (e, do outro lado, até 5,22 m ENTERRADO), sacos de
   areia 2,68 m, caixote 2,04 m, cabana 0,83 m, ruína 0,69 m. Bicho, jogador
   e bala passavam por baixo, e o desenho (a mesma peça) mostrava o vão.

   O que o gênero faz, e o que foi escolhido (Minecraft Wiki):
     • construção RÍGIDA enche a fundação até o chão — "Village buildings and
       farms never generate 'floating', instead filling in a foundation down
       to ground level when necessary" (Village/Structure (old)). Aqui:
       `fundar` desce a base da peça até o ponto mais BAIXO do relevo sob a
       pegada dela (menos ENTERRO), sem mexer no topo — porta, janela e
       telhado ficam onde estavam.
     • o que acompanha o chão segue o relevo — projeção "terrain_matching",
       "to match the terrain height (like a village road)" (Template pool).
       Aqui: o muro da base vira TRECHOS, cada um assentado no chão dele
       (`trechosDoMuro`), e sacos e caixotes assentam no chão de cada um
       (`assentar`) em vez do centro da base, a 10 m dali.
   Recusados: nivelar o terreno (o relevo é reconstruído pelos bots e pelo
   servidor a partir da semente — mexer nele quebra a paridade) e escolher
   sítio mais plano (mudaria o layout de novo; ver o cabeçalho).
   Nada daqui sorteia: o relevo é amostrado, e a amostragem é a mesma no
   cliente e no Node (paridade em test/paridade-semente/paredes-paridade.js). */
export const ASSENTO = Object.freeze({
  ENTERRO: 0.3,       // a fundação desce isto ABAIXO do ponto mais baixo da pegada
  PASSO: 0.25,        // amostragem do relevo (a do sítio do castelo)
  // muro: desnível máximo do chão ao longo de um trecho, até o trecho mais
  // curto que se aceita. As bases ficam em encosta de verdade (declive
  // 0,3–0,5 é comum): 0,6 m / 2 m davam 63 trechos por base; 1 m / 3 m dão
  // ~34 e o muro fica entre 2,1 e 3,75 m acima do chão (12 sementes)
  DEGRAU_MAX: 1,
  TRECHO_MIN: 3,
});

function relevoSob(heightAt, x0, x1, z0, z1) {
  const P = ASSENTO.PASSO;
  const nx = Math.max(1, Math.ceil((x1 - x0) / P)), nz = Math.max(1, Math.ceil((z1 - z0) / P));
  let min = Infinity, max = -Infinity;
  for (let i = 0; i <= nx; i++) {
    const x = x0 + (x1 - x0) * i / nx;
    for (let k = 0; k <= nz; k++) {
      const y = heightAt(x, z0 + (z1 - z0) * k / nz);
      if (y < min) min = y;
      if (y > max) max = y;
    }
  }
  return { min, max };
}
const relevoDaPeca = (heightAt, p) => relevoSob(heightAt, p.x - p.w / 2, p.x + p.w / 2, p.z - p.d / 2, p.z + p.d / 2);
const entre = (p, y0, y1) => ({ ...p, h: y1 - y0, y: (y0 + y1) / 2 });

/* peça rígida: a base desce até o chão mais baixo da pegada, o topo fica */
function fundar(p, heightAt) {
  if (!heightAt) return p;
  const topo = p.y + p.h / 2, base = p.y - p.h / 2;
  return entre(p, Math.min(base, relevoDaPeca(heightAt, p).min - ASSENTO.ENTERRO), topo);
}
/* peça pequena que tem de ficar INTEIRA de fora (caixote, saco de areia):
   assenta no chão mais alto da pegada dela e a fundação desce até o mais baixo */
function assentar(p, heightAt, visivel) {
  if (!heightAt) return p;
  const r = relevoDaPeca(heightAt, p);
  return entre(p, r.min - ASSENTO.ENTERRO, r.max + visivel);
}
/* muro que acompanha a encosta: o menor número de trechos iguais em que o
   chão ao longo da linha do muro varia até DEGRAU_MAX (ou o trecho chega a
   TRECHO_MIN); cada trecho tem `visivel` de altura acima do chão mais alto
   da pegada dele e a fundação desce até o mais baixo */
function trechosDoMuro(p, heightAt, visivel) {
  if (!heightAt) return [p];
  const emX = p.w >= p.d, L = emX ? p.w : p.d;
  const nMax = Math.max(1, Math.floor(L / ASSENTO.TRECHO_MIN));
  const trecho = (k, n) => {
    const a0 = (emX ? p.x : p.z) - L / 2 + L * k / n, a1 = (emX ? p.x : p.z) - L / 2 + L * (k + 1) / n;
    return emX ? { ...p, w: a1 - a0, x: (a0 + a1) / 2 } : { ...p, d: a1 - a0, z: (a0 + a1) / 2 };
  };
  const linha = t => (emX ? relevoSob(heightAt, t.x - t.w / 2, t.x + t.w / 2, t.z, t.z)
    : relevoSob(heightAt, t.x, t.x, t.z - t.d / 2, t.z + t.d / 2));
  let n = 1;
  for (; n < nMax; n++) {
    let ok = true;
    for (let k = 0; k < n && ok; k++) { const f = linha(trecho(k, n)); ok = f.max - f.min <= ASSENTO.DEGRAU_MAX; }
    if (ok) break;
  }
  const out = [];
  for (let k = 0; k < n; k++) {
    const t = trecho(k, n), f = relevoDaPeca(heightAt, t);
    out.push(entre(t, f.min - ASSENTO.ENTERRO, f.max + visivel));
  }
  return out;
}

export const TORRE_H = 6.2;
export function pecasTorre(cx, cz, y, heightAt) {
  const H = TORRE_H, out = [];
  for (const [ox, oz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]])
    out.push(fundar(peca(0.34, H + 2, 0.34, cx + ox, y + H / 2 - 1, cz + oz, 0x6b4a2e), heightAt));
  out.push(peca(3.4, 0.2, 0.2, cx, y + 2.3, cz - 1.4, 0x8a6238, false));
  out.push(peca(3.4, 0.2, 0.2, cx, y + 2.3, cz + 1.4, 0x8a6238, false));
  out.push(peca(0.2, 0.2, 3.4, cx - 1.4, y + 3.6, cz, 0x8a6238, false));
  out.push(peca(0.2, 0.2, 3.4, cx + 1.4, y + 3.6, cz, 0x8a6238, false));
  out.push(peca(3.7, 0.28, 3.7, cx, y + H, cz, 0x8a6238));
  // Guarda-corpos SÓLIDOS: 6,3 m de queda sem parapeito é armadilha, e o
  // murinho de 0,5 m também para bala — o tampo vira ninho de sniper de
  // verdade. A face LESTE é a boca da escada: o trecho tem 2,7 m.
  out.push(peca(3.7, 0.5, 0.14, cx, y + H + 0.5, cz - 1.78, 0x6b4a2e));
  out.push(peca(3.7, 0.5, 0.14, cx, y + H + 0.5, cz + 1.78, 0x6b4a2e));
  out.push(peca(0.14, 0.5, 3.7, cx - 1.78, y + H + 0.5, cz, 0x6b4a2e));
  out.push(peca(0.14, 0.5, 2.7, cx + 1.78, y + H + 0.5, cz - 0.5, 0x6b4a2e));
  return out;
}

export const CABANA_H = 2.7;
export function dimensoesCabana(flip) {
  return { W: flip ? 4.4 : 5.4, D: flip ? 5.4 : 4.4, H: CABANA_H };
}
/* O PISO DA CABANA. O assoalho e o tablado eram só desenho: o pé ficava até 28 cm dentro da madeira e,
   em metade das cabanas, o relevo furava o assoalho (31 cm na pior de seis sementes). A cabana sobe até
   o assoalho cobrir o chão da sala, se pisa no embasamento e no tablado, e onde o terreno cai na frente
   uma escada desce do tablado até ele. */
const PISO_CABANA = 0.22, TABLADO = Object.freeze({ meia: 1.45, y: 0.2, z0: 0.13, z1: 1.45 }), DEGRAU_CABANA = Object.freeze({ meia: 0.7, sobe: 0.24, fundo: 0.3 });
export function alturaDaCabana(x, z, flip, heightAt) {
  const { W, D } = dimensoesCabana(flip), a = W / 2 - 0.13, b = D / 2 - 0.13;
  let alto = -Infinity;
  for (let i = 0; i <= 10; i++) for (let k = 0; k <= 10; k++) alto = Math.max(alto, heightAt(x + a * (i / 5 - 1), z + b * (k / 5 - 1)));
  return Math.max(heightAt(x, z), alto - PISO_CABANA + 0.04);
}
export function degrausDaCabana({ x, y, z, flip }, heightAt) {
  const { meia, sobe, fundo } = DEGRAU_CABANA, out = [], chao = zz => Math.min(...[-meia, 0, meia].map(dx => heightAt(x + dx, zz)));
  let topo = y + TABLADO.y, zz = z + dimensoesCabana(flip).D / 2 + TABLADO.z1;
  while (heightAt && out.length < 8 && topo - chao(zz + fundo / 2) > 0.3) { topo -= sobe; out.push({ x0: x - meia, x1: x + meia, z0: zz, z1: zz + fundo, topo }); zz += fundo; }
  return out;
}
/* o que se pisa: a lista entra em `platforms` (cliente e bots) e nas plataformas do servidor */
export function pisosDaCabana(c, heightAt) {
  const { W, D } = dimensoesCabana(c.flip), T = TABLADO, aba = 0.35, degraus = degrausDaCabana(c, heightAt), { sobe } = DEGRAU_CABANA;
  const r = (meia, z0, z1, y) => ({ x0: c.x - meia, x1: c.x + meia, z0: c.z + z0, z1: c.z + z1, y: c.y + y });
  const out = [r(W / 2 + aba, -D / 2 - aba, D / 2 + aba, PISO_CABANA), r(T.meia, D / 2 + T.z0, D / 2 + T.z1, T.y)];
  // a escada é rampa lógica (como a da Torre Nexus): passa pelo meio de cada degrau
  if (degraus.length) out.push({ x0: degraus[0].x0, x1: degraus[0].x1, z0: degraus[0].z0, z1: degraus.at(-1).z1, ramp: true, axis: 'z', y0: degraus[0].topo + sobe / 2, y1: degraus.at(-1).topo - sobe / 2 });
  return out;
}
export function pecasCabana(cx, cz, y, flip, heightAt) {
  const { W, D, H } = dimensoesCabana(flip);
  const out = [];
  const chao = p => out.push(fundar(p, heightAt));
  chao({ ...peca(W + 0.7, 0.34, D + 0.7, cx, y + 0.05, cz, 0x6e6a63), laje: true });   // base (vira embasamento): segura a bala; o corpo pisa nela (`pisosDaCabana`)
  chao(peca(W, H, 0.26, cx, y + H / 2 + 0.15, cz - D / 2, 0x8a6238));                // fundo
  chao(peca(0.26, H, D, cx - W / 2, y + H / 2 + 0.15, cz, 0x8a6238));                // lateral esq
  /* lateral dir e pano esquerdo da frente com JANELA: vão de verdade, por onde a
     bala passa (o desenho é vão). Em cada um: dois panos inteiros, peitoril e verga */
  const J = JANELA_DA_CABANA, comJanela = (eixo, x, z, comp, meia) => {
    const lado = (comp / 2 - meia), m = (comp / 2 + meia) / 2, base = y + 0.15, alto = y + 0.15 + H;
    const em = (u, l, h, yc, ehChao) => { const q = eixo === 'z' ? peca(0.26, h, l, x, yc, z + u, 0x8a6238) : peca(l, h, 0.26, x + u, yc, z, 0x8a6238); if (ehChao) chao(q); else out.push(q); };
    em(-m, lado, H, y + H / 2 + 0.15, true); em(m, lado, H, y + H / 2 + 0.15, true);
    em(0, 2 * meia, y + J.Y0 - base, (base + y + J.Y0) / 2, true); em(0, 2 * meia, alto - y - J.Y1, (alto + y + J.Y1) / 2, false);
  };
  comJanela('z', cx + W / 2, cz, D, J.LADO);                                            // lateral dir
  const doorW = 1.2, segW = (W - doorW) / 2;                                          // frente com porta
  comJanela('x', cx - (doorW + segW) / 2, cz + D / 2, segW, J.FRENTE);
  chao(peca(segW, H, 0.26, cx + (doorW + segW) / 2, y + H / 2 + 0.15, cz + D / 2, 0x8a6238));
  const paredes = out.slice(1);
  out.push(peca(doorW + 0.3, 0.45, 0.3, cx, y + H + 0.05, cz + D / 2, 0x6b4a2e, false));
  out.push(peca(W + 0.8, 0.18, D + 0.8, cx, y + H + 0.35, cz, 0x6b4a2e));             // forro
  out.push(peca(0.5, 1.5, 0.5, cx + W * 0.28, y + H + 1.1, cz - D * 0.18, 0x6e6a63, false)); // chaminé
  // toras, molduras, venezianas, varanda e o recheio (js/mobilia-estrada.js), por último
  const r = heightAt && relevoDaPeca(heightAt, { x: cx - W / 2 - 0.5, z: cz - D * 0.2, w: 0.55, d: 1.26 });
  cabana(kitDaMobilia((lx, lz) => ({ x: cx + lx, z: cz + lz }), true, y, out), W, D, H, y, paredes, r ? { y: r.max - y, desce: r.max - r.min + ASSENTO.ENTERRO } : undefined);
  // o que nasce rente ao pé (esquina, tablado) desce até o ponto mais baixo da pegada dele, como as paredes
  out.forEach((p, i) => { if (p.casca && p.solida && p.y - p.h / 2 <= y + 1e-6) out[i] = fundar(p, heightAt); });
  /* na encosta o tablado e a escada ficam altos, e quem vinha pelo lado entrava na madeira. O bloqueio é só
     de corpo e para 0,53 m abaixo do topo: dali para cima o pé sobe sozinho (janela de 0,65 do `groundAt`) */
  const barra = ({ x0, x1, z0, z1, topo }) => {
    const base = heightAt ? relevoSob(heightAt, x0, x1, z0, z1).min : Infinity;
    if (topo - base > 0.65) out.push({ ...entre(peca(x1 - x0, 1, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, 0), base - ASSENTO.ENTERRO, topo - 0.53), soCorpo: true, oculta: true });
  };
  barra({ x0: cx - TABLADO.meia, x1: cx + TABLADO.meia, z0: cz + D / 2 + TABLADO.z0, z1: cz + D / 2 + TABLADO.z1, topo: y + TABLADO.y });
  for (const d of degrausDaCabana({ x: cx, y, z: cz, flip }, heightAt)) {
    chao({ ...peca(d.x1 - d.x0, DEGRAU_CABANA.sobe, d.z1 - d.z0, cx, d.topo - DEGRAU_CABANA.sobe / 2, (d.z0 + d.z1) / 2, 0x7a5530), laje: true });
    barra(d);
  }
  return out;
}

export function pecasRuina(cx, cz, y, alturas, heightAt) {
  const [a0, a1, a2, a3] = alturas;
  const out = [
    peca(4.6, a0, 0.42, cx, y + 0.7, cz - 2, 0x9a958c),
    peca(0.42, a1, 4.2, cx - 2.2, y + 0.7, cz, 0x9a958c),
    peca(2, a2, 0.42, cx + 1, y + 0.4, cz + 1.8, 0x6e6a63),
    peca(0.7, 3, 0.7, cx + 2.1, y + 1.5, cz + 1.9, 0x9a958c),
    peca(0.7, a3, 0.7, cx - 2.1, y + 0.6, cz + 1.9, 0x6e6a63),
  ].map(p => fundar(p, heightAt));
  // o acabamento (js/mobilia-estrada.js), por último; a pedra de entulho, enterrada no meio, desce
  // até o ponto mais baixo da pegada dela como os muros
  const corpo = out.length;
  ruina(kitDaMobilia((lx, lz) => ({ x: cx + lx, z: cz + lz }), true, y, out), alturas, heightAt ? (x, z) => heightAt(cx + x, cz + z) - y : () => 0);
  return out.map((p, i) => (heightAt && i >= corpo && p.casca && p.y - p.h / 2 < heightAt(p.x, p.z) ? fundar(p, heightAt) : p));
}

/* `heightAt` ausente = chão plano na altura `y` (os testes de PvE montam a
   base assim, na origem); presente = cada peça assenta no chão dela */
export function pecasBase(cx, cz, y, heightAt) {
  const W2 = 21, D2 = 15, H2 = 2.4, out = [];
  const muro = (w, d, x, z) => out.push(...trechosDoMuro({ ...peca(w, H2, d, x, y + H2 / 2 - 0.3, z, 0x8c7d59), muro: true }, heightAt, H2 - 0.3));
  muro(W2 * 2, 0.7, cx, cz - D2);
  muro(0.7, D2 * 2, cx - W2, cz);
  muro(0.7, D2 * 2, cx + W2, cz);
  const g2 = 6;
  muro(W2 - g2 / 2, 0.7, cx - (g2 / 2 + (W2 - g2 / 2) / 2), cz + D2);
  muro(W2 - g2 / 2, 0.7, cx + (g2 / 2 + (W2 - g2 / 2) / 2), cz + D2);
  // Defesas laterais: o corredor do portão precisa continuar livre para
  // o caminhão. Sem sorteio: preserva o consumo do seed e as cinco peças.
  for (const ox of [-10, -7.6, -5.2, 5.2, 7.6]) out.push(assentar(peca(2.2, 0.8, 0.6, cx + ox, y + 0.4, cz + D2 - 3, 0x8a7a58), heightAt, 0.8));
  out.push(assentar(peca(1.4, 1.4, 1.4, cx + 6, y + 0.7, cz - 8, 0x6b5a38), heightAt, 1.4));
  out.push(assentar(peca(1.2, 1.2, 1.2, cx + 7.6, y + 0.6, cz - 7.2, 0x6b5a38), heightAt, 1.2));
  return out;
}

/* ---------------- cidade: lotes, térreo oco e Torre Nexus ----------------
   Sem sorteio nenhum: tudo sai de CityLayout/CityInterior e da altura do
   centro (gy). O que é SÓLIDO sai daqui; fachada, trim, tinta e luzes são
   de js/structures.js. */
export function lote(lot, idx, cx, cz, gy) {
  const { w, h } = lot;
  const bx = cx + lot.ox, bz = cz + lot.oz, d = CityLayout.lotDepth(lot);
  const oco = CityInterior.isHollowLot(idx);
  const gfH = CityInterior.groundFloorHeight(lot, oco);
  // oco: o volume maciço começa ACIMA do térreo (o térreo vira sala)
  const volume = oco
    ? { w, h: h - gfH, d, x: bx, y: gy + gfH + (h - gfH) / 2, z: bz }
    : { w, h, d, x: bx, y: gy + h / 2, z: bz };
  const out = { lot, idx, bx, bz, d, oco, gfH, volume, interior: null };
  if (oco) {
    const plan = CityInterior.interiorPlan(lot, d, gfH);
    out.interior = {
      plan,
      paredes: plan.walls.map(s => ({ w: s.w, h: s.h, d: s.d, x: bx + s.x, y: gy + s.y, z: bz + s.z })),
      cobertura: plan.cover.map(c => ({ w: c.w, h: c.h, d: c.d, x: bx + c.x, y: gy + c.h / 2, z: bz + c.z })),
    };
  }
  return out;
}

export const NEXUS = Object.freeze({ W: 18, FH: 3.4, NF: 10 });

/* ================================================================
   ACABAMENTO DA CIDADE — o desenho que segura bala.
   Parapeito de telhado, pódio e cornija do térreo, batente/porta/marquise,
   pilastras, casa de máquinas, caixa d'água, ar-condicionado e antena no
   telhado, bancos, floreira, hidrante e lixeira da praça, postes, e
   pilares/batentes/verga/marquise/faixas da Torre Nexus eram SÓ desenho
   (cityTrimMesh em js/structures.js): a bala e a visada do bot
   atravessavam — o parapeito de todo telhado pisável não protegia ninguém,
   e o validador mediu bot vendo o jogador atrás de floreira e lixeira
   (laudo de 2224bf5, §2c). "Desenho sólido barra bala."

   Agora é DADO aqui, e js/structures.js desenha A PARTIR dele (uma fonte:
   o que se vê é o que segura). As caixas de bala são lajes `city`
   `noCollide`: barram bala e visada, não empurram corpo nem carro — andar
   pela cidade não muda — e somem com a cidade no evento. Cilindro vira
   5 caixas dentro do círculo (caixasDeBala).

   O sorteio do detalhe é o de sempre: LCG de semente CONSTANTE 0xB111D5,
   na mesma ordem (tinta do prédio, depois o telhado, lote a lote) — o
   desenho sai idêntico, e o Node reproduz sem navegador.
   ================================================================ */
export const ACABAMENTO = Object.freeze({ SEMENTE: 0xB111D5, PORTA_H: 2.05 });
function sorteioDoDetalhe() {
  let s = ACABAMENTO.SEMENTE;
  const bp = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  return (a = 1, b) => (b === undefined ? bp() * a : a + bp() * (b - a));
}
export function faceDaFachada(face, w, d) {
  if (face === 'S') return { ox: 0, oz: d / 2, nx: 0, nz: 1, axis: 'x' };
  if (face === 'N') return { ox: 0, oz: -d / 2, nx: 0, nz: -1, axis: 'x' };
  if (face === 'E') return { ox: w / 2, oz: 0, nx: 1, nz: 0, axis: 'z' };
  return { ox: -w / 2, oz: 0, nx: -1, nz: 0, axis: 'z' };
}
const acab = (w, h, d, x, y, z, cor) => ({ forma: 'caixa', w, h, d, x, y, z, cor });
const tambor = (r, h, x, y, z, cor, seg = 10) => ({ forma: 'cilindro', r, h, x, y, z, cor, seg });
/* peça que também segura o CORPO (não é laje): o que dá para entrar andando
   — casa de máquinas, caixa d'água, mobiliário, postes. Laje de bala sem
   corpo deixava o jogador entrar e ficar imune atirando para fora (a reta que
   nasce dentro não é barrada; laudo d381d29, NC-1). Parapeito, pódio,
   cornija, porta e marquise seguem só de bala: rentes à fachada ou acima da
   cabeça, não dá para pôr o olho dentro deles. */
const macica = p => Object.assign(p, { corpo: true });

/* as caixas de bala de uma peça de acabamento. Cilindro vira a união de 5
   caixas: cruz (0,97 × 0,25), dois retângulos (0,87 × 0,5) e o quadrado, com a
   quina de cada uma no rumo dela EM CIMA do desenho — que não é o círculo: é o
   prisma de `seg` lados do three (js/structures.js, trimCyl), com a face a
   r·cos(π/seg) do centro. Caixa maior que o desenho é bala parando no ar: o
   quadrado de lado 1,8·r no poste barrava a reta 2 cm FORA da haste (a retícula
   ficava branca com o inimigo à vista, test/reticula-tela.test.js), e no raio do
   vértice a quina passava 1,78 cm do tronco de 6 lados e 3,7 cm da caixa d'água
   do telhado. No círculo inscrito nada sobrava, mas faltava a quina do prisma, e
   a bala passava por ela. Assim falta no máximo 16 % do raio do prisma. */
export const CILINDRO = [[0.97, 0.25], [0.25, 0.97], [0.87, 0.5], [0.5, 0.87], [Math.SQRT1_2, Math.SQRT1_2]];
const RUMOS_DO_CILINDRO = CILINDRO.map(([fx, fz]) => Math.atan2(fz, fx));
/* o raio do prisma de `seg` lados no rumo `a` (contado do +x): o three põe o 1º vértice no +z */
function raioDoPrisma(r, seg, a) {
  const s = 2 * Math.PI / seg, d = (((a - Math.PI / 2) % s) + s) % s;
  return r * Math.cos(Math.PI / seg) / Math.cos(d - Math.PI / seg);
}
export function caixasDeBala(p) {
  if (p.forma === 'caixa') return [caixaDaPeca(p)];
  const y0 = p.y - p.h / 2, y1 = p.y + p.h / 2;
  return RUMOS_DO_CILINDRO.map(a => {
    const q = Math.min(...[a, Math.PI - a, -a, Math.PI + a].map(b => raioDoPrisma(p.r, p.seg, b))), fx = q * Math.cos(a), fz = q * Math.sin(a);
    return { x0: p.x - fx, x1: p.x + fx, y0, y1, z0: p.z - fz, z1: p.z + fz };
  });
}

/* O CHÃO DA CIDADE é o DESENHADO: asfalto (topo a 0,14 m da cota), canteiro (0,13), calçada
   (0,11) e o disco da praça (0,08, ou 4 cm acima do relevo onde ele sobe mais). Andava-se no
   relevo, por baixo do desenho: até 0,36 m no lado oeste da praça (semente 424242), 14 cm em
   toda a avenida — e o banco, pousado no desenho, ficava 0,275 m acima do pé. Isto é o piso
   (`superficie`) que o groundAt do cliente lê, a malha que o structures.js desenha e o chão em
   que o mobiliário da praça pousa: uma conta só. Torre e salas têm piso próprio. */
export const PRACA_R = CityLayout.PLAZA.r;
export const ALTURA_DO_PISO = Object.freeze({ road: 0.14, green: 0.13, sidewalk: 0.11, plaza: 0.08 });
export function chaoDaCidade(heightAt, cx, cz, gy) {
  const T = CityLayout.CITY_CONST.TOWER_HALF + 0.5, salas = CityInterior.HOLLOW_LOTS.map(i => CityLayout.footprintRect(CityLayout.LOTS[i]));
  return (x, z) => {
    const lx = x - cx, lz = z - cz, piso = CityLayout.pavimento(lx, lz);
    if (!piso || (Math.abs(lx) <= T && Math.abs(lz) <= T)) return -Infinity;
    for (const s of salas) if (lx >= s.x0 && lx <= s.x1 && lz >= s.z0 && lz <= s.z1) return -Infinity;
    const y = gy + ALTURA_DO_PISO[piso];
    return piso === 'plaza' ? Math.max(y, heightAt(x, z) + 0.04) : y;
  };
}
function assentarNaPraca(p, chao) {
  const a = p.w ? p.w / 2 : p.r, b = p.d ? p.d / 2 : p.r;
  let baixo = Infinity, alto = -Infinity;
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
    const h = chao(p.x - a + a * i / 2, p.z - b + b * j / 2);
    baixo = Math.min(baixo, h); alto = Math.max(alto, h);
  }
  const base = baixo - 0.03, topo = alto + p.h;
  return Object.assign(p, { y: (base + topo) / 2, h: topo - base });
}

/* a pedra que acompanha cada pele: pilastra, cornija, parapeito */
const PEDRA = { concreto: [0xb0aba2, 0xa39e95, 0x8d8980], tijolo: [0xb9ab90, 0xc2b59b, 0x8d5445], reboco: [0xcfc6b2, 0xe0d8c6, 0xb3aa96], vidro: [0x59636d, 0x6d7780, 0x3f474f] };
/* a FRENTE do térreo sem sala: pódio com a vitrine (ou a porta de enrolar)
   pintada na telha, pilares de canto, testeira e toldo por cima. Tudo rente à
   parede ou acima da cabeça: bala para, corpo não esbarra. */
const BEIRA = 0.25;                          // o pódio passa isto da fachada
function frenteDoTerreo(L, gy) {
  const { lot, bx, bz, d, gfH } = L, { w, face, terreo, acento } = lot;
  const fo = faceDaFachada(face, w, d), larg = fo.axis === 'x' ? w : d, out = [];
  // u ao longo da fachada, `fora` a partir da face do pódio
  const na = (comp, alt, prof, u, y, fora, cor) => {
    const q = BEIRA + fora + prof / 2;
    out.push(fo.axis === 'x' ? acab(comp, alt, prof, bx + u, gy + y, bz + fo.oz + fo.nz * q, cor) : acab(prof, alt, comp, bx + fo.ox + fo.nx * q, gy + y, bz + u, cor));
  };
  const podio = acab(w + 2 * BEIRA, gfH, d + 2 * BEIRA, bx, gy + gfH / 2, bz, 0xffffff);
  out.push(Object.assign(podio, terreo === 'saguao' ? { pele: 'vidro' } : { pele: 'loja', frente: terreo === 'loja' ? face : null }));
  // 6 cm, não 10: a quina tem de caber no raio do corpo (0,42 m da parede), senão o olho entra no pilar
  for (const s of [-1, 1]) na(0.42, gfH - 0.14, 0.06, s * (larg / 2 + BEIRA - 0.21), (gfH - 0.14) / 2, 0, PEDRA[lot.pele][1]);
  if (terreo === 'saguao') {
    na(3.5, 2.6, 0.06, 0, 1.3, 0, 0x8a909a); na(2.8, 2.3, 0.05, 0, 1.15, 0.05, 0x14161a);
    na(5.2, 0.2, 1.5, 0, 2.85, 0, acento);
    na(5.2, 0.5, 0.12, 0, 3.2, 1.38, acento);
    out[out.length - 1].letreiro = { nome: lot.nome, face };
    return out;
  }
  na(larg - 0.5, 0.52, 0.14, 0, gfH - 0.42, 0, acento);
  out[out.length - 1].letreiro = { nome: lot.nome, face };
  if (terreo === 'loja') for (const u of larg > 11 ? [-larg / 4 - 0.55, larg / 4 + 0.55] : [0])
    for (let k = 0; k < 3; k++) na(larg > 11 ? larg / 2 - 1.7 : larg - 1, 0.1, 0.36, u, gfH - 0.74 - k * 0.09, k * 0.36, k === 1 ? 0xe6dfcf : acento);
  return out;
}

/* A RUA COM GENTE POR PERTO: ponto de ônibus, banca, árvores em canteiro,
   lixeiras e carros cobertos por lona nos terrenos entre os prédios. Nada na
   faixa de rolamento nem diante de porta (test/city-layout). Copa é folha: não
   barra bala, como a das árvores do mapa. Carro sob a lona não se dirige, e não
   parece que se dirige. */
export const RUA_VIVA = Object.freeze({
  arvores: [[-30.2, 35.6], [-6.2, 35.4], [16.2, 35.6], [-27.5, 16], [-34, 15.4], [35, -14], [-24.5, -30], [-6, -35], [52, 16], [35.4, -1.6]],
  carros: [[-28.6, 5.6, 0x8d949b], [-28.6, 9.6, 0x6e7f8c], [41, -9.4, 0x9a9384], [41, -5.4, 0x7f8a80], [47.6, -9.4, 0x8d949b]],
  lixeiras: [[-24, 36.2], [-7.4, 37.6], [-34.2, 8], [36.2, -16.6], [34.4, 14.6], [-2.4, -36.8]],
  banca: [-4, 37.2], ponto: [-26, 34.9],
});
function ruaViva({ cx, cz, gy }) {
  const out = [], P = p => out.push(macica(p));
  for (const [x, z] of RUA_VIVA.arvores) {
    const wx = cx + x, wz = cz + z;
    P(acab(1.5, 0.9, 1.5, wx, gy + 0.05, wz, 0x8a8478)); P(acab(1.26, 0.04, 1.26, wx, gy + 0.51, wz, 0x4a3a28));
    P(tambor(0.13, 2.6, wx, gy + 1.8, wz, 0x5a4632, 6));
    const k = 1 + 0.16 * Math.sin(x * 3.1 + z);        // cada copa tem o seu tamanho
    for (const [dx, dy, dz, r, cor] of [[0, 3.7, 0, 1.25, 0x4f7a35], [0.75, 3.2, 0.3, 0.8, 0x436b2e], [-0.6, 3.3, -0.45, 0.85, 0x5a8a3c]])
      out.push({ forma: 'copa', folha: true, r: r * k, x: wx + dx, y: gy + dy, z: wz + dz, cor });
  }
  for (const [x, z, cor] of RUA_VIVA.carros) {
    const wx = cx + x, wz = cz + z;
    P(acab(4.3, 1.1, 1.86, wx, gy + 0.5, wz, cor)); P(acab(2.3, 0.5, 1.6, wx - 0.2, gy + 1.3, wz, cor));
  }
  for (const [x, z] of RUA_VIVA.lixeiras) { P(acab(0.56, 1.1, 0.56, cx + x, gy + 0.45, cz + z, 0x2f5a44)); P(acab(0.62, 0.08, 0.62, cx + x, gy + 1.04, cz + z, 0x23262b)); }
  {
    const wx = cx + RUA_VIVA.banca[0], wz = cz + RUA_VIVA.banca[1];
    P(acab(2.8, 2.6, 1.9, wx, gy + 1.05, wz, 0x2f5d6e)); P(acab(3.3, 0.14, 2.5, wx, gy + 2.42, wz, 0x23414d));
    P(acab(2.4, 0.9, 0.12, wx, gy + 1.55, wz - 0.98, 0xd8cfb8)); P(acab(2.6, 0.75, 0.4, wx, gy + 0.6, wz - 1.1, 0xb8a888));     // revistas e balcão
  }
  {
    const wx = cx + RUA_VIVA.ponto[0], wz = cz + RUA_VIVA.ponto[1];
    for (const s of [-1, 1]) P(acab(0.12, 2.6, 1.3, wx + s * 2.1, gy + 1.1, wz, 0x4a4e55));
    P(acab(4.1, 2.0, 0.08, wx, gy + 1.3, wz + 0.62, 0x7f97a5)); P(acab(4.7, 0.12, 1.9, wx, gy + 2.46, wz - 0.1, 0x35393f));
    P(acab(2.6, 0.1, 0.42, wx, gy + 0.5, wz + 0.3, 0x8a6a45)); P(acab(2.2, 0.5, 0.2, wx, gy + 0.2, wz + 0.32, 0x4a4e55));        // banco
  }
  return out;
}

export function acabamentoDaCidade({ lotes, cx, cz, gy, towerTopY, heightAt = null }) {
  const brand = sorteioDoDetalhe();
  const predios = lotes.map(L => {
    const { lot, bx, bz, d, oco, gfH } = L;
    const { w, h, arch, face } = lot;
    // a tinta sorteia ANTES do telhado (a ordem de sempre do structures.js)
    const tinta = [brand(-0.02, 0.02), brand(0, 0.05), brand(-0.05, 0.12)];
    const pecas = [];
    const [cPilastra, cCornija, cParapeito] = PEDRA[lot.pele];
    if (!oco) pecas.push(...frenteDoTerreo(L, gy));
    pecas.push(acab(w + 0.7, 0.28, d + 0.7, bx, gy + gfH, bz, cCornija));                                        // cornija do térreo
    const fo = faceDaFachada(face, w, d);
    const doorW = Math.min(2.8, w * 0.42), doorH = ACABAMENTO.PORTA_H;
    const fx = bx + fo.ox, fz = bz + fo.oz;
    // o térreo que se atravessa: a testeira da casa por cima de cada porta
    if (oco) for (const f of [face, CityInterior.oppositeFace(face)]) {
      const o = faceDaFachada(f, w, d);
      const testeira = o.axis === 'x' ? acab(w - 0.8, 0.6, 0.14, bx, gy + 3.75, bz + o.oz + o.nz * 0.07, lot.acento) : acab(0.14, 0.6, d - 0.8, bx + o.ox + o.nx * 0.07, gy + 3.75, bz, lot.acento);
      pecas.push(lot.nome ? Object.assign(testeira, { letreiro: { nome: lot.nome, face: f } }) : testeira);
    }
    // marquise do térreo que se atravessa
    if (oco && (arch === 'commerc' || arch === 'corner')) pecas.push(fo.axis === 'x'
      ? acab(doorW + 1.6, 0.16, 1.2, fx, gy + doorH + 0.35, fz + fo.nz * 0.55, 0x2c3038)
      : acab(1.2, 0.16, doorW + 1.6, fx + fo.nx * 0.55, gy + doorH + 0.35, fz, 0x2c3038));
    // pilastras de canto
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      pecas.push(acab(0.5, h - gfH, 0.5, bx + sx * (w / 2 - 0.05), gy + gfH + (h - gfH) / 2, bz + sz * (d / 2 - 0.05), cPilastra));
    // parapeito: 4 murinhos na borda do telhado (o telhado segue pisável)
    const py = gy + h;
    pecas.push(acab(w + 0.4, 0.7, 0.3, bx, py + 0.35, bz - d / 2, cParapeito));
    pecas.push(acab(w + 0.4, 0.7, 0.3, bx, py + 0.35, bz + d / 2, cParapeito));
    pecas.push(acab(0.3, 0.7, d + 0.4, bx - w / 2, py + 0.35, bz, cParapeito));
    pecas.push(acab(0.3, 0.7, d + 0.4, bx + w / 2, py + 0.35, bz, cParapeito));
    // telhado: casa de máquinas, caixa d'água, ar-condicionado, antena
    // (argumentos na ordem de avaliação do structures.js: o sorteio é posicional)
    {
      const mh = brand(1.5, 2.4), mw = w * brand(0.32, 0.44), md = d * brand(0.32, 0.44);
      const mx = bx + brand(-w * 0.12, w * 0.12), mz = bz + brand(-d * 0.12, d * 0.12);
      pecas.push(macica(acab(mw, mh, md, mx, py + mh / 2, mz, 0x2e323a)));
      if (brand() < 0.65) {
        const tr = brand(0.7, 1.05), th = brand(1.4, 2.1);
        const tx = bx + brand(-w * 0.22, w * 0.22), tz = bz + brand(-d * 0.22, d * 0.22);
        pecas.push(macica(tambor(tr, th, tx, py + th / 2, tz, 0x8f9aa2, 12)));
      }
      for (let i = 0; i < 2; i++) {
        const aw = brand(0.6, 1.1), ah = brand(0.4, 0.8), ad = brand(0.6, 1.1);
        const ax = bx + brand(-w * 0.3, w * 0.3), az = bz + brand(-d * 0.3, d * 0.3);
        pecas.push(macica(acab(aw, ah, ad, ax, py + 0.4, az, 0x474c55)));
      }
      if (arch === 'office' || arch === 'corner') {
        const ah = brand(2.6, 4.2), ax = bx + brand(-w * 0.2, w * 0.2), az = bz + brand(-d * 0.2, d * 0.2);
        pecas.push(macica(acab(0.13, ah, 0.13, ax, py + ah / 2, az, 0x20242a)));
      }
    }
    return { tinta, pecas };
  });

  /* postes nas calçadas da avenida e da transversal (coordenadas locais da
     cidade), e um em cada esquina do cruzamento, com o semáforo. O que cairia
     dentro de um prédio não nasce (havia um na sala do lote 3), nem o que o passo
     de 13 m punha no meio de outra rua (6 dos 28), colado na parede ou na esquina. */
  const eo = CityLayout.CITY_CONST.SIDEWALK_W + 0.5, plantas = CityLayout.LOTS.map(l => CityLayout.footprintRect(l)), postes = [];
  const poste = (x, z, hx, hz, esquina = false, entrada = false) => {
    if (plantas.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) return;
    if ([-0.4, 0.4].some(q => ['road', 'footprint'].includes(CityLayout.cityCategory(cx + x + q, cz + z)))) return;
    if (postes.every(p => Math.hypot(p.x - x, p.z - z) > 6)) postes.push({ x, z, hx, hz, esquina, entrada });
  };
  const nasCalcadas = r => {
    if (r.x1 - r.x0 > r.z1 - r.z0) {
      for (let x = r.x0 + 4; x < r.x1 - 2; x += 13) { poste(x, r.z0 - eo, 0, 1); poste(x, r.z1 + eo, 0, -1); }
    } else {
      for (let z = r.z0 + 4; z < r.z1 - 2; z += 13) { poste(r.x0 - eo, z, 1, 0); poste(r.x1 + eo, z, -1, 0); }
    }
  };
  const [avenida, transversal] = CityLayout.ROADS;
  for (const s of [-1, 1]) for (const t of [-1, 1])
    poste(s < 0 ? transversal.x0 - eo : transversal.x1 + eo, t < 0 ? avenida.z0 - eo : avenida.z1 + eo, 0, -t, true);
  nasCalcadas(avenida); nasCalcadas(transversal);
  // as duas entradas (js/citylayout.js): o chão ali já é relevo, e o pé desce mais
  for (const p of CityLayout.POSTES_DAS_ENTRADAS) poste(p.x, p.z, p.hx, 0, false, true);
  const pecasDosPostes = [], luzes = [];
  /* luz desenhada (malha das luminárias): só aparência, sempre colada numa peça que barra bala */
  const luz = (w, h, d, x, y, z, cor) => luzes.push({ w, h, d, x, y, z, cor });
  for (const L of postes) {
    const wx = cx + L.x, wz = cz + L.z, P = p => pecasDosPostes.push(p);
    const fundo = L.entrada ? 0.5 : 0;
    P(macica(acab(0.34, 0.5 + fundo, 0.34, wx, gy + 0.25 - fundo / 2, wz, 0x4a4e55)));
    P(macica(tambor(0.1, 2.8, wx, gy + 1.9, wz, 0x3a3e44, 8)));
    P(tambor(0.075, 2.5, wx, gy + 4.55, wz, 0x3a3e44, 8));
    P(acab(0.08 + 1.4 * Math.abs(L.hx), 0.08, 0.08 + 1.4 * Math.abs(L.hz), wx + 0.7 * L.hx, gy + 5.74, wz + 0.7 * L.hz, 0x3a3e44));     // braço
    L.foco = { x: wx + 1.4 * L.hx, z: wz + 1.4 * L.hz };
    P(acab(0.28 + 0.5 * Math.abs(L.hx), 0.13, 0.28 + 0.5 * Math.abs(L.hz), L.foco.x, gy + 5.68, L.foco.z, 0x565b63));             // luminária
    luz(0.2 + 0.46 * Math.abs(L.hx), 0.05, 0.2 + 0.46 * Math.abs(L.hz), L.foco.x, gy + 5.6, L.foco.z, 0xffd08a);
    if (!L.esquina) continue;
    /* o semáforo: uma caixa para cada rua. Verde na avenida, vermelho na transversal */
    const sx = Math.sign(L.x - (transversal.x0 + transversal.x1) / 2), sz = Math.sign(L.z - (avenida.z0 + avenida.z1) / 2);
    P(acab(0.24, 0.92, 0.32, wx + sx * 0.23, gy + 3.1, wz, 0x23262b));
    P(acab(0.32, 0.92, 0.24, wx, gy + 3.1, wz + sz * 0.23, 0x23262b));
    [[0.29, 0xff3526, 0x3a0d0a], [0, 0x3a2a08, 0x3a2a08], [-0.29, 0x0a2a14, 0x2cff7a]].forEach(([dy, transv, aven]) => {
      luz(0.03, 0.19, 0.19, wx + sx * 0.355, gy + 3.1 + dy, wz, aven);
      luz(0.19, 0.19, 0.03, wx, gy + 3.1 + dy, wz + sz * 0.355, transv);
    });
  }

  const rua = ruaViva({ cx, cz, gy });

  // mobiliário da praça
  const praca = [
    acab(2.4, 0.45, 0.6, cx - 6, gy + 0.32, cz + 12, 0x6b5a3a),   // banco
    acab(2.4, 0.45, 0.6, cx + 6, gy + 0.32, cz + 12, 0x6b5a3a),   // banco
    acab(1.0, 0.5, 1.0, cx - 11, gy + 0.3, cz + 7, 0x2f6b3a),     // floreira
    tambor(0.26, 1.0, cx + 10, gy + 0.5, cz - 8, 0xb23a2a),       // hidrante
    acab(0.6, 0.9, 0.6, cx + 14, gy + 0.45, cz + 6, 0x33383f),    // lixeira
  ].map(p => {
    if (!heightAt) return macica(p);
    const piso = chaoDaCidade(heightAt, cx, cz, gy);
    return macica(assentarNaPraca(p, (x, z) => Math.max(heightAt(x, z), piso(x, z))));   // onde o relevo passa do desenho, ele aparece por cima
  });

  // Torre Nexus: o acabamento de fora (a casca e o interior já são paredes)
  const { W, FH: fh, NF } = NEXUS, torre = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    torre.push(macica(acab(0.8, NF * fh + 1, 0.8, cx + sx * W / 2, gy + (NF * fh + 1) / 2, cz + sz * W / 2, 0x474d57))); // pilar de canto
  torre.push(macica(acab(0.4, 3.4, 0.4, cx - 2, gy + 1.7, cz + W / 2 + 0.05, 0x8a909a)));  // jamba esq da porta
  torre.push(macica(acab(0.4, 3.4, 0.4, cx + 2, gy + 1.7, cz + W / 2 + 0.05, 0x8a909a)));  // jamba dir
  torre.push(acab(5, 0.4, 0.5, cx, gy + 3.3, cz + W / 2 + 0.05, 0x8a909a));        // verga
  torre.push(acab(6.4, 0.2, 1.8, cx, gy + 3.7, cz + W / 2 + 0.85, 0x2c3038));      // marquise de entrada
  torre.push(acab(W + 0.6, 0.5, 0.4, cx, gy + 3.0, cz - W / 2, 0x5a616b));         // faixa do térreo (perímetro)
  torre.push(acab(0.4, 0.5, W + 0.6, cx - W / 2, gy + 3.0, cz, 0x5a616b));
  torre.push(acab(0.4, 0.5, W + 0.6, cx + W / 2, gy + 3.0, cz, 0x5a616b));
  // o TOPO da torre: parapeitos do heliponto e o caixote da bazuca (desenhados
  // na malha do interior) e a antena + casa de máquinas (no acabamento)
  const topo = [
    acab(13.6, 0.6, 0.4, cx + 2.2, towerTopY + 0.3, cz - W / 2 + 0.2, 0x3a3f48),   // norte: da casa de escada para leste
    acab(W, 0.6, 0.4, cx, towerTopY + 0.3, cz + W / 2 - 0.2, 0x3a3f48),
    acab(0.4, 0.6, 11.75, cx - W / 2 + 0.2, towerTopY + 0.3, cz + 3.125, 0x3a3f48), // oeste: dela para o sul
    acab(0.4, 0.6, W, cx + W / 2 - 0.2, towerTopY + 0.3, cz, 0x3a3f48),
    ...caixaDaBazuca(cx + BAZUCA_NO_TERRACO.x, cz + BAZUCA_NO_TERRACO.z, towerTopY),
    acab(13.95, 0.24, 0.66, cx + 2.375, towerTopY + 0.71, cz - W / 2, 0x2f343c),     // rufo norte
    acab(0.66, 0.24, 12.05, cx - W / 2, towerTopY + 0.71, cz + 3.275, 0x2f343c),     // rufo oeste
    acab(0.66, 0.24, W + 0.6, cx + W / 2, towerTopY + 0.71, cz, 0x2f343c),           // rufo leste
    acab(W + 0.6, 0.24, 0.66, cx, towerTopY + 0.71, cz + W / 2, 0x2f343c),           // rufo sul
    // NE: casa de máquinas, duas condensadoras e o duto que corre no parapeito leste
    macica(acab(2.6, 1.7, 1.7, cx + 7.1, towerTopY + 0.85, cz - 7.65, 0x6b7079)),
    macica(acab(1, 0.95, 0.8, cx + 4.9, towerTopY + 0.475, cz - 8, 0x8d949c)),
    macica(acab(1, 0.95, 0.8, cx + 3.4, towerTopY + 0.475, cz - 8, 0x8d949c)),
    macica(acab(0.5, 0.45, 3.7, cx + 8.2, towerTopY + 0.4, cz - 4.95, 0x9aa1a8)),
    // SE: ninho de sacos de areia em L, virado para a porta da casa de escada (no meio, o
    // helicóptero parado tapa a visada: o ninho fica onde se vê a porta por fora dele)
    macica(acab(0.5, 0.9, 2.2, cx + 4.6, towerTopY + 0.45, cz + 7.1, 0x8a7c5a)),
    macica(acab(1.75, 0.9, 0.5, cx + 5.725, towerTopY + 0.45, cz + 5.95, 0x8a7c5a)),
    // SE: caixotes
    macica(acab(0.9, 0.9, 0.9, cx + 8, towerTopY + 0.45, cz + 4.7, 0x3f5a42)),
    macica(acab(0.9, 0.5, 0.7, cx + 8, towerTopY + 0.25, cz + 3.6, 0x3f5a42)),
  ].map(p => ({ ...p, malha: 'interior' })).concat([
    macica(acab(0.16, 5.5, 0.16, cx - 8.2, towerTopY + 2.74 + 2.75, cz - 8.2, 0x20242a)), // antena, em cima da casa de escada
    macica(tambor(0.85, 1.5, cx - 6.4, towerTopY + 2.74 + 0.9, cz - 5.4, 0x8a5a3c, 12)),  // caixa d'água
    macica(acab(1.5, 0.15, 1.5, cx - 6.4, towerTopY + 2.74 + 0.075, cz - 5.4, 0x3a3f48)),
  ]);

  const solidos = [];
  // peça maciça segura corpo e bala; o resto é laje (bala só, não empurra)
  const bala = (p, nome) => { for (const b of caixasDeBala(p)) solidos.push(Object.assign(b, p.corpo ? { city: true, acabamento: nome } : { city: true, noCollide: true, acabamento: nome })); };
  predios.forEach((pr, i) => pr.pecas.forEach(p => bala(p, `lote#${lotes[i].idx}`)));
  pecasDosPostes.forEach(p => bala(p, 'poste'));
  rua.forEach(p => { if (!p.folha) bala(p, 'rua'); });
  praca.forEach(p => bala(p, 'praça'));
  torre.forEach(p => bala(p, 'torre'));
  topo.forEach(p => bala(p, p.tubo ? 'torre/bazuca' : 'torre/topo'));   // js/structures.js, porBazuca
  return { predios, postes, pecasDosPostes, luzes, rua, praca, torre, topo, solidos };
}

/* ================================================================
   PISO DO SAGUÃO DA TORRE — um chão só, e o pé nele.
   O saguão não tinha piso: o jogador andava no TERRENO e a tela mostrava
   uma placa plana em gy+0,08 — no MESMO plano do disco da praça que passa
   por baixo da torre (2 536 pontos de z-fighting medidos na tela,
   test/torre-tela.test.js). E o platô da cidade guardava 5 % do
   relevo natural: na pegada da torre o terreno ia de −0,33 a +0,42 m. Hoje
   ele é plano até passar da ponta da avenida (js/terrain.js), e a conta
   abaixo segue valendo para qualquer relevo.
   Agora o saguão é LAJE pisável (como todo andar de cima), 3 cm acima do
   ponto mais alto do terreno na pegada e nunca abaixo de gy+0,16 (2 cm
   acima do asfalto da rua de acesso, gy+0,14: a soleira fica rente). Uma
   rampa de 1:10 na porta leva do piso ao terreno de fora — sem degrau — e
   duas muretas a ladeiam: rampa pisável é reta (groundAt interpola num eixo
   só), e quem entrava DE LADO, colado na fachada, subia 13 cm num quadro
   pela borda dela. Como em toda rampa de entrada, se entra pela frente.
   ================================================================ */
export const PISO_TERREO_MIN = 0.16;
export const RAMPA_PORTA_DECLIVE = 0.1;
export function pisoDoSaguao(heightAt, cx, cz, gy) {
  const R = NEXUS.W / 2 + 0.25;
  let alto = -Infinity;
  for (let x = -R; x <= R + 1e-9; x += 0.25) for (let z = -R; z <= R + 1e-9; z += 0.25)
    alto = Math.max(alto, heightAt(cx + x, cz + z));
  const piso = Math.max(gy + PISO_TERREO_MIN, alto + 0.03);
  /* rampa da porta (sul), 1:10: a menor que termina ABAIXO do terreno de fora
     em toda a largura do vão (x ±2) — a ponta enterrada some no chão e o
     groundAt passa do terreno para a rampa sem degrau (ele pega o mais alto).
     O terreno varia até 5 cm ao longo desses 4 m. */
  const z0 = NEXUS.W / 2 + 0.25;
  const chaoFora = z => { let h = Infinity; for (let x = -2; x <= 2 + 1e-9; x += 0.25) h = Math.min(h, heightAt(cx + x, cz + z)); return h; };
  let L = 0.6;
  while (L < 5 && piso - RAMPA_PORTA_DECLIVE * L > chaoFora(z0 + L) - 0.01) L = Math.min(5, L + 0.05);
  const yFora = Math.min(piso - RAMPA_PORTA_DECLIVE * L, chaoFora(z0 + L) - 0.01);
  return { y: piso, rampa: { z0, z1: z0 + L, yFora } };
}

/* casca externa texturizada (porta ao sul) — telhado pisável em todas */
export function cascaNexus(cx, cz, gy) {
  const { W, FH: fh, NF } = NEXUS;
  return [
    { w: W, h: NF * fh + 1, d: 0.5, x: cx, y: gy + (NF * fh + 1) / 2, z: cz - W / 2 },              // norte
    { w: 0.5, h: NF * fh + 1, d: W, x: cx - W / 2, y: gy + (NF * fh + 1) / 2, z: cz },              // oeste
    { w: 0.5, h: NF * fh + 1, d: W, x: cx + W / 2, y: gy + (NF * fh + 1) / 2, z: cz },              // leste
    { w: W / 2 - 2, h: NF * fh + 1, d: 0.5, x: cx - W / 4 - 1, y: gy + (NF * fh + 1) / 2, z: cz + W / 2 }, // sul-esq
    { w: W / 2 - 2, h: NF * fh + 1, d: 0.5, x: cx + W / 4 + 1, y: gy + (NF * fh + 1) / 2, z: cz + W / 2 }, // sul-dir
    { w: 4.2, h: NF * fh + 1 - 3, d: 0.5, x: cx, y: gy + 3 + (NF * fh - 2) / 2, z: cz + W / 2 },    // acima da porta
  ];
}

/* A CAIXA DA BAZUCA: o prêmio de quem sobe a torre, e o que se vê da porta da casa de escada.
   Caixa militar aberta sobre um palete, a tampa em pé atrás dela com duas luzes âmbar, o tubo
   deitado no berço de espuma e, ao lado, o estojo dos foguetes em pé (o desenho deles é do
   js/structures.js: quantos, quem diz é o arsenal). Cada parede da caixa é parede de verdade
   (corpo e bala) e o tubo tem a caixa INSCRITA no cilindro: bala = desenho. A medida que o
   resto do jogo conhece não muda: centro (bx, bz), pegada 1,4 x 0,6 m. */
/* onde ela fica no terraço (local ao centro da torre): a sudoeste, em frente à porta da casa de
   escada e fora do disco do heliponto. A sudeste o helicóptero parado a tapava de quem saía */
export const BAZUCA_NO_TERRACO = Object.freeze({ x: -6.6, z: 5.9 });
export const CAIXA_BAZUCA = Object.freeze({ meioX: 0.7, meioZ: 0.32, alto: 0.62, palete: 0.1, tampa: 0.6, estojo: { dx: -1.12, meio: 0.26, alto: 0.44 } });
export function caixaDaBazuca(bx, bz, T) {
  const C = CAIXA_BAZUCA, E = C.estojo, ola = 0x4a5240, ola2 = 0x3c4434, h = C.alto - C.palete, ym = T + C.palete + h / 2, e = 0.05;
  const ex = bx + E.dx, eh = E.alto - C.palete;
  return [
    acab(2.3, C.palete, 0.84, bx - 0.35, T + C.palete / 2, bz, 0x5c4b33),                                 // palete (laje: 10 cm não empurra)
    macica(acab(2 * C.meioX - 0.02, e, 2 * C.meioZ - 0.02, bx, T + C.palete + e / 2, bz, ola2)),                       // fundo
    macica(acab(2 * C.meioX, h, e, bx, ym, bz - C.meioZ + e / 2, ola)),                                  // frente (norte)
    macica(acab(2 * C.meioX, h, e, bx, ym, bz + C.meioZ - e / 2, ola)),                                  // fundo (sul)
    macica(acab(e, h, 2 * C.meioZ - 2 * e, bx - C.meioX + e / 2, ym, bz, ola)),                          // oeste
    macica(acab(e, h, 2 * C.meioZ - 2 * e, bx + C.meioX - e / 2, ym, bz, ola)),                          // leste
    acab(2 * C.meioX - 2 * e, 0.1, 2 * C.meioZ - 2 * e, bx, T + C.palete + e + 0.05, bz, 0x23272c),     // berço de espuma
    macica(acab(2 * C.meioX, C.tampa, 0.04, bx, T + C.alto + C.tampa / 2, bz + C.meioZ + 0.02, ola)),    // tampa aberta, em pé
    { ...acab(1.22, 0.106, 0.106, bx, T + C.palete + e + 0.1 + 0.075, bz - 0.08, 0x2b3a2a), tubo: 0.075 }, // o tubo: caixa inscrita
    macica(acab(2 * E.meio, eh, 2 * E.meio, ex, T + C.palete + eh / 2, bz, ola2)),                       // estojo dos foguetes
  ];
}

/* ================================================================
   MOBÍLIA DA TORRE — [tipo, x, z, quartos de volta] por andar (0 = saguão).
   Cada tipo é uma lista de caixas locais [x0,x1, y0,y1, z0,z1, cor, modo]:
     'p' segura corpo e bala e se pisa em cima · 's' segura corpo e bala
     'b' só bala (laje fina, painel)           · 'd' só desenho (≤ 3 cm)
     'l' só desenho, aceso (célula do atlas das placas; rente à face, não vira parede)
   Livre de móvel: o corredor da escada (x < −3,5; z −4,1..−2,4), o eixo da
   porta no saguão (|x| < 0,8; z > 0,9) e, nos andares dos Executivos
   (k 2, 4, 6, 8), o retângulo do posto x −0,5..5,5 / z −5,5..5,5.
   ================================================================ */
const COR = { madeira: 0x9c7a52, claro: 0xb9a07a, grafite: 0x343a42, aco: 0x7d858f, azul: 0x35506b, verde: 0x3f5a42, tecido: 0x4a5b6e,
  concreto: 0x9a958b, papelao: 0xa8845a, branco: 0xc9ced2, laranja: 0xb8602f, preto: 0x15181c, folha: 0x3f6b3a, barro: 0x8a5238, areia: 0x8a7c5a, vinho: 0x5a2f33 };
const MOVEIS = {
  ilha: [[-.8, .8, .7, .76, -.75, .75, COR.claro, 'p'], [-.8, -.75, 0, .7, -.72, .72, COR.grafite, 'b'], [.75, .8, 0, .7, -.72, .72, COR.grafite, 'b'],
    [-.8, .8, .76, 1.26, -.025, .025, COR.azul, 'b'], [.3, .72, .04, .62, -.68, -.2, COR.aco, 'b'], [-.72, -.3, .04, .62, .2, .68, COR.aco, 'b'],
    [-.28, .28, .88, 1.2, -.4, -.36, COR.preto, 'b'], [-.28, .28, .88, 1.2, .36, .4, COR.preto, 'b'],
    [-.05, .05, .76, .9, -.42, -.36, COR.preto, 'd'], [-.05, .05, .76, .9, .36, .42, COR.preto, 'd']],
  mesa: [[-.9, .9, .7, .76, -.4, .4, COR.madeira, 'p'], [-.9, -.84, 0, .7, -.38, .38, COR.madeira, 'b'], [.84, .9, 0, .7, -.38, .38, COR.madeira, 'b'],
    [-.84, .84, .15, .7, -.38, -.35, COR.madeira, 'b'], [-.28, .28, .88, 1.2, -.12, -.08, COR.preto, 'b'], [-.05, .05, .76, .9, -.13, -.07, COR.preto, 'd']],
  reuniao: [[-1.7, 1.7, .7, .76, -.6, .6, COR.madeira, 'p'], [-1.35, -1.15, 0, .7, -.4, .4, COR.grafite, 'b'], [1.15, 1.35, 0, .7, -.4, .4, COR.grafite, 'b']],
  cadeira: [[-.23, .23, 0, .45, -.23, .23, COR.grafite, 'p'], [-.23, .23, .45, .95, .17, .23, COR.grafite, 'b']],
  armario: [[-.5, .5, 0, 2, -.225, .225, COR.aco, 's'], [-.01, .01, .08, 1.94, .225, .235, COR.preto, 'd'], [-.09, -.05, .95, 1.15, .225, .25, COR.preto, 'd'], [.05, .09, .95, 1.15, .225, .25, COR.preto, 'd']],
  arquivo: [[-.75, .75, 0, 1.3, -.3, .3, COR.aco, 'p'], ...[-.5, 0, .5].flatMap(x => [.2, .6, 1].map(y => [x - .2, x + .2, y - .13, y + .13, .3, .315, 0x6c747e, 'd']))],
  estante: [[-1.2, 1.2, 0, 2.1, -.25, .25, COR.grafite, 's'], ...[.35, .85, 1.35, 1.85].flatMap((y, i) => [[-.75, -.3, COR.papelao], [-.2, .35, COR.areia], [.45, .95, COR.papelao]].flatMap(([a, b, c], j) => [1, -1].map(s =>
    [a + (i + j) % 2 * .08, b, y - .17, y + .13, s > 0 ? .25 : -.275, s > 0 ? .275 : -.25, c, 'd'])))],
  racks: [[-1.75, 1.75, 0, 2.05, -.5, .5, COR.preto, 's'], ...[-1.4, -.7, 0, .7, 1.4].flatMap(x => [1, -1].map(s => [x - .27, x + .27, .3, 1.8, s > 0 ? .5 : -.515, s > 0 ? .515 : -.5, 0, 'l']))],
  sofa: [[-1, 1, 0, .42, -.42, .42, COR.tecido, 'p'], [-1, 1, .42, .86, .22, .42, COR.tecido, 'b'], [-1, -.82, .42, .62, -.42, .22, COR.tecido, 'b'], [.82, 1, .42, .62, -.42, .22, COR.tecido, 'b']],
  baixa: [[-.6, .6, 0, .36, -.35, .35, COR.madeira, 'p']],
  balcao: [[-1.7, 1.7, 0, 1.08, -.35, .35, COR.madeira, 'p'], [-1.75, 1.75, 1.08, 1.12, -.4, .4, COR.branco, 'd'], [-1.7, -1, 0, 1.08, -1.6, -.35, COR.madeira, 'p'], [-1.6, 1.6, .12, .9, .35, .365, COR.grafite, 'd']],
  caixote: [[-.5, .5, 0, 1, -.5, .5, COR.verde, 'p'], ...[1, -1].flatMap(s => [[-.5, .5, .1, .18, s > 0 ? .5 : -.515, s > 0 ? .515 : -.5, 0x2f4432, 'd'], [-.5, .5, .82, .9, s > 0 ? .5 : -.515, s > 0 ? .515 : -.5, 0x2f4432, 'd'], [s > 0 ? .5 : -.515, s > 0 ? .515 : -.5, .1, .18, -.5, .5, 0x2f4432, 'd'], [s > 0 ? .5 : -.515, s > 0 ? .515 : -.5, .82, .9, -.5, .5, 0x2f4432, 'd']])],
  palete: [[-.6, .6, 0, .14, -.5, .5, COR.madeira, 'b'], [-.56, .56, .14, .75, -.46, .46, COR.concreto, 'p'], ...[1, -1].flatMap(s => [.34, .54].map(y => [-.57, .57, y - .01, y + .01, s > 0 ? .46 : -.47, s > 0 ? .47 : -.46, 0x6e695f, 'd']))],
  divisoria: [[-1.5, 1.5, 0, 2.2, -.05, .05, COR.branco, 's'], [-1.5, 1.5, 0, .12, -.06, .06, COR.grafite, 'd'], [-1.5, 1.5, 2.16, 2.22, -.06, .06, COR.grafite, 'd']],
  planta: [[-.2, .2, 0, .44, -.2, .2, COR.barro, 'p'], [-.03, .03, .44, 1.1, -.03, .03, 0x5b4630, 'd'], [-.34, .34, .8, 1.35, -.02, .02, COR.folha, 'd'], [-.02, .02, .75, 1.45, -.34, .34, COR.folha, 'd'], [-.24, .24, 1.1, 1.6, -.24, .24, 0x4c7d45, 'd']],
  copa: [[-1.3, 1.3, 0, .9, -.3, .3, COR.branco, 'p'], [-1.32, 1.32, .9, .94, -.32, .32, COR.grafite, 'd'], [-1.3, 1.3, 1.5, 2.1, -.3, .05, COR.madeira, 'b'], [1.35, 2.05, 0, 1.8, -.35, .35, COR.aco, 's']],
  sacos: [[-1.1, 1.1, 0, .9, -.25, .25, COR.areia, 'p'], ...[.22, .45, .68].flatMap(y => [1, -1].map(s => [-1.1, 1.1, y - .01, y + .01, s > 0 ? .25 : -.26, s > 0 ? .26 : -.25, 0x5e5439, 'd']))],
  tapete: [[-1.8, 1.8, 0, .012, -1.3, 1.3, COR.vinho, 'd']],
  quadro: [[-1.2, 1.2, 1.05, 2.1, -.03, 0, COR.branco, 'd'], [-1.24, 1.24, 1.01, 1.05, -.04, 0, COR.grafite, 'd']],
  elevador: [[-1, 1, 0, 2.3, 0, .03, COR.grafite, 'd'], [-.86, -.01, 0, 2.16, .03, .045, COR.aco, 'd'], [.01, .86, 0, 2.16, .03, .045, COR.aco, 'd']],
};
export const PLANTA_NEXUS = [
  [['balcao', 3.7, 0.2, 0], ['sofa', 8.1, 3.4, 1], ['sofa', 8.1, 6.2, 1], ['baixa', 6.9, 4.4, 1], ['planta', 2.9, 8.2, 0], ['planta', -2.9, 8.2, 0], ['tapete', -5.6, 3, 0],
    ['sofa', -5.6, 4.9, 0], ['sofa', -5.6, 1.1, 2], ['baixa', -5.6, 3, 0], ['elevador', 1.6, -8.62, 0], ['elevador', 4.2, -8.62, 0], ['planta', 8.2, -8.2, 0], ['arquivo', 7.6, -2.6, 0]],
  [['ilha', -7.2, 0.4, 0], ['ilha', -4.4, 0.4, 0], ['ilha', -7.2, 4.4, 0], ['ilha', -4.4, 4.4, 0], ['ilha', 2.6, -3.4, 0], ['ilha', 2.6, 2.6, 0], ['ilha', 6.4, -0.4, 0], ['arquivo', 0.5, -8.3, 0], ['arquivo', 2.3, -8.3, 0],
    ['armario', 8.45, 4.4, 1], ['armario', 8.45, 5.5, 1], ['planta', 8.2, 8.2, 0], ['quadro', 1.5, 8.58, 0]],
  [['tapete', -5.8, 2.2, 1], ['reuniao', -5.8, 2.2, 1], ['cadeira', -4.8, 1.2, 1], ['cadeira', -4.8, 3.2, 1], ['cadeira', -6.8, 1.2, 3], ['cadeira', -6.8, 3.2, 3], ['quadro', -8.58, 2.2, 1], ['armario', 7.2, -8.4, 0], ['armario', 8.3, -8.4, 0],
    ['sofa', 8.1, 7, 1], ['baixa', 7, 7.2, 1], ['planta', -8.2, 8.2, 0], ['arquivo', -5.2, 8.3, 2]],
  [['estante', -7.2, -0.4, 0], ['estante', -7.2, 1.9, 0], ['estante', -7.2, 4.2, 0], ['estante', -7.2, 6.5, 0], ['estante', 1.6, -3.6, 0], ['estante', 1.6, -1.2, 0], ['estante', 1.6, 1.2, 0], ['estante', 1.6, 3.6, 0],
    ['estante', 6, -3.4, 0], ['estante', 6, -1, 0], ['estante', 6, 1.4, 0], ['mesa', 7.2, 7.9, 0], ['caixote', 0.2, 7.9, 0]],
  [['tapete', -5.7, 2.4, 0], ['sofa', -5.7, 4.3, 0], ['sofa', -5.7, 0.5, 2], ['baixa', -5.7, 2.4, 0], ['copa', -5.4, 8.35, 2], ['mesa', 7.6, 7.8, 0], ['arquivo', 7.6, -8.3, 0], ['planta', 8.2, 5, 0], ['planta', -2.9, 8.2, 0]],
  [['racks', -6.4, 0.2, 0], ['racks', -6.4, 3.2, 0], ['racks', -6.4, 6.2, 0], ['racks', 2.4, -3.4, 0], ['racks', 2.4, -0.4, 0], ['racks', 2.4, 2.6, 0], ['armario', 8.45, -2, 1], ['armario', 8.45, -0.9, 1], ['mesa', 6.6, 7.8, 0], ['caixote', 0.4, 8.1, 0]],
  [['ilha', -7.2, 0.6, 0], ['ilha', -7.2, 4.6, 0], ['divisoria', -4.2, 1.8, 1], ['arquivo', -4.6, 8.3, 2], ['armario', 7.2, -8.4, 0], ['armario', 8.3, -8.4, 0], ['sofa', 8.1, 7, 1], ['planta', 8.2, 5.1, 0], ['quadro', -8.58, 2.6, 1]],
  [['palete', -7.4, 0.2, 0], ['palete', -5.8, 0.2, 0], ['palete', -7.4, 5, 1], ['caixote', -5.4, 4.6, 0], ['divisoria', 0.6, -1.6, 1], ['divisoria', 3.6, 1.8, 0], ['divisoria', 5, -3.4, 1], ['palete', 2.4, 4.4, 0], ['palete', 7.4, 3.6, 1], ['caixote', 8, -7.9, 0], ['caixote', 6.8, -7.9, 0]],
  [['tapete', -6, 2.6, 1], ['mesa', -6.4, 2.6, 3], ['cadeira', -7.4, 2.6, 3], ['cadeira', -5.2, 1.9, 1], ['cadeira', -5.2, 3.3, 1], ['estante', -7.2, 8.45, 2], ['estante', -4.4, 8.45, 2], ['sofa', 8.1, 7, 1], ['baixa', 7, 7.2, 1], ['armario', 7.2, -8.4, 0], ['planta', -8.2, -0.8, 0], ['planta', 8.2, -7.9, 0]],
  [['sacos', -2.4, -0.6, 1], ['caixote', -7.8, 0.6, 0], ['caixote', -6.7, 0.6, 0], ['caixote', -7.8, 1.7, 0], ['mesa', -6.2, 7.9, 0], ['armario', -3.6, 8.4, 2], ['sacos', 2.2, -3, 0], ['caixote', 5.2, 1.2, 0], ['caixote', 5.2, 2.3, 0], ['sacos', 2, 4.6, 0], ['armario', 8.45, -2, 1], ['armario', 8.45, -0.9, 1], ['caixote', 7.9, 7.9, 0]],
];
const CARPETE = [null, 0x46525e, 0x54443e, 0x505459, 0x564c40, 0x343a42, 0x46525e, 0x6d6a62, 0x452f32, 0x474d40];
export function mobiliaNexus({ gy, fh, NF, lobbyY }) {
  const out = [];
  for (let k = 1; k < NF; k++) for (const [x0, x1, z0] of [[-4.9, 8.66, -8.66], [-8.66, -4.9, -4.1]])
    out.push({ k, nome: 'carpete', x0, x1, y0: gy + k * fh, y1: gy + k * fh + 0.012, z0, z1: 8.66, cor: CARPETE[k], modo: 'd', r: 0, cx0: 0, cz0: 0 });
  for (let k = 0; k < NF; k++) for (const [tipo, x, z, r] of PLANTA_NEXUS[k]) {
    const base = k === 0 ? lobbyY : gy + k * fh;
    for (const [x0, x1, y0, y1, z0, z1, cor, modo] of MOVEIS[tipo]) {
      // quarto de volta: (x, z) → (z, −x), a mesma mão do rotation.y do three
      const [a0, a1, b0, b1] = r === 0 ? [x0, x1, z0, z1] : r === 1 ? [z0, z1, -x1, -x0] : r === 2 ? [-x1, -x0, -z1, -z0] : [-z1, -z0, x0, x1];
      out.push({ k, nome: tipo, x0: x + a0, x1: x + a1, y0: base + y0, y1: base + y1, z0: z + b0, z1: z + b1, cor, modo, r, cx0: x, cz0: z });
    }
  }
  return out;
}

/* INTERIOR da Torre Nexus: escada dog-leg (dois lances em U) + poço + lobby.
   Devolve `info` (o NEXUS_INTERIOR que os testes leem) e `ops`, a lista
   ORDENADA do que existe lá dentro, em coordenadas LOCAIS (x,z relativos ao
   centro; y absoluto). Cada op carrega a `parede` e/ou a `plataforma` que
   gera — calculadas AQUI, com a aritmética de sempre — e os números que o
   desenho precisa. */
export function interiorNexus(cx, cz, gy, saguao = null) {
  const { W, FH: fh, NF } = NEXUS;
  const piso = saguao || { y: gy + PISO_TERREO_MIN, rampa: { z0: W / 2 + 0.25, z1: W / 2 + 0.25 + 1.6, yFora: gy } };
  const towerTopY = gy + NF * fh + 0.25;
  const HALF = W / 2 - 0.25;               // 8.75: meia-largura interna (casca 0.5)
  const WELL = { x0: -HALF, x1: -4.9, z0: -HALF, z1: -4.1 }; // poço fixo (NO)
  const GAP = 0.2, SLABT = 0.24, RAILH = 0.98, STEPS = 10, DEGRAU_H = 0.34;
  const FLW = (WELL.x1 - WELL.x0 - GAP) / 2;
  const xA0 = WELL.x0, xA1 = WELL.x0 + FLW;  // lance A (oeste)
  const xB0 = WELL.x1 - FLW, xB1 = WELL.x1;  // lance B (leste)
  const zMid = WELL.z0 + 1.75;               // topo dos lances / borda sul do patamar
  const zBot = WELL.z1;                       // base dos lances (borda norte do apron)
  const info = { W, fh, floors: NF, well: WELL, flightWidth: FLW, flightRun: zBot - zMid,
    gap: GAP, midDepth: 1.75, riserCount: STEPS, railHeight: RAILH, slabT: SLABT, stepThick: DEGRAU_H,
    xA0, xA1, xB0, xB1, zMid, zBot, half: HALF, gy, towerTopY, lobbyY: piso.y, rampaPorta: { ...piso.rampa } };
  /* CASA DA ESCADA no terraço: cobre o poço (chuva em todos os andares, e o bloco
     da casa de máquinas que flutuava 0,2 m acima do olho no último patamar). */
  const CASA = { x0: -W / 2, x1: -4.6, z0: -W / 2, z1: -2.75, e: 0.24, pe: 2.5, porta: { x0: -6.75, x1: -4.95, h: 2.1 } };
  CASA.teto = towerTopY + CASA.pe + SLABT;
  info.casa = CASA;
  const ops = [];
  const panelH = NF * fh;
  // 4 pilares estruturais do lobby (colisor)
  for (const [px, pz] of [[-2.5, -5.5], [-2.5, 5.5], [6, -5.5], [6, 5.5]])
    ops.push({ tipo: 'pilar', px, pz, parede: { x0: cx + px - 0.25, x1: cx + px + 0.25, y0: gy, y1: gy + panelH,
      z0: cz + pz - 0.25, z1: cz + pz + 0.25, city: true } });
  // laje/patamar: pisável + parede noCollide (barra bala, não empurra)
  const laje = (x0, x1, z0, z1, y, cor) => ops.push({ tipo: 'laje', x0, x1, z0, z1, y, cor,
    parede: { x0: cx + x0, x1: cx + x1, y0: y - SLABT, y1: y, z0: cz + z0, z1: cz + z1, noCollide: true, city: true },
    plataforma: { x0: cx + x0, x1: cx + x1, z0: cz + z0, z1: cz + z1, y, city: true } });
  // saguão: piso inteiro (os lances de baixo nascem dele) + soleira no vão da porta sul (x ±2) + rampa
  laje(-HALF, HALF, -HALF, HALF, piso.y, 0x3d434c);
  laje(-2, 2, HALF, W / 2 + 0.25, piso.y, 0x3d434c);
  { const R = piso.rampa;
    ops.push({ tipo: 'rampaPorta', x0: -2, x1: 2, z0: R.z0, z1: R.z1, y0: piso.y, y1: R.yFora,
      plataforma: { ramp: true, axis: 'z', x0: cx - 2, x1: cx + 2, z0: cz + R.z0, z1: cz + R.z1, y0: piso.y, y1: R.yFora, city: true } });
    // muretas dos dois lados da rampa (0,3 m de largura, 0,45 m acima do piso do saguão)
    for (const [x0, x1] of [[-2.3, -2], [2, 2.3]])
      ops.push({ tipo: 'mureta', x0, x1, z0: R.z0, z1: R.z1, y0: R.yFora - 0.3, y1: piso.y + 0.45,
        parede: { x0: cx + x0, x1: cx + x1, y0: R.yFora - 0.3, y1: piso.y + 0.45, z0: cz + R.z0, z1: cz + R.z1, city: true } }); }
  /* corrimão horizontal; colisor fino contínuo opcional.
     O colisor é GUARDA-CORPO, não parede: segura quem anda (ninguém cai no
     poço) e deixa a bala passar, porque o desenho é grade — barra a 0,98 m,
     barra a 0,49 m e montantes a cada ~1,1 m, quase tudo vazado. Barrando
     bala, o jogador via o executivo entre as barras, atirava e a bala
     parava no ar (test/torre-bala-escada.test.js). */
  const corrimao = (x0, x1, z0, z1, yb, colide) => {
    const horiz = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, t = 0.12;
    ops.push({ tipo: 'corrimao', x0, x1, z0, z1, yb, colide,
      parede: colide ? { x0: cx + (horiz ? x0 : mx - t / 2), x1: cx + (horiz ? x1 : mx + t / 2),
        y0: yb, y1: yb + RAILH, z0: cz + (horiz ? mz - t / 2 : z0), z1: cz + (horiz ? mz + t / 2 : z1),
        city: true, noBullet: true } : null });
  };
  /* um lance: rampa lógica contínua (colisão SUAVE para quem anda) e os
     degraus, que são o que a tela mostra MACIÇO. Cada degrau é uma caixa
     `noCollide`: barra bala e não empurra ninguém (quem anda segue a
     rampa). Antes o lance era só rampa e a bala passava pelos degraus:
     de 42 tiros de um executivo no andar contra quem subia o lance de
     baixo, 8 acertaram através dos degraus do lance de cima (sonda no
     jogo real). O desenho sai destas MESMAS caixas (js/structures.js).
     DEBAIXO do lance, onde a folga até o piso é menor que um corpo em pé,
     entra um bloqueio só de CORPO (`noBullet`, o `playerclip` do Source):
     sem ele o jogador andava para baixo do lance e ficava com o tronco dentro
     de um degrau — a vítima testa a cobertura ali, todo tiro de fora era
     recusado e ele atirava de dentro (laudo afb1ae8, §4.6). O `collide` não o
     sente de cima (pé acima do topo), então quem sobe a rampa não esbarra. */
  const VAO_LIVRE = 1.9;
  const lance = (xL, xR, yN, yS, piso) => {
    ops.push({ tipo: 'lance', xL, xR, yN, yS,
      plataforma: { ramp: true, axis: 'z', x0: cx + xL, x1: cx + xR, z0: cz + zMid, z1: cz + zBot, y0: yN, y1: yS, city: true } });
    const dz = (zBot - zMid) / STEPS;
    for (let i = 0; i < STEPS; i++) {
      const t = (i + 0.5) / STEPS, topo = yN + (yS - yN) * t, zc = zMid + t * (zBot - zMid);
      const d = { x0: xL, x1: xR, y0: topo - DEGRAU_H, y1: topo, z0: zc - dz / 2 - 0.01, z1: zc + dz / 2 + 0.01 };
      const vao = piso != null && d.y0 > piso + 0.05 && d.y0 - piso < VAO_LIVRE
        ? { x0: cx + d.x0, x1: cx + d.x1, y0: piso, y1: d.y0, z0: cz + d.z0, z1: cz + d.z1, noBullet: true, city: true } : null;
      ops.push({ tipo: 'degrau', ...d,
        parede: { x0: cx + d.x0, x1: cx + d.x1, y0: d.y0, y1: d.y1, z0: cz + d.z0, z1: cz + d.z1, noCollide: true, city: true }, vao });
    }
  };
  const corrimaoInclinado = (x, yN, yS) => ops.push({ tipo: 'corrimaoInclinado', x, yN, yS });
  const stairGuards = (y) => {
    corrimao(WELL.x1, WELL.x1, WELL.z0, zBot, y, true);   // borda leste do poço
    corrimao(xA1, xB0, zBot, zBot, y, true);              // vão central na borda do apron
  };
  /* `pisoSob`: o piso de verdade debaixo dos lances — só no térreo (a laje
     inteira do saguão). Nos andares de cima, debaixo dos lances fica o vão da
     escada, com os lances do andar de baixo a ~3 m: sem bloqueio */
  const buildStaircase = (yBottom, yTop, pisoSob = null) => {
    const ym = (yBottom + yTop) / 2;
    laje(xA0, xB1, WELL.z0, zMid, ym);                    // patamar intermediário (norte)
    lance(xA0, xA1, ym, yBottom, pisoSob);                // lance A: patamar -> piso baixo
    lance(xB0, xB1, ym, yTop, pisoSob);                   // lance B: patamar -> piso alto
    corrimaoInclinado(xA1, ym, yBottom); corrimaoInclinado(xB0, ym, yTop);
    corrimao(WELL.x1, WELL.x1, WELL.z0, zMid, ym, true);  // borda leste do patamar
  };
  // pavimento: laje = bloco leste + apron SO (tudo menos o poço)
  const buildFloor = (y) => { laje(WELL.x1, HALF, -HALF, HALF, y); laje(-HALF, WELL.x1, zBot, HALF, y); };
  for (let k = 1; k <= NF; k++) {
    const yTop = k === NF ? towerTopY : gy + k * fh;
    if (k < NF) { buildFloor(gy + k * fh); stairGuards(gy + k * fh); }
    buildStaircase(gy + (k - 1) * fh, yTop, k === 1 ? piso.y : null);
    for (const [lx, lz] of [[3.5, k === 1 ? 2.4 : 0], [-3, 2.5], [3.5, -6], [3.5, 6]])
      ops.push({ tipo: 'luminaria', w: 1.4, d: 0.4, x: lx, y: yTop - SLABT - 0.05, z: lz });
    /* luz do poço: pendurada SOB o patamar de cima, sobre o patamar deste
       lance (3,05 m acima dele). Ficava na altura do teto do ANDAR, em
       (−6,5; −5,5) — mas ali, dentro do poço, é por onde o lance B sobe: a
       placa acesa ficava deitada nos degraus, 4 cm acima deles, e quem
       subia atravessava a luz (relato do dono: "tem luz na escada").
       O último lance não tem patamar em cima: o poço abre para o céu. */
    // o teto do poço: o patamar do lance de cima; no último, o telhado da casa de escada
    const tetoPoco = k === NF ? CASA.teto - SLABT : (gy + k * fh + (k + 1 === NF ? towerTopY : gy + (k + 1) * fh)) / 2 - SLABT;
    ops.push({ tipo: 'luminaria', w: 1.2, d: 0.4, x: (WELL.x0 + WELL.x1) / 2, y: tetoPoco - 0.05, z: (WELL.z0 + zMid) / 2 });
    ops.push({ tipo: 'placa', andar: k, x: -4.7, y: gy + (k - 1) * fh + 2.3, z: -4.0 });
  }
  // telhado: deck com a saída da escada (poço aberto) + guarda-corpo
  buildFloor(towerTopY);
  stairGuards(towerTopY);
  corrimao(-HALF, xA1, zBot, zBot, towerTopY, true);     // o vão do lance A: sem ele se caía 2,2 m andando
  { const T = towerTopY, C = CASA, cor = 0x7c828b;
    laje(C.x0, C.x1, C.z0, C.z1, C.teto, 0x6b7079);
    const muro = (x0, x1, z0, z1, y0, y1) => ops.push({ tipo: 'muro', x0, x1, z0, z1, y0, y1, cor,
      parede: { x0: cx + x0, x1: cx + x1, y0, y1, z0: cz + z0, z1: cz + z1, city: true } });
    const y1 = T + C.pe, casca = gy + NF * fh + 1;        // a casca da torre já sobe até aqui
    muro(C.x1 - C.e, C.x1, -HALF, C.z1, T, y1);           // leste
    muro(-HALF, C.porta.x0, C.z1 - C.e, C.z1, T, y1);     // sul, à esquerda da porta
    muro(C.porta.x1, C.x1 - C.e, C.z1 - C.e, C.z1, T, y1);// sul, ombreira direita
    muro(C.porta.x0, C.porta.x1, C.z1 - C.e, C.z1, T + C.porta.h, y1); // verga
    muro(-W / 2, -HALF, -W / 2, C.z1, casca, y1);         // oeste, em cima da casca
    muro(-HALF, C.x1, -W / 2, -HALF, casca, y1); }        // norte, idem
  for (const m of mobiliaNexus({ gy, fh, NF, lobbyY: piso.y }))
    ops.push({ tipo: 'movel', ...m, parede: m.modo === 'd' || m.modo === 'l' ? null : { x0: cx + m.x0, x1: cx + m.x1, y0: m.y0, y1: m.y1,
      z0: cz + m.z0, z1: cz + m.z1, city: true, movel: m.k, semCarro: true, ...(m.modo === 'b' ? { noCollide: true } : null) },   // semCarro: carro não entra (a porta do saguão tem 1,6 m), e são 235 corpos a menos no CANNON
      ...(m.modo === 'p' ? { plataforma: { x0: cx + m.x0, x1: cx + m.x1, z0: cz + m.z0, z1: cz + m.z1, y: m.y1, city: true } } : null) });
  return { info, ops };
}

/* ---------------- cidade destruída e cofre ----------------
   Escombros: stubs nos centros dos lotes (contrato de 3 lugares com
   CityLayout.LOTS e city-destruction-protocol.js). Só os 6 primeiros ganham
   colisor, BAIXO (1,6 m); a Torre vira um toco de 13 m. */
export const LOTES_ESCOMBROS = Object.freeze([
  [-34, -28, 11, 22], [-16, -34, 12, 16], [4, -30, 10, 26], [38, -26, 13, 18],
  [-40, -2, 10, 14], [-38, 44, 12, 20], [-14, 42, 11, 24], [8, 44, 12, 15],
  [40, 8, 11, 19], [42, 42, 13, 28], [-44, 18, 9, 12], [16, -8, 9, 13],
]);
export function escombrosDaCidade(cx, cz, gy, heightAt) {
  const out = [];
  LOTES_ESCOMBROS.forEach(([ox, oz, w], li) => {
    if (li >= 6) return;
    const sy = heightAt(cx + ox, cz + oz);
    out.push({ x0: cx + ox - w / 2, x1: cx + ox + w / 2,
      y0: sy - 0.4, y1: sy + 1.6, z0: cz + oz - w / 2, z1: cz + oz + w / 2, cityRuin: true });
  });
  out.push({ x0: cx - 6.5, x1: cx + 6.5, y0: gy - 0.4, y1: gy + 13, z0: cz - 6.5, z1: cz + 6.5, cityRuin: true });
  return out;
}

/* O cofre dos segredos (js/secrets.js) nasce DEPOIS do worldgen dentro de um
   térreo oco e empurra UMA parede urbana em Structures.walls. ESPELHO da conta
   de lá: a paridade acusa se divergir. */
export function paredeDoCofre(interiores, centro) {
  const it = pickVaultInterior(interiores, centro);
  if (!it) return null;
  const px = it.bx + (it.lot.w / 2 - 1.6) * (it.lot.ox >= 0 ? -1 : 1);
  const pz = it.bz + (it.d / 2 - 1.6) * (it.lot.oz >= 0 ? -1 : 1);
  return { x0: px - 0.75, x1: px + 0.75, y0: it.gy, y1: it.gy + 1.04, z0: pz - 0.5, z1: pz + 0.5, city: true };
}

/* ---------------- o mundo sólido inteiro ----------------
   `rng` é opcional (padrão: rngEstruturas(worldSeed)); existe para o teste
   de paridade provar que um consumo a mais em UM dos lados aparece. `plano`,
   de quem já o tem (o servidor, da frota): a planta não é sorteada de novo. */
/* DE QUE É FEITA A PEÇA, pela cor com que ela se desenha: tábua é marrom de pouca luz. Tijolo e telha são mais vermelhos; lona, saco de
   areia e placa amarela, mais amarelos; reboco é claro. O que é de ferro no quartel sai do nome dela. É só para o ouvido: a parede não
   leva o material, que ela é a mesma no cliente, no servidor e nos bots. */
const DE_FERRO = /^(conteiner|gerador|mastro|holofote)$/;
export function materialDaPeca({ cor, tipo, nome, parte }) {
  if (DE_FERRO.test(tipo || nome || parte || '')) return 'metal';
  const r = (cor >> 16 & 255) / 255, g = (cor >> 8 & 255) / 255, b = (cor & 255) / 255, max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, luz = (max + min) / 2;
  if (max !== r || !d || luz >= 0.52) return null;
  const matiz = 60 * (g - b) / d, forte = d / (1 - Math.abs(2 * luz - 1));
  return matiz >= 22 && matiz <= 40 && forte >= 0.2 && forte <= 0.65 ? 'madeira' : null;
}
/* o que a bala que parou em `p` acertou, entre as peças de madeira e de ferro do campo e da estrada; null = pedra, reboco, chão */
export function criarSomDaParede({ torres, cabanas, bases, quarteis, paradas }) {
  const grade = new Map(), C = 8, F = 0.02;
  for (const p of [...torres.flat(), ...cabanas.flat(), ...bases.flat(), ...quarteis.flatMap(q => q.pecas), ...paradas]) {
    const som = p.solida && !p.soCorpo && !p.oculta && materialDaPeca(p); if (!som) continue;
    const c = { ...caixaDaPeca(p), som };
    for (let i = Math.floor((c.x0 - F) / C); i <= Math.floor((c.x1 + F) / C); i++) for (let k = Math.floor((c.z0 - F) / C); k <= Math.floor((c.z1 + F) / C); k++) {
      const q = i + ',' + k; if (!grade.has(q)) grade.set(q, []); grade.get(q).push(c);
    }
  }
  return ({ x, y, z }) => {
    for (const c of grade.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || [])
      if (x >= c.x0 - F && x <= c.x1 + F && y >= c.y0 - F && y <= c.y1 + F && z >= c.z0 - F && z <= c.z1 + F) return c.som;
    return null;
  };
}

export function construirMundoSolido({ worldSeed, heightAt, slopeAt, WATER_LEVEL, CITY, rng, plano: pronto }) {
  for (const [nome, fn] of [['heightAt', heightAt], ['slopeAt', slopeAt]])
    if (typeof fn !== 'function') throw new Error(`construirMundoSolido: ${nome} ausente`);
  if (!Number.isFinite(WATER_LEVEL)) throw new Error('construirMundoSolido: WATER_LEVEL ausente');
  if (!CITY || !Number.isFinite(CITY.x) || !Number.isFinite(CITY.z)) throw new Error('construirMundoSolido: CITY ausente');
  const semente = sementeNormalizada(worldSeed);
  const plano = pronto || planejarEstruturas({ rng: rng || rngEstruturas(semente), heightAt, slopeAt, WATER_LEVEL, CITY });
  const pista = pistaDoRelevo(heightAt);
  const paredes = [], origens = [];
  const add = (parede, origem) => { paredes.push(parede); origens.push(origem); };
  const solidas = (pecas, origem) => { for (const p of pecas) if (p.solida) add(caixaDaPeca(p, p.soCorpo ? { noBullet: true } : p.laje ? { noCollide: true } : null), origem); };

  const pecas = {
    torres: plano.torres.map(t => pecasTorre(t.x, t.z, t.y, heightAt)),
    cabanas: plano.cabanas.map(c => pecasCabana(c.x, c.z, c.y, c.flip, heightAt)),
    ruinas: plano.ruinas.map(r => pecasRuina(r.x, r.z, r.y, r.alturas, heightAt)),
    bases: plano.bases.map(b => pecasBase(b.x, b.z, b.y, heightAt)),
    quarteis: [],      // o acabamento de cada base: { pecas, luzes } (js/base-militar.js)
    ponte: pista ? pecasDaPonte(pista.ponte, heightAt) : [],
    paradas: pista ? paradasDe(pista, heightAt).pecas : [],
  };
  const relevo = (x0, x1, z0, z1) => relevoSob(heightAt, x0, x1, z0, z1);
  plano.bases.forEach((b, i) => pecas.quarteis.push(acabamentoDaBase({ cx: b.x, cz: b.z, y: b.y, relevo, muros: pecas.bases[i].filter(p => p.muro) })));
  pecas.torres.forEach((p, i) => solidas(p, `torre#${i}`));
  pecas.cabanas.forEach((p, i) => solidas(p, `cabana#${i}`));
  pecas.ruinas.forEach((p, i) => solidas(p, `ruína#${i}`));

  const { x: cx, z: cz, gy } = plano.cidade;
  const lotes = CityLayout.LOTS.map((lot, i) => lote(lot, i, cx, cz, gy));
  const interiores = [], lojas = [];
  for (const L of lotes) {
    add(caixaDaPeca(L.volume, { city: true }), `lote#${L.idx}`);
    if (!L.interior) continue;
    for (const s of L.interior.paredes) add(caixaDaPeca(s, { city: true }), `lote#${L.idx}/térreo`);
    /* a loja do térreo (js/mobilia-cidade.js): o piso é plano acima do relevo, e as três
       coberturas sobem com ele — ficam no lugar, 10 cm abaixo do piso como sempre ficaram */
    const piso = Mobilia.LOJAS[L.idx] ? Mobilia.pisoDoTerreo(heightAt, { bx: L.bx, bz: L.bz, gy, plan: L.interior.plan }) : null;
    if (piso) for (const c of L.interior.cobertura) c.y += piso.y - 0.1 - gy;
    for (const c of L.interior.cobertura) add(caixaDaPeca(c, { city: true }), `lote#${L.idx}/cobertura`);
    interiores.push({ lot: L.lot, idx: L.idx, bx: L.bx, bz: L.bz, gy, d: L.d, gfH: L.gfH, plan: L.interior.plan });
    if (!piso) continue;
    const loja = Mobilia.lojaDoTerreo({ idx: L.idx, bx: L.bx, bz: L.bz, gy, plan: L.interior.plan }, piso, L.interior.cobertura.map(c => caixaDaPeca(c)), heightAt);
    for (const b of loja.solidos) add(b, `lote#${L.idx}/${loja.nome}`);
    lojas.push(loja);
  }
  const casca = cascaNexus(cx, cz, gy);
  for (const b of casca) add(caixaDaPeca(b, { city: true }), 'nexus/casca');
  const nexus = interiorNexus(cx, cz, gy, pisoDoSaguao(heightAt, cx, cz, gy));
  for (const op of nexus.ops) {
    if (op.parede) add(op.parede, `nexus/${op.tipo}`);
    if (op.vao) add(op.vao, 'nexus/vao');   // bloqueio de corpo debaixo do lance
  }
  const acabamento = acabamentoDaCidade({ lotes, cx, cz, gy, towerTopY: nexus.info.towerTopY, heightAt });
  for (const b of acabamento.solidos) add(b, `acabamento/${b.acabamento}`);

  pecas.bases.forEach((p, i) => solidas(p, `base#${i}`));
  pecas.quarteis.forEach((q, i) => solidas(q.pecas, `base#${i}`));
  solidas(pecas.ponte, 'ponte');
  solidas(pecas.paradas, 'parada');

  /* o Morro do Vagalume, casa a casa: `rayHit` poda por blocos de 16 paredes seguidas */
  const favela = montadaDe(heightAt);
  if (favela) for (const p of favela.pecas) add(p, 'favela');

  const castelo = medirSitioCastelo({ center: plano.forte, heightAt });
  for (const w of paredesDoCastelo(castelo)) add(w, `castelo/${w.part}`);

  return {
    semente, plano, paredes, origens, pecas,
    cidade: { cx, cz, gy, lotes, casca, nexus, interiores, acabamento, lojas },
    castelo,
    escombros: escombrosDaCidade(cx, cz, gy, heightAt),
    cofre: paredeDoCofre(interiores, { x: cx, z: cz }),
  };
}

/* o que Structures.walls tem com a cidade DE PÉ, depois do boot inteiro
   (estruturas + castelo + cofre dos segredos) */
export function paredesDoJogo(mundo) {
  return mundo.cofre ? mundo.paredes.concat([mundo.cofre]) : mundo.paredes.slice();
}

/* ... e depois de city.destroy(): urbano sai (cofre junto), escombros entram */
export function paredesComCidadeDestruida(mundo) {
  return paredesDoJogo(mundo).filter(w => !w.city).concat(mundo.escombros);
}

/* ---------------- consulta: reta e corpo × paredes ----------------
   UMA conta para o jogo (js/structures.js), o servidor e os bots. A reta é slab test:
   distância até a primeira face à frente da origem, ou Infinity; a caixa onde ela nasce não
   conta (t0 = 0). Laje `noCollide` barra bala e não empurra corpo; guarda-corpo `noBullet`
   é o contrário.

   A lista vai para uma grade de 6 m no plano: a reta anda de célula em célula e para quando
   o que já achou está mais perto que a saída da célula, e o corpo lê uma célula só. O
   resultado é o de varrer a lista inteira, bit a bit (test/paredes-grade.test.js): a conta de
   cada parede é a mesma, e o corpo as visita na ordem da lista, porque é empurrado no meio
   do laço. Varrendo, as 2 700 caixas do Morro do Vagalume custavam a toda bala do mapa.

   A lista é VIVA (castelo, cofre, escombros da cidade): mudou o tamanho ou o último item, a
   grade é refeita na consulta seguinte; `invalidar()` força. */
const CELULA = 6, RENTE = 0.01, PARALELA = 1e-8;      // m; m de folga da reta; componente abaixo disso é zero
export function criarConsultaParedes(paredes) {
  let n = -1, ultima, alcance = 2.5;                  // alcance: o maior corpo até aqui (o helicóptero tem 2,3 m de raio)
  let vista = null, volta = 0, w, lado, nx, nz, gx, gz, fx, fz, balaDe, balas, corpoDe, corpos;      // célula c: balas[balaDe[c]] a balas[balaDe[c + 1] - 1]
  function montar() {
    n = paredes.length; ultima = paredes[n - 1]; w = new Float64Array(n * 6);
    gx = gz = Infinity; fx = fz = -Infinity;
    for (let i = 0, p = 0; i < n; i++, p += 6) {
      const b = paredes[i];
      w[p] = b.x0; w[p + 1] = b.x1; w[p + 2] = b.y0; w[p + 3] = b.y1; w[p + 4] = b.z0; w[p + 5] = b.z1;
      gx = Math.min(gx, b.x0 - alcance); fx = Math.max(fx, b.x1 + alcance); gz = Math.min(gz, b.z0 - alcance); fz = Math.max(fz, b.z1 + alcance);
    }
    lado = Math.max(CELULA, (fx - gx) / 256, (fz - gz) / 256);
    nx = n && Math.floor((fx - gx) / lado) + 1; nz = n && Math.floor((fz - gz) / lado) + 1;
    [balaDe, balas] = listar('noBullet', RENTE); [corpoDe, corpos] = listar('noCollide', alcance);
  }
  /* as paredes sem a marca `fora`, engordadas de `folga`, por célula e na ordem da lista */
  function listar(fora, folga) {
    const de = new Uint32Array(nx * nz + 1);
    const emCada = f => {
      for (let i = 0, p = 0; i < n; i++, p += 6) {
        if (paredes[i][fora]) continue;
        const a = Math.floor((w[p] - folga - gx) / lado), b = Math.floor((w[p + 1] + folga - gx) / lado), d = Math.floor((w[p + 5] + folga - gz) / lado);
        for (let j = Math.floor((w[p + 4] - folga - gz) / lado); j <= d; j++) for (let k = a; k <= b; k++) f(j * nx + k, p);
      }
    };
    emCada(c => { de[c + 1]++; });
    for (let c = 0; c < nx * nz; c++) de[c + 1] += de[c];
    const vaga = de.slice(), itens = new Uint32Array(de[nx * nz]);
    emCada((c, p) => { itens[vaga[c]++] = p; });
    return [de, itens];
  }
  const sincronizar = () => { if (n !== paredes.length || ultima !== paredes[n - 1]) montar(); };

  function reta(ox, oy, oz, dx, dy, dz, maxDist) {
    sincronizar();
    /* o trecho [entra, fim] da reta em cima da grade */
    let entra = 0, fim = maxDist, ta, tb;
    const paraX = Math.abs(dx) < PARALELA, paraY = Math.abs(dy) < PARALELA, paraZ = Math.abs(dz) < PARALELA;
    if (paraX) { if (ox < gx || ox > fx) return Infinity; }
    else { ta = (gx - ox) / dx; tb = (fx - ox) / dx; entra = Math.max(entra, Math.min(ta, tb)); fim = Math.min(fim, Math.max(ta, tb)); }
    if (paraZ) { if (oz < gz || oz > fz) return Infinity; }
    else { ta = (gz - oz) / dz; tb = (fz - oz) / dz; entra = Math.max(entra, Math.min(ta, tb)); fim = Math.min(fim, Math.max(ta, tb)); }
    if (!(entra <= fim)) return Infinity;
    let i = Math.max(0, Math.min(nx - 1, Math.floor((ox + dx * entra - gx) / lado))), j = Math.max(0, Math.min(nz - 1, Math.floor((oz + dz * entra - gz) / lado)));
    /* sx, sz: onde a reta cruza a próxima divisa da grade em cada eixo */
    let sx = paraX ? Infinity : (gx + (dx > 0 ? i + 1 : i) * lado - ox) / dx, sz = paraZ ? Infinity : (gz + (dz > 0 ? j + 1 : j) * lado - oz) / dz;
    let best = maxDist;
    for (;;) {
      const c = j * nx + i, sai = Math.min(sx, sz), k1 = balaDe[c + 1];
      let k = balaDe[c];
      if (k < k1) {
        /* a caixa do trecho nesta célula: a parede que não a toca sai sem divisão nenhuma */
        const ate = Math.min(sai, best), xa = ox + dx * entra, xb = ox + dx * ate, ya = oy + dy * entra, yb = oy + dy * ate, za = oz + dz * entra, zb = oz + dz * ate;
        const x0 = Math.min(xa, xb) - RENTE, x1 = Math.max(xa, xb) + RENTE, y0 = Math.min(ya, yb) - RENTE, y1 = Math.max(ya, yb) + RENTE, z0 = Math.min(za, zb) - RENTE, z1 = Math.max(za, zb) + RENTE;
        for (; k < k1; k++) {
          const p = balas[k];
          if (w[p + 2] > y1 || w[p + 3] < y0 || w[p] > x1 || w[p + 1] < x0 || w[p + 4] > z1 || w[p + 5] < z0) continue;
          let t0 = 0, t1 = best;
          if (paraX) { if (ox < w[p] || ox > w[p + 1]) continue; }
          else { ta = (w[p] - ox) / dx; tb = (w[p + 1] - ox) / dx; if (ta > tb) { const m = ta; ta = tb; tb = m; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) continue; }
          if (paraY) { if (oy < w[p + 2] || oy > w[p + 3]) continue; }
          else { ta = (w[p + 2] - oy) / dy; tb = (w[p + 3] - oy) / dy; if (ta > tb) { const m = ta; ta = tb; tb = m; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) continue; }
          if (paraZ) { if (oz < w[p + 4] || oz > w[p + 5]) continue; }
          else { ta = (w[p + 4] - oz) / dz; tb = (w[p + 5] - oz) / dz; if (ta > tb) { const m = ta; ta = tb; tb = m; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) continue; }
          if (t0 > 0 && t0 < best) best = t0;
        }
      }
      if (!(sai < best && sai < fim)) break;
      entra = sai;
      if (sx < sz) { i += dx > 0 ? 1 : -1; if (i < 0 || i >= nx) break; sx += lado / Math.abs(dx); }
      else { j += dz > 0 ? 1 : -1; if (j < 0 || j >= nz) break; sz += lado / Math.abs(dz); }
    }
    return best === maxDist ? Infinity : best;
  }
  const raio = (o, d, maxDist) => reta(o.x, o.y, o.z, d.x, d.y, d.z, maxDist);
  /* a reta a→b bate numa caixa antes de chegar em b */
  function segmentoBloqueado(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 1e-4) return false;
    const inv = 1 / len;
    return reta(a.x, a.y, a.z, dx * inv, dy * inv, dz * inv, len) < len;
  }

  /* empurra o corpo (círculo de raio r, dos pés à altura) para fora de UMA parede */
  function encostar(p, pos, r, altura) {
    if (pos.y + altura < w[p + 2] || pos.y >= w[p + 3] - 0.12) return false;      // pés no nível do topo: está PISANDO nela
    const x0 = w[p], x1 = w[p + 1], z0 = w[p + 4], z1 = w[p + 5];
    const px = Math.max(x0, Math.min(x1, pos.x)), pz = Math.max(z0, Math.min(z1, pos.z)), dx = pos.x - px, dz = pos.z - pz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) return false;
    if (d2 > 1e-6) { const d = Math.sqrt(d2); pos.x = px + dx / d * r; pos.z = pz + dz / d * r; }
    else if (Math.min(pos.x - x0, x1 - pos.x) < Math.min(pos.z - z0, z1 - pos.z)) pos.x = pos.x - x0 < x1 - pos.x ? x0 - r : x1 + r;
    else pos.z = pos.z - z0 < z1 - pos.z ? z0 - r : z1 + r;
    return true;
  }
  const celula = (x, z) => Math.floor((z - gz) / lado) * nx + Math.floor((x - gx) / lado);
  function empurrar(pos, r, altura) {
    if (r > alcance) { alcance = r; invalidar(); }
    sincronizar();
    let c = celula(pos.x, pos.z), k = corpoDe[c], fim = corpoDe[c + 1];
    for (; k < fim; k++) {
      const p = corpos[k];
      if (!encostar(p, pos, r, altura) || celula(pos.x, pos.z) === c) continue;
      c = celula(pos.x, pos.z); k = corpoDe[c]; fim = corpoDe[c + 1];      // mudou de célula: segue da parede seguinte
      while (k < fim && corpos[k] <= p) k++;
      k--;
    }
  }
  /* o ponto está dentro de alguma parede (de bala ou de corpo)? */
  function contem(o) {
    sincronizar();
    const c = celula(o.x, o.z);
    return dentro(o, balaDe[c], balaDe[c + 1], balas) || dentro(o, corpoDe[c], corpoDe[c + 1], corpos);
  }
  function dentro(o, k, fim, itens) {
    for (; k < fim; k++) { const p = itens[k]; if (o.x > w[p] && o.x < w[p + 1] && o.y > w[p + 2] && o.y < w[p + 3] && o.z > w[p + 4] && o.z < w[p + 5]) return true; }
    return false;
  }
  /* as paredes de corpo que tocam o retângulo, cada uma uma vez. `f` não pode chamar `emVolta`: a marca de quem já saiu é uma só */
  function emVolta(x0, x1, z0, z1, f) {
    sincronizar();
    if (!n) return;
    const cx = v => Math.max(0, Math.min(nx - 1, Math.floor((v - gx) / lado))), cz = v => Math.max(0, Math.min(nz - 1, Math.floor((v - gz) / lado)));
    const a = cx(x0), b = cx(x1), d = cz(z1);
    if (!vista || vista.length < n) vista = new Uint32Array(n);
    volta++;
    for (let j = cz(z0); j <= d; j++) for (let i = a, c = j * nx + a; i <= b; i++, c++) for (let k = corpoDe[c], fim = corpoDe[c + 1]; k < fim; k++) {
      const p = corpos[k], q = p / 6;
      if (vista[q] === volta || w[p] > x1 || w[p + 1] < x0 || w[p + 4] > z1 || w[p + 5] < z0) continue;
      vista[q] = volta; f(paredes[q]);
    }
  }
  function invalidar() { n = -1; }
  return { raio, segmentoBloqueado, empurrar, contem, emVolta, invalidar };
}
