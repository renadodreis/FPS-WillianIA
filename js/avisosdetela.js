//# allFunctionsCalledOnLoad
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
   passam na frente:
     · o MESMO aviso com o número andando: troca o texto no lugar;
     · PERIGO, de quem pesa menos. E o que manda SAIR DAÍ (⚠, EM CHAMAS) passa
       também do perigo que só conta ("COLETE QUEBROU"), que não o cobre: a granada
       do chefe estoura em 2,9 s, e o aviso dela esperava 2,2 s por ele;
     · a resposta de um BOTÃO, de outra nota: quem apertou está olhando.
   O cortado volta depois e completa a leitura, menos quando o novo o desmente (o
   perigo de antes, a resposta do aperto anterior). Na espera, quem é do mesmo
   assunto (`canal`) toma o lugar do anterior, e a espera tem validade: "Veículo
   ocupado!" de cinco segundos atrás mente.
   ================================================================ */
const PRIO = Object.freeze({ nota: 1, evento: 2, perigo: 3, vitoria: 4 });
const LEITURA_MS = 2200, ITENS_MS = 2800;
export const PERIGO = /⚠|EM CHAMAS|SEM MUNIÇÃO|COLETE QUEBROU/, URGE = /⚠|EM CHAMAS/;
export const BOTAO = 'botao';   // o `canal` de quem responde a um botão
const VALE_MS = { 1: 4500, 2: 20000, 3: 6000, 4: 60000 }, FILA = { 1: 2, 2: 4, 3: 2, 4: 1 };
const chaveDe = t => String(t).replace(/\d+/g, '#');
const corta = (m, a) => (m.prio >= PRIO.perigo ? m.prio > a.prio || (m.prio === a.prio && m.urge) : m.canal === BOTAO && m.prio === a.prio);
const desmente = (m, a) => (m.urge && a.urge) || (m.canal === BOTAO && a.canal === BOTAO);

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
    else if (corta(m, atual)) {
      if (lido(t) < LEITURA_MS && !desmente(m, atual)) { atual.lido = lido(t); fila.unshift(atual); }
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

/* ================================================================
   COMO MORRI: as linhas da tela de morte do solo, no monitor e no headset. Ela dizia "o
   mundo continua o mesmo — escolha como seguir" a quem levou seis tiros pelas costas; e
   não continua: JOGAR DE NOVO devolve os 42 do morro e zera pontos, bolsa e missões. Só
   as armas achadas ficam (`resetarPartida`, no game.js).
   `lado` é o do `ladoDe` de js/eventos.js; `alto`, quantos metros acima de mim ele estava.
   ================================================================ */
const DE_ONDE = { 'à frente': 'de frente', 'atrás': 'pelas costas', 'à direita': 'pela direita', 'à esquerda': 'pela esquerda' };
const QUEM = { boss: 'O Colosso', alien: 'O Visitante', ghost: 'Um fantasma', zombie: 'Um zumbi', skeleton: 'Um esqueleto', animal: 'Um bicho', enemy: 'Um tiro', caminhao: 'Um caminhão' };
export function comoMorri({ causa, nome = '', dist = 0, alto = 0, lado = '', faltam = 0 }) {
  const quem = nome.replace(/-\d+$/, '') || QUEM[causa], doAlto = lado !== 'atrás' && alto > Math.max(3.5, dist * 0.25);
  const golpe = quem ? (dist < 3 ? `${quem} te pegou ${DE_ONDE[lado] || 'de perto'}` : `${quem} te acertou ${doAlto ? 'do alto' : DE_ONDE[lado]}, a ${Math.round(dist)} m`)
    : causa === 'explosion' ? (dist ? 'Uma explosão perto demais' : 'O veículo explodiu com você dentro') : causa === 'lava' ? 'A lava te queimou' : '';
  return [golpe, faltam > 1 ? `Faltavam ${faltam} no morro` : faltam ? 'Faltava só 1 no morro' : '', 'JOGAR DE NOVO recomeça no acampamento · só as armas ficam'].filter(Boolean);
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
        banner.style.backgroundImage = m.cor ? `linear-gradient(180deg, #fff, ${m.cor} 70%), var(--faixa)` : '';   // a faixa é de style.css
        banner.classList.add('show');
      },
      apagar() { banner.classList.remove('show'); } }),
    centro: criarFaixa({ ...comum, pintar(m) { centro.textContent = m.html; centro.style.opacity = '1'; }, apagar() { centro.style.opacity = '0'; } }),
  };
  const mandar = (faixa, html, ms, { prio, canal = null, vale = null, validade, cor } = {}) =>
    F[faixa].dizer({ html, chave: chaveDe(html), ms, prio: PERIGO.test(html) ? PRIO.perigo : prio, urge: URGE.test(html), canal, vale, validade: validade && validade * 1000, cor });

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
    /* o que o jogo já chamava: showBanner(html, ms, regra) e centerMsg(texto, ms, regra) */
    banner: (html, ms = 3500, regra = null) => mandar('banner', html, ms, { prio: PRIO.evento, ...regra }),
    centro: (texto, ms = 1800, regra = null) => mandar('centro', texto, ms, { prio: PRIO.nota, ...regra }),
    /* o jeito novo: { titulo, sub, cor ('#rrggbb'), prio: 'nota' | 'evento' | 'perigo' | 'vitoria', ms, canal, vale } */
    avisar({ titulo, sub = '', prio = 'evento', ms = 4200, ...resto }) {
      const nota = prio === 'nota' || prio === 'perigo';
      mandar(nota ? 'centro' : 'banner', nota ? [titulo, sub].filter(Boolean).join(' · ') : sub ? `${titulo}<small>${sub}</small>` : titulo, ms, { ...resto, prio: PRIO[prio] });
    },
    ganhar,
    /* o aviso deixou de ser verdade: sai da tela, ou da espera, em qualquer das duas faixas */
    calar(html) { for (const f of Object.values(F)) f.calar(chaveDe(html)); },
    limpar() { F.banner.limpar(); F.centro.limpar(); desmarcar(some); apagarItens(); },
    ocupada: () => !!F.banner.atual,
    estado: () => ({ banner: F.banner.atual && F.banner.atual.html, centro: F.centro.atual && F.centro.atual.html, itens: [...ganhos.values()].map(g => g.el.textContent),
      fila: [...F.banner.fila, ...F.centro.fila].map(f => f.html) }),
  };
}
