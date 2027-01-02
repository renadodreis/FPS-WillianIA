//# allFunctionsCalledOnLoad
/* ================================================================
   COMO SE DESENHA CADA MÓVEL DA FAVELA.

   As medidas são as de `TIPOS` (js/favelamoveis.js), que são as mesmas da bala
   e do corpo. Cada função recebe um lugar `q` com o referencial do móvel (x à
   direita, z para a frente) e escreve na malha do quarteirão: na `casca`, com
   sombra, o que se vê de longe; no `miudo`, o resto.
   ================================================================ */
import { E, clamp, sorteio } from './favelaobra.js';
import { PELE as P, TRACO as T } from './pelefavela.js';
import { uvDaArte } from './favelaatlas.js';
import { TIPOS } from './favelamoveis.js';

const PI = Math.PI;
const FACES = { S: [0, 1], N: [0, -1], L: [1, 0], O: [-1, 0] };
const PRETO = 0x1c1d20, MADEIRA = 0x8a5a34;

/* o referencial do móvel; giros em quartos de volta */
export function lugar(o, m) {
  const c = Math.round(Math.cos(m.giro)), s = Math.round(Math.sin(m.giro));
  const w = (x, y, z) => [m.x + x * c + z * s, m.y + y, m.z + z * c - x * s];
  const lado = l => { if (l === 'T' || l === 'B') return l; const [x, z] = FACES[l], a = x * c + z * s, b = z * c - x * s; return a > 0.5 ? 'L' : a < -0.5 ? 'O' : b > 0.5 ? 'S' : 'N'; };
  const caixa = (x0, x1, y0, y1, z0, z1) => { const a = w(x0, y0, z0), b = w(x1, y1, z1); return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: a[1], y1: b[1], z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]) }; };
  return {
    w, m, o,
    cx(x0, x1, y0, y1, z0, z1, e, op = {}) { o.caixa(caixa(x0, x1, y0, y1, z0, z1), e, { ...op, sem: [...(op.sem ?? 'B')].map(lado).join('') }); },
    /* desenho do atlas num retângulo da face `l`, a `dist` do plano */
    arte(nome, l, fixo, u0, u1, y0, y1, e) {
      const L = lado(l), a = l === 'S' || l === 'N' ? [w(u0, y0, fixo), w(u1, y1, fixo)] : [w(fixo, y0, u0), w(fixo, y1, u1)], x = L === 'L' || L === 'O', i = x ? 2 : 0;
      o.face(L, a[0][x ? 0 : 2], Math.min(a[0][i], a[1][i]), Math.max(a[0][i], a[1][i]), a[0][1], a[1][1], e, uvDaArte(nome));
    },
    tampo(nome, y, x0, x1, z0, z1, e) { const uv = uvDaArte(nome); o.quad(w(x0, y, z1), w(x1, y, z1), w(x1, y, z0), w(x0, y, z0), e, uv); },
    quad(a, b, c_, d, e, uv, sombra) { o.quad(w(...a), w(...b), w(...c_), w(...d), e, uv, sombra); },
    folha(a, b, c_, d, e, uv, sombra, n) { const f = [w(...a), w(...b), w(...c_), w(...d)], [p, q, r] = f, alto = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]) > 0; o.quad(...(alto ? f : [f[1], f[0], f[3], f[2]]), e, alto || !uv ? uv : [uv[2], uv[1], uv[0], uv[3]], sombra, n); },     // só o lado de cima
    /* folha de pano: os dois lados */
    pano(a, b, c_, d, e, uv, sombra, n) { o.quad(w(...a), w(...b), w(...c_), w(...d), e, uv, sombra, n); o.quad(w(...b), w(...a), w(...d), w(...c_), e, uv && [uv[2], uv[1], uv[0], uv[3]], false, n); },
    cil(x, z, r0, r1, y0, y1, n, e, op) { const a = w(x, 0, z); o.cilindro(a[0], a[2], r0, r1, m.y + y0, m.y + y1, n, e, op); },
    vara(a, b, r, e, sombra) { o.vara(w(...a), w(...b), r, e, sombra); },
    /* disco em pé (roda, prato): eixo em x local */
    disco(x, y, z, r, meia, n, e, face = e) {
      const i0 = o.n, nl = w(1, 0, 0).map((v, i) => v - w(0, 0, 0)[i]);
      for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, py = Math.cos(a), pz = Math.sin(a), nn = w(0, py, pz).map((v, k) => v - w(0, 0, 0)[k]); for (const k of [-1, 1]) o.ponto(...w(x + k * meia, y + py * r, z + pz * r), ...nn, 0, 0, e, e.ao); }
      for (let i = 0; i < n; i++) { const a = i0 + i * 2; o.tri(a, a + 3, a + 1, false); o.tri(a, a + 2, a + 3, false); }
      for (const k of [-1, 1]) { const j0 = o.n; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; o.ponto(...w(x + k * meia, y + Math.cos(a) * r, z + Math.sin(a) * r), nl[0] * k, 0, nl[2] * k, 0, 0, face, face.ao); } for (let i = 1; i < n - 1; i++) { if (k > 0) o.tri(j0, j0 + i, j0 + i + 1, false); else o.tri(j0, j0 + i + 1, j0 + i, false); } }
    },
    /* perfil [z, y] (convexo, horário visto de +x) esticado de x0 a x1; `t` afina o alto para dentro */
    prisma(perfil, x0, x1, e, sombra, lados = e, t = 0) {
      const n = perfil.length, alto = Math.max(...perfil.map(v => v[1])), baixo = Math.min(...perfil.map(v => v[1])), dx = y => t * (y - baixo) / (alto - baixo || 1);
      for (let i = 0; i < n; i++) { const [za, ya] = perfil[i], [zb, yb] = perfil[(i + 1) % n], c = Array.isArray(e) ? e[i] : e; if (c) o.quad(w(x0 + dx(ya), ya, za), w(x1 - dx(ya), ya, za), w(x1 - dx(yb), yb, zb), w(x0 + dx(yb), yb, zb), c, null, sombra); }
      if (lados) for (const k of [0, 1]) for (let i = 1; i < n - 1; i++) { const pt = j => w(k ? x1 - dx(perfil[j][1]) : x0 + dx(perfil[j][1]), perfil[j][1], perfil[j][0]), a = pt(0), b = pt(k ? i + 1 : i), c = pt(k ? i : i + 1); o.quad(a, b, c, c, lados, null, sombra); }
    },
    /* disco deitado, só o lado de cima; com `nome`, a arte pintada nele, em pé para quem olha de +z */
    tampa(x, y, z, r, n, e, nome) { const i0 = o.n, [a0, b0, a1, b1] = nome ? uvDaArte(nome) : [0, 0, 0, 0]; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, s = Math.sin(a), c = Math.cos(a); o.ponto(...w(x + s * r, y, z + c * r), 0, 1, 0, a0 + (a1 - a0) * (0.5 + s / 2), b0 + (b1 - b0) * (0.5 - c / 2), e, e.ao); } for (let i = 1; i < n - 1; i++) o.tri(i0, i0 + i, i0 + i + 1, false); },
    /* disco em pé com a arte recortada nele; `s` = 1 de frente para +z, -1 de costas */
    escudo(nome, y, r, z, n, e, s = 1) { const i0 = o.n, [a0, b0, a1, b1] = uvDaArte(nome), nl = dir(w, 0, 0, s); for (let i = 0; i < n; i++) { const a = i / n * PI * 2, u = Math.sin(a), v = Math.cos(a); o.ponto(...w(u * r * s, y + v * r, z * s), ...nl, a0 + (a1 - a0) * (0.5 + u / 2), b0 + (b1 - b0) * (0.5 + v / 2), e, e.ao); } for (let i = 1; i < n - 1; i++) o.tri(i0, i0 + i + 1, i0 + i, false); },
    /* bola achatada: saco de lixo, copa, moita */
    bola(x, y, z, rx, ry, rz, e, n = 6, sombra = false) {
      const i0 = o.n, an = 3;
      for (let j = 0; j <= an; j++) { const f = j / an * PI, sy = Math.cos(f), sr = Math.sin(f); for (let i = 0; i <= n; i++) { const a = i / n * PI * 2 + j * 0.4, nx = Math.sin(a) * sr, nz = Math.cos(a) * sr; o.ponto(...w(x + nx * rx, y + sy * ry, z + nz * rz), ...dir(w, nx, sy, nz), 0, 0, e, Math.round(e.ao * (0.7 + 0.3 * (sy * 0.5 + 0.5)))); } }
      for (let j = 0; j < an; j++) for (let i = 0; i < n; i++) { const a = i0 + j * (n + 1) + i, b = a + n + 1; if (j) o.tri(a, b, a + 1, sombra); if (j < an - 1) o.tri(a + 1, b, b + 1, sombra); }
    },
  };
}
const dir = (w, x, y, z) => { const a = w(0, 0, 0), b = w(x, y, z); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; };
const claro = (hex, k) => { const f = s => clamp(Math.round((hex >> s & 255) * k), 0, 255) << s; return f(16) | f(8) | f(0); };

/* planta de vaso: folhas em leque, dois lados */
/* O QUE QUEBRA (js/quebraveis.js): o que `f` escreve na malha é um objeto só, do `tipo` (os de lá). `k` é o lugar de um
   móvel ou a própria obra. `op.cor`: a dos cacos; `op.tela`: a TV, que apaga; `op.vidro`: vidro pintado na parede, que
   apaga e cai em cacos (`op.normal`, para fora dela); `op.morta`: o que cada atributo vira quando apaga. A caixa sai
   dos vértices escritos: é a que se vê */
