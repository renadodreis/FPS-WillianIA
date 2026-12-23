/* ================================================================
   CONVERSA, PLACAR E SALA DENTRO DO MUNDO (as três abas sociais).

   POR QUE ISTO EXISTE. A §7 de docs/vr/referencia-ui.md fechou a rodada
   passada declarando três pendências do critério H1: "Chat, placar e lobby do
   BR — dos 17 itens da lista fechada do H1, estes três continuam só no DOM.
   São texto longo e interação de teclado, e o caminho honesto é o painel de
   sessão ganhar abas — não um quarto objeto." É isso que este arquivo é.

   Dentro de uma sessão `immersive-vr` sem `dom-overlay` o DOM não chega ao
   compositor: o `<input>` do chat (br-game.js, `openChat`) recebe foco e fica
   invisível, o `#brRoster` fica invisível, e o lobby inteiro fica invisível.
   Com o aparelho na cara o jogador não conversa, não vê quem está vivo e não
   entra numa partida.

   QUATRO DECISÕES QUE SÃO CONTRATO, NÃO GOSTO
   -------------------------------------------

   1. NÃO SE DIGITA DURANTE A PARTIDA, E O MOTIVO NÃO É "não dá" — É QUE
      DIGITAR CONGELA O JOGADOR. O teclado do sistema do Horizon OS EXISTE para
      WebXR: `XRSession.isSystemKeyboardSupported` + `focus()` num `<input>`,
      documentado pela Meta e no ar desde o Quest Browser 31.2 (jan/2024). O
      que ele faz é o problema — a spec do WebXR manda a sessão para
      `visible-blurred` enquanto o teclado está de pé, e ali "Input is not
      processed by the XRSession", com as poses dos controles indo a `null`.
      Num battle royale isso é o jogador parado, cego e indefeso enquanto
      escreve. (O `dom-overlay`, esse sim, é recusado fora do `immersive-ar`
      pelo Chromium, e o `XR_META_virtual_keyboard` é OpenXR nativo.)

      Sobra, DENTRO da partida: teclado apontado com o raio, ditado, ou
      mensagem pré-definida. O teclado apontado é medido em 15,4 pal/min
      (Speicher, CHI 2018) contra 36,2 pal/min da MESMA pessoa no celular
      (Palin, MobileHCI 2019) — menos da metade, e as duas mãos ocupadas. Por
      isso a conversa aqui é uma LISTA FECHADA de mensagens rápidas. Duas
      consequências boas de graça: nenhuma delas passa de 20 caracteres (logo
      todas cabem numa linha legível), e nenhuma é texto do jogador (logo não
      há nada para sanear além do que o servidor já sanea).

      FORA da partida se digita UMA coisa: o código do anfitrião, num teclado
      deste painel apontado pelo raio (`zonasTeclado`). Sem ele, quem entrava
      em VR direto chegava a uma sala que mandava tirar o aparelho. São até 12
      letras, uma vez: o teclado do sistema, que apaga as mãos e troca de foco,
      não se paga. Fontes e números em docs/vr/referencia-social-vr.md.

   2. NÃO EXISTE PING NEM MARCADOR NO MUNDO, e isso é ANTI-CHEAT, não escopo.
      A tentação óbvia num battle royale é o ping do Apex ("inimigo aqui"), que
      manda uma COORDENADA. O servidor deste jogo não transmite posição de
      jogador no `roster` de propósito — `server.js`, `roster(withPos)`: "pos
      só no init — broadcast viraria wallhack". Uma UI que criasse esse canal
      estaria distribuindo exatamente o que o anti-cheat retira. As mensagens
      rápidas saem pelo evento `chat` que já existe, que o servidor já limita
      (1200 ms) e já corta em 120 caracteres. Nenhum canal novo.

   3. O PLACAR SÓ MOSTRA O QUE O SERVIDOR JÁ TRANSMITE. Os campos são os do
      `roster()` do server.js — `id, nick, colors, kills, alive, spectator,
      bot` — e entram por uma LISTA BRANCA (`sanear`), não por cópia. Se um dia
      alguém acrescentar posição ao roster, ela não vaza para cá por acidente:
      tem que ser escrita à mão neste arquivo. Há teste cravando isso.

   4. ZERO DRAW CALL, E ISSO É ESTRUTURAL. Este módulo não cria `Object3D`
      nenhum: ele PINTA no canvas que o painel de sessão já tem
      (js/xr/xrui.js), e o painel já custa 2 por olho. Um quarto objeto na cena
      custaria mais 2 num orçamento que está em 508 draw calls contra teto de
      180 (docs/vr/perf-xr.md). Como corolário, nada aqui gasta `Math.random`:
      todo `Object3D` gastaria 4 números do fluxo seedado no UUID e a ordem de
      consumo é contrato do worldgen.

   O TAMANHO DA LISTA É DERIVADO, NÃO CHUTADO. O alvo de altura angular de
   texto em que Microsoft (tipografia em MR) e Android XR convergem é 0,7°,
   com piso absoluto em 0,35°. O painel mede 0,62 × 0,465 m a 1,00 m com
   textura 1024 × 768, então 1 px de canvas = 0,0347° de altura. 0,7° pede
   maiúscula de >= 20,2 px, ou seja fonte >= 28 px (a maiúscula é ~0,72 do
   corpo). Com a faixa de abas ocupando 104 px sobram 664 px de conteúdo:
   linhas de 72 px com fonte 38 dão maiúscula de 27 px = 0,95°, e cabem 7 por
   coluna. DUAS COLUNAS dobram a capacidade sem encolher a letra — é por isso
   que o placar cabe 14 nomes por página em vez de 7, e é por isso que passar
   de 14 vira PÁGINA e nunca fonte menor.

   COMO O PAINEL HOSPEDA ISTO. O contrato com js/xr/xrui.js é pequeno de
   propósito, e quem CHAMA tudo isto é o `update()` do painel — uma vez por
   frame, um condutor só:

     · `pintarAbas(ctx, {w, faixa, titulo})` — a faixa de abas, sempre;
     · `pintar(ctx, {w, h})`          — a tela inteira, quando a aba é social;
     · `apontar(u, v)`                — o (u,v) que o `bater()` do xrui já
                                        calcula. Devolve `null` SÓ quando o
                                        ponto é do dono (corpo do painel na aba
                                        PAUSA); numa aba social o corpo inteiro
                                        é nosso, e o vazio devolve a zona
                                        `fundo`, que não aciona nada. `null`
                                        significa "não é meu", e é assim que o
                                        painel decide se marca linha própria;
     · `soltar()`                     — o raio saiu do painel: esquece o alvo,
                                        senão o gatilho acionaria a última zona
                                        apontada com a mão longe da tela;
     · `acionar()`                    — na borda de subida do gatilho;
     · `assinatura()`                 — para repintar só quando muda;
     · `conectar({ler, enviar, acoes})` — a fiação chega DEPOIS. O painel nasce
                                        junto com o jogo e a sala do BR só
                                        existe quando o socket responde: sem
                                        isto, ou o painel nasceria tarde ou a
                                        conversa nasceria sem servidor.

   A FAIXA DE ABAS TEM UM DONO SÓ. A altura da faixa chega por parâmetro
   (`faixa`) porque quem reserva esse espaço no canvas é o painel: duas cópias
   do mesmo 104 divergiriam em silêncio e o clique cairia uma faixa acima do
   que está desenhado.

   O CANVAS SÓ É REPINTADO QUANDO MUDA. Repintar 1024 × 768 a 72 Hz num
   Snapdragon é queimar o quadro por nada — mesma disciplina do painel de
   sessão e do HUD.
   ================================================================ */

