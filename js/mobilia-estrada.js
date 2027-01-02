//# allFunctionsCalledOnLoad
/* ================================================================
   A MOBÍLIA DA ESTRADA — o acabamento e o recheio das paradas. Dado PURO,
   no dialeto de js/paradas.js (coordenadas locais, frente para +z).

   Dois grupos:
     - CASCA (forro claro, moldura de porta e janela, veneziana, piso): chapa
       fina rente à parede, só desenho; entra na malha das construções.
     - RECHEIO (os móveis): uma malha por lugar, que só se desenha de perto
       (js/structures.js). Cada móvel tem UMA ou DUAS caixas que seguram a
       bala (`caixa` também segura o corpo; `bala`, só a bala) e o detalhe é
       chapa a até 12 cm delas (test/estrada-paradas.test.js): bala por peça
       miúda dobraria o custo da reta que os bots usam na visada.
   O enfeite da casca que não segura nada vai na malha do recheio (`dePerto`):
   na malha das construções, que se desenha no mapa inteiro e faz sombra, eram
   16 mil triângulos a mais em todo lugar, até no morro.
   `sub` gira um móvel em quarto de volta: tudo segue caixa alinhada.
   ================================================================ */
const GIRO = { S: [1, 0], L: [0, 1], N: [-1, 0], O: [0, -1] };
function kitDe(mapa, emPe, py, out) {
  const poe = (x0, x1, y0, y1, z0, z1, cor, solida, laje) => {
    const m = mapa((x0 + x1) / 2, (z0 + z1) / 2), a = Math.abs(x1 - x0), b = Math.abs(z1 - z0), casca = out.grupo === 'casca';
    const q = { w: emPe ? a : b, h: Math.abs(y1 - y0), d: emPe ? b : a, x: m.x, y: py + (y0 + y1) / 2, z: m.z, cor, solida };
    if (q.solida && laje) q.laje = true;
    if (out.quebra && !solida) q.quebra = out.quebra;   // js/quebraveis.js: só o que não segura nada
    q[casca ? 'casca' : 'recheio'] = true;
    out[out.grupo].push(q);
    return q;
  };
  const caixa = (x0, x1, y0, y1, z0, z1, cor) => poe(x0, x1, y0, y1, z0, z1, cor, true, false);
  const bala = (x0, x1, y0, y1, z0, z1, cor) => poe(x0, x1, y0, y1, z0, z1, cor, true, true);
  const laje = (x0, x1, y0, y1, z0, z1, cor) => poe(x0, x1, y0, y1, z0, z1, cor, false, false);
  const cx = (x, y, z, w, h, d, cor) => laje(x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, cor);   // pousada em y
  const bx = (x, y, z, w, h, d, cor) => bala(x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, cor);
  /* o volume de um móvel cheio (estante com mercadoria, tambor): segura a bala e o corpo e não se
     desenha. `soBala` é o que o corpo atravessa: a cadeira, que enfiada debaixo da mesa só prenderia quem
     anda pela sala, e as fiadas de cima da lenha (o corpo já para na de baixo) */
  const envolve = (x0, x1, y0, y1, z0, z1) => { const q = caixa(x0, x1, y0, y1, z0, z1, 0); q.oculta = true; return q; };
  const soBala = (x0, x1, y0, y1, z0, z1) => { const q = bala(x0, x1, y0, y1, z0, z1, 0); q.oculta = true; return q; };
  const sub = (x, z, frente = 'S', dy = 0) => { const [c, s] = GIRO[frente]; return kitDe((lx, lz) => mapa(x + lx * c + lz * s, z - lx * s + lz * c), (c !== 0) === emPe, py + dy, out); };
  return { caixa, bala, laje, cx, bx, envolve, soBala, sub, mapa, out };
}
/* o kit de uma parada: casca e recheio vão para a lista de peças dela (o recheio marcado) */
export const kitDaMobilia = (mundo, emPe, py, pecas) => kitDe(mundo, emPe, py, { grupo: 'recheio', casca: pecas, recheio: pecas });
/* o que só se desenha de perto: o recheio e, da casca, o enfeite que não segura nada (moldura, tora,
   veneziana, forro). `longe` é o que faz silhueta sem ser sólido: antena, caixa-d'água, bandeira */
export const dePerto = p => !p.oculta && !!(p.recheio || (p.casca && !p.solida && !p.longe));

/* O QUE QUEBRA (js/quebraveis.js): as peças de UM objeto levam o MESMO marcador (a regra é a de
   js/mobilia-cidade.js). A peça que `firmarSoltas` (js/paradas.js) faz segurar bala o cliente descarta */
