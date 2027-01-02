//# allFunctionsCalledOnLoad
/* ================================================================
   O DISCO CAÍDO DO VISITANTE — puro (sem three), o MESMO no cliente, no
   servidor e nos bots.

   Antes o disco era só desenho: bala, foguete e corpo passavam por ele, e o
   lugar saía do `Math.random` seedado (que o Node não reconstrói). Agora:
     · o LUGAR sai de um sorteio PRÓPRIO da semente (`sitioDoDisco`), com a
       regra de sempre (deserto, acima da água, longe da cidade) e longe das
       construções e do vulcão. O js/alien.js continua gastando do stream o
       que gastava (contrato da ordem: inimigos e bichos vêm depois);
     · a FORMA é a que o js/alien.js desenha: o casco (esfera de raio 7
       achatada a 0,22 e inclinada 0,28 rad em Z), a cúpula (meia esfera de
       2,4) e o anel (toro de 5,6 por 0,25, 28 gomos, inclinado em X). A bala
       para nos TRIÂNGULOS desenhados, gerados aqui no layout de vértices do
       three (SphereGeometry 24 × 12, 16 × 10 e TorusGeometry 8 × 28), pelo
       Möller–Trumbore só na face de fora: a esfera exata passava 6 cm do
       desenho no meio de cada face (bala parando no ar), e a reta que nasce
       dentro (a granada que estoura encostada) sai sem ser barrada;
     · o CORPO pisa no topo do casco (`chao`) e bate onde ele sobe mais que o
       degrau, como na rocha do vulcão;
     · a VIDA: 3 foguetes no casco (`VIDA`, `danoNoDisco`). A carcaça fica
       com a mesma forma — o sólido não depende do estado, e quem está na
       partida (servidor, bots) não precisa saber se ele já explodiu.
   ================================================================ */
import { mulberry32, sementeNormalizada } from './paredes.js';
import { danoDaExplosao } from './explosivo.js';
import { FAVELA } from './favela.js';

export const SAL_DISCO = 0x0D15C0;
export const CASCO = { r: 7, achata: 0.22, inclina: 0.28, sobe: 0.8 };
export const CUPULA = { r: 2.4, sobe: 2.0, inclina: 0.28 };
export const ANEL = { r: 5.6, tubo: 0.25, gomos: 28, lados: 8, sobe: 1.1, inclina: Math.PI / 2 + 0.28 };

/* o lugar: a mesma regra do js/alien.js de antes, num sorteio só dele */
export function sitioDoDisco({ worldSeed, heightAt, biomeAt, WATER_LEVEL, CITY, VOLCANO = null, sitios = [] }) {
  const rand = mulberry32((sementeNormalizada(worldSeed) ^ SAL_DISCO) >>> 0);
  for (let i = 0; i < 400; i++) {
    const a = rand() * Math.PI * 2, r = 180 + rand() * 250;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!(biomeAt(x, z) < -0.3 && heightAt(x, z) > WATER_LEVEL + 1.5 && Math.hypot(x - CITY.x, z - CITY.z) > 110)) continue;
    if (VOLCANO && Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < (VOLCANO.r || 60) + 30) continue;
    if (sitios.some(s => Math.hypot(x - s.x, z - s.z) < (s.r || 0) + 20)) continue;
    if (x > FAVELA.EIXO.x - 140 && x < FAVELA.EIXO.x + 140 && z > FAVELA.Z0 - 60 && z < FAVELA.Z1 + 60) continue;   // o morro
    return { x, z };
  }
  return { x: 260, z: 260 };
}

/* os triângulos de uma SphereGeometry / TorusGeometry do three, na mesma
   ordem de vértices e de faces (CCW por fora) */
