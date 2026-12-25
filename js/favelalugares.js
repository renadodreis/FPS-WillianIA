/* ================================================================
   OS LUGARES DO MORRO QUE TÊM CARA PRÓPRIA: a sala do chefe, o baile, o
   mirante, o muro da mansão, o paredão do campinho.

   Como js/favelaenfeites.js: só o que não barra nada (tinta, luz, pano, fio).
   ================================================================ */
import { E, clamp, sorteio } from './favelaobra.js';
import { PELE as P, TRACO as T } from './pelefavela.js';
import { uvDaArte, proporcao } from './favelaatlas.js';
import { AO_PE, MURO_NOBRE, PILAR, vaosDoMuro, vaoDeRipa, tintaAvulsa } from './favelaparede.js';
import { bandeirinhas } from './favelaenfeites.js';
import { lugar } from './favelapecas.js';
import { TIPOS } from './favelamoveis.js';
import { CARTAZES, PICHO, nova } from './favelafachada.js';

const PI = Math.PI;
const CORES = [[1, 0.23, 0.82], [0.10, 0.88, 1], [1, 0.72, 0.18], [0.45, 0.36, 1]], HEX = [0xff3bd0, 0x19e0ff, 0xffb82e, 0x7a5cff];

export function lugares(K) { luzDaEscadaria(K); comodos(K); terreoDoChefe(K); salaDoChefe(K); cobertura(K); jardim(K); baile(K); mirante(K); caixaDoMorro(K); muroNobre(K); arrimos(K); pichacoes(K); }

/* lâmpada pendurada: uma gota de três triângulos (são centenas) */
export function bulbo(o, [x, y, z], e) { if (!o.leve) o.cilindro(x, z, 0.0, 0.052, y - 0.14, y - 0.03, 3, e, { fase: x * 7, tampa: null }); }
/* cordão com barriga: o fio e uma lâmpada a cada `passo` */
export function cordao(K, o, a, b, barriga, passo, cor) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(4, Math.round(L / passo)), em = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * barriga * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < n; i++) {
    K.fios.push(...em(i / n), ...em((i + 1) / n));
    const s = em((i + 0.5) / n), [hex, rgb] = cor(i); bulbo(o, s, E(P.LISO, hex, { luz: 0.9 })); K.halos.push(s[0], s[1] - 0.08, s[2], ...rgb, 0.55);
  }
}
export const quente = () => [0xffc27a, [1, 0.68, 0.32]];

/* ---------------- dentro das casas: o que se pendura na parede e o que se estende no chão ---------------- */
const PENDURA = [['quadro', 0.80, 0.56], ['cFUTEBOL', 0.46, 0.61], ['cBAILE', 0.46, 0.61], ['quadro', 0.80, 0.56], ['cGATO', 0.46, 0.61]];
function comodos(K) {
  for (const c of K.casas) {
    if (!c.entravel || c.uso === 'mansao') continue;
    const r = sorteio(c.semente ^ 0x0A12), o = K.miudo[K.B((c.z0 + c.z1) / 2)], casa = (p, cor, op) => E(p, cor, { luz: 0.5, ...op, tr: T.DENTRO | T.RENTE }), perto = K.moveis.filter(m => Math.abs(m.y - c.y0) < 0.3 && m.x > c.x0 && m.x < c.x1 && m.z > c.z0 && m.z < c.z1);
    // o meio de cada parede inteira, do lado de dentro, sem armário nem geladeira na frente
    const vagas = [];
    for (const p of K.pecas) {
      if (p.casa !== c.id || p.parte !== 'parede' || p.y0 > c.y0 + 0.2 || p.y1 < c.y0 + 2.3) continue;
      const x = p.x1 - p.x0 < 0.3, u0 = x ? p.z0 : p.x0, u1 = x ? p.z1 : p.x1, n = Math.floor((u1 - u0) / 1.5);
      for (const l of x ? 'LO' : 'SN') for (let i = 0; i < n; i++) {
        const s = l === 'L' || l === 'S' ? 1 : -1, f = x ? (s > 0 ? p.x1 : p.x0) : s > 0 ? p.z1 : p.z0, u = u0 + (u1 - u0) * (i + 0.5) / n, a = f + s * 0.2, dentro = x ? a > c.x0 && a < c.x1 : a > c.z0 && a < c.z1;
        if (dentro && ![-0.5, 0, 0.5].some(d => (x ? K.dentroDePeca(a, c.y0 + 1.6, u + d) : K.dentroDePeca(u + d, c.y0 + 1.6, a))) && !perto.some(m => TIPOS[m.tipo].h > 1.1 && Math.abs((x ? m.x : m.z) - f) < 0.6 && Math.abs((x ? m.z : m.x) - u) < 1)) vagas.push([l, f + s * 0.012, u]);
      }
    }
    if (c.uso === 'bar') { const v = vagas.find(([l]) => l === 'O'); if (v) o.face('O', v[1], v[2] - 0.5, v[2] + 0.5, c.y0 + 1.1, c.y0 + 2.35, casa(P.PORTA, 0x9c9c9c), uvDaArte('cardapio')); continue; }
    if (c.uso === 'igreja') { altar(K, o, c, casa); continue; }
    for (let k = 0; k < 2 && vagas.length; k++) {
      const [[l, f, u]] = vagas.splice(Math.floor(r() * vagas.length), 1), [arte, w, h] = PENDURA[Math.floor(r() * PENDURA.length)], y = c.y0 + 1.62 - h / 2;
      o.face(l, f, u - w / 2, u + w / 2, y, y + h, casa(P.PORTA, 0x9c9c9c), uvDaArte(arte));
    }
    // o tapete, no meio do cômodo
    const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2, w = 0.75 + r() * 0.35; o.face('T', c.y0 + 0.008, x - w, x + w, z - w * 0.62, z + w * 0.62, casa(P.LISTRA, [0x9c3a28, 0x2f5f7a, 0x7a4a8a, 0xc08a2a][Math.floor(r() * 4)]));
  }
}
/* o altar da capela: cruz acesa na parede, passadeira vermelha e duas velas */
function altar(K, o, c, casa) {
  const a = K.pecas.find(p => p.casa === c.id && p.parte === 'altar'); if (!a) return;
  const z = (a.z0 + a.z1) / 2, x = Math.max(...K.pecas.filter(p => p.casa === c.id && p.parte === 'parede').map(p => p.x0)) - 0.012, luz = E(P.LISO, 0xffe2a8, { luz: 0.8, tr: T.SEMPRE });
  for (const [w, y0, y1] of [[0.07, 1.35, 3.05], [0.46, 2.42, 2.56]]) o.face('O', x - (w > 0.1 ? 0.004 : 0), z - w, z + w, c.y0 + y0, c.y0 + y1, luz);
  o.face('T', c.y0 + 0.008, c.x0 + 0.3, a.x0, z - 0.55, z + 0.55, casa(P.LISO, 0x8f1420));
  for (const s of [-0.55, 0.55]) { const vx = (a.x0 + a.x1) / 2; o.cilindro(vx, z + s, 0.035, 0.03, a.y1, a.y1 + 0.24, 4, casa(P.LISO, 0xf4efe2), { tampa: null }); o.cilindro(vx, z + s, 0.028, 0, a.y1 + 0.24, a.y1 + 0.34, 3, E(P.FOGO, 0xffffff, { sem: s * 90 + 99 }), { tampa: null }); }
}

