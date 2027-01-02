//# allFunctionsCalledOnLoad
/* ================================================================
   OS QUATRO TÉRREOS DA CIDADE COM CARA E NOME — dado PURO (sem three).

   Os térreos ocos (js/cityinterior.js, lotes 1, 3, 5 e 9) eram quatro salas
   iguais: um bloco azul, dois caixotes rosados, a pele de pedra da rua por
   dentro e o chão de terra (laudo de lugares, T4: nota 2,5). Agora cada um é
   uma loja que se lê da rua, de dia e de noite: BAR (lote 1), MERCADINHO (3),
   BARBEARIA (5) e FARMÁCIA (9). As três coberturas de cada sala ficam onde
   estavam (o balcão central e os dois volumes junto das portas): só mudam de
   aparência — viram balcão, engradados, freezer, caixas.

   Saem daqui, no MESMO dialeto de js/paradas.js (caixas alinhadas em
   coordenadas locais, frente para +z, giradas em quarto de volta):
     • `casca`: piso, revestimento, forro claro, molduras, toldo e degrau da
       porta — vai para o cityTrimMesh (sempre desenhado);
     • `recheio`: os móveis — uma malha por loja, só de perto (js/structures.js);
     • `letreiros`: o nome da loja, no atlas das placas da Torre;
     • `solidos` e `plataformas`: o que segura bala e corpo e o que se pisa,
       para js/paredes.js (cliente, servidor e bots) e o groundAt do cliente.
   Sem sorteio nenhum: as receitas são fixas (t8-receitas da auditoria).
   ================================================================ */
import * as CityInterior from './cityinterior.js';
import * as CityLayout from './citylayout.js';

/* qual loja em qual lote, e a pintura da casca. Piso até 0xAD: a pele urbana
   trata tom mais claro perto do chão como tinta gasta e o salpica de asfalto */
export const LOJAS = Object.freeze({
  1: { nome: 'bar', barrado: 0x4a2f22, parede: 0xc9a878, piso: 0x6e5140 },
  3: { nome: 'mercadinho', barrado: 0x8fa89a, parede: 0xe2ddcf, piso: 0x9a958a, xadrez: 0x7d796f },
  5: { nome: 'barbearia', barrado: 0x2f5a73, parede: 0xdcd6c6, piso: 0x9c978b, xadrez: 0x2b2f33 },
  9: { nome: 'farmacia', barrado: 0x6fb096, parede: 0xeef1ea, piso: 0x9aa09b, xadrez: 0x7f8d86 },
});

/* ---------- o kit: caixa/laje em coordenadas locais, girado em quarto de volta ---------- */
const GIRO = { S: [1, 0], L: [0, 1], N: [-1, 0], O: [0, -1] };
function kitDe(mapa, emPe, py, out) {
  const caixa = (x0, x1, y0, y1, z0, z1, cor, solida = true) => {
    const m = mapa((x0 + x1) / 2, (z0 + z1) / 2), a = Math.abs(x1 - x0), b = Math.abs(z1 - z0);
    const q = { w: emPe ? a : b, h: y1 - y0, d: emPe ? b : a, x: m.x, y: py + (y0 + y1) / 2, z: m.z, cor, solida, grupo: out.grupo, movel: out.movel, fora: out.fora };
    if (out.quebra && solida === false) q.quebra = out.quebra;   // js/quebraveis.js: só o que não segura nada
    out.pecas.push(q); return q; };
  const laje = (...a) => { const q = caixa(...a); q.laje = true; return q; };
  const cx = (x, y, z, w, h, d, cor, solida) => laje(x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, cor, solida);   // pousada em y
  const so = (...a) => { const q = caixa(...a, 0, true); q.desenho = false; return q; };   // só colisão: o envoltório de um móvel vazado
  /* o vidro de uma janela (js/quebraveis.js): não é peça, não segura bala nem visada, como o vão que sempre foi */
  const vidro = (x0, x1, y0, y1, z0, z1) => { const m = mapa((x0 + x1) / 2, (z0 + z1) / 2), a = Math.abs(x1 - x0), b = Math.abs(z1 - z0);
    (out.vidros || (out.vidros = [])).push({ w: emPe ? a : b, h: y1 - y0, d: emPe ? b : a, x: m.x, y: py + (y0 + y1) / 2, z: m.z }); };
  const quad = (cor, ...vs) => out.malhas.push({ cor, grupo: out.grupo, tris: [0, 1, 2, 0, 2, 3].map(i => { const [x, y, z] = vs[i], m = mapa(x, z); return [m.x, py + y, m.z]; }) });
  const sub = (x, z, frente = 'S', dy = 0) => { const [c, s] = GIRO[frente]; return kitDe((lx, lz) => mapa(x + lx * c + lz * s, z - lx * s + lz * c), (c !== 0) === emPe, py + dy, out); };
  const letreiro = (texto, x, y, z, w, h, cor, fundo) => { const e = out.espelho, a = mapa(x - e * w / 2, z), b = mapa(x + e * w / 2, z); out.letreiros.push({ texto, a: [a.x, py + y, a.z], b: [b.x, py + y, b.z], w, h, cor, fundo }); };
  return { caixa, laje, cx, so, vidro, quad, sub, letreiro, mapa, out, py };
}
function kit(px, py, pz, frente, espelho, out) {
  const [c, s] = GIRO[frente]; out.espelho = espelho;
  return kitDe((lx, lz) => ({ x: px + lx * espelho * c + lz * s, z: pz - lx * espelho * s + lz * c }), c !== 0, py, out);
}
/* O QUE QUEBRA (js/quebraveis.js): as peças de UM objeto levam o MESMO marcador, e só a peça que não
   segura nada o recebe. Quem fica dentro de um sólido (a mercadoria da estante cheia) o cliente descarta */
export const quebra = (k, tipo, f) => { const o = k.out, antes = o.quebra; o.quebra = { tipo }; try { f(); } finally { o.quebra = antes; } };
/* cada móvel é um número: as caixas de bala dele se contam juntas (1 ou 2 por móvel) */
let contaMoveis = 0;
const movel = (k, f) => { k.out.movel = ++contaMoveis; f(); k.out.movel = 0; };