function esfera(r, w, h, thetaLen = Math.PI) {
  const g = [];
  for (let iy = 0; iy <= h; iy++) {
    const v = iy / h, linha = [];
    for (let ix = 0; ix <= w; ix++) {
      const u = ix / w;
      linha.push([-r * Math.cos(u * Math.PI * 2) * Math.sin(v * thetaLen), r * Math.cos(v * thetaLen), r * Math.sin(u * Math.PI * 2) * Math.sin(v * thetaLen)]);
    }
    g.push(linha);
  }
  const tris = [];
  for (let iy = 0; iy < h; iy++) for (let ix = 0; ix < w; ix++) {
    const a = g[iy][ix + 1], b = g[iy][ix], c = g[iy + 1][ix], d = g[iy + 1][ix + 1];
    if (iy !== 0) tris.push([a, b, d]);
    if (iy !== h - 1 || thetaLen < Math.PI) tris.push([b, c, d]);
  }
  return tris;
}
function toro(R, r, radial, tubular) {
  const vs = [];
  for (let j = 0; j <= radial; j++) for (let i = 0; i <= tubular; i++) {
    const u = i / tubular * Math.PI * 2, v = j / radial * Math.PI * 2;
    vs.push([(R + r * Math.cos(v)) * Math.cos(u), (R + r * Math.cos(v)) * Math.sin(u), r * Math.sin(v)]);
  }
  const tris = [];
  for (let j = 1; j <= radial; j++) for (let i = 1; i <= tubular; i++) {
    const a = vs[(tubular + 1) * j + i - 1], b = vs[(tubular + 1) * (j - 1) + i - 1], c = vs[(tubular + 1) * (j - 1) + i], d = vs[(tubular + 1) * j + i];
    tris.push([a, b, d], [b, c, d]);
  }
  return tris;
}
/* escala, rotação (Z ou X) e posição, como o Object3D do three compõe */
function colocar(tris, { escalaY = 1, rotZ = 0, rotX = 0, p }) {
  const cz = Math.cos(rotZ), sz = Math.sin(rotZ), cx = Math.cos(rotX), sx = Math.sin(rotX);
  const um = ([x, y, z]) => {
    y *= escalaY;
    let X = x * cz - y * sz, Y = x * sz + y * cz, Z = z;
    const Y2 = Y * cx - Z * sx, Z2 = Y * sx + Z * cx;
    return [X + p[0], Y2 + p[1], Z2 + p[2]];
  };
  const out = new Float64Array(tris.length * 9);
  tris.forEach((t, k) => { for (let v = 0; v < 3; v++) out.set(um(t[v]), k * 9 + v * 3); });
  return out;
}
function caixaDe(T) {
  const c = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) { c[k] = Math.min(c[k], T[i + k]); c[k + 3] = Math.max(c[k + 3], T[i + k]); }
  return c;
}

/* a forma montada num lugar: os triângulos de cada peça no mundo */
export function montarDisco(sitio, heightAt) {
  const sy = heightAt(sitio.x, sitio.z);
  const D = { x: sitio.x, z: sitio.z, sy,
    c: [sitio.x, sy + CASCO.sobe, sitio.z], cc: Math.cos(CASCO.inclina), sc: Math.sin(CASCO.inclina), pecas: [] };
  const pecas = [
    colocar(esfera(CASCO.r, 24, 12), { escalaY: CASCO.achata, rotZ: CASCO.inclina, p: D.c }),
    colocar(esfera(CUPULA.r, 16, 10, Math.PI / 2), { rotZ: CUPULA.inclina, p: [sitio.x, sy + CUPULA.sobe, sitio.z] }),
    colocar(toro(ANEL.r, ANEL.tubo, ANEL.lados, ANEL.gomos), { rotX: ANEL.inclina, p: [sitio.x, sy + ANEL.sobe, sitio.z] }),
  ];
  for (const T of pecas) D.pecas.push({ T, caixa: caixaDe(T) });
  const tudo = D.pecas.map(p => p.caixa);
  D.caixa = { x0: Math.min(...tudo.map(c => c[0])), y0: Math.min(...tudo.map(c => c[1])), z0: Math.min(...tudo.map(c => c[2])),
    x1: Math.max(...tudo.map(c => c[3])), y1: Math.max(...tudo.map(c => c[4])), z1: Math.max(...tudo.map(c => c[5])) };
  D.caixaA = [D.caixa.x0, D.caixa.y0, D.caixa.z0, D.caixa.x1, D.caixa.y1, D.caixa.z1];
  return D;
}

/* ponto do mundo -> espaço do casco (rotação inversa em Z, sem escala) */
function paraCasco(D, x, y, z, out) {
  const dx = x - D.c[0], dy = y - D.c[1], dz = z - D.c[2];
  out[0] = dx * D.cc + dy * D.sc; out[1] = -dx * D.sc + dy * D.cc; out[2] = dz;
  return out;
}
const _o = [0, 0, 0];

