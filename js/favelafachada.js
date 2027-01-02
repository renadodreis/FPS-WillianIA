//# allFunctionsCalledOnLoad
/* ================================================================
   AS FACHADAS DA FAVELA: janela, porta, loja, cano, cartaz, pichação.

   Os vãos vêm do dado (`janelas`, `porta`, `portas` de cada casa): onde a
   parede tem buraco entra a moldura; onde ela é cheia, a janela é pintada. O
   que sobra de parede lisa ganha o resto, para nenhum trecho da rua ficar nu.
   Tudo rente: nada daqui tem caixa.
   ================================================================ */
import { E, clamp, sorteio } from './favelaobra.js';
import { PELE as P, TRACO as T } from './pelefavela.js';
import { uvDaArte, proporcao, JANELAS_COMUNS } from './favelaatlas.js';
import { PINTADA, faixaEm, tintaAvulsa, AO_FUNDO } from './favelaparede.js';
import { quebra } from './favelapecas.js';

const LUZES = [0xffa43c, 0xffb95e, 0xffc98a, 0xffd9a8, 0xff9a3a, 0xbfd8ff];
/* um comércio por fileira de casa, na vaga mais perto da escadaria, e na rua o que se vê do carro (pelo número da
   casa); o resto da rua é aço de enrolar ou porta */
const LOJAS = { N1: 'LAN', N2: 'SALAO', N3: 'BARBEARIA', N4: 'BAILE', S2: 'BAZAR', S3: 'ACAI', S4: 'GAS', R2: 'PADARIA', R5: 'DEPOSITO', R10: 'MERCADO', R9: 'PASTEL', R13: 'CONSERTO', R3: 'dEnrolar', R8: 'dGaragem', R14: 'dEnrolar' };
export const PICHO = ['pVGL', 'pCRIA', 'pPAZ', 'pLUZ', 'pTAG', 'pCORACAO', 'pAMOR', 'pVIVE', 'pVAGA', 'pESTRELA'], CARTAZES = ['cBAILE', 'cFRETE', 'cFUTEBOL', 'cGATO', 'cPIPA', 'cSAMBA', 'cRIFA', 'cFEIRA'];
const NEON = { LAN: [1, 0.3, 0.85], ACAI: [0.7, 0.35, 1], BAILE: [0.25, 0.85, 1], BARBEARIA: [0.35, 0.6, 1] };
const cruza = (a, u0, u1, y0, y1, d = 0) => u0 < a.u1 + d && u1 > a.u0 - d && y0 < a.y1 && y1 > a.y0;
/* O VIDRO PINTADO QUEBRA (js/quebraveis.js): trinca no 1º tiro; no 2º apaga (a parede atrás dele fica) e cai em cacos
   para fora. `halo`: o da janela acesa, que apaga junto. Cobogó, veneziana de madeira e janela de madeira não têm vidro */
const SEM_VIDRO = new Set(['jCobogo', 'jMadeira', 'jVenezianaVerde']);
const VIDRO_MORTO = { aPele: [P.LISO, null, 0, null], color: [...E(P.LISO, 0x15181b).c, null] };
const vidro = (o, v, arte, f, halo = -1) => (SEM_VIDRO.has(arte) ? f() : quebra(o, 'vidro', f, { vidro: true, normal: v.x ? [v.s, 0, 0] : [0, 0, v.s], morta: VIDRO_MORTO, halo }));

