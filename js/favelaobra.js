//# allFunctionsCalledOnLoad
/* ================================================================
   A OBRA: junta face por face a malha da favela, com os atributos que o
   material de js/pelefavela.js lê (pele, semente, brilho, bandeiras).

   28 bytes por vértice: normal, cor e pele vão em 8 bits. Quem faz sombra entra
   numa lista à parte e sai primeiro no índice, para o passe de sombra desenhar
   só ele.
   ================================================================ */
import * as THREE from 'three';

const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const sorteio = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const LADOS = { L: [1, 0, 0], O: [-1, 0, 0], S: [0, 0, 1], N: [0, 0, -1], T: [0, 1, 0], B: [0, -1, 0] };

/* ---------------- estilo de uma face ---------------- */
const _c = new THREE.Color(), tintas = new Map();
/* cal e pano branco não são espelho: acima de meio branco a tinta cede, até 23 %. O sol do fim da tarde bate de frente no morro, e a parede
   da capela passava do limiar do bloom (30 % da tela a 2,4 m dela). `v`: a cor linear */
export const cal = v => { const k = 1 / (1 + Math.max(0, Math.max(...v) - 0.5) * 0.6); return v.map(q => q * k); };
/* raiz da cor linear em 8 bits: o shader eleva ao quadrado, e o escuro não vira degrau */
function tinta(hex, clara) {
  const k = clara ? hex : -1 - hex;
  if (!tintas.has(k)) { _c.setHex(hex); const v = [_c.r, _c.g, _c.b]; tintas.set(k, (clara ? v : cal(v)).map(q => Math.round(Math.sqrt(q) * 255))); }
  return tintas.get(k);
}
/* o que tem luz própria e o que multiplica desenho do atlas (janela, letreiro, porta: peles de 16 em diante) guarda o branco */
export const E = (pele, cor = 0xffffff, { sem = 0, luz = 0, tr = 0, ao = 1, ao0 = ao } = {}) => ({ pele, c: tinta(cor, luz > 0 || pele > 15), sem: sem & 255, luz: Math.round(clamp(luz, 0, 1) * 255), tr, ao: Math.round(ao * 255), ao0: Math.round(ao0 * 255) });

const igual = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const mesma = (a, b) => a === b || (a.pele === b.pele && a.c === b.c && a.sem === b.sem && a.luz === b.luz && a.tr === b.tr && a.ao === b.ao && a.ao0 === b.ao0);
/* os quatro cantos de uma face, em ordem anti-horária vistos da frente */
function cantos(lado, f, u0, u1, v0, v1) {
  if (lado === 'L') return [[f, v0, u1], [f, v0, u0], [f, v1, u0], [f, v1, u1]];
  if (lado === 'O') return [[f, v0, u0], [f, v0, u1], [f, v1, u1], [f, v1, u0]];
  if (lado === 'S') return [[u0, v0, f], [u1, v0, f], [u1, v1, f], [u0, v1, f]];
  if (lado === 'N') return [[u1, v0, f], [u0, v0, f], [u0, v1, f], [u1, v1, f]];
  if (lado === 'T') return [[u0, f, v1], [u1, f, v1], [u1, f, v0], [u0, f, v0]];
  return [[u0, f, v0], [u1, f, v0], [u1, f, v1], [u0, f, v1]];
}

