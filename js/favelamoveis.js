/* ================================================================
   OS MÓVEIS DA FAVELA: o que há dentro das casas, nas lajes e nos becos.

   Dado PURO (sem three, sem DOM, sem Math.random): cliente, servidor e bots
   chegam às mesmas caixas. js/faveladesenho.js desenha cada tipo a partir
   DESTAS medidas; caixa de cilindro fica dentro do círculo e tampo de mesa é só
   o tampo, então a bala nunca para no ar.

   Regra de lugar: nada entra na passagem. Todo móvel fica a pelo menos
   FOLGA_BECO da linha de `caminhos`, fora do vão das portas, da chegada das
   passarelas e do posto dos guardas.
   ================================================================ */
import { livreParaMovel } from './favela.js';

const PI = Math.PI, ESP = 0.2;
export const FOLGA_BECO = 0.78;
/* nada do morro fica mais perto do eixo da pista: é o recuo das casas (FAVELA.RECUO) */
export const RECUO = 11.5;
/* metros até o eixo da pista: negativo do outro lado dela, Infinity onde a pista não alcança */
export const doEixo = (heightAt, x, z) => { const e = heightAt && heightAt.pista ? heightAt.pista.em(x, z) : null; return !e ? Infinity : e.lado > 0 ? e.d : -e.d; };
const TINTAS = [0xc8452f, 0x2f6d8c, 0xe0a83a, 0x4d7a4a, 0x7c3f86, 0xb8a88a, 0x3b5f9a, 0xa8432c];
const sorteio = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* cilindro desenhado com N lados e raio R (o mais fino, se afunila): caixas com a quina NO polígono, nenhuma para
   fora. Com a quina no círculo a caixa sobrava do desenho e a bala parava no ar. Os ângulos dividem sen² em partes
   iguais, que é o que deixa a fresta entre as caixas menor: 5 cm no barril, 7 na caixa d'água, 9 no tanque grande */
const redondo = (R, N, y0, y1, f) => { const n = R < 0.18 ? 1 : R < 0.35 ? 2 : R < 0.7 ? 3 : R < 1.2 ? 5 : 10, g = 2 * PI / N; return Array.from({ length: n }, (_, i) => { const t = Math.asin(Math.sqrt((i + 1) / (n + 1))), r = 0.99 * R * Math.cos(g / 2) / (N % 4 ? 1 : Math.cos(t % g - g / 2)), a = r * Math.cos(t), b = r * Math.sin(t); return [-a, a, y0, y1, -b, b, f]; }); };
const BALA = { noCollide: true }, CORPO = { noBullet: true };
/* a caixa d'água da comunidade em cima de quatro pés de altura `pe` */
const tanque = pe => ({ l: 4.0, p: 4.0, h: pe + 4, pe, caixas: [...[[-1.25, -1.25], [1.25, -1.25], [-1.25, 1.25], [1.25, 1.25]].map(([x, z]) => [x - 0.18, x + 0.18, pe > 3 ? -0.5 : 0, pe, z - 0.18, z + 0.18]), [-1.45, 1.45, pe, pe + 0.3, -1.45, 1.45], ...redondo(1.93, 16, pe + 0.3, pe + 3.5), ...redondo(1.1, 16, pe + 3.5, pe + 3.7)] });
/* escada caracol: o poste, um calço por degrau e, para o corpo, o cilindro inteiro */
export const CARACOL = { n: 15, r: 0.78, h: 2.85, passo: 0.46 };
const degrausDoCaracol = () => Array.from({ length: CARACOL.n }, (_, i) => { const a = i * CARACOL.passo, y = (i + 1) * CARACOL.h / CARACOL.n, x = Math.sin(a) * 0.47, z = Math.cos(a) * 0.47; return [x - 0.12, x + 0.12, y - 0.05, y, z - 0.12, z + 0.12, BALA]; });

/* medida de cada tipo: `l` ao longo da parede, `p` de fundo, `h`; a frente olha para +z.
   `caixas`: [x0, x1, y0, y1, z0, z1, bandeira] no referencial do móvel; `copa` é o raio do que passa da pegada no alto */
