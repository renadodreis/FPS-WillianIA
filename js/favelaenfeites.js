//# allFunctionsCalledOnLoad
/* ================================================================
   O QUE ENFEITA A FAVELA E NÃO BARRA NADA: fio, roupa no varal, bandeirinha,
   cordão de lâmpadas, antena, mural, letreiro, planta, pipa.

   Nada daqui tem caixa: ou é vazado e fino, ou é tinta na parede. O que tem
   corpo é móvel (js/favelamoveis.js). O sorteio é próprio: mudar um enfeite não
   muda o mundo de ninguém.
   ================================================================ */
import { E, clamp, sorteio } from './favelaobra.js';
import { PELE as P, TRACO as T } from './pelefavela.js';
import { uvDaArte } from './favelaatlas.js';
import { TIPOS, RECUO, doEixo } from './favelamoveis.js';
import { muroSolto, deQuintal } from './favelaparede.js';

const PI = Math.PI;
const ROUPA = [0xe8e2d4, 0xc8452f, 0x2f6da8, 0xf0c030, 0x3f8a5a, 0xd86a9a, 0x2a2d38, 0xf08a3c, 0x8fc4d8, 0x7a4a9a];
const FESTA = [0xd8392b, 0xf2b81f, 0x2f8f5a, 0x2466b0, 0xe8762c, 0xf4f0e2, 0xc83a8a];
const topo = c => c.laje;

/* fio que faz barriga: `n` segmentos em linhas; devolve os pontos */
function fio(K, a, b, barriga, n = 7) {
  let p = a;
  for (let i = 1; i <= n; i++) { const t = i / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * barriga * t * (1 - t), a[2] + (b[2] - a[2]) * t]; K.fios.push(...p, ...q); p = q; }
}
const noFio = (a, b, barriga, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * barriga * t * (1 - t), a[2] + (b[2] - a[2]) * t];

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

/* o fio passa por fora das casas e não cruza o jardim do chefe */
const porFora = (K, a, b, barriga) => {
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2]), casas = K.casas.filter(c => c.x0 < x1 && c.x1 > x0 && c.z0 < z1 && c.z1 > z0), j = K.jardim && x1 > K.jardim.x0 ? K.jardim : null;
  if (casas.length || j) for (let t = 0.05; t < 0.96; t += 0.05) { const [x, y, z] = noFio(a, b, barriga, t); if ((j && x > j.x0 && z > j.z0 && z < j.z1) || casas.some(c => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && y < c.laje + 0.1 && y > c.yBase)) return false; }
  return true;
};

/* um por passo; o mato, que é o mais longo, em vários (js/faveladesenho.js) */
export function* enfeitar(K) { for (const f of [fiacao, padroes, lajes, chaoDaLaje, festa, murais, placas, cruzes, mato, pipas, pipao]) { const g = f(K); if (g && typeof g.next === 'function') yield* g; yield; } }

/* ---------------- a gambiarra: poste a poste, poste a casa, e o novelo ---------------- */
function* fiacao(K) {
  const r = sorteio(0xF10), postes = K.moveis.filter(m => m.tipo === 'poste' || m.tipo === 'braco'), feitos = new Set();
  const alto = m => (m.tipo === 'poste' ? [[m.x - 0.4, m.y + 6.15, m.z], [m.x + 0.4, m.y + 6.15, m.z], [m.x, m.y + 5.42, m.z + 0.2]] : [[m.x, m.y + 0.9, m.z], [m.x, m.y + 0.75, m.z], [m.x, m.y + 0.6, m.z]]);
  for (const [i, p] of postes.entries()) {
    if (i && i % 8 === 0) yield;
    const vizinhos = postes.map((q, k) => [Math.hypot(q.x - p.x, q.z - p.z), k]).filter(([d, k]) => k !== i && d < 30).sort((a, b) => a[0] - b[0]).slice(0, 3);
    for (const [d, k] of vizinhos) {
      const id = Math.min(i, k) * 1000 + Math.max(i, k); if (feitos.has(id)) continue; feitos.add(id);
      const A = alto(p), B = alto(postes[k]);
      for (let w = 0; w < 5; w++) { const a = A[w % 3], b = B[(w + (w > 2 ? 1 : 0)) % 3], bar = d * (0.02 + r() * 0.05); if (porFora(K, a, b, bar)) fio(K, a, b, bar, 7); }
    }
    // da ponta do poste às casas em volta
    const casas = K.casas.filter(c => c.uso !== 'mansao').map(c => [Math.hypot(clamp(p.x, c.x0, c.x1) - p.x, clamp(p.z, c.z0, c.z1) - p.z), c]).filter(([d]) => d < 13).sort((a, b) => a[0] - b[0]).slice(0, 6);
    for (const [, c] of casas) for (let w = 0; w < 2; w++) {
      const deLado = p.x < c.x0 || p.x > c.x1, x = deLado ? clamp(p.x, c.x0, c.x1) : clamp(p.x + (r() - 0.5) * 3, c.x0 + 0.2, c.x1 - 0.2), z = deLado ? clamp(p.z + (r() - 0.5) * 3, c.z0 + 0.2, c.z1 - 0.2) : clamp(p.z, c.z0, c.z1);
      const a = alto(p)[Math.floor(r() * 3)], b = [x, topo(c) - 0.15 - r() * 0.5, z], bar = 0.2 + r() * 0.5; if (porFora(K, a, b, bar)) fio(K, a, b, bar, 5);
    }
    // novelo
    if (p.tipo === 'poste') for (let n = 0; n < 4; n++) { const cx = p.x + (r() - 0.5) * 0.5, cy = p.y + 5.5 + r() * 0.5, cz = p.z + (r() - 0.5) * 0.4, ra = 0.16 + r() * 0.22, f = r() * 6; let a = null; for (let k = 0; k <= 9; k++) { const t = k / 9 * PI * 2.2 + f, q = [cx + Math.cos(t) * ra, cy + Math.sin(t) * ra * 0.8, cz + Math.sin(t * 1.3) * ra * 0.7]; if (a) K.fios.push(...a, ...q); a = q; } }
  }
}