export function quebra(k, tipo, f, op = {}) {
  const o = k.o || k, v0 = o.n;
  f();
  if (o.n === v0) return;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = v0 * 3, fim = o.n * 3; i < fim; i += 3) { const x = o.pos[i], y = o.pos[i + 1], z = o.pos[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  (o.quebras || (o.quebras = [])).push({ v0, n: o.n - v0, tipo, op, x0, x1, y0, y1, z0, z1 });
}
/* a tela apagada: pele lisa, quase preta, sem luz própria (os bytes são os da malha: a raiz da cor linear) */
export const TELA_MORTA = { aPele: [P.LISO, null, 0, null], color: [...E(P.LISO, 0x0e1114).c, null] };
function folhagem(q, y, alto, n, sem, cor = 0x3f7a34, x = 0, z = 0) {
  const r = sorteio(sem * 77 + 5);
  for (let i = 0; i < n; i++) {
    const a = i / n * PI * 2 + r() * 0.8, l = alto * (0.7 + r() * 0.5), c = Math.cos(a), s = Math.sin(a), g = 0.05 + r() * 0.04, e = E(P.LISO, claro(cor, 0.8 + r() * 0.6), { sem: sem + i * 9, ao0: 0.7, ...(q.m.dentro ? { tr: T.VENTO | T.DENTRO, luz: 0.5 } : { tr: T.VENTO }) });
    const p = [[x - s * g, y, z + c * g], [x + s * g, y, z - c * g], [x + c * l * 0.5 + s * g, y + l * 0.75, z + s * l * 0.5 - c * g], [x + c * l * 0.62, y + l, z + s * l * 0.62]];
    q.pano(p[0], p[3], p[2], p[1], e, [0, i * 0.13, 0.8, i * 0.13]);
  }
}
/* pé de mesa e de cadeira: uma tira em diagonal na quina, virada para fora (são centenas) */
const pes = (q, x, z, h, r, e) => { for (const a of [-1, 1]) for (const b of [-1, 1]) { const P = [a * (x + r), b * (z - r)], Q = [a * (x - r), b * (z + r)], [A, B] = a * b > 0 ? [Q, P] : [P, Q]; q.quad([A[0], 0, A[1]], [B[0], 0, B[1]], [B[0], h, B[1]], [A[0], h, A[1]], e); } };

const COSTAS = { sem: 'BN' };                                     // encostado na parede: as costas ninguém vê
const CARA = { sem: 'BNS' }, FRENTE = { sem: 'BS' };              // e a frente inteira é a arte
export const DESENHO = {
  cama(q, d) { q.cx(-0.46, 0.46, 0, 0.30, -0.96, 0.96, d(P.MADEIRA, MADEIRA)); q.cx(-0.45, 0.45, 0.30, 0.50, -0.94, 0.95, d(P.LISO, 0xe8e2d2)); q.cx(-0.46, 0.46, 0.44, 0.515, -0.35, 0.96, d(P.LISTRA, q.m.cor)); q.cx(-0.34, 0.34, 0.50, 0.60, -0.88, -0.54, d(P.LISO, 0xf4efe4)); q.cx(-0.48, 0.48, 0, 0.92, -0.98, -0.91, d(P.MADEIRA, 0x6e4426)); },
  casal(q, d) { q.cx(-0.70, 0.70, 0, 0.30, -0.96, 0.96, d(P.MADEIRA, MADEIRA)); q.cx(-0.69, 0.69, 0.30, 0.52, -0.94, 0.95, d(P.LISO, 0xe8e2d2)); q.cx(-0.71, 0.71, 0.46, 0.54, -0.35, 0.96, d(P.LISO, q.m.cor)); for (const x of [-0.34, 0.34]) q.cx(x - 0.29, x + 0.29, 0.52, 0.62, -0.88, -0.54, d(P.LISO, 0xf4efe4)); q.cx(-0.72, 0.72, 0, 1.02, -0.99, -0.91, d(P.MADEIRA, 0x6e4426)); },
  sofa(q, d) { const c = q.m.cor, e = d(P.LISO, c), k = d(P.LISO, claro(c, 1.18)); q.cx(-0.88, 0.88, 0.06, 0.34, -0.40, 0.38, e, { sem: 'BT' }); for (const x of [-0.35, 0.35]) { q.cx(x - 0.34, x + 0.34, 0.34, 0.45, -0.20, 0.40, k, { sem: 'BNLO' }); q.cx(x - 0.33, x + 0.33, 0.45, 0.80, -0.24, -0.14, k, { sem: 'BNLO' }); } q.cx(-0.88, 0.88, 0.34, 0.82, -0.40, -0.20, e); for (const x of [-0.79, 0.79]) q.cx(x - 0.09, x + 0.09, 0.34, 0.60, -0.20, 0.40, e, { sem: 'BN' }); },
  rack(q, d) { q.cx(-0.60, 0.60, 0, 0.45, -0.20, 0.20, d(P.MADEIRA, 0x5a3a24, T.GIRA), COSTAS); q.cx(-0.12, 0.12, 0.45, 0.52, -0.10, 0.08, d(P.LISO, PRETO)); q.cx(-0.46, 0.46, 0.52, 1.06, -0.06, 0.02, d(P.LISO, PRETO)); tela(q, 0.025, -0.44, 0.44, 0.54, 1.04); },
  fogao(q, d) { q.cx(-0.28, 0.28, 0, 0.88, -0.29, 0.29, d(P.LISO, 0xdadcda), COSTAS); q.arte('fogao', 'S', 0.295, -0.27, 0.27, 0.10, 0.86, d(P.PORTA, 0x9c9c9c)); for (const x of [-0.13, 0.13]) for (const z of [-0.12, 0.13]) q.cx(x - 0.07, x + 0.07, 0.88, 0.89, z - 0.07, z + 0.07, d(P.LISO, PRETO), { sem: 'BNLO' }); },
  geladeira(q, d) { q.cx(-0.31, 0.31, 0, 1.56, -0.31, 0.31, d(P.LISO, 0xd4d7d3), CARA); q.arte('geladeira', 'S', 0.31, -0.31, 0.31, 0, 1.56, d(P.PORTA, 0x9c9c9c)); },
  armario(q, d) { q.cx(-0.55, 0.55, 0, 1.90, -0.25, 0.25, d(P.MADEIRA, 0x7a5232), CARA); q.arte('armario', 'S', 0.25, -0.55, 0.55, 0, 1.90, d(P.PORTA, 0x9c9c9c)); },
  mesa(q, d) { const c = q.m.bar ? q.m.cor : 0x8a5a34; q.cx(-0.45, 0.45, 0.70, 0.75, -0.35, 0.35, d(q.m.bar ? P.LISO : P.MADEIRA, c), { sem: '' }); pes(q, 0.38, 0.28, 0.70, 0.022, d(P.LISO, q.m.bar ? c : 0x5a3a24)); if (q.m.bar) for (const [x, z] of [[-0.12, 0.05], [0.14, -0.08]]) { const c = x > 0.1 ? 0x2f6b3a : 0x7a4a1c; quebra(q, 'garrafa', () => q.cil(x, z, 0.038, 0.018, 0.75, 0.98, 3, d(P.LISO, c, T.POLIDO), { tampa: null }), { cor: c }); } },
  cadeira(q, d) { const e = d(P.LISO, q.m.cor); q.cx(-0.20, 0.20, 0.40, 0.45, -0.20, 0.21, e, { sem: 'BN' }); q.cx(-0.20, 0.20, 0.40, 0.82, -0.22, -0.18, e, { sem: 'BLO' }); pes(q, 0.17, 0.17, 0.40, 0.022, e); },
  pia(q, d) { q.cx(-0.65, 0.65, 0, 0.84, -0.25, 0.23, d(P.LISO, 0xe4ddcb), COSTAS); q.cx(-0.65, 0.65, 0.84, 0.88, -0.26, 0.26, d(P.LISO, 0x8f8a80, T.POLIDO), COSTAS); q.cx(-0.42, -0.02, 0.875, 0.885, -0.14, 0.16, d(P.LISO, 0x55585a, T.POLIDO), { sem: 'BNSLO' }); q.vara([-0.22, 0.88, -0.2], [-0.22, 1.12, -0.12], 0.015, d(P.LISO, 0xbfc4c6, T.METAL)); for (const [x, h, c] of [[0.2, 0.18, 0xc8452f], [0.38, 0.12, 0xdadada], [0.5, 0.2, 0x3f8a5a]]) quebra(q, 'lata', () => q.cil(x, -0.05, 0.06, 0.05, 0.88, 0.88 + h, 5, d(P.LISO, c), { tampa: null }), { cor: c }); },
  freezer(q, d) { q.cx(-0.35, 0.35, 0, 1.86, -0.33, 0.33, d(P.LISO, 0xb82a1c), CARA); q.arte('freezer', 'S', 0.33, -0.35, 0.35, 0, 1.86, E(P.LETREIRO, 0xffffff, { luz: 0.55 })); },
  prateleira(q, d) { q.cx(-0.90, 0.90, 1.20, 1.95, -0.13, 0.12, d(P.MADEIRA, 0x5a3a24), FRENTE); q.arte('garrafas', 'S', 0.12, -0.90, 0.90, 1.20, 1.95, E(P.LETREIRO, 0xffffff, { luz: 0.4 })); },
  fliper(q, d) { q.cx(-0.31, 0.31, 0, 1.72, -0.33, 0.02, d(P.LISO, 0x2a1450)); q.cx(-0.31, 0.31, 0, 0.95, 0.02, 0.33, d(P.LISO, 0x3a1f66), FRENTE); q.arte('fliper', 'S', 0.33, -0.31, 0.31, 0, 0.95, E(P.LETREIRO, 0xffffff, { luz: 0.1 })); tela(q, 0.03, -0.27, 0.27, 1.02, 1.42); q.cx(-0.30, 0.30, 1.48, 1.70, 0.02, 0.05, E(P.LISO, 0xff4fd0, { luz: 0.7 })); },
  som(q, d) { q.cx(-0.33, 0.33, 0, 1.04, -0.26, 0.26, d(P.MADEIRA, [0x6e4a2c, 0x4a3426, 0x7a3a2a][(q.m.semente || 0) % 3]), FRENTE); q.arte('som', 'S', 0.26, -0.33, 0.33, 0, 1.04, E(P.LETREIRO, 0xffffff, { luz: 0.5 })); },
  banco(q, d) { const e = d(P.MADEIRA, q.m.cor || MADEIRA, T.GIRA), w = TIPOS[q.m.tipo].l / 2; q.cx(-w, w, 0.40, 0.46, -0.20, 0.21, e, { sem: '' }); q.cx(-w, w, 0.50, 0.90, -0.23, -0.18, e, { sem: '' }); for (const x of [0.15 - w, w - 0.15]) q.cx(x - 0.03, x + 0.03, 0, 0.90, -0.24, 0.18, e); },
  banqueta(q, d) { q.cil(0, 0, 0.17, 0.17, 0.66, 0.72, 8, d(P.LISO, q.m.cor)); q.cil(0, 0, 0.14, 0.10, 0, 0.66, 4, d(P.LISO, 0x8d9396, T.METAL), { tampa: null }); },
  /* ---- rua ---- */
  moto(q, d) {
    const c = q.m.cor, e = d(P.LISO, c, T.POLIDO), p = d(P.LISO, PRETO), a = d(P.LISO, 0xaab0b4, T.METAL), pneu = d(P.LISO, 0x18181a);
    for (const z of [0.68, -0.68]) { q.disco(0, 0.31, z, 0.31, 0.05, 10, pneu, p); for (const l of ['L', 'O']) q.arte('roda', l, l === 'L' ? 0.054 : -0.054, z - 0.2, z + 0.2, 0.11, 0.51, d(P.PORTA, 0x9c9c9c)); }
    q.cx(-0.13, 0.13, 0.22, 0.52, -0.28, 0.26, p); q.cx(-0.10, 0.10, 0.30, 0.46, -0.06, 0.30, a, { sem: 'BNT' });                    // motor
    q.quad([-0.15, 0.58, 0.40], [0.15, 0.58, 0.40], [0.12, 0.88, 0.28], [-0.12, 0.88, 0.28], e); q.cx(-0.14, 0.14, 0.58, 0.84, -0.12, 0.30, e, { sem: 'BS' }); // tanque
    q.cx(-0.12, 0.12, 0.70, 0.80, -0.74, -0.10, p); q.cx(-0.10, 0.10, 0.56, 0.70, -0.84, -0.40, e, { sem: 'BST' });                   // banco e rabeta
    for (const x of [-0.08, 0.08]) q.vara([x, 0.31, 0.68], [x, 0.98, 0.42], 0.022, a);
    q.vara([-0.33, 1.02, 0.34], [0.33, 1.02, 0.34], 0.018, p); q.vara([0.16, 0.26, 0.1], [0.16, 0.36, -0.8], 0.045, a);
    q.cx(-0.09, 0.09, 0.82, 0.98, 0.44, 0.54, a, { sem: 'BNS' }); q.cx(-0.09, 0.09, 0.82, 0.98, 0.44, 0.541, E(P.LISO, 0xffe9b8, { luz: 0.12 }), { sem: 'BNTLO' });
    q.quad([-0.07, 0.62, 0.99], [0.07, 0.62, 0.99], [0.07, 0.66, 0.42], [-0.07, 0.66, 0.42], e); q.cx(-0.07, 0.07, 0.60, 0.67, -0.846, -0.70, E(P.LISO, 0xd8201a, { luz: 0.08 }), { sem: 'BSTLO' });
  },
  bicicleta(q, d, K) {
    // pneu e raio em linhas: é fino como o de verdade, e não custa triângulo
    const e = d(P.LISO, q.m.cor), p = d(P.LISO, PRETO), linha = (a, b) => K.fios.push(...q.w(...a), ...q.w(...b));
    for (const z of [0.52, -0.52]) for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2, b = (i + 1) / 14 * PI * 2, em = (t, r) => [0, 0.33 + r * Math.cos(t), z + r * Math.sin(t)]; linha(em(a, 0.32), em(b, 0.32)); linha(em(a, 0.29), em(b, 0.29)); if (i % 2) linha(em(a, 0.30), [0, 0.33, z]); }
    for (const [a, b] of [[[0, 0.33, 0.52], [0, 0.90, 0.38]], [[0, 0.33, -0.52], [0, 0.76, -0.2]], [[0, 0.30, -0.04], [0, 0.82, -0.22]], [[0, 0.30, -0.04], [0, 0.78, 0.40]], [[0, 0.76, -0.2], [0, 0.78, 0.40]]]) q.vara(a, b, 0.018, e);
    linha([0, 0.33, -0.52], [0, 0.30, -0.04]); q.vara([-0.26, 0.92, 0.36], [0.26, 0.92, 0.36], 0.014, p); q.cx(-0.07, 0.07, 0.82, 0.88, -0.36, -0.14, p);
  },
  botijao(q, d) { const e = d(P.LISO, 0x2f6ea6); q.cil(0, 0, 0.18, 0.18, 0.02, 0.32, 6, e, { tampa: null }); q.cil(0, 0, 0.18, 0, 0.32, 0.50, 6, e, { tampa: null }); q.cil(0, 0, 0.11, 0.10, 0.38, 0.52, 3, d(P.LISO, 0x9aa0a4)); },
  engradado(q, d) { const c = [0xc8321f, 0xf0b400, 0x2f6da8][q.m.semente % 3], e = d(P.LISO, c); q.cx(-0.22, 0.22, 0, 0.27, -0.16, 0.16, e, { sem: 'BT' }); q.cx(-0.21, 0.21, 0.29, 0.56, -0.155, 0.155, e, { topo: d(P.LISO, 0x2a1c10) }); for (const [x, z] of [[-0.1, 0.05], [0.08, -0.04]]) q.cil(x, z, 0.03, 0, 0.55, 0.68, 3, d(P.LISO, 0x5a3a18, T.POLIDO), { tampa: null }); },
  pneu(q, d) {
    for (let k = 0; k < 3; k++) q.cil((k - 1) * 0.02, 0, 0.29, 0.31, k * 0.19, k * 0.19 + 0.185, 8, d(P.LISO, k === 2 && q.m.semente % 2 ? 0xe6e0d2 : 0x232326), { tampa: k === 2 ? d(P.LISO, 0x1b1b1d) : null });
    q.tampa(0.02, 0.557, 0, 0.16, 5, d(P.LISO, 0x050505)); if (q.m.semente % 2) folhagem(q, 0.55, 0.5, 4, q.m.semente);
  },
  lixeira(q, d) { const c = [0x3f6b4a, 0x5a5e62, 0x2f5f8a][q.m.semente % 3]; q.cil(0, 0, 0.20, 0.25, 0, 0.70, 8, d(P.LISO, c), { tampa: null }); q.cil(0, 0, 0.26, 0.24, 0.70, 0.76, 8, d(P.LISO, claro(c, 1.2))); },
  sacoLixo(q, d) { const e = d(P.LISO, 0x1a1b1e, T.POLIDO); q.bola(-0.06, 0.18, 0, 0.24, 0.20, 0.20, e); q.bola(0.17, 0.13, 0.08, 0.16, 0.15, 0.15, e); q.vara([-0.06, 0.34, 0], [-0.02, 0.44, 0.02], 0.025, e); },
  vaso(q, d) {
    const s = q.m.semente || 7, c = [0xb0593a, 0xd8d0c0, 0x2f6da8, 0xe0a83a][s % 4];
    q.cil(0, 0, 0.12, 0.17, 0, 0.28, 5, d(P.LISO, c), { tampa: null });
    if (s % 5 < 2) q.bola(0, 0.44, 0, 0.20, 0.22, 0.20, d(P.FOLHA, [0x4c8a3c, 0x6a9a44][s % 2]), 5); else folhagem(q, 0.24, 0.42 + (s % 5) * 0.07, 3, s, s % 3 ? 0x3f7a34 : 0x5c8a3a);
    if (s % 4 === 1) for (let i = 0; i < 3; i++) q.cil(0.10 * Math.sin(i * 2.1), 0.10 * Math.cos(i * 2.1), 0.045, 0, 0.62 + i * 0.04, 0.70 + i * 0.04, 4, d(P.LISO, [0xe0559a, 0xf0c030, 0xd8392b][i]), { tampa: null });
  },
  isopor(q, d) { const s = q.m.semente || 0; q.cx(-0.30, 0.30, 0, 0.38, -0.20, 0.20, d(P.LISO, s % 3 ? 0xd4d1c6 : 0x2f6da8), { sem: 'BT' }); q.cx(-0.32, 0.32, 0.38, 0.46, -0.22, 0.22, d(P.LISO, s % 3 ? 0xc2c0b6 : 0xd4d1c6)); },
  carrinhoMao(q, d) {
    const c = d(P.LISO, 0xc8792a), f = d(P.LISO, 0x3a3d40); q.prisma([[-0.30, 0.30], [-0.36, 0.54], [0.46, 0.54], [0.22, 0.26]].reverse(), -0.28, 0.28, [c, d(P.CONCRETO, 0x9a9184), c, c], false, c);
    q.disco(0, 0.17, 0.52, 0.17, 0.05, 7, f); for (const x of [-0.2, 0.2]) { q.vara([x, 0.22, 0.5], [x * 1.3, 0.46, -0.78], 0.02, f); q.vara([x, 0.3, -0.22], [x, 0, -0.3], 0.02, f); }
  },
  cimento(q, d) { for (const [y, k] of [[0, 0], [0.14, 0.03], [0.28, -0.02]]) q.cx(-0.33 + k, 0.33 + k, y + 0.004, y + 0.138, -0.22, 0.22, d(P.LISO, y > 0.2 ? 0xb9b1a0 : 0xa79f8f)); q.cx(-0.12, 0.10, 0.418, 0.424, -0.14, 0.14, d(P.LISO, 0x2f6da8), { sem: 'BLONS' }); },
  /* torre de caixas de som ao lado do palco */
  torreSom(q, d) {
    q.cx(-0.56, 0.56, 0, 2.64, -0.42, 0.42, d(P.LISO, 0x17181a), { sombra: true }); const uv = ['som2', 'som'];
    for (let k = 0; k < 2; k++) q.arte(uv[k], 'S', 0.426, -0.54, 0.54, 0.03 + k * 1.31, 1.31 + k * 1.31, E(P.LETREIRO, 0xffffff, { luz: 0.6, sem: k * 60, tr: T.PISCA }));
  },
  /* a lona da bebida: balcão com garrafa e copo, isopor atrás, teto listrado com saia e a lâmpada no meio */
  tenda(q, d, K) {
    const m = d(P.MADEIRA, 0x7a5632), t = E(P.LISTRA, q.m.cor, { ao0: 0.9 }), H = 2.1, C = [[-1.3, -0.95], [1.3, -0.95], [1.3, 0.95], [-1.3, 0.95]];
    q.cx(-1.20, 1.20, 0, 1.0, 0.50, 0.82, d(P.TIJOLO_PINTADO, q.m.cor), { sombra: true }); q.cx(-1.24, 1.24, 1.0, 1.05, 0.46, 0.86, m); q.arte('GELO', 'S', 0.826, -0.55, 0.55, 0.28, 0.83, E(P.LETREIRO, 0xffffff, { luz: 0.6 }));
    for (const [x, z] of C) q.vara([x * 0.94, 0, z * 0.905], [x * 0.94, H, z * 0.905], 0.03, m);
    for (let i = 0; i < 4; i++) { const [a, b] = C[i], [e, f] = C[(i + 1) % 4]; q.pano([e, H, f], [a, H, b], [0, 2.72, 0], [0, 2.72, 0], t, null, true); q.pano([e, H - 0.24, f], [a, H - 0.24, b], [a, H, b], [e, H, f], t); }
    for (const [x, c, h] of [[-0.95, 0x2f6b3a, 0.28], [-0.78, 0x7a4a1c, 0.28], [-0.62, 0x2f6b3a, 0.28], [0.72, 0xb98a2c, 0.32], [0.9, 0x3a5f8a, 0.30]]) q.cil(x, 0.66, 0.05, 0.025, 1.05, 1.05 + h, 4, d(P.LISO, c, T.POLIDO), { tampa: null });
    const l = q.w(0, 2.0, 0.1); K.halos.push(...l, 1, 0.72, 0.36, 1.4); K.lampadas.push({ x: l[0], y: l[1], z: l[2], cor: [1, 0.68, 0.34], raio: 5.5, forca: 1.2 });
  },
  /* carrocinha de cachorro-quente: lataria pintada, vidro e o toldo listrado */
  carrocinha(q, d) {
    const c = d(P.LISO, q.m.cor), f = d(P.LISO, 0x8d9396, T.METAL), t = E(P.LISTRA, q.m.cor, { ao0: 0.9 });
    q.cx(-0.62, 0.62, 0.24, 0.92, -0.34, 0.34, c, { sombra: true, sem: '' }); q.cx(-0.62, 0.62, 0.92, 0.96, -0.36, 0.36, f); q.cx(-0.50, 0.50, 0.96, 1.28, -0.28, 0.28, f, { sem: 'BLONS' });
    for (const [l, u, w] of [['S', 0.28, 0.50], ['N', -0.28, 0.50], ['L', 0.50, 0.28], ['O', -0.50, 0.28]]) q.arte('jVidraca', l, u, -w, w, 0.96, 1.28, E(P.JANELA, 0xffcf8a, { luz: 0.6 }));
    q.arte('barraca', 'S', 0.346, -0.58, 0.58, 0.30, 0.90, E(P.LETREIRO, 0xffffff, { luz: 0.5 }));
    for (const x of [-0.60, 0.60]) { q.vara([x, 0.92, 0], [x, 1.98, 0], 0.02, f); q.disco(x * 0.9, 0.24, 0.30, 0.24, 0.04, 8, d(P.LISO, 0x232326)); }
    q.pano([-0.70, 1.92, 0.46], [0.70, 1.92, 0.46], [0.70, 2.10, 0], [-0.70, 2.10, 0], t, null, true); q.pano([0.70, 1.92, -0.46], [-0.70, 1.92, -0.46], [-0.70, 2.10, 0], [0.70, 2.10, 0], t, null, true);
  },
  latao(q, d) { barril(q, d, [0x2f5f8a, 0x9c3a28, 0x5a6a3a, 0xc08a2a][(q.m.semente || 0) % 4]); },
  fogueira(q, d) {
    barril(q, d, 0x6a3a26);
    for (const [x, z, r, h] of [[0, 0, 0.23, 0.85], [0.08, -0.06, 0.15, 0.62], [-0.09, 0.07, 0.14, 0.55]]) { const e = E(P.FOGO, 0xffffff, { sem: x * 400 + 99 }); q.cil(x, z, r, 0.0, 0.80, 0.80 + h, 5, e, { tampa: null }); }
  },
  sacos(q, d) {
    // fiada desencontrada, cada saco com a ponta murcha: a pilha de verdade não é bloco
    for (let j = 0; j < 4; j++) { const n = j === 3 ? 3 : 4, l = j === 3 ? 1.44 : 1.84; for (let i = 0; i < n; i++) { const w = l / n, x = -l / 2 + w * (i + 0.5), k = ((i * 7 + j * 5) % 5) * 0.012; q.cx(x - w / 2 + 0.012, x + w / 2 - 0.012, j * 0.215, j * 0.215 + 0.225, -0.21 + k, 0.21 - k, d(P.TERRA, [0xb8a47a, 0xa8946a, 0xc4b08a][(i + j) % 3])); } }
  },
  tijolos(q, d) { const e = d(P.TIJOLO, 0xb5613c); q.cx(-0.40, 0.40, 0, 0.44, -0.21, 0.21, e); q.cx(-0.40, 0.12, 0.44, 0.60, -0.21, 0.21, e); },
  placa(q, d) { const n = ['VENDE', 'ALUGA', 'GELO', 'CAO'][q.m.semente % 4], h = n === 'CAO' ? 0.36 : 0.36; for (const x of [-0.26, 0.26]) q.vara([x, 0, 0], [x, 0.92, 0], 0.02, d(P.LISO, 0x6e4a2c)); q.cx(-0.32, 0.32, 0.92 - h - 0.02, 0.92, -0.03, 0.03, d(P.LISO, 0xe0d8c4), { sem: '' }); q.arte(n, 'S', 0.036, -0.31, 0.31, 0.92 - h, 0.91, E(P.LETREIRO)); q.arte(n, 'N', -0.036, -0.31, 0.31, 0.92 - h, 0.91, E(P.LETREIRO)); },
  poste(q, d, K) {
    const e = E(P.CONCRETO, 0xb4aca0), m = d(P.MADEIRA, 0x6e4a2c, T.GIRA); q.cil(0, 0, 0.13, 0.09, -0.4, 6.6, 6, e, { sombra: true, tampa: null });
    q.cx(-0.75, 0.75, 6.05, 6.15, -0.06, 0.06, m, { sem: 'TLO' }); q.cx(-0.5, 0.5, 5.35, 5.43, -0.05, 0.05, m, { sem: 'TLO' });
    if (q.m.trafo) q.cil(0.0, 0.32, 0.22, 0.22, 4.7, 5.35, 8, d(P.LISO, 0x9aa09c));
    q.vara([0, 4.9, 0], [0, 5.25, 0.95], 0.03, d(P.LISO, 0x8f9496)); q.cx(-0.09, 0.09, 5.16, 5.26, 0.82, 1.22, d(P.LISO, 0x8f9496)); q.cx(-0.07, 0.07, 5.15, 5.2, 0.86, 1.20, E(P.LISO, 0xffb347, { luz: 1 }), { sem: 'TLONS' });
    const l = q.w(0, 5.1, 1.0); K.halos.push(l[0], l[1], l[2], 1.0, 0.60, 0.22, 1.7); K.lampadas.push({ x: l[0], y: l[1], z: l[2], cor: [1.0, 0.56, 0.20], raio: 9, forca: 1.15 });
  },
  condensador(q, d, K) { q.cx(-0.39, 0.39, 0.02, 0.58, -0.16, 0.14, d(P.LISO, 0xd9d8d0), { sem: 'NS' }); q.arte('condensador', 'S', 0.14, -0.39, 0.39, 0.02, 0.58, d(P.PORTA, 0x9c9c9c)); K.fios.push(...q.w(0.3, 0.05, -0.1), ...q.w(0.3, -1.3, -0.13)); },
  sacada(q, d, K) {
    const s = q.m.semente, f = d(P.LISO, [0xe6e2d8, 0x2a2c30, q.m.cor][s % 3]), linha = (a, b) => K.fios.push(...q.w(...a), ...q.w(...b));
    q.cx(-1.18, 1.18, -0.12, 0, -0.42, 0.41, d(P.CONCRETO, 0xb8ae9c), { sem: 'N', sombra: true });
    q.vara([-1.16, 0.98, 0.38], [1.16, 0.98, 0.38], 0.028, f); for (const x of [-1.15, 1.15]) { linha([x, 0.98, -0.42], [x, 0.98, 0.38]); for (const z of [-0.2, 0.0, 0.2]) linha([x, 0, z], [x, 0.98, z]); }
    for (let x = -1.0; x < 1.1; x += 0.14) linha([x, 0, 0.38], [x, 0.98, 0.38]);
    q.arte('jPorta', 'S', -0.405, -0.62, 0.62, 0.02, 2.05, E(P.JANELA, 0xffb95e, { luz: s % 5 < 3 ? 0.75 : 0 }));
    if (s % 2) { const e = d(P.LISO, [0xc8452f, 0x2f6da8, 0xf0c030, 0xe8e2d4][s >> 2 & 3]); q.pano([0.15, 0.55, 0.42], [0.85, 0.55, 0.42], [0.85, 1.0, 0.42], [0.15, 1.0, 0.42], e); }
    if (s % 3 === 0) { q.cil(-0.95, 0.15, 0.11, 0.15, 0, 0.26, 5, d(P.LISO, 0xb0593a), { tampa: null }); folhagem(q, 0.22, 0.4, 4, s, 0x3f7a34, -0.95, 0.15); }
  },
  letreiro(q, d, K) {
    q.cx(-1.2, 1.2, 0.04, 0.62, -0.04, 0.04, d(P.LISO, 0x1d1a1a), { sem: '', sombra: true }); for (const l of ['S', 'N']) q.arte(q.m.arte, l, l === 'S' ? 0.045 : -0.045, -1.18, 1.18, 0.06, 0.60, E(P.LETREIRO, 0xffffff, { luz: 0.95 }));
    for (const x of [-0.9, 0.9]) q.vara([x, -0.02, -0.3], [x, 0.5, -0.04], 0.02, d(P.LISO, 0x6d7174));
    const p = q.w(0, 0.3, 0.5); K.halos.push(p[0], p[1], p[2], 1, 0.4, 0.3, 1.5); K.lampadas.push({ x: p[0], y: p[1], z: p[2], cor: q.m.arte === 'MOTOTAXI' ? [0.3, 1, 0.45] : [1, 0.35, 0.25], raio: 6, forca: 0.8 });
  },
  portico(q, d) {
    const b = E(P.TIJOLO_PINTADO, 0xe0a83a), c = E(P.CONCRETO, 0xb4aca0);
    for (const x of [-3.05, 3.05]) { q.cx(x - 0.25, x + 0.25, 0.5, 5.0, -0.25, 0.25, b, { sombra: true, sem: 'BT' }); q.cx(x - 0.32, x + 0.32, 5.0, 5.14, -0.32, 0.32, c, { sombra: true, sem: '' }); q.cx(x - 0.31, x + 0.31, -0.6, 0.55, -0.31, 0.31, c); }
    q.cx(-3.45, 3.45, 4.10, 5.02, -0.30, 0.30, E(P.LISO, 0x2a2019), { sombra: true, sem: '' });
    for (const x of [-2.0, 0, 2.0]) q.vara([x, 5.02, 0], [x * 1.05, 5.75, 0], 0.02, E(P.LISO, 0x6d7174));
  },
  /* ---- lugares ---- */
  gol(q, d, K) {
    const e = d(P.LISO, 0xf4f2ea), rede = (a, b) => K.fios.push(...q.w(...a), ...q.w(...b)), s = { sombra: true };
    for (const x of [-1.66, 1.66]) q.cx(x - 0.04, x + 0.04, 0, 2.16, 0.36, 0.44, e, s); q.cx(-1.62, 1.62, 2.08, 2.16, 0.36, 0.44, e, { ...s, sem: 'LO' });
    // a rede: cai do travessão até o chão, 80 cm atrás
    for (let i = 0; i <= 12; i++) { const x = -1.62 + i * 0.27; rede([x, 2.08, 0.40], [x, 1.9, 0.0]); rede([x, 1.9, 0.0], [x, 0, -0.42]); }
    for (let j = 0; j <= 7; j++) { const y = 1.9 * j / 7, z = -0.42 + 0.42 * j / 7; rede([-1.62, y, z], [1.62, y, z]); for (const x of [-1.62, 1.62]) rede([x, y, z], [x, y, 0.40]); }
  },
  alambrado(q, d, K) {
    const e = d(P.LISO, 0x5f8a6a), s = { sombra: true, tampa: null }; for (const x of [-1.5, 1.5]) q.cil(x, 0, 0.04, 0.04, -0.3, 3.0, 5, e, s);
    q.vara([-1.5, 2.98, 0], [1.5, 2.98, 0], 0.025, e); const linha = (a, b) => K.fios.push(...q.w(...a), ...q.w(...b));
    for (let k = -9; k < 10; k++) for (const v of [1, -1]) { const x0 = k * 0.32, y = x => (v > 0 ? x - x0 : 3 - (x - x0)), a = Math.max(-1.5, x0), b = Math.min(1.5, x0 + 3); if (b > a) linha([a, y(a), 0], [b, y(b), 0]); }
  },
  /* amendoeira de praça: copa em andares, larga e chata */
  arvore(q, d) {
    const t = d(P.CONCRETO, 0x7a6248), so = { sombra: true, tampa: null }; q.cil(0, 0, 0.26, 0.18, -0.1, 2.7, 8, t, so);
    for (const [x, z] of [[1.1, 0.5], [-0.9, 0.8], [-0.3, -1.1]]) q.vara([0, 2.3, 0], [x, 3.7, z], 0.08, t, true);
    for (const [x, y, z, r, h, c] of [[0.9, 3.7, 0.5, 1.7, 0.62, 0x4f8a3a], [-1.0, 3.9, 0.7, 1.6, 0.6, 0x5c9a42], [-0.2, 4.0, -1.2, 1.6, 0.6, 0x477f36], [0, 4.7, 0, 1.6, 0.75, 0x66a548]]) q.bola(x, y, z, r, h, r, d(P.FOLHA, c), 9, true);
  },
  guardasol(q, d) {
    const c = q.m.cor || 0xcfcabd, h = d(P.LISO, 0xd0ccc2); q.vara([0, 0, 0], [0, 2.4, 0], 0.028, h);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, b = (i + 1) / 8 * PI * 2, p = [Math.sin(a) * 1.15, 1.98, Math.cos(a) * 1.15], r = [Math.sin(b) * 1.15, 1.98, Math.cos(b) * 1.15], e = E(P.LISO, i % 2 ? c : 0xcfcabd, { sem: i }); q.quad(p, r, [0, 2.46, 0], [0, 2.46, 0], e, null, true); q.quad(r, p, [0, 2.44, 0], [0, 2.44, 0], E(P.LISO, claro(i % 2 ? c : 0xcfcabd, 0.7))); }
  },
  /* a caixa d'água da comunidade: quatro pés, cinta, tanque com mural na metade que a estrada vê */
  tanqueLaje(q, d, K) {
    const c = d(P.CONCRETO, 0xb4aca0), s = { sombra: true }, N = 16, R = 1.93, uv = uvDaArte('muralAgua'), azul = d(P.PINTURA, 0x2f7fb0), h0 = 1.5, h1 = h0 + 0.65, h2 = h1 + 1.9, h3 = h0 + 3.2;
    for (const x of [-1.25, 1.25]) for (const z of [-1.25, 1.25]) q.cx(x - 0.18, x + 0.18, 0, 1.2, z - 0.18, z + 0.18, c, s);
    q.cx(-1.45, 1.45, 1.2, h0, -1.45, 1.45, c, { ...s, sem: '' });
    for (let i = 0; i < N; i++) {                                      // a frente é +z; o mural cobre a metade dela
      const a = (i / N - 0.25) * PI * 2, b = ((i + 1) / N - 0.25) * PI * 2, p = (t, y, r = R) => [Math.sin(t) * r, y, Math.cos(t) * r], frente = i < N / 2, u = k => uv[0] + (uv[2] - uv[0]) * k / (N / 2);
      if (frente) { q.quad(p(a, h1), p(b, h1), p(b, h2), p(a, h2), E(P.SOBRE + P.PINTURA, 0x2f7fb0, { luz: 0.3 }), [u(i), uv[1], u(i + 1), uv[3]], true); q.quad(p(a, h0), p(b, h0), p(b, h1), p(a, h1), azul, null, true); q.quad(p(a, h2), p(b, h2), p(b, h3), p(a, h3), azul, null, true); }
      else q.quad(p(a, h0), p(b, h0), p(b, h3), p(a, h3), azul, null, true);
      q.quad(p(a, h3, R + 0.08), p(b, h3, R + 0.08), [0, h3 + 0.45, 0], [0, h3 + 0.45, 0], d(P.ZINCO, 0xb9c0c2), null, true);
    }
    const linha = (a, b) => K.fios.push(...q.w(...a), ...q.w(...b)); for (const x of [-0.2, 0.2]) linha([R + 0.1, 0, x], [R + 0.1, h3 + 0.3, x]); for (let y = 0.4; y < h3 + 0.3; y += 0.4) linha([R + 0.1, y, -0.2], [R + 0.1, y, 0.2]);
    const l = q.w(0, h3 + 0.7, 0); K.halos.push(l[0], l[1], l[2], 1, 0.16, 0.10, 2.2); const m = q.w(0, h2, 2.6); K.lampadas.push({ x: m[0], y: m[1], z: m[2], cor: [0.7, 0.9, 1], raio: 7, forca: 1.1 });
  },
  braco(q, d, K) {
    const f = d(P.LISO, 0x8f9496); q.vara([0, 0, 0], [0, 0.42, 0.72], 0.03, f); q.cx(-0.09, 0.09, 0.36, 0.46, 0.60, 1.0, f); q.cx(-0.07, 0.07, 0.35, 0.40, 0.64, 0.98, E(P.LISO, 0xffb347, { luz: 1 }), { sem: 'TLONS' });
    const l = q.w(0, 0.28, 0.82); K.halos.push(l[0], l[1], l[2], 1.0, 0.60, 0.22, 1.7); K.lampadas.push({ x: l[0], y: l[1], z: l[2], cor: [1.0, 0.56, 0.20], raio: 8.5, forca: 1.1 });
  },
  guarita(q, d) {
    const s = { sombra: true }, m = d(P.MADEIRA, 0x7a5632); for (const [x0, x1, , , z0, z1] of TIPOS.guarita.caixas.slice(0, 4)) q.cx(x0, x1, 0, 2.35, z0, z1, m, s);
    q.cx(-1.9, 1.9, 2.35, 2.42, -1.9, 1.9, d(P.ZINCO, 0xa9b0b2), { ...s, sem: '' }); q.cx(-1.66, 1.66, 2.22, 2.32, -1.63, -1.57, m, { sem: 'T' }); q.cx(-1.66, 1.66, 2.22, 2.32, 1.57, 1.63, m, { sem: 'T' });
  },
  /* pórtico de alumínio com refletor: a luz do baile */
  trelica(q, d, K) {
    const e = d(P.LISO, 0xb4babd, T.METAL), s = { sombra: true }, linha = (a, b) => K.fios.push(...q.w(...a), ...q.w(...b));
    for (const x of [-3.55, 3.55]) q.cx(x - 0.08, x + 0.08, 0, 4.9, -0.08, 0.08, e, s); q.cx(-3.63, 3.63, 4.66, 4.90, -0.10, 0.10, e, { ...s, sem: '' });
    for (let i = 0; i < 6; i++) {
      const x = -3.0 + i * 1.2, c = [0xff3bd0, 0x19e0ff, 0xffb82e, 0x7a5cff][i % 4], rgb = [[1, 0.23, 0.82], [0.1, 0.88, 1], [1, 0.72, 0.18], [0.45, 0.36, 1]][i % 4], z = 0.28;
      q.cil(x, z, 0.14, 0.08, 4.30, 4.62, 6, d(P.LISO, 0x1a1b1e), { tampa: null }); q.cil(x, z, 0.0, 0.12, 4.27, 4.34, 6, E(P.LISO, c, { luz: 1, tr: T.PISCA, sem: i * 40 }), { tampa: null }); linha([x, 4.6, z], [x, 4.8, 0.08]);
      const l = q.w(x, 4.24, z); K.halos.push(l[0], l[1], l[2], ...rgb, 2);
    }
  },
  /* ---- mansão ---- */
  trono(q, d) {
    const o = d(P.LISO, 0xe0a92e, T.METAL), v = d(P.LISO, 0x8f1420);
    q.cx(-0.50, 0.50, 0, 0.10, -0.45, 0.45, o); q.cx(-0.44, 0.44, 0.10, 0.36, -0.42, 0.38, d(P.LISO, 0x4a0c14)); q.cx(-0.40, 0.40, 0.36, 0.50, -0.30, 0.42, v, { sem: 'BN' });
    q.cx(-0.50, 0.50, 0.10, 1.62, -0.45, -0.30, o); q.cx(-0.36, 0.36, 0.52, 1.46, -0.30, -0.26, v, { sem: 'BN' });
    for (const x of [-0.42, 0.42]) { q.cx(x - 0.08, x + 0.08, 0.10, 0.70, -0.30, 0.40, o); q.cil(x, 0.36, 0.08, 0.10, 0.70, 0.80, 6, o); q.cil(x * 1.02, -0.375, 0.075, 0.0, 1.62, 1.90, 6, o, { tampa: null }); }
    q.cil(0, -0.375, 0.20, 0.0, 1.62, 1.98, 4, o, { tampa: null }); q.bola(0, 1.70, -0.29, 0.06, 0.06, 0.05, d(P.LISO, 0xc8142a, T.POLIDO), 5);
  },
  sofaLuxo(q, d) { estofado(q, d, 1.30, 3, [[-0.86, 0xd2a437], [0.84, 0x1f6f68]]); },
  poltrona(q, d) { estofado(q, d, 0.55, 1, [[0.08, 0xd2a437]]); },
  mesaCentro(q, d) {
    q.cx(-0.45, 0.45, 0, 0.30, -0.22, 0.22, d(P.LISO, 0xd2a437, T.METAL), { sem: 'BT' }); q.cx(-0.65, 0.65, 0.30, 0.40, -0.35, 0.35, d(P.LISO, 0x26292c, T.POLIDO));
    for (const [x, z, a, c] of [[-0.38, 0.05, 0.05, 0xc8452f], [-0.22, -0.12, -0.06, 0x28a0b8]]) q.quad([x - 0.11, 0.408, z + 0.15], [x + 0.11, 0.408, z + 0.15 + a], [x + 0.11 - a, 0.408, z - 0.15 + a], [x - 0.11 - a, 0.408, z - 0.15], d(P.LISO, c, T.RENTE));      // revista
    q.cx(0.02, 0.07, 0.40, 0.425, -0.05, 0.14, d(P.LISO, PRETO), { sem: 'BN' }); q.cil(0.38, 0, 0.09, 0.17, 0.40, 0.49, 6, d(P.LISO, 0xe9e4da), { tampa: d(P.LISO, 0xe8762c) }); q.cil(0.2, -0.2, 0.035, 0.045, 0.40, 0.52, 5, d(P.LISO, 0xc9862f, T.POLIDO));
  },
  /* a água acesa de dia e de noite: é o que se vê da porta */
  aquario(q, d, K) {
    const m = d(P.MADEIRA, 0x4a2c1a), l = q.w(0, 1.0, 0.5); q.cx(-0.75, 0.75, 0, 0.74, -0.21, 0.21, m, COSTAS); q.cx(-0.75, 0.75, 1.32, 1.42, -0.21, 0.21, m, COSTAS); q.cx(-0.73, 0.73, 0.74, 1.32, -0.19, 0.19, E(P.LISO, 0x1590b4, { luz: 0.4, tr: T.SEMPRE }), { sem: 'BTNS' });
    q.arte('aquario', 'S', 0.20, -0.73, 0.73, 0.74, 1.32, E(P.LETREIRO, 0xffffff, { luz: 0.5, tr: T.SEMPRE })); K.halos.push(...l, 0.2, 0.75, 1, 1.3);
  },
  /* o bar debaixo da escada: couro na frente, pedra polida em cima e a fita de luz na beira */
  balcaoBar(q, d) {
    q.cx(-0.73, 0.73, 0, 1.02, -0.22, 0.20, d(P.MADEIRA, 0x4a2c1a), { sem: 'BT' }); q.cx(-0.75, 0.75, 1.02, 1.08, -0.26, 0.26, d(P.LISO, 0x26292c, T.POLIDO)); q.arte('capitone', 'S', 0.206, -0.69, 0.69, 0.10, 0.92, d(P.PORTA, 0x9c9c9c, T.RENTE)); q.quad([-0.73, 0.95, 0.21], [0.73, 0.95, 0.21], [0.73, 1.0, 0.21], [-0.73, 1.0, 0.21], E(P.LISO, 0xff3bd0, { luz: 0.6, tr: T.SEMPRE | T.RENTE }));
    for (const [x, z, h, c] of [[-0.55, -0.08, 0.30, 0x2f6b3a], [-0.42, -0.02, 0.28, 0xb98a2c]]) quebra(q, 'garrafa', () => q.cil(x, z, 0.05, 0.02, 1.08, 1.08 + h, 5, d(P.LISO, c, T.POLIDO), { tampa: null }), { cor: c }); for (const x of [0.05, 0.25]) quebra(q, 'copo', () => q.cil(x, 0.1, 0.03, 0.045, 1.08, 1.20, 5, d(P.LISO, 0xdfe9ec, T.POLIDO), { tampa: null }), { cor: 0xdfe9ec }); quebra(q, 'lata', () => q.cil(0.5, 0, 0.10, 0.13, 1.08, 1.28, 6, d(P.LISO, 0xaab0b4, T.METAL), { tampa: d(P.LISO, 0xdff4ff) }), { cor: 0xaab0b4 });
  },
  sinuca(q, d) { const m = d(P.MADEIRA, 0x5a2f18); q.cx(-1.10, 1.10, 0.58, 0.84, -0.62, 0.62, m, { sem: 'BT' }); q.tampo('sinuca', 0.84, -1.10, 1.10, -0.62, 0.62, d(P.PORTA, 0x9c9c9c)); for (const x of [-0.84, 0.84]) q.cx(x - 0.13, x + 0.13, 0, 0.58, -0.40, 0.40, m, { sem: 'BT' }); q.vara([-0.95, 0.87, -0.42], [0.35, 0.87, -0.5], 0.014, d(P.LISO, 0xe0c890)); },
  /* a pia comprida: armário branco, pedra preta, cuba, torneira, escorredor, cafeteira e a tábua */
  bancada(q, d) {
    const p = d(P.LISO, 0x26292c, T.POLIDO), a = d(P.LISO, 0xbfc4c6, T.METAL); q.cx(-1.60, 1.60, 0, 0.86, -0.28, 0.24, d(P.LISO, 0xe6e0d4), { sem: 'BNTS' }); q.arte('gabinete', 'S', 0.24, -1.60, 1.60, 0, 0.86, d(P.PORTA, 0x9c9c9c)); q.cx(-1.60, 1.60, 0.86, 0.90, -0.28, 0.28, p, COSTAS);
    q.quad([-0.35, 0.906, 0.18], [0.35, 0.906, 0.18], [0.35, 0.906, -0.16], [-0.35, 0.906, -0.16], d(P.LISO, 0x8d9396, T.POLIDO | T.RENTE)); q.vara([0, 0.90, -0.21], [0, 1.20, -0.21], 0.018, a); q.vara([0, 1.19, -0.22], [0, 1.15, -0.02], 0.016, a);
    q.cx(0.50, 0.92, 0.90, 0.95, -0.20, 0.10, a, COSTAS); for (const x of [0.58, 0.66, 0.74]) q.cx(x, x + 0.02, 0.94, 1.15, -0.16, 0.06, d(P.LISO, 0xf7f4ea), { sem: 'B' }); q.cx(-1.38, -1.14, 0.90, 1.24, -0.20, 0.04, d(P.LISO, 0xc8321f, T.POLIDO), COSTAS); q.cil(-1.26, 0.12, 0.06, 0.05, 0.90, 1.02, 6, d(P.LISO, 0x2a160c, T.POLIDO));
    q.cil(-0.72, 0, 0.13, 0.17, 0.90, 1.0, 6, d(P.LISO, 0x2f6da8), { tampa: d(P.LISO, 0xe8a83a) }); q.cx(1.10, 1.44, 0.90, 0.92, -0.14, 0.12, d(P.MADEIRA, 0xb08a5a), COSTAS);
  },
  /* a mesa do café: prato, xícara e pão são a arte do tampo; o bule e a jarra, de pé */
  mesaJantar(q, d) {
    const m = d(P.MADEIRA, 0x6e4426); q.cx(-0.95, 0.95, 0.70, 0.76, -0.42, 0.42, m, { sem: 'BT' }); q.tampo('mesaPosta', 0.76, -0.95, 0.95, -0.42, 0.42, d(P.PORTA, 0x9c9c9c)); q.cx(-0.55, 0.55, 0, 0.70, -0.14, 0.14, m, { sem: 'BT' });
    q.cil(0.32, 0.02, 0.07, 0.05, 0.76, 0.98, 6, d(P.LISO, 0xc8321f, T.POLIDO)); q.cil(-0.32, -0.02, 0.055, 0.065, 0.76, 0.99, 6, d(P.LISO, 0xe8962c, T.POLIDO));
  },
  capacho(q, d) { q.tampo('capacho', 0.014, -0.60, 0.60, -0.35, 0.35, d(P.PORTA, 0x9c9c9c, T.RENTE)); },
  bola(q, d) { q.bola(0, 0.11, 0, 0.11, 0.11, 0.11, d(P.LISO, 0xf4f2ea), 6); },
  cofre(q, d) { q.cx(-0.45, 0.45, 0.06, 1.18, -0.38, 0.36, d(P.LISO, 0x3b4147, T.POLIDO), FRENTE); q.cx(-0.40, 0.40, 0, 0.06, -0.33, 0.32, d(P.LISO, PRETO)); q.arte('cofre', 'S', 0.36, -0.45, 0.45, 0.06, 1.18, d(P.PORTA, 0x9c9c9c)); },
  telao(q, d) { q.cx(-1.10, 1.10, 0, 0.42, -0.22, 0.22, d(P.LISO, 0xe9e4da)); q.cx(-1.06, 1.06, 0.06, 0.36, 0.22, 0.225, d(P.MADEIRA, 0x5a3a24, T.GIRA)); q.cx(-1.0, 1.0, 0.62, 1.80, -0.16, -0.08, d(P.LISO, PRETO, T.POLIDO), { sem: '' }); tela(q, -0.075, -0.97, 0.97, 0.65, 1.77); q.cx(-0.2, 0.2, 0.42, 0.62, -0.14, -0.10, d(P.LISO, PRETO)); },
  leao(q, d) {
    const o = d(P.LISO, 0xe0a92e, T.METAL), s = { sombra: true };
    q.cx(-0.40, 0.40, 0, 0.54, -0.70, 0.70, d(P.LISO, 0xb9b3a6), s); q.cx(-0.44, 0.44, 0.54, 0.62, -0.74, 0.74, d(P.LISO, 0xc6c0b2), s);
    q.prisma([[-0.56, 0.62], [-0.60, 0.92], [-0.42, 1.16], [0.02, 1.46], [0.30, 1.30], [0.34, 0.62]].reverse(), -0.21, 0.21, o, true, o, 0.05);      // tronco sentado
    for (const x of [-0.24, 0.24]) { q.bola(x, 0.84, -0.32, 0.13, 0.24, 0.28, o, 6, true); q.cx(x * 0.62 - 0.07, x * 0.62 + 0.07, 0.62, 1.16, 0.26, 0.42, o, s); q.cx(x * 0.62 - 0.08, x * 0.62 + 0.08, 0.62, 0.72, 0.42, 0.56, o); }
    q.bola(0, 1.46, 0.26, 0.31, 0.37, 0.27, d(P.LISO, 0xb87f1c, T.METAL), 8, true);                                                                    // juba
    q.cx(-0.15, 0.15, 1.36, 1.68, 0.36, 0.56, o, s); q.cx(-0.09, 0.09, 1.36, 1.50, 0.56, 0.68, o); for (const x of [-0.07, 0.07]) q.cx(x - 0.02, x + 0.02, 1.56, 1.60, 0.56, 0.57, d(P.LISO, PRETO)); q.vara([0, 0.7, -0.56], [0.26, 0.98, -0.62], 0.035, o);
  },
  palmeira(q, d) {
    const h = 5.4, r = sorteio(q.m.semente * 31 + 7), t = d(P.MADEIRA, 0x9a8462), s = { sombra: true, tampa: null };
    q.cil(0, 0, 0.19, 0.13, -0.1, 0.6, 8, t, s); q.cil(0, 0, 0.13, 0.11, 0.6, h, 8, t, s); q.cil(0, 0, 0.13, 0.20, h - 0.45, h - 0.1, 5, d(P.LISO, 0x7a8a48), { tampa: null });
    for (let i = 0; i < 6; i++) {                                    // folha de duas faces inteira: quem passa embaixo é quem mais olha para ela
      const a = i / 6 * PI * 2 + r() * 0.3, L = 2.0 + r() * 0.6, c = Math.cos(a), n = Math.sin(a), sobe = i % 2 ? 0.55 : 0.15, e = E(P.LISO, [0x4f8f3a, 0x63a548, 0x3f7a30][i % 3], { sem: i * 23, ao0: 0.8, tr: T.VENTO });
      const p = (k, g, y) => [c * L * k - n * g, h + 0.1 + y, n * L * k + c * g], anel = [[0, 0.06, 0], [0.5, 0.26, sobe], [1, 0.03, sobe - 0.95]];
      for (let j = 0; j < 2; j++) { const [k0, g0, y0] = anel[j], [k1, g1, y1] = anel[j + 1]; for (const l of [-1, 1]) q.pano(p(k0, 0, y0), p(k1, 0, y1), p(k1, l * g1, y1 - g1 * 0.7), p(k0, l * g0, y0 - g0 * 0.7), e, [k0 * k0, i * 0.17, k1 * k1, i * 0.17], true, [c * 0.35 - n * l * 0.4, 0.85, n * 0.35 + c * l * 0.4]); }
    }
  },
  carrao(q, d) {
    const c = d(P.LISO, q.m.cor || 0xb8121c, T.POLIDO), v = d(P.LISO, 0x11161b, T.POLIDO), p = d(P.LISO, PRETO), s = true;
    q.prisma([[2.20, 0.30], [2.24, 0.62], [2.05, 0.78], [0.90, 0.92], [-2.05, 0.94], [-2.22, 0.78], [-2.22, 0.30]], -0.92, 0.92, c, s, c, 0.05);
    const teto = [[0.92, 0.90], [0.18, 1.34], [-1.10, 1.36], [-1.72, 0.92]]; q.prisma(teto, -0.76, 0.76, [v, c, v, null], s, v, 0.12);
    for (const z of [1.38, -1.36]) for (const x of [-0.86, 0.86]) { q.disco(x, 0.34, z, 0.34, 0.11, 10, p); q.arte('roda', x > 0 ? 'L' : 'O', x + (x > 0 ? 0.114 : -0.114), z - 0.22, z + 0.22, 0.12, 0.56, d(P.PORTA, 0x9c9c9c)); }
    for (const x of [-0.66, 0.66]) { q.cx(x - 0.18, x + 0.18, 0.60, 0.72, 2.16, 2.24, E(P.LISO, 0xfff0d0, { luz: 0.3 }), { sem: 'BNLO' }); q.cx(x - 0.18, x + 0.18, 0.70, 0.80, -2.24, -2.18, E(P.LISO, 0xe0141c, { luz: 0.25 }), { sem: 'BSLO' }); }
    q.cx(-0.4, 0.4, 0.36, 0.56, 2.19, 2.25, p, { sem: 'BNLO' }); q.cx(-0.26, 0.26, 0.42, 0.54, -2.25, -2.21, d(P.LISO, 0xe4e6e6), { sem: 'BSLO' });
  },
  tapete(q, d) { q.tampo('tapete', 0.012, -1.5, 1.5, -1.0, 1.0, d(P.PORTA, 0x9c9c9c, T.RENTE)); },
  espreguicadeira(q, d, K) { const f = d(P.LISO, 0xb9b4a8), t = d(P.PINTURA, q.m.cor || 0x2f8fc8), l = d(P.LISO, 0xd8cfbd); q.cx(-0.32, 0.32, 0.26, 0.34, -0.36, 0.94, t, { sem: '' }); q.pano([-0.32, 0.34, -0.36], [0.32, 0.34, -0.36], [0.32, 0.80, -0.92], [-0.32, 0.80, -0.92], t); q.cx(-0.24, 0.24, 0.34, 0.37, 0.30, 0.80, l, { sem: 'B' }); q.pano([-0.2, 0.62, -0.68], [0.2, 0.62, -0.68], [0.2, 0.83, -0.93], [-0.2, 0.83, -0.93], l); q.cx(-0.30, 0.30, 0, 0.26, -0.32, -0.27, f, { sem: 'BT' }); q.cx(-0.30, 0.30, 0, 0.26, 0.82, 0.87, f, { sem: 'BT' }); },
  /* ofurô: tina de ripa com cinta de aço, borda, a água acesa e o degrau */
  ofuro(q, d) {
    const m = d(P.MADEIRA, 0x8a5630), N = 10, R = 1.10, z = -0.2, b = d(P.MADEIRA, 0xa8743f), so = { sombra: true, tampa: null }, p = (i, r) => { const a = i / N * PI * 2; return [Math.sin(a) * r, 0.72, z + Math.cos(a) * r]; };
    q.cil(0, z, R, R, 0, 0.72, N, m, so); q.cil(0, z, R + 0.012, R + 0.012, 0.44, 0.52, N, d(P.LISO, 0x9aa3a8, T.METAL), { tampa: null });
    for (let i = 0; i < N; i++) q.quad(p(i, R), p(i + 1, R), p(i + 1, R - 0.13), p(i, R - 0.13), b);
    q.tampa(0, 0.70, z, R - 0.10, N, E(P.AGUA, 0x38c0e0, { luz: 0.75 })); q.cx(-0.40, 0.40, 0, 0.32, 0.92, 1.28, m, { sombra: true });
  },
  /* a estante do bar: garrafas acesas em cima, porta embaixo */
  estante(q, d) { const m = d(P.MADEIRA, 0x4a2c1a); q.cx(-0.55, 0.55, 0, 1.96, -0.15, 0.15, m, { sombra: true }); if (q.m.arte) { q.arte(q.m.arte, 'S', 0.156, -0.52, 0.52, 0.10, 1.86, q.m.arte === 'trofeus' ? E(P.LETREIRO, 0xffffff, { luz: 0.35, tr: T.SEMPRE }) : d(P.PORTA, 0x9c9c9c)); return; } for (const y of [0.95, 1.42]) q.arte('garrafas', 'S', 0.156, -0.51, 0.51, y, y + 0.44, E(P.LETREIRO, 0xffffff, { luz: 0.75 })); q.quad([-0.55, 0.84, 0.16], [0.55, 0.84, 0.16], [0.55, 0.90, 0.16], [-0.55, 0.90, 0.16], d(P.LISO, 0xd2a437, T.METAL)); },
  mesaFogo(q, d) {
    q.cx(-0.48, 0.48, 0, 0.42, -0.48, 0.48, d(P.PEDRA, 0x5f584f), { sombra: true }); q.cx(-0.30, 0.30, 0.42, 0.43, -0.30, 0.30, d(P.LISO, 0x101010), { sem: 'BLONS' });
    for (const [x, z, r, h] of [[0, 0, 0.17, 0.42], [0.13, -0.1, 0.10, 0.28], [-0.13, 0.1, 0.10, 0.32]]) q.cil(x, z, r, 0, 0.42, 0.42 + h, 5, E(P.FOGO, 0xffffff, { sem: x * 400 + 99 }), { tampa: null });
  },
  luneta(q, d) { const f = d(P.LISO, 0x2b2e32); for (let i = 0; i < 3; i++) q.vara([Math.sin(i * 2.094) * 0.26, 0, Math.cos(i * 2.094) * 0.26], [0, 1.2, 0], 0.02, f); q.vara([0, 1.42, -0.42], [0, 1.22, 0.42], 0.055, d(P.LISO, 0xd2a437, T.METAL)); q.vara([0, 1.2, 0], [0, 1.32, 0], 0.04, f); },
  vasoLuxo(q, d) { q.cil(0, 0, 0.14, 0.22, 0, 0.62, 8, d(P.LISO, 0xd2a437, T.METAL), { tampa: d(P.TERRA, 0x5a4028) }); folhagem(q, 0.58, 1.0, 7, 31, 0x3f7a34); },
  /* ---- laje ---- */
  caixadagua(q, d) {
    const c = q.m.cor, so = { sombra: true, tampa: null };
    q.cx(-0.44, 0.44, 0, 0.36, -0.44, 0.44, d(P.TIJOLO, 0xb5613c), { sombra: true, sem: 'BT' });
    q.cil(0, 0, 0.53, 0.58, 0.34, 1.18, 7, d(P.LISO, c), so); q.cil(0, 0, 0.62, 0, 1.17, 1.29, 7, d(P.LISO, claro(c, 1.12)), so);
  },
  churrasqueira(q, d) { const e = d(P.TIJOLO, 0xa85638); q.cx(-0.36, 0.36, 0, 0.84, -0.26, 0.26, e); q.cx(-0.18, 0.18, 0.84, 1.28, -0.26, 0.0, e); q.cx(-0.24, 0.24, 0.50, 0.78, 0.255, 0.265, d(P.LISO, 0x14100e), { sem: 'BNLOT' }); q.cx(-0.32, 0.32, 0.84, 0.86, 0.02, 0.25, d(P.LISO, 0x55585a), { sem: 'BNLOS' }); },
  piscininha(q, d) { q.cil(0, 0, 1.0, 1.0, 0, 0.32, 12, d(P.LISTRA, 0x2f8fc8), { tampa: d(P.LISO, 0x9fd4ea) }); q.tampa(0, 0.325, 0, 0.90, 8, E(P.AGUA, 0x38a8d0, { luz: 0.10 })); },
  espera(q, d, K) { const h = 0.55 + (q.m.semente % 4) * 0.15; q.cx(-0.10, 0.10, 0, 1.0, -0.10, 0.10, d(P.CONCRETO, 0xb0a797), { sombra: true }); for (const x of [-0.065, 0.065]) for (const z of [-0.065, 0.065]) { const a = q.w(x, 1.0, z), b = q.w(x * (1 + ((q.m.semente >> 3) % 3) * 0.4), 1.0 + h, z * 1.3); K.fios.push(...a, ...b); } },
  puxadinho(q, d) {
    const s = q.m.semente || 1, tij = s % 3 ? d(P.TIJOLO, 0xb5613c) : d(P.PINTURA, q.m.cor), z = d(s % 2 ? P.ZINCO : P.FIBRO, s % 2 ? 0xa9b0b2 : 0xa8a59a, T.GIRA);
    q.cx(-1.30, 1.30, 0, 2.20, -1.15, 1.15, tij, { sombra: true, sem: 'BT' }); q.cx(-1.42, 1.42, 2.20, 2.27, -1.27, 1.30, z, { sombra: true, sem: '' });
    q.arte(['dTabua', 'dFerro', 'dMadeira'][s % 3], 'S', 1.165, -0.95, -0.15, 0.02, 1.95, E(P.PORTA, [0x4f86a8, 0x8a4a2c, 0x5c8a5e, 0xb0b4b4][s % 4]));
    const luz = s % 5 < 3 ? 0.75 : 0;
    for (const [l, f, u] of [['S', 1.165, 0.55], ['L', 1.315, 0], ['O', -1.315, 0], ['N', -1.165, 0]]) q.arte(s % 2 ? 'jBasculante' : 'jAluminio', l, f, u - 0.38, u + 0.38, 1.05, 1.70, E(P.JANELA, 0xffb95e, { luz }));
    q.cx(-0.9, -0.7, 2.27, 2.36, 0.2, 0.42, tij);                                 // tijolo segurando a telha
  },
  cobertura(q, d) {
    const s = q.m.semente || 1, p = d(P.LISO, 0x6e4a2c), z = d(s % 2 ? P.ZINCO : P.FIBRO, [0xa9b0b2, 0xa8a59a, 0x8f5a44][s % 3]), so = { sombra: true };
    for (const [x, zz, h] of [[-1.41, -1.21, 2.2], [1.41, -1.21, 2.2], [-1.41, 1.21, 2.1], [1.41, 1.21, 2.1]]) q.vara([x, 0, zz], [x, h, zz], 0.045, p, true);
    q.cx(-1.58, 1.58, 2.20, 2.25, -1.38, 0.0, z, { ...so, sem: '' }); q.cx(-1.58, 1.58, 2.12, 2.17, 0.0, 1.38, z, { ...so, sem: '' });
  },
};
/* sofá e poltrona da mansão: meia largura, quantos assentos e as almofadas encostadas */
function estofado(q, d, L, n, almofadas) {
  const e = d(P.LISO, 0xb9ae9b), k = d(P.LISO, 0xd9d0bf), a = (L - 0.22) / n;
  q.cx(0.06 - L, L - 0.06, 0, 0.08, -0.42, 0.40, d(P.LISO, 0x4a3426)); q.cx(-L, L, 0.08, 0.32, -0.47, 0.45, e, { sem: 'BT' }); q.cx(-L, L, 0.32, 0.84, -0.47, -0.26, e); for (const x of [0.11 - L, L - 0.11]) q.cx(x - 0.11, x + 0.11, 0.32, 0.62, -0.26, 0.47, e, { sem: 'BN' });
  for (let i = 0; i < n; i++) { const x = (2 * i + 1 - n) * a; q.cx(x - a + 0.01, x + a - 0.01, 0.32, 0.45, -0.24, 0.47, k, { sem: 'BNLO' }); q.cx(x - a + 0.02, x + a - 0.02, 0.45, 0.80, -0.26, -0.15, k, { sem: 'BN' }); }
  for (const [x, c] of almofadas) q.quad([x - 0.19, 0.45, 0.04], [x + 0.19, 0.45, 0.04], [x + 0.19, 0.78, -0.13], [x - 0.19, 0.78, -0.13], d(P.LISO, c));
}
DESENHO.bancoIgreja = DESENHO.banco;
DESENHO.sofaVelho = (q, d) => { DESENHO.sofa(q, (p, c, t) => d(p, claro(c, 0.75), t)); };

