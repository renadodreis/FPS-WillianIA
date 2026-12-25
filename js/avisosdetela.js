/* ================================================================
   OS AVISOS NA TELA do computador e do celular (no headset quem fala é
   js/xr/xravisos.js). Puro: o DOM e o relógio entram por fora.

   "COLOSSO ELIMINADO" ficava 0,02 s na tela: no mesmo quadro a missão escrevia
   por cima, e o prêmio parecia não existir. São três faixas, cada uma com a sua
   vez:

     BANNER  evento, chefe, missão, arma nova
     CENTRO  resposta a um botão, dica, recusa de item, perigo
     ITENS   o que entrou na bolsa, SOMADO: três caixas viram "+135 munição"

   Quem está na tela fica LEITURA_MS antes de dar lugar; quem chega espera. Só
   passam na frente: o MESMO aviso com o número andando (troca o texto no lugar) e
   PERIGO, que corta; o cortado volta depois e completa a leitura. Na espera, quem é
   do mesmo assunto (`canal`) toma o lugar do anterior, e a espera tem validade:
   "Veículo ocupado!" de cinco segundos atrás mente.
   ================================================================ */
export const PRIO = Object.freeze({ nota: 1, evento: 2, perigo: 3, vitoria: 4 });
export const LEITURA_MS = 2200, ITENS_MS = 2800;
const VALE_MS = { 1: 4500, 2: 20000, 3: 6000, 4: 60000 }, FILA = { 1: 2, 2: 4, 3: 2, 4: 1 };
const PERIGO = /⚠|EM CHAMAS|SEM MUNIÇÃO|COLETE QUEBROU/;
const chaveDe = t => String(t).replace(/\d+/g, '#');

/* uma faixa: um aviso por vez. `pintar(m)` e `apagar()` mexem no elemento */
function criarFaixa({ pintar, apagar, aoMostrar, agora, marcar, desmarcar }) {
  let atual = null, fila = [], relogio = 0;
  const lido = t => atual.lido + t - atual.desde;

  function por(m) {
    atual = m; m.desde = agora();
    m.fim = m.desde + Math.max(LEITURA_MS, m.ms) - m.lido;
    pintar(m); aoMostrar(m, m.fim - m.desde);
  }
  /* o próximo que ainda interessa; null se ninguém */
  function proximo(t) {
    fila = fila.filter(f => f.ate > t);
    while (fila.length) { const f = fila.shift(); if (!f.vale || f.vale()) return f; }
    return null;
  }
  function andar() {
    const t = agora();
    if (atual && fila.length && lido(t) >= LEITURA_MS) { const f = proximo(t); if (f) por(f); }
    if (atual && t >= atual.fim) { const f = proximo(t); if (f) por(f); else { atual = null; apagar(); } }
    desmarcar(relogio); relogio = 0;
    if (atual) relogio = marcar(andar, Math.max(16, (fila.length ? Math.min(atual.fim, atual.desde + LEITURA_MS - atual.lido) : atual.fim) - agora()));
  }
  function dizer(m) {
    const t = agora(), igual = o => (m.canal ? o.canal === m.canal : o.chave === m.chave);
    m.lido = 0; m.nasceu = t; m.ate = t + (m.validade || VALE_MS[m.prio]);
    if (!atual || m.chave === atual.chave) por(m);
    else if (m.prio > atual.prio && m.prio >= PRIO.perigo) {
      if (lido(t) < LEITURA_MS) { atual.lido = lido(t); fila.unshift(atual); }
      por(m);
    } else {
      fila = fila.filter(o => !igual(o)); fila.push(m);
      fila.sort((a, b) => b.prio - a.prio || a.nasceu - b.nasceu);
      const dele = fila.filter(o => o.prio === m.prio);
      if (dele.length > FILA[m.prio]) fila.splice(fila.indexOf(dele[0]), 1);   // o mais antigo do mesmo peso já não interessa
    }
    andar();
  }
  return {
    dizer,
    calar(chave) { fila = fila.filter(f => f.chave !== chave); if (atual && atual.chave === chave) { atual.fim = 0; andar(); } },
    limpar() { atual = null; fila = []; desmarcar(relogio); relogio = 0; apagar(); },
    get atual() { return atual; }, get fila() { return fila; },
  };
}