/* o padrão de luz (o muro solto do beco) distribui a luz: três fios dele a cada uma das casas mais perto */
function padroes(K) {
  const r = sorteio(0xF17);
  for (const p of K.pecas) {
    if (!muroSolto(p)) continue;
    const x = (p.x0 + p.x1) / 2, z = (p.z0 + p.z1) / 2, dist = c => Math.hypot(clamp(x, c.x0, c.x1) - x, clamp(z, c.z0, c.z1) - z);
    for (const c of K.casas.filter(q => q.uso === 'casa').sort((a, b) => dist(a) - dist(b)).slice(0, 3)) for (let i = 0; i < 3; i++) fio(K, [x + (r() - 0.5) * 0.3, p.y1 + 0.02, z + (r() - 0.5) * 0.3], [clamp(x, c.x0, c.x1), topo(c) - 0.2 - r() * 0.5, clamp(z + (r() - 0.5) * 2, c.z0, c.z1)], 0.15 + r() * 0.3, 4);
  }
}

/* ---------------- em cima das lajes: varal, antena, parabólica ---------------- */
function* lajes(K) {
  const cheio = (c, x, z, folga) => K.moveis.some(m => Math.abs(m.y - topo(c)) < 0.5 && Math.abs(m.x - x) < folga + TIPOS[m.tipo].l / 2 && Math.abs(m.z - z) < folga + TIPOS[m.tipo].l / 2);
  let feitas = 0;
  for (const c of K.casas) {
    if (++feitas % 16 === 0) yield;
    if (c.uso === 'mansao') continue;
    const r = sorteio(c.semente ^ 0x1A3E), y = topo(c), o = K.miudo[K.B((c.z0 + c.z1) / 2)], larg = c.z1 - c.z0, x1 = c.telha ? c.telha.x1 : c.x1;
    // varal: atravessa a laje, com a roupa ao vento
    if (r() < 0.34 && larg > 3) {
      const x = c.x0 + 0.5 + r() * (c.pisavel ? 0.3 : x1 - c.x0 - 1.4), a = [x, y + 1.85, c.z0 + 0.3], b = [x, y + 1.85, c.z1 - 0.3];
      if (!cheio(c, x, (a[2] + b[2]) / 2, -0.4)) {
        for (const q of [a, b]) o.vara([q[0], y, q[2]], [q[0], q[1] + 0.05, q[2]], 0.03, E(P.LISO, 0x6e4a2c));
        fio(K, a, b, 0.12, 6); if (r() < 0.6) fio(K, [a[0] + 0.3, a[1], a[2]], [b[0] + 0.3, b[1], b[2]], 0.1, 6);
        for (let z = 0.35; z < larg - 1.0; ) {
          const q = r(), corte = q < 0.24 ? 'lencol' : q < 0.68 ? 'camisa' : 'calca', w = corte === 'lencol' ? 0.7 + r() * 0.5 : corte === 'camisa' ? 0.72 : 0.44, h = corte === 'lencol' ? 0.8 + r() * 0.3 : corte === 'camisa' ? 0.62 : 0.5 + r() * 0.4;
          roupa(o, noFio(a, b, 0.12, z / (larg - 0.6)), noFio(a, b, 0.12, Math.min(1, (z + w) / (larg - 0.6))), h, corte, E(r() < 0.25 ? P.LISTRA : P.LISO, ROUPA[Math.floor(r() * ROUPA.length)], { sem: Math.floor(r() * 256), tr: T.VENTO }), r());
          z += w + 0.2 + r() * 0.6;
        }
      }
    }
    // cordão de lâmpadas de ponta a ponta da laje, do lado do vale
    if (r() < (c.pisavel ? 0.85 : 0.26) && larg > 3.2) {
      const a = [c.x0 + 0.16, y + 2.15, c.z0 + 0.12], b = [c.x0 + 0.16, y + 2.15, c.z1 - 0.12];
      for (const q of [a, b]) o.vara([q[0], y, q[2]], q, 0.025, E(P.LISO, 0x6e4a2c));
      cordao(K, o, a, b, 0.28, 0.95, quente);
      K.lampadas.push({ x: c.x0 + 1.2, y: y + 2, z: (c.z0 + c.z1) / 2, cor: [1, 0.64, 0.30], raio: 5, forca: 0.8 });
    }
    if (r() < 0.32) parabolica(K, o, r() < 0.5 ? c.x0 + 0.1 : x1 - 0.12, y + 0.85, c.z0 + 0.5 + r() * (larg - 1), r, c.pisavel ? y + 0.9 : y);
    // guarda-corpo improvisado na beira da laje: pau e vergalhão. Só onde ninguém anda, porque ele não segura nada
    if (!c.pisavel && !c.telha && larg > 3 && r() < 0.5) {
      const x = c.x0 + 0.08, n = Math.max(2, Math.round(larg / 1.7)), z = i => c.z0 + 0.25 + (larg - 0.5) * i / n;
      for (let i = 0; i <= n; i++) for (const l of ['O', 'L']) o.face(l, x, z(i) - 0.032, z(i) + 0.032, y, y + 0.95 + (i % 2) * 0.08, E(P.LISO, i % 3 ? 0x6e4a2c : 0x7f8b90));
      for (const h of [0.45, 0.68, 0.92]) for (let i = 0; i < n; i++) K.fios.push(x, y + h, z(i), x, y + h - 0.03 + (i % 2) * 0.05, z(i + 1));
    }
    if (r() < 0.42) antena(K, c.x0 + 0.4 + r() * 1.5, y, r() < 0.5 ? c.z0 + 0.12 : c.z1 - 0.12, r);
  }
}
/* o chão da laje em que se anda: amarelinha, nome pintado grande e canga estendida, onde não há móvel nem escada */
const CANGA = [0xd8392b, 0x2f7fb0, 0xf0b400, 0x3f9a6a, 0xd85a9a];
function* chaoDaLaje(K) {
  let lajes = 0;
  for (const c of K.casas) {
    if (!c.pisavel || c.uso === 'mansao') continue;
    if (++lajes % 6 === 0) yield;
    const r = sorteio(c.semente ^ 0x15A0), y = topo(c), [pele, cor] = K.jeitos.get(c).laje, sem = K.jeitos.get(c).sem, o = K.casca[K.B((c.z0 + c.z1) / 2)], cheio = K.pecas.filter(p => p.y1 > y + 0.05 && p.y0 < y + 2 && p.x1 > c.x0 && p.x0 < c.x1 && p.z1 > c.z0 && p.z0 < c.z1);
    for (const m of K.moveis) if (Math.abs(m.y - y) < 0.3) { const k = Math.max(TIPOS[m.tipo].l, TIPOS[m.tipo].p) / 2; cheio.push({ x0: m.x - k, x1: m.x + k, z0: m.z - k, z1: m.z + k }); }
    const nomes = ['amarelinha', ['pVGL', 'pCRIA', 'pPAZ', 'pCORACAO'][Math.floor(r() * 4)], '', ''];
    if (r() < 0.5) nomes.reverse();
    let feitas = 0;
    for (const nome of nomes) for (let k = 0; k < 14 && feitas < 3; k++) {
      const [w, h] = nome === 'amarelinha' ? [0.96, 2.4] : nome === 'pCORACAO' ? [1.7, 1.7] : nome ? [2.6, 1.3] : [0.86, 1.66], dx = w / 2 + 0.3, dz = h / 2 + 0.3; if (c.x1 - c.x0 < 2 * dx || c.z1 - c.z0 < 2 * dz) break;
      const x = c.x0 + dx + r() * (c.x1 - c.x0 - 2 * dx), z = c.z0 + dz + r() * (c.z1 - c.z0 - 2 * dz), q = { x0: x - w / 2, x1: x + w / 2, z0: z - h / 2, z1: z + h / 2 };
      if (cheio.some(p => p.x0 < q.x1 + 0.12 && p.x1 > q.x0 - 0.12 && p.z0 < q.z1 + 0.12 && p.z1 > q.z0 - 0.12)) continue;
      cheio.push(q); feitas++;
      if (nome) o.face('T', y + 0.006, q.x0, q.x1, q.z0, q.z1, E(P.SOBRE + pele, cor, { sem, tr: T.RENTE }), uvDaArte(nome));
      else o.face('T', y + 0.012, q.x0, q.x1, q.z0, q.z1, E(P.LISTRA, CANGA[Math.floor(r() * 5)], { tr: T.RENTE, ao: 0.72 }));
      break;
    }
  }
}
/* roupa no varal: `w` ao longo do fio, `h` para baixo. Lençol, toalha, camisa e
   calça têm recorte de verdade; preso em cima, solto embaixo (uv.x) */
