//# allFunctionsCalledOnLoad
import * as THREE from 'three';
import { noSeed } from './js/meshutils.js';
import * as CANNON from 'cannon-es';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CSM } from 'three/addons/csm/CSM.js';
import { pularLuzSemAlcance, pularBrilhoDeFosco } from './js/luzpontual.js';
import { ambienteDoCeu } from './js/ceuambiente.js';
import { soloDetalhado } from './js/solo.js';
import { manchaNoChao } from './js/urbano.js';
import { createEstrada } from './js/estradadesenho.js';
import { eixosParaMapa } from './js/estrada.js';
import { nuvensPorTextura } from './js/nuvens.js';
import { CFG, SETTINGS, persistSettings, applyMobileCfg, MOBILE_RES_FLOOR,
  MOBILE_PHYSICS_MAX_STEPS, MOBILE_GRASS_REBUILD_BUDGET } from './js/config.js';
import { isMobileEnv } from './js/mobile.js';
import { createTouchControls, createOrientationGate, clampPitch, lookRadians,
  SPRINT_MAG as TOUCH_SPRINT_MAG } from './js/touchcontrols.js';
import { createAimAssist, weaponClass, createReticula, alcanceUtil } from './js/aimassist.js';
import { createOclusao } from './js/oclusao.js';
import { clamp, lerp, damp, rand, TAU, _v1, _v2, _v3, chaseCamPos, chaseLook } from './js/utils.js';
import { createTerrain, acertarCaixaDaCelula } from './js/terrain.js';
import { createBiomes, pintarTerreiros } from './js/biomes.js';
import { continuarRelevo, faixaDaBorda, criarAvisoDaBorda, AVISO_DA_BORDA, BORDA_DO_CARRO, segurarNaBorda } from './js/borda.js';
import * as Climate from './js/climate.js';
import { createCover, plantaEmFatias } from './js/cover.js';
import { aosPoucos } from './js/aospoucos.js';
import { subirEmFaixas } from './js/subirtextura.js';
import { createSFX } from './js/sfx.js';
import { createStructures } from './js/structures.js';
import { assentamento, assentarVertices, baseDoMercado } from './js/mercado.js';
import { construirObstaculos, perfilDaRoda, sitioDoProp, PROPS, VEGETACAO, BALA, ARVORE, troncosDaArvore, trechoNaFaixa, retaNaMalha, dentroDaMalha, materialDoObstaculo } from './js/obstaculos.js';
import * as CityLayout from './js/citylayout.js';
import { createFX } from './js/fx.js';
import { createDmgNums } from './js/dmgnums.js';
import * as HitCore from './js/hitfeel-core.js';
import * as InterpRede from './js/interp-rede.js';
import { criarQueda, novaQueda } from './js/quedalivre.js';
import { createHitFeel } from './js/hitfeel.js';
import { createWeapons, FOGUETES_DA_CAIXA } from './js/weapons.js';
import { createWeaponRig } from './js/weaponrig.js';
import { createWeaponModels } from './js/weaponmodels.js';
import { createFpBody } from './js/fpbody.js';
import { createCharModels } from './js/charmodels.js';
import { createScenery } from './js/scenery.js';
import { createCar } from './js/car.js';
import { atritoDaLataria, ehParede } from './js/fisicacarro.js';
import { createHeli } from './js/heli.js';
import { createGrenades } from './js/grenades.js';
import { createRockets } from './js/rockets.js';
import { createPickups, COR_DO_TIPO } from './js/pickups.js';
import { COLETES, saqueDaMansao } from './js/recompensa.js';
import { criarAvisosDeTela, comoMorri, BOTAO } from './js/avisosdetela.js';
import { criarBarraDeChefe } from './js/barrachefe.js';
import { criarBarraNoMundo } from './js/xr/xrbarra.js';
import { createEnv } from './js/env.js';
import { createWater } from './js/water.js';
import { createGrass } from './js/grass.js';
import { criarChaoLimpo, disco, distanciaDaPegada } from './js/chaolimpo.js';
import { createLoteCena } from './js/lotecena.js';
import { createBonecos } from './js/bonecos.js';
import { createVolcano } from './js/volcano.js';
import { assentarSombra } from './js/sombra.js';
import { createEnemies } from './js/enemies.js';
import { createBoss } from './js/boss.js';
import { criarGolem } from './js/golem.js';
import { createAmb } from './js/amb.js';
import { createAnimals } from './js/animals.js';
import { criarBuzina } from './js/buzina.js';
import { criarPecas } from './js/pecas.js';
import { criarTransito, vagaDaBomba } from './js/transito.js';
import { criarRacha } from './js/racha.js';
import { criarManobras } from './js/manobras.js';
import { criarLoja } from './js/loja.js';
import { criarBarro } from './js/barro.js';
import { criarEstrago } from './js/estrago.js';
import { criarMapaDaPista, naBorda } from './js/mapadapista.js';
import { criarGuincho } from './js/guincho.js';
import { criarLampadasVivas, criarLuzAssada, receberLuzAssada } from './js/luzassada.js';
import { createNight } from './js/night.js';
import { createSkeletons } from './js/skeletons.js';
import { createAlien } from './js/alien.js';
import { createInteract } from './js/interact.js';
import { criarInventario } from './js/inventario.js';
import { createPrewarm } from './js/prewarm.js';
import { amostrasDaSessao } from './js/xr/xraquecer.js';
import { createResolutionScaler } from './js/adaptivequality.js';
import { installFastSAP } from './js/sapbroadphase.js';
import { aliviarMundo, aquecerMundo, ensaiarPasso, ensaiarRodas, ordenarSoSeMudou } from './js/fisicaleve.js';
import { matrizesLeves } from './js/matrizes.js';
import { autoTierSettings } from './js/gputier.js';
import { createPerfHud } from './js/perfhud.js';
import { createXrBoot } from './js/xr/xrboot.js';
import { criarEntradaXR } from './js/xr/xrinput.js';
import { criarOlhoDoMundo } from './js/xr/xrolho.js';
import { createXrGolpe } from './js/xr/xrgolpe.js';
import { createXrDiario } from './js/xr/xrdiario.js';
import { textoVR, chaveDoAviso } from './js/xr/xrtexto.js';
import { criarAvisos, NIVEL } from './js/xr/xravisos.js';
import { criarVistaVeiculo } from './js/xr/xrveiculo.js';
import { eixoDeGiro } from './js/xr/xrturn.js';
import { createXrButton, xrButtonState } from './js/xr/xrbutton.js';
import { createXrWeapon } from './js/xr/xrweapon.js';
import { criarIma, criarOlhoAprendido } from './js/xr/xrima.js';
import { criarCorpo } from './js/corpo.js';
import { createXrInteract } from './js/xr/xrinteract.js';
import { createXrUi } from './js/xr/xrui.js';
import { createXrHud, linhaDoVeiculo } from './js/xr/xrhud.js';
import { createXrHaptics } from './js/xr/xrhaptics.js';
import { createXrFrameRate } from './js/xr/xrframerate.js';
import { criarLocomocaoXR, ROTULOS as ROTULOS_ANDAR } from './js/xr/xrlocomotion.js';
import { createCannon } from './js/cannon.js';
import { createMapToys } from './js/maptoys.js';
import { paredesDasAtracoes } from './js/maptoys-core.js';
import { createMenuCamera, wireMenuUI } from './js/menuscene.js';
import { createSecrets } from './js/secrets.js';
import { criarEventos, ladoDe, NA_PISTA } from './js/eventos.js';
import { criarGuarnicao } from './js/guarnicao.js';
import { criarRojao } from './js/rojao.js';
import { criarChefe } from './js/chefe.js';
import { criarDesenhoDosEventos, criarFrota } from './js/eventosdesenho.js';
import { paradasDe } from './js/paradas.js';
import { criarVoltaDaPista } from './js/voltadapista.js';
import { sorteador, diretorDe } from './js/mente.js';
import { buildChest } from './js/chestmodel.js';
import { criarBausDaPartida, criarSaque } from './js/bausdapartida.js';
import { criarVeiculos } from './js/veiculos.js';
import { criarPrimeirosPassos, alvoDaMissao, criarObjetivoDoMorro, pintarEstrela } from './js/primeirospassos.js';
import { loadBindings, describeCode } from './js/keybinds.js';
import { criarGuardasDaTorre } from './js/guardasdatorre.js';
import { criarAtropelar } from './js/atropelar.js';
import { criarPosto } from './js/posto.js';
import { criarFrentista } from './js/frentista.js';
import { criarQuebraveis } from './js/quebraveis.js';
import { criarOficina } from './js/oficina.js';
import { criarLanchonete, SEM_LANCHE } from './js/lanchonete.js';
import { criarLuneta } from './js/luneta.js';
import { criarFrete } from './js/frete.js';
import { criarCarona } from './js/carona.js';
import { criarCamas } from './js/cama.js';
import { criarCivis, criarVista, lugaresDosCivis } from './js/civis.js';
import { criarPatrulha } from './js/patrulha.js';
import { criarProcurado } from './js/procurado.js';
import { criarConfronto } from './js/confronto.js';
// o módulo RODOU (todas as importações chegaram): o vigia do boot no index.html se cala —
// e, se ele já tinha dado o alarme (link lento: o módulo chegou depois dos 60 s), desfaz
// o que o alarme mudou: sem isto o aviso de rotação sumia a sessão inteira (laudo cbfb44a)
window.__gameModulo = true;
document.documentElement.classList.remove('bootfalhou');
/* e o botão volta ao que o index.html nasce dizendo: o menu só o repinta depois
   do socket e do terreno, e até lá ele pedia um toque que não fazia nada
   (2,3–4,9 s no link lento — laudo 1ae1a81, §A.1.2) */
{
  const b = document.getElementById('btnNew');
  if (b && b.getAttribute('data-falha')) {
    b.removeAttribute('data-falha');
    b.textContent = 'CARREGANDO O MUNDO...';
    b.classList.add('disabled');
    b.setAttribute('aria-disabled', 'true');
  }
}

/* ================================================================
   PORTÃO DO MENU — o estado dos botões é DERIVADO do estado ATUAL.

   Antes o #btnNew era travado UMA vez no boot, por um instantâneo de
   `__mpSocket`: se a sala caísse depois, ou se o br-game.js nunca
   carregasse, o botão ficava morto com "ABRINDO LOBBY..." PARA SEMPRE e
   nada avisava (é o "trava" relatado pelo dono). Agora quem decide é
   paintMenu(), chamado por quem MUDA o estado — boot, queda/volta de
   socket e falha do carregamento do BR.

   Declarado ANTES do bootstrap de propósito: os handlers de socket lá
   embaixo chamam paintMenu() e não podem pegar TDZ.
   ================================================================ */
const MenuGate = {
  wired: false,      // os listeners do menu já existem (fim deste módulo)
  dropped: false,    // socket caído SEM ninguém pedir (a reconexão segue tentando)
  broken: null,      // sala online inutilizável de vez (br-game.js não carregou)
  soloChosen: false, // o jogador escolheu SOLO e SAIU da sala (reversível)
  voltando: false,   // clicou em MULTIJOGADOR vindo do solo: reconectando
  bootLabel: '',     // fase atual do boot, pra etiqueta de progresso (ver bootFase)
  bootFases: [],      // histórico das fases já anunciadas — QA/teste de progresso honesto
};
let __voltaTimer = 0;
let soloPedido = null;   // o clique em JOGAR SOLO esperando o aquecimento (pedirSolo); antes do paintMenu por causa da TDZ
/* multiplayer-client.js é script CLÁSSICO e roda ANTES deste módulo
   (deferido): a falha do br-game.js pode ser anterior ao boot daqui. Por
   isso o portão além de receber o empurrão (__MP_onlineDown) também PUXA
   a bandeira que aquele arquivo deixa em window. */
const brQuebrado = () => MenuGate.broken || window.__BR_loadFailed || null;
/* `__MP_soloOnly` entra junto com `MenuGate.soloChosen` porque os dois são
   levantados no MESMO clique (ver o handler do #btnNew) — só que o de window é
   o público, o que o multiplayer-client.js lê pra não tomar a tela. Derivar
   dos dois deixa o menu correto mesmo quando a escolha de solo chega de fora
   (QA, ou um caminho novo que esqueça o interno). */
const emSolo = () => MenuGate.soloChosen || !!window.__MP_soloOnly;
/* EXISTE uma sala pra usar (mesmo com o socket fechado de propósito pelo
   solo). É o que decide se MULTIJOGADOR tem pra onde levar o jogador. */
const temSala = () => !!__mpSocket && !brQuebrado();
// ...e a sala está ATIVA agora: conectado, inteiro e com o jogador dentro dela
const salaNoAr = () => temSala() && !MenuGate.dropped && !emSolo();
/* RECOMEÇAR O SOLO, na pausa dele: com o morro dominado, só recomeçava quem morria ou quem
   saía pela sala. São dois toques: um só apagava a campanha inteira por engano */
let recomecaAte = 0;   // até quando o segundo toque vale
function podeRecomecar() {
  const S = window.__game && window.__game.state;
  return !!S && S.started && S.paused && !window.__BR_active && !window.__MP_active && !salaNoAr();
}
function paintMenu() {
  const btn = document.getElementById('btnNew');
  if (!btn) return;
  const cfg = document.getElementById('btnSettings');
  const mult = document.getElementById('btnMulti');
  const aviso = document.getElementById('menuNotice');
  /* `state` só existe a partir da metade deste módulo, e paintMenu só é
     chamado do fim dele em diante (MenuGate.wired) ou de callbacks — mas
     ler por window.__game evita depender dessa ordem. Sem estado ainda =
     boot: não iniciado e, portanto, sem pausa. */
  const S = window.__game ? window.__game.state : null;
  const jogando = !!(S && S.started);
  const pausado = !!(S && S.paused);
  if (!pausado) recomecaAte = 0;   // voltou ao jogo: a próxima pausa pergunta de novo
  /* SOLO VALE SEMPRE. Ele já foi travado enquanto `salaNoAr()` fosse
     verdadeiro — e em produção o servidor está SEMPRE no ar, então o botão
     nunca era clicável: o menu tinha um botão morto. Hoje o único motivo pra
     travar é não ter dono (boot) ou já haver partida em andamento — com a
     partida rodando o #overlay é tela de PAUSA, e prometer "NOVO JOGO" ali
     seria mentira (startGame recusa). */
  let texto = null, travado = true, motivo = '';
  // etiqueta honesta: mesmo prefixo de sempre (index.html nasce com ele, e
  // /CARREGANDO/i é o sinal que outros testes/scripts já leem) + a fase REAL
  // que acabou de terminar (ver bootFase) — nunca uma barra fake.
  if (!MenuGate.wired) texto = 'CARREGANDO O MUNDO...' + (MenuGate.bootLabel ? ` (${MenuGate.bootLabel})` : '');
  else if (!jogando && soloPedido) texto = '⏳ ENTRANDO NO JOGO...';   // ouviu o clique: ver pedirSolo
  else if (!jogando) { travado = false; texto = __mpSocket ? '▶ JOGAR SOLO' : '▶ NOVO JOGO — SOLO'; }
  else if (podeRecomecar()) { travado = false; texto = performance.now() < recomecaAte ? 'ZERA PONTOS E MISSÕES. CERTEZA?' : 'RECOMEÇAR O SOLO'; }
  if (MenuGate.wired && MenuGate.voltando)
    motivo = '⏳ VOLTANDO PRA SALA ONLINE... SE O MAPA JÁ TIVER MUDADO, A PÁGINA RECARREGA.';
  else if (MenuGate.wired && emSolo() && temSala())
    motivo = '🔌 JOGO SOLO — VOCÊ NÃO ESTÁ NA SALA ONLINE. MULTIJOGADOR TE LEVA PRA LÁ.';
  else if (MenuGate.wired && brQuebrado())
    motivo = '⚠ A SALA ONLINE NÃO CARREGOU — DÁ PRA JOGAR SOLO AGORA.';
  else if (MenuGate.wired && MenuGate.dropped)
    motivo = '⚠ CONEXÃO COM A SALA CAIU — TENTANDO VOLTAR. DÁ PRA JOGAR SOLO ENQUANTO ISSO.';
  if (texto !== null && btn.textContent !== texto) btn.textContent = texto;
  btn.classList.toggle('disabled', travado);
  btn.setAttribute('aria-disabled', String(travado));
  if (cfg) {
    cfg.classList.toggle('disabled', !MenuGate.wired);
    cfg.setAttribute('aria-disabled', String(!MenuGate.wired));
  }
  /* MULTIJOGADOR: só abre painel quando existe sala pra mostrar. Fora isso o
     rótulo conta o motivo em vez de aceitar um clique que não faria nada.
     Vindo do SOLO ele é a PORTA DE VOLTA — antes dizia "RECARREGUE A PÁGINA",
     que era a confissão de que a escolha de solo era de mão única. */
  if (mult) {
    // o espaço duplo do rótulo é o mesmo espaço-duro do index.html (&nbsp;):
    // sem ele o texto "pula" na primeira repintura
    const podeMp = MenuGate.wired && temSala() && !MenuGate.dropped && !MenuGate.voltando;
    let mtexto = '🌐  MULTIJOGADOR';
    if (!MenuGate.wired) mtexto = '🌐  MULTIJOGADOR — CARREGANDO...';
    else if (MenuGate.voltando) mtexto = '🌐  VOLTANDO PRA SALA...';
    else if (!temSala() || MenuGate.dropped) mtexto = '🌐  MULTIJOGADOR — SALA FORA DO AR';
    else if (emSolo() && jogando) mtexto = '🌐  MULTIJOGADOR — SAIR DO SOLO E VOLTAR';
    else if (emSolo()) mtexto = '🌐  MULTIJOGADOR — VOLTAR PRA SALA';
    if (mult.textContent !== mtexto) mult.textContent = mtexto;
    mult.classList.toggle('disabled', !podeMp);
    mult.setAttribute('aria-disabled', String(!podeMp));
  }
  if (aviso) { aviso.textContent = motivo; aviso.hidden = !motivo; }

  /* ---- painel de pausa: no BR a partida NÃO para, e isso é dito ----
     A partida é autoritativa no SERVIDOR. Parar o brTick local daria
     imunidade e dessincronizaria (é o vetor que playerDamage protege), então
     em vez de fingir congelamento a pausa conta a verdade. `brlive` é o
     gancho pro visual encolher o painel — ver docs/2026-08-09-menu-unico.md.
     Com o placar final no painel ela acabou, e não há o que avisar. */
  const ov = document.getElementById('overlay');
  const tag = document.getElementById('pausedTagText');
  const warn = document.getElementById('pausedWarn');
  const brAoVivo = jogando && pausado && !!window.__BR_active;
  const D = window.__BR_debug, continua = brAoVivo && !(D && D.S.phase === 'ENDED');
  if (ov) ov.classList.toggle('brlive', brAoVivo);
  if (tag) tag.textContent = continua ? '— MENU ABERTO · A PARTIDA CONTINUA —' : brAoVivo ? '' : '— PAUSADO —';
  document.getElementById('pausedComo').hidden = brAoVivo && !continua;   // acabou: não há jogo para onde voltar
  if (warn) {
    warn.textContent = continua
      ? 'A partida é do servidor: o gás, os tiros e o GOLEM não param enquanto este menu está aberto.'
      : '';
    warn.hidden = !continua;
  }
}
/* PROGRESSO HONESTO DO BOOT — troca a etiqueta "CARREGANDO O MUNDO..." por
   uma fase REAL (o texto só muda quando aquele pedaço do worldgen já
   terminou de rodar; ver as chamadas `await bootFase(...)` espalhadas pelo
   módulo) e cede a vez ao navegador pra pintar essa mudança AGORA — sem o
   `await` aqui, `paintMenu()` mexeria no DOM mas o resto do boot, que é
   síncrono, continuaria bloqueando o thread principal até o fim, e o
   usuário nunca veria a troca de etiqueta antes do módulo inteiro acabar.
   `setTimeout(0)`, não `requestAnimationFrame`: a aba pode estar oculta
   durante um teste automatizado (rAF não dispara — ver o comentário
   equivalente em scripts/vr-baseline.js) e o boot não pode depender disso
   pra continuar. `bootFases` é só o registro cru pra QA (test/carregamento-
   progresso.test.js) prezar que são fases DE VERDADE, não uma etiqueta
   estática mudando de cor. */
/* A PAUSA DO BOOT NÃO PODE COMER DO SORTEIO DO MUNDO. Depois do `init` o
   Math.random global vira o stream SEEDADO (mesma semente = mesmo mundo pra
   todos), e o boot cede a vez algumas vezes (bootFase, setTimeout 0). O que
   rodasse na pausa comia desse stream: o socket.io sorteia o atraso de
   reconexão (Backoff) e o parâmetro anti-cache de cada requisição de polling.
   Uma queda de conexão no carregamento punha inimigos, bichos e ÁRVORES em
   outro lugar só para aquele cliente — árvore é cobertura. Durante a pausa o
   Math.random volta a ser o NATIVO; na volta, o seedado continua de onde
   parou. test/paridade-semente/paredes-paridade.js ("consumidor assíncrono"). */
const __randNativo = Math.random;
async function cederVezNoBoot() {
  const semeado = Math.random;
  Math.random = __randNativo;
  /* Aba escondida (a partida recarrega a página de todos): lá o navegador atende o setTimeout uma vez por segundo, e o boot de
     3 s levava 22: quem perdia a contagem de 10 s virava espectador. A mensagem não espera. */
  try { await new Promise(resolve => { if (!document.hidden) { setTimeout(resolve, 0); return; } const c = new MessageChannel(); c.port1.onmessage = resolve; c.port2.postMessage(0); }); }
  finally { Math.random = semeado; }
}
async function bootFase(label) {
  MenuGate.bootLabel = label;
  MenuGate.bootFases.push(label);
  paintMenu();
  await cederVezNoBoot();
}
/* ganchos do multiplayer-client.js: a sala online caiu / voltou (o BR pode
   chegar atrasado, e nesse caso o menu volta a ser dele) */
window.__MP_onlineDown = motivo => {
  MenuGate.broken = String(motivo || 'sala online indisponível');
  paintMenu();
};
window.__MP_onlineUp = () => { MenuGate.broken = null; paintMenu(); };

/* ================================================================
   MULTIPLAYER — bootstrap aditivo. Conecta ANTES da geração do mundo
   pra receber a seed da sala: mesma seed => mapa idêntico pra todos.
   Sem servidor (window.io ausente ou timeout de 3s), segue 100% solo.
   ================================================================ */
let __mpSocket = null, __mpSpawn = null;
if (window.io) {
  try {
    /* fora do ar, tenta voltar a cada 1,5 s em média: no recuo padrão (até 5 s) quem saía do túnel
       ficava mais 4 s fora da partida com a rede já de pé */
    __mpSocket = window.io({ reconnectionDelayMax: 1500 });
    const __mpInit = await new Promise(res => {
      const to = setTimeout(() => res(null), 3000);
      __mpSocket.once('init', d => { clearTimeout(to); if (d) d.chegouEm = performance.now(); res(d); });   // a idade dele (br-game.js, veículos)
    });
    if (__mpInit) {
      __mpSpawn = __mpInit.spawn;
      window.__MP_init = __mpInit;
      const __worldSeed = __mpInit.worldSeed >>> 0; // a seed que MONTOU este mundo
      let __mpS = __worldSeed; // mulberry32 seedado no lugar do Math.random
      Math.random = function () {
        __mpS = (__mpS + 0x6D2B79F5) | 0;
        let t = Math.imul(__mpS ^ (__mpS >>> 15), 1 | __mpS);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      /* RECONEXÃO ANTES DE O CLIENTE BR EXISTIR. O servidor manda um `init`
         FRESCO (id novo) a cada conexão, e o transporte do engine.io cai com
         facilidade durante o boot — a main thread fica travada montando o
         mundo. Quem adotava esse init era o multiplayer-client.js, que só
         boota depois de br-game.js terminar de baixar: nessa janela NINGUÉM
         escutava `init`, e o window.__MP_init ficava órfão do socket para
         sempre. Consequência real: o servidor sabe que este socket é o
         anfitrião, mas o cliente compara com um id morto e o botão de começar
         nunca destrava; pelo mesmo caminho, os eventos que o servidor manda
         pra TODOS endereçados por id (playerKilled, matchEnd) deixam de se
         reconhecer. Este é o ÚNICO listener de `init` do cliente: o BR assume
         o posto preenchendo window.__MP_onInit no boot — um slot, e não um
         segundo addListener, senão o mesmo init seria adotado duas vezes. */
      window.__MP_onInit = null;
      __mpSocket.on('init', d => {
        if (window.__MP_onInit) { window.__MP_onInit(d); return; }
        if (!d) return;
        /* Mesma seed = mesma sala e MESMO mundo: só a identidade mudou, e
           adotá-la é local (o servidor nunca confia em id declarado pelo
           cliente; `init` só chega do próprio socket). A seed seguindo igual,
           o Math.random seedado acima NÃO é refeito — a ordem de consumo do
           worldgen é contrato. Seed diferente = o mundo divergiu e recarregar
           é o caminho limpo (hookável como __MP_respawn: o QA preserva o
           contexto da página em vez de recarregar). */
        if ((d.worldSeed >>> 0) === __worldSeed) Object.assign(window.__MP_init, d, { chegouEm: performance.now() });
        else (window.__MP_reload || (() => location.reload()))();
      });
      /* QUEDA DE SOCKET — o cliente inteiro não tratava isto em lugar
         nenhum. Sem estes dois handlers a sala podia morrer e o menu
         seguia dizendo "ABRINDO LOBBY..." num botão travado, sem saída.
         Só mexem em pintura de menu: nada de estado de jogo, nada de
         dano, nada de reload (o reconnect do socket.io continua dono da
         volta por si). */
      /* `dropped` significa "caiu SEM ninguém pedir". O botão SOLO agora fecha
         o socket de propósito (entrarEmSolo): tratar isso como queda faria o
         menu avisar "CONEXÃO CAIU — TENTANDO VOLTAR" numa saída voluntária, e
         travaria justamente o MULTIJOGADOR, que é a porta de volta. */
      __mpSocket.on('disconnect', () => { MenuGate.dropped = !emSolo(); paintMenu(); });
      __mpSocket.on('connect', () => {
        MenuGate.dropped = false;
        // volta do solo: quem abre o lobby é o chegouNaSala (declaração de
        // função, içada — ela mora lá embaixo, junto dos botões do menu)
        if (MenuGate.voltando) chegouNaSala(); else paintMenu();
      });
    } else { __mpSocket.close(); __mpSocket = null; }
  } catch (e) { console.warn('[MP] servidor indisponível — modo solo', e); __mpSocket = null; }
}


const { simplex, heightAt, retaNoRelevo, buildHeightGrid, groundAt, slopeAt, terrainNormal, biomeAt,
  sampleAt, geometricNormalAt, slopeDegreesAt, surfaceAt, setBiomes,
  platforms, WATER_LEVEL, addObstacle, obstaclesNear, CITY, VOLCANO, estrada: Estrada } = createTerrain({ lerp, clamp });
// grade CANÔNICA construída AQUI, antes de QUALQUER consumidor: malha visual,
// heightfield do Cannon, grama, spawns e consultas leem a MESMA superfície
// triangulada — a semântica de heightAt nunca troca durante a execução.
/* A/B de resolução (gap 12): ?segs=440 → célula 2,5 m. MUDA o layout do
   mundo pro mesmo seed (worldgen lê heightAt da grade) — ferramenta de
   MEDIÇÃO solo; adoção real = mudar CFG.TERRAIN_SEGS pra todos de uma vez. */
const _segsQA = +(new URLSearchParams(location.search).get('segs') || 0);
if (_segsQA >= 55 && _segsQA <= 880) {
  CFG.TERRAIN_SEGS = _segsQA;
  console.warn(`[A/B] TERRAIN_SEGS=${_segsQA} — mundo diverge do canônico`);
}
/* CELULAR — decidido ANTES de qualquer consumidor de CFG (névoa, camera.far,
   sombra, grama): adivinhar depois é tela travada no boot. `isMobileEnv()`
   (js/mobile.js) já respeita `?mobile=1` / `?mobile=0`, então QA liga o modo
   celular num desktop sem tocar em código. O corte NÃO encosta em WORLD_SIZE
   nem TERRAIN_SEGS — a grade de altura e a ordem do `rand` seedado (contrato
   do worldgen) saem idênticas às do desktop, o mapa é o MESMO pra todos. */
const __mobile = isMobileEnv();
if (__mobile) console.info('[celular] preset móvel:', JSON.stringify(applyMobileCfg()));
buildHeightGrid(CFG.WORLD_SIZE, CFG.TERRAIN_SEGS);
// biomas centralizados: pesos/limiar únicos p/ cores, grama, clima e debug
const Biomes = createBiomes({ simplex, heightAt, slopeAt,
  WATER_LEVEL, CITY, VOLCANO, cityCategory: CityLayout.cityCategory,
  smoothstep: THREE.MathUtils.smoothstep,
  GRASS_FADE1: CityLayout.GRASS_FADE1, CORE_RADIUS: CityLayout.CORE_RADIUS });
setBiomes(Biomes.classifyAt);

const SFX = createSFX({ SETTINGS, clamp, rand });

/* ================== renderer / cena / pós ================== */
const canvas = document.getElementById('game');
/* `antialias: true` existe POR CAUSA DO VR, e quase não custa no desktop. O
   three repassa esse atributo pro framebuffer da sessão XR
   (`samples: attributes.antialias ? 4 : 0`, WebXRManager.js): com `false`, o
   headset renderiza com ZERO amostra de MSAA — e em XR o EffectComposer está
   fora do caminho, então o SMAA do desktop também não existe lá. Resultado:
   serrilhado em tudo, que é metade do "a qualidade está horrível". No desktop
   o quadro passa pelos render targets do composer e o buffer do canvas só
   recebe o blit final, então o MSAA daqui praticamente não é exercido. */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
/* PRIMEIRO boot: a string da GPU escolhe o preset de partida (js/gputier.js).
   Existindo configuração salva o módulo não encosta em nada — a escolha
   manual do jogador vence e persiste. Roda ANTES do primeiro setPixelRatio
   e antes do pós ler bloom/SMAA, senão o preset chegaria tarde demais. */
const __tier = autoTierSettings({
  gl: renderer.getContext(),
  stored: (() => { try { return localStorage.getItem('callofai_cfg'); } catch { return null; } })(),
  settings: SETTINGS,
  search: location.search, // ?tier=alto|medio|baixo|off (suporte/QA)
  mobile: __mobile,        // celular tem preset próprio ('mobile'), não é "GPU fraca"
});
if (__tier.applied) {
  persistSettings(); // vira a config salva: a partir daqui quem manda é o jogador
  console.info(`[qualidade] tier "${__tier.tier}" (${__tier.reason})` +
    `${__tier.gpu ? ' — GPU: ' + __tier.gpu : ''} → ${JSON.stringify(__tier.preset)}`);
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, SETTINGS.res));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // r184: PCFSoft foi absorvido pelo PCF (evita warning)
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = CFG.EXPOSURE; // ~0.6 (ACES)
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
matrizesLeves(scene);   // a varredura do render só refaz quem se mexeu
const FOG_COLOR = new THREE.Color(0xb9d1e4);
scene.fog = new THREE.Fog(FOG_COLOR, CFG.VIEW_DIST * 0.5, CFG.VIEW_DIST);

/* O `far` é o da NÉVOA, não 600 m além dela. A névoa é linear e satura em
   `CFG.VIEW_DIST`: tudo entre 420 e 1020 m era desenhado 100% da cor da névoa —
   pixel que não muda nada na tela e custa draw call em dobro no headset.
   Medido em sessão estéreo, mundo congelado: castelo 500 → 374 draw calls
   (−25%) e 1,67 M → 1,48 M triângulos.

   Duas coisas tinham que ser resolvidas ANTES, e foram:
   1. Os feixes de findability (`js/farbeacon.js`) prendem o z no far e
      continuam visíveis de qualquer canto do mapa — sem isso, encurtar o far
      apagaria um recurso de orientação.
   2. As estrelas moravam a 1500 m e já eram recortadas hoje (o céu noturno
      estava 96% vazio); foram trazidas para 300 m em js/env.js.

   O que muda na tela: relevo além de 420 m deixa de ocluir o que está além de
   420 m — e esse relevo é 100% cor de névoa. Dentro dos 420 m, idêntico. */
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.08, CFG.VIEW_DIST);
camera.position.set(0, 3, 8);

/* ---- XR (Quest) ----
   Fachada única do porte pra headset: ambiente, sessão e rig de câmera.
   Criar aqui é seguro porque NADA disto aloca — o rig é preguiçoso de
   propósito, já que todo Object3D novo gasta 4 números do `Math.random`
   seedado (linha ~201) e deslocaria o worldgen inteiro. Quem cria o rig
   é a primeira sessão de verdade, muito depois do mundo montado. */
const entradaXR = criarEntradaXR();
/* TATO E TAXA DE QUADROS DA SESSÃO. Nenhum dos dois aloca `Object3D` — só
   número e objeto simples — então podem nascer aqui sem gastar os 4 números do
   `Math.random` seedado do UUID. Fora de XR `getSession()` devolve null e o
   `emitir` sai na terceira linha. */
const XRTato = createXrHaptics({
  getSession: () => (renderer.xr && renderer.xr.getSession && renderer.xr.getSession()) || null,
});
const XRTaxa = createXrFrameRate();   // alvo 72 Hz
/* PEGAR ITEM vibra. O vocabulário de pulsos já previa `pegar` e ele era o
   único dos seis eventos sem emissor. Os dois lugares que pegam coisa do chão
   (js/interact.js e js/pickups.js) passam pelo mesmo `SFX.pickup()`, então
   decorar o som é o gancho exato — e não obriga os dois módulos a conhecerem
   háptico de VR, que não é assunto deles. */
{
  const somPegar = SFX.pickup.bind(SFX);
  SFX.pickup = (...a) => { XRTato.emitir('pegar', { mao: 'right' }); return somPegar(...a); };
}
let _uiFocoAntes = '';                // borda de hover do painel, pro tique de UI
let xrYaw = 0;              // giro artificial acumulado (js/xr/xrturn.js), em radianos
const _passoXR = { x: 0, z: 0 };   // passo físico do cômodo, drenado do rig por frame
// onde o passo deveria ter chegado, para saber o que a colisão comeu (ver tick)
const _alvoPassoXR = { x: 0, z: 0, dx: 0, dz: 0, pedido: 0 };
let aoMudarSessaoXr = () => {}; // preenchido lá embaixo, quando o botão existe
const _xrCabeca = new THREE.Vector3();
const XR = createXrBoot({ THREE, renderer, scene, camera,
  /* O preset de qualidade da sessão (js/xr/xrquality.js) precisa do CSM, e o
     CSM nasce DEPOIS desta chamada — por isso um resolvedor preguiçoso, e não
     o objeto: destructuring avalia na hora e cairia na zona morta do `const`.
     O headset desenha duas vezes por frame a 72 Hz, e as cascatas de sombra
     distantes são a maior fatia configurável do quadro (+42 draw calls de 240,
     medido por subtração). Aplicado ao entrar e DESFEITO ao sair — preset que
     vaza pro desktop é regressão de PC. */
  getCsm: () => csm, CFG,
  /* TUDO que a sessão criou sai aqui. Sem `XRUI.exit()`/`XRHud.exit()` o
     painel de VR ficava GRUDADO NO MONITOR depois de tirar o headset —
     `depthTest: false` e `renderOrder` alto, por cima do jogo, com o jogo
     pausado e sem nenhum caminho de fechar. E o gatilho era a própria pausa
     por perda de foco: tirar o aparelho abria o painel sozinho. */
  onEnter: () => { XRAndar.aplicar(); for (const o of XRGolpe.preparar()) prewarm.entregar(o, true); prewarm.recadastrar('vr'); aoMudarSessaoXr(); },
  onExit: () => { XRAndar.restaurar(); prewarm.recadastrar('pos'); XRArma.exit(); XRInterage.exit(); XRUI.exit(); XRHud.exit(); Avisos.limpar(); XRGolpe.sair(); entradaXR.reset(); aoMudarSessaoXr(); } });
/* FOVEAÇÃO: o three nasce em 1.0 — o MÁXIMO ("Set default foveation to
   maximum", WebXRManager.js:46). Foveação máxima manda o compositor renderizar
   a PERIFERIA em resolução baixa; no Quest isso é um borrão que acompanha a
   cabeça, e o jogador enxerga como imagem ruim sem saber nomear. Ninguém nunca
   chamou `setFoveation` aqui, então o jogo rodou o tempo todo no pior ajuste
   possível de nitidez. 0,2 mantém o centro inteiro e ainda alivia o extremo da
   borda; 0 seria resolução cheia em todo o campo. */
renderer.xr.setFoveation(0.2);

/* ---- céu + sol ---- */
/* O estúdio que servia de ambiente (RoomEnvironment) gastava 236 números do
   sorteio seedado nos UUIDs dele, ANTES do mundo ser gerado. A ordem é
   contrato (inimigos e bichos vêm depois): o ambiente novo nasce em noSeed e
   o gasto antigo fica aqui, contado. */
for (let i = 0; i < 236; i++) Math.random();
const sky = new Sky();
sky.scale.setScalar(45000);
/* POR ÚLTIMO entre os opacos. O three ordena opaco pela distância da ORIGEM do
   objeto, e a do céu é (0,0,0): perto do spawn ele era o primeiro e pagava as
   nuvens (ruído de 5 oitavas por pixel) na tela inteira, que o terreno cobria
   em seguida. Com z = w ele só pinta onde nada escreveu profundidade. */
sky.renderOrder = 1;
scene.add(sky);
const SUN_ELEV = 27, SUN_AZIM = 205; // o meio do caminho do sol (js/env.js)
const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - SUN_ELEV), THREE.MathUtils.degToRad(SUN_AZIM));
// ambiente PMREM: o que metal, vidro e sombra recebem do céu e do chão
scene.environment = noSeed(() => ambienteDoCeu(THREE, renderer, sunDir));
scene.environmentIntensity = 0.38;
{
  const u = sky.material.uniforms;
  u.turbidity.value = 1.8;
  u.rayleigh.value = 1.15;          // horizonte menos estourado
  u.mieCoefficient.value = 0.0008;  // halo do sol bem contido (sem véu branco)
  u.mieDirectionalG.value = 0.8;
  u.sunPosition.value.copy(sunDir);
  if (u.cloudCoverage) { // nuvens procedurais do Sky no r184
    u.cloudCoverage.value = 0.38;
    u.cloudDensity.value = 0.45;
  }
  noSeed(() => nuvensPorTextura(THREE, sky.material));   // a curva de brilho e cor do céu é de js/env.js
}

/* ---- luzes ---- */
const hemiLight = new THREE.HemisphereLight(0xa9cdf2, 0x687a4d, 0.42);
scene.add(hemiLight);
const ambLight = new THREE.AmbientLight(0xffffff, 0.16);
scene.add(ambLight);

// Cascaded Shadow Maps — 4 cascatas para sombra nítida perto e barata longe
const csm = new CSM({
  maxFar: CFG.CSM_MAX_FAR,
  cascades: 4,
  mode: 'practical',
  parent: scene,
  shadowMapSize: CFG.SHADOW_MAP_SIZE,
  lightDirection: sunDir.clone().negate().normalize(),
  camera,
  lightIntensity: 1.8,
});
csm.fade = true;
pularBrilhoDeFosco(THREE.ShaderChunk);
pularLuzSemAlcance(THREE.ShaderChunk);   // depois do CSM: é ele que troca o trecho de luz do three
for (const l of csm.lights) {
  l.color.setHex(0xffe7c0);
  l.shadow.normalBias = 0.02;
}
assentarSombra(csm, { emXR: () => renderer.xr.isPresenting });   // a sombra encosta no pé (js/sombra.js)
let csmFarCursor = 1, csmFullRefresh = true, csmLastUpdateMask = 0;
for (let i = 0; i < csm.lights.length; i++)
  csm.lights[i].shadow.autoUpdate = i === 0;
const csmLastCameraPos = camera.position.clone();
const csmLastCameraQuat = camera.quaternion.clone();
const csmLastLightDirection = csm.lightDirection.clone();
const CSM_CAMERA_JUMP_SQ = (CFG.CSM_MAX_FAR / 8) ** 2;
const CSM_CAMERA_TURN = THREE.MathUtils.degToRad(30);
const CSM_LIGHT_TURN = THREE.MathUtils.degToRad(2);
function invalidateCsmShadows() { csmFullRefresh = true; }
function invalidateCsmDiscontinuities() {
  if (camera.position.distanceToSquared(csmLastCameraPos) > CSM_CAMERA_JUMP_SQ ||
      camera.quaternion.angleTo(csmLastCameraQuat) > CSM_CAMERA_TURN ||
      csm.lightDirection.angleTo(csmLastLightDirection) > CSM_LIGHT_TURN)
    invalidateCsmShadows();
  csmLastCameraPos.copy(camera.position);
  csmLastCameraQuat.copy(camera.quaternion);
  csmLastLightDirection.copy(csm.lightDirection);
}
function scheduleCsmShadows() {
  csmLastUpdateMask = 0;
  for (let i = 0; i < csm.lights.length; i++) {
    const shadow = csm.lights[i].shadow;
    shadow.autoUpdate = i === 0;
    shadow.needsUpdate = false;
  }
  if (!renderer.shadowMap.enabled) return;
  if (csmFullRefresh) {
    for (let i = 0; i < csm.lights.length; i++) {
      csm.lights[i].shadow.needsUpdate = true;
      csmLastUpdateMask |= 1 << i;
    }
    csmFullRefresh = false;
    return;
  }
  if (csm.lights.length <= 1) return;
  // a sessão de VR encurta a lista (js/xr/xrquality.js) com o cursor no meio dela
  if (csmFarCursor >= csm.lights.length) csmFarCursor = 1;
  if (XR.qualidade.cascataPodeEsperar(camera)) return;   // em VR, um quadro em três
  csm.lights[csmFarCursor].shadow.needsUpdate = true;
  csmLastUpdateMask = 1 << csmFarCursor;
  csmFarCursor = csmFarCursor + 1 < csm.lights.length ? csmFarCursor + 1 : 1;
}
function csmShadowMask(key) {
  let mask = 0;
  for (let i = 0; i < csm.lights.length; i++)
    if (csm.lights[i].shadow[key]) mask |= 1 << i;
  return mask;
}
// registrar materiais que recebem as cascatas
const csmMaterials = [];
function csmMat(mat) { csm.setupMaterial(mat); csmMaterials.push(mat); return mat; }
csmMat.unregister = mat => {
  for (let i = csmMaterials.length - 1; i >= 0; i--)
    if (csmMaterials[i] === mat) csmMaterials.splice(i, 1);
  const shader = csm.shaders.get(mat);
  csm.shaders.delete(mat);
  if (shader) {
    delete shader.uniforms.CSM_cascades;
    delete shader.uniforms.cameraNear;
    delete shader.uniforms.shadowFar;
  }
  if (Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile'))
    delete mat.onBeforeCompile;
  if (mat.defines) {
    delete mat.defines.USE_CSM;
    delete mat.defines.CSM_CASCADES;
    delete mat.defines.CSM_FADE;
  }
};

/* ---- composer: Render -> Bloom -> SMAA -> Output (Output SEMPRE por último) ---- */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  CFG.BLOOM_STRENGTH, CFG.BLOOM_RADIUS, CFG.BLOOM_THRESHOLD
);
composer.addPass(bloomPass);
const smaaPass = new SMAAPass(window.innerWidth * renderer.getPixelRatio(), window.innerHeight * renderer.getPixelRatio());
composer.addPass(smaaPass);
composer.addPass(new OutputPass());
bloomPass.enabled = +SETTINGS.bloom !== 0;
/* SMAA são 3 passes em resolução CHEIA (bordas, pesos, mistura) — sozinho custa
   mais que o passe da cena inteira, e era o único efeito sem botão. Desligar só
   deixa a borda serrilhada: não muda geometria, culling nem o que fica visível,
   então não abre vantagem competitiva. */
smaaPass.enabled = +SETTINGS.aa !== 0;
if (+SETTINGS.shadow === 0) renderer.shadowMap.enabled = false;

/* ---- resolução: teto do jogador + escala adaptativa ----
   BUG que isto conserta: o EffectComposer congela o pixelRatio na
   construção e só o atualiza via setPixelRatio(). O menu chamava apenas
   renderer.setPixelRatio(), então trocar "Resolução" mudava o canvas mas
   NÃO os render targets do pós — quem baixava pra "Desempenho" pra fugir
   do travamento continuava renderizando na resolução do boot. */
function pixelRatioCeiling() {
  // localStorage corrompido faz `+SETTINGS.res` virar NaN; setPixelRatio(NaN)
  // zera o canvas (tela preta). Lixo aqui cai no padrão.
  const dpr = window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
  const wanted = +SETTINGS.res;
  return Math.min(dpr, Number.isFinite(wanted) && wanted > 0 ? wanted : 1);
}
function applyPixelRatio(value) {
  /* EM XR A RESOLUÇÃO NÃO É NOSSA. O framebuffer pertence à sessão:
     `setPixelRatio`/`setSize` viram no-op com aviso no console. E é
     exatamente em XR que o escalador adaptativo mais tentaria mexer —
     ele reage a frame estourado, que no começo de uma sessão é a regra.
     Seria enxurrada de aviso sem mudar um pixel. O botão equivalente em
     XR é `renderer.xr.setFramebufferScaleFactor`, e ele é assunto da
     triagem de perf (Fase 2), não deste caminho. */
  if (XR.presenting) return;
  renderer.setPixelRatio(value);
  composer.setPixelRatio(value); // sem isto o pós continua na razão antiga
}
/* No celular o piso de desktop (0,75) não dá folga: quando o frame estoura,
   0,75 ainda é caro demais e a escala fica presa no chão sem resolver. */
const resScaler = createResolutionScaler(__mobile
  ? { ceiling: pixelRatioCeiling(), floor: MOBILE_RES_FLOOR }
  : { ceiling: pixelRatioCeiling() });
applyPixelRatio(resScaler.scale);
let resMudou = false;   // a escala automática mudou e o próximo desenho a aplica (tick)

/* Overlay de diagnóstico (F3 ou ?perf=1): p50, p1%, engasgos, draw calls,
   triângulos e escala de resolução. Desligado não custa nada — e enquanto
   está ligado assume o `renderer.info` (ver js/perfhud.js). */
const perfHud = createPerfHud({ renderer,
  getScale: () => resScaler.scale, getCeiling: () => resScaler.ceiling });

/* ---- prewarm: linka os programas WebGL fora do tiroteio ---- */
// o alvo do desenho de verdade: o buffer do pós (fora de XR) ou a tela/sessão; o do mapa de sombra nunca é a tela
const prewarm = noSeed(() => createPrewarm({ renderer, scene, camera, alvo: () => (XR.presenting ? null : composer.readBuffer),
  palco: new THREE.Scene(), olhoDoEnsaio: new THREE.PerspectiveCamera(), alvoDaSombra: () => composer.readBuffer,
  novaProfundidade: () => noSeed(() => new THREE.MeshDepthMaterial()) }));
let prewarmBusy = false, prewarmNextAt = 0, vezGuardada = 0, menuAntes = 0, quadroDoMenu = 50;
/* MODELO QUE CHEGA DA REDE COM O JOGO ANDANDO (o Visitante, os carros): posto na cena no quadro em que chegava, o programa
   dele era ligado no meio do desenho, e o quadro esperava o driver. Aqui o driver compila em segundo plano, e quem chama só
   troca o corpo provisório depois. No menu não espera: lá quem prepara é a fila. No headset também não: o `warm` compila
   para a tela. Um programa por quadro (js/prewarm.js, `estrear`): todos de uma vez eram 13 a 28 ms de um quadro só num
   processador 4× mais lento. O teto é para o contexto perdido, em que a resposta não vem, e para a aba em segundo plano */
const ESTREIA_MS = 6000;
const estrear = raiz => (state.started && !XR.presenting ? Promise.race([prewarm.estrear(raiz), new Promise(f => setTimeout(f, ESTREIA_MS))]).catch(() => {}) : null);
/* As contagens de luz que uma partida visita, além da base (0: sol em
   cascatas, fogueira, vulcão, granada e o clarão da arma — todas sempre na
   cena): +4 da nave (br-game.js, buildShip) e +2 com a cidade caída (as
   brasas das ruínas, js/structures.js; a luz da explosão entra no lugar da
   luz da granada, city-destruction-client.js). Luz nova num desses lugares
   muda a conta: test/luzes-sem-recompilar mede. */
const luzesDeAquecer = noSeed(() => Array.from({ length: 4 }, () => new THREE.PointLight(0xffffff, 0)));
const contagens = (nome, alvo, extras, prova) => extras.map(k => ({ id: nome + k, familia: nome, luzes: luzesDeAquecer.slice(0, k), alvo, prova }));
const provaDoPos = noSeed(() => composer.readBuffer.clone()); provaDoPos.setSize(1, 1);
const AQUECER = { pos: contagens('pos', () => composer.readBuffer, [0, 4, 2], provaDoPos), vr: contagens('vr', () => null, [0, 4, 2]) };
AQUECER.pos[2].estreiam = AQUECER.vr[2].estreiam = () => scene.getObjectByName('cidadeDestruida').children.filter(o => o.isMesh);
/* ENTRAR EM VR trocava a chave de todos os programas de uma vez: o alvo deixa de ser o buffer
   do pós, saem duas cascatas de sol e o vidro passa a um passe (68 a 126 programas, até 1,3 s
   de imagem parada na cara). Com um headset à mão (o navegador do Quest, ou um ligado ao
   computador) as contagens da sessão saem ainda no menu do monitor. Celular não: o Chrome dele
   diz que suporta VR por causa do Cardboard, e pagaria por uma sessão que não vem. */
let vrAVista = false, doMenuComVr = null;
const foraDaCena = [];   // entregues antes de se saber se há headset
XR.isSupported().then(ok => {
  vrAVista = !!ok && (XR.env.device || !__mobile);
  for (const raiz of foraDaCena.splice(0)) if (vrAVista) prewarm.entregar(LoteCena.familias(raiz), true);
}).catch(() => {});
/* 1×1 com a chave do programa do headset: o ensaio e a prova de js/prewarm.js desenham nele.
   Só nasce com headset à mão */
function comMiniatura() {
  if (AQUECER.vr[0].miniatura) return;
  const m = noSeed(() => new THREE.WebGLRenderTarget(1, 1, { colorSpace: renderer.outputColorSpace }));
  m.isXRRenderTarget = true;
  for (const c of AQUECER.vr) { c.miniatura = m; c.prova = m; }
}
function contextosDoMenu() {
  if (XR.presenting) { comMiniatura(); return AQUECER.vr; }
  if (!vrAVista) return AQUECER.pos;
  if (!doMenuComVr) {
    comMiniatura();
    const sessao = XR.qualidade.naSessao(), vr = AQUECER.vr.map(c => ({ ...c, ...sessao }));
    // no Quest o VR vem primeiro; no computador o monitor é o de sempre, e o VR logo atrás
    doMenuComVr = XR.env.device ? [...vr, ...AQUECER.pos] : [vr[0], ...AQUECER.pos, ...vr.slice(1)];
  }
  return doMenuComVr;
}
/* o que a sessão monta para si, montado antes dela: uma coisa por quadro */
let amostrasXr = null;
function prepararSessao(ms) {
  if (!amostrasXr) {
    amostrasXr = noSeed(() => amostrasDaSessao(THREE));
    for (const o of [amostrasXr, ...XRGolpe.preparar(), ...noSeed(() => [...XRHud.preparar(MiniMap.canvasXR(true), AQUECER.vr.map(c => (c.luzes || []).length)), ...XRUI.preparar()])]) prewarm.entregar(o, true);
    return;
  }
  const grama = Grass.prepararTapete(ms);
  if (grama) prewarm.entregar(grama, true);
  else for (const malha of LoteCena.preparar(ms)) prewarm.entregar(malha, true);
}
/* o que a partida traz e ainda não está em cena (a nave, br-game.js; os mísseis, city-destruction-client.js):
   no headset o lote de cada um forma família nova, e o programa dessa família compilava no quadro */
function aquecerForaDaCena(raiz) {
  prewarm.entregar(raiz);
  if (XR.presenting || vrAVista) prewarm.entregar(LoteCena.familias(raiz), true);
  else foraDaCena.push(raiz);
}
/* Janela segura = menu, lobby ou pausa. Aqui ninguém sente meio segundo
   de compilação; no meio do combate seria o travamento que queremos matar. */
function prewarmIfIdle(nowMs) {
  const d = nowMs - menuAntes; menuAntes = nowMs;
  quadroDoMenu = d > 0 && d < 1000 ? d : 50;   // quanto dura o quadro do menu (a volta da partida não conta)
  prewarm.sombras();
  if (prewarmBusy) return;
  /* no menu e na sala do headset quem prepara são as fatias dos contextos de VR: o `flush` compila
     com o alvo de fora do desenho (chave de monitor, que o headset não usa) e liga até o que câmera
     nenhuma desenha, como o nome de quem entra na sala, numa camada à parte (1 programa na contagem) */
  if (nowMs >= prewarmNextAt && !(XR.presenting && !state.started)) {
    prewarmBusy = true;
    /* o flush adiantado pelo clique (`pedirSolo`) devolve a vez que já estava marcada: o que chega depois dele ainda tem ela */
    prewarmNextAt = vezGuardada > nowMs ? vezGuardada : nowMs + 1000; vezGuardada = 0;
    // sem await no loop: rejeição aqui viraria unhandledrejection no console
    /* com o clique do solo esperando, em pedaços até o teto dele (a rede lenta deixa o que chegou no menu por ligar) */
    Promise.resolve(prewarm.flush({ prazo: () => (soloPedido ? soloPedido.prazo - 50 : 0), quadro: quadroDoMenu })).catch(() => {}).finally(() => { prewarmBusy = false; });
    return;
  }
  /* as contagens da partida só ANTES de ela começar: a pausa do BR não para o
     mundo (em VR, abrir o painel caindo com 20 ms de compilação por quadro
     deixou o painel 13,4 m atrás do olho, test/xr-criterio-i4-estados). E não
     se pergunta por `__BR_active`, que só liga no `matchStart`: com ele aqui o
     lobby de verdade nunca aquecia, e a cidade caía com 21 programas por ligar.
     Dois por vez esperando o driver: com o cache de vídeo frio o lobby fica
     pronto em 25 s (um por vez, 48 s; doze, travadas de 2,6 s no menu). */
  if (state.started) return;
  const ms = XR.presenting ? 4 : soloPedido ? 24 : 8, t0 = performance.now();
  if (vrAVista && !XR.presenting && !soloPedido) prepararSessao(ms / 2);   // a mesma fatia para os dois
  prewarm.fatia(contextosDoMenu(), Math.max(1, ms - (performance.now() - t0)), XR.presenting ? 2 : soloPedido ? 4 : 2);
}
/* O PRIMEIRO QUADRO DO JOGO ENSAIADO NO MENU, só no que não muda nada (js/fisicaleve.js): uma vez, o passo da
   física num mundo à parte; e de 2 em 2 s o raio das rodas dos carros parados, no mundo do jogo, com resultado à
   parte. Em tarefas de até 4 ms (aosPoucos). */
let ensaioEm = 0, ensaiando = false, passoEnsaiado = false;
function ensaiarNoMenu(nowMs) {
  if (ensaiando || nowMs < ensaioEm || state.started || XR.presenting) return;
  ensaiando = true; ensaioEm = nowMs + 2000;
  let passo = null;
  if (!passoEnsaiado) { passoEnsaiado = true; passo = aosPoucos(ensaiarPasso(w => { montarMundo(w); const l = new Set(); atritoDaLataria(w, l); return l; }, () => state.started)); }
  Promise.resolve(passo).then(() => aosPoucos(ensaiarRodas(world, () => Car.vehicles.map(v => v.vehicle), () => state.started)))
    .catch(() => {}).finally(() => { ensaiando = false; });
}
/* A MALHA DO MORRO É MONTADA COM O MENU NA TELA, uns ms por quadro: no carregamento eram 0,2 s
   de botão preso no PC e perto de 1 s num celular. Não consome sorteio (os objetos do three
   nasceram no createStructures), e quem começa antes do fim leva o resto no primeiro quadro */
function montarOMorro() {
  const D = Structures.favela.desenho, faltava = D.falta;
  if (D.adiantar(XR.presenting ? 4 : soloPedido ? 24 : 8)) return;
  if (faltava) for (const m of D.malhas) prewarm.schedule(m);
  D.update(camera, Env.nightK, Env.goldenK, XR.presenting);
}
/* NA PARTIDA. Quem entrou antes do fim (celular lento, clique no instante em que o botão solta) leva
   o resto em fatias, como no menu, enquanto o morro está além do `far` da câmera: de uma vez no
   primeiro quadro eram 0,25 a 0,38 s do quadro mais longo da entrada num processador 4× mais lento.
   Ao alcance da vista sai de uma vez, antes do desenho. A tinta e os programas sobem no fim: subiam
   na primeira vista do morro, com o jogador já lutando (5,3 milhões de pixels de uma vez no PC) */
const _olhoDoMorro = new THREE.Vector3();
function morroDoQuadro() {
  const D = Structures.favela.desenho, faltava = D.falta;
  let longe = false;
  if (faltava) {
    /* quanto mais perto do alcance, maior a fatia: quem nasce a 19 m dele e corre para lá tem uns 50 quadros, e com
       8 ms fixos o resto (0,3 a 0,8 s num celular lento) caía todo no quadro da chegada */
    const sobra = D.caixa.distanceToPoint(camera.getWorldPosition(_olhoDoMorro)) - camera.far;
    longe = sobra > 0;
    if (longe && D.adiantar((XR.presenting ? 4 : 8) * (1 + 2 * clamp(1 - sobra / 40, 0, 1)))) return;
  }
  D.update(camera, Env.nightK, Env.goldenK, XR.presenting);
  /* além do alcance da câmera, um programa por quadro (js/prewarm.js, `estrear`): de uma vez eram 3 num quadro só */
  if (faltava && !D.falta) for (const m of D.malhas) (longe && !XR.presenting ? prewarm.estrear : prewarm.warm)(m);
}
/* JOGAR SOLO NO INSTANTE EM QUE O BOTÃO SOLTA: o aquecimento do menu ainda não tinha
   acabado, e o resto (16 a 32 programas no PC, 30 no celular) ligava nos primeiros 7 s de
   jogo. O clique fica guardado até a fila do solo esvaziar, por no máximo 1 s, com o menu
   parado e mais tempo por quadro para ela. O gesto vale até lá: o navegador dá 5 s a ele
   para travar o mouse e abrir a tela cheia, e o som já destravou no primeiro toque. */
const soloPronto = () => !Structures.favela.desenho.falta && prewarm.pronto([XR.presenting ? 'vr0' : 'pos0']);
function pedirSolo(trusted) {
  if (soloPronto()) { startGame(trusted); return; }
  soloPedido = { trusted, prazo: performance.now() + 1000, ate: setTimeout(() => soltarSolo(true), 1000) };
  /* o flush em pedaços começa no quadro seguinte ao clique, não na vez dele (um por segundo): começando 800 ms depois
     do clique, sobrava um quadro até o prazo e os 30 programas do teste caíam nele */
  vezGuardada = prewarmNextAt; prewarmNextAt = 0;
  paintMenu();
}
function soltarSolo(jaDeu) {
  if (!soloPedido || (!jaDeu && !soloPronto())) return;
  const { trusted, ate } = soloPedido; soloPedido = null; clearTimeout(ate);
  prewarm.acabarJa();   // o flush em pedaços que ainda não acabou (js/prewarm.js, `aosPedacos`)
  prewarm.lerJa();   // no teto de 1 s sobra programa por ler, e o primeiro desenho do jogo esperava a placa por eles
  startGame(trusted);
  paintMenu();
}
/* NA PARTIDA, até a cidade cair: quem entrou com a contagem já correndo leva
   o que o lobby não terminou. Um programa por vez e com folga entre eles (o
   driver segura a tela enquanto liga cada um); dentro da nave, onde ninguém
   mira, dois por vez e quase sem folga. As luzes dela ficam fora da conta: no
   ataque ela já foi embora. */
let aquecerEm = 0, doAtaque = null;
function aquecerAteOAtaque(nowMs) {
  const cidade = window.__CityDestruction;
  if (nowMs < aquecerEm || !cidade || !cidade.porVir) return;
  if (!doAtaque) {
    if (XR.presenting || vrAVista) comMiniatura();   // as cópias de baixo levam a miniatura do headset
    const nave = scene.getObjectByName('shipExterior'), fora = [];
    if (nave) nave.parent.traverse(o => { if (o.isLight) fora.push(o); });
    doAtaque = {}; for (const k in AQUECER) doAtaque[k] = AQUECER[k].filter(c => c.luzes.length !== 4).map(c => ({ ...c, fora }));
  }
  const D = window.__BR_debug, naNave = !!D && D.S.phase === 'SHIP', antes = prewarm.stats.variantes;
  const falta = prewarm.fatia(XR.presenting ? doAtaque.vr : doAtaque.pos, XR.presenting ? 3 : 6, naNave ? 2 : 1);
  // a folga é de quem ligou programa: o quadro que só leu o que o driver aprontou não espera de novo
  aquecerEm = nowMs + (!falta ? 3000 : prewarm.stats.variantes === antes ? 0 : naNave ? 60 : XR.presenting ? 400 : 200);
}

/* ================== física (cannon-es) ================== */
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
/* O collisionPairs de fábrica varre TODO par (i,j) porque estático×estático
   dá `continue` em vez de `break`: com ~1000 colisores de cenário parados
   era 47% da CPU do cliente. installFastSAP troca só a varredura por uma
   equivalente O(N × ativos) — mesmos pares, mesma ordem (js/sapbroadphase.js,
   equivalência provada em test/sap-broadphase.test.js). */
function montarMundo(w) {
  w.broadphase = ordenarSoSeMudou(installFastSAP(new CANNON.SAPBroadphase(w)));
  aliviarMundo(w);
  w.allowSleep = true;
  w.defaultContactMaterial.friction = 0.3;
  w.defaultContactMaterial.restitution = 0.05;
}
montarMundo(world);

/* heightfield na MESMA grade do PlaneGeometry visual (célula de 5 m, mesmos
   vértices, MESMA diagonal de triangulação) — física e malha descrevem a
   mesma superfície; carros deixam de flutuar/afundar entre as duas. */
{
  const elem = CFG.WORLD_SIZE / CFG.TERRAIN_SEGS;
  const n = CFG.TERRAIN_SEGS + 1;
  const half = CFG.WORLD_SIZE / 2;
  const data = [];
  for (let i = 0; i < n; i++) {
    data.push([]);
    for (let j = 0; j < n; j++) {
      data[i].push(heightAt(-half + j * elem, -half + i * elem));
    }
  }
  const hfShape = acertarCaixaDaCelula(new CANNON.Heightfield(data, { elementSize: elem }));
  const hfBody = new CANNON.Body({ mass: 0 });
  hfBody.addShape(hfShape);
  /* eixos locais x→+Z, y→+X, z→+Y (rotação de -120° em torno de (1,1,1)):
     alinha a diagonal das células do cannon com a do PlaneGeometry — com a
     orientação antiga cada célula divergia dentro dos triângulos. */
  hfBody.quaternion.set(-0.5, -0.5, -0.5, 0.5);
  hfBody.position.set(-half, 0, -half);
  hfBody.updateAABB();
  world.addBody(hfBody);
}

/* ================== terreno visual ================== */
const COL_GRASS_A = new THREE.Color(0x55973e); // grama base
const COL_GRASS_B = new THREE.Color(0x6fae4a); // grama clara
const COL_SAND    = new THREE.Color(0xd7c08c);
const COL_ROCK    = new THREE.Color(0xad9874); // granito quente: o cinza azulado de antes lia lilás ao lado do verde
const COL_MATA    = new THREE.Color(0x41903c); // mata na encosta, clara: contra mata escura o soldado some
const COL_DIRT    = new THREE.Color(0x9a7e54);
const COL_FOREST  = new THREE.Color(0x3e7a31);
const COL_SNOW    = new THREE.Color(0xe8eef4);
const COL_BASALT  = new THREE.Color(0x241d1a); // rocha vulcânica escura
const COL_CITY_GROUND = new THREE.Color(0x34373d); // base escura sob o distrito (asfalto/terra batida)

let terrainMesh;
{
  const g = new THREE.PlaneGeometry(CFG.WORLD_SIZE, CFG.WORLD_SIZE, CFG.TERRAIN_SEGS, CFG.TERRAIN_SEGS);
  g.rotateX(-Math.PI / 2);
  const dentro = continuarRelevo(g, { lado: CFG.WORLD_SIZE, segs: CFG.TERRAIN_SEGS, heightAt, WATER_LEVEL });   // e o relevo segue para fora do mapa
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = i < dentro ? heightAt(x, z) : pos.getY(i);
    pos.setY(i, h);
    const slope = slopeAt(x, z);
    const nVar = simplex.noise(x * 0.02, z * 0.02) * 0.5 + 0.5;
    c.copy(COL_GRASS_A).lerp(COL_GRASS_B, nVar);
    // fatores de bioma da fonte CENTRAL (js/biomes.js) — mesmos limiares de antes
    const cls = Biomes.classifyAt(x, z);
    c.lerp(COL_SAND, cls.desertK);    // bioma deserto
    c.lerp(COL_FOREST, cls.forestK);  // bioma floresta
    if (h < 0.9) c.lerp(COL_SAND, THREE.MathUtils.smoothstep(0.9 - h, 0, 1.4));       // baixadas arenosas
    if (cls.beiraK) c.lerp(COL_DIRT, 0.8 * cls.beiraK);   // chão batido na beira da estrada e nas paradas
    // a serra da estrada e o Morro do Vagalume são morro verde: nem barranco, nem rocha, nem pico (js/biomes.js)
    const morro = heightAt.favela, talude = !!morro && morro.moldou(x, z), hPico = talude ? 0 : h - Estrada.serra(x, z);
    if (slope > 0.45 && !talude) c.lerp(COL_DIRT, THREE.MathUtils.smoothstep(slope, 0.45, 0.75)); // barranco
    if (slope > 0.7 && !talude) c.lerp(COL_ROCK, THREE.MathUtils.smoothstep(slope, 0.7, 1.05));   // rocha
    // a encosta não é lisa: manchas de mata, com a pedra e o barranco entre elas. No deserto não nasce mata
    if (slope > 0.42) {
      const mancha = simplex.noise(x * 0.035 + 9, z * 0.035 - 4) * 0.6 + simplex.noise(x * 0.11 - 20, z * 0.11 + 31) * 0.4;
      c.lerp(COL_MATA, THREE.MathUtils.smoothstep(mancha, -0.05, 0.15) * THREE.MathUtils.smoothstep(slope, 0.42, 0.65) * (1 - 0.6 * THREE.MathUtils.smoothstep(slope, 1.2, 1.8)) * (1 - cls.desertK) * (1 - cls.beiraK));
    }
    if (hPico > 17) c.lerp(COL_ROCK, THREE.MathUtils.smoothstep(hPico, 17, 26));               // topos rochosos
    if (hPico > 21) c.lerp(COL_SNOW, THREE.MathUtils.smoothstep(hPico, 21, 28));               // picos nevados
    // vulcão: basalto escuro cobre neve/rocha clara (casa com o modelo 3D)
    const dVol = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
    if (dVol < VOLCANO.r * 1.15)
      c.lerp(COL_BASALT, 0.9 * (1 - THREE.MathUtils.smoothstep(dVol, VOLCANO.r * 0.8, VOLCANO.r * 1.15)));
    // distrito urbano: base escura sob ruas/prédios (a geometria da rua cobre por
    // cima); canteiros verdes mantêm grama; borda esmaece de volta ao terreno
    const dCity = Math.hypot(x - CITY.x, z - CITY.z);
    if (dCity < CityLayout.GRASS_FADE1 + 4) {
      const cat = CityLayout.cityCategory(x, z);
      if (cat === 'green') { /* canteiro: mantém verde */ }
      else if (cat) c.lerp(COL_CITY_GROUND, 0.85);
      else {
        const k = 1 - THREE.MathUtils.smoothstep(dCity, CityLayout.CORE_RADIUS, CityLayout.GRASS_FADE1);
        c.lerp(COL_CITY_GROUND, 0.85 * k);
      }
    }
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const m = manchaNoChao(soloDetalhado(THREE, csmMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.0 }))), 'vSolo.xy');   // a luz dos postes da cidade (js/urbano.js)
  if (Estrada) noSeed(() => { criarLuzAssada(THREE, paradasDe(Estrada, heightAt).luzes).assar(g); receberLuzAssada(m, scene); });   // e a das lâmpadas das paradas: o terreiro do celeiro e das casas não tem pátio
  terrainMesh = new THREE.Mesh(g, m);
  terrainMesh.receiveShadow = true;
  terrainMesh.renderOrder = 0.9;   // último dos opacos, antes do céu: não colore o que grama e prédio tapam
  scene.add(terrainMesh);
}

/* ================== a estrada (js/estrada.js): pavimento e olhos de gato ================== */
noSeed(() => createEstrada({ THREE, CANNON, world, scene, csmMat, heightAt, pista: Estrada,
  // a poeira da beira é da cor do chão ao lado: o vértice do terreno mais perto
  corDoChao(x, z, out) {
    const n = CFG.TERRAIN_SEGS + 1, k = v => clamp(Math.round((v / CFG.WORLD_SIZE + 0.5) * (n - 1)), 0, n - 1);
    return out.fromBufferAttribute(terrainMesh.geometry.attributes.color, k(z) * n + k(x));
  } }));

/* ================== água: lagos nas bacias do terreno ================== */
const Water = createWater({ CFG, WATER_LEVEL, scene, sunDir });
// a parede invisível se explica: faixa no chão logo depois do limite e aviso ao encostar (js/borda.js)
const AvisoBorda = noSeed(() => { const f = faixaDaBorda(THREE, { lado: CFG.WORLD_SIZE, segs: CFG.TERRAIN_SEGS, heightAt }); scene.add(f); return criarAvisoDaBorda({ lado: CFG.WORLD_SIZE, faixa: f }); });

/* ================================================================
   GRAMA REATIVA — InstancedMesh em chunks que acompanham o player.
   Vento no vertex shader + dobra quando player/carro passam.
   ================================================================ */
/* Clareiras de grama sob as vagas de veículos: o array é preenchido DEPOIS
   (Structures ainda não existe aqui) e a grama refaz os chunks já criados.
   A criação da Grass NÃO pode mudar de lugar: ela consome o rand seedado e
   qualquer reordenação muda o layout do mundo inteiro pra mesma seed. */
const grassClearings = [];
const ChaoLimpo = criarChaoLimpo();   // idem: as pegadas das construções chegam com os obstáculos
const Grass = createGrass({ CFG, rand, TAU, heightAt, biomeAt, WATER_LEVEL, simplex, scene, sunDir, CITY, VOLCANO, clearings: grassClearings, cityGrassFactor: CityLayout.cityGrassFactor, canteiro: (x, z) => (CityLayout.cityCategory(x, z) === 'green' ? 0.14 : 0),
  worldSeed: ((window.__MP_init && window.__MP_init.worldSeed) >>> 0) || 424242, surfaceAt, chaoLimpo: ChaoLimpo,
  // celular: menos chunks re-preenchidos por frame. É só PACING — o conteúdo
  // de cada chunk é determinístico por (cx,cz) no RNG local da grama, então
  // QUANDO ele é preenchido não muda um byte do mundo.
  rebuildBudget: __mobile ? MOBILE_GRASS_REBUILD_BUDGET : undefined,
  emXR: () => XR.presenting });
await bootFase('terreno e grama');

/* ================================================================
   VEGETAÇÃO — árvores (2 LODs), pedras e flores, tudo InstancedMesh
   ================================================================ */
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

function paintGeometry(geo, color) {
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = color.r; arr[i * 3 + 1] = color.g; arr[i * 3 + 2] = color.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
const _c = new THREE.Color();

/* árvore "gota de goma": tronco + 3 esferas de copa, mescladas com vertex color */
function treeGeoHigh() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.2, 0.32, 2.8, 7, 1);
  trunk.translate(0, 1.4, 0);
  parts.push(paintGeometry(trunk, _c.setHex(0x6b4a2e)));
  const s1 = new THREE.SphereGeometry(1.95, 12, 9);  s1.scale(1, 0.92, 1);  s1.translate(0, 3.7, 0);
  parts.push(paintGeometry(s1, _c.setHex(0x4e8a35)));
  const s2 = new THREE.SphereGeometry(1.45, 11, 8);  s2.translate(0.55, 4.95, 0.25);
  parts.push(paintGeometry(s2, _c.setHex(0x5d9c3e)));
  const s3 = new THREE.SphereGeometry(1.05, 10, 7);  s3.translate(-0.45, 5.55, -0.2);
  parts.push(paintGeometry(s3, _c.setHex(0x6cab46)));
  return BufferGeometryUtils.mergeGeometries(parts);
}
function treeGeoLow() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.22, 0.34, 2.6, 5, 1);
  trunk.translate(0, 1.3, 0);
  parts.push(paintGeometry(trunk, _c.setHex(0x6b4a2e)));
  const crown = new THREE.SphereGeometry(2.1, 7, 5); crown.scale(1, 1.25, 1); crown.translate(0, 4.3, 0);
  parts.push(paintGeometry(crown, _c.setHex(0x558f39)));
  return BufferGeometryUtils.mergeGeometries(parts);
}

const treeMat = csmMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
const treeHiMesh = new THREE.InstancedMesh(treeGeoHigh(), treeMat, CFG.TREE_COUNT);
const treeLoMesh = new THREE.InstancedMesh(treeGeoLow(), treeMat, CFG.TREE_COUNT);
treeHiMesh.castShadow = treeHiMesh.receiveShadow = true;
treeLoMesh.castShadow = true;
treeHiMesh.frustumCulled = false; // a malha cobre o mapa todo; culling por instância não compensa
treeLoMesh.frustumCulled = false;
scene.add(treeHiMesh, treeLoMesh);

const Structures = createStructures({ clamp, rand, TAU, heightAt, slopeAt, platforms, WATER_LEVEL, CITY, scene, csmMat, paintGeometry, celular: __mobile, foguetesNaCaixa: FOGUETES_DA_CAIXA.solo,
  subirTextura: (tex, dados) => subirEmFaixas(renderer, tex, dados) });

// clareiras de grama: uma por vaga de veículo + o buggy do spawn (7.5, -6).
// O refill (Grass.refreshAll) roda no FIM do init: fillChunk consome o rand
// seedado e aqui ainda deslocaria o stream das árvores/vegetação.
grassClearings.push({ x: 7.5, z: -6, r: 4.5 },
  Structures.castle.clearing,
  ...Structures.towerClearings, // escada das torres de vigia: grama não atravessa degrau
  ...Structures.carSpots.map(s => ({ x: s.x, z: s.z, r: s.type === 'truck' ? 5.5 : 4.5 })));

/* paredes das construções também são sólidas pra física dos veículos —
   sem isso carro/caminhão atravessavam prédios, fortes e muros */
for (const b of Structures.walls) {
  if (b.noCollide || b.semCarro) continue;      // semCarro: veículo nenhum chega perto (js/favela.js)
  const hx = (b.x1 - b.x0) / 2, hy = (b.y1 - b.y0) / 2, hz = (b.z1 - b.z0) / 2;
  if (hx < 0.04 || hy < 0.04 || hz < 0.04) continue;
  const wb = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)) });
  wb.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
  wb.userData = {
    category: 'rigid',
    sourceId: b.city ? 'city-wall' : b.castle ? 'castle-wall' : 'wall',
    hardForVehicle: true,
  };
  if (!/^foundation-ramp/.test(b.part || '')) ehParede(wb);   // mureta baixa segura o para-choque; o aterro da rampa do castelo, não: por ele se sobe
  wb.updateAABB(); // CANNON calcula o AABB na criação (origem) e nunca mais — sem isto o broadphase não enxerga o corpo
  world.addBody(wb);
  if (b.castle) Structures.castle.registerPhysicsBody(world, wb);
  if (b.city) Structures.city.registerBody(wb); // destruição da cidade remove estes
}
/* ESCOMBROS: os colisores das ruínas só entram em Structures.walls no destroy(),
   depois deste loop — sem um corpo criado aqui o entulho barrava jogador e bala
   mas o CARRO ATRAVESSAVA. Os corpos nascem prontos (com updateAABB) e ficam
   FORA do mundo; a cidade os adiciona/remove junto com a troca de estado. */
for (const b of Structures.ruinWalls) {
  const hx = (b.x1 - b.x0) / 2, hy = (b.y1 - b.y0) / 2, hz = (b.z1 - b.z0) / 2;
  if (hx < 0.04 || hy < 0.04 || hz < 0.04) continue;
  const rb = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)) });
  rb.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
  rb.userData = { category: 'rigid', sourceId: 'city-ruin', hardForVehicle: true };
  ehParede(rb);
  rb.updateAABB(); // estático posicionado após o construtor: AABB ficaria na origem
  Structures.city.registerRuinBody(rb);
}
Structures.city.bindPhysics(world);

/* apoio físico do castelo para RaycastVehicle. O player/IA consulta
   groundAt(), mas as rodas só enxergam corpos CANNON: sem estas superfícies
   o terreno ondulado reaparecia por baixo do pátio e da rampa visual. */
for (const surface of Structures.castle.vehicleSurfaces) {
  const hx = (surface.x1 - surface.x0) / 2;
  const hy = surface.thickness / 2;
  let hz = (surface.z1 - surface.z0) / 2;
  const body = new CANNON.Body({ mass: 0 });

  if (surface.kind === 'ramp') {
    const centerZ = (surface.z0 + surface.z1) / 2;
    body.position.set((surface.x0 + surface.x1) / 2, 0, centerZ);
    const vertices = [];
    const indices = [];
    const nodes = [
      { z: surface.segments[0].z0, y: surface.segments[0].y0 },
      ...surface.segments.map(segment => ({ z: segment.z1, y: segment.y1 })),
    ];
    // Quatro vértices por nó: topo E/D e fundo E/D. A malha fechada não
    // deixa faces verticais internas que prendam o chassi entre segmentos.
    for (const node of nodes) {
      vertices.push(
        -hx, node.y, node.z - centerZ,
        hx, node.y, node.z - centerZ,
        -hx, node.y - surface.thickness, node.z - centerZ,
        hx, node.y - surface.thickness, node.z - centerZ,
      );
    }
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = i * 4, b = (i + 1) * 4;
      indices.push(
        a, b, b + 1, a, b + 1, a + 1,             // topo
        a + 3, b + 3, b + 2, a + 3, b + 2, a + 2, // fundo
        a, a + 2, b + 2, a, b + 2, b,             // lateral esquerda
        a + 1, b + 1, b + 3, a + 1, b + 3, a + 3, // lateral direita
      );
    }
    const last = (nodes.length - 1) * 4;
    indices.push(
      0, 1, 3, 0, 3, 2,                         // tampa interna
      last, last + 2, last + 3, last, last + 3, last + 1, // tampa externa
    );
    body.addShape(new CANNON.Trimesh(vertices, indices));
  } else {
    body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
    body.position.set(
      (surface.x0 + surface.x1) / 2,
      surface.topY - hy,
      (surface.z0 + surface.z1) / 2,
    );
  }

  body.userData = {
    category: 'structural',
    sourceId: 'castle-surface',
    castlePart: surface.castlePart,
    hardForVehicle: false,
  };
  body.updateAABB();
  world.addBody(body);
  Structures.castle.registerPhysicsBody(world, body);
}

/* lajes FÍSICAS do pavimento urbano: o asfalto/calçada visual fica ~0,1 m
   acima do terreno; sem corpo os veículos afundavam as rodas no visual.
   Registradas na cidade: somem na destruição junto com o pavimento visual. */
{
  const cx = CITY.x, cz = CITY.z, gy = heightAt(cx, cz);
  const SW = CityLayout.CITY_CONST.SIDEWALK_W;
  const registerSlab = body => {
    body.userData = { category: 'structural', sourceId: 'street-slab', hardForVehicle: false };
    body.updateAABB();
    world.addBody(body);
    Structures.city.registerBody(body);
  };
  for (const r of CityLayout.ROADS) {
    const hx = (r.x1 - r.x0) / 2 + SW, hz = (r.z1 - r.z0) / 2 + SW, hy = 0.45;
    const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)) });
    // topo = topo do asfalto (trimBox de 0.12 centrado em gy+0.08)
    b.position.set(cx + (r.x0 + r.x1) / 2, gy + 0.14 - hy, cz + (r.z0 + r.z1) / 2);
    registerSlab(b);
  }
  { // praça pavimentada (disco ao redor da torre)
    const b = new CANNON.Body({ mass: 0, shape: new CANNON.Cylinder(CityLayout.PLAZA.r, CityLayout.PLAZA.r, 0.9, 20) });
    b.position.set(cx, gy + 0.08 - 0.45, cz);
    registerSlab(b);
  }
}

/* OBSTÁCULOS COMO DADO PURO (js/obstaculos.js): árvores, pedras, cactos, a
   tenda e os POIs saem de sorteios PRÓPRIOS da semente — nada daqui consome
   o Math.random seedado. Os bots chamam a MESMA função em Node e enxergam as
   mesmas pedras e árvores (B7; paridade em test/paridade-semente/obstaculos-paridade.js).
   Este bloco só DESENHA e registra: quem muda obstáculo muda lá.
   `Structures.sites` aqui ainda são só as construções (os POIs entram no
   bloco assíncrono lá embaixo, quando o GLB chega). */
const Obstaculos = construirObstaculos({
  worldSeed: window.__MP_init && window.__MP_init.worldSeed,
  heightAt, slopeAt, biomeAt, noise: (x, z) => simplex.noise(x, z),
  WATER_LEVEL, CITY, VOLCANO, sitios: Structures.sites,
  WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT,
});
ChaoLimpo.lista.push(...Obstaculos.pegadas);
pintarTerreiros(terrainMesh.geometry, Obstaculos.pegadas, COL_DIRT);   // as bases militares
/* registra no `obstaclesNear` exatamente o que o Node vê, família por família */
function registrarObstaculos(sourceId) {
  for (const o of Obstaculos.solidos) {
    if (o.sourceId !== sourceId) continue;
    const meta = { category: o.category, sourceId };
    if (o.y1 !== undefined) { meta.y0 = o.y0; meta.y1 = o.y1; }
    if (o.corpo === false) meta.corpo = false;     // só bala (fatia da pedra)
    if (o.bala === false) meta.bala = false;       // só corpo (o círculo da pedra)
    if (o.malha) meta.malha = o.malha;             // a malha da pedra / do cacto
    if (o.pecas) meta.pecas = o.pecas;             // peças da malha (cacto: a união se sobrepõe)
    if (o.corpoAte !== undefined) meta.corpoAte = o.corpoAte;   // topo desenhado, só para o corpo
    if (o.som) meta.som = o.som;                   // o que a bala toca nela
    if (o.seixo) meta.seixo = true;                // pedra baixa: só a malha (a bala para, o pé pisa)
    addObstacle(o.x, o.z, o.r, meta);
  }
}

const treeSpots = []; // posições das árvores (LOD + minimapa)
{
  for (const a of Obstaculos.arvores) {
    /* de longe a árvore procedural fica no tronco PRINCIPAL do modelo que
       aparece de perto (sem isso o tronco pulava ~1 m aos 70 m); arbusto
       não tem árvore de longe (js/obstaculos.js, ARVORE.PRINCIPAL) */
    const pr = ARVORE.PRINCIPAL[a.modelo], troncos = troncosDaArvore(a);
    treeSpots.push({ x: a.x, y: a.y, z: a.z, s: a.s, rot: a.rot, tint: a.tint, variant: a.modelo,
      longe: pr >= 0 ? { x: troncos[pr].x, z: troncos[pr].z } : null });
    // o carro bate no TRONCO desenhado: um corpo por tronco, na fatia de baixo
    for (const t of troncos) {
      if (t.y0 > a.y - 1) continue;
      const lado = t.rMadeira * 0.85, chao = heightAt(t.x, t.z);
      const body = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(lado, 1.8, lado)) });
      body.position.set(t.x, chao + 1.8, t.z);
      body.userData = { category: 'rigid', sourceId: 'tree:' + treeSpots.length, hardForVehicle: true };
      body.updateAABB(); // idem paredes: AABB ficava na origem
      world.addBody(body);
    }
  }
  registrarObstaculos('tree');
}
await bootFase('construções e árvores');

/* re-balanceia LOD por distância (perto = detalhada, longe = barata) */
const TREE_LOD_DIST = 70;
const _dummy = new THREE.Object3D();
let treeVariantMeshes = null; // [InstancedMesh] quando os GLBs chegam
function rebucketTrees(px, pz) {
  let lo = 0;
  if (treeVariantMeshes) {
    const counts = treeVariantMeshes.map(() => 0);
    for (const t of treeSpots) {
      _dummy.position.set(t.x, t.y - 0.15, t.z);
      _dummy.rotation.set(0, t.rot, 0);
      _dummy.scale.setScalar(t.s);
      _dummy.updateMatrix();
      const d = Math.hypot(t.x - px, t.z - pz);
      if (d < TREE_LOD_DIST) {
        const m = treeVariantMeshes[t.variant || 0];
        m.setColorAt(counts[t.variant || 0], _c.setHex(t.tint));
        m.setMatrixAt(counts[t.variant || 0]++, _dummy.matrix);
      } else if (d < CFG.VIEW_DIST && t.longe) {
        _dummy.position.set(t.longe.x, heightAt(t.longe.x, t.longe.z) - 0.15, t.longe.z);
        _dummy.updateMatrix();
        treeLoMesh.setColorAt(lo, _c.setHex(t.tint)); treeLoMesh.setMatrixAt(lo++, _dummy.matrix);
      }
    }
    treeVariantMeshes.forEach((m, i) => {
      m.count = counts[i];
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
  } else {
    let hi = 0;
    for (const t of treeSpots) {
      _dummy.position.set(t.x, t.y - 0.15, t.z);
      _dummy.rotation.set(0, t.rot, 0);
      _dummy.scale.setScalar(t.s);
      _dummy.updateMatrix();
      const d = Math.hypot(t.x - px, t.z - pz);
      if (d < TREE_LOD_DIST) { treeHiMesh.setColorAt(hi, _c.setHex(t.tint)); treeHiMesh.setMatrixAt(hi++, _dummy.matrix); }
      else if (d < CFG.VIEW_DIST) { treeLoMesh.setColorAt(lo, _c.setHex(t.tint)); treeLoMesh.setMatrixAt(lo++, _dummy.matrix); }
    }
    treeHiMesh.count = hi;
    treeHiMesh.instanceMatrix.needsUpdate = true;
    if (treeHiMesh.instanceColor) treeHiMesh.instanceColor.needsUpdate = true;
  }
  treeLoMesh.count = lo;
  treeLoMesh.instanceMatrix.needsUpdate = true;
  if (treeLoMesh.instanceColor) treeLoMesh.instanceColor.needsUpdate = true;
}

/* ---- cenário 3D dos assets: árvores reais instanciadas + pontos de interesse ---- */
const Scenery = createScenery();
(async () => {
  try {
    // três famílias de árvore (a "assets" é um bosquete inteiro por instância)
    const geos = await Promise.all([
      Scenery.bakedGeometry('/assets/models/Cenários/giant_low_poly_tree.glb', { height: 12 }),
      Scenery.bakedGeometry('/assets/models/Cenários/low_poly_tree_with_twisting_branches.glb', { height: 8.5 }),
      Scenery.bakedGeometry('/assets/models/Cenários/low_poly__tree_assets.glb', { height: 7 }),
      Scenery.bakedGeometry('/assets/models/Cenários/low_poly_tree_log_and_stump.glb', { height: 1.3 }),
    ]);
    treeVariantMeshes = geos.map(g => {
      const m = new THREE.InstancedMesh(g, treeMat, CFG.TREE_COUNT);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      scene.add(m);
      return m;
    });
    treeHiMesh.count = 0;
    treeHiMesh.visible = false;
    // qual modelo cada árvore usa (e a escala dele) é dado: js/obstaculos.js
    rebucketTrees(player.pos.x, player.pos.z);
  } catch (err) { console.error('Árvores GLB falharam — mantendo procedurais:', err); }
})();

const barrisQA = [];    // QA: os barris desenhados (test/malha-desenhada/cacto-colisor.js)
/* pontos de interesse novos: MERCADO na beira da cidade, REFÚGIO NA ÁRVORE na
   floresta e barris espalhados — com colisão (player + veículos) e, por serem
   sites, os baús do Battle Royale nascem neles automaticamente.
   A PLANTA (onde fica cada um, o giro, os barris) é de js/obstaculos.js
   (`Obstaculos.pois`): o MESMO sorteio próprio de sempre (semente ^ 0xBEEF),
   agora calculado na hora, síncrono — é assim que os bots sabem deles e que as
   árvores já nascem fora deles. Aqui só chega o GLB (assíncrono, cada cliente
   no seu tempo, por isso nada disto pode sortear no stream global). O colisor
   e o sítio usam a medida REAL do GLB; o Node usa o espelho PROPS — se o
   arquivo mudar, test/paridade-semente/obstaculos-paridade.js acusa. */
(async () => {
  const P = Obstaculos.pois;
  /* os triângulos desenhados do modelo, no eixo dele: as matrizes são tiradas AGORA, com a raiz ainda na origem, e os
     vértices saem aos poucos (o gerador só roda depois de a raiz ir para o lugar) */
  const triangulosDe = raiz => {
    raiz.updateMatrixWorld(true);
    const pecas = [];
    raiz.traverse(o => { if (o.isMesh) pecas.push([o.geometry.index, o.geometry.attributes.position, o.matrixWorld.clone()]); });
    return (function* () {
      const out = [], v = new THREE.Vector3();
      for (const [index, position, M] of pecas) {
        const n = index ? index.count : position.count, pos = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { if (i % 3000 === 2999) yield; v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(M).toArray(pos, i * 3); }
        out.push({ pos });
      }
      return out;
    })();
  };
  /* `forma`: { shape, x, y, z } do corpo do carro, no eixo do modelo; `desce`: quanto da base do modelo fica enterrado */
  const placeProp = (p, { x, z, ry }, sourceId, forma, desce = 0) => {
    const chao = heightAt(x, z), base = chao - desce, c = Math.cos(ry), s = Math.sin(ry);
    /* não chove debaixo do telhado dele (js/cover.js); meio metro acima do chão dali, que é encosta. A conta sai aos poucos,
       depois do quadro em que o modelo chega: com ela, o do refúgio na árvore passava de 0,35 s num processador 4× mais lento */
    const tris = triangulosDe(p.root), livre = (lx, lz) => heightAt(x + lx * c + lz * s, z - lx * s + lz * c) - base + 0.5;
    aosPoucos((function* () { return yield* plantaEmFatias(yield* tris, { livre }); })())
      .then(planta => Cover.addRoofMask({ x, z, y: base, ry, sourceId: 'poi', ...planta }))
      .catch(err => console.error('telhado do ' + sourceId + ' falhou — chove debaixo dele:', err));
    p.root.position.set(x, base, z);
    p.root.rotation.y = ry;
    scene.add(p.root);
    const body = new CANNON.Body({ mass: 0, shape: forma.shape });
    body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), ry);
    body.position.set(x, chao, z);
    body.position.vadd(body.quaternion.vmult(new CANNON.Vec3(forma.x, forma.y, forma.z)), body.position);
    body.userData = { category: 'rigid', sourceId: 'structure', hardForVehicle: true };
    body.updateAABB();
    world.addBody(body);
    registrarObstaculos(sourceId);   // corpo e bala: a medida do desenho (js/obstaculos.js)
    Structures.sites.push(sitioDoProp(x, z, Math.max(p.size.x, p.size.z) / 2, sourceId));
  };
  try {
    const mercado = await Scenery.prop('/assets/models/Cenários/mercado.glb', { height: 7 });
    /* o lugar é uma encosta: caixote e pote soltos descem cada um até a areia, e o estrado ganha base de pedra (js/mercado.js) */
    const assento = assentamento(P.mercado, heightAt);
    mercado.root.traverse(o => { if (!o.isMesh) return; const pos = o.geometry.attributes.position; assentarVertices(pos.array, assento); pos.needsUpdate = true; o.geometry.computeBoundingSphere(); o.geometry.boundingBox = null; });
    mercado.root.add(noSeed(() => new THREE.Mesh(baseDoMercado(assento).map(([x0, x1, y0, y1, z0, z1]) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)).reduce((a, b) => BufferGeometryUtils.mergeGeometries([a, b])),
      csmMat(new THREE.MeshStandardMaterial({ color: 0x8b857a, roughness: 0.95 })))));
    const [bx0, bx1, by0, , bz0, bz1] = baseDoMercado(assento)[0];
    placeProp(mercado, P.mercado, 'mercado', { shape: new CANNON.Box(new CANNON.Vec3((bx1 - bx0) / 2, (7 - by0) / 2, (bz1 - bz0) / 2)), x: (bx0 + bx1) / 2, y: (7 + by0) / 2, z: (bz0 + bz1) / 2 });

    // refúgio na árvore: o primeiro canto de floresta plano que a planta achou
    if (P.refugio) {
      const casa = await Scenery.prop('/assets/models/Cenários/low_poly_tree_house.glb', { height: 13 });
      const { corpo: [cx, cz, cr], topo, afunda } = PROPS.refugio;
      placeProp(casa, P.refugio, 'refúgio', { shape: new CANNON.Cylinder(cr, cr, topo, 10), x: cx, y: topo / 2, z: cz }, afunda);
    }

    // barris de madeira: cobertura leve perto dos POIs novos (sem refúgio, os
    // 3 dele não existem — antes caíam em cima do acampamento inicial)
    const barril = await Scenery.prop('/assets/models/Cenários/wooden_barrel.glb', { height: 1.05 });
    const BARRIL_R = 0.42, BARRIL_H = 1.05;
    for (const { x: bx, z: bz, ry } of P.barris) {
      const by = heightAt(bx, bz);
      const b = barril.root.clone(true);
      b.position.set(bx, by, bz);
      b.rotation.y = ry;
      scene.add(b);
      barrisQA.push(b);
      // ...e o CARRO também não: sem corpo CANNON o barril era decoração
      // atravessável (só o cacto é "vegetação macia" de propósito).
      const body = new CANNON.Body({ mass: 0,
        shape: new CANNON.Cylinder(BARRIL_R, BARRIL_R, BARRIL_H, 10) });
      body.position.set(bx, by + BARRIL_H / 2, bz);
      body.userData = { category: 'rigid', sourceId: 'barrel', hardForVehicle: true };
      body.updateAABB(); // estático posicionado após o construtor: AABB ficaria na origem
      world.addBody(body);
    }
    registrarObstaculos('barrel'); // player e bala não atravessam
  } catch (err) { console.error('POIs GLB falharam — mundo segue como era:', err); }
})();

/* pedras: icosaedro deformado, flat shading estilizado */
const SEIXO_GRUPO = 64, SEIXO_MASCARA = 128;   // 128: grupo de corpo nenhum (o raio da roda tem máscara cheia)
const RODA_NA_PEDRA = { raio: 0.25, rampa: 1 };   // raio da roda do perfil (as rodas vão de 0,21 a 0,48 m) e a subida mais íngreme, 45°
{
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _v1.fromBufferAttribute(p, i);
    const n = 1 + simplex.noise(_v1.x * 1.7 + 9, _v1.y * 1.7 - 4 + _v1.z) * 0.28;
    p.setXYZ(i, _v1.x * n, _v1.y * n * 0.78, _v1.z * n);
  }
  g.computeVertexNormals();
  const m = csmMat(new THREE.MeshStandardMaterial({ color: 0x8d929c, roughness: 0.95, metalness: 0.02, flatShading: true }));
  const rocks = new THREE.InstancedMesh(g, m, CFG.ROCK_COUNT);
  rocks.castShadow = rocks.receiveShadow = true;
  rocks.frustumCulled = false;
  // onde, tamanho e giro: js/obstaculos.js; só a partir de s > 1,1 viram colisor
  let placed = 0;
  for (const r of Obstaculos.pedras) {
    _dummy.position.set(r.x, r.y, r.z);
    _dummy.rotation.set(r.rX, r.rY, r.rZ);
    _dummy.scale.set(r.s * r.scX, r.s, r.s * r.scZ);
    _dummy.updateMatrix();
    rocks.setMatrixAt(placed++, _dummy.matrix);
    if (r.solida) {
      const body = new CANNON.Body({ mass: 0, shape: new CANNON.Sphere(r.s * 0.75) });
      body.position.set(r.x, r.y + r.s * 0.2, r.z);
      body.userData = { category: 'rigid', sourceId: 'rock:' + placed, hardForVehicle: true };
      body.updateAABB(); // idem paredes: AABB ficava na origem
      world.addBody(body);
    }
  }
  /* a pedra BAIXA (js/obstaculos.js, `seixo`): o pé PISA nela (a superfície de cima vai para os
     pisos do `groundAt`, como a rocha do vulcão) e a RODA sobe nela — só a roda: o corpo dela não
     entra na colisão de ninguém (grupo/máscara que nenhum corpo tem), mas o raio da suspensão
     (máscara cheia) a acha. Sem isso a roda afundava até 0,6 m na pedra desenhada */
  platforms.push(...Obstaculos.pisosDasPedras);
  for (const o of Obstaculos.solidos) {
    if (!o.seixo || o.y1 < heightAt(o.x, o.z) + 0.04) continue;   // enterrada: a roda nem chega nela
    // a roda sente a pedra pelo perfil de uma roda redonda (js/obstaculos.js `perfilDaRoda`), num heightfield como o do relevo
    const P = perfilDaRoda({ tris: o.malha, ymin: o.y0, ymax: o.y1 }, { ...RODA_NA_PEDRA, passo: o.passoDaRoda }), fundo = o.y0 - 0.5, data = [];
    let topo = fundo;
    for (let i = 0; i < P.nz; i++) {
      data.push([]);
      for (let j = 0; j < P.nx; j++) { const y = Math.max(fundo, P.alturas[i * P.nx + j]); data[i].push(y); topo = Math.max(topo, y); }
    }
    const body = new CANNON.Body({ mass: 0, collisionFilterGroup: SEIXO_GRUPO, collisionFilterMask: SEIXO_MASCARA });
    const forma = acertarCaixaDaCelula(new CANNON.Heightfield(data, { elementSize: P.passo }));
    /* a caixa do heightfield no cannon-es é o ESPAÇO INTEIRO (@TODO dele): cada raio do mundo, de
       toda roda de todo carro, abria as 116 pedras (+0,7 a 1,7 ms por passo da física, medido). A dela */
    forma.calculateWorldAABB = (pos, quat, min, max) => {
      min.set(P.x0, fundo, P.z0); max.set(P.x0 + (P.nx - 1) * P.passo, topo, P.z0 + (P.nz - 1) * P.passo);
    };
    body.addShape(forma);
    body.quaternion.set(-0.5, -0.5, -0.5, 0.5);   // os eixos do heightfield do relevo: data[i][j] em (x0 + j·passo, z0 + i·passo)
    body.position.set(P.x0, 0, P.z0);
    body.userData = { category: 'rigid', sourceId: o.sourceId === 'rock' ? 'rock-seixo' : o.sourceId, duro: true };
    body.updateAABB();
    world.addBody(body);
  }
  registrarObstaculos('rock');
  registrarObstaculos('pe-da-rampa');   // o aterro do pé da rampa do castelo
  registrarObstaculos('telhado');       // cabanas e torres de vigia (só bala)
  registrarObstaculos('pista');         // guarda-corpo, placas, postes e telhados da estrada (só bala)
  registrarObstaculos('pista-corpo');   // poste e linha do guarda-corpo (só corpo)
  rocks.count = placed;
  scene.add(rocks);
}

/* flores: cruz de 2 quads, cores vivas pro bloom dar um brilho sutil */
{
  const q1 = new THREE.PlaneGeometry(0.22, 0.22); q1.translate(0, 0.11, 0);
  const q2 = q1.clone(); q2.rotateY(Math.PI / 2);
  const g = BufferGeometryUtils.mergeGeometries([q1, q2]);
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7, emissiveIntensity: 0.25 });
  const flowers = new THREE.InstancedMesh(g, m, CFG.FLOWER_COUNT);
  flowers.frustumCulled = false;
  const palette = [0xfff3c4, 0xffd24d, 0xff7e5f, 0xc98bff, 0xff9ad5, 0xfdfdfd];
  const lim = CFG.WORLD_SIZE * 0.45;
  let placed = 0, tries = 0;
  while (placed < CFG.FLOWER_COUNT && tries++ < CFG.FLOWER_COUNT * 8) {
    const x = rand(-lim, lim), z = rand(-lim, lim);
    // quem decide é o relevo de antes do morro: a sorte dos bichos e inimigos vem depois desta
    if (slopeAt(x, z, heightAt.antesDaFavela) > 0.4 || heightAt.antesDaFavela(x, z) < 0.9) continue;
    const y = heightAt(x, z);
    if (biomeAt(x, z) < -0.12) continue; // sem flores no deserto
    if (simplex.noise(x * 0.01 - 200, z * 0.01 + 140) < 0.18) continue; // em manchas
    const isExcluded = (CITY && Math.hypot(x - CITY.x, z - CITY.z) < 92) ||
                       (VOLCANO && Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r) ||
                       Structures.castle.excludesDecoration(x, z) ||
                       heightAt.favela.dentro(x, z, 2) || Estrada.dentro(x, z, 0.4) || Estrada.semMato(x, z) ||   // nem no asfalto
                       ChaoLimpo.toca(x, z, 0.3);                              // nem dentro de casa
    const rot = rand(TAU);
    const scaleRand = rand(0.7, 1.5);
    const scale = isExcluded ? 0.0001 : scaleRand;
    _dummy.position.set(x, isExcluded ? -100 : y, z);
    _dummy.rotation.set(0, rot, 0);
    _dummy.scale.setScalar(scale);
    _dummy.updateMatrix();
    flowers.setMatrixAt(placed, _dummy.matrix);
    flowers.setColorAt(placed, _c.setHex(palette[(Math.random() * palette.length) | 0]));
    placed++;
  }
  flowers.count = placed;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  scene.add(flowers);
}

/* cactos saguaro no deserto */
let cactiMesh = null;   // QA: a malha que se VÊ (test/malha-desenhada/cacto-colisor.js)
{
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.18, 0.23, 2.4, 9);
  trunk.translate(0, 1.2, 0);
  parts.push(paintGeometry(trunk, _c.setHex(0x3f7d46)));
  const cap = new THREE.SphereGeometry(0.18, 9, 6);
  cap.translate(0, 2.4, 0);
  parts.push(paintGeometry(cap, _c.setHex(0x4a8c50)));
  const a1h = new THREE.CylinderGeometry(0.1, 0.1, 0.5, 7); a1h.rotateZ(Math.PI / 2); a1h.translate(0.34, 1.15, 0);
  parts.push(paintGeometry(a1h, _c.setHex(0x3f7d46)));
  const a1v = new THREE.CylinderGeometry(0.1, 0.1, 0.85, 7); a1v.translate(0.56, 1.6, 0);
  parts.push(paintGeometry(a1v, _c.setHex(0x4a8c50)));
  const a2h = new THREE.CylinderGeometry(0.09, 0.09, 0.4, 7); a2h.rotateZ(Math.PI / 2); a2h.translate(-0.3, 1.55, 0);
  parts.push(paintGeometry(a2h, _c.setHex(0x3f7d46)));
  const a2v = new THREE.CylinderGeometry(0.09, 0.09, 0.6, 7); a2v.translate(-0.47, 1.88, 0);
  parts.push(paintGeometry(a2v, _c.setHex(0x4a8c50)));
  const geo = BufferGeometryUtils.mergeGeometries(parts);
  const m = csmMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  const cacti = new THREE.InstancedMesh(geo, m, VEGETACAO.CACTOS_MAX);
  cacti.castShadow = true;
  cacti.frustumCulled = false;
  let nCac = 0;
  for (const c of Obstaculos.cactos) {
    _dummy.position.set(c.x, c.y, c.z);
    _dummy.rotation.set(0, c.rY, c.rZ);
    _dummy.scale.setScalar(c.s);
    _dummy.updateMatrix();
    cacti.setMatrixAt(nCac++, _dummy.matrix);
  }
  // MATRIZ DE COLISÃO: cacto é "vegetação macia" — bloqueia o PLAYER
  // (círculo) e a bala, mas NÃO tem corpo Cannon: carro passa (comportamento
  // intencional, documentado; grama/flor = decorativo puro, nada colide)
  registrarObstaculos('cactus');
  cacti.count = nCac;
  cactiMesh = cacti;
  scene.add(cacti);
}

/* Quem lê posição ou giro DA VISTA lê daqui, não de `camera`: em XR a câmera é
   filha do rig e `camera.position` vale uns (0; 1,6; 0) no mapa inteiro. Som,
   chuva, neve, estrelas e granada nasciam na origem do mundo (js/xr/xrolho.js). */
const olhoMundo = criarOlhoDoMundo({ THREE, camera, presente: () => XR.presenting });
const FX = createFX({ rand, _v1, scene, camera: olhoMundo });

/* ================== HUD: helpers ================== */
const $ = id => document.getElementById(id);
const ui = {
  hud: $('hud'), crosshair: $('crosshair'), hitmarker: $('hitmarker'),
  healthFill: $('healthFill'), ammoMag: $('ammoMag'), ammoReserve: $('ammoReserve'),
  damageFlash: $('damageFlash'), healLow: $('healLow'), killfeed: $('killfeed'),
  prompt: $('prompt'), centerMsg: $('centerMsg'), speedo: $('speedo'), speedVal: $('speedVal'),
  ammoWrap: $('ammoWrap'), overlay: $('overlay'), fps: $('fps'), minimap: $('minimap'),
  weaponName: $('weaponName'), slots: $('slots'), scoreVal: $('scoreVal'), killsVal: $('killsVal'),
  nadeCount: $('nadeCount'), medCount: $('medCount'), invNade: $('invNade'), invMed: $('invMed'),
  bossWrap: $('bossWrap'), bossFill: $('bossFill'), bossName: $('bossName'), itensGanhos: $('itensGanhos'), dmgDir: $('dmgDir'), banner: $('banner'),
  scope: $('scope'), waterTint: $('waterTint'), healFx: $('healFx'), armorFill: $('armorFill'),
  missionText: $('missionText'), meatCount: $('meatCount'), invPanel: $('invPanel'), invList: $('invList'), deathScreen: $('deathScreen'),
  deathSub: $('deathSub'), deathBtns: $('deathBtns'), btnAssistir: $('btnAssistir'),
};
/* no computador e no celular os avisos esperam a vez (js/avisosdetela.js); no headset, js/xr/xravisos.js */
const Tela = criarAvisosDeTela({ banner: ui.banner, centro: ui.centerMsg, itens: ui.itensGanhos,
  aoMostrar: (m, ms) => { if (!XR.presenting) calarPassos(ms); } });
function showBanner(html, dur = 3500, regra = null) {
  Tela.banner(html, dur, regra);
  if (state.started && !BOAS_VINDAS.test(html)) avisoVR(html, Math.max(dur, 2500), { nivel: NIVEL.EVENTO, ...regra });
}
/* o que entrou na bolsa: linha própria, somada */
function ganhar(lista) {
  Tela.ganhar(lista);
  if (XR.presenting) Avisos.dizer(textoVR(lista.map(([, n, diz]) => diz(n)).join(' · ')), 900);
}
/* { titulo, sub, cor, prio }: o aviso de prêmio, de missão e de chefe. A segunda
   linha do headset leva 26 letras: entra o que couber, na ordem */
function avisar(a) {
  Tela.avisar(a);
  const curto = (a.sub || '').split(' · ').reduce((s, p) => (!s ? p : s.length + p.length < 24 ? `${s} · ${p}` : s), '');
  avisoVR(curto ? `${a.titulo}<small>${curto}</small>` : a.titulo, 4200, { nivel: a.prio === 'perigo' ? NIVEL.PERIGO : a.prio === 'nota' ? NIVEL.NOTA : NIVEL.EVENTO, canal: a.canal, vale: a.vale });
}
/* tira ESTE banner antes da hora (js/eventos.js: o que ele diz deixou de valer);
   se outra mensagem já tomou o lugar, não mexe nela */
function calarBanner(html) {
  Tela.calar(html);
  if (XR.presenting) { const a = XRHud.estado().aviso; if (a && a.visivel && a.texto === textoVR(html)) XRHud.mensagem(' ', 1); }
}
const BOAS_VINDAS = /^CALL OF AI/;   // em VR esse instante é dos primeiros passos
/* a mensagem do jogo tira a dica da tela; ela volta quando a mensagem acabar */
const calarPassos = ms => { if (state.started) Passos.calar(ms); };
/* O MESMO AVISO DO DOM, DENTRO DO MUNDO e na língua do Touch. Banner, dica do BR
   ("na nave", "caindo"), fim de partida: nada disso existia no headset. */
let _avisoVRChave = '', _avisoVREm = -1e9;
function avisoVR(html, ms = 3500, regra = undefined) {
  if (!XR.presenting) return false;
  const txt = textoVR(html), chave = chaveDoAviso(txt), agora = performance.now();
  // o perigo que volta (a segunda granada do chefe, 6 s depois) é dito de novo
  if (!txt || (chave === _avisoVRChave && agora - _avisoVREm < (regra && regra.nivel === NIVEL.PERIGO ? 3000 : 12000))) return false;
  _avisoVRChave = chave; _avisoVREm = agora;
  calarPassos(ms);
  Avisos.dizer(txt, ms, regra);
  return true;
}

/* camada de tela do game feel: DOM/CSS/FX próprios (index.html e style.css
   não são desta rodada) — ver js/hitfeel.js */
const XRGolpe = createXrGolpe({ THREE, scene, camera, olho: olhoMundo, conforto: XR.conforto, noSeed });
const golpeXR = () => (XR.presenting ? XRGolpe : null);   // acerto, número e direção do dano no mundo
const HitFeel = createHitFeel({ ui, SFX, FX, camera, xr: golpeXR });
/* aceita sabor ('hit' | 'head' | 'kill') e o booleano antigo (compat) */
/* quem joga sem cabo também vira medida (js/xr/xrdiario.js) */
const DiarioVR = createXrDiario({
  enviar: d => navigator.sendBeacon?.('/diag/vr', JSON.stringify(d)),
  contexto: () => ({ online: !!window.__MP_active, dir: state.driving ? 1 : 0, voo: state.flying ? 1 : 0, vida: Math.round(player.health),
    modo: XR.altura.modo, aj: Math.round(XR.altura.ajuste * 100) }),
});
window.addEventListener('pagehide', () => DiarioVR.fechar(performance.now(), true));
function showHitmarker(flavor) {
  const sabor = flavor === true ? 'kill' : flavor === false || !flavor ? 'hit' : flavor;
  HitFeel.hitmarker(sabor);
  DiarioVR.acerto(performance.now());
  // o tato conta a MESMA história que a tela: hit < head < kill
  XRTato.emitir('acerto', { sabor, mao: 'right' });
}
let abateNaLinha = null;
/* "deixou munição" na linha do abate DESTE instante (item da pista e do baú não têm abate).
   Elemento próprio: no celular quem encolhe é o nome, nunca o que ele deixou (style.css, `.kf`) */
function anotarAbate(txt) { if (abateNaLinha) abateNaLinha.append(Object.assign(document.createElement('span'), { className: 'deixou', textContent: ' · ' + txt })); }
function addKillFeed(html) {
  const div = abateNaLinha = document.createElement('div');
  queueMicrotask(() => { abateNaLinha = null; });
  div.className = 'kf';
  div.innerHTML = `<span class="quem">${html.replace('<b>Você</b> ▸ ', '<span class="eu">$&</span>').replace('<b>· na cabeça', '<b class="cabeca">· na cabeça')}</span>`;
  ui.killfeed.prepend(div);
  while (ui.killfeed.children.length > 5) ui.killfeed.lastChild.remove();
  setTimeout(() => { div.style.opacity = '0'; }, 3600);
  setTimeout(() => div.remove(), 4400);
}
let flashT = 0;
function damageFlash(strength = 1) {
  flashT = Math.max(flashT, 0.5 * strength);
}
/* `regra`: { canal, vale, validade }, a mesma nos dois donos de aviso */
function centerMsg(text, dur = 1800, regra = undefined) {
  Tela.centro(text, dur, regra);
  if (!XR.presenting) return;
  /* MENSAGEM DO JOGO MANDA. Os primeiros passos usam o mesmo painel, e
     `XRHud.mensagem` SUBSTITUI o texto: uma dica em cima de "⚠ MÍSSEIS SE
     APROXIMANDO DA CIDADE" apagaria o aviso que decide se o jogador sai da
     cidade a tempo. A dica se cala pelo tempo da mensagem inteira. */
  if (!textoVR(text)) return;   // só fala de mouse: no headset não existe
  calarPassos(dur);
  /* O MESMO AVISO DENTRO DO MUNDO. A sessão `immersive-vr` sem `dom-overlay`
     não desenha DOM: sem esta linha "⚠ MÍSSEIS SE APROXIMANDO DA CIDADE"
     simplesmente não existe no headset, e quem está de costas para a cidade
     não recebe sinal nenhum. `XRHud` é declarado bem mais abaixo, mas o ramo
     só é avaliado com sessão viva — muito depois do módulo terminar. */
  Avisos.dizer(textoVR(text), dur, regra);
}

/* números de dano flutuantes (pool de divs) */
const DmgNums = createDmgNums({ rand, _v1, camera, xr: golpeXR });

/* ================================================================
   ARMA EM PRIMEIRA PESSOA — modelo procedural + sway/bob/ADS/recoil
   ================================================================ */
scene.add(camera); // necessário p/ renderizar filhos da câmera (a arma)

const { weaponRoot, weaponKick, arsenal, knuckleMat } = createWeapons({ camera });
const WeaponRig = createWeaponRig({ arsenal, camera, weaponRoot });
/* os estojos: uma malha instanciada por tipo, na cena desde o boot e aquecidas no menu (o
   primeiro tiro da partida não liga programa) */
for (const m of WeaponRig.estojos()) { scene.add(m); prewarm.schedule(m); }
/* como se põe na mão a arma `i`, na língua do controle em uso: quem chama escrevia
   "tecla 4" até no celular */
const comoEquipar = i => ({ toque: 'toque no cartão da arma', quest: 'B: trocar de arma' })[aparelhoEmUso()] || `tecla ${i + 1} para equipar`;
/* `de` = de onde ela veio ("segredo: ...") */
function unlockWeapon(i, de) {
  if (liberarArma(i)) showBanner(`${arsenal[i].name} DESBLOQUEADA<small>${de ? `${de} · ` : ''}${comoEquipar(i)}</small>`, 4200);
}
/* destranca sem falar: quem chama põe a arma no próprio aviso. '' = já estava aberta */
function liberarArma(i) {
  if (!arsenal[i].locked) return '';
  arsenal[i].locked = false;
  SFX.unlock();
  updateSlotsHUD();
  return __mobile ? arsenal[i].name : `${arsenal[i].name} · ${comoEquipar(i)}`;
}
let gun = arsenal[0];
gun.group.visible = true;
let switchAnim = 1; // 0 = arma abaixada, 1 = pronta
const Gatilho = HitCore.criarGatilho();   // o aperto da semiautomática que chega antes da hora

/* flash do cano: compartilhado, reanexado à arma ativa */
const muzzle = new THREE.Group();
const muzzleMatFlash = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
{
  const q = new THREE.PlaneGeometry(0.34, 0.34);
  const f1 = new THREE.Mesh(q, muzzleMatFlash);
  const f2 = new THREE.Mesh(q, muzzleMatFlash); f2.rotation.y = Math.PI / 2;
  const f3 = new THREE.Mesh(q, muzzleMatFlash); f3.rotation.x = Math.PI / 2;
  for (const f of [f1, f2, f3]) f.userData.weaponFx = true; // FX transparente: não conta como corpo da arma
  muzzle.add(f1, f2, f3);
}
/* O CLARÃO MORA NA CENA, NÃO NA ARMA. Filho do cano, a luz deixava de ser
   CONTADA sempre que a arma sumia — pulo da nave, carro, helicóptero,
   luneta, cinemática da cidade — e a contagem de luzes entra na chave do
   programa WebGL: cada troca relinkava todo material visível (medido: 13–17
   programas, ~200 ms de quadro por troca). Na cena ela conta sempre; no
   quadro do disparo vai para a boca, e com a arma escondida fica em 0. */
const muzzleLight = new THREE.PointLight(0xffc274, 0, 11, 2.2);
scene.add(muzzleLight);
/* está DESENHADO: visível ele e todos os pais, até a cena */
function naCenaVisivel(o) {
  for (; o; o = o.parent) { if (!o.visible) return false; if (o === scene) return true; }
  return false;
}
gun.muzzleAnchor.add(muzzle);
let muzzleT = 0;
function muzzleFlash(scale = 1) {
  muzzleT = 0.05;
  muzzle.rotation.z = rand(TAU);
  muzzle.scale.setScalar(rand(0.8, 1.35) * scale);
}

/* a lista do computador, só com as armas que o jogador TEM (no celular é o cartão da
   arma, js/touchcontrols.js) */
function updateSlotsHUD() {
  ui.slots.innerHTML = arsenal.map((w, i) => (w.locked ? ''
    : `<div class="slot${w === gun ? ' active' : ''}"><b>${i + 1}</b>${w.name}</div>`)).join('');
}
function switchWeapon(idx) {
  if (arsenal[idx] === gun || state.driving) return;
  if (arsenal[idx].locked) { centerMsg('Arma trancada — encontre-a explorando o mundo', 1400, { canal: BOTAO }); return; }
  gun.reloading = false; // troca cancela recarga
  Gatilho.soltar();      // e o aperto guardado da arma de antes
  gun.group.visible = false;
  gun = arsenal[idx];
  gun.group.visible = true;
  gun.muzzleAnchor.add(muzzle);
  switchAnim = 0;
  SFX.switchW();
  updateAmmoHUD();
  updateSlotsHUD();
}
weaponRoot.position.copy(gun.hipV);

/* ================== controles / input ================== */
const controls = new PointerLockControls(camera, document.body);

const state = {
  started: false, pointerLocked: false, lockFailed: false,
  driving: false, flying: false, gameTime: 0,
  cinematic: false, // destruição da cidade: timeline assume a câmera/input
};
/* ================================================================
   PAUSA TEM UM ESCRITOR SÓ: setPaused.

   Era convenção — e convenção não segura ninguém: o valor cru era
   escrito direto em vários lugares (os próprios testes faziam isso).
   Escrever `state.paused` sem passar pelo setPaused troca o valor sem
   mexer no #overlay nem no Touch.setPlaying, e no CELULAR isso deixa o
   jogador SEM SAÍDA: não existe ESC, o único jeito de pausar é o botão
   de toque, que some junto com `html.playing`.

   O valor real mora aqui fora; a propriedade é um acessor que DELEGA a
   escrita crua pro único escritor. Assim a dessincronia deixa de ser
   possível — quem insistir no caminho antigo recebe o comportamento
   correto e um aviso no console.
   ================================================================ */
let __paused = true;
Object.defineProperty(state, 'paused', {
  enumerable: true,
  get() { return __paused; },
  set(v) {
    console.warn('[menu] state.paused escrito direto — delegado a setPaused()');
    setPaused(!!v);
  },
});

const keys = {};
const justPressed = new Set();
window.addEventListener('keydown', e => {
  // digitando num campo (nick, chat, código do anfitrião): o jogo não captura teclas
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'Tab' && e.altKey) return;   // Alt+Tab troca de janela, não abre o inventário
  if (e.code === 'Space' || e.code === 'ControlLeft' || e.code === 'Tab') e.preventDefault();
  if (!keys[e.code]) justPressed.add(e.code);
  keys[e.code] = true;
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

const mouse = { shooting: false, aiming: false, clicked: false, swayX: 0, swayY: 0 };
window.addEventListener('mousedown', e => {
  if (!state.started || state.paused) return;
  if (e.button === 0) { mouse.shooting = true; mouse.clicked = true; }
  if (e.button === 2) mouse.aiming = true;
});
window.addEventListener('wheel', e => {
  if (!state.started || state.paused || state.driving) return;
  const stepDir = e.deltaY > 0 ? 1 : arsenal.length - 1;
  let idx = arsenal.indexOf(gun);
  for (let n = 0; n < arsenal.length; n++) {
    idx = (idx + stepDir) % arsenal.length;
    if (!arsenal[idx].locked) break;
  }
  switchWeapon(idx);
}, { passive: true });
window.addEventListener('mouseup', e => {
  if (e.button === 0) mouse.shooting = false;
  if (e.button === 2) mouse.aiming = false;
});
window.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('mousemove', e => {
  if (!state.pointerLocked) return;
  if (state.flying && !state.paused && !XR.presenting) {
    mirarHeli(-e.movementX * 0.002 * controls.pointerSpeed, -e.movementY * 0.002 * controls.pointerSpeed);
  }
  mouse.swayX += e.movementX;
  mouse.swayY += e.movementY;
});

controls.addEventListener('lock', () => {
  state.pointerLocked = true;
  // lock funcionou: ESC volta a pausar normalmente (partida iniciada via
  // socket nasce com lockFailed=true e deixava o ESC num limbo sem menu)
  state.lockFailed = false;
  if (state.started) setPaused(false);
});
controls.addEventListener('unlock', () => {
  state.pointerLocked = false;
  // a tela de morte soltou o mouse para o ASSISTIR ser clicável: só ESSA soltura não é
  // pausa. Quem está morto e prende de novo (clique na tela) tem de abrir o menu no ESC
  const daMorte = Morte.soltando; Morte.soltando = false;
  if (state.started && !state.lockFailed && !daMorte) setPaused(true);
});

/* ================================================================
   AVISO DE ORIENTAÇÃO. Fora do celular o módulo devolve um objeto inerte
   (`blocking()` sempre false), então o setPaused do desktop sai idêntico.
   Declarado ANTES do setPaused de propósito: `const` em TDZ estourava o
   primeiro setPaused numa rodada anterior. Ver js/touchcontrols.js.
   ================================================================ */
const Orient = createOrientationGate({
  isMobile: __mobile,
  /* girar pra retrato em partida PAUSA. Retomar é do jogador (toque na tela),
     igual ao ESC do desktop — sair do retrato não retoma sozinho. Isto não
     congela nem desconecta o servidor: é a mesma pausa local que o ESC já era. */
  onBlock() { if (state.started && !state.paused) setPaused(true); },
});

/* ================================================================
   MORTO — o terceiro dono de tela, e o único que fica ACIMA do menu.

   O #deathScreen é `position: fixed` no z-index 200; o #overlay (menu E
   pausa) vive no 100 e o #deathScreen não declara `pointer-events`. Ou
   seja: com os dois na tela ao mesmo tempo o menu fica interativo,
   INVISÍVEL e inalcançável por trás da morte. MORTO e PAUSA passam a ser
   mutuamente exclusivos, e a regra de quem cede é diferente por modo:

   · SOLO — a tela de morte É a saída (JOGAR DE NOVO / VOLTAR AO MENU).
     Pausar por cima dela mostraria um menu cujo único botão grande
     (#btnNew) está travado com a partida em andamento: jogador preso.
     Então a pausa é RECUSADA enquanto a saída está na tela.
   · ONLINE — o desfecho é do SERVIDOR (recap da eliminação → resultado →
     espectador) e ele precisa ser lido. Aí a morte é quem sai de cena.
     Era isso que o multiplayer-client.js fazia na mão dentro de
     LOBBY.overlay; agora sai de graça em qualquer caminho que pause.

   Nada aqui guarda estado próprio: os dois estados são LIDOS do DOM
   (classe `.show` e o `hidden` dos botões). É o que mantém correto o
   caminho legado de br-game.js, que tira o `.show` direto no elemento.

   DECLARADO ANTES do setPaused de propósito — o setPaused lê `Morte` e
   `const` em TDZ já estourou o primeiro setPaused numa rodada anterior
   (ver o comentário do Orient logo acima). Os corpos dos métodos citam
   `MENU`, `Touch` e `controls`, que só existem mais abaixo: eles só
   rodam em tempo de partida, muito depois de tudo estar montado.
   ================================================================ */
const Morte = {
  soltando: false,   // a soltura do mouse que ainda vai chegar foi pedida por mostrar()
  linhas: [],        // quem me derrubou, de onde, o que faltava (js/avisosdetela.js); guardadas no golpe
  licao: () => (Chefe.licao ? [Chefe.licao, ...Morte.linhas.slice(1)] : Morte.linhas),   // o dono do morro ensina como não morrer assim
  get naTela() { return ui.deathScreen.classList.contains('show'); },
  // a tela de morte tem saída própria? (só o solo tem)
  get temSaida() { return Morte.naTela && !!ui.deathBtns && !ui.deathBtns.hidden; },
  mostrar() {
    /* Mesma condição do fluxo de morte: online quem manda no desfecho é o
       servidor, e oferecer "JOGAR DE NOVO" ali seria reset de estado numa
       partida autoritativa (ver restartMatch). */
    const solo = !(window.__MP_active || window.__BR_active);
    // o menu sai ANTES da morte entrar (é a metade "entrar em MORTO" da regra)
    if (state.paused) setPaused(false);
    MENU.close();
    if (ui.deathBtns) ui.deathBtns.hidden = !solo;
    /* ONLINE a saída é ASSISTIR, e ela responde na hora (br-game.js). O mouse
       sai da trava como no solo: preso, ele não alcança botão nenhum. */
    const podeAssistir = !solo && !!window.__BR_assistir;
    ui.btnAssistir.hidden = !podeAssistir;
    if (podeAssistir && !__mobile) ui.btnAssistir.textContent = `👁 \u00a0ASSISTIR A PARTIDA · ${Passos.controle('jump', 'pc')}`;
    if (ui.deathSub) ui.deathSub.textContent = solo ? Morte.licao().join('\n') : 'a partida continua sem você';
    ui.deathScreen.classList.add('show');
    if (solo) Tela.limpar();      // o banner ficava atrás do título
    if (podeAssistir) try { Morte.soltando = state.pointerLocked; controls.unlock(); } catch (e) {}
    if (!solo) return;
    /* SOLTA O PONTEIRO. Nada soltava o pointer lock na morte: o jogador
       seguia olhando (e, até o gate do playerUpdate, andando e pulando) por
       trás do "VOCÊ MORREU", e o mouse não alcançava botão nenhum.
       Depois do `.show` de propósito: o `unlock` chama setPaused(true), que
       agora recusa porque a saída já está na tela. */
    Touch.setPlaying(false); // celular: solta dedo preso e tira os analógicos
    try { controls.unlock(); } catch (e) {}
    const b = document.getElementById('btnRetry');
    if (b && b.focus) b.focus();
  },
  esconder() {
    ui.deathScreen.classList.remove('show');
    if (ui.deathBtns) ui.deathBtns.hidden = true;
    ui.btnAssistir.hidden = true;
  },
};
/* quem estava na ponta do tiro (`js/enemies.js` só manda o lugar), a que distância e de que lado */
function deOndeVeio(p, causa) {
  if (!p) return null;
  let quem = null, perto = 3;
  if (causa === 'enemy') for (const e of Enemies.list) { const d = e.alive ? e.group.position.distanceTo(p) : perto; if (d < perto) { perto = d; quem = e; } }
  const dx = p.x - player.pos.x, dz = p.z - player.pos.z;
  return { nome: quem ? quem.name : '', dist: Math.hypot(dx, dz), alto: p.y - player.pos.y - 1.6, lado: ladoDe(new THREE.Vector3(0, 0, -1).applyQuaternion(vistaMundo()), dx, dz) };
}

function setPaused(p) {
  /* Celular em retrato bloqueado: o #rotateGate cobre a tela inteira (z 400)
     e come todo o toque. Deixar o jogo rodando por baixo é alvo parado — nem
     anda, nem atira, nem alcança o botão de pausa. Vale principalmente pro BR,
     que começa a partida sem o jogador tocar em nada. */
  if (!p && Orient.blocking()) p = true;
  if (p && Morte.naTela) {
    if (Morte.temSaida) return;  // SOLO: a saída está na tela; nada sobe atrás dela
    Morte.esconder();            // ONLINE: o desfecho do servidor tem prioridade
  }
  if (!p) justPressed.clear();   // a tecla apertada na pausa valia na volta: G jogava uma granada
  SFX.setPaused(p);
  __paused = p; // ÚNICA escrita do valor (ver o acessor de state.paused)
  ui.overlay.classList.toggle('hidden', !p);
  ui.overlay.classList.toggle('paused', p && state.started);
  // display síncrono: a transição de opacity trava junto com o hitch da
  // geração da partida e o menu ficava na tela por cima do jogo
  ui.overlay.style.display = p ? 'flex' : 'none';
  ui.hud.classList.toggle('on', !p);
  // celular: `playing` no <html> mostra/esconde os controles de toque, e sair
  // de partida SOLTA tudo (dedo que "ficou" apertado = tiro infinito)
  Touch.setPlaying(state.started && !p);
  // o painel precisa contar a verdade do estado NOVO (em BR a partida segue)
  paintMenu();
}

/* ================================================================
   CONTROLES DE TOQUE (celular). Fora do celular o módulo devolve um
   objeto inerte: nenhum listener, nenhum elemento, nada muda no
   desktop. Ver js/touchcontrols.js.
   ================================================================ */
const Touch = createTouchControls({ isMobile: __mobile, mouse, state, setPaused, settings: SETTINGS,
  /* C7: cartão da arma e leque — qualquer arma em UM gesto, pelo índice */
  arsenal, armaAtiva: () => arsenal.indexOf(gun), trocarArma: i => switchWeapon(i),
  /* C8: o botão aparece quando serve. USAR = o que o aperto faz agora (js/interact.js)
     ou o baú do BR ao alcance, até o toque que o pede. */
  disponivel: act => {
    if (act === 'use') return Interact.podeUsar() || (!!window.__BR_bauPerto && !window.__BR_bauPedido);
    if (act === 'eat') return inventory.meat > 0;
    if (act === 'med') return inventory.medkits > 0;
    if (act === 'nade') return inventory.nades > 0;
    if (act === 'sight') return podeAgora().mira;
    return true;
  } });
/* HUD com nome de TECLA: no celular não existe "E". Só o JS resolve texto (o
   CSS não reescreve conteúdo), e o botão equivalente se chama USAR. */
if (__mobile) {
  const invTitle = ui.invPanel.querySelector('h3');
  if (invTitle) invTitle.textContent = 'INVENTÁRIO';
  const speedoHint = ui.speedo.querySelector('small');
  if (speedoHint) speedoHint.textContent = 'KM/H';   // como sair, diz o aviso logo acima
}

/* ================================================================
   PLAYER — controlador FPS (movimento, pulo, agachar, game feel)
   ================================================================ */
const player = {
  pos: new THREE.Vector3(0, heightAt(0, 4) , 4), // pés
  vel: new THREE.Vector3(),
  onGround: true,
  launchT: 0, // >0 = voo balístico do Canhão de Circo (sem controle de solo)
  eyeH: 1.62, crouchT: 0,
  radius: 0.42,
  health: 100, maxHealth: 100,
  lastDamageT: -99, dead: false,
  coyote: 0,
  bobTime: 0, bobAmp: 0,
  landDip: 0, landDipVel: 0,
  stepAcc: 0,
  slideT: -1, slideDir: new THREE.Vector3(),
  healPool: 0, invulnUntil: 0,
  armor: 0, armorMax: 50, // escudo azul (recompensa do COLOSSO)
};
const WALK_SPEED = 5.2, RUN_SPEED = 8.6, CROUCH_SPEED = 2.6, ADS_SPEED = 3.4;
/* VELOCIDADE DENTRO DO HEADSET. Os quatro números acima são convenção de FPS de
   monitor: o jogo ANDA a 5,2 m/s — mais rápido do que um humano CORRE — e corre
   a 8,6, que é velocidade de atleta. No monitor ninguém estranha; dentro do
   headset, com o corpo parado, é a maior fonte de conflito visual-vestibular
   que sobrou neste porte. Fora da sessão este módulo devolve exatamente os
   números do PC, então o desktop não muda em nada. */
const XRAndar = criarLocomocaoXR({
  /* A ACELERAÇÃO do PC entra no `base` junto com as velocidades, e isso não é
     opcional: sem ela `aceleracao()` devolve 0, `accelK` vira 0 e o jogador não
     anda NEM NO MONITOR. Foi o que aconteceu quando este wiring nasceu com só
     os quatro números de velocidade — o desktop parou de andar em silêncio, e
     quem pegou foi o teste que compara os dois lados da saída da sessão. */
  base: {
    andar: WALK_SPEED, correr: RUN_SPEED, agachar: CROUCH_SPEED, mirar: ADS_SPEED,
    aceleraSolo: 11, aceleraAr: 2.6,
  },
  apresentando: () => XR.presenting,
  armazem: (() => { try { return window.localStorage; } catch { return null; } })(),
});
const GRAVITY = 22, JUMP_VEL = 8.4;

/* modelos 3D reais: armas GLB nas mãos + corpo rigado em primeira pessoa
   (as âncoras procedurais viram alvos de IK — coreografia de recarga intacta) */
const WeaponModels = createWeaponModels({ arsenal });
// com os GLBs resolvidos (ready OU fallback), o rig constrói miras/mecanismos
// calibrados por cima — também pro fallback procedural (perfil fb)
// try/catch POR ARMA + .catch: uma arma que falhe ao montar mecanismos (ex.: GLB
// em fallback) não pode derrubar o attach das outras (bug da escopeta sumindo).
WeaponModels.ready.then(() => {
  for (const g of arsenal) {
    try { WeaponRig.attachComplements(g); }
    catch (e) { console.warn('[rig] attachComplements falhou em', g.name, e); }
  }
}).catch(e => console.warn('[rig] WeaponModels.ready rejeitou', e));
/* `apoiando` diz se a mão ESQUERDA do jogador está segurando o guarda-mão (o
   engate de duas mãos de js/xr/xrweapon.js). É por causa dele que o punho
   esquerdo do boneco troca de dono: apoiado, quem orienta a palma é a ARMA;
   livre, é o `gripSpace` do controle. Chega por getter porque `XRArma` só
   existe ~1400 linhas abaixo, e a leitura acontece dentro do frame — o
   `FpBody.update` de XR roda DEPOIS do `XRArma.aplicar`, então o booleano é o
   deste frame e não o do anterior. Fora de XR devolve false, que é o desktop
   como sempre foi. */
const FpBody = createFpBody({
  camera, player, state, getGun: () => gun, weaponRoot, arsenal,
  apoiando: () => XRArma.duasMaos(),
});

let fovCur = 75;
let lenteX = 0, lenteY = 0;   // a projeção da lente nas últimas cascatas (0 = fora de VR)
let adsT = 0;          // 0 = hip, 1 = mirando
let sprintT = 0;
let proximaPaisagem = 0;
const swayPos = new THREE.Vector3(), swayRot = new THREE.Vector3();
let trauma = 0;        // screen shake 0..1
function addTrauma(t) { trauma = Math.min(1, trauma + t); }

/* recoil com mola (impulso + retorno suave) */
const recoil = {
  pitch: 0, pitchVel: 0, yaw: 0, yawVel: 0,
  applied: 0, appliedYaw: 0,
  kickZ: 0, kickRot: 0, shotIdx: 0, lastShotT: -9,
};

/* PONTE DE TECLADO DO VR — e ela não é firula, é o que torna o BR jogável.

   Metade do jogo não lê `keys[]`: lê EVENTO de teclado. Em `br-game.js` há um
   `addEventListener('keydown')` que trata sozinho o pulo da nave, a abertura do
   paraquedas, o BAÚ (`KeyE` → `tryOpenCrate`) e cinco das oito armas. A entrada
   do headset escrevia só `keys[]`/`justPressed`, então no aparelho nada disso
   existia — o jogador caía da nave sem poder pular, sem paraquedas, e olhava
   para um baú que não abria. Foi o "não consigo pegar o carro, abrir os baús".

   Consertar cada chamador seria caçar sintoma. A ponte emite o MESMO evento que
   o teclado emitiria, então tudo que já escuta teclado passa a funcionar no
   headset — inclusive o que for escrito amanhã.

   Só na BORDA: `keydown` repetido a 72 Hz dispararia `tryOpenCrate` setenta e
   duas vezes por segundo. E `keys`/`justPressed` continuam sendo escritos aqui
   em vez de ficarem por conta do listener, porque um `stopImmediatePropagation`
   de qualquer outro ouvinte não pode ser o que decide se o jogador anda. */
const _teclasXR = new Set();
function teclaXR(code, ativo) {
  const antes = _teclasXR.has(code);
  if (!!ativo === antes) return;
  if (ativo) { _teclasXR.add(code); if (!keys[code]) justPressed.add(code); keys[code] = true; }
  else { _teclasXR.delete(code); keys[code] = false; }
  try {
    window.dispatchEvent(new KeyboardEvent(ativo ? 'keydown' : 'keyup',
      { code, key: code, bubbles: true, cancelable: true }));
  } catch { /* sem KeyboardEvent no ambiente: as teclas acima já valem */ }
}
/* Sair da sessão com botão apertado deixaria a tecla presa para sempre. */
function soltarTeclasXR() { for (const c of [..._teclasXR]) teclaXR(c, false); }

/* SOLTA TODA A ENTRADA DO JOGO — teclas, mouse e os dedos do toque — numa
   transição em que o jogador não está mais comandando o boneco. Validador
   (laudo `7515734`, C10): abrir o chat do BR com o polegar no analógico, o
   dedo no ATIRAR e o ⇩ apertados não soltava nada — o boneco andava 1,275 m
   em 0,5 s, atirando e agachado, enquanto o jogador digitava; e na MORTE
   `ControlLeft`, `shooting` e `aiming` seguiam ligados.
   `Touch.releaseAll()` emite o `keyup` casado de cada botão e esquece os
   dedos: o dedo que continua na tela passa a não controlar nada até ser
   levantado e encostado de novo (regra de ouro de js/touchcontrols.js).
   Os botões do HEADSET não são reescritos aqui: `teclaXR` só volta a emitir na
   próxima BORDA, então o botão que ficou apertado também precisa ser solto e
   apertado de novo — a mesma regra do dedo. */
function soltarEntrada() {
  for (const k in keys) keys[k] = false;
  justPressed.clear();
  mouse.shooting = mouse.aiming = mouse.clicked = false;
  Touch.releaseAll();
}

/* ROTAÇÃO DA VISTA NO MUNDO — a única que serve para decidir direção em VR.

   Em XR `camera.quaternion` é a pose da CABEÇA RELATIVA AO RIG (o three
   reescreve os dois todo frame; o grafo é `scene > xrRig > camera`). Calcular
   "pra frente" a partir dela ignora o giro do rig: assim que o jogador dá um
   passo de snap turn, ou simplesmente se vira de corpo, andar pra frente o leva
   para o lado oposto do que ele enxerga. Girado 180°, o movimento fica
   exatamente invertido — e foi assim que chegou o relato "pra frente vai pra
   trás". Fora de XR a câmera é filha da cena e os dois são a mesma coisa.

   `getWorldQuaternion` usa a `matrixWorld` do último render — um frame de
   atraso, imperceptível, e é a leitura correta. */
const _qVista = new THREE.Quaternion();
const _eulerVista = new THREE.Euler(0, 0, 0, 'YXZ');
/* Vetor de marcha do headset, publicado pelo bloco de XR e lido pelo
   `playerUpdate`. Objeto simples e reusado: alocar por frame num Snapdragon é
   lixo de GC dentro do orçamento de 13,9 ms. */
const _xrAndar = { x: 0, y: 0, ativo: false };
/* o mesmo polegar, na forma que carro e helicóptero leem (a do toque) */
const _xrMove = { active: true, get px() { return _xrAndar.x; }, get py() { return _xrAndar.y; } };
const moveDoHeadset = () => (_xrAndar.ativo ? _xrMove : null);
const vistaMundo = () => (XR.presenting ? camera.getWorldQuaternion(_qVista) : camera.quaternion);

function pisoDoPe({ x, y, z } = player.pos) {
  if (y > heightAt(x, z) + 0.4) return 'asfalto'; // laje, cabine ou plataforma
  return Car.pisos.pisoEm(x, z).nome;
}

// Solo e BR usam a distância horizontal percorrida pelo corpo desenhado.
// Correções de rede, queda e furtividade não denunciam o jogador pelo áudio.
function somDosPassos(ator, metros, dt) {
  if (!ator.alive || ator.car >= 0 || ator.heli || ator.fall || ator.ship || ator.crouch > 0.5) return;
  if (metros <= dt * 0.45 || metros > dt * 14 || dt <= 0) return;
  const pos = ator.group.position;
  if (pos.distanceToSquared(camera.position) > 45 * 45) return;
  const corre = metros > dt * 5;
  const passada = corre ? 2.35 : 1.65;
  ator.passoSom = (ator.passoSom || 0) + metros;
  if (ator.passoSom < passada) return;
  ator.passoSom %= passada;
  if (Math.abs(pos.y - groundAt(pos.x, pos.z, pos.y)) < 0.6)
    SFX.step(corre, pos, pisoDoPe(pos));
}

/* kit médico: cura gradual. O relógio dele corre também com a vida cheia: parado, a
   sobra ficava guardada, com a borda verde acesa, e curava sozinha no tiro seguinte.
   Corre também ao volante e no helicóptero, onde o playerUpdate não roda: lá o kit
   (o ✚ do celular segue na tela) era gasto e a vida só subia ao sair do veículo */
function curarDoKit(dt) {
  if (!(player.healPool > 0) || player.dead) return;
  const h = Math.min(player.healPool, 55 * dt, player.maxHealth - player.health);
  player.health += h;
  player.healPool -= 55 * dt;
  updateHealthHUD();
}
/* regeneração estilo CoD após 5s sem dano; quem comeu na lanchonete, mais cedo e mais depressa. Também ao volante e voando */
function recuperar(dt, t) {
  const rec = Lanchonete ? Lanchonete.regenera() : SEM_LANCHE;
  if (player.dead || player.health >= player.maxHealth || t - player.lastDamageT <= rec.ATRASO_S) return;
  player.health = Math.min(player.maxHealth, player.health + rec.TAXA * dt);
  updateHealthHUD();
}
function playerUpdate(dt, t) {
  /* CANAL ANALÓGICO DO TOQUE, somado ao teclado. Sem dedo na tela,
     `tMove.active` é false e `tMove.mag` é 0 — o resultado do teclado sai
     IDÊNTICO ao de antes (coberto por test/touch-controls.test.js). Correr no
     toque é o analógico no talo, não um botão: assim deslizar e coyote time
     continuam saindo dos MESMOS `justPressed` do teclado. */
  const tMove = Touch.getMove();
  const sprintHeld = keys['ShiftLeft'] || keys['ShiftRight'] || tMove.mag > TOUCH_SPRINT_MAG;
  const crouchHeld = keys['ControlLeft'] || keys['ControlRight'];
  let fwd = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
  let str = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
  if (tMove.active) { fwd += tMove.y; str += tMove.x; }
  /* CANAL ANALÓGICO DO HEADSET — e ele SUBSTITUI, não soma. O bloco de XR
     também escreve `KeyW/KeyA/KeyS/KeyD`, porque `js/car.js` e `js/heli.js`
     dirigem por tecla e ficariam mudos no headset sem elas; somar contaria o
     mesmo polegar duas vezes.

     Por que o canal existe: a tradução em quatro booleanos dá OITO direções
     (erro medido de 22,50° com o polegar a 22,5°), UMA velocidade só (meio
     analógico e talo davam os mesmos 1,693 m/s) e uma zona morta efetiva de
     0,2805 em vez dos 0,18 declarados — os dez pontos de curso que o jogador
     sente como comando morto. `cmd.andar` já sai pronto de js/xr/xrinput.js,
     com a curva e o `ANDAR_CHEIO` calculados; era o valor que se jogava fora.
     É o MESMO canal que o toque do celular já usa. */
  if (_xrAndar.ativo) { fwd = _xrAndar.y; str = _xrAndar.x; }

  const sliding = player.slideT > 0;
  player.crouchT = damp(player.crouchT, (crouchHeld || sliding) ? 1 : 0, 12, dt);
  const sprinting = sprintHeld && fwd > 0 && !mouse.aiming && !mouse.shooting && player.crouchT < 0.4 && player.onGround && !sliding;

  // deslizar (CTRL durante o sprint) — com cooldown de 0.3s
  const spdNow = Math.hypot(player.vel.x, player.vel.z);
  if (justPressed.has('ControlLeft') && sprintHeld && fwd > 0 && player.onGround && spdNow > 6 && player.slideT <= -0.3) {
    player.slideT = 0.78;
    player.slideDir.set(player.vel.x, 0, player.vel.z).normalize();
    SFX.slide();
  }
  player.slideT -= dt;

  // direção desejada no plano XZ a partir do yaw da câmera NO MUNDO
  const _qv = vistaMundo();
  _v1.set(0, 0, -1).applyQuaternion(_qv); _v1.y = 0; _v1.normalize();
  _v2.set(1, 0, 0).applyQuaternion(_qv);  _v2.y = 0; _v2.normalize();
  /* a cabeça inclina de lado, o monitor não: olhando 60° para baixo com 20° de
     inclinação, a "direita" da câmera sai 17° do lado. Perpendicular à frente. */
  if (XR.presenting) _v2.set(-_v1.z, 0, _v1.x);
  _v3.set(0, 0, 0).addScaledVector(_v1, fwd).addScaledVector(_v2, str);
  if (_v3.lengthSq() > 1) _v3.normalize();

  let speed = XRAndar.andar;
  if (sprinting) speed = XRAndar.correr;
  if (mouse.aiming) speed = XRAndar.mirar;
  speed = lerp(speed, XRAndar.agachar, player.crouchT);
  if (player.pos.y < WATER_LEVEL + 0.6) speed *= 0.45; // vadear água pesa

  // aceleração suave, independente de framerate (canhão > deslizar > controle)
  if (player.launchT > 0) {
    // voo balístico do Canhão de Circo: mantém o momento horizontal (só um
    // arrasto de ar mínimo), sem controle de solo — é uma bala de canhão.
    player.launchT -= dt;
    const drag = Math.max(0, 1 - 0.12 * dt);
    player.vel.x *= drag; player.vel.z *= drag;
  } else if (player.slideT > 0) {
    const k = clamp(player.slideT / 0.78, 0, 1);
    const sp = 10.6 * (0.3 + 0.7 * k);
    player.vel.x = damp(player.vel.x, player.slideDir.x * sp, 8, dt);
    player.vel.z = damp(player.vel.z, player.slideDir.z * sp, 8, dt);
  } else {
    /* A ACELERAÇÃO é onde as fontes de conforto CONVERGEM: aceleração
       instantânea é mais confortável que gradual, e a Meta chama isso de
       velocidade quantizada. Uma rampa de 270 ms é exatamente o estímulo que
       as duas recomendações mandam evitar. Fora da sessão devolve o 11/2,6 de
       sempre. */
    const accelK = XRAndar.aceleracao(player.onGround);
    player.vel.x = damp(player.vel.x, _v3.x * speed, accelK, dt);
    player.vel.z = damp(player.vel.z, _v3.z * speed, accelK, dt);
  }

  // gravidade + pulo (com coyote time)
  player.vel.y -= GRAVITY * dt;
  if (player.onGround) player.coyote = 0.12; else player.coyote -= dt;
  if (justPressed.has('Space') && player.coyote > 0 && (player.crouchT < 0.5 || player.slideT > 0)) {
    player.vel.y = JUMP_VEL;
    player.onGround = false; player.coyote = 0;
    player.slideT = 0; // pulo cancela o deslize
    SFX.jump(pisoDoPe());
  }

  const _px = player.pos.x, _pz = player.pos.z;
  player.pos.addScaledVector(player.vel, dt);
  /* a rocha desenhada do vulcão é PAREDE onde sobe mais que um degrau: o
     groundAt só a aceita como chão até pé + 0,65 m, e acima disso o corpo
     entraria nela andando pelo relevo por baixo */
  if (Volcano.solido && Volcano.chao(player.pos.x, player.pos.z) > player.pos.y + 0.65
      && !(Volcano.chao(_px, _pz) > player.pos.y + 0.65)) {
    if (!(Volcano.chao(player.pos.x, _pz) > player.pos.y + 0.65)) player.pos.z = _pz;
    else if (!(Volcano.chao(_px, player.pos.z) > player.pos.y + 0.65)) player.pos.x = _px;
    else { player.pos.x = _px; player.pos.z = _pz; }
  }

  /* o disco do Visitante, idem: parede onde o topo dele sobe mais que um degrau */
  {
    const D = Alien.disco.chao, y = player.pos.y + 0.65;
    if (D(player.pos.x, player.pos.z) > y && !(D(_px, _pz) > y)) {
      if (!(D(player.pos.x, _pz) > y)) player.pos.z = _pz;
      else if (!(D(_px, player.pos.z) > y)) player.pos.x = _px;
      else { player.pos.x = _px; player.pos.z = _pz; }
    }
  }
  // colisão com chão (terreno OU plataforma/andar de prédio)
  const groundY = groundAt(player.pos.x, player.pos.z, player.pos.y);
  const wasGrounded = player.onGround;
  if (player.pos.y <= groundY) {
    if (MapToys && !wasGrounded && MapToys.tryBounce(player, groundY)) {
      // quicou na cama elástica: mantém no ar (não assenta nem toca o chão)
    } else {
      if (!wasGrounded && player.vel.y < -7) {
        player.landDipVel = player.vel.y * 0.016;
        addTrauma(Math.min(0.35, -player.vel.y * 0.018));
        SFX.land(pisoDoPe()); XRTato.emitir('pouso', { velocidade: -player.vel.y });
      }
      player.pos.y = groundY;
      player.vel.y = Math.max(0, player.vel.y);
      player.onGround = true;
    }
  } else if (wasGrounded && player.vel.y <= 0 && player.pos.y - groundY < 0.55) {
    // gruda no chão em descidas (evita "voinhos" que cortam o sprint)
    player.pos.y = groundY;
    player.vel.y = 0;
    player.onGround = true;
  } else {
    player.onGround = false;
  }
  /* DENTRO da rocha do vulcão (o chão desenhado mais de um degrau acima do
     pé): sobe para a superfície. Andando não se entra (a "parede" acima),
     mas o carro roda no relevo, e quem saía dele debaixo da rocha nascia
     5 m enterrado — imune, invisível, andando por dentro (laudo afb1ae8,
     §4.3). Qualquer outro caminho que deixe o corpo lá dentro sai igual. */
  if (Volcano.solido) {
    const v = Volcano.chao(player.pos.x, player.pos.z);
    if (v > player.pos.y + 0.65) {
      player.pos.y = v;
      player.vel.y = Math.max(0, player.vel.y);
      player.onGround = true;
    }
  }

  /* colisão com árvores/pedras (push-out por círculo; fatia de bala não empurra)
     — na FAIXA de altura do obstáculo: a fatia de tronco tem a dela, o POI tem
     o topo desenhado (`corpoAte`), o resto vai até o teto da regra da bala
     (chão + 3,4 m). E acima do topo, só deixa de bater ACIMA DO PULO (1,7 m;
     o ápice é 1,6): o voo do canhão a 20 m de um tronco não é empurrado de
     lado (laudo a03c122, §4.7), e o pulo não passa por cima da tenda para
     cair dentro dela e ser teleportado para fora (laudo b92a932) */
  for (const o of obstaclesNear(player.pos.x, player.pos.z)) {
    if (o.corpo === false) continue;
    const topo = Number.isFinite(o.corpoAte) ? o.corpoAte : Number.isFinite(o.y1) ? o.y1 : heightAt(o.x, o.z) + 3.4;
    if (player.pos.y > topo + 1.7 || (Number.isFinite(o.y0) && player.pos.y + 1.7 < o.y0)) continue;
    const dx = player.pos.x - o.x, dz = player.pos.z - o.z;
    const d = Math.hypot(dx, dz), min = o.r + player.radius;
    if (d < min && d > 1e-4) {
      player.pos.x = o.x + dx / d * min;
      player.pos.z = o.z + dz / d * min;
    }
  }
  /* A CABEÇA NÃO ENTRA NA PEDRA NEM NO CACTO. O corpo bate no círculo de
     sempre, mas a malha desenhada — a que segura a bala — incha além dele: o
     agachado encostado ficava com o olho DENTRO da pedra, escondido na tela e
     da bala de fora, e atirando para fora (a reta que nasce dentro não é
     barrada). Laudo d381d29, NC-3. Olho dentro da malha: o corpo sai do centro
     para fora até o olho ficar 10 cm fora dela (o corte da câmera é 0,08 m).
     E o TRONCO também (laudo afb1ae8, §4.5): a vítima testa a cobertura no
     pé + 1 m, e em pé, do lado de baixo da encosta, esse ponto ficava dentro
     da malha com o olho fora — vida 100 com a cabeça à mostra, atirando. */
  {
    const alturas = [1.0, lerp(1.62, 1.04, player.crouchT)];   // tronco (o da vítima) e olho
    for (const o of obstaclesNear(player.pos.x, player.pos.z)) {
      if (!o.malha) continue;
      for (const h of alturas) {
        const y = player.pos.y + h;
        if (y < o.y0 || y > o.y1) continue;
        const dx = player.pos.x - o.x, dz = player.pos.z - o.z, d = Math.hypot(dx, dz);
        if (d > o.r) continue;
        if (!dentroDaMalha(o.malha, player.pos.x, y, player.pos.z, o.pecas)) continue;
        const ux = d > 1e-4 ? dx / d : 1, uz = d > 1e-4 ? dz / d : 0;
        let lo = d, hi = o.r + 0.05;   // além do círculo que cerca a malha: fora dela
        for (let k = 0; k < 14; k++) {
          const m = (lo + hi) / 2;
          if (dentroDaMalha(o.malha, o.x + ux * m, y, o.z + uz * m, o.pecas)) lo = m; else hi = m;
        }
        player.pos.x = o.x + ux * (hi + 0.1);
        player.pos.z = o.z + uz * (hi + 0.1);
      }
    }
  }
  Structures.collide(player.pos, player.radius, 1.7); // paredes das construções
  // colisão com veículos: o corpo encosta na lataria (js/saida-veiculo.js), não num círculo em volta
  // e se a lataria empurrou contra uma parede, a parede tem a última palavra (o corpo não atravessa)
  if (!state.driving && Veiculos.empurrarCorpo(player.pos, player.radius)) Structures.collide(player.pos, player.radius, 1.7);
  // limites do mundo
  const lim = CFG.WORLD_SIZE * 0.49;
  player.pos.x = clamp(player.pos.x, -lim, lim);
  player.pos.z = clamp(player.pos.z, -lim, lim);
  if (AvisoBorda.update(player.pos, t) && !state.flying && !state.driving) centerMsg(AVISO_DA_BORDA, 2200);

  // ---- game feel: bob, dip de aterrissagem, passos ----
  const spdXZ = Math.hypot(player.vel.x, player.vel.z);
  const moving = spdXZ > 0.5 && player.onGround;
  player.bobAmp = damp(player.bobAmp, moving ? Math.min(1, spdXZ / XRAndar.correr) : 0, 8, dt);
  player.bobTime += dt * (5.6 + spdXZ * 0.85);
  // mola do dip de pouso
  player.landDipVel += (-player.landDip * 130 - player.landDipVel * 11) * dt;
  player.landDip += player.landDipVel * dt;
  // passos sincronizados com o bob
  if (moving) {
    // no headset o pé pisa nesta conta: vale o chão andado, que raspando na parede é menos que o pedido
    player.stepAcc += XR.presenting ? Math.min(spdXZ * dt, Math.hypot(player.pos.x - _px, player.pos.z - _pz)) : spdXZ * dt;
    /* no headset o passo é de gente (o pé do boneco pisa neste compasso, js/fpbody.js);
       no monitor, 1,9 e 2,6 m, que é o ritmo de sempre */
    const stride = player.passoM = !XR.presenting ? (sprinting ? 2.6 : 1.9)
      : sprinting ? 1.15 : player.crouchT > 0.5 ? 0.6 : 0.8;
    if (player.stepAcc > stride) { player.stepAcc = 0; SFX.step(sprinting, null, pisoDoPe()); }
  }

  curarDoKit(dt); recuperar(dt, t);

  adsT = damp(adsT, (mouse.aiming && !state.driving) ? 1 : 0, 13, dt);
  sprintT = damp(sprintT, sprinting ? 1 : 0, 8, dt);
}

/* ================================================================
   CÂMERA FPS + ARMA POR FRAME — sway, bob, ADS, recoil, screen shake
   ================================================================ */
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _poseEuler = new THREE.Euler(); // sway/sprint/tilt compostos SOBRE a pose do rig
const _poseQ = new THREE.Quaternion();
let csmDirty = false;
let leanRoll = 0;
let dmgDirT = 0;
let breathApplied = 0; // respiração da luneta (delta aplicado no frame anterior)
let deathK = 0;        // animação de morte (câmera tomba)

/* HUD por frame: escrever uma propriedade de estilo invalida o CSSOM mesmo
   quando o valor é o MESMO — e vinheta de cura, luneta, mira, flash de dano
   e tinta d'água passam quase o jogo inteiro no mesmo valor. O texto
   produzido é idêntico ao de antes; só a escrita redundante some. */
function styleOnce(el, prop, value) {
  const seen = el.__hudSeen || (el.__hudSeen = {});
  if (seen[prop] === value) return;
  seen[prop] = value;
  el.style[prop] = value;
}
function setOpacityOnce(el, value) { styleOnce(el, 'opacity', value); }

/* ================================================================
   OLHAR POR TOQUE. No celular NÃO existe pointer lock, então o giro que o
   PointerLockControls fazia dentro do `mousemove` morre — aqui ele é
   reproduzido com a MESMA matemática (Euler 'YXZ', yaw -= dx, pitch -= dy,
   mesmo clamp de ±1,55 de applyFpsCamera).

   Por que é seguro escrever na câmera aqui: `applyFpsCamera` não é dona da
   orientação base — ela LÊ o quaternion e soma só o DELTA de recuo/respiração
   (contra recoil.applied). Escrever antes dela é exatamente o que o
   PointerLockControls fazia entre frames.

   Uma vez POR FRAME, nunca dentro do handler de `pointermove`: rajada de
   eventos viraria jitter e trabalho fora do frame. Roll (`_euler.z`) é
   propriedade do applyFpsCamera (shake/lean/morte) — não se escreve aqui.
   ================================================================ */
/* ASSISTÊNCIA DE MIRA DO TOQUE (js/aimassist.js — núcleo puro). A linha de
   visada é o MESMO `rayBlockedAt` que decide se o tiro passa E, depois dele,
   o que a TELA desenha e a bala não conhece (js/oclusao.js: veículo, copa e
   galho, painel, tenda, castelo — medido pelo validador em 7515734: 20 de 30
   posições atrás do caminhão com 0 px e a assistência agindo). Vetores
   soltos, nada de Object3D (o UUID consome o `Math.random` seedado do
   worldgen). */
const _aaOlho = new THREE.Vector3(), _aaDir = new THREE.Vector3();
const _aaVazio = [];
const _aaLists = [_aaVazio, _aaVazio, _aaVazio, _aaVazio];
const _aaGiro = { yaw: 0, pitch: 0 };
const Oclusao = createOclusao({
  raiz: scene, heightAt,
  /* não é parede: a arma e o corpo presos à câmera, o chão (marcha própria) e a sala online (é alvo).
     Em VR a arma e o corpo são filhos do RIG: mirando pelo tubo, a própria arma "tampava" o alvo.
     O lote do cenário guarda cada peça em coordenada LOCAL e a põe no lugar pelo shader: lido como
     malha comum ele é uma pilha de peças na origem do mapa, invisível, que tampava tudo por ali.
     Quem conta são as peças soltas, que continuam na cena.
     Bonecos e inimigos são instanciados: o raio leria a geometria crua */
  ignorar: o => o === camera || o === XR.rig || o === terrainMesh || o.name === 'bonecos' || o.name === 'inimigos' || o.name === 'loteCena',
  // a grama: camada própria (cada lâmina desenhada, como o shader a põe) — cobre, mas não é parede
  grama: o => o.material === Grass.material,
  // alvo não tampa a si mesmo: as MESMAS listas que a assistência percorre
  * alvos() {
    yield* (window.__MP_remotePlayers || _aaVazio); yield* extraTargets; yield* Bosses; yield* Enemies.list;
  },
  agora: () => performance.now(),
});
/* A oclusão se atualiza UMA vez por quadro, quem pedir primeiro: a
   assistência do toque (antes do tiro) ou a retícula (antes do render). Duas
   chamadas no mesmo quadro pagariam o orçamento de rasterização (2 ms) e o da
   grama (1 ms) em dobro. */
let _quadroN = 0, _oclusaoN = -1;
/* CIVIL NÃO É ALVO DE MIRA (js/civis.js): o tiro acerta, mas a retícula, a ajuda do toque e o
   ímã do headset passam por cima. Os `extraTargets` sem eles, refeitos uma vez por quadro */
const _extrasDaMira = []; let _extrasN = -1;
function extrasDaMira() {
  if (_extrasN === _quadroN) return _extrasDaMira;
  _extrasN = _quadroN; _extrasDaMira.length = 0;
  for (const t of extraTargets) if (t.civil !== true) _extrasDaMira.push(t);
  return _extrasDaMira;
}
function oclusaoDoQuadro() {
  if (_oclusaoN === _quadroN) return;
  _oclusaoN = _quadroN;
  Oclusao.atualizar(XR.presenting ? 0.25 : 1);
}
/* A8(e): o automático só dispara em alvo de COMBATE. `extraTargets` mistura
   esqueletos, zumbis e bichos com os discos do campo de tiro e o cadeado do
   cofre; as outras listas (jogadores, chefes, inimigos) são só combate.
   Cervo é caça, não inimigo — fica sem automático; lobo ataca, entra.
   A retícula vermelha usa a MESMA categoria. */
const ehCombate = t => t.combate === true || !extraTargets.includes(t) || Night.list.includes(t) ||
  Skeletons.list.includes(t) || (t.predator === true && Animals.list.includes(t));
/* A2: a grama desenhada no CAMINHO inteiro decide se uma parte põe o alvo
   à vista (crista gramada escondia a cabeça; e a regra de altura no pé
   deixava o agachado invisível até na rua) */
const gramaNoCaminho = (e, c, r) => Oclusao.gramaCobre(e, c, r);
/* a linha de visada da assistência e da retícula: o `rayBlockedAt` do tiro,
   e depois dele o que a tela desenha (o corpo do alvo não tampa a si mesmo) */
function linhaDeVisada(e, c, r, t) {
  _aaOlho.set(e.x, e.y, e.z);
  _aaDir.set(c.x - e.x, c.y - e.y, c.z - e.z);
  const len = _aaDir.length();
  if (len < 1e-3) return true;
  _aaDir.multiplyScalar(1 / len);
  if (rayBlockedAt(_aaOlho, _aaDir, len) < len - r) return false;
  return !Oclusao.tampa(e, c, r, t && (t.group || t.mesh));
}
const AimAssist = createAimAssist({
  root: scene, heightAt, grassTop: 1.4 * CFG.GRASS_HEIGHT, // topo da lâmina mais alta (js/grass.js)
  combate: ehCombate,
  grama: gramaNoCaminho,
  los: linhaDeVisada,
});

/* ================================================================
   RETÍCULA VERMELHA — "posso atirar" (js/aimassist.js, `createReticula`;
   docs/mobile/referencia-reticula.md). Relato do dono: "a mira não fica
   vermelha quando apontada aos inimigos".

   A cruz avermelha quando a LINHA DE MIRA do tiro (`miraOrigem`/
   `miraDirecao`, as mesmas do `fire()`) entra na esfera de acerto de um alvo
   de COMBATE que a tela mostra, dentro do alcance útil da arma (cresce na
   mira, como no Halo) e da névoa. Desktop e celular, quadril e ADS — mas no
   ADS com alça a cruz do HUD já some (M6): lá a referência é a mira da arma,
   que nem CoD nem Destiny pintam.

   NUNCA VIRA WALLHACK: a visibilidade é a régua da assistência, mais
   estrita (ver o núcleo) — `rayBlockedAt` do tiro + js/oclusao.js
   (desenhado, veículo, copa, painel, grama). Por isso a oclusão é
   atualizada aqui também: no desktop ninguém mais a alimenta, e sem ela o
   caminhão e a copa não existem para a consulta.

   FORA: XR (não há retícula de tela no headset — a cruz é DOM e o DOM não
   entra na sessão), veículo e voo (no helicóptero a câmera de perseguição
   fica 10 m atrás e a linha de mira atravessa o próprio helicóptero; a cruz
   fica branca, sem mentir), morte, pausa, nave, queda, espectador e
   cinemática — o mesmo portão do tiro. Chamada UMA vez por quadro, antes do
   render, com a câmera que a tela vai mostrar. */
/* O CORPO DESENHADO é o alvo (js/corpo.js), e o ímã de VR (js/xr/xrima.js) usa
   a MESMA linha de visada da assistência do toque. */
const Corpo = criarCorpo(THREE);
const _imaListas = [_aaVazio, _aaVazio, _aaVazio, _aaVazio];   // [0] = jogadores remotos
const Ima = criarIma(THREE, {
  corpo: Corpo, combate: ehCombate,
  visivel: (e, c, r, t) => linhaDeVisada(e, c, r, t) && !gramaNoCaminho(e, c, r),
  listas: () => {
    _imaListas[0] = window.__MP_remotePlayers || _aaVazio;
    _imaListas[1] = extrasDaMira(); _imaListas[2] = Bosses; _imaListas[3] = Enemies.list;
    return _imaListas;
  },
});
const OlhoAprendido = criarOlhoAprendido({ trocar: () => {
  const lado = XRArma.prefs.olho === 'esquerdo' ? 'direito' : 'esquerdo';
  XRArma.prefs.olho = lado; XRUI.guardarOlho?.(lado);
  avisoVR(`MIRA NO OLHO ${lado.toUpperCase()} · para trocar: MAIS AJUSTES`, 5000);
} });
const _imaO = new THREE.Vector3(), _imaD = new THREE.Vector3(), _imaOlho = new THREE.Vector3(), _imaFrente = new THREE.Vector3();
const _imaTiro = { olho: _imaOlho, frente: _imaFrente, alcance: 0, bala: 0, queda: 0 };
const alcanceDoIma = () => Math.min(alcanceUtil(gun, 1), scene.fog ? scene.fog.near + (scene.fog.far - scene.fog.near) * 0.5 : Infinity);
function imaDoQuadro(dt) {   // VR, com a arma na mão: a grade de oclusão se monta aos poucos
  oclusaoDoQuadro();
  miraOrigem(_imaO); miraDirecao(_imaD);
  Ima.quadro(_imaO, _imaD, dt, alcanceDoIma());
}
/* quanto o gatilho direito (0) ou o grip esquerdo (1) está afundado, 0..1: o dedo que aperta levanta a arma, e o que abre avisa que a mão vai sair */
function forcaXR(mao, i) {
  const ss = renderer.xr.getSession();
  if (ss) for (const f of ss.inputSources) if (f.handedness === mao && f.gamepad && f.gamepad.buttons[i]) return f.gamepad.buttons[i].value;
  return 0;
}
function puxarTiro(orig, dir, bala, queda) {
  XR.headWorldPosition(_imaOlho);
  _imaFrente.set(0, 0, -1).applyQuaternion(vistaMundo());
  _imaTiro.alcance = alcanceDoIma(); _imaTiro.bala = bala; _imaTiro.queda = queda;
  const m = Ima.mede(orig, dir);   // para o diário: a mira do jogador, antes do ímã
  if (m) m.barrado = bloqueioDoTiro(orig, dir, m.d) < m.d - 1;
  const w = XRArma.vistas();
  if (w) {
    const reta = olho => Ima.mede(olho, _v2.copy(w.massa).sub(olho).normalize());
    const outro = OlhoAprendido.tiro(reta(w.usado), reta(w.outro), performance.now());
    if (m) m.outro = outro;
  }
  DiarioVR.linha(m);
  Ima.puxa(orig, dir, _imaTiro);
  if (m) m.recusado = Ima.recusou;
}

const Reticula = createReticula({
  root: scene, heightAt, grassTop: 1.4 * CFG.GRASS_HEIGHT,
  combate: ehCombate, grama: gramaNoCaminho, los: linhaDeVisada,
});
const _rtOlho = new THREE.Vector3(), _rtDir = new THREE.Vector3();
const _rtLists = [_aaVazio, _aaVazio, _aaVazio, _aaVazio];
const _rtQuadro = { dt: 0, ativa: false, eye: _rtOlho, dir: _rtDir, range: 0, lists: _rtLists };
let _reticulaVermelha = false;
function reticulaDoQuadro(dt) {
  const q = _rtQuadro;
  q.dt = dt;
  q.ativa = state.started && !XR.presenting && !state.flying && !tiroBloqueado() && !window.__BR_espectador;
  if (q.ativa) {
    oclusaoDoQuadro();
    miraOrigem(_rtOlho);
    miraDirecao(_rtDir);
    // o alcance da arma, e nunca além do que a névoa deixa ver (a régua da assistência)
    const neblina = scene.fog ? scene.fog.near + (scene.fog.far - scene.fog.near) * 0.5 : Infinity;
    q.range = Math.min(alcanceUtil(gun, adsT), neblina);
    _rtLists[0] = window.__MP_remotePlayers || _aaVazio;
    _rtLists[1] = extrasDaMira(); _rtLists[2] = Bosses; _rtLists[3] = Enemies.list;
  }
  const r = Reticula.step(q);
  if (r.vermelha !== _reticulaVermelha) {
    _reticulaVermelha = r.vermelha;
    ui.crosshair.classList.toggle('inimigo', r.vermelha);
  }
}
const _aaQuadro = { dt: 0, eye: null, yaw: 0, pitch: 0, fov: 75, aspect: 1, inYaw: 0, inPitch: 0,
  strafe: 0, ads: 0, weapon: 'rifle', assist: false, autoFire: false, canFire: false, maxRange: 0,
  lists: _aaLists };
function applyTouchLook(dt) {
  if (!Touch.enabled) return;   // desktop: o mouse é do PointerLockControls, intocado
  const look = Touch.takeLook();
  const cfg = Touch.cfg;
  /* a grade de oclusão se monta aos poucos (orçamento por quadro) desde que
     a assistência está LIGADA, não só quando o dedo mexe: senão o primeiro
     arrasto do combate cairia com tudo pendente (e pendente = não assiste) */
  if ((cfg.assist || cfg.autoFire) && !XR.presenting) oclusaoDoQuadro();
  /* sensibilidade: ajuste do jogador × razão Y/X × razão das tangentes do
     zoom (P1-4/P1-5). A base do zoom é o FOV do quadril do momento (85
     correndo), para o sprint não mexer na sensibilidade. O `pointerSpeed`
     do mouse (degrau 0,75/0,36) não é mais lido aqui. */
  const adsK = adsT * adsT * (3 - 2 * adsT);
  const k = Touch.lookScale(fovCur, state.driving ? 72 : lerp(75, 85, sprintT), adsK);
  lookRadians(look.dx, look.dy, Touch.lookSens, cfg.ratioY, k, _aaGiro);
  _euler.setFromQuaternion(camera.quaternion);
  let dYaw = _aaGiro.yaw, dPitch = _aaGiro.pitch;
  /* XR e mouse nunca recebem assistência; veículo e morte também não. E o
     BR tem estados em que `player.dead` é falso e a vista não é de combate:
     nave e queda (`__BR_freeze`, o mesmo portão do tiro) e espectador
     (`enterSpectator` devolve `dead = false`). `lookIsTouch`: quem mexeu
     neste quadro foi um DEDO — mouse sob ?mobile=1 não ganha assistência. */
  if ((cfg.assist || cfg.autoFire) && Touch.lookIsTouch && !XR.presenting && !state.driving && !state.flying &&
      !player.dead && !state.paused && !window.__BR_freeze && !window.__BR_espectador) {
    const q = _aaQuadro;
    q.dt = dt; q.eye = camera.position; q.yaw = _euler.y; q.pitch = _euler.x;
    q.fov = camera.fov; q.aspect = camera.aspect; q.inYaw = dYaw; q.inPitch = dPitch;
    q.strafe = Touch.getMove().x; q.ads = adsK; q.weapon = weaponClass(gun);
    q.assist = cfg.assist; q.autoFire = cfg.autoFire; q.canFire = gun.mag > 0 && !gun.reloading;
    // alcance visível: metade da faixa da neblina (a névoa engole o resto)
    q.maxRange = scene.fog ? scene.fog.near + (scene.fog.far - scene.fog.near) * 0.5 : 0;
    _aaLists[0] = window.__MP_remotePlayers || _aaVazio;
    _aaLists[1] = extrasDaMira(); _aaLists[2] = Bosses; _aaLists[3] = Enemies.list;
    const r = AimAssist.step(q);
    dYaw = r.yaw; dPitch = r.pitch;
    Touch.setAutoFire(r.fire);
  } else Touch.setAutoFire(false);
  if (!dYaw && !dPitch) return;
  if (state.flying && !XR.presenting) {
    mirarHeli(dYaw, dPitch);
    return;
  }
  _euler.y += dYaw;
  _euler.x = clampPitch(_euler.x + dPitch);
  camera.quaternion.setFromEuler(_euler);
  // o balanço da arma é alimentado pelo MESMO sinal que o mousemove daria
  mouse.swayX += look.dx;
  mouse.swayY += look.dy;
}

/* ONDE FICAM OS PÉS DO JOGADOR DE HEADSET NESTE FRAME. Fonte única das
   QUATRO chamadas de `XR.place` deste arquivo (câmera, menu/pausa,
   cinemática e a ação RECENTRAR): duplicar a escolha em quatro pontos do
   arquivo mais quente do repo é como as duas metades de um contrato deixam
   de concordar.

   VOANDO, O CORPO DO JOGADOR É O ASSENTO — não `player.pos`. `Heli.update`
   escreve `player.pos` na COTA DO TERRENO debaixo do helicóptero, e o
   comentário de lá diz por quê ("player acompanha (recentra grama/chunks)"):
   no monitor quem desenha a cena voando é a câmera de PERSEGUIÇÃO, que não
   olha `player.pos`. Em XR não existe perseguição — o rig VAI para onde o
   jogo mandar. Medido: helicóptero a 22,54 m, olho do jogador a 2,85 m,
   20,95 m fora da cabine desenhada, VOANDO. `Heli.assentoXR` é a fonte
   própria do rig (js/heli.js); `player.pos` continua sendo exatamente o que
   sempre foi para o resto do jogo — mira dos inimigos, dano da zona e o
   estado mandado ao servidor, que tem anti-teleporte.

   DENTRO DE VEÍCULO quem responde é js/xr/xrveiculo.js: o olho no banco, a
   vista acompanhando a curva (ou não, por preferência) e a cabine em volta. O
   giro dele entra em `XR.giro.yaw`, por isso `xrYaw` é relido aqui. */
const VistaVeiculo = criarVistaVeiculo({ THREE, camera, XR, carro: () => Car, heli: () => Heli, state, tato: XRTato,
  fontes: () => { const s = renderer.xr.getSession && renderer.xr.getSession(); return s ? s.inputSources : null; },
  ocupados: () => (window.__BR_active || !Transito ? window.__BR_takenCars : Transito.ocupados),
  armazem: (() => { try { return window.localStorage; } catch { return null; } })() });
let quadrosDeJogo = 0, Lampadas = null, Transito = null, Racha = null, Guincho = null, Manobras = null, Barro = null, Confronto = null, Frentista = null;   // Transito: os carros da estrada (só solo), no fim do init
function prepararVeiculos() { const g = VistaVeiculo.preparar(XR.presenting || vrAVista); if (g) prewarm.schedule(g); }
/* o caminhão do comboio sai do GLB da frota, que chega depois do boot. Com o jogo
   andando o programa dele compila em segundo plano: o comboio só vem minutos depois */
function prepararEventos() {
  /* com o jogo andando e nada na pista, o programa da lataria vai para a fila que drena no solo (drenarNoSolo, outro
     quadro): assar e compilar no mesmo quadro eram 50 + 22 ms num celular lento */
  const ja = state.started && (Eventos.atual || XR.presenting || window.__MP_active);
  if (EventosVista && !EventosVista.pronto && noSeed(() => EventosVista.prepararCaminhao())) for (const m of EventosVista.malhas.slice(2)) (ja ? prewarm.warm : prewarm.schedule)(m);
}
/* A FILA DO AQUECIMENTO NO SOLO (js/prewarm.js, `drenar`): o que o menu entregou e o clique não esperou, e o que chegou com
   o jogo andando. Sem isto ela só andava na pausa, e o primeiro bloqueio compilava a lataria dos caminhões no meio da
   estrada. Uma raiz por fatia, depois da entrada (nada liga nos 7 s dela, test/solo-sem-compilar) e antes do primeiro evento
   (28 s, RITMO_EVENTO.PRIMEIRO_S). No headset não: o `warm` compila para a tela, e a chave do headset é outra */
const DRENA_DEPOIS_S = 8;
function drenarNoSolo() {
  if (prewarmBusy || XR.presenting || window.__BR_active || window.__MP_active || state.gameTime < DRENA_DEPOIS_S || !prewarm.stats.queued) return;
  prewarmBusy = true;
  Promise.resolve(prewarm.drenar()).catch(() => {}).finally(() => { prewarmBusy = false; });
}
function eventosDoQuadro(dt, t) {
  if (window.__BR_active || window.__MP_active) { if (Eventos.atual) Eventos.recomecar(); } else Eventos.update(dt);
  FrotaDeEvento.seguir(Eventos.cena, dt);
  EventosVista.update(dt, t, 1 - 0.45 * (scene.userData.noite || 0), scene.userData.noite || 0);
}
let _xrAgachaBotao = false;
let _xrAgacha = 0;   // 0..1: agachado pelo BOTÃO (agachar de verdade já baixa a cabeça sozinho)
function placeRigXR() {
  const banco = VistaVeiculo.quadro();
  if (banco) { xrYaw = XR.giro.yaw; XR.place(banco.x, banco.y, banco.z, xrYaw, false, 0, true); }
  else XR.place(player.pos.x, player.pos.y, player.pos.z, xrYaw,
    /* a pé no chão a cota pode ser suavizada (degrau); no ar, no carro, na nave
       e na queda ela é a trajetória e vai crua. E o botão de agachar BAIXA a vista */
    player.onGround && !state.driving && !player.dead && !window.__BR_freeze,
    _xrAgacha);
}

/* ================================================================
   A VISTA DO QUADRO É RESOLVIDA ANTES DO TIRO (fora de XR, fora do carro).

   O `tick()` rodava `shootUpdate` antes de `applyTouchLook` e de
   `applyFpsCamera`, e a posição da câmera só era escrita lá. O disparo lia a
   câmera do QUADRO ANTERIOR: sem o giro do dedo daquele quadro (0,733° =
   64 cm a 50 m arrastando o ATIRAR a 44 °/s), sem o puxão da assistência
   (0,26°), com a origem um passo atrás andando de lado (8,7–9,7 cm) — e a
   mola do recuo, integrada DEPOIS do tiro, desenhava a retícula num lugar e
   mandava a bala para o outro (0,46° no fuzil, 1,9° na bazuca). Medido pelo
   validador (laudo `7515734`, M1/A7) e por test/mira-quadro.test.js.

   Agora a vista é resolvida em duas metades, e a primeira roda ANTES do tiro:
   · `orientarVista` — olhar do toque já aplicado, molas do recuo, respiração
     da luneta, tremor e inclinação: a ORIENTAÇÃO final do quadro;
   · `posicionarOlho` — altura do olho, bob, mergulho do pouso e tremor: a
     POSIÇÃO final do quadro.
   O coice do próprio tiro entra na mola e aparece no quadro SEGUINTE (a arma
   dá o tranco no mesmo quadro — `kickZ`/`kickRot` continuam na metade da
   arma). É o que faz a bala sair pela retícula desenhada em TODO tiro da
   rajada, não só no primeiro.

   O mouse do desktop gira a câmera no próprio `mousemove` (PointerLockControls)
   e continua girando: nada nele atrasava, e nada piora.

   EM XR NADA MUDA DE ORDEM. O contrato de frame do XR (corpo depois da arma,
   `XRArma.aplicar` depois da câmera) mora mais abaixo, e o tiro em XR sai da
   MÃO, não da câmera. A cinemática da cidade também fica na ordem antiga: lá a
   câmera é dela, e nenhum tiro sai (`tiroBloqueado`).

   VOANDO E NA VOLTA DO VEÍCULO, A MESMA REGRA (laudo `6aeda6c`, M6). A 1ª
   versão deixou helicóptero e `driveBlend` na ordem antiga por "a câmera ser
   de outro dono" — e a retícula continua na tela nos dois casos, porque o
   tiro é possível (porta do helicóptero; a pé, com a câmera ainda voltando).
   O disparo lia a câmera de perseguição do quadro anterior: o 1º tiro 0,5 s
   depois de entrar no helicóptero passava a 72 cm da retícula a 10 m; em voo
   para a frente fazendo curva, 2,3 m a 50 m; 82 cm a 50 m saindo do carro.
   Agora, fora do carro, o quadro faz na ordem: `Heli.update` (voando — o
   helicóptero anda antes, e a bala nasce onde ele é DESENHADO), o olhar, a
   vista, o olho e a câmera de perseguição (`carCameraUpdate`); só então o
   tiro. DIRIGINDO continua na ordem antiga, e de propósito: o carro é da
   física (`stepPhysics` roda depois do tiro) e dirigindo não se atira. */
let _shakeX = 0, _shakeY = 0;
/* overlay de luneta: só miras tipo 'overlay' (DMR/snipers/luneta 2x), e só
   quando o ADS está quase completo — o jogador nunca fica sem referência */
function escopoK() {
  const activeSight = WeaponRig.activeSight(gun);
  return (activeSight && activeSight.reticle === 'overlay') ? clamp((adsT - 0.7) / 0.3, 0, 1) : 0;
}
function orientarVista(dt, t) {
  // ---- screen shake (trauma decai, intensidade = trauma²) ----
  trauma = Math.max(0, trauma - dt * 1.7);
  const sh = trauma * trauma;
  const shakeRoll = (Math.sin(t * 41) * 0.5 + Math.sin(t * 23.7) * 0.5) * sh * 0.05;
  _shakeX = Math.sin(t * 37.2) * sh * 0.05;
  _shakeY = Math.cos(t * 43.7) * sh * 0.05;

  // ---- molas do recoil (o que já estava no ar; o coice deste quadro vem depois) ----
  recoil.pitchVel += (-recoil.pitch * 210 - recoil.pitchVel * 15) * dt;
  recoil.pitch += recoil.pitchVel * dt;
  recoil.yawVel += (-recoil.yaw * 210 - recoil.yawVel * 15) * dt;
  recoil.yaw += recoil.yawVel * dt;

  const breath = (Math.sin(t * 1.5) * 0.0011 + Math.sin(t * 0.83) * 0.0007) * escopoK();

  // aplica delta do recoil + respiração na rotação da câmera (compatível com PointerLock)
  _euler.setFromQuaternion(camera.quaternion);
  _euler.x += (recoil.pitch - recoil.applied) + (breath - breathApplied);
  _euler.y += (recoil.yaw - recoil.appliedYaw);
  breathApplied = breath;
  recoil.applied = recoil.pitch;
  recoil.appliedYaw = recoil.yaw;
  const strafe = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
  const slideK = clamp(player.slideT / 0.78, 0, 1);
  deathK = player.dead ? Math.min(1, deathK + dt * 1.5) : 0;
  leanRoll = damp(leanRoll, state.driving ? 0 : (-strafe * 0.014 - slideK * 0.06), 7, dt);
  _euler.z = shakeRoll + leanRoll + deathK * 0.85; // tomba ao morrer
  _euler.x = clamp(_euler.x, -1.55, 1.55);
  /* EM VR A CABEÇA É DO JOGADOR. O jogo move os PÉS — o rig — e o three
     escreve a câmera com a pose do headset relativa a esse pai. Tudo que
     mexeria a cabeça de fora (recoil, screen shake, tombo da morte, roll de
     strafe) continua sendo CALCULADO porque alimenta a arma e o HUD, mas não
     chega na câmera: arrastar a vista de quem está com o aparelho na cara é
     enjoo, não game feel. O giro do rig fica em 0 — girar o mundo sob o
     jogador é a mesma armadilha, e giro artificial é da Fase 3 (snap turn). */
  if (XR.presenting) placeRigXR();
  else camera.quaternion.setFromEuler(_euler);
}

/* ---- posição do olho: altura (agachar), bob, dip de pouso, shake ----
   Idempotente dentro do quadro: roda antes do tiro e de novo na metade da
   arma, e as duas escritas coincidem — a não ser que algo mova o jogador
   depois do disparo (o canhão do circo, a cama elástica), e aí a tela mostra
   onde ele terminou o quadro, como sempre mostrou. */
function posicionarOlho() {
  // altura do olho, bob e dip só existem fora do VR: no headset a altura vem
  // do aparelho (`local-floor`) e agachar é agachar de verdade
  if (XR.presenting) return;
  const eyeH = lerp(1.62, 1.04, player.crouchT) * (1 - deathK * 0.78); // cai no chão ao morrer
  const bobScale = 1 - adsT * 0.82;
  const bobY = Math.sin(player.bobTime * 2) * 0.046 * player.bobAmp * bobScale;
  const bobX = Math.cos(player.bobTime) * 0.034 * player.bobAmp * bobScale;
  _v2.set(1, 0, 0).applyQuaternion(camera.quaternion);
  camera.position.copy(player.pos);
  camera.position.y += eyeH + bobY * 0.55 + player.landDip;
  camera.position.addScaledVector(_v2, bobX * 0.4 + _shakeX);
  camera.position.y += _shakeY;
}

/* `vistaPronta`: o `tick()` já resolveu a orientação deste quadro ANTES do
   tiro (ver `orientarVista`). Aqui só falta a metade da ARMA.
   `olhoPronto`: a POSIÇÃO também, e ela não pode ser reescrita — a câmera de
   perseguição já misturou o olho com ela (voando, ou voltando do veículo), e
   `posicionarOlho` aqui a arrancaria de volta para dentro da cabeça. */
function applyFpsCamera(dt, t, vistaPronta = false, olhoPronto = false) {
  if (!vistaPronta) orientarVista(dt, t);
  if (!olhoPronto) posicionarOlho();
  recoil.kickZ = damp(recoil.kickZ, 0, 13, dt);
  recoil.kickRot = damp(recoil.kickRot, 0, 11, dt);
  const scopedK = escopoK();
  const bobScale = 1 - adsT * 0.82;
  const bobY = Math.sin(player.bobTime * 2) * 0.046 * player.bobAmp * bobScale;
  const bobX = Math.cos(player.bobTime) * 0.034 * player.bobAmp * bobScale;

  // ---- sway da arma (acompanha o mouse com atraso) ----
  const swTX = clamp(-mouse.swayX * 0.0021, -0.09, 0.09);
  const swTY = clamp(-mouse.swayY * 0.0021, -0.09, 0.09);
  mouse.swayX = 0; mouse.swayY = 0;
  swayRot.x = damp(swayRot.x, swTY * (1 - adsT * 0.7), 9, dt);
  swayRot.y = damp(swayRot.y, swTX * (1 - adsT * 0.7), 9, dt);
  swayPos.x = damp(swayPos.x, swTX * 0.55, 9, dt);
  swayPos.y = damp(swayPos.y, -swTY * 0.4, 9, dt);

  // ---- troca de arma (abaixa/levanta) + pose de sprint (arma erguida, CoD) ----
  switchAnim = Math.min(1, switchAnim + dt * 3.4);
  const ads = adsT * adsT * (3 - 2 * adsT); // smoothstep
  const lower = 1 - switchAnim;
  const sprintPose = sprintT * (1 - ads) * (gun.reloading ? 0.25 : 1);

  // ---- recarga em fases: inclina -> tira o pente -> encaixa -> tapa -> ferrolho ----
  // (fases calculadas ANTES da pose: a inclinação compõe com o quaternion de ADS)
  let slap = 0, boltK = 0, tilt = 0, reloadK = 0;
  if (gun.reloading) {
    reloadK = clamp(1 - (gun.reloadEnd - t) / gun.reloadTime, 0, 1);
    tilt = THREE.MathUtils.smoothstep(reloadK, 0, 0.16) * (1 - THREE.MathUtils.smoothstep(reloadK, 0.8, 0.97));
    slap = Math.sin(clamp((reloadK - 0.66) / 0.12, 0, 1) * Math.PI);
    boltK = Math.sin(clamp((reloadK - 0.82) / 0.15, 0, 1) * Math.PI);
  }

  // pose hip↔ADS: posição E rotação vêm do rig — a mira ativa define o eixo
  // óptico que precisa terminar no -Z da câmera (slerp, não Euler solto)
  const hipPose = WeaponRig.hipPose(gun);
  const adsPose = WeaponRig.adsPose(gun);
  weaponRoot.position.lerpVectors(hipPose.pos, adsPose.pos, ads);
  weaponRoot.quaternion.slerpQuaternions(hipPose.quat, adsPose.quat, ads);
  weaponRoot.position.x += (bobX * 0.55 + swayPos.x) * bobScale - sprintPose * 0.055;
  weaponRoot.position.y += (bobY + swayPos.y) * bobScale + Math.sin(t * 1.7) * 0.0035 * (1 - adsT)
                         - lower * 0.3 - sprintPose * 0.02 - tilt * 0.07;
  weaponRoot.position.z += sprintPose * 0.07;
  _poseEuler.set(
    swayRot.x + sprintPose * 0.55 - lower * 0.7 + tilt * 0.32,
    swayRot.y + sprintPose * 0.24,
    swayRot.y * 0.6 + leanRoll * 2.2 + sprintPose * 0.2 - tilt * 0.38);
  weaponRoot.quaternion.multiply(_poseQ.setFromEuler(_poseEuler));

  // âncoras com authority 'clip' pertencem ao AnimationMixer do GLB (sniper
  // Agulha): a coreografia procedural NÃO pode escrever nelas
  const magProc = gun.parts.mag && gun.parts.mag.userData.authority !== 'clip';
  if (gun.reloading) {
    const magOut = THREE.MathUtils.smoothstep(reloadK, 0.14, 0.3);
    const magIn = THREE.MathUtils.smoothstep(reloadK, 0.48, 0.66);
    const magDrop = magOut * (1 - magIn);
    if (magProc) {
      const b = gun.parts.mag.userData.base;
      gun.parts.mag.position.y = b.y - magDrop * 0.19;
      gun.parts.mag.rotation.x = b.rx - magDrop * 0.55;
    }
  } else if (magProc) {
    const b = gun.parts.mag.userData.base;
    gun.parts.mag.position.y = b.y;
    gun.parts.mag.rotation.x = b.rx;
  }
  // mão esquerda acompanha o pente durante a recarga (sai da arma e volta)
  if (gun.parts.handL) {
    const hb = gun.parts.handL.userData.base;
    if (gun.reloading) {
      if (gun.parts.mag && gun.parts.mag.userData.authority !== 'clip') {
        // arma com pente PROCEDURAL: a mão persegue o pente (sai e volta)
        const grab = THREE.MathUtils.smoothstep(reloadK, 0.06, 0.18) * (1 - THREE.MathUtils.smoothstep(reloadK, 0.72, 0.85));
        _v1.copy(gun.parts.mag.position); _v1.y -= 0.08; _v1.z += 0.03;
        gun.parts.handL.position.lerpVectors(hb.p, _v1, grab);
        gun.parts.handL.rotation.x = hb.rx + grab * 0.5;
      } else if (gun.parts.pump) { // escopeta: mão à porta inserindo cartuchos
        const grab = THREE.MathUtils.smoothstep(reloadK, 0.15, 0.3) * (1 - THREE.MathUtils.smoothstep(reloadK, 0.85, 0.95));
        const bob = Math.abs(Math.sin(reloadK * Math.PI * 5)) * 0.025;
        // o ponto é da ARMA; a mão pode morar na telha, que tem posição própria
        const telha = gun.parts.handL.parent === gun.parts.pump ? gun.parts.pump.position : _v1.set(0, 0, 0);
        gun.parts.handL.position.set(lerp(hb.p.x, 0.05 - telha.x, grab), lerp(hb.p.y, -0.05 + bob - telha.y, grab), lerp(hb.p.z, 0.06 - telha.z, grab));
      } else {
        // sniper (pente clip-owned, animado pelo GLB) e bazuca: mão no apoio dianteiro,
        // sem gesto de porta indevido nem perseguir um nó dirigido pelo clip
        gun.parts.handL.position.copy(hb.p);
        gun.parts.handL.rotation.x = hb.rx;
      }
    } else {
      gun.parts.handL.position.copy(hb.p);
      gun.parts.handL.rotation.x = hb.rx;
    }
  }
  // animação de cura: arma abaixa, vinheta verde pulsa
  healAnimT = Math.max(0, healAnimT - dt);
  if (healAnimT > 0) {
    const hk = Math.sin(Math.min(1, (1.3 - healAnimT) / 1.3) * Math.PI);
    weaponRoot.position.y -= hk * 0.16;
    weaponRoot.rotation.x -= hk * 0.35;
    setOpacityOnce(ui.healFx, (hk * 0.9).toFixed(2));
  } else if (player.healPool > 0) {
    setOpacityOnce(ui.healFx, '0.35');
  } else {
    setOpacityOnce(ui.healFx, '0');
  }

  // ciclo pós-tiro (bomba da escopeta / ferrolho) — a fase usa a duração REAL
  // do ciclo desta arma (cadência), não um valor fixo
  gun.cycleT = Math.max(0, gun.cycleT - dt);
  const cycleDur = gun.cycleDur || (gun.pellets > 1 ? 0.55 : 0.32);
  if (gun.parts.pump) {
    const ph = gun.cycleT > 0 ? Math.sin((1 - gun.cycleT / cycleDur) * Math.PI) : 0;
    gun.parts.pump.position.z = gun.parts.pump.userData.z0 + ph * 0.09;
  }
  if (gun.parts.bolt && gun.parts.bolt.userData.authority !== 'clip') {
    const ph = gun.cycleT > 0 ? Math.sin((1 - gun.cycleT / cycleDur) * Math.PI) : 0;
    gun.parts.bolt.position.z = gun.parts.bolt.userData.z0 + (ph + boltK) * 0.05;
  }

  weaponKick.position.z = recoil.kickZ;
  weaponKick.position.y = -slap * 0.03;
  weaponKick.rotation.x = recoil.kickRot + slap * 0.07;
  // na luneta, vê só o retículo; quem assiste não segura a arma de quem morreu
  weaponRoot.visible = !state.driving && !state.flying && scopedK < 0.85 && !window.__BR_espectador;

  // modelos GLB: animações embutidas da arma + rig de miras/mecanismos + IK
  WeaponRig.update(dt, t, gun, adsT);
  /* EM XR O CORPO É RESOLVIDO DEPOIS DA ARMA, NÃO AQUI — ver o segundo
     `FpBody.update` logo depois do `XRArma.aplicar`, no tick. Aqui a arma
     ainda está na pose de DESKTOP: o IK resolvia a mão contra ela e a arma era
     movida para o controle em seguida, no mesmo frame. Medido no render, com o
     headset a 1,70 m: a mão direita do boneco a 0,4805 m da empunhadura que
     aparece na tela — e 0,0000 m se medida aqui dentro, que é a mesma reta
     comparada consigo mesma. */
  if (!XR.presenting) FpBody.update(dt, t);

  // ---- flash do cano ----
  muzzleT = Math.max(0, muzzleT - dt);
  const mk = muzzleT / 0.05;
  muzzleMatFlash.opacity = mk * 0.95;
  muzzleLight.intensity = mk > 0 && naCenaVisivel(muzzle) ? mk * 26 : 0;
  if (muzzleLight.intensity > 0) muzzle.getWorldPosition(muzzleLight.position);
  Car.farol(muzzleLight, Env.nightK, olhoMundo.position);   // dirigindo de noite, o clarão vira farol

  // ---- luneta: overlay + sensibilidade do mouse reduzida no zoom ----
  setOpacityOnce(ui.scope, scopedK.toFixed(2));
  controls.pointerSpeed = lerp(1, gun.adsFov < 40 ? 0.36 : 0.75, ads);

  // ---- FOV: 75 base, 85 correndo, ADS por arma (55 / 62 / 26) ----
  // faca: botão direito é pose de guarda, sem zoom de arma de fogo
  if (XR.presenting) {
    /* Em VR quem manda na vista é a LENTE: o three reescreve a projeção a cada quadro.
       Escrever o fov daqui não mudava a imagem e refazia as sombras a cada mirada e
       corrida; pior, refazia para o cone da luneta (26°) e o resto do olho ficava sem.
       As cascatas se refazem só quando a lente muda (a tolerância é o tremor da pose). */
    const P = camera.projectionMatrix.elements;
    if (Math.abs(P[0] - lenteX) > 1e-3 || Math.abs(P[5] - lenteY) > 1e-3) { lenteX = P[0]; lenteY = P[5]; csmDirty = true; }
  } else {
    const fovTarget = state.driving ? Car.visao() : lerp(lerp(75, 85, sprintT), gun.melee ? 75 : gun.adsFov, ads);
    const newFov = damp(fovCur, fovTarget, 11, dt);
    if (Math.abs(newFov - fovCur) > 0.001 || lenteX) {   // lenteX: a sessão acabou e o fov ainda é o da lente
      fovCur = newFov; lenteX = lenteY = 0;
      camera.fov = fovCur;
      camera.updateProjectionMatrix();
      csmDirty = true;
    }
  }

  // ---- mira dinâmica (abre com movimento, some no ADS) ----
  const spd = Math.hypot(player.vel.x, player.vel.z);
  const gap = 7 + spd * 1.4 + trauma * 18 + (player.onGround ? 0 : 9);
  const gapPx = gap.toFixed(1) + 'px';
  if (ui.crosshair.__hudGap !== gapPx) { ui.crosshair.__hudGap = gapPx; ui.crosshair.style.setProperty('--gap', gapPx); }
  /* A RETÍCULA SÓ APARECE QUANDO DIZ A VERDADE (M6): some quando nenhum tiro
     pode sair — o MESMO portão do `shootUpdate` (nave, queda, paraquedas,
     espectador, morto, dirigindo, pausa). Medido pelo validador: na nave ela
     ficava com opacidade 1 e `__BR_freeze` ligado. E some quando existe uma
     referência ADS válida na tela (faca: nunca some). Voando CONTINUA: dá pra
     atirar da porta do helicóptero. */
  setOpacityOnce(ui.crosshair, (tiroBloqueado() || WeaponRig.sightRefK(gun, adsT) > 0.5) ? '0' : '1');

  // flash de dano decai + indicador de direção
  flashT = Math.max(0, flashT - dt * 1.4);
  setOpacityOnce(ui.damageFlash, Math.min(1, flashT * 1.6).toFixed(2));
  dmgDirT = Math.max(0, dmgDirT - dt);
  setOpacityOnce(ui.dmgDir, dmgDirT > 0 ? '1' : '0');
  // tinta azulada quando a câmera mergulha
  setOpacityOnce(ui.waterTint, camera.position.y < WATER_LEVEL ? '1' : '0');
}

/* ================================================================
   TIRO — hitscan com raycast, recoil com padrão, balística visual
   ================================================================ */
/* ---- inventário, pontuação, kit médico ---- */
const inventory = { nades: 3, nadesMax: 5, medkits: 1, medkitsMax: 3, meat: 0, meatMax: 6 };
let healAnimT = 0;
/* a carne só ocupa lugar quando há alguma: caçar não mudava nada na tela */
const invCarne = Object.assign(document.createElement('div'), { id: 'invCarne', className: 'invItem', hidden: true, innerHTML: '<span class="ic">🍖</span><span></span><small>F</small>' });
ui.invMed.after(invCarne);
/* e o lanche da estrada, enquanto faz efeito */
const invLanche = Object.assign(document.createElement('div'), { id: 'invLanche', className: 'invItem', hidden: true, innerHTML: '<span class="ic">🍔</span><span></span>' });
invCarne.after(invLanche);
/* os ovos do frete e o tempo que resta (js/frete.js) */
const invOvos = Object.assign(document.createElement('div'), { id: 'invOvos', className: 'invItem', hidden: true, innerHTML: '<span class="ic">🥚</span><span></span>' });
invLanche.after(invOvos);
/* o lugar no racha e quanto falta (js/racha.js) */
const invRacha = Object.assign(document.createElement('div'), { id: 'invRacha', className: 'invItem', hidden: true, innerHTML: '<span class="ic">🏁</span><span></span>' });
invOvos.after(invRacha);
/* a nota de quem vai de carona, e o prazo de quem tem pressa (js/carona.js) */
const invCarona = Object.assign(document.createElement('div'), { id: 'invCarona', className: 'invItem', hidden: true, innerHTML: '<span class="ic">🙋</span><span></span>' });
invOvos.after(invCarona);
const mostrarCarona = (n, s) => { invCarona.hidden = n < 0; invCarona.children[1].textContent = n < 0 ? '' : `${n}★` + (s === null ? '' : ` · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); };
const mostrarRacha = (lugar, m) => { invRacha.hidden = !lugar; invRacha.children[1].textContent = `${lugar}º · ${m} m`; };
const mostrarFrete = (n, s) => { invOvos.hidden = !n; invOvos.children[1].textContent = `${n} · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const mostrarLanche = s => { invLanche.hidden = !s; invLanche.children[1].textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function updateInvHUD() {
  invCarne.hidden = !inventory.meat; invCarne.children[1].textContent = inventory.meat;
  ui.nadeCount.textContent = inventory.nades;
  ui.medCount.textContent = inventory.medkits;
  ui.meatCount.textContent = inventory.meat;   // no botão COMER do celular
  ui.invNade.classList.toggle('zero', inventory.nades === 0);
  ui.invMed.classList.toggle('zero', inventory.medkits === 0);
}
let score = 0, kills = 0;
function addScore(pts, isKill) {
  score += pts;
  if (isKill) kills++;
  ui.scoreVal.textContent = score;
  ui.killsVal.textContent = kills;
}
function useMedkit(t) {
  if (inventory.medkits <= 0 || player.dead || player.health >= player.maxHealth - 1) return;
  inventory.medkits--;
  player.healPool = 65; // cura ao longo do tempo
  healAnimT = 1.3;      // animação da mão erguendo o kit
  SFX.medkit();
  updateInvHUD();
}
/* o que cada gesto do corpo faria NESTE instante (js/xr/xrweapon.js, `pode`): as
   mesmas condições das funções acima e abaixo */
const _pode = { kit: false, granada: false, comer: false, mira: false };
function podeAgora() {
  const dentro = state.driving || state.flying, ferido = player.health < player.maxHealth - 1;
  _pode.kit = ferido && inventory.medkits > 0;
  _pode.comer = ferido && inventory.meat > 0;
  _pode.granada = !dentro && inventory.nades > 0;
  _pode.mira = !dentro && WeaponRig.miras(gun) > 1;
  return _pode;
}
function eatMeat() {
  if (inventory.meat <= 0 || player.dead || player.health >= player.maxHealth - 1) return;
  inventory.meat--;
  player.healPool = 38;
  healAnimT = 1.0;
  SFX.eat();
  updateInvHUD();
}

/* ---- recarga (por arma) ---- */
function updateAmmoHUD() {
  ui.ammoMag.textContent = gun.melee ? '—' : gun.mag;
  ui.ammoMag.classList.toggle('empty', !gun.melee && gun.mag === 0);
  ui.ammoReserve.textContent = gun.melee ? '' : '| ' + gun.reserve;
  ui.weaponName.textContent = gun.name;
}
/* O PORTÃO DO TIRO, fonte única: morto, dirigindo, pausado, nave/queda/
   paraquedas/espectador do BR (`__BR_freeze`) e a cinemática da cidade. É
   lido pelo `shootUpdate` e pela retícula — retícula visível com o tiro
   travado é a tela mentindo (M6). No helicóptero PODE atirar (porta aberta);
   dirigindo não — as mãos estão no volante. DE HEADSET o piloto também não: a
   arma, a mira e a munição ficam ocultas na cabine, e o gatilho gastava bala às
   cegas. */
function tiroBloqueado() {
  return state.driving || (state.flying && XR.presenting) || state.paused || player.dead || !!window.__BR_freeze || state.cinematic;
}
function reloadBlocked() { // mesma condição do gate de tiro: morto/dirigindo/pausado/nave/cinemática
  return player.dead || state.driving || state.paused || window.__BR_freeze || state.cinematic
    // arma no coldre não recarrega: não há mão na arma para começar nem para terminar
    || (XR.presenting && !XRArma.empunhada());
}
function startReload(t) {
  if (reloadBlocked()) return; // R dirigindo/morto não toca SFX nem recarrega
  if (gun.reloading || gun.mag === gun.magSize || gun.reserve <= 0) return;
  gun.reloading = true;
  XRTato.emitir('recarga', { mao: 'right' });   // carregador sai
  gun.reloadEnd = t + gun.reloadTime;
  // escopeta: cartucho a cartucho ao longo da MESMA duração (a bomba continua
  // percorrendo o curso inteiro); o último cartucho entra no reloadEnd.
  if (gun.parts.pump) {
    gun.reloadPerShell = gun.reloadTime / Math.max(1, gun.magSize - gun.mag);
    gun.nextShellT = t + gun.reloadPerShell;
  }
  SFX.reload(!!gun.parts.pump);
}
function finishReload() {
  if (reloadBlocked()) return; // recarga pendente só completa fora do estado bloqueado (sem soft-lock)
  const take = Math.min(gun.magSize - gun.mag, gun.reserve);
  gun.mag += take; gun.reserve -= take;
  XRTato.emitir('recarga-pronta', { mao: 'right' });   // ferrolho: forte e curto
  gun.reloading = false;
  updateAmmoHUD();
}
// avança a recarga a cada frame: ESCOPETA carrega 1 cartucho por vez (cancelável
// mantendo o parcial); as demais enchem o pente de uma vez no fim.
function updateReload(t) {
  /* GUARDAR A ARMA NO MEIO DA RECARGA ABORTA A RECARGA — e não come munição
     nenhuma, porque o débito de `reserve` só acontece em `finishReload`. Não
     basta BLOQUEAR (o `reloadBlocked` acima já faz isso): sem zerar a bandeira
     a recarga ficaria pendurada e retomaria de onde parou ao sacar de novo, e
     retomar esconde do jogador quanto falta. Ele recomeça, e sabe o que espera. */
  if (gun.reloading && XR.presenting && !XRArma.empunhada()) { gun.reloading = false; return; }
  if (!gun.reloading || reloadBlocked()) return;
  if (gun.parts.pump) {
    /* EM VR A ESCOPETA CARREGA COM A MÃO, UM CARTUCHO POR CHEGADA À PORTA.
       `consumirCartucho()` devolve `null` quando o módulo NÃO manda (fora de
       sessão, ou recarga iniciada pelo botão/teclado), e aí o relógio de
       `nextShellT` decide como sempre — o desktop não muda, e quem aperta Y em
       vez de fazer o gesto carrega na mesma cadência. Quem credita munição
       continua sendo esta função: o cancelamento, o parcial e o estorno têm uma
       regra só nos dois modos. */
    const xrCartucho = XRArma.consumirCartucho();
    const passaCartucho = xrCartucho === null ? t >= (gun.nextShellT || Infinity) : xrCartucho;
    if (passaCartucho && gun.mag < gun.magSize && gun.reserve > 0) {
      gun.mag += 1; gun.reserve -= 1; updateAmmoHUD(); SFX.reload(true);
      XRTato.emitir('recarga-pronta', { mao: 'right' });   // escopeta, cartucho a cartucho
      gun.nextShellT = t + (gun.reloadPerShell || gun.reloadTime);
    }
    if (gun.mag >= gun.magSize || gun.reserve <= 0) {   // o último entrou: a telha vai e volta
      gun.reloading = false;
      gun.cycleT = gun.cycleDur = 0.45;
    }
  } else if (t >= gun.reloadEnd) {
    finishReload();
  }
}

// Reaproveita o ponto que já bloqueou a bala, sem lançar outro raio.
function somImpacto(pos, lataria = false) {
  if (pos.distanceToSquared(olhoMundo.position) > 45 * 45) return;
  if (lataria) return SFX.impacto(pos, 'metal');
  const coisa = materialDoObstaculo(obstaclesNear(pos.x, pos.z), pos) || Structures.somDaParede(pos);
  if (coisa) return SFX.impacto(pos, coisa);
  const piso = pisoDoPe(pos);
  const duro = piso === 'asfalto' || piso === 'pedra' || piso === 'rocha';
  SFX.impacto(pos, duro ? 'pedra' : piso === 'agua' ? 'agua' : 'terra');
}

/* marcha ao longo do raio testando terreno e troncos (LOS barato em heightfield).
   `ignorar`: um veículo que não conta (ver `Veiculos`, depois do Heli) */
function rayBlockedAt(origin, dir, maxDist, ignorar = null) {
  const wallT = Structures.rayHit(origin, dir, maxDist, ignorar); // paredes e veículos inteiros param bala
  const lim = Math.min(maxDist, wallT);
  // o relevo desenhado, exato (js/terrain.js): a marcha de 1,6 m furava crista
  const chao = retaNoRelevo(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, lim);
  const obst = obstaculoNaReta(origin, dir, Math.min(lim, chao));
  if (obst < Infinity) return obst;
  return chao < Infinity ? chao : wallT;
}

/* OBSTÁCULO DO MAPA (árvore, pedra, cacto, barril, tenda, POI) na reta: a
   MESMA regra da consulta dos bots (js/obstaculos.js), contínua — círculo
   de raio r·√0,8, até 3,4 m acima do chão do ponto — ou, na fatia de
   tronco, na faixa absoluta de altura dela (trechoNaFaixa). Amostrada a
   cada 1,6 m, a bala só parava num cacto (0,31 m) se uma amostra caísse
   dentro dele: passava por metade das árvores e cactos que barram o bot, e
   parava metros depois da casca (test/paridade-semente/obstaculos-paridade.js).
   Devolve a distância da ENTRADA, ou Infinity.

   O cilindro que CONTÉM a origem não barra essa reta: a bala do jogador
   nunca nasce lá (o colisor o empurra a r + 0,42 m), mas a granada não
   colide com tronco e pode explodir no pé dele. Conter é estar DENTRO — na
   coluna e na faixa de altura: do helicóptero em cima do tronco a reta
   que desce ainda bate nele. */
const OBST_PASSO = 8; // metade da célula de 16 m: a vizinhança 3×3 do obstaclesNear cobre a reta
function obstaculoNaReta(origin, dir, lim) {
  if (!(lim > 0)) return Infinity;
  if (!Number.isFinite(lim)) lim = 1000;
  const A = dir.x * dir.x + dir.z * dir.z;
  if (A < 1e-12) return Infinity; // reta vertical não cruza cilindro de fora
  let melhor = Infinity, anterior = null;
  for (let d = 0; ; d += OBST_PASSO) {
    const dd = Math.min(d, lim);
    const lista = obstaclesNear(origin.x + dir.x * dd, origin.z + dir.z * dd);
    if (lista !== anterior) {
      anterior = lista;
      for (const o of lista) {
        if (o.bala === false) continue;   // só segura corpo (o círculo da pedra)
        const cx = origin.x - o.x, cz = origin.z - o.z;
        if (o.malha) {                     // pedra: a malha desenhada, exata
          if (cx * cx + cz * cz > o.r * o.r && cx * dir.x + cz * dir.z >= 0) continue;   // fora do círculo e se afastando
          const h = retaNaMalha(o.malha, origin.x, origin.y, origin.z, dir.x, dir.y, dir.z);
          if (!h || !h.entra) continue;    // não cruza, ou nasce DENTRO (não barra essa reta)
          if (h.t < Math.min(lim, melhor)) melhor = h.t;
          continue;
        }
        const C = cx * cx + cz * cz - o.r * o.r * BALA.FATOR_R2;
        const B = cx * dir.x + cz * dir.z;
        if (C > 0 && B >= 0) continue; // fora da coluna: as duas raízes têm o sinal de −B
        const disc = B * B - A * C;
        if (disc <= 0) continue;
        const sq = Math.sqrt(disc);
        const tb = Math.min((-B + sq) / A, lim, melhor);
        let ta;
        if (C <= 0) {
          /* a origem está na COLUNA do obstáculo: dentro dele de fato (na
             faixa da fatia / sob o teto), ele não barra esta reta; acima ou
             abaixo da faixa, a reta ainda pode entrar nela */
          if (o.y1 !== undefined ? origin.y >= o.y0 && origin.y < o.y1
            : origin.y - heightAt(origin.x, origin.z) < BALA.TETO_M) continue;
          ta = 0;
        } else ta = (-B - sq) / A;
        if (ta >= tb) continue;
        let t;
        if (o.y1 !== undefined) {   // fatia de tronco: faixa absoluta, exata
          const [lo, hi] = trechoNaFaixa(origin.y, dir.y, o.y0, o.y1);
          const a = Math.max(ta, lo);
          t = a < Math.min(tb, hi) ? a : Infinity;
        } else t = primeiroSobOTeto(origin, dir, ta, tb);
        if (t < melhor) melhor = t;
      }
    }
    if (dd >= lim) return melhor;
  }
}
/* primeiro ponto de [ta, tb] a menos de BALA.TETO_M do chão (o cilindro
   barra só perto do chão: acima disso é copa, e a copa não segura bala).
   Passo de 0,25 m; achado o trecho, bisseção até ~1 cm (a reta que entra
   pela copa e desce não pode parar 25 cm depois de onde cruzou o teto). */
function primeiroSobOTeto(origin, dir, ta, tb) {
  const sob = u => origin.y + dir.y * u - heightAt(origin.x + dir.x * u, origin.z + dir.z * u) < BALA.TETO_M;
  if (sob(ta)) return ta;
  for (let a = ta; a < tb;) {
    const b = Math.min(a + 0.25, tb);
    if (sob(b)) {
      let lo = a, hi = b;
      for (let k = 0; k < 5; k++) { const m = (lo + hi) / 2; if (sob(m)) hi = m; else lo = m; }
      return hi;
    }
    a = b;
  }
  return Infinity;
}

/* áudio espacial: listener na câmera + probe de oclusão barato.
   O SFX só chama isto dentro de um orçamento (ver js/sfx3d.js) — nunca por
   folha de grama, nunca por som que já morreu na distância. */
const _occFrom = new THREE.Vector3(), _occDir = new THREE.Vector3();
SFX.setSpatial({
  camera: olhoMundo,
  occluded(pos) {
    _occFrom.copy(olhoMundo.position);
    _occDir.set(pos.x - _occFrom.x, (pos.y || 0) - _occFrom.y, pos.z - _occFrom.z);
    const len = _occDir.length();
    if (len < 0.5) return false;
    _occDir.multiplyScalar(1 / len);
    return rayBlockedAt(_occFrom, _occDir, len) < len - 0.4;
  },
});

const _rayDir = new THREE.Vector3(), _rayOrig = new THREE.Vector3(), _hitPos = new THREE.Vector3();

/* DE ONDE O JOGADOR MIRA. Fora de XR é a câmera — mirar é girar a vista com o
   mouse, e a arma é filha da câmera. Em XR isso vira a pior experiência
   possível: a arma cola na cabeça e acertar exige APONTAR O ROSTO para o
   inimigo. A recomendação da Meta é ancorar a ação de entrada no CONTROLE, não
   na cabeça. Em VR a cabeça olha; a MÃO mira.

   Sem mão na sessão (controle dormindo, só um pareado), cai na câmera: pior
   experiência é melhor que arma sem direção.

   ARMADILHA DO THREE: `getWorldDirection` devolve o +Z do objeto — só
   `Camera` sobrescreve para devolver -Z. Usar o método direto no objeto do
   controle faria o tiro sair para TRÁS da mão. Por isso a direção é extraída
   do quaternion de mundo aqui, de um jeito só, que vale para os dois. */
const _qMira = new THREE.Quaternion();
/* A ordem aqui é a hierarquia da verdade: a linha de mira da ARMA (a ocular do
   perfil, que é onde o jogador põe o olho), depois o PUNHO, e só então o raio de
   mira do controle. O punho vem antes do raio porque os dois divergem 45,4° e
   5,2 cm no Touch — o -Z do grip é a direção do POLEGAR, não do cano. */
const fonteDaMira = () => (XR.presenting && (XRArma.miraNode() || XR.punho('right') || XR.mao('right'))) || camera;
function miraOrigem(out) { return fonteDaMira().getWorldPosition(out); }
function miraDirecao(out) {
  return out.set(0, 0, -1).applyQuaternion(fonteDaMira().getWorldQuaternion(_qMira)).normalize();
}
const _hitAgg = new THREE.Vector3();
const _missEnd = new THREE.Vector3();
// ponto zerado da mira, para o tiro sair do cano SEM desalinhar (ver fire)
const _origemDoTiro = new THREE.Vector3();   // QA: de onde o raio partiu de fato
const _direcaoDoTiro = new THREE.Vector3();  // QA: e para onde, ANTES do spread
/* QA: a LINHA DE MIRA no instante do tiro. Ler a mira depois do disparo mede o
   recuo, não o alinhamento — numa automática o cano já subiu vários graus
   quando a sonda chega. B3 pergunta se o tiro sai por onde a alça apontava
   NAQUELE instante, e é isto que responde. */
const _miraOrigDoTiro = new THREE.Vector3(), _miraDirDoTiro = new THREE.Vector3();
const _rumoDoTiro = new THREE.Vector3();   // para onde o tiro vai, antes do spread
/* QA: para onde o CANO apontava no instante do tiro. Ler o cano depois do
   disparo mede o RECUO — numa automática ele já subiu quase um grau quando a
   sonda chega, e 0,88° a 10 m são 15 cm de "defeito" que não existe. */
const _canoDirDoTiro = new THREE.Vector3();
const _canoPosDoTiro = new THREE.Vector3();
const _qCanoQA = new THREE.Quaternion();
function marcarCanoQA() {
  _canoDirDoTiro.set(0, 0, -1).applyQuaternion(muzzle.getWorldQuaternion(_qCanoQA));
  /* A POSIÇÃO TAMBÉM CONGELA. Ler `canoMundo()` depois do disparo mede o
     COICE: a bazuca tem o mais pesado do arsenal e move a boca dezenas de
     centímetros em meio segundo. Medir a origem do tiro contra a boca de
     DEPOIS já produziu um "defeito" de 42 cm que não existia. */
  muzzle.getWorldPosition(_canoPosDoTiro);
}
/* Registra o que ESTE disparo usou. Tem que ser chamada em TODO ramo de
   `fire()` que dá `return` cedo: a faca e a bazuca saíam antes da linha de
   registro, então `origemDoTiro()` devolvia o valor da arma ANTERIOR e
   qualquer medição feita com a faca na mão media o fuzil de antes. */
/* DUAS COISAS DIFERENTES, e juntá-las já produziu um teste que não podia
   falhar: o TIRO (de onde saiu, para onde foi) e a LINHA DE MIRA daquele
   instante. Na bazuca a versão anterior copiava a direção JÁ CONVERGIDA por
   cima do registro da mira — as duas viravam a mesma reta, e comparar uma reta
   consigo mesma dá zero por álgebra. A mira é registrada antes de qualquer
   convergência, pelo `marcarMiraQA`. */
function marcarMiraQA(orig, dir) {
  _miraOrigDoTiro.copy(orig); _miraDirDoTiro.copy(dir);
}
function marcarTiroQA(orig, dir) {
  _origemDoTiro.copy(orig); _direcaoDoTiro.copy(dir);
  marcarCanoQA();
}
/* EM VR A ARMA ENTRA NA PAREDE, O TIRO NÃO. Os três caminhos (projétil,
   hitscan e foguete) perguntam aqui; a regra é `saidaDoTiro`, em
   js/xr/xrweapon.js. `null` = caminho livre. */
const _corpoTiro = new THREE.Vector3(), _cabecaTiro = new THREE.Vector3();
const bloqueioDoTiro = (o, d, max) => rayBlockedAt(o, d, max, Veiculos.meu());
function tiroPreso(ocular, dir, boca) {
  if (!XR.presenting || state.flying) return null;
  XR.headWorldPosition(_cabecaTiro);
  _corpoTiro.set(player.pos.x, _cabecaTiro.y, player.pos.z);
  return XRArma.saidaDoTiro({ corpo: _corpoTiro, cabeca: _cabecaTiro, ocular, dir, boca, bloqueio: bloqueioDoTiro });
}
function fire(t) {
  /* TATO DO TIRO, antes de qualquer ramo: vale pra faca, foguete, laser e
     hitscan. A mão é a que segura a arma. O peso sai de `shotTrauma(gun)`
     dentro do módulo — o MESMO número do screenshake, então arma pesada pesa
     nos dois sentidos. */
  XRTato.emitir('tiro', { arma: gun, mao: 'right' });
  if (XR.presenting) { XRArma.segurar(weaponRoot); XRArma.disparou(gun); }   // sai da arma que a tela mostrou; e o coice de VR
  DiarioVR.tiro(gun.name, adsT > 0.5, performance.now());
  // faca (melee): golpe curto, sem munição/flash/som de tiro
  if (gun.melee) {
    gun.cycleT = 0.34; gun.cycleDur = 0.34;
    addTrauma(HitCore.shotTrauma(gun));
    recoil.kickZ += 0.12; recoil.kickRot += 0.1;
    SFX.melee();
    miraOrigem(_rayOrig);
    miraDirecao(_rayDir);
    /* O GOLPE SAI NA DIREÇÃO DA LÂMINA. Armas sem alça tiram o eixo de mira de
       `gripR → muzzle` (js/xr/xrweapon.js), e o punho da faca fica ABAIXO da
       linha da lâmina: a diagonal punho-ponta aponta 10,086° acima de onde a
       faca aponta. Medido em sessão. A 2 m isso são 35 cm — mata quem a lâmina
       não encostou e erra quem ela encostou, na arma INICIAL do BR.
       O ALCANCE não muda: `__BR_melee` continua com os mesmos 2,6 m a partir da
       mesma origem. Aquilo é constante de game design, idêntica no monitor, e
       mexer nela seria mudar balanceamento a pretexto de conserto de VR.
       Fora de XR nada muda: lá o eixo vem da câmera, e a faca já golpeia para
       onde o jogador olha. */
    if (XR.presenting) { marcarCanoQA(); _rayDir.copy(_canoDirDoTiro); }
    // a mão do headset atravessa a parede; o golpe parte do lado de cá dela
    const preso = tiroPreso(_rayOrig, _rayDir, _rayOrig);
    if (preso) { _rayOrig.copy(preso.origem); _rayDir.copy(preso.rumo); }
    if (Quebra) Quebra.faca(_rayOrig, _rayDir, 2.6);
    if (window.__BR_melee) window.__BR_melee(_rayOrig, _rayDir, gun.dmg);
    marcarMiraQA(_rayOrig, _rayDir);
    marcarTiroQA(_rayOrig, _rayDir);
    return;
  }
  gun.mag--;
  updateAmmoHUD();
  muzzleFlash(gun.pellets > 1 ? 1.5 : 1);
  if (gun.laser) SFX.laser();
  else if (!gun.rocket) SFX.shot(gun.pellets > 1 ? 'shotgun' : gun.name.startsWith('SNIPER') ? 'sniper' : gun.adsFov < 40 ? 'dmr' : 'rifle');
  addTrauma(HitCore.shotTrauma(gun)); // peso por arma, com teto pra automática não saturar
  lastShotInfo.pos.copy(player.pos);
  lastShotInfo.t = t;
  // ciclo visual (bomba/ferrolho) em TODO disparo — automáticas também —
  // nunca mais longo que o intervalo real de cadência da arma
  gun.cycleDur = Math.min(gun.pellets > 1 ? 0.55 : 0.32, (60 / gun.rpm) * 0.92);
  gun.cycleT = gun.cycleDur;
  WeaponRig.ejectShell(gun); // estojo poolado (só perfis balísticos com shellPort)

  // bazuca: dispara foguete físico em vez de hitscan
  if (gun.rocket) {
    SFX.rocket();
    addTrauma(0.28); // soma ao trauma base da arma: continua o coice mais pesado do arsenal
    recoil.pitchVel += 2.3;
    recoil.kickZ += 0.28;
    recoil.kickRot += 0.2;
    miraOrigem(_rayOrig);
    miraDirecao(_rayDir);
    marcarMiraQA(_rayOrig, _rayDir);   // a mira CRUA, antes de qualquer convergência
    muzzle.getWorldPosition(_v3);
    // voando, o tiro sai do HELICÓPTERO, não da câmera de perseguição (10m atrás)
    if (state.flying) { _v3.copy(Heli.group.position); _v3.y += 1.6; _rayOrig.copy(_v3); }
    /* A BAZUCA NÃO ZERA, EM MODO NENHUM. A zeragem por `rayBlockedAt`
       convergia o foguete do tubo para o primeiro obstáculo à frente — e a
       distância desse obstáculo MUDA a cada tiro. Medido em sessão XR: zeragem
       indo de 5,60 a 120,00 m entre dois disparos, ângulo de até 2,4172°,
       2,23 m de desvio a 100 m. Ângulo que anda sozinho não dá para compensar
       na mão, e o CLAUDE.md a proíbe ("zeragem dinâmica é proibida").
       O conserto entrou só em XR, com o argumento de que "no monitor o cano
       está a centímetros do eixo da câmera". Não está: medido pelo validador
       (laudo `7515734`) no celular, 23,7 → 20,4 → 15,0 cm a 10/25/50 m no
       quadril, 12,0 → 7,6 na mira — o foguete CONVERGIA para o zero de 120 m
       em céu aberto e para a parede mais próxima em qualquer outro lugar.
       Agora é o contrato em todo modo: nasce na BOCA e voa PARALELO à linha de
       mira, com o afastamento constante (a altura da alça na mira; o
       deslocamento da arma no quadril). Ele tem 7,5 m de estilhaço:
       centímetros constantes não decidem nada; o que decidia era a deriva.
       `_v1` é só o ponto de 120 m da linha de mira, para o `shotFired`
       replicado (o mesmo que o XR já mandava). */
    const preso = tiroPreso(_rayOrig, _rayDir, _v3);
    if (preso) { _v3.copy(preso.boca); _rayDir.copy(preso.rumo); }
    else if (XR.presenting && !state.flying) puxarTiro(_v3, _rayDir, 0, 0);
    else if (!state.flying) {
      /* No monitor e no celular a boca fica 0,84 m à frente do olho e o corpo
         para a 0,42 m da parede: encostado, o foguete nascia DENTRO do caminhão
         (ou do outro lado da parede fina) e seguia. Ele nasce na boca, ou do
         lado de cá do que estiver entre o olho e ela. */
      const ate = _v1.copy(_v3).sub(_rayOrig).length();
      const livre = bloqueioDoTiro(_rayOrig, _v1.divideScalar(ate || 1), ate);
      if (livre < ate) _v3.copy(_rayOrig).addScaledVector(_v1, Math.max(0, livre - 0.06));
    }
    _v1.copy(_rayOrig).addScaledVector(_rayDir, 120);
    // BR: até aqui a bazuca do outro jogador era INVISÍVEL E MUDA — o
    // lançamento não gerava evento nenhum (o shotHit só nasce no acerto).
    // Reaproveita o `shotFired` que já existe: os outros clientes ouvem o
    // disparo sair do tubo e cronometram o estrondo pelo tempo de voo.
    // (antes do Rockets.fire: js/rockets.js reusa o _v1 compartilhado)
    if (window.__BR_shotMiss) window.__BR_shotMiss(_v3, _v1, 'BAZUCA');
    /* EM XR O FOGUETE NASCE NA LINHA DE MIRA, pelo mesmo motivo do hitscan e do
       projétil do BR: origem no tubo com direção da alça deixa um erro
       CONSTANTE do tamanho da altura da alça, e erro de origem não fecha em
       distância nenhuma. No monitor continua saindo do tubo.

       CORREÇÃO, e ela inverte a decisão acima PARA O FOGUETE. Pôr a origem na
       linha de mira funciona para hitscan e para projétil invisível, mas não
       para um foguete: medido, a origem ficava de 0,46 a 0,91 m ATRÁS da boca, e
       com o tubo atravessando uma parede o foguete detonava a 0,390 m da cabeça
       — 42 de dano no próprio jogador, onde antes era zero. A causa é o coice: a
       bazuca tem o mais pesado do arsenal, e sob recuo a linha de mira (que sai
       da mão) e o cano (que sai da arma) divergem, então a projeção de um no
       outro anda.

       O FOGUETE NASCE NA BOCA E VOA PARALELO À LINHA DE MIRA. Origem exata (o
       jogador vê sair do tubo, e nada detona na cara dele), sem zeragem
       nenhuma (que era o defeito original), e o resíduo é um deslocamento
       CONSTANTE do tamanho da altura da alça — irrelevante num projétil com
       7,5 m de estilhaço. É o que o gênero faz com projétil visível. */
    const origemFoguete = _v3;   // preso na parede, já é o lado de cá dela
    Rockets.fire(origemFoguete, _rayDir);
    marcarTiroQA(origemFoguete, _rayDir);
    if (preso) _canoPosDoTiro.copy(_v3);
    return;
  }

  // ---- recoil: sobe sempre, deriva lateral conforme a sequência ----
  if (t - recoil.lastShotT > 0.35) recoil.shotIdx = 0;
  recoil.lastShotT = t;
  const idx = recoil.shotIdx++;
  const adsMul = 1 - adsT * 0.45;
  recoil.pitchVel += (gun.recoilP + Math.min(idx, 10) * 0.028) * adsMul;
  const drift = (idx < 4 ? rand(-0.1, 0.1) : Math.sin(idx * 0.55) * 0.16) + rand(-gun.recoilY, gun.recoilY) * 0.5;
  recoil.yawVel += drift * adsMul;
  recoil.kickZ += gun.kick;
  recoil.kickRot += gun.kick * 0.9;

  // ---- spread por arma (quadril > mirando; mover/pular abre o cone) ----
  const spd = Math.hypot(player.vel.x, player.vel.z);
  /* EM VR O CONE É O DA MIRA, venha a arma do quadril ou do olho. O sorteio do
     quadril existe para o monitor, onde a bala sairia do meio da tela sem mirar;
     no headset quem aponta é a mão, que já erra sozinha, e o sorteio somava
     35 cm a 25 m no fuzil com a mira posta no alvo. */
  const spread = lerp(gun.spreadHip, gun.spreadAds, XR.presenting ? 1 : adsT) + spd * 0.0006 + (player.onGround ? 0 : 0.012);
  miraOrigem(_rayOrig);
  muzzle.getWorldPosition(_v3);
  /* EM VR O TIRO SAI DO CANO. A origem do raio era a linha de mira — a ocular
     do perfil, onde o jogador põe o olho — e o cano fica 44 a 91 cm à frente
     dela. Isso é visível (a bala nasce do nada) e é risco de SEGURANÇA: o
     servidor valida ALCANCE a partir da origem que o cliente manda, e o mesmo
     arquivo já trata esse risco no helicóptero, logo abaixo, com o comentário
     dizendo que "o servidor rejeitaria a origem longe da posição autoritativa".

     A PRIMEIRA VERSÃO DISTO ZERAVA O TIRO e plantou um defeito pior. Ela
     punha a origem na boca do cano e re-mirava para um ponto de zeragem dado
     por `rayBlockedAt` — o primeiro obstáculo à frente. Só que cano e linha de
     mira NÃO são colineares: a alça deste jogo fica de 6 a 20 cm acima do cano
     (é a "sight height over bore" de qualquer arma, aqui exagerada — um fuzil
     real tem ~4 cm). Com origem no cano e alvo na mira, os dois só concordam
     numa distância, e medido em sessão o tiro passava a 18 cm do ponto da alça
     a 2 m e a 70 cm a 50 m. Pior: a zeragem dependia do cenário, então o ponto
     de impacto ANDAVA entre um tiro e o outro — 1,03 cm de deriva em três
     tiros idênticos. Não dá nem para compensar na mão.

     ESTA VERSÃO SEPARA O QUE SE VÊ DO QUE ACERTA, que é como o gênero resolve:
     o traçante e o clarão continuam saindo da boca do cano (`_v3`, logo
     acima — nada disso muda), e o RAIO BALÍSTICO nasce sobre a LINHA DE MIRA,
     no ponto dela que está na mesma altura longitudinal do cano. Consequência:
     o tiro passa exatamente pelo ponto que a alça indica em TODA distância, e
     não há zeragem nenhuma para andar. O jogador continua vendo a bala sair do
     cano — a diferença é invisível, e é o que os FPS fazem desde sempre
     (visual cosmético, raio autoritativo).

     O anti-cheat não é tocado: `br-game.js` monta `fromPos` de `player.pos`, e
     não da origem do raio (medido por validação independente). */
  _miraOrigDoTiro.copy(_rayOrig);
  miraDirecao(_miraDirDoTiro);
  marcarCanoQA();
  _rumoDoTiro.copy(_miraDirDoTiro);
  const preso = tiroPreso(_rayOrig, _rumoDoTiro, _v3);
  if (preso) {
    _rayOrig.copy(preso.origem); _rumoDoTiro.copy(preso.rumo);
    _v3.copy(preso.boca); _canoPosDoTiro.copy(_v3);   // o traçante também fica do lado de cá
  } else if (XR.presenting) {
    _rayDir.copy(_miraDirDoTiro);
    /* projeção do cano sobre a linha de mira, sem alocar: quanto o cano
       avançou ao longo da direção da mira */
    const avanco = (_v3.x - _rayOrig.x) * _rayDir.x
      + (_v3.y - _rayOrig.y) * _rayDir.y
      + (_v3.z - _rayOrig.z) * _rayDir.z;
    if (avanco > 0) _rayOrig.addScaledVector(_rayDir, avanco);
    if (!state.flying) {
      const balistica = window.__BR_ballistics && gun.projSpeed;
      puxarTiro(_rayOrig, _rumoDoTiro, balistica ? gun.projSpeed : 0, balistica ? gun.projDrop || 6 : 0);
    }
  }
  /* VOANDO, O TIRO SAI DO HELICÓPTERO — a câmera de perseguição fica ~10 m
     atrás, e a origem que vai ao servidor (a replicação do erro, `shotFired`)
     é recusada a mais de 5 m da posição autoritativa, que voando é o grupo do
     heli. Mas copiar o ponto do heli para a origem com a direção da CÂMERA
     fazia duas retas paralelas: a linha de mira passa pela câmera 10,5 m
     atrás e 4,2 m acima, e o ponto do heli fica fora dela — 15–16 cm
     pairando, 93 cm com a câmera ainda chegando e 1,5 m em voo fazendo curva,
     quando a perseguição fica para trás (laudo `6aeda6c`, M6; medido em
     test/veiculo-mira.test.js). Erro de ORIGEM não fecha em distância
     nenhuma. A mesma regra do cano, acima: o que se VÊ (traçante, replicação
     do erro) sai do helicóptero, `_v3`; o que ACERTA nasce SOBRE a linha de
     mira, na ESTAÇÃO do helicóptero — a projeção do heli na reta, que fica a
     essa mesma distância dele (a reta passa pelo ponto que a câmera olha,
     2,6 m à frente do nariz). Em XR a mira é a MÃO, não a câmera de
     perseguição: lá fica como estava. */
  if (state.flying) {
    _v3.copy(Heli.group.position); _v3.y += 1.6;
    if (XR.presenting) _rayOrig.copy(_v3);
    else {
      const avanco = (_v3.x - _rayOrig.x) * _miraDirDoTiro.x
        + (_v3.y - _rayOrig.y) * _miraDirDoTiro.y
        + (_v3.z - _rayOrig.z) * _miraDirDoTiro.z;
      _rayOrig.addScaledVector(_miraDirDoTiro, avanco);
      /* a boca congelada é de onde o BR DESENHA o traçante e replica o erro
         (`__BR_ballistics`, br-game.js). Voando a arma está escondida e presa
         à câmera de perseguição, ~10 m atrás: o traçante nascia atrás do
         helicóptero e o `shotFired` saía com a origem longe da posição
         autoritativa (o servidor recusa a mais de 5 m). */
      _canoPosDoTiro.copy(_v3);
    }
  }

  /* QA: a origem REAL do raio, já decidida (cano em VR, olho no desktop,
     helicóptero voando). O critério B7 cobra a distância dela até a boca do
     cano, e a razão de existir esta linha é que a suíte media a DIREÇÃO da
     mira e nunca a origem contra a geometria da arma. */
  _origemDoTiro.copy(_rayOrig);

  let hitAny = false, killAny = false, headAny = false, totalDmg = 0, emVao = false;
  let remoteHit = false, missEndSet = false;
  for (let p = 0; p < gun.pellets; p++) {
    // a direção é a da MIRA (salvo tiro preso na parede): a origem já está na linha dela
    _rayDir.copy(_rumoDoTiro);
    /* QA: a direção do PRIMEIRO projétil, antes do spread. Sem isto não há como
       medir de fora o que B3 cobra — a distância entre o raio disparado e a
       linha de mira. A suíte media a direção da MIRA e a chamava de "direção do
       tiro"; desde que a origem passou para o cano, as duas deixaram de ser a
       mesma coisa. */
    if (p === 0) _direcaoDoTiro.copy(_rayDir);
    _v1.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(spread * Math.sqrt(Math.random()));
    _rayDir.add(_v1).normalize();

    // BR online: armas marcadas com projSpeed disparam projétil real (queda + tempo de voo)
    /* O PROJÉTIL SAI DA MESMA ORIGEM QUE O HITSCAN. Este ramo nascia sempre no
       cano (`_v3`), e como a alça fica 6 a 20 cm acima dele o erro era
       CONSTANTE em toda distância — 9,10 cm no fuzil, 20,00 cm no plasma,
       medido em sessão. Pior que no hitscan: erro de ORIGEM em projétil não
       fecha em distância nenhuma, então não dá nem para compensar mirando mais
       alto. E é o caminho do BR, que é o modo jogado de verdade.

       A primeira versão desta correção valeu SÓ EM XR ("fora de XR nada
       muda") e a frase estava errada: fora de XR o ramo continuava passando
       `_v3`, a boca, com a direção da CÂMERA — duas retas paralelas separadas
       pelo deslocamento da arma na tela. Medido no desktop e no celular:
       29–31 cm no quadril (26 cm à direita, 15 cm abaixo) e 6–20 cm na mira,
       igual em 10, 25 e 50 m. Mirar na cabeça acertava o ombro, e no celular,
       onde se atira do quadril, isso era a mira inteira. Agora a origem é
       `_rayOrig` nos dois modos (fora de XR, o olho); o DESENHO continua
       saindo da boca (`vis` em br-game.js). test/br-mira-projetil.test.js. */
    if (window.__BR_ballistics && gun.projSpeed) {
      window.__BR_ballistics(_rayOrig, _rayDir, gun);
      continue;
    }

    // inimigos comuns (esferas analíticas)
    let bestT = Infinity, bestEnemy = null, bestPart = null, bestBoss = false;
    for (const e of Enemies.list) {
      if (!e.alive) continue;
      if (e.group.position.distanceToSquared(_rayOrig) > 240 * 240) continue;
      for (const s of Corpo.naReta(e, _rayOrig, _rayDir, 240)) {
        _v2.copy(s.c).sub(_rayOrig);
        const proj = _v2.dot(_rayDir);
        if (proj < 0 || proj > 240) continue;
        const d2 = _v2.lengthSq() - proj * proj;
        if (d2 < s.r * s.r) {
          const tHit = proj - Math.sqrt(s.r * s.r - d2);
          if (tHit < bestT) { bestT = tHit; bestEnemy = e; bestPart = s.part; bestBoss = false; }
        }
      }
    }
    // bosses (Colosso, Visitante...)
    let bestBossObj = null, bestExtra = null;
    for (const B2 of Bosses) {
      if (!B2.alive) continue;
      for (const s of Corpo.naReta(B2, _rayOrig, _rayDir, 300)) {
        _v2.copy(s.c).sub(_rayOrig);
        const proj = _v2.dot(_rayDir);
        if (proj < 0 || proj > 300) continue;
        const d2 = _v2.lengthSq() - proj * proj;
        if (d2 < s.r * s.r) {
          const tHit = proj - Math.sqrt(s.r * s.r - d2);
          if (tHit < bestT) { bestT = tHit; bestEnemy = null; bestExtra = null; bestPart = s.part; bestBoss = true; bestBossObj = B2; }
        }
      }
    }
    // alvos extras: animais, zumbis, fantasmas
    for (const a of extraTargets) {
      if (!a.alive || a.enabled === false) continue;
      for (const s of Corpo.naReta(a, _rayOrig, _rayDir, 240)) {
        _v2.copy(s.c).sub(_rayOrig);
        const proj = _v2.dot(_rayDir);
        if (proj < 0 || proj > 240) continue;
        const d2 = _v2.lengthSq() - proj * proj;
        if (d2 < s.r * s.r) {
          const tHit = proj - Math.sqrt(s.r * s.r - d2);
          if (tHit < bestT) { bestT = tHit; bestEnemy = null; bestBoss = false; bestBossObj = null; bestExtra = a; bestPart = s.part; }
        }
      }
    }
    // jogadores remotos (PVP online) — mesmo padrão de hitSpheres dos alvos acima
    let bestRemote = null;
    if (window.__MP_remotePlayers) for (const rp of window.__MP_remotePlayers) {
      if (!rp.alive) continue;
      if (rp.group.position.distanceToSquared(_rayOrig) > 240 * 240) continue;
      for (const s of rp.hitSpheres()) {
        _v2.copy(s.c).sub(_rayOrig);
        const proj = _v2.dot(_rayDir);
        if (proj < 0 || proj > 240) continue;
        const d2 = _v2.lengthSq() - proj * proj;
        if (d2 < s.r * s.r) {
          const tHit = proj - Math.sqrt(s.r * s.r - d2);
          if (tHit < bestT) { bestT = tHit; bestEnemy = null; bestBoss = false; bestBossObj = null; bestExtra = null; bestRemote = rp; bestPart = s.part; }
        }
      }
    }
    // de dentro do helicóptero, a própria cauda não segura o tiro
    const meuVeiculo = Veiculos.meu();
    const blockT = rayBlockedAt(_rayOrig, _rayDir, Math.min(bestT, 240), meuVeiculo);
    if (Quebra) Quebra.bala(_rayOrig, _rayDir, Math.min(blockT, bestT, 240));   // atravessa o que quebra, até onde parou

    if (blockT < bestT) {
      _hitPos.copy(_rayOrig).addScaledVector(_rayDir, blockT);
      // parou numa LATARIA: o veículo leva o dano (a vida é do servidor no BR)
      const vh = Veiculos.raio(_rayOrig, _rayDir, blockT + 1e-3, meuVeiculo);
      const lataria = vh && vh.t <= blockT + 1e-6;
      somImpacto(_hitPos, lataria);
      if (lataria) Veiculos.acertarBala(vh.alvo, HitCore.danoNaDistancia(gun, blockT), gun, _hitPos);
      else {
        if (Posto) Posto.bala(_hitPos, HitCore.danoNaDistancia(gun, blockT), gun);   // a bomba do posto (online, o servidor desconta)
        terrainNormal(_hitPos.x, _hitPos.z, _v1);
        FX.burst(_hitPos, _v1, p % 2 ? 'spark' : 'dirt');
      }
      FX.spawnTracer(_v3, _hitPos, gun.laser ? 0x52ffe6 : 0xffe9a8);
    } else if (bestEnemy || bestBoss || bestExtra || bestRemote) {
      _hitPos.copy(_rayOrig).addScaledVector(_rayDir, bestT);
      FX.spawnTracer(_v3, _hitPos, gun.laser ? 0x52ffe6 : 0xffe9a8);
      const head = bestPart === 'head' || bestPart === 'core';
      // a queda com a distância e a cabeça da arma (js/weapons.js: `queda`, `cabeca` só no solo)
      const noCorpo = HitCore.danoNaDistancia(gun, bestT);
      let dmg = head ? noCorpo * (gun.cabeca && !window.__BR_active ? gun.cabeca : 2) : noCorpo;
      let died;
      if (bestRemote && !bestRemote.isBoss) {
        // JOGADOR REMOTO: o acerto é PREDIÇÃO — o servidor ainda pode recusar
        // (alcance, imunidade, alvo já morto, orçamento). Quem decide mostrar
        // hitmarker/número é o portão em br-game.js, no flush do queueHit.
        // Aqui a mão só reporta o acerto; a tela não é avisada.
        // (o GOLEM mora na MESMA lista, mas o dano dele vai por `bossHit`:
        //  outro handler, sem alcance nem imunidade — feedback imediato.)
        bestRemote.damage(dmg, _hitPos, { head });
        remoteHit = true;
      } else {
        if (bestRemote) { bestRemote.damage(dmg, _hitPos, { head }); remoteHit = true; }
        else if (bestBoss) died = bestBossObj.damage(dmg, _hitPos, _rayDir, bestPart);
        else if (bestExtra) died = bestExtra.damage(dmg, _hitPos, _rayDir, head);
        else died = bestEnemy.damage(dmg, _hitPos, _rayDir, bestPart === 'head');
        _hitAgg.copy(_hitPos);
        if (bestEnemy && bestEnemy.emVao) emVao = true;
        else { hitAny = true; totalDmg += dmg; headAny = headAny || head; }
        if (died) killAny = true; // pontuação é creditada no die() do alvo
      }
      FX.burst(_hitPos, _rayDir.clone().negate(), bestBoss || (bestEnemy && bestEnemy.emVao) ? 'spark' : 'blood');
    } else {
      _hitPos.copy(_rayOrig).addScaledVector(_rayDir, 240);
      FX.spawnTracer(_v3, _hitPos, gun.laser ? 0x52ffe6 : 0xffe9a8);
    }
    if (!missEndSet) { missEndSet = true; _missEnd.copy(_hitPos); }
  }
  // BR: quem não foi atingido não via NADA deste disparo — o shotHit só é
  // replicado quando acerta. Um shotFired por gatilho mostra muzzle/tracer.
  if (!remoteHit && missEndSet && window.__BR_shotMiss) window.__BR_shotMiss(_v3, _missEnd);
  if (hitAny) {
    DmgNums.spawn(_hitAgg, Math.round(totalDmg), headAny);
    showHitmarker(HitCore.hitmarkerFlavor({ kill: killAny, head: headAny }));
    if (killAny) { SFX.kill(); }
    else if (headAny) SFX.headshot();
    else SFX.hit();
  } else if (emVao) SFX.impacto(_hitAgg, 'metal');   // o chefe do morro, trocando de lugar: faísca e metal, sem número nem marcador, porque a vida dele não desceu
}

// as oito do arsenal, nos dois modos: no solo, da 4 à 8 só chegava pela roda do mouse
const TECLAS_DE_ARMA = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8'];
function shootUpdate(dt, t) {
  updateReload(t);
  if (justPressed.has('KeyR')) startReload(t);
  for (let i = 0; i < TECLAS_DE_ARMA.length; i++) if (justPressed.has(TECLAS_DE_ARMA[i])) switchWeapon(i);
  if (justPressed.has('KeyQ')) useMedkit(t);
  if (justPressed.has('KeyF')) eatMeat();
  if (justPressed.has('Tab')) Inventario.alternar();
  if (justPressed.has('KeyT')) { // troca o acessório de mira (só armas com 2+ miras)
    const s = WeaponRig.cycleSight(gun);
    if (s) {
      gun.adsFov = s.fov;
      WeaponRig.applySightVisibility(gun);
      centerMsg('Mira: ' + s.label, 1100, { canal: BOTAO });
      SFX.switchW();
    }
  }
  // no helicóptero PODE atirar (porta aberta); dirigindo não — as mãos estão no volante
  if (tiroBloqueado()) { mouse.clicked = false; Gatilho.soltar(); return; }
  if (justPressed.has('KeyG') && !state.flying) Grenades.throwNade(t);
  const interval = 60 / gun.rpm;
  if (Inventario.aberto) Gatilho.soltar();  // com o inventário aberto o aperto vale só na hora
  if (mouse.clicked) Gatilho.apertou(t);   // o aperto cedo fica guardado (js/hitfeel-core.js)
  const want = gun.auto ? mouse.shooting : Gatilho.quer(t, dt);
  if (want && switchAnim > 0.8 && t - gun.lastShot >= interval) {
    if (gun.reloading && gun.mag > 0) gun.reloading = false; // atirar CANCELA a recarga (mantém o já carregado)
    if (!gun.reloading) {
      Gatilho.gastou();
      if (gun.mag > 0) {
        gun.lastShot = HitCore.proximoLastShot(gun.lastShot, t, interval, dt);   // o ritmo da arma, não o do quadro
        fire(t);
      } else if (t - gun.lastShot > 0.25) {
        /* GATILHO SECO. Zero `fire()`, zero mensagem ao servidor — e um pulso
           fraco e curto, abaixo do pulso de tiro mais leve do arsenal, porque
           confundir "acabou a munição" com "saiu tiro" faria o jogador
           continuar puxando o gatilho achando que está atirando. */
        gun.lastShot = t; SFX.empty(); XRTato.emitir('vazio', { mao: 'right' }); startReload(t);
        // fora do headset o número da munição está sempre na tela
        if (XR.presenting && gun.reserve <= 0) avisoVR(`SEM MUNIÇÃO · ${Passos.controle('trocar', 'quest')}: trocar de arma`, 1600);
      }
    }
  }
  mouse.clicked = false;
}

/* ================== dano no player / morte / HUD de vida ================== */
function updateHealthHUD() {
  const h = Math.max(0, player.health);
  ui.healthFill.style.width = (h / player.maxHealth * 100) + '%';
  ui.healthFill.classList.toggle('low', h < 35);
  ui.healLow.style.opacity = h < 35 ? ((1 - h / 35) * 0.85).toFixed(2) : '0';
}
/* no solo a barra inteira são os 150 do colete pesado: dividindo pelo máximo do
   colete vestido, os três enchiam a mesma barra e trocar não mudava nada */
const coleteCheio = () => (window.__BR_active ? player.armorMax : COLETES.colete3.max);
function updateArmorHUD() {
  ui.armorFill.style.width = (player.armor / coleteCheio() * 100) + '%';
}
/* a seta vermelha: de onde veio o golpe, no corpo ou na lataria */
function setaDoGolpe(de) {
  _euler.setFromQuaternion(camera.quaternion);
  const worldAng = Math.atan2(de.x - player.pos.x, de.z - player.pos.z);
  const deg = (_euler.y + Math.PI - worldAng) * 180 / Math.PI;
  ui.dmgDir.style.transform = `rotate(${deg.toFixed(1)}deg)`;
  dmgDirT = 0.9;
}
function playerDamage(dmg, fromPos, cause) {
  // no BR online, pausar NÃO pode dar imunidade (senão vira exploit em tiroteio). No solo, a
  // destruição da cidade tira o comando por 12 s: a bala e a granada que já vinham não contam
  if (player.dead || ((state.paused || state.cinematic) && !window.__BR_active)) return;
  if (state.gameTime < (player.invulnUntil || 0)) return; // proteção de spawn
  const shield = HitCore.armorAbsorb(player.armor, dmg); // azul absorve 70% até quebrar
  if (shield.absorbed > 0) {
    player.armor = shield.armor;
    dmg = shield.dmg;
    updateArmorHUD();
  }
  const tirou = Math.min(dmg, player.health);   // o veículo que explode com você dentro dá 99999, e era esse o número na tela
  player.health -= dmg;
  // "quanto eu tomei?", "ainda tenho escudo?", "o próximo me mata?" —
  // as três respostas saem juntas, no mesmo instante do golpe
  const lethalNext = HitCore.lethalThreat(player.health, dmg);
  if (dmg > 0 || shield.absorbed > 0) HitFeel.tookHit(tirou, shield.absorbed, lethalNext, fromPos);
  if (shield.broke) HitFeel.armorBreak();
  player.lastDamageT = state.gameTime;
  const causeType = cause && typeof cause.type === 'string' ? cause.type : 'environment';
  player.lastDamageCause = {
    type: causeType,
    attackerId: cause && cause.attackerId ? String(cause.attackerId) : null,
    weapon: cause && cause.weapon ? String(cause.weapon) : null,
    t: Date.now(),
  };
  // arranhão e tiro de sniper deixaram de sacudir igual: o flash e o tranco
  // passam a medir o TAMANHO do golpe (e o golpe que quase mata bate mais forte)
  damageFlash(lethalNext ? 1.6 : clamp(0.55 + dmg * 0.016, 0.55, 1.2));
  addTrauma(clamp(0.14 + dmg * 0.006, 0.14, 0.55));
  SFX.hurt();
  // dano é no CORPO, não na arma: as duas mãos
  XRTato.emitir('dano', { dano: dmg, letal: lethalNext });
  if (fromPos) setaDoGolpe(fromPos);
  updateHealthHUD();
  if (player.health <= 0) {
    player.health = 0;
    player.dead = true;
    soltarEntrada(); // morto não segura gatilho, mira nem ⇩ (C10)
    SFX.deathSting();
    timeScale = 0.35; // câmera lenta enquanto cai
    addKillFeed('<b>Você</b> caiu em combate');
    Morte.linhas = comoMorri({ causa: causeType, ...deOndeVeio(fromPos, causeType), faltam: placarDoMorro && !Morro.dominado ? Morro.restam : 0 });
    setTimeout(() => { if (player.dead) Morte.mostrar(); }, 600);      // quem recomeçou nesse meio tempo não a vê
    /* ONLINE segue igual: o desfecho é do servidor (recap → espectador).
       SOLO não recarrega mais a página — a tela de morte ganhou saída
       própria e JOGAR DE NOVO reinicia a PARTIDA, não o MUNDO (o worldgen
       não roda de novo: a ordem de consumo do rand seedado é contrato). */
    if (window.__MP_active || window.__BR_active) {
      /* o SERVIDOR sabe na hora (MQ-1): com o `died` esperando os 3,6 s da
         câmera lenta, o boneco ficava em pé na tela dos outros e o "kill"
         de quem atirou atrasava 3,5 s. A encenação local segue igual. */
      if (window.__MP_died) window.__MP_died();
      setTimeout(() => window.__MP_respawn(), 3600);
    }
  }
}

const Volcano = createVolcano({ estrear, scene, VOLCANO, player, playerDamage, csmMat, platforms, heightAt });

const Car = createCar({ estrear, damp, rand, _v1, _v2, heightAt, SFX, FX, scene, world, csmMat, Structures, ui, state, keys, CITY, stampTrack: Grass.stampTrack, getMove: moveDoHeadset,
  surfaceAt, molhado: () => (Env.weather === 'chuva' ? Env.weatherK : 0), nivelDaAgua: WATER_LEVEL, avisar: (msg, ms) => centerMsg(msg, ms), groundAt });
world.addEventListener('postStep', () => { for (const v of Car.vehicles) segurarNaBorda(v.chassisBody, CFG.WORLD_SIZE); });

const aparelhoEmUso = () => (XR.presenting ? 'quest' : __mobile ? 'toque' : 'pc');
const Heli = createHeli({ CFG, clamp, damp, _v1, groundAt, SFX, scene, camera, csmMat, Structures, ui, centerMsg, state, keys, mouse, player, chaseCamPos, isMobile: __mobile,
  getMove: () => moveDoHeadset() || Touch.getMove(),
  controle: acao => Passos.controle(acao, aparelhoEmUso()), aparelho: aparelhoEmUso,
  aoTrocar: soltarToqueDaTroca, nivelDaAgua: WATER_LEVEL, obstaclesNear, heightAt, tremer: k => addTrauma(k) });

/* VEÍCULO SEGURA BALA — MAS NÃO PRA SEMPRE (decisão do dono, 2026-09-28).
   Veículo INTEIRO passa a ser sólido para bala e visada; a vida dele é do
   servidor no BR (js/veiculo-vida.js é a regra, js/veiculos.js o cliente).
   O mundo sólido de bala do jogo é o `Structures.rayHit/segBlocked`: é por
   ele que passam o `rayBlockedAt` (hitscan, projétil do BR, a vítima do
   `youWereHit`, a assistência, o som), o foguete, a granada (quica na
   lataria) e a visada da IA (aihelpers, bicho, boss, alien). Compor AQUI,
   uma vez, alcança todos — consertar um caminho não alcança os outros.
   `ignorar` (4º argumento, opcional): um veículo que não conta — o da
   própria vítima, ou o de quem atira de dentro dele. */
const ARMA_POR_INDICE = ['FUZIL', 'ESCOPETA', 'DMR', 'BAZUCA', 'PLASMA', 'FACA', 'SNIPER', 'ESCOPETA']; // posicional com o arsenal
const Veiculos = criarVeiculos({ Car, Heli, FX, rand, state,
  getGrenades: () => Grenades,
  sairDoVeiculo: () => { if (state.driving || state.flying) tryToggleCar(true); },
  matarOcupante: () => playerDamage(99999, null, { type: 'explosion' }),
  avisar: (msg, ms) => centerMsg(msg, ms),
  painel: ui.speedo,
  aoApanhar: de => { setaDoGolpe(de); if (XR.presenting) { XRGolpe.dano(de, 0, false); XRTato.emitir('dano', { dano: 6, letal: false }); } },
  codigoDaArma: g => ARMA_POR_INDICE[arsenal.indexOf(g)] || null,
  rayBlockedAt, Structures, groundAt, heightAt, obstaclesNear, player, rocha: (x, z) => Volcano.chao(x, z),
  /* ninguém desce do carro em cima de quem está a pé (o frentista no bico): só se desce com o jogo andando, depois do Civis */
  gente: () => Civis.list.filter(c => c.alive && c.enabled && !c.sumiu).map(c => c.group.position) });
/* o que o carro perdeu de vida aparece na lataria, e o farol quebrado apaga (js/estrago.js) */
const Estrago = criarEstrago({ THREE, Car, Veiculos });
/* ...e a rocha DESENHADA do vulcão (js/vulcao-solido.js): o relevo é uma
   grade suave dela, e a rocha passa dele em quase metade da superfície (a
   calota de lava cobre o poço da cratera). A bala e a visada param no que
   a tela mostra; o bot faz a mesma conta (scripts/bots.js, lineOfSight). */
{
  const rayHitMundo = Structures.rayHit, segMundo = Structures.segBlocked;
  Structures.rayHit = (o, d, maxDist, ignorar = null) =>
    Math.min(rayHitMundo(o, d, maxDist), Veiculos.bloqueio(o, d, maxDist, ignorar), Volcano.reta(o, d, maxDist), Eventos ? Eventos.raio(o, d, maxDist) : Infinity);
  Structures.segBlocked = (a, b, ignorar = null) =>
    segMundo(a, b) || Veiculos.segmento(a, b, ignorar) || Volcano.segmento(a, b) || !!(Eventos && Eventos.segmento(a, b));
}
/* SOLO sem sala: o estilhaço (js/grenades.js) também fere a lataria. No BR o
   br-game.js troca este gancho pelo dele, que faz o mesmo e fere os remotos. */
if (!window.__BR_splash) window.__BR_splash = (p, raio, max, kind) => { const l = Grenades.Explosivo.linhaDoVeiculo(kind); Veiculos.explosao(p, kind, l.raio, l.max); };

/* ================== entrar/sair + câmera de perseguição ================== */
let driveBlend = 0;
const _camQ = new THREE.Quaternion();
const _lookM = new THREE.Matrix4();
/* A CÂMERA DO CARRO NÃO PASSA PARA TRÁS DA PAREDE: de ré na loja ou dentro da oficina, a tela era só
   parede. Três retas paralelas do teto do carro até ela: obstáculo largo (as três batem) a traz para
   perto na hora; poste fino não, senão a vista daria um tranco a cada poste da rua. */
const _camVista = new THREE.Vector3(), _camDe = new THREE.Vector3(), _camReta = new THREE.Vector3(), _camLado = new THREE.Vector3();
const CAM_CARRO = { MEIA: 0.6, FOLGA: 0.35, MIN: 1.2, VOLTA: 3 };
let _camLivre = Infinity;
function vistaDoCarro(vg, dt) {
  _camVista.copy(chaseCamPos);
  _camDe.copy(vg.position); _camDe.y += 1.7;
  const longe = _camReta.copy(_camVista).sub(_camDe).length();
  if (longe < CAM_CARRO.MIN) return _camVista;
  _camReta.divideScalar(longe);
  _camLado.set(-_camReta.z, 0, _camReta.x).normalize().multiplyScalar(CAM_CARRO.MEIA);
  const meu = Veiculos.itens.find(i => i.ref === Car.atual) || null;
  let perto = Infinity, largo = true;
  _camDe.sub(_camLado);
  for (let k = 0; k < 3 && largo; k++, _camDe.add(_camLado)) {
    const t = Structures.rayHit(_camDe, _camReta, longe + CAM_CARRO.FOLGA, meu);
    if (t < Infinity) perto = Math.min(perto, t); else largo = false;
  }
  const cabe = largo ? Math.max(CAM_CARRO.MIN, perto - CAM_CARRO.FOLGA) : longe;
  _camLivre = Math.min(cabe, _camLivre < longe ? damp(_camLivre, longe, CAM_CARRO.VOLTA, dt) : longe);
  if (_camLivre < longe) _camVista.addScaledVector(_camReta, _camLivre - longe);
  return _camVista;
}

/* ENTRAR OU SAIR DE VEÍCULO SOLTA O TOQUE (laudo `6aeda6c`, C10).

   No toque, o polegar e os botões MUDAM DE SENTIDO na troca. Dentro, o
   analógico é volante binário (`KeyW/A/S/D` sintéticos com histerese, em
   js/touchcontrols.js) e ⇧/⇩ sobem e descem o helicóptero; fora, o analógico
   anda pelo canal analógico e ⇧/⇩ pulam e agacham. O que seguia valendo depois
   da troca era o dedo comandando uma coisa que ele não apertou: medido pelo
   validador, saindo do carro pelo USAR com o polegar no analógico o boneco
   andava 3,66 m em 0,5 s; saindo do helicóptero com o ⇧ apertado, `Space`
   seguia ligado. E entrando com o polegar no analógico o carro saía
   acelerando, e com o dedo no ATIRAR o tiro voltava no quadro seguinte.

   É a regra de ouro do módulo de toque ("todo keydown tem keyup casado") e o
   mesmo contrato que o chat e a morte já seguem (`soltarEntrada`):
   `Touch.releaseAll()` emite o keyup casado de cada botão e do volante,
   desliga a MIRA alternada e ESQUECE os dedos — o que continua na tela não
   controla nada até ser levantado e encostado de novo. A régua (C10) cobra
   "entrar/sair do carro, entrar/sair do helicóptero" com o dedo pressionado
   no instante da troca; não achei jogo de toque que documente outro contrato
   (docs/mobile/referencia-mira-toque.md só cita o botão de entrar no veículo).

   Só o TOQUE, e não o `soltarEntrada()` inteiro, de propósito: ele zera
   `keys`, e no teclado a tecla é verdade física com o MESMO sentido dentro e
   fora (W é frente nos dois); e em XR os botões do headset só voltam a emitir
   na próxima borda (`teclaXR`). Desktop e XR ficam como estavam — lá `Touch`
   é o objeto inerte. Chamado só onde o estado MUDA ("veículo ocupado" não é
   troca e não solta nada): aqui para o carro, e dentro de js/heli.js para o
   helicóptero — a saída dele pelo USAR vem de js/interact.js direto em
   `Heli.exit()`, sem passar por `tryToggleCar`. */
/* Decisão do dono (2026-09-28): "já entra dirigindo" — ao ENTRAR só os
   botões soltam e o analógico vira o volante na hora; ao SAIR solta tudo. */
function soltarToqueDaTroca(entrando = false) {
  _heliMiraLivre = false;
  _heliMiraPitch = 0;
  controls.enabled = !state.flying || XR.presenting;
  if (entrando) Touch.soltarBotoes(); else Touch.releaseAll();
}

function tryToggleCar(forcar = false) {
  if (state.flying) { Heli.exit(forcar); return; }
  if (state.driving) {
    // sair pelo lado que tem espaço (js/saida-veiculo.js); sem nenhum, fica no banco
    const s = Veiculos.saida(Car.atual, forcar);
    if (!s) { centerMsg('Sem espaço para sair por aqui', 1400, { canal: BOTAO }); return; }
    player.pos.set(s.x, s.y, s.z);
    player.vel.set(0, 0, 0);
    state.driving = false;
    ui.speedo.style.display = 'none';
    ui.ammoWrap.style.display = '';
    Car.desembarcar();
    soltarToqueDaTroca();
  } else {
    if (Heli.tryEnter()) return;
    const { v, d } = Car.nearest(player.pos);
    if (d < 4.5 && Veiculos.alcanca(player.pos, v)) {
      // BR online: carro com outro jogador dentro não aceita segundo motorista
      if (window.__BR_takenCars && window.__BR_takenCars.has(Car.vehicles.indexOf(v))) {
        centerMsg('Veículo ocupado!', 1400, { canal: BOTAO });
        return;
      }
      if (Transito && !Transito.tomar(v)) { centerMsg('Carro andando', 1000, { canal: BOTAO }); return; }
      Car.setCur(v);
      // desvira o veículo se estiver capotado
      const up = v.chassisBody.quaternion.vmult(new CANNON.Vec3(0, 1, 0));
      if (up.y < 0.5) {
        const f = v.chassisBody.quaternion.vmult(new CANNON.Vec3(1, 0, 0));
        const yaw = Math.atan2(-f.z, f.x);
        v.chassisBody.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw);
        v.chassisBody.position.y += 1.2;
        v.chassisBody.velocity.set(0, 0, 0);
        v.chassisBody.angularVelocity.set(0, 0, 0);
      }
      state.driving = true;
      ui.speedo.style.display = 'block';
      ui.ammoWrap.style.display = 'none';
      mouse.shooting = false; mouse.aiming = false;
      Car.embarcar();
      chaseCamPos.copy(camera.position); // a câmera parte de onde está (lerp suave)
      soltarToqueDaTroca(true);
    }
  }
}

/* O VEÍCULO QUE A PERSEGUIÇÃO SEGUE — inclusive na VOLTA, depois de sair.
   O alvo era escolhido por `state.flying ? Heli : Car` a cada quadro, e na
   volta `state.flying` já é falso: saindo do helicóptero a câmera ia buscar o
   CARRO, onde quer que ele estivesse. Medido: com o carro a 378 m, a câmera
   saltou 31,75 m no 1º quadro e chegou a 102 m do jogador antes de voltar
   (test/veiculo-mira.test.js). Guardar o GRUPO (e não o `Car.group`, que é
   getter do carro atual) mantém a volta presa ao veículo que foi deixado. */
let _perseguido = null;
const _heliChaseQ = new THREE.Quaternion(), _heliChaseYaw = new THREE.Euler();
let _heliMiraLivre = false, _heliMiraYaw = 0, _heliMiraPitch = 0;
function mirarHeli(dYaw, dPitch) {
  if (!_heliMiraLivre) _heliMiraYaw = Heli.group.rotation.y;
  _heliMiraLivre = true;
  _heliMiraYaw += dYaw;
  _heliMiraPitch = clamp(_heliMiraPitch + dPitch, -Math.PI / 3, Math.PI / 3);
}
/* Devolve true quando escreveu a câmera (a mistura com a perseguição está
   valendo neste quadro): quem chamou não pode reposicionar o olho depois. */
function carCameraUpdate(dt) {
  if (state.flying) _perseguido = Heli.group;
  else if (state.driving) _perseguido = Car.group;
  driveBlend = damp(driveBlend, (state.driving || state.flying) ? 1 : 0, 4.5, dt);
  if (driveBlend < 0.002 || !_perseguido) return false;
  const vg = _perseguido, noHeli = vg === Heli.group;

  // alvo atrás do veículo, sempre acima do terreno
  // Atitude da fuselagem não inclina o horizonte da câmera.
  // Órbita em torno da estação de tiro: mirar não muda rumo do helicóptero.
  // Posição e alvo giram juntos para manter a linha de tiro perto do piloto.
  const chaseRotation = noHeli ? _heliChaseQ.setFromEuler(_heliChaseYaw.set(0,
    _heliMiraLivre ? _heliMiraYaw : vg.rotation.y, _heliMiraPitch, 'YXZ')) : vg.quaternion;
  _v1.set(noHeli ? -10.5 : -7.4, noHeli ? 2.6 : 3.1, 0).applyQuaternion(chaseRotation).add(vg.position);
  if (noHeli) _v1.y += 1.6;
  const minY = noHeli ? heightAt(_v1.x, _v1.z) + 0.7 : Math.max(heightAt(_v1.x, _v1.z) + 0.7, vg.position.y + 1.6);
  if (_v1.y < minY) _v1.y = minY;
  chaseCamPos.x = damp(chaseCamPos.x, _v1.x, 5.5, dt);
  chaseCamPos.y = damp(chaseCamPos.y, _v1.y, 5.5, dt);
  chaseCamPos.z = damp(chaseCamPos.z, _v1.z, 5.5, dt);

  _v2.set(2.6, noHeli ? -0.45 : 1.15, 0).applyQuaternion(chaseRotation).add(vg.position);
  if (noHeli) _v2.y += 1.6;
  chaseLook.x = damp(chaseLook.x, _v2.x, 9, dt);
  chaseLook.y = damp(chaseLook.y, _v2.y, 9, dt);
  chaseLook.z = damp(chaseLook.z, _v2.z, 9, dt);

  /* em XR quem escreve a câmera é o aparelho; a pose de perseguição (de MUNDO)
     gravada nela punha o ouvido e o HUD a 7,5 m do olho desenhado */
  if (!XR.presenting) {
    // mistura posição e rotação entre FPS e perseguição
    camera.position.lerp(noHeli ? chaseCamPos : vistaDoCarro(vg, dt), driveBlend);
    _lookM.lookAt(camera.position, chaseLook, _v3.set(0, 1, 0));
    _camQ.setFromRotationMatrix(_lookM);
    camera.quaternion.slerp(_camQ, driveBlend);
    if (driveBlend > 0.5) { camera.position.x += _shakeX * 3; camera.position.y += _shakeY * 3; }   // batida e pouso
  }

  // enquanto dirige, o "player" acompanha o veículo (recentra a grama etc.)
  if (state.driving) {
    player.pos.copy(Car.group.position);
    if (AvisoBorda.update(player.pos, state.gameTime, BORDA_DO_CARRO.ANTES_M + 1.5)) centerMsg(AVISO_DA_BORDA, 2200);
    player.pos.y = heightAt(player.pos.x, player.pos.z);
    player.vel.set(0, 0, 0);
  }
  return true;
}

/* ================================================================
   INIMIGOS — corpos de cápsulas/esferas, FSM, animação procedural
   Estados: PATRULHA -> ALERTA -> PERSEGUIR -> ATACAR
   ================================================================ */
const lastShotInfo = { pos: new THREE.Vector3(), t: -99 };
const buzinada = { pos: { x: 0, y: 0, z: 0 }, t: -99, dx: 1, dz: 0 }, Buzina = criarBuzina({ aviso: buzinada, SFX });   // gente e bicho leem o aviso
function setTimeScale(v) { timeScale = v; }
/* no celular quem diz como comer é o botão, que acende com a primeira carne */
const comoComer = () => (aparelhoEmUso() === 'pc' ? ` (${Passos.controle('eat', 'pc')} para comer)` : '');
const Pickups = createPickups({ heightAt, groundAt, worldSeed: ((window.__MP_init && window.__MP_init.worldSeed) >>> 0) || 424242, SFX, scene, Structures, obstaclesNear, WATER_LEVEL, state, arsenal, addScore, ganhar, avisar, liberarArma, anotarAbate, comoComer, showBanner, centerMsg, getGun: () => gun, updateAmmoHUD, updateInvHUD, updateArmorHUD, player, inventory }); // criado antes: Enemies dropa loot
const Chars = createCharModels();
const Enemies = createEnemies({ somImpacto, somDosPassos, CFG, clamp, lerp, damp, rand, TAU, _v1, _v2, _v3, heightAt, groundAt, worldSeed: ((window.__MP_init && window.__MP_init.worldSeed) >>> 0) || 424242, retaNoRelevo, slopeAt, terrainNormal, WATER_LEVEL, obstaclesNear, SFX, FX, scene, csmMat, Structures, addScore, addKillFeed, player, playerDamage, addTrauma, Car, Pickups, knuckleMat, lastShotInfo, Chars, state, Veiculos,
  aoBala: (de, rumo, len) => { if (Quebra) Quebra.bala(de, rumo, len); } });   // o tiro deles também quebra o que cruza (js/quebraveis.js)

/* registro do último tiro do player (os inimigos "ouvem") */
/* alvos extras (animais, zumbis, fantasmas) e lista de bosses */
const extraTargets = [];
const Bosses = [];
const MFlags = { colosso: false, alien: false, night: false, chefe: false }; // marcos de missão

const Grenades = createGrenades({ clamp, rand, _v1, heightAt, groundAt, terrainNormal, rayBlockedAt, Structures, SFX, FX, scene, camera: olhoMundo, updateInvHUD, state, player, playerDamage, addTrauma, recoil, inventory, Car, Enemies, Bosses, extraTargets, aoExplodir: (p, kind) => { Alien.disco.explosao(p, kind); if (Eventos) Eventos.explosao(p, kind); if (assustaCivis) assustaCivis(p); if (Quebra) Quebra.explosao(p, kind); } });



/* ================================================================
   BOSS — COLOSSO, guardião do forte (o núcleo brilhante é o ponto fraco)
   ================================================================ */
let timeScale = 1; // câmera lenta cinematográfica na morte do boss
const BarraChefe = criarBarraDeChefe({ ui, player }), BarraNoMundo = criarBarraNoMundo({ scene });
const Boss = createBoss({ clamp, damp, rand, TAU, _v1, _v2, heightAt, groundAt, SFX, FX, scene, csmMat, Structures, barra: BarraChefe, addScore, addKillFeed, showBanner, player, playerDamage, addTrauma, Bosses, Pickups, MFlags, setTimeScale, state });
/* Rockets criado APOS o Boss (dependencia declarada) — só é usado em runtime */
const Rockets = createRockets({ rand, _v1, _v2, heightAt, FX, scene, Structures, player, Enemies, Grenades, Boss, Bosses, extraTargets, Corpo });

/* Cobertura de céu: chuva/neve não caem dentro de prédios/torre/nave e o som
   fica abafado. Fontes: footprints×altura dos lotes da cidade + TODAS as lajes
   caminháveis (andares da torre, plataformas) — zero raycast por gota. */
const Cover = createCover();
function buildCityCover() {
  const cityY = 3.2; // platô urbano
  CityLayout.LOTS.forEach((lot, i) => {
    const r = CityLayout.footprintRect(lot, 0.4);
    Cover.addRoofRect({ x0: CITY.x + r.x0, x1: CITY.x + r.x1, z0: CITY.z + r.z0, z1: CITY.z + r.z1,
      roofY: cityY + lot.h, sourceId: 'city' });
  });
  for (const r of Structures.cityRoofs) Cover.addRoofRect({ ...r, sourceId: 'city' });   // toldo, marquise, ripas da vitrine
}
buildCityCover();
// estruturas do CAMPO (torres/cabanas): telhado climático próprio — o evento
// da cidade remove só o source 'city'; 'campo' fica de pé
for (const r of Structures.fieldRoofs)
  Cover.addRoofRect({
    x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, roofY: r.roofY,
    sourceId: r.castle ? 'castle' : 'campo',
  });
for (const p of platforms) {
  if (p.ramp || p.superficie) continue;   // rampa e superfície (vulcão) não são laje
  if ((p.x1 - p.x0) * (p.z1 - p.z0) < 6) continue; // só lajes com área de teto
  Cover.addRoofRect({ x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, y: 0, roofY: p.y,
    sourceId: p.city ? 'city' : p.castle ? 'castle' : 'slab' });
}
Structures.castle.registerCleanup(() => Cover.removeBySource('castle'));
// cidade destruída = telhado climático some junto (e volta no restore)
Structures.city.onStateChange = st => {
  // A troca remove/reinsere lajes CANNON logo após este callback. Veículos
  // hibernados precisam recuperar a suspensão antes que o apoio físico mude,
  // senão podem permanecer congelados no ar até alguma interação externa.
  for (const v of Car.vehicles) Car.wake(v);
  Cover.removeBySource('city');
  if (st === 'intact') {
    buildCityCover();
    for (const p of platforms) {
      if (p.ramp || p.superficie || !p.city) continue;   // o chão da rua não é telhado
      if ((p.x1 - p.x0) * (p.z1 - p.z0) < 6) continue;
      Cover.addRoofRect({ x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, roofY: p.y, sourceId: 'city' });
    }
  }
};

const Env = createEnv({ CFG, clamp, lerp, damp, rand, TAU, SFX, scene, camera: olhoMundo, renderer, csm, sky, sunDir, hemiLight, ambLight, Water, Grass, Structures, _euler,
  worldSeed: ((window.__MP_init && window.__MP_init.worldSeed) >>> 0) || 424242,
  coverAt: (x, y, z) => Cover.coverAt(x, y, z),
  // por gota/floco: booleano, sem objeto por consulta (js/cover.js)
  isCovered: (x, y, z) => Cover.isCovered(x, y, z) });

/* ================================================================
   VIDA AMBIENTE — borboletas, pássaros, pólen, fogueira, fumaça,
   bandeiras tremulando e canto de passarinhos
   ================================================================ */
const Amb = createAmb({ rand, TAU, _v1, _v2, heightAt, biomeAt, addObstacle, SFX, FX, scene, csmMat, Structures, player, isCovered: Cover.isCovered });

/* ================================================================
   ANIMAIS — cervos (carne) e lobos (selvagens, mordem)
   ================================================================ */
const Animals = createAnimals({ clamp, rand, TAU, heightAt, slopeAt, WATER_LEVEL, CITY, scene, csmMat, addScore, player, playerDamage, extraTargets, Pickups, Structures, obstaclesNear, SFX, state,
  groundAt, estrada: Estrada, lastShotInfo, buzinada, carros: Car.vehicles, comboio: () => (Eventos ? Eventos.cena.carros : []), morro: Structures.favela && Structures.favela.montada, paradas: Estrada.paradas });

/* ================================================================
   CRIATURAS DA NOITE — zumbis e fantasmas (somem ao amanhecer)
   ================================================================ */
const Night = createNight({ rand, TAU, heightAt, groundAt, retaNoRelevo, lastShotInfo, worldSeed: ((window.__MP_init && window.__MP_init.worldSeed) >>> 0) || 424242, WATER_LEVEL, SFX, scene, csmMat, Structures, obstaclesNear, addScore, addKillFeed, state, player, playerDamage, extraTargets, Pickups, Env, MFlags });

const Atropelar = criarAtropelar({ Car, Veiculos, Enemies, extraTargets, Bosses, state, addTrauma, vetor: () => new THREE.Vector3() });
const Skeletons = createSkeletons({ rand, TAU, heightAt, groundAt, retaNoRelevo, lastShotInfo, worldSeed: ((window.__MP_init && window.__MP_init.worldSeed) >>> 0) || 424242, WATER_LEVEL, SFX, scene, csmMat, addScore, addKillFeed, player, playerDamage, extraTargets, Pickups, Structures, obstaclesNear, state });

for (const a of [...Enemies.list, ...Skeletons.list, ...Night.list]) if (a.corpo) Corpo.esferas(a);   // o molde de acerto na carga, não no 1º tiro

/* ================================================================
   BOSS 2 — O VISITANTE (alien na cratera do deserto) -> arma PLASMA
   ================================================================ */
const Alien = createAlien({ estrear, rand, TAU, _v1, _v2, heightAt, biomeAt, WATER_LEVEL, CITY, SFX, FX, scene, csmMat, addScore, addKillFeed, showBanner, state, player, playerDamage, Bosses, Pickups, MFlags, setTimeScale, Structures, Chars, barra: BarraChefe,
  semente: window.__MP_init && window.__MP_init.worldSeed, VOLCANO, sitios: Structures.sites.filter(s => s.type !== 'mercado' && s.type !== 'refúgio'),
  explodir: (p, kind) => Grenades.explode(p, kind), explodirFx: p => Grenades.explodeFx(p), avisar: (msg, ms) => centerMsg(msg, ms) });
/* O DISCO DO VISITANTE (js/navecaida.js) segura bala, foguete e corpo: entra na composição
   única da bala e da visada, o topo é piso (o `groundAt` o aceita até um degrau acima do pé)
   e onde ele sobe mais que isso é parede (abaixo, junto da rocha do vulcão) */
{
  const rayHitAntes = Structures.rayHit, segAntes = Structures.segBlocked;
  Structures.rayHit = (o, d, maxDist, ignorar = null) => Math.min(rayHitAntes(o, d, maxDist, ignorar), Alien.disco.reta(o, d, maxDist));
  Structures.segBlocked = (a, b, ignorar = null) => segAntes(a, b, ignorar) || Alien.disco.segmento(a, b);
  const F = Alien.disco.forma.caixa;
  platforms.push({ x0: F.x0, x1: F.x1, z0: F.z0, z1: F.z1, superficie: Alien.disco.chao, disco: true });
}

/* ================================================================
   MISSÕES — cadeia com recompensas
   ================================================================ */
const Missions = (() => {
  function baseCleared() {
    // roda por frame enquanto a missão está ativa: sem filter/every (1 array
    // + 2 closures por base por frame), só uma varredura
    for (const b of Structures.baseSites) {
      let guards = 0, vivos = 0;
      for (const e of Enemies.list) {
        if (!e.plan || !e.plan.army || Math.hypot(e.plan.x - b.x, e.plan.z - b.z) >= 30) continue;
        guards++;
        if (e.alive) vivos++;
      }
      if (guards && !vivos) return true;
    }
    return false;
  }
  /* o prêmio entra por Pickups.creditar, que devolve o que entrou DE VERDADE:
     "+2 granadas" era dito a quem já tinha cinco, e a bazuca nunca vinha */
  const ate = (tipo, falta) => Array(Math.max(1, falta)).fill([tipo, 0]);   // completa a bolsa
  const topo = Structures.heliSpot, noChao = () => Structures.city.getState() === 'destroyed';
  /* `nome` abre o aviso: duas cumpridas juntas diriam "+600 pts" e "+800 pts", que para
     as filas são o mesmo aviso. Curto, para sobrar lugar ao prêmio na linha do headset */
  const list = [
    { nome: '6 inimigos', text: 'Elimine 6 inimigos', ok: () => kills >= 6, itens: () => [['nade', 1]], pts: 300 },
    { nome: 'Base', text: 'Limpe uma base militar (■ no radar)', ok: baseCleared,
      itens: () => [...ate('med', inventory.medkitsMax - inventory.medkits), ['ammo', 2]], pts: 500 },
    /* a cidade cai no solo de quem abriu a página com uma partida andando: sem torre,
       a missão pede as ruínas dela (o topo não existia mais, e a 4, a 5 e a 6 nunca vinham) */
    { nome: 'Torre', get text() { return noChao() ? 'Chegue às ruínas da TORRE NEXUS (cidade)' : 'Chegue ao topo da TORRE NEXUS (cidade)'; }, pts: 800, arma: 3,
      ok: () => (noChao() || player.pos.y > Structures.towerTopY - 1.5) && Math.hypot(player.pos.x - topo.x, player.pos.z - topo.z) < 14 },   // só a altura: no alto do vulcão também valia
    { nome: 'Colosso', text: 'Derrote o COLOSSO no forte', ok: () => MFlags.colosso, pts: 600 },
    { nome: 'O Visitante', text: 'Investigue a queda no deserto: O VISITANTE', ok: () => MFlags.alien, pts: 800 },
    { nome: 'Noite inteira', text: 'Sobreviva a uma noite inteira', ok: () => MFlags.night, itens: () => ate('meat', inventory.meatMax - inventory.meat), pts: 1000 },
    { nome: 'Morro', text: 'Invada o Morro do Vagalume e elimine o chefe', ok: () => MFlags.chefe, itens: () => ate('nade', inventory.nadesMax - inventory.nades), pts: 1500, alvo: () => Structures.favela.montada.chefe },
  ];
  let idx = 0, escrito = '', etapa = '', noMorro = null;   // `noMorro`: o objetivo de quem assalta o morro (js/primeirospassos.js), no lugar da missão da vez
  const daVez = () => (noMorro ? noMorro.texto : idx < list.length ? list[idx].text : 'Mundo livre — cace, dirija, explore!');
  function refresh() {
    ui.missionText.textContent = escrito = daVez(); etapa = noMorro ? noMorro.etapa : '';
  }
  // o painel da missão é DOM: em VR ela é dita no começo e a cada troca
  const dizer = () => avisoVR('MISSÃO: ' + ui.missionText.textContent, 5000, { validade: 12, canal: 'missao' });
  function update() {
    /* chegou ao morro, saiu dele, ou a torre caiu no meio da missão dela. "Cace os 11" depois
       de "Cace os 12" muda no painel e não se diz de novo */
    if (daVez() !== escrito) { const antes = etapa; refresh(); if (XR.presenting && !(etapa && etapa === antes)) dizer(); }
    if (idx >= list.length) return;
    if (list[idx].ok()) {
      const m = list[idx];
      avisar({ titulo: 'MISSÃO CONCLUÍDA', sub: `${m.nome} · ${Pickups.creditar(m.itens ? m.itens() : [], m.pts, m.arma)}` });
      SFX.unlock();
      idx++;
      refresh();
      if (XR.presenting && !noMorro) setTimeout(() => { if (state.started && !player.dead) dizer(); }, 4400);
    }
  }
  refresh();
  return { update, dizer, get noMorro() { return noMorro; }, set noMorro(o) { noMorro = o; }, get texto() { return noMorro || idx < list.length ? daVez() : ''; }, get alvo() { const m = list[idx]; return m && m.alvo ? m.alvo() : null; }, get idx() { return idx; }, set idx(v) { idx = clamp(v, 0, list.length); refresh(); } };
})();
await bootFase('criaturas e missões');

/* ================================================================
   INTERAÇÃO — baús, bazuca, veículos (tecla E)
   ================================================================ */
let Cannon = null; // Canhão de Circo — criado no FIM do init (pós-worldgen); Interact lê via getter
let MapToys = null; // 5 atrações do mapa — idem; Interact e playerUpdate leem via referência
let Secrets = null; // 3 segredos (armas trancadas) — depende de MapToys, vem por último
const _rastroV = new THREE.Vector3();
let Eventos = null, EventosVista = null, FrotaDeEvento = null; // suprimento, comboio e posto tomado (só solo) — fim do init
let assustaCivis = null; // a explosão que os civis ouvem (js/civis.js) — fim do init
let Posto = null;   // a bomba e a loja do posto de gasolina (js/posto.js), depois da pista
let Quebra = null;  // garrafa, TV, vidro, lata, cadeira (js/quebraveis.js): nada disso segura bala
let Oficina = null; // a garagem da estrada em que se entra de carro (js/oficina.js)
let Pecas = null;   // o que ela vende para o carro (js/pecas.js)
let Loja = null;       // o caixa do posto (js/loja.js)
let Lanchonete = null; // o balcão da estrada (js/lanchonete.js)
let Luneta = null; // a do mirante (js/luneta.js)
let Frete = null; // os ovos do celeiro (js/frete.js)
let Carona = null; // quem espera no ponto de ônibus (js/carona.js)
let Camas = null; // as das casas da estrada (js/cama.js)
const Interact = createInteract({ heightAt, groundAt, obstaclesNear, WATER_LEVEL, keys, SFX, scene, csmMat, Structures, ui, centerMsg, arsenal, unlockWeapon, updateInvHUD, state, justPressed, player, inventory, Car, Heli, tryToggleCar,
  olho: olhoMundo, alcancaVeiculo: (pe, ref) => Veiculos.alcanca(pe, ref), getPosto: () => Posto, getLanchonete: () => Lanchonete, getLoja: () => Loja, getLuneta: () => Luneta, getFrete: () => Frete, getCamas: () => Camas, getCannon: () => Cannon, getMapToys: () => MapToys, getSecrets: () => Secrets, usar: () => Passos.controle('use', aparelhoEmUso()), toque: __mobile,
  /* D2 — DE ONDE SE MEDE O ALCANCE. Em VR o colisor para na parede e a cabeça
     segue (js/xr/xrrig.js); a régua passa a ser a CABEÇA, descontado o que o
     mundo RECUSOU. Fora de XR os dois são `null`/0 e nada muda.
     A GUARDA `XR.presenting` NÃO É ENFEITE: `headWorldPosition` devolve a
     câmera de DESKTOP quando não há sessão, e aí o alcance passaria a medir da
     altura do olho com bob — mudança de gameplay no monitor. */
  cabecaXR: alvo => (XR.presenting ? XR.headWorldPosition(alvo) : null),
  foraXR: () => (XR.presenting ? XR.foraDoCorpo : 0),
  Pickups,
});
const Inventario = criarInventario({ painel: ui.invPanel, lista: ui.invList, isMobile: __mobile, pintarDesktop: Interact.renderInv,
  state, mouse, player, inventory, arsenal, armaAtiva: () => arsenal.indexOf(gun), trocarArma: i => switchWeapon(i),
  miras: () => WeaponRig.miras(gun), aoArrastar: e => Touch.assumir(e) });
/* A arma na mão e o alvo de interação marcado no MUNDO: em VR não existe centro
   de tela onde pendurar retículo nem dica de "aperte E". */
const XRArma = createXrWeapon({ THREE, WeaponRig, arsenal });
const XRInterage = createXrInteract({
  THREE, scene, player, state, heightAt, Structures, arsenal,
  // em chamas não há o que oferecer, como em js/interact.js
  Car: { nearest(p, livre) { const n = Car.nearest(p, livre); if (n.v.semMotor) n.d = Infinity; return n; } }, Heli: { get group() { return Heli.semSustentacao ? null : Heli.group; } },
  getCannon: () => Cannon, getMapToys: () => MapToys, getSecrets: () => Secrets,
  /* A MESMA RÉGUA do js/interact.js, e isso é contrato: o marcador diz "dá pra
     usar daqui" e quem resolve a tecla é o outro módulo. Duas réguas = o
     jogador vê verde e o jogo recusa. */
  cabecaXR: alvo => (XR.presenting ? XR.headWorldPosition(alvo) : null),
  foraXR: () => (XR.presenting ? XR.foraDoCorpo : 0),
  verboDoBau: s => Interact.verboDoBau(s),
  veBau: (P, s, y) => Interact.veBau(P, s, y),
  escolhaDoUsar: () => Interact.alvoDoUsar(),
  dicaDoUsar: () => Interact.dicaNaTela(),
});
/* O QUE A PAREDE COMEU VOLTA PRO RIG. Sem isto o passo físico saía do
   acumulado, a colisão empurrava `player.pos` de volta, e a CABEÇA era
   arrastada junto — medido: 3 m de caminhada real contra um sólido moviam a
   vista 0,82 m e depois nada. O mundo travava enquanto o jogador andava de
   verdade no quarto dele.

   Só a componente NA DIREÇÃO do passo é devolvida: o jogador também se move
   pelo analógico no mesmo frame, e projetar separa o que a parede recusou do
   que ele escolheu não andar. Devolvido, o colisor para na parede e a cabeça
   segue onde o corpo está — adiante do colisor, que é o certo: quem anda
   contra uma parede virtual atravessa, porque ela não existe no quarto.

   VIROU FUNÇÃO porque agora tem DOIS chamadores: o frame normal (depois do
   `playerUpdate`) e o frame em que o `playerUpdate` não roda (ver
   `resolverPassoSemFisicaXR`). Duplicar a conta em dois pontos do arquivo mais
   quente do repo é como as duas metades de um contrato deixam de concordar. */
function devolverRejeicaoXR() {
  if (_alvoPassoXR.pedido <= 1e-6) return;
  const perdaX = _alvoPassoXR.x - player.pos.x, perdaZ = _alvoPassoXR.z - player.pos.z;
  const k = _alvoPassoXR.pedido;
  const proj = (perdaX * _alvoPassoXR.dx + perdaZ * _alvoPassoXR.dz) / (k * k);
  if (proj > 0) {
    const f = Math.min(1, proj);
    XR.devolverPasso(_alvoPassoXR.dx * f, _alvoPassoXR.dz * f);
  }
  _alvoPassoXR.pedido = 0;
}

/* SEM `playerUpdate` NESTE FRAME NÃO EXISTE PAREDE — e o passo físico continua
   chegando ao colisor, porque o dreno roda em TODO estado (é o que faz o corpo
   seguir a cabeça com o painel aberto e com a cinemática rodando). Sem esta
   consulta, o jogador de headset ANDA DE VERDADE atravessando parede, com o
   colisor junto: mediria 0,98 m de 0,98 m contra um sólido. Seria trocar uma
   falha de integridade de mundo por outra pior — e em multijogador a segunda é
   vetor de trapaça, não desconforto.

   `Structures.collide` é a MESMA chamada do `playerUpdate` (mesmo raio, mesma
   altura), e o que ela recusa volta pro rig pelo MESMO canal do jogo normal:
   vira separação cabeça↔corpo, que a cortina de js/xr/xrcomfort.js escurece.
   Ela não cobre veículo (o carro colide noutro trecho do `playerUpdate`), e
   isso é de propósito: nestes estados o dreno já não roda dirigindo. */
function resolverPassoSemFisicaXR() {
  if (_alvoPassoXR.pedido <= 1e-6) return;
  Structures.collide(player.pos, player.radius, 1.7);
  devolverRejeicaoXR();
  /* E O CHÃO ANDA JUNTO. Este trecho nasceu de um defeito que a própria
     correção acima criou: com o colisor caminhando durante a pausa, a cota
     dele deixa de valer, e é ela que o rig recebe como piso. Medido na
     encosta mais íngreme que achei no mapa (−0,7009 m por metro), 1 m de
     caminhada física com o painel aberto deixava `player.pos.y` 0,7009 m
     acima do terreno — e ao FECHAR o `playerUpdate` reassentava tudo de uma
     vez: o rig caía 0,7009 m NUM FRAME. É o mesmo teleporte de vista que
     este trabalho veio consertar, no eixo vertical.

     Só com o jogador NO CHÃO, e só dentro da mesma janela de 0,55 m que o
     `playerUpdate` usa para "grudar" em descida: quem pausou no ar continua
     no ar (o mundo está parado, e a gravidade volta ao retomar), e quem
     caminhou até uma ribanceira cai ao retomar, como sempre caiu. Sem
     gravidade, sem som de pouso e sem trauma — nada disto é evento de jogo,
     é o piso acompanhando um passo que já aconteceu. */
  if (!player.onGround) return;
  const gy = groundAt(player.pos.x, player.pos.z, player.pos.y);
  if (Math.abs(player.pos.y - gy) < 0.55) player.pos.y = gy;
}

/* SONDA DE SÓLIDO NA CABEÇA — o `_head_shape_cast` do Godot XR Tools, que é o
   gatilho PRIMÁRIO do fade de lá (`max_head_distance` é só o batente). Sem ela,
   DEBRUÇAR sobre um parapeito (0,3–0,6 m de cabeça adiante do corpo) e ENFIAR a
   cabeça na parede (0,3–1,0 m) são o mesmo número, e nenhum limiar de distância
   os separa — o que os separa é o mundo. Ver docs/vr/referencia-locomocao.md §7.3.

   `Structures.collide` JÁ É essa consulta: uma esfera de cabeça e ombros na
   altura do olho, e o empurrão que ela sofre é a proximidade do sólido (e a
   direção dele). A fatia de 0,24 m centrada no olho é o que faz o `collide`
   ignorar parapeito — a linha `pos.y >= by1 - 0.12` dele.

   SÓ RODA COM A CABEÇA JÁ SEPARADA DO CORPO (`>= 0,10 m`): abaixo disso a
   cortina é zero de qualquer jeito (ela só começa em 0,16 m), então a varredura
   de paredes não acontece em jogo normal — medido, 0,0000 m de separação nos
   831 frames do passeio canônico de C2, e 0,00122 ms quando roda.

   E A PORTA É O MÁXIMO ENTRE AS DUAS RÉGUAS, não `foraDoCorpo` sozinho.
   `foraDoCorpo` é o que o mundo RECUSOU, e nos estados sem dreno (morto,
   dirigindo, voando) ele fica em 0,0000 enquanto a cabeça anda metros para
   dentro do prédio: a sonda nunca rodava, `temSonda` ficava falso, e sem
   consulta de sólido a cortina não teria como distinguir debruçar de invadir.
   Com o máximo, a consulta acontece sempre que há separação para explicar. */
const _cabSondaXR = new THREE.Vector3();
function sondaDeSolidoXR() {
  if (!XR.presenting || Math.max(XR.foraDoCorpo, XR.separacao) < 0.10) return undefined;
  XR.headWorldPosition(_cabSondaXR);
  const x0 = _cabSondaXR.x, z0 = _cabSondaXR.z;
  _cabSondaXR.y -= 0.12;
  Structures.collide(_cabSondaXR, 0.25, 0.24);
  const dx = _cabSondaXR.x - x0, dz = _cabSondaXR.z - z0;
  const m = Math.hypot(dx, dz);
  // a direção útil aponta da cabeça PARA o sólido: o oposto do empurrão
  return m > 1e-6 ? { m, x: -dx / m, z: -dz / m } : { m: 0, x: 0, z: 0 };
}

/* PAINEL E HUD DENTRO DO MUNDO. O menu, as opções e o HUD são DOM, e DOM não
   existe dentro de uma sessão imersiva: com o aparelho na cara não havia como
   pausar, mudar o conforto ou sair da partida. */
const FASE_XR = { LOBBY: 'SALA', COUNTDOWN: 'COMEÇANDO', SHIP: 'NA NAVE', FALL: 'EM QUEDA',
  PLAY: 'EM JOGO', SPECT: 'ASSISTINDO', ENDED: 'FIM' };
const XRUI = createXrUi({
  veiculo: VistaVeiculo, altura: XR.altura, noVeiculo: () => state.driving || state.flying,
  THREE, scene, camera, giro: XR.giro,
  andar: XRAndar, rotulosAndar: ROTULOS_ANDAR,
  /* os ajustes do app, pela MESMA porta do app: escreve no campo da tela de
     CONFIGURAÇÕES e dispara o evento dela, que aplica e grava. Um dono só. */
  ajustes: {
    ler: () => ({ volume: SETTINGS.vol, sombras: +SETTINGS.shadow !== 0, ping: +SETTINGS.ping !== 0 }),
    mudar: (id, v) => {
      const [campo, evento, valor] = {
        volume: ['setVol', 'input', Math.round(v * 100)],
        sombras: ['setShadow', 'change', v ? 1 : 0],
        ping: ['setPing', 'change', v ? 1 : 0],
      }[id];
      $(campo).value = String(valor);
      $(campo).dispatchEvent(new Event(evento));
    },
  },
  armazem: (() => { try { return window.localStorage; } catch { return null; } })(),
  acoes: {
    pausar: () => setPaused(true),
    retomar: () => setPaused(false),
    dicas: { falta: () => Passos.falta('quest', window.__BR_active ? 'br' : 'solo'), pular: () => Passos.pular(), rever: () => Passos.rever() },
    arma: p => { if (p.olhoMira !== XRArma.prefs.olho) OlhoAprendido.escolheu(); XRArma.prefs.olho = p.olhoMira; XRArma.prefs.apoio = p.segundaMao; },
    // recentrar zera o giro artificial e replanta o rig SEM mover o jogador no mundo
    /* `calibrar()` junto: a referência de altura do corpo não desce sozinha
       (ela só sobe, com sustentação), e recentrar é o gesto que o jogador já
       usa quando alguma coisa ficou fora do lugar. */
    recentrar: () => { XR.giro.zerar(); xrYaw = 0; XR.corpo.calibrar(); entradaXR.levantar(); VistaVeiculo.recentrar(); placeRigXR(); },
    /* SAIR encerra a sessão junto, e é deliberado: `voltarAoMenu()` aterrissa
       no menu principal, que ainda é DOM. Sair da partida sem sair do VR
       deixaria o jogador de pé no mundo sem menu — o beco que esta rodada veio
       fechar. */
    /* SAIR DA PARTIDA aterrissa no MENU DENTRO DO MUNDO: `voltarAoMenu()`
       derruba `started`, e no frame seguinte o `tick` reabre este painel em
       modo `menu`. Encerrar a sessão junto (o `XR.exit()` que estava aqui) era
       o remendo de quando o menu principal só existia no DOM — quem sai do VR
       agora é a linha SAIR DO VR do próprio menu. */
    sair: () => { voltarAoMenu(); },
    reaparecer: () => restartMatch(),
    // em partida online o morto fica morto até a rodada acabar
    podeReaparecer: () => !window.__BR_active,
    licao: () => Morte.licao(),
    morto: () => Morte.naTela,
    assistir: () => window.__BR_assistir && window.__BR_assistir(),
  },
});
/* CONVERSA, PLACAR E SALA DENTRO DO MUNDO. As três telas sociais do BR são DOM,
   e DOM não chega ao compositor dentro da sessão: o campo de texto do chat
   recebe foco e fica invisível, o placar fica invisível e o lobby inteiro fica
   invisível. Elas viram ABAS deste mesmo painel — e não um quarto objeto na
   cena, que custaria mais draw call por olho.
   Nenhum canal novo: as mensagens saem pelo evento `chat` que o br-game.js já
   usa (o servidor já limita a cadência e já corta o tamanho), e o placar lê o
   `roster` que o servidor já transmite — que de propósito NÃO carrega posição,
   porque transmitir posição seria wallhack. */
XRArma.prefs.olho = XRUI.prefs.olhoMira; XRArma.prefs.apoio = XRUI.prefs.segundaMao;
XR.qualidade.preferirNitidez(XRUI.prefs.nitidez);   // a 1ª sessão abre antes do 1º quadro em VR
XRUI.conectarSocial({
  ler: () => {
    const D = window.__BR_debug;
    const t = (D && D.S && D.S.matchT) ? Math.max(0, Math.floor(D.S.matchT())) : 0;
    const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
    return {
      eu: { id: (window.__MP_init && window.__MP_init.id) || '' },
      // sem partida em andamento não existe "sair da partida": botão morto é
      // pior que botão ausente, e chegava-se nele em dois cliques do menu
      jogando: state.started,
      naSala: salaNoAr(),
      partida: (D && D.S && D.S.matchNum) || '',
      tempo: (D && D.S && D.S.phase === 'PLAY') ? `${mm}:${ss}` : '',
    };
  },
  enviar: msg => { if (__mpSocket) __mpSocket.emit('chat', { msg }); },
  acoes: {
    /* mesmo evento do botão do lobby de DOM: o servidor recusa quem não é
       anfitrião, e o painel só oferece o botão a quem é. FECHA porque quem
       manda começar quer jogar — painel aberto mantém o jogo pausado. */
    comecar: () => { if (__mpSocket) __mpSocket.emit('requestStart'); if (state.started) XRUI.fechar(); },
    // (na sala o painel fica: é nele que a contagem aparece)
    /* o MESMO pedido do campo da página: guarda o código e respeita a espera */
    reivindicar: (codigo, cb) => (window.__BR_claimHost ? window.__BR_claimHost(codigo, false, cb) : cb(true)),
    // ...e daqui também se sai para o menu DENTRO do mundo, não para o desktop
    sair: () => { voltarAoMenu(); },
  },
});
/* OS DOIS ALIMENTADORES — ouvintes ADITIVOS no mesmo socket. O br-game.js
   continua dono do log de chat e do placar de DOM; nada aqui os substitui. */
if (__mpSocket) {
  __mpSocket.on('roster', d => XRUI.social.roster(d));
  __mpSocket.on('chat', d => XRUI.social.receber(d));
  // contagem, quem me matou e o resultado: também só existiam no DOM
  __mpSocket.on('countdown', d => XRUI.social.contagem(d.n));
  __mpSocket.on('playerKilled', d => XRUI.social.morreu(d));
  __mpSocket.on('matchEnd', d => XRUI.social.acabou(d));
}
/* O MENU PRINCIPAL DENTRO DO MUNDO — o que vem ANTES da partida. Entrar em VR
   começava a partida à força porque o menu é DOM: sem tela no headset,
   "jogando" era o único estado alcançável e o jogador não escolhia nada.
   As linhas de conforto NÃO são repetidas aqui: o painel entrega as dele
   prontas ao módulo (js/xr/xrmenu.js), e o lobby é a aba SALA que já existe. */
XRUI.conectarMenu({
  ler: () => ({
    pronto: MenuGate.wired,
    jogando: state.started,
    sala: temSala(),
    caiu: MenuGate.dropped,
    solo: emSolo(),
    voltando: MenuGate.voltando,
    quebrado: brQuebrado(),
    contando: XRUI.social.contando,
  }),
  acoes: {
    /* o MESMO caminho do #btnNew: sai da sala, fecha o painel de DOM e começa.
       `trusted` falso porque não há gesto de mouse aqui — e no headset não há
       pointer lock a pedir (startGame já trata isso). */
    solo: () => { entrarEmSolo(); MENU.close(); startGame(false); },
    /* o MESMO caminho do #btnMulti: vindo do solo, reconecta. Quem mostra a
       sala é a aba SALA do painel, e quem troca de aba é o js/xr/xrui.js. */
    multi: () => { if (emSolo()) voltarParaSala(); },
    sairVR: () => { XR.exit(); },
  },
});
/* a barra "ESPECTANDO FULANO" do br-game.js, com o botão do controle; na nave, a
   dica com a contagem do salto, que como aviso ficava parada no primeiro número */
const legendaDoEspectador = () => {
  const D = window.__BR_debug;
  if (D && D.S && D.S.phase === 'SHIP') return textoVR($('brHint').innerHTML);
  if (!D || !D.S || D.S.phase !== 'SPECT') return '';
  return ($('brSpect').textContent || '').replace(/^[^A-ZÀ-Ú]+/, '').replace(/\[ESPAÇO\] troca/, 'A: TROCAR');
};
let placarDoMorro = '';     // js/guarnicao.js: "MORRO · FALTAM 12", só para quem está nele
const XRHud = createXrHud({
  THREE,
  ler: () => ({
    morro: placarDoMorro,
    procurado: Procurado.selo(),
    relogio: !invOvos.hidden ? ['OVOS', invOvos.children[1].textContent] : !invLanche.hidden ? ['LANCHE', invLanche.children[1].textContent] : null,
    oculto: state.driving || state.flying || !state.started || state.paused || XRUI.aberto,
    painel: XRUI.aberto,
    pulsoSempre: XRUI.prefs.pulso === 'sempre',
    apoiando: XRArma.duasMaos(),
    noCano: XRArma.gripEsquerdo().dApoio < 0.24,
    fixo: legendaDoEspectador(),
    ads: mouse.aiming,
    vida: player.health / player.maxHealth,
    armadura: player.armor / coleteCheio(),
    arma: gun ? gun.name : '',
    melee: !!(gun && gun.melee),
    pente: gun ? gun.mag : 0,
    reserva: gun ? gun.reserve : 0,
    recarregando: !!(gun && gun.reloading),
    granadas: inventory.nades,
    medkits: inventory.medkits,
    carne: inventory.meat,
    abates: kills,
    br: (window.__BR_active && window.__BR_debug) ? (() => {
      /* `tempo` e `zona` chegavam como string vazia literal: dois dos itens do
         HUD estavam cabeados e cegos. O relógio da partida é `S.matchT()` e o
         estado do gás é o rótulo do controlador de zona. */
      const D = window.__BR_debug, t = Math.max(0, Math.floor(D.S.matchT ? D.S.matchT() : 0));
      /* antes da partida não há relógio nem vivos: o painel mostrava
         "29967232:35" e "0 VIVOS" a quem esperava na sala */
      const naSala = D.S.phase === 'LOBBY' || D.S.phase === 'COUNTDOWN';
      const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
      return {
        fase: FASE_XR[D.S.phase] || D.S.phase, vivos: naSala ? null : D.S.aliveCount,
        tempo: naSala ? '' : `${mm}:${ss}`,
        ping: +SETTINGS.ping !== 0 && window.__MP_ping != null ? window.__MP_ping : null,
        zona: D.zc ? (D.zc.label || (D.zc.closesIn > 0 ? `zona fecha em ${Math.ceil(D.zc.closesIn)}s` : '')) : '',
      };
    })() : null,
    // o DOM continua sendo o MODELO do feed; o painel do pulso é só a vista
    feed: ui.killfeed ? Array.prototype.slice.call(ui.killfeed.children, -3).map(e => e.textContent) : [],
    /* H1, item 17: o minimapa. O canvas é o do próprio jogo — o painel do
       pulso é uma VISTA dele, não um segundo radar. `versao` diz ao HUD
       quando vale subir a textura à GPU. */
    mapa: { canvas: MiniMap.canvasXR(), versao: MiniMap.versao },
  }),
});
/* quem fala no painel, quando e por quanto tempo (js/xr/xravisos.js) */
const Avisos = criarAvisos({ agora: () => performance.now(), emissao: () => XRHud.avisoEmissoes, mostrarItem: XRHud.itemPego, itemCabe: XRHud.itemCabe,
  mostrar: (t, ms, o) => { calarPassos(ms); XRHud.mensagem(t, ms, { ...o, perigo: Avisos.estado().atual.nivel === NIVEL.PERIGO }); return XRHud.avisoEmissoes; } });

/* ================== minimapa / radar (canvas 2D) ================== */
const _eulerMapa = new THREE.Euler(0, 0, 0, 'YXZ');
const MiniMap = (() => {
  const S = 168, C = S / 2;
  /* quanto o radar alcança: 95 m a pé, mais ao volante e voando (js/mapadapista.js) */
  const Pista = criarMapaDaPista({ paradas: Estrada ? Estrada.paradas : [], motorizado: () => state.driving || state.flying, solo: () => !window.__BR_active });
  let RANGE = Pista.alcance;
  const _carro = {};
  /* o quadrado azul. Longe, no solo, ele fica na borda, do lado em que o carro ficou; destruído, não aparece */
  function carroNoMapa() {
    const g = Car.group.position;
    if (Car.atual && Car.atual.semMotor) { _carro.x = _carro.z = 1e6; return _carro; }
    naBorda(g.x - player.pos.x, g.z - player.pos.z, RANGE, window.__BR_active ? Infinity : 0.9, _carro);
    _carro.x += player.pos.x; _carro.z += player.pos.z; return _carro;
  }
  const S_XR = 256;   // o mapa do pulso é lido a ~35 cm; 168 px ficaria serrilhado
  const VIAS = eixosParaMapa(Estrada);   // a estrada, no mapa da tela e no do pulso
  const cv = ui.minimap;
  let worker = null, legacyCtx = null;
  /* Canvas SÓ do headset. Dentro de uma sessão imersiva o `<canvas>` do DOM
     não chega ao compositor, então o mapa do pulso (js/xr/xrhud.js) precisa de
     uma superfície própria — a mesma cena, desenhada pela mesma função, num
     canvas que vira textura. Nasce preguiçoso: quem nunca entra em VR não
     paga um byte. Canvas de DOM não é `Object3D` e não consome o
     `Math.random` seedado, mas a preguiça vale pela memória. */
  let cvXR = null, ctxXRv = null, versao = 0, ultimoYaw = 0;
  function ctxXR() {
    if (!ctxXRv) {
      cvXR = document.createElement('canvas');
      cvXR.width = S_XR; cvXR.height = S_XR;
      ctxXRv = cvXR.getContext('2d');
    }
    return ctxXRv;
  }
  /* PARALELISMO: o radar é desenhado num Web Worker via OffscreenCanvas —
     o jogo só posta um Float32Array compacto de posições (15x/s). Sem suporte
     do navegador, cai no desenho clássico na thread principal. */
  if (window.Worker && cv.transferControlToOffscreen) {
    try {
      const off = cv.transferControlToOffscreen();
      worker = window.__radarCedo || new Worker('js/minimap-worker.js');   // o do index.html, pedido antes dos modelos
      worker.postMessage({ type: 'init', canvas: off,
        sites: Structures.sites.flatMap(s => [s.x, s.z]), vias: VIAS }, [off]);
      worker.onerror = e => console.warn('[minimap] worker falhou:', e.message);
    } catch (e) { worker = null; }
  }
  if (!worker) legacyCtx = cv.getContext('2d');

  function pack() {
    const picks = Pickups.actives();
    const ens = Enemies.list.filter(e => e.alive && !e.semPonto);
    const bs = Bosses.filter(b => b.alive);
    const buf = new Float32Array(7 + picks.length * 3 + 1 + ens.length * 3 + 1 + bs.length * 3);
    let i = 0;
    buf[i++] = ultimoYaw; buf[i++] = player.pos.x; buf[i++] = player.pos.z;
    const carro = carroNoMapa(); buf[i++] = carro.x; buf[i++] = carro.z; buf[i++] = RANGE;
    buf[i++] = picks.length;
    for (const p of picks) { buf[i++] = p.root.position.x; buf[i++] = p.root.position.z; buf[i++] = COR_DO_TIPO[p.type]; }
    buf[i++] = ens.length;
    for (const e of ens) {
      buf[i++] = e.group.position.x; buf[i++] = e.group.position.z;
      buf[i++] = (e.fsm === 'PERSEGUIR' || e.fsm === 'ATACAR') ? 1 : 0;
    }
    buf[i++] = bs.length;
    for (const b of bs) { buf[i++] = b.pos().x; buf[i++] = b.pos().z; buf[i++] = b.name === 'VISITANTE' ? 1 : 0; }
    return buf;
  }
  /* O YAW DO MAPA VEM DA VISTA NO MUNDO, e isto é o defeito que este bloco
     conserta. Em XR `camera.quaternion` é a pose da cabeça RELATIVA AO RIG, e
     o giro artificial (analógico) mora no RIG: lendo a câmera direto, o
     minimapa ignorava TODO giro de analógico — girar 180° com o polegar
     deixava o mapa apontando para o lado oposto do que o jogador via. É o
     mesmo defeito que já custou o movimento invertido e o `rotY` errado
     mandado ao servidor; a fonte única certa é `vistaMundo()`. Fora de XR o
     resultado é idêntico ao de antes (a câmera é filha da cena). A ordem
     'YXZ' também importa: com 'XYZ' e a cabeça inclinada, `_euler.y` não é o
     yaw. */
  function draw(dt) {
    RANGE = Pista.passo(dt);
    _eulerMapa.setFromQuaternion(vistaMundo(), 'YXZ');
    ultimoYaw = _eulerMapa.y;
    if (worker) { const b = pack(); worker.postMessage({ type: 'draw', b }, [b.buffer]); }
    else drawLegacy(legacyCtx, S);
    /* o mapa do pulso: mesma função, mesmo frame, outra superfície */
    if (XR.presenting) { drawLegacy(ctxXR(), S_XR); versao++; }
  }
  /* a estrada no mapa: o mesmo traço do js/minimap-worker.js, recortado no
     círculo do radar (só entra o trecho que passa perto) */
  function tracarVias(ctx, put) {
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, C * 0.96, 0, TAU); ctx.clip();
    ctx.strokeStyle = 'rgba(214,206,186,0.5)'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const v of VIAS) {
      let dentro = false;
      for (let k = 0; k < v.length; k += 2) {
        const [x, y] = put(v[k], v[k + 1]), perto = Math.abs(x) < C * 1.3 && Math.abs(y) < C * 1.3;
        if (perto && !dentro && k) ctx.moveTo(...put(v[k - 2], v[k - 1])); else if (perto && !k) ctx.moveTo(x, y);
        if (perto || dentro) ctx.lineTo(x, y);
        dentro = perto;
      }
    }
    ctx.stroke(); ctx.restore();
  }
  function drawLegacy(ctx, Spx) {
    /* TUDO abaixo desta linha desenha em coordenadas de 168 px — que é como o
       radar foi desenhado, com espessuras e raios escolhidos nessa escala. O
       canvas do pulso é maior só para não serrilhar; o `scale` faz a conta. */
    const k = Spx / 168;
    ctx.clearRect(0, 0, Spx, Spx);
    const yaw = ultimoYaw;
    ctx.save();
    ctx.scale(k, k);
    ctx.translate(C, C);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    for (const r of [C * 0.45, C * 0.85]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-C, 0); ctx.lineTo(C, 0); ctx.moveTo(0, -C); ctx.lineTo(0, C); ctx.stroke();
    ctx.rotate(yaw);
    const px = player.pos.x, pz = player.pos.z;
    const put = (wx, wz) => [ (wx - px) / RANGE * C, (wz - pz) / RANGE * C ];
    tracarVias(ctx, put);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('N', 0, -C + 14);
    {
      const c = carroNoMapa(), [x, y] = put(c.x, c.z);
      if (x * x + y * y < C * C * 0.92) { ctx.fillStyle = '#4dd8ff'; ctx.fillRect(x - 3.5, y - 3.5, 7, 7); }
    }
    ctx.fillStyle = 'rgba(225,225,225,0.45)';
    for (const s of Structures.sites) {
      const [x, y] = put(s.x, s.z);
      if (x * x + y * y < C * C * 0.92) ctx.fillRect(x - 2, y - 2, 4, 4);
    }
    for (const p of Pickups.actives()) {
      const [x, y] = put(p.root.position.x, p.root.position.z);
      if (x * x + y * y > C * C * 0.92) continue;
      ctx.fillStyle = 'rgba(8,12,18,0.85)'; ctx.fillRect(x - 3.5, y - 3.5, 7, 7);
      ctx.fillStyle = '#' + COR_DO_TIPO[p.type].toString(16).padStart(6, '0'); ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
    }
    for (const e of Enemies.list) {
      if (!e.alive || e.semPonto) continue;
      const [x, y] = put(e.group.position.x, e.group.position.z);
      if (x * x + y * y > C * C * 0.92) continue;
      const hot = e.fsm === 'PERSEGUIR' || e.fsm === 'ATACAR';
      ctx.fillStyle = hot ? '#ff4030' : 'rgba(255,120,90,0.8)';
      ctx.beginPath(); ctx.arc(x, y, hot ? 4 : 3, 0, TAU); ctx.fill();
    }
    for (const B2 of Bosses) {
      if (!B2.alive) continue;
      let [bx, by] = put(B2.pos().x, B2.pos().z);
      const dEdge = Math.hypot(bx, by), maxR = C * 0.84;
      if (dEdge > maxR) { bx *= maxR / dEdge; by *= maxR / dEdge; }
      ctx.fillStyle = B2.name === 'VISITANTE' ? '#35ffc8' : '#ff7a1e';
      ctx.beginPath();
      ctx.moveTo(bx, by - 7); ctx.lineTo(bx + 5.5, by); ctx.lineTo(bx, by + 7); ctx.lineTo(bx - 5.5, by);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.scale(k, k);
    ctx.translate(C, C);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  return {
    draw,
    /* leitura pura para o HUD do headset e para QA. `versao` é o que diz à
       textura que vale subir à GPU; `ultimoYaw` é o que prova, de fora, que o
       mapa segue o giro artificial e não só a cabeça. */
    canvasXR: (antes = false) => (XR.presenting || antes ? (ctxXR(), cvXR) : null),   // `antes`: o HUD do VR nasce no menu
    ctxXR,
    S_XR,
    get versao() { return versao; },
    get ultimoYaw() { return ultimoYaw; },
    Pista, get alcance() { return RANGE; },
  };
})();

/* radar das ATRAÇÕES: overlay 2D por cima do minimapa. Ícones coloridos na
   posição real quando perto, CLAMPADOS na borda quando longe — o jogador sempre
   vê a DIREÇÃO das atrações (o radar só alcança 95 m; elas vivem a 150-360 m). */
const ToysRadar = (() => {
  const S = 168, C = S / 2;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const wrap = document.getElementById('minimapWrap');
  if (wrap) wrap.appendChild(cv);
  const ctx = cv.getContext('2d');
  /* Duas superfícies, um desenho: o overlay do monitor (que limpa a própria
     camada) e o mapa do pulso em VR (que NÃO limpa — o minimapa acabou de
     pintar a base ali). Mesmo yaw de mundo do MiniMap, pela mesma razão. */
  function draw() {
    mirarMissao();
    pinta(ctx, S, true);
    if (XR.presenting) pinta(MiniMap.ctxXR(), MiniMap.S_XR, false);
  }
  function pinta(ctx, Spx, limpar) {
    const k = Spx / 168;
    if (limpar) ctx.clearRect(0, 0, Spx, Spx);
    if (!MapToys) return;
    ctx.save(); ctx.scale(k, k); ctx.translate(C, C); ctx.rotate(MiniMap.ultimoYaw);
    const maxR = C * 0.8, R = MiniMap.alcance;
    // atrações + POIs do mundo (entradas dos térreos ocos, segredos): mesma
    // regra de clamp na borda, senão POI fora do alcance de 95 m some
    const pois = MapToys.landmarks.concat(Structures.poiMarks, Secrets ? Secrets.marks : []);
    for (const l of pois) {
      let x = (l.x - player.pos.x) / R * C, y = (l.z - player.pos.z) / R * C;
      const d = Math.hypot(x, y);
      const far = d > maxR;
      if (far) { x *= maxR / d; y *= maxR / d; }
      ctx.fillStyle = '#' + l.color.toString(16).padStart(6, '0');
      ctx.beginPath(); ctx.arc(x, y, far ? 2.6 : 3.8, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1; ctx.stroke();
    }
    MiniMap.Pista.pintar(ctx, C, player.pos, MiniMap.ultimoYaw);
    let noLosango = false;
    for (const b of Bosses) if (b.alive && b.pos() === alvoMissao) noLosango = true;
    if (alvoMissao) pintarEstrela(ctx, C, R, player.pos, alvoMissao, MiniMap.ultimoYaw, noLosango);
    if (Oficina) Oficina.pintar(ctx, C, R, player.pos, MiniMap.ultimoYaw);
    if (Luneta) Luneta.pintar(ctx, C, R, player.pos, MiniMap.ultimoYaw);
    if (Frete) Frete.pintar(ctx, C, R, player.pos, MiniMap.ultimoYaw);
    if (Carona) Carona.pintar(ctx, C, R, player.pos, MiniMap.ultimoYaw);
    if (Racha) Racha.pintar(ctx, C, R, player.pos, MiniMap.ultimoYaw);
    if (Eventos) Eventos.pintar(ctx, C, R, MiniMap.ultimoYaw, performance.now() / 1000);
    ctx.restore();
  }
  return { draw };
})();

/* ================== loop principal ================== */
let lastNow = performance.now();
let treeAcc = 9, fpsFrames = 0, fpsAcc = 0, fpsVal = 0, miniAcc = 0;
/* No celular o teto de substeps cai pra 2: com frame lento o passo fixo
   dispara até 3 substeps por render, multiplicando CPU exatamente quando ela
   já estourou (espiral da morte do substep fixo). */
const PHYSICS_DT = 1 / 60;
const PHYSICS_MAX_STEPS = __mobile ? Math.min(3, MOBILE_PHYSICS_MAX_STEPS) : 3;
const perf = { physicsSteps: 0, physicsDroppedMs: 0, simulationCoverage: 1, frameMs: 0,
  simMs: 0, renderScale: 1, renderScaleChanges: 0 };
const carPosV = new THREE.Vector3();
let menuT = 0;

/* ---- passeio cinematográfico do menu ----
   Planos por pontos de interesse REAIS do mapa (a cidade, o castelo, a boca
   do vulcão, o carro do spawn). Os alvos saem de Structures/CityLayout/
   VOLCANO — nada aqui sorteia nada: consumir o `Math.random` seedado mudaria
   o layout do mundo (invariante do worldgen). `at(v)` preenche o vetor
   recebido, então o passeio inteiro roda com zero alocação por frame. */
let menuFortY = 0; // chão do forte: constante, amostrado uma vez só
/* hora travada do menu (pico do golden hour) e a hora de volta ao jogo — o
   ciclo dinâmico é feature anunciada no próprio subtítulo, não pode ficar preso */
const MENU_TOD = 0.715, GAME_TOD = 0.33;
/* Ordem proposital: abre no SPAWN (íntimo, e o plano mais barato de desenhar,
   que é o que a página mostra enquanto ainda está bootando) e só então abre
   pro panorama — cidade, castelo, vulcão. */
/* ENQUADRAMENTO. Duas coisas decidem se o passeio aparece ou não:

   1) `pan`/`tilt` (ver js/menuscene.js) deslocam a MIRA, não a câmera. O
      painel do menu mora na coluna ESQUERDA da tela, então todo plano usa
      pan negativo: o assunto vai pro terço direito, longe do texto. Sem isso
      o castelo nascia atrás do card de controles e cortado ao meio.
   2) a distância: o fog do mundo começa em VIEW_DIST*0.5 = 210 m. Assunto
      além de ~260 m vira névoa; todos os raios ficam abaixo disso.

   Os ângulos iniciais (a0) foram escolhidos contra o azimute do sol do golden
   hour (~259°, ver MENU_TOD): a luz entra de RASPÃO no assunto (sombras
   longas, volume) em vez de estourar de frente ou virar silhueta. */
const MENU_SHOTS = [
  { key: 'carro', dur: 9,
    at: v => v.set(Car.group.position.x, Car.group.position.y + 0.9, Car.group.position.z),
    r0: 15.5, r1: 9.6, h0: 5.4, h1: 3.4, a0: 0.55, spin: 0.055, fov0: 48, fov1: 54,
    pan: -0.20, tilt: 0.05 },
  { key: 'cidade', dur: 11,
    // meio da Torre Nexus: a torre (38 m) vira o eixo vertical do plano
    at: v => v.set(Structures.heliSpot.x, Structures.heliSpot.y * 0.62, Structures.heliSpot.z),
    r0: 158, r1: 104, h0: 28, h1: 13, a0: 2.90, spin: 0.028, fov0: 44, fov1: 50,
    pan: -0.24, tilt: -0.03 },
  { key: 'castelo', dur: 10,
    at: v => v.set(Structures.FORT_POS.x,
      menuFortY || (menuFortY = heightAt(Structures.FORT_POS.x, Structures.FORT_POS.z) + 9),
      Structures.FORT_POS.z),
    r0: 88, r1: 58, h0: 32, h1: 16, a0: -0.62, spin: 0.030, fov0: 46, fov1: 52,
    pan: -0.26, tilt: 0.02 },
  { key: 'vulcao', dur: 10,
    // câmera ABAIXO do meio do cone: o vulcão recorta contra o céu do fim de
    // tarde e a boca de lava fica acima do centro. De cima (o plano antigo) o
    // que se via era uma mancha escura de basalto ocupando a tela inteira.
    at: v => v.set(VOLCANO.x, VOLCANO.baseY + VOLCANO.h * 0.66, VOLCANO.z),
    r0: 288, r1: 224, h0: -8, h1: -26, a0: -3.30, spin: -0.024, fov0: 42, fov1: 48,
    pan: -0.20, tilt: -0.07 },
];
const MenuCam = createMenuCamera({ THREE, camera, heightAt, shots: MENU_SHOTS,
  cutEl: document.getElementById('menuCut'),
  /* Só corta de plano com o prewarm QUENTE e OCIOSO: pelo menos um flush
     completo e fila vazia. Sem isto o corte pra cidade linka os shaders dela
     na hora (síncrono) — segundos de main thread travada em GPU fraca, o
     socket cai e o multiplayer recarrega a página no meio do menu (raiz do
     cancelamento em cadeia de test/br-drops; ver test/menuscene-gate.test.js). */
  mayTour: () => { const s = prewarm.stats; return s.runs > 0 && s.queued === 0 && !Structures.favela.desenho.falta; } });
await bootFase('cenário e câmeras');

/* O DONO DO LOOP É O RENDERER, e não o `requestAnimationFrame` da janela.
   Dentro de uma sessão WebXR quem agenda frame é `session.requestAnimationFrame`
   (cadência do headset, 72 Hz no Quest 3, com a pose da cabeça junto), e o
   three só sabe trocar uma fila pela outra se o loop for dele. No desktop
   `setAnimationLoop` cai no mesmo `requestAnimationFrame` de sempre — a
   cadência não muda. */
/* true assim que o primeiro tick() sincrono já rodou — ver o bloco
   "PRIMEIRO FRAME ANTECIPADO" logo depois de Grass.refreshAll(). Evita que
   startLoop(), religado no fim do módulo por hábito, desenhe um SEGUNDO
   frame de graça antes mesmo do loop contínuo começar. */
let __primeiroFrameFeito = false;
function startLoop() {
  renderer.setAnimationLoop(() => tick());
  /* O PRIMEIRO FRAME É SÍNCRONO, e isso não é detalhe: o `animate()` antigo
     era `requestAnimationFrame(animate); tick();` — ele agendava o próximo
     frame E desenhava um AGORA, ainda dentro da avaliação do módulo. Um
     refactor que devia ser neutro no desktop não pode apagar isso calado:
     é ele que põe a primeira imagem na tela e que roda a primeira rodada de
     prewarm de shader antes de qualquer coisa depender delas.
     Hoje esse primeiro tick() já rolou mais cedo (ver noSeedRender), então
     aqui só falta religar o loop CONTÍNUO — rodar de novo desenharia um
     frame idêntico à toa. */
  if (!__primeiroFrameFeito) { __primeiroFrameFeito = true; tick(); }
}
function stepPhysics(dt, intendedDt = dt) {
  const stepsBefore = world.stepnumber;
  const accumulatorBefore = world.accumulator;
  world.step(PHYSICS_DT, dt, PHYSICS_MAX_STEPS);
  perf.physicsSteps = world.stepnumber - stepsBefore;
  const dropped = Math.max(0,
    accumulatorBefore + dt - perf.physicsSteps * PHYSICS_DT - world.accumulator);
  perf.physicsDroppedMs = dropped * 1000;
  perf.simulationCoverage = intendedDt > 0
    ? clamp((dt - dropped) / intendedDt, 0, 1)
    : 1;
}
function renderFrame() {
  perfHud.beginFrame(); // zera o contador de draw calls antes dos passes do pós
  invalidateCsmDiscontinuities();
  if (csmDirty) {
    csm.updateFrustums();
    invalidateCsmShadows();
    csmDirty = false;
  }
  csm.update();
  scheduleCsmShadows();
  /* EM XR O PÓS SAI DO CAMINHO — e isso não é otimização, é requisito: o
     EffectComposer desenha nos render targets DELE, e o framebuffer da
     sessão WebXR não é um deles. Com o composer no caminho o headset
     simplesmente não recebe imagem. (De quebra, passe de tela cheia em
     estéreo custa o dobro; ver docs/vr/baseline.md.) */
  if (XR.presenting) renderer.render(scene, camera);
  else composer.render();
}
/* a vista do último quadro desenhado acima do chão do jogo: é o que o ajuste de altura muda */
const alturaDaVista = () => (player.dead || state.driving || state.flying || !player.onGround ? NaN : camera.matrixWorld.elements[13] - player.pos.y);
function tick(forceDt) {
  const now = performance.now();
  _quadroN++;   // a oclusão se atualiza uma vez por quadro (oclusaoDoQuadro)
  const frameDt = forceDt !== undefined ? forceDt : (now - lastNow) / 1000;
  const simFrameDt = forceDt !== undefined ? frameDt : Math.min(frameDt, 0.05);
  // em XR `camera.position.y` é a cabeça acima do chão do aparelho
  if (!XR.presenting) DiarioVR.fechar(now, true);
  else if (state.started && !state.paused) DiarioVR.quadro(frameDt * 1000, camera.position.y, now, alturaDaVista());
  const dt = simFrameDt * timeScale;
  const intendedDt = frameDt * timeScale;
  lastNow = now;
  perf.physicsSteps = 0;
  perf.physicsDroppedMs = 0;
  perf.simulationCoverage = 1;
  perf.frameMs = frameDt * 1000;

  /* ANTES de qualquer coisa tocar em câmera: reconcilia o grafo com a
     sessão XR. A sessão pode acabar por fora (headset tirado, botão do
     sistema, bateria), então quem manda é o `isPresenting` do renderer,
     não um espelho local. */
  const xrOn = XR.sync();

  /* ENTROU EM VR = ESTÁ NO MENU. Isto era `startGame(false)`: o menu é DOM,
     DOM não é desenhado dentro da sessão imersiva, e começar à força era o
     único estado alcançável — ao preço de o jogador não escolher NADA (nem
     solo, nem multijogador, nem lobby, nem conforto). Agora o menu existe
     dentro do mundo (js/xr/xrmenu.js) e é ele que abre.
     Quem FECHA é a partida começando: pelo SOLO do próprio menu, ou pelo
     `matchStart` do servidor, que chama `forceStart` (br-game.js). */
  if (xrOn && !state.started && !XRUI.aberto) XRUI.abrir('menu');
  if (xrOn && state.started && XRUI.aberto && XRUI.modo === 'menu') XRUI.fechar();
  // saiu da sessão com botão apertado: sem isto a tecla fica presa pra sempre
  if (!xrOn && _teclasXR.size) soltarTeclasXR();
  /* Sessão acabou (headset tirado, botão do sistema, bateria): solta o ouvinte
     de `frameratechange` e o pulso em voo. Os dois saem na primeira linha
     quando não há nada a soltar — chamar por frame no desktop é de graça. */
  if (!xrOn) { XRTaxa.soltar(); XRTato.soltar(); _uiFocoAntes = ''; }

  /* A ARMA MORA NA MÃO, NÃO NA CABEÇA. Fora de XR ela é filha da câmera e
     mirar é girar a vista. Em XR isso colaria a arma no rosto: o jogador teria
     que apontar a CABEÇA para o inimigo, que é a experiência que a Meta manda
     evitar. Reconciliado por frame (e não uma vez ao entrar) porque a mão
     aparece e some com o controle: dormiu, desligou, só um pareado. */
  {
    const paiDaArma = (xrOn && (XR.punho('right') || XR.mao('right'))) || camera;
    if (weaponRoot.parent !== paiDaArma) paiDaArma.add(weaponRoot);
  }

  /* CONTROLES DO HEADSET. A intenção vira as MESMAS teclas que o teclado
     escreveria: assim colisão, rampa, escada, veículo e arma continuam sendo
     o código já testado, e não uma segunda física só pra VR. O giro é em
     PASSOS de 45° (js/xr/xrinput.js explica por quê) e mora no rig — girar a
     câmera do jogador é justamente o que não se pode fazer. */
  /* Fora da sessão o canal do headset não existe: sem esta linha, sair do VR
     com o polegar empurrado deixaria o vetor congelado e o jogador andando
     sozinho no desktop — o mesmo defeito que `soltarTeclasXR()` evita nas
     teclas. */
  if (!xrOn) { _xrAndar.ativo = false; VistaVeiculo.sair(); }
  if (xrOn && window.__BR_quadro) window.__BR_quadro();   // o BR anda no quadro da sessão (br-game.js)
  if (xrOn) {
    const sessao = renderer.xr.getSession && renderer.xr.getSession();
    const fontes = sessao ? sessao.inputSources : null;
    /* DECLARA A TAXA. A sessão nasce a 90 Hz por herança; 90 dá 11,11 ms por
       frame contra 13,89 a 72 — 25% mais orçamento numa linha, num quadro que
       está a 4,3× do teto de draw calls. Idempotente. */
    XRTaxa.aplicar(sessao);
    /* O painel come a entrada enquanto está aberto — senão o gatilho que
       escolhe "SAIR DA PARTIDA" dispara um tiro no mesmo frame. `ler(fontes)`
       continua rodando SEMPRE para que as bordas (apertar ≠ segurar) não
       mintam na hora de fechar. */
    const ui3d = XRUI.update({ dt, fontes, maos: { left: XR.mao('left'), right: XR.mao('right') } });
    /* TATO DO PAINEL. O módulo da UI não emite evento de foco: devolve o item
       sob o raio e o que foi acionado. A BORDA é calculada aqui — um tique por
       linha nova, um clique por escolha, na mão que está apontando. */
    const alvoUi = ui3d.item ? ui3d.item.id + '|' + ui3d.item.zona : '';
    if (alvoUi && alvoUi !== _uiFocoAntes) XRTato.emitir('ui-foco', { mao: ui3d.mao || 'right' });
    _uiFocoAntes = alvoUi;
    if (ui3d.acionou) XRTato.emitir('ui-toque', { mao: ui3d.mao || 'right' });
    /* Headset tirado ou menu do sistema aberto = sessão 'visible-blurred' ou
       'hidden'. A loja exige que o app pause sozinho nesse caso, e não só no
       botão. */
    /* E PAUSADO SEM PAINEL NÃO EXISTE: quem saía do VR pela pausa e voltava
       achava o mundo congelado, sem arma nem aviso, até adivinhar o botão. Morto
       não: a tela de morte é que manda, e quem escolheu ASSISTIR não quer painel. */
    if ((XR.visibility !== 'visible' || (state.paused && !player.dead)) && !XRUI.aberto && state.started) XRUI.abrir('pausa');
    // a tela de morte de DOM não é desenhada no headset
    if (Morte.naTela && !XRUI.aberto) XRUI.abrir('morte');
    const cmd = entradaXR.ler(fontes);

    /* O BONECO É DO JOGADOR, NÃO DA CÂMERA. Pendurado na câmera ele afunda o
       quanto o jogador for mais baixo que o modelo (medido: −0,30 m a 1,60 m de
       olho, −0,65 m a 1,25 m) e tomba junto com o pescoço ao olhar pra baixo.
       Anexar por frame porque o rig só nasce no XR.sync (anexar é idempotente). */
    if (XR.rig) XR.corpo.anexar(XR.rig, FpBody.bodyRoot);
    /* O PUNHO ESQUERDO VAI JUNTO: é o alvo do braço esquerdo do boneco. O
       `gripSpace` do WebXR É a mão do jogador ("the centroid — the center of
       mass — of the user's fist"), e o boneco mirava a âncora do guarda-mão da
       ARMA, a 0,55–0,64 m dali e fora do alcance do braço. XR.corpo repassa por
       `userData` para js/fpbody.js (mesmo canal de `encurtar`/`pernaDobra`). */
    /* e o que distingue AGACHOU de SENTOU (js/xr/xraltura.js). Com o corpo já baixo, o
       analógico de agachar só pode querer dizer "levanta": travado como agachar, ele
       segurava a pessoa no chão depois de tudo (laudo do revisor 2, defeito 2). */
    const pedeDePe = XR.corpo.agachado && cmd.agachar && !_xrAgachaBotao;
    if (pedeDePe) { entradaXR.levantar(); cmd.agachar = false; }
    _xrAgachaBotao = cmd.agachar;
    XR.corpo.update(dt, XR.punho('left') || XR.mao('left'), {
      andando: Math.hypot(cmd.andar.x, cmd.andar.y) > 0.3, ocupado: cmd.mirar || cmd.atirar, levanta: cmd.pular || pedeDePe, aceita: cmd.pular,
      calmo: !state.started || player.dead || state.driving || state.flying || !!window.__BR_espectador,
    });
    /* a pergunta é de um assunto só (`canal`): a resposta e a dúvida a substituem, e um evento do mapa não a apaga */
    if (XR.altura.ofereceu()) { calarPassos(8000); Avisos.dizer('JOGANDO SENTADO? SEGURE A PARA A VISTA FICAR DE PÉ', 8000, { nivel: NIVEL.EVENTO, canal: 'altura' }); }
    if (XR.altura.trocouPorOferta()) Avisos.dizer('ALTURA: AUTOMÁTICA', 2500, { nivel: NIVEL.EVENTO, canal: 'altura' });
    if (XR.altura.duvida()) Avisos.dizer('SENTOU? APERTE A PARA FICAR DE PÉ', 4000, { canal: 'altura', validade: 8, opcoes: { dica: true } });
    _xrAgacha = damp(_xrAgacha, cmd.agachar && !XR.corpo.agachado && !state.driving && !state.flying
      && !player.dead && !window.__BR_freeze ? 1 : 0, 12, dt);

    /* O COLISOR SEGUE A CABEÇA. Andar pelo cômodo movia a vista e deixava a
       cápsula parada: o jogador atravessava parede andando de verdade e a cota
       do terreno era lida onde ele ESTAVA. Drenado ANTES do playerUpdate, a
       física do frame já roda debaixo da cabeça — e a cabeça não pula, porque o
       que entra em player.pos sai do acumulado do rig (js/xr/xrrig.js). */
    /* DRENA SEMPRE, aplica só quando pode. Drenar só quando o jogo aceita o
       passo fazia o rig acumular enquanto o jogador estava morto ou dirigindo
       (medido: 1,200 m e 1,005 m) e despejar tudo num frame ao voltar — o
       colisor teleportava. O teto de `consumirPasso` cuida do resto. */
    /* DRENA SÓ QUANDO PODE APLICAR. Drenar sempre parecia resolver o
       represamento, e criou coisa pior: o passo saía do acumulado sem entrar em
       `player.pos`, e como a cabeça vai para `(x,z) + passo`, a VISTA era
       arrastada de volta — morto, o mundo congelava. O represamento já está
       resolvido do lado certo: `consumirPasso` tem teto por frame e devolve o
       excedente ao acumulado, então o que ficou guardado escoa em alguns frames
       em vez de teleportar o colisor de uma vez. */
    /* MORTO DRENA; DIRIGINDO E VOANDO NÃO — e os três motivos são medidos.

       MORTO saiu daqui porque nada sobrescreve `player.pos` nesse estado: o
       passo drenado FICA, e o corpo volta a andar debaixo da cabeça. Enquanto
       ele estava nesta lista, 1 m de caminhada física dava colisor 0,0000 m,
       separação 1,0000 m (teto de C2: 0,10) e cortina 0,000 — a mesma forma do
       defeito que a rodada 17 consertou, sobrevivendo onde a correção não
       chegou. Com a mudança: colisor 0,9800 m e separação 0,0000 m.

       DIRIGINDO e VOANDO FICAM, e não por conservadorismo: `carCameraUpdate`
       faz `player.pos.copy(Car.group.position)` e `Heli.update` faz
       `player.pos.set(group.position…)` TODO FRAME, e os dois rodam DEPOIS de
       `devolverRejeicaoXR()` no tick. O passo drenado seria apagado por eles
       sem que a rejeição fosse vista sequer uma vez — passo saindo do
       acumulado sem entrar em lugar nenhum, que é a versão errada nº 2 de
       `consumirPasso` ("descartar o excedente → a cabeça era ARRASTADA de
       volta"). Nesses dois quem responde é a CORTINA, que passa a entrar pela
       separação GEOMÉTRICA (ver a chamada de `XR.conforto.intrusao`). */
    /* E O ESPECTADOR DO BR É O QUARTO ESTADO COM DONO PRÓPRIO. `spectStep()`
       (br-game.js) reescreve `player.pos` INTEIRO todo frame, e o espectador
       não é morto (`enterSpectator` devolve `player.dead = false`) nem
       dirigindo nem voando: o passo saía do acumulado, entrava em `player.pos`
       e era apagado antes de chegar à vista. Medido em sessão imersiva:
       0,9600 m de caminhada física → 0,0200 m de vista (2,08 %), que é A6 puro.
       O discriminador é a FASE, e ela mora no br-game.js — que é script
       clássico e não exporta nada para este tick. Por isso ele PUBLICA uma
       bandeira de nível (`window.__BR_espectador`), escrita todo frame do
       `brTick` a partir de `S.phase`, no mesmo vocabulário de
       `window.__BR_freeze` e `window.__BR_active`. Com o dreno desligado o
       acumulado do rig fica de pé e a cabeça anda 1:1 sobre a órbita, que
       continua seguindo o alvo assistido. */
    if (!state.driving && !state.flying && !window.__BR_espectador) {
      XR.consumirPasso(_passoXR);
      player.pos.x += _passoXR.x;
      player.pos.z += _passoXR.z;
      /* ONDE O PASSO DEVERIA TER CHEGADO. A rejeição só é conhecida DEPOIS da
         física do frame — a colisão do jogo não é uma função só: paredes,
         obstáculos e veículos empurram `player.pos` em pontos diferentes do
         `playerUpdate`. Chamar só `Structures.collide` aqui não bastava: o
         carro, que foi o caso medido, colide noutro trecho. */
      _alvoPassoXR.pedido = Math.hypot(_passoXR.x, _passoXR.z);
      _alvoPassoXR.x = player.pos.x; _alvoPassoXR.z = player.pos.z;
      _alvoPassoXR.dx = _passoXR.x; _alvoPassoXR.dz = _passoXR.z;
      /* O `playerUpdate` NÃO VAI RODAR NESTES ESTADOS, e é ele quem põe a
         parede na frente do passo. A lista tem de casar com o guarda do
         `playerUpdate` (e com o `return` do ramo de menu/pausa, que sai do
         tick antes dele): quem sair daqui atravessa parede andando de
         verdade. Ver `resolverPassoSemFisicaXR`.
         `player.dead` entra aqui pelo mesmo motivo que entrou no guarda do
         `playerUpdate`: morto o jogo não simula o corpo, então sem esta linha
         o colisor caminharia através de prédio. Medido: com ela, 1,68 m de
         caminhada física contra parede param o colisor em 0,7800 m e a cortina
         fecha em 1,000; sem ela, colisor 1,6800 m e cortina 0,000. */
      if (!state.started || state.paused || window.__BR_freeze || state.cinematic
        || player.dead) {
        resolverPassoSemFisicaXR();
      }
    } else _alvoPassoXR.pedido = 0;

    /* GIRO: contínuo por padrão, em passos por opção do jogador
       (js/xr/xrturn.js explica por que o padrão diverge do "default to snap"
       da Meta). O pivô é a cabeça, e isso é do rig. */
    /* O RADIAL SUSPENDE O GIRO, e esta linha é onde isso vale. O
       `js/xr/xrinput.js` já zera `cmd.girar` com o menu aberto — só que NINGUÉM
       lê `cmd.girar`: o giro sai de `eixoDeGiro(fontes)`, direto das fontes, e
       passava por cima da suspensão. Medido por validação independente: girando
       com o radial aberto, o disco ia parar a 101,05° do eixo da vista, porque
       ele congela no mundo (é o que a Meta manda fazer) e a vista girava por
       baixo dele.
       Com o painel aberto o yaw também não pode acumular invisível e saltar ao
       retomar — é a mesma família de defeito, e a mesma linha resolve as duas. */
    const menuAberto = ui3d.capturando || (cmd && cmd.radial && cmd.radial.aberto);
    const giroXR = XR.giro.atualizar(dt, menuAberto ? 0 : eixoDeGiro(fontes));
    xrYaw = XR.giro.yaw;
    /* A vinheta tem que ser DESLIGÁVEL, e desligar de verdade: zerar as
       entradas não bastaria, porque a esfera continuaria no caminho do render. */
    const prefsXR = XRUI.prefs;
    XR.conforto.forca = prefsXR.forcaVinheta / 100;
    XR.qualidade.preferirNitidez(prefsXR.nitidez);
    if (prefsXR.vinheta) {
      XR.conforto.anexar();                    // idempotente: só reacende
      if (giroXR.passo) XR.conforto.piscar();  // só o modo em passos pisca
    } else XR.conforto.soltar();
    /* VINHETA: a periferia fecha ao andar E ao girar. A vinheta da Meta reage a
       três eventos separados (Movement, Rotation, Acceleration), não só a andar;
       o túnel de giro só começa acima de 45°/s pra não piscar na mira fina. */
    if (prefsXR.vinheta) {
      /* O teto da vinheta é a corrida QUE VALE na sessão, não a do monitor:
         com a velocidade de VR (2,8 m/s) e o teto do PC (8,6), a periferia
         mal fechava e o túnel virava enfeite. */
      XR.conforto.update(dt, Math.hypot(player.vel.x, player.vel.z), XRAndar.correr,
        Math.max(giroXR.velocidade, VistaVeiculo.velocidade),
        // caindo, dirigindo e voando `player.vel` é zero e a vista corre
        state.driving || state.flying || window.__BR_freeze || !player.onGround ? XR.velocidadeVista : 0);
    }
    /* A CABEÇA ENTROU NO SÓLIDO — e esta linha fica FORA do `if` da vinheta de
       propósito. Desligar a vinheta é escolha do jogador; ver e atirar do outro
       lado da parede depois de andar fisicamente para dentro dela não é opção
       de conforto, é integridade do mundo (e, num jogo com outros jogadores,
       seria espiar por parede). O colisor agora PARA na parede (js/xr/xrrig.js);
       sem este escurecimento o jogador ficaria com a vista do lado de lá sem
       sinal nenhum. */
    /* A CORTINA COME A SEPARAÇÃO GEOMÉTRICA, e `foraDoCorpo` fica só com o
       termo do TETO. `foraDoCorpo` é o que o MUNDO RECUSOU, e existe separação
       que o mundo nunca viu: dirigindo e voando ninguém recusa nada, e a
       cabeça andava para dentro do prédio com a cortina em 0,000 (medido:
       2,4600 m de separação dirigindo, 3,5000 m voando). Quem impede a troca
       de um defeito por outro pior continua sendo a SONDA de sólido — cabeça
       no ar não escurece nada, e é isso que separa debruçar-se da janela do
       carro de enfiar a cabeça no prédio. Ver `alvoDaCortina` em
       js/xr/xrcomfort.js. */
    XR.conforto.intrusao(dt, XR.separacao, sondaDeSolidoXR(), XR.foraDoCorpo);
    XRGolpe.quadro(dt);
    /* PAINEL ABERTO NÃO JOGA. Sem esta guarda, o gatilho que escolhe "SAIR DA
       PARTIDA" dispara um tiro no mesmo frame, e o analógico do menu anda com o
       jogador no mundo. Soltar as teclas presas é parte do acordo: sair da
       tradução de entrada com botão apertado deixaria a tecla travada. */
    if (ui3d.capturando) { if (_teclasXR.size) soltarTeclasXR(); mouse.shooting = false; _xrAndar.ativo = false; }
    else {
      /* AS TECLAS CONTINUAM, e o vetor analógico VAI JUNTO. As teclas são o
         que `js/car.js` e `js/heli.js` leem para dirigir e voar; o vetor é o
         que o `playerUpdate` usa para andar a pé, onde ele SUBSTITUI as
         teclas (ver o comentário lá). Tirar as teclas emudeceria o volante. */
      teclaXR('KeyW', cmd.andar.y > 0.15);
      teclaXR('KeyS', cmd.andar.y < -0.15);
      teclaXR('KeyD', cmd.andar.x > 0.15);
      teclaXR('KeyA', cmd.andar.x < -0.15);
      _xrAndar.x = cmd.andar.x; _xrAndar.y = cmd.andar.y; _xrAndar.ativo = true;
      teclaXR('Space', cmd.pular);
      // agachar de verdade: baixar a cabeça vale tanto quanto o botão
      teclaXR('ControlLeft', cmd.agachar || XR.corpo.agachado);
      teclaXR('ShiftLeft', cmd.correr);
      /* CICLA a arma pelas destravadas. Sem isto o jogador fica com a arma
         inicial a partida inteira: o Touch não tem fileira de números, e a roda
         do mouse não existe no headset. Escreve o MESMO `justPressed` do teclado,
         então a troca continua sendo o código já testado. */
      if (cmd.trocarArma) {
        /* Cicla o arsenal INTEIRO, chamando a troca direto. Antes isto escrevia
           `Digit1..3` e parava aí: as armas 4 a 8 do BR só existem num listener de
           teclado do br-game.js, e três das oito armas eram tudo o que o headset
           alcançava. */
        const atual = arsenal.indexOf(gun);
        for (let i = 1; i <= arsenal.length; i++) {
          const alvo = (atual + i) % arsenal.length;
          if (!arsenal[alvo].locked) { switchWeapon(alvo); break; }
        }
      }
      /* TRÊS CAMINHOS, UMA TECLA. Botão (Y esquerdo) e GESTO (a mão de apoio
         indo ao peito buscar o pente) chegam pelo MESMO `KeyR` do teclado, e
         por isso gastam o mesmo `gun.reloadTime`: num jogo multiplayer, dar
         vantagem a quem alcança o gesto seria transformar acessibilidade em
         desvantagem competitiva, que é o oposto do que a XAG 107 pede. */
      teclaXR('KeyR', cmd.recarregar || XRArma.pedeRecarga());
      teclaXR('KeyE', cmd.usar);
      /* OS QUATRO VERBOS QUE O RADIAL NÃO TINHA BOTÃO PRA DAR (js/xr/xrinput.js).
         A LINHA TEM DE FICAR AQUI, e o motivo é ordem de leitura: `shootUpdate`
         lê `justPressed` mais abaixo e `justPressed.clear()` apaga tudo no fim
         do frame, então `code` escrito depois disto nunca chega a ser visto.
         `confirmou` é um pulso de UM frame, que é exatamente o que `teclaXR`
         traduz em tecla que sobe e desce — vale para os quatro, mas o radial
         nunca confirma nada desde a Rodada 16 (gatilho esquerdo virou ADS,
         `cmd.radial` é sempre fechado). GRANADA e KIT MÉDICO ganharam um
         segundo caminho, TRÊS CAMINHOS UMA TECLA do mesmo jeito que `KeyR`
         acima: gesto de corpo (ombro/quadril + grip, `js/xr/xrweapon.js`)
         OU o radial se um dia for reposto — nunca os dois ao mesmo tempo no
         mesmo frame. COMER (mão na boca) e TROCAR DE MIRA (mão na mira da
         arma) seguem o mesmo caminho. */
      teclaXR('KeyG', cmd.radial.confirmou === 'KeyG' || XRArma.pedeGranada());
      teclaXR('KeyQ', cmd.radial.confirmou === 'KeyQ' || XRArma.pedeKitMedico());
      teclaXR('KeyF', cmd.radial.confirmou === 'KeyF' || XRArma.pedeComer());
      teclaXR('KeyT', cmd.radial.confirmou === 'KeyT' || XRArma.pedeMira());
      if (XRArma.pedeGranada() || XRArma.pedeKitMedico() || XRArma.pedeComer() || XRArma.pedeMira()) XRTato.emitir('pegar', { mao: 'left' });
      mouse.shooting = cmd.atirar;
      /* SEMI-AUTOMÁTICA LÊ O CLIQUE, não o segurar (`gun.auto ? mouse.shooting :
         mouse.clicked`, logo abaixo em shootUpdate). Sem esta linha a pistola, a
         sniper e a escopeta ficavam MUDAS em VR — o gatilho acendia `shooting` e
         nada mais, sem erro e sem console. `clicked` é consumido e zerado a cada
         frame, então só a borda de subida pode escrevê-lo. */
      if (cmd.atirarAgora || XRArma.golpeou()) mouse.clicked = true;   // a faca corta pelo gatilho ou pelo braço
      mouse.aiming = cmd.mirar || XRArma.mirando();   // botão OU arma trazida ao olho
    }
  }

  if (!state.started || state.paused) {
    Passos.esconder();
    // menu / pausa: mundo vivo ao fundo, câmera passeando pelo mapa
    menuT += dt;
    if (!state.started) {
      // a arma em primeira pessoa é filha da câmera: no passeio cinematográfico
      // ela ficava plantada no canto de TODOS os planos. O frame de jogo
      // reescreve weaponRoot.visible toda vez (ver shootUpdate), então isto
      // vale só enquanto a partida não começou.
      weaponRoot.visible = false;
      /* EM VR O PASSEIO NÃO RODA. Arrastar a cabeça do jogador é a receita
         de enjoo — em VR a câmera só se move quando o pescoço dele se
         mexe. O mundo continua vivo ao fundo; o que sai é o trilho de
         câmera. O ponto de vista do menu em VR é assunto da Fase 5. */
      if (!xrOn) MenuCam.update(dt);
      /* HORA E CLIMA FIXOS NO MENU. O passeio é a vitrine do jogo e antes
         pegava o clima que estivesse rolando — a rodada anterior caiu num céu
         fechado e os quatro planos saíram cinzas. Golden hour (halo de Mie
         ~10x, rayleigh 1,15 → 3,75) é o visual assinatura. Só enquanto a
         partida NÃO começou: startGame devolve o relógio e a agenda de clima,
         e o BR sobrescreve os dois pelo relógio da partida (skySync). */
      Env.tod = MENU_TOD;
      Env.weather = 'limpo';
    }
    /* O RIG É POSICIONADO AQUI TAMBÉM, e não só no menu — este ramo cobre o
       menu E a pausa, e antes só o menu era atendido. Sem isto, no menu o rig
       ficaria na origem do mundo ("de pé no meio do mapa"); e com o PAINEL DE
       PAUSA aberto o rig congelava, o que custou o defeito inteiro desta
       rodada: o corpo do jogador parava de acompanhar a cabeça e o mundo
       deslizava ao retomar. O passo físico continua sendo medido em qualquer
       estado pelo `sync()` (js/xr/xrboot.js); o que esta linha acrescenta é o
       rig SEGUIR o corpo — inclusive na COTA, que muda enquanto o jogador
       caminha pelo quarto e sem a qual a vista cai de uma vez ao fechar
       (medido na encosta mais íngreme do mapa: 0,7009 m num frame). */
    if (xrOn) {
      placeRigXR();
      /* o HUD parava no estado do último quadro jogado: munição e dica ficavam
         acesas por cima da pausa */
      atualizarHudXR(dt);
      oclusaoDoQuadro();   // o mapa se monta aqui: no primeiro tiro ele já está pronto (pendente, tampa todo alvo)
    }
    /* A grade de grama fica ANCORADA no spawn durante o menu. Seguir a câmera
       do passeio (que salta ~800 m a cada corte) enfileiraria os 169 chunks a
       cada troca de plano e o REBUILD_BUDGET (6/frame) pagaria isso por meio
       segundo. Ancorada, o custo é zero e a grama já nasce pronta pro início. */
    Grass.update(state.started ? olhoMundo.position : player.pos,
      carPosV.copy(Car.group.position), menuT);
    Env.update(dt, menuT);
    montarOMorro();
    Car.update(dt, menuT);
    prepararVeiculos();
    prepararEventos();
    Heli.update(dt, menuT);
    Animals.update(dt, menuT);
    FX.update(dt);
    Amb.update(dt, menuT);
    Water.update(menuT);
    Volcano.update(dt, menuT);
    if (sky.material.uniforms.time) sky.material.uniforms.time.value = menuT;
    camera.updateMatrixWorld();
    reticulaDoQuadro(dt);   // menu/pausa: apaga (a cruz não pode voltar vermelha do quadro velho)
    renderFrame();
    // menu/lobby/pausa: melhor janela que existe pra linkar shader
    if (forceDt === undefined) { prewarmIfIdle(now); ensaiarNoMenu(now); }
    soltarSolo(false);
    return;
  }

  const t = (state.gameTime += dt);
  menuT = t;

  /* toque: volante binário do carro/heli + posição do analógico na tela.
     Antes da simulação porque js/car.js e js/heli.js leem `keys`. */
  Touch.frame(state.driving || state.flying);
  Inventario.quadro();

  /* simulação */
  Env.update(dt, t);
  /* `player.dead` entra na MESMA lista de reloadBlocked() e do gate de tiro.
     As três eram quase iguais e não concordavam: sem esta checagem o jogador
     continuava andando, pulando e olhando com "VOCÊ MORREU" na tela. O corpo
     para onde caiu (o tombo da câmera é do applyFpsCamera, que segue rodando). */
  if (!player.dead && !state.driving && !state.flying && !window.__BR_freeze && !state.cinematic) playerUpdate(dt, t);
  else if ((state.driving || state.flying) && !state.cinematic) { curarDoKit(dt); recuperar(dt, t); }
  devolverRejeicaoXR();
  /* A CÂMERA DESTE QUADRO ANTES DO TIRO: o disparo sai pela mesma câmera que
     este quadro desenha (ver `orientarVista`). Fora de XR e fora do carro — a
     pé, voando e na volta da câmera de perseguição (M6). Decidido UMA vez: se
     o quadro entrar ou sair de veículo depois do tiro, a metade da arma não
     reorienta a vista de novo nem roda a perseguição outra vez. */
  const vistaAntesDoTiro = !xrOn && !state.cinematic && !state.driving;
  /* voando, o helicóptero anda ANTES: a câmera de perseguição e a origem do
     tiro partem da pose que este quadro desenha, não da anterior */
  const heliAntesDoTiro = vistaAntesDoTiro && state.flying;
  let olhoDaPerseguicao = false;
  if (heliAntesDoTiro) Heli.update(dt, t);
  if (vistaAntesDoTiro) {
    applyTouchLook(dt);
    orientarVista(dt, t);
    posicionarOlho();
    olhoDaPerseguicao = carCameraUpdate(dt);
  }
  // antes do tiro, que consome o clique. No headset o gatilho é o acelerador: lá é o de recarregar
  Buzina.quadro(t, XR.presenting ? keys.KeyR : mouse.shooting || mouse.clicked, state.driving && !player.dead && !state.cinematic ? Car.atual : null);
  shootUpdate(dt, t);
  Transito.update(dt, t); Racha.update(dt, t); Guincho.update(dt); Lampadas.update(olhoMundo.position.x, olhoMundo.position.z);
  stepPhysics(dt, intendedDt);
  Car.update(dt, t); Manobras.update(dt); Barro.update(dt, olhoMundo.position);
  Atropelar.update(dt);
  if (state.driving) { const e = Car.atual.eventos; if (e.batida > 3 || e.pouso > 4) addTrauma(Math.min(0.8, (e.batida + e.pouso * 0.6) * 0.05)); }
  /* modelo que chegou depois do menu: uma fatia a cada 0,2 s, e os dois em quadros diferentes. No mesmo quadro, quem
     clicou cedo levava a cabine de um carro e o caminhão do comboio juntos: 154 a 286 ms num processador 4× mais lento */
  const fatiaDoModelo = ++quadrosDeJogo % 12;
  if (!fatiaDoModelo) prepararVeiculos();
  /* sem isto o comboio de quem clicou depressa era invisível até a 1ª pausa. Depois da entrada (DRENA_DEPOIS_S) e antes do 1º
     evento (28 s), ou já, se há evento: a lataria do caminhão é uma conta de 26 a 33 ms num celular lento, e caía em cima dos
     quadros da entrada */
  else if (fatiaDoModelo === 6 && !window.__BR_active && (state.gameTime >= DRENA_DEPOIS_S || Eventos.atual)) prepararEventos();
  else if (fatiaDoModelo === 9) drenarNoSolo();   // a fila do aquecimento tem o quadro dela
  VistaVeiculo.ocupantes(dt);   // quem dirige aparece dirigindo, eu e os outros
  if (!heliAntesDoTiro) Heli.update(dt, t);
  Veiculos.update(dt, olhoMundo.position); // fumaça, fogo e o relógio da queima no solo
  if (Posto) Posto.update(dt);
  if (Quebra) {
    if (state.driving) { const b = Car.atual.chassisBody; Quebra.veiculo(b.position, b.quaternion, Car.atual.cfg.half, b.velocity); }
    else if (!state.flying) Quebra.passante(player.pos, player.vel);
    Quebra.update(dt);
  }
  if (Oficina) Oficina.update(dt);
  if (Lanchonete) Lanchonete.update(dt);
  if (Luneta) Luneta.update(dt);
  if (Frete) Frete.update(dt);
  if (Carona) Carona.update(dt);
  if (Camas) Camas.update(dt);
  if (Frentista) Frentista.update(dt);   // antes dos civis: o caminho dele é deles
  Civis.update(dt, t); Procurado.update(dt, { morto: player.dead }); Patrulha.update(dt, t); Confronto.update(dt, t); pintarProcurado();   // fora do solo eles só se apagam
  if (!window.__BR_active) { Morro.update(dt, t); Enemies.update(dt, t); } // BR: sem inimigos comuns
  if (!window.__BR_active) GuardasDaTorre.update(dt);   // a torre caiu: os guardas dela somem com ela
  Chefe.update(dt, t);   // sempre: fora do solo ele só apaga o que desenhou
  if (!window.__BR_active || (window.__BR_debug && window.__BR_debug.S.phase === 'PLAY')) Skeletons.update(dt, t);
  Animals.update(dt, t);
  if (!window.__BR_active || window.__BR_zumbis) Night.update(dt, t); // BR: zumbis só se a sala ligar
  Grenades.update(dt, t);
  Rockets.update(dt, t);
  VoltaDaPista.update(dt);
  Pickups.update(dt, t);
  if (!window.__BR_active) { Boss.update(dt, t); Missions.update(); }
  // Visitante volta ao BR quando a sala permite (playtest: "o alien sumiu")
  if (!window.__BR_active || window.__BR_alien) Alien.update(dt, t);
  BarraChefe.update(); BarraNoMundo.update(XR.presenting ? BarraChefe.chefe : null, olhoMundo.position);
  if (xrOn) XRInterage.update({
    maoRaio: XR.mao('left'), maoPunho: XR.punho('left'),
    fontes: (renderer.xr.getSession && renderer.xr.getSession() || {}).inputSources, dt,
    /* `null` diz ao módulo que a PONTE acima é a dona do despacho dos verbos.
       Sem isto os dois emitem, e quem escuta `keydown` recebe o verbo duas
       vezes — usar dois kits médicos com um gesto só. */
    radial: null,
    /* A MÃO DE APOIO NÃO AGARRA O MUNDO. O grip esquerdo apoia a arma E
       agarra, e sem esta porta firmar a arma no guarda-mão por `HOLD_LONGE`
       com a mão apontada para um baú ABRE o baú no meio do tiroteio.

       O valor é do frame ANTERIOR, e isso é intencional: `XRArma.aplicar`
       roda depois desta chamada, e mover a interação para depois dela
       mexeria numa ordem de frame que virou contrato nesta rodada. Um frame
       de atraso (13,9 ms) contra um gesto de 300 ms não muda a decisão.

       E `gripOcupado()` é a OUTRA metade: `duasMaos()` só sabe do apoio
       engatado por proximidade, e o grip esquerdo tem TRÊS trabalhos. Buscar o
       pente no peito não engata apoio nenhum, então a porta ficava aberta
       durante a recarga — medido: fechada em 0,0 % de 36 frames de aperto. O
       modo é decidido na borda e travado até soltar, então este valor não pode
       cair no meio do aperto (é a queda que dispara o agarre, porque o
       `gripSeguraT` do módulo de interação já passou de `HOLD_LONGE`). */
    apoiando: XRArma.duasMaos() || XRArma.gripOcupado(),
  });
  Interact.update(dt, t);
  passosDoQuadro();
  if (Cannon) Cannon.update(dt, t);
  if (MapToys) MapToys.update(dt, t);
  if (Eventos) eventosDoQuadro(dt, t);
  Estrago.update(olhoMundo.position);   // depois de TODO veículo andar: antes, a marca do caminhão da fuga ficava até 0,8 m atrás da lataria
  if (Secrets) Secrets.update(dt, t);
  FX.update(dt);
  Amb.update(dt, t);
  Water.update(t);
  Volcano.update(dt, t);
  morroDoQuadro();

  /* áudio: listener na câmera (sai barato — parado não reagenda nada) + clima */
  SFX.updateListener();
  const aPe = !player.dead && !state.driving && !state.flying && !state.cinematic;
  SFX.esforco(dt, aPe ? sprintT : 0, aPe ? player.health / player.maxHealth : 0);
  // A classificação do bioma é mais cara que atualizar o listener. Cinco
  // leituras por segundo bastam para as transições contínuas do ambiente.
  if ((proximaPaisagem -= dt) <= 0) {
    proximaPaisagem = 0.2;
    const { x, y, z } = olhoMundo.position;
    const solo = surfaceAt(x, z);
    SFX.paisagem(solo.biomeWeights, y - solo.height, y - WATER_LEVEL, Env.nightK);
  }
  SFX.musicUpdate();

  /* câmera + arma + HUD dinâmico (a cinemática assume a câmera sozinha) */
  if (state.cinematic) {
    /* O ACUMULADOR DE OLHAR NÃO SOBREVIVE À CINEMÁTICA. O dedo não sabe que
       tem evento rolando e continua arrastando; o núcleo do toque acumula sem
       saber de `state.cinematic`. Guardado, esse arrasto (~3000 px em 8 s)
       virava ~9,6 rad de guinada NUM frame assim que endCinematic devolvia a
       câmera. Descartar por frame é o mesmo que recusar acumular, e mantém a
       cinemática dona da câmera sem tocar nela nem nos projéteis. */
    Touch.takeLook();
    Touch.setAutoFire(false); // o automático não sobrevive à cinemática (tiro velho no fim dela)
    /* a cinemática não passa pelo applyFpsCamera, que é quem pinta a retícula:
       sem isto ela ficava do jeito que o último quadro de jogo deixou (M6) */
    setOpacityOnce(ui.crosshair, '0');
    /* O RIG CONTINUA SEGUINDO O CORPO DURANTE A CINEMÁTICA. Ela é dona da
       CÂMERA, não dos PÉS: o jogador de headset continua andando pelo quarto
       dele, e a cinemática é justamente onde ele fica parado assistindo e se
       mexe à vontade. Sem esta linha o rig congelava e o corpo dele ficava
       para trás — colisor 0,0000 m para 0,9800 m de caminhada — e ao terminar
       a cinemática o mundo deslizava 1,0000 m num frame. Isto NÃO bloqueia a
       cinemática nem os projéteis: `place()` move o rig, e a cinemática
       escreve a câmera, que é filha dele. */
    if (xrOn) placeRigXR();
  } else {
    /* ANTES do applyFpsCamera: ele só soma delta de recuo. Fora de XR e do
       carro, os três já rodaram antes do tiro (`vistaAntesDoTiro`) — e a
       perseguição não pode rodar de novo: ela amortece estado (`driveBlend`,
       `chaseCamPos`) e andaria dois passos num quadro só. */
    if (!vistaAntesDoTiro) applyTouchLook(dt);
    applyFpsCamera(dt, t, vistaAntesDoTiro, olhoDaPerseguicao);
    if (!vistaAntesDoTiro) carCameraUpdate(dt);
  }
  /* DEPOIS do applyFpsCamera, e isso é contrato: a pose de desktop (hipV, bob,
     sway do mouse) é escrita lá, e aplicar a mão antes faria o desktop
     sobrescrever a mão de volta. */
  if (xrOn) XRArma.aplicar({
    gun, weaponRoot, punho: XR.punho('right'), raio: XR.mao('right'),
    apoio: XR.punho('left') || XR.mao('left'),
    cabeca: camera.getWorldPosition(_xrCabeca), dt, t,
    olhos: renderer.xr.getCamera().cameras, rig: XR.rig,   // mira-se com um OLHO, não com o centro da cabeça
    /* O YAW DA VISTA, e não `camera.quaternion`: o coldre e a zona do peito
       moram no espaço do CORPO, e em XR a pose da câmera é relativa ao rig —
       ler direto dá erro de até 180°. */
    vista: vistaMundo(),
    /* SEGURAR e APOIAR vêm da entrada, por getter: o `cmd` deste frame já saiu
       de escopo aqui, e carregá-lo até este ponto pediria uma variável de
       módulo no arquivo mais quente do repo só para dois booleanos. */
    empunhar: entradaXR.empunhando(), apoioBotao: entradaXR.apoiando(),
    mirarBotao: entradaXR.mirando(),
    tato: XRTato,
    oculto: state.driving || state.flying,
    pode: podeAgora(),
    gatilho: forcaXR('right', 0), apoioForca: forcaXR('left', 1),
    xr: renderer.xr,   // para saber quando o aparelho só adivinha onde a mão está
  });
  if (xrOn && !state.driving && !state.flying && !player.dead && !gun.melee) imaDoQuadro(dt);
  /* a grade de oclusão se monta também na nave e com a FACA na mão, que é como o BR começa: montada
     só com arma de fogo, o primeiro tiroteio pegava a cidade pendente, e pendente tampa todo alvo */
  else if (xrOn) oclusaoDoQuadro();
  /* E O CORPO DEPOIS DA ARMA, que é o outro lado do mesmo contrato: em XR a
     arma só chega ao punho do jogador na linha acima, e o IK do braço tem de
     resolver contra a pose que vai para a TELA. Resolvido antes (dentro do
     `applyFpsCamera`, onde o desktop continua resolvendo), o braço mirava a
     arma na pose de mouse e a arma era movida logo em seguida: 0,4805 m de mão
     fora da empunhadura, constante nas três armas longas. */
  if (xrOn) FpBody.update(dt, t);
  /* DEPOIS da arma, e isso é contrato: o painel de munição é filho do
     `weaponRoot`, e ler antes deixaria o número um frame atrás da arma. */
  if (xrOn) atualizarHudXR(dt);
  if (window.__CityDestruction) window.__CityDestruction.tick(dt);

  /* grama reativa: player E carro dobram as lâminas */
  carPosV.copy(Car.group.position);
  Grass.update(state.driving ? carPosV : player.pos, carPosV, t);

  /* LOD das árvores */
  treeAcc += dt;
  if (treeAcc > 0.45) { treeAcc = 0; rebucketTrees(player.pos.x, player.pos.z); }

  miniAcc += dt; // PERF: radar a 15 Hz basta (era todo frame)
  if (miniAcc > 1 / 15) { MiniMap.draw(miniAcc); miniAcc = 0; ToysRadar.draw(); }

  /* render */
  if (sky.material.uniforms.time) sky.material.uniforms.time.value = t; // nuvens andando
  camera.updateMatrixWorld();
  /* a retícula DEPOIS de tudo que anda neste quadro (alvos, veículos, grama,
     LOD das árvores) e com a câmera que a tela vai mostrar */
  reticulaDoQuadro(dt);
  perf.simMs = performance.now() - now; // CPU do jogo; o resto do frame é render
  if (resMudou && forceDt === undefined && !XR.presenting) { resMudou = false; applyPixelRatio(resScaler.scale); }
  renderFrame();
  if (forceDt === undefined) aquecerAteOAtaque(now);

  /* Qualidade adaptativa: o teto continua sendo a escolha do jogador; a
     escala só desce quando quem estoura o frame é o render, nunca quando o
     gargalo é CPU (aí baixar pixel deixaria feio sem acelerar nada).
     A decisão sai daqui e a troca espera o desenho do quadro SEGUINTE: mudar o
     tamanho apaga o canvas, e feita aqui a tela piscava com a cor da página. */
  if (forceDt === undefined && +SETTINGS.autores !== 0 &&
      resScaler.push(frameDt * 1000, perf.simMs, now)) {
    resMudou = true;
    perf.renderScaleChanges++;
  }
  perf.renderScale = resScaler.scale;

  perfHud.endFrame(perf.frameMs, perf.simMs);

  /* contador de FPS (+ ping quando online e habilitado) */
  fpsFrames++; fpsAcc += frameDt;
  if (fpsAcc >= 0.5) {
    fpsVal = Math.round(fpsFrames / fpsAcc);
    const png = (SETTINGS.ping !== 0 && window.__MP_ping != null) ? ' · ' + window.__MP_ping + ' ms' : '';
    ui.fps.textContent = fpsVal + ' FPS' + png;
    fpsFrames = 0; fpsAcc = 0;
  }
  justPressed.clear();
}

/* ================== boot ================== */
window.addEventListener('pointerlockerror', () => {
  state.lockFailed = true;
  // no celular não travar o mouse é o NORMAL, não uma falha: o aviso só faz
  // sentido pra quem esperava o ponteiro capturado
  if (!Touch.enabled) centerMsg('Pointer lock indisponível — rodando sem travar o mouse', 2600);
  setPaused(false);
});

/* som de interface, navegação por teclado e destravamento do AudioContext no
   PRIMEIRO gesto do jogador (antes só o startGame chamava init/resume, então o
   hover nunca tinha som). wireMenuUI é a ÚNICA fonte de som de interface: ele
   delega hover/click/back/toggle no document, então os listeners de botão aqui
   embaixo NÃO devem chamar SFX.ui* de novo — dobraria o som. */
const MenuUI = wireMenuUI({ SFX });

/* ONBOARDING DE SOBREVIVÊNCIA (P0 item 5 da missão) — só em solo dentro de
   sessão XR. `!__MP_active` é solo (br-game.js já usa essa bandeira pra
   decidir se a morte é do servidor) e `!__BR_active` mantém o balanceamento
   de partida de batalha real intocado. Fora daqui os esqueletos continuam
   perseguindo de qualquer distância desde o frame 1 — comportamento de
   sempre, tranca em test/skeletons.test.js.
   CHAMADA EM DOIS LUGARES, NÃO SÓ NA PRIMEIRA ENTRADA: `restartMatch()`
   (JOGAR DE NOVO, na tela de morte) nunca passou por `startGame()` — ele
   chama `resetarPartida()` e liga `state.started` direto. Sem esta função
   também em `restartMatch()`, a graça só existe uma vez por sessão de
   navegador: a partir da 1ª morte, todo retry nasce sem proteção nenhuma —
   relato do dono no aparelho, 2026-08-30 ("quando renasço continuo cercado
   de inimigos"), medido e reproduzido em test/xr-onboarding-inimigos.test.js
   ("JOGAR DE NOVO em solo VR rearma a graça"). */
function ligarOnboardingSeForCaso() {
  if (XR.presenting && !window.__MP_active && !window.__BR_active) Skeletons.iniciarOnboarding();
}

/* VIDA BAIXA NO HEADSET. A borda vermelha do monitor é DOM; pintar a periferia o
   tempo todo cansa. O coração bate na mão, e a periferia pisca só ao cruzar. */
let _coracao = 0, _fraco = false;
function sinalDeVida(dt) {
  const f = player.health / player.maxHealth, fraco = !player.dead && state.started && !state.paused && f < 0.35;
  if (fraco && !_fraco) { XR.conforto.golpe(0.8); _coracao = 0; }
  _fraco = fraco;
  if (!fraco || (_coracao -= dt) > 0) return;
  _coracao = 0.7 + f * 1.4;   // quanto menos vida, mais depressa
  XRTato.emitir('coracao', { mao: 'left' });
}
let letreiroXR = null;   // o sprite do "X ABRIR BAÚ" (js/xr/xrinteract.js): nasce uma vez e volta em cada sessão
const _barraXR = new THREE.Vector3();
/* o meio da barra de vida do chefe no mundo (js/xr/xrbarra.js; a do dono do morro é de js/chefe.js): o aviso pousa fora dela */
const barraDoChefe = () => BarraNoMundo.onde() || (Chefe.acordado() ? _barraXR.copy(Chefe.e.group.position).setY(Chefe.e.group.position.y + 2.3) : null);
function atualizarHudXR(dt) {
  sinalDeVida(dt);
  if (!letreiroXR && XRInterage.montado) letreiroXR = scene.getObjectByName('xrInteracaoMarcador').children.find(o => o.isSprite);
  /* PAINEL ABERTO OU ASSISTINDO: sem arma. Ela saía na frente do painel (na
     pausa e na morte), e o espectador flutuava com uma pistola na mão. */
  if (XRUI.aberto || (window.__BR_debug && window.__BR_debug.S && window.__BR_debug.S.phase === 'SPECT')) weaponRoot.visible = false;
  Avisos.update();
  const noVeiculo = Veiculos.meu();   // a vida dele, na linha do item (js/xr/xrhud.js linhaDoVeiculo): repintada só quando muda
  if (noVeiculo) XRHud.itemPego(linhaDoVeiculo(Veiculos.TIPOS[noVeiculo.tipo].nome, noVeiculo.vida, noVeiculo.vidaMax), 1000);
  XRHud.update({
    arma: weaponRoot, pulso: XR.punho('left') || XR.mao('left'),
    cabeca: camera.getWorldPosition(_xrCabeca),
    /* o aviso central mora no espaço do RIG e persegue a cabeça amortecido:
       precisa dos dois e do passo de tempo (ver o cabeçalho de js/xr/xrhud.js) */
    rig: XR.rig, camera, dt, letreiro: letreiroXR, barraChefe: barraDoChefe(),
  });
}

/* PRIMEIROS PASSOS (js/primeirospassos.js): um por vez, e só avança quando o
   jogador faz. O dono: "o onboarding do jogo é muito confuso" — e, antes, "cadê
   o botão de mira? como eu corro?". Aqui fica só a leitura do jogo. */
let alvoMissao = null;   // onde a missão está (a estrela do radar); null = sem lugar
const objetivoDoMorro = criarObjetivoDoMorro();
function mirarMissao() {
  if (player.dead) return;   // morto não está em lugar nenhum: atrás da tela de morte fica o que ele fazia
  const solo = !window.__BR_active && !window.__MP_active;
  const m = solo ? objetivoDoMorro({ eu: player.pos, dentro: !!placarDoMorro, alarme: Morro.alarme.ligado, morro: Morro, chefe: Chefe, casa: Structures.favela.montada.chefe }) : null;
  Missions.noMorro = m;
  if (m || !solo) { alvoMissao = m && m.alvo; return; }
  alvoMissao = Missions.alvo || alvoDaMissao(Missions.idx, {
    eu: player.pos, inimigos: Missions.idx ? [] : Enemies.list.filter(e => e.alive).map(e => e.group.position),
    bases: Structures.baseSites, torre: Structures.heliSpot, colosso: Boss.pos(), visitante: Alien.pos(),
  }, alvoMissao);
}
const _passo = { plataforma: 'pc', modo: null };
function lerPassos(plataforma, modo) {
  const e = _passo, D = window.__BR_debug, br = modo === 'br', bh = $('brHint');
  e.plataforma = plataforma; e.modo = modo;
  e.ativo = !player.dead && !state.driving && !state.flying && !state.cinematic && !window.__BR_freeze && !XRUI.aberto;
  // levando tiro, ou com a dica da partida na tela: a do tutorial espera
  e.ocupado = state.gameTime - player.lastDamageT < 3
    || (plataforma !== 'quest' && !!bh && bh.style.display === 'block');
  e.combate = !br && (Morro.alarme.ligado || Chefe.acordado());   // assaltando o morro ninguém lê lição
  e.x = player.pos.x; e.z = player.pos.z; e.velY = player.vel.y; e.noChao = player.onGround;
  e.vel = Math.hypot(player.vel.x, player.vel.z); e.velCorrer = XRAndar.correr;
  e.yaw = _eulerVista.setFromQuaternion(vistaMundo(), 'YXZ').y; e.giro = XR.giro.yaw; e.giroLigado = XR.giro.prefs.modo !== 'desligado';
  e.agachado = player.crouchT; e.mira = adsT;
  e.arma = arsenal.indexOf(gun); e.armas = arsenal.reduce((n, w) => n + (w.locked ? 0 : 1), 0);
  e.corpoACorpo = !!gun.melee; e.pente = gun.mag; e.penteMax = gun.magSize; e.reserva = gun.reserve;
  e.recarregando = !!gun.reloading; e.tiroSeco = gun.mag === 0 && gun.lastShot === state.gameTime;
  e.baus = br ? D.bausMeus : 0;   // só os que EU abri, contados no "sim" do servidor
  e.gas = br && !!D.S.plan && D.S.plan.gas !== 'off'; e.gasInverso = e.gas && D.S.plan.gas === 'inversa';
  if (plataforma === 'quest') {   // o que as dicas de ocasião perguntam
    e.vida = player.health / player.maxHealth; e.kits = inventory.medkits; e.granadas = inventory.nades; e.carne = inventory.meat;
    e.miras = WeaponRig.miras(gun); e.miraId = (WeaponRig.activeSight(gun) || {}).id;
    e.duasMaos = XRArma.duasMaos(); e.penteNaMao = XRArma.recarga().penteNaMao;
    e.porCartucho = !!gun.parts.pump; e.pusCartucho = !!XRArma.cartuchoEventos();
    e.inimigoDist = Infinity;
    for (const o of br ? window.__MP_remotePlayers || [] : Enemies.list)
      if (o.alive) e.inimigoDist = Math.min(e.inimigoDist, o.group.position.distanceTo(player.pos));
  }
  e.missao = br ? '' : Missions.texto;
  e.missaoDist = alvoMissao ? Math.hypot(alvoMissao.x - e.x, alvoMissao.z - e.z) : 0;
  return e;
}
const _armazem = (() => { try { return window.localStorage; } catch { return null; } })();
const Passos = criarPrimeirosPassos({
  ler: lerPassos, vr: { mensagem: (t, ms) => XRHud.mensagem(t, ms, { dica: true }), calarDica: XRHud.calarDica },
  tecla: id => describeCode(loadBindings(_armazem)[id]),
  teclaLivre: code => !Object.values(loadBindings(_armazem)).includes(code),
  aoFazer: () => { SFX.uiClick(); if (XR.presenting) XRTato.emitir('ui-toque', { mao: 'right' }); },
  armazem: _armazem,
});
/* Na partida online só depois do POUSO: na nave e na queda quem fala é o
   br-game.js (saltar, abrir o paraquedas). */
function passosDoQuadro() {
  const D = window.__BR_debug;
  const modo = window.__BR_active ? (D && D.S.phase === 'PLAY' ? 'br' : null) : window.__MP_active ? null : 'solo';
  Passos.quadro(aparelhoEmUso(), modo);
}

function startGame(trusted) {
  if (state.started) return;
  SFX.init(); SFX.resume(); SFX.musicStart(); SFX.setVolumes();
  // flash de "entrando no jogo": elemento à parte, porque o #overlay some
  // SÍNCRONO no setPaused (contrato coberto por test/gameplay.test.js).
  // launch() também para a trilha do menu.
  MenuUI.launch();
  // devolve o relógio e a agenda de clima que o menu travava no golden hour
  // (o clarão do launch cobre a virada). No BR o skySync assume no frame seguinte.
  Env.tod = GAME_TOD;
  Env.weather = null;
  // ...e devolve o FOV. O passeio do menu escreve camera.fov direto
  // (js/menuscene.js), mas o dono do FOV em jogo é `fovCur`: applyFpsCamera só
  // reescreve a câmera quando o alvo se AFASTA dele, e no spawn os dois valem
  // 75 — a atribuição nunca acontecia e a partida herdava o FOV do último
  // plano do menu (~48°) até o primeiro ADS/sprint. csmDirty porque as
  // cascatas de sombra são dimensionadas pelo frustum.
  camera.fov = fovCur;
  camera.updateProjectionMatrix();
  csmDirty = true;
  state.started = true;
  ligarOnboardingSeForCaso();
  updateHealthHUD(); updateAmmoHUD(); updateInvHUD(); updateSlotsHUD(); updateArmorHUD();
  // banner de boas-vindas é do modo solo; no BR o lobby já anuncia a partida
  setTimeout(() => { if (!window.__BR_active) showBanner('CALL OF AI<small>siga as missões · cuidado com a noite</small>', 5200); }, 700);
  // quem já fez os passos ainda precisa ouvir a missão: no headset o painel dela não existe
  if (XR.presenting && !window.__MP_active && !window.__BR_active && !Passos.falta('quest', 'solo'))
    setTimeout(() => { if (XR.presenting && state.started) Missions.dizer(); }, 1500);
  setPaused(false);
  /* CELULAR NUNCA TRAVA O PONTEIRO: não existe pointer lock em toque, e pedir
     dispara o `pointerlockerror`. `lockFailed = true` entra no modo degradado
     que já existe (game.js:1135-1138 não pausa no unlock, e o handler de erro
     em 2606 é o mesmo caminho) — reuso, não caminho novo. */
  if (trusted && !Touch.enabled) {
    try { controls.lock(); } catch (err) { state.lockFailed = true; }
  } else {
    state.lockFailed = true;
  }
  /* CELULAR: o toque em COMEÇAR é a ÚNICA janela em que o navegador aceita
     fullscreen — e sem fullscreen ele recusa travar a orientação. Travar em
     paisagem aqui é o que impede o aparelho de auto-rotacionar no meio do
     tiroteio. Rejeição é caso NORMAL (iOS Safari não implementa): quem cobre
     esse caso é o botão "JOGAR ASSIM" do #rotateGate. */
  if (trusted && Touch.enabled) Orient.attempt(true);
}
/* ================================================================
   MENU — UMA SUPERFÍCIE SÓ.

   O #overlay é a ÚNICA tela cheia de menu do jogo. Dentro do #panel há
   UM painel por vez: nenhum, 'mp' (lobby do BR) ou 'settings'. O lobby
   deixou de ser uma camada `position: fixed` por cima de tudo, e o
   #settings deixou de ser MOVIDO pra dentro dele — os dois são irmãos
   e ninguém reparenta ninguém, então nenhum innerHTML do lobby pode
   destruir as configurações do jogo (era acidente esperando acontecer,
   protegido só por convenção).

   MENU.mostrar()/esconder() existem porque telas de FIM DE PARTIDA
   (eliminação, resultado) precisam aparecer por cima de um jogo em
   andamento. Menu na tela = PAUSA, sempre: é isso que mantém
   `state.paused`, o #overlay e os controles de toque em sincronia. Em
   BR a pausa não congela nada — o painel avisa (ver paintMenu).
   ================================================================ */
const MENU = {
  painel: null,      // null | 'mp' | 'settings'
  _volta: null,      // pra onde o VOLTAR do painel atual retorna
  _pausaNossa: false, // a pausa em curso foi pedida por MENU.mostrar()
  _pinta() {
    const mp = $('mpPanel'), st = $('settings');
    if (mp) mp.hidden = MENU.painel !== 'mp';
    if (st) st.classList.toggle('open', MENU.painel === 'settings');
    const bm = $('btnMulti'), bs = $('btnSettings');
    if (bm) bm.setAttribute('aria-expanded', String(MENU.painel === 'mp'));
    if (bs) bs.setAttribute('aria-expanded', String(MENU.painel === 'settings'));
    paintMenu();
  },
  open(nome, volta) { MENU.painel = nome; MENU._volta = volta || null; MENU._pinta(); },
  close() { MENU.painel = null; MENU._volta = null; MENU._pinta(); },
  voltar() { const v = MENU._volta; MENU._volta = null; if (v) MENU.open(v); else MENU.close(); },
  mostrar() { // traz o menu pra frente de uma partida em andamento
    if (!state.started || state.paused) return false;
    MENU._pausaNossa = true;
    setPaused(true);
    // a tela de morte do SOLO recusa ceder a frente (ver Morte): sem esta
    // verificação MENU._pausaNossa ficaria mentindo que existe pausa nossa
    if (!state.paused) { MENU._pausaNossa = false; return false; }
    return true;
  },
  esconder() { // ...e devolve a tela — só se a pausa tiver sido NOSSA
    if (!MENU._pausaNossa) return false;
    MENU._pausaNossa = false;
    if (state.started && state.paused) setPaused(false);
    return true;
  },
};

/* ================================================================
   REINÍCIO DE PARTIDA — "JOGAR DE NOVO" reinicia a PARTIDA, não o MUNDO.

   O que o `location.reload()` da morte solo fazia de graça era jogar o
   processo inteiro fora. O preço era baixar de novo ~15 MB de GLB a cada
   morte — no celular, a diferença entre jogar e desistir.

   REGENERAR O MUNDO ESTÁ FORA DE COGITAÇÃO: a ordem de consumo do
   `Math.random` seedado é contrato (CLAUDE.md). O worldgen roda uma vez,
   no carregamento do módulo, e qualquer coisa que consumisse o stream de
   novo mudaria o layout E quebraria a reconstrução que bots/servidor
   fazem a partir da mesma seed. Por isso o reinício é RESTAURAÇÃO DE
   INSTANTÂNEO: `capturarInicio()` guarda, no fim do boot, o estado que um
   reload com a mesma seed reproduziria, e o reinício copia de volta.
   Consumo de `rand` no reinício: ZERO — e há teste medindo
   (test/morte-sem-reload).

   O QUE NÃO VOLTA (não é esquecimento, é escolha — ver o relatório):
   · `state.gameTime` segue correndo. Zerar o relógio jogaria pro futuro
     todos os prazos já agendados em tempo absoluto (nextVolley do boss,
     nextBurst do inimigo, lastShot da arma) e eles nunca venceriam.
   · Armas destrancadas por exploração CONTINUAM destrancadas. Re-trancar
     sem reabrir baús/segredos deixaria a arma inalcançável pra sempre.
   · Baús já abertos, segredos já achados, cidade destruída, partículas de
     FX e a trilha sonora seguem como estão.
   · Esqueletos: os vivos voltam com vida cheia; os mortos voltam pelo
     respawn do próprio módulo (o spawn deles consome o rand seedado).
   ================================================================ */
let __inicio = null;
const _xyz = o => [o.x, o.y, o.z];
// cópia rasa só dos campos escalares: estado de boss/alien é objeto plano
const _planos = o => {
  const c = {};
  for (const k in o) { const v = o[k]; if (v === null || typeof v !== 'object' && typeof v !== 'function') c[k] = v; }
  return c;
};
function capturarInicio() {
  __inicio = {
    player: _planos(player), playerPos: _xyz(player.pos),
    inventory: { ...inventory },
    arsenal: arsenal.map(w => ({ mag: w.mag, reserve: w.reserve })),
    missao: Missions.idx, mflags: { ...MFlags },
    tod: GAME_TOD,
    enemies: Enemies.list.map(e => ({
      alive: e.alive, health: e.health, fsm: e.fsm, yaw: e.yaw, wpIdx: e.wpIdx,
      home: { x: e.home.x, z: e.home.z },
      waypoints: e.waypoints.map(w => ({ x: w.x, z: w.z })),
      pos: _xyz(e.group.position), escala: e.group.scale.y,
    })),
    animals: Animals.list.map(a => ({
      alive: a.alive, enabled: a.enabled, hp: a.hp, yaw: a.yaw, pos: _xyz(a.group.position),
    })),
    veiculos: Car.vehicles.map(v => ({
      pos: _xyz(v.chassisBody.position),
      quat: [v.chassisBody.quaternion.x, v.chassisBody.quaternion.y, v.chassisBody.quaternion.z, v.chassisBody.quaternion.w],
    })),
    heli: _xyz(Heli.group.position),
  };
}
function resetarPartida() {
  if (!__inicio) return false;
  const I = __inicio;
  /* fora de veículo ANTES de tudo: sair reposiciona o player e mexe no HUD */
  if (state.driving || state.flying) tryToggleCar(true);

  /* ---- jogador ---- */
  Object.assign(player, I.player);
  player.pos.set(I.playerPos[0], I.playerPos[1], I.playerPos[2]);
  player.vel.set(0, 0, 0);
  player.lastDamageCause = null;
  player.lastDamageT = -99;
  setTimeScale(1);
  recoil.pitch = recoil.pitchVel = recoil.yaw = recoil.yawVel = 0;
  recoil.applied = recoil.appliedYaw = recoil.kickZ = recoil.kickRot = 0;
  flashT = 0; dmgDirT = 0; healAnimT = 0;

  /* ---- entrada (dedo/tecla presos não sobrevivem ao reinício) ---- */
  soltarEntrada();
  mouse.swayX = mouse.swayY = 0;

  /* ---- pontuação, inventário, arsenal ---- */
  score = 0; kills = 0;
  Object.assign(inventory, I.inventory);
  for (let i = 0; i < arsenal.length; i++) {
    const w = arsenal[i], s = I.arsenal[i];
    if (!s) continue;
    w.mag = s.mag; w.reserve = s.reserve;
    w.reloading = false; w.lastShot = -99;
    // `locked` de propósito FORA daqui: ver o cabeçalho deste bloco
  }
  switchWeapon(0);
  switchAnim = 1; Gatilho.soltar();

  /* ---- inimigos e bichos ---- */
  if (Eventos) Eventos.recomecar();   // antes: solta os soldados emprestados e tira os caminhões da frota
  for (let i = 0; i < Enemies.list.length; i++) {
    const e = Enemies.list[i], s = I.enemies[i];
    if (!s) break;
    e.alive = s.alive; e.health = s.health; e.fsm = s.fsm; e.yaw = s.yaw; e.wpIdx = s.wpIdx;
    e.home = { x: s.home.x, z: s.home.z };
    e.waypoints = s.waypoints.map(w => ({ x: w.x, z: w.z }));
    e.deadT = 0; e.respawnT = 0; e.flinchT = 0; e.losT = 0; e.alertT = 0;
    e.burstLeft = 0; e.nextShot = 0; e.flashT = 0;
    e.ragVel.set(0, 0, 0);
    e.group.position.set(s.pos[0], s.pos[1], s.pos[2]);
    e.group.rotation.set(0, s.yaw, 0);
    e.group.scale.setScalar(s.escala);
  }
  for (let i = 0; i < Animals.list.length; i++) {
    const a = Animals.list[i], s = I.animals[i];
    if (!s) break;
    a.alive = s.alive; a.enabled = s.enabled; a.hp = s.hp; a.yaw = s.yaw;
    a.group.position.set(s.pos[0], s.pos[1], s.pos[2]);
    a.group.visible = s.alive;
  }
  // memória, golpe, casa e corpo na tela: cada módulo repõe o que é dele, sem gastar o sorteio semeado
  Animals.recomecar(); AvisoBorda.recomecar();
  Enemies.recomecar(); Morro.recomecar(); Chefe.recomecar(); Skeletons.recomecar(); Night.recomecar(); Boss.recomecar(); Alien.recomecar(); Civis.recomecar(); Patrulha.recomecar(); Procurado.recomecar();
  Interact.recomecar(); VoltaDaPista.recomecar();
  GuardasDaTorre.recomecar();
  Atropelar.recomecar(); Racha.recomecar(); Manobras.recomecar(); Barro.recomecar(); Transito.recomecar(); Guincho.recomecar(); Confronto.recomecar();
  if (Posto) Posto.recomecar();
  if (Frentista) Frentista.recomecar();
  if (Quebra) Quebra.recomecar();
  if (Oficina) Oficina.recomecar();
  if (Lanchonete) Lanchonete.recomecar();
  if (Luneta) Luneta.recomecar();
  if (Frete) Frete.recomecar();
  if (Carona) Carona.recomecar();
  if (Camas) Camas.recomecar();

  /* ---- missões ---- */
  Object.assign(MFlags, I.mflags);
  Missions.idx = I.missao;

  /* ---- projéteis e loot ---- */
  Grenades.clear();
  Rockets.clear();
  Pickups.recomecar();

  /* ---- veículos (posição E sono do Cannon) ---- */
  Veiculos.restaurar(); // os que explodiram voltam inteiros, na vaga de antes
  for (let i = 0; i < Car.vehicles.length; i++) {
    const v = Car.vehicles[i], s = I.veiculos[i];
    if (!s) break;
    const b = v.chassisBody;
    b.position.set(s.pos[0], s.pos[1], s.pos[2]);
    b.quaternion.set(s.quat[0], s.quat[1], s.quat[2], s.quat[3]);
    b.velocity.set(0, 0, 0);
    b.angularVelocity.set(0, 0, 0);
    b.force.set(0, 0, 0);
    b.torque.set(0, 0, 0);
    Car.wake(v);
  }
  Estrago.recomecar();   // a vida voltou: a lataria também, já no menu (o quadro dele não refaz o estrago)
  Heli.group.position.set(I.heli[0], I.heli[1], I.heli[2]);

  /* ---- relógio e clima: mesma devolução que o startGame faz ---- */
  Env.tod = I.tod;
  Env.weather = null;

  /* ---- HUD ---- */
  updateHealthHUD(); updateArmorHUD(); updateAmmoHUD(); updateInvHUD(); updateSlotsHUD();
  addScore(0); // repinta pontos/abates zerados
  ui.killfeed.innerHTML = '';
  Avisos.limpar(); Tela.limpar();
  ui.invPanel.classList.remove('open');
  ui.dmgDir.style.opacity = '0';
  return true;
}
/* JOGAR DE NOVO. Devolve `false` (e não faz NADA) quando a partida é do
   servidor: em BR o estado é autoritativo lá, e um reinício local seria cura,
   reaparecimento e zeragem de cooldown de graça no meio de um tiroteio. Os
   botões nem chegam a aparecer online (index.html, #deathBtns nasce hidden) —
   isto aqui é a segunda tranca, a que vale pra QA, console e caminho novo. */
function restartMatch() {
  if (window.__MP_active || window.__BR_active) {
    console.warn('[morte] JOGAR DE NOVO é do modo solo — em partida online o estado é do servidor');
    return false;
  }
  if (!resetarPartida()) return false;
  Morte.esconder();
  state.started = true;
  ligarOnboardingSeForCaso();
  setPaused(false);
  return true;
}
function voltarAoMenu() {
  resetarPartida();
  Morte.esconder();
  state.started = false;
  MENU.close();
  setPaused(true);
  try { controls.unlock(); } catch (e) {}
}

/* ---- menu: botões + painéis ---- */
function jogarDeNovo(e) {
  if (!restartMatch()) return;
  // celular nunca trava o ponteiro (ver startGame); no desktop o clique é a
  // janela em que o navegador aceita o pedido de lock
  if (e.isTrusted && !Touch.enabled) {
    try { controls.lock(); } catch (err) { state.lockFailed = true; }
  }
}
$('btnRetry').addEventListener('click', e => { e.stopPropagation(); jogarDeNovo(e); });
$('btnAssistir').addEventListener('click', e => { e.stopPropagation(); if (window.__BR_assistir) window.__BR_assistir(); });
$('btnDeathMenu').addEventListener('click', e => { e.stopPropagation(); voltarAoMenu(); });
/* ENTER/ESPAÇO nos botões da morte. A navegação por teclado do menu
   (js/menuscene.js) tem escopo no #panel e só vale com o #overlay na tela —
   e aqui o #overlay está FORA, de propósito. Sem isto os botões seriam
   focáveis e mudos pra quem joga no teclado. */
ui.deathScreen.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const b = e.target && e.target.closest ? e.target.closest('.mbtn') : null;
  if (!b) return;
  e.preventDefault();
  e.stopPropagation(); // o mesmo aperto não troca de assistido nem abre a conversa
  b.click();
});
/* ================================================================
   SOLO E SALA ONLINE — UM DE CADA VEZ, E A TROCA É REVERSÍVEL.

   O SOLO ficava travado enquanto a sala estivesse de pé. Em produção o
   servidor está SEMPRE no ar: o botão nunca era clicável e o menu tinha um
   botão morto. Agora SOLO vale sempre — e entrar nele é SAIR DA SALA de
   verdade, fechando o socket.

   POR QUE FECHAR O SOCKET (e não "marcar como não-listado" no servidor):
   · o servidor já tem UM caminho, testado, pra "este jogador foi embora": o
     `disconnect` tira do `players`, libera o posto de anfitrião, devolve os
     carros, recalcula a vitória e reemite o roster. Nada de evento novo,
     nada de identidade nova, nenhuma superfície de autoridade a mais.
   · a alternativa exigiria um evento novo que APAGA alguém do roster
     MANTENDO a conexão — que é exatamente o fantasma: invisível pros
     outros e ainda recebendo `playerUpdate` de todo mundo (wallhack de
     graça). O caminho descartado era o inseguro, não o mais trabalhoso.

   RECUSAR EM PARTIDA é a segunda tranca: sumir do roster no meio de um
   tiroteio não pode ser um botão do menu. Fechar a aba continua possível — e
   o servidor trata os dois casos igual: quem sai PERDE (alive=false +
   checkVictory), não fica invisível.
   ================================================================ */
function entrarEmSolo() {
  // partida em andamento (solo OU do servidor) não é hora de trocar de modo
  if (state.started) return false;
  MenuGate.soloChosen = true;
  window.__MP_soloOnly = true; // multiplayer-client.js lê pra não tomar a tela
  MenuGate.voltando = false;
  clearTimeout(__voltaTimer);
  if (__mpSocket) {
    /* `__MP_active` é do br-game.js e quer dizer "o desfecho da morte é do
       SERVIDOR". Deixá-lo ligado no solo esconderia os botões da tela de
       morte (#deathBtns nasce hidden) e faria o restartMatch recusar: o
       jogador morreria sem saída. Quem religa é a volta pra sala. */
    window.__MP_active = false;
    document.documentElement.classList.remove('brsala');   // missão e pontos são do solo
    try { __mpSocket.disconnect(); } catch (e) {}
  }
  paintMenu();
  return true;
}
/* VOLTAR PRA SALA sem recarregar a página. Só é seguro porque o mundo NÃO é
   regenerado: `voltarAoMenu()` restaura o instantâneo do boot (consumo de rand
   ZERO — a ordem do stream seedado é contrato) e o socket reconecta com a
   MESMA seed. Se a seed do servidor tiver mudado (partida nova rodou enquanto
   o jogador estava no solo), quem decide é o caminho que já existe: o handler
   de `init` recarrega a página — e o aviso do menu diz isso ANTES. */
function voltarParaSala() {
  if (!temSala()) return false;
  if (state.started) {
    /* SÓ O SOLO QUE ESTE MENU INICIOU pode ser abandonado daqui. `soloChosen`
       é levantado pelo entrarEmSolo, que já recusa com partida em andamento —
       logo `soloChosen && started` só existe em partida SOLO. Uma bandeira de
       solo vinda de fora (`__MP_soloOnly` por QA/console) com uma partida do
       SERVIDOR rodando viraria, sem isto, um reset local de graça: cura,
       reaparecimento no spawn e inventário cheio (é o mesmo motivo pelo qual
       o restartMatch recusa online). */
    if (!MenuGate.soloChosen) return false;
    voltarAoMenu(); // abandona o solo e devolve o mundo ao instantâneo do boot
  }
  MenuGate.soloChosen = false;
  window.__MP_soloOnly = false;
  /* DERIVADO, não guardado: o dono de `__MP_active` é o br-game.js, que só o
     liga dentro do mesmo `start()` que publica o `__MP_lobby`. Um instantâneo
     guardado no entrarEmSolo apagaria a si mesmo em dois cliques seguidos de
     SOLO e devolveria `false` pra uma sala viva. */
  window.__MP_active = !!window.__MP_lobby;
  MenuGate.voltando = true;
  clearTimeout(__voltaTimer);
  __voltaTimer = setTimeout(() => { // não deu: para de prometer e conta a verdade
    MenuGate.voltando = false;
    MenuGate.dropped = !(__mpSocket && __mpSocket.connected);
    paintMenu();
  }, 15000);
  try { if (!__mpSocket.connected) __mpSocket.connect(); } catch (e) {}
  if (__mpSocket.connected) chegouNaSala(); else paintMenu();
  return true;
}
function chegouNaSala() {
  MenuGate.voltando = false;
  document.documentElement.classList.toggle('brsala', !!window.__MP_lobby);
  clearTimeout(__voltaTimer);
  /* O lobby só existe depois que br-game.js carrega e boota. Quando o jogador
     escolhe solo ANTES disso, o multiplayer-client.js segue esperando (o poll
     deixou de ser cancelado de vez) e boota assim que __MP_soloOnly cai — e é
     o próprio boot que abre o lobby. Até lá o painel abre vazio, com o rótulo
     do botão contando que a volta está em curso. */
  if (window.__MP_lobby) window.__MP_lobby.show();
  else MENU.open('mp');
  paintMenu();
}
$('btnNew').addEventListener('click', e => {
  e.stopPropagation();
  if (podeRecomecar()) {
    const certeza = performance.now() < recomecaAte;
    recomecaAte = certeza ? 0 : performance.now() + 4000;
    if (certeza) jogarDeNovo(e); else { paintMenu(); setTimeout(paintMenu, 4050); }
    return;
  }
  if (state.started || soloPedido) return; // partida em andamento: SOLO não é saída (ver entrarEmSolo)
  if (window.__MP_lobby) window.__MP_lobby.lembrar(false);
  entrarEmSolo();
  MENU.close();
  pedirSolo(e.isTrusted);
});
$('btnMulti').addEventListener('click', e => {
  e.stopPropagation();
  if (soloPedido) return;   // o solo já foi pedido e entra em até 1 s
  if (emSolo()) { voltarParaSala(); return; }
  if (!salaNoAr()) return;
  /* redesenha o lobby ANTES de abrir: o painel pode estar com a tela de
     resultado da partida anterior. Sem BR carregado o painel abre vazio, e
     por isso o botão só destrava com salaNoAr(). */
  if (window.__MP_lobby) window.__MP_lobby.show();
  else MENU.open('mp');
});
$('btnDicas').addEventListener('click', e => { e.stopPropagation(); Passos.rever(); $('btnDicas').textContent = 'AS DICAS VOLTAM NA PRÓXIMA PARTIDA'; });
$('btnMpBack').addEventListener('click', e => { e.stopPropagation(); if (window.__MP_lobby) window.__MP_lobby.lembrar(false); MENU.close(); });
$('btnSettings').addEventListener('click', e => { e.stopPropagation(); MENU.open('settings'); });
$('btnBack').addEventListener('click', e => { e.stopPropagation(); MENU.voltar(); });
$('settings').addEventListener('click', e => e.stopPropagation());
$('mpPanel').addEventListener('click', e => e.stopPropagation());
{ // bindings das configurações (aplicam ao vivo + persistem)
  const sv = $('setVol'), sr = $('setRes'), ss = $('setShadow'), sb = $('setBloom'), sp = $('setPing');
  const sa = $('setAutoRes'), saa = $('setAA');
  sv.value = SETTINGS.vol * 100;
  sr.value = String(SETTINGS.res); ss.value = String(SETTINGS.shadow); sb.value = String(SETTINGS.bloom);
  sp.value = String(SETTINGS.ping === 0 ? 0 : 1);
  sa.value = String(+SETTINGS.autores === 0 ? 0 : 1);
  saa.value = String(+SETTINGS.aa === 0 ? 0 : 1);
  sv.oninput = () => { SETTINGS.vol = sv.value / 100; SFX.setVolumes(); persistSettings(); };
  sr.onchange = () => {
    SETTINGS.res = +sr.value;
    resScaler.setCeiling(pixelRatioCeiling());
    // escolha explícita do jogador vale AGORA: quem clica "Qualidade" quer
    // qualidade neste frame, não daqui a alguns degraus do controlador.
    resScaler.reset();
    applyPixelRatio(resScaler.scale); // renderer E composer: ver applyPixelRatio
    persistSettings();
  };
  sa.onchange = () => {
    SETTINGS.autores = +sa.value;
    if (SETTINGS.autores === 0) { resScaler.reset(); applyPixelRatio(resScaler.scale); }
    persistSettings();
  };
  ss.onchange = () => {
    const shadowsWereEnabled = renderer.shadowMap.enabled;
    SETTINGS.shadow = +ss.value;
    renderer.shadowMap.enabled = SETTINGS.shadow === 1;
    if (!shadowsWereEnabled && renderer.shadowMap.enabled) invalidateCsmShadows();
    csmMaterials.forEach(m => m.needsUpdate = true);
    prewarm.invalidate(); doMenuComVr = null; // needsUpdate relinka os programas: reaquecer
    persistSettings();
  };
  sb.onchange = () => { SETTINGS.bloom = +sb.value; bloomPass.enabled = SETTINGS.bloom === 1; persistSettings(); };
  saa.onchange = () => { SETTINGS.aa = +saa.value; smaaPass.enabled = SETTINGS.aa === 1; persistSettings(); };
  sp.onchange = () => { SETTINGS.ping = +sp.value; persistSettings(); };
  Touch.bindSettings(persistSettings); // seção "Controles de toque" (só no celular; no desktop é no-op)
}
/* DAQUI PRA FRENTE O MENU TEM DONO: os handlers existem, então os botões
   podem destravar. Antes deste ponto eles ficam com o motivo na etiqueta
   (index.html nasce com .disabled) em vez de aceitar clique que não faz nada. */
MenuGate.wired = true;
paintMenu();
/* Cede a vez ao navegador IMEDIATAMENTE depois de destravar o botão: até
   aqui o boot já fez praticamente tudo que pesa (terreno, grama,
   construções, criaturas, missões, câmeras — ver os bootFase() acima); o
   que falta é fiação de UI barata. Sem este `await`, o clique já valeria
   mas ninguém veria o botão destravar antes do módulo inteiro terminar
   (mesmo motivo do bootFase, só que aqui não muda etiqueta — só pinta). */
await cederVezNoBoot();

/* ---- botão de VR ----
   Só nasce se `isSessionSupported('immersive-vr')` disser sim (ou se for um
   headset que não consegue, e aí aparece desabilitado com o motivo). Num
   desktop comum some inteiro: ver a política em js/xr/xrbutton.js. */
{
  let xrSuportado = false;
  const pintarXr = () => xrBtn.apply(xrButtonState({
    env: XR.env, supported: xrSuportado, presenting: XR.presenting,
  }));
  const avisoXr = (txt, falhou = false) => {
    const e = document.getElementById('descVR');
    if (!e.dataset.texto) e.dataset.texto = e.textContent;
    e.textContent = txt || e.dataset.texto;
    e.classList.toggle('falhou', falhou);
    e.classList.toggle('falando', !!txt);
  };
  const xrBtn = createXrButton({
    parent: document.getElementById('menuBtns'),
    onClick: async () => {
      if (XR.presenting) { await XR.exit(); pintarXr(); return; }
      /* O navegador do Quest pergunta antes de abrir o VR, numa faixa fora da
         página. Quem não a visse apertava o botão e nada acontecia; e depois de
         uma recusa ele nega na hora, calado. O motivo era descartado aqui. */
      avisoXr('Abrindo o VR... Se o navegador perguntar, escolha PERMITIR.');
      const r = await XR.enter();
      /* Duas causas, dois consertos. Medido no Quest (23/12/2026): o navegador
         ficou preso achando que já estava em VR e recusava na hora, com a
         permissão CONCEDIDA; mandar mexer na permissão não resolvia nada. */
      const livre = !r.ok && await navigator.permissions.query({ name: 'xr' }).then(p => p.state === 'granted', () => false);
      avisoXr(r.ok ? '' : livre
        ? 'O navegador ficou preso e não abre o VR. Feche o navegador por completo, abra de novo e volte aqui.'
        : 'O navegador não abriu o VR. Libere a realidade virtual para este site no ícone ao lado do endereço, recarregue a página e tente de novo.', !r.ok);
      pintarXr();
    },
  });
  // a sessão também termina por fora (headset tirado, botão do sistema):
  // o texto do botão acompanha por este gancho, não por polling
  aoMudarSessaoXr = pintarXr;
  XR.isSupported().then(ok => { xrSuportado = ok; pintarXr(); });
}
ui.overlay.addEventListener('click', (e) => {
  // clique em QUALQUER controle do menu (inclusive o gatilho dos controles
  // recolhidos) é do menu, não "clicar na tela pra voltar ao jogo"
  if (e.target.closest('#menuBtns, #settings, #ctlBox, #mpPanel, .mbtn')) return;
  if (state.started && state.paused) { // clique (ou toque) retoma quando pausado
    SFX.resume();
    setPaused(false);
    // celular: retoma sem pedir pointer lock (ver startGame)
    if (e.isTrusted && !Touch.enabled) {
      try { controls.lock(); } catch (err) { state.lockFailed = true; }
    }
  }
});

window.addEventListener('resize', () => {
  // em sessão XR o tamanho do alvo é da sessão; a janela do navegador atrás
  // pode mudar à vontade que não é com a gente (ver applyPixelRatio)
  if (XR.presenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  // arrastar a janela pra outro monitor muda o devicePixelRatio e, com ele, o
  // teto; depois do setSize pra não realocar os render targets duas vezes
  if (resScaler.setCeiling(pixelRatioCeiling())) applyPixelRatio(resScaler.scale);
  csm.updateFrustums();
  invalidateCsmShadows();
});

/* clareiras de grama sob os veículos: refill no FIM do init — fillChunk
   consome o rand seedado e antes daqui deslocaria o layout do mundo */
ChaoLimpo.rocha = Volcano;
ChaoLimpo.lista.push(disco('disco voador', Alien.SITE.x, Alien.SITE.z, 6.9, 0.1));
Grass.refreshAll();

/* Canhão de Circo: criado DEPOIS de todo o worldgen — a geometria é feita em
   noSeed dentro do módulo, então nunca desloca o rand seedado do mundo. */
Cannon = createCannon({ scene, camera, player, SFX, FX, csmMat, heightAt, centerMsg, spot: Obstaculos.atracoes.canhao,
  vistaMundo,
  /* o puxão da carga não atravessa veículo: o CORPO dele (o mesmo círculo que
     empurra o jogador), inteiro, em chamas ou parado — o segmento da BALA não
     servia (veículo em chamas deixa de proteger) */
  caminhoLivre: (ax, ay, az, bx, _by, bz) => {
    const ux = bx - ax, uz = bz - az, L2 = ux * ux + uz * uz || 1;
    /* um círculo barra se o caminho CHEGA mais perto dele do que o raio — e
       mais perto do que o jogador já está: encostado num obstáculo que fica
       atrás, o puxão para longe dele era recusado (laudo cbfb44a) */
    const barra = (cx, cz, r) => {
      const k = Math.max(0, Math.min(1, ((cx - ax) * ux + (cz - az) * uz) / L2));
      const dMin = Math.hypot(cx - (ax + ux * k), cz - (az + uz * k));
      return dMin < r - 1e-3 && dMin < Math.hypot(cx - ax, cz - az) - 1e-3;
    };
    // o carro e o helicóptero pousado: a lataria que empurra o corpo (js/saida-veiculo.js, js/heli.js),
    // pela regra dos círculos — barra se o caminho entra MAIS FUNDO do que o
    // jogador já está (encostado com ele atrás, o puxão para longe acontece; com
    // ele na frente, atravessar era o caminho "que começa dentro": laudo 1ae1a81)
    const n = Math.max(1, Math.ceil(Math.sqrt(L2) / 0.15));
    const fundo = (x, z) => Math.max(Heli.profundidadeNaFuselagem(x, ay, z, player.radius), Veiculos.fundoNosCarros(x, ay, z, player.radius));
    const fundo0 = fundo(ax, az);
    for (let i = 1; i <= n; i++) {
      if (fundo(ax + ux * i / n, az + uz * i / n) > fundo0 + 1e-3) return false;
    }
    /* e pedra, árvore, cacto, barril, tenda: o mesmo círculo e a mesma faixa
       de altura do empurrão do corpo (updatePlayer) — o puxão atravessava
       (laudo ec918ab: 4 de 4 sementes com um deles ao alcance do canhão) */
    for (const o of obstaclesNear((ax + bx) / 2, (az + bz) / 2)) {
      if (o.corpo === false) continue;
      const topo = Number.isFinite(o.corpoAte) ? o.corpoAte : Number.isFinite(o.y1) ? o.y1 : heightAt(o.x, o.z) + 3.4;
      if (ay > topo + 1.7 || (Number.isFinite(o.y0) && ay + 1.7 < o.y0)) continue;
      if (barra(o.x, o.z, o.r + player.radius)) return false;
    }
    return true;
  } });

/* 5 atrações do mapa (cama elástica, campo de tiro, fogos, aros, xilofone):
   mesmo padrão do canhão — geometria em noSeed; os pontos saem da semente
   (Obstaculos.atracoes: construções + POIs), iguais no bot. */
MapToys = createMapToys({ scene, player, SFX, FX, csmMat, Structures, heightAt, CITY, centerMsg, showBanner, extraTargets, Car, Heli, state, atracoes: Obstaculos.atracoes });
Cannon.setAlvos(MapToys.rings.list);   // mirando uma argola, o voo vai para ela
/* as paredes das atrações (painel do campo de tiro, totem de fogos, carreta e
   rodas do canhão) nascem DEPOIS do laço que dá corpo CANNON às paredes no
   boot: sem o próprio corpo, o jogador e a bala paravam e o CARRO atravessava
   (laudo afb1ae8, §4.4). O carro bate até nas do canhão, que são só de bala
   para o jogador (ele entra no canhão). Não é urbano: não some com a cidade. */
for (const w of paredesDasAtracoes(Obstaculos.atracoes, heightAt)) {
  const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3((w.x1 - w.x0) / 2, (w.y1 - w.y0) / 2, (w.z1 - w.z0) / 2)) });
  b.position.set((w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2, (w.z0 + w.z1) / 2);
  b.userData = { category: 'rigid', sourceId: 'atracao', hardForVehicle: true };
  ehParede(b);
  b.updateAABB();
  world.addBody(b);
}

/* ATRAÇÕES EM CHÃO LIMPO. Canhão e atrações nascem DEPOIS do refill que
   abre as clareiras da grama, e nenhuma delas limpava o mato: com o layout
   novo (2a7dae6) o campo de tiro caiu no meio da grama — os discos sobem a
   ~0,8 m e a lâmina vai de 0,62 a 1,33 m, os alvos do minijogo ficavam
   escondidos (4611 de 4611 lâminas de pé sob ele). O estande leva raio maior:
   cobre a alavanca, a pista dos discos e a linha entre as duas. Refazer chunk
   não desloca o mundo (grass.js: `chunkRng` próprio). test/maptoys.test.js */
{
  const clareiras = [];
  for (const [nome, s] of Object.entries(MapToys.spots)) {
    if (s) clareiras.push({ x: s.x, z: s.z, r: nome === 'gallery' ? 8 : 4.5 });
  }
  if (Cannon.pos) clareiras.push({ x: Cannon.pos.x, z: Cannon.pos.z, r: 6 });
  grassClearings.push(...clareiras);
  Grass.refreshNear(clareiras);
}

/* Segredos: as 3 armas que nasciam trancadas sem fonte nenhuma no solo
   viram prêmio de exploração. Depende de MapToys (xilofone) e das torres
   subíveis, então vem por último; geometria em noSeed, como o resto. */
Secrets = createSecrets({ scene, player, SFX, FX, csmMat, Structures, heightAt, CITY,
  centerMsg, showBanner, calar: calarBanner, extraTargets, arsenal, unlockWeapon, state, MapToys, platforms,
  usar: () => { const n = Passos.controle('use', aparelhoEmUso()); return aparelhoEmUso() === 'pc' ? `[${n}]` : n; },
  /* props urbanos criados DEPOIS do laço de corpos do boot precisam do seu
     próprio corpo CANNON — sem ele o jogador e a bala param, mas o CARRO
     ATRAVESSA. updateAABB() é obrigatório: o CANNON calcula o AABB no
     construtor (na origem) e nunca mais. Registrado na cidade pra sumir
     junto no evento de destruição, como qualquer parede urbana. */
  addStaticBox(x, y, z, hx, hy, hz, sourceId) {
    const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)) });
    b.position.set(x, y, z);
    b.userData = { category: 'rigid', sourceId, hardForVehicle: true };
    ehParede(b);
    b.updateAABB();
    world.addBody(b);
    Structures.city.registerBody(b);
    return b;
  } });

/* EVENTOS DO SOLO (js/eventos.js decide, js/eventosdesenho.js desenha). Depois do
   worldgen e em noSeed. No multijogador ficam desligados: quem nasce, morre e
   entrega prêmio ali é decidido no aparelho de cada um. */
/* o que quebra: depois do mundo, com o sorteio próprio (js/quebraveis.js não toca o Math.random) */
Quebra = criarQuebraveis({ scene, Structures, csmMat, FX, SFX, groundAt, rayBlockedAt, camera: olhoMundo });
Rockets.aoPassar = Quebra.segmento;   // o foguete passa pelo vidro e o leva junto
noSeed(() => {
  Posto = criarPosto({ lugar: paradasDe(Estrada, heightAt).lugares.find(l => l.tipo === 'posto'), worldSeed: ((window.__MP_init && window.__MP_init.worldSeed) >>> 0) || 424242,
    Veiculos, Car, state, Pickups, getGrenades: () => Grenades, avisar: (msg, ms) => centerMsg(msg, ms), calar: calarBanner, solo: () => !window.__BR_active && !window.__MP_active, vetor: () => new THREE.Vector3(),
    malha: () => scene.getObjectByName('estruturas'), FX, som: () => SFX.pickup(), frentista: () => Frentista });
  Pecas = criarPecas({ pontos: () => score, cobrar: p => addScore(-p, false), buzinando: () => Buzina.tocando, avisar: (msg, ms, regra) => centerMsg(msg, ms, regra), som: () => SFX.pickup() });
  Oficina = criarOficina({ Pecas, pontos: () => score, lugar: paradasDe(Estrada, heightAt).lugares.find(l => l.tipo === 'oficina'), Veiculos, Car, state, quemProcura: () => Procurado, avisar: (msg, ms) => centerMsg(msg, ms), calar: calarBanner, banner: avisar,
    solo: () => !window.__BR_active && !window.__MP_active, FX, som: () => SFX.pickup(), vetor: () => new THREE.Vector3() });
  Lanchonete = criarLanchonete({ lugar: paradasDe(Estrada, heightAt).lugares.find(l => l.tipo === 'lanchonete'), player, state, atendente: () => Civis.list.find(c => c.L.atende === 'lanche'), avisar: (msg, ms) => centerMsg(msg, ms),
    solo: () => !window.__BR_active && !window.__MP_active, som: () => { SFX.eat(); healAnimT = 1; }, mostrar: mostrarLanche });
  Loja = criarLoja({ lugar: paradasDe(Estrada, heightAt).lugares.find(l => l.tipo === 'posto'), player, state, inventory, arma: () => gun, pontos: () => score, cobrar: p => addScore(-p, false), creditar: Pickups.creditar,
    vendedor: () => Civis.list.find(c => c.L.atende === 'loja'), avisar: (msg, ms) => centerMsg(msg, ms), solo: () => !window.__BR_active && !window.__MP_active, som: () => SFX.pickup() });
  Luneta = criarLuneta({ lugar: paradasDe(Estrada, heightAt).lugares.find(l => l.tipo === 'mirante'), state, baus: () => Structures.chestSpots, avisar: (msg, ms) => centerMsg(msg, ms),
    solo: () => !window.__BR_active && !window.__MP_active, som: () => SFX.pickup() });
  Frete = criarFrete({ lugares: Estrada.paradas.map((p, i) => ({ ...paradasDe(Estrada, heightAt).lugares[i], hx: p.hx, hz: p.hz })), Estrada, player, state, quem: () => Civis.list.find(c => c.L.frete),
    eventos: () => Car.atual.eventos, kmh: () => Car.speedKmh(), creditar: Pickups.creditar, avisar: (msg, ms) => centerMsg(msg, ms), banner: avisar, solo: () => !window.__BR_active && !window.__MP_active && !(Carona && Carona.viagem),
    som: { pegou: () => SFX.pickup(), quebrou: () => SFX.impacto(player.pos, 'madeira'), pagou: () => SFX.pickup() }, mostrar: mostrarFrete });
  const sono = Object.assign(document.createElement('div'), { id: 'sono' }); $('vignette').after(sono);
  Camas = criarCamas({ camas: paradasDe(Estrada, heightAt).lugares.flatMap(l => l.camas || []), Env, player, state, combate: diretorDe(player), tiro: lastShotInfo, avisar, solo: () => !window.__BR_active && !window.__MP_active,
    cortina: k => { sono.style.opacity = k; }, piscar: s => { if (XR.presenting) XR.conforto.piscar(s / 0.08); } });
  /* só as bombas do posto: o que quebra já passou pelo `aoExplodir` do Grenades, que é quem chama isto (pelo `__BR_splash`).
     Com o `Quebra.explosao` aqui também, a explosão de carro e a da bomba varriam os lugares duas vezes (custo e cacos em dobro) */
  Veiculos.aoExplodir = (p, raio, max, kind) => { Posto.explosao(p, raio, max, kind); };
  FrotaDeEvento = criarFrota({ Veiculos, CANNON, world });
  const _f = new THREE.Vector3(), feitas = paradasDe(Estrada, heightAt).lugares;
  Eventos = criarEventos({ player, state, Enemies, heightAt, slopeAt, WATER_LEVEL, Structures, obstaclesNear, retaNoRelevo, Estrada, atracoes: Object.values(Obstaculos.atracoes),
    lugares: Estrada.paradas.map((p, i) => ({ ...feitas[i], hx: p.hx, hz: p.hz })), Pickups, SFX, lastShotInfo, carros: Car.vehicles, semente: Date.now() >>> 0,
    avisar: showBanner, calar: calarBanner, addScore, frota: FrotaDeEvento, naPista: (x, z, tipo, q, cai) => VoltaDaPista.soltar(x, z, tipo, q, cai),
    /* o avião abatido (frente ARMAS): o estouro no chão é o de veículo, e a queda solta fumaça (partícula, nenhuma luz) */
    explodir: (p, kind) => Grenades.explode(p, kind), rastro: p => { const a = (_rastroV.k = (_rastroV.k || 0) + 2.39996); _rastroV.set(Math.cos(a) * 0.5, 1.2, Math.sin(a) * 0.5); FX.spawnParticle(p, _rastroV, 0x2f2c29, 1.1, 1.6, -1); },   // ângulo de ouro: sem Math.random
    frente: () => _f.set(0, 0, -1).applyQuaternion(vistaMundo()),
    aprendendo: () => Passos.falta(aparelhoEmUso(), 'solo'),   // o primeiro evento espera os primeiros passos
    /* canhão, multijogador e a hora da cidade cair (90 s de partida; ela é um evento por si) */
    ocupado: () => !!(window.__BR_active || window.__MP_active) || (Cannon && Cannon.state !== 'idle') || !!(Racha && Racha.fase) || !!(window.__CityDestruction && window.__CityDestruction.active)
      || (Structures.city.getState() === 'intact' && Eventos.diretor.relogio > 45 && Eventos.diretor.relogio < 104),
    emLuta: () => !Morro.dominado && (!!placarDoMorro || Morro.alarme.ligado || Chefe.acordado()),
    /* os da pista (js/eventosvolante.js): calados com a patrulha atrás ou no morro; e longe de civil e robô */
    procurado: () => Procurado.nivel > 0, emMissao: () => !!Missions.noMorro, gente: () => Civis.list.concat(Patrulha.robos),
    ferirJogador: dano => playerDamage(dano, null, { type: 'caminhao' }), meuCarro: () => (state.driving ? Car.atual : null) });   // o caminhão de evento que não parou a tempo (js/frentedocaminhao.js)
  EventosVista = criarDesenhoDosEventos({ scene, csmMat, cena: Eventos.cena, vista: olhoMundo,
    modelo: () => Car.vehicles.find(v => v.cfg.name === 'CAMINHÃO MILITAR' && v.modelStatus === 'ready') });
  prewarm.schedule(EventosVista.raiz); prewarm.schedule(EventosVista.malhas[1]); prewarm.schedule(Car.lanternas);
  Eventos.usarFormaDoAviao(EventosVista.formaDoAviao);   // a bala e o foguete param no avião desenhado
});
/* O DONO DO MORRO (js/chefe.js), na sala da mansão. Antes do instantâneo da partida, como
   os guardas: é ele que JOGAR DE NOVO devolve inteiro */
const Chefe = noSeed(() => criarChefe({ morro: Structures.favela.montada, Enemies, player, state, Structures, groundAt, lastShotInfo, scene, csmMat, SFX, FX, playerDamage, explodir: p => Grenades.explodeFx(p),
  heli: Heli.group.position, Pickups, arma: arsenal[0], ganhar, atualizarArmas: () => { updateSlotsHUD(); updateAmmoHUD(); }, MFlags, Bosses, barra: BarraChefe, avisar, setTimeScale, reforco: (n, onde) => Morro.reforco(n, onde), restam: () => Morro.restam, noHeadset: () => XR.presenting, ativo: () => !window.__BR_active && !window.__MP_active, semente: Date.now() >>> 0 }));
for (const m of Chefe.malhas) prewarm.schedule(m);
/* A GUARNIÇÃO DO MORRO DO VAGALUME (js/guarnicao.js): os postos vêm da planta, e cada um
   é um soldado de js/enemies.js. Só no solo. O baú da mansão abre com o morro limpo */
const Morro = noSeed(() => {
  const morro = Structures.favela.montada, rojao = criarRojao({ scene, SFX }), bau = morro.baus.find(b => b.chave === 'favela-chefe');
  prewarm.schedule(rojao.malha);
  const G = criarGuarnicao({ morro, Enemies, player, state, Car, Structures, groundAt, lastShotInfo, rojao, chefe: Chefe, dentro: heightAt.favela.dentro, semente: Date.now() >>> 0,
    heli: Heli.group.position, voo: () => Heli.group.position.y - heightAt(Heli.group.position.x, Heli.group.position.z), addScore,
    avisar, placar: txt => { placarDoMorro = txt; const el = $('morroInfo'); if (el) { el.textContent = txt; el.hidden = !txt; } },
    ativo: () => !window.__BR_active && !window.__MP_active });
  const s = Structures.chestSpots.find(s => Math.hypot(s.x - bau.x, s.z - bau.z) < 2); let n = -1, porque = '';
  s.trancado = () => { if (G.dominado) return ''; if (n !== G.restam) { n = G.restam; porque = `BAÚ TRANCADO · FALTAM ${n}`; } return porque; };
  s.saque = () => saqueDaMansao({ arsenal, inventory });
  return Object.assign(G, { bau: s });
});
/* OS GUARDAS DA TORRE NEXUS (js/guardasdatorre.js): os andares 5, 7 e 9 e o terraço da bazuca. Só no solo */
const GuardasDaTorre = noSeed(() => criarGuardasDaTorre({ Enemies, Structures, player, ativo: () => !window.__BR_active && !window.__MP_active, semente: Date.now() >>> 0 }));
/* os postos deles se escolhem aqui, com o menu na tela, uma fileira por vez (js/aospoucos.js): no primeiro
   pensamento eram 30 a 105 ms num quadro, um guarda por quadro, no primeiro segundo e meio do solo num
   processador 4× mais lento. Sem sorteio do stream: o que o three criar lá dentro sai do PRNG do noSeed */
aosPoucos((function* () { while (!noSeed(() => GuardasDaTorre.adiantar())) yield; })());
/* A CIDADE VIVA (js/civis.js): gente comum pelo mapa. Quem abate civil vira PROCURADO
   (js/procurado.js) e a patrulha de robôs (js/patrulha.js) o caça. Só no solo, e antes do
   instantâneo da partida: os robôs guardados são soldados de js/enemies.js */
const soloSemSala = () => !window.__BR_active && !window.__MP_active;
const Procurado = criarProcurado({ avisar, ativo: soloSemSala, addScore });
const _vistaF = new THREE.Vector3();
const frenteDoJogador = () => olhoMundo.getWorldDirection(_vistaF);
const vistaDoJogador = criarVista({ olho: () => olhoMundo.position, frente: frenteDoJogador, livre: Enemies.visada });
const Civis = noSeed(() => criarCivis({ THREE, scene, csmMat, Structures, obstaclesNear, heightAt, groundAt, WATER_LEVEL, estrada: Estrada, player, state, Car, Enemies, lastShotInfo, buzinada,
  alvos: extraTargets, procurado: Procurado, ve: vistaDoJogador, addKillFeed, ativo: soloSemSala,
  lista: lugaresDosCivis({ lugares: paradasDe(Estrada, heightAt).lugares, morro: Structures.favela.montada, groundAt, heightAt, walls: Structures.walls, obstaculos: obstaclesNear, estrada: Estrada, WATER_LEVEL }).civis }));
assustaCivis = Civis.explodiu;
/* O TRÂNSITO (js/transito.js): os carros das paradas saem para rodar enquanto ninguém olha a vaga deles */
{
  Lampadas = criarLampadasVivas(THREE, scene, paradasDe(Estrada, heightAt).luzes);   // a luz das paradas em carro e gente
  const n = paradasDe(Estrada, heightAt).vagas.length, itens = new Map(), de = new THREE.Vector3(), ate = new THREE.Vector3();
  const vida = v => { let i = itens.get(v); if (!i) itens.set(v, i = Veiculos.itens.find(i => i.ref === v)); return i ? i.vida / i.vidaMax : 0; };
  /* mira acima do teto: pelo meio, a lataria do próprio carro taparia a reta e ele sumiria à vista.
     Com a névoa cheia (VIEW_DIST) não se vê; o campo é folgado, porque a vista vira num instante */
  const visto = (x, y, z) => {
    const o = olhoMundo.position, f = frenteDoJogador(), dx = x - o.x, dy = y - o.y, dz = z - o.z, d = Math.hypot(dx, dy, dz);
    if (d > CFG.VIEW_DIST) return false;
    if (d > 70 && (dx * f.x + dy * f.y + dz * f.z) / d < 0.2) return false;
    /* três retas, na largura do carro: com uma, um tronco no meio dizia que ninguém o via */
    de.copy(o);
    for (const k of [0, 2.4, -2.4]) if (Enemies.visada(de, ate.set(x - dz / d * k, y + 2, z + dx / d * k))) return true;
    return false;
  };
  const listas = [Civis.list, Enemies.list];
  Transito = criarTransito({ posto: vagaDaBomba(Estrada, paradasDe(Estrada, heightAt).lugares.find(l => l.tipo === 'posto').bombas),
    serve: () => !Posto.bombas.some(b => b.estourou) && !(Eventos && Eventos.atual && Eventos.atual.tipo === 'invasao' && Eventos.atual.lugar.tipo === 'posto'), Car, vagas: Car.vehicles.slice(-n), Estrada, heightAt, player, state, SFX, visto, gente: () => listas, vidaDe: vida, lastShotInfo,
    consertar: v => { const it = Veiculos.itens.find(i => i.ref === v); if (it && it.vida < it.vidaMax) Veiculos.aplicarVida(it.id, it.vidaMax); },
    comboio: () => (Eventos ? Eventos.cena.carros : []), barreira: () => (Eventos ? Eventos.cena.barreira : null), ocupada: () => !!Eventos && NA_PISTA.includes(Eventos.diretor.ativo), descer: (...a) => (Confronto ? Confronto.descer(...a) : Civis.descer(...a)), ativo: soloSemSala, molhado: () => (Env.weather === 'chuva' ? Env.weatherK : 0), semente: Date.now() >>> 0 });
  Racha = criarRacha({ Transito, Estrada, Car, player, state, buzinada, creditar: Pickups.creditar, avisar: centerMsg, banner: avisar, mostrar: mostrarRacha, solo: soloSemSala,
    som: { valendo: () => SFX.pickup(), ganhou: () => SFX.pickup() },
    pode: () => soloSemSala() && !state.cinematic && Procurado.nivel === 0 && !(Frete && Frete.carga) && !(Carona && (Carona.viagem || Carona.chama)) && !Missions.noMorro && !(Eventos && Eventos.diretor.ativo) });
  Carona = criarCarona({ lugares: Estrada.paradas.map((p, i) => ({ ...paradasDe(Estrada, heightAt).lugares[i], hx: p.hx, hz: p.hz })), Estrada, player, state, Civis, Car, manobras: () => (Manobras ? Manobras.feitas : 0),
    creditar: Pickups.creditar, avisar: (msg, ms) => centerMsg(msg, ms), banner: avisar, solo: soloSemSala, mostrar: mostrarCarona, som: { entrou: () => { const c = SFX.carro ? SFX.carro() : null; if (c) c.porta(true); }, pagou: () => SFX.pickup() },
    pode: () => !state.cinematic && Procurado.nivel === 0 && !(Frete && Frete.carga) && !(Racha && Racha.fase) && !Missions.noMorro });
  /* o pátio das paradas é asfalto na tela (js/estradadesenho.js), e o pneu lia a grama que havia embaixo: escorregava e levantava poeira. O terreiro das bases (`pintarTerreiros`) é terra */
  const patios = paradasDe(Estrada, heightAt).patios, terreiros = Obstaculos.pegadas.filter(q => q.terreiro);
  Car.pisos.ligar((x, z) => (patios.some(q => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) ? 'pista' : terreiros.some(q => distanciaDaPegada(q, x, z) < 2) ? 'terra' : null));
  Barro = criarBarro({ THREE, Car, state, lava: paradasDe(Estrada, heightAt).lugares.find(l => l.tipo === 'posto').lava, dentro: p => Posto.noLava(p), molhado: () => (Env.weather === 'chuva' ? Env.weatherK : 0),
    addScore: p => addScore(p, false), avisar: (msg, ms) => centerMsg(msg, ms), solo: soloSemSala, som: () => SFX.pickup() });
  Manobras = criarManobras({ Car, player, state, comboio: () => (Eventos ? Eventos.cena.carros : []), addScore: p => addScore(p, false), avisar: centerMsg, solo: soloSemSala, som: () => SFX.pickup(), molhado: () => (Env.weather === 'chuva' ? Env.weatherK : 0) });
  Guincho = criarGuincho({ Car, Heli, Veiculos, player, vagas: () => __inicio, visto, solo: soloSemSala, dirigindo: () => (state.driving ? Car.atual : null) });
}
/* adiante de quem anda é para onde ele anda; parado, para onde ele olha */
const rumoDoJogador = () => (Math.hypot(player.vel.x, player.vel.z) > 1 ? Math.atan2(player.vel.x, player.vel.z) : Math.atan2(frenteDoJogador().x, frenteDoJogador().z));
const Patrulha = criarPatrulha({ Enemies, procurado: Procurado, player, groundAt, heightAt, WATER_LEVEL, ve: vistaDoJogador, rumo: rumoDoJogador, reto: Enemies.reto,
  rua: (x, z) => !CityLayout.isCityFootprint(x, z) && !heightAt.favela.dentro(x, z, 2), diretor: diretorDe(player), ativo: soloSemSala });
/* O MOTORISTA QUE O JOGADOR FAZ PARAR (js/confronto.js): foge, se rende, xinga ou desce armado. O armado é um
   soldado guardado aqui, antes do instantâneo da partida, como os robôs da patrulha. Só no solo */
const _cfO = new THREE.Vector3(), _cfD = new THREE.Vector3(), _cfMira = { o: _cfO, d: _cfD };
Confronto = criarConfronto({ Enemies, Civis, Transito, Car, Veiculos, player, state, groundAt, ve: vistaDoJogador, lastShotInfo, avisar, addScore, Pickups, procurado: Procurado,
  diretor: diretorDe(player), SFX, FX, ativo: soloSemSala, semente: Date.now() >>> 0,
  mira: () => { miraOrigem(_cfO); miraDirecao(_cfD); return _cfMira; }, armado: () => !!gun && !gun.melee && !state.cinematic && (XR.presenting || adsT > 0.6) });
Veiculos.aoBala = Confronto.bala;
/* O FRENTISTA (js/frentista.js): o civil de uniforme das bombas. Atende quem para ao volante e o trânsito que abastece; só no solo */
Frentista = criarFrentista({ lugar: paradasDe(Estrada, heightAt).lugares.find(l => l.tipo === 'posto'), Civis, Car, state, player, Posto: () => Posto, Transito: () => Transito,
  serve: () => !!Posto && !Posto.bombas.some(b => b.estourou) && !(Eventos && Eventos.atual && Eventos.atual.tipo === 'invasao' && Eventos.atual.lugar.tipo === 'posto'),
  avisar: (msg, ms) => centerMsg(msg, ms), ativo: soloSemSala, som: () => SFX.pickup(),
  mira: () => { miraOrigem(_cfO); miraDirecao(_cfD); return _cfMira; }, armado: () => !!gun && !gun.melee && !state.cinematic && (XR.presenting || adsT > 0.6) });
/* o selo do procurado (index.html #procurado): só escreve no DOM quando muda */
let _seloAssin = -1;
function pintarProcurado() {
  const s = Procurado.selo(), assin = s ? s.nivel * 1e4 + s.resta * 2 + (s.busca ? 1 : 0) : 0;
  if (assin === _seloAssin) return;
  _seloAssin = assin;
  const el = $('procurado'); if (!el) return;
  el.hidden = !s;
  if (!s) return;
  el.dataset.nivel = String(s.nivel); el.classList.toggle('busca', s.busca);
  $('procuradoTempo').textContent = Math.floor(s.resta / 60) + ':' + String(s.resta % 60).padStart(2, '0');
}
/* itens na faixa, as sete paradas e a volta cronometrada: o que fazer dirigindo (só solo) */
const RECORDE_DA_VOLTA = 'callofai_volta';
const VoltaDaPista = criarVoltaDaPista({ Estrada, player, state, Pickups, avisar: showBanner, ocupada: () => Tela.ocupada() || Avisos.ocupada(), addScore, sorte: sorteador(Date.now() >>> 0),
  ativo: () => !window.__BR_active && !window.__MP_active,
  recorde: { ler: () => { try { return Number(localStorage.getItem(RECORDE_DA_VOLTA)) || 0; } catch { return 0; } },
    gravar: v => { try { localStorage.setItem(RECORDE_DA_VOLTA, v.toFixed(2)); } catch { /* sem armazenamento: vale a sessão */ } } } });

/* em VR, as peças pequenas do cenário saem em poucos comandos (js/lotecena.js) */
const LoteCena = createLoteCena({ scene, csmMat, emXR: () => XR.presenting, fora: () => [XR.rig] });
aquecerForaDaCena(Car.amostraDasLentes);   // o disco do farol compila no menu, também quando o modelo do carro chega depois dele

/* PRIMEIRO FRAME ANTECIPADO — daqui pra trás já rodou TODO o worldgen
   sensível à seed (terreno, grama, construções, criaturas, Canhão/atrações/
   segredos, que são noSeed — comentário do Canhão, js/cannon.js:28); daqui
   pra frente só fica o instantâneo da partida zero (só LEITURA) e fiação de
   UI/HUD/menu/VR que o jogador nunca vê atrás do painel do menu.

   Historicamente o primeiro `composer.render()` de verdade só rolava na
   ÚLTIMA linha do módulo (startLoop, lá embaixo) — um atraso puro no
   primeiro pixel (medido: ~2,4 s no desktop, scripts/vr-baseline.js) que
   não protegia coisa nenhuma, já que nada daquele resto é necessário pro
   tick() do MENU (ele só toca XR/MenuCam/Grass/Env/Car/Heli/Animals/FX/
   Amb/Water/Volcano — todos prontos aqui).

   `noSeedRender` é o MESMO truque do Canhão/torre (js/cannon.js:32,
   js/structures.js:247): troca `Math.random` por um gerador PRÓPRIO
   enquanto o frame roda e devolve o original no `finally`. Existe porque
   um `render()` de verdade pode linkar programa de sombra e criar
   `Material`/`Object3D` novo por baixo dos panos (three r185, sob demanda)
   — cada um gasta 4 números do stream. Isolar isso é seguro por
   CONSTRUÇÃO: não importa quantos objetos o three crie aqui dentro, o
   stream seedado sai do outro lado exatamente onde entrou. `rebucketTrees`
   roda ANTES pra esse frame já mostrar as árvores na posição/LOD certos
   (senão a InstancedMesh nasceria com matriz zerada até a chamada antiga
   lá embaixo). `startLoop()`, mais abaixo, só religa o loop CONTÍNUO — ver
   `__primeiroFrameFeito`. */
rebucketTrees(0, 0);
{
  let __bootRng = 0xB0075EED >>> 0;
  const noSeedRender = fn => {
    const R = Math.random;
    Math.random = () => (__bootRng = (__bootRng * 1664525 + 1013904223) >>> 0) / 4294967296;
    try { return fn(); } finally { Math.random = R; }
  };
  noSeedRender(() => tick());
  __primeiroFrameFeito = true;
}
await bootFase('afinando os últimos detalhes');

/* INSTANTÂNEO DA PARTIDA ZERO — aqui, e não antes: é o último ponto do boot
   em que nada foi jogado ainda. É este estado que "JOGAR DE NOVO" restaura, e
   é o mesmo que um reload com a mesma seed reproduziria. Só LÊ (nenhuma
   chamada de rand): a ordem de consumo do stream seedado fica intacta. */
capturarInicio();

/* hooks de depuração (inofensivos em produção) */
const __errors = [];
window.addEventListener('error', e => __errors.push(String(e.message)));
window.__game = {
  Tela, BarraChefe, Estrada, VoltaDaPista, Eventos, EventosVista, Morro, Chefe, state, player, Car, Heli, Veiculos, Enemies, arsenal, Boss, Alien, Bosses, criarGolem: () => criarGolem({ THREE, scene, heightAt, csmMat }), Grenades, Rockets, Pickups, Structures, Grass, LoteCena, VistaVeiculo, Volcano, Skeletons,
  inventory, keys, mouse, camera, Env, Missions, Interact, Animals, Night, MFlags, extraTargets, get Carona() { return Carona; }, Buzina, buzinada, Transito, Racha, Manobras, Barro, Estrago, get Loja() { return Loja; }, get Pecas() { return Pecas; }, Guincho, Lampadas, Civis, Patrulha, Procurado, Confronto, get Oficina() { return Oficina; }, get Lanchonete() { return Lanchonete; }, get Luneta() { return Luneta; }, get Frete() { return Frete; }, get Camas() { return Camas; },
  GuardasDaTorre, Posto, get Quebra() { return Quebra; }, get Frentista() { return Frentista; },
  /* QA: as árvores (posição, giro, escala, modelo) e as malhas que as desenham
     de perto — a âncora de test/malha-desenhada/arvores-colisor.js é o que se VÊ */
  treeSpots, get treeVariantMeshes() { return treeVariantMeshes; },
  get cactiMesh() { return cactiMesh; }, barrisQA,
  Corpo, Ima,   // js/corpo.js (também o br-game.js) e js/xr/xrima.js
  HitCore,      // a queda de dano do projétil do BR (br-game.js)
  XRArma, XRInterage, XRUI, XRHud, Avisos, XRTato, XRTaxa, XRAndar, XRGolpe, olhoMundo, avisoVR,
  /* QA + menu de VR: a preferência de empunhadura (`apertar`/`manter`) e os
     getters `mirando()`/`apoiando()`. Sem isto não há como um teste — nem o
     jogador — trocar o modo que a Xbox Accessibility Guideline 107 exige que
     seja trocável. */
  entradaXR,
  Passos,   // js/primeirospassos.js: rever(), pular(), falta(plataforma, modo)
  MenuGate, // QA: progresso honesto do boot (bootLabel/bootFases) e estado do portão do menu
  // QA: qual arma está na mão. `gun` é `let` de módulo, e sem isto não há como
  // verificar de fora que a troca de arma do headset chegou a trocar alguma coisa.
  get gunIndex() { return arsenal.indexOf(gun); },
  /* O YAW DA VISTA, NO MUNDO — fonte única para quem precisa saber "pra onde o
     jogador está olhando". Em XR `camera.quaternion` é a pose da cabeça
     RELATIVA AO RIG, e o giro artificial mora no rig: lê-lo direto dá erro de
     até 180°. Isso já custou o movimento invertido aqui dentro, e ainda estava
     vivo no br-game.js em três lugares — inclusive no `rotY` ENVIADO AO
     SERVIDOR, ou seja, os outros jogadores viam o avatar virado pro lado
     errado. Fora de XR a câmera é filha da cena e isto é idêntico ao que havia
     antes. */
  yawDaVista() { _eulerVista.setFromQuaternion(vistaMundo(), 'YXZ'); return _eulerVista.y; },
  /* QA: a mira REAL do jogo (a mesma que `fire()` usa). Sem isto não há como
     verificar de fora que o tiro sai da mão e não da cabeça. */
  /* QA: a boca do cano no mundo. Sem isto não há como medir de fora que o tiro
     sai do cano — e a distância entre origem do raio e cano é critério de
     aceite E risco de anti-cheat (o servidor valida alcance a partir dela). */
  canoMundo: () => muzzle.getWorldPosition(new THREE.Vector3()).toArray(),
  /* QA: para ONDE o cano aponta, no mundo. Referência INDEPENDENTE do código
     de mira, e é isso que a torna útil: `miraDoTiro()` devolve o vetor que o
     próprio disparo usou, então comparar o raio com ela é comparar uma reta
     consigo mesma — distância zero por álgebra, e o teste não pode falhar.
     Girando o eixo óptico o `miraNode` gira junto e a conta continua dando
     zero; o CANO não gira, porque ele é o modelo desenhado. Barril aponta
     para −Z (o +Z de `getWorldDirection` seria o coice). */
  direcaoDoCano: () => new THREE.Vector3(0, 0, -1)
    .applyQuaternion(muzzle.getWorldQuaternion(new THREE.Quaternion())).toArray(),
  /* a mesma coisa, congelada no instante do tiro: é esta que vale para medir
     alinhamento, porque a outra já viu o recuo */
  canoDoTiro: () => _canoDirDoTiro.toArray(),
  canoPosDoTiro: () => _canoPosDoTiro.toArray(),
  origemDoTiro: () => _origemDoTiro.toArray(),
  direcaoDoTiro: () => _direcaoDoTiro.toArray(),
  miraDoTiro: () => ({ origem: _miraOrigDoTiro.toArray(), direcao: _miraDirDoTiro.toArray() }),
  mira: () => ({
    origem: miraOrigem(new THREE.Vector3()).toArray(),
    direcao: miraDirecao(new THREE.Vector3()).toArray(),
    naMao: !!(XR.presenting && XR.mao('right')),
  }),
  /* QA: o minimapa. `ultimoYaw` é a única forma de medir, de fora, que ele
     gira com o giro artificial e não só com a cabeça. */
  get MiniMap() { return MiniMap; },
  get Cannon() { return Cannon; },
  get MapToys() { return MapToys; },
  get Secrets() { return Secrets; },
  buildChest: () => buildChest(csmMat), // QA: o modelo do baú
  /* baús da partida online e o que sai deles (js/bausdapartida.js), para o br-game.js */
  criarBausDaPartida: () => criarBausDaPartida({ scene, csmMat, groundAt, farol: Pickups.farol, emXR: () => XR.presenting }),
  criarSaque: () => criarSaque({ arsenal, inventory, player, armaNaMao: () => gun, equipar: switchWeapon }),
  WeaponModels, FpBody, WeaponRig, Climate, Cover,
  csmDebug: {
    hasMaterial: material => csmMaterials.includes(material),
    hasShader: material => csm.shaders.has(material),
    get materialCount() { return csmMaterials.length; },
    get shaderCount() { return csm.shaders.size; },
    get autoUpdateMask() { return csmShadowMask('autoUpdate'); },
    get scheduledUpdateMask() { return csmLastUpdateMask; },
    /* QA: o que o preset de sessão XR mexe. Sem isto não há como verificar de
       fora que sair do headset devolve a sombra ao monitor — e essa
       verificação já falhou uma vez por não existir. */
    get castShadow() { return csm.lights.map(l => l.castShadow); },
    get maxFar() { return csm.maxFar; },
    get sombras() { return csm.lights.map(l => l.shadow); },   // o viés em metros (js/sombra.js)
    get cfgMaxFar() { return CFG.CSM_MAX_FAR; },
  },
  switchWeapon, unlockWeapon, startGame, tryToggleCar,
  MENU,      // painéis do menu único (multiplayer-client.js e QA)
  Morte,     // tela de morte: dona da frente (z 200) — br-game.js e QA
  restartMatch, voltarAoMenu, // saídas da morte no SOLO (recusam em partida online)
  setPaused, // ÚNICO escritor de state.paused (QA/testes usam este caminho)
  soltarEntrada, // br-game.js: abrir o chat solta teclas, mouse e dedos (C10)
  isMobile: __mobile, // br-game.js pula o pointer lock com isto (script clássico)
  Touch,              // QA: núcleo do toque, elementos e estado do analógico
  Inventario,         // QA: a bandeja do celular e o painel do desktop
  AimAssist,          // QA: assistência de mira do toque (last = saída do último frame)
  Oclusao,            // QA: o que a tela desenha e a bala não conhece (estado(), prontoJa())
  Reticula,           // QA: retícula vermelha (last = motivo do último quadro; a medida é a cor da cruz)
  reticulaDoQuadro,   // QA/custo: a fiação da retícula de um quadro
  get adsT() { return adsT; }, // QA: quanto a mira (ADS) engatou — 0 quadril, 1 mirando
  Orient,             // QA: aviso de orientação (bloqueio, escape em retrato)
  controls,           // QA: pointerSpeed é o multiplicador de ADS do olhar
  MenuCam, // QA/captura: goTo('cidade'|'castelo'|'vulcao'|'carro')
  get gun() { return gun; },
  get fps() { return fpsVal; },
  perf,
  prewarm, noSeed, aquecerForaDaCena, // QA/BR: linkagem antecipada de shader (warm/schedule/entregar/flush/stats); a nave do BR
  renderQuality: {
    get scale() { return resScaler.scale; },
    get ceiling() { return resScaler.ceiling; },
    get stats() { return resScaler.stats; },
    get pixelRatio() { return renderer.getPixelRatio(); },
    // espelho interno do composer: precisa acompanhar o renderer (ver applyPixelRatio)
    get composerPixelRatio() { return composer._pixelRatio; },
    apply: applyPixelRatio,
    ceilingOf: pixelRatioCeiling,
  },
  perfHud,     // overlay de diagnóstico (F3 / ?perf=1) — hook de QA
  XR,          // porte pro headset: ambiente, sessão e rig (js/xr/)
  gpuTier: __tier, // o que o auto-tier decidiu no primeiro boot
  get errors() { return __errors; },
  tick, // passo manual do loop (testes/depuração): __game.tick(1/60)
  platforms, // hook de QA: plataformas/rampas pisáveis (andares e escada da torre)
  terrainMesh, // hook de QA: superfície visual p/ comparar com o heightfield físico
  heightAt, biomeAt, groundAt, obstaclesNear, addObstacle, // QA: obstáculo de corpo plantado num teste
  surfaceAt, slopeDegreesAt, geometricNormalAt, sampleAt, // superfície canônica (QA)
  forceStart() { startGame(false); },
  teleportToCar() {
    player.pos.set(Car.group.position.x + 3, heightAt(Car.group.position.x + 3, Car.group.position.z), Car.group.position.z);
  },
};

/* ?debugTerrain=1 — diagnóstico OPT-IN de superfície e veículo (leitura pura:
   não aceita estado de rede, não concede autoridade, sem log por frame). */
if (/[?&]debugTerrain=1/.test(location.search)) {
  const _dn = new THREE.Vector3();
  window.__terrainDebug = {
    at(x, z) {
      const su = surfaceAt(x, z);
      const from = new CANNON.Vec3(x, 150, z), to = new CANNON.Vec3(x, -40, z);
      const res = new CANNON.RaycastResult();
      world.raycastClosest(from, to, {}, res);
      terrainNormal(x, z, _dn);
      return {
        x, z,
        heightCanonica: su.height,
        heightCannon: res.hasHit ? res.hitPointWorld.y : null,
        cannonBody: res.hasHit && res.body.userData ? res.body.userData : null,
        groundAt: groundAt(x, z, 999),
        normalGeometrica: (() => { const n = geometricNormalAt(x, z, new THREE.Vector3()); return [n.x, n.y, n.z]; })(),
        normalSuave: [_dn.x, _dn.y, _dn.z],
        slopeDegrees: su.slopeDegrees,
        bioma: su.biomeId, pesos: su.biomeWeights,
        surfaceType: su.surfaceType, driveable: su.driveable,
        vegetationFactor: su.vegetationFactor, waterDepth: su.waterDepth,
        obstaculos: obstaclesNear(x, z),
      };
    },
    vehicle() {
      const v = Car.vehicle;
      if (!v) return null;
      const cb = Car.chassisBody;
      let chassisContacts = 0;
      for (const c of world.contacts) if (c.bi === cb || c.bj === cb) chassisContacts++;
      return {
        pos: [cb.position.x, cb.position.y, cb.position.z],
        vel: [cb.velocity.x, cb.velocity.y, cb.velocity.z],
        sleepState: cb.sleepState,
        chassisContacts,
        wheels: v.wheelInfos.map(w => ({
          hasHit: !!(w.raycastResult && w.raycastResult.hasHit),
          body: w.raycastResult && w.raycastResult.body
            ? (w.raycastResult.body.userData ? w.raycastResult.body.userData.sourceId : 'terreno') : null,
          point: w.raycastResult && w.raycastResult.hasHit
            ? [w.raycastResult.hitPointWorld.x, w.raycastResult.hitPointWorld.y, w.raycastResult.hitPointWorld.z] : null,
          suspensionLength: w.suspensionLength,
          force: w.suspensionForce,
          slip: w.sideImpulse,
          engineForce: w.engineForce,
        })),
      };
    },
  };
}

/* Hooks pequenos para playtest automatizado e acessibilidade por estado textual. */
window.advanceTime = ms => {
  const steps = Math.max(1, Math.round(Math.max(0, Number(ms) || 0) / (1000 / 60)));
  const golemDebug = window.__BR_debug && window.__BR_debug.golemDebug;
  const wasGolemManual = !!(golemDebug && golemDebug.manual);
  try {
    for (let i = 0; i < steps; i++) {
      tick(1 / 60);
      if (golemDebug) golemDebug.step(1 / 60);
    }
  } finally {
    if (golemDebug && !wasGolemManual) golemDebug.resume();
  }
};
window.render_game_to_text = () => {
  const br = window.__BR_debug;
  const castle = Structures.castle;
  const brGolem = br && br.boss;
  const golemPos = brGolem ? brGolem.group.position : br ? null : Boss.pos();
  const visibleCrates = br ? br.crates.filter(c => !c.opened)
    .sort((a, b) => Math.hypot(player.pos.x - a.x, player.pos.z - a.z) - Math.hypot(player.pos.x - b.x, player.pos.z - b.z))
    .slice(0, 8).map(c => ({ key: c.key, x: +c.x.toFixed(1), z: +c.z.toFixed(1) })) : [];
  return JSON.stringify({
    coordinates: 'origin=center; +x=east; +y=up; +z=south',
    mode: window.__BR_active ? (br ? br.S.phase : 'BR_LOADING') : (state.started ? (state.paused ? 'PAUSED' : 'SOLO') : 'MENU'),
    player: {
      x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2),
      health: +player.health.toFixed(1), armor: +player.armor.toFixed(1), dead: player.dead,
      driving: state.driving, flying: state.flying,
    },
    vehicles: Car.vehicles.map((v, i) => ({
      id: i, type: v.cfg.name, model: v.modelStatus,
      x: +v.group.position.x.toFixed(1), y: +v.group.position.y.toFixed(1), z: +v.group.position.z.toFixed(1),
    })),
    castle: {
      status: castle.status,
      x: +castle.center.x.toFixed(2),
      y: +castle.originY.toFixed(2),
      z: +castle.center.z.toFixed(2),
      guardRadius: castle.guardRadius,
    },
    golem: {
      actor: br ? 'br-golem' : 'colossus',
      status: br && !brGolem
        ? 'not-spawned'
        : (brGolem ? brGolem.alive : Boss.alive) ? 'active' : 'dead',
      alive: brGolem ? !!brGolem.alive : br ? false : Boss.alive,
      x: golemPos ? +golemPos.x.toFixed(2) : null,
      y: golemPos ? +golemPos.y.toFixed(2) : null,
      z: golemPos ? +golemPos.z.toFixed(2) : null,
      shots: br ? br.golemShots : 0,
    },
    unopenedCrates: visibleCrates,
  });
};

/* MULTIPLAYER: referências pro multiplayer-client.js (aditivo) */
window.__MP = {
  THREE, scene, camera, renderer, composer, player, state, CFG,
  setPaused, // pausa é do menu: escritor único (ver o acessor de state.paused)
  MENU,      // menu único: painéis do #panel (o lobby do BR mora num deles)
  heightAt, groundAt, somImpacto, addKillFeed, showHitmarker, playerDamage,
  updateHealthHUD, updateArmorHUD, updateAmmoHUD, updateInvHUD, updateSlotsHUD,
  setTimeScale,
  // game feel: br-game.js é script clássico e não importa ESM — o núcleo puro
  // e a camada de tela chegam por aqui (ver js/hitfeel-core.js e js/hitfeel.js)
  HitCore, HitFeel,
  // boneco dos outros desenhado entre os pacotes (br-game.js; js/interp-rede.js)
  InterpRede,
  criarQueda, novaQueda,         // a queda com corpo (js/quedalivre.js)
  criarBonecos: createBonecos,   // a sala inteira num comando (js/bonecos.js)
  FX, DmgNums, SFX, somDosPassos, rayBlockedAt, weaponRoot, centerMsg, showBanner,
  WATER_LEVEL, slopeAt, justPressed, world,
  socket: __mpSocket, spawn: __mpSpawn,
};

/* O primeiro frame e o primeiro prewarm já rolaram mais cedo (ver
   "PRIMEIRO FRAME ANTECIPADO", logo depois de Secrets) — hoje o mundo
   inteiro monta bem antes de chegar aqui. startLoop() só falta religar o
   loop CONTÍNUO (setAnimationLoop); o menu segue chamando prewarmIfIdle
   pros GLBs que ainda estão baixando (ver o fim de tick()). */
startLoop();
/* o que o primeiro passo da física montaria (a ordem do broadphase, os prismas do relevo debaixo dos carros
   parados) sai com o menu na tela, um par por tarefa (js/fisicaleve.js) */
aosPoucos(aquecerMundo(world, () => state.started));
/* o som se monta com o menu na tela, e o gesto (o 1º toque, que no celular é o JOGAR) só o destrava: montado nele, eram
   100 ms do toque num processador 4× mais lento (js/sfx.js, `preparar`) */
SFX.preparar();