export function* fachadas(K) {
  const postes = K.moveis.filter(m => m.tipo === 'poste'), naFace = new Map();
  for (const m of K.moveis) if (m.parede) { const k = m.parede.casa + m.parede.face; if (!naFace.has(k)) naFace.set(k, []); naFace.get(k).push(m.parede); }
  const comLoja = new Set(), e = (K.montada.escadarias || []).find(q => q.uso === 'principal'), meio = e ? (e.z0 + e.z1) / 2 : K.montada.lugar.z, longe = c => Math.max(c.z0 - meio, meio - c.z1, 0);
  let feitas = 0;
  for (const c of [...K.casas].sort((a, b) => longe(a) - longe(b))) {
    if (++feitas % 3 === 0) yield;
    if (c.uso === 'praca') continue;
    const r = sorteio(c.semente ^ 0xFACE), j = K.jeitos.get(c), rico = c.uso === 'mansao';
    for (const l of 'OLNS') {
      const x = l === 'L' || l === 'O', s = l === 'L' || l === 'S' ? 1 : -1, f = l === 'L' ? c.x1 : l === 'O' ? c.x0 : l === 'S' ? c.z1 : c.z0, a0 = x ? c.z0 : c.x0, a1 = x ? c.z1 : c.x1;
      const pt = (u, d) => (x ? [f + s * d, u] : [u, f + s * d]), livre = (u, y, d) => { const [px, pz] = pt(u, d); return !K.dentroDePeca(px, y, pz); };
      const v = { c, j, l, f, s, x, r, comLoja, rua: l === 'O' && c.id[0] === 'R', pes: K.pes.get(c.id + l), em: u => { const b = K.B(x ? u : f); return [K.casca[b], K.miudo[b]]; } };
      // o que já ocupa esta face: sacada, ar-condicionado, mural
      const marcas = [...(naFace.get(c.id + l) || [])];
      // atrás de poste não se pendura nada
      for (const m of postes) if (((x ? m.x : m.z) - f) * s > 0 && ((x ? m.x : m.z) - f) * s < 0.5) { const q = x ? m.z : m.x; if (q > a0 && q < a1) marcas.push({ u0: q - 0.28, u1: q + 0.28, y0: m.y - 1, y1: m.y + 6.6 }); }
      for (const m of K.reservas) if (m.l === l && Math.abs(m.f - f) < 0.03 && m.u1 > a0 && m.u0 < a1) marcas.push(m);
      if (l === 'O') for (const m of K.murais) if (Math.abs(m.x - f) < 0.03 && m.z1 > a0 && m.z0 < a1) marcas.push({ u0: m.z0, u1: m.z1, y0: m.y0, y1: m.y1 });
      for (const [a, porta] of [...[c.porta, ...(c.portas || [])].map(q => [q, true]), ...c.janelas.map(q => [q, false])]) {       // a porta primeiro: janela da planta cai em cima dela
        if (!a || a.face !== l) continue;
        const u0 = x ? a.z0 : a.x0, u1 = x ? a.z1 : a.x1, u = (u0 + u1) / 2, ym = (a.y0 + a.y1) / 2;
        if (livre(u, ym, -0.06)) {
          moldura(K, v, a, u0, u1, porta, rico);
          // parede dos dois lados do vão, onde a folha da veneziana encosta aberta
          const w = (u1 - u0) / 2, cabe = !porta && !rico && [u0 - w, u0 - 0.1, u1 + 0.1, u1 + w].every(q => q > a0 + 0.05 && q < a1 - 0.05 && !livre(q, ym, -0.05) && livre(q, ym, 0.1) && !marcas.some(m => cruza(m, q - 0.05, q + 0.05, a.y0, a.y1)));
          if (c.uso !== 'bar' && (!porta || (rico && a.y0 > c.y0 + 2))) vestida(K, v, a, u0, u1, rico, cabe && r() < 0.55, porta);
          marcas.push({ u0: cabe ? u0 - w : u0, u1: cabe ? u1 + w : u1, y0: a.y0, y1: a.y1 }); continue;
        }
        if (!livre(u, ym, 0.1) || marcas.some(m => cruza(m, u0, u1, a.y0, a.y1, 0.1))) continue;
        if (!porta && [u0, u, u1].some(q => K.heightAt(...pt(q, 0.1)) > a.y0 - 0.1)) continue;          // meio enterrada na encosta
        // porta que dá no vazio (a rua é um andar abaixo) é janela
        if (porta && K.heightAt(...pt(u, 0.4)) < a.y0 - 1.2 && livre(u, a.y0 - 0.2, 0.4)) { janela(K, v, u, a.y0 + 0.95, 1.1, 1.1); marcas.push({ u0: u - 0.6, u1: u + 0.6, y0: a.y0 + 0.8, y1: a.y0 + 2.1 }); continue; }
        if (porta && v.rua && LOJAS[c.id]) { const w = Math.min(2.4, a1 - a0 - 0.7), m = clamp(u, a0 + 0.3 + w / 2, a1 - 0.3 - w / 2); marcas.push({ u0: m - w / 2 - 0.1, u1: m + w / 2 + 0.1, y0: a.y0 - 0.1, y1: a.y0 + 2.9 }); loja(K, v, m, a.y0, w, LOJAS[c.id]); continue; }
        marcas.push({ u0, u1, y0: a.y0 - 0.1, y1: a.y1 + 0.1 });
        if (porta) portaFechada(K, v, u, a.y0, Math.min(a.y1 - a.y0, 2.1)); else janela(K, v, u, a.y0, u1 - u0, a.y1 - a.y0);
      }
      if (c.uso === 'casa') descida(K, v, a0, a1, pt, livre, marcas);
      // andares de verdade e, na encosta, os de baixo deles: a fundação alta também tem morador
      const niveis = c.andares.map(a => a.y0);
      for (let y = c.andares[0].y0 - 2.7; y > c.yBase - 0.4; y -= 2.7) niveis.push(y);
      for (const y of niveis) for (const [q0, q1] of trechos(K, { a0, a1, y, pt, livre, marcas })) {
        if (rico) { vidraca(v, y, q0, q1, y > c.y0 + 2 && l !== 'L'); continue; }
        const n = Math.max(1, Math.round((q1 - q0) / 1.9)), passo = (q1 - q0) / n;
        for (let i = 0; i < n; i++) {
          const u = q0 + passo * (i + 0.5) + (r() - 0.5) * 0.2, [px, pz] = pt(u, 0.5);
          resto(K, v, u, y, passo - 0.1, Math.abs(K.heightAt(px, pz) - y) < 0.5);
        }
      }
    }
  }
}
/* trechos lisos de um andar: nada encostado, nem terra, nem vão */
function trechos(K, { a0, a1, y, pt, livre, marcas }) {
  const out = [];
  for (let u = a0 + 0.35, ini = null; ; u += 0.2) {
    const fim = u > a1 - 0.35, [px, pz] = pt(u, 0.3);
    const ok = !fim && !marcas.some(m => cruza(m, u, u, y, y + 2.3, 0.2)) && K.heightAt(px, pz) < y + 0.3 && !livre(u, y + 1.6, -0.05) && livre(u, y + 1.2, 0.3) && livre(u, y + 2.0, 0.3) && livre(u, y + 1.6, 0.12);
    if (ok && ini === null) ini = u;
    if (!ok && ini !== null) { if (u - 0.2 - ini > 0.8) out.push([ini, u - 0.2]); ini = null; }
    if (fim) return out;
  }
}