const CORTES = {
  lencol: [[0, 1, 0, 1]],
  camisa: [[0.2, 0.8, 0, 1]], calca: [[0.08, 0.47, 0, 1], [0.53, 0.92, 0, 1]],
};
/* manga e gancho: um triângulo cada, [u, v] dos três cantos */
const BICOS = { lencol: [], camisa: [[[0.2, 0], [0, 0.34], [0.2, 0.42]], [[0.8, 0], [0.8, 0.42], [1, 0.34]]], calca: [[[0.08, 0], [0.5, 0.42], [0.92, 0]]] };
function roupa(o, a, b, h, corte, e, fase) {
  const w = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(w[0], w[2]) || 1, n = [w[2] / l, 0, -w[0] / l];
  const p = ([u, v]) => [a[0] + w[0] * u, a[1] + w[1] * u - h * v, a[2] + w[2] * u];
  for (const q of [...CORTES[corte].map(([u0, u1, v0, v1]) => [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]), ...BICOS[corte]]) for (const k of [1, -1]) {
    const i = o.n; for (const c of k > 0 ? q : [...q].reverse()) o.ponto(...p(c), n[0] * -k, 0, n[2] * -k, c[1], fase, e, e.ao);
    o.tri(i, i + 1, i + 2, false); if (q.length > 3) o.tri(i, i + 2, i + 3, false);
  }
}
/* `pe`: onde o tripé assenta, a mureta ou a laje */
function parabolica(K, o, x, y, z, r, pe) {
  const e = E(P.LISO, r() < 0.7 ? 0xd9dad6 : 0xb0483a), f = E(P.LISO, 0x9a9c98), ax = -0.55 + r() * 0.3, ang = r() * 0.8 - 0.4, R = 0.36 + r() * 0.12, n = [ax * Math.cos(ang), 0.62, ax * Math.sin(ang)], l = Math.hypot(...n), w = n.map(v => v / l);
  const u = [w[2], 0, -w[0]], lu = Math.hypot(...u), U = u.map(v => v / lu), V = [w[1] * U[2] - w[2] * U[1], w[2] * U[0] - w[0] * U[2], w[0] * U[1] - w[1] * U[0]], c = [x, y + 0.42, z], N = 6;
  const aro = i => { const t = i / N * PI * 2; return [0, 1, 2].map(k => c[k] + (U[k] * Math.cos(t) + V[k] * Math.sin(t)) * R); }, fundo = [0, 1, 2].map(k => c[k] - w[k] * 0.12);
  for (let i = 0; i < N; i++) { const p = aro(i), q = aro(i + 1); o.quad(fundo, p, q, fundo, e, null); o.quad(fundo, q, p, fundo, f, null); }
  for (const d of [-0.28, 0, 0.28]) K.fios.push(x, pe, z + d, ...fundo);
  K.fios.push(...[0, 1, 2].map(k => c[k] - V[k] * R * 0.9), ...[0, 1, 2].map(k => c[k] + w[k] * 0.34));
}
/* espinha de peixe: linhas */
function antena(K, x, y, z, r) {
  const h = 1.9 + r() * 1.3, a = r() * PI, c = Math.cos(a), s = Math.sin(a), L = 0.8;
  K.fios.push(x, y, z, x, y + h, z, x - c * L * 0.5, y + h, z - s * L * 0.5, x + c * L * 0.5, y + h, z + s * L * 0.5);
  for (let i = 0; i < 6; i++) { const t = -0.5 + i / 5, l = 0.34 - i * 0.035, px = x + c * L * t, pz = z + s * L * t; K.fios.push(px + s * l, y + h, pz - c * l, px - s * l, y + h, pz + c * l); }
}