/* ---------------- a luz da escadaria ---------------- */
/* por ela todo mundo entra, e à noite o primeiro lance era um breu: prato de lata numa parede e na outra, e o cordão de
   lâmpada em zigue-zague entre eles. A luz é quase branca, senão o azul e o verde do azulejo viram marrom */
function luzDaEscadaria(K) {
  for (const q of K.montada.escadarias) {
    if (q.uso === 'viela') continue;
    const zc = (q.z0 + q.z1) / 2, o = K.miudo[K.B(zc)]; let antes = null;
    for (let x = q.x0 + 2, s = 1; x < q.x1 - 0.6; x += 3.4, s = -s) {
      const y = K.heightAt(x, zc) + 3.15; let f = Infinity;                                      // a parede mais perto daquele lado, naquela altura
      for (const p of K.pecas) if (!p.noBullet && p.x0 < x - 0.25 && p.x1 > x + 0.25 && p.y0 < y - 0.3 && p.y1 > y + 0.5) { const d = ((s > 0 ? p.z0 : p.z1) - zc) * s; if (d > 1.5) f = Math.min(f, d); }
      if (f > 6) { antes = null; continue; }
      const w = zc + f * s, z = w - 0.55 * s; K.reservas.push({ l: s > 0 ? 'N' : 'S', f: w, u0: x - 0.3, u1: x + 0.3, y0: y - 0.2, y1: y + 0.6 });
      o.cilindro(x, z, 0.21, 0.02, y, y + 0.2, 6, E(P.LISO, 0x2f5a48), { tampa: null, fundo: E(P.LISO, 0xffe2b4, { luz: 1 }) }); K.fios.push(x, y + 0.42, w, x, y + 0.2, z);
      K.halos.push(x, y - 0.06, z, 1, 0.80, 0.54, 1.5); K.lampadas.push({ x, y: y - 0.1, z, cor: [1, 0.80, 0.56], raio: 7.5, forca: 1.25 });
      const p = [x, y + 0.55, w - 0.03 * s]; if (antes && q.uso === 'principal') cordao(K, o, antes, p, 0.28, 1.35, quente); antes = p;
    }
  }
}

/* ---------------- o térreo da mansão ---------------- */
/* luz embutida no forro, a luminária da sinuca, os pendentes da mesa, a fita atrás da TV e o que se pendura na parede */
function terreoDoChefe(K) {
  const c = K.casas.find(q => q.comodos); if (!c) return;
  const [G, S, C] = c.comodos, y = c.y0, teto = c.andares[1].y0 - 0.2, o = K.miudo[K.B((S.z0 + S.z1) / 2)], casa = (p, cor, tr = 0) => E(p, cor, { tr: T.DENTRO | T.RENTE | tr, luz: 0.5 }), acesa = E(P.LISO, 0xffe2b0, { luz: 0.8, tr: T.SEMPRE | T.RENTE }), da = t => K.moveis.find(m => m.tipo === t && Math.abs(m.y - y) < 0.1);
  for (const [q, xs, zs] of [[G, [3, 8.4], [1.6, 4.4]], [S, [1.5, 4.4, 8.2], [1.6, 5.1, 8.9]], [C, [2.4, 9.4], [2.2]]]) for (const x of xs) for (const z of zs) o.face('B', teto - 0.004, q.x0 + x - 0.12, q.x0 + x + 0.12, q.z0 + z - 0.12, q.z0 + z + 0.12, acesa);
  const m = da('mesaJantar'), k = da('sinuca'), tv = da('telao'), arte = (l, f, u, y0, w, h, n) => o.face(l, f, u - w / 2, u + w / 2, y + y0, y + y0 + h, casa(P.PORTA, 0x9c9c9c), uvDaArte(n));
  if (m) for (const x of [-0.55, 0, 0.55]) pendente(K, o, m.x + x, teto, m.z, 1.15);
  if (k) { const h = y + 1.86; o.caixa({ x0: k.x - 0.8, x1: k.x + 0.8, y0: h, y1: h + 0.16, z0: k.z - 0.2, z1: k.z + 0.2 }, E(P.LISO, 0x17503a, { tr: T.DENTRO, luz: 0.6 })); o.face('B', h, k.x - 0.76, k.x + 0.76, k.z - 0.16, k.z + 0.16, acesa); for (const x of [-0.6, 0.6]) K.fios.push(k.x + x, h + 0.16, k.z, k.x + x, teto, k.z); }
  if (tv) for (const h of [0.50, 1.90]) o.face('S', S.z0 + 0.012, tv.x - 1.35, tv.x + 1.35, y + h, y + h + 0.05, E(P.LISO, 0x7a5cff, { luz: 0.6, tr: T.SEMPRE | T.RENTE }));
  arte('L', S.x0 + 0.012, S.z0 + 7.5, 1.25, 0.62, 0.90, 'flamula'); o.face('N', S.z1 - 0.008, S.x0 + 6.28, S.x0 + 8.52, y + 1.12, y + 2.40, casa(P.LISO, 0xb98a2c, T.METAL)); arte('N', S.z1 - 0.016, S.x0 + 7.4, 1.20, 2.08, 1.12, 'muralNoite'); arte('S', C.z0 + 0.012, C.x0 + 6.4, 1.62, 1.2, 0.84, 'quadro'); arte('S', C.z0 + 0.012, C.x0 + 8.3, 1.85, 0.42, 0.42, 'parede10h'); arte('N', G.z1 - 0.012, G.x0 + 5.3, 1.10, 1.70, 1.02, 'ferramentas');
}
/* cúpula pendurada no fio: `desce` metros do teto */
function pendente(K, o, x, teto, z, desce) {
  const y = teto - desce; K.fios.push(x, teto, z, x, y + 0.2, z); o.cilindro(x, z, 0.17, 0.03, y, y + 0.2, 6, E(P.LISO, 0x2b2e32), { tampa: null }); o.cilindro(x, z, 0, 0.09, y - 0.07, y + 0.03, 5, E(P.LISO, 0xffc27a, { luz: 1 }), { tampa: null }); K.halos.push(x, y - 0.05, z, 1, 0.68, 0.32, 0.9);
}