/* tela de TV ligada: brilha até de dia, e pisca */
function tela(q, z, x0, x1, y0, y1) { quebra(q, 'tv', () => q.arte('tv', 'S', z, x0, x1, y0, y1, E(P.LETREIRO, 0xffffff, { luz: 0.5, sem: q.m.x * 13, tr: T.SEMPRE | T.PISCA })), { tela: true, morta: TELA_MORTA }); }
function barril(q, d, c) {
  const e = d(P.LISO, c), f = d(P.LISO, claro(c, 0.72));
  q.cil(0, 0, 0.29, 0.29, 0, 0.88, 8, e, { tampa: d(P.LISO, claro(c, 0.55)) }); for (const y of [0.27, 0.57]) q.cil(0, 0, 0.302, 0.302, y, y + 0.05, 8, f, { tampa: null });
}

/* quem se vê de longe vai na casca, com sombra; o resto some a 48 m no celular e a 75 no PC */
const NA_CASCA = new Set(['torreSom', 'carrocinha', 'tenda', 'estante', 'ofuro', 'mesaFogo', 'caixadagua', 'puxadinho', 'cobertura', 'espera', 'sacada', 'portico', 'sacos', 'latao', 'fogueira', 'poste', 'piscininha', 'leao', 'palmeira', 'letreiro', 'gol', 'alambrado', 'arvore', 'guardasol', 'tanqueLaje', 'guarita', 'trelica']);
/* e também o móvel que esconde alguém agachado (silhueta sólida de 0,45 m²): sem ele na tela a bala pararia no ar, na
   frente de quem se vê inteiro */