/* ---------------- bandeirinha e cordão de lâmpadas cruzando o beco ---------------- */
function* festa(K) {
  const r = sorteio(0xFE57A), segs = K.montada.caminhos.arestas.filter(a => a[2] !== 'laje').map(([a, b]) => [K.montada.caminhos.nos[a], K.montada.caminhos.nos[b]]);
  const parede = (x, y, z, dx, dz) => { for (let d = 0.6; d < 4.4; d += 0.1) if (K.dentroDePeca(x + dx * d, y, z + dz * d)) return d; return null; };
  let k = 0, vistos = 0;
  for (const [a, b] of segs) {
    if (++vistos % 60 === 0) yield;
    if (r() > 0.46) continue;
    const L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, y = Math.max(a.y, b.y) + 3.1 + r() * 0.7;
    const d0 = parede(a.x, y, a.z, uz, -ux), d1 = parede(b.x, y, b.z, -uz, ux);
    if (!d0 || !d1) continue;
    const p = [a.x + uz * d0, y, a.z - ux * d0], q = [b.x - uz * d1, y + (r() - 0.5) * 0.5, b.z + ux * d1], comp = Math.hypot(q[0] - p[0], q[2] - p[2]), bar = 0.25 + comp * 0.03, o = K.miudo[K.B((a.z + b.z) / 2)];
    let bate = false; for (let t = 0.06; t < 0.95 && !bate; t += 0.04) { const s = noFio(p, q, bar, t); bate = K.dentroDePeca(s[0], s[1], s[2]) || K.dentroDePeca(s[0], s[1] - 0.25, s[2]); }
    if (bate) continue;                                       // o cordão não atravessa a quina de ninguém
    if (k++ % 2) {                                            // bandeirinhas de São João
      bandeirinhas(K, o, p, q, bar, k);
    } else {
      const morna = r() < 0.72, CORES = [[0xff5a4a, [1, 0.25, 0.2]], [0x58d07a, [0.25, 0.8, 0.4]], [0x6a90ff, [0.3, 0.5, 1]], [0xffd25a, [1, 0.75, 0.2]]];
      cordao(K, o, p, q, bar, 0.85, morna ? quente : i => CORES[i % 4]);
      const s = noFio(p, q, bar, 0.5); K.lampadas.push({ x: s[0], y: s[1], z: s[2], cor: morna ? [1, 0.64, 0.30] : [0.9, 0.6, 0.5], raio: 6, forca: 0.7 });
    }
  }
}
export function bandeirinhas(K, o, p, q, bar, k) {
  const comp = Math.hypot(q[0] - p[0], q[2] - p[2]), n = Math.floor(comp / 0.34);
  fio(K, p, q, bar, 8);
  for (let i = 0; i < n; i++) { const A = noFio(p, q, bar, (i + 0.12) / n), B = noFio(p, q, bar, (i + 0.88) / n), e = E(P.LISO, FESTA[(i + k) % FESTA.length], { tr: T.VENTO, sem: i * 30 }), m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 0.30, (A[2] + B[2]) / 2], nx = (p[2] - q[2]) / comp, nz = (q[0] - p[0]) / comp; for (const s of [1, -1]) { const j = o.n; o.ponto(...(s > 0 ? A : B), nx * s, 0, nz * s, 0, i * 0.13, e, 255); o.ponto(...m, nx * s, 0, nz * s, 0.8, i * 0.13, e, 255); o.ponto(...(s > 0 ? B : A), nx * s, 0, nz * s, 0, i * 0.13, e, 255); o.tri(j, j + 1, j + 2, false); } }
}

