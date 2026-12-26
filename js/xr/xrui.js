/* ================================================================
   PAINEL DE SESSÃO EM VR — pausar, ajustar conforto, recentrar, sair.

   POR QUE ISTO EXISTE. O menu, as opções e a tela de morte deste jogo são
   DOM, e **DOM não é renderizado dentro de uma sessão `immersive-vr`** (sem
   `dom-overlay` ele nem chega ao compositor). Com o headset na cara o jogador
   não tinha como pausar, não tinha como escolher o giro e não tinha como sair
   da partida — por isso entrar em VR começava a partida à força: era o único
   estado alcançável. É o critério F5 e o I4 do docs/vr/criterio-aaa.md
   ("nenhum estado sem saída"), e a VRC.Quest.Functional.2 da Meta
   (obrigatória): "Single player apps must pause when the Horizon OS requests
   the app to pause" — ou seja, a pausa tem que ser acionável por evento
   EXTERNO (o `onVisibility` de js/xr/xrsession.js), não só pelo botão.

   TRÊS DECISÕES QUE SÃO CONTRATO, NÃO GOSTO
   -----------------------------------------

   1. O PAINEL NÃO É FILHO DA CÂMERA. A vinheta de conforto é filha da câmera
      DE PROPÓSITO (js/xr/xrcomfort.js) porque tem que acompanhar a cabeça sem
      um frame de atraso. Menu é o contrário: a Meta escreve literalmente
      "Avoid locking HUD style content to the user's head movements", e a
      VRC.Quest.Functional.10 (recomendado) é ainda mais direta — "Headlocked
      menus and UI elements are generally uncomfortable for the user and should
      be avoided". Painel colado na cara não pode ser olhado — o olho persegue
      e nunca alcança — e é a receita clássica de desconforto.

      Aqui o painel é ANCORADO NO MUNDO (filho da `scene`) e nasce à frente do
      jogador. Só que "world-locked" puro cria beco: bastava girar 180° para o
      menu ficar às costas e não haver saída. Então ele é **ancorado no mundo
      com amortecimento**, que é a terceira ancoragem que o critério H2
      autoriza: enquanto a cabeça fica dentro de um cone de 35° o painel NÃO SE
      MEXE (é possível olhar em volta, e o teste mede isso em metros); passando
      de 35°, ele reposiciona-se suavemente à frente e para de novo quando o
      erro cai abaixo de 8°. Histerese, não perseguição.

      A ROTAÇÃO segue a POSIÇÃO do olho, nunca a orientação: `lookAt` no ponto
      onde o olho está. Girar a cabeça não move o olho, então girar a cabeça
      não gira o painel — o painel continua sendo um objeto do mundo.

      O PAI É O RIG (o corpo do jogador), NÃO A CENA. Ancorado na cena, o
      painel ficava para trás de quem é LEVADO pelo jogo: em queda livre ele
      sumia da vista (até 10 m acima da cabeça) e na nave encolhia. O jogador
      abria a pausa e só via o raio. Filho do rig ele viaja junto, e continua
      parado para quem vira a cabeça ou anda pelo quarto, porque o rig não
      acompanha a cabeça. É a mesma escolha do aviso central (xrhud.js).

   2. A DISTÂNCIA É 1,0 m, E O NÚMERO TEM DONO. A diretriz de UI da Meta dá
      três distâncias: ~0,45 m para manipulação direta com a mão, ~0,70 m para
      mão + controle, ~1,0 m para tela grande com interação indireta (raio) —
      e recomenda, em geral, "placing objects at a roughly 1 meter distance
      slightly below the user's line of sight". Este é o terceiro caso. O
      Oculus Best Practices fecha por baixo ("minimum comfortable distance,
      75 cm"), e a página atual da Meta fecha por cima do assunto: "Many have
      found that 1 meter is a comfortable distance for menus and GUIs that
      users may focus on for extended periods of time". Ver
      docs/vr/referencia-ui.md.

   3. O TAMANHO ANGULAR É PROJETADO, NÃO CHUTADO. A 1,0 m o painel de
      0,62 × 0,465 m ocupa **34,3° × 26,1°**. O Oculus BP manda a UI caber "no
      terço central da área de visão" — com os 110° horizontais do Quest 3 isso
      é ~36,7°, e o painel entra nele; o Android XR dá o mesmo número por outro
      caminho ("center 41° of a user's field of view"). Ficar dentro disso é o
      que evita o que o BP proíbe logo depois: obrigar o jogador a deslocar o
      olhar mais de 15–20°, que é quando o pescoço entra e a fadiga começa.

      A textura é 1024 × 768: a 25 pixels por grau (o número publicado do Quest
      3), 34,3° pedem ~858 px para 1:1 com o display — 1024 fica logo acima, e
      mais que isso é fill rate jogado fora. Cada linha tem ~88 px (≈ 3,8°) e a
      maiúscula do texto mede ≈ 1,3° de altura angular, contra o alvo de 0,7°
      em que Microsoft (tipografia em MR) e Android XR convergem, e contra o
      piso absoluto de 0,35–0,4°.

   CUSTO: **duas draw calls por olho, e só com o painel ABERTO** — uma malha
   para o painel (uma textura de canvas só: fundo, título, linhas e destaque
   são pintados no mesmo canvas) e uma para o raio da mão, com o cursor na
   ponta (a mesma geometria). Fechado, os
   dois ficam `visible = false` e o three nem os visita. O orçamento de XR
   deste jogo é apertado (docs/vr/perf-xr.md: 775 draw calls contra teto de
   180) e menu não é lugar de gastar.

   O CANVAS SÓ É REPINTADO QUANDO MUDA. Repintar 1024 × 768 a 90 Hz num
   Snapdragon é queimar o frame por nada — mesma disciplina do rótulo de
   js/xr/xrinteract.js e do `setPrompt` de js/interact.js.

   COMO CONVIVE COM js/xr/xrinteract.js. Os dois "apontam com a mão", e a
   divisão é limpa:

     · xrinteract é do GATILHO DA MÃO DE APOIO (esquerda, botão 0) e só roda
       dentro do frame de JOGO — o `tick` do game.js retorna antes dele quando
       `state.paused` é verdadeiro. Abrir este painel PAUSA, então os dois
       nunca disputam o mesmo frame.
     · este módulo é dono do CLIQUE DO ANALÓGICO DIREITO (botão 3), que é o
       único botão livre do mapa de js/xr/xrinput.js, e do gatilho da mão que
       estiver apontando PARA O PAINEL — e só enquanto o painel está aberto.
     · enquanto aberto, `capturando` é verdadeiro e o wiring NÃO traduz a
       entrada de VR em teclas: o gatilho que escolhe "SAIR DA PARTIDA" não
       pode disparar um tiro no mesmo frame.

   NADA É CRIADO NO BOOT. Todo `Object3D` gasta 4 números do `Math.random`
   seedado no UUID e a ordem de consumo é contrato do worldgen: o painel nasce
   na PRIMEIRA ABERTURA, dentro da sessão, muito depois do mundo pronto.

   AS ABAS (conversa, placar, sala). A §7 de docs/vr/referencia-ui.md deixou
   três pendências do critério H1 — chat, placar e lobby do BR — com o caminho
   já escolhido: "o caminho honesto é o painel de sessão ganhar abas — não um
   quarto objeto". É o que `social` faz aqui.

   A divisão de trabalho é a que mantém o custo em ZERO draw call a mais: o
   módulo js/xr/xrsocial.js não cria `Object3D` nenhum, ele PINTA neste mesmo
   canvas e responde a este mesmo raio. A faixa do título (104 px) vira a faixa
   de abas — o corpo do painel não muda de altura, e por isso as linhas de
   pausa/morte continuam exatamente onde estavam.

   E há UM condutor só: quem chama `apontar`/`acionar`/`pintar` do módulo
   social é este `update()`, uma vez por frame. Foi a armadilha que apareceu
   seis vezes nesta frente — dois donos do mesmo gatilho fazem o clique valer
   duas vezes e voltar ao valor original.

   Sem `social`, este arquivo se comporta byte por byte como antes: o jogo sem
   a fiação não ganha aba nenhuma.

   O MENU PRINCIPAL (modo `menu`). Mesma história das abas, um degrau acima: o
   menu de ANTES da partida era DOM, e entrar em VR chamava `startGame(false)`
   porque não havia outro estado alcançável — o jogador não escolhia solo nem
   multijogador, não via o lobby e não configurava nada (critério F5/I4). Em
   vez de um segundo painel flutuante (mais 2 draw calls POR OLHO), o menu é um
   MODO deste painel: js/xr/xrmenu.js entrega a lista de linhas de antes da
   partida e recebe de volta, prontas, as MESMAS linhas de conforto que a pausa
   monta (`opcoes()`). Sem `menu`, `abrir('menu')` cai em `pausa` e este
   arquivo se comporta byte por byte como antes.
   ================================================================ */
import { ROTULOS_VISTA } from './xrveiculo.js';
import { CHAVE, MODOS } from './xrturn.js';
import { createXrSocial, COR, FONTE, cartao, moldura } from './xrsocial.js';
import { createXrMenu, ID_SOLO, ID_SAIR_VR } from './xrmenu.js';

