//# allFunctionsCalledOnLoad
/* terreno: funcao de altura compartilhada (fBm de simplex), plataformas,
   grade de obstaculos e nivel da agua — a UNICA fonte de verdade do chao.
   Factory: a permutacao do SimplexNoise consome Math.random, que precisa
   estar SEEDADO (multiplayer) antes — por isso nao roda no import. */
import { criarEstrada, sementeDoRuido } from './estrada.js';
import { criarFavela } from './favela.js';
import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';

/* O RAIO DA RODA CONTRA O RELEVO. O cannon-es pula a célula cuja caixa o raio não
   toca, e monta a caixa só com dois cantos dela (o de baixo e o oposto): com o
   chão mais alto ou mais baixo nos outros dois, a caixa sai torta e o raio passa
   direto. Uma roda em 16 ficava sem chão (2 561 de 40 000 raios), e um buggy
   parado num desses pontos tombava 26° e não saía. Aqui a caixa tem os quatro. */
export function acertarCaixaDaCelula(hf) {
  hf.getAabbAtIndex = function (i, j, caixa) {
    const d = this.data, e = this.elementSize, a = d[i][j], b = d[i + 1][j], c = d[i][j + 1], f = d[i + 1][j + 1];
    // 1 m para baixo: a roda que já entrou um pouco no chão ainda acha a célula
    caixa.lowerBound.set(i * e, j * e, Math.min(a, b, c, f) - 1);
    caixa.upperBound.set((i + 1) * e, (j + 1) * e, Math.max(a, b, c, f));
  };
  return hf;
}

