/* ================================================================
   A PELE DA FAVELA: um material só para o morro inteiro.

   Cada vértice diz o que é (`aPele`: pele, semente, brilho, bandeiras) e o
   shader acha o resto pela posição no mundo, como a pele da cidade
   (js/urbano.js). Três texturas, todas pintadas em código no boot:

     - `pilha`: 16 peles de 2 × 2 m, uma camada cada. R é o claro-escuro, G diz
       onde vale a tinta do vértice e onde aparece o que há por baixo (junta,
       reboco, ferrugem), BA é a inclinação da superfície. Uma leitura dá cor E
       relevo, e o mipmap apaga os dois juntos ao longe, sem cintilar.
     - `atlas`: o que tem desenho próprio (janela, porta, letreiro, mural,
       pichação). O alfa é o que brilha à noite, ou o que a tinta cobre.
     - `luzes`: o chão do morro visto de cima, com a luz de cada poste e
       lâmpada já espalhada e parada nas paredes (`mapaDeLuz`). À noite o beco
       tem poça de luz sem NENHUMA luz do three na cena: luz nova recompila
       todos os shaders do jogo (test/luzes-sem-recompilar).

   Custo por pixel: duas leituras de dia, três à noite.
   ================================================================ */
import { ruidoDoSolo, LADO_RUIDO } from './solo.js';

export const PELE = Object.freeze({
  LISO: 0, TIJOLO: 1, PINTURA: 2, CONCRETO: 3, ZINCO: 4, AZULEJO: 5, CIMENTO: 6, MADEIRA: 7,
  PEDRA: 8, XADREZ: 9, FIBRO: 10, LAJE: 11, LISTRA: 12, FOLHA: 13, TERRA: 14, TIJOLO_PINTADO: 15,
  JANELA: 16, LETREIRO: 17, PORTA: 18, AGUA: 19, FOGO: 20,
  SOBRE: 32,                                    // somado a uma pele: o atlas por cima dela (mural, pichação)
});
/* bandeiras de `aPele.w`: rente = desenho colado noutra face (ganha dela no z);
   dentro = recebe a luz da casa, não a da rua; sempre = brilha de dia também */
export const TRACO = Object.freeze({ RENTE: 1, GIRA: 2, METAL: 4, POLIDO: 8, VENTO: 16, SEMPRE: 32, PISCA: 64, DENTRO: 128 });

const LADO = 256, METROS = 2, TAU = Math.PI * 2;
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sorteio = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const acaso = (i, j, k = 0) => { let h = Math.imul(i + 71, 374761393) ^ Math.imul(j + 13, 668265263) ^ Math.imul(k + 5, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

/* manchas que se repetem na borda da telha: soma de ruído de grade, 0 a 1 */
function manchas(rng, periodo, oitavas) {
  const out = new Float32Array(LADO * LADO), I = new Int32Array(LADO), J = new Int32Array(LADO), T = new Float64Array(LADO);
  for (let o = 0, P = periodo, a = 1; o < oitavas; o++, P *= 2, a *= 0.5) {
    const g = new Float32Array(P * P); for (let k = 0; k < g.length; k++) g[k] = rng();
    for (let x = 0; x < LADO; x++) { const f = x * P / LADO; I[x] = Math.floor(f); J[x] = (I[x] + 1) % P; T[x] = suave(0, 1, f - I[x]); }
    for (let y = 0, k = 0; y < LADO; y++) {
      const a0 = I[y] * P, a1 = J[y] * P, ty = T[y];
      for (let x = 0; x < LADO; x++, k++) {
        const i = I[x], i1 = J[x], p = g[a0 + i] + (g[a0 + i1] - g[a0 + i]) * T[x], q = g[a1 + i] + (g[a1 + i1] - g[a1 + i]) * T[x];
        out[k] += a * (p + (q - p) * ty);
      }
    }
  }
  let mn = Infinity, mx = -Infinity;
  for (const v of out) { if (v < mn) mn = v; if (v > mx) mx = v; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn);
  return out;
}

/* pedras: distância até a divisa entre as duas células mais próximas, e quem é a dona */
function celulas(n, semente) {
  const div = new Float32Array(LADO * LADO), dona = new Float32Array(LADO * LADO), M = n + 2, X = new Float64Array(M * M), Y = new Float64Array(M * M), quem = new Float64Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = (i - 1 + n) % n, b = (j - 1 + n) % n, k = j * M + i; X[k] = i - 0.85 + 0.7 * acaso(a, b, semente); Y[k] = j - 0.85 + 0.7 * acaso(a, b, semente + 1); quem[k] = acaso(a, b, semente + 2); }
  for (let y = 0, q = 0; y < LADO; y++) for (let x = 0; x < LADO; x++, q++) {
    const u = x * n / LADO, v = y * n / LADO, k0 = Math.floor(v) * M + Math.floor(u);
    let d1 = 81, d2 = 81, id = 0;
    for (let j = k0; j <= k0 + 2 * M; j += M) for (let k = j; k < j + 3; k++) {
      const dx = X[k] - u, dy = Y[k] - v, d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; id = k; } else if (d < d2) d2 = d;
    }
    div[q] = Math.sqrt(d2) - Math.sqrt(d1); dona[q] = quem[id];
  }
  return { div, dona };
}