export const TIPOS = {
  // casa
  cama: { l: 0.96, p: 1.96, h: 0.95, caixas: [[-0.46, 0.46, 0, 0.50, -0.96, 0.96], [-0.48, 0.48, 0, 0.92, -0.98, -0.91]] },
  casal: { l: 1.44, p: 1.98, h: 1.05, caixas: [[-0.70, 0.70, 0, 0.52, -0.96, 0.96], [-0.72, 0.72, 0, 1.02, -0.99, -0.91]] },
  sofa: { l: 1.76, p: 0.80, h: 0.84, caixas: [[-0.88, 0.88, 0.06, 0.42, -0.40, 0.40], [-0.88, 0.88, 0.42, 0.82, -0.40, -0.20], [-0.88, -0.70, 0.42, 0.60, -0.20, 0.40], [0.70, 0.88, 0.42, 0.60, -0.20, 0.40]] },
  rack: { l: 1.20, p: 0.40, h: 1.10, caixas: [[-0.60, 0.60, 0, 0.45, -0.20, 0.20], [-0.46, 0.46, 0.52, 1.06, -0.06, 0.02]] },
  fogao: { l: 0.56, p: 0.58, h: 0.88, caixas: [[-0.28, 0.28, 0, 0.88, -0.29, 0.29]] },
  geladeira: { l: 0.62, p: 0.62, h: 1.56, caixas: [[-0.31, 0.31, 0, 1.56, -0.31, 0.31]] },
  armario: { l: 1.10, p: 0.50, h: 1.90, caixas: [[-0.55, 0.55, 0, 1.90, -0.25, 0.25]] },
  mesa: { l: 0.90, p: 0.70, h: 0.75, caixas: [[-0.45, 0.45, 0.70, 0.75, -0.35, 0.35]] },
  cadeira: { l: 0.44, p: 0.46, h: 0.82, caixas: [[-0.20, 0.20, 0.40, 0.45, -0.20, 0.21], [-0.20, 0.20, 0.45, 0.82, -0.22, -0.18]] },
  pia: { l: 1.30, p: 0.52, h: 0.88, caixas: [[-0.65, 0.65, 0, 0.88, -0.26, 0.26]] },
  // comércio
  freezer: { l: 0.70, p: 0.66, h: 1.86, caixas: [[-0.35, 0.35, 0, 1.86, -0.33, 0.33]] },
  prateleira: { l: 1.80, p: 0.26, h: 1.95, caixas: [[-0.90, 0.90, 1.20, 1.95, -0.13, 0.13]] },
  sinuca: { l: 2.10, p: 1.16, h: 0.84, caixas: [[-1.05, 1.05, 0.62, 0.84, -0.58, 0.58], ...[[-0.9, -0.42], [0.9, -0.42], [-0.9, 0.42], [0.9, 0.42]].map(([x, z]) => [x - 0.07, x + 0.07, 0, 0.62, z - 0.07, z + 0.07])] },
  fliper: { l: 0.62, p: 0.66, h: 1.72, caixas: [[-0.31, 0.31, 0, 0.95, -0.33, 0.33], [-0.31, 0.31, 0.95, 1.72, -0.33, 0.02]] },
  som: { l: 0.66, p: 0.52, h: 1.04, caixas: [[-0.33, 0.33, 0, 1.04, -0.26, 0.26]] },
  barbeiro: { l: 0.66, p: 0.80, h: 1.25, caixas: [[-0.30, 0.30, 0.42, 0.58, -0.28, 0.34], [-0.26, 0.26, 0.58, 1.22, -0.36, -0.24], [-0.10, 0.10, 0, 0.42, -0.10, 0.10]] },
  bancada: { l: 2.0, p: 0.42, h: 0.88, caixas: [[-1.0, 1.0, 0.78, 0.88, -0.21, 0.21], [-0.98, -0.88, 0, 0.78, -0.19, 0.19], [0.88, 0.98, 0, 0.78, -0.19, 0.19]] },
  banco: { l: 2.0, p: 0.46, h: 0.90, caixas: [[-1.0, 1.0, 0.40, 0.46, -0.20, 0.21], [-1.0, 1.0, 0.50, 0.90, -0.23, -0.18]] },
  bancoIgreja: { l: 1.5, p: 0.46, h: 0.90, caixas: [[-0.75, 0.75, 0.40, 0.46, -0.20, 0.21], [-0.75, 0.75, 0.50, 0.90, -0.23, -0.18]] },
  banqueta: { l: 0.34, p: 0.34, h: 0.74, caixas: redondo(0.12, 8, 0, 0.72) },
  pulpito: { l: 0.70, p: 0.50, h: 1.12, caixas: [[-0.32, 0.32, 0, 1.12, -0.24, 0.24]] },
  // rua
  moto: { l: 0.70, p: 1.96, h: 1.05, caixas: [[-0.06, 0.06, 0.02, 0.60, 0.42, 0.94], [-0.06, 0.06, 0.02, 0.60, -0.94, -0.42], [-0.15, 0.15, 0.28, 0.86, -0.32, 0.40], [-0.12, 0.12, 0.66, 0.84, -0.78, -0.10]] },
  bicicleta: { l: 0.36, p: 1.70, h: 0.98, caixas: [[-0.05, 0.05, 0, 0.92, -0.80, 0.80, CORPO]] },
  botijao: { l: 0.38, p: 0.38, h: 0.52, caixas: redondo(0.18, 6, 0.02, 0.36) },
  engradado: { l: 0.46, p: 0.34, h: 0.62, caixas: [[-0.22, 0.22, 0, 0.58, -0.16, 0.16]] },
  pneu: { l: 0.66, p: 0.66, h: 0.60, caixas: redondo(0.28, 8, 0, 0.56) },
  lixeira: { l: 0.54, p: 0.54, h: 0.80, caixas: redondo(0.20, 8, 0, 0.74) },
  sacoLixo: { l: 0.60, p: 0.50, h: 0.42, caixas: [[-0.20, 0.20, 0, 0.32, -0.15, 0.15]] },
  vaso: { l: 0.40, p: 0.40, h: 0.90, caixas: redondo(0.13, 5, 0, 0.28) },
  latao: { l: 0.62, p: 0.62, h: 0.90, caixas: redondo(0.29, 8, 0, 0.88) },
  fogueira: { l: 0.62, p: 0.62, h: 1.60, caixas: redondo(0.29, 8, 0, 0.88) },
  sacos: { l: 1.90, p: 0.46, h: 0.92, caixas: [[-0.92, 0.92, 0, 0.60, -0.20, 0.20], [-0.72, 0.72, 0.60, 0.88, -0.17, 0.17]] },
  tijolos: { l: 0.84, p: 0.46, h: 0.62, caixas: [[-0.40, 0.40, 0, 0.60, -0.21, 0.21]] },
  sofaVelho: { l: 1.76, p: 0.80, h: 0.84, caixas: null },
  placa: { l: 0.70, p: 0.50, h: 0.95, caixas: [[-0.32, 0.32, 0.10, 0.92, -0.04, 0.04, BALA]] },
  poste: { l: 0.26, p: 0.26, h: 6.6, caixas: [...redondo(0.09, 6, 0, 6.6), [-0.09, 0.09, 5.16, 5.26, 0.82, 1.22, BALA]], trafo: redondo(0.22, 8, 4.7, 5.35, BALA).map(([a, b, c, d, e, f, g]) => [a, b, c, d, e + 0.32, f + 0.32, g]) },
  braco: { l: 0.20, p: 0.10, h: 0.6, caixas: [] },               // luminária de rua presa na parede: onde o poste não cabe
  isopor: { l: 0.64, p: 0.44, h: 0.50, caixas: [[-0.30, 0.30, 0, 0.46, -0.20, 0.20]] },
  carrinhoMao: { l: 0.62, p: 1.40, h: 0.62, caixas: [[-0.26, 0.26, 0.24, 0.52, -0.30, 0.36]] },
  cimento: { l: 0.72, p: 0.50, h: 0.44, caixas: [[-0.33, 0.33, 0, 0.42, -0.22, 0.22]] },
  torreSom: { l: 1.16, p: 0.88, h: 2.70, caixas: [[-0.56, 0.56, 0, 2.64, -0.42, 0.42]] },
  carrocinha: { l: 1.36, p: 0.80, h: 2.10, caixas: [[-0.62, 0.62, 0.24, 1.28, -0.34, 0.34], [-0.68, 0.68, 1.94, 2.02, -0.44, 0.44, BALA]] },
  /* barraca de lona do baile: balcão na frente, quatro paus e o teto listrado */
  tenda: { l: 2.60, p: 1.90, h: 2.75, caixas: [[-1.20, 1.20, 0, 1.0, 0.50, 0.82], ...[[-1.22, -0.86], [1.22, -0.86], [-1.22, 0.86], [1.22, 0.86]].map(([x, z]) => [x - 0.03, x + 0.03, 0, 2.1, z - 0.03, z + 0.03])] },
  // laje
  caixadagua: { l: 1.20, p: 1.20, h: 1.36, caixas: [[-0.44, 0.44, 0, 0.34, -0.44, 0.44], ...redondo(0.53, 8, 0.34, 1.20)] },
  churrasqueira: { l: 0.74, p: 0.54, h: 1.30, caixas: [[-0.36, 0.36, 0, 0.84, -0.26, 0.26], [-0.18, 0.18, 0.84, 1.28, -0.26, 0.0]] },
  piscininha: { l: 2.0, p: 2.0, h: 0.34, caixas: redondo(1.0, 12, 0, 0.32) },
  espera: { l: 0.22, p: 0.22, h: 1.9, caixas: [[-0.10, 0.10, 0, 1.0, -0.10, 0.10]] },
  puxadinho: { l: 2.6, p: 2.3, h: 2.35, caixas: [[-1.30, 1.30, 0, 2.20, -1.15, 1.15], [-1.42, 1.42, 2.20, 2.27, -1.27, 1.30, BALA]] },
  cobertura: { l: 3.0, p: 2.6, h: 2.30, caixas: [[-1.45, -1.37, 0, 2.2, -1.25, -1.17], [1.37, 1.45, 0, 2.2, -1.25, -1.17], [-1.45, -1.37, 0, 2.1, 1.17, 1.25], [1.37, 1.45, 0, 2.1, 1.17, 1.25], [-1.58, 1.58, 2.20, 2.25, -1.38, 0, BALA], [-1.58, 1.58, 2.12, 2.17, 0, 1.38, BALA]] },
  // fachada: só a bala para nelas (estão acima da cabeça ou rente à parede)
  condensador: { l: 0.82, p: 0.32, h: 0.60, caixas: [[-0.39, 0.39, 0.02, 0.58, -0.16, 0.14, BALA]] },
  sacada: { l: 2.40, p: 0.84, h: 1.05, caixas: [[-1.18, 1.18, -0.12, 0, -0.42, 0.41, BALA]] },
  letreiro: { l: 2.4, p: 0.12, h: 0.66, caixas: [[-1.2, 1.2, 0.04, 0.62, -0.04, 0.04, BALA]] },
  // entrada
  portico: { l: 6.9, p: 0.64, h: 5.6, caixas: [[-3.30, -2.80, -0.6, 5.0, -0.25, 0.25], [2.80, 3.30, -0.6, 5.0, -0.25, 0.25], [-3.45, 3.45, 4.10, 5.02, -0.30, 0.30, BALA]] },
  // lugares do morro
  gol: { l: 3.4, p: 0.95, h: 2.2, caixas: [[-1.70, -1.62, 0, 2.16, 0.36, 0.44], [1.62, 1.70, 0, 2.16, 0.36, 0.44], [-1.70, 1.70, 2.08, 2.16, 0.36, 0.44, BALA]] },
  alambrado: { l: 3.0, p: 0.10, h: 3.0, caixas: [[-1.5, 1.5, 0, 3.0, -0.04, 0.04, CORPO]] },
  arvore: { l: 0.60, p: 0.60, h: 5.5, copa: 2.6, caixas: redondo(0.18, 8, 0, 2.6) },
  guardasol: { l: 0.30, p: 0.30, h: 2.5, copa: 1.15, caixas: [[-0.03, 0.03, 0, 2.4, -0.03, 0.03]] },
  reservatorio: tanque(4.4), tanqueLaje: tanque(1.2),
  caracol: { l: 1.66, p: 1.66, h: 3.9, caixas: [[-0.06, 0.06, 0, 3.8, -0.06, 0.06], ...redondo(0.75, 64, 0, 2.85, CORPO), ...degrausDoCaracol()] },
  guarita: { l: 3.4, p: 3.4, h: 2.7, caixas: [...[[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 0.1]].map(([x, z]) => [x - 0.05, x + 0.05, 0, 2.35, z - 0.05, z + 0.05]), [-1.9, 1.9, 2.35, 2.42, -1.9, 1.9, BALA]] },
  trelica: { l: 7.3, p: 0.30, h: 6.1, caixas: [[-2.46, 2.46, 4.98, 6.04, -0.05, 0.05, BALA], [-3.63, -3.47, 0, 4.9, -0.08, 0.08], [3.47, 3.63, 0, 4.9, -0.08, 0.08], [-3.63, 3.63, 4.66, 4.90, -0.10, 0.10, BALA]] },
  // mansão
  trono: { l: 1.10, p: 0.95, h: 1.90, caixas: [[-0.50, 0.50, 0, 0.50, -0.45, 0.45], [-0.50, 0.50, 0.50, 1.80, -0.45, -0.28], [-0.50, -0.34, 0.50, 0.78, -0.28, 0.42], [0.34, 0.50, 0.50, 0.78, -0.28, 0.42]] },
  sofaLuxo: { l: 2.60, p: 0.95, h: 0.86, caixas: [[-1.30, 1.30, 0.08, 0.44, -0.47, 0.47], [-1.30, 1.30, 0.44, 0.84, -0.47, -0.24], [-1.30, -1.08, 0.44, 0.62, -0.24, 0.47], [1.08, 1.30, 0.44, 0.62, -0.24, 0.47]] },
  vasoLuxo: { l: 0.50, p: 0.50, h: 1.7, caixas: [...redondo(0.14, 8, 0, 0.3), ...redondo(0.18, 8, 0.3, 0.62)] },
  cofre: { l: 0.90, p: 0.76, h: 1.20, caixas: [[-0.45, 0.45, 0, 1.18, -0.38, 0.38]] },
  telao: { l: 2.20, p: 0.46, h: 1.90, caixas: [[-1.10, 1.10, 0, 0.42, -0.22, 0.22], [-1.0, 1.0, 0.62, 1.80, -0.16, -0.08]] },
  mesaCentro: { l: 1.20, p: 0.64, h: 0.40, caixas: [[-0.60, 0.60, 0.32, 0.38, -0.32, 0.32], [-0.52, -0.44, 0, 0.32, -0.26, 0.26], [0.44, 0.52, 0, 0.32, -0.26, 0.26]] },
  escrivaninha: { l: 1.90, p: 0.90, h: 0.80, caixas: [[-0.95, 0.95, 0.70, 0.78, -0.45, 0.45], [-0.90, -0.48, 0, 0.70, -0.40, 0.38], [0.48, 0.90, 0, 0.70, -0.40, 0.38]] },
  leao: { l: 0.84, p: 1.44, h: 1.95, caixas: [[-0.40, 0.40, 0, 0.62, -0.70, 0.70], [-0.20, 0.20, 0.70, 1.22, -0.52, 0.30], [-0.24, 0.24, 1.10, 1.72, 0.08, 0.52]] },
  palmeira: { l: 0.60, p: 0.60, h: 6.4, copa: 2.5, caixas: [...redondo(0.18, 8, 0, 0.3), ...redondo(0.11, 8, 0.3, 5.4)] },
  carrao: { l: 1.96, p: 4.50, h: 1.40, caixas: [[-0.94, 0.94, 0.28, 0.82, -2.15, 2.15], [-0.74, 0.74, 0.82, 1.32, -1.25, 0.65]] },
  tapete: { l: 3.0, p: 2.0, h: 0.02, caixas: [] },
  quadro: { l: 1.2, p: 0.06, h: 0.84, caixas: [] },
  ofuro: { l: 2.24, p: 2.60, h: 0.78, caixas: [...redondo(1.10, 10, 0, 0.72).map(([a, b, h0, h1, z0, z1]) => [a, b, h0, h1, z0 - 0.2, z1 - 0.2]), [-0.40, 0.40, 0, 0.32, 0.92, 1.28]] },
  estante: { l: 1.10, p: 0.30, h: 1.96, caixas: [[-0.55, 0.55, 0, 1.96, -0.15, 0.15]] },
  // o letreiro redondo do alto: fatias deitadas dentro do disco, e os dois pés
  vagalume: { l: 5.9, p: 1.9, h: 11.1, caixas: [...redondo(2.9, 12, 0, 0).map(([a, b, , , c, d]) => [a, b, 8.2 + c, 8.2 + d, -0.11, 0.11, BALA]), [-1.68, -1.52, 0, 9.8, -0.27, -0.11, BALA], [1.52, 1.68, 0, 9.8, -0.27, -0.11, BALA]] },
  mesaFogo: { l: 0.96, p: 0.96, h: 0.80, caixas: [[-0.44, 0.44, 0, 0.42, -0.44, 0.44]] },
  luneta: { l: 0.60, p: 0.60, h: 1.50, caixas: [[-0.05, 0.05, 0, 1.30, -0.05, 0.05]] },
  espreguicadeira: { l: 0.70, p: 1.90, h: 0.80, caixas: [[-0.32, 0.32, 0.26, 0.34, -0.60, 0.94]] },
};
TIPOS.sofaVelho.caixas = TIPOS.sofa.caixas;