export function createTerrain(deps) {
  const { lerp, clamp } = deps;
const simplex = new SimplexNoise();
function fbm(x, z, oct, freq, amp, lac = 2.0, gain = 0.5) {
  let s = 0, f = freq, a = amp;
  for (let i = 0; i < oct; i++) { s += simplex.noise(x * f, z * f) * a; f *= lac; a *= gain; }
  return s;
}
const WATER_LEVEL = -5;
const CITY = { x: -340, z: 130 }; // distrito urbano (terreno aplainado)
/* VULCÃO no canto NE: montanha caminhável com poço de lava na cratera.
   O terreno segue um heightmap 2D rasterizado do próprio GLB (envelope
   superior dos triângulos por célula, pluma de erupção excluída) — o
   player sobe a encosta real do modelo em qualquer direção e pode cair
   na garganta da cratera, onde a lava queima. `lavaY` = teto do poço. */
const VOLCANO = { x: 420, z: -420, r: 114, baseY: 4, h: 0, lavaX: 422, lavaZ: -418.3, lavaR: 10, lavaY: 0 };
// bbox do modelo (unidades do GLB) — mesma referência usada no bake e no js/volcano.js
const VMODEL = { minX: -0.3601353, maxX: 0.4000860, minZ: -0.3202147, maxZ: 0.3189762, h: 0.2921 };
const VS = (VOLCANO.r * 2) / (VMODEL.maxX - VMODEL.minX); // escala mundo/modelo (~300x)
VOLCANO.h = VMODEL.h * VS;                                 // ~87.6 m de rocha
VOLCANO.lavaY = VOLCANO.baseY + VOLCANO.h * 0.5;           // abaixo disso, dentro da boca, é lava
const VN = 56, VBASE = 0.006; // grade NxN; fração de altura da saia do modelo
const VMAP = Uint8Array.from(atob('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'), ch => ch.charCodeAt(0));
const VOX = VOLCANO.x - VOLCANO.r;                         // origem da grade no mundo
const VOZ = VOLCANO.z - ((VMODEL.maxZ - VMODEL.minZ) / 2) * VS;
const VCX = (VMODEL.maxX - VMODEL.minX) * VS / (VN - 1);   // célula (m) em x/z
const VCZ = (VMODEL.maxZ - VMODEL.minZ) * VS / (VN - 1);
function volcanoHeightMap(x, z) {
  const fx = (x - VOX) / VCX, fz = (z - VOZ) / VCZ;
  if (fx < 0 || fz < 0 || fx > VN - 1 || fz > VN - 1) return VOLCANO.baseY;
  const i = Math.min(fx | 0, VN - 2), j = Math.min(fz | 0, VN - 2);
  const tx = fx - i, tz = fz - j, r0 = j * VN + i, r1 = r0 + VN;
  const a = VMAP[r0] + (VMAP[r0 + 1] - VMAP[r0]) * tx;
  const b = VMAP[r1] + (VMAP[r1 + 1] - VMAP[r1]) * tx;
  return VOLCANO.baseY + ((a + (b - a) * tz) / 255 - VBASE) * VOLCANO.h;
}
function relevoNatural(x, z) {
  let h = fbm(x, z, 4, 0.0042, 9.5);          // colinas largas
  // detalhe médio: 2 oitavas (λ ~62/31 m). A 3ª oitava (λ ~15 m, ±0.5 m)
  // criava cristas mais curtas que o entre-eixos: rodas dianteiras perdiam
  // o raycast no topo e o carro encalhava com acelerador — medido em
  // test/car-terrain-traversal (telemetria por roda). Colinas/biomas intactos.
  h += fbm(x + 310, z - 170, 2, 0.016, 2.1);
  h += Math.max(0, fbm(x - 800, z + 530, 2, 0.0021, 14)) * 1.25; // morros ocasionais
  // platô gramado na área de spawn (acampamento inicial / carro)
  const d0 = Math.hypot(x, z);
  const flat = THREE.MathUtils.smoothstep(d0, 12, 70);
  h = lerp(2.4, h, 0.1 + 0.9 * flat);
  // platô da cidade: plano até passar da ponta da avenida (64 m). Com os 5 % de relevo que sobravam nele a
  // rua, que é uma laje só, ficava até 0,8 m acima do chão de um lado e enterrada do outro
  const dc = Math.hypot(x - CITY.x, z - CITY.z);
  if (dc < 130) {
    const cf = THREE.MathUtils.smoothstep(dc, 62, 125);
    h = lerp(3.2, h, (0.05 + 0.95 * cf) * THREE.MathUtils.smoothstep(dc, 64, 84));
  }
  // vulcão domina o terreno; a saia mistura de volta nas colinas
  const dv = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  if (dv < VOLCANO.r * 1.2) {
    const vf = THREE.MathUtils.smoothstep(dv, VOLCANO.r * 0.9, VOLCANO.r * 1.2);
    h = lerp(Math.max(h, volcanoHeightMap(x, z)), h, vf);
  }
  return h;
}
/* A ESTRADA MOLDA O RELEVO (js/estrada.js): corte, aterro, a serra do leste e o
   lago do norte entram aqui, antes da grade, e por isso a malha, a roda, o pé, a
   bala, o servidor e os bots pisam na mesma pista. A semente dela sai da
   permutação do simplex: nada consome o Math.random. */
const estrada = criarEstrada({ natural: relevoNatural, semente: sementeDoRuido(simplex), WATER_LEVEL, CITY });
/* e o MORRO DO VAGALUME (js/favela.js) entra por cima dela, a leste da curva: a
   pista ali fica como estava. */
const favela = criarFavela({ base: estrada.altura, pista: estrada });
for (const r of favela.nus) estrada.nu(r.x0, r.x1, r.z0, r.z1);
const heightAnalytic = favela.altura;
/* Grade CANÔNICA do terreno: as MESMAS (SEGS+1)² amostras alimentam a malha
   visual, o CANNON.Heightfield e heightAt() — que interpola o TRIÂNGULO REAL
   da célula (diagonal b–d do PlaneGeometry, a mesma do Cannon). É construída
   UMA vez, ANTES de qualquer consumidor, e nunca troca de semântica: física,
   render e consultas descrevem exatamente a mesma superfície.
   (Também é ~20x mais rápida que a analítica; a GERAÇÃO do mundo continua
   usando a analítica na ordem original — determinismo multiplayer intacto.) */
let S = null; // { n, half, cell, data: Float32Array }
function buildHeightGrid(worldSize, segs = Math.round(worldSize / 5)) {
  if (S) return; // imutável: reconstruir mudaria a semântica no meio do jogo
  const n = segs + 1, half = worldSize / 2, cell = worldSize / segs;
  const data = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++)
      data[j * n + i] = heightAnalytic(-half + i * cell, -half + j * cell);
  S = { n, half, cell, data };
}
function sampleAt(i, j) { return S.data[j * S.n + i]; }
/* localiza a célula e preenche os 4 cantos + coords locais (tx,tz).
   Buffer ÚNICO reaproveitado: `heightAt` é chamada dezenas a centenas de
   vezes por frame (chão, IA de todo bicho, grama, granada, e cada aresta
   de grade que o raio de uma bala cruza) e um objeto literal aqui virava lixo de GC
   na mesma cadência. Os dois consumidores (heightAt/geometricNormalAt)
   leem e devolvem no mesmo tick, sem reentrância. */
