//# allFunctionsCalledOnLoad
/* ================================================================
   A ESTRADA — circuito fechado em volta do mapa, com dois ramais que entram
   na cidade. Dado PURO (sem three, sem DOM, sem Math.random): cliente,
   servidor e bots chegam à MESMA pista a partir da mesma semente.

   COMO ELA CHEGA A TODOS. Quem cria a pista é o createTerrain, porque ela
   MOLDA o relevo: a grade canônica já nasce com o corte e o aterro, e tudo o
   que lê a grade (malha, roda do carro, pé, bala, bot, servidor) pisa na mesma
   pista sem regra especial. A pista viaja pendurada na própria função de
   altura (`pistaDoRelevo(heightAt)`): mesmo relevo, mesma pista, e nenhum dos
   chamadores de construirMundoSolido/construirObstaculos muda de assinatura.

   A SEMENTE sai da permutação do simplex (que já é função da semente do
   mundo): nada aqui consome o Math.random semeado.

   DE ONDE SAEM OS NÚMEROS
     - Raio: R = V²/127(e + f), a fórmula que a CET-SP aplica na NT 177 e a do
       AASHTO/Iowa DOT (V²/15(e + f) em mph). Com e = 6 % e f de 0,17 (60 km/h,
       quadro do DNIT 2005 citado pelo DER-PR: R mínimo 113 m a 8 %) a 0,23
       (40 km/h): 40 km/h pede ~43 m, 50 ~79 m, 60 ~123 m. A serra usa 46–60 m
       e o plano 70–110 m: é estrada de serra e estrada vicinal, não autoestrada.
     - Superelevação: a FHWA registra emax de 4 % a 10 % conforme o caso; aqui
       6 %, porque em 10 m de pavimento já são 60 cm de um lado ao outro.
     - Rampa: alvo de 9 %, decisão desta base por medida: o buggy para em rampa
       de 12–14° (21–25 %). Em 120 sementes o pior trecho do mundo típico fica em
       8–9 % e o pior de todos em 12 % (6,8°): dá para arrancar parado em qualquer
       ponto.
     - Largura: duas faixas de 3,6 m e acostamento de 1,4 m: 10 m, a largura da
       transversal da cidade em que o ramal desemboca. Jogador de corrida
       reclama da pista larga demais (fórum do Forza, "Narrower roads"), e o
       carro mais largo do jogo tem 2,1 m.
   ================================================================ */

const TAU = Math.PI * 2;
export const PISTA = Object.freeze({
  FAIXA: 3.6, ACOSTAMENTO: 1.4, MEIA: 5.0,   // meia-largura do pavimento
  PLATO: 12.5,                               // meia-largura plana: pavimento + uma célula e meia da grade de 5 m
  PASSO: 3,                                  // m entre pontos do eixo
  RAMPA_MAX: 0.09, SUPER_MAX: 0.06,
  TALUDE: 3.2, TALUDE_MIN: 9, TALUDE_MAX: 46, // corrida do talude por metro de corte ou aterro
  ACIMA_DA_AGUA: 2.2,
  ALCANCE: 62,                               // além disso a pista não mexe no relevo
});

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const suave = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------------- o traçado: vértices com o raio de cada curva ----------------
   Tangente–arco–tangente, como se projeta estrada: a reta é reta de verdade e
   cada curva tem o raio escrito ao lado. `v` é quanto o vértice passeia com a
   semente (m); os que seguram ponte, ramal e parada não passeiam.
   x cresce para leste, z para o sul; o sentido da lista é o anti-horário no
   mapa (desce pelo oeste, corre o sul para leste, sobe a serra). */
export const CIRCUITO = Object.freeze([
  { x: -484, z: 452, r: 92 },                    // fim da reta da cidade, curva para o sul
  { x: -312, z: 452, r: 80 },
  { x: -222, z: 384, r: 70, v: 10 },             // o S do sudoeste
  { x: -112, z: 480, r: 86 },                    // começo da reta do sul
  { x: 484, z: 480, r: 74 },                     // canto sudeste, pé da serra
  { x: 478, z: 322, r: 60, v: 6 },
  { x: 424, z: 236, r: 54, v: 6 },
  { x: 484, z: 128, r: 50, v: 5 },
  { x: 430, z: 26, r: 46, v: 5 },
  { x: 486, z: -84, r: 54, v: 5 },
  { x: 424, z: -206, r: 80, v: 5 },
  { x: 312, z: -258, r: 96 },                    // contorna o pé do vulcão
  { x: 252, z: -372, r: 100 },
  { x: 236, z: -490, r: 66 },
  { x: -376, z: -490, r: 88 },                   // reta do norte, com a ponte
  { x: -488, z: -396, r: 72, v: 5 },
  { x: -430, z: -262, r: 78, v: 8 },
  { x: -484, z: -128, r: 110 },                  // volta à reta da cidade
]);
/* os ramais: da ponta da transversal da cidade (x local +26, z −34 e +52) ao eixo */
export const RAMAIS = Object.freeze([
  Object.freeze([{ x: -314, z: 182 }, { x: -314, z: 292, r: 60 }, { x: -376, z: 372, r: 56 }, { x: -376, z: 452 }]),
  Object.freeze([{ x: -314, z: 96 }, { x: -314, z: -14, r: 58 }, { x: -484, z: -14 }]),
]);
/* a ponte sobre o braço do lago, na reta do norte: vão em x, tabuleiro alinhado
   aos eixos (é caixa de parede: carro, pé, bala, bot e servidor já a entendem) */