/* Distância e tamanho: ver o cabeçalho (Meta MR design guidelines + Oculus BP).
   ALT sai de LARG pelo aspecto do canvas — esticar textura é borrão de graça. */
export const DIST = 1.0;
export const LARG = 0.62;
export const CANVAS_W = 1024, CANVAS_H = 768;
export const ALT = LARG * CANVAS_H / CANVAS_W;      // 0,465 m
/* Um pouco ABAIXO da linha do horizonte, porque o repouso natural do olhar fica
   para baixo. A Meta escreve "placing objects at a roughly 1 meter distance
   slightly below the user's line of sight" sem dar o ângulo; quem dá é o
   Android XR: "place the panel's vertical center 5° below a user's eye level".
   5° a 1,0 m = 8,7 cm. */
export const QUEDA = 0.09;
/* Histerese do reposicionamento: começa a voltar aos 35°, para aos 8°. */
export const CONE_SOLTA = 35 * Math.PI / 180;
export const CONE_PARA = 8 * Math.PI / 180;
/* Histerese VERTICAL, em metros: `erroDeVista()` é cone de GIRO e ignora a
   altura. Queda, nave e elevador não chegam aqui (o painel é filho do rig); o
   que chega é o CORPO: quem senta com o painel aberto. Eram 0,50 m, e sentar
   (0,45 m) deixava o menu 20° ACIMA do olho, para sempre. */
export const QUEDA_SOLTA = 0.22;
export const QUEDA_PARA = 0.05;
const TAU = 0.22;              // constante de tempo do amortecimento, em s

const BOTAO_MENU = 3;          // clique do analógico DIREITO: o único livre
const BOTAO_SELECIONA = 0;     // gatilho da mão que aponta (o `select` da plataforma)
const MENU_EIXO_MAX = 0.5;     // clicar o analógico girado não abre menu

const TITULO_PX = 104;         // faixa do título, no canvas
/* CLIQUE QUE O JOGADOR NÃO DEU. O painel de morte abre no meio do tiroteio: o
   gatilho já está apertado e o dedo continua batendo, e a morte escolhia
   sozinha VOLTAR AO MENU. A tela só aceita clique depois deste tempo E (na
   morte e no fim) com os gatilhos soltos por `SOLTO_MS`. */
const ARMA_MS = { morte: 500, fim: 500, pausa: 0, menu: 0 };
const SOLTO_MS = 300;
/* folga, em px de canvas, para o realce trocar de linha: 14 px = 0,48°, o
   tremor de uma mão estendida. Sem ela, mirar perto da divisa trocava de
   linha 24 vezes em 2 s. */
export const FOLGA_PX = 14;
/* ao começar a puxar o gatilho a mão gira um pouco: o alvo fica o de antes */
const PUXANDO = 0.12, PUXANDO_MS = 250;
/* quanto o ponto de uma mão anda no painel (fração da largura) para contar como
   apontar, e não como mão parada: 4 % = 1,4° */
const PASSEIO = 0.04;

/* A ALTURA DE CADA LINHA tem teto: com poucas linhas (morte, fim) elas eram
   esticadas até a tela inteira virar um botão só. */
const LINHA_MAX = 92, LINHA_FONTE = 44;
/* a tela da ALTURA tem poucas linhas e é usada por quem ainda não enxerga direito */
const LINHA_FOLGADA = 126, FONTE_FOLGADA = 52;
const folgada = ls => ls.some(l => l.id === 'altura');
const RESPIRO = 14;            // entre grupos de linhas
const pesoDe = l => (l.peso === 'principal' ? 1.22 : l.tipo === 'nota' ? 0.72 : 1);
const U_MENOS = 0.66, U_VALOR = 0.795, U_MAIS = 0.93;   // colunas do − valor +
const GRAU = Math.PI / 180;

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const trava = (v, a, b) => Math.min(b, Math.max(a, v));

/* `session.inputSources` NÃO é Array (é `XRInputSourceArray`, e `Array.isArray`
   devolve false nele — guardar assim descarta os dois controles todo frame).
   Aceite iterável ou coisa com `length`. */
function comoLista(v) {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== 'object') return [];
  if (typeof v[Symbol.iterator] === 'function') return Array.from(v);
  if (typeof v.length === 'number') return Array.prototype.slice.call(v);
  return [];
}
function fonteDe(fontes, qual) {
  for (const f of comoLista(fontes)) if (f && f.handedness === qual) return f;
  return null;
}
function botao(fonte, i) {
  const b = fonte && fonte.gamepad && fonte.gamepad.buttons && fonte.gamepad.buttons[i];
  return !!(b && b.pressed);
}
function eixo(fonte, i) {
  const g = fonte && fonte.gamepad;
  if (!g || !g.axes) return 0;
  const a = Array.isArray(g.axes) ? g.axes : Array.from(g.axes);
  return num(a[i]);
}

/* número inteiro na faixa, com um padrão para lixo do armazém */
const passoDe = (v, a, b, padrao) => (Number.isFinite(v) ? trava(Math.round(v), a, b) : padrao);

/* Escala do framebuffer da sessão (por eixo: 0,8 desenha 64 % dos pixels de
   1,0). Teto em 1,1 porque a GPU do aparelho já é o gargalo medido. */
const NITIDEZ = [{ v: 0.8, txt: 'LEVE' }, { v: 0.9, txt: 'NORMAL' }, { v: 1, txt: 'ALTA' }, { v: 1.1, txt: 'MÁXIMA' }];

/* O MAPA DAS LINHAS NO CANVAS: a pintura, o clique e a sonda de QA leem daqui.
   `y0`/`y1` é o que se VÊ; `t0`/`t1` é o que se CLICA, e os alvos são
   contíguos — respiro entre botões não pode ser lugar onde o gatilho morre. */
function disporLinhas(ls, noFim) {
  const respiros = ls.filter((l, i) => i && l.grupo).length * RESPIRO;
  const pesos = ls.reduce((n, l) => n + pesoDe(l), 0) || 1;
  const un = Math.min(folgada(ls) ? LINHA_FOLGADA : LINHA_MAX, (CANVAS_H - TITULO_PX - 24 - respiros) / pesos);
  let y = noFim ? CANVAS_H - 14 - un * pesos - respiros : TITULO_PX + 12;
  const out = ls.map((l, i) => {
    if (i && l.grupo) y += RESPIRO;
    const y0 = y;
    y += un * pesoDe(l);
    return { y0, y1: y };
  });
  out.forEach((o, i) => {
    o.t0 = i ? (out[i - 1].y1 + o.y0) / 2 : o.y0 - 6;
    o.t1 = i < out.length - 1 ? (o.y1 + out[i + 1].y0) / 2 : o.y1 + 12;
  });
  return out;
}

/* Preferências que NÃO são do giro (a vinheta) moram na MESMA chave que
   js/xr/xrturn.js usa, e o `preferir()` de lá grava com spread do que já
   existe — então as duas convivem sem uma pisar na outra. */
function lerExtra(armazem) {
  if (!armazem || typeof armazem.getItem !== 'function') return {};
  try {
    const o = JSON.parse(armazem.getItem(CHAVE) || '{}');
    return (o && typeof o === 'object') ? o : {};
  } catch { return {}; }
}
function gravarExtra(armazem, campos) {
  if (!armazem || typeof armazem.setItem !== 'function') return;
  try {
    armazem.setItem(CHAVE, JSON.stringify({ ...lerExtra(armazem), ...campos }));
  } catch { /* modo privado / cota: vale só nesta sessão */ }
}

/* a malha do raio: 4 vértices de fita + 2 anéis de N para o disco do cursor */
const RAIO_N = 18, RAIO_V = 4 + 2 * RAIO_N;
const RAIO_I = (() => {
  const t = [0, 1, 2, 2, 1, 3];
  for (let i = 0; i < RAIO_N; i++) {
    const j = (i + 1) % RAIO_N, a = 4 + i, b = 4 + j, c = a + RAIO_N, d = b + RAIO_N;
    t.push(a, c, b, b, c, d);
    if (i > 0 && i < RAIO_N - 1) t.push(4, a, b);
  }
  return t;
})();