const quebra = (k, tipo, f) => { const o = k.out, antes = o.quebra; o.quebra = { tipo }; try { f(); } finally { o.quebra = antes; } };
const LATA = [0xa3302a, 0xd9a520, 0x3f6d8c, 0x4f7f3a, 0xe6e0d2, 0x7b4a8c, 0xc96a24];
const PAU = 0x6b4a34, PAU_ESCURO = 0x3b2a20, PAU_CLARO = 0xa3764a, INOX = 0xb9bcc0, PRETO = 0x17181a, BRANCO = 0xe4e2da;
const M = {
  estante(k, L, alt, prof, tabuas, porFila, cores = LATA, cor = PAU, a0 = 0.22) {
    k.laje(-L / 2, L / 2, 0, alt, 0, 0.04, cor); k.envolve(-L / 2, L / 2, 0, alt, 0, prof); for (const s of [-1, 1]) k.laje(s * L / 2 - 0.03, s * L / 2 + 0.03, 0, alt, 0, prof, cor);
    const passo = (alt - 0.1) / tabuas;
    for (let i = 0; i < tabuas; i++) { const y = 0.1 + i * passo; k.laje(-L / 2, L / 2, y - 0.04, y, 0.02, prof, cor);
      for (let j = 0; j < porFila; j++) { const u = -L / 2 + 0.06 + (L - 0.12) * (j + 0.5) / porFila, q = (i * 7 + j * 5 + i * j * 3) % 11; if (q === 10) continue; const w = (L - 0.12) / porFila * 0.86, h = Math.min(passo - 0.1, a0 + 0.02 * (q % 4)); k.laje(u - w / 2, u + w / 2, y, y + h, 0.07, prof - 0.05, cores[(i * 3 + j) % cores.length]); } }
  },
  /* o que fica quando o vidro quebra (js/quebraveis.js): o fundo escuro, as prateleiras e a mercadoria, dentro da espessura do
     vidro inteiro, que os tapa (`atras`: test/faces-coladas cobra que apareçam sem ele). Sem isso sobrava a caixa lisa do corpo. `porFila` 0: só as prateleiras (a porta da loja já tem as latas, que ficam) */
  porDentro(k, x0, x1, y0, y1, z, filas, porFila, passo = (y1 - y0) / filas, fundo = 0x1d2226) { k.laje(x0, x1, y0, y1, z, z + 0.003, fundo).atras = true; const w = (x1 - x0) / porFila;
    for (let i = 0; i < filas; i++) { const y = y0 + i * passo; k.laje(x0, x1, y, y + 0.02, z, z + 0.01, INOX).atras = true;
      for (let j = 0; j < porFila; j++) { const q = (i * 5 + j * 3 + i * j) % 7; if (q === 6) continue; k.laje(x0 + w * (j + 0.14), x0 + w * (j + 0.86), y + 0.02, y + 0.02 + passo * (0.5 + 0.05 * q), z, z + 0.007, LATA[(i * 3 + j * 2) % 7]).atras = true; } } },
  geladeiraDeLoja(k, portas, cor = 0x2b2f33) { const L = portas * 0.8; k.caixa(-L / 2, L / 2, 0, 2.15, 0, 0.6, cor); k.laje(-L / 2, L / 2, 1.88, 2.12, 0.6, 0.64, 0xa3302a);
    for (let i = 0; i < portas; i++) { const a = -L / 2 + i * 0.8; M.porDentro(k, a + 0.08, a + 0.72, 0.18, 1.82, 0.6, 4, 0, 0.42); quebra(k, 'vidro', () => { k.laje(a + 0.04, a + 0.76, 0.12, 1.84, 0.6, 0.62, 0xbfe0ea).vidro = true; for (let j = 0; j < 4; j++) k.laje(a + 0.1, a + 0.7, 0.2 + j * 0.42, 0.45 + j * 0.42, 0.62, 0.63, LATA[(i * 2 + j * 3) % 7]); }); k.laje(a + 0.7, a + 0.74, 0.8, 1.2, 0.62, 0.67, INOX); } },
  freezer(k, w = 1.4, d = 1.4, h = 1.1) { k.caixa(-w / 2, w / 2, 0, h - 0.1, -d / 2, d / 2, BRANCO); k.laje(-w / 2 - 0.01, w / 2 + 0.01, h * 0.45, h * 0.62, -d / 2 - 0.01, d / 2 + 0.01, 0x3f6d8c); k.laje(-w / 2 - 0.02, w / 2 + 0.02, h - 0.1, h - 0.04, -d / 2 - 0.02, d / 2 + 0.02, 0x4a4d50); k.laje(-w / 2 + 0.1, w / 2 - 0.1, h - 0.04, h - 0.035, -d / 2 + 0.1, d / 2 - 0.1, 0x1d2226).atras = true; for (let i = 0; i < 6; i++) { const a = (w - 0.24) / 2, b = (d - 0.24) / 3, x = -w / 2 + 0.12 + (i % 2) * a, z = -d / 2 + 0.12 + (i / 2 | 0) * b; k.laje(x + 0.02, x + a - 0.02, h - 0.04, h - 0.02 + 0.002 * (i % 4), z + 0.02, z + b - 0.02, LATA[(i * 2) % 7]).atras = true; } quebra(k, 'vidro', () => { k.laje(-w / 2 + 0.08, w / 2 - 0.08, h - 0.04, h, -d / 2 + 0.08, d / 2 - 0.08, 0xa9d3e2).vidro = true; }); },
  cadeira(k, cor, alto = 0.86) { k.soBala(-0.2, 0.2, 0, 0.47, -0.2, 0.2).cadeira = true; k.bx(0, 0.52, -0.19, 0.4, alto - 0.52, 0.035, cor); k.cx(0, 0.43, 0, 0.4, 0.04, 0.4, cor); for (const x of [-0.17, 0.17]) k.cx(x, 0, 0, 0.035, 0.43, 0.36, cor); },   // assento e as laterais fechadas: um volume
  sofa(k, L, cor, claro) { k.caixa(-L / 2, L / 2, 0.1, 0.42, 0.04, 0.88, cor); k.caixa(-L / 2, L / 2, 0.42, 0.84, 0.04, 0.26, cor); for (const s of [-1, 1]) k.bala(s * (L / 2 - 0.09) - 0.09, s * (L / 2 - 0.09) + 0.09, 0.42, 0.62, 0.1, 0.88, cor); const n = Math.round(L / 0.8); for (let i = 0; i < n; i++) { const a = -L / 2 + 0.2 + (L - 0.4) * i / n; k.laje(a + 0.02, a + (L - 0.4) / n - 0.02, 0.42, 0.53, 0.28, 0.86, claro); } },
  cama(k, L, comp, coberta) { k.bala(-L / 2 - 0.04, L / 2 + 0.04, 0, 1.0, 0, 0.07, PAU_ESCURO); k.caixa(-L / 2, L / 2, 0.12, 0.34, 0.07, comp, PAU); k.bala(-L / 2 + 0.03, L / 2 - 0.03, 0.34, 0.54, 0.09, comp - 0.03, BRANCO); k.laje(-L / 2 + 0.02, L / 2 - 0.02, 0.3, 0.57, 0.75, comp - 0.01, coberta); const n = L > 1.2 ? 2 : 1; for (let i = 0; i < n; i++) { const c = n === 1 ? 0 : (i ? 1 : -1) * L / 4; k.cx(c, 0.54, 0.36, L / n * 0.8, 0.11, 0.38, 0xf2efe6); /* 11 cm: a 12 cm exatos do colchão o travesseiro decidia pelo último bit */ } },
  guardaRoupa(k, L, cor = PAU_CLARO) { k.caixa(-L / 2, L / 2, 0, 2.05, 0, 0.55, cor); for (let i = 0; i < 2; i++) { k.laje(-L / 2 + 0.04 + i * L / 2, -0.02 + i * (L / 2 - 0.02), 0.12, 1.98, 0.55, 0.57, 0xb98a5c); k.laje(i ? 0.05 : -0.09, i ? 0.09 : -0.05, 0.9, 1.15, 0.57, 0.6, INOX); } },
  pia(k, L, cor = 0xd6d0c2) { k.caixa(-L / 2, L / 2, 0, 0.84, 0, 0.55, cor); k.laje(-L / 2 - 0.02, L / 2 + 0.02, 0.84, 0.9, 0, 0.58, 0x6c6b66); k.laje(-0.3, 0.3, 0.895, 0.905, 0.12, 0.46, 0x35383b); k.laje(-0.02, 0.02, 0.9, 1.14, 0.04, 0.08, INOX); k.laje(-0.02, 0.02, 1.1, 1.14, 0.04, 0.24, INOX); for (let i = 0; i < Math.round(L / 0.5); i++) k.laje(-L / 2 + 0.03 + i * 0.5, -L / 2 + 0.47 + i * 0.5, 0.1, 0.78, 0.55, 0.565, 0xefe9dc); k.laje(-L / 2, L / 2, 1.5, 2.1, 0, 0.3, 0xefe9dc); },
  fogao(k) { k.caixa(-0.3, 0.3, 0, 0.88, 0, 0.55, BRANCO); k.laje(-0.29, 0.29, 0.88, 0.9, 0.02, 0.53, PRETO); for (const x of [-0.14, 0.14]) for (const z of [0.15, 0.4]) k.cx(x, 0.9, z, 0.17, 0.025, 0.17, 0x4a4d50); k.laje(-0.22, 0.22, 0.2, 0.62, 0.55, 0.565, 0x22262a); k.cx(-0.14, 0.92, 0.15, 0.22, 0.13, 0.22, 0xa3302a); },
  geladeira(k, cor = 0xdfe3e4) { k.caixa(-0.33, 0.33, 0.04, 1.7, 0, 0.6, cor); k.laje(-0.33, 0.33, 1.2, 1.215, 0.6, 0.605, 0x8b8f92); k.laje(-0.28, -0.25, 0.75, 1.1, 0.6, 0.64, INOX); k.laje(-0.28, -0.25, 1.3, 1.5, 0.6, 0.64, INOX); },
  tv(k, L, y) { quebra(k, 'tv', () => { k.laje(-L / 2, L / 2, y, y + L * 0.58, 0.02, 0.08, PRETO); k.laje(-L / 2 + 0.04, L / 2 - 0.04, y + 0.04, y + L * 0.58 - 0.04, 0.08, 0.085, 0x5fa0c8).tela = true; k.laje(-L / 2 + 0.04, L / 2 - 0.04, y + 0.04, y + L * 0.2, 0.085, 0.088, 0x4f9a44).tela = true; }); },
  quadro(k, w, h, y, cor, moldura = PAU_ESCURO) { k.laje(-w / 2, w / 2, y, y + h, 0, 0.045, moldura); k.laje(-w / 2 + 0.05, w / 2 - 0.05, y + 0.05, y + h - 0.05, 0.045, 0.05, cor); },
  mesa(k, w, d, cor = PAU, cadeiras = [], corCad = PAU_CLARO) { k.caixa(-w / 2, w / 2, 0.7, 0.76, -d / 2, d / 2, cor);   // o tampo segura o corpo; por baixo dele a bala passa
     for (const x of [-1, 1]) for (const z of [-1, 1]) k.cx(x * (w / 2 - 0.07), 0, z * (d / 2 - 0.07), 0.07, 0.7, 0.07, cor); for (const [x, z, f] of cadeiras) M.cadeira(k.sub(x, z, f), corCad, 0.95); },
  registradora(k) { k.cx(0, 0, 0, 0.42, 0.16, 0.4, 0x3a3d40); k.cx(0, 0.16, -0.06, 0.34, 0.22, 0.12, 0x22262a); k.cx(0, 0.2, 0.005, 0.28, 0.14, 0.01, 0x8fd8a0); },
  /* moldura de vão numa parede de espessura e, centrada em z = 0; o vão vai de y0 a y1 */
  moldura(k, L, y0, y1, e, cor, soleira = false) { const t = 0.09, f = e / 2 + 0.035, g = 0.012; L -= 2 * g; y1 -= g; if (soleira) y0 += g; for (const s of [-1, 1]) k.laje(s * L / 2 - (s > 0 ? 0 : t), s * L / 2 + (s > 0 ? t : 0), y0, y1, -f, f, cor); k.laje(-L / 2 - t, L / 2 + t, y1, y1 + t, -f, f, cor); if (soleira) k.laje(-L / 2 - t - 0.04, L / 2 + t + 0.04, y0 - t, y0, -f - 0.05, f + 0.05, cor); },
  veneziana(k, L, y0, y1, e, cor) { for (const s of [-1, 1]) { const a = s * (L / 2 + 0.09), b = a + s * L * 0.46; k.laje(Math.min(a, b), Math.max(a, b), y0, y1, e / 2 + 0.01, e / 2 + 0.05, cor); for (let i = 0; i < 3; i++) k.laje(Math.min(a, b) + 0.05, Math.max(a, b) - 0.05, y0 + 0.08 + i * (y1 - y0) / 3, y0 + (i + 1) * (y1 - y0) / 3 - 0.06, e / 2 + 0.05, e / 2 + 0.062, 0x2f4a3c); } },
};
const AMARELO = 0xd9a520, FORRO = 0xe6e1d4;
const forro = (k, x0, x1, z0, z1, alto) => k.laje(x0 + 0.23, x1 - 0.23, alto - 0.05, alto, z0 + 0.23, z1 - 0.23, FORRO, false);
const tambor = (k, x, z, y, cor) => { k.envolve(x - 0.29, x + 0.29, y, y + 0.88, z - 0.29, z + 0.29); k.laje(x - 0.29, x + 0.29, y, y + 0.88, z - 0.19, z + 0.19, cor); k.laje(x - 0.19, x + 0.19, y, y + 0.88, z - 0.29, z + 0.29, cor); k.laje(x - 0.25, x + 0.25, y + 0.28, y + 0.33, z - 0.25, z + 0.25, 0x35383b); };
const CASA_FORA = (x, i) => { const f = i % 2 ? -1 : 1, z0 = i === 1 ? -11 : -9; return { f, z0, z1: z0 + 8, X: v => x + v * f }; };
export function casa(k, x, i) { const { f, z0, z1, X } = CASA_FORA(x, i), { out } = k, e = 0.22, B = BRANCO, P = 0.08; out.grupo = 'casca'; forro(k, x - 5, x + 5, z0, z1, 2.8);
  for (const [c, l] of [[-2.8, 1.8], [3.2, 1.5]]) { M.moldura(k.sub(X(c), z1), l, 0.95, 2, e, B, true); if (c > 0 || l < 1.9) M.veneziana(k.sub(X(c), z1), l * 0.9, 0.95, 2, e, [0x4d6f73, 0x7a4b3c, 0x5c6b4a][i]); } M.moldura(k.sub(X(0.4), z1), 1.3, P, 2.15, e, B); M.moldura(k.sub(X(-2.6), z0, 'N'), 1.6, 0.95, 2, e, B, true); M.moldura(k.sub(X(2.6), z0, 'N'), 1.1, P, 2.15, e, B);
  M.moldura(k.sub(x - 4.89, z0 + 5, 'O'), 1.6, 0.95, 2, e, B, true); M.moldura(k.sub(x + 4.89, z0 + 3, 'L'), 1.6, 0.95, 2, e, B, true); M.moldura(k.sub(X(1.7), z0 + 5.4, 'L'), 1.1, P, 2.15, 0.16, B);
  out.grupo = 'recheio'; k.bala(X(0.98) - 0.03, X(0.98) + 0.03, P, 2.1, z1 - 1.35, z1 - 0.12, 0x7a4a2a);   // a folha da porta, aberta
  const s = k.sub(0, 0, 'S', P), E = f > 0 ? 'L' : 'O', D = f > 0 ? 'O' : 'L', par = v => X(v);                                     // E: encostado na parede de fora da sala
  M.sofa(s.sub(par(-4.76), z1 - 1.55, E), 2.1, [0x4d5f73, 0x7a4b3c, 0x5c6b4a][i], [0x6d8094, 0x9a6452, 0x7a8a64][i]); M.sofa(s.sub(par(-1.2), z0 + 5.2, 'N'), 0.9, [0x8d5a3a, 0x3f6d6a, 0x8a6a3a][i], 0xc9a26a); s.laje(par(-3.4) - 0.9, par(-3.4) + 0.9, 0, 0.015, z1 - 2.7, z1 - 0.5, [0x8d3a2a, 0x3f5f73, 0xb08a3c][i], false); s.laje(par(-3.4) - 0.7, par(-3.4) + 0.7, 0.015, 0.02, z1 - 2.5, z1 - 0.7, 0xd8c8a0, false);
  s.caixa(par(-3.3) - 0.3, par(-3.3) + 0.3, 0.36, 0.41, z1 - 2.1, z1 - 1.1, PAU_CLARO); for (const z of [-0.4, 0.4]) s.cx(par(-3.3), 0, z1 - 1.6 + z, 0.5, 0.36, 0.06, PAU_CLARO); const r = s.sub(par(1.6), z1 - 1.3, D); r.caixa(-0.75, 0.75, 0, 0.5, 0, 0.4, PAU_ESCURO); r.laje(-0.7, 0.7, 0.08, 0.42, 0.4, 0.415, PAU); M.tv(r.sub(0, 0.1), 1.05, 0.56);
  M.pia(s.sub(par(-3.75), z0 + 0.13), 1.5, [0xb9c4c0, 0xd6c8b0, 0xc4b8c0][i]); M.fogao(s.sub(par(-0.95), z0 + 0.13)); M.geladeira(s.sub(par(-0.2), z0 + 0.13)); M.mesa(s.sub(par(-2.7), z0 + 2.5), 1.3, 0.8, PAU, [[-0.35, -0.62, 'S'], [0.35, -0.62, 'S'], [-0.35, 0.62, 'N'], [0.35, 0.62, 'N']]); s.cx(par(-2.7), 0.76, z0 + 2.5, 0.3, 0.1, 0.3, 0xc96a24); for (const z of [-0.2, 0.2]) quebra(s, 'prato', () => s.cx(par(-3.1), 0.76, z0 + 2.5 + z, 0.22, 0.02, 0.22, BRANCO));
  M.quadro(s.sub(par(1.62), z0 + 3.4, D), 1.0, 0.7, 1.35, [0x5f8aa0, 0xc9a24a, 0x7a9a6a][i]); M.quadro(s.sub(par(-4.78), z0 + 2.8, E), 0.5, 0.6, 1.45, [0xc9a24a, 0x7a9a6a, 0x5f8aa0][i]);
  M.cama(s.sub(par(4.76) - 0, z0 + 1.35 + 4.2, D), 1.4, 2.0, [0x8d3a2a, 0x3f6d8c, 0x6a4a7c][i]); M.guardaRoupa(s.sub(par(4.0), z0 + 0.13), 1.4); const c = s.sub(par(4.76), z0 + 4.45, D); c.caixa(-0.22, 0.22, 0, 0.5, 0, 0.4, PAU); quebra(c, 'lampada', () => { c.cx(0, 0.5, 0.2, 0.14, 0.16, 0.14, 0x5e5a53); c.cx(0, 0.66, 0.2, 0.26, 0.2, 0.26, 0xffe0a8).vidro = true; }); s.laje(par(2.9) - 0.6, par(2.9) + 0.6, 0, 0.015, z0 + 4.4, z0 + 6.4, [0x3f5f73, 0x8d3a2a, 0xb08a3c][i], false); quebra(s, 'espelho', () => { M.quadro(s.sub(par(1.8), z0 + 2.4, E), 0.5, 1.3, 0.6, 0xa8c6d0); const l = s.out[s.out.grupo]; l[l.length - 1].vidro = true; }); }