export const PONTE = Object.freeze({ x0: -112, x1: -24, z: -490, MEIA: 5.6, ESPESSURA: 0.7 });
/* relevo que a estrada ganha de presente, em toda semente */
const LAGO = Object.freeze([
  Object.freeze({ x: -68, z: -486, rx: 66, rz: 44, y: -9.5 }),
  Object.freeze({ x: -160, z: -440, rx: 100, rz: 33, y: -8.5 }),
]);
const SERRA = Object.freeze({ x: 592, z: 66, sx: 142, sz: 205, h: 62 });

/* ---------------- as paradas ----------------
   `x, z` é o centro do terreno plano, `hx, hz` a meia-largura dele, `ry` para
   onde a frente olha (0 = +z, em quartos de volta: as paredes são caixas
   alinhadas aos eixos). A altura é a da pista naquele ponto, que fica em nível
   ao longo da parada. */
export const PARADAS = Object.freeze([
  { tipo: 'posto', x: 150, z: 458, hx: 27, hz: 17, frente: 'S' },
  { tipo: 'casas', x: -20, z: 460, hx: 30, hz: 15, frente: 'S' },
  { tipo: 'celeiro', x: 330, z: 458, hx: 20, hz: 17, frente: 'S' },
  { tipo: 'oficina', x: -462, z: 250, hx: 17, hz: 22, frente: 'O' },
  { tipo: 'lanchonete', x: 80, z: -468, hx: 20, hz: 17, frente: 'N' },
  { tipo: 'casas', x: -240, z: -468, hx: 30, hz: 15, frente: 'N' },
  // o mirante fica por dentro da curva do alto da serra: o x sai da pista
  { tipo: 'mirante', x: null, z: 128, hx: 13, hz: 15, frente: 'L' },
].map(Object.freeze));
/* coisa pequena na beira, fora de terreno plano: três pontos de ônibus fixos e
   os carros largados, cinco destes lugares conforme a semente */
const PONTOS_DE_ONIBUS = [{ x: -476.2, z: 60, frente: 'O' }, { x: -76, z: 472.2, frente: 'S' }, { x: 170, z: -482.2, frente: 'N' }];
const LARGADOS = [{ x: 58, z: 486.8, frente: 'S' }, { x: 246, z: 473.2, frente: 'S' }, { x: 396, z: 486.8, frente: 'S' }, { x: 20, z: -496.8, frente: 'S' }, { x: 126, z: -496.8, frente: 'S' },
  { x: -160, z: -483.2, frente: 'S' }, { x: -300, z: -496.8, frente: 'S' }, { x: -490.8, z: 150, frente: 'L' }, { x: -490.8, z: 330, frente: 'L' }, { x: -477.2, z: 200, frente: 'L' }];
const LATARIA = [0x6b3a2a, 0x4e6470, 0x7d7a6c, 0x5b6b45, 0x8a6a3a, 0x3f4a58];