const _cell = { tx: 0, tz: 0, ha: 0, hd: 0, hb: 0, hc: 0 };
function cellAt(x, z) {
  const fx = (x + S.half) / S.cell, fz = (z + S.half) / S.cell;
  const i = Math.min(fx | 0, S.n - 2), j = Math.min(fz | 0, S.n - 2);
  const r0 = j * S.n + i;
  _cell.tx = fx - i; _cell.tz = fz - j;
  _cell.ha = S.data[r0]; _cell.hd = S.data[r0 + 1];
  _cell.hb = S.data[r0 + S.n]; _cell.hc = S.data[r0 + S.n + 1];
  return _cell;
}
function heightAt(x, z) {
  if (!S || x < -S.half || x >= S.half || z < -S.half || z >= S.half)
    return heightAnalytic(x, z);
  const c = cellAt(x, z);
  // diagonal b–d (mesma do PlaneGeometry): tri(a,b,d) se tx+tz≤1, senão tri(b,c,d)
  return (c.tx + c.tz <= 1)
    ? c.ha + (c.hd - c.ha) * c.tx + (c.hb - c.ha) * c.tz
    : c.hc + (c.hb - c.hc) * (1 - c.tx) + (c.hd - c.hc) * (1 - c.tz);
}
heightAt.pista = estrada;   // quem recebe o relevo recebe a pista (pistaDoRelevo)
heightAt.favela = favela;
/* o relevo SEM a favela, na mesma grade: quem sorteia coisas pelo mapa decide por
   ele, ou a sorte do mundo inteiro andaria por causa do morro (as flores) */
heightAt.antesDaFavela = (x, z) => {
  if (!favela.dentro(x, z, favela.FAVELA.MARGEM + 6)) return heightAt(x, z);
  const { cell, half } = S, i = Math.floor((x + half) / cell), j = Math.floor((z + half) / cell);
  const u = (x + half) / cell - i, v = (z + half) / cell - j, h = (a, b) => Math.fround(estrada.altura(-half + a * cell, -half + b * cell));
  return u + v <= 1
    ? h(i, j) + (h(i + 1, j) - h(i, j)) * u + (h(i, j + 1) - h(i, j)) * v
    : h(i + 1, j + 1) + (h(i, j + 1) - h(i + 1, j + 1)) * (1 - u) + (h(i + 1, j) - h(i + 1, j + 1)) * (1 - v);
};
/* RETA × RELEVO, EXATA: a distância em que a reta (origem o, versor d) ENTRA
   no relevo desenhado até `lim`, ou Infinity. O relevo é a grade canônica —
   plano por triângulo —, então ao longo da reta, entre dois cruzamentos de
   aresta (linhas de x, de z e a diagonal b–d, x + z inteiro em coordenada de
   grade), a altura da reta menos a do chão é LINEAR: basta o sinal nas pontas
   de cada trecho, e a entrada sai por interpolação. A marcha de 1,6 m que
   isto substitui pulava a crista desenhada que a reta raspa (laudo a9a4ffd,
   §4.3: 28 pares com a tela tampando e a bala passando) e não olhava o chão
   em trecho menor que um passo (o segmento da bala lenta por quadro).
   Origem ENTERRADA (a granada no chão): tem até 1 m para sair; não saiu,
   barra em 0 — como a marcha, cuja 1ª amostra (1,6 m) já barrava. */