/* ---------- móveis: origem no rodapé da parede (z = 0), frente para +z ---------- */
const GARRAFA = [0x2f6b3a, 0x8a4a1f, 0xc9a24a, 0x9fc4d8, 0x8d2a1f, 0xe6dcc0], LATA = [0xa3302a, 0xd9a520, 0x3f6d8c, 0x4f7f3a, 0xe6e0d2, 0x7b4a8c, 0xc96a24];
/* madeira escura um pouco mais quente que a das paradas: o emissivo do recheio a azulava */
const PAU = 0x6b4a34, PAU_ESCURO = 0x45301f, PAU_CLARO = 0xa3764a, INOX = 0xb9bcc0, PRETO = 0x17181a, BRANCO = 0xe4e2da;
const M = {
  estante(k, L, alt, prof, tabuas, porFila, cores = LATA, cor = PAU, a0 = 0.22) {
    k.laje(-L / 2, L / 2, 0, alt, 0, 0.04, cor, false); for (const s of [-1, 1]) k.laje(s * L / 2 - 0.03, s * L / 2 + 0.03, 0, alt, 0, prof, cor, false);
    const passo = (alt - 0.1) / tabuas;
    for (let i = 0; i < tabuas; i++) { const y = 0.1 + i * passo; k.laje(-L / 2, L / 2, y - 0.04, y, 0.02, prof, cor, false);
      for (let j = 0; j < porFila; j++) { const u = -L / 2 + 0.06 + (L - 0.12) * (j + 0.5) / porFila, q = (i * 7 + j * 5 + i * j * 3) % 11; if (q === 10) continue; const w = (L - 0.12) / porFila * 0.86, h = Math.min(passo - 0.1, a0 + 0.02 * (q % 4)); k.laje(u - w / 2, u + w / 2, y, y + h, 0.07, prof - 0.05, cores[(i * 3 + j) % cores.length], false); } }
    // a estante cheia é uma parede de mercadoria: UMA caixa (corpo e bala) do fundo à frente das prateleiras
    k.so(-L / 2, L / 2, 0, alt, 0, prof - 0.05);
  },
  garrafas(k, x0, x1, y, z, n) { for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / n; quebra(k, 'garrafa', () => k.cx(x, y, z, 0.085, 0.22 + 0.05 * ((i * 7) % 3), 0.085, GARRAFA[(i * 5 + ((y * 10) | 0)) % 6], false)); } },
  /* o que fica quando o vidro quebra (js/quebraveis.js): o fundo escuro, as prateleiras e a mercadoria, dentro da espessura do
     vidro inteiro, que os tapa (`atras`: test/faces-coladas cobra que apareçam sem ele). Sem isso sobrava a caixa lisa do corpo. `porFila` 0: só as prateleiras (a porta da loja já tem as latas, que ficam) */
  porDentro(k, x0, x1, y0, y1, z, filas, porFila, passo = (y1 - y0) / filas, fundo = 0x1d2226) { k.laje(x0, x1, y0, y1, z, z + 0.003, fundo, false).atras = true; const w = (x1 - x0) / porFila;
    for (let i = 0; i < filas; i++) { const y = y0 + i * passo; k.laje(x0, x1, y, y + 0.02, z, z + 0.01, INOX, false).atras = true;
      for (let j = 0; j < porFila; j++) { const q = (i * 5 + j * 3 + i * j) % 7; if (q === 6) continue; k.laje(x0 + w * (j + 0.14), x0 + w * (j + 0.86), y + 0.02, y + 0.02 + passo * (0.5 + 0.05 * q), z, z + 0.007, LATA[(i * 3 + j * 2) % 7], false).atras = true; } } },
  geladeiraDeLoja(k, portas, cor = 0x2b2f33) { const L = portas * 0.8; k.caixa(-L / 2, L / 2, 0, 2.15, 0, 0.6, cor); k.laje(-L / 2, L / 2, 1.88, 2.12, 0.6, 0.64, 0xa3302a, false);
    for (let i = 0; i < portas; i++) { const a = -L / 2 + i * 0.8; M.porDentro(k, a + 0.08, a + 0.72, 0.18, 1.82, 0.6, 4, 0, 0.42); quebra(k, 'vidro', () => { k.laje(a + 0.04, a + 0.76, 0.12, 1.84, 0.6, 0.62, 0xbfe0ea, false).vidro = true; for (let j = 0; j < 4; j++) k.laje(a + 0.1, a + 0.7, 0.2 + j * 0.42, 0.45 + j * 0.42, 0.62, 0.63, LATA[(i * 2 + j * 3) % 7], false); }); k.laje(a + 0.7, a + 0.74, 0.8, 1.2, 0.62, 0.67, INOX, false); } },
  freezer(k, w = 1.4, d = 1.4, h = 1.1) { k.caixa(-w / 2, w / 2, 0, h - 0.1, -d / 2, d / 2, BRANCO); k.laje(-w / 2 - 0.01, w / 2 + 0.01, h * 0.45, h * 0.62, -d / 2 - 0.01, d / 2 + 0.01, 0x3f6d8c, false); k.laje(-w / 2 - 0.02, w / 2 + 0.02, h - 0.1, h - 0.04, -d / 2 - 0.02, d / 2 + 0.02, 0x4a4d50, false); k.laje(-w / 2 + 0.1, w / 2 - 0.1, h - 0.04, h - 0.035, -d / 2 + 0.1, d / 2 - 0.1, 0x1d2226, false).atras = true; for (let i = 0; i < 6; i++) { const a = (w - 0.24) / 2, b = (d - 0.24) / 3, x = -w / 2 + 0.12 + (i % 2) * a, z = -d / 2 + 0.12 + (i / 2 | 0) * b; k.laje(x + 0.02, x + a - 0.02, h - 0.04, h - 0.02 + 0.002 * (i % 4), z + 0.02, z + b - 0.02, LATA[(i * 2) % 7], false).atras = true; } quebra(k, 'vidro', () => { k.laje(-w / 2 + 0.08, w / 2 - 0.08, h - 0.04, h, -d / 2 + 0.08, d / 2 - 0.08, 0xa9d3e2, false).vidro = true; }); },
  cadeira(k, cor, alto = 0.86) { quebra(k, 'cadeira', () => { k.cx(0, 0.43, 0, 0.4, 0.04, 0.4, cor, false); k.cx(0, 0.52, -0.19, 0.4, alto - 0.52, 0.035, cor, false); for (const x of [-0.17, 0.17]) k.cx(x, 0, 0, 0.035, 0.43, 0.36, cor, false); }); },
  /* mesa com cadeiras: o tampo segura bala (os pés finos não) */
  mesaDeBar(k, cor = 0xe0a81e, cadeiras = 2) { k.cx(0, 0.72, 0, 0.75, 0.04, 0.75, cor, 'bala'); for (const x of [-0.26, 0.26]) k.cx(x, 0, 0, 0.04, 0.72, 0.6, cor, false); quebra(k, 'garrafa', () => k.cx(0.12, 0.76, 0.1, 0.08, 0.26, 0.08, 0x6b3d1a, false)); quebra(k, 'copo', () => k.cx(-0.12, 0.76, -0.08, 0.07, 0.12, 0.07, 0xe6dcc0, false));
    for (const [x, z, f] of [[0, 0.72, 'N'], [0, -0.72, 'S'], [0.72, 0, 'O'], [-0.72, 0, 'L']].slice(0, cadeiras)) M.cadeira(k.sub(x, z, f), cor); },
  banqueta(k, cor) { k.cx(0, 0, 0, 0.34, 0.04, 0.34, INOX, false); k.cx(0, 0.04, 0, 0.07, 0.64, 0.07, INOX, false); k.cx(0, 0.68, 0, 0.36, 0.09, 0.36, cor, false); },
  sofa(k, L, cor, claro) { k.caixa(-L / 2, L / 2, 0.1, 0.42, 0.04, 0.88, cor); k.caixa(-L / 2, L / 2, 0.42, 0.84, 0.04, 0.26, cor); for (const s of [-1, 1]) k.laje(s * (L / 2 - 0.09) - 0.09, s * (L / 2 - 0.09) + 0.09, 0.42, 0.62, 0.1, 0.88, cor, false); const n = Math.round(L / 0.8); for (let i = 0; i < n; i++) { const a = -L / 2 + 0.2 + (L - 0.4) * i / n; k.laje(a + 0.02, a + (L - 0.4) / n - 0.02, 0.42, 0.53, 0.28, 0.86, claro, false); } },
  tv(k, L, y) { quebra(k, 'tv', () => { k.laje(-L / 2, L / 2, y, y + L * 0.58, 0.02, 0.08, PRETO, false); k.laje(-L / 2 + 0.04, L / 2 - 0.04, y + 0.04, y + L * 0.58 - 0.04, 0.08, 0.085, 0x5fa0c8, false).tela = true; k.laje(-L / 2 + 0.04, L / 2 - 0.04, y + 0.04, y + L * 0.2, 0.085, 0.088, 0x4f9a44, false).tela = true; }); },
  quadro(k, w, h, y, cor, moldura = PAU_ESCURO) { k.laje(-w / 2, w / 2, y, y + h, 0, 0.045, moldura, false); k.laje(-w / 2 + 0.05, w / 2 - 0.05, y + 0.05, y + h - 0.05, 0.045, 0.05, cor, false); },   // à frente do revestimento da parede (3 cm)
  caixaDePapelao(k, w, h, d) { quebra(k, 'caixa', () => { k.laje(-w / 2, w / 2, 0, h, -d / 2, d / 2, 0xa9804f, false); k.laje(-0.04, 0.04, 0, h + 0.004, -d / 2 - 0.004, d / 2 + 0.004, 0xcbb48a, false); }); },
  registradora(k) { k.cx(0, 0, 0, 0.42, 0.16, 0.4, 0x3a3d40, false); k.cx(0, 0.16, -0.06, 0.34, 0.22, 0.12, 0x22262a, false); k.cx(0, 0.2, 0.005, 0.28, 0.14, 0.01, 0x8fd8a0, false); },
  /* moldura de vão numa parede de espessura e, centrada em z = 0; o vão vai de y0 a y1. Entra 1,2 cm no vão: rente ao corte da parede as faces cintilam */
  moldura(k, L, y0, y1, e, cor, soleira = false) { const t = 0.09, f = e / 2 + 0.035, g = 0.012; L -= 2 * g; y1 -= g; if (soleira) y0 += g; for (const s of [-1, 1]) k.laje(s * L / 2 - (s > 0 ? 0 : t), s * L / 2 + (s > 0 ? t : 0), y0, y1, -f, f, cor, false); k.laje(-L / 2 - t, L / 2 + t, y1, y1 + t, -f, f, cor, false); if (soleira) k.laje(-L / 2 - t - 0.04, L / 2 + t + 0.04, y0 - t, y0, -f - 0.05, f + 0.05, cor, false); },
  /* o toldo é casca: lido da rua a qualquer distância. `out.toldo` é onde não chove (js/telhados.js) */
  toldo(k, L, z, y, prof, a, b) { const g = k.out.grupo; k.out.grupo = 'casca'; const [p, q] = [k.mapa(-L / 2, z), k.mapa(L / 2, z + prof)]; k.out.toldo = { x0: Math.min(p.x, q.x), x1: Math.max(p.x, q.x), z0: Math.min(p.z, q.z), z1: Math.max(p.z, q.z), roofY: k.py + y }; const n = Math.max(4, Math.round(L / 0.7)); for (let i = 0; i < n; i++) { const x0 = -L / 2 + L * i / n, x1 = x0 + L / n, c = i % 2 ? a : b; k.quad(c, [x0, y, z], [x1, y, z], [x1, y - 0.45, z + prof], [x0, y - 0.45, z + prof]); k.quad(c, [x0, y - 0.45, z + prof], [x1, y - 0.45, z + prof], [x1, y - 0.7, z + prof], [x0, y - 0.7, z + prof]); } k.out.grupo = g; },
};