/* ---------- as paradas: casca (forro, molduras, piso) e recheio ---------- */
export function lojaDoPosto(k) { const { out } = k, V = 0x9a2f22; out.grupo = 'casca'; forro(k, 8, 20, -12, -4, 3.3); for (const [c, l, a, b, s] of [[10.6, 3.4, 0.7, 2.4, true], [14, 1.6, 0.08, 2.3, false], [17.4, 3.4, 0.7, 2.4, true]]) M.moldura(k.sub(c, -4), l, a, b, 0.22, V, s); M.moldura(k.sub(18.6, -12, 'N'), 1.2, 0.08, 2.15, 0.22, V); M.moldura(k.sub(8.11, -8, 'O'), 2, 1.1, 2.1, 0.22, V, true);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) k.laje(8.22 + i * 1.445, 8.22 + (i + 1) * 1.445, 0.08, 0.086, -11.78 + j * 1.51, -11.78 + (j + 1) * 1.51, 0x7c7872, false); out.grupo = 'recheio'; const s = k.sub(0, 0, 'S', 0.08);
  for (const lado of [-1, 1]) s.envolve(11.05, 16.55, 0.09, 1.32, lado > 0 ? -7.3 : -8.2, lado > 0 ? -7.0 : -7.9);   // a gôndola cheia
  for (const lado of [-1, 1]) for (let j = 0; j < 3; j++) { const y = 0.12 + j * 0.45; s.laje(11.05, 16.55, y - 0.03, y, lado > 0 ? -7.3 : -8.2, lado > 0 ? -7.0 : -7.9, 0x6c6f74); for (let i = 0; i < 11; i++) { const x = 11.1 + i * 0.5; if ((i * 7 + j * 3) % 12 === 5) continue; s.laje(x, x + 0.42, y, y + 0.22 + 0.04 * ((i + j) % 3), lado > 0 ? -7.28 : -8.17, lado > 0 ? -7.05 : -7.93, LATA[(i * 3 + j * 2 + (lado > 0 ? 0 : 3)) % 7]); } }
  M.registradora(s.sub(10.2, -9.9, 'S', 1.04)); s.laje(11.2, 12.4, 1.04, 1.08, -10.2, -9.7, 0x2b2f33); for (let i = 0; i < 8; i++) s.laje(11.25 + (i % 4) * 0.29, 11.49 + (i % 4) * 0.29, 1.08, 1.2, -10.15 + 0.23 * (i / 4 | 0), -9.96 + 0.23 * (i / 4 | 0), LATA[i % 7]); for (let i = 0; i < 4; i++) s.laje(9.1 + i * 0.9, 9.8 + i * 0.9, 0.12, 0.9, -9.6, -9.585, 0x8a6244);
  M.quadro(s.sub(11.5, -11.88), 1.4, 0.9, 1.3, 0x3f6d8c, 0x2b2f33);   // acima do baú: a estante para antes dele, senão ninguém cabe ali
  M.estante(s.sub(9.4, -11.88), 1.9, 2.1, 0.32, 5, 8, [0xa3302a, 0xe6e0d2, 0x3f6d8c, AMARELO, 0x4f7f3a], 0x59626b, 0.17); M.geladeiraDeLoja(s.sub(15.4, -11.88), 5); const c = s.sub(19.85, -8.6, 'O'); c.caixa(-0.9, 0.9, 0, 0.9, 0, 0.55, 0x4a4d50); c.laje(-0.92, 0.92, 0.9, 0.95, 0, 0.58, 0xd8d4c8); c.cx(-0.45, 0.95, 0.27, 0.5, 0.55, 0.42, 0x2b2f33); c.cx(-0.45, 1.05, 0.49, 0.3, 0.16, 0.02, 0xffb040); for (let i = 0; i < 4; i++) quebra(c, 'copo', () => c.cx(0.15 + (i % 2) * 0.14, 0.95 + 0.14 * (i / 2 | 0), 0.3, 0.1, 0.13, 0.1, BRANCO)); M.quadro(s.sub(19.79, -6, 'O'), 1.2, 0.9, 1.3, 0xd9a520, 0x2b2f33); M.quadro(s.sub(8.24, -5.6, 'L'), 0.9, 1.2, 1.1, 0x3f6d8c, 0x2b2f33); M.freezer(s.sub(19.2, -10.6), 0.9, 1.6, 1.0);
  const F = k.sub(0, -3.78); F.caixa(8.3, 9.5, 0, 1.5, 0, 0.7, BRANCO); M.porDentro(F, 8.38, 9.42, 0.53, 1.37, 0.7, 3, 7); quebra(F, 'vidro', () => { F.laje(8.35, 9.45, 0.5, 1.4, 0.7, 0.715, 0x9fd0e6).vidro = true; }); F.laje(8.35, 9.45, 0.12, 0.42, 0.7, 0.715, 0x3f6d8c); for (let i = 0; i < 6; i++) tambor({ laje: (a, b, c, d, e, f, g) => F.laje(a, b, c * 0.62, d * 0.62, e, f, g), envolve: (a, b, c, d, e, f) => F.envolve(a, b, c * 0.62, d * 0.62, e, f) }, 19.1 + (i % 2) * 0.6, 0.35 + 0 * i, (i / 2 | 0) * 0.92, 0x5f7f8c); }