/* retângulo do atlas colado na parede */
function cola(o, v, arte, u0, u1, y0, y1, e, dist = 0.012) { o.face(v.l, v.f + v.s * dist, u0, u1, y0, y1, e, arte && uvDaArte(arte)); }
/* saliência rente à fachada, `p` para fora: um chanfro só, que cai para a rua (ou, no alto, para quem olha de baixo) */
function saliente(o, v, u0, u1, y0, y1, p, e, alto = true) {
  if (o.leve) return;
  const a = v.f, b = v.f + v.s * p, ya = alto ? y0 : y1, yb = alto ? y1 : y0, w = (d, y, u) => (v.x ? [d, y, u] : [u, y, d]), baixo = Math.min(ya, yb) === ya ? [a, ya] : [b, yb], cima = baixo[0] === a ? [b, yb] : [a, ya];
  // anti-horário visto da rua: a face L anda ao contrário em z, a N ao contrário em x
  const [e0, e1] = v.l === 'L' || v.l === 'N' ? [u1, u0] : [u0, u1]; o.quad(w(...baixo, e0), w(...baixo, e1), w(...cima, e1), w(...cima, e0), e);
}
const naRua = (K, v, u, y) => Math.abs(K.heightAt(v.x ? v.f + v.s * 0.5 : u, v.x ? u : v.f + v.s * 0.5) - y) < 1.6;

