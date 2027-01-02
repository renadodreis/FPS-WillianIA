//# allFunctionsCalledOnLoad
/* ================================================================
   A BASE MILITAR POR DENTRO — o acabamento das duas bases. Dado PURO, no kit de
   js/mobilia-estrada.js: o que se vê é o que segura a bala, no cliente, no servidor
   e nos bots. O pátio era areia vazia com três pares de tábuas cruzadas.

   Tudo o que é sólido fica FORA do miolo (|x| < 12,5 e |z| < 8,5): ali o sorteio põe os
   quatro guardas e o caminhão (js/paredes.js), e o corredor do portão (|x| < 3) é por
   onde ele sai. A base fica em encosta, então cada coisa assenta sozinha: y = 0 é o
   chão mais alto da pegada dela, e o pé desce até o mais baixo.

   `recheio` é o detalhe miúdo, numa malha que só se desenha de perto (js/structures.js).
   A lona das barracas e a rede de camuflagem são de js/telhados.js.
   ================================================================ */
import { kitDaMobilia } from './mobilia-estrada.js';

/* no eixo da base: x para o lado, +z para o portão. `boca`: o lado (em x) por onde se entra */
export const BARRACAS = Object.freeze([
  { x: -16.5, z: -5.4, comp: 6, larg: 4.4, boca: 1 },
  { x: -16.5, z: 2.4, comp: 6, larg: 4.4, boca: 1 },
  { x: 16.5, z: 5.6, comp: 6, larg: 4.4, boca: -1, cruz: true },      // a enfermaria
]);
export const BOCA = 1.7;                                               // largura da entrada
const RENTE = 1.5;                                                        // m do meio da barraca até onde o corpo encosta na lona da lateral
export const REDE = Object.freeze({ x: 6.6, z: -12, w: 5.6, d: 4, pe: 2.3 });

const OLIVA = 0x5f6a47, OLIVA_ESCURA = 0x414a33, OLIVA_CLARA = 0x7a835c, TERRA = 0x8a7a58, CONCRETO = 0x918f88, ACO = 0x747a7e, PAU = 0x8a6238, PAU_ESCURO = 0x5f4227;
const FERRUGEM = 0x9a4c34, FERRUGEM_ESCURA = 0x7d3b28, VERMELHO = 0xa3302a, BRANCO = 0xe4e2da, AMARELO = 0xd9a520, PRETO = 0x17181a, VIDRO = 0x26343c, LAMPADA = 0xfff0c8;
/* desenhado por chapa sobre um volume oculto, e alto: tem de aparecer de longe (js/mobilia-estrada.js, `dePerto`) */
const SILHUETA = new Set(['antena', 'caixa-dagua', 'cancela', 'holofote', 'mastro']);
const LADOS = ['S', 'L', 'N', 'O'], SACO = [0x9a8a64, 0x8d7d58, 0xa59570];