const ENTERRADA_M = 1.0;
function retaNoRelevo(ox, oy, oz, dx, dy, dz, lim) {
  if (!(lim > 0)) return Infinity;
  if (!Number.isFinite(lim)) lim = 1000;
  const acima = t => oy + dy * t - heightAt(ox + dx * t, oz + dz * t);
  const ex = ox + dx * lim, ez = oz + dz * lim;
  if (!S || Math.min(ox, oz, ex, ez) < -S.half || Math.max(ox, oz, ex, ez) >= S.half) {
    // fora da grade (borda do mundo): o relevo é analítico, a marcha fina
    for (let t = 0.5; t < lim + 0.5; t += 0.5) {
      const tt = Math.min(t, lim);
      if (acima(tt) < 0) return Math.max(0, tt - 0.25);
    }
    return Infinity;
  }
  const inv = 1 / S.cell;
  const ax = (ox + S.half) * inv, az = (oz + S.half) * inv, kx = dx * inv, kz = dz * inv;
  // próxima linha de cada família: t em que a coordenada cruza um inteiro
  const prox = (a, k, t) => {
    if (Math.abs(k) < 1e-12) return Infinity;
    const v = a + k * t;
    const n = k > 0 ? Math.floor(v + 1e-9) + 1 : Math.ceil(v - 1e-9) - 1;
    return (n - a) / k;
  };
  let t0 = 0, f0 = acima(0), enterrada = f0 < 0;
  let tx = prox(ax, kx, 0), tz = prox(az, kz, 0), ts = prox(ax + az, kx + kz, 0);
  for (;;) {
    let t1 = Math.min(tx, tz, ts, lim);
    if (t1 <= t0) t1 = Math.min(lim, t0 + 1e-6);
    const f1 = acima(t1);
    if (enterrada) {
      if (f1 >= 0) enterrada = false;
      else if (t1 >= ENTERRADA_M) return 0;
    } else if (f1 < 0) {
      return t0 + (t1 - t0) * (f0 / (f0 - f1));
    }
    if (t1 >= lim) return Infinity;
    if (t1 >= tx) tx = prox(ax, kx, t1);
    if (t1 >= tz) tz = prox(az, kz, t1);
    if (t1 >= ts) ts = prox(ax + az, kx + kz, t1);
    t0 = t1; f0 = f1;
  }
}
/* normal GEOMÉTRICA do triângulo real (física/dirigibilidade). A visual
   suavizada continua em terrainNormal() — são propositalmente diferentes. */