export function lanchonete(k) { const { out } = k, A = 0x2f7f86, R = 0x9a2f22; out.grupo = 'casca'; forro(k, -8, 8, -11, -3, 3.1); for (const [c, l, a, b, s] of [[-5, 4.4, 0.85, 2.3, true], [0, 1.7, 0.08, 2.3, false], [5, 4.4, 0.85, 2.3, true]]) M.moldura(k.sub(c, -3), l, a, b, 0.22, A, s); M.moldura(k.sub(-6.4, -11, 'N'), 1.2, 0.08, 2.15, 0.22, A); for (const [x, f] of [[-7.89, 'O'], [7.89, 'L']]) M.moldura(k.sub(x, -7, f), 3, 0.95, 2.2, 0.22, A, true);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) k.laje(-7.78 + i * 1.297, -7.78 + (i + 1) * 1.297, 0.08, 0.086, -7.6 + j * 1.46, -7.6 + (j + 1) * 1.46, 0xd8d0bc, false); for (const [a, b] of [[-5.6, 7.78]]) for (let j = 0; j < 4; j++) k.laje(a, b, 1.1 + j * 0.45, 1.115 + j * 0.45, -10.89, -10.885, 0xb9b6ae, false); out.grupo = 'recheio'; const s = k.sub(0, 0, 'S', 0.08);
  for (const x of [-6, -3.4, 3.4, 6]) { for (const [z, f] of [[-5.95, 'S'], [-3.45, 'N']]) { const b = s.sub(x, z, f); b.caixa(-0.55, 0.55, 0, 0.42, -0.2, 0.28, 0x6a2018); b.laje(-0.55, 0.55, 0.42, 0.5, -0.12, 0.28, R); if (f === 'S') b.caixa(-0.55, 0.55, 0.42, 1.05, -0.26, -0.12, R); } s.cx(x - 0.3, 0.68, -4.7, 0.12, 0.14, 0.12, INOX); quebra(s, 'garrafa', () => s.cx(x - 0.12, 0.68, -4.7, 0.07, 0.2, 0.07, 0xb3261e)); quebra(s, 'garrafa', () => s.cx(x - 0.02, 0.68, -4.7, 0.07, 0.2, 0.07, AMARELO)); quebra(s, 'prato', () => s.cx(x + 0.25, 0.68, -4.45, 0.26, 0.02, 0.26, BRANCO)); }
  const c = s.sub(2, -10.88); c.caixa(-4, -1.6, 0, 0.9, 0, 0.65, INOX); c.laje(-3.95, -1.65, 0.9, 0.93, 0.05, 0.6, PRETO); for (let i = 0; i < 5; i++) c.cx(-3.6 + i * 0.42, 0.93, 0.32, 0.2, 0.04, 0.2, 0x6a3a22); c.caixa(-4, -1.6, 1.75, 2.15, 0, 0.75, 0x9a9da0); c.laje(-3.2, -2.4, 2.15, 2.95, 0, 0.45, 0x9a9da0); c.caixa(-1.5, 0.2, 0, 0.9, 0, 0.65, 0xb9bcc0); c.laje(-1.52, 0.22, 0.9, 0.95, 0, 0.68, 0xd8d4c8); c.cx(-1.0, 0.95, 0.3, 0.5, 0.5, 0.4, 0x2b2f33); c.cx(-1.0, 1.05, 0.51, 0.32, 0.12, 0.02, 0xffb040); c.cx(-0.2, 0.95, 0.3, 0.36, 0.42, 0.3, 0xd9a520); M.geladeira(c.sub(0.65, 0), 0xc9d2d6); M.geladeiraDeLoja(c.sub(2.4, 0), 3, 0x1d5b61);
  for (let i = 0; i < 3; i++) { const q = c.sub(-2.6 + i * 2.1, 0.01, 'S', 0); if (i) { q.laje(-0.95, 0.95, 2.24, 2.9, 0, 0.04, 0x22302a); q.laje(-0.75, 0.3, 2.72, 2.8, 0.04, 0.045, 0xffd98a); for (let j = 0; j < 4; j++) { q.laje(-0.8, 0.1 + 0.12 * (j % 2), 2.32 + j * 0.09, 2.36 + j * 0.09, 0.04, 0.045, 0xe6e0d2); q.laje(0.5, 0.8, 2.32 + j * 0.09, 2.36 + j * 0.09, 0.04, 0.045, 0xffd98a); } } }
  M.registradora(s.sub(-3.9, -8.3, 'S', 1.08)); for (let i = 0; i < 5; i++) { quebra(s, 'prato', () => { s.cx(-2.4 + i * 1.7, 1.08, -8.35, 0.24, 0.02, 0.24, BRANCO); if (i % 2) s.cx(-2.4 + i * 1.7, 1.1, -8.35, 0.15, 0.1, 0.15, 0xc98a3c); }); if (!(i % 2)) quebra(s, 'copo', () => s.cx(-2.1 + i * 1.7, 1.08, -8.3, 0.09, 0.11, 0.09, BRANCO)); } s.caixa(4.9, 5.7, 1.08, 1.5, -8.55, -8.1, 0xa9d3e2); s.laje(4.88, 5.72, 1.5, 1.54, -8.57, -8.08, INOX); for (let i = 0; i < 3; i++) s.cx(5.05 + i * 0.25, 1.1, -8.09, 0.18, 0.12, 0.02, 0xc98a3c); const J = s.sub(-7.87, -9.6, 'L'); J.caixa(-0.45, 0.45, 0, 1.5, 0, 0.5, 0x6a2a3c); J.laje(-0.36, 0.36, 0.75, 1.38, 0.5, 0.52, 0xffc766); J.laje(-0.36, 0.36, 0.16, 0.62, 0.5, 0.52, 0x2b2f33); M.quadro(s.sub(-7.79, -4.2, 'L'), 0.9, 1.2, 1.2, 0xd9a520, 0x2b2f33); M.quadro(s.sub(7.79, -4.2, 'O'), 0.9, 1.2, 1.2, 0x3f6d8c, 0x2b2f33); }