/* ---------------- a malha que cresce ---------------- */
export class Obra {
  /* a malha nasce vazia (o three sorteia o nome dela: quem chama está em `noSeed`) e `fecha` a enche */
  constructor(nome, mat, sombra) {
    this.n = 0; this.cabe(2048); this.sombra = []; this.liso = []; this.pedacos = new Map(); this.rente = 0; this.colada = null;      // `rente`: traço somado a tudo que se escreve; `colada`: a face de caixa encostada na parede, que ninguém vê
    const m = this.m = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    m.name = nome; m.receiveShadow = true; m.castShadow = sombra; m.matrixAutoUpdate = false;
  }
  cabe(n) {
    const novo = (T_, k, velho) => { const a = new T_(n * k); if (velho) a.set(velho); return a; };
    this.pos = novo(Float32Array, 3, this.pos); this.nor = novo(Int8Array, 4, this.nor); this.cor = novo(Uint8Array, 4, this.cor); this.pele = novo(Uint8Array, 4, this.pele); this.uv = novo(Float32Array, 2, this.uv); this.cap = n;
  }
  ponto(x, y, z, nx, ny, nz, u, v, e, ao) {
    if (this.n === this.cap) this.cabe(this.cap * 2);
    const i = this.n++, a = i * 4;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.nor[a] = Math.round(nx * 127); this.nor[a + 1] = Math.round(ny * 127); this.nor[a + 2] = Math.round(nz * 127);
    this.cor[a] = e.c[0]; this.cor[a + 1] = e.c[1]; this.cor[a + 2] = e.c[2]; this.cor[a + 3] = ao;
    this.pele[a] = e.pele; this.pele[a + 1] = e.sem; this.pele[a + 2] = e.luz; this.pele[a + 3] = e.tr | this.rente;
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    return i;
  }
  tri(a, b, c, sombra) { (sombra ? this.sombra : this.liso).push(a, b, c); }
  /* a, b, c, d em ordem anti-horária vistos da frente; uv [u0, v0, u1, v1] */
  quad(a, b, c, d, e, uv, sombra = false, n) {
    if (!n) {                                                       // pelas diagonais: vale também quando dois cantos coincidem
      const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-9) return; n = [n[0] / l, n[1] / l, n[2] / l];   // normal nula vira NaN no shader, e o bloom apaga a tela inteira
    }
    const [u0, v0, u1, v1] = uv || [0, 0, 0, 0], [x, y, z] = n, i = this.ponto(a[0], a[1], a[2], x, y, z, u0, v0, e, e.ao0);      // sem espalhar os vetores: é por aqui que passa quase todo vértice do morro
    this.ponto(b[0], b[1], b[2], x, y, z, u1, v0, e, e.ao0); this.ponto(c[0], c[1], c[2], x, y, z, u1, v1, e, e.ao); this.ponto(d[0], d[1], d[2], x, y, z, u0, v1, e, e.ao);
    this.tri(i, i + 1, i + 2, sombra); if (!igual(a, d) && !igual(c, d)) this.tri(i, i + 2, i + 3, sombra);
  }
  /* face alinhada aos eixos: `fixo` é o plano; u corre em z (L, O) ou em x (N, S, T, B) */
  face(lado, fixo, u0, u1, v0, v1, e, uv, sombra) { this.quad(...cantos(lado, fixo, u0, u1, v0, v1), e, uv, sombra, LADOS[lado]); }
  /* parede lisa, cortada em pedaços em volta do vão e na emenda das caixas: o que continua um pedaço já feito, no
     mesmo plano e com a mesma cara, estica aquele em vez de nascer (a textura é presa no mundo, não na face) */
  parede(lado, fixo, u0, u1, v0, v1, e) {
    const k = lado + Math.round(fixo * 1000), bate = (a, b) => Math.abs(a - b) < 1e-3, P = this.pedacos.get(k) || [];
    for (const q of P) {
      if (q.rente !== this.rente || !mesma(q.e, e)) continue;
      if (bate(q.v0, v0) && bate(q.v1, v1) && (bate(q.u1, u0) || bate(q.u0, u1))) { q.u0 = Math.min(q.u0, u0); q.u1 = Math.max(q.u1, u1); }
      else if (e.ao === e.ao0 && bate(q.u0, u0) && bate(q.u1, u1) && (bate(q.v1, v0) || bate(q.v0, v1))) { q.v0 = Math.min(q.v0, v0); q.v1 = Math.max(q.v1, v1); }
      else continue;
      cantos(lado, q.fixo, q.u0, q.u1, q.v0, q.v1).forEach((c, i) => this.pos.set(c, (q.i + i) * 3)); return;
    }
    if (!P.length) this.pedacos.set(k, P);
    P.push({ i: this.n, fixo, u0, u1, v0, v1, e, rente: this.rente }); this.face(lado, fixo, u0, u1, v0, v1, e, null, true);
  }
  caixa(b, e, { sem = 'B', sombra = false, topo = e } = {}) {
    for (const l of 'LONSTB') {
      if (sem.includes(l)) continue;
      const x = l === 'L' || l === 'O', y = l === 'T' || l === 'B', f = l === 'L' ? b.x1 : l === 'O' ? b.x0 : l === 'S' ? b.z1 : l === 'N' ? b.z0 : l === 'T' ? b.y1 : b.y0;
      const q = [x ? b.z0 : b.x0, x ? b.z1 : b.x1, y ? b.z0 : b.y0, y ? b.z1 : b.y1]; if (!this.colada || !this.colada(l, f, ...q)) this.face(l, f, ...q, y ? topo : e, null, sombra);
    }
  }
  /* tronco de cone em pé, com ou sem tampa; `fundo` é a de baixo: a lâmpada dentro do prato da luminária */
  cilindro(x, z, r0, r1, y0, y1, n, e, { sombra = false, tampa = e, fase = 0, fundo = null } = {}) {
    const i0 = this.n, k = (r0 - r1) / Math.max(1e-6, y1 - y0), q = 1 / Math.hypot(1, k);
    for (let i = 0; i <= n; i++) { const a = fase + i / n * TAU, s = Math.sin(a), c = Math.cos(a); this.ponto(x + s * r0, y0, z + c * r0, s * q, k * q, c * q, 0, 0, e, e.ao0); this.ponto(x + s * r1, y1, z + c * r1, s * q, k * q, c * q, 0, 1, e, e.ao); }
    for (let i = 0; i < n; i++) { const a = i0 + i * 2; if (r0 > 1e-4) this.tri(a, a + 2, a + 3, sombra); if (r1 > 1e-4) this.tri(a, a + 3, a + 1, sombra); }
    if (tampa && r1 > 0.01) { const m = this.n; for (let i = 0; i < n; i++) { const a = fase + i / n * TAU; this.ponto(x + Math.sin(a) * r1, y1, z + Math.cos(a) * r1, 0, 1, 0, 0, 0, tampa, tampa.ao); } for (let i = 1; i < n - 1; i++) this.tri(m, m + i, m + i + 1, sombra); }
    if (fundo) { const m = this.n; for (let i = 0; i < n; i++) { const a = fase + i / n * TAU; this.ponto(x + Math.sin(a) * r0 * 0.92, y0 + 0.004, z + Math.cos(a) * r0 * 0.92, 0, -1, 0, 0, 0, fundo, fundo.ao); } for (let i = 1; i < n - 1; i++) this.tri(m, m + i + 1, m + i); }
  }
  /* vara de 3 faces entre dois pontos */
  vara(a, b, r, e, sombra = false) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map(v => v / l), h = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = [w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]]; const lu = Math.hypot(...u); u = u.map(v => v / lu);
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], i0 = this.n;
    for (let i = 0; i <= 3; i++) { const t = i / 3 * TAU, c = Math.cos(t), s = Math.sin(t), n = [0, 1, 2].map(k => u[k] * c + v[k] * s); for (const q of [a, b]) this.ponto(q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r, ...n, 0, 0, e, e.ao); }
    for (let i = 0; i < 3; i++) { const q = i0 + i * 2; this.tri(q, q + 2, q + 3, sombra); this.tri(q, q + 3, q + 1, sombra); }
  }
  fecha() {
    const m = this.m, g = m.geometry, n = this.n, idx = this.sombra.concat(this.liso), so = this.sombra.length;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(this.cor.slice(0, n * 4), 4, true));
    g.setAttribute('aPele', new THREE.BufferAttribute(this.pele.slice(0, n * 4), 4));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(Uint32Array.from(idx), 1) : new THREE.BufferAttribute(Uint16Array.from(idx), 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    // só o começo do índice faz sombra: chão, janela e letreiro não
    if (m.castShadow) { m.onBeforeShadow = () => g.setDrawRange(0, so); m.onAfterShadow = () => g.setDrawRange(0, Infinity); }
    this.pos = this.nor = this.cor = this.pele = this.uv = this.sombra = this.liso = this.pedacos = null;       // o rascunho sobra até a partida acabar: são 6 MB
  }
}