function janela(K, v, u, y0, larg, alt) {
  const { r } = v, [o, m] = v.em(u), q = r(), peq = q < 0.2, arte = peq ? (q < 0.1 ? 'jBasculante' : 'jCobogo') : JANELAS_COMUNS[Math.floor(r() * JANELAS_COMUNS.length)];
  const w = peq ? 0.64 : larg, h = peq ? 0.52 : alt * (0.86 + r() * 0.14), y = peq ? y0 + alt - 0.6 : y0, acesa = r() < 0.68, baixo = naRua(K, v, u, y0 - 1);
  vidro(o, v, arte, () => cola(o, v, arte, u - w / 2, u + w / 2, y, y + h, E(P.JANELA, LUZES[Math.floor(r() * LUZES.length)], { luz: acesa ? 0.45 + r() * 0.5 : 0, sem: Math.floor(r() * 256), tr: T.RENTE | (acesa && r() < 0.08 ? T.PISCA : 0) })), acesa ? K.halos.length / 7 : -1);
  if (acesa) halo(K, v, u, y + h / 2, 0.5);
  if (r() < 0.34) saliente(m, v, u - w / 2 - 0.07, u + w / 2 + 0.07, y - 0.07, y, 0.09, E(P.CONCRETO, 0xc4baa8), !baixo);
  if (r() < 0.10) saliente(m, v, u - w / 2 - 0.1, u + w / 2 + 0.1, y + h, y + h + 0.06, 0.16, E(P.CONCRETO, 0xb8ae9c));
  if (r() < 0.25) naTinta(o, v, 'ferrugem', u - w / 2, u + w / 2, y - 0.85, y - 0.07);          // escorrido do peitoril
}
function portaFechada(K, v, u, y, h) {
  const { r } = v, [o, m] = v.em(u), arte = ['dMadeira', 'dFerro', 'dGrade', 'dTabua', 'dFerro'][Math.floor(r() * 5)], w = 0.88;
  cola(o, v, arte, u - w / 2, u + w / 2, y + 0.02, y + h, E(P.PORTA, PINTADA[Math.floor(r() * PINTADA.length)], { tr: T.RENTE }));
  saliente(m, v, u - w / 2 - 0.08, u + w / 2 + 0.08, y + h, y + h + 0.10, 0.06, E(P.CONCRETO, 0xc0b6a4));
  if (r() < 0.7) lampada(K, v, u, y + h + 0.34);
}
/* o vão de verdade: três tábuas em volta e o peitoril */
function moldura(K, v, a, u0, u1, porta, rico) {
  const [, m] = v.em((u0 + u1) / 2), e = E(P.LISO, rico ? 0x2b2e32 : [0xc6bfaf, 0x4f86a8, 0x5c8a5e, 0x8a4a2c][Math.floor(v.r() * 4)], { tr: T.RENTE }), g = rico ? 0.10 : 0.07;
  cola(m, v, null, u0 - g, u0, a.y0, a.y1 + g, e); cola(m, v, null, u1, u1 + g, a.y0, a.y1 + g, e); cola(m, v, null, u0, u1, a.y1, a.y1 + g, e);
  if (!porta) saliente(m, v, u0 - 0.09, u1 + 0.09, a.y0 - 0.07, a.y0, 0.1, rico ? e : E(P.CONCRETO, 0xaca393), false);
  else if (u1 - u0 < 3) lampada(K, v, u1 + 0.28, a.y1 + 0.05);
}
/* o que veste o vão: folha de veneziana aberta contra a parede, ou cortina presa dos dois lados com o bandô em
   cima; de vez em quando, a grade. O meio fica sempre aberto: quem está dentro vê e atira por ali. A bala e a vista do
   soldado passam pelo pano, então ele é mais estreito que meia cabeça: com 23 % do vão de cada lado, escondia na tela
   quem o bot via e acertava */