/* As 16 peles. Cada uma dá a `sai` a altura, o claro-escuro e a tinta do ponto; `fundo`
   é a altura do relevo em metros e entra na inclinação. */
let alto = 0, claro = 0, tinta = 0;
const sai = (a, c, t) => { alto = a; claro = c; tinta = t; };
function* peles() {
  const rng = sorteio(0x7A6A1), larga = manchas(rng, 3, 5); yield; const media = manchas(rng, 9, 4); yield; const fina = manchas(rng, 64, 2), outra = manchas(rng, 4, 5); yield;
  const pedras = celulas(5, 11); yield; const folhas = celulas(24, 23); yield; const trincas = celulas(3, 37); yield;
  const tijolo = (x, y, pintado) => {
    const v = y * 10 / LADO, lin = Math.floor(v), u = x * 7 / LADO + (lin & 1) * 0.5, col = Math.floor(u) % 7, fu = u - Math.floor(u), fv = v - lin, q = y * LADO + x;
    const d = Math.min(Math.min(fu, 1 - fu) * 0.2857, Math.min(fv, 1 - fv) * 0.2), k = suave(0.005 + 0.007 * media[q], 0.013 + 0.007 * media[q], d);
    const id = acaso(col, lin, 3), risco = 0.5 + 0.5 * Math.cos(fv * 7 * TAU), massa = suave(0.62, 0.74, larga[q]);
    if (pintado) return sai(k * 0.7 + 0.1 * fina[q], k > 0.5 ? 0.99 + 0.07 * (id - 0.5) : 0.86, 1);
    return sai(k * (0.65 + 0.12 * risco) * (1 - 0.5 * massa), k * (0.80 + 0.42 * id) * (id > 0.92 ? 0.7 : 1) * (0.92 + 0.12 * risco) + (1 - k) * (0.85 + 0.3 * fina[q]), k * (1 - 0.75 * massa * suave(0.3, 0.7, fina[q])));
  };
  const onda = (x, n) => 0.5 + 0.5 * Math.cos(x * n / LADO * TAU);
  const F = [];
  F[PELE.LISO] = [0, (x, y, q) => sai(0, 0.97 + 0.06 * media[q], 1)];
  F[PELE.TIJOLO] = [0.012, (x, y) => tijolo(x, y, false)];
  F[PELE.TIJOLO_PINTADO] = [0.007, (x, y) => tijolo(x, y, true)];
  // G é a altura da casca de tinta: quem decide onde ela caiu é o shader, casa por casa
  F[PELE.PINTURA] = [0.004, (x, y, q) => sai(0.6 * media[q] + 0.4 * fina[q], 0.93 + 0.14 * fina[q], 0.62 * larga[q] + 0.38 * media[q])];
  F[PELE.CONCRETO] = [0.006, (x, y, q) => {
    const f = y * 5 / LADO, tabua = Math.abs(f - Math.round(f)) < 0.02 && media[q] > 0.4 ? 1 : 0, furo = fina[q] > 0.9 ? 1 : 0;
    return sai(0.8 - 0.25 * tabua - 0.4 * furo + 0.3 * media[q], (0.82 + 0.34 * outra[q] + 0.06 * (acaso(0, Math.floor(f), 9) - 0.5)) * (1 - 0.12 * tabua - 0.2 * furo), 1 - 0.55 * suave(0.62, 0.9, larga[q]));
  }];
  F[PELE.ZINCO] = [0.016, (x, y, q) => {
    const w = onda(x, 26), emenda = y % 128 < 3 ? 1 : 0, sujo = suave(0.5, 0.72, 0.72 * larga[q] + 0.28 * fina[q] + (y % 128 < 40 ? 0.12 * (1 - (y % 128) / 40) : 0));
    return sai(w, (0.70 + 0.42 * w) * (1 - 0.35 * emenda) * (0.9 + 0.2 * media[q]), 1 - sujo);
  }];
  F[PELE.AZULEJO] = [0.004, (x, y, q) => {
    const u = x * 14 / LADO, v = y * 14 / LADO, i = Math.floor(u), j = Math.floor(v), d = Math.min(u - i, i + 1 - u, v - j, j + 1 - v), id = acaso(i, j, 17), k = id > 0.985 ? 0 : suave(0.03, 0.08, d);
    return sai(k, k * (0.92 + 0.14 * id) + (1 - k) * (0.9 + 0.2 * fina[q]), k);
  }];
  F[PELE.CIMENTO] = [0.006, (x, y, q) => {
    const racha = (1 - suave(0.004, 0.014, trincas.div[q])) * suave(0.5, 0.75, outra[q]);
    return sai(0.6 * media[q] + 0.4 * fina[q] - racha, (0.80 + 0.22 * outra[q] + 0.16 * fina[q]) * (1 - 0.4 * racha), 1 - 0.38 * suave(0.55, 0.95, larga[q]));
  }];
  F[PELE.MADEIRA] = [0.006, (x, y, q) => {
    const u = x * 10 / LADO, i = Math.floor(u), f = Math.min(u - i, i + 1 - u), k = suave(0.02, 0.06, f), id = acaso(i, 4, 7), veio = media[((y >> 3) * LADO + ((x * 5) & 255)) % (LADO * LADO)];
    return sai(k * 0.8 + 0.2 * veio, (0.66 + 0.4 * id) * (0.82 + 0.36 * veio), k);
  }];
  F[PELE.PEDRA] = [0.02, (x, y, q) => { const k = suave(0.05, 0.16, pedras.div[q]); return sai(k * (0.7 + 0.3 * media[q]), k * (0.66 + 0.6 * pedras.dona[q]) * (0.85 + 0.3 * fina[q]) + (1 - k) * 0.9, k); }];
  F[PELE.XADREZ] = [0.003, (x, y, q) => { const u = x * 6 / LADO, v = y * 6 / LADO, i = Math.floor(u), j = Math.floor(v), k = suave(0.012, 0.035, Math.min(u - i, i + 1 - u, v - j, j + 1 - v)); return sai(k, (0.45 + 0.55 * k) * (0.92 + 0.16 * outra[q]), (i + j) & 1); }];
  F[PELE.FIBRO] = [0.03, (x, y, q) => { const w = onda(x, 11), emenda = y % 128 < 4 ? 1 : 0; return sai(w, (0.72 + 0.36 * w) * (0.86 + 0.28 * outra[q]) * (1 - 0.3 * emenda), 1 - 0.85 * suave(0.6, 0.78, 0.6 * media[q] + 0.4 * larga[q])); }];
  F[PELE.LAJE] = [0.004, (x, y, q) => sai(0.5 * media[q] + 0.5 * fina[q], (0.8 + 0.3 * outra[q] + 0.1 * fina[q]) * (1 - 0.3 * (1 - suave(0.004, 0.016, trincas.div[q])) * suave(0.5, 0.7, media[q])), 1 - 0.8 * suave(0.5, 0.78, larga[q]))];
  F[PELE.LISTRA] = [0, (x, y, q) => sai(0, 0.94 + 0.12 * fina[q], (Math.floor(x * 8 / LADO) & 1))];
  F[PELE.FOLHA] = [0.02, (x, y, q) => { const k = suave(0, 0.35, folhas.div[q]); return sai(k, (0.45 + 0.95 * folhas.dona[q]) * (0.55 + 0.45 * k), 0.35 + 0.65 * k); }];
  F[PELE.TERRA] = [0.008, (x, y, q) => { const seixo = folhas.dona[q] > 0.9 ? suave(0.1, 0.3, folhas.div[q]) : 0; return sai(0.6 * media[q] + 0.4 * seixo, 0.80 + 0.18 * outra[q] + 0.22 * fina[q] + 0.18 * seixo, 1 - 0.3 * suave(0.5, 0.9, media[q])); }];
  return F;
}
/* pinta em fatias (um `yield` a cada ~5 ms): a textura nasce vazia e só sobe para a placa pronta */
function* pintaPeles(t) {
  const F = yield* peles(), N = LADO * LADO, d = new Uint8ClampedArray(t.image.data.buffer), h = new Float32Array(N);
  for (let c = 0; c < F.length; c++) {
    const [fundo, cor] = F[c], b = c * N * 4, k = 127.5 * fundo / (2 * METROS / LADO);
    for (let y = 0, q = 0; y < LADO; y++) for (let x = 0; x < LADO; x++, q++) { cor(x, y, q); h[q] = alto; d[b + q * 4] = claro * 127.5; d[b + q * 4 + 1] = tinta * 255; }
    for (let y = 0, q = 0; y < LADO; y++) {
      const L = y * LADO, S = ((y + 1) & 255) * LADO, I = ((y + 255) & 255) * LADO;
      for (let x = 0; x < LADO; x++, q++) { d[b + q * 4 + 2] = 127.5 - (h[L + ((x + 1) & 255)] - h[L + ((x + 255) & 255)]) * k; d[b + q * 4 + 3] = 127.5 - (h[S + x] - h[I + x]) * k; }
    }
    yield;
  }
  t.needsUpdate = true;
}
/* { tex, pinta }: `pinta` é o gerador que a preenche, como nas outras duas texturas */
export function pilhaDePeles(THREE) {
  const t = new THREE.DataArrayTexture(new Uint8Array(LADO * LADO * 4 * FUNDO.length), LADO, LADO, FUNDO.length);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4;
  return { tex: t, pinta: pintaPeles(t) };
}
/* o que aparece onde a tinta falta, em cor linear */
const FUNDO = [[1, 1, 1], [0.33, 0.31, 0.28], [0.44, 0.40, 0.34], [0.24, 0.23, 0.21], [0.20, 0.085, 0.04], [0.34, 0.33, 0.31], [0.17, 0.125, 0.085], [0.03, 0.022, 0.016],
  [0.30, 0.285, 0.26], [0.70, 0.67, 0.60], [0.085, 0.09, 0.075], [0.25, 0.24, 0.22], [0.78, 0.75, 0.68], [0.012, 0.03, 0.008], [0.10, 0.068, 0.042], [1, 1, 1]];