/* ---------------- semente ---------------- */
function mulberry32(a) {
  a >>>= 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function sementeDoRuido(simplex) {
  let h = 0xE57ADA;
  for (let i = 0; i < 256; i++) h = Math.imul(h ^ simplex.perm[i], 0x01000193) >>> 0;
  return h;
}

/* ---------------- eixo: polígono → tangente, arco, tangente → pontos ---------------- */
function eixo(vertices, fechado) {
  const n = vertices.length, partes = [];
  let ini = null, primeiro = null;
  const reta = (a, b) => { const L = Math.hypot(b.x - a.x, b.z - a.z); if (L > 1e-6) partes.push({ L, em: t => ({ x: a.x + (b.x - a.x) * t / L, z: a.z + (b.z - a.z) * t / L }) }); };
  for (let i = 0; i < n; i++) {
    const V = vertices[i];
    if (!fechado && (i === 0 || i === n - 1)) { if (ini) reta(ini, V); ini = V; continue; }
    const A = vertices[(i + n - 1) % n], B = vertices[(i + 1) % n];
    const ux = V.x - A.x, uz = V.z - A.z, lu = Math.hypot(ux, uz), wx = B.x - V.x, wz = B.z - V.z, lw = Math.hypot(wx, wz);
    const ax = ux / lu, az = uz / lu, bx = wx / lw, bz = wz / lw;
    const cruz = ax * bz - az * bx, giro = Math.atan2(cruz, ax * bx + az * bz);
    const T = V.r * Math.tan(Math.abs(giro) / 2), sinal = Math.sign(giro) || 1;
    const p0 = { x: V.x - ax * T, z: V.z - az * T }, p1 = { x: V.x + bx * T, z: V.z + bz * T };
    if (ini) reta(ini, p0); else primeiro = p0;
    const cx = p0.x - az * V.r * sinal, cz = p0.z + ax * V.r * sinal, a0 = Math.atan2(p0.z - cz, p0.x - cx);
    partes.push({ L: V.r * Math.abs(giro), em: t => ({ x: cx + Math.cos(a0 + sinal * t / V.r) * V.r, z: cz + Math.sin(a0 + sinal * t / V.r) * V.r }) });
    ini = p1;
  }
  if (fechado) reta(ini, primeiro);
  const total = partes.reduce((s, p) => s + p.L, 0);
  const m = Math.round(total / PISTA.PASSO), passo = total / m, pts = [];
  let k = 0, base = 0;
  for (let i = 0; i < (fechado ? m : m + 1); i++) {
    const s = Math.min(i * passo, total - 1e-9);
    while (k < partes.length - 1 && s > base + partes[k].L) { base += partes[k].L; k++; }
    pts.push(partes[k].em(s - base));
  }
  return pts;
}
/* média gaussiana ao longo do eixo (`sigma` em pontos); aberto, prende as pontas */
function alisar(v, sigma, fechado) {
  const r = Math.ceil(sigma * 3), g = [];
  let soma = 0;
  for (let i = -r; i <= r; i++) { const w = Math.exp(-i * i / (2 * sigma * sigma)); g.push(w); soma += w; }
  const n = v.length;
  return v.map((_, i) => {
    let s = 0;
    for (let j = -r; j <= r; j++) {
      const k = i + j;
      // aberto: reflexão ímpar em torno da ponta, que fica onde está
      const x = fechado ? v[(k + n * 8) % n] : k < 0 ? 2 * v[0] - v[Math.min(n - 1, -k)] : k >= n ? 2 * v[n - 1] - v[Math.max(0, 2 * n - 2 - k)] : v[k];
      s += x * g[j + r];
    }
    return s / soma;
  });
}
/* a curva de rampa ≤ g mais próxima do terreno: a média entre a que só corta e
   a que só aterra, cada uma varrida nos dois sentidos */
function limitarRampa(v, dy, fechado) {
  const n = v.length, corta = v.slice(), aterra = v.slice(), voltas = fechado ? 2 : 1;
  for (let i = 1; i < n * voltas; i++) {
    const a = i % n, b = (i - 1) % n;
    corta[a] = Math.min(corta[a], corta[b] + dy); aterra[a] = Math.max(aterra[a], aterra[b] - dy);
  }
  for (let i = n * voltas - 2; i >= 0; i--) {
    const a = i % n, b = (i + 1) % n;
    if (!fechado && a === n - 1) continue;
    corta[a] = Math.min(corta[a], corta[b] + dy); aterra[a] = Math.max(aterra[a], aterra[b] - dy);
  }
  return corta.map((c, i) => (c + aterra[i]) / 2);
}

/* argmin Σ peso·(h − alvo)² + λ·Σ(h'')²: sistema de cinco diagonais. O circuito
   fechado é resolvido em duas voltas abertas, e vale a do meio. */
function curvaLisa(alvo, peso, lambda, fechado) {
  const n = alvo.length, N = fechado ? 2 * n : n, desvio = fechado ? n >> 1 : 0;
  const d = new Float64Array(N), e = new Float64Array(N), f = new Float64Array(N), b = new Float64Array(N);
  for (let i = 0; i < N; i++) { const k = (i + desvio) % n; d[i] = peso[k]; b[i] = peso[k] * alvo[k]; }
  for (let i = 1; i < N - 1; i++) {      // (h[i−1] − 2h[i] + h[i+1])²
    d[i - 1] += lambda; d[i] += 4 * lambda; d[i + 1] += lambda;
    e[i - 1] -= 2 * lambda; e[i] -= 2 * lambda; f[i - 1] += lambda;
  }
  // LDLᵀ em banda: e, f guardam os multiplicadores das duas subdiagonais
  for (let i = 0; i < N; i++) {
    const l1 = e[i] / d[i], l2 = f[i] / d[i];
    if (i + 1 < N) { d[i + 1] -= l1 * e[i]; e[i + 1] -= l1 * f[i]; b[i + 1] -= l1 * b[i]; }
    if (i + 2 < N) { d[i + 2] -= l2 * f[i]; b[i + 2] -= l2 * b[i]; }
    e[i] = l1; f[i] = l2;
  }
  for (let i = N - 1; i >= 0; i--) b[i] = b[i] / d[i] - (i + 1 < N ? e[i] * b[i + 1] : 0) - (i + 2 < N ? f[i] * b[i + 2] : 0);
  const out = new Array(n), ini = fechado ? n >> 1 : 0;
  for (let i = 0; i < n; i++) out[(ini + i + desvio) % n] = b[ini + i];
  return out;
}

/* ================================================================
   `natural(x, z)`: o relevo SEM a pista. Devolve a pista e `altura(x, z)`, o
   relevo COM ela.
   ================================================================ */
export function criarEstrada({ natural: cru, semente, WATER_LEVEL, CITY }) {
  const sorte = mulberry32(semente);
  /* quanto a serra levanta o chão ali: rocha e neve contam a altura SEM ela
     (a serra é morro verde, não pico) */
  const serra = (x, z) => { const ex = (x - SERRA.x) / SERRA.sx, ez = (z - SERRA.z) / SERRA.sz; return SERRA.h * Math.exp(-ex * ex - ez * ez); };
  const natural = (x, z) => {
    let h = cru(x, z);
    h += serra(x, z);
    for (const l of LAGO) {
      const q = Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz);
      if (q < 1) h += (l.y - h) * (1 - suave(q, 0.5, 1));
    }
    return h;
  };
  const vertices = CIRCUITO.map(p => {
    const a = sorte() * TAU, r = (p.v || 0) * Math.sqrt(sorte());
    return { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, r: p.r };
  });

  function montar(verts, fechado, id) {
    let P = eixo(verts, fechado);
    const xs = alisar(P.map(p => p.x), 3, fechado), zs = alisar(P.map(p => p.z), 3, fechado);   // σ 9 m: a transição da reta para o arco
    P = xs.map((x, i) => ({ x, z: zs[i], s: 0, tx: 0, tz: 0, k: 0, y: 0, e: 0, vao: false, via: id }));
    const n = P.length, viz = (i, d) => P[fechado ? (i + d + n) % n : clamp(i + d, 0, n - 1)];
    for (let i = 1; i < n; i++) P[i].s = P[i - 1].s + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z);
    const comprimento = P[n - 1].s + (fechado ? Math.hypot(P[0].x - P[n - 1].x, P[0].z - P[n - 1].z) : 0);
    P.forEach((p, i) => {
      const a = viz(i, -1), b = viz(i, 1), L = Math.hypot(b.x - a.x, b.z - a.z);
      p.tx = (b.x - a.x) / L; p.tz = (b.z - a.z) / L;
    });
    P.forEach((p, i) => {
      const a = viz(i, -1), b = viz(i, 1), L = Math.hypot(b.x - a.x, b.z - a.z);
      p.k = Math.asin(clamp(a.tx * b.tz - a.tz * b.tx, -1, 1)) / L;      // > 0: vira para a direita (+n)
    });
    return { id, fechado, pontos: P, comprimento, passo: comprimento / (fechado ? n : n - 1) };
  }
  const circuito = montar(vertices, true, 0);
  const ramais = RAMAIS.map((r, i) => montar(r, false, i + 1));
  const vias = [circuito, ...ramais];

  /* PERFIL: a curva mais lisa perto do terreno (mínimos quadrados com a
     curvatura penalizada), com a rampa no teto e em nível nas paradas e na
     ponte. É a "curva vertical" do projeto de estrada: sem quina, a roda não
     perde o chão na crista. */
  function perfil(via, presos) {
    const P = via.pontos, F = via.fechado, piso = WATER_LEVEL + PISTA.ACIMA_DA_AGUA;
    let h = P.map(p => {
      let s = 0;
      for (const l of [-9, 0, 9]) s += Math.max(piso, natural(p.x - p.tz * l, p.z + p.tx * l));
      return s / 3;
    });
    h = limitarRampa(alisar(h, 12, F), PISTA.RAMPA_MAX * 0.64 * via.passo, F);
    const peso = P.map(() => 1);
    for (const q of presos) if (q.y === undefined) {
      let s = 0, c = 0;
      P.forEach((p, i) => { if (dist(via, p.s, q.s) <= q.meia) { s += h[i]; c++; } });
      q.y = Math.max(s / c, q.min ?? piso);
    } else q.fixo = true;
    // dois patamares vizinhos não podem pedir mais rampa do que cabe entre eles
    for (let v = 0; v < 40; v++) for (const a of presos) for (const b of presos) {
      const vao = dist(via, a.s, b.s) - a.meia - b.meia, sobra = a.y - b.y - 0.045 * Math.max(0, vao);
      if (a === b || vao > 400 || sobra <= 0) continue;
      const min = b.min !== undefined || b.fixo ? 1 : a.fixo ? 0 : 0.5;   // a ponte sobe, não desce
      if (!a.fixo) a.y = Math.max(a.y - sobra * min, a.min ?? piso);
      if (!b.fixo) b.y += sobra * (1 - min);
    }
    for (const q of presos) {
      const y = q.y;
      P.forEach((p, i) => {
        const d = dist(via, p.s, q.s);
        if (d <= q.meia) { h[i] = y; peso[i] = 1e6; } else if (d < q.meia + q.volta) peso[i] = Math.min(peso[i], 0.05);
      });
    }
    h = curvaLisa(h, peso, 3e4, F);
    const e = alisar(P.map(p => clamp(p.k * 5.2, -PISTA.SUPER_MAX, PISTA.SUPER_MAX)), 5, F);
    P.forEach((p, i) => { p.y = Math.max(piso, h[i]); p.e = e[i]; });
  }
  function dist(via, a, b) { const d = Math.abs(a - b); return via.fechado ? Math.min(d, via.comprimento - d) : d; }
  const maisPerto = (via, x, z) => via.pontos.reduce((m, p) => { const d = Math.hypot(p.x - x, p.z - z); return d < m.d ? { d, p } : m; }, { d: Infinity, p: null }).p;

  const paradas = PARADAS.map(p => {
    if (p.x !== null) return p;
    const borda = Math.min(...circuito.pontos.filter(c => c.x > 400 && Math.abs(c.z - p.z) < p.hz + 4).map(c => c.x));
    return { ...p, x: borda - PISTA.MEIA - p.hx - 3.4 };
  }).map(p => ({ ...p, y: 0, s: maisPerto(circuito, p.x, p.z).s }));
  const meioDaPonte = maisPerto(circuito, (PONTE.x0 + PONTE.x1) / 2, PONTE.z);
  const presos = paradas.map(p => ({ s: p.s, meia: (p.frente === 'S' || p.frente === 'N' ? p.hx : p.hz) + 14, volta: 70, parada: p }));
  presos.push({ s: meioDaPonte.s, meia: (PONTE.x1 - PONTE.x0) / 2 + 12, volta: 80, min: WATER_LEVEL + 3.6 });
  perfil(circuito, presos);
  for (const q of presos) if (q.parada) q.parada.y = q.y;
  const ponte = { ...PONTE, y: presos[presos.length - 1].y };
  for (const p of circuito.pontos) p.vao = p.x > PONTE.x0 && p.x < PONTE.x1 && Math.abs(p.z - PONTE.z) < 1;
  // o ramal chega na altura da pista e sai na da rua: 9 cm acima do chão da
  // cidade, e o asfalto dela (topo a 14 cm) recebe o pneu sem degrau
  const rua = natural(CITY.x, CITY.z) + 0.09;
  for (const r of ramais) {
    const fim = r.pontos[r.pontos.length - 1];
    perfil(r, [{ s: 0, meia: 6, volta: 45, y: rua }, { s: r.comprimento, meia: 14, volta: 70, y: maisPerto(circuito, fim.x, fim.z).y }]);
  }

  /* ---------------- consulta por célula ---------------- */
  const CEL = 20, mapa = new Map(), chave = (i, j) => i * 4096 + j;
  for (const via of vias) via.pontos.forEach((p, i) => {
    p.i = i;
    const R = Math.ceil((PISTA.ALCANCE + CEL) / CEL), ci = Math.floor(p.x / CEL), cj = Math.floor(p.z / CEL);
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) {
      // distância do ponto à célula: só entra na lista de quem ele alcança
      const dx = Math.max((ci + a) * CEL - p.x, 0, p.x - (ci + a + 1) * CEL), dz = Math.max((cj + b) * CEL - p.z, 0, p.z - (cj + b + 1) * CEL);
      if (dx * dx + dz * dz > PISTA.ALCANCE * PISTA.ALCANCE) continue;
      const c = chave(ci + a + 2048, cj + b + 2048);
      const l = mapa.get(c); if (l) l.push(p); else mapa.set(c, [p]);
    }
  });
  const perto = (x, z) => mapa.get(chave(Math.floor(x / CEL) + 2048, Math.floor(z / CEL) + 2048));

  /* a pista em (x, z): null a mais de ALCANCE do eixo. `d` é a distância ao
     eixo, `lado` a mesma com sinal (> 0 à direita de quem anda no sentido de
     `s`), `y` a altura do pavimento ali. */
  function em(x, z, lista = perto(x, z)) {
    if (!lista) return null;
    let m = null, md = Infinity;
    for (const p of lista) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < md) { md = d; m = p; } }
    const via = vias[m.via], P = via.pontos, n = P.length;
    let r = null;
    for (const d of [-1, 0]) {
      const i = m.i + d;
      if (!via.fechado && (i < 0 || i >= n - 1)) continue;
      const a = P[(i + n) % n], b = P[(i + 1 + n) % n], vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz;
      const t = clamp(((x - a.x) * vx + (z - a.z) * vz) / L2, 0, 1), px = a.x + vx * t, pz = a.z + vz * t, dd = Math.hypot(x - px, z - pz);
      if (r && dd >= r.d) continue;
      const L = Math.sqrt(L2), lado = (-(x - px) * vz + (z - pz) * vx) / L, e = a.e + (b.e - a.e) * t;
      r = { via: m.via, d: dd, lado, s: a.s + L * t, tx: vx / L, tz: vz / L, curva: a.k + (b.k - a.k) * t, e,
        y: a.y + (b.y - a.y) * t - e * clamp(lado, -PISTA.PLATO, PISTA.PLATO), vao: a.vao && b.vao };
    }
    return r;
  }
  /* onde não nasce mato: o terreno das paradas, a vista do mirante (12 m para
     fora da mureta) e debaixo do que fica solto na beira. Retângulos prontos. */
  const pelados = [];
  const nu = (x0, x1, z0, z1) => pelados.push({ x0, x1, z0, z1 });
  const dentroDe = (r, x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
  const semMato = (x, z) => pelados.some(r => dentroDe(r, x, z));
  /* A grama pergunta POR LÂMINA (mil por pedaço, 169 pedaços num salto): o que
     alcança o pedaço sai UMA vez, e quem está longe da pista não pergunta nada.
     null = nem pista a menos de `alcance` m do eixo nem chão pelado ali.
     `d(x, z)` é o mesmo `em(x, z).d` até `alcance`; além dele, só "mais longe". */
  function pedaco(cx, cz, meia, alcance) {
    const R = alcance + 2 * Math.max(...vias.map(v => v.passo)), pontos = [];
    for (const v of vias) for (const p of v.pontos) if (Math.abs(p.x - cx) < meia + R && Math.abs(p.z - cz) < meia + R) pontos.push(p);
    const nus = pelados.filter(r => r.x1 > cx - meia && r.x0 < cx + meia && r.z1 > cz - meia && r.z0 < cz + meia);
    if (!pontos.length && !nus.length) return null;
    return { d: (x, z) => (pontos.length ? em(x, z, pontos).d : Infinity), semMato: (x, z) => nus.some(r => dentroDe(r, x, z)) };
  }
  const naParada = (x, z, folga = 0) => {
    for (const p of paradas) if (Math.abs(x - p.x) < p.hx + folga && Math.abs(z - p.z) < p.hz + folga) return p;
    return null;
  };
  /* dentro da pista ou de uma parada, com `folga` metros além da borda */
  function dentro(x, z, folga = 0) {
    const q = em(x, z);
    return !!(q && q.d < PISTA.MEIA + folga) || !!naParada(x, z, folga);
  }

  /* o relevo COM a pista. A altura é a média dos pontos do eixo com peso que
     cai com a quarta potência da distância: na pista manda o trecho de baixo do
     pneu; no meio de uma curva fechada, onde todos ficam à mesma distância, a
     média é contínua (o "ponto mais perto" saltaria ali). */
  function altura(x, z) {
    const h = natural(x, z), lista = perto(x, z);
    let som = 0, pes = 0, md = Infinity, longe = 1;
    if (lista) for (const p of lista) {
      if (p.vao) continue;
      const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz;
      if (d2 < md) md = d2;
      const u = 1 / (d2 + 1), w = u * u * u * u;
      som += w * (p.y - p.e * clamp(dz * p.tx - dx * p.tz, -PISTA.PLATO, PISTA.PLATO)); pes += w;
    }
    let peso = 0, alvo = 0, forca = 0;
    const talude = (y, d) => {
      const L = clamp(Math.abs(y - h) * PISTA.TALUDE, PISTA.TALUDE_MIN, PISTA.TALUDE_MAX);
      return 1 - suave(d, 0, L);
    };
    if (pes > 0) {
      const y = som / pes, d = Math.sqrt(md); longe = suave(d, 8, 14);
      let w = talude(y, Math.max(0, d - PISTA.PLATO));
      // debaixo da ponte a cabeceira acaba em 18 m: o aterro comum taparia o vão
      if (Math.abs(z - ponte.z) < PISTA.ALCANCE) w = Math.min(w, 1 - suave(Math.min(x - ponte.x0, ponte.x1 - x), 4, 18));
      const f = w / (1 + d * d / 60) ** 2 + 1e-9 * w;
      peso = w; alvo += y * f; forca += f;
    }
    for (const p of paradas) {
      const d = Math.hypot(Math.max(0, Math.abs(x - p.x) - p.hx - 3), Math.max(0, Math.abs(z - p.z) - p.hz - 3));
      if (d > PISTA.TALUDE_MAX) continue;
      const w = talude(p.y, d), f = longe * w / (1 + d * d / 9) ** 2 + 1e-9 * w;
      peso = Math.max(peso, w); alvo += p.y * f; forca += f;
    }
    return forca > 0 ? h + (alvo / forca - h) * peso : h;
  }

  /* círculos que cobrem a pista e as paradas, no formato de sítio: para quem
     escolhe lugar fugindo de `sites` (atrações, refúgio) */
  const sitios = [];
  for (const via of vias) for (let i = 0; i < via.pontos.length; i += 4) sitios.push({ x: via.pontos[i].x, z: via.pontos[i].z, r: 8, type: 'pista' });
  for (const p of paradas) sitios.push({ x: p.x, z: p.z, r: Math.hypot(p.hx, p.hz), type: 'parada' });

  /* ponto do circuito a `s` metros do começo (dá a volta) */
  function pontoEm(s, via = circuito) {
    const P = via.pontos, n = P.length, u = (((s % via.comprimento) + via.comprimento) % via.comprimento) / via.passo;
    const i = Math.min(Math.floor(u), n - 1), t = u - i, a = P[i], b = P[(i + 1) % n];
    const m = q => a[q] + (b[q] - a[q]) * t, tx = m('tx'), tz = m('tz'), L = Math.hypot(tx, tz);
    // a direção também é interpolada: com a do ponto de trás, `s` bem em cima de um
    // ponto caía num ou noutro conforme o último dígito, e a placa a 6,8 m do eixo
    // nascia 27 cm mais adiante no navegador do que no servidor
    return { x: m('x'), z: m('z'), y: m('y'), tx: tx / L, tz: tz / L, curva: m('k'), e: m('e') };
  }

  const livres = LARGADOS.map(p => ({ p, k: sorte() })).sort((a, b) => a.k - b.k).slice(0, 5);
  const avulsos = [...PONTOS_DE_ONIBUS.map(p => ({ tipo: 'onibus', ...p })),
    ...livres.map(({ p }) => ({ tipo: 'sucata', ...p, cor: LATARIA[Math.floor(sorte() * LATARIA.length)], capo: sorte() < 0.5 ? 1 : -1 }))];
  for (const p of paradas) {
    nu(p.x - p.hx, p.x + p.hx, p.z - p.hz, p.z + p.hz);
    if (p.tipo === 'mirante') nu(p.x - p.hx - 12, p.x, p.z - p.hz, p.z + p.hz);
  }
  for (const p of avulsos) {
    const n = p.frente === 'N' || p.frente === 'S', a = p.tipo === 'onibus' ? 3 : 2.3, hx = n ? a : 1.6, hz = n ? 1.6 : a;
    nu(p.x - hx, p.x + hx, p.z - hz, p.z + hz);
  }

  return { avulsos, serra, PISTA, circuito, ramais, vias, comprimento: circuito.comprimento, paradas, ponte, em, dentro, naParada, semMato, nu, pedaco, altura, natural, sitios, pontoEm, semente };
}