/* `banner`, `centro` e `itens`: os elementos. `aoMostrar(aviso, ms)`: chamado
   quando um aviso ENTRA na tela (a dica dos primeiros passos se cala) */
export function criarAvisosDeTela({ banner, centro, itens, aoMostrar = () => {}, agora = () => performance.now(),
  marcar = (f, ms) => setTimeout(f, ms), desmarcar = id => clearTimeout(id), criar = tag => document.createElement(tag) }) {
  const comum = { aoMostrar, agora, marcar, desmarcar };
  const F = {
    banner: criarFaixa({ ...comum,
      pintar(m) {
        banner.innerHTML = m.html;
        banner.style.backgroundImage = m.cor ? `linear-gradient(180deg, #fff, ${m.cor} 70%)` : '';
        banner.classList.add('show');
      },
      apagar() { banner.classList.remove('show'); } }),
    centro: criarFaixa({ ...comum, pintar(m) { centro.textContent = m.html; centro.style.opacity = '1'; }, apagar() { centro.style.opacity = '0'; } }),
  };
  const mandar = (faixa, html, ms, { prio, canal = null, vale = null, validade, cor } = {}) =>
    F[faixa].dizer({ html, chave: chaveDe(html), ms, prio: PERIGO.test(html) ? PRIO.perigo : prio, canal, vale, validade: validade && validade * 1000, cor });

  /* ---- a linha do que se ganhou ---- */
  const ganhos = new Map();
  let some = 0;
  function apagarItens() { ganhos.clear(); itens.classList.remove('show'); }
  /* `lista`: [[chave, quanto, diz(total)], ...] — o mesmo tipo soma */
  function ganhar(lista) {
    for (const [chave, n, diz] of lista) {
      const g = ganhos.get(chave) || { n: 0, el: criar('span') };
      g.n += n; g.el.className = 'ganho ' + chave;
      g.el.textContent = diz(g.n).replace(/ · segura (\d+) de dano$/, ' +$1');
      ganhos.set(chave, g);
    }
    itens.replaceChildren(...[...ganhos.values()].map(g => g.el));
    itens.classList.add('show');
    desmarcar(some); some = marcar(apagarItens, ITENS_MS);
  }

  return {
    /* o que o jogo já chamava: showBanner(html, ms, regra) e centerMsg(texto, ms) */
    banner: (html, ms = 3500, regra = null) => mandar('banner', html, ms, { prio: PRIO.evento, ...regra }),
    centro: (texto, ms = 1800, regra = null) => mandar('centro', texto, ms, { prio: PRIO.nota, ...regra }),
    /* o jeito novo: { titulo, sub, cor ('#rrggbb'), prio: 'nota' | 'evento' | 'perigo' | 'vitoria', ms, canal, vale } */
    avisar({ titulo, sub = '', prio = 'evento', ms = 4200, ...resto }) {
      const nota = prio === 'nota' || prio === 'perigo';
      mandar(nota ? 'centro' : 'banner', nota ? [titulo, sub].filter(Boolean).join(' · ') : sub ? `${titulo}<small>${sub}</small>` : titulo, ms, { ...resto, prio: PRIO[prio] });
    },
    ganhar,
    calar: html => F.banner.calar(chaveDe(html)),
    limpar() { F.banner.limpar(); F.centro.limpar(); desmarcar(some); apagarItens(); },
    ocupada: () => !!F.banner.atual,
    estado: () => ({ banner: F.banner.atual && F.banner.atual.html, centro: F.centro.atual && F.centro.atual.html, itens: [...ganhos.values()].map(g => g.el.textContent),
      fila: [...F.banner.fila, ...F.centro.fila].map(f => f.html) }),
  };
}