const PANO_M = 0.12;
const PANO = [0xb9533f, 0xc98a3a, 0x4f7f96, 0x7d9a5a, 0xa8587a, 0xcdbf9c, 0x6d5a8a];
function vestida(K, v, a, u0, u1, rico, folhas, porta) {
  const { r } = v, [o, m] = v.em((u0 + u1) / 2), w = u1 - u0, w3 = (d, y, u) => (v.x ? [v.f + v.s * d, y, u] : [u, y, v.f + v.s * d]);
  const pano = (p, q, y0, y1, d, e, solto) => { for (const s of [1, -1]) { const [a0, b0] = (v.l === 'L' || v.l === 'N') === s > 0 ? [q, p] : [p, q]; m.quad(w3(d, y1, a0), w3(d, y0, a0), w3(d, y0, b0), w3(d, y1, b0), e, [0, r(), solto, r()]); } };
  if (folhas) {
    const [a0, b0, a1, b1] = uvDaArte(r() < 0.5 ? 'jVenezianaAzul' : 'jVenezianaVerde'), uv = [a0 + (a1 - a0) * 0.03, b0, a0 + (a1 - a0) * 0.28, b1], e = E(P.JANELA, 0xffffff, { tr: T.RENTE });
    for (const [p, q] of [[u0 - w / 2 - 0.03, u0 - 0.03], [u1 + 0.03, u1 + w / 2 + 0.03]]) o.face(v.l, v.f + v.s * 0.03, p, q, a.y0, a.y1, e, uv);
  }
  if (rico) {                                                       // na mansão, persiana baixada até a metade: a vista fica, o céu estourado não
    const e = E(P.LISO, 0x8d8474, { ao0: 0.7 }), ate = porta ? a.y0 + 2.05 : a.y1 - (a.y1 - a.y0) * 0.52; for (let y = a.y1 - 0.05; y > ate; y -= 0.14) pano(u0, u1, y - 0.07, y, -0.10, e, 0);
    if (porta) { const c = E(P.LISO, 0x7a1f2a, { tr: T.VENTO, ao0: 0.75 }); pano(u0, u0 + PANO_M, a.y0 + 0.02, a.y1, -0.05, c, 0.4); pano(u1 - PANO_M, u1, a.y0 + 0.02, a.y1, -0.05, c, 0.4); }      // e o cortinão, aberto dos dois lados
  } else if (!folhas || r() < 0.4) {
    const c = PANO[Math.floor(r() * PANO.length)], e = E(r() < 0.6 ? P.LISO : P.LISTRA, c, { tr: T.VENTO, sem: Math.floor(r() * 256), ao0: 0.8 }), k = PANO_M, d = -0.09;
    pano(u0, u0 + k, a.y0, a.y1, d, e, 0.5); pano(u1 - k, u1, a.y0, a.y1, d, e, 0.5); pano(u0, u1, a.y1 - 0.17, a.y1, d + 0.012, e, 0.15);
  }
  if (!rico && r() < 0.3) { const n = Math.round(w / 0.15); for (let i = 1; i < n; i++) K.fios.push(...w3(0.01, a.y0, u0 + w * i / n), ...w3(0.01, a.y1, u0 + w * i / n)); for (const h of [0.3, 0.7]) K.fios.push(...w3(0.01, a.y0 + (a.y1 - a.y0) * h, u0), ...w3(0.01, a.y0 + (a.y1 - a.y0) * h, u1)); }
}
/* parede de vidro da mansão: panos do chão quase até a laje, com a sala acesa atrás; no andar de cima, ripa de
   madeira de ponta a ponta entre um pano e outro. Madeira e vidro não se sobrepõem: colados no mesmo plano, brigam */
function vidraca(v, y, q0, q1, ripado) {
  const n = Math.max(1, Math.floor((q1 - q0 + 0.3) / 2.0)), passo = (q1 - q0) / n, ripa = E(P.MADEIRA, 0x7a4c2b, { tr: T.RENTE, ao0: 0.9 }), topo = y + 2.88, h0 = y + 0.3, h1 = y + 2.6;
  for (let i = 0; i < n; i++) {
    const u = q0 + passo * (i + 0.5), w = passo - 0.3 > 0.7 ? Math.min(1.7, passo - 0.3) : 0, [o] = v.em(u), a = u - w / 2, b = u + w / 2, e0 = u - passo / 2 - (i ? 0 : 0.09), e1 = u + passo / 2 + (i < n - 1 ? 0 : 0.09);
    if (w) vidro(o, v, 'jVidraca', () => cola(o, v, 'jVidraca', a, b, h0, h1, E(P.JANELA, 0xffcf8a, { luz: 0.85, sem: i * 40, tr: T.RENTE })));
    if (!ripado) continue;
    if (!w) { cola(o, v, null, e0, e1, y, topo, ripa); continue; }
    cola(o, v, null, e0, a, y, topo, ripa); cola(o, v, null, b, e1, y, topo, ripa); cola(o, v, null, a, b, y, h0, ripa); cola(o, v, null, a, b, h1, topo, ripa);
  }
}