/* caixa do referencial do móvel → mundo; `giro` em quartos de volta (rotation.y do three) */
export function caixaNoMundo([x0, x1, y0, y1, z0, z1, f], x, y, z, giro) {
  const c = Math.round(Math.cos(giro)), s = Math.round(Math.sin(giro));
  const ax = x0 * c + z0 * s, bx = x1 * c + z1 * s, az = z0 * c - x0 * s, bz = z1 * c - x1 * s;
  return { x0: x + Math.min(ax, bx), x1: x + Math.max(ax, bx), y0: y + y0, y1: y + y1, z0: z + Math.min(az, bz), z1: z + Math.max(az, bz), ...f, movel: true };
}
/* a pegada no chão: [meia largura em x, meia em z] */
const pegada = (tipo, giro) => { const t = TIPOS[tipo], deitado = Math.abs(Math.sin(giro)) > 0.5; return deitado ? [t.p / 2, t.l / 2] : [t.l / 2, t.p / 2]; };

const GIRO = { N: 0, S: PI, O: PI / 2, L: -PI / 2 };           // de costas para a parede do lado dado

/* distância de um ponto à linha dos caminhos perto da altura y */
function linhaDosCaminhos(caminhos) {
  const G = 6, grade = new Map(), por = (i, j, s) => { const k = i * 1000 + j; if (!grade.has(k)) grade.set(k, []); grade.get(k).push(s); };
  const segs = caminhos.arestas.map(([a, b, tipo]) => ({ a: caminhos.nos[a], b: caminhos.nos[b], tipo }));
  for (const s of segs) for (let i = Math.floor((Math.min(s.a.x, s.b.x) - 1.6) / G); i <= (Math.max(s.a.x, s.b.x) + 1.6) / G; i++) for (let j = Math.floor((Math.min(s.a.z, s.b.z) - 1.6) / G); j <= (Math.max(s.a.z, s.b.z) + 1.6) / G; j++) por(i, j, s);
  /* a caixa [x ± hx, z ± hz] chega a menos de `folga` de algum caminho da altura y? */
  const barra = (x, z, hx, hz, y, folga = FOLGA_BECO) => {
    for (let i = Math.floor((x - hx) / G); i <= (x + hx) / G; i++) for (let j = Math.floor((z - hz) / G); j <= (z + hz) / G; j++) for (const s of grade.get(i * 1000 + j) || []) {
      if (Math.min(s.a.y, s.b.y) > y + 1.7 || Math.max(s.a.y, s.b.y) < y - 1.2) continue;
      const L = Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z), n = Math.max(1, Math.ceil(L / 0.2));
      for (let k = 0; k <= n; k++) { const t = k / n, dx = Math.max(0, Math.abs(s.a.x + (s.b.x - s.a.x) * t - x) - hx), dz = Math.max(0, Math.abs(s.a.z + (s.b.z - s.a.z) * t - z) - hz); if (dx * dx + dz * dz < folga * folga) return true; }
    }
    return false;
  };
  return { segs, barra };
}

/* a boca do morro: o pé da escadaria principal */
export function entrada({ caminhos, entradas }) {
  if (entradas && entradas.length) return entradas[0];
  let e = null;
  for (const n of caminhos.nos) if (!e || n.x < e.x) e = n;
  return e;
}

const cache = new WeakMap();
/* `heightAt` assenta o que fica no chão de terra; sem ele a cota sai dos nós do caminho */
export function moveisDaFavela(montada, heightAt = null) {
  if (!cache.has(montada)) cache.set(montada, mobiliar(montada, heightAt));
  return cache.get(montada);
}