/* ---------------- o mapa de luz ---------------- */
/* A luz das lâmpadas, vista de cima: cor no RGB, altura da lâmpada no A. Cada
   uma anda até cada ponto do raio dela e para na primeira parede mais alta que
   a reta (`obras`: caixas com topo). O shader lê o ponto NA FRENTE da parede,
   então o outro lado da casa fica no escuro. */
export const LUZ_PASSO = 0.6;
export function mapaDeLuz(THREE, m) {
  const W = Math.ceil((m.x1 - m.x0) / LUZ_PASSO), H = Math.ceil((m.z1 - m.z0) / LUZ_PASSO), t = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  return { tex: t, pinta: espalhaLuz(t, m), origem: new THREE.Vector3(m.x0, m.y0, m.z0), escala: new THREE.Vector2(1 / (W * LUZ_PASSO), 1 / (H * LUZ_PASSO)) };
}
function* espalhaLuz(t, { x0, z0, y0, lampadas, obras, chao }) {
  const { data: d, width: W, height: H } = t.image, topo = new Float32Array(W * H).fill(-1e9);
  for (const b of obras) {
    const i0 = Math.max(0, Math.ceil((b.x0 - x0) / LUZ_PASSO - 0.5)), i1 = Math.min(W - 1, Math.floor((b.x1 - x0) / LUZ_PASSO - 0.5));
    const j0 = Math.max(0, Math.ceil((b.z0 - z0) / LUZ_PASSO - 0.5)), j1 = Math.min(H - 1, Math.floor((b.z1 - z0) / LUZ_PASSO - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) topo[j * W + i] = Math.max(topo[j * W + i], b.y1);
  }
  const soma = new Float32Array(W * H * 5); let feitas = 0;
  for (const l of lampadas) {
    if (++feitas % 64 === 0) yield;
    const ci = (l.x - x0) / LUZ_PASSO - 0.5, cj = (l.z - z0) / LUZ_PASSO - 0.5, R = l.raio / LUZ_PASSO;
    for (let j = Math.max(0, Math.ceil(cj - R)); j <= Math.min(H - 1, cj + R); j++) for (let i = Math.max(0, Math.ceil(ci - R)); i <= Math.min(W - 1, ci + R); i++) {
      const d = Math.hypot(i - ci, j - cj) / R;
      if (d >= 1) continue;
      const alvo = chao(x0 + (i + 0.5) * LUZ_PASSO, z0 + (j + 0.5) * LUZ_PASSO) + 0.6, n = Math.ceil(d * R);
      let passa = 1;
      for (let k = 1; k < n && passa; k++) { const t = k / n, q = Math.round(cj + (j - cj) * t) * W + Math.round(ci + (i - ci) * t); if (topo[q] > l.y + (alvo - l.y) * t + 0.3) passa = 0; }
      if (!passa) continue;
      const f = l.forca * (1 - d * d) ** 2, q = (j * W + i) * 5;
      soma[q] += l.cor[0] * f; soma[q + 1] += l.cor[1] * f; soma[q + 2] += l.cor[2] * f; soma[q + 3] += l.y * f; soma[q + 4] += f;
    }
  }
  yield;
  for (let q = 0; q < W * H; q++) {
    const s = soma[q * 5 + 4];
    for (let c = 0; c < 3; c++) d[q * 4 + c] = Math.min(255, 255 * Math.sqrt(soma[q * 5 + c] * 0.5));
    d[q * 4 + 3] = s > 0 ? Math.max(0, Math.min(255, (soma[q * 5 + 3] / s - y0) * 4)) : 0;
  }
  // o texel sem luz herda a altura do vizinho aceso: a interpolação não puxa a lâmpada para o fundo do morro
  for (let volta = 0; volta < 2; volta++) for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const q = j * W + i; if (!d[q * 4 + 3]) d[q * 4 + 3] = Math.max(d[(q - 1) * 4 + 3], d[(q + 1) * 4 + 3], d[(q - W) * 4 + 3], d[(q + W) * 4 + 3]); }
  t.needsUpdate = true;
}