function geometricNormalAt(x, z, out) {
  if (!S || x < -S.half || x >= S.half || z < -S.half || z >= S.half) {
    // fora da grade: gradiente analítico central (borda do mundo)
    const e = 0.6;
    const dx = heightAnalytic(x + e, z) - heightAnalytic(x - e, z);
    const dz = heightAnalytic(x, z + e) - heightAnalytic(x, z - e);
    const l = Math.hypot(dx / (2 * e), 1, dz / (2 * e));
    return out.set(-dx / (2 * e) / l, 1 / l, -dz / (2 * e) / l);
  }
  const c = cellAt(x, z);
  // gradiente constante por triângulo: dh/dx e dh/dz do plano
  let gx, gz;
  if (c.tx + c.tz <= 1) { gx = (c.hd - c.ha) / S.cell; gz = (c.hb - c.ha) / S.cell; }
  else { gx = (c.hc - c.hb) / S.cell; gz = (c.hc - c.hd) / S.cell; }
  const l = Math.hypot(gx, 1, gz);
  return out.set(-gx / l, 1 / l, -gz / l);
}
const _gn = { x: 0, y: 1, z: 0, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; } };
function slopeDegreesAt(x, z) {
  geometricNormalAt(x, z, _gn);
  return Math.acos(Math.min(1, _gn.y)) * 180 / Math.PI;
}
/* contrato único de consulta da superfície (biomas entram via setBiomes) */
let biomesClassify = null;
function setBiomes(fn) { biomesClassify = fn; }
function surfaceAt(x, z) {
  const height = heightAt(x, z);
  const slopeDegrees = slopeDegreesAt(x, z);
  const out = {
    height, slopeDegrees,
    waterDepth: Math.max(0, WATER_LEVEL - height),
    biomeId: 'prairie', biomeWeights: null, surfaceType: 'terrain',
    driveable: height > WATER_LEVEL && slopeDegrees <= 20,
    vegetationFactor: height > WATER_LEVEL + 0.25 ? 1 : 0,
  };
  if (biomesClassify) {
    const b = biomesClassify(x, z, out);
    out.biomeId = b.id; out.biomeWeights = b.weights;
    out.surfaceType = b.surfaceType; out.vegetationFactor = b.vegetationFactor;
    out.driveable = out.driveable && b.driveable;
    out.beiraK = b.beiraK;                            // chão batido: a beira da pista e as paradas (js/pisos.js)
    out.desertK = b.desertK; out.forestK = b.forestK; // curvas cruas p/ grama/cores
  }
  const pista = estrada.em(x, z);
  if (pista && pista.d <= estrada.PISTA.MEIA) { out.surfaceType = 'asfalto'; out.vegetationFactor = 0; }
  return out;
}
/* plataformas pisáveis (andares e rampas de prédios) além do terreno */
const platforms = []; // {x0,x1,z0,z1,y} | rampa linear ou com heightAt(coordenada) | superficie(x, z)
/* GRADE DE 8 m sobre a lista. `groundAt` roda dezenas de vezes por quadro
   (jogador, soldado, bicho, projétil) e varria TODOS os pisos do mundo: 167
   custam 2 a 2,4 µs por consulta, e mais 250 lajes levam a 4,7. Pela célula são
   0,17 µs com qualquer total, e a resposta é a mesma, ponto a ponto
   (test/chao-em-grade.test.js). A lista continua um array cru, em que cidade,
   castelo e vulcão põem e tiram pisos; a grade se refaz quando muda o TAMANHO ou
   o ÚLTIMO item. Contrato: piso publicado não se altera — tira um e põe outro. */