/* ---------- o piso: plano, acima do relevo, com degrau na porta ----------
   O relevo dentro da sala varia até 1,3 m (semente 424242, lote 9). O piso
   desenhado é plano, no ponto mais alto do relevo da sala + 3 cm (pelo menos
   10 cm acima da cota da cidade), e desce em laje até o ponto mais baixo:
   nada fura o piso e nada passa por baixo. Onde a rua fica mais de 22 cm
   abaixo da soleira, degraus de até 20 cm descem para fora. */
const T = CityInterior.INT.WALL_T;
/* o chão que se VÊ do lado de fora: a calçada e o asfalto são desenhados planos na cota da
   cidade (js/structures.js, paveRect); a quadra, 4 cm acima do relevo; o resto é o relevo */
export function chaoVisto(x, z, heightAt, gy) {
  const c = CityLayout.cityCategory(x, z);
  return c === 'sidewalk' ? gy + 0.11 : c === 'road' ? gy + 0.14 : heightAt(x, z) + (c === null ? 0.04 : 0);
}
const NORMAL = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] };
export function pisoDoTerreo(heightAt, { bx, bz, gy, plan }) {
  const a = plan.w / 2 - T, b = plan.d / 2 - T;
  let alto = -Infinity, baixo = Infinity;
  for (let x = -plan.w / 2; x <= plan.w / 2 + 1e-9; x += 0.25) for (let z = -plan.d / 2; z <= plan.d / 2 + 1e-9; z += 0.25) {
    const h = heightAt(bx + x, bz + z); baixo = Math.min(baixo, h);
    if (Math.abs(x) <= a && Math.abs(z) <= b) alto = Math.max(alto, h);
  }
  const y = Math.max(gy + 0.1, alto + 0.03), degraus = [];
  for (const e of plan.exits) {
    const [nx, nz] = NORMAL[e.face], horiz = !nx;
    const fx = e.x + nx * T / 2, fz = e.z + nz * T / 2;   // na face de fora da parede
    let chao = Infinity;
    for (let u = -1.5; u <= 1.5 + 1e-9; u += 0.25) chao = Math.min(chao, chaoVisto(bx + fx + nx * 0.15 + (horiz ? u : 0), bz + fz + nz * 0.15 + (horiz ? 0 : u), heightAt, gy));
    if (y - chao <= 0.22) continue;
    const n = Math.min(5, Math.ceil((y - chao) / 0.2) - 1);
    const passo = (y - chao) / (n + 1);
    for (let k = 0; k < n; k++) {
      const o0 = 0.3 * k, o1 = 0.3 * (k + 1), topo = y - passo * (k + 1);
      const [x0, x1] = horiz ? [-1.5, 1.5] : [Math.min(fx + nx * o0, fx + nx * o1) - e.x, Math.max(fx + nx * o0, fx + nx * o1) - e.x];
      const [z0, z1] = horiz ? [Math.min(fz + nz * o0, fz + nz * o1) - e.z, Math.max(fz + nz * o0, fz + nz * o1) - e.z] : [-1.5, 1.5];
      degraus.push({ x0: bx + e.x + x0, x1: bx + e.x + x1, z0: bz + e.z + z0, z1: bz + e.z + z1, y0: Math.min(baixo, chao) - 0.05, y1: topo });
    }
  }
  return { y, y0: baixo - 0.05, degraus };
}