/* ---------------- o shader ---------------- */
const VARY = 'varying vec3 vFavP; varying vec3 vFavN; varying vec4 vFavT; varying vec2 vFavUv;';
const L = `${LADO_RUIDO}.0`;
const bit = n => `( mod( floor( bits / ${n}.0 ), 2.0 ) > 0.5 )`;
const VERTICE = `#include <begin_vertex>
vFavP = position; vFavN = normal; vFavT = aPele; vFavUv = uv;
float bits = floor( aPele.w + 0.5 );
if ${bit(TRACO.VENTO)} {
	// pano e bandeirinha: preso em uv.x = 0, solto em 1
	float f = uTempo * 2.1 + uv.y * 40.0 + position.x * 0.7 + position.z * 0.9;
	transformed += vec3( sin( f ), 0.25 * sin( f * 1.7 ), cos( f * 0.83 ) ) * uv.x * 0.10;
}
if ( aPele.x > ${PELE.FOGO}.0 - 0.5 && aPele.x < ${PELE.FOGO}.5 ) transformed.xz += vec2( sin( uTempo * 9.0 + position.y * 7.0 + aPele.y ), cos( uTempo * 7.3 + position.y * 9.0 ) ) * uv.y * 0.09;`;
const COR = `
vec3 favLuz = vec3( 0.0 ), favDn = vec3( 0.0 );
float favVidro = 0.0, favRug = 0.0, favMetal = 0.0;
{
	float bits = floor( vFavT.w + 0.5 ), tipo = floor( vFavT.x + 0.5 ), sem = vFavT.y / 255.0, forca = vFavT.z / 255.0;
	float noite = ${bit(TRACO.SEMPRE)} ? 1.0 : uNoite;
	if ${bit(TRACO.PISCA)} noite *= 0.72 + 0.28 * sin( uTempo * 13.0 + sem * 40.0 ) * sin( uTempo * 5.3 + sem * 90.0 );
	vec3 tinta = vColor.rgb * vColor.rgb, na = abs( vFavN ), c;
	float longe = smoothstep( 10.0, 70.0, vViewPosition.z );
	bool deitado = na.y > 0.6, sobre = tipo > 31.5, dentro = ${bit(TRACO.DENTRO)};
	float camada = sobre ? tipo - 32.0 : tipo;
	if ( camada < 15.5 ) {
		vec2 m = deitado ? vFavP.xz : na.x > na.z ? vFavP.zy : vFavP.xy;
		vec3 T = ! deitado && na.x > na.z ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 ), B = deitado ? vec3( 0.0, 0.0, 1.0 ) : vec3( 0.0, 1.0, 0.0 );
		bool gira = ${bit(TRACO.GIRA)};
		vec4 t = texture( uPeles, vec3( ( gira ? m.yx : m ) * ${(1 / METROS).toFixed(2)} + sem * vec2( 7.0, 3.0 ), camada ) );
		float resta = t.g;
		// mancha larga no chão e escorrido na parede: é o que tira a cara de telha repetida
		float suja = texture2D( uSolo, deitado ? vFavP.zx * ( 0.5 / ${L} ) + 0.21 : vec2( ( vFavP.x + vFavP.z ) * ( 2.6 / ${L} ), vFavP.y * ( 0.13 / ${L} ) ) ).r;
		if ( camada == ${PELE.PINTURA}.0 ) {
			// descasca onde a água escorre, e cada casa um tanto
			float cai = ( 0.16 + 0.26 * fract( sem * 7.31 ) ) * smoothstep( 0.62, 0.30, suja ) * ( dentro ? 0.5 : 1.0 );
			resta = smoothstep( cai - 0.035, cai + 0.035, t.g );
			t.r *= 1.0 - 0.30 * resta * ( 1.0 - resta ) * 4.0;
		} else if ( camada == ${PELE.CONCRETO}.0 || camada == ${PELE.CIMENTO}.0 || camada == ${PELE.LAJE}.0 || camada == ${PELE.TERRA}.0 ) {
			// a mancha da telha só aparece aqui e ali, senão ela carimba o chão de 2 em 2 m
			resta = 1.0 - ( 1.0 - resta ) * smoothstep( 0.42, 0.72, texture2D( uSolo, m * ( 0.9 / ${L} ) + 0.37 ).r );
		}
		c = mix( uFundo[ int( camada ) ], tinta, resta ) * t.r * 2.0;
		vec2 n = t.ba * 2.0 - 1.0;
		favDn = gira ? T * n.y + B * n.x : T * n.x + B * n.y;
		// parede lisa e parede de dentro não pegam chuva: a sujeira nelas é um terço
		c *= mix( 0.95, 0.70 + 0.46 * suja, camada < 0.5 || dentro ? 0.3 : 1.0 ) * vColor.a;
		if ( sobre ) {
			vec4 a = texture2D( uAtlas, vFavUv );
			vec3 p = a.rgb * ( 0.55 + 0.9 * t.r ) * ( 0.84 + 0.2 * suja );
			c = mix( c, p, a.a );
			if ( ! dentro ) favLuz += a.rgb * ( a.a * forca * noite );
		} else if ( ! dentro ) favLuz += tinta * ( forca * mix( 2.6, 5.0, longe ) * noite );
	} else if ( camada < ${PELE.JANELA}.5 ) {
		vec4 a = texture2D( uAtlas, vFavUv );
		c = a.rgb;
		favVidro = a.a;
		favLuz += tinta * ( a.a * ( 0.30 + 1.9 * dot( a.rgb, vec3( 0.3333 ) ) ) * forca * mix( 1.5, 4.6, longe ) * noite );
	} else if ( camada < ${PELE.LETREIRO}.5 ) {
		vec4 a = texture2D( uAtlas, vFavUv );
		c = a.rgb;
		favLuz += a.rgb * ( ( 0.22 + 0.78 * a.a ) * forca * mix( 1.7, 3.0, longe ) * noite );
	} else if ( camada < ${PELE.PORTA}.5 ) {
		vec4 a = texture2D( uAtlas, vFavUv );
		c = mix( a.rgb * tinta * 2.6, a.rgb, a.a ) * vColor.a;
	} else if ( camada < ${PELE.AGUA}.5 ) {
		// duas ondas que andam em sentidos opostos e a rede de luz no fundo
		float o1 = texture2D( uSolo, vFavP.xz * ( 7.0 / ${L} ) + uTempo * 0.006 ).r, o2 = texture2D( uSolo, vFavP.zx * ( 9.0 / ${L} ) - uTempo * 0.007 ).r;
		float rede = smoothstep( 0.10, 0.0, abs( o1 - o2 ) );
		c = tinta * ( 0.75 + 0.9 * rede );
		favDn = vec3( o1 - 0.5, 0.0, o2 - 0.5 ) * 0.35; favVidro = 0.8;
		favLuz += tinta * ( ( 0.8 + 1.5 * rede ) * forca * 2.2 * noite );
	} else {
		// chama: branca na raiz, vermelha na ponta
		c = vec3( 0.02 );
		favLuz += mix( mix( vec3( 3.4, 2.1, 0.7 ), vec3( 2.9, 0.95, 0.12 ), smoothstep( 0.0, 0.5, vFavUv.y ) ), vec3( 1.1, 0.12, 0.02 ), smoothstep( 0.5, 1.0, vFavUv.y ) ) * ( 0.8 + 0.3 * sin( uTempo * 17.0 + vFavP.y * 6.0 + sem * 50.0 ) );
	}
	// no cômodo o céu não entra, e a luz ambiente do three não sabe disso: visto da rua o vão é escuro, e de
	// perto o olho se acostuma. O forro recebe a que o piso devolve; à noite, a lâmpada da casa
	if ( dentro ) {
		c *= mix( mix( 0.62, 0.22, smoothstep( 4.0, 16.0, vViewPosition.z ) ), 1.0, uNoite );
		favLuz += c * mix( vec3( vFavN.y < -0.5 ? 0.46 : 0.16 ), vec3( 1.7, 1.04, 0.50 ) * forca, uNoite );
	} else {
		// a névoa clareia tudo no alto do morro; a tinta de longe já sai mais escura e mais viva para compensar
		c *= mix( vec3( 1.0 ), clamp( c * 1.7 + 0.12, 0.35, 1.0 ), smoothstep( 35.0, 140.0, vViewPosition.z ) * ( 1.0 - uNoite ) );
	}
	if ( ! dentro && uNoite > 0.01 ) {
		vec4 l = texture2D( uLuzes, ( vFavP.xz + vFavN.xz * 0.55 - uLuzO.xz ) * uLuzE );
		float dy = vFavP.y - uLuzO.y - l.a * 63.75;
		// chão acima da lâmpada não recebe dela; na parede ela sobe pouco e desce muito
		float cai = dy > 0.0 ? exp( - dy * dy * 0.45 ) : exp( - dy * dy * 0.03 );
		if ( deitado ) cai *= vFavN.y > 0.0 ? smoothstep( 0.2, -0.5, dy ) : smoothstep( -0.5, 0.2, dy );
		vec3 rua = c * l.rgb * l.rgb * ( cai * 2.7 * uNoite );
		// parede iluminada não é lâmpada: somada ao sol baixo ou à lua ela fica abaixo do limiar do bloom (a capela branca virava um clarão)
		favLuz += rua / max( 1.0, dot( rua, vec3( mix( 2.2, 0.55, smoothstep( 0.4, 1.0, uNoite ) ) ) ) );
	}
	favMetal = ${bit(TRACO.METAL)} ? 1.0 : 0.0;
	favRug = ${bit(TRACO.POLIDO)} ? 1.0 : 0.0;
	diffuseColor.rgb = c;
}`;
/* o vidro devolve o céu do lado certo: a mesma conta das janelas da cidade */
const BRILHO = `#include <emissivemap_fragment>
totalEmissiveRadiance += favLuz;
#ifdef USE_ENVMAP
if ( favVidro > 0.02 ) {
	vec3 olho = normalize( vFavP - cameraPosition ), r = reflect( olho, normalize( vFavN + favDn ) );
	float f = 0.07 + 0.70 * pow( clamp( 1.0 - abs( dot( olho, vFavN ) ), 0.0, 1.0 ), 4.0 );
	vec3 refl = mix( vec3( 0.30, 0.29, 0.27 ), mix( vec3( 1.0, 0.98, 0.93 ), vec3( 0.42, 0.55, 0.78 ), smoothstep( 0.0, 0.45, r.y ) ), smoothstep( -0.04, 0.06, r.y ) );
	totalEmissiveRadiance += refl * ( f * favVidro * 2.4 * envMapIntensity );
}
#endif`;