const PISO_CELL = 8, SEM_PISO = [];
let pisosPorCelula = new Map(), pisosN = -1, pisoUltimo = null;
function indexarPisos() {
  pisosPorCelula = new Map(); pisosN = platforms.length; pisoUltimo = platforms[pisosN - 1];
  for (const p of platforms)
    for (let i = Math.floor(p.x0 / PISO_CELL); i <= Math.floor(p.x1 / PISO_CELL); i++)
      for (let j = Math.floor(p.z0 / PISO_CELL); j <= Math.floor(p.z1 / PISO_CELL); j++) {
        const k = gkey(i, j), l = pisosPorCelula.get(k);
        if (l) l.push(p); else pisosPorCelula.set(k, [p]);
      }
}
function groundAt(x, z, curY) {
  let g = heightAt(x, z);
  if (platforms.length !== pisosN || platforms[pisosN - 1] !== pisoUltimo) indexarPisos();
  for (const p of pisosPorCelula.get(gkey(Math.floor(x / PISO_CELL), Math.floor(z / PISO_CELL))) || SEM_PISO) {
    if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
    let top = p.y;
    if (typeof p.superficie === 'function') {
      // superfície de altura por (x, z) — a rocha desenhada do vulcão
      top = p.superficie(x, z);
      if (!(top > -Infinity)) continue;
    } else if (p.ramp) {
      if (typeof p.heightAt === 'function') {
        top = p.heightAt(p.axis === 'x' ? x : z);
      } else {
        const k = p.axis === 'x'
          ? (x - p.x0) / (p.x1 - p.x0)
          : (z - p.z0) / (p.z1 - p.z0);
        top = lerp(p.y0, p.y1, clamp(k, 0, 1));
      }
    }
    if (top > g && top <= curY + 0.65) g = top;
  }
  return g;
}
function slopeAt(x, z, relevo = heightAt) {
  const e = 0.6;
  const dx = relevo(x + e, z) - relevo(x - e, z);
  const dz = relevo(x, z + e) - relevo(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}
function terrainNormal(x, z, out) {
  const e = 0.6;
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return out.set(-dx / (2 * e), 1, -dz / (2 * e)).normalize();
}
/* biomas: < -0.2 deserto | > 0.34 floresta | meio: pradaria */
function biomeAt(x, z) {
  return simplex.noise(x * 0.0016 + 41.7, z * 0.0016 - 12.3);
}



/* colisores círculo (árvores/pedras/cactos) num hash espacial.
   Chave NUMÉRICA (não string): `obstaclesNear` é chamada 1× por bicho por
   frame E 1× por passo do raio de cada bala — a versão com template
   literal produzia 9 strings por chamada só pra consultar o Map. */
const obstacleGrid = new Map(); // hash espacial p/ colisão do player
const OBST_CELL = 16;
const GKEY_BIAS = 4096; // |coordenada| < 65 km cabe sem colisão de chave
const gkey = (gx, gz) => (gx + GKEY_BIAS) * 8192 + (gz + GKEY_BIAS);
/* vizinhança 3×3 já mesclada, por célula. Em regime (bicho parado na mesma
   célula, bala marchando pelo mesmo quadrante) a consulta devolve a lista
   pronta: zero array e zero string por frame. */
const nearCache = new Map();
function addObstacle(x, z, r, meta) {
  const k = gkey(Math.floor(x / OBST_CELL), Math.floor(z / OBST_CELL));
  if (!obstacleGrid.has(k)) obstacleGrid.set(k, []);
  // meta opcional: { category, sourceId } — diagnóstico da matriz de colisão
  obstacleGrid.get(k).push(meta ? { x, z, r, ...meta } : { x, z, r });
  nearCache.clear(); // vizinhança mudou: as listas mescladas envelheceram
}
function obstaclesNear(x, z) {
  const gx = Math.floor(x / OBST_CELL), gz = Math.floor(z / OBST_CELL);
  const k = gkey(gx, gz);
  const hit = nearCache.get(k);
  if (hit) return hit;
  const out = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const c = obstacleGrid.get(gkey(gx + i, gz + j));
    if (c) for (const o of c) out.push(o);
  }
  // o jogador anda; o mapa de células visitadas não pode crescer sem fim
  if (nearCache.size > 4096) nearCache.clear();
  nearCache.set(k, out);
  return out;
}
  return { simplex, fbm, heightAt, retaNoRelevo, heightAnalytic, buildHeightGrid, groundAt,
    slopeAt, terrainNormal, biomeAt,
    sampleAt, geometricNormalAt, slopeDegreesAt, surfaceAt, setBiomes,
    platforms, WATER_LEVEL, addObstacle, obstaclesNear, CITY, VOLCANO, estrada };
}