/* ---------------- mural: a fachada inteira que a estrada vê ---------------- */
function murais(K) {
  const frente = K.casas.filter(c => c.uso === 'casa' && !c.entravel && !K.casas.some(q => q !== c && q.x1 <= c.x0 + 0.1 && q.z0 < c.z1 - 0.3 && q.z1 > c.z0 + 0.3));
  const artes = [['muralNoite', 2], ['muralCasas', 2], ['muralPipa', 2], ['muralCasas', 2]], usadas = [];
  K.murais = [];
  // as mais largas, espalhadas: duas vizinhas pintadas viram um painel só
  for (const c of frente.sort((a, b) => (b.z1 - b.z0) - (a.z1 - a.z0))) {
    if (usadas.length >= artes.length || usadas.some(q => Math.abs(q.z0 - c.z0) < 11)) continue;
    let chao = -Infinity; for (let z = c.z0 + 0.1; z < c.z1; z += 0.5) chao = Math.max(chao, K.heightAt(c.x0 - 0.1, z));
    // com arrimo na frente, a rua só vê a parede dali para cima, e a bananeira do terraço come mais um metro e meio
    const muro = K.pecas.filter(p => p.parte === 'aterro' && p.x0 < c.x0 && p.x1 > c.x0 - 3 && p.z0 < c.z1 && p.z1 > c.z0); for (const p of muro) chao = Math.max(chao, p.y1 + 1.5);
    const [arte, prop] = artes[usadas.length], w = Math.min(c.z1 - c.z0 - 0.5, (c.laje - 0.5 - chao) * prop), h = w / prop, zc = (c.z0 + c.z1) / 2, alto = c.laje - 0.45 - h, baixo = chao + 0.25;
    const y0 = (usadas.length && !muro.length ? [baixo, alto] : [alto, baixo]).find(y => !K.moveis.some(({ parede: q }) => q && q.casa === c.id && q.face === 'O' && q.u0 < zc + w / 2 && q.u1 > zc - w / 2 && q.y0 < y + h && q.y1 > y));
    if (w < 4 || y0 === undefined) continue;
    usadas.push(c); const m = { x: c.x0, z0: zc - w / 2, z1: zc + w / 2, y0, y1: y0 + h }; K.murais.push(m);
    K.casca[K.B(zc)].face('O', c.x0 - 0.012, m.z0, m.z1, m.y0, m.y1, E(P.SOBRE + P.CONCRETO, 0xa39a8c, { luz: usadas.length === 1 ? 0.34 : 0.14, tr: T.RENTE }), uvDaArte(arte));
    // refletor em cima do pintado: à noite ele continua sendo a referência de quem chega
    K.lampadas.push({ x: c.x0 - 1.6, y: m.y1 + 0.2, z: zc, cor: [1, 0.86, 0.62], raio: 6.5, forca: 0.9 }); K.halos.push(c.x0 - 0.7, m.y1 + 0.35, zc, 1, 0.84, 0.6, 0.9);
    K.casca[K.B(zc)].caixa({ x0: c.x0 - 0.75, x1: c.x0 - 0.55, y0: m.y1 + 0.28, y1: m.y1 + 0.40, z0: zc - 0.14, z1: zc + 0.14 }, E(P.LISO, 0x3a3d40)); K.fios.push(c.x0, m.y1 + 0.34, zc, c.x0 - 0.6, m.y1 + 0.34, zc);
  }
}