/* ---------------- a sala do chefe ---------------- */
function salaDoChefe(K) {
  const S = K.montada.chefe && K.montada.chefe.sala, c = K.casas.find(q => q.uso === 'mansao');
  if (!S || !c) return;
  const o = K.miudo[K.B((S.z0 + S.z1) / 2)], teto = c.laje - 0.2, casa = (p, cor, op) => E(p, cor, { tr: T.DENTRO, luz: 0.5, ...op }), trono = K.moveis.find(m => m.tipo === 'trono'), tapete = K.moveis.find(m => m.tipo === 'tapete');
  // fita de led no alto de cada parede que dá para a sala: acesa de dia também. Pela caixa da sala ela atravessava no ar o vão da escada
  const led = E(P.LISO, 0x9a3cff, { luz: 0.55, tr: T.SEMPRE }), muros = K.pecas.filter(p => p.casa === c.id && p.parte === 'parede' && p.y0 > S.y - 0.3);
  for (const p of muros) if (p.y1 > teto - 0.02 && p.y0 < teto - 0.13) for (const [l, x, f, s] of [['L', 1, p.x1, 1], ['O', 1, p.x0, -1], ['S', 0, p.z1, 1], ['N', 0, p.z0, -1]]) for (const q of [S, S.canto]) {
    const [a, b] = x ? [Math.max(p.z0, q.z0), Math.min(p.z1, q.z1)] : [Math.max(p.x0, q.x0), Math.min(p.x1, q.x1)], g = f + s * 0.02;
    if (b - a > 0.05 && (x ? g > q.x0 && g < q.x1 : g > q.z0 && g < q.z1)) o.face(l, g, a, b, teto - 0.13, teto - 0.06, led);
  }
  // cortina dos dois lados de cada janela
  for (const j of c.janelas) {
    if (j.y0 < S.y) continue;
    const x = j.face === 'O' || j.face === 'L', a = x ? j.z0 : j.x0, b = x ? j.z1 : j.x1, f = { O: S.x0, L: S.x1, N: S.z0, S: S.z1 }[j.face], s = j.face === 'O' || j.face === 'N' ? 1 : -1;
    if (a < (x ? S.z0 : S.x0) || b > (x ? S.z1 : S.x1) || (j.face === 'N') || (j.face === 'L')) continue;
    for (const [u0, u1] of [[a - 0.42, a + 0.08], [b - 0.08, b + 0.42]]) o.face({ O: 'L', L: 'O', N: 'S', S: 'N' }[j.face], f + s * 0.05, clamp(u0, x ? S.z0 : S.x0, u1), clamp(u1, u0, x ? S.z1 : S.x1), S.y + 0.04, S.y + 2.72, casa(P.PORTA, 0x9c9c9c), uvDaArte('cortinao'));
  }
  if (trono) {                                                      // o emblema atrás do trono e os quadros dos lados
    const f = S.x1 - 0.03, z = trono.z;
    lugar(o, { x: f, y: S.y, z, giro: -PI / 2 }).escudo('emblema', 2.39, 0.56, 0, 12, E(P.LETREIRO, 0xffffff, { luz: 0.85, tr: T.SEMPRE }));
    for (const d of [-1.55, 1.55]) if (muros.some(p => Math.abs(p.x0 - S.x1) < 0.02 && p.z0 < z + d - 0.7 && p.z1 > z + d + 0.7)) o.face('O', f, z + d - 0.7, z + d + 0.7, S.y + 1.25, S.y + 2.23, casa(P.PORTA, 0x9c9c9c), uvDaArte('quadro'));      // só onde há parede atrás
  }
  if (tapete) lustre(K, o, tapete.x, teto, tapete.z);
  // em cima da mesa do chefe: computador, abajur, maço de dinheiro e o rádio
  const m = K.pecas.find(p => p.parte === 'mesa' && p.casa === c.id);
  if (m) {
    const x = (m.x0 + m.x1) / 2, z = (m.z0 + m.z1) / 2, y = m.y1, cx = (a, b, h0, h1, d0, d1, e) => o.caixa({ x0: x + a, x1: x + b, y0: y + h0, y1: y + h1, z0: z + d0, z1: z + d1 }, e);
    cx(-0.26, 0.22, 0, 0.02, -0.2, 0.12, casa(P.LISO, 0x2a2d31)); cx(-0.26, 0.22, 0.02, 0.32, 0.10, 0.12, casa(P.LISO, 0x2a2d31)); o.face('N', z + 0.094, x - 0.24, x + 0.20, y + 0.04, y + 0.30, E(P.LETREIRO, 0xffffff, { luz: 0.5, tr: T.SEMPRE }), uvDaArte('tv'));
    for (const [a, d, n] of [[0.55, -0.2, 4], [0.76, -0.16, 3], [0.62, 0.12, 5]]) cx(a, a + 0.17, 0, n * 0.035, d, d + 0.09, casa(P.LISO, 0x6f9a5a));
    o.cilindro(x - 0.85, z, 0.09, 0.03, y, y + 0.30, 6, casa(P.LISO, 0xd2a437, { tr: T.METAL | T.DENTRO }), { tampa: null }); o.cilindro(x - 0.85, z, 0.17, 0.10, y + 0.28, y + 0.50, 8, E(P.LISO, 0xffd9a0, { luz: 0.55, tr: T.SEMPRE }));
  }
}
/* dois aros dourados com lâmpadas */
function lustre(K, o, x, teto, z) {
  const ouro = E(P.LISO, 0xe0a92e, { tr: T.METAL | T.DENTRO, luz: 0.6 }), luz = E(P.LISO, 0xffd9a0, { luz: 0.6, tr: T.SEMPRE });
  o.vara([x, teto - 0.62, z], [x, teto, z], 0.02, ouro);
  for (const [r, y, n] of [[0.62, teto - 0.62, 9], [0.34, teto - 0.40, 6]]) {
    o.cilindro(x, z, r, r, y, y + 0.05, 12, ouro, { tampa: null }); o.cilindro(x, z, r - 0.03, r - 0.03, y + 0.05, y, 12, ouro, { tampa: null });
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2; o.cilindro(x + Math.sin(a) * r, z + Math.cos(a) * r, 0.045, 0, y + 0.05, y + 0.17, 4, luz, { tampa: null }); }
    for (let i = 0; i < 3; i++) { const a = i * 2.094; K.fios.push(x, teto - 0.1, z, x + Math.sin(a) * r, y + 0.05, z + Math.cos(a) * r); }
  }
}