function abriga(m) {
  const c = m.caixas.filter(q => !q.noBullet && !q.noCollide), vao = (a, b) => Math.max(...c.map(q => q[b])) - Math.min(...c.map(q => q[a]));
  return c.length > 0 && Math.max(vao('x0', 'x1'), vao('z0', 'z1')) * vao('y0', 'y1') >= 0.45;
}
export function* desenharMoveis(K) {
  let feitos = 0;
  for (const o of [...K.casca, ...K.miudo]) o.colada = K.colada;
  for (const m of K.moveis) {
    if (++feitos % 20 === 0) yield;
    const f = DESENHO[m.tipo]; if (!f) continue;
    const o = (!m.dentro && (NA_CASCA.has(m.tipo) || abriga(m)) ? K.casca : K.miudo)[K.B(m.z)], sem = Math.floor(Math.abs(m.x * 17 + m.z * 31)) & 255;
    // móvel de dentro recebe a luz da casa; o de fora, a da rua
    const d = (pele, cor, tr = 0) => E(pele, cor, m.dentro ? { sem, tr: tr | T.DENTRO, luz: 0.5 } : { sem, tr, ao0: 0.86 });
    f(lugar(o, m), d, K);
  }
  for (const o of [...K.casca, ...K.miudo]) o.colada = null;
}