function mobiliar(montada, heightAt) {
  const out = [], pecas = montada.pecas.filter(p => !p.movel), linha = linhaDosCaminhos(montada.caminhos);
  // paredes por célula de 4 m: toda pergunta de lugar é local
  const G = 4, grade = new Map();
  const cel = (x0, x1, z0, z1, f) => { for (let i = Math.floor(x0 / G); i <= x1 / G; i++) for (let j = Math.floor(z0 / G); j <= z1 / G; j++) f(i * 1000 + j); };
  const entra = b => cel(b.x0, b.x1, b.z0, b.z1, k => { if (!grade.has(k)) grade.set(k, []); grade.get(k).push(b); });
  pecas.forEach(entra);
  const ocupado = (x0, x1, y0, y1, z0, z1) => { let sim = false; cel(x0, x1, z0, z1, k => { if (!sim) for (const b of grade.get(k) || []) if (b.x0 < x1 && b.x1 > x0 && b.z0 < z1 && b.z1 > z0 && b.y0 < y1 && b.y1 > y0) { sim = true; break; } }); return sim; };
  /* vão das portas: 1,1 m para dentro e para fora ficam livres */
  const portas = montada.casas.filter(c => c.porta).map(c => { const p = c.porta, a = p.z0 !== undefined; const fx = p.face === 'L' ? c.x1 : c.x0, fz = p.face === 'S' ? c.z1 : c.z0; return a ? { x0: fx - 1.1, x1: fx + 1.1, z0: p.z0 - 0.1, z1: p.z1 + 0.1, y: p.y0 } : { x0: p.x0 - 0.1, x1: p.x1 + 0.1, z0: fz - 1.1, z1: fz + 1.1, y: p.y0 }; });
  /* chegada de passarela, prancha e escada: 0,8 m em volta da ponta do piso */
  const naPorta = (x, z, hx, hz, y) => portas.some(p => Math.abs(p.y - y) < 1.5 && x - hx < p.x1 && x + hx > p.x0 && z - hz < p.z1 && z + hz > p.z0);

  /* cota do chão; sem o relevo, a dos nós do caminho em volta */
  const chao = heightAt || ((x, z) => {
    let s = 0, w = 0; for (const n of montada.caminhos.nos) { const d = Math.hypot(n.x - x, n.z - z); if (d < 9) { const k = 1 / (0.05 + d * d) ** 2; s += n.y * k; w += k; } }
    return w ? s / w : montada.casas[0].y0;
  });
  /* esta peça deixaria um canto em que o corpo cabe e de onde não sai (cai-se nele da laje de cima)? São os pedaços
     de chão em volta dela, sem ela e com ela: se aumentam, ela fechou um */
  function fechaCanto(caixas, y) {
    const P = 0.18, R = 0.41, barra = q => !q.noCollide && q.y0 < y + 1.6 && q.y1 > y + 0.15, dela = caixas.filter(barra), duros = []; if (!dela.length) return false;
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const q of dela) { a = Math.min(a, q.x0 - 1); b = Math.max(b, q.x1 + 1); c = Math.min(c, q.z0 - 1); d = Math.max(d, q.z1 + 1); }
    cel(a, b, c, d, k => { for (const q of grade.get(k) || []) for (const w of q.caixas || [q]) if (w.x0 < b + R && w.x1 > a - R && w.z0 < d + R && w.z1 > c - R && barra(w) && !duros.includes(w)) duros.push(w); });
    if (!duros.length) return false;
    // casa da grade: 2 cabe com ela, 1 só sem ela, 0 não cabe; a borda é 0
    const nx = Math.ceil((b - a) / P) + 2, nz = Math.ceil((d - c) / P) + 2, cabe = new Uint8Array(nx * nz), pilha = new Int32Array(nx * nz);
    for (let j = 1; j < nz - 1; j++) cabe.fill(2, j * nx + 1, j * nx + nx - 1);
    for (const [l, v] of [[dela, 1], [duros, 0]]) for (const q of l) for (let j = Math.max(1, Math.ceil((q.z0 - R - c) / P + 0.5)); j < nz - 1; j++) {
      const z = c + (j - 0.5) * P, u = Math.max(q.z0 - z, z - q.z1, 0); if (u >= R) break;
      const w = Math.sqrt(R * R - u * u), i0 = Math.max(1, Math.ceil((q.x0 - w - a) / P + 0.5)), i1 = Math.min(nx - 1, Math.floor((q.x1 + w - a) / P + 0.5) + 1); if (i1 > i0) cabe.fill(v, j * nx + i0, j * nx + i1);
    }
    const pedacos = min => { const g = cabe.slice(); let n = 0; for (let k = nx; k < g.length - nx; k++) if (g[k] >= min) { n++; let t = 0; g[k] = 0; pilha[t++] = k; while (t) { const q = pilha[--t]; for (let f = 0; f < 4; f++) { const v = f === 0 ? q - 1 : f === 1 ? q + 1 : f === 2 ? q - nx : q + nx; if (g[v] >= min) { g[v] = 0; pilha[t++] = v; } } } } return n; };
    const com = pedacos(2); return com > 1 && com > pedacos(1);
  }
  /* põe o móvel se couber: sem parede dentro dele, fora da passagem, da porta e do posto.
     `y` nulo é no chão de terra: assenta no ponto mais baixo da pegada, e ladeira não serve */
  function poe(tipo, x, y, z, giro, extra = {}, { folga = FOLGA_BECO, alto = TIPOS[tipo].h, livre = false, ladeira = 0.22 } = {}) {
    const [hx, hz] = pegada(tipo, giro);
    if (y === null) {
      let alta = -Infinity; y = Infinity;
      for (const i of [-1, 0, 1]) for (const k of [-1, 0, 1]) { const h = chao(x + i * hx, z + k * hz); y = Math.min(y, h); alta = Math.max(alta, h); }
      if (alta - y > ladeira) return null;
    } else if (chao(x, z) > y + 0.1) return null;                    // na laje que entra pela encosta, debaixo da terra não se põe nada
    // o eixo é convexo para fora do morro: o ponto da pegada mais perto dele é sempre um canto
    const copa = TIPOS[tipo].copa || 0;
    if (x < 505 && [[-hx, -hz], [-hx, hz], [hx, -hz], [hx, hz]].some(([a, b]) => doEixo(heightAt, x + a, z + b) - copa < RECUO)) return null;
    if (!livre && (ocupado(x - hx + 0.02, x + hx - 0.02, y + 0.06, y + alto, z - hz + 0.02, z + hz - 0.02) || linha.barra(x, z, hx, hz, y, folga) || naPorta(x, z, hx, hz, y))) return null;
    const m = { tipo, x, y, z, giro, ...extra, caixas: [...TIPOS[tipo].caixas, ...((extra.trafo && TIPOS[tipo].trafo) || [])].map(c => caixaNoMundo(c, x, y, z, giro)) };
    if (!m.caixas.every(q => livreParaMovel(montada, q)) || (!livre && fechaCanto(m.caixas, y))) return null;
    out.push(m);
    // o próximo não entra na pegada deste, nem debaixo do tampo da mesa
    entra({ x0: x - hx, x1: x + hx, y0: y, y1: y + alto, z0: z - hz, z1: z + hz, caixas: m.caixas });
    return m;
  }
  /* encosta numa das paredes do cômodo, no primeiro lugar livre a partir de um sorteado */
  function encosta(tipo, q, rng, lados = 'NSOL', extra, op) {
    const ordem = [...lados].map(l => [rng(), l]).sort((a, b) => a[0] - b[0]);
    for (const [, l] of ordem) {
      const [hx, hz] = pegada(tipo, GIRO[l]), aoX = l === 'N' || l === 'S', a = aoX ? q.x0 + hx : q.z0 + hz, b = aoX ? q.x1 - hx : q.z1 - hz;
      if (b < a) continue;
      const n = Math.max(1, Math.round((b - a) / 0.25)), i0 = rng() < 0.5 ? 0 : n;      // começa por um canto
      for (let i = 0; i <= n; i++) {
        const t = a + (b - a) * Math.abs(i0 - i) / n;
        const m = poe(tipo, aoX ? t : l === 'O' ? q.x0 + hx : q.x1 - hx, q.y, aoX ? (l === 'N' ? q.z0 + hz : q.z1 - hz) : t, GIRO[l], extra, op);
        if (m) return m;
      }
    }
    return null;
  }

  /* `n` peças do tipo dentro de um retângulo, a `longe` uma da outra; na 'borda', encostadas no limite dele */
  function espalha(tipo, q, n, y, longe, rng, extra = {}, onde = '') {
    const feitas = [];
    for (let k = 0; k < 60 && feitas.length < n; k++) {
      let x = q.x0 + 0.5 + rng() * (q.x1 - q.x0 - 1), z = q.z0 + 0.5 + rng() * (q.z1 - q.z0 - 1); const lado = Math.floor(rng() * 4), p = TIPOS[tipo].p / 2 + 0.1;
      if (onde) { if (lado === 0) x = q.x0 + p; else if (lado === 1) x = q.x1 - p; else if (lado === 2) z = q.z0 + p; else z = q.z1 - p; }
      if (feitas.some(m => Math.hypot(m.x - x, m.z - z) < longe)) continue;
      const m = poe(tipo, x, y, z, onde ? [PI / 2, -PI / 2, 0, PI][lado] : Math.floor(rng() * 4) * PI / 2, { semente: Math.floor(rng() * 256), ...extra });
      if (m) feitas.push(m);
    }
    return feitas;
  }
  /* passagem que não é linha de caminho (carro, boca do pórtico): nenhum móvel entra */
  const reserva = (x0, x1, z0, z1, y) => entra({ x0, x1, y0: y - 1, y1: y + 2.4, z0, z1 });
  const A = { poe, encosta, espalha, ocupado, linha, pecas, chao, out, reserva, cel, grade };
  marcos(montada, A);                      // primeiro os lugares: o resto se arruma em volta deles
  casas(montada, A); naFachada(montada, A); becos(montada, A);
  return out;
}