/* ---------------- a cobertura do chefe: heliponto em cima do quiosque, luz pendurada e o bar servido ---------------- */
function cobertura(K) {
  const c = K.casas.find(q => q.uso === 'mansao'), da = p => K.pecas.find(q => q.parte === p && q.casa === c.id && q.y0 > c.laje - 0.1), t = c && K.pecas.find(q => q.parte === 'laje' && q.casa === c.id && q.y0 > c.laje + 1), bar = c && da('balcao');
  if (!t) return;
  const zc = (t.z0 + t.z1) / 2, o = K.casca[K.B(zc)], m = K.miudo[K.B(zc)], tanque = da('caixadagua'), livre = tanque ? tanque.z0 : t.z1, r = Math.min(2.9, (livre - t.z0) / 2 - 0.1), hx = t.x1 - r - 0.35, hz = t.z0 + r + 0.1;
  o.face('T', t.y1 + 0.006, hx - r, hx + r, hz - r, hz + r, E(P.SOBRE + P.CONCRETO, 0x6d6a66, { luz: 0.35, tr: T.RENTE }), uvDaArte('heliponto'));
  // o ponto mais alto da mansão é a caixa-d'água dela: ripa de madeira e o vagalume aceso nos quatro lados, a marca que o morro inteiro vê
  if (tanque) for (const [x, z, giro] of [[tanque.x0, 0, -PI / 2], [tanque.x1, 0, PI / 2], [0, tanque.z0, PI], [0, tanque.z1, 0]]) lugar(o, { x: x || (tanque.x0 + tanque.x1) / 2, y: tanque.y0, z: z || (tanque.z0 + tanque.z1) / 2, giro }).escudo('emblema', (tanque.y1 - tanque.y0) / 2, 0.86, 0.012, 12, E(P.LETREIRO, 0xffffff, { luz: 0.8, tr: T.SEMPRE | T.RENTE }));
  // cordão na volta do quiosque e três pendentes em cima do balcão
  const y = t.y0 - 0.06, q = [[t.x0 + 0.1, t.z0 + 0.1], [t.x0 + 0.1, t.z1 - 0.1], [t.x1 - 0.1, t.z1 - 0.1], [t.x1 - 0.1, t.z0 + 0.1]];
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; cordao(K, m, [a[0], y, a[1]], [b[0], y, b[1]], 0.32, 1.0, quente); }
  for (const [x, z] of [[t.x0 + 2, zc - 2], [t.x0 + 2, zc + 2.4], [t.x1 - 2, zc]]) K.lampadas.push({ x, y: y - 0.4, z, cor: [1, 0.66, 0.32], raio: 6.5, forca: 1.1 });
  if (bar) {
    const x = (bar.x0 + bar.x1) / 2, copo = E(P.LISO, 0xdfe9ec, { tr: T.POLIDO }), VIDROS = [0x2f6b3a, 0x8a5a1c, 0x7a1f1f, 0x3a5f8a, 0xb98a2c];
    for (const z of [bar.z0 + 0.5, (bar.z0 + bar.z1) / 2, bar.z1 - 0.5]) pendente(K, m, x, y + 0.06, z, 1.01);
    for (let i = 0; i < 7; i++) { const a = x + 0.35 + (i % 2) * 0.16, z = bar.z0 + 0.35 + i * 0.36; m.cilindro(a, z, 0.045, 0.045, bar.y1, bar.y1 + 0.20, 5, E(P.LISO, VIDROS[i % 5], { tr: T.POLIDO }), { tampa: null }); m.cilindro(a, z, 0.045, 0.014, bar.y1 + 0.20, bar.y1 + 0.32, 5, E(P.LISO, VIDROS[i % 5], { tr: T.POLIDO })); }
    for (const z of [0.5, 0.75, 1.6, 2.2]) m.cilindro(bar.x0 + 0.22, bar.z0 + z, 0.03, 0.045, bar.y1, bar.y1 + 0.12, 5, copo, { tampa: null });
  }
  // o banco do deque é um colchonete: a faixa de pano em volta e três almofadas
  const b = da('banco');
  if (b) {
    const pano = E(P.LISTRA, 0x2f8f9a, { tr: T.RENTE }), y1 = b.y1 - 0.02, y0 = b.y1 - 0.2; for (const [l, f, u0, u1] of [['L', b.x1 + 0.006, b.z0, b.z1], ['O', b.x0 - 0.006, b.z0, b.z1], ['S', b.z1 + 0.006, b.x0, b.x1], ['N', b.z0 - 0.006, b.x0, b.x1]]) o.face(l, f, u0, u1, y0, y1, pano);
    [0x2f8f9a, 0xe0a83a, 0xc8452f].forEach((c, i) => m.caixa({ x0: b.x0 + 0.12 + i * 0.52, x1: b.x0 + 0.54 + i * 0.52, y0: b.y1, y1: b.y1 + 0.11, z0: b.z0 + 0.08, z1: b.z0 + 0.42 }, E(P.LISO, c)));
  }
  for (const q of K.moveis) if (q.tipo === 'ofuro') { K.lampadas.push({ x: q.x, y: q.y + 1.1, z: q.z, cor: [0.25, 0.85, 1], raio: 4.2, forca: 1.3 }); K.halos.push(q.x, q.y + 0.8, q.z - 0.2, 0.2, 0.8, 1, 2.4); }
  // fita de luz debaixo da laje, na volta da casa: é o risco que se vê da estrada
  const f0 = c.laje - 0.24, luz = E(P.LISO, 0xffd9a0, { luz: 0.8, tr: T.RENTE });
  for (const [l, f, a, b] of [['O', c.x0 - 0.012, c.z0, c.z1], ['N', c.z0 - 0.012, c.x0, c.x1], ['S', c.z1 + 0.012, c.x0, c.x1]]) o.face(l, f, a, b, f0 - 0.05, f0, luz);
}