/* ---------------- letreiro da entrada e placa de beco ---------------- */
function placas(K) {
  const m = K.moveis.find(q => q.tipo === 'portico');
  if (m) {
    const o = K.casca[K.B(m.z)];
    for (const [l, s] of [['O', -1], ['L', 1]]) o.face(l, m.x + s * 0.312, m.z - 3.42, m.z + 3.42, m.y + 4.13, m.y + 4.99, E(P.LETREIRO, 0xffffff, { luz: 0.85, tr: T.RENTE }), uvDaArte('MORRO'));
    for (let i = 0; i < 9; i++) K.halos.push(m.x - 0.4, m.y + 4.1 + (i % 2) * 0.9, m.z - 3.2 + i * 0.8, 1, 0.62, 0.2, 0.7);
    K.lampadas.push({ x: m.x - 1.2, y: m.y + 4.2, z: m.z, cor: [1, 0.55, 0.2], raio: 9, forca: 1.2 }, { x: m.x + 1.2, y: m.y + 4.2, z: m.z, cor: [1, 0.55, 0.2], raio: 7, forca: 0.8 });
  }
  for (const f of K.moveis) if (f.tipo === 'fogueira') { K.halos.push(f.x, f.y + 1.2, f.z, 1, 0.45, 0.12, 2.2); K.lampadas.push({ x: f.x, y: f.y + 1.6, z: f.z, cor: [1, 0.42, 0.12], raio: 6.5, forca: 1.3 }); }
  // faixa do time atravessada na escadaria, e a placa de cada beco na quina dela
  const sobe = (K.montada.escadarias || []).find(q => q.uso === 'principal');
  if (sobe) {
    const x = sobe.x0 + 5.5, y = sobe.y0 + (sobe.y1 - sobe.y0) * 5.5 / (sobe.x1 - sobe.x0) + 4.4, z = (sobe.z0 + sobe.z1) / 2, w = 2.1, o = K.miudo[K.B(z)], uv = uvDaArte('FAIXA');
    for (const [l, s] of [['O', -1], ['L', 1]]) o.face(l, x + s * 0.01, z - w, z + w, y, y + 0.43, E(P.LETREIRO, 0xffffff, { luz: 0.08 }), uv);
    for (const d of [0, 0.43]) K.fios.push(x, y + d, z - w, x, y + d + 0.1, sobe.z0, x, y + d, z + w, x, y + d + 0.1, sobe.z1);
    let k = 0; for (const c of K.casas) for (const [l, f, perto] of [['S', c.z1, sobe.z0], ['N', c.z0, sobe.z1]]) if (c.uso === 'casa' && Math.abs(f - perto) < 0.1 && c.x1 > sobe.x0 + 4 && k < 6) { const [pw, ph] = [1.5, 0.27], n = ['BECO1', 'BECO3', 'BECO2'][k++ % 3], x1 = c.x1 - 0.35; K.miudo[K.B(f)].face(l, f + (l === 'S' ? 0.02 : -0.02), x1 - pw, x1, c.y0 + 2.35, c.y0 + 2.35 + ph, E(P.LETREIRO, 0xffffff, { luz: 0.1 }), uvDaArte(n)); }
  }
}
/* a cruz da capela, no alto do frontão e acesa: é a primeira coisa que se acha no morro à noite */
function cruzes(K) {
  for (const c of K.casas) {
    if (c.uso !== 'igreja') continue;
    const s = c.porta && c.porta.face === 'L' ? 1 : -1, x = s > 0 ? c.x1 - 0.11 : c.x0 + 0.11, z = (c.z0 + c.z1) / 2, o = K.casca[K.B(z)], e = E(P.LISO, 0xfff3dc, { luz: 0.8 }), alto = K.pecas.filter(p => p.casa === c.id).reduce((m, p) => Math.max(m, p.y1), c.laje);
    o.caixa({ x0: x - 0.07, x1: x + 0.07, y0: alto, y1: alto + 1.7, z0: z - 0.07, z1: z + 0.07 }, e, { sombra: true }); o.caixa({ x0: x - 0.07, x1: x + 0.07, y0: alto + 1.0, y1: alto + 1.14, z0: z - 0.5, z1: z + 0.5 }, e, { sem: '', sombra: true });
    K.halos.push(x, alto + 1.05, z, 1, 0.92, 0.75, 2.4); K.lampadas.push({ x: x + s * 1.4, y: alto - 0.6, z, cor: [1, 0.9, 0.72], raio: 7, forca: 1 });
    if (c.porta) { const w = 2.1, h = w * 80 / 448, y = c.porta.y1 + 0.35, f = s > 0 ? c.x1 : c.x0; o.face(s > 0 ? 'L' : 'O', f + s * 0.02, z - w / 2, z + w / 2, y, y + h, E(P.LETREIRO, 0xffffff, { luz: 0.9 }), uvDaArte('IGREJA')); }
  }
}