/* Faixa de abas: o MESMO 104 px que o xrui.js já reserva para o título, para
   que hospedar isto não mexa na altura do corpo do painel. */
export const FAIXA_ABAS = 104;
export const CV_W = 1024, CV_H = 768;

export const ABAS = [
  { id: 'pausa', titulo: 'PAUSA' },
  { id: 'chat', titulo: 'CONVERSA' },
  { id: 'placar', titulo: 'PLACAR' },
  { id: 'sala', titulo: 'SALA' },
];

/* MENSAGENS RÁPIDAS — a lista fechada. Oito porque a grade é 4 × 2 e a grade
   é 4 × 2 porque é o que cabe acima de 0,7° de altura angular (ver o
   cabeçalho). Todas em caixa alta e curtas: a leitura em RV é pior que a de
   monitor e o painel fica a um metro.

   O VOCABULÁRIO É DITADO PELO SERVIDOR, NÃO PELO GÊNERO. A primeira versão
   desta lista era de esquadrão ("PRECISO DE AJUDA!", "INIMIGO POR PERTO!",
   "VAMOS!", "ESPERA AÍ") — o modelo do Apex. Ele não cabe aqui, e dá pra
   medir: `server.js` não tem a palavra `team`, `squad`, `equipe`, `duo` nem
   `trio` em lugar nenhum (é todos contra todos), e `socket.on('chat')`
   termina em `io.emit('chat', …)` — o chat é GLOBAL. Ou seja: não existe
   aliado para pedir ajuda, e "INIMIGO POR PERTO" seria avisado ao próprio
   inimigo. O precedente que serve é o quick chat do Rocket League, que também
   é global e também atravessa lados: reação, elogio, cortesia.

   Nenhuma delas nomeia lugar: dizer ONDE é o que o servidor não autoriza (ver
   a decisão 2 do cabeçalho). */
export const RAPIDAS = [
  'OI, PESSOAL!',
  'BORA COMEÇAR!',
  'QUE TIRO!',
  'ESSA DOEU',
  'QUASE!',
  'VALEU!',
  'FOI MAL',
  'BOM JOGO',
];

/* O servidor descarta mensagem a menos de 1200 ms da anterior (server.js,
   `socket.on('chat')`) e não avisa ninguém. Segurar aqui, com folga, é o que
   evita o pior defeito de UI possível: o jogador escolhe, nada acontece, e
   ele não sabe se foi ele, a rede ou o jogo. */
export const INTERVALO_MS = 1300;

/* Capacidades por página, derivadas do orçamento angular (ver cabeçalho). */
export const LINHAS_PLACAR = 7;     // por coluna; 2 colunas = 14 por página
export const LINHAS_SALA = 6;       // por coluna; 2 colunas = 12 por página
export const LINHAS_SALA_AVISO = 5; // idem, com o aviso de "falta o anfitrião"
export const LINHAS_LOG = 4;        // mensagens visíveis na aba de conversa
export const MAX_LOG = 40;          // memória do histórico, em mensagens

/* O TECLADO DO CÓDIGO. Dez teclas por linha dão 100 × 80 px = 3,4° × 2,7° por
   tecla a um metro: o tremor da mão estendida é de fração de grau. O teto de
   letras é o do campo da página (multiplayer-client.js, #brHostCode). */
export const TECLAS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
export const MAX_CODIGO = 12;

/* O VISUAL DOS PAINÉIS DE VR, UM LUGAR SÓ. O js/xr/xrui.js pinta as linhas dele
   com isto; duas paletas fariam o painel mudar de cara ao trocar de aba. O
   laranja é o do menu do monitor (o jogo é um só), e só ele quer dizer "aqui é
   onde se clica": texto de leitura é claro, estado é apagado. */
export const FONTE = 'system-ui, sans-serif';
export const COR = {
  fundo: 'rgba(9,14,22,0.95)',
  borda: 'rgba(255,190,110,0.45)',
  fio: 'rgba(170,200,230,0.16)',
  cartao: 'rgba(120,160,200,0.10)',
  botao: 'rgba(120,160,200,0.20)',
  titulo: '#ffb95e',
  texto: '#eef4fa',
  fraco: '#a3b4c6',
  destaque: '#ffd9a0',
  valor: '#ffd08a',
  eu: '#ffd76a',
  morto: '#7f8b98',
  perigo: '#ff9d8c',
  realce: 'rgba(255,170,70,0.26)',
  aperta: 'rgba(255,170,70,0.55)',
  principal: '#f09a35',
  principalFoco: '#ffbd63',
  principalAperta: '#ffe0ae',
  noPrincipal: '#1d1002',
};