export function createXrUi({
  veiculo = null,                 // vista no carro e no helicóptero (js/xr/xrveiculo.js)
  altura = null,                  // sentado, em pé e ajuste fino (js/xr/xraltura.js)
  noVeiculo = () => false,        // no banco o olho é o do banco: a altura só vale depois de descer
  THREE, scene, camera, giro = null, acoes = {},
  /* Política de velocidade de locomoção (js/xr/xrlocomotion.js). Sem ela a
     linha simplesmente não aparece — o painel é o de antes. */
  andar = null, rotulosAndar = null,
  /* `{ ler, mudar }` dos ajustes que o app tem na tela de CONFIGURAÇÕES
     (volume, sombras, ping). O dono continua sendo ela; aqui é só outra tela. */
  ajustes = null,
  win = typeof window === 'undefined' ? null : window,
  armazem = null,
  /* `{ ler, enviar, acoes }` da conversa/placar/sala. `null` = sem abas, que é
     o painel de antes. Pode chegar depois por `conectarSocial` — a sala do BR
     só existe quando o socket responde, e o painel nasce junto com o jogo. */
  social = null,
  /* `{ ler, acoes }` do menu principal (js/xr/xrmenu.js). `null` = sem modo
     `menu`, que é o painel de antes. Pode chegar depois por `conectarMenu`. */
  menu = null,
} = {}) {
  const _olho = new THREE.Vector3(), _fwd = new THREE.Vector3(), _v = new THREE.Vector3();
  const _q = new THREE.Quaternion(), _alvo = new THREE.Vector3();
  const _maoPos = new THREE.Vector3(), _maoDir = new THREE.Vector3();
  const _local = new THREE.Vector3(), _mInv = new THREE.Matrix4();
  const _lado = new THREE.Vector3(), _cima = new THREE.Vector3();

  let painel = null, raioLinha = null, ctx = null, textura = null;
  let aberto = false, modo = 'pausa';
  let reposicionando = true;
  let hoverLinha = -1, hoverZona = 'linha';
  let pintado = '';                    // assinatura do último desenho
  let menuAntes = false, pausamos = false;
  /* o gatilho de CADA mão, lido em todo quadro — inclusive com o painel
     fechado: é o que distingue apertar de já estar segurando */
  const gatilho = { left: { on: false, borda: false, puxou: 0, puxando: false, sobre: null, mexeu: 0 },
    right: { on: false, borda: false, puxou: 0, puxando: false, sobre: null, mexeu: 0 } };
  let engolir = false;                 // fechou com gatilho apertado: ainda é nosso
  let abriuEm = 0, soltoDesde = 0, armada = false, assentando = 0;
  let apertada = false;                // o clique aceito ainda está apertado
  let morteVista = false;              // online, o morto escolheu ASSISTIR
  let maoAtiva = null;                 // 'left' | 'right' | null
  let ultimoAcionado = null;
  let sobSocial = null;                // zona do módulo social sob o raio

  const extra = { vinheta: true, ...lerExtra(armazem) };
  extra.vinheta = extra.vinheta !== false;
  extra.pulso = extra.pulso === 'sempre' ? 'sempre' : 'olhar';
  extra.olhoMira = extra.olhoMira === 'esquerdo' ? 'esquerdo' : 'direito';
  extra.segundaMao = extra.segundaMao === 'alternar' ? 'alternar' : 'manter';
  extra.forcaVinheta = passoDe(extra.forcaVinheta, 20, 100, 100);
  if (!NITIDEZ.some(n => n.v === extra.nitidez)) extra.nitidez = NITIDEZ[1].v;
  /* A SUBTELA "MAIS AJUSTES". Na lista principal ela não cabe: com mais de 11
     linhas cada uma fica abaixo de 2° e o raio da mão erra. */
  let subtela = false;             // false | 'ajustes' | 'altura'
  let deslocVisto = null;          // quanto a altura escolhida já ergueu a vista (ver `ficarNoMundo`)

  /* UMA instância, sempre. `conectarSocial` chamado de novo RECONFIGURA a que
     já existe em vez de criar outra: duas instâncias na mesma superfície é a
     armadilha desta frente (o clique alternava o valor duas vezes e voltava).
     Criar aqui é seguro porque o módulo social não cria `Object3D` nenhum e
     não gasta `Math.random` — há teste cravando as duas coisas. */
  let soc = null;
  /* JOGAR SOLO a partir da sala é a MESMA linha do menu: só existe quando ela existe */
  const soloDaSala = {
    pode: () => modo === 'menu' && !!men && men.linhas().some(l => l.id === ID_SOLO),
    ir() { if (!men.acionar(ID_SOLO)) return false; fechar(); return true; },
  };
  function conectarSocial(cfg) {
    if (!soc) soc = createXrSocial({ faixa: TITULO_PX, solo: soloDaSala, ...(cfg || {}) });
    else if (cfg) soc.conectar(cfg);
    pintado = '';
    return soc;
  }
  if (social) conectarSocial(social);

  /* O MENU PRINCIPAL entra pela mesma porta e pela mesma razão: UMA instância,
     reconfigurada em vez de duplicada. Ele também não cria `Object3D` nenhum —
     só devolve linhas para este painel pintar. */
  let men = null;
  function conectarMenu(cfg) {
    if (!men) men = createXrMenu({ ...(cfg || {}) });
    else if (cfg) men.conectar(cfg);
    pintado = '';
    return men;
  }
  if (menu) conectarMenu(menu);

  const tituloAba = () => ({ morte: 'MORTE', menu: 'MENU', fim: 'FIM' }[modo] || 'PAUSA');
  const agora = () => (win && win.performance ? win.performance.now() : Date.now());
  /* o que a tela de morte e a de fim CONTAM: { titulo, linhas: [texto] } */
  const resumo = () => ((modo === 'morte' || modo === 'fim') &&
    ((soc && soc.resumo(modo)) ||
      { titulo: modo === 'morte' ? 'VOCÊ MORREU' : 'FIM DE PARTIDA', linhas: (modo === 'morte' && acoes.licao && acoes.licao()) || [] })) || null;
  const morteDoServidor = () => !!acoes.podeReaparecer && !acoes.podeReaparecer();
  const morto = () => !!acoes.morto && !!acoes.morto();

  /* ---------------------------------------------------------------- */
  /* LINHAS. Montadas a cada leitura porque o slider que aparece depende do
     modo de giro escolhido — mostrar "velocidade" no modo em passos seria um
     controle que não faz nada. */
  const prefsGiro = () => (giro && giro.prefs) || { modo: 'suave', velocidade: 180, passo: 45 };

  /* O RÓTULO DE CADA MODO. A ORDEM em que a linha roda entre eles NÃO mora
     aqui: vem de `MODOS`, em js/xr/xrturn.js, que é quem implementa a
     política. Duas listas de modos divergem no dia em que alguém acrescentar o
     quarto — e a que a tela mostrasse deixaria de ser a que o giro obedece. */
  const ROTULO_GIRO = { suave: 'SUAVE', passos: 'EM PASSOS', desligado: 'DESLIGADO' };

  /* AS OPÇÕES DE CONFORTO, UMA LISTA SÓ. Extraídas porque o menu principal
     precisa das MESMAS: duas listas divergem no primeiro ajuste, e a ordem
     aqui é exatamente a que a pausa tinha antes (giro, ajuste do giro,
     velocidade, vinheta, recentrar). */
  function linhasDeAltura() {
    const l = [
      { id: 'altura', tipo: 'escolha', txt: 'ALTURA', val: altura.rotulo },
      { id: 'notaAltura', tipo: 'nota', txt: noVeiculo() ? 'Vale quando você descer do veículo' : 'Escolha na postura em que você vai jogar' },
      { id: 'alturaAjuste', tipo: 'valor', txt: 'AJUSTE DE ALTURA', val: (altura.ajuste >= 0 ? '+' : '−') + Math.round(Math.abs(altura.ajuste) * 100) + ' cm' },
    ];
    if (veiculo) l.push(linhaDoVeiculo());
    l.push({ id: 'voltarAltura', tipo: 'botao', grupo: true, txt: 'VOLTAR' });
    return l;
  }
  const linhaDaVinheta = () => ({ id: 'vinheta', tipo: 'escolha', txt: 'VINHETA DE CONFORTO', val: extra.vinheta ? 'LIGADA' : 'DESLIGADA' });
  const linhaDoVeiculo = () => ({ id: 'vistaVeiculo', tipo: 'escolha', txt: 'VISTA NO VEÍCULO', val: ROTULOS_VISTA[veiculo.modo] });

  function linhasDeAjuste() {
    const a = (ajustes && ajustes.ler && ajustes.ler()) || {};
    const l = [];
    if (ajustes) {
      l.push({ id: 'volume', tipo: 'valor', txt: 'VOLUME', val: Math.round(num(a.volume) * 100) + '%' });
      l.push({ id: 'sombras', tipo: 'escolha', txt: 'SOMBRAS', val: a.sombras ? 'LIGADAS' : 'DESLIGADAS' });
      l.push({ id: 'ping', tipo: 'escolha', txt: 'PING NO PULSO', val: a.ping ? 'LIGADO' : 'DESLIGADO' });
    }
    // a arma: em que olho a mira do botão cai, e se a segunda mão segura ou alterna
    l.push({ id: 'olhoMira', tipo: 'escolha', txt: 'OLHO DA MIRA', val: extra.olhoMira.toUpperCase() });
    l.push({ id: 'segundaMao', tipo: 'escolha', txt: 'SEGUNDA MÃO', val: extra.segundaMao === 'alternar' ? 'UM TOQUE' : 'SEGURAR' });
    l.push({ id: 'pulso', tipo: 'escolha', txt: 'PAINEL DO PULSO', val: extra.pulso === 'sempre' ? 'SEMPRE' : 'AO OLHAR' });
    if (altura) l.push(linhaDaVinheta());
    // sem vinheta não há força a ajustar: seria botão morto
    if (extra.vinheta) l.push({ id: 'forcaVinheta', tipo: 'valor', txt: 'FORÇA DA VINHETA', val: extra.forcaVinheta + '%' });
    if (veiculo && !altura) l.push(linhaDoVeiculo());
    l.push({ id: 'nitidez', tipo: 'escolha', txt: 'NITIDEZ', val: NITIDEZ.find(n => n.v === extra.nitidez).txt });
    l.push({ id: 'notaNitidez', tipo: 'nota', txt: 'Nitidez nova: ao entrar em VR de novo' });
    l.push({ id: 'voltarAjustes', tipo: 'botao', grupo: true, txt: 'VOLTAR' });
    return l;
  }

  function opcoes() {
    const p = prefsGiro();
    /* A ALTURA FICA NA PRIMEIRA TELA, no lugar da vinheta (que se escolhe uma vez e
       foi para MAIS AJUSTES): com as duas, cada linha cairia para 1,9° e a mão erra */
    const l = [
      ...(altura ? [{ id: 'abrirAltura', tipo: 'botao', grupo: true, txt: veiculo ? 'ALTURA E VEÍCULO' : 'ALTURA' }] : []),
      { id: 'giroModo', tipo: 'escolha', grupo: !altura, txt: 'GIRO', val: ROTULO_GIRO[p.modo] || ROTULO_GIRO.suave },
    ];
    /* O SLIDER DEPENDE DO MODO, E EM `desligado` NÃO EXISTE. Mostrar
       "velocidade do giro" com o giro desligado é botão morto — a regra desta
       base, paga caro (a tela de morte já ofereceu "JOGAR DE NOVO" numa
       partida online e a ação recusava no console). O jogador que desligou o
       giro não tem o que ajustar; se quiser ajustar, religa em um toque. */
    if (p.modo === 'passos') {
      l.push({ id: 'passo', tipo: 'valor', txt: 'ÂNGULO DO PASSO', val: Math.round(p.passo) + '°' });
    } else if (p.modo !== 'desligado') {
      l.push({ id: 'velocidade', tipo: 'valor', txt: 'VELOCIDADE DO GIRO', val: Math.round(p.velocidade) + '°/s' });
    }
    /* VELOCIDADE DE LOCOMOÇÃO. Sem esta linha os três perfis existiam e nenhum
       tinha como ser escolhido — e isso não era só uma opção faltando: a zona
       de gás fecha a 5,50 m/s nas primeiras fases e o perfil de conforto corre
       a 2,80, então quem jogava de headset NÃO CONSEGUIA FUGIR DO GÁS e não
       tinha como pedir mais velocidade. Opção sem caminho até ela é o mesmo
       que não existir. */
    if (andar) {
      const perfil = (andar.plano && andar.plano.perfil) || '';
      const rot = (rotulosAndar && rotulosAndar[perfil]) || perfil.toUpperCase();
      l.push({ id: 'andarPerfil', tipo: 'escolha', txt: 'VELOCIDADE DE ANDAR', val: rot });
    }
    if (!altura) l.push(linhaDaVinheta());
    l.push({ id: 'abrirAjustes', tipo: 'botao', txt: 'MAIS AJUSTES' });
    if (acoes.dicas) l.push({ id: 'dicas', tipo: 'botao', txt: acoes.dicas.falta() ? 'PULAR AS DICAS' : 'REVER AS DICAS' });
    /* RECENTRAR É A VIZINHA DE "SAIR", de propósito: em queda livre o painel
       ainda anda entre mirar e apertar, e o toque cai na linha ao lado.
       Recentrar por engano não custa nada; abrir a subtela tirava SAIR da
       frente do jogador, e o caso I4 da queda livre ficava preso na pausa. */
    l.push({ id: 'recentrar', tipo: 'botao', grupo: true, txt: 'RECENTRAR A VISTA' });
    return l;
  }

  function linhas() {
    if (subtela && (modo === 'pausa' || modo === 'menu')) return subtela === 'altura' ? linhasDeAltura() : linhasDeAjuste();
    if (modo === 'fim') return [{ id: 'sair', tipo: 'botao', txt: 'VOLTAR AO MENU' }];
    /* O MENU PRINCIPAL monta a ordem, e as opções vão prontas para ele: quem
       decide onde SOLO e MULTIJOGADOR ficam em relação ao conforto é o menu. */
    if (modo === 'menu' && men) return men.linhas({ opcoes: opcoes() });
    if (modo === 'morte') {
      /* "JOGAR DE NOVO" só existe no SOLO. Em partida online o jogador morto
         fica morto até a rodada acabar: o menu de DOM esconde o botão, e
         oferecê-lo aqui dava um botão MORTO — a ação recusava com um aviso no
         console e o painel se reabria sozinho. Botão que não faz nada é pior
         que botão ausente. */
      const l = [];
      if (!acoes.podeReaparecer || acoes.podeReaparecer()) {
        l.push({ id: 'reaparecer', tipo: 'botao', peso: 'principal', txt: 'JOGAR DE NOVO' });
      } else {
        /* ONLINE O MORTO ASSISTE. A única linha era VOLTAR AO MENU, e nada
           dizia que dava para fechar o painel e ficar. */
        l.push({ id: 'assistir', tipo: 'botao', peso: 'principal', txt: 'ASSISTIR A PARTIDA' });
      }
      l.push({ id: 'sair', tipo: 'botao', txt: 'VOLTAR AO MENU' });
      return l;
    }
    return [
      { id: 'retomar', tipo: 'botao', peso: 'principal', txt: 'RETOMAR' },
      ...opcoes(),
      /* no solo é por aqui que se recomeça: sair volta ao menu, e a primeira linha dele é
         JOGAR SOLO. Uma linha a mais deixaria cada uma com 1,9° de altura, e a mão erra */
      { id: 'sair', tipo: 'botao', txt: morteDoServidor() ? 'SAIR DA PARTIDA' : 'SAIR OU RECOMEÇAR' },
      /* tirar o aparelho não pode exigir largar a partida: o jogo fica pausado na
         página. A ação é a do menu principal. */
      ...(men ? [{ id: ID_SAIR_VR, tipo: 'botao', txt: 'SAIR DO VR' }] : []),
    ];
  }

  /* ---------------------------------------------------------------- */
  /* MALHA. Uma só, criada na primeira abertura (ver o cabeçalho). */
  function montar() {
    if (painel) return;
    const doc = win && win.document;
    const cv = doc ? doc.createElement('canvas') : null;
    if (cv) { cv.width = CANVAS_W; cv.height = CANVAS_H; ctx = cv.getContext('2d'); }
    textura = cv ? new THREE.CanvasTexture(cv) : null;
    if (textura) textura.colorSpace = THREE.SRGBColorSpace;
    painel = new THREE.Mesh(
      new THREE.PlaneGeometry(LARG, ALT),
      new THREE.MeshBasicMaterial({
        map: textura, transparent: true, depthWrite: false,
        toneMapped: false, side: THREE.FrontSide,
      }));
      /* FrontSide, e isto vale um comentário: no three r0.185, material
         `transparent` com `side: DoubleSide` e `forceSinglePass` falso é
         desenhado em DOIS passes (BackSide e depois FrontSide), com
         `needsUpdate = true` entre eles — ou seja, DOBRA a draw call e ainda
         força uma verificação de programa por frame. Medido aqui: o custo caiu
         de 8 para 4 em estéreo só trocando o lado. O painel sempre encara o
         olho, então a face de trás nunca seria vista de qualquer forma. */
    painel.name = 'xrUiPainel';
    painel.renderOrder = 9990;        // informação não fica atrás de parede
    painel.material.depthTest = false;
    painel.frustumCulled = false;

    /* O RAIO E O CURSOR NUMA MALHA SÓ. Era uma `Line`: um pixel de largura no
       Quest, e nada marcando onde ela encosta no painel. Agora é uma fita de
       2 a 4 mm virada para o olho e um disco na ponta. A geometria é escrita
       em `pintarRaio`; o alfa vem do vértice. */
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RAIO_V * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(RAIO_V * 4), 4));
    geo.setIndex(RAIO_I);
    raioLinha = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthTest: false, depthWrite: false,
      toneMapped: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true,
    }));
    raioLinha.name = 'xrUiRaio';
    raioLinha.renderOrder = 9991;
    raioLinha.frustumCulled = false;
  }

  /* o rig só existe dentro da sessão, e o painel sobrevive a ela */
  function prender() {
    const pai = camera.parent || scene;
    if (painel.parent !== pai) { pai.add(painel); pai.add(raioLinha); }
    return pai;
  }

  /* fita da mão até a ponta e, tocando o painel, o disco do cursor. Tudo no
     espaço do rig, que é o pai. */
  function pintarRaio(alvo) {
    const pos = raioLinha.geometry.attributes.position, cor = raioLinha.geometry.attributes.color;
    const comp = alvo ? alvo.t : 0.7;
    _v.copy(_maoDir).multiplyScalar(comp).add(_maoPos);            // a ponta
    _lado.copy(_olho).sub(_v).cross(_maoDir);
    if (_lado.lengthSq() < 1e-8) _lado.set(1, 0, 0); else _lado.normalize();
    const por = (i, p, k, a) => {
      pos.setXYZ(i, p.x + _lado.x * k, p.y + _lado.y * k, p.z + _lado.z * k);
      cor.setXYZW(i, 1, 0.80, 0.50, a);
    };
    por(0, _maoPos, -0.002, 0.15); por(1, _maoPos, 0.002, 0.15);
    por(2, _v, -0.001, alvo ? 0.95 : 0); por(3, _v, 0.001, alvo ? 0.95 : 0);
    /* disco no plano do painel, com contorno escuro para aparecer também em
       cima do botão laranja */
    _lado.set(1, 0, 0).applyQuaternion(painel.quaternion);
    _cima.set(0, 1, 0).applyQuaternion(painel.quaternion);
    const raio = alvo ? (apertada ? 0.006 : 0.009) : 0;
    for (let i = 0; i < 2 * RAIO_N; i++) {
      const fora = i >= RAIO_N, a = (i % RAIO_N) / RAIO_N * Math.PI * 2;
      const k = fora ? raio : raio * 0.68, x = Math.cos(a) * k, y = Math.sin(a) * k;
      pos.setXYZ(4 + i, _v.x + _lado.x * x + _cima.x * y,
        _v.y + _lado.y * x + _cima.y * y, _v.z + _lado.z * x + _cima.z * y);
      if (fora) cor.setXYZW(4 + i, 0.02, 0.03, 0.05, 0.9);
      else cor.setXYZW(4 + i, 1, apertada ? 0.72 : 1, apertada ? 0.3 : 1, 1);
    }
    pos.needsUpdate = true; cor.needsUpdate = true;
  }

  /* ---------------------------------------------------------------- */
  /* PINTURA. Só quando a assinatura muda — repintar 1024×768 a 90 Hz num
     Snapdragon é queimar o frame por nada. */
  function pintar() {
    if (!ctx) return;
    const ls = linhas();
    /* o TEXTO entra na assinatura, e não só o id: a linha do multijogador
       troca de rótulo sem trocar de id ("MULTIJOGADOR" ↔ "VOLTAR PRA SALA"), e
       sem isto a tela ficaria mentindo até alguma outra coisa mudar */
    const res = resumo();
    const assin = modo + '|' + hoverLinha + '|' + hoverZona + '|' + (apertada ? 'a' : '') + (armada ? 'p' : '') + '|' +
      ls.map(l => l.id + ':' + l.txt + ':' + (l.val || '')).join(',') +
      (res ? '|' + res.titulo + '|' + res.linhas.join('|') : '') +
      (soc ? '|' + soc.assinatura() : '');
    if (assin === pintado) return;
    pintado = assin;

    /* ABA SOCIAL: a tela inteira é do módulo, faixa de abas inclusa. Pintar as
       linhas de pausa por baixo seria desenhar duas UIs no mesmo canvas. */
    if (soc && soc.aba !== 'pausa') {
      soc.pintar(ctx, { w: CANVAS_W, h: CANVAS_H, titulo: tituloAba() });
      if (textura) textura.needsUpdate = true;
      return;
    }

    moldura(ctx, CANVAS_W, CANVAS_H);
    /* A FAIXA DO TÍTULO É A MESMA FAIXA DAS ABAS. Com a fiação social o título
       não some: ele vira o rótulo da primeira aba (PAUSA / MORTE), e o corpo
       do painel não muda de altura — as linhas continuam onde estavam. */
    if (soc) soc.pintarAbas(ctx, { w: CANVAS_W, faixa: TITULO_PX, titulo: tituloAba() });
    ctx.textBaseline = 'middle';
    if (!soc) {
      ctx.textAlign = 'left'; ctx.fillStyle = COR.titulo; ctx.font = `bold 56px ${FONTE}`;
      ctx.fillText(tituloAba(), 44, TITULO_PX / 2 + 6);
    }
    if (res) pintarResumo(res);
    const mapa = disporLinhas(ls, !!res);
    /* antes de aceitar clique, a tela que abriu sozinha fica apagada: o
       jogador vê que o gatilho dele ainda não escolhe nada */
    ctx.globalAlpha = res && !armada ? 0.45 : 1;
    const fonte = folgada(ls) ? FONTE_FOLGADA : LINHA_FONTE;
    ls.forEach((l, i) => pintarLinha(l, mapa[i], i === hoverLinha, fonte));
    ctx.globalAlpha = 1;
    if (textura) textura.needsUpdate = true;
  }

  function pintarResumo({ titulo, linhas: txts }) {
    ctx.textAlign = 'center';
    ctx.fillStyle = modo === 'morte' ? COR.perigo : COR.titulo;
    ctx.font = `bold 62px ${FONTE}`;
    ctx.fillText(titulo, CANVAS_W / 2, TITULO_PX + 74, CANVAS_W - 80);
    ctx.font = `38px ${FONTE}`;
    let n = 0;
    txts.slice(0, 7).forEach((t, i) => {
      ctx.fillStyle = i ? COR.fraco : COR.texto;
      /* a frase que não cabe vira duas no " · ": o canvas a achatava em 18 % da largura */
      for (const p of ctx.measureText(t).width > CANVAS_W - 80 ? t.split(' · ') : [t]) ctx.fillText(p, CANVAS_W / 2, TITULO_PX + 152 + n++ * 56, CANVAS_W - 80);
    });
  }

  /* UMA LINHA. Botão principal cheio de cor, o resto em cartão escuro; sob o
     raio, borda e fundo acesos; apertado, mais aceso ainda. */
  function pintarLinha(l, { y0, y1 }, foco, fonte) {
    const x = 20, w = CANVAS_W - 40, y = y0 + 3, h = y1 - y0 - 6, meio = (y0 + y1) / 2;
    ctx.font = `${l.tipo === 'nota' ? '' : 'bold '}${l.tipo === 'nota' ? fonte - 8 : fonte}px ${FONTE}`;
    ctx.textAlign = 'left';
    /* NOTA DE ESTADO: explica por que a opção não está aqui (sala fora do ar,
       mundo carregando). Sem cartão, de propósito — não é botão, o raio nem a
       marca. Botão que recusa é pior que botão ausente. */
    if (l.tipo === 'nota') {
      ctx.fillStyle = COR.fraco;
      ctx.fillText(l.txt, 48, meio, CANVAS_W - 96);
      return;
    }
    const botaoCheio = l.peso === 'principal';
    /* a linha de − e + só responde nos dois botões: o cartão não acende */
    const aceso = foco && l.tipo !== 'valor';
    cartao(ctx, x, y, w, h, botaoCheio
      ? { fundo: aceso ? (apertada ? COR.principalAperta : COR.principalFoco) : COR.principal, borda: aceso ? '#ffffff' : null }
      : { fundo: aceso ? (apertada ? COR.aperta : COR.realce) : COR.cartao, borda: aceso ? COR.titulo : COR.fio });
    ctx.fillStyle = botaoCheio ? COR.noPrincipal : l.id === 'sair' || l.id === 'sairVR' ? COR.perigo : COR.texto;
    ctx.fillText(l.txt, 48, meio + 2, l.val || l.tipo === 'valor' ? 540 : CANVAS_W - 160);
    if (l.tipo === 'valor') {
      for (const [zona, u, sinal] of [['menos', U_MENOS, '−'], ['mais', U_MAIS, '+']]) {
        const sob = foco && hoverZona === zona;
        cartao(ctx, u * CANVAS_W - 42, y + 5, 84, h - 10,
          { fundo: sob ? (apertada ? COR.aperta : COR.realce) : COR.botao, borda: sob ? COR.titulo : COR.fio });
        ctx.textAlign = 'center'; ctx.fillStyle = sob ? COR.destaque : COR.texto;
        ctx.fillText(sinal, u * CANVAS_W, meio + 2);
      }
    }
    if (l.val) {
      const abre = l.tipo === 'escolha';
      ctx.textAlign = abre || l.tipo === 'botao' ? 'right' : 'center';
      ctx.fillStyle = botaoCheio ? COR.noPrincipal : COR.valor;
      ctx.font = `bold ${fonte - 2}px ${FONTE}`;
      ctx.fillText(l.val, l.tipo === 'valor' ? U_VALOR * CANVAS_W : CANVAS_W - (abre ? 88 : 48), meio + 2,
        l.tipo === 'valor' ? 170 : 360);
    }
    /* a seta diz o que o toque faz: próxima opção, ou outra tela */
    if (l.tipo === 'escolha' || l.id === 'abrirAjustes' || l.id === 'abrirAltura') {
      ctx.textAlign = 'center'; ctx.fillStyle = aceso ? COR.destaque : COR.fraco;
      ctx.fillText('›', CANVAS_W - 58, meio);
    }
  }

  /* ---------------------------------------------------------------- */
  /* POSE. Ancorada no mundo com amortecimento (ver o cabeçalho). */
  /* A cabeça no espaço do PAI (o rig): `_olho` e `_fwd` valem nele daqui em
     diante, como `painel.position`, `_maoPos` e a malha do raio. */
  function pousar(forcar) {
    const pai = prender();
    pai.updateWorldMatrix(true, false);
    camera.updateWorldMatrix(true, false);
    _mInv.copy(pai.matrixWorld).invert();
    camera.getWorldPosition(_olho).applyMatrix4(_mInv);
    camera.getWorldQuaternion(_q);
    _fwd.set(0, 0, -1).applyQuaternion(_q).transformDirection(_mInv); _fwd.y = 0;
    if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, -1); else _fwd.normalize();
    _alvo.copy(_fwd).multiplyScalar(DIST).add(_olho);
    _alvo.y = _olho.y - QUEDA;
    if (forcar) { painel.position.copy(_alvo); reposicionando = false; }
    return _alvo;
  }

  /* encara a POSIÇÃO do olho (o `lookAt` do three quer o alvo no mundo) */
  function encarar() {
    camera.getWorldPosition(_v);
    painel.lookAt(_v);
  }

  function erroDeVista() {
    _v.copy(painel.position).sub(_olho); _v.y = 0;
    if (_v.lengthSq() < 1e-6) return Math.PI;
    _v.normalize();
    return Math.acos(trava(_v.dot(_fwd), -1, 1));
  }

  /* Erro VERTICAL puro — em metros, não em ângulo. `erroDeVista()` é cone de
     GIRO por design (zera `_v.y`); esta é a segunda perna, para deslocamento
     de ALTURA sem giro nenhum (queda livre, elevador, salto). */
  function erroVertical(alvo) {
    return Math.abs(painel.position.y - alvo.y);
  }

  function seguir(dt) {
    /* os primeiros quadros assentam de uma vez: a sessão entrega a pose da
       cabeça depois de o painel abrir, e ele nascia no chão e subia deslizando */
    const alvo = pousar(assentando > 0);
    if (assentando > 0) assentando--;
    const erro = erroDeVista();
    if (!reposicionando && (erro > CONE_SOLTA || erroVertical(alvo) > QUEDA_SOLTA)) reposicionando = true;
    if (reposicionando) {
      const k = 1 - Math.exp(-Math.max(0, num(dt)) / TAU);
      painel.position.lerp(alvo, k);
      /* A interpolação linear é uma CORDA: sem reprojetar, o painel corta
         caminho por dentro do arco e PARA mais perto que a distância de
         leitura (medido: chegava a 0,70 m, abaixo do piso de 0,75 m do
         Oculus BP). O reposicionamento tem que andar sobre o arco. */
      _v.copy(painel.position).sub(_olho); _v.y = 0;
      const raio = _v.length();
      if (raio > 1e-4) {
        _v.multiplyScalar(DIST / raio).add(_olho);
        painel.position.x = _v.x; painel.position.z = _v.z;
      }
      if (erroDeVista() < CONE_PARA && erroVertical(alvo) < QUEDA_PARA) reposicionando = false;
    }
    /* Encara a POSIÇÃO do olho, não a orientação: girar a cabeça não move o
       olho, então girar a cabeça não mexe no painel. É a diferença entre
       objeto do mundo e objeto colado na cara. */
    encarar();
  }

  /* AJUSTAR A ALTURA TEM DE SE VER. O painel é filho do rig, e o rig é que sobe:
     sem isto ele sobe colado no olho e o − e o + parecem não fazer nada. Aqui ele
     fica onde está no MUNDO e é a vista que sobe; se passar da folga vertical,
     `seguir` o traz de volta, devagar. */
  function ficarNoMundo() {
    if (!altura || !painel) return;   // SAIR DO VR desmonta o painel no meio do clique
    const d = noVeiculo() ? 0 : altura.desloc;
    if (deslocVisto !== null) painel.position.y -= d - deslocVisto;
    deslocVisto = d;
  }

  /* ---------------------------------------------------------------- */
  /* APONTAR. Interseção raio↔plano do painel, em coordenada LOCAL dele. */
  function pontaDaMao(fonte3d) {
    fonte3d.updateWorldMatrix(true, false);
    _mInv.copy(painel.parent.matrixWorld).invert();
    fonte3d.getWorldPosition(_maoPos).applyMatrix4(_mInv);
    fonte3d.getWorldQuaternion(_q);
    /* `getWorldDirection` devolve o +Z do objeto (só `Camera` devolve -Z):
       usado direto aqui, o raio sairia para trás da mão. */
    _maoDir.set(0, 0, -1).applyQuaternion(_q).transformDirection(_mInv);
  }

  function bater() {
    painel.updateMatrix();
    _mInv.copy(painel.matrix).invert();
    _local.copy(_maoPos).applyMatrix4(_mInv);
    _v.copy(_maoPos).add(_maoDir).applyMatrix4(_mInv);
    const dz = _v.z - _local.z;
    if (Math.abs(dz) < 1e-6) return null;
    const t = -_local.z / dz;
    if (t <= 0) return null;
    const x = _local.x + (_v.x - _local.x) * t;
    const y = _local.y + (_v.y - _local.y) * t;
    if (Math.abs(x) > LARG / 2 || Math.abs(y) > ALT / 2) return null;
    return { x, y, t, u: x / LARG + 0.5, v: 0.5 - y / ALT };
  }

  function zonaDe(l, u) {
    if (l.tipo !== 'valor' || u < 0.60) return 'linha';
    /* os dois lados se encostam no meio: entre o − e o + havia uma faixa morta
       de 9 cm onde o gatilho não fazia nada. A folga evita trocar no tremor. */
    const meio = U_VALOR + (hoverZona === 'mais' ? -0.015 : hoverZona === 'menos' ? 0.015 : 0);
    return u < meio ? 'menos' : 'mais';
  }

  /* a linha sob o ponto, com histerese: a que está acesa só cede quando o raio
     sai dela por mais de `FOLGA_PX` */
  function linhaEm(ls, y) {
    const mapa = disporLinhas(ls, !!resumo());
    const vale = i => i >= 0 && i < ls.length && ls[i].tipo !== 'nota';
    const h = hoverLinha;
    if (vale(h) && y > mapa[h].t0 - FOLGA_PX && y < mapa[h].t1 + FOLGA_PX) return h;
    const i = mapa.findIndex(m => y >= m.t0 && y < m.t1);
    /* nota de estado não vira alvo: ela existe para ser lida */
    return vale(i) ? i : -1;
  }

  /* ---------------------------------------------------------------- */
  /* AÇÕES. Nada de gameplay mora aqui: quem sabe pausar, recentrar e sair é
     o game.js, e chega por `acoes`. Este módulo só sabe de painel. */
  /* fecha e passa a assistir JÁ: só fechar deixava quem morreu parado no lugar,
     de faca na mão, por mais 7 s */
  function assistir() { morteVista = morto(); fechar(); chamar('assistir'); }

  function chamar(nome) {
    const f = acoes && acoes[nome];
    if (typeof f !== 'function') return false;
    try { f(); } catch { return false; }
    return true;
  }

  function mudarAjuste(id, v) {
    if (!ajustes || typeof ajustes.mudar !== 'function') return false;
    ajustes.mudar(id, v);
    return true;
  }

  function acionar(l, zona) {
    ultimoAcionado = l.id;
    /* AS LINHAS DO MENU PRINCIPAL são do js/xr/xrmenu.js — e só elas se
       declaram (`dono: 'menu'`). As opções de conforto vêm daqui e continuam
       sendo tratadas embaixo, com um dono só; repetir os ids do outro módulo
       aqui seria a mesma lista escrita duas vezes. `aba` leva ao lobby que já
       existe; `fecha` é da linha que entrega o jogador a outra tela (começar a
       partida, sair do VR). */
    if (modo === 'menu' && men && l.dono === 'menu') {
      if (!men.acionar(l.id)) return false;
      if (l.aba && soc) soc.selecionar(l.aba);
      if (l.fecha) fechar();
      return true;
    }
    if (l.id === 'assistir') { assistir(); return true; }
    if (l.id === 'olhoMira' || l.id === 'segundaMao') {
      const [a, b] = l.id === 'olhoMira' ? ['direito', 'esquerdo'] : ['manter', 'alternar'];
      extra[l.id] = extra[l.id] === a ? b : a;
      gravarExtra(armazem, { [l.id]: extra[l.id] });
      if (acoes.arma) acoes.arma(extra);
      return true;
    }
    if (l.id === 'pulso') {
      extra.pulso = extra.pulso === 'sempre' ? 'olhar' : 'sempre';
      gravarExtra(armazem, { pulso: extra.pulso });
      return true;
    }
    if (l.id === 'abrirAjustes') { subtela = 'ajustes'; return true; }
    if (l.id === 'abrirAltura') { subtela = 'altura'; return true; }
    if (l.id === 'voltarAltura' || l.id === 'voltarAjustes') { subtela = false; return true; }
    if (l.id === 'sombras' || l.id === 'ping') return mudarAjuste(l.id, !ajustes.ler()[l.id]);
    if (l.id === 'nitidez') {
      const i = NITIDEZ.findIndex(n => n.v === extra.nitidez);
      extra.nitidez = NITIDEZ[(i + 1) % NITIDEZ.length].v;
      gravarExtra(armazem, { nitidez: extra.nitidez });
      return true;
    }
    if (l.id === 'volume' || l.id === 'forcaVinheta') {
      const sinal = zona === 'menos' ? -1 : zona === 'mais' ? 1 : 0;
      if (!sinal) return false;
      if (l.id === 'volume') {
        return mudarAjuste('volume', passoDe(num(ajustes.ler().volume) * 100 + sinal * 10, 0, 100, 50) / 100);
      }
      extra.forcaVinheta = passoDe(extra.forcaVinheta + sinal * 20, 20, 100, 100);
      gravarExtra(armazem, { forcaVinheta: extra.forcaVinheta });
      return true;
    }
    if (l.id === 'altura') { altura.proximo(); return true; }
    if (l.id === 'alturaAjuste') {
      const sinal = zona === 'menos' ? -1 : zona === 'mais' ? 1 : 0;
      if (!sinal) return false;
      altura.ajustar(sinal);
      return true;
    }
    if (l.id === 'vistaVeiculo') { veiculo.proximo(); return true; }
    if (l.id === 'andarPerfil') { if (andar && andar.proximo) andar.proximo(); return true; }
    if (l.id === 'retomar') { fechar(); return true; }
    if (l.id === 'sair') { fechar(); return chamar('sair'); }
    if (l.id === ID_SAIR_VR) return !!(men && men.acionar(ID_SAIR_VR));   // sem fechar: fechar retomaria o jogo
    if (l.id === 'reaparecer') { fechar(); return chamar('reaparecer'); }
    if (l.id === 'recentrar') return chamar('recentrar');
    if (l.id === 'dicas') { if (acoes.dicas.falta()) acoes.dicas.pular(); else acoes.dicas.rever(); return true; }
    if (l.id === 'giroModo') {
      /* RODA PELOS TRÊS, NA ORDEM DO MÓDULO. Era um interruptor de dois
         estados; virou ciclo porque o giro artificial ganhou `desligado` — que
         o dono pediu ("o botão de virar o personagem não se faz necessário") e
         que a loja não deixa ser o padrão (VRC.Quest.Tracking.1). Um modo
         desconhecido no armazém cai no primeiro em vez de travar a linha. */
      const i = MODOS.indexOf(prefsGiro().modo);
      const proximo = MODOS[(i + 1) % MODOS.length];
      if (giro && giro.preferir) giro.preferir({ modo: proximo });
      return true;
    }
    if (l.id === 'vinheta') {
      extra.vinheta = !extra.vinheta;
      gravarExtra(armazem, { vinheta: extra.vinheta });
      return true;
    }
    if (l.id === 'velocidade' || l.id === 'passo') {
      const sinal = zona === 'menos' ? -1 : zona === 'mais' ? 1 : 0;
      if (!sinal || !giro || !giro.preferir) return false;
      const p = prefsGiro();
      if (l.id === 'velocidade') giro.preferir({ velocidade: p.velocidade + sinal * 15 });
      else giro.preferir({ passo: p.passo + sinal * 5 });
      return true;
    }
    return false;
  }

  /* ---------------------------------------------------------------- */
  function abrir(qual = 'pausa') {
    /* `menu` sem fiação cai em `pausa` de propósito: um painel de menu sem
       linhas de menu seria uma tela morta, e a pausa é o comportamento que
       este arquivo sempre teve. */
    if (qual === 'morte' && morteVista) return false;    // escolheu assistir
    const novo = qual === 'morte' || qual === 'fim' ? qual : (qual === 'menu' && men) ? 'menu' : 'pausa';
    if (!aberto || novo !== modo) {
      abriuEm = soltoDesde = agora(); armada = false; apertada = false;
      hoverLinha = -1; hoverZona = 'linha';
    }
    modo = novo;
    /* MORRER NUNCA PODE ESCONDER A SAÍDA. Quem morre com o PLACAR aberto
       receberia a tela de morte por baixo da tabela: as opções de morte moram
       no corpo da primeira aba, e ninguém adivinha que precisa clicar numa aba
       para achar como sair. É o mesmo critério I4 ("nenhum estado sem saída")
       que fez este painel existir. */
    if ((modo === 'morte' || modo === 'fim') && soc) soc.selecionar('pausa');
    /* mesma razão, na entrada do menu principal: abrir com o PLACAR na frente
       esconderia SOLO e MULTIJOGADOR atrás de uma aba que ninguém adivinha.
       Só na ABERTURA — depois de aberto, a escolha de aba é do jogador (é
       assim que MULTIJOGADOR consegue levar até o lobby). */
    else if (!aberto && soc) soc.selecionar('pausa');
    montar();
    if (!aberto) {
      aberto = true;
      subtela = false;
      painel.visible = true;
      if (raioLinha) raioLinha.visible = true;
      pintado = '';
      assentando = 4; deslocVisto = null;
      pousar(true);
      encarar();
      /* a tela de morte já vem com o jogo parado por outro dono: pausar de
         novo faria o `retomar` do fechamento despausar algo que não era nosso */
      pausamos = modo === 'pausa' && chamar('pausar');
    }
    pintar();
    return true;
  }

  function fechar() {
    if (!aberto) return false;
    aberto = false;
    if (painel) painel.visible = false;
    if (raioLinha) raioLinha.visible = false;
    hoverLinha = -1; apertada = false;
    sobSocial = null;
    /* O GATILHO QUE FECHOU O PAINEL AINDA ESTÁ APERTADO: até ele soltar, a
       entrada continua nossa. Sem isto, escolher JOGAR SOLO ou RETOMAR dava um
       tiro (medido: pente de 30 em 29). */
    engolir = gatilho.left.on || gatilho.right.on;
    if (soc) soc.soltar();
    if (pausamos) { pausamos = false; chamar('retomar'); }
    return true;
  }

  function lerGatilhos(fontes, t) {
    let algum = false;
    for (const qual of ['left', 'right']) {
      const g = gatilho[qual], b = ((fonteDe(fontes, qual) || {}).gamepad || {}).buttons;
      const v = (b && b[BOTAO_SELECIONA]) || null;
      const on = !!(v && v.pressed), puxando = on || !!(v && v.value > PUXANDO);
      g.borda = on && !g.on;
      g.on = on;
      /* `segura` vale a partir do quadro SEGUINTE ao começo do aperto: naquele
         o alvo ainda é lido de novo */
      g.segura = puxando && g.puxando && t - g.puxou < PUXANDO_MS;
      if (puxando && !g.puxando) g.puxou = t;
      g.puxando = puxando;
      algum = algum || on;
    }
    if (algum) soltoDesde = t; else { engolir = false; apertada = false; }
  }

  /* `maos` traz os RAIOS DE MIRA (`targetRaySpace`) das duas mãos — é o espaço
     de apontar, não o de segurar: js/xr/xrhands.js entrega `mao(qual)` para
     isto e `punho(qual)` para pendurar objeto. */
  function update({ dt = 0, maos = null, fontes = null, permitirAbrir = true } = {}) {
    const dir = fonteDe(fontes, 'right');
    const t = agora();
    lerGatilhos(fontes, t);
    if (morteVista && !morto()) morteVista = false;
    if (soc) {
      const terminou = soc.terminou();
      if (terminou && !(aberto && modo === 'fim')) abrir('fim');
      else if (!terminou && aberto && modo === 'fim') fechar();
    }

    /* MENU: clique do analógico direito, e só com o analógico perto do centro
       — clicar enquanto se gira é acidente, não intenção. */
    const menuAgora = botao(dir, BOTAO_MENU) &&
      Math.abs(eixo(dir, 2)) < MENU_EIXO_MAX && Math.abs(eixo(dir, 3)) < MENU_EIXO_MAX;
    const bordaMenu = menuAgora && !menuAntes;
    menuAntes = menuAgora;
    if (bordaMenu) {
      /* NO MENU PRINCIPAL O BOTÃO NÃO FECHA. Antes da partida não há jogo para
         onde voltar: fechar deixaria o jogador de pé no mundo sem tela nenhuma
         e sem nada para apertar — exatamente o beco (critério I4) que este
         painel veio fechar. */
      /* idem na morte do SOLO e no fim de partida. Na morte online fechar é
         assistir, que é uma escolha da própria tela. */
      if (aberto) {
        if (modo === 'pausa') fechar();
        else if (modo === 'morte' && (!acoes.morto || morteDoServidor())) assistir();
      } else if (permitirAbrir) abrir('pausa');
    }

    if (!aberto || !painel) {
      return { aberto: false, capturando: engolir, item: null, acionou: null, mao: null };
    }

    seguir(dt);
    ficarNoMundo();

    /* QUEM APONTA É A MÃO QUE ESTÁ APONTANDO. A direita tinha preferência
       fixa: com ela parada na frente do painel, o canhoto apontava e puxava o
       gatilho e nada respondia. A vez passa para a mão que entra no painel,
       que passeia por ele enquanto a outra está parada, ou que aperta. */
    const maoVale = q => !!(maos && maos[q]);
    const bate = q => { if (!maoVale(q)) return null; pontaDaMao(maos[q]); return bater(); };
    const mexeu = (g, h) => {
      const novo = h && (!g.sobre || Math.hypot(h.u - g.sobre.u, h.v - g.sobre.v) > PASSEIO);
      if (novo || !h) g.sobre = h && { u: h.u, v: h.v };
      if (novo) g.mexeu = t;
      return novo;
    };
    let atual = maoVale(maoAtiva) ? maoAtiva : 'right';
    const outra = atual === 'right' ? 'left' : 'right', gO = gatilho[outra], gA = gatilho[atual];
    const hOutra = bate(outra), veio = mexeu(gO, hOutra);
    let alvo = bate(atual);
    mexeu(gA, alvo);
    if (!maoVale(atual) || (hOutra && (!alvo || gO.borda || (veio && !gA.puxando && t - gA.mexeu > 300)))) {
      atual = outra;
      alvo = bate(atual);
    }
    const trocou = atual !== maoAtiva;
    maoAtiva = maoVale(atual) ? atual : null;
    const g = gatilho[atual];
    raioLinha.visible = !!maoAtiva;
    if (maoAtiva) pintarRaio(alvo);

    /* QUEM É O DONO DO PONTO. O módulo social responde primeiro: se ele
       reivindica (faixa de abas, ou qualquer ponto do corpo enquanto uma aba
       social está aberta), o painel NÃO marca linha própria — senão o placar
       desenhado por cima teria RETOMAR e SAIR DA PARTIDA escondidos atrás. */
    const ls = linhas();
    /* o aperto não muda de alvo no meio (ver PUXANDO) */
    if (g.segura && !trocou && (sobSocial || hoverLinha >= 0)) { /* fica o de antes */ }
    else {
      sobSocial = null;
      if (soc) {
        if (alvo) sobSocial = soc.apontar(alvo.u, alvo.v);
        else soc.soltar();
      }
      const y = alvo ? alvo.v * CANVAS_H : -1;
      hoverLinha = alvo && !sobSocial && y >= TITULO_PX ? linhaEm(ls, y) : -1;
      hoverZona = hoverLinha >= 0 ? zonaDe(ls[hoverLinha], alvo.u) : 'linha';
    }
    if (hoverLinha >= ls.length) hoverLinha = -1;

    if (!armada && t - abriuEm >= ARMA_MS[modo] &&
      (modo === 'pausa' || modo === 'menu' || t - soltoDesde >= SOLTO_MS)) armada = true;
    const bordaSel = g.borda && armada && !!maoAtiva;

    let acionou = null;
    apertada = apertada || (bordaSel && (!!sobSocial || hoverLinha >= 0));
    if (bordaSel && sobSocial) {
      acionou = soc.acionar();
      if (acionou) ultimoAcionado = acionou;
      pintado = '';   // trocou de aba, mandou mensagem, virou página: repinta
    } else if (bordaSel && hoverLinha >= 0) {
      const l = ls[hoverLinha];
      if (acionar(l, hoverZona)) acionou = l.id;
      ficarNoMundo();   // já: o rig sobe ainda neste quadro
      pintado = '';   // valor mudou: força repintar
    }
    pintar();

    return {
      aberto, capturando: true, mao: maoAtiva,
      item: itemSob(ls),
      acionou,
    };
  }

  /* O que está sob o raio, no formato que o game.js usa pro tato (um tique por
     alvo novo). A zona social entra com `zona: 'social'` para que o id sozinho
     não colida com uma linha de mesmo nome (`sair` existe nos dois). */
  function itemSob(ls) {
    if (sobSocial) return { id: sobSocial.id, zona: 'social' };
    return hoverLinha >= 0 ? { id: ls[hoverLinha].id, zona: hoverZona } : null;
  }

  function exit() {
    aberto = false;
    if (painel) { painel.visible = false; if (painel.parent) painel.parent.remove(painel); }
    if (raioLinha) { raioLinha.visible = false; if (raioLinha.parent) raioLinha.parent.remove(raioLinha); }
    painel = null; raioLinha = null; ctx = null; textura = null;
    hoverLinha = -1; menuAntes = false; pintado = ''; maoAtiva = null;
    engolir = false; apertada = false; morteVista = false; pausamos = false;
    for (const q of ['left', 'right']) gatilho[q].on = gatilho[q].puxando = false;
    /* o módulo social SOBREVIVE à sessão: ele é só dado (conversa recebida,
       roster, aba escolhida) e recriá-lo jogaria fora o histórico a cada vez
       que o jogador tira o aparelho. O que não pode sobreviver é o ALVO. */
    sobSocial = null;
    if (soc) soc.soltar();
  }

  return {
    abrir, fechar, update, exit,
    /* com um headset à mão, o painel nasce no menu do monitor: o aquecimento (js/prewarm.js)
       reserva a textura dele antes da sessão. Chame no `noSeed` */
    preparar() { montar(); return [painel, raioLinha].filter(Boolean); },
    /* A FIAÇÃO SOCIAL ENTRA POR AQUI, e é sempre a MESMA instância (ver o
       cabeçalho): chamar de novo reconfigura, nunca duplica. */
    conectarSocial,
    /* ...e a do MENU PRINCIPAL, com a mesma regra: reconfigura, nunca duplica */
    conectarMenu,
    get social() { return soc; },
    get menu() { return men; },
    get aberto() { return aberto; },
    get modo() { return modo; },
    get painel() { return painel; },
    /* preferências que não são do giro; o wiring lê `vinheta` para zerar a
       entrada da vinheta de js/xr/xrcomfort.js quando o jogador desliga */
    get prefs() { return { ...extra }; },
    /* a mira aprendeu o outro olho (js/xr/xrima.js): sem gravar, o próximo ajuste
       do menu ou a próxima entrada devolvia a arma ao olho errado */
    guardarOlho(lado) { extra.olhoMira = lado; gravarExtra(armazem, { olhoMira: lado }); },
    /* leitura para QA: o que o painel É, medido em metros e graus. Nada aqui
       ACIONA nada — sonda que aciona mede a si mesma. */
    estado() {
      if (!painel) return { montado: false, aberto: false };
      camera.updateWorldMatrix(true, false);
      camera.getWorldPosition(_olho);
      painel.updateWorldMatrix(true, false);
      const pos = painel.getWorldPosition(new THREE.Vector3());
      const d = pos.distanceTo(_olho);
      const ls = linhas();
      const mapa = disporLinhas(ls, !!resumo());
      /* a MENOR linha clicável: é a que decide se o raio acerta */
      const alturaLinha = Math.min(...mapa.filter((m, i) => ls[i].tipo !== 'nota').map(m => m.y1 - m.y0));
      return {
        montado: true, aberto, modo,
        visivel: !!painel.visible,
        pos: pos.toArray(),
        distancia: d,
        /* ângulo que o painel OCUPA na vista, em graus — a medida que o
           critério H2 cobra, e não a largura em metros */
        grausH: 2 * Math.atan((LARG / 2) / Math.max(1e-6, d)) / GRAU,
        grausV: 2 * Math.atan((ALT / 2) / Math.max(1e-6, d)) / GRAU,
        /* altura angular da MAIÚSCULA de uma linha: o número que decide se dá
           pra ler (ver docs/vr/referencia-ui.md) */
        grausTexto: 2 * Math.atan((ALT * (LINHA_FONTE * 0.72 / CANVAS_H) / 2) / Math.max(1e-6, d)) / GRAU,
        grausLinha: 2 * Math.atan((ALT * (alturaLinha / CANVAS_H) / 2) / Math.max(1e-6, d)) / GRAU,
        reposicionando, armada,
        resumo: resumo(),
        /* o menu principal, para QA: o que ele LEU do portão do menu do jogo.
           Nada aqui aciona nada. */
        menu: men ? men.estado() : null,
        linhas: ls.map((l, i) => {
          const y = ALT / 2 - (mapa[i].y0 + mapa[i].y1) / 2 / CANVAS_H * ALT;
          const centro = new THREE.Vector3(0, y, 0).applyMatrix4(painel.matrixWorld);
          const menos = new THREE.Vector3((U_MENOS - 0.5) * LARG, y, 0).applyMatrix4(painel.matrixWorld);
          const mais = new THREE.Vector3((U_MAIS - 0.5) * LARG, y, 0).applyMatrix4(painel.matrixWorld);
          return {
            id: l.id, tipo: l.tipo, txt: l.txt, val: l.val || null,
            centro: centro.toArray(), menos: menos.toArray(), mais: mais.toArray(),
          };
        }),
        item: itemSob(ls),
        mao: maoAtiva,
        ultimoAcionado,
        /* as abas, para QA: `aba` é a que está aberta e `social` é o estado
           interno do módulo. Nada aqui ACIONA nada. */
        aba: soc ? soc.aba : null,
        social: soc ? soc.estado() : null,
      };
    },
  };
}