/* mesa de plástico com as cadeiras dela, e às vezes o guarda-sol */
function mesaBar(poe, x, y, z, rng, sol, op) {
  const m = poe('mesa', x, y, z, 0, { cor: 0xf0b400, bar: true }, op); if (!m) return null;
  y = m.y;
  for (const [a, b, g] of [[-0.72, 0, PI / 2], [0.72, 0, -PI / 2], [0, -0.62, 0], [0, 0.62, PI]]) if (rng() < 0.7) poe('cadeira', x + a, y, z + b, g, { cor: 0xf0b400 }, op);
  if (sol) poe('guardasol', x, y, z, 0, { cor: sol }, { livre: true });
  return m;
}

/* ---------------- dentro das casas e em cima das lajes ---------------- */
/* o que se faz na laje em que se anda: churrasco, piscina, descanso ou obra */
const VIDA_DE_LAJE = [['mesaBar', 'churrasqueira', 'isopor', 'vaso'], ['piscininha', 'cadeira', 'isopor', 'som', 'cadeira'], ['sofaVelho', 'engradado', 'vaso', 'som', 'vaso'], ['tijolos', 'cimento', 'carrinhoMao', 'latao'], ['guardasol', 'cadeira', 'cadeira', 'isopor', 'vaso']];
const MIUDOS = ['vaso', 'cadeira', 'tijolos', 'churrasqueira', 'vaso', 'piscininha', 'engradado', 'cadeira', 'sofaVelho', 'vaso', 'pneu', 'cadeira', 'tijolos', 'vaso'];
function casas(montada, { poe, encosta, linha }) {
  let vida = 0;
  for (const c of montada.casas) {
    if (c.uso !== 'casa') continue;
    const rng = sorteio(c.semente ^ 0x51AB), cor = () => TINTAS[Math.floor(rng() * TINTAS.length)];
    if (c.entravel) {
      const q = { x0: c.x0 + ESP, x1: c.x1 - ESP, z0: c.z0 + ESP, z1: c.z1 - ESP, y: c.y0 }, op = { folga: 0.5 }, jeito = c.semente % 4;
      const lista = [['cama', 'fogao', 'geladeira', 'mesa'], ['sofa', 'rack', 'armario', 'geladeira'], ['casal', 'armario', 'rack', 'fogao'], ['pia', 'fogao', 'geladeira', 'sofa']][jeito];
      for (const t of lista) { const m = encosta(t, q, rng, 'NSOL', { cor: cor(), dentro: true }, op); if (m && t === 'mesa') encosta('cadeira', q, rng, 'NSOL', { cor: cor(), dentro: true }, op); }
      if (jeito !== 3) encosta('botijao', q, rng, 'NSOL', { cor: 0x3f6f9a, dentro: true }, op);
    }
    // laje: a borda leva o que é alto, o meio fica livre para andar
    const y = c.laje, q = { x0: c.x0 + 0.24, x1: (c.telha ? c.telha.x1 : c.x1) - 0.24, z0: c.z0 + 0.24, z1: c.z1 - 0.24, y }, op = { folga: 0.7 };
    if (typeof y !== 'number') continue;
    const larg = q.z1 - q.z0, usada = c.pisavel || linha.segs.some(s => s.tipo === 'laje' && Math.abs(s.a.y - y) < 1 && s.a.x > c.x0 && s.a.x < c.x1 && s.a.z > c.z0 && s.a.z < c.z1);
    if (rng() < (usada ? 0.2 : 0.42) && larg > 3.4) encosta(rng() < 0.55 ? 'puxadinho' : 'cobertura', q, rng, 'NSOL', { cor: cor(), semente: c.semente >>> 3 }, op);
    if (rng() < 0.78) encosta('caixadagua', q, rng, 'LNS', { cor: rng() < 0.86 ? 0x2f78b8 : 0x8fa3a8 }, op);
    if (!c.pisavel) for (const [x, z] of [[c.x0 + 0.13, c.z0 + 0.13], [c.x0 + 0.13, c.z1 - 0.13], [q.x1 + 0.11, c.z0 + 0.13], [q.x1 + 0.11, c.z1 - 0.13]]) if (rng() < 0.34) poe('espera', x, y, z, 0, { semente: Math.floor(rng() * 256) }, { folga: 0.5 });
    if (c.pisavel) {
      for (const t of VIDA_DE_LAJE[vida++ % VIDA_DE_LAJE.length]) {
        if (t !== 'mesaBar') { encosta(t, q, rng, 'NSOL', { cor: cor(), semente: Math.floor(rng() * 256) }, op); continue; }
        for (let k = 0, m = null; k < 14 && !m; k++) m = mesaBar(poe, q.x0 + 0.9 + rng() * Math.max(0, q.x1 - q.x0 - 1.8), y, q.z0 + 0.9 + rng() * Math.max(0, larg - 1.8), rng, vida % 2 ? cor() : 0, op);
      }
    } else for (let k = 0, n = usada ? 2 : Math.floor(rng() * 2.2); k < n; k++) encosta(MIUDOS[Math.floor(rng() * MIUDOS.length)], q, rng, 'NSOL', { cor: cor(), semente: Math.floor(rng() * 256) }, op);
  }
}

/* ---------------- sacada e ar-condicionado: do segundo andar da rua para cima ---------------- */
function naFachada(montada, { poe, ocupado }) {
  for (const c of montada.casas) {
    if (c.uso !== 'casa') continue;
    const rng = sorteio(c.semente ^ 0x5ACA);
    c.andares.forEach((a, k) => {
      for (const l of ['O', 'L']) {
        // na encosta o primeiro andar dá para o beco de baixo; o de cima começa em y0
        const rua = l === 'L' ? c.y0 : c.andares[0].y0, vista = c.entravel && Math.abs(a.y0 - c.y0) < 0.1;
        if (a.y0 < rua + 2.3) continue;
        const s = l === 'L' ? 1 : -1, f = l === 'L' ? c.x1 : c.x0, giro = l === 'L' ? PI / 2 : -PI / 2, larg = c.z1 - c.z0;
        // na casa em que se entra a janela do vale fica livre: a sacada só nas outras
        if (!vista && larg > 3.2 && rng() < 0.30) {
          const z = c.z0 + 1.35 + rng() * (larg - 2.7), x = f + s * 0.43;
          if (!ocupado(x - 0.4, x + 0.4, a.y0 - 0.3, a.y0 + 2.2, z - 1.2, z + 1.2)) { const m = poe('sacada', x, a.y0, z, giro, { cor: TINTAS[Math.floor(rng() * TINTAS.length)], semente: Math.floor(rng() * 256) }, { folga: 0.4, alto: 1.05 }); if (m) { m.parede = { casa: c.id, face: l, u0: z - 1.25, u1: z + 1.25, y0: a.y0, y1: a.y0 + 2.2 }; continue; } }
        }
        if (rng() < 0.26) {
          const z = rng() < 0.5 ? c.z0 + 0.6 : c.z1 - 0.6, x = f + s * 0.17;
          if (!ocupado(x - 0.12, x + 0.12, a.y0 + 0.3, a.y0 + 1.1, z - 0.4, z + 0.4)) { const m = poe('condensador', x, a.y0 + 0.42, z, giro, {}, { folga: 0.3 }); if (m) m.parede = { casa: c.id, face: l, u0: z - 0.45, u1: z + 0.45, y0: a.y0 + 0.4, y1: a.y0 + 1.1 }; }
        }
      }
    });
  }
}