/* `relevo(x0, x1, z0, z1)` → { min, max } do chão; `muros`: os trechos de js/paredes.js, já assentados */
export function acabamentoDaBase({ cx, cz, y, relevo, muros }) {
  const pecas = [], luzes = [], kit = kitDaMobilia((lx, lz) => ({ x: cx + lx, z: cz + lz }), true, y, pecas), { out } = kit;
  const chao = (x, z, w, d) => relevo(cx + x - w / 2, cx + x + w / 2, cz + z - d / 2, cz + z + d / 2);
  /* uma coisa apoiada na pegada w × d: `faz(k, f)`, com `f` o que falta até o chão mais baixo */
  /* `desce`: quanto ela pode afundar do chão mais alto da pegada, até o do meio (a cama na encosta) */
  function coisa(parte, x, z, w, d, faz, frente = 'S', desce = 0) {
    const r = chao(x, z, w, d), de = pecas.length, alto = r.max - Math.min(desce, (r.max - r.min) / 2);
    out.grupo = 'casca';
    faz(kit.sub(x, z, frente, alto - y), alto - r.min + 0.25);
    for (const p of pecas.slice(de)) { p.parte = parte; if (SILHUETA.has(parte) && p.casca) p.longe = true; }
  }
  const pe = q => { q.pe = true; return q; };                          // a peça que toca o chão
  const perto = () => { out.grupo = 'recheio'; };
  const volume = q => { q.oculta = true; return q; };                   // só segura (bala e corpo): o desenho é o detalhe
  const luz = q => { luzes.push(q); return q; };

  /* ---------- o portão: guarita, cancela levantada, bandeira ---------- */
  coisa('guarita', 4.75, 13.35, 1.8, 1.8, (k, f) => {
    pe(k.caixa(-0.9, 0.9, -f, 0.12, -0.9, 0.9, CONCRETO));
    k.caixa(-0.8, 0.8, 0.12, 2.4, -0.8, 0.8, OLIVA_CLARA);
    k.bala(-1.05, 1.05, 2.4, 2.52, -1.05, 1.05, OLIVA_ESCURA);
    k.laje(-0.815, 0.815, 0.74, 0.92, -0.815, 0.815, AMARELO);
    for (const l of LADOS) {
      const q = k.sub(0, 0, l);
      if (l !== 'S') { q.laje(-0.62, 0.62, 1.12, 1.98, 0.8, 0.825, OLIVA_ESCURA); q.laje(-0.56, 0.56, 1.18, 1.92, 0.825, 0.835, VIDRO); continue; }
      q.laje(-0.4, 0.4, 0.12, 2.1, 0.8, 0.83, OLIVA_ESCURA); q.laje(-0.26, 0.26, 1.25, 1.9, 0.83, 0.84, VIDRO); q.laje(0.26, 0.32, 1.0, 1.06, 0.83, 0.88, ACO);
    }
    luz(k.laje(-0.3, 0.3, 2.34, 2.4, 0.84, 1.0, LAMPADA));
  }, 'O');
  coisa('cancela', -3.6, 14.1, 0.4, 0.4, (k, f) => {
    pe(k.caixa(-0.18, 0.18, -f, 1.05, -0.18, 0.18, AMARELO)); k.laje(-0.2, 0.2, 1.05, 1.1, -0.2, 0.2, PRETO);
    volume(k.bala(-0.06, 0.06, 0.4, 6.4, 0.18, 0.3, 0));
    k.laje(-0.13, 0.13, 0.2, 0.7, 0.18, 0.32, PRETO);                   // contrapeso
    for (let i = 0; i < 9; i++) k.laje(-0.06, 0.06, 0.7 + i * 0.63, 0.7 + (i + 1) * 0.63, 0.18, 0.3, i % 2 ? BRANCO : VERMELHO);
  });
  coisa('cancela', 3.55, 14.1, 0.2, 0.2, (k, f) => { pe(k.caixa(-0.07, 0.07, -f, 1.0, -0.07, 0.07, AMARELO)); k.laje(-0.07, 0.07, 1.0, 1.16, -0.12, -0.06, AMARELO); k.laje(-0.07, 0.07, 1.0, 1.16, 0.06, 0.12, AMARELO); });
  coisa('mastro', -5, 13.5, 0.8, 0.8, (k, f) => {
    pe(k.caixa(-0.4, 0.4, -f, 0.35, -0.4, 0.4, CONCRETO));
    k.bala(-0.05, 0.05, 0.35, 8.6, -0.05, 0.05, 0xc4c7c9); k.laje(-0.09, 0.09, 8.6, 8.78, -0.09, 0.09, AMARELO);
    [0, 0.05, 0.03, -0.04].forEach((z, i) => { for (const [a, b, cor] of [[7.3, 7.7, OLIVA_ESCURA], [7.7, 8.1, AMARELO], [8.1, 8.5, OLIVA_ESCURA]]) k.laje(0.05 + i * 0.46, 0.51 + i * 0.46, a, b, z - 0.012, z + 0.012, cor); });
  });

  /* ---------- o lado direito: contêiner, gerador ---------- */
  const cai = (w, d) => { const r = chao(16.7, -4.9, w, d); return r.max - r.min; }, aoComprido = cai(6.1, 2.5) < cai(2.5, 6.1) - 1e-3;     // na direção em que o chão cai menos
  coisa('conteiner', 16.7, -4.9, aoComprido ? 6.1 : 2.5, aoComprido ? 2.5 : 6.1, (k, f) => {
    pe(k.caixa(-2.9, 2.9, -f, 0.14, -1.1, 1.1, CONCRETO));
    k.caixa(-3.03, 3.03, 0.14, 2.73, -1.22, 1.22, FERRUGEM);
    for (const x of [-2.98, 2.98]) k.laje(x - 0.08, x + 0.08, 0.13, 2.76, -1.25, 1.25, FERRUGEM_ESCURA);
    for (const a of [0.13, 2.65]) k.laje(-3.05, 3.05, a, a + 0.11, -1.25, 1.25, FERRUGEM_ESCURA);
    perto();
    for (let i = 0; i < 13; i++) k.laje(-2.8 + i * 0.45, -2.6 + i * 0.45, 0.26, 2.64, -1.245, 1.245, FERRUGEM_ESCURA);           // a onda da chapa
    for (const z of [-0.56, 0.56]) k.laje(3.06, 3.08, 0.3, 2.6, z - 0.53, z + 0.53, FERRUGEM);
    for (const z of [-0.85, -0.3, 0.3, 0.85]) { k.laje(3.08, 3.12, 0.2, 2.7, z - 0.02, z + 0.02, ACO); k.laje(3.08, 3.14, 1.15, 1.22, z - 0.02, z + 0.16, ACO); }
    for (const s of [-1, 1]) for (const [x, w] of [[-1.7, 0.5], [-1.1, 0.34], [-0.62, 0.34], [-0.14, 0.34]]) k.laje(x - w / 2, x + w / 2, 1.95, 2.3, s > 0 ? 1.245 : -1.255, s > 0 ? 1.255 : -1.245, BRANCO);
  }, aoComprido ? 'S' : 'L');
  coisa('gerador', 17.6, 0.7, 2.1, 1.1, (k, f) => {
    pe(k.caixa(-1.05, 1.05, -f, 0.16, -0.55, 0.55, ACO)); k.caixa(-1, 1, 0.16, 1.25, -0.5, 0.5, OLIVA); k.bala(0.55, 0.67, 1.25, 1.75, -0.12, 0, ACO);
    perto();
    k.laje(-1.01, 1.01, 1.17, 1.27, -0.51, 0.51, OLIVA_ESCURA);
    for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) k.laje(-0.85, -0.1, 0.36 + i * 0.15, 0.44 + i * 0.15, s * 0.505 - 0.01, s * 0.505 + 0.01, PRETO); k.laje(0.15, 0.85, 0.45, 1.05, s * 0.505 - 0.01, s * 0.505 + 0.01, OLIVA_ESCURA); k.laje(0.25, 0.4, 0.82, 0.95, s * 0.515 - 0.01, s * 0.515 + 0.01, AMARELO); }
  });
  /* caixa-d'água sobre quatro pernas, no canto do portão */
  coisa('caixa-dagua', 17.4, 12.1, 2, 2, (k, f) => {
    for (const x of [-0.9, 0.9]) for (const z of [-0.9, 0.9]) pe(k.caixa(x - 0.08, x + 0.08, -f, 2.6, z - 0.08, z + 0.08, PAU_ESCURO));
    k.bala(-1.05, 1.05, 2.6, 2.74, -1.05, 1.05, PAU); for (const s of [-0.9, 0.9]) { k.laje(-0.9, 0.9, 1.2, 1.32, s - 0.04, s + 0.04, PAU); k.laje(s - 0.04, s + 0.04, 1.5, 1.62, -0.9, 0.9, PAU); }
    volume(k.bala(-0.86, 0.86, 2.74, 4.3, -0.86, 0.86, 0));
    for (const [a, b] of [[0.95, 0.5], [0.8, 0.72], [0.72, 0.8], [0.5, 0.95]]) { k.laje(-a, a, 2.74, 4.3, -b, b, ACO); k.laje(-a - 0.02, a + 0.02, 3.4, 3.52, -b - 0.02, b + 0.02, FERRUGEM); }
    k.laje(-0.6, 0.6, 4.3, 4.42, -0.6, 0.6, OLIVA_ESCURA);
  });

  /* ---------- o fundo: tambores, munição, rádio debaixo da rede, antena ---------- */
  coisa('tambores', -17.2, -11.9, 2, 1.4, (k, f) => {
    pe(k.caixa(-1, 1, -f, 0.1, -0.7, 0.7, PAU_ESCURO)); volume(k.caixa(-0.88, 0.88, 0.1, 0.98, -0.56, 0.56, 0));
    for (let i = 0; i < 6; i++) {
      const x = (i % 3 - 1) * 0.62, z = i < 3 ? -0.31 : 0.31, cor = [OLIVA, OLIVA, VERMELHO, OLIVA, AMARELO, OLIVA][i];
      for (const [a, b] of [[0.29, 0.13], [0.22, 0.22], [0.13, 0.29]]) k.laje(x - a, x + a, 0.1, 0.98, z - b, z + b, cor);
      k.laje(x - 0.232, x + 0.232, 0.38, 0.41, z - 0.232, z + 0.232, OLIVA_ESCURA); k.laje(x - 0.232, x + 0.232, 0.68, 0.71, z - 0.232, z + 0.232, OLIVA_ESCURA); k.laje(x - 0.18, x + 0.18, 0.98, 0.985, z - 0.18, z + 0.18, ACO);
    }
  });
  for (const [x, z, n] of [[-9.9, -12.5, 3], [-8.2, -12.9, 2], [-0.6, -12.7, 3]]) coisa('municao', x, z, 1.3, 1.1, (k, f) => {
    const alto = 0.14 + n * 0.36;
    pe(k.caixa(-0.63, 0.63, -f, 0.14, -0.53, 0.53, PAU)); k.caixa(-0.6, 0.6, 0.14, alto, -0.5, 0.5, OLIVA);
    perto();
    k.laje(-0.012, 0.012, 0.14, alto + 0.004, -0.508, 0.508, OLIVA_ESCURA);
    for (let i = 0; i < n; i++) { const a = 0.14 + i * 0.36; k.laje(-0.61, 0.61, a + 0.335, a + 0.355, -0.51, 0.51, OLIVA_ESCURA); for (const s of [-1, 1]) for (const u of [-0.3, 0.3]) { k.laje(u - 0.16, u + 0.16, a + 0.1, a + 0.17, s * 0.503 - 0.006, s * 0.503 + 0.006, AMARELO); k.laje(u - 0.07, u + 0.07, a + 0.22, a + 0.27, s * 0.52 - 0.02, s * 0.52 + 0.02, PAU_ESCURO); } }
  });
  for (const x of [-1, 1]) for (const z of [-1, 1]) coisa('rede', REDE.x + x * REDE.w / 2, REDE.z + z * REDE.d / 2, 0.14, 0.14, (k, f) => { pe(k.bala(-0.05, 0.05, -f, REDE.pe, -0.05, 0.05, PAU_ESCURO)); });
  coisa('radio', REDE.x, REDE.z - 0.3, 2, 0.9, (k, f) => {
    pe(volume(k.caixa(-0.95, 0.95, -f, 0.74, -0.42, 0.42, 0))); for (const x of [-0.88, 0.88]) for (const z of [-0.36, 0.36]) k.laje(x - 0.04, x + 0.04, -f, 0.74, z - 0.04, z + 0.04, PAU_ESCURO);
    k.bala(-1, 1, 0.74, 0.8, -0.45, 0.45, PAU);
    perto();
    k.laje(-0.9, 0.1, 0.8, 0.806, -0.36, 0.36, BRANCO); k.laje(-0.8, -0.4, 0.806, 0.81, -0.25, 0.1, 0x7f9a62); k.laje(-0.45, -0.05, 0.806, 0.813, -0.05, 0.3, 0xb7a06a); k.laje(-0.86, 0.06, 0.806, 0.816, -0.02, 0.005, 0x5f8aa0);
    k.cx(0.55, 0.8, -0.12, 0.46, 0.32, 0.34, OLIVA); k.laje(0.36, 0.74, 0.86, 1.06, 0.05, 0.062, PRETO); k.cx(0.45, 0.92, 0.065, 0.05, 0.05, 0.02, AMARELO); k.cx(0.6, 0.92, 0.065, 0.05, 0.05, 0.02, VERMELHO); k.cx(0.74, 1.12, -0.24, 0.018, 1.0, 0.018, PRETO);
    k.cx(0.3, 0.8, 0.28, 0.09, 0.11, 0.09, BRANCO);
  });
  for (const x of [-0.6, 0.6]) coisa('cadeira', REDE.x + x, REDE.z + 0.75, 0.44, 0.44, (k, f) => { perto(); volume(k.bala(-0.2, 0.2, 0, 0.5, -0.2, 0.2, 0)).cadeira = true; k.laje(-0.21, 0.21, 0.42, 0.46, -0.21, 0.21, OLIVA); k.laje(-0.21, 0.21, 0.6, 0.9, 0.18, 0.22, OLIVA); for (const s of [-0.19, 0.19]) { k.laje(s - 0.015, s + 0.015, -f, 0.89, 0.17, 0.2, ACO); k.laje(s - 0.015, s + 0.015, -f, 0.42, -0.2, -0.17, ACO); } });
  coisa('mapa', REDE.x, -13.9, 1.9, 0.2, (k, f) => {
    for (const x of [-0.85, 0.85]) pe(k.laje(x - 0.04, x + 0.04, -f, 1.95, -0.04, 0.04, PAU_ESCURO)); k.bala(-0.95, 0.95, 0.85, 1.9, 0.04, 0.09, PAU);
    perto(); k.laje(-0.88, 0.88, 0.92, 1.83, 0.09, 0.096, 0xd8cfae); for (const [x, a, w, h, cor] of [[-0.55, 1.25, 0.5, 0.4, 0x7f9a62], [0.25, 1.05, 0.6, 0.34, 0x5f8aa0], [0.4, 1.5, 0.4, 0.2, 0x7f9a62], [-0.1, 1.45, 0.07, 0.07, VERMELHO], [0.5, 1.2, 0.07, 0.07, VERMELHO]]) k.laje(x - w / 2, x + w / 2, a, a + h, 0.096, cor === VERMELHO ? 0.104 : 0.1, cor);
  });
  coisa('antena', 12.9, -13.2, 1, 1, (k, f) => {
    pe(k.caixa(-0.5, 0.5, -f, 0.4, -0.5, 0.5, CONCRETO)); volume(k.caixa(-0.1, 0.1, 0.4, 11.2, -0.1, 0.1, 0));
    for (let i = 0; i < 9; i++) k.laje(-0.1, 0.1, 0.4 + i * 1.2, 1.6 + i * 1.2, -0.1, 0.1, i % 2 ? BRANCO : VERMELHO);
    for (const [a, l] of [[10.2, 1.1], [9.4, 0.8], [8.6, 0.55]]) { k.laje(-l, l, a, a + 0.05, -0.025, 0.025, ACO); k.laje(-0.025, 0.025, a, a + 0.05, -l, l, ACO); }
    k.bala(-0.4, 0.4, 6.2, 6.95, 0.1, 0.24, BRANCO); k.laje(-0.3, 0.3, 6.3, 6.85, 0.24, 0.27, ACO);
    luz(k.laje(-0.09, 0.09, 11.2, 11.38, -0.09, 0.09, 0xff4a35));
  });

  /* ---------- holofotes em dois cantos, virados para o pátio ---------- */
  for (const [x, z, frente] of [[-19.3, 13.3, 'N'], [19.3, -13.3, 'S']]) coisa('holofote', x, z, 0.6, 0.6, (k, f) => {
    pe(k.caixa(-0.3, 0.3, -f, 0.3, -0.3, 0.3, CONCRETO)); k.caixa(-0.08, 0.08, 0.3, 6.3, -0.08, 0.08, ACO); k.laje(-0.85, 0.85, 6.3, 6.4, -0.05, 0.05, ACO);
    for (const s of [-0.6, 0.6]) { k.bala(s - 0.26, s + 0.26, 5.95, 6.3, -0.02, 0.24, OLIVA_ESCURA); luz(k.laje(s - 0.22, s + 0.22, 5.99, 6.26, 0.24, 0.25, LAMPADA)).para = { x: cx, z: cz }; }
  }, frente);
  for (const x of [9.6, 10.5]) coisa('pneus', x, 13.6, 0.75, 0.75, (k, f) => {
    pe(volume(k.caixa(-0.3, 0.3, -f, 0.92, -0.3, 0.3, 0)));
    for (let i = 0; i < 4; i++) { k.laje(-0.36, 0.36, i ? i * 0.23 : -f, i * 0.23 + 0.21, -0.22, 0.22, PRETO); k.laje(-0.22, 0.22, i ? i * 0.23 : -f, i * 0.23 + 0.21, -0.36, 0.36, PRETO); k.laje(-0.31, 0.31, i * 0.23, i * 0.23 + 0.23, -0.31, 0.31, 0x24262a); }
  });

  /* ---------- as barracas: o que segura o corpo na lona, camas e baú de campanha ---------- */
  for (const b of BARRACAS) {
    const X = b.comp / 2, Z = b.larg / 2;
    coisa('barraca', b.x, b.z, b.comp, b.larg, (k, f) => {
      /* a lona segura a bala pela malha (js/telhados.js); aqui, só o corpo. A lateral começa a RENTE do meio: dali
         para fora a lona desce abaixo do olho de quem está de pé. E tem a altura do pulo, senão se passava por cima */
      const lona = (x0, x1, y1, z0, z1) => { volume(k.caixa(x0, x1, -f, y1, z0, z1, 0)).soCorpo = true; }, frente = b.boca * X;
      for (const s of [-1, 1]) { lona(-X, X, 1.9, s > 0 ? RENTE : -Z - 0.06, s > 0 ? Z + 0.06 : -RENTE); lona(frente - 0.06, frente + 0.06, 2, s > 0 ? BOCA / 2 : -Z, s > 0 ? Z : -BOCA / 2); }
      lona(-frente - 0.06, -frente + 0.06, 2, -Z, Z);
    });
    for (const [u, s] of b.cruz ? [[-1.7, -1], [-1.7, 1]] : [[-1.85, -1], [0.45, -1], [-1.85, 1]]) coisa('cama', b.x + u * b.boca, b.z + s * 1.55, 1.95, 0.8, (k, f) => {
      perto();
      volume(k.caixa(-0.95, 0.95, 0.34, 0.5, -0.38, 0.38, 0)); for (const x of [-0.88, 0.88]) for (const z of [-0.33, 0.33]) pe(k.laje(x - 0.025, x + 0.025, -f, 0.38, z - 0.025, z + 0.025, ACO));   // por baixo do estrado a bala passa
      k.laje(-0.95, 0.95, 0.34, 0.4, -0.38, 0.38, OLIVA_ESCURA); k.laje(-0.92, 0.92, 0.4, 0.5, -0.36, 0.36, BRANCO); k.laje(-0.45, 0.93, 0.44, 0.52, -0.375, 0.375, b.cruz ? 0xc9d6d8 : OLIVA); k.laje(-0.88, -0.56, 0.5, 0.6, -0.24, 0.24, b.cruz ? 0xf4f2ea : TERRA);
    }, b.boca > 0 ? 'S' : 'N', 0.28);
    coisa('bau-de-campanha', b.x + 0.5 * b.boca, b.z + 1.6, 0.9, 0.5, (k, f) => {
      perto(); pe(k.caixa(-0.42, 0.42, -f, 0.42, -0.23, 0.23, b.cruz ? BRANCO : OLIVA)); k.laje(-0.43, 0.43, 0.3, 0.34, -0.24, 0.24, OLIVA_ESCURA); k.laje(-0.05, 0.05, 0.26, 0.36, -0.26, 0.26, AMARELO);
      if (b.cruz) { k.laje(-0.04, 0.04, 0.421, 0.425, -0.13, 0.13, VERMELHO); k.laje(-0.13, 0.13, 0.421, 0.425, -0.04, 0.04, VERMELHO); }
    });
  }

  /* ---------- detalhe do que já existia: sacos de areia, caixotes, muro de gabião com arame ---------- */
  out.grupo = 'recheio';
  for (const ox of [-10, -7.6, -5.2, 5.2, 7.6]) coisa('sacos', ox, 12, 2.2, 0.6, k => {
    perto();
    for (let l = 0; l < 4; l++) for (let i = 0; i < 5; i++) { const a = -1.12 + i * 0.5 - (l % 2 ? 0.2 : 0), x0 = Math.max(-1.12, a), x1 = Math.min(1.12, a + 0.47); if (x1 - x0 > 0.1) k.laje(x0, x1, l * 0.2 + 0.012, l * 0.2 + 0.19, -0.33, 0.33, SACO[(i * 2 + l) % 3]); }
  });
  for (const [x, z, a] of [[6, -8, 1.4], [7.6, -7.2, 1.2]]) coisa('caixote', x, z, a, a, k => {
    perto(); const h = a / 2, s = 0.13, e = h + 0.022;
    for (const u of [-1, 1]) for (const v of [-1, 1]) k.laje(Math.min(u * e, u * (e - s)), Math.max(u * e, u * (e - s)), 0, a + 0.02, Math.min(v * e, v * (e - s)), Math.max(v * e, v * (e - s)), PAU_ESCURO);
    for (const y0 of [0.02, a - s]) for (const u of [-1, 1]) { k.laje(-e + s, e - s, y0, y0 + s, Math.min(u * h, u * e), Math.max(u * h, u * e), PAU_ESCURO); k.laje(Math.min(u * h, u * e), Math.max(u * h, u * e), y0, y0 + s, -e + s, e - s, PAU_ESCURO); }
  });
  /* gabião: a tela em volta do pano de terra, a borda de aço e duas voltas de arame em cima */
  for (const m of muros) {
    const emX = m.w >= m.d, L = emX ? m.w : m.d, topo = m.y + m.h / 2, poe = (u, larg, y0, y1, prof, cor) => out.recheio.push({ w: emX ? larg : prof, h: y1 - y0, d: emX ? prof : larg, x: m.x + (emX ? u : 0), y: (y0 + y1) / 2, z: m.z + (emX ? 0 : u), cor, solida: false, recheio: true, parte: 'muro' });
    const n = Math.max(2, Math.round(L / 1.4)), e = emX ? m.d : m.w;
    for (let i = 0; i <= n; i++) poe(-L / 2 + 0.03 + (L - 0.06) * i / n, 0.05, topo - 2.3, topo + 0.02, e + 0.05, ACO);
    for (const h of [-0.03, -0.75, -1.5]) poe(0, L - 0.02, topo + h - 0.02, topo + h + 0.02, e + 0.045, ACO);
    for (let i = 0; i <= 1; i++) poe(-L / 2 + 0.05 + (L - 0.1) * i, 0.04, topo, topo + 0.5, 0.04, ACO);
    for (const h of [0.25, 0.48]) poe(0, L, topo + h - 0.01, topo + h + 0.01, 0.02, ACO);
  }
  return { pecas, luzes };
}