/* ---------- casca: piso, forro, revestimento, molduras ---------- */
function casca(i, out, piso, { barrado, parede, piso: corPiso, xadrez = 0 }) {
  out.grupo = 'casca'; const { bx, bz, gy, plan } = i, w = plan.w, d = plan.d, k = kit(bx, gy, bz, 'S', 1, out), H = plan.gfH, a = w / 2 - T, b = d / 2 - T, e = 0.03;
  const yp = piso.y - gy, y0 = piso.y0 - gy;
  k.laje(-a, a, y0, yp, -b, b, corPiso, 'piso');
  for (const x of plan.exits) { const h = x.face === 'N' || x.face === 'S', s = x.face === 'N' || x.face === 'O' ? -1 : 1; if (h) k.laje(-1.4, 1.4, y0, yp, s > 0 ? b : -d / 2, s > 0 ? d / 2 : -b, corPiso, 'piso'); else k.laje(s > 0 ? a : -w / 2, s > 0 ? w / 2 : -a, y0, yp, -1.4, 1.4, corPiso, 'piso'); }
  for (const g of piso.degraus) out.pecas.push({ w: g.x1 - g.x0, h: g.y1 - g.y0, d: g.z1 - g.z0, x: (g.x0 + g.x1) / 2, y: (g.y0 + g.y1) / 2, z: (g.z0 + g.z1) / 2, cor: 0x8d8a82, solida: 'piso', laje: true, grupo: 'casca' });
  if (xadrez) { const n = 9, l = 2 * a / n, m = Math.round(2 * b / l), q = 2 * b / m; for (let u = 0; u < n; u++) for (let v = 0; v < m; v++) if ((u + v) % 2) k.quad(xadrez, [-a + u * l, yp + 0.004, -b + v * q], [-a + u * l, yp + 0.004, -b + (v + 1) * q], [-a + (u + 1) * l, yp + 0.004, -b + (v + 1) * q], [-a + (u + 1) * l, yp + 0.004, -b + v * q]); }
  k.laje(-a, a, H - 0.04, H, -b, b, 0xd9d4c6, false); for (const t of [-1 / 3, 1 / 3]) k.laje(-a, a, H - 0.24, H - 0.04, t * 2 * b - 0.09, t * 2 * b + 0.09, 0x8d8779, false);
  for (const s of plan.walls) { const h = s.face === 'N' || s.face === 'S', lado = s.face === 'N' || s.face === 'O' ? -1 : 1, f = (h ? b : a) * lado;
    for (const [z0, z1, cor] of [[Math.max(yp, s.y - s.h / 2), Math.min(yp + 1.1, s.y + s.h / 2), barrado], [Math.max(yp + 1.1, s.y - s.h / 2), s.y + s.h / 2, parede]]) { if (z1 - z0 < 0.02) continue;
      if (h) k.laje(Math.max(-a, s.x - s.w / 2), Math.min(a, s.x + s.w / 2), z0, z1, Math.min(f, f - lado * e), Math.max(f, f - lado * e), cor, false); else k.laje(Math.min(f, f - lado * e), Math.max(f, f - lado * e), z0, z1, Math.max(-b, s.z - s.d / 2), Math.min(b, s.z + s.d / 2), cor, false); } }
  const giro = f => (f === 'E' ? 'L' : f);
  for (const x of plan.exits) M.moldura(k.sub(x.x, x.z, giro(x.face)), CityInterior.INT.DOOR_W, Math.max(0.1, yp), CityInterior.INT.DOOR_H, T, 0x3a3d40);
  const { window: vao } = plan;   // a janela da planta (não o objeto do navegador)
  M.moldura(k.sub(vao.x, vao.z, giro(vao.face)), CityInterior.INT.WIN_W, CityInterior.INT.WIN_Y0, CityInterior.INT.WIN_Y1, T, 0x3a3d40, true);
  // o vidro da vitrine: 1 cm para dentro de cada lado do vão, debaixo da moldura (que entra 1,2 cm)
  k.sub(vao.x, vao.z, giro(vao.face)).vidro(-CityInterior.INT.WIN_W / 2 + 0.01, CityInterior.INT.WIN_W / 2 - 0.01, CityInterior.INT.WIN_Y0 + 0.01, CityInterior.INT.WIN_Y1 - 0.01, -0.006, 0.006);
  out.grupo = 'recheio';
}
/* referencial do recheio: porta da frente em +z e o balcão central (js/cityinterior.js) sempre à esquerda */
function kitDaLoja(i, out, py, heightAt) {
  const f = i.plan.frontFace, esp = f === 'S' || f === 'O' ? 1 : -1, horiz = f === 'N' || f === 'S';
  const cruz = (horiz ? i.plan.w : i.plan.d) / 2 - T, longo = (horiz ? i.plan.d : i.plan.w) / 2 - T, sA = f === 'S' || f === 'E' ? -1 : 1;
  const { window: vao } = i.plan, jan = NORMAL[vao.face], k = kit(i.bx, py, i.bz, f === 'E' ? 'L' : f, esp, out);
  const p = k.mapa(1, 0), o = k.mapa(0, 0), janela = Math.sign((p.x - o.x) * jan[0] + (p.z - o.z) * jan[1]);
  return { k, py, gy: i.gy, teto: i.gy + i.plan.gfH - 0.04 - py, heightAt, cruz, longo, janela, A: [cruz * 0.45, sA * longo * 0.6], B: [-cruz * 0.48, -sA * longo * 0.6], balcao: [-cruz * 0.825, cruz * 0.225] };
}
function balcao(k, [a, b], corpo, painel, tampo) { k.caixa(a, b, -0.1, 1.0, -0.5, 0.5, corpo); k.laje(a - 0.05, b + 0.05, 1.0, 1.06, -0.56, 0.58, tampo, false); const n = Math.round((b - a) / 0.95); for (let i = 0; i < n; i++) k.laje(a + 0.08 + (b - a) * i / n, a + (b - a) * (i + 1) / n - 0.08, 0.12, 0.86, 0.5, 0.515, painel, false); }
/* a fachada: o que fica do lado de fora da porta da frente */
const daRua = t => { t.k.out.fora = true; return t.k.sub(0, t.longo + T); };
/* o móvel de calçada pousa no chão que se vê ali, não no piso da loja */
const naRua = (t, F, x, z, f = 'S') => { const m = F.mapa(x, z); return F.sub(x, z, f, chaoVisto(m.x, m.z, t.heightAt, t.gy) - t.py); };