/* ---------------- nos becos: encostado na parede dos dois lados ---------------- */
function becos(montada, { poe, linha, cel, grade }) {
  const rng = sorteio(0xBEC0), RUA = ['vaso', 'botijao', 'engradado', 'pneu', 'lixeira', 'vaso', 'sacoLixo', 'cadeira', 'moto', 'vaso', 'bicicleta', 'engradado', 'sofaVelho', 'tijolos', 'vaso', 'placa', 'latao'];
  /* a primeira parede para o lado (dx, dz), até 3 m */
  const parede = (x, y, z, dx, dz) => {
    let d = 3.2;
    cel(Math.min(x, x + dx * d), Math.max(x, x + dx * d), Math.min(z, z + dz * d), Math.max(z, z + dz * d), k => { for (const p of grade.get(k) || []) {
      if (!p.parte || p.y0 > y + 0.4 || p.y1 < y + 0.9 || p.noCollide || p.noBullet) continue;      // sem `parte` é móvel já posto
      if (dx) { if (z < p.z0 + 0.3 || z > p.z1 - 0.3) continue; const f = dx > 0 ? p.x0 - x : x - p.x1; if (f >= 0 && f < d) d = f; }
      else { if (x < p.x0 + 0.3 || x > p.x1 - 0.3) continue; const f = dz > 0 ? p.z0 - z : z - p.z1; if (f >= 0 && f < d) d = f; }
    } });
    return d < 3.2 ? d : null;
  };
  // poste de luz primeiro: é o que não pode faltar no beco
  const postes = [], nobre = s => (montada.portoes || []).length > 1 && s.a.x > 519.9 && Math.min(s.a.z, s.b.z) > montada.portoes[0].z - 0.5 && Math.max(s.a.z, s.b.z) < montada.portoes[1].z + 0.5;     // no jardim do chefe a fiação é enterrada
  for (const s of linha.segs) {
    if (s.tipo !== 'chao' || Math.abs(s.a.y - s.b.y) > 0.15 || nobre(s)) continue;
    const aoZ = Math.abs(s.b.z - s.a.z) > Math.abs(s.b.x - s.a.x), L = Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z);
    for (let t = Math.min(1.2, L / 2); t < L; t += 4) {
      const x = s.a.x + (s.b.x - s.a.x) * t / L, z = s.a.z + (s.b.z - s.a.z) * t / L;
      if (postes.some(q => Math.hypot(q.x - x, q.z - z) < 13 && Math.abs(q.y - s.a.y) < 4)) continue;
      for (const l of [1, -1]) {
        const dx = aoZ ? l : 0, dz = aoZ ? 0 : l, d = parede(x, s.a.y, z, dx, dz);
        if (d === null || d < 1.04) continue;
        const m = poe('poste', x + dx * (d - 0.13), s.a.y, z + dz * (d - 0.13), dx ? (dx > 0 ? -PI / 2 : PI / 2) : dz > 0 ? PI : 0, { trafo: postes.length % 3 === 0 }, { alto: 6.6 });
        if (m) { postes.push(m); break; }
      }
      // beco apertado demais para o poste: a luminária vai na parede
      if (!postes.some(q => Math.hypot(q.x - x, q.z - z) < 4)) for (const l of [1, -1]) {
        const dx = aoZ ? l : 0, dz = aoZ ? 0 : l, d = parede(x, s.a.y + 3.7, z, dx, dz);
        if (d === null) continue;
        postes.push(poe('braco', x + dx * d, s.a.y + 4.1, z + dz * d, dx ? (dx > 0 ? -PI / 2 : PI / 2) : dz > 0 ? PI : 0, {}, { livre: true })); break;
      }
    }
  }
  let motos = 0, sofas = 0;
  for (const s of linha.segs) {
    if (s.tipo !== 'chao' || Math.abs(s.a.y - s.b.y) > 0.15 || nobre(s)) continue;
    const aoZ = Math.abs(s.b.z - s.a.z) > Math.abs(s.b.x - s.a.x), L = Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z);
    for (let t = 0.4; t < L; t += 1.3) for (const l of [-1, 1]) {
      if (rng() > 0.40) continue;
      const x = s.a.x + (s.b.x - s.a.x) * t / L, z = s.a.z + (s.b.z - s.a.z) * t / L, dx = aoZ ? l : 0, dz = aoZ ? 0 : l, d = parede(x, s.a.y, z, dx, dz);
      if (d === null) continue;
      let tipo = RUA[Math.floor(rng() * RUA.length)];
      if ((tipo === 'moto' && motos > 4) || (tipo === 'sofaVelho' && sofas > 3)) tipo = 'vaso';
      const giro = dx ? (dx > 0 ? -PI / 2 : PI / 2) : dz > 0 ? PI : 0;
      // moto e bicicleta ficam paralelas à parede
      const g = tipo === 'moto' || tipo === 'bicicleta' ? giro + PI / 2 : giro, f = tipo === 'moto' || tipo === 'bicicleta' ? TIPOS[tipo].l : TIPOS[tipo].p, r = d - f / 2 - 0.03;
      const m = poe(tipo, x + dx * r, s.a.y, z + dz * r, g, { cor: TINTAS[Math.floor(rng() * TINTAS.length)], semente: Math.floor(rng() * 256) });
      if (m) { motos += tipo === 'moto'; sofas += tipo === 'sofaVelho'; }
    }
  }
}