/* ---------------- capim e bananeira no que é barranco ---------------- */
function* mato(K) {
  const r = sorteio(0x3A70), { nus, caminhos } = K.montada, segs = caminhos.arestas.map(([a, b]) => [caminhos.nos[a], caminhos.nos[b]]);
  // nem debaixo do piso do quintal, com a ponta saindo no cimento, nem no meio da espreguiçadeira
  const tapado = (x, y, z) => K.dentroDePeca(x, y + 0.4, z) || [-0.15, 0, 0.15].some(a => [-0.15, 0, 0.15].some(b => K.dentroDePeca(x + a, y - 0.03, z + b))) || K.moveis.some(m => Math.abs(m.x - x) < 1.1 && Math.abs(m.z - z) < 1.1);
  const livre = (x, z, d) => !K.casas.some(c => x > c.x0 - d && x < c.x1 + d && z > c.z0 - d && z < c.z1 + d) && !segs.some(([a, b]) => { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < d + 1.2; }) && !tapado(x, K.heightAt(x, z), z);
  const naEscada = (x, z) => (K.montada.escadarias || []).some(q => x > q.x0 - 1 && x < q.x1 + 1 && z > q.z0 - 1 && z < q.z1 + 1);
  // nem no meio do baile, da quadra ou da praça
  const M = K.montada.marcos || {}, lugares = ['baile', 'campinho', 'praca', 'mototaxi', 'mirante'].map(k => M[k]).filter(Boolean), publico = (x, z) => lugares.some(q => x > q.x0 - 0.5 && x < q.x1 + 0.5 && z > q.z0 - 0.5 && z < q.z1 + 0.5);
  let bananas = 0, tufos = 0;
  for (let i = 0; i < 2500 && (bananas < 8 || tufos < 44); i++) {
    if (i && i % 100 === 0) yield;
    const q = nus[Math.floor(r() * nus.length)], x = q.x0 + r() * (q.x1 - q.x0), z = q.z0 + r() * (q.z1 - q.z0), y = K.heightAt(x, z), o = K.casca[K.B(z)];
    if (naEscada(x, z) || publico(x, z) || !K.temTerra(x, z)) continue;
    // a folha chega a 1,7 m: a 1,5 da casa ela tapava o letreiro da loja, e na beira da calçada passava por cima da rua
    if (bananas < 8 && r() < 0.3 && doEixo(K.heightAt, x, z) > RECUO + 1.8 && livre(x, z, 2.6)) { bananas++; bananeira(K, o, x, y, z, r); }
    else if (tufos < 44 && livre(x, z, 0.35)) { tufos++; capim(K, o, x, y, z, r); }
  }
  // o terraço pequeno atrás do arrimo é quintal: a bananeira passa por cima do muro e a rua vê
  for (const p of K.pecas) if (deQuintal(p)) {
    const o = K.casca[K.B(p.z0)], z = p.z0 + (p.z1 - p.z0) * (0.35 + r() * 0.3); bananeira(K, o, p.x0 + 0.55, p.y1, z, r);
    for (const k of [0.15, 0.85]) capim(K, o, p.x0 + 0.3 + r() * (p.x1 - p.x0 - 0.6), p.y1, p.z0 + (p.z1 - p.z0) * k, r);
  }
}
/* touceira: folhas em leque, uma lâmina de dois lados cada */
function capim(K, o, x, y, z, r) {
  K.anota({ x0: x - 0.4, x1: x + 0.4, y0: y, y1: y + 0.8, z0: z - 0.4, z1: z + 0.4 });
  for (let i = 0, n = 5; i < n; i++) {
    const a = i / n * PI * 2 + r(), h = 0.45 + r() * 0.5, l = h * (0.3 + r() * 0.4), c = Math.cos(a), s = Math.sin(a), g = 0.045, e = E(P.LISO, [0x5f8f34, 0x77a640, 0x4c7a2c][i % 3], { sem: i * 9, ao0: 0.55 });
    const A = [x + c * 0.05 - s * g, y - 0.05, z + s * 0.05 + c * g], B = [x + c * 0.05 + s * g, y - 0.05, z + s * 0.05 - c * g], C = [x + c * l, y + h, z + s * l];
    o.quad(A, B, C, C, e); o.quad(B, A, C, C, e);
  }
}
function bananeira(K, o, x, y, z, r) {
  const h = 1.5 + r() * 1.2; K.anota({ x0: x - 1.7, x1: x + 1.7, y0: y + h - 0.2, y1: y + h + 0.5, z0: z - 1.7, z1: z + 1.7 }); K.anota({ x0: x - 0.12, x1: x + 0.12, y0: y, y1: y + h, z0: z - 0.12, z1: z + 0.12 }); o.cilindro(x, z, 0.11, 0.08, y - 0.1, y + h, 6, E(P.LISO, 0x8f9a55, { ao0: 0.55 }), { tampa: null });
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * PI * 2 + r() * 0.5, l = 1.1 + r() * 0.6, c = Math.cos(a), s = Math.sin(a), g = 0.19, e = E(P.LISO, [0x5c9a3a, 0x6fae48, 0x4c8a34][i % 3], { sem: i * 31, ao0: 0.78 });
    const p = (t, k, d) => [x + c * l * t - s * g * k, y + h + d, z + s * l * t + c * g * k];
    for (const [A, B, C, D] of [[p(0, 0.3, 0), p(0, -0.3, 0), p(0.5, -1, 0.42), p(0.5, 1, 0.42)], [p(0.5, 1, 0.42), p(0.5, -1, 0.42), p(1, -0.25, -0.12), p(1, 0.25, -0.12)]]) { const n = [c * 0.4, 0.85, s * 0.4]; o.quad(A, B, C, D, e, null, true, n); o.quad(B, A, D, C, e, null, false, n); }     // a folha é translúcida: o avesso não fica preto
  }
}