const RECEITA = {
  bar(t) { const { k, cruz: C, longo: L, A, B, balcao: q, janela } = t;
    movel(k, () => { balcao(k, q, PAU_ESCURO, 0x5a3d2b, 0x9a6638); k.laje(q[0] + 0.1, q[1] - 0.1, 0.16, 0.21, 0.66, 0.71, 0xc9a24a, false);
      k.cx(-1.7, 1.06, -0.1, 0.1, 0.42, 0.1, 0xc9a24a, false); k.cx(-1.7, 1.38, -0.1, 0.62, 0.09, 0.12, 0xc9a24a, false); [0xa3302a, PRETO, BRANCO].forEach((c, i) => k.cx(-1.92 + i * 0.22, 1.47, -0.1, 0.05, 0.2, 0.05, c, false));   // a chopeira
      for (const x of [-3.6, -3.4, -0.4, -0.2, 0.7]) quebra(k, 'copo', () => k.cx(x, 1.06, 0.15, 0.075, 0.13, 0.075, 0xd8c27a, false)); M.registradora(k.sub(-4.1, -0.1, 'N', 1.06)); M.garrafas(k, 0.1, 0.9, 1.06, -0.3, 5); });
    for (let x = q[0] + 0.5; x < q[1] - 0.2; x += 1.02) M.banqueta(k.sub(x, 1.12), 0xa02c22);
    movel(k, () => { const e = k.sub(-(C + 1.75) / 2, -L), w = C - 1.75 - 0.1; e.caixa(-w / 2, w / 2, 0, 0.92, 0, 0.5, PAU_ESCURO); e.laje(-w / 2 - 0.03, w / 2 + 0.03, 0.92, 0.98, 0, 0.54, 0x9a6638, false); e.laje(-w / 2, w / 2, 1.0, 2.6, 0, 0.045, 0x86a2ae, false); for (const s of [-1, 1]) e.laje(s * w / 2 - 0.05, s * w / 2 + 0.05, 0.98, 2.7, 0, 0.32, PAU_ESCURO, false); e.laje(-w / 2 - 0.05, w / 2 + 0.05, 2.6, 2.8, 0, 0.36, PAU_ESCURO, false);
      for (const y of [1.12, 1.6, 2.08]) { e.laje(-w / 2, w / 2, y - 0.04, y, 0.03, 0.3, 0x9a6638, false); M.garrafas(e, -w / 2 + 0.12, w / 2 - 0.12, y, 0.17, 11); } });
    movel(k, () => { const s = k.sub(C - 1.75, 0.2 * janela); s.caixa(-0.72, 0.72, 0.58, 0.82, -1.25, 1.25, PAU); s.laje(-0.6, 0.6, 0.82, 0.83, -1.13, 1.13, 0x1f7a4a, false); for (const x of [-1, 1]) { s.laje(x * 0.66 - 0.06, x * 0.66 + 0.06, 0.82, 0.88, -1.25, 1.25, 0x7a4a2a, false); s.laje(-0.6, 0.6, 0.82, 0.88, x * 1.19 - 0.06, x * 1.19 + 0.06, 0x7a4a2a, false); for (const z of [-1, 1]) s.cx(x * 0.58, 0, z * 1.05, 0.15, 0.58, 0.15, PAU_ESCURO, false); } [[0, 0.5, BRANCO], [0.1, -0.5, 0xa3302a], [-0.12, -0.62, 0xd9a520], [0.02, -0.7, 0x2f4a8c], [-0.3, 0.1, PRETO]].forEach(([x, z, c]) => s.cx(x, 0.83, z, 0.06, 0.06, 0.06, c, false)); s.laje(0.3, 0.325, 0.88, 0.905, -0.7, 0.8, 0xc9a26a, false); });   // a sinuca
    movel(k, () => { for (let i = 0; i < 3; i++) for (const x of [-0.37, 0.37]) for (const z of [-0.35, 0.35]) k.cx(A[0] + x, i * 0.335 - 0.05 * (i === 0), A[1] + z, 0.7, 0.32, 0.66, (i + (x > 0) + (z > 0)) % 2 ? 0xd9a520 : 0xa3302a, false); });   // engradados (a cobertura do lote)
    movel(k, () => M.freezer(k.sub(...B), 1.4, 1.4, 1.0));
    for (const [x, z, n] of [[-C + 1.05, L - 1.25, 2], [C - 1.1, L - 1.3, 3], [C - 1.05, -L + 1.3, 2]]) movel(k, () => M.mesaDeBar(k.sub(x, z), 0xe0a81e, n));
    movel(k, () => { const j = k.sub(-C, 1.7, 'L'); j.caixa(-0.45, 0.45, 0, 1.5, 0, 0.5, 0x6a2a3c); j.laje(-0.36, 0.36, 0.75, 1.38, 0.5, 0.52, 0xffc766, false); j.laje(-0.36, 0.36, 0.16, 0.62, 0.5, 0.52, 0x2b2f33, false); for (const x of [-1, 1]) j.laje(x * 0.41 - 0.025, x * 0.41 + 0.025, 0.1, 1.45, 0.5, 0.53, 0x66e0d0, false); });   // jukebox
    const Q = k.sub(-C, -2.4, 'L'); M.quadro(Q, 1.5, 0.95, 1.45, 0x22302a); for (let i = 0; i < 4; i++) Q.laje(-0.6, 0.15 + 0.08 * (i % 2), 1.6 + i * 0.17, 1.64 + i * 0.17, 0.05, 0.055, 0xe6e0d2, false); M.tv(k.sub(C, janela > 0 ? L - 1.6 : 0, 'O'), 1.3, 2.35);
    const D = k.sub(-C, 3.2, 'L'); D.laje(-0.26, 0.26, 1.45, 1.97, 0, 0.04, PRETO, false); D.laje(-0.2, 0.2, 1.51, 1.91, 0.04, 0.05, 0xe6dcc0, false); D.laje(-0.1, 0.1, 1.61, 1.81, 0.05, 0.06, 0xa3302a, false); D.laje(-0.03, 0.03, 1.68, 1.74, 0.06, 0.07, 0x2f7a3a, false);   // alvo de dardos
    const V = t.teto - 0.8; k.cx(0, V, 2.6, 0.08, 0.76, 0.08, 0x8b8a84, false); k.cx(0, V - 0.05, 2.6, 1.8, 0.03, 0.16, PAU, false); k.cx(0, V - 0.05, 2.6, 0.16, 0.03, 1.8, PAU, false);   // ventilador, pendurado no forro
    const F = daRua(t); M.toldo(F, 7.4, 0.12, 3.35, 1.5, 0x27566b, BRANCO); movel(k, () => M.mesaDeBar(naRua(t, F, -3.4, 1.5), 0xe0a81e, 2)); movel(k, () => M.mesaDeBar(naRua(t, F, 3.5, 1.6), 0xe0a81e, 4)); const Q2 = naRua(t, F, 2.05, 0.54); Q2.laje(-0.3, 0.3, 0, 0.95, -0.04, 0.04, PAU, false); Q2.laje(-0.25, 0.25, 0.12, 0.9, 0.04, 0.05, 0x22302a, false); F.letreiro('BAR DO ZECA', 0, 3.72, 0.16, 5.2, 0.62, '#ffd98a', '#1d3f4e'); },
  mercadinho(t) { const { k, cruz: C, longo: L, A, B, balcao: q, janela } = t;
    movel(k, () => { balcao(k, q, 0x9aa3a8, 0xd6d9d6, 0x4a4d50); k.laje(-3.6, -1.9, 1.06, 1.075, -0.3, 0.3, PRETO, false); M.registradora(k.sub(-1.5, -0.1, 'N', 1.06)); M.registradora(k.sub(0.6, -0.1, 'N', 1.06)); for (let i = 0; i < 12; i++) quebra(k, 'lata', () => k.laje(q[0] + 0.2 + (i % 6) * 0.3, q[0] + 0.44 + (i % 6) * 0.3, 0.3 + 0.34 * (i / 6 | 0), 0.5 + 0.34 * (i / 6 | 0), 0.515, 0.68, LATA[(i * 3) % 7], false)); });
    const livre = janela > 0 ? -1 : 1;                                        // a parede sem janela leva as gôndolas compridas
    movel(k, () => M.estante(k.sub(livre * C, -L / 2 - 0.2, livre > 0 ? 'O' : 'L'), L - 0.6, 2.05, 0.45, 5, 9, LATA, 0x8c8f94, 0.2)); movel(k, () => M.estante(k.sub(livre * C, L / 2 + 0.2, livre > 0 ? 'O' : 'L'), L - 1.2, 2.05, 0.45, 5, 9, LATA, 0x8c8f94, 0.2));
    movel(k, () => M.geladeiraDeLoja(k.sub(-livre * C, -L / 2 - 0.55, livre > 0 ? 'L' : 'O'), 4)); movel(k, () => M.estante(k.sub(-livre * C, L / 2 + 0.75, livre > 0 ? 'L' : 'O'), 2.6, 1.6, 0.42, 4, 6, GARRAFA, 0x8c8f94, 0.24));
    movel(k, () => M.estante(k.sub(-(C + 1.75) / 2, -L), C - 2, 2.05, 0.4, 5, 9, [0xe6e0d2, 0xd9a520, 0x3f6d8c, 0xa3302a], 0x8c8f94, 0.2)); M.quadro(k.sub((C + 1.75) / 2, -L), 1.8, 1.1, 1.5, 0xd9a520);
    movel(k, () => { k.cx(A[0], -0.1, A[1], 1.5, 0.14, 1.4, PAU_CLARO, false); for (let i = 0; i < 3; i++) for (const x of [-0.37, 0.37]) for (const z of [-0.34, 0.34]) k.cx(A[0] + x + 0.02 * (i % 2), 0.04 + i * 0.31, A[1] + z, 0.7, 0.29, 0.64, i === 2 && x > 0 ? 0xcfc3a2 : 0xe2d9c2, false); });   // sacas no palete (a cobertura do lote)
    movel(k, () => M.freezer(k.sub(...B), 1.4, 1.4, 1.0));
    const F = daRua(t); M.toldo(F, 8.2, 0.12, 3.35, 1.5, 0xa3302a, BRANCO); [[-3.6, 0xc96a24], [-2.7, 0xd9a520], [2.7, 0x4f7f3a], [3.6, 0xa3302a]].forEach(([x, c]) => movel(k, () => { const G = naRua(t, F, x, 0.65); G.caixa(-0.4, 0.4, 0, 0.55, -0.3, 0.3, PAU_CLARO); G.laje(-0.36, 0.36, 0.55, 0.64, -0.26, 0.26, c, false); for (let i = 0; i < 3; i++) G.cx(-0.22 + i * 0.22, 0.64, -0.03 + 0.1 * (i % 2), 0.17, 0.1, 0.17, c, false); })); F.letreiro('MERCADINHO SERRA', 0, 3.72, 0.16, 6.4, 0.62, '#fff3d6', '#8a2a20'); },
  barbearia(t) { const { k, cruz: C, longo: L, A, B, balcao: q, janela } = t, p = janela > 0 ? -1 : 1, f = p > 0 ? 'O' : 'L';
    movel(k, () => { balcao(k, q, 0x2f3b44, 0x3f6d8c, 0xc9a26a); M.registradora(k.sub(-0.2, -0.1, 'N', 1.06)); M.garrafas(k, -3.8, -2.6, 1.06, 0.1, 7); });
    for (const z of [-L + 0.95, -L + 2.75, L - 2.75, L - 0.95]) { const e = k.sub(p * C, z, f); e.laje(-0.5, 0.5, 0.95, 2.15, 0, 0.05, PAU_ESCURO, false); quebra(e, 'espelho', () => { e.laje(-0.44, 0.44, 1.01, 2.09, 0.05, 0.055, 0xa8c6d0, false).vidro = true; }); e.laje(-0.55, 0.55, 0.82, 0.88, 0, 0.32, 0x9a6638, false); M.garrafas(e, -0.45, 0.1, 0.88, 0.14, 4); for (const s of [-1, 1]) e.laje(s * 0.56 - 0.035, s * 0.56 + 0.035, 1.05, 2.05, 0.02, 0.07, 0xfff0cc, false);
      movel(k, () => { const c = k.sub(p * (C - 1.15), z, f); c.cx(0, 0, 0, 0.62, 0.05, 0.62, INOX, false); c.cx(0, 0.05, 0, 0.13, 0.36, 0.13, INOX, false); c.cx(0, 0.41, 0, 0.56, 0.15, 0.56, 0x8d2a1f, 'bala'); c.cx(0, 0.56, -0.26, 0.52, 0.62, 0.12, 0x8d2a1f, 'bala'); c.cx(0, 1.2, -0.27, 0.3, 0.17, 0.1, 0x8d2a1f, false); for (const s of [-1, 1]) c.cx(s * 0.31, 0.6, 0, 0.08, 0.17, 0.46, INOX, false); c.cx(0, 0.16, 0.42, 0.42, 0.04, 0.26, INOX, false); }); }   // espelho e cadeira de barbeiro
    movel(k, () => M.sofa(k.sub(-p * C, L - 1.7, p > 0 ? 'L' : 'O'), 2.4, 0x3a3f45, 0x4c535a)); M.quadro(k.sub(-p * C, L - 1.7, p > 0 ? 'L' : 'O'), 1.1, 0.7, 1.5, 0xc9a24a); movel(k, () => M.estante(k.sub(-p * C, -L + 1.6, p > 0 ? 'L' : 'O'), 2.2, 1.9, 0.38, 4, 6, [0xf2efe6, 0x9fc4d8, 0xd9d2c0], PAU_ESCURO, 0.2));
    movel(k, () => { k.caixa(A[0] - 0.75, A[0] + 0.75, -0.1, 1.0, A[1] - 0.7, A[1] + 0.7, PAU); k.laje(A[0] - 0.78, A[0] + 0.78, 1.0, 1.05, A[1] - 0.73, A[1] + 0.73, 0x9a6638, false); for (let i = 0; i < 6; i++) k.cx(A[0] - 0.5 + (i % 3) * 0.5, 1.05 + 0.12 * (i / 3 | 0), A[1] - 0.1, 0.4, 0.12, 0.5, i % 2 ? 0xf2efe6 : 0x9fc4d8, false); });   // toalhas (cobertura)
    movel(k, () => { k.caixa(B[0] - 0.7, B[0] + 0.7, -0.1, 1.0, B[1] - 0.7, B[1] + 0.7, 0x2f3b44); for (let i = 0; i < 3; i++) k.laje(B[0] - 0.62, B[0] + 0.62, 0.05 + i * 0.32, 0.31 + i * 0.32, B[1] + 0.7, B[1] + 0.715, 0x3f6d8c, false); M.garrafas(k, B[0] - 0.5, B[0] + 0.5, 1.0, B[1], 6); });
    const F = daRua(t); M.toldo(F, 7.4, 0.12, 3.35, 1.3, 0x2f4a8c, BRANCO); F.cx(2.1, 1.25, 0.3, 0.26, 0.1, 0.26, INOX, false); for (let i = 0; i < 6; i++) F.cx(2.1, 1.35 + i * 0.16, 0.3, 0.2, 0.16, 0.2, [BRANCO, 0xa3302a, BRANCO, 0x2f4a8c, BRANCO, 0xa3302a][i], false); F.cx(2.1, 2.31, 0.3, 0.26, 0.1, 0.26, INOX, false);   // o poste de barbeiro
    movel(k, () => { const B2 = naRua(t, F, -2.8, 0.575); B2.laje(-0.8, 0.8, 0.38, 0.46, -0.225, 0.225, PAU_CLARO, 'bala'); for (const x of [-0.6, 0.6]) B2.cx(x, 0, 0, 0.1, 0.38, 0.4, PRETO, false); }); F.letreiro('BARBEARIA', 0, 3.72, 0.16, 4.6, 0.62, '#f2f4ee', '#22355e'); },
  farmacia(t) { const { k, cruz: C, longo: L, A, B, balcao: q, janela } = t, p = janela > 0 ? -1 : 1, f = p > 0 ? 'O' : 'L', R = [0xf2f4ee, 0x3f8c6a, 0xf2f4ee, 0x3f6d8c, 0xf2f4ee, 0xa3302a, 0xd9e8e0];
    movel(k, () => { balcao(k, q, 0xdfe5e2, 0xbfe0ea, 0xf2f4ee); for (let i = 0; i < 9; i++) k.laje(q[0] + 0.25 + i * 0.62, Math.min(q[1] - 0.1, q[0] + 0.65 + i * 0.62), 0.35, 0.6, 0.516, 0.53, R[(i * 3 + 1) % 7], false); M.registradora(k.sub(-0.6, -0.1, 'N', 1.06)); M.registradora(k.sub(-3.4, -0.1, 'N', 1.06)); });
    // 9 remédios por fila, não 14: a farmácia era a sala mais pesada (4 170 triângulos)
    movel(k, () => M.estante(k.sub(p * C, -L / 2 - 0.15, f), L - 0.7, 2.2, 0.36, 6, 9, R, 0xe4e8e4, 0.17)); movel(k, () => M.estante(k.sub(p * C, L / 2 + 0.25, f), L - 1.2, 2.2, 0.36, 6, 9, R, 0xe4e8e4, 0.17)); movel(k, () => M.estante(k.sub(-(C + 1.75) / 2, -L), C - 2, 2.2, 0.36, 6, 9, R, 0xe4e8e4, 0.17));
    movel(k, () => { const g = k.sub(...A); g.laje(-0.75, 0.75, -0.1, 0.1, -0.7, 0.7, 0xc9d2cc, false); g.laje(-0.73, 0.73, 0.1, 1.0, -0.03, 0.03, 0xe4e8e4, false); for (const s of [-1, 1]) g.laje(s * 0.74 - 0.01, s * 0.74 + 0.01, 0.1, 0.98, -0.6, 0.6, 0xc9d2cc, false); for (const s of [-1, 1]) for (const y of [0.12, 0.44, 0.76]) { g.laje(-0.73, 0.73, y - 0.03, y, s > 0 ? 0.03 : -0.6 + 0.1 * y * 3, s > 0 ? 0.6 - 0.1 * y * 3 : -0.03, 0xe4e8e4, false); for (let j = 0; j < 5; j++) { const x = -0.58 + j * 0.29; g.laje(x - 0.12, x + 0.12, y, y + 0.2, s > 0 ? 0.06 : -0.42, s > 0 ? 0.42 : -0.06, R[(j + y * 10 | 0) % 7], false); } } });   // gôndola de ponta (cobertura)
    movel(k, () => [[-0.35, 0, -0.35, 0.68, 0.5, 0.66], [0.36, 0, -0.35, 0.66, 0.45, 0.66], [-0.34, 0, 0.35, 0.68, 0.4, 0.66], [0.36, 0, 0.35, 0.64, 0.55, 0.66], [-0.34, 0.5, -0.34, 0.64, 0.46, 0.62], [0.36, 0.45, -0.33, 0.6, 0.5, 0.64], [-0.35, 0.4, 0.34, 0.62, 0.55, 0.62], [0.35, 0.55, 0.36, 0.62, 0.4, 0.6]].forEach(([x, y, z, w, h, d]) => M.caixaDePapelao(k.sub(B[0] + x, B[1] + z, 'S', y), w, h, d)));   // caixas de entrega (cobertura)
    for (let i = 0; i < 3; i++) M.cadeira(k.sub(-p * (C - 0.35), L - 1 - i * 0.62, p > 0 ? 'L' : 'O'), 0x3f8c6a, 0.9);
    M.quadro(k.sub(-p * C, -L + 1.6, p > 0 ? 'L' : 'O'), 1.6, 1.0, 1.4, 0x9fd4b8, 0xe4e8e4); k.cx(-p * (C - 0.4), 0, -L + 0.6, 0.5, 0.12, 0.5, INOX, false); k.cx(-p * (C - 0.2), 0.12, -L + 0.6, 0.08, 1.3, 0.08, INOX, false); k.cx(-p * (C - 0.24), 1.42, -L + 0.6, 0.12, 0.26, 0.3, 0x2b2f33, false);   // medidor de pressão
    const F = daRua(t); M.toldo(F, 7.8, 0.12, 3.35, 1.3, 0x2f7f5a, BRANCO); for (const [w, h] of [[0.9, 0.3], [0.3, 0.9]]) F.laje(2.6 - 0.08, 2.6 + 0.08, 2.35 - h / 2, 2.35 + h / 2, 0.75 - w / 2, 0.75 + w / 2, 0x46e08a, false); F.laje(2.57, 2.63, 2.3, 2.4, 0.02, 0.4, 0x4a4d50, false); F.letreiro('FARMÁCIA', 0, 3.72, 0.16, 4.4, 0.62, '#f2fff6', '#1f6a48'); },
};