export function oficina(k) { const { out } = k, L = 0xc07a22; out.grupo = 'casca'; forro(k, -9, 7, -13, -3, 4.4); M.moldura(k.sub(-5.8, -3), 4.4, 0.08, 3.4, 0.22, L); M.moldura(k.sub(-0.2, -3), 4.4, 0.08, 3.4, 0.22, L); M.moldura(k.sub(4.8, -3), 1.3, 0.08, 2.15, 0.22, L); M.moldura(k.sub(-5.5, -13, 'N'), 2, 1.4, 2.4, 0.22, 0x4a4d50, true); M.moldura(k.sub(-8.89, -8, 'O'), 3, 1.4, 2.6, 0.22, 0x4a4d50, true); for (const x of [-8.1, -3.5]) k.laje(x - 0.05, x + 0.05, 0.08, 0.09, -12, -3.4, AMARELO, false); out.grupo = 'recheio'; const s = k.sub(0, 0, 'S', 0.08);
  const p = s.sub(-1.4, -12.88); p.laje(-1.5, 1.5, 1.15, 2.35, 0, 0.04, 0x2f5a73); [[-1.3, 0.1, 0.5], [-1.1, 0.06, 0.42], [-0.9, 0.16, 0.3], [-0.6, 0.07, 0.55], [-0.4, 0.07, 0.48], [-0.2, 0.07, 0.4], [0.05, 0.22, 0.22], [0.4, 0.3, 0.12], [0.8, 0.1, 0.6], [1.1, 0.24, 0.3], [1.35, 0.06, 0.5]].forEach(([x, w, h], i) => p.laje(x - w / 2, x + w / 2, 2.2 - h, 2.2, 0.04, 0.08, i % 3 === 0 ? 0xb3261e : INOX)); p.caixa(-0.6, 0.6, 0, 0.9, 0, 0.5, 0xb3261e); for (let i = 0; i < 4; i++) p.laje(-0.55, 0.55, 0.08 + i * 0.2, 0.25 + i * 0.2, 0.5, 0.515, 0x8d1f18);
  M.estante(s.sub(-8.75, -4.6, 'L'), 2.2, 2.0, 0.4, 4, 7, [0x2b2f33, AMARELO, 0x3f6d8c, 0xb3261e], 0x59626b, 0.22); quebra(s, 'lata', () => s.cx(-7.6, 0.95, -12.45, 0.3, 0.24, 0.24, 0x3f6d8c)); s.cx(-6.2, 0.95, -12.4, 0.5, 0.18, 0.3, INOX); quebra(s, 'lata', () => s.cx(-5.2, 0.95, -12.45, 0.12, 0.26, 0.12, AMARELO)); s.cx(-4.6, 0.95, -12.4, 0.36, 0.3, 0.3, 0x6c6b66); for (const [x, z, c] of [[2.4, -8.6, 0x3a5a73], [2.4, -7.9, 0x8a3a2a]]) tambor(s, x, z, 0, c);
  /* a garagem da direita é a de pintar (js/oficina.js): vazia, com o lugar do carro riscado no chão e as latas de tinta rente às paredes */
  for (const x of [-1.75, 1.35]) k.laje(x - 0.05, x + 0.05, 0.08, 0.09, -11.2, -3.4, 0xe8e4d8, false); k.laje(-1.75, 1.35, 0.08, 0.09, -11.25, -11.15, 0xe8e4d8, false); for (let i = 0; i < 5; i++) quebra(s, 'tinta', () => s.cx(-2.35 + i * 0.27, 0.9, -12.62, 0.2, 0.24, 0.2, [0x1f7a46, 0x6a35b5, 0xe2601c, 0x2a6de8, 0xe0a21a][i]));
  const o = s.sub(5.1, -9.1); M.cadeira(o.sub(0, -1.1), 0x2b2f33, 1.0); quebra(o, 'tv', () => { o.cx(-0.6, 0.7, 0, 0.4, 0.34, 0.1, 0x2b2f33); o.cx(-0.6, 0.74, -0.055, 0.34, 0.25, 0.01, 0x8fc4d8).tela = true; }); o.cx(0.3, 0.7, 0.05, 0.3, 0.03, 0.4, BRANCO); s.caixa(6.2, 6.85, 0, 1.35, -7.3, -6.8, 0x59626b); for (let i = 0; i < 3; i++) s.laje(6.18, 6.2, 0.1 + i * 0.42, 0.46 + i * 0.42, -7.26, -6.84, 0x7d868e); M.quadro(s.sub(6.79, -9, 'O'), 1.2, 0.85, 1.3, 0xe6dcc0, 0x2b2f33); M.sofa(s.sub(3.05, -7, 'L'), 1.4, 0x3a3f45, 0x4c535a); }