/* o jardim do chefe à noite: refletor no pé de cada palmeira e de cada leão, e a piscina que clareia a beira */
function jardim(K) {
  for (const m of K.moveis) if (m.tipo === 'palmeira' || m.tipo === 'leao') {
    const x = m.x - 0.55; K.lampadas.push({ x, y: m.y + 0.5, z: m.z + 0.3, cor: [1, 0.82, 0.46], raio: 5.5, forca: 1.1 }); K.halos.push(x, m.y + 0.12, m.z + 0.3, 1, 0.86, 0.5, 0.8);
  }
  for (const p of K.pecas) if (p.parte === 'piscina') for (let z = p.z0 + 1.5; z < p.z1; z += 4) K.lampadas.push({ x: (p.x0 + p.x1) / 2, y: p.y1 + 0.9, z, cor: [0.2, 0.75, 1], raio: 7, forca: 0.4 });
}

/* ---------------- o baile do alto do norte ---------------- */
function baile(K) {
  const q = K.montada.marcos && K.montada.marcos.baile, t = K.moveis.find(m => m.tipo === 'trelica');
  if (!q || !t) return;
  const o = K.casca[K.B(t.z)], y = t.y + 4.78, w = 2.4, h = w * 2 * 88 / 448;
  o.caixa({ x0: t.x - w - 0.06, x1: t.x + w + 0.06, y0: y + 0.2, y1: y + 0.32 + h, z0: t.z - 0.05, z1: t.z + 0.05 }, E(P.LISO, 0x15121c), { sem: '', sombra: true });
  for (const [l, d] of [['S', 0.056], ['N', -0.056]]) o.face(l, t.z + d, t.x - w, t.x + w, y + 0.26, y + 0.26 + h, E(P.LETREIRO, 0xffffff, { luz: 1 }), uvDaArte('BAILE'));
  K.halos.push(t.x, y + 0.6, t.z + 0.6, 0.6, 0.4, 1, 3);
  // o chão do baile em quatro cores: só o mapa de luz, sem luz do three
  for (let i = 0; i < 6; i++) K.lampadas.push({ x: q.x0 + 3 + (i % 3) * 5, y: q.y + 4.2, z: t.z + 3.5 + Math.floor(i / 3) * 5.5, cor: CORES[(i * 3) % 4], raio: 6.5, forca: 1.5 });
  // o vagalume pintado no meio da pista
  const px = t.x - 1.9, pz = t.z + 9.2; lugar(o, { x: px, y: K.heightAt(px, pz), z: pz, giro: 0 }).tampa(0, 0.052, 0, 3.1, 16, E(P.LETREIRO, 0xffffff, { luz: 0.32, tr: T.RENTE }), 'emblema');
  // cordões da treliça até o muro da mansão, por cima de todo mundo
  const muro = K.pecas.find(p => p.parte === 'muro' && Math.abs(p.z1 - q.z1) < 12 && p.x1 - p.x0 > 4 && p.z0 > q.z0), zf = muro ? muro.z0 : q.z1 + 7.8, alto = muro ? muro.y1 + 0.4 : t.y + 3.4;
  // o globo de espelho no meio da treliça
  const g = [t.x, y - 0.75, t.z + 0.35], esp = E(P.XADREZ, 0xb8c4cc, { tr: T.METAL, luz: 0.25 }); o.cilindro(g[0], g[2], 0.05, 0.26, g[1] - 0.26, g[1], 9, esp, { tampa: null }); o.cilindro(g[0], g[2], 0.26, 0.05, g[1], g[1] + 0.26, 9, esp, { tampa: null }); K.fios.push(g[0], g[1] + 0.2, g[2], g[0], y, g[2]); K.halos.push(...g, 0.8, 0.9, 1, 1.6);
  // a mesa do DJ: dois pratos, o misturador, o computador e o painel aceso na frente
  const dj = K.pecas.find(p => p.parte === 'mesadesom');
  if (dj) {
    const m = K.miudo[K.B(dj.z0)], cx = (dj.x0 + dj.x1) / 2, cz = (dj.z0 + dj.z1) / 2, h = dj.y1, aco = E(P.LISO, 0x9aa3a8, { tr: T.METAL }), preto = E(P.LISO, 0x101114);
    for (const d of [-0.5, 0.5]) { m.caixa({ x0: cx + d - 0.22, x1: cx + d + 0.22, y0: h, y1: h + 0.07, z0: cz - 0.2, z1: cz + 0.2 }, aco); m.cilindro(cx + d, cz, 0.17, 0.17, h + 0.07, h + 0.09, 10, preto); m.cilindro(cx + d, cz, 0.05, 0.05, h + 0.09, h + 0.095, 6, E(P.LISO, d > 0 ? 0xff3bd0 : 0x19e0ff, { luz: 0.8 })); }
    m.caixa({ x0: cx - 0.18, x1: cx + 0.18, y0: h, y1: h + 0.09, z0: cz - 0.18, z1: cz + 0.18 }, preto); m.caixa({ x0: cx - 0.16, x1: cx + 0.16, y0: h + 0.09, y1: h + 0.34, z0: cz - 0.2, z1: cz - 0.18 }, preto); m.face('S', cz - 0.175, cx - 0.15, cx + 0.15, h + 0.11, h + 0.32, E(P.LISO, 0x38d0e8, { luz: 0.7, tr: T.SEMPRE }));
    const w = (dj.x1 - dj.x0) / 2 - 0.04; o.face('S', dj.z1 + 0.01, cx - w, cx + w, h - 0.40, h - 0.40 + w * 2 * 88 / 448, E(P.LETREIRO, 0xffffff, { luz: 1, tr: T.PISCA }), uvDaArte('BAILE'));
  }
  // a barraca do churrasquinho: o balcão aceso para a pista e o toldo listrado
  const b = K.pecas.find(p => p.parte === 'barraca');
  if (b) {
    const c = K.casca[K.B(b.z0)], y0 = Math.max(b.y0, K.heightAt(b.x0, (b.z0 + b.z1) / 2)), yt = b.y1 - 0.12, tol = E(P.LISTRA, 0xc8321f, { ao0: 0.9, tr: T.GIRA }), av = 0.95, za = b.z0 + 0.1, zb = b.z1 - 0.1;
    c.face('O', b.x0 - 0.012, za, zb, y0 + 0.02, y0 + 2.0, E(P.LETREIRO, 0xffffff, { luz: 0.8, tr: T.RENTE }), uvDaArte('barraca'));
    for (const s of [0, 1]) { const A = [b.x0, yt, za], B = [b.x0, yt, zb], C = [b.x0 - av, yt - 0.34, zb], D = [b.x0 - av, yt - 0.34, za]; if (s) c.quad(A, B, C, D, tol); else c.quad(B, A, D, C, tol, null, true); }
    for (const z of [za, zb]) K.fios.push(b.x0 - av, yt - 0.34, z, b.x0, yt - 0.7, z);
    for (let i = 0; i < 7; i++) { const p = [b.x0 - av, yt - 0.36, za + (zb - za) * (i + 0.5) / 7]; bulbo(c, p, E(P.LISO, 0xffc27a, { luz: 0.9 })); K.halos.push(p[0], p[1] - 0.08, p[2], 1, 0.68, 0.32, 0.5); }
    K.lampadas.push({ x: b.x0 - 0.8, y: yt - 0.3, z: (za + zb) / 2, cor: [1, 0.66, 0.34], raio: 5.5, forca: 1.2 });
  }
  for (const f of K.moveis) if (f.tipo === 'carrocinha') { K.halos.push(f.x, f.y + 1.75, f.z, 1, 0.72, 0.36, 1.2); K.lampadas.push({ x: f.x, y: f.y + 1.9, z: f.z, cor: [1, 0.7, 0.36], raio: 4.5, forca: 1 }); }
  // bandeirinha de um lado a outro da pista de dança
  [0.30, 0.62].forEach((k, i) => { const z = q.z0 + (q.z1 - q.z0) * k; bandeirinhas(K, K.miudo[K.B(z)], [q.x0 + 0.2, alto - 0.2 + i * 0.3, z - 1], [q.x1 - 0.2, alto + 0.5 - i * 0.3, z + 1.2], 0.9, i); });
  [-3.5, 0, 3.5].forEach((d, i) => cordao(K, K.miudo[K.B(t.z)], [t.x + d, y, t.z], [clamp(t.x + d * 1.5 - 3, q.x0 + 0.4, q.x1 - 0.4), alto, zf], 1.1, 1.1, k => [HEX[(k + i) % 4], CORES[(k + i) % 4]]));
}