function caminho(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}
export function cartao(ctx, x, y, w, h, { fundo, borda, raio = 14 }) {
  caminho(ctx, x, y, w, h, raio);
  ctx.fillStyle = fundo; ctx.fill();
  if (borda) { ctx.strokeStyle = borda; ctx.lineWidth = 3; ctx.stroke(); }
}
/* o corpo do painel: cantos redondos e a borda por dentro */
export function moldura(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  cartao(ctx, 3, 3, w - 6, h - 6, { fundo: COR.fundo, borda: COR.borda, raio: 30 });
}

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const txt = v => (typeof v === 'string' ? v : v == null ? '' : String(v));
const corta = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/* LISTA BRANCA do jogador. Não é `{...p}` de propósito: ver a decisão 3 do
   cabeçalho. Um campo novo no roster do servidor NÃO aparece aqui sozinho. */
function sanear(p) {
  return {
    id: txt(p && p.id),
    nick: corta(txt(p && p.nick) || '???', 14),
    kills: Math.max(0, Math.round(num(p && p.kills))),
    alive: !!(p && p.alive),
    spectator: !!(p && p.spectator),
    bot: !!(p && p.bot),
  };
}

function comoLista(v) {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== 'object') return [];
  if (typeof v[Symbol.iterator] === 'function') return Array.from(v);
  if (typeof v.length === 'number') return Array.prototype.slice.call(v);
  return [];
}