/* ---------------- os lugares: entrada, bar, mototáxi, praça, capela, campinho, mirante ---------------- */
function marcos(montada, A) {
  const { poe, encosta, espalha, linha, ocupado, chao, out, reserva } = A, M = montada.marcos || {}, por = uso => montada.casas.filter(c => c.uso === uso), op = { folga: 0.5 };
  const dentro = c => ({ x0: c.x0 + ESP, x1: c.x1 - ESP, z0: c.z0 + ESP, z1: c.z1 - ESP, y: c.y0 });

  // a entrada: pórtico sobre a passagem, com os pilares fora de todo caminho
  const e = entrada(montada);
  if (e) {
    let m = null;
    for (const dx of [6.6, 6.0, 5.4, 4.8, 7.2, 3.0, 1.5, 0]) for (const dz of [0, -0.4, 0.4, -0.8, 0.8]) {
      if (m) continue;
      const x = e.x - dx, z = e.z + dz, y = Math.max(chao(x, z - 3), chao(x, z + 3));
      if ([-3.05, 3.05].some(k => linha.barra(x, z + k, 0.27, 0.27, y, 0.62) || ocupado(x - 0.27, x + 0.27, y + 0.1, y + 5, z + k - 0.27, z + k + 0.27))) continue;
      m = poe('portico', x, y, z, -PI / 2, {}, { livre: true });
    }
    if (m) {
      // o vão é passagem de carro, e atrás dele o carro chega ao pé da escadaria; o tonel aceso fica do lado de fora do pilar
      reserva(m.x - 4, m.x + 1.2, m.z - 2.8, m.z + 2.8, m.y); reserva(e.x - 3.9, e.x - 0.4, e.z - 1.2, e.z + 4.4, e.y); reserva(m.x - 1.4, e.x - 0.8, m.z + 3.4, m.z + 5.4, m.y);
      for (const [dx, dz, t] of [[0.55, -3.85, 'fogueira'], [-0.15, -3.75, 'latao'], [0.45, -4.6, 'pneu'], [0.55, 3.6, 'latao']]) poe(t, m.x + dx, null, m.z + dz, 0, { semente: Math.floor((dx + dz + 9) * 37) });
    }
  }
  for (const c of por('bar')) {
    const rng = sorteio(c.semente ^ 0xBA2), q = dentro(c);
    encosta('freezer', q, rng, 'NSL', { dentro: true }, op); encosta('prateleira', q, rng, 'LSN', { dentro: true }, { folga: 0.1 }); encosta('fliper', q, rng, 'NSL', { dentro: true }, op); encosta('som', q, rng, 'NSL', { dentro: true }, op); encosta('sinuca', q, rng, 'LSN', { dentro: true }, op);
    // banqueta no balcão, e as mesas amarelas no terreiro do lado: na frente do pórtico elas fechavam a entrada
    for (let z = c.z0 + 1.6; z < c.z1 - 1.2; z += 1.05) poe('banqueta', c.x0 - 0.34, null, z, 0, { cor: 0xc8321f });
    let n = 0;
    for (const z of [c.z1 + 1.3, c.z1 + 3.5, c.z1 + 5.6, c.z0 - 1.6]) for (let x = c.x0 + 0.2; x < c.x1 + 1; x += 0.3) if (n < 5 && mesaBar(poe, x, null, z, rng, n % 2 ? 0 : [0xf0b400, 0xc8321f, 0xf0b400][n >> 1])) { n++; x += 1.9; }
  }
  // moto parada dos dois lados da cobertura: o meio é passagem
  const motos = (q, rng) => { for (const x of [q.x0 + 0.5, q.x1 - 0.5]) for (const z of [q.z0 + 1.15, q.z1 - 1.15]) poe('moto', x, null, z, rng() < 0.5 ? 0 : PI, { cor: TINTAS[Math.floor(rng() * 8)], semente: Math.floor(rng() * 256) }, { folga: 0.7 }); };
  if (M.mototaxi) motos(M.mototaxi, sorteio(0x307));
  for (const c of por('mototaxi')) motos(c, sorteio(c.semente ^ 0x307));
  for (const c of por('barbearia')) { const q = dentro(c), rng = sorteio(c.semente ^ 0xBA8); encosta('bancada', q, rng, 'NSOL', { dentro: true, espelho: true }, op); for (let k = 0; k < 2; k++) poe('barbeiro', (c.x0 + c.x1) / 2 + (k - 0.5) * 1.3, c.y0, (c.z0 + c.z1) / 2, 0, { cor: 0xa8202c, dentro: true }, op); encosta('banco', q, rng, 'NSOL', { cor: 0x5a3d22, dentro: true }, op); }
  for (const c of por('igreja')) {                                   // bancos de frente para o altar, corredor no meio
    const cz = (c.z0 + c.z1) / 2, fora = c.porta && c.porta.face === 'L' ? c.x1 : c.x0 - 2.6;
    reserva(fora, fora + 2.6, c.z0 + 0.2, c.z1 - 0.2, c.y0);        // o adro é de quem chega: o inimigo ginga na frente do degrau e enroscava no vaso
    for (let k = 0; k < 2; k++) for (const l of [-1, 1]) poe('bancoIgreja', c.x0 + 1.6 + k * 0.95, c.y0, cz + l * 1.68, -PI / 2, { cor: 0x6e4a2c, dentro: true });     // duas filas: na terceira o fiel ficava preso atrás do altar
  }
  // letreiro em cima da laje do comércio, virado para quem vem da estrada
  const letreiro = (q, y, arte) => poe('letreiro', q.x0 + 0.1, y, (q.z0 + q.z1) / 2, -PI / 2, { arte }, { livre: true });
  for (const c of por('bar')) letreiro({ ...c, x0: c.x0 - 0.7 }, c.laje, 'BAR');
  for (const c of por('barbearia')) letreiro(c, c.laje, 'BARBEARIA');
  if (M.mototaxi) letreiro(M.mototaxi, M.mototaxi.y + 2.62, 'MOTOTAXI');
  for (const c of por('mototaxi')) letreiro(c, c.laje, 'MOTOTAXI');

  if (M.praca) {
    const rng = sorteio(0x92ACA); let n = 0;
    for (let k = 0; k < 40 && n < 3; k++) { const x = M.praca.x0 + 1 + rng() * (M.praca.x1 - M.praca.x0 - 2), z = M.praca.z0 + 1 + rng() * (M.praca.z1 - M.praca.z0 - 2); if (mesaBar(poe, x, M.praca.y, z, rng, [0x2f6da8, 0, 0xc8321f][n])) n++; }
    espalha('churrasqueira', M.praca, 1, M.praca.y, 1, sorteio(0x92A)); espalha('vaso', M.praca, 3, M.praca.y, 1.5, sorteio(0x92B));
  }
  for (const p of montada.pecas) if (p.parte === 'canteiro') poe('arvore', (p.x0 + p.x1) / 2, p.y1, (p.z0 + p.z1) / 2, 0, { semente: 5 }, { livre: true });
  if (M.campinho) {
    const q = M.campinho;
    for (const g of q.gols || []) poe('gol', g.x, null, g.z, g.giro || 0, {}, { folga: 0.6 });
    // tela atrás dos dois gols, onde não é caminho
    for (const z of [q.z0 + 0.2, q.z1 - 0.3]) for (let a = q.x0 + 1.6; a < q.x1 - 1.4; a += 3) poe('alambrado', a, null, z, 0, {}, { folga: 0.7 });
    espalha('banco', q, 3, null, 4, sorteio(0xCA3), { cor: 0x3f7a4a }, 'borda');
  }
  if (M.mirante) {
    const q = M.mirante, r = sorteio(0x317A);
    if (q.torre) poe('guarita', (q.torre.x0 + q.torre.x1) / 2, q.torre.y, (q.torre.z0 + q.torre.z1) / 2, 0, {}, { livre: true });
    for (const [t, n] of [['fogueira', 1], ['sofaVelho', 1], ['cadeira', 3], ['engradado', 2], ['vaso', 3], ['som', 1]]) espalha(t, q, n, null, 1.2, r, { cor: 0xf0b400 }, 'borda');
  }
  if (M.baile) {                                                     // o baile: treliça de luz na frente do paredão, torre de som dos dois lados do palco, comida, mesa e isopor em volta
    const q = M.baile, som = montada.pecas.find(p => p.parte === 'som'), r = sorteio(0xBA11E);
    if (som) poe('trelica', (som.x0 + som.x1) / 2, null, som.z1 + 0.25, 0, {}, { livre: true, ladeira: 1 });
    const palco = montada.pecas.find(p => p.parte === 'palco');
    if (palco) for (const x of [palco.x0 - 0.75, palco.x1 + 0.75]) for (const dz of [0.6, 1.1, 1.8, 2.6]) if (poe('torreSom', x, null, palco.z0 + dz, 0, {}, { ladeira: 0.4 })) break;
    let feitas = 0; for (const [x, z, g] of [[0.9, 0.62, PI / 2], [0.9, 0.42, PI / 2], [0.9, 0.24, PI / 2], [6, 0.97, PI], [9.5, 0.97, PI]]) if (feitas < 2 && poe('carrocinha', q.x0 + x, null, q.z0 + (q.z1 - q.z0) * z, g, { cor: [0xc8321f, 0x2f6da8][feitas], semente: feitas }, { ladeira: 0.4 })) feitas++;
    // a lona da bebida e mais uma caixa de cada lado da pista, viradas para quem dança
    for (const [lado, zs] of [[-1, [0.70, 0.78, 0.55, 0.88]], [1, [0.80, 0.70, 0.90]]]) for (const k of zs) if (poe('tenda', lado < 0 ? q.x0 + 1.15 : q.x1 - 1.15, null, q.z0 + (q.z1 - q.z0) * k, -lado * PI / 2, { cor: lado < 0 ? 0x2f6da8 : 0xf0b400 }, { ladeira: 0.4 })) break;
    for (const lado of [-1, 1]) for (const k of [0.50, 0.44, 0.38, 0.56]) if (poe('torreSom', lado < 0 ? q.x0 + 0.55 : q.x1 - 0.55, null, q.z0 + (q.z1 - q.z0) * k, -lado * PI / 2, {}, { ladeira: 0.4 })) break;
    let mesas = 0; for (let k = 0; k < 40 && mesas < 4; k++) if (mesaBar(poe, q.x0 + 1.2 + r() * (q.x1 - q.x0 - 2.4), null, q.z0 + 5 + r() * (q.z1 - q.z0 - 6), r, mesas % 2 ? 0 : [0xc8321f, 0x2f6da8][mesas >> 1])) mesas++;
    for (const [t, n] of [['isopor', 4], ['engradado', 2], ['latao', 2], ['cadeira', 2], ['sofaVelho', 1], ['fogueira', 1], ['lixeira', 2]]) espalha(t, q, n, null, 1.4, r, { cor: 0xf0b400 }, 'borda');
  }
  // a caixa d'água da comunidade: no alto do sul, com o mural virado para a estrada
  const alto = montada.casas.filter(c => c.x1 > 528 && c.uso === 'casa' && c.z0 > montada.lugar.z);
  if (alto.length) for (let z = Math.min(...alto.map(c => c.z0)) + 6, posto = null; z < Math.max(...alto.map(c => c.z1)) && !posto; z += 0.6) for (let x = 535.5; x > 526 && !posto; x -= 0.5) posto = poe('reservatorio', x, null, z, -PI / 2, {}, { folga: 0.9, ladeira: 0.5 });
  if (!out.some(m => m.tipo === 'reservatorio')) for (const c of montada.casas.filter(q => q.uso === 'casa' && q.z0 > montada.lugar.z && q.x1 - q.x0 > 4.7 && q.z1 - q.z0 > 4.7).sort((a, b) => b.laje - a.laje || b.x1 - b.x0 - a.x1 + a.x0)) {
    const x1 = c.telha ? c.telha.x1 : c.x1; if (x1 - c.x0 < 4.7) continue;
    if (poe('tanqueLaje', c.x0 + 2.35, c.laje, (c.z0 + c.z1) / 2, -PI / 2, {}, { folga: 0.8 })) break;
  }
  // escada caracol: no pé de uma parede, onde há largo
  let voltas = 0;
  for (const c of [...montada.casas].sort((a, b) => a.x0 - b.x0)) for (const [l, x, z] of [['S', c.x1 - 1.0, c.z1 + 0.88], ['N', c.x1 - 1.0, c.z0 - 0.88], ['S', c.x0 + 1.0, c.z1 + 0.88], ['N', c.x0 + 1.0, c.z0 - 0.88], ['O', c.x0 - 0.88, (c.z0 + c.z1) / 2]]) if (voltas < 2 && c.uso === 'casa' && !out.some(m => m.tipo === 'caracol' && Math.hypot(m.x - x, m.z - z) < 24) && poe('caracol', x, null, z, 0, { cor: TINTAS[voltas * 3 + 1], lado: l }, { folga: 0.85, ladeira: 0.3 })) voltas++;
  mansao(montada, A);
  // posto de guarda: sacos de areia na frente de quem vigia, virados para a estrada. No largo não: ali passa carro
  for (const g of montada.guardas) if (g.x > 470 && (g.tipo === 'portao' || g.tipo === 'vigia')) poe('sacos', g.x - 1.15, g.y, g.z, -PI / 2, {});
}

