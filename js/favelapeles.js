//# allFunctionsCalledOnLoad
/* ================================================================
   AS 16 PELES DO MORRO, pintadas em código: 2 × 2 m cada, uma camada da
   `pilha` de js/pelefavela.js. R é o claro-escuro, G diz onde vale a tinta do
   vértice e onde aparece o que há por baixo, BA é a inclinação da superfície.

   Este arquivo NÃO importa nada: roda também em js/favelaoficina.js, um worker,
   onde o `three` do importmap não existe.
   ================================================================ */

export const PELE = Object.freeze({
  LISO: 0, TIJOLO: 1, PINTURA: 2, CONCRETO: 3, ZINCO: 4, AZULEJO: 5, CIMENTO: 6, MADEIRA: 7,
  PEDRA: 8, XADREZ: 9, FIBRO: 10, LAJE: 11, LISTRA: 12, FOLHA: 13, TERRA: 14, TIJOLO_PINTADO: 15,
  JANELA: 16, LETREIRO: 17, PORTA: 18, AGUA: 19, FOGO: 20,
  SOBRE: 32,                                    // somado a uma pele: o atlas por cima dela (mural, pichação)
});

export const LADO = 256, METROS = 2;
const TAU = Math.PI * 2;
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

/* folhagem: folha comprida em cima de folha, cada uma com a sua direção, o seu verde e a nervura no meio */
function* folhagem(rng, n) {
  const A = new Float32Array(LADO * LADO), C = new Float32Array(LADO * LADO).fill(0.34), M = LADO - 1;
  for (let k = 0; k < n; k++) {
    if (k % 400 === 0) yield;
    const cx = rng() * LADO, cy = rng() * LADO, a = rng() * TAU, L = 8 + rng() * 5, w = L * (0.30 + rng() * 0.12), c = Math.cos(a), s = Math.sin(a), tom = 0.62 + 0.62 * rng(), fila = k / n;
    for (let y = Math.floor(cy - L); y <= cy + L; y++) for (let x = Math.floor(cx - L); x <= cx + L; x++) {
      const dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / L, v = Math.abs(dy * c - dx * s) / w, b = (1 - u * u) * (u < 0 ? 1 : 1 - 0.45 * u);      // a ponta é mais fina que o cabo
      if (Math.abs(u) >= 1 || v >= b) continue;
      const q = (y & M) * LADO + (x & M); A[q] = 0.35 * fila + 0.65 * (1 - v / b); C[q] = tom * (v < 0.10 ? 0.78 : 0.84 + 0.24 * (1 - v / b)) * (0.86 + 0.14 * u);
    }
  }
  return { alta: A, tom: C };
}

/* As 16 peles. Cada uma dá a `sai` a altura, o claro-escuro e a tinta do ponto; `fundo`
   é a altura do relevo em metros e entra na inclinação. */
let alto = 0, claro = 0, tinta = 0;
const sai = (a, c, t) => { alto = a; claro = c; tinta = t; };
function* peles() {
  const rng = sorteio(0x7A6A1), larga = manchas(rng, 3, 5); yield; const media = manchas(rng, 9, 4); yield; const fina = manchas(rng, 64, 2), outra = manchas(rng, 4, 5); yield;
  const pedras = celulas(5, 11); yield; const seixos = celulas(24, 23); yield; const folhas = yield* folhagem(rng, 2600); yield; const trincas = celulas(3, 37); yield;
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
  F[PELE.FOLHA] = [0.02, (x, y, q) => sai(folhas.alta[q], folhas.tom[q], 1)];
  F[PELE.TERRA] = [0.008, (x, y, q) => { const seixo = seixos.dona[q] > 0.9 ? suave(0.1, 0.3, seixos.div[q]) : 0; return sai(0.6 * media[q] + 0.4 * seixo, 0.80 + 0.18 * outra[q] + 0.22 * fina[q] + 0.18 * seixo, 1 - 0.3 * suave(0.5, 0.9, media[q])); }];
  return F;
}
/* pinta em fatias (um `yield` a cada ~5 ms) e devolve os bytes */
export function* pintaPeles() {
  const F = yield* peles(), N = LADO * LADO, d = new Uint8ClampedArray(N * 4 * F.length), h = new Float32Array(N);
  for (let c = 0; c < F.length; c++) {
    const [fundo, cor] = F[c], b = c * N * 4, k = 127.5 * fundo / (2 * METROS / LADO);
    for (let y = 0, q = 0; y < LADO; y++) for (let x = 0; x < LADO; x++, q++) { cor(x, y, q); h[q] = alto; d[b + q * 4] = claro * 127.5; d[b + q * 4 + 1] = tinta * 255; }
    for (let y = 0, q = 0; y < LADO; y++) {
      const L = y * LADO, S = ((y + 1) & 255) * LADO, I = ((y + 255) & 255) * LADO;
      for (let x = 0; x < LADO; x++, q++) { d[b + q * 4 + 2] = 127.5 - (h[L + ((x + 1) & 255)] - h[L + ((x + 255) & 255)]) * k; d[b + q * 4 + 3] = 127.5 - (h[S + x] - h[I + x]) * k; }
    }
    yield;
  }
  return new Uint8Array(d.buffer);
}
