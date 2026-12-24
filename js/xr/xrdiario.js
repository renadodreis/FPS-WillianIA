/* ================================================================
   DIÁRIO DA SESSÃO EM VR — a medida de quem joga SEM CABO.

   O adb só mede com o aparelho plugado, e no solo o cliente sai do socket:
   dez minutos do dono em 23/12/2026 não deixaram número nenhum. Aqui o jogo
   resume 30 s por vez e manda ao próprio servidor (`POST /diag/vr`), que só
   escreve no log. Vai o que decide conserto: quadros, engasgos, a ALTURA DA
   CABEÇA (joga sentado? chão mal calibrado?), a da VISTA no jogo depois do
   ajuste (js/xr/xraltura.js), com o modo e o ajuste fino, e tiros dados e acertados por
   arma. Não vai nome, endereço nem posição no mapa.
   ================================================================ */
export const JANELA_MS = 30000;
const MINIMO_MS = 2000;
const PACIENCIA_MS = 1500;     // tiro sem acerto depois disto errou (projétil no ar)
const r2 = v => Math.round(v * 100) / 100, r1 = v => Math.round(v * 10) / 10;

export function createXrDiario({ enviar, contexto = () => ({}) }) {
  let quadros, alturas, vistas, armas, noAr, inicio = null, parte = 0, ultimoAcerto = -1e9;
  function zerar(agora) { quadros = []; alturas = []; vistas = []; armas = {}; noAr = []; inicio = agora; }
  const doTiro = (arma, mirando) => (armas[arma + (mirando ? '+mira' : '')] ||= { n: 0, ok: 0, l: [] });
  const meio = (l, k) => { const o = l.map(x => x[k]).sort((a, b) => a - b); return o[o.length >> 1]; };
  /* de cada arma: tiros sem inimigo perto da linha (`sa`), os que o chão ou
     uma parede parou antes dele (`ba`), os mirados pelo OUTRO olho (`oo`), os
     que o ímã alcançava e a visada recusou (`re`), e as MEDIANAS dos que tinham
     alvo: distância (m), por quanto passou (cm), e a mira contra o meio do corpo
     (° à direita e acima). Lado que se repete é defeito, não azar. */
  const resumo = () => Object.fromEntries(Object.entries(armas).map(([k, { n, ok, l }]) => {
    const c = l.filter(Boolean), ba = c.filter(m => m.barrado).length, oo = c.filter(m => m.outro).length, re = c.filter(m => m.recusado).length;
    return [k, !l.length ? { n, ok } : { n, ok, sa: l.length - c.length, ba, oo, re, ...(c.length ? { d: Math.round(meio(c, 'd')), cm: Math.round(meio(c, 'falta') * 100), x: r1(meio(c, 'lado')), y: r1(meio(c, 'alto')) } : {}) }];
  }));

  function fechar(agora, fim = false) {
    if (inicio === null) return;
    // só fecha com o que dizer: entrar e sair em 1 s não é medida
    if (agora - inicio >= MINIMO_MS && quadros.length) {
      const q = quadros.slice().sort((a, b) => a - b);
      const em = (l, p) => l[Math.min(l.length - 1, Math.floor(l.length * p))];
      const faixa = l => { const h = l.slice().sort((a, b) => a - b); return h.length ? [r2(em(h, 0.05)), r2(em(h, 0.5)), r2(em(h, 0.95))] : []; };
      enviar({
        parte: parte++, fim, seg: Math.round((agora - inicio) / 1000),
        fps: Math.round(1000 / em(q, 0.5)), p95: Math.round(em(q, 0.95)), pior: Math.round(q[q.length - 1]),
        q50: q.filter(x => x > 50).length, q200: q.filter(x => x > 200).length,
        alt: faixa(alturas), vista: faixa(vistas),
        armas: resumo(), ...contexto(),
      });
    }
    inicio = null;
  }
  return {
    /* um quadro DENTRO da sessão. `alturaDaCabeca`: metros acima do chão do aparelho.
       `alturaDaVista`: metros acima do chão do JOGO, NaN sem pé no chão (carro, voo, pulo, morte) */
    quadro(ms, alturaDaCabeca, agora, alturaDaVista = NaN) {
      if (inicio === null) zerar(agora);
      if (ms > 0) quadros.push(ms);
      const amostra = quadros.length % 10 === 1;
      if (amostra && Number.isFinite(alturaDaCabeca)) alturas.push(alturaDaCabeca);
      if (amostra && Number.isFinite(alturaDaVista)) vistas.push(alturaDaVista);
      if (agora - inicio >= JANELA_MS) fechar(agora);
    },
    tiro(arma, mirando, agora) {
      if (inicio === null) return;
      const c = doTiro(arma, mirando); c.n++; noAr.push({ c, agora });
    },
    /* a linha do tiro que acabou de sair (`Ima.mede`), ou null: ninguém perto dela */
    linha(m) { if (inicio !== null && noAr.length) noAr[noAr.length - 1].c.l.push(m); },
    /* chumbo da 12 e confirmação do servidor repetem o aviso: cada tiro conta um */
    acerto(agora) {
      if (inicio === null || agora - ultimoAcerto < 40) return;
      ultimoAcerto = agora;
      while (noAr.length && agora - noAr[0].agora > PACIENCIA_MS) noAr.shift();
      const t = noAr.shift(); if (t) t.c.ok++;
    },
    fechar,
  };
}