/* a reta passa pela caixa [x0, y0, z0, x1, y1, z1] antes de `max`? (sem alocar) */
function laje(o, d, lo, hi, faixa) {
  if (Math.abs(d) < 1e-12) return o >= lo && o <= hi;
  let a = (lo - o) / d, b = (hi - o) / d;
  if (a > b) { const s = a; a = b; b = s; }
  if (a > faixa[0]) faixa[0] = a;
  if (b < faixa[1]) faixa[1] = b;
  return faixa[0] <= faixa[1];
}
const _faixa = [0, 0];
function retaNaCaixa(c, ox, oy, oz, dx, dy, dz, max) {
  _faixa[0] = 0; _faixa[1] = max;
  return laje(ox, dx, c[0], c[3], _faixa) && laje(oy, dy, c[1], c[4], _faixa) && laje(oz, dz, c[2], c[5], _faixa);
}
/* Möller–Trumbore, só a face de FORA (det > 0 com o CCW do three) */
function retaNosTriangulos(T, ox, oy, oz, dx, dy, dz, max) {
  let best = max;
  for (let i = 0; i < T.length; i += 9) {
    const e1x = T[i + 3] - T[i], e1y = T[i + 4] - T[i + 1], e1z = T[i + 5] - T[i + 2];
    const e2x = T[i + 6] - T[i], e2y = T[i + 7] - T[i + 1], e2z = T[i + 8] - T[i + 2];
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (det < 1e-12) continue;
    const inv = 1 / det, sx = ox - T[i], sy = oy - T[i + 1], sz = oz - T[i + 2];
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (t >= 0 && t < best) best = t;
  }
  return best < max ? best : Infinity;
}

/* a reta (o, d unitário) até `max`: a distância do primeiro toque, ou Infinity */
export function retaNoDisco(D, ox, oy, oz, dx, dy, dz, max) {
  if (!D) return Infinity;
  if (!retaNaCaixa(D.caixaA, ox, oy, oz, dx, dy, dz, max)) return Infinity;
  let t = Infinity;
  for (const P of D.pecas) {
    if (!retaNaCaixa(P.caixa, ox, oy, oz, dx, dy, dz, Math.min(max, t))) continue;
    const g = retaNosTriangulos(P.T, ox, oy, oz, dx, dy, dz, Math.min(max, t));
    if (g < t) t = g;
  }
  return t;
}
export function segmentoNoDisco(D, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return false;
  return retaNoDisco(D, a.x, a.y, a.z, dx / len, dy / len, dz / len, len) < len;
}

/* o topo do disco em (x, z) — casco ou cúpula, o que está por cima —, ou
   -Infinity fora dele: onde o corpo pisa, e parede onde sobe mais que o degrau */
export function chaoDoDisco(D, x, z) {
  if (!D || x < D.caixa.x0 || x > D.caixa.x1 || z < D.caixa.z0 || z > D.caixa.z1) return -Infinity;
  const alto = D.caixa.y1 + 1;
  let t = Infinity;
  for (let k = 0; k < 2; k++) t = Math.min(t, retaNosTriangulos(D.pecas[k].T, x, alto, z, 0, -1, 0, alto - D.caixa.y0 + 1));
  return t === Infinity ? -Infinity : alto - t;
}

/* distância de um ponto ao casco, pela aproximação de campo de distância do
   elipsoide (Quilez: k0·(k0 − 1)/k1, exata na direção da normal e boa perto da
   superfície, que é onde a explosão decide); dentro, zero */
export function distanciaAoDisco(D, x, y, z) {
  paraCasco(D, x, y, z, _o);
  const rx = CASCO.r, ry = CASCO.r * CASCO.achata;
  const k0 = Math.hypot(_o[0] / rx, _o[1] / ry, _o[2] / rx);
  if (k0 <= 1) return 0;
  const k1 = Math.hypot(_o[0] / (rx * rx), _o[1] / (ry * ry), _o[2] / (rx * rx));
  return k0 * (k0 - 1) / k1;
}

/* VIDA: 3 foguetes no casco (130 cada encostado, 110 a 1,6 m). Granada e
   explosão de carro levam 30 %: a carcaça não sai de três granadas */
export const VIDA = 330;
export const PESO = { BAZUCA: 1, GRANADA: 0.3, VEICULO: 0.3, POSTO: 0.3 };
export function danoNoDisco(kind, d) {
  return danoDaExplosao({ kind, d, alvo: 'veiculo' }) * (PESO[kind] ?? 0.3);
}