/* A MALHA DO PAVIMENTO, em números: sete colunas (saia, borda, meio, eixo,
   meio, borda, saia) por ponto do eixo, assentadas no relevo que a roda pisa. `alto` é
   quanto o asfalto fica acima dele: o bastante para nenhum triângulo do chão
   furar o pavimento (test/estrada.test.js mede a folga), pouco para a roda não
   parecer enterrada.
   Devolve { pos, pista: [lado, s], marca: [linha esq., linha dir., contínua], idx }. */
export const COLUNAS = Object.freeze([-5.7, -5, -2.5, 0, 2.5, 5, 5.7]);
export function malhaDaPista(E, heightAt, alto = 0.055) {
  const pos = [], uv = [], marca = [], idx = [], C = COLUNAS.length, deck = E.ponte.y + 0.02;
  const chao = (x, z) => { const h = heightAt(x, z), P = E.ponte; return x >= P.x0 && x <= P.x1 && Math.abs(z - P.z) <= P.MEIA + 0.2 ? Math.max(h, deck) : h; };
  for (const via of E.vias) {
    const P = via.pontos, n = P.length;
    let fileira = 0;
    for (let i = 0; i < (via.fechado ? n + 1 : n); i++) {
      const p = P[i % n], s = i === n ? via.comprimento : p.s;
      // o ramal termina na borda da pista, não no eixo dela
      if (!via.fechado) { const q = perto(E, p.x, p.z); if (q < E.PISTA.MEIA + 0.4) { fileira = 0; continue; } }
      // contínua no centro onde não se ultrapassa: curva de menos de 120 m
      const fechada = Math.abs(p.k) > 1 / 120 ? 1 : 0;
      // na boca do ramal a linha de borda se abre e o asfalto passa reto
      const aberta = lado => via.fechado && E.ramais.some(r => {
        const n2 = r.pontos.length, f = r.pontos[n2 - 1], g = r.pontos[n2 - 5];
        return Math.hypot(p.x - f.x, p.z - f.z) < 8 && ((g.z - p.z) * p.tx - (g.x - p.x) * p.tz) * lado > 0;
      });
      const esq = aberta(-1), dir = aberta(1);
      for (const c of COLUNAS) {
        const saia = Math.abs(c) > E.PISTA.MEIA, abre = saia && (c < 0 ? esq : dir), l = abre ? c * 1.1 : c;
        const x = p.x - p.tz * l, z = p.z + p.tx * l;
        pos.push(x, chao(x, z) + (abre ? alto - 0.005 : saia ? (p.vao ? 0.01 : -0.12) : alto), z);
        uv.push(l, s);
        marca.push(esq ? 0 : 1, dir ? 0 : 1, fechada);
      }
      if (fileira++) { const b = pos.length / 3 - C, a = b - C; for (let c = 0; c < C - 1; c++) idx.push(a + c, a + c + 1, b + c, a + c + 1, b + c + 1, b + c); }
    }
  }
  /* onde o vinco da grade de 5 m cai no meio de um triângulo do asfalto o chão
     chegava a 4 mm dele, e de longe os dois brigam: os três cantos sobem o que falta */
  const FOLGA = 0.02, SAIA = COLUNAS[COLUNAS.length - 1];
  for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], q = (w, k) => pos[v[0] + k] * w[0] + pos[v[1] + k] * w[1] + pos[v[2] + k] * w[2];
    if (v.some(a => Math.abs(uv[a / 3 * 2]) === SAIA)) continue;   // entra no chão de propósito (a da boca do ramal, aberta, não)
    let falta = 0;
    for (const w of PONTOS_DO_TRIANGULO) falta = Math.max(falta, FOLGA - (q(w, 1) - heightAt(q(w, 0), q(w, 2))));
    if (falta > 0) for (const a of v) pos[a + 1] += falta;
  }
  return { pos, uv, marca, idx };
}
const PONTOS_DO_TRIANGULO = [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]];
function perto(E, x, z) { let m = Infinity; for (const p of E.circuito.pontos) m = Math.min(m, Math.hypot(p.x - x, p.z - z)); return m; }

/* a pista de um relevo: `heightAt` do createTerrain a carrega */
/* o eixo de cada via para o mapa: [x, z, x, z...] a cada `n` pontos */
export const eixosParaMapa = (E, n = 4) => (E ? E.vias.map(v => {
  const p = v.pontos.filter((_, i) => i % n === 0 || i === v.pontos.length - 1);
  if (v.fechado) p.push(v.pontos[0]);
  return p.flatMap(q => [q.x, q.z]);
}) : []);
export const pistaDoRelevo = heightAt => (heightAt && heightAt.pista) || null;