/* ---------------- a mansão do chefe: sala, garagem, piscina e jardim ---------------- */
function mansao(montada, { poe, encosta, espalha }) {
  const c = montada.casas.find(q => q.uso === 'mansao'), S = montada.chefe && montada.chefe.sala, rng = sorteio(0xC4EF), op = { folga: 0.55 }, d = { dentro: true };
  if (!c) return;
  if (S) {
    const q = { x0: S.x0 + 0.03, x1: S.x1 - 0.03, z0: S.z0 + 0.03, z1: S.z1 - 0.03, y: S.y }, zc = (q.z0 + q.z1) / 2;
    // o trono no meio da parede do fundo, de frente para a vista; o resto se arruma em volta
    let t = null; for (const dz of [0.6, 0, 1.2, -0.6, 1.8, -1.2, 2.4]) t = t || poe('trono', q.x1 - 0.5, q.y, zc + dz, -PI / 2, d, op);
    if (!t) t = encosta('trono', q, rng, 'LSN', d, op);
    if (t) poe('tapete', t.x - 1.9, q.y, t.z, PI / 2, d, { livre: true });
    encosta('telao', q, rng, 'NSO', d, op); encosta('sofaLuxo', q, rng, 'SNO', d, op); encosta('cofre', q, rng, 'NSL', d, op);
    for (const [x, z] of [[q.x0 + 1.6, zc - 1.4], [q.x0 + 1.6, zc + 1.2], [q.x0 + 2.2, zc]]) if (poe('mesaCentro', x, q.y, z, 0, d, op)) break;
    for (let k = 0; k < 2; k++) encosta('vasoLuxo', q, rng, 'LNS', d, op);
  }
  // garagem: o carro do chefe ao lado da passagem, e a moto do segurança
  const g = (c.portas || []).find(p => p.face === 'N');
  if (g) for (const x of [g.x1 + 0.2, g.x1 - 0.9, g.x0 + 0.9, g.x1 + 1.6]) if (poe('carrao', x, c.y0, c.z0 + 3.0, PI, { cor: 0xb8121c, dentro: true }, { folga: 0.95 })) break;
  if (g) for (const x of [c.x1 - 0.9, c.x0 + 0.9]) if (poe('moto', x, c.y0, c.z0 + 2.2, 0, { cor: 0x1c1d20, semente: 9, dentro: true }, { folga: 0.8 })) break;
  // dois leões em cada portão, do lado de fora de quem entra
  for (const p of montada.portoes || []) { const fora = p.z < (c.z0 + c.z1) / 2 ? -1 : 1; for (const x of [p.x0 - 0.95, p.x1 + 0.95]) poe('leao', x, null, p.z + fora * 1.05, fora < 0 ? PI : 0, {}, { folga: 0.7, ladeira: 0.4 }); }
  // piscina: espreguiçadeira e guarda-sol na beira, palmeira em volta
  const ag = montada.pecas.find(p => p.parte === 'piscina');
  if (ag) {
    const beira = { x0: ag.x0 - 3.6, x1: Math.min(ag.x1 + 2.0, 535.4), z0: ag.z0 - 2.4, z1: ag.z1 + 2.4 };
    for (let z = ag.z0 + 0.8; z < ag.z1 - 0.5; z += 2.1) { if (poe('espreguicadeira', ag.x1 + 1.3, null, z, -PI / 2, {}, { folga: 0.6 }) === null) poe('espreguicadeira', ag.x1 + 0.7, null, z, 0, {}, { folga: 0.6 }); }
    for (let z = ag.z0 + 1.85; z < ag.z1; z += 4.2) poe('guardasol', ag.x1 + 0.45, null, z, 0, { cor: 0xf4f1ea }, { folga: 0.6 });
    espalha('palmeira', beira, 4, null, 3.4, sorteio(0x9A13), {}, 'borda');
  }
  /* a cobertura: três sofás em volta do fogo debaixo da coberta, ofurô no meio do deque, espreguiçadeira ao sul e o
     bar servido. O caminho por onde o chefe recua, da escada ao parapeito, fica livre */
  const y = c.laje, x0 = c.x0 - 0.2, x1 = c.x1 + 0.2, z1 = c.z1 + 0.2, bar = montada.pecas.find(p => p.parte === 'balcao' && p.casa === c.id && p.y0 > y - 0.1), alto = (t, x, z, giro, cor, extra) => poe(t, x, y, z, giro, { cor, ...extra }, { folga: 0.6 });
  alto('mesaFogo', x0 + 5.5, c.z0 + 6.8, 0); alto('sofaLuxo', x0 + 5.8, c.z0 + 4.4, 0); alto('sofaLuxo', x0 + 3.1, c.z0 + 6.9, PI / 2); alto('sofaLuxo', x0 + 4.2, c.z0 + 8.9, PI);
  alto('ofuro', x0 + 3.8, c.z0 + 16.9, 0); alto('luneta', x0 + 0.65, c.z0 + 13.1, PI / 2); for (const z of [8.4, 10.8]) alto('estante', x1 - 0.12, c.z0 + z, -PI / 2);
  for (const x of [x1 - 1.0, x1 - 2.4, x1 - 5.6, x1 - 7.0]) alto('espreguicadeira', x, z1 - 1.25, 0); alto('guardasol', x1 - 1.7, z1 - 1.2, 0, 0xc8321f);
  // o marco do morro: em cima da coberta, de frente para a estrada
  const coberta = montada.pecas.find(p => p.parte === 'laje' && p.casa === c.id && p.y0 > y + 1);
  if (coberta) poe('vagalume', coberta.x0 + 0.4, coberta.y1, (coberta.z0 + coberta.z1) / 2, -PI / 2, {}, { livre: true });
  if (bar) for (const z of [0.45, 1.4, 2.35]) alto('banqueta', bar.x0 - 0.36, bar.z0 + z, 0, 0xe4dcc8);
  for (const [x, z] of [[x0 + 0.5, c.z0 + 0.2], [x0 + 0.5, c.z0 + 3.9], [x1 - 0.5, z1 - 3.6], [x0 + 0.5, z1 - 0.5], [x1 - 0.5, c.z0 + 14.9], [x0 + 5.2, z1 - 0.5]]) alto('vasoLuxo', x, z, 0);
  const jardim = montada.portoes && montada.portoes[0]; if (jardim) espalha('palmeira', { x0: 520.8, x1: 535.2, z0: jardim.z + 1, z1: c.z0 - 1 }, 4, null, 3.6, sorteio(0x9A14), {}, 'borda');
}