/* uma arte da lista que não há por perto, ou nada: repetida a cada 5 m, a pichação virava papel de parede */
export function nova(K, r, x, y, z, lista, raio = 13) {
  const i = Math.floor(r() * lista.length), n = lista.map((_, d) => lista[(i + d) % lista.length]).find(q => !K.usadas.some(p => p.n === q && Math.abs(p.y - y) < 4 && Math.hypot(p.x - x, p.z - z) < raio));
  return n && { n, usa: () => K.usadas.push({ n, x, y, z }) };
}
/* o que cobre a parede lisa que sobrou */
function resto(K, v, u, y, larg, rua) {
  const { r, j } = v, [o] = v.em(u), q = r(), onde = v.x ? [v.f, y, u] : [u, y, v.f], fila = v.c.id.slice(0, 2), no = d => (v.x ? [v.f + v.s * d, u] : [u, v.f + v.s * d]);
  // atrás do letreiro tem de haver parede: do lado de uma escada, a parede acaba no degrau
  const alto = d => { const w = v.f - v.s * 0.05; return v.x ? [w, y + 2.65, u + d] : [u + d, y + 2.65, w]; };
  if (rua && larg > 1.7 && LOJAS[fila] && !v.comLoja.has(fila) && !v.rua && K.daRota(...no(0.6)) < 2.3 && [-1, 0, 1].every(k => K.dentroDePeca(...alto(k * Math.min(larg, 2.4) / 2))) && !K.moveis.some(m => ALTO.has(m.tipo) && Math.hypot(m.x - (v.x ? v.f + v.s * 1.2 : u), m.z - (v.x ? u : v.f + v.s * 1.2)) < 1.7)) { v.comLoja.add(fila); loja(K, v, u, y, larg, LOJAS[fila]); return; }
  if (v.c.uso !== 'casa') { if (larg > 1.2 && q < 0.5) janelinha(K, v, u, y); return; }        // capela e bar: ninguém picha
  const picho = (rua ? q < 0.62 : q < 0.05) && nova(K, r, ...onde, PICHO);
  if (picho) {                                                        // pichação: a tinta pega na parede que há
    if (larg < 0.9) return;
    const { n, usa } = picho, [pw, ph] = proporcao(n), w = Math.min(larg - 0.1, (0.72 + r() * 0.35) * pw / ph), h = w * ph / pw;
    let y0 = y + 0.45; const f = faixaEm(v.c, j, v.l, y0); if (f[1] < y0 + h) y0 = f[1] + 0.04;       // não atravessa a emenda do barrado
    // onde a escada de fora tapa a parede, quem recebe a tinta é o lado dela: com a cor da casa, a arte saía num quadrado vermelho no concreto
    const apoio = [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([a, b]) => { const q = v.f - v.s * 0.05, z = u + a * w / 2, k = y0 + b * h; return v.x ? K.pecaEm(q, k, z) : K.pecaEm(z, k, q); }), solta = apoio.map(p => p && !!tintaAvulsa(p));
    if (apoio.every(Boolean) && solta.every(s => s === solta[0]) && !K.escondido(v.l, v.f, u - w / 2, u + w / 2, y0, y0 + h)) { naTinta(o, v, n, u - w / 2, u + w / 2, y0, y0 + h, solta[0] && tintaAvulsa(apoio[0])); usa(); } return;
  }
  const cartaz = rua && q < 0.74 && K.cartazes < 26 && !K.escondido(v.l, v.f, u - 0.23, u + 0.23, y + 1.2, y + 1.82) && nova(K, r, ...onde, CARTAZES);
  if (cartaz) { const h = 0.62; K.cartazes++; cartaz.usa(); cola(o, v, cartaz.n, u - h * 0.375, u + h * 0.375, y + 1.2, y + 1.2 + h, E(P.LETREIRO, 0xffffff, { luz: 0, tr: T.RENTE })); return; }
  if (q > 0.80 || larg < 0.7) { medidor(K, o, v, u, y); return; }
  if (larg > (v.rua ? 1.05 : 1.5) && r() < (v.rua ? 0.85 : 0.5)) janela(K, v, u, y + 1, clamp(larg - 0.3, 0.8, 1.35), 1.1); else janelinha(K, v, u, y);
}
function janelinha(K, v, u, y) {
  const { r } = v, [o, m] = v.em(u), acesa = r() < 0.5, arte = r() < 0.5 ? 'jBasculante' : 'jCobogo'; vidro(o, v, arte, () => cola(o, v, arte, u - 0.3, u + 0.3, y + 1.6, y + 2.08, E(P.JANELA, LUZES[Math.floor(r() * 5)], { luz: acesa ? 0.7 : 0, sem: Math.floor(r() * 256), tr: T.RENTE })), acesa ? K.halos.length / 7 : -1);
  if (acesa) halo(K, v, u, y + 1.8, 0.4);
  saliente(m, v, u - 0.36, u + 0.36, y + 1.54, y + 1.6, 0.07, E(P.CONCRETO, 0xc4baa8));
}
/* o que tapa letreiro para quem vem pelo beco */
const ALTO = new Set(['poste', 'arvore', 'portico']);
/* comércio na porta da rua: a loja aberta com o letreiro em cima e, para quem passa de carro, o toldo; ou só a porta de aço */
function loja(K, v, u, y, larg, nome) {
  const { r } = v, [o, m] = v.em(u), w = Math.min(larg, 2.4), p = (d, h, a = u) => (v.x ? [v.f + v.s * d, y + h, a] : [a, y + h, v.f + v.s * d]);
  if (nome[0] === 'd') { cola(o, v, nome, u - w / 2, u + w / 2, y + 0.03, y + 2.3, E(P.PORTA, [0x9aa4a8, 0x4f86a8, 0xb0563c, 0x6b8f5a][Math.floor(r() * 4)], { tr: T.RENTE })); lampada(K, v, u, y + 2.62); return; }
  const [pw, ph] = proporcao(nome), lw = Math.min(w, 0.52 * pw / ph), lh = lw * ph / pw;
  vidro(o, v, 'v' + nome, () => cola(o, v, 'v' + nome, u - w / 2, u + w / 2, y + 0.03, y + 2.1, E(P.JANELA, 0xffd08a, { luz: 0.9, tr: T.RENTE })));
  if (v.rua) { const e = E(P.LISTRA, [0xc8321f, 0x1f7a4a, 0x2f6da8, 0xe0a030][Math.floor(r() * 4)], { ao0: 0.92 }), A = p(0.02, 2.2, u - w / 2 - 0.1), B = p(0.02, 2.2, u + w / 2 + 0.1), C = p(0.95, 1.94, u + w / 2 + 0.1), D = p(0.95, 1.94, u - w / 2 - 0.1), F = q => [q[0], q[1] - 0.2, q[2]]; for (const [a, b, c, d] of [[D, C, B, A], [A, B, C, D], [F(D), F(C), C, D]]) o.quad(a, b, c, d, e, null, a === D); }
  cola(o, v, nome, u - lw / 2, u + lw / 2, y + 2.2, y + 2.2 + lh, E(P.LETREIRO, 0xffffff, { luz: 0.95 }), 0.052); saliente(m, v, u - lw / 2, u + lw / 2, y + 2.2, y + 2.2 + lh, 0.045, E(P.LISO, 0x201c1c));
  const [hx, hy, hz] = p(0.4, 2.4), cor = NEON[nome] || [1, 0.66, 0.34]; K.halos.push(hx, hy, hz, ...cor, 1.3); K.lampadas.push({ x: hx, y: hy, z: hz, cor, raio: 5.5, forca: 0.9 });
}
/* desenho com alfa em cima da tinta que a parede tem naquela altura */
function naTinta(o, v, arte, u0, u1, y0, y1, solta) {
  const a = solta ? { pele: solta[0], cor: solta[1] } : faixaEm(v.c, v.j, v.l, (y0 + y1) / 2)[2], u = (u0 + u1) / 2, y = (y0 + y1) / 2, q = (v.pes || []).find(t => u > t[0] && u < t[1] && y > t[2] && y < t[3]), ao = h => (q ? AO_FUNDO + (1 - AO_FUNDO) * clamp((h - q[2]) / (q[3] - q[2]), 0, 1) : 1);
  cola(o, v, arte, u0, u1, y0, y1, E(P.SOBRE + a.pele, a.cor, { sem: v.j.sem, tr: T.RENTE, ao0: ao(y0), ao: ao(y1) }), 0.006);
}
/* cano da laje ao chão, num canto da fachada */
function descida(K, v, a0, a1, pt, livre, marcas) {
  if (v.r() > 0.36 || a1 - a0 < 2.4) return;
  const y1 = v.c.laje - 0.02;
  for (const u of v.r() < 0.5 ? [a0 + 0.3, a1 - 0.3] : [a1 - 0.3, a0 + 0.3]) {
    const [px, pz] = pt(u, 0.055), y0 = Math.max(K.heightAt(px, pz) + 0.1, v.c.yBase);
    if (y1 - y0 < 2.2 || marcas.some(m => cruza(m, u - 0.08, u + 0.08, y0, y1))) continue;
    let ok = true; for (let y = y0 + 0.2; y < y1 - 0.3 && ok; y += 0.5) ok = livre(u, y, 0.08) && !livre(u, y, -0.05);
    if (!ok) continue;
    const [, m] = v.em(u), e = E(P.LISO, [0xc9c4b6, 0x7f8b90, 0x9a5a44][Math.floor(v.r() * 3)]);
    // meia-cana: duas faces de normal redonda (a que olharia para a parede ninguém vê)
    const i = m.n, s = v.l === 'L' || v.l === 'N' ? 0.045 : -0.045;
    for (const [du, d] of [[s, 0.02], [0, 0.1], [-s, 0.02]]) { const [x, z] = pt(u + du, d), l = Math.hypot(x - px, z - pz); for (const y of [y0, y1]) m.ponto(x, y, z, (x - px) / l, 0, (z - pz) / l, 0, 0, e, e.ao); }
    for (const q of [i, i + 2]) { m.tri(q, q + 2, q + 3, false); m.tri(q, q + 3, q + 1, false); }
    marcas.push({ u0: u - 0.1, u1: u + 0.1, y0, y1 }); return;
  }
}
/* o relógio de luz e o eletroduto dele */
function medidor(K, o, v, u, y) {
  cola(o, v, 'relogio', u - 0.17, u + 0.17, y + 1.25, y + 1.68, E(P.PORTA, 0x9c9c9c, { tr: T.RENTE }), 0.03);
  const d = v.f + v.s * 0.03, p = h => (v.x ? [d, y + h, u] : [u, y + h, d]); K.fios.push(...p(1.68), ...p(2.66), ...p(1.25), ...p(0.9));
}
/* luminária de parede: prato de lata num braço e, dentro dele, a lâmpada: solta embaixo ela lia como um triângulo de papel */
function lampada(K, v, u, y) {
  const [, m] = v.em(u), em = d => (v.x ? [v.f + v.s * d, u] : [u, v.f + v.s * d]), [x, z] = em(0.2), [hx, hz] = em(0.28), [wx, wz] = em(0);
  m.cilindro(x, z, 0.14, 0, y - 0.03, y + 0.12, 5, E(P.LISO, 0x3f5148), { tampa: null, fundo: E(P.LISO, 0xffc27a, { luz: 1 }) });
  K.fios.push(wx, y + 0.2, wz, x, y + 0.12, z);
  K.halos.push(hx, y - 0.06, hz, 1.0, 0.62, 0.26, 1); K.lampadas.push({ x: hx, y, z: hz, cor: [1.0, 0.60, 0.26], raio: 5.5, forca: 0.75 });
}
function halo(K, v, u, y, tam) { const d = v.f + v.s * 0.1; K.halos.push(v.x ? d : u, y, v.x ? u : d, 1, 0.68, 0.32, tam); }