/* a CAIXA que segura bala e corpo, por móvel: 'caixa' (corpo + bala) e
   'bala' (laje que barra bala, não empurra). Peça miúda (garrafa, pé de
   mesa, moldura) é só desenho: uma parede por garrafa custaria a toda bala do
   mapa e à visada de cada bot. A cobertura do lote já é parede (js/paredes.js,
   lote().interior.cobertura): o móvel que mora dentro dela não repete caixa. */
const dentro = (p, c) => p.x - p.w / 2 >= c.x0 - 0.01 && p.x + p.w / 2 <= c.x1 + 0.01 && p.z - p.d / 2 >= c.z0 - 0.01 && p.z + p.d / 2 <= c.z1 + 0.01 && p.y - p.h / 2 >= c.y0 - 0.11 && p.y + p.h / 2 <= c.y1 + 0.01;
const caixaDe = p => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y - p.h / 2, y1: p.y + p.h / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 });

/* UMA loja: interior = { idx, bx, bz, gy, plan }, piso = pisoDoTerreo(...),
   cobertura = as caixas (x0..z1) da cobertura do lote, já no piso */
export function lojaDoTerreo(interior, piso, cobertura, heightAt) {
  const tema = LOJAS[interior.idx];
  if (!tema) return null;
  const out = { pecas: [], malhas: [], letreiros: [], grupo: 'casca', movel: 0, fora: false, espelho: 1 };
  casca(interior, out, piso, tema);
  out.movel = 0; contaMoveis = 0;
  RECEITA[tema.nome](kitDaLoja(interior, out, piso.y, heightAt));
  const solidos = [], plataformas = [];
  for (const p of out.pecas) {
    if (p.solida === 'piso') { const b = caixaDe(p); solidos.push(Object.assign(b, { city: true, noCollide: true, semCarro: true, terreo: interior.idx })); plataformas.push({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y: b.y1, city: true }); continue; }
    if (p.grupo !== 'recheio' || !p.solida || cobertura.some(c => dentro(p, c))) continue;
    const b = Object.assign(caixaDe(p), { city: true, semCarro: true, terreo: interior.idx, movel: p.movel });
    if (p.solida === 'bala' || p.laje) b.noCollide = true;
    else plataformas.push({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y: b.y1, city: true });   // o que empurra o corpo se pisa por cima
    solidos.push(b);
  }
  const c = interior.plan;
  return { idx: interior.idx, nome: tema.nome, centro: { x: interior.bx, y: piso.y, z: interior.bz }, raio: Math.hypot(c.w, c.d) / 2,
    pecas: out.pecas, malhas: out.malhas, letreiros: out.letreiros, toldo: out.toldo, vidros: out.vidros || [], solidos, plataformas, piso };
}