/* ---------------- pipa no céu, com a linha até a laje ---------------- */
function pipas(K) {
  const r = sorteio(0x919A), altas = K.casas.filter(c => c.uso === 'casa').sort((a, b) => topo(b) - topo(a)).filter((_, i) => i % 9 === 2).slice(0, 4);
  altas.forEach((c, i) => {
    const a = [(c.x0 + c.x1) / 2, topo(c) + 1.3, (c.z0 + c.z1) / 2], b = [a[0] - 9 - r() * 8, a[1] + 9 + r() * 6, a[2] + (r() - 0.5) * 16], o = K.casca[K.B(b[2])], s = 0.75, cor = [[0xd8392b, 0xf4f0e2], [0x2466b0, 0xf2b81f], [0x2f8f5a, 0xf4f0e2], [0x7c3f86, 0xf2b81f]][i % 4];
    fio(K, a, b, 1.6, 10);
    const P0 = [b[0], b[1] + s, b[2]], P1 = [b[0] + 0.1, b[1] + 0.1, b[2] + s * 0.72], P2 = [b[0], b[1] - s, b[2]], P3 = [b[0] + 0.1, b[1] + 0.1, b[2] - s * 0.72];
    for (const [A, B, C, k] of [[P0, P1, P2, 0], [P0, P2, P3, 1]]) for (const inv of [0, 1]) { const e = E(P.LISO, cor[k], { tr: T.VENTO }), j = o.n; for (const q of inv ? [A, C, B] : [A, B, C]) o.ponto(...q, inv ? -1 : 1, 0.2, 0, 4, 0.3 + i, e, 255); o.tri(j, j + 1, j + 2, false); }
    let p = P2; for (let k = 1; k < 7; k++) { const q = [P2[0] + 0.12 * k, P2[1] - 0.42 * k, P2[2] + 0.22 * Math.sin(k * 1.6)]; K.fios.push(...p, ...q); const e = E(P.LISO, cor[k % 2], { tr: T.VENTO }), j = o.n; for (const v of [[q[0], q[1], q[2] - 0.12], [q[0], q[1], q[2] + 0.12], [q[0], q[1] - 0.2, q[2]]]) o.ponto(...v, -1, 0, 0, 4, 0.3 + i, e, 255); o.tri(j, j + 1, j + 2, false); o.tri(j, j + 2, j + 1, false); p = q; }
  });
}
/* o pipão do morro: 8,4 m de pipa, a 44 m do largo, na ponta sul. Quem vem de lá pela estrada tem um morrote na frente até a
   curva, e só o que voa acima dele diz que ali tem favela. De noite o vagalume do meio acende */
const PIPAO = { x: 482, y: 44, z: 82, alto: 4.2, largo: 3.0 };
function pipao(K) {
  const { x, z, alto, largo } = PIPAO, y = K.heightAt(460, 22.5) + PIPAO.y, o = K.casca[K.B(z)], casa = K.casas.filter(c => c.uso === 'casa').reduce((m, c) => (Math.hypot(c.x0 - x, c.z1 - z) < Math.hypot(m.x0 - x, m.z1 - z) ? c : m));
  const n = [-0.6, 0.15, 0.79], p = (u, v, d = 0) => [x + 0.8 * u + n[0] * d, y + v, z + 0.6 * u + n[2] * d], folha = (l, e) => { for (const s of [1, -1]) { const j = o.n; for (const q of s > 0 ? l : [...l].reverse()) o.ponto(...q, n[0] * s, n[1] * s, n[2] * s, 5, 0.7, e, 255); for (let i = 1; i < l.length - 1; i++) o.tri(j, j + i, j + i + 1, false); } };
  const cor = (c, luz = 0) => E(P.LISO, c, { tr: T.VENTO, luz }), meio = 1.2;
  for (const [u, v, c] of [[-largo, alto, 0x2f8f5a], [largo, alto, 0xf2b81f], [-largo, -alto, 0xf2b81f], [largo, -alto, 0x2466b0]]) folha(u * v > 0 ? [p(0, v), p(0, meio), p(u, meio)] : [p(u, meio), p(0, meio), p(0, v)], cor(c, 0.12));
  for (const d of [0.03, -0.03]) folha(Array.from({ length: 6 }, (_, i) => p(Math.cos(i * PI / 3) * 1.1, meio + Math.sin(i * PI / 3) * 1.1, d)), cor(0xfff0a0, 1));
  let q = p(0, -alto); for (let k = 1; k < 9; k++) { const b = p(0.5 * Math.sin(k * 1.3), -alto - k * 1.25); K.fios.push(...q, ...b); folha([[b[0] - 0.4, b[1], b[2] - 0.3], [b[0], b[1] - 0.75, b[2]], [b[0] + 0.4, b[1], b[2] + 0.3]], cor([0xd8392b, 0xf4f0e2, 0x2466b0][k % 3])); q = b; }
  fio(K, [(casa.x0 + casa.x1) / 2, topo(casa) + 1, (casa.z0 + casa.z1) / 2], p(0, meio), 2.5, 14);
  K.halos.push(...p(0, meio), 1, 0.9, 0.45, 6); for (const [u, v] of [[0, alto], [largo, meio], [0, -alto], [-largo, meio]]) K.halos.push(...p(u, v), 1, 0.8, 0.4, 1.6);
}