/* o depth bias da peça rente, em unidades do z: 1,3e-6 são ~11 passos do buffer
   de 24 bits (8 cm a 100 m), como o polygonOffset da pista */
const RENTE = `#include <project_vertex>
gl_Position.z -= mod( bits, 2.0 ) * 1.3e-6 * gl_Position.w;`;

/* Chame DEPOIS do csmMat (o CSM instala o onBeforeCompile dele) e dentro de
   `noSeed`. Devolve os uniforms que mudam com a hora. */
export function peleDaFavela(THREE, mat, { pilha, atlas, luz }) {
  const u = {
    uSolo: { value: ruidoDoSolo(THREE) }, uPeles: { value: pilha }, uAtlas: { value: atlas }, uLuzes: { value: luz.tex },
    uLuzO: { value: luz.origem }, uLuzE: { value: luz.escala }, uFundo: { value: FUNDO.map(c => new THREE.Vector3(...c)) },
    uNoite: { value: 0 }, uTempo: { value: 0 },
  };
  const doCsm = mat.onBeforeCompile;
  mat.onBeforeCompile = function (sh, r) {
    doCsm.call(this, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aPele; uniform float uTempo; ${VARY}`)
      .replace('#include <begin_vertex>', VERTICE)
      .replace('#include <project_vertex>', RENTE);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${VARY} uniform sampler2D uSolo; uniform highp sampler2DArray uPeles; uniform sampler2D uAtlas; uniform sampler2D uLuzes; uniform vec3 uLuzO; uniform vec2 uLuzE; uniform vec3 uFundo[ 16 ]; uniform float uNoite; uniform float uTempo;`)
      .replace('#include <color_fragment>', COR)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif ( favMetal > 0.5 ) { metalnessFactor = 0.95; roughnessFactor = 0.32; } else if ( favRug > 0.5 ) roughnessFactor = 0.3;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( normal + ( viewMatrix * vec4( favDn, 0.0 ) ).xyz );')
      .replace('#include <emissivemap_fragment>', BRILHO);
  };
  const chave = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${chave()}|favela`;
  mat.uniforms = u;   // é onde js/prewarm.js e js/xr/multiview.js acham as texturas: sem isto subiam todas no primeiro quadro com o morro à vista
  mat.needsUpdate = true;
  return u;
}