/* ---------------- o mirante: bandeira e lanterna ---------------- */
function mirante(K) {
  const g = K.moveis.find(m => m.tipo === 'guarita');
  if (!g) return;
  const o = K.casca[K.B(g.z)], x = g.x + 1.6, z = g.z - 1.6, y0 = g.y + 2.42, y1 = y0 + 3.6;
  o.vara([x, y0, z], [x, y1, z], 0.035, E(P.LISO, 0x8f9496), true);
  // a bandeira tremula para o lado do vale
  const a = [x, y1 - 0.05, z], pano = E(P.LISO, 0x1f8a4c, { tr: T.VENTO }), sol = E(P.LISO, 0xf2c21f, { tr: T.VENTO, luz: 0.2 });
  for (const s of [1, -1]) {
    const faixa = (u0, u1, v0, v1, e, d) => { const p = (u, v) => [a[0] - 1.7 * u, a[1] - 1.05 * v, a[2] + d * s], i = o.n; for (const [u, v] of s > 0 ? [[u0, v0], [u0, v1], [u1, v1], [u1, v0]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) o.ponto(...p(u, v), 0, 0, s, u * 2.2, 0.4, e, 255); o.tri(i, i + 1, i + 2, false); o.tri(i, i + 2, i + 3, false); };
    faixa(0, 0.5, 0, 1, pano, 0.004); faixa(0.5, 1, 0, 1, pano, 0.004); faixa(0.30, 0.70, 0.28, 0.72, sol, 0.012);
  }
  o.cilindro(x, z, 0.13, 0.13, y1, y1 + 0.26, 7, E(P.LISO, 0xe8ff5a, { luz: 1 }));
  K.halos.push(x, y1 + 0.15, z, 0.85, 1, 0.25, 5); K.lampadas.push({ x: g.x, y: g.y + 2.2, z: g.z, cor: [1, 0.62, 0.28], raio: 6, forca: 0.9 });
}

/* ---------------- a caixa-d'água da mansão, o marco do morro ---------------- */
/* os quatro murais são de js/favelaparede.js; aqui, a casa de bombas, a escada, o farol e os cordões que descem para as
   lajes em volta: de longe, à noite, o alto do morro é uma tenda de vagalumes. De tão alto a lâmpada é só o halo */
function caixaDoMorro(K) {
  const t = (K.montada.marcos || {}).torre, casa = t && K.pecas.find(p => p.parte === 'torre' && p.x1 - p.x0 > 3 && p.y1 - p.y0 > 1); if (!casa) return;
  const { x, z, y, copa } = t, o = K.casca[K.B(z)], chao = K.heightAt(casa.x1 + 0.4, z), cz = casa.z1 + 0.012, fio = (...p) => { for (let i = 1; i < p.length; i++) K.fios.push(...p[i - 1], ...p[i]); };
  naAvulsa(K, casa, 'L', 'muralAgua', casa.z0 + 0.1, casa.z1 - 0.1, chao + 0.85, chao + 2.1, { luz: 0.3 });
  o.face('S', cz, x - 1.5, x - 0.6, chao, chao + 2.02, E(P.PORTA, 0x2f6f9a, { tr: T.RENTE }), uvDaArte('dFerro')); o.face('S', cz, x + 0.3, x + 1.5, chao + 1.1, chao + 1.95, E(P.JANELA, 0xffb95e, { tr: T.RENTE }), uvDaArte('jCobogo'));
  K.lampadas.push({ x: casa.x1 + 1.4, y: chao + 2.4, z: z + 1.4, cor: [1, 0.86, 0.62], raio: 7, forca: 1 }); K.halos.push(casa.x1 + 0.2, casa.y1 - 0.12, z, 1, 0.84, 0.6, 0.9);
  // escada de marinheiro na prumada, guarda-corpo em cima, estais e o farol do mastro
  const q = z + 0.55, aco = E(P.LISO, 0x9aa3a8, { tr: T.METAL });
  for (const a of [-0.2, 0.2]) o.vara([x + a, casa.y1, q], [x + a, copa.y0, q], 0.02, aco, true);
  for (let h = casa.y1 + 0.3; h < copa.y0; h += 0.33) fio([x - 0.2, h, q], [x + 0.2, h, q]);
  const quina = (d, h) => [[copa.x0 + d, h, copa.z0 + d], [copa.x1 - d, h, copa.z0 + d], [copa.x1 - d, h, copa.z1 - d], [copa.x0 + d, h, copa.z1 - d], [copa.x0 + d, h, copa.z0 + d]];
  for (const h of [0.5, 1]) fio(...quina(0.06, copa.y1 + h));
  for (const [i, c] of quina(0.06, copa.y1).entries()) { const n = quina(0.06, copa.y1)[i + 1]; if (n) for (let k = 0; k < 4; k++) { const p = c.map((v, j) => v + (n[j] - v) * k / 4); fio(p, [p[0], p[1] + 1, p[2]]); } fio(c, [x, y - 0.3, z]); }
  o.cilindro(x, z, 0.17, 0.17, y, y + 0.3, 6, E(P.LISO, 0xff2a1a, { luz: 1, tr: T.PISCA })); K.halos.push(x, y + 0.16, z, 1, 0.16, 0.1, 4.2, x, (copa.y0 + copa.y1) / 2, z, 1, 0.74, 0.2, 26);
  // um cordão para cada lado, até a laje mais perto a que se chega sem furar parede
  const lados = new Set(), livre = (a, b) => { for (let i = 1; i < 40; i++) { const s = i / 40; if (K.dentroDePeca(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s - 4.8 * s * (1 - s), a[2] + (b[2] - a[2]) * s)) return false; } return true; };
  for (const c of K.casas.map(c => ({ p: [clamp(x, c.x0 + 0.1, c.x1 - 0.1), c.laje + 1.1, clamp(z, c.z0 + 0.1, c.z1 - 0.1)] })).map(c => ({ ...c, d: Math.hypot(c.p[0] - x, c.p[2] - z) })).filter(c => c.d > 7 && c.d < 30 && c.p[1] < copa.y0 - 5).sort((a, b) => a.d - b.d)) {
    const g = Math.round(Math.atan2(c.p[0] - x, c.p[2] - z) / (PI / 5)), de = [clamp(c.p[0], copa.x0, copa.x1), copa.y0 - 0.05, clamp(c.p[2], copa.z0, copa.z1)];
    if (lados.has(g) || !livre(de, c.p)) continue;
    lados.add(g); cordao(K, { leve: true }, de, c.p, 1.2, 1.25, i => (i % 3 ? quente() : [0, [0.72, 1, 0.24]]));
  }
}

/* ---------------- o muro do chefe: arame farpado, hera e refletor ---------------- */
function muroNobre(K) {
  const r = sorteio(0x3B0), uv = uvDaArte('hera');
  for (const m of K.pecas) {
    if (m.parte !== 'muro' || m.z1 - m.z0 < 30) continue;
    const x = (m.x0 + m.x1) / 2, y = m.y1 + 0.17;
    for (let z = m.z0 + 0.2, k = 0, p = null; z < m.z1 - 0.2; z += 0.075, k++) { const a = k * PI / 3, q = [x + Math.cos(a) * 0.17, y + Math.sin(a) * 0.17, z]; if (p) K.fios.push(...p, ...q); p = q; }
    const n = vaosDoMuro(m.z1 - m.z0), a = (m.z1 - m.z0) / n;
    for (const [l, f] of [['O', m.x0 - 0.012], ['L', m.x1 + 0.012]]) for (let i = 0; i < n; i++) {
      const larg = 2.6 + r() * 1.2, z = m.z0 + a * i + PILAR + r() * (a - PILAR - larg), zc = z + larg / 2, px = l === 'O' ? f - 0.3 : f + 0.3;
      if (r() < 0.2 || vaoDeRipa(i) || K.dentroDePeca(px, m.y1 - 0.8, zc) || K.casas.some(c => px > c.x0 && px < c.x1 && zc > c.z0 && zc < c.z1 && c.laje > m.y1 - 1)) continue;
      K.casca[K.B(zc)].face(l, f, z, z + larg, m.y1 - 0.26 - larg * 0.5, m.y1 - 0.26, E(P.SOBRE + P.LISO, MURO_NOBRE, { tr: T.RENTE }), uv);
    }
  }
}

/* desenho com alfa em cima de uma peça avulsa: repete a tinta, a semente e a sombra de pé que ela tem ali. Devolve
   falso se a face não foi desenhada */
export function naAvulsa(K, p, l, arte, u0, u1, y0, y1, { luz = 0, d = 0.006, uv = uvDaArte(arte) } = {}) {
  const pe = K.pes.get([p.parte + l, p.x0, p.y0, p.z0].join()), [pele, cor] = tintaAvulsa(p), x = l === 'O' || l === 'L', s = l === 'L' || l === 'S' ? 1 : -1, f = l === 'L' ? p.x1 : l === 'O' ? p.x0 : l === 'S' ? p.z1 : p.z0, ao = v => AO_PE + (1 - AO_PE) * clamp((v - pe) / (p.y1 - pe), 0, 1);
  if (pe === undefined) return false;
  K.casca[K.B(x ? (u0 + u1) / 2 : f)].face(l, f + s * d, u0, u1, y0, y1, E(P.SOBRE + pele, cor, { sem: Math.floor((p.x0 * 7.3 + p.z0 * 3.1) * 10) & 255, tr: T.RENTE, luz, ao0: ao(y0), ao: ao(y1) }), uv);
  return true;
}

/* ---------------- os arrimos da beira da pista ---------------- */
/* pedra com dreno escorrido, musgo no pé e hera caindo do alto; a cortina de concreto tem tirante embaixo e o mural em cima */
function arrimos(K) {
  const muros = K.pecas.filter(p => p.parte === 'arrimo' && p.z1 - p.z0 > 2), alto = p => muros.some(q => q !== p && q.z0 === p.z0 && q.x1 <= p.x0 + 0.01); let painel = 0;
  muros.forEach((p, i) => {
    const chao = Math.max(...[p.z0, (p.z0 + p.z1) / 2, p.z1].map(z => K.heightAt(p.x0 - 0.1, z))), L = p.z1 - p.z0;
    if (p.pele === 'pedra') {
      naAvulsa(K, p, 'O', 'hera', p.z0, p.z1, p.y1 - 0.08 - L * 0.55, p.y1 - 0.08); naAvulsa(K, p, 'O', 'musgo', p.z0, p.z1, chao - 0.15, chao + 0.95);
      if (i % 3 !== 1) for (const k of [0.42, 0.74]) naAvulsa(K, p, 'O', 'dreno', p.z0 + L * k - 0.19, p.z0 + L * k + 0.19, chao + 1.1, chao + 2.6);
      else { const n = ['pVGL', 'pLUZ'][i % 2], w = 1.9, z = p.z1 - w - 0.1; if (!K.escondido('O', p.x0, z, z + w, chao + 1.05, chao + 1.05 + w / 2)) naAvulsa(K, p, 'O', n, z, z + w, chao + 1.05, chao + 1.05 + w / 2); }
    } else if (!alto(p)) {
      const [a, b, c, d] = uvDaArte('cortina');
      for (let y = p.y1; y > chao + 0.2; y -= L) { const h = Math.min(L, y - chao + 0.1); naAvulsa(K, p, 'O', '', p.z0, p.z1, y - h, y, { uv: [a, d - (d - b) * h / L, c, d] }); }
      painel++; [0, 1, 2, 3].slice(i % 2).forEach(k => { const n = CARTAZES[(painel * 4 + k) % 8], q = [p.x0 - 0.03, p.z0 + 0.75 + k * 0.5, p.z0 + 1.21 + k * 0.5, chao + 1.15 + (k % 2) * 0.05, chao + 1.76 + (k % 2) * 0.05]; if (!K.escondido('O', ...q)) K.casca[K.B(p.z0)].face('O', ...q, E(P.LETREIRO, 0xffffff, { tr: T.RENTE }), uvDaArte(n)); });
    }
  });
  // o mural passa por cima dos contrafortes: visto de frente é um só
  const tela = muros.filter(alto); if (!tela.length) return;
  const z0 = Math.min(...tela.map(p => p.z0)), z1 = Math.max(...tela.map(p => p.z1)), y1 = Math.min(...tela.map(p => p.y1)) - 0.3, y0 = y1 - (z1 - z0) * 320 / 448, [a, b, c, d] = uvDaArte('muralLuz'), U = z => a + (c - a) * (z - z0) / (z1 - z0), V = y => b + (d - b) * (y - y0) / (y1 - y0);
  for (const p of [...tela, ...K.pecas.filter(q => q.parte === 'contraforte' && q.pele === 'concreto' && q.y1 > y0 + 1 && q.y0 > K.heightAt(q.x0, q.z0) + 3)]) {
    const p0 = Math.max(p.y0, y0), p1 = Math.min(p.y1, y1), D = p.x1 - p.x0, pinta = (l, a0, a1, m, n) => naAvulsa(K, p, l, '', a0, a1, p0, p1, { luz: 0.3, uv: [U(m), V(p0), U(n), V(p1)] }); pinta('O', p.z0, p.z1, p.z0, p.z1);
    // e pelos lados deles também: de esguelha, que é como se passa na pista, o flanco mostra o pedaço de letra que o contraforte tapa
    if (p.parte === 'contraforte') { pinta('N', p.x0, p.x1, p.z0, p.z0 + D); pinta('S', p.x0, p.x1, p.z1 - D, p.z1); }
  }
  for (const p of tela) { const z = (p.z0 + p.z1) / 2; K.lampadas.push({ x: p.x0 - 1.8, y: y0 + 1.5, z, cor: [1, 0.86, 0.62], raio: 7.5, forca: 1 }); K.halos.push(p.x0 - 0.8, y0 - 0.1, z, 1, 0.84, 0.6, 0.9); }
}

/* ---------------- pichação grande nos muros compridos ---------------- */
const PICHAVEL = new Set(['divisa', 'mureta', 'passarela']);
function pichacoes(K) {
  const r = sorteio(0x91C40);
  for (const p of K.pecas) {
    if (!PICHAVEL.has(p.parte) || p.casa) continue;
    for (const l of 'OLNS') {
      const x = l === 'O' || l === 'L', s = l === 'L' || l === 'S' ? 1 : -1, f = l === 'L' ? p.x1 : l === 'O' ? p.x0 : l === 'S' ? p.z1 : p.z0, a = x ? p.z0 : p.x0, b = x ? p.z1 : p.x1;
      if (b - a < 2.6 || r() > 0.7) continue;
      const meio = (a + b) / 2, pega = nova(K, r, x ? f : meio, K.heightAt(x ? f + s * 0.2 : meio, x ? meio : f + s * 0.2), x ? meio : f, PICHO); if (!pega) continue;
      const nome = pega.n, [pw, ph] = proporcao(nome), h = 1.05 + r() * 0.35, w = h * pw / ph, u = a + 0.2 + w / 2 + r() * Math.max(0, b - a - w - 0.4);
      const y = Math.max(...[-w / 2, 0, w / 2].map(d => K.heightAt(x ? f + s * 0.2 : u + d, x ? u + d : f + s * 0.2))) + 0.45;
      if (p.y1 - y < h + 0.1 || p.y0 > y || K.escondido(l, f, u - w / 2, u + w / 2, y, y + h)) continue;
      naAvulsa(K, p, l, nome, u - w / 2, u + w / 2, y, y + h); pega.usa();
    }
  }
}