export function createXrSocial({
  ler = () => ({}),
  enviar = null,
  acoes = {},
  agora = () => (typeof performance !== 'undefined' && performance.now
    ? performance.now() : Date.now()),
  /* altura da faixa de abas, em px de canvas. Vem do painel (ver o cabeçalho):
     é ele que reserva o espaço, então é ele que diz quanto. */
  faixa = FAIXA_ABAS,
  /* `{ pode, ir }` de JOGAR SOLO. É do menu do painel (js/xr/xrui.js): aqui só
     se oferece, para a sala sem anfitrião nunca ser um beco. */
  solo = null,
} = {}) {
  const FAIXA = Math.max(1, Math.round(num(faixa) || FAIXA_ABAS));
  let _ler = typeof ler === 'function' ? ler : () => ({});
  let _enviar = typeof enviar === 'function' ? enviar : null;
  let _acoes = (acoes && typeof acoes === 'object') ? acoes : {};
  let aba = 'pausa';
  let pagina = 0;
  let sob = null;                       // zona sob o ponteiro
  let jogadores = [];                   // já saneados
  let hostId = '', fase = '', vivos = 0;
  let conta = 0, contaEm = -1e9;        // contagem para a partida, e quando chegou
  const log = [];                       // { nick, msg, sys }
  let teclado = false, codigo = '';     // digitando o código do anfitrião
  let pedido = '', esperaAte = 0;       // '', 'indo', 'errado', 'mudo' — e a espera do servidor
  let ultimoEnvio = -1e9;
  let zonasCache = null, zonasChave = '';

  /* ---------------------------------------------------------------- */
  /* ENTRADA DE DADOS. Os dois vêm do wiring, e os dois passam por filtro. */

  function roster(d) {
    jogadores = comoLista(d && d.players).map(sanear);
    hostId = txt(d && d.hostId);
    fase = txt(d && d.phase);
    vivos = d && Number.isFinite(d.aliveCount)
      ? Math.max(0, Math.round(d.aliveCount))
      : jogadores.filter(p => p.alive).length;
    pagina = 0;
    zonasCache = null;
  }

  /* A CONTAGEM só existia no DOM: quem esperava na sala de headset era jogado
     na nave sem aviso. O servidor manda um número por segundo; número velho
     (a contagem foi cancelada) deixa de valer sozinho. */
  function contagem(n) { conta = Math.max(0, Math.round(num(n))); contaEm = agora(); }
  const contando = () => (conta > 0 && agora() - contaEm < 2500 ? conta : 0);

  /* A MORTE E O FIM DA PARTIDA só eram contados no DOM: no headset o painel de
     morte não dizia quem matou, e o fim não aparecia. Estes dois guardam o
     evento do servidor; `resumo` diz em palavras. */
  let morte = null, fim = null, fimEm = 0;
  function morreu(d) {
    const eu = (_ler() || {}).eu || {};
    if (d && eu.id && txt(d.victimId) === txt(eu.id)) morte = d;
  }
  function acabou(d) { fim = d || null; fimEm = agora(); if (!d) morte = null; }
  const venci = () => !!(fim && fim.winner && txt(fim.winner.id) === txt(((_ler() || {}).eu || {}).id));
  const colocado = n => (num(n) > 0 ? num(n) + 'º LUGAR' : '');
  function resumo(modo) {
    if (modo === 'fim' && fim) {
      const w = fim.winner, seg = Math.max(0, Math.ceil(num(fim.nextIn) - (agora() - fimEm) / 1000));
      return {
        titulo: venci() ? 'VITÓRIA!' : 'FIM DE PARTIDA',
        linhas: [w ? 'Vencedor: ' + txt(w.nick) + ' · ' + num(w.kills) + ' abates' : 'Sem vencedor',
          ...(Array.isArray(fim.ranking) ? fim.ranking : []).slice(0, 4)
            .map(j => num(j.placement) + 'º  ' + txt(j.nick) + '  ·  ' + num(j.kills)),
          'Próxima partida em ' + seg + ' s'],
      };
    }
    if (modo !== 'morte') return null;
    const d = (_ler() || {}), m = morte && d.jogando ? morte : null;
    if (!m) return null;
    const causa = m.byCity ? 'Mísseis atingiram a cidade' : m.byZone ? 'O gás te alcançou'
      : m.killerNick ? 'Eliminado por ' + txt(m.killerNick) + (m.weapon ? ' · ' + txt(m.weapon) : '') : 'Você caiu em combate';
    return { titulo: 'VOCÊ MORREU', linhas: [causa, colocado(m.placement)].filter(Boolean) };
  }

  function receber(d) {
    const msg = corta(txt(d && d.msg), 120);
    if (!msg) return false;
    log.push({ nick: corta(txt(d && d.nick) || '', 14), msg, sys: !!(d && d.sys) });
    while (log.length > MAX_LOG) log.shift();
    zonasCache = null;
    return true;
  }

  /* ---------------------------------------------------------------- */
  const eu = () => {
    const e = (_ler() || {}).eu;
    return (e && txt(e.id)) || '';
  };
  const souAnfitriao = () => !!hostId && hostId === eu();
  /* na sala, parado, e sem o posto: é quem precisa saber o que falta */
  const semPosto = d => !d.jogando && !contando() && !souAnfitriao();
  const foraDaSala = d => d.naSala === false;          // saiu para o solo: não há a quem pedir
  const podeDigitar = d => semPosto(d) && !foraDaSala(d) && typeof _acoes.reivindicar === 'function';
  const digitando = () => aba === 'sala' && teclado && podeDigitar(_ler() || {});
  const podeSolo = d => semPosto(d) && !!solo && !!solo.pode();
  const falta = () => Math.max(0, Math.ceil((esperaAte - agora()) / 1000));   // espera, em s
  /* 5 linhas por coluna quando o aviso precisa do espaço da sexta */
  const linhasSala = () => (semPosto(_ler() || {}) ? LINHAS_SALA_AVISO : LINHAS_SALA);
  const bloqueado = () => (agora() - ultimoEnvio) < INTERVALO_MS;

  /* placar: vivos na frente, e entre eles quem tem mais abates. É a mesma
     ordem do `#brRoster` do DOM (br-game.js: filtra vivos, ordena por kills),
     só que sem jogar os mortos fora — em VR não há um segundo lugar pra ver
     quem já caiu. */
  function ordenados() {
    return jogadores.slice().sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (b.kills !== a.kills) return b.kills - a.kills;
      return a.nick.localeCompare(b.nick);
    });
  }

  const paginas = (n, porPagina) => Math.max(1, Math.ceil(n / porPagina));

  /* ---------------------------------------------------------------- */
  /* LAYOUT. Puro: nada aqui mede texto nem toca em canvas, por isso `zonas()`
     vale antes de qualquer pintura. É o que permite ao anfitrião perguntar o
     que está sob o raio no MESMO frame em que abre a aba. */

  function zonasAbas() {
    const larg = CV_W / ABAS.length;
    return ABAS.map((a, i) => ({
      id: 'aba:' + a.id, tipo: 'aba', txt: a.titulo, dados: null,
      x0: i * larg, y0: 0, x1: (i + 1) * larg, y1: FAIXA,
    }));
  }

  /* grade de duas colunas — a decisão que dobra a capacidade sem encolher a
     letra (ver o cabeçalho) */
  function grade(itens, { y0, linhas, altura, faz }) {
    const out = [];
    const colL = (CV_W - 36) / 2;
    for (let i = 0; i < itens.length && i < linhas * 2; i++) {
      const col = Math.floor(i / linhas), lin = i % linhas;
      const x0 = 12 + col * (colL + 12);
      const y = y0 + lin * altura;
      out.push({ ...faz(itens[i], i), x0, y0: y, x1: x0 + colL, y1: y + altura - 4 });
    }
    return out;
  }

  /* Cabeçalho em DUAS zonas (esquerda grande, direita pequena) para que as
     duas sejam medidas separadamente: uma zona só esconderia texto pequeno
     atrás de texto grande na hora de medir a altura angular. */
  function zonasCabecalho(esq, dir) {
    const out = [{ id: 'cab', tipo: 'cabecalho', txt: esq, dados: null,
      x0: 24, y0: 110, x1: dir ? 540 : CV_W - 24, y1: 172 }];
    if (dir) {
      out.push({ id: 'cabDir', tipo: 'cabecalho', txt: dir, dados: null,
        x0: 552, y0: 110, x1: CV_W - 24, y1: 172 });
    }
    return out;
  }

  function zonaPagina(p, nPag, y0, y1) {
    return {
      id: 'pagina', tipo: 'pagina', dados: null,
      txt: '◀  ' + (p + 1) + ' / ' + nPag + '  ▶',
      x0: 12, y0, x1: CV_W - 12, y1,
    };
  }

  function zonasChat() {
    const out = zonasCabecalho('MENSAGENS RECEBIDAS',
      bloqueado() ? 'AGUARDE…' : 'ESCOLHA UMA');
    const vis = log.slice(-LINHAS_LOG);
    for (let i = 0; i < vis.length; i++) {
      const m = vis[i];
      out.push({
        id: 'log:' + i, tipo: 'log', dados: null,
        txt: m.sys ? m.msg : (m.nick + ': ' + m.msg),
        sys: m.sys,
        x0: 24, y0: 180 + i * 67, x1: CV_W - 24, y1: 180 + (i + 1) * 67 - 4,
      });
    }
    out.push(...grade(RAPIDAS, {
      y0: 464, linhas: 4, altura: 74,
      faz: (m, i) => ({ id: 'rapida:' + i, tipo: 'rapida', txt: m, dados: null }),
    }));
    return out;
  }

  function zonasPlacar() {
    const d = _ler() || {};
    const lista = ordenados();
    const porPagina = LINHAS_PLACAR * 2;
    const nPag = paginas(lista.length, porPagina);
    const p = Math.min(pagina, nPag - 1);
    const fatia = lista.slice(p * porPagina, (p + 1) * porPagina);
    const meu = eu();
    const out = zonasCabecalho(naSala() ? lista.length + ' NA SALA'
      : vivos + ' VIVOS' + (fase ? ' · ' + (FASES[fase] || fase) : ''), txt(d.tempo));
    out.push(...grade(fatia, {
      y0: 180, linhas: LINHAS_PLACAR, altura: 72,
      faz: (j, i) => ({
        id: 'jog:' + (p * porPagina + i), tipo: 'jogador',
        txt: (j.alive || naSala() ? '' : '† ') + j.nick + (j.id === meu ? ' (você)' : ''),
        dados: j,
      }),
    }));
    if (nPag > 1) out.push(zonaPagina(p, nPag, 692, 756));
    return out;
  }

  /* O TECLADO DO CÓDIGO, no lugar da sala enquanto se digita. */
  function zonasTeclado() {
    const s = falta();
    const out = zonasCabecalho('CÓDIGO DO ANFITRIÃO');
    out.push({ id: 'campo', tipo: 'campo', dados: null, txt: codigo, x0: 24, y0: 176, x1: CV_W - 24, y1: 252 });
    out.push({
      id: 'nota', tipo: 'nota', dados: null, alerta: !!s || pedido === 'errado' || pedido === 'mudo',
      txt: s ? `Muitas tentativas erradas nesta rede: espere ${s} s`
        : pedido === 'indo' ? 'Conferindo…'
          : pedido === 'errado' ? 'Código errado. Confira e tente de novo'
            : pedido === 'mudo' ? 'A sala não respondeu. Tente de novo'
              : 'Quem cuida do servidor tem o código',
      x0: 24, y0: 258, x1: CV_W - 24, y1: 314,
    });
    TECLAS.forEach((fila, l) => {
      const apaga = l === TECLAS.length - 1 ? 2 : 0;      // APAGAR vale duas teclas
      let x = (CV_W - (fila.length + apaga) * 100) / 2;
      const y0 = 320 + l * 80;
      for (const t of fila) {
        out.push({ id: 'tecla:' + t, tipo: 'tecla', txt: t, dados: null, x0: x, y0, x1: x + 100, y1: y0 + 80 });
        x += 100;
      }
      if (apaga) out.push({ id: 'apagar', tipo: 'tecla', txt: 'APAGAR', dados: null, x0: x, y0, x1: x + 200, y1: y0 + 80 });
    });
    const colL = (CV_W - 36) / 2;
    out.push({ id: 'voltar', tipo: 'botao', txt: 'VOLTAR', dados: null, x0: 12, y0: 660, x1: 12 + colL, y1: 756 });
    /* sem o que confirmar (vazio, esperando a resposta ou de castigo) o botão some:
       botão que recusa é pior que botão ausente */
    if (codigo && !s && pedido !== 'indo') {
      out.push({ id: 'confirmar', tipo: 'botao', peso: 'principal', txt: 'CONFIRMAR', dados: null,
        x0: 24 + colL, y0: 660, x1: 24 + colL * 2, y1: 756 });
    }
    return out;
  }

  /* A resposta do servidor ao código, a MESMA que a página recebe. */
  function respondeu(erro, res) {
    pedido = '';
    if (!erro && res && res.ok) { teclado = false; codigo = ''; esperaAte = 0; }
    else if (!erro && res && res.esfriando) esperaAte = agora() + Math.max(1, num(+res.faltam)) * 1000;
    else pedido = erro ? 'mudo' : 'errado';
    zonasCache = null;
  }
  function confirmar() {
    if (!codigo || falta() || pedido === 'indo') return false;
    pedido = 'indo';
    try { _acoes.reivindicar(codigo, respondeu); } catch { respondeu(true); return false; }
    return true;
  }
  function digitar(t) {
    if (t === 'apagar') codigo = codigo.slice(0, -1);
    else if (codigo.length < MAX_CODIGO) codigo += t;
    if (pedido !== 'indo') pedido = '';
  }

  function zonasSala() {
    if (digitando()) return zonasTeclado();
    const d = _ler() || {};
    const lista = jogadores.slice();
    const nLinhas = linhasSala();
    const porPagina = nLinhas * 2;
    const nPag = paginas(lista.length, porPagina);
    const p = Math.min(pagina, nPag - 1);
    const fatia = lista.slice(p * porPagina, (p + 1) * porPagina);
    const out = zonasCabecalho(
      'SALA' + (d.partida ? ' #' + d.partida : '') + ' · ' + lista.length + ' AQUI',
      contando() ? 'COMEÇA EM ' + contando()
        : souAnfitriao() ? 'VOCÊ É O ANFITRIÃO'
          : (hostId ? 'AGUARDANDO O ANFITRIÃO' : 'SALA SEM ANFITRIÃO'));
    const colL = (CV_W - 36) / 2;
    /* O QUE FALTA E O QUE FAZER AGORA. Quem não é anfitrião chegava aqui a uma
       tela sem botão nenhum, que mandava digitar o código fora do VR. */
    if (semPosto(d)) {
      const fora = foraDaSala(d), codigoAqui = podeDigitar(d), soloAqui = podeSolo(d);
      const nota = (id, txt, y0, forte) => out.push({ id, tipo: 'nota', txt, forte, dados: null,
        x0: 24, y0, x1: CV_W - 24, y1: y0 + 48 });
      const alto = nPag > 1 ? 536 : 566;             // com página, o aviso sobe
      nota('nota', fora ? 'Você está fora da sala' : hostId ? 'A partida começa quando o anfitrião mandar'
        : 'Falta o anfitrião: só ele começa a partida', alto, true);
      if (nPag === 1) {
        nota('nota2', fora ? 'Volte por MULTIJOGADOR, na aba MENU'
          : hostId ? 'Fique nesta tela: ela começa sozinha'
            : (codigoAqui ? 'Tem o código? Digite aqui. Se não, espere' : 'Espere ele entrar')
              + (soloAqui ? ' ou jogue SOLO' : ''), alto + 52, false);
      }
      if (codigoAqui) {
        out.push({ id: 'codigo', tipo: 'botao', peso: hostId ? '' : 'principal', txt: 'DIGITAR O CÓDIGO', dados: null,
          x0: 12, y0: 684, x1: 12 + colL, y1: 756 });
      }
      if (soloAqui) {
        out.push({ id: 'solo', tipo: 'botao', txt: 'JOGAR SOLO', dados: null,
          x0: 24 + colL, y0: 684, x1: 24 + colL * 2, y1: 756 });
      }
    }
    out.push(...grade(fatia, {
      y0: 180, linhas: nLinhas, altura: 70,
      faz: (j, i) => ({
        id: 'sala:' + (p * porPagina + i), tipo: 'jogador',
        txt: j.nick + (j.id === hostId ? ' ♛' : '') + (j.spectator ? ' (espectador)' : ''),
        dados: j,
      }),
    }));
    if (nPag > 1) out.push(zonaPagina(p, nPag, 612, 676));
    /* COMEÇAR PARTIDA só para o anfitrião, e é a mesma regra do lobby de DOM
       (`btn.disabled = !isHost`). Botão que recusa é pior que botão ausente:
       na rodada passada a tela de morte oferecia JOGAR DE NOVO em partida
       online e a ação respondia com um aviso no console.

       72 px de altura NÃO é enfeite: a 1,0 m isso é 4,4 cm = 2,5° de alvo, e
       apontar com o raio da mão a um metro tem tremor de fração de grau. */
    if (souAnfitriao() && !contando() && !d.jogando) {
      out.push({
        id: 'comecar', tipo: 'botao', peso: 'principal', txt: 'COMEÇAR PARTIDA', dados: null,
        x0: 12, y0: 684, x1: 12 + colL, y1: 756,
      });
    }
    /* SÓ COM PARTIDA EM ANDAMENTO. Sem isso, quem chegava ao lobby pelo MENU
       (dois cliques da primeira tela) via "SAIR DA PARTIDA" sem haver partida:
       o raio marcava, o gatilho acionava e NADA acontecia. Botão morto é pior
       que botão ausente — e é a regra que o cabeçalho deste módulo já escrevia
       para o MULTIJOGADOR, um degrau acima. */
    if (d.jogando) {
      out.push({
        id: 'sair', tipo: 'botao', txt: 'SAIR DA PARTIDA', dados: null,
        x0: 24 + colL, y0: 684, x1: 24 + colL * 2, y1: 756,
      });
    }
    return out;
  }

  /* o que o código do anfitrião muda na aba SALA */
  const chaveCodigo = d => (digitando() ? `t${codigo}/${pedido}/${falta()}` : '')
    + (podeDigitar(d) ? 'c' : '.') + (podeSolo(d) ? 's' : '.') + (foraDaSala(d) ? 'f' : '.');

  /* Chave do LAYOUT — de propósito mais estreita que a assinatura de pintura:
     passar o ponteiro por cima muda a tela, mas não muda onde as coisas
     ficam, e refazer a lista a cada frame de hover seria lixo por nada. */
  function chaveLayout() {
    const d = _ler() || {};
    /* `jogando` ENTRA NA CHAVE porque ele DECIDE UMA ZONA: `SAIR DA PARTIDA`
       só existe com partida em andamento (ver `zonasSala`). Fora da chave, a
       lista fica congelada na do estado anterior — a partida começa com o
       jogador na aba SALA e o botão de sair não nasce; a partida acaba e o
       botão continua lá, acionável e mudo, que é exatamente o botão morto que
       a cerca veio eliminar. O cache só pode ignorar o que não muda o LAYOUT,
       e este muda. */
    return aba + '|' + pagina + '|' + hostId + '|' + eu() + '|' + vivos + '|' + fase +
      '|' + txt(d.tempo) + '|' + txt(d.partida) + '|' + (d.jogando ? 'j' : '.') +
      '|' + (bloqueado() ? 'x' : '.') + '|' + contando() + '|' + chaveCodigo(d) +
      '|' + jogadores.map(p =>
      p.nick + ':' + p.kills + (p.alive ? 'v' : 'm') + (p.spectator ? 'e' : '')).join(',') +
      '|' + log.slice(-LINHAS_LOG).map(m => (m.sys ? '!' : m.nick) + ':' + m.msg).join('/');
  }

  function zonas() {
    const chave = chaveLayout();
    if (zonasCache && chave === zonasChave) return zonasCache;
    const corpo = aba === 'chat' ? zonasChat()
      : aba === 'placar' ? zonasPlacar()
        : aba === 'sala' ? zonasSala() : [];
    zonasCache = zonasAbas().concat(corpo);
    zonasChave = chave;
    return zonasCache;
  }

  /* A zona que não faz nada, e que existe justamente para dizer "este pedaço
     de tela é MEU". Sem ela, o vazio entre duas linhas de uma aba social
     devolveria `null` e o painel entenderia "não é dele": marcaria e acionaria
     a PRÓPRIA linha (RETOMAR, SAIR DA PARTIDA) por baixo do placar desenhado.
     Botão invisível é o pior tipo de botão. */
  const FUNDO = { id: 'fundo', tipo: 'fundo', txt: '', dados: null,
    x0: 0, y0: FAIXA, x1: CV_W, y1: CV_H };

  /* ---------------------------------------------------------------- */
  /* APONTAR. (u,v) normalizados do painel — exatamente o que o `bater()` do
     xrui.js já devolve. Na aba PAUSA o corpo do painel NÃO é nosso: devolver
     algo ali comeria o clique de RETOMAR/SAIR do menu do jogo. */
  function apontar(u, v) {
    const x = num(u) * CV_W, y = num(v) * CV_H;
    if (y <= FAIXA) {
      sob = zonasAbas().find(z => x >= z.x0 && x < z.x1) || null;
      return sob;
    }
    if (aba === 'pausa') { sob = null; return null; }
    /* histerese: a zona acesa só cede com o raio 10 px fora dela (ver FOLGA_PX
       em js/xr/xrui.js) */
    const antes = sob && zonas().find(z => z.id === sob.id && z.tipo !== 'aba');
    if (antes && x > antes.x0 - 10 && x < antes.x1 + 10 && y > antes.y0 - 10 && y < antes.y1 + 10) {
      sob = antes; return sob;
    }
    sob = zonas().find(z => z.tipo !== 'aba' &&
      x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1) || FUNDO;
    return sob;
  }

  /* O raio saiu do painel. Sem isto o alvo antigo fica de pé: o jogador tira a
     mão da tela, puxa o gatilho para atirar e manda "BOM JOGO" — ou pior, sai
     da partida. */
  function soltar() { sob = null; }

  /* A FIAÇÃO CHEGA DEPOIS (ver o cabeçalho). Devolve a fiação anterior para
     que quem conecta possa encadear em vez de substituir. */
  function conectar({ ler: l, enviar: e, acoes: a } = {}) {
    const antes = { ler: _ler, enviar: _enviar, acoes: _acoes };
    if (typeof l === 'function') _ler = l;
    if (typeof e === 'function') _enviar = e;
    if (a && typeof a === 'object') _acoes = a;
    zonasCache = null;
    return antes;
  }

  function chamar(nome) {
    const f = _acoes && _acoes[nome];
    if (typeof f !== 'function') return false;
    try { f(); } catch { return false; }
    return true;
  }

  function enviarRapida(i) {
    const m = RAPIDAS[i];
    if (!m) return false;
    if (bloqueado()) return false;      // o servidor descartaria em silêncio
    if (typeof _enviar !== 'function') return false;
    ultimoEnvio = agora();
    try { _enviar(m); } catch { return false; }
    return true;
  }

  /* Aciona o que estiver sob o ponteiro. Devolve o id acionado, ou null —
     nunca `true`: quem chama (o painel) usa o id para o tato e para o log. */
  function acionar() {
    if (!sob) return null;
    const id = sob.id;
    if (sob.tipo === 'aba') { selecionar(id.slice(4)); return id; }
    if (sob.tipo === 'rapida') {
      return enviarRapida(parseInt(id.slice(7), 10)) ? id : null;
    }
    if (sob.tipo === 'pagina') {
      const lista = aba === 'sala' ? jogadores : ordenados();
      const porPagina = (aba === 'sala' ? linhasSala() : LINHAS_PLACAR) * 2;
      pagina = (pagina + 1) % paginas(lista.length, porPagina);
      zonasCache = null;
      return id;
    }
    if (id === 'comecar') return chamar('comecar') ? id : null;
    if (id === 'sair') return chamar('sair') ? id : null;
    if (id === 'solo') return solo && solo.ir() ? id : null;
    if (id === 'codigo') { teclado = true; pedido = ''; return id; }
    if (id === 'voltar') { teclado = false; sob = null; return id; }
    if (id === 'confirmar') return confirmar() ? id : null;
    if (sob.tipo === 'tecla') { digitar(id === 'apagar' ? id : id.slice(6)); return id; }
    return null;    // linha de leitura (log, jogador, nota): não faz nada
  }

  function selecionar(qual) {
    const achou = ABAS.find(a => a.id === qual);
    if (!achou) return false;
    if (aba !== achou.id) { aba = achou.id; pagina = 0; sob = null; zonasCache = null; teclado = false; }
    return true;
  }

  /* ---------------------------------------------------------------- */
  /* ASSINATURA. Só o que MUDA A TELA entra: o intervalo do envio entra como
     booleano (não como milissegundos restantes), senão o painel repintaria
     1024 × 768 todo frame durante 1,3 s. */
  function assinatura() {
    const d = _ler() || {};
    const base = aba + '|' + pagina + '|' + (sob ? sob.id : '');
    if (aba === 'pausa') return base;
    if (aba === 'chat') {
      return base + '|' + (bloqueado() ? 'x' : '.') + '|' +
        log.slice(-LINHAS_LOG).map(m => (m.sys ? '!' : m.nick) + ':' + m.msg).join('/');
    }
    const gente = jogadores.map(p =>
      p.nick + ':' + p.kills + (p.alive ? 'v' : 'm') + (p.spectator ? 'e' : '')).join(',');
    if (aba === 'placar') {
      return base + '|' + vivos + '|' + fase + '|' + txt(d.tempo) + '|' + gente;
    }
    return base + '|' + fase + '|' + hostId + '|' + txt(d.partida) + '|' + contando() +
      '|' + (d.jogando ? 'j' : '.') + '|' + chaveCodigo(d) + '|' + gente;
  }

  /* ---------------------------------------------------------------- */
  /* PINTURA. Um canvas só, o do painel: por isso o custo é zero draw call.
     As fontes vêm do orçamento angular do cabeçalho — mexer nelas sem refazer
     a conta é como o texto some do headset sem sumir do monitor. */

  function pintarAbas(ctx, { w = CV_W, faixa = FAIXA, titulo = '' } = {}) {
    const larg = w / ABAS.length;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (let i = 0; i < ABAS.length; i++) {
      const x = i * larg, ativa = ABAS[i].id === aba;
      const focada = sob && sob.id === 'aba:' + ABAS[i].id;
      /* a aba aberta leva o sublinhado; a apontada, o cartão aceso */
      if (focada) cartao(ctx, x + 10, 12, larg - 20, faixa - 22, { fundo: COR.realce });
      if (ativa) { ctx.fillStyle = COR.titulo; ctx.fillRect(x + 34, faixa - 9, larg - 68, 7); }
      ctx.font = `bold 40px ${FONTE}`;
      ctx.fillStyle = ativa ? COR.titulo : focada ? COR.destaque : COR.fraco;
      /* o rótulo da PRIMEIRA aba é do painel, não nosso: morto, ela deixa de
         ser "PAUSA" e vira a tela de morte. Quem sabe disso é o xrui.js. */
      ctx.fillText((i === 0 && titulo) ? titulo : ABAS[i].titulo,
        x + larg / 2, faixa / 2, larg - 24);
    }
    ctx.strokeStyle = COR.fio;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(24, faixa); ctx.lineTo(w - 24, faixa); ctx.stroke();
  }

  /* o cartão de uma zona: aceso quando o raio está nela */
  function caixa(ctx, z, soFoco) {
    const foco = !!sob && sob.id === z.id;
    if (foco || !soFoco) {
      cartao(ctx, z.x0, z.y0 + 3, z.x1 - z.x0, z.y1 - z.y0 - 6,
        { fundo: foco ? COR.realce : COR.botao, borda: foco ? COR.titulo : COR.fio });
    }
    return foco;
  }

  function pintarCabecalho(ctx, z) {
    const meio = (z.y0 + z.y1) / 2;
    if (z.id === 'cab') {
      ctx.font = `bold 42px ${FONTE}`;
      ctx.textAlign = 'left'; ctx.fillStyle = COR.titulo;
      ctx.fillText(z.txt, z.x0, meio, z.x1 - z.x0);
    } else {
      ctx.font = `bold 34px ${FONTE}`;
      ctx.textAlign = 'right'; ctx.fillStyle = COR.valor;
      ctx.fillText(z.txt, z.x1, meio, z.x1 - z.x0);
    }
  }

  function pintarLog(ctx, z) {
    ctx.font = `40px ${FONTE}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = z.sys ? COR.valor : COR.texto;
    ctx.fillText(corta(z.txt, 46), z.x0 + 4, (z.y0 + z.y1) / 2, z.x1 - z.x0 - 8);
  }

  function pintarRapida(ctx, z) {
    caixa(ctx, z);
    ctx.font = `bold 38px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = bloqueado() ? COR.morto
      : (sob && sob.id === z.id) ? COR.destaque : COR.texto;
    ctx.fillText(z.txt, (z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, z.x1 - z.x0 - 24);
  }

  /* na sala ninguém nasceu ainda: o servidor manda `alive: false` e o painel
     punha todo mundo apagado, com cruz, sob "0 VIVOS · LOBBY" */
  const FASES = { PLAYING: 'EM JOGO', ENDED: 'FIM' };
  const naSala = () => fase === 'LOBBY' || fase === 'COUNTDOWN';
  function pintarLinhaJogador(ctx, z, comAbates) {
    /* linha de leitura: não acende (acender prometeria um clique) */
    const j = z.dados, vivo = j.alive || naSala();
    ctx.font = `bold 38px ${FONTE}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = j.id === eu() ? COR.eu : vivo ? COR.texto : COR.morto;
    ctx.fillText(z.txt, z.x0 + 8, (z.y0 + z.y1) / 2, (z.x1 - z.x0) - (comAbates ? 130 : 16));
    if (comAbates) {
      ctx.textAlign = 'right';
      ctx.fillStyle = vivo ? COR.valor : COR.morto;
      ctx.fillText('☠ ' + j.kills, z.x1 - 8, (z.y0 + z.y1) / 2, 120);
    }
  }

  function pintarPagina(ctx, z) {
    caixa(ctx, z);
    ctx.font = `bold 38px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = COR.texto;
    ctx.fillText(z.txt, (z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, z.x1 - z.x0);
  }

  function pintarBotao(ctx, z) {
    const cheio = z.peso === 'principal', foco = caixa(ctx, z, cheio);
    if (cheio) {
      cartao(ctx, z.x0, z.y0 + 3, z.x1 - z.x0, z.y1 - z.y0 - 6,
        { fundo: foco ? COR.principalFoco : COR.principal, borda: foco ? '#ffffff' : null });
    }
    ctx.font = `bold 38px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = cheio ? COR.noPrincipal : z.id === 'sair' ? COR.perigo : COR.texto;
    ctx.fillText(z.txt, (z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, z.x1 - z.x0 - 20);
  }

  function pintarTecla(ctx, z) {
    const foco = !!sob && sob.id === z.id;
    cartao(ctx, z.x0 + 4, z.y0 + 4, z.x1 - z.x0 - 8, z.y1 - z.y0 - 8,
      { fundo: foco ? COR.aperta : COR.botao, borda: foco ? COR.titulo : COR.fio });
    ctx.font = `bold ${z.id === 'apagar' ? 36 : 44}px ${FONTE}`;
    ctx.textAlign = 'center'; ctx.fillStyle = foco ? '#ffffff' : COR.texto;
    ctx.fillText(z.txt, (z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2 + 2, z.x1 - z.x0 - 20);
  }

  /* o que já foi digitado, com o cursor: letras largas e separadas, para conferir */
  function pintarCampo(ctx, z) {
    cartao(ctx, z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0, { fundo: 'rgba(0,0,0,0.45)', borda: COR.titulo });
    ctx.font = `bold 52px ${FONTE}`;
    ctx.textAlign = 'center'; ctx.fillStyle = COR.destaque;
    ctx.fillText([...codigo].join(' ') + (codigo.length < MAX_CODIGO ? ' _' : ''), (z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2 + 2, z.x1 - z.x0 - 30);
  }

  function pintarNota(ctx, z) {
    ctx.font = `${z.forte ? 'bold ' : ''}${z.forte ? 40 : 36}px ${FONTE}`; ctx.textAlign = 'center';
    ctx.fillStyle = z.alerta ? COR.perigo : z.forte ? COR.texto : COR.fraco;
    ctx.fillText(z.txt, CV_W / 2, (z.y0 + z.y1) / 2, z.x1 - z.x0);
  }

  /* Uma passagem só sobre as zonas: o que está desenhado é EXATAMENTE o que
     está clicável. Pintar por um caminho e mapear o clique por outro é como
     nascem os botões que não respondem onde parecem estar. */
  function pintar(ctx, { w = CV_W, h = CV_H, titulo = '' } = {}) {
    if (!ctx) return false;
    const zs = zonas();
    moldura(ctx, w, h);
    pintarAbas(ctx, { w, faixa: FAIXA, titulo });
    ctx.textBaseline = 'middle';
    if (aba === 'chat' && !log.length) {
      ctx.font = `38px ${FONTE}`;
      ctx.textAlign = 'left'; ctx.fillStyle = COR.fraco;
      ctx.fillText('ninguém falou nada ainda', 28, 214, CV_W - 56);
    }
    if (aba === 'chat') {
      ctx.strokeStyle = COR.fio;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(24, 452); ctx.lineTo(CV_W - 24, 452); ctx.stroke();
    }
    for (const z of zs) {
      if (z.tipo === 'cabecalho') pintarCabecalho(ctx, z);
      else if (z.tipo === 'log') pintarLog(ctx, z);
      else if (z.tipo === 'rapida') pintarRapida(ctx, z);
      else if (z.tipo === 'jogador') pintarLinhaJogador(ctx, z, aba === 'placar');
      else if (z.tipo === 'pagina') pintarPagina(ctx, z);
      else if (z.tipo === 'botao') pintarBotao(ctx, z);
      else if (z.tipo === 'nota') pintarNota(ctx, z);
      else if (z.tipo === 'tecla') pintarTecla(ctx, z);
      else if (z.tipo === 'campo') pintarCampo(ctx, z);
    }
    return true;
  }

  return {
    roster, receber, apontar, soltar, acionar, selecionar, zonas, assinatura,
    conectar, pintar, pintarAbas, contagem, morreu, acabou, resumo,
    /* há resultado a mostrar (com o respiro da câmera lenta do fim) */
    terminou() {
      if (fim && !(_ler() || {}).jogando) fim = null;          // saiu da partida: o resultado foi junto
      return !!fim && agora() - fimEm > 1200;
    },
    get contando() { return contando(); },
    get aba() { return aba; },
    get pagina() { return pagina; },
    get sob() { return sob; },
    /* leitura para QA: NADA aqui aciona coisa nenhuma — sonda que aciona mede
       a si mesma (a armadilha que já apareceu seis vezes nesta frente). */
    estado() {
      return {
        aba, pagina, vivos, fase, anfitriao: souAnfitriao(),
        jogadores: jogadores.length, mensagens: log.length,
        bloqueado: bloqueado(),
        digitando: digitando(), codigo, pedido, espera: falta(),
      };
    },
  };
}