/* ---------- a cabana (js/paredes.js, pecasCabana): centro no meio da sala, porta em +z ----------
   As paredes sólidas e os vãos são de lá; aqui entram as toras, as molduras, as
   venezianas, a varanda e o recheio. O meio da sala (0, 0) fica livre: é o item.
   `paredes` são as peças sólidas de tábua, já no mundo, para as toras seguirem os vãos. */
export const JANELA_DA_CABANA = Object.freeze({ Y0: 1.05, Y1: 1.95, LADO: 0.5, FRENTE: 0.45 });
export function cabana(k, W, D, H, y, paredes, aoPe = { y: 0, desce: 0 }) {
  const { out } = k, a = W / 2, b = D / 2, J = JANELA_DA_CABANA, TORA = 0x6b4a2e, VERDE = 0x3f5f4a, piso = 0.22;
  out.grupo = 'casca';
  // toras: um sulco escuro a cada 45 cm, nos dois lados de cada pano de parede
  for (const p of paredes) for (let i = 1; i <= 5; i++) {
    const h = y + 0.15 + i * H / 6;
    if (h < p.y - p.h / 2 + 0.03 || h > p.y + p.h / 2 - 0.03) continue;
    const fino = p.w < p.d;
    out.casca.push({ w: p.w + (fino ? 0.024 : 0), h: 0.05, d: p.d + (fino ? 0 : 0.024), x: p.x, y: h, z: p.z, cor: TORA, solida: false });
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.bala(x * a - 0.17, x * a + 0.17, 0, 0.18 + H, z * b - 0.17, z * b + 0.17, 0x5a3d26);   // esquinas
  M.moldura(k.sub(a, 0, 'L'), 2 * J.LADO, J.Y0, J.Y1, 0.26, 0x54402c, true); M.veneziana(k.sub(a, 0, 'L'), 2 * J.LADO * 0.92, J.Y0, J.Y1, 0.26, VERDE);
  const xf = -(1.2 + (W - 1.2) / 2) / 2;
  M.moldura(k.sub(xf, b), 2 * J.FRENTE, J.Y0, J.Y1, 0.26, 0x54402c, true); M.veneziana(k.sub(xf, b), 2 * J.FRENTE * 0.9, J.Y0, J.Y1, 0.26, VERDE);
  M.moldura(k.sub(0, b), 1.2, piso, H - 0.175, 0.26, 0x54402c);
  // varanda: tablado (o piso é de js/paredes.js, `pisosDaCabana`), dois esteios e a cobertura, que não segura o corpo
  k.bala(-1.45, 1.45, -0.25, 0.2, b + 0.13, b + 1.45, 0x7a5530);
  for (let i = 0; i < 5; i++) k.laje(-1.45, 1.45, 0.2, 0.205, b + 0.25 + i * 0.26, b + 0.27 + i * 0.26, 0x54402c);
  out.grupo = 'recheio';
  for (const x of [-1.32, 1.32]) k.caixa(x - 0.07, x + 0.07, 0.2, 2.62, b + 1.25, b + 1.39, 0x5a3d26);
  k.bala(-1.55, 1.55, 2.62, 2.7, b + 0.13, b + 1.5, 0x7a3a26);
  // lenha empilhada por fora, na parede da esquerda, no chão dali (`aoPe`); a fiada de baixo desce até o ponto mais baixo
  const lenha = (s, n, comp, desce = 0) => { for (let l = 0; l < 3; l++) { const meia = (n - 1 - l) * 0.13 + 0.11, y0 = l ? l * 0.22 : -desce, y1 = l * 0.22 + 0.21; (l ? s.soBala : s.envolve)(-meia, meia, y0, y1, -comp / 2, comp / 2);
    for (let i = 0; i < n - l; i++) { const x = -((n - 1) * 0.13) + i * 0.26 + l * 0.13; s.laje(x - 0.11, x + 0.11, y0, y1, -comp / 2, comp / 2, (i + l) % 2 ? 0x8a6238 : 0x9a7044); } } };
  lenha(k.sub(-a - 0.5, -b * 0.4, 'L', aoPe.y), 5, 0.55, aoPe.desce);
  // dentro, sobre o assoalho
  const i = k.sub(0, 0, 'S', piso), A = a - 0.13, B = b - 0.13;
  i.laje(-A, A, 0, 0.012, -B, B, 0x7c5a3a);
  for (let t = 1; t < 7; t++) i.laje(-A, A, 0.012, 0.016, -B + t * 2 * B / 7 - 0.012, -B + t * 2 * B / 7 + 0.012, 0x54402c);
  i.laje(-A, A, H - 0.07, H - 0.06, -B, B, 0xa3835a);                               // forro de tábua clara
  M.cama(i.sub(-A + 0.55, -B), 1.0, 1.95, 0x8d3a2a);
  // lareira de pedra no fundo, debaixo da chaminé, com a lenha do lado
  const L = i.sub(Math.min(a * 0.56, A - 0.62), -B);
  L.caixa(-0.6, 0.6, 0, 1.05, 0, 0.55, 0x8b857a); L.laje(-0.36, 0.36, 0.08, 0.66, 0.55, 0.556, 0x141210); L.laje(-0.28, 0.28, 0.08, 0.2, 0.42, 0.56, 0xff8a2e);
  L.bala(-0.7, 0.7, 1.05, 1.13, 0, 0.62, PAU_ESCURO); L.bala(-0.4, 0.4, 1.13, H - 0.07, 0, 0.32, 0x7a756b);
  lenha(i.sub(Math.min(a * 0.56, A - 0.62) - 0.95, -B + 0.35), 3, 0.42);
  // mesa rústica e banco na frente, à direita da porta
  const m = i.sub(A - 0.6, B - 0.9, 'L');
  m.caixa(-0.5, 0.5, 0.7, 0.76, -0.35, 0.35, PAU); for (const s of [-1, 1]) m.bala(s * 0.4 - 0.04, s * 0.4 + 0.04, 0, 0.7, -0.3, 0.3, PAU_ESCURO);
  m.cx(0.15, 0.76, 0.05, 0.13, 0.24, 0.13, 0x2b2f33); m.cx(0.15, 0.82, 0.05, 0.09, 0.12, 0.14, 0xffd98a); m.cx(-0.2, 0.76, -0.1, 0.24, 0.03, 0.24, BRANCO);
  m.caixa(-0.45, 0.45, 0.4, 0.46, -0.78, -0.58, PAU_CLARO); for (const s of [-1, 1]) m.laje(s * 0.38 - 0.03, s * 0.38 + 0.03, 0, 0.4, -0.76, -0.6, PAU_ESCURO);
  // baú no pé da cama
  const t = i.sub(-A + 0.55, -B + 2.25, 'N');
  t.caixa(-0.45, 0.45, 0, 0.42, -0.25, 0.25, PAU); t.laje(-0.47, 0.47, 0.42, 0.5, -0.27, 0.27, PAU_ESCURO); t.laje(-0.05, 0.05, 0.28, 0.46, 0.25, 0.28, 0xc9a24a);
}

/* ---------- a ruína (js/paredes.js, pecasRuina): topo quebrado, tijolo à mostra, entulho, a coluna
   caída e o rastro de quem dormiu ali. `chaoEm(x, z)` é o relevo relativo ao pé da ruína. O ponto
   do item (x + 1, z + 1) fica livre ---------- */
export function ruina(k, alturas, chaoEm) {
  k.out.grupo = 'casca';
  const [a0, a1, a2, a3] = alturas, P = 0x9a958c, E = 0x6e6a63, C = 0xaaa59b, TJ = 0x8f5a48; const topo = (y, h) => y + h / 2;
  const h0 = topo(0.7, a0), h1 = topo(0.7, a1), h2 = topo(0.4, a2), h3 = topo(0.6, a3), g = (x, z) => chaoEm(x, z);
  [[-2.0, 0.9, 0.95], [-1.1, 0.8, 0.5], [-0.35, 0.6, 0.85], [1.1, 0.7, 0.62]].forEach(([x, w, h], i) => k.caixa(x - w / 2, x + w / 2, h0, h0 + h, -2.21, -1.79, i % 2 ? P : C));
  [[-1.5, 0.8, 0.7], [-0.7, 0.75, 1.0], [0.1, 0.7, 0.45], [1.6, 0.6, 0.55]].forEach(([z, d, h], i) => k.caixa(-2.41, -1.99, h1, h1 + h, z - d / 2, z + d / 2, i % 2 ? C : P));
  k.caixa(0.05, 0.75, h2, h2 + 0.4, 1.59, 2.01, P); k.caixa(1.35, 1.95, h2, h2 + 0.22, 1.6, 2.0, E); k.caixa(-2.4, -1.8, h3, h3 + 0.24, 1.62, 2.18, C);
  for (const [x, y, w, h] of [[-1.6, 0.75, 0.7, 0.42], [-0.2, 0.4, 0.55, 0.3], [0.9, 0.95, 0.8, 0.24], [-0.9, 1.15, 0.42, 0.26]]) if (y + h < h0) for (let i = 0; i < 2; i++) k.laje(x - w / 2 + 0.06 * i, x + w / 2 - 0.05 * i, y + i * h / 2, y + (i + 0.92) * h / 2, -1.79, -1.775, i ? 0xa06a55 : TJ);
  for (const z of [-0.9, 0.5]) for (let i = 0; i < 2; i++) k.laje(-1.99, -1.975, 0.6 + 0.2 * i, 0.78 + 0.2 * i, z - 0.32 + 0.07 * i, z + 0.32 - 0.05 * i, i ? 0xa06a55 : TJ);
  k.bala(1.65, 2.55, 2.94, 3.14, 1.45, 2.35, C); { const y = g(2.1, 1.9); k.bala(1.7, 2.5, y - 0.05, y + 0.3, 1.5, 2.3, C); }                                                    // capitel e base do pilar
  [[-1.2, -1.1], [0.1, -1.0], [1.3, -0.9], [-0.7, 0.2], [0.7, 0.3], [-1.3, 1.1]].forEach(([x, z], i) => { const y = g(x, z); k.laje(x - 0.55, x + 0.55, y - 0.25, y + 0.05 + 0.02 * (i % 3), z - 0.5, z + 0.5, i % 2 ? 0x8b867c : 0x7d786f, false); });
  { const y = g(3.6, 0.2); k.caixa(3.3, 3.95, y - 0.1, y + 0.55, -1.3, 0.9, P); k.caixa(3.25, 3.9, y - 0.1, y + 0.5, 1.1, 1.75, C); k.caixa(3.42, 4.02, y - 0.1, y + 0.3, -2.0, -1.5, E); }
  [[-1.4, -1.35, 0.5, 0.3], [-0.6, -1.45, 0.34, 0.22], [1.5, -1.3, 0.62, 0.36], [-1.5, 0.7, 0.42, 0.3], [-0.55, 2.7, 0.55, 0.32], [-2.9, -0.6, 0.6, 0.38], [-3.1, 0.5, 0.36, 0.24], [2.9, -2.4, 0.5, 0.3], [0.9, -2.9, 0.44, 0.26], [-1.6, -2.8, 0.66, 0.4], [2.6, 2.9, 0.38, 0.24]].forEach(([x, z, s, h], i) => { const y = g(x, z); k.bala(x - s / 2, x + s / 2, y - 0.12, y + h, z - s * 0.4, z + s * 0.4, [P, E, C, TJ][i % 4]); });   // pedra segura bala, por baixa que seja
  k.out.grupo = 'recheio';                                                                  // o acampamento de quem dormiu ali
  const y = g(0.3, 0.1) + 0.06, i = k.sub(0.3, 0.1, 'S', y); for (const [x, z] of [[-0.32, 0], [0.32, 0], [0, -0.32], [0, 0.32], [0.23, 0.23], [-0.23, -0.23]]) i.cx(x, 0, z, 0.16, 0.12, 0.16, 0x5a5650); i.cx(0, 0, 0, 0.42, 0.07, 0.1, 0x2a211a); i.cx(0, 0.05, 0, 0.1, 0.07, 0.42, 0x3a2c20); i.laje(-1.35, -0.65, 0, 0.06, -0.8, 0.95, 0x4f5f4a); i.laje(-1.3, -0.7, 0.06, 0.16, -0.78, -0.45, 0x8a7a58); i.caixa(0.75, 1.35, 0, 0.42, -0.95, -0.49, 0x5a6240); i.laje(0.73, 1.37, 0.42, 0.47, -0.97, -0.48, 0x454c32); i.cx(0.5, 0, 0.55, 0.12, 0.17, 0.12, 0xa3302a);
}
