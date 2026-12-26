/* ================================================================
   A ARMA NA MÃO EM VR — empunhadura, linha de mira e ADS físico.

   POR QUE ISTO EXISTE. Pendurar a arma no controle e reaproveitar o ADS de
   mouse produz exatamente a experiência que o dono do projeto reprovou: "a
   mira e a forma de mirar estão horríveis... não consigo ver o buraco da mira
   da arma, de forma real" e "o corpo onde segura a arma parece deslocado do
   centro". São QUATRO defeitos distintos, e este módulo resolve os quatro.
   O estudo completo, com fontes, está em docs/vr/referencia-arma-mira.md.

   1. O ESPAÇO ERRADO. A spec do WebXR define dois espaços por controle:
      `targetRaySpace` ("para onde este controle aponta") e `gripSpace`
      ("if the user was holding a straight rod in their hand, it would be
      aligned with the negative Z axis and the origin rests at their palm").
      A recomendação é literal: "The gripSpace should be used instead to place
      the renderable model of a 'tracked-pointer'". E a diferença NÃO é
      cosmética — decodificando a `gripOffsetMatrix` do config oficial da Meta
      (o mesmo do Quest 3), os dois espaços diferem de **45,4° de inclinação e
      ~5 cm de deslocamento**. Arma no raio de mira = punho 45° torto.

   2. OFFSET DE PC APLICADO NA MÃO. No desktop a arma é filha da CÂMERA e a
      pose é escrita todo frame em coordenadas relativas ao OLHO (hip do fuzil
      = 0.26, −0.185, −0.44). Trocando só o PAI, esse mesmo offset passou a
      significar "meio metro à frente do punho". Por isso este módulo REESCREVE
      a pose depois do `applyFpsCamera`: a pose de VR é da mão, não da tela.
      A âncora usada é a `gripR` do perfil da arma (js/weaponrig.js), que já é
      calibrada contra os GLBs reais.

   3. A MIRA NÃO ERA A DA ARMA. O tiro saía do raio do controle, sem nenhuma
      relação com o desenho das miras. Aqui nasce um objeto — a LINHA DE MIRA —
      posicionado na ocular e orientado pelo eixo óptico `eye → front` do
      perfil ativo, que é a MESMA fonte que o ADS de PC usa. O game.js aponta
      `fonteDaMira()` para ele e o tiro passa a sair pelas miras: alinhar o
      ferro vira a mecânica, não a decoração.

   4. ADS FÍSICO, E DEPOIS ADS DE BOTÃO TAMBÉM (2026-08-29). Em VR não existe
      "aim down sights" animado por padrão: o jogador ENCOSTA a arma no olho
      (é para isso que existe a indústria de gunstock), e por isso `adsT`
      nasceu MEDIDO — o quanto o olho está perto da linha de mira e a que
      distância da ocular. O dono revogou depois "ADS só por gesto físico"
      para esta frente: segurar o gatilho esquerdo agora FORÇA o mesmo `alvo`
      que o gesto físico produziria (`mirarBotao`, thread por `xrinput.js` →
      `game.js` → aqui), sem trocar o mecanismo de transição — é o MESMO
      `damp` suave de sempre que decide a velocidade, só a origem do alvo que
      ganhou uma segunda fonte. Sem essa fonte, o botão só mexia
      `mouse.aiming` (espalhamento) e a arma nunca saía da pose de quadril —
      medido, 0,00 m de deslocamento segurando o gatilho.
      2026-09-03: o botão também é o GRIP DIREITO (pedido do dono: "ele
      deveria ser o botão de mira"), e o puxão anda pelo EIXO ÓPTICO — não
      pelo eixo punho→boca — para o olho cair SOBRE a linha de mira (ver o
      bloco do puxão em `aplicar`). E NENHUM retículo é desenhado: o dono
      recusou ponto e circle-dot — "a arma já tem mira... quando mirar
      deveríamos ver por ELE". A mira é a do modelo.

   DUAS MÃOS: a mão de apoio pega a arma quando o jogador APERTA o grip com a
   mão no guarda-mão, e larga quando ele solta (ver "O GRIP ESQUERDO" em
   `createXrWeapon`). Dali quem gira a arma é a LINHA ENTRE AS MÃOS, 1:1 e sem
   filtro — pelo quanto ela girou DESDE O ENGATE. Usar a linha em valor
   absoluto fazia a mira saltar no engate (o guarda-mão fica acima do punho), e
   o amortecimento que escondia o salto atrasava a mão. Só a SOLTA é suavizada,
   porque ali há uma diferença a devolver.

   NADA AQUI É CRIADO NO BOOT: o objeto da linha de mira nasce no primeiro
   frame DENTRO da sessão. Todo `Object3D` gasta 4 números do `Math.random`
   seedado no UUID, e a ordem de consumo é contrato do worldgen.

   ARMADILHA DO THREE: `getWorldDirection` devolve o +Z do objeto — só
   `Camera` sobrescreve para -Z. Toda direção aqui sai do quaternion de mundo
   (`set(0,0,-1).applyQuaternion(q)`), que vale para os dois.
   ================================================================ */

import { criarFirmeza, criarCoice, PEGADA, DUAS_MAOS } from './xrfirmeza.js';

/* Janela de mira: o olho precisa estar ATRÁS da ocular, entre estes limites,
   e perto do eixo. Os números são a "sight picture" possível com o Touch na
   mão — folgados o bastante para não exigir precisão de milímetro, apertados
   o bastante para que a arma no quadril não conte como mirada. */
/* MAIOR QUE `CABECA_RAIO`, e isso é INVARIANTE, não gosto. Enquanto valeu 0,06
   as duas janelas se sobrepunham em 6 cm: medido, recuo de 0,1004 m dava
   `mirando: true` E `naCara: true` — o jogador fazia exatamente o gesto de
   mirar que pediu e a arma DESAPARECIA. Mirar e sumir não podem coexistir; a
   asserção logo abaixo trava isso. */
export const RECUO_MIN = 0.14;   // colado demais: a ocular estaria na pupila
export const RECUO_MAX = 0.45;   // além disso a arma está no quadril
export const PERP_MAX = 0.085;   // desvio lateral do olho até o eixo óptico

/* Guarda-mão: o aperto vale a até `APOIO_PEGA` da linha do cano; a arma escapa
   da mão a `APOIO_SOLTA`. */
export const APOIO_PEGA = 0.20;
export const APOIO_SOLTA = 0.32;
/* E escapa também quando a segunda mão tenta levá-la a mais que isto de onde o
   controle direito aponta. A distância à linha do cano não basta: essa linha é
   girada pela própria mão, então a mão está SEMPRE em cima dela — medido, a arma
   ia junto até o peito (104°) e nunca soltava. A 40 cm do punho, 50° são os
   mesmos ~32 cm do `APOIO_SOLTA`, medidos contra o controle, que não foge. */
export const APOIO_ANGULO = 50 * Math.PI / 180;
/* Distância mínima entre as mãos para a linha entre elas mandar na arma. Com
   8 cm, 1 cm de tremor já são 7° de cano; uma mão amparando a outra no punho
   não é apoio de guarda-mão. */
export const VAO_MIN = 0.12;
/* Quando a linha entre as mãos manda na arma (ver `linha`): */
const LINHA_TAU = 0.03;       // s: alisa a velocidade da mão, para um quadro de rastreio ruim não contar
const LINHA_PARA = 0.25;      // m/s: a mão que chegava parou no guarda-mão
const LINHA_ESPERA = 0.30;    // s: e se não parar, vale assim mesmo
const LINHA_MEDIA = 0.5;     // s: de onde a arma estava enquanto a mão escorrega
const LINHA_ASSENTA = 1;     // s: a mão que escorregou no cano vira a referência nova
/* A diferença entre a arma e o pulso depois de soltar a segunda mão: */
const RESIDUO_FICA = 20 * Math.PI / 180;    // até aqui ela fica, e o pulso a gasta andando
const CEGO_MAX = 1;                         // s sem o aparelho ver a mão
const PULSO_TAU = 0.08, PULSO_QUIETO = 5 * Math.PI / 180;   // s de alisamento; °/s que é só tremor
const LINHA_DEDOS = 0.85;     // da força de há pouco: abaixo disto os dedos estão abrindo...
const LINHA_AFROUXA = 1.5;    // 1/s: ...e quem só afrouxa o aperto, devagar, continua segurando

/* A CULATRA NA CARA: a arma SOME, ela não é empurrada. Empurrar seria a
   correção intuitiva e é a errada — ela desgruda a arma da mão, que é
   justamente o defeito que este módulo veio consertar, e o jogador sente a
   arma "escorregando" do punho. O que os jogos do gênero fazem é não deixar o
   jogador ver o interior do modelo; o plano próximo da câmera (0,08 m) já corta
   quase tudo, e este raio é a margem em cima dele. É rede de segurança, não
   mecânica: com o controle na bochecha a ocular fica a ~20 cm do olho, bem
   fora daqui. */
export const CABECA_RAIO = 0.12;

/* O invariante que amarra os dois números acima: NENHUM recuo pode estar ao
   mesmo tempo dentro da janela de mira e dentro do raio que esconde a arma.
   Deixado implícito, isso já produziu o defeito de a arma sumir no gesto
   principal do jogo — e nenhum teste de unidade pegava, porque cada constante
   estava "certa" sozinha. */
export const JANELAS_SEPARADAS = RECUO_MIN > CABECA_RAIO;

/* ================================================================
   SEGURAR, COLDREAR, VER A JANELA DE MIRA E RECARREGAR COM A MÃO.

   O dono do jogo reprovou três coisas de uma vez: "a mira e segurar a arma...
   precisamos de um botão, que segura e ele mira... inclusive segurar a arma e
   recarregar e mirar, isso está completamente bugado". Medido no produto, eram
   QUATRO defeitos distintos, e nenhum deles era a mecânica:

   1. NÃO EXISTIA EMPUNHADURA. A arma era solda na mão — sem empunhar, sem
      soltar, sem coldre. O verbo "segurar" não tinha implementação.
   2. O BOTÃO DE MIRAR NÃO MOSTRAVA NADA. Ele acendia `mouse.aiming`, e a pose
      da arma era reescrita por `aplicar()` logo depois: o jogador apertava e a
      tela não mudava.
   3. A JANELA DE MIRA ERA INVISÍVEL. O ADS físico já funcionava (medido: acende
      em 1,000 com o olho a 0,220 m atrás da ocular), mas fora da janela nada
      acontecia — sem dica, sem tolerância, sem sinal de "está quase". O jogador
      não tinha como descobrir onde ela fica.
   4. A RECARGA ERA UMA MENTIRA NO HEADSET. O `tilt` da coreografia do game.js
      ia para `weaponRoot.quaternion` e era SOBRESCRITO aqui no frame seguinte:
      o pente caía sozinho e uma mão esquerda de MENTIRA fazia o gesto, com a
      mão esquerda real do jogador parada em outro lugar.

   O QUE ESTE MÓDULO PASSA A FAZER, e a fonte de cada decisão
   (docs/vr/referencia-empunhadura-recarga.md, com citação literal):

   · O GRIP DIREITO SEGURA E GUARDA. Sticky (Unity XRI), grip e não gatilho
     (VRC.Quest.Input.2), e SOLTAR É COLDREAR, nunca deixar cair: num battle
     royale perder a arma por erro de botão é perder a partida, e nenhuma fonte
     pede isso. O gesto é o do Body Holsters do Alyx — levar a mão ao slot,
     sentir a vibração, soltar.
   · MIRAR CONTINUA SENDO FÍSICO. Oito de oito FPS de VR medem a mira pelo
     GESTO de trazer a arma ao olho; nenhum tem botão de ADS, e a régua deste
     projeto proíbe teleportar a arma no botão (B4). O botão não move a arma um
     milímetro — e há teste medindo isso em metros e em graus.
   · A JANELA GANHA CORPO NO MUNDO. Um aro na ocular, do tamanho EXATO da
     tolerância lateral (`PERP_MAX`), que acende ANTES da janela e apaga quando
     ela engata — mais o ponto vermelho COLIMADO, desenhado em `(olho.x,
     olho.y, 0)` do espaço da mira, cujo ângulo até o eixo do cano é zero para
     QUALQUER posição do olho. É o "visual and audio cues to indicate which
     object is currently targeted" da Meta, dentro do mundo (D4), e não um
     retículo de DOM colado na cara (H1/H2).
   · A RECARGA VIRA GESTO. O `tilt` passa a ser calculado AQUI, então ele
     sobrevive; o pente só volta quando a mão de apoio REAL chega ao poço; e a
     mão esquerda do modelo deixa de fingir. Os três caminhos (gesto, botão,
     tempo) gastam o MESMO `gun.reloadTime` — transformar acessibilidade em
     desvantagem competitiva num jogo multiplayer é o oposto do que a
     Xbox Accessibility Guideline 107 pede.
   · E A ESCOPETA CARREGA CARTUCHO A CARTUCHO, COM A MÃO. Ela tinha ficado de
     fora: `gun.reloadPerShell` distribui os cartuchos ao longo de
     `gun.reloadTime` no relógio, e no headset isso é um pente-fantasma numa
     arma que não tem pente — medido antes desta rodada, CINCO cartuchos
     entraram sozinhos com a mão de apoio parada a 1,000 m da arma. Agora cada
     chegada da mão à PORTA DE CARREGAMENTO (a âncora `ejection` do perfil) vale
     um cartucho, com rearme por histerese e piso de cadência em
     `gun.reloadPerShell` — o gesto nunca é mais rápido que o relógio. O
     cancelamento e o parcial continuam sendo do game.js: uma regra só para
     desktop e VR.
   · O GRIP ESQUERDO FAZ UMA COISA POR APERTO, escolhida pelo LUGAR da mão na
     borda de subida e TRAVADA até soltar (ver `decidirGrip`).

   NADA AQUI NASCE NO BOOT. Aro, ponto e pente-fantasma são criados no primeiro
   frame DENTRO da sessão, pelo mesmo motivo do `miraNo`: todo `Object3D` — e
   toda `BufferGeometry`, e todo `Material` — gasta números do `Math.random`
   seedado no UUID, e a ordem de consumo é contrato do worldgen.
   ================================================================ */

/* COLDRE. Posição no espaço da VISTA (yaw da cabeça), a partir da cabeça:
   ombro direito, um palmo abaixo, atrás da linha do ombro. É ergonomia SEM
   LASTRO EXTERNO — nenhum jogo publicou as coordenadas do próprio coldre — e
   fica marcada como tal, para ser corrigida por humano de headset. */
export const COLDRE_OFF = [0.22, -0.28, 0.16];
export const COLDRE_ANIM = 0.20;   // s até a arma chegar às costas (e voltar)

/* A PROXIMIDADE DA JANELA DE MIRA. Estes dois números são o quanto ANTES da
   janela a proximidade começa a contar. Hoje ela alimenta SÓ o háptico de
   "entrou na janela" (`dentroDaJanela`, abaixo) — o ARO AZUL que ela
   desenhava foi REMOVIDO em 2026-09-03 a pedido do dono, testando no aparelho:
   "existe um arco azul ao redor da arma... que porra é essa? isso é jogável
   pra você?". Nenhum FPS de VR de referência desenha tolerância em volta da
   mira (Onward, Pavlov, Contractors, Alyx: a mira é o ferro/óptica e nada
   mais); o aro era andaime de tutorial virado produto. */
export const GUIA_FOLGA_RECUO = 0.25;    // m de folga além de RECUO_MIN/MAX
export const GUIA_FOLGA_DESVIO = 0.16;   // m de folga além de PERP_MAX

/* NENHUM RETÍCULO É DESENHADO PELO JOGO (2026-09-03, ordem do dono).

   Histórico curto: havia um ponto vermelho colimado a 25 % em qualquer pose
   (o "ponto no meio da tela"); virou um circle-dot visível só pela janela;
   e o dono, no aparelho, recusou os dois: "agora tem uma mira vermelha...
   eu NÃO QUERO ISSO... a arma já tem mira, precisa ser uma mira natural de
   JOGOS de fps... a arma possui uma mira, um cano, quando mirar deveríamos
   ver por ELE". É como o gênero faz: Onward, Pavlov, Contractors e Alyx
   miram pelo FERRO e pela ÓPTICA do modelo — o `eye`/`front` do perfil
   (js/weaponrig.js) já é a geometria desenhada da mira de cada arma, e o
   ADS por botão põe o OLHO sobre essa reta. O que o jogador vê pela mira é
   a mira. Nada pendurado no nó da mira, em pose nenhuma: E2 cobra ZERO
   objetos (`test/xr-arma-janela.test.js`). */

/* RECARGA. `MAGWELL_MAX` é o quanto a mão de apoio precisa chegar perto do poço
   do carregador para o pente ser aceito; `PEITO_*` é a zona de onde ele é
   sacado. Os dois são ergonomia sem lastro externo (nenhum jogo publicou o
   próprio limiar) e estão marcados como tal. */
export const MAGWELL_MAX = 0.12;
export const PEITO_OFF = [0, -0.45, -0.15];
export const PEITO_RAIO = 0.25;

/* GRANADA e KIT MÉDICO — o gatilho esquerdo virou ADS (Rodada 16) e o radial
   de 4 fatias ficou sem botão (docs/vr/progresso.md, docs/vr/referencia-
   interacao.md Parte III). A pesquisa daquela rodada recomenda a MESMA
   receita do peito: zona corporal fixa (offset de vista, girada pela guinada
   da cabeça) + grip da mão de apoio, sem botão novo e sem menu de invocação.
   Ombro ESQUERDO para granada (o COLDRE já ocupa o ombro direito, atrás —
   `COLDRE_OFF` acima — e sobrepor as duas zonas voltaria a ter um empate
   como pente×apoio); quadril ESQUERDO para o kit médico, abaixo do ombro.
   Ergonomia SEM LASTRO EXTERNO — nenhuma fonte encontrada publica a distância
   exata (referência, Parte III, §12) — marcado como tal, candidato a ajuste
   por humano de headset.

   CORREÇÃO (validação independente, docs/vr/validacao-d59830e.md §2): os
   offsets originais [-0.18,-0.12,-0.05] (ombro) e [-0.15,-0.55,0.02]
   (quadril) colidiam com a zona do PEITO — o centro do quadril caía a
   2,2 mm *dentro* do raio do peito, e `pedeRecargaPulso`/`pedeKitMedicoPulso`
   são checagens independentes (nenhuma consulta a outra, ao contrário do
   pente×apoio, que tem `gripModo` como árbitro) — medido AO VIVO em
   `test/xr-verbo-corporal.test.js` que alcançar o quadril também disparava
   pedido de recarga no mesmo aperto. Os offsets abaixo mantêm o raio de cada
   zona intacto e movem os CENTROS pra fora do peito com folga real (>5 cm de
   sobra além da soma dos raios, não só "não toca no papel") — ombro mais pro
   lado (mesma altura/profundidade de antes), quadril mais pro lado e mais
   baixo (coxa, não quadril alto — ainda plausível para uma zona corporal,
   ergonomia SEM LASTRO do mesmo jeito que os originais). */
export const OMBRO_OFF = [-0.34, -0.12, -0.05];
export const OMBRO_RAIO = 0.18;
export const QUADRIL_OFF = [-0.40, -0.72, 0.02];
export const QUADRIL_RAIO = 0.20;

/* COMER e TROCAR A MIRA. A comida vai à BOCA (POPULATION: ONE: "you can heal your
   character by peeling a virtual banana and raising it to your face to eat"), e o
   acessório da arma se troca com a mão livre NELE, pelo grip (Zero Caliber:
   "all interaction is done using the Grip"). Fontes em
   docs/vr/referencia-interacao.md §13. As duas só existem quando há o que fazer
   (`pode`, em `aplicar`): com o bolso vazio, coçar o queixo não gasta aperto.
   Boca: fora do peito e do ombro com folga. Raios sem lastro externo. */
export const BOCA_OFF = [0, -0.07, -0.11];
export const BOCA_RAIO = 0.12;
export const LUNETA_RAIO = 0.10;
const LUNETA_FRENTE = 0.05;          // o corpo da mira fica à frente da ocular
/* O tique de "a mão chegou aonde há algo" (Alyx: "until you feel a vibration").
   Só nas zonas em que o aperto faria alguma coisa AGORA. */
export const ZONA_CARENCIA = 2.5;

/* A ESCOPETA, CARTUCHO A CARTUCHO. `PORTA_MAX` é a mesma grandeza do
   `MAGWELL_MAX` — "a mão chegou ao ponto em que a arma recebe munição" — e por
   isso é o mesmo número: um significado, uma medida. `PORTA_REARME` é a
   histerese que transforma FICAR na porta em CHEGAR à porta; sem ela, a mão
   parada na porta pediria um cartucho por frame, que a 72 Hz enche a escopeta
   em 83 ms. É o mesmo rearme do giro em passos.
   Os dois são ergonomia SEM LASTRO EXTERNO — nenhum jogo publicou o próprio
   limiar (referência §3, item 9) — e ficam marcados como tal. */
export const PORTA_MAX = 0.12;
export const PORTA_REARME = 0.22;
/* Quanto tempo o pedido de recarga feito no PEITO continua valendo como
   "origem: gesto". O game.js só transforma o pulso em `KeyR` no frame
   SEGUINTE, e só chama `startReload` depois disso: quando `gun.reloading`
   acende aqui já se passaram 2–3 frames. A janela é folgada o bastante para
   cobrir isso com carga e curta o bastante para não confundir um gesto que não
   pegou com um aperto de botão feito meio segundo depois. */
export const PEDIDO_JANELA = 0.35;
/* Fases da recarga em fração de `gun.reloadTime`, para que arma lenta e arma
   rápida tenham a MESMA coreografia esticada no tempo certo. */
export const FASE_PENTE_FORA = 0.18;
export const FASE_LIMITE_GESTO = 0.70;   // depois disto o relógio assume sozinho
/* Quanto a arma inclina na recarga. O desktop usa 0,32 rad de arfagem e 0,38 de
   rolagem; em VR isso é aplicado em torno da PALMA (nunca deslocando a arma da
   mão, que quebraria B1), e 60% já é um gesto claramente legível a um palmo do
   rosto sem virar cambalhota. */
export const RECARGA_CANT = 0.60;
/* O boneco nunca estica: a mão do MODELO não se afasta mais que isto da âncora
   do punho, aconteça o que acontecer com o controle real. */
export const MAO_ALCANCE = 0.55;

/* Carência do háptico da janela de mira. A Meta manda "avoid long or
   overlapping haptic effects", e a mira cruza a fronteira dezenas de vezes por
   minuto: sem carência isto vira vibração contínua, que é exatamente o defeito
   que a diretriz nomeia. A referência (§4.5) chega a recomendar NÃO ter pulso
   nenhum aqui; o pedido do dono foi explícito por háptico em toda ação de arma,
   então ele existe, é o pulso mais fraco do vocabulário (0,18 / 12 ms) e só sai
   uma vez a cada `MIRA_CARENCIA_MS`. */
export const MIRA_CARENCIA_MS = 900;

/* Quanto da arma existe ATRÁS da ocular: é o trecho que ainda pode estar do
   lado de cá quando a ocular já passou da parede (ver `saidaDoTiro`). */
export const CULATRA = 0.35;

/* A FACA GOLPEIA COM O BRAÇO. O golpe sai quando a mão passa de `GOLPE_VEL` e só
   rearma quando ela desacelera; a cadência, o alcance e o dano continuam sendo os
   do botão. A velocidade é medida no espaço do RIG: andar, girar e dirigir não são
   braço. Os números são nossos: gesto de conversa fica abaixo de 1,5 m/s, estocada
   passa de 3 (docs/vr/referencia-interacao.md §13). */
export const GOLPE_VEL = 2.2, GOLPE_REARME = 1.0;
const GOLPE_TAU = 0.03, GOLPE_SALTO = 12;      // s de alisamento; m/s que só rastreio perdido dá
const GOLPE_VISTA = Math.cos(35 * Math.PI / 180);

const SUAVIZA_ADS = 14;    // 1/s — sobe rápido, mas não pisca com tremor de mão
const SUAVIZA_MAOS = 12;   // 1/s — ao SOLTAR a mão de apoio, a volta ao controle

const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * Math.max(0, dt || 0)));
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const suave = (v, a, b) => { const k = clamp01((v - a) / (b - a || 1)); return k * k * (3 - 2 * k); };

export function createXrWeapon({ THREE, WeaponRig, arsenal }) {
  /* tremor, dedo no gatilho, peso e coice (js/xr/xrfirmeza.js) */
  const Firmeza = criarFirmeza(THREE), Coice = criarCoice(), _qRig = new THREE.Quaternion();
  /* temporários: nada de alocar por frame dentro do loop de render */
  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
  const _u = new THREE.Vector3(), _r = new THREE.Vector3();
  const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
  const _m = new THREE.Matrix4(), _mInv = new THREE.Matrix4();
  const _ocular = new THREE.Vector3(), _eixo = new THREE.Vector3();
  const _apoioMundo = new THREE.Vector3();
  const _punhoMundo = new THREE.Vector3(), _apoioMao = new THREE.Vector3();

  let miraNo = null;          // o objeto que o game.js usa como fonte da mira
  let armaDoNo = null;        // de qual arma ele é filho hoje
  let cache = null;           // geometria da mira/empunhadura da arma atual
  let chaveCache = '';

  const _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
  const _v6 = new THREE.Vector3(), _v7 = new THREE.Vector3();
  const _v8 = new THREE.Vector3(), _v9 = new THREE.Vector3();
  /* Distância da ocular ao olho quando o botão puxa a arma — dentro da
     janela [RECUO_MIN, RECUO_MAX] que o ADS físico já considera "mirando",
     perto do meio dela: longe o bastante de RECUO_MIN para não starta a
     regra de `naCara` (arma soma quando fica perto DEMAIS do olho — ver
     `CABECA_RAIO`), perto o bastante do olho pra ser a mesma sensação do
     gesto físico bem-feito. */
  const RECUO_ALVO_BOTAO = 0.20;
  const _qCant = new THREE.Quaternion(), _eCant = new THREE.Euler(), _eYaw = new THREE.Euler();
  const _qPai = new THREE.Quaternion();
  const _coldre = new THREE.Vector3(), _peito = new THREE.Vector3();
  const _ombro = new THREE.Vector3(), _quadril = new THREE.Vector3();
  const _magwell = new THREE.Vector3(), _eixoLocal = new THREE.Vector3();
  const _porta = new THREE.Vector3();   // a porta de carregamento da escopeta
  const _qVista = new THREE.Quaternion();

  let adsT = 0;
  /* DUAS MÃOS SEM SALTO. `_apoioRef` é a direção palma → mão de apoio no
     instante do engate, no quadro da arma; dali em diante a arma gira
     exatamente o que essa linha girar (1:1, sem filtro). `_rumo` é para onde o
     cano aponta, no referencial do rig. O que sobra de desvio
     quando a mão solta fica em `_residuo` e some em ~0,25 s. */
  const _apoioRef = new THREE.Vector3(), _rumo = new THREE.Vector3(), _residuo = new THREE.Quaternion();
  const _qBase = new THREE.Quaternion(), _qVira = new THREE.Quaternion(), _qLinha = new THREE.Quaternion(), _dirMaos = new THREE.Vector3();
  let refValida = false;
  let engatado = false;
  let temApoio = false, apoiavaAntes = false;
  let medida = { recuo: 0, desvio: 1 };
  let naCara = false;
  const _desenhadaP = new THREE.Vector3(), _desenhadaQ = new THREE.Quaternion();   // a arma como foi para a tela
  let temDesenhada = false;
  let vivo = false;

  /* ---- empunhadura ---- */
  let coldreK = 0;            // 0 = na palma, 1 = nas costas
  let empunhadaAntes = true;

  /* ---- affordance da janela de mira ---- */
  let guiaPerto = 0;   // proximidade da janela: só alimenta o háptico de "entrou"
  let miraDentroAntes = false, miraUltimoPulso = -1e9;

  /* ---- recarga ---- */
  let recEstado = 'ociosa';
  let recVia = null;
  let recEvento = null;       // CONGELADO na transição: a 72 Hz o frame escapa do poll
  let recPenteNaMao = false;
  let penteFantasma = null, levavaCartucho = false, telhaAtras = false;
  let pedeRecargaPulso = false;
  let pedidoT = -1e9;         // quando o peito pediu: decide a ORIGEM da recarga
  let pedeGranadaPulso = false, pedeKitMedicoPulso = false, pedeComerPulso = false, pedeMiraPulso = false;
  let zonaSentida = 'agarrar', zonaT = -1e9;
  let gripDOmbro = Infinity, gripDQuadril = Infinity;

  /* ---- recarga CARTUCHO A CARTUCHO (escopeta) ---- */
  let recPorCartucho = false;
  let recOrigem = null;       // 'gesto' (a mão manda) | 'botao' (o relógio manda)
  let recCartuchos = 0;
  let recUltimoCartuchoT = -1e9;
  let portaArmada = true;     // a mão precisa SAIR da porta para o próximo cartucho
  let cartuchoPulso = false;  // UM frame: há um cartucho a creditar agora
  let recEventoCartucho = null;   // CONGELADO no frame do crédito

  /* O que o jogador escolhe (o menu escreve aqui; padrão = o do gênero):
       apoio  'manter' — segura enquanto aperta; 'alternar' — um toque pega,
              outro larga, para quem cansa de apertar. A Meta manda considerar
              ("consider a toggle to grip option to alleviate hand fatigue"), e
              é opção em Hitman, Sniper Elite VR e AC Nexus.
       olho   o olho da mira por botão: 'direito' ou 'esquerdo'. */
  const prefs = { apoio: 'manter', olho: 'direito' };

  /* ---- O GRIP ESQUERDO: um aperto, um trabalho, decidido pelo LUGAR ---- */
  let gripModo = 'livre';     // 'livre' | 'pente' | 'granada' | 'kit' | 'boca' | 'mira' | 'apoio' | 'agarrar'
  let gripLugar = 'agarrar';  // o que um aperto AGORA faria, com a mão onde está
  let gripAntes = false;
  let gripDesdeT = 0;
  let gripDPeito = Infinity;  // mão de apoio ↔ zona do carregador, em metros
  let gripDApoio = Infinity;  // mão de apoio ↔ linha do cano, em metros
  let gripDBoca = Infinity, gripDMira = Infinity;
  let querApoio = false;      // o jogador está pedindo a segunda mão na arma

  /* Um relógio de jogo só é confiável enquanto o jogo o passa; guardamos o
     último para que `recarga()` responda coerente entre frames. */
  let tAgora = 0;
  let gunAtual = null, peloBotao = false;
  /* O segmento `gripR → muzzle` no mundo, do frame anterior: é a LINHA em que
     a mão de apoio pega (ver o bloco do apoio em `aplicar`). */
  const _gripMundo = new THREE.Vector3(), _muzzleMundo = new THREE.Vector3();
  let temSegmento = false;
  /* O quanto a mira por botão deslocou a arma no último quadro: a mão que
     procura o guarda-mão procura o DESENHADO. */
  const _puxao = new THREE.Vector3();
  const _olhos = [new THREE.Vector3(), new THREE.Vector3()], _massa = new THREE.Vector3();
  const _tA = new THREE.Vector3(), _tB = new THREE.Vector3(), _tD = new THREE.Vector3();

  /* OS OLHOS DE VERDADE, no mundo, em [esquerdo, direito]. Ninguém vê do centro
     da cabeça: cada câmera da sessão está a ~3 cm dele, e a mira posta no meio
     ficava 10,6° fora de AMBOS os olhos. A pose local de cada câmera já é a
     deste quadro quando o jogo roda; a de mundo só é escrita no `render()`.
     Quem é quem sai da geometria (ao longo do +X da cabeça), não da ordem da
     lista, que a especificação não promete. Sem câmeras, os dois são a cabeça. */
  function lerOlhos(cams, rig, cabeca) {
    if (!cams || !cams.length || !rig) { _olhos[0].copy(cabeca); _olhos[1].copy(cabeca); return; }
    const a = cams[0], b = cams[1] || a;
    _olhos[0].setFromMatrixPosition(a.matrix);
    _olhos[1].setFromMatrixPosition(b.matrix);
    _v1.setFromMatrixColumn(a.matrix, 0);
    if (_olhos[0].dot(_v1) > _olhos[1].dot(_v1)) _olhos.reverse();
    _olhos[0].applyMatrix4(rig.matrixWorld);
    _olhos[1].applyMatrix4(rig.matrixWorld);
  }

  /* Coordenadas efetivas da mira: o perfil traz um conjunto calibrado contra o
     GLB e outro de fallback pro modelo procedural. Mesma regra do
     `sightCoords` de js/weaponrig.js — repetida aqui, e não importada, porque
     lá ela é interna; se um dia virar exportada, esta some. */
  function coordsDaMira(gun, sight) {
    if (!sight) return null;
    return (gun.modelStatus === 'fallback' && sight.fb) ? sight.fb : sight;
  }

  /* Geometria da arma em espaço LOCAL do `gun.group`:
       eye  — a ocular (onde o olho encosta)
       bore — o eixo óptico, normalizado (eye → front)
       grip — o punho, que vai coincidir com a palma
       apoio— o guarda-mão, alvo da mão de apoio
       qAlinha — leva `bore` para o -Z: é a mesma conta do `computePose` do
                 rig de PC, e é o que faz o eixo óptico e o -Z concordarem. */
  function geometria(gun) {
    const idx = arsenal ? arsenal.indexOf(gun) : -1;
    const perfil = idx >= 0 && WeaponRig.inspect ? WeaponRig.inspect(idx) : null;
    const anchors = (WeaponRig.ancoras && WeaponRig.ancoras(gun)) || (perfil && perfil.anchors) || {};
    const sight = WeaponRig.activeSight ? WeaponRig.activeSight(gun) : null;
    const c = coordsDaMira(gun, sight);

    const eye = new THREE.Vector3();
    const bore = new THREE.Vector3();
    if (c) {
      eye.fromArray(c.eye);
      bore.fromArray(c.front).sub(eye);
    } else {
      /* faca e qualquer arma sem perfil de mira: o eixo é punho → boca. Pior
         referência que a mira, mas infinitamente melhor que o -Z do controle. */
      eye.fromArray(anchors.gripR || [0, 0, 0]);
      bore.fromArray(anchors.muzzle || [0, 0, -1]).sub(eye);
    }
    if (bore.lengthSq() < 1e-10) bore.set(0, 0, -1);
    bore.normalize();

    _r.crossVectors(bore, _u.set(0, 1, 0));
    if (_r.lengthSq() < 1e-8) _r.set(1, 0, 0); else _r.normalize();
    _u.crossVectors(_r, bore).normalize();
    _m.makeBasis(_r, _u, _v1.copy(bore).negate());
    const qAlinha = new THREE.Quaternion().setFromRotationMatrix(_m).invert();

    return {
      eye, bore, qAlinha,
      grip: new THREE.Vector3().fromArray(anchors.gripR || [0, 0, 0]),
      tubo: anchors.tubo || null,
      apoio: anchors.supportHand ? new THREE.Vector3().fromArray(anchors.supportHand) : null,
      /* A BOCA, em espaço local do modelo. É ela que dá o SEGMENTO em que a mão
         de apoio pode pousar — e é por isso que a arma nunca estica: o ponto de
         apoio é a projeção da mão sobre `gripR → muzzle`, LIMITADA ao segmento.
         O controle real pode estar dois metros fora; o boneco não sai da arma. */
      muzzle: anchors.muzzle ? new THREE.Vector3().fromArray(anchors.muzzle) : null,
      /* A PORTA DE CARREGAMENTO. É a âncora `ejection` do perfil — na escopeta
         procedural ela cai exatamente sobre a caixinha que `buildShotgun`
         desenha e chama de "porta de carregamento" (0.04, -0.01, 0.04), e nas
         armas de ferrolho é a janela de ejeção. Numa escopeta as duas são o
         mesmo lado do mesmo receptor, e reusar a âncora existente evita
         inventar um número novo para uma coisa que o modelo já marca. Sem
         `ejection` (bazuca, plasma, faca) o campo é nulo e o caminho por
         cartucho nem existe — nenhuma dessas arma tem `parts.pump`. */
      porta: anchors.ejection ? new THREE.Vector3().fromArray(anchors.ejection) : null,
      temMira: !!c,
    };
  }

  function geometriaDe(gun) {
    const sight = WeaponRig.activeSight ? WeaponRig.activeSight(gun) : null;
    const chave = `${arsenal ? arsenal.indexOf(gun) : -1}:${gun.modelStatus || 'procedural'}:${sight ? sight.id : '-'}`;
    if (chave !== chaveCache || !cache) { cache = geometria(gun); chaveCache = chave; }
    return cache;
  }

  /* O objeto da LINHA DE MIRA vive dentro do `gun.group`, então herda recuo,
     troca de arma e animação de mecanismo de graça. Reconciliado por frame
     porque a arma troca — e porque o modelo GLB pode chegar depois. */
  function ajustarMiraNo(gun, geo) {
    if (!miraNo) {
      miraNo = new THREE.Object3D();
      miraNo.name = 'xrLinhaDeMira';
      miraNo.matrixAutoUpdate = true;
    }
    if (armaDoNo !== gun || miraNo.parent !== gun.group) {
      gun.group.add(miraNo);
      armaDoNo = gun;
    }
    miraNo.position.copy(geo.eye);
    miraNo.quaternion.copy(geo.qAlinha).invert();
  }

  /* A MIRA NÃO PENDURA NADA NO MUNDO (ver o bloco "NENHUM RETÍCULO" no topo
     do arquivo). Ficou só o utilitário de grafo, que o pente-fantasma usa:
     objeto com `visible: true` e sem pai não é desenhado por ninguém, e um
     teste que lê `visible` sem perguntar pelo grafo já ficou 11 de 12 verde
     nesta base sobre produto quebrado. Fora do grafo, "isto está na tela?"
     tem uma resposta só, e custa zero draw call quando a resposta é não. */
  function noGrafo(obj, pai, dentro) {
    if (!obj) return;
    if (dentro) { if (obj.parent !== pai) pai.add(obj); }
    else if (obj.parent) obj.parent.remove(obj);
  }

  /* Quão perto da janela o olho está, em [0,1], CONTÍNUO e não-zero FORA dela.
     Vale 1 em qualquer ponto de dentro e cai a 0 ao longo da folga declarada —
     é o que transforma "acertei por acaso" em "estou chegando". */
  function proximidadeDaJanela(recuo, desvio) {
    if (!(recuo > 0)) return 0;
    const foraRecuo = recuo < RECUO_MIN ? (RECUO_MIN - recuo)
      : recuo > RECUO_MAX ? (recuo - RECUO_MAX) : 0;
    const foraDesvio = Math.max(0, desvio - PERP_MAX);
    const pr = 1 - clamp01(foraRecuo / GUIA_FOLGA_RECUO);
    const pd = 1 - clamp01(foraDesvio / GUIA_FOLGA_DESVIO);
    return pr * pd;
  }

  /* O pente-fantasma NÃO é objeto com física, e isso é decisão, não atalho:
     POPULATION: ONE resolve a recarga com dois apertos de botão e nenhum pente
     rastreado, e exigir manipulação fina de um objeto solto em pleno tiroteio é
     onde a recarga por gesto costuma virar frustração. Aqui ele é um mesh preso
     à mão de apoio, e o que o jogo cobra é o LUGAR da mão, não a destreza. */
  let municaoDe = null;
  /* trocar de arma ou tirar o headset com o carregador na mão: ele volta à arma */
  function devolverPente(gun) {
    gun.recargaNaMao = false;
    if (gun.pecas && gun.pecas.mag) gun.pecas.mag.visible = true;
  }
  function criarPente(gun) {
    const fonte = WeaponRig.municaoNaMao ? WeaponRig.municaoNaMao(gun) : null;
    if (!penteFantasma) {
      penteFantasma = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, 0.036), new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.6 }));
      penteFantasma.name = 'xrPenteFantasma';
    }
    if (municaoDe === gun) return;
    municaoDe = gun;
    if (fonte) { penteFantasma.geometry = fonte.geometry; penteFantasma.material = fonte.material; }
    const g = penteFantasma.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    // em pé, na ponta dos dedos: o centro da peça cai 5 cm à frente do punho
    g.boundingBox.getCenter(penteFantasma.position).negate();
    penteFantasma.position.y -= 0.02; penteFantasma.position.z -= 0.05;
  }

  /* ================================================================
     A RECARGA COMO MÁQUINA DE ESTADOS OBSERVÁVEL.

     Ela não INVENTA tempo: o relógio continua sendo `gun.reloadTime`, e o
     game.js continua dono de `startReload`/`finishReload`. O que nasce aqui é
     (a) a coreografia que o headset mostra e (b) o registro CONGELADO da
     transição — porque a 72 Hz o frame em que ela acontece escapa de qualquer
     `poll`, e medir por amostragem seria medir outra coisa.

     `via` diz por qual dos três caminhos o pente entrou: 'gesto' (a mão chegou
     ao poço), 'tempo' (estourou `FASE_LIMITE_GESTO` e o relógio assumiu) ou
     'botao'. Sem esse campo não há como um teste distinguir "o gesto foi
     exigido" de "o relógio salvou o jogador" — que é a diferença entre a
     mecânica funcionar e ela ser enfeite. */
  function fracaoRecarga(gun, t) {
    if (!gun || !gun.reloading || !(gun.reloadTime > 0)) return -1;
    return clamp01(1 - (gun.reloadEnd - t) / gun.reloadTime);
  }

  function encaixar(via, dist, k, tato) {
    recEstado = 'encaixando';
    recVia = via;
    recPenteNaMao = false;
    recEvento = { via, distancia: dist, k, t: tAgora };
    if (tato) tato.emitir('recarga-pronta', { mao: 'right' });
  }

  /* Tudo que a recarga guarda entre frames, de volta ao repouso. Existe como
     função porque são NOVE campos e esquecer um deixa a próxima recarga
     nascendo com metade do estado da anterior — o tipo de resíduo que só
     aparece na segunda recarga da partida. */
  function zerarRecarga() {
    recEstado = 'ociosa'; recVia = null; recPenteNaMao = false;
    recPorCartucho = false; recOrigem = null; recCartuchos = 0;
    portaArmada = true; cartuchoPulso = false; recEventoCartucho = null;
  }

  /* ================================================================
     A ESCOPETA: UM CARTUCHO POR CHEGADA DA MÃO À PORTA.

     POR QUE ELA NÃO CABE NA MÁQUINA DO PENTE. A recarga por pente tem um FIM
     declarado (`gun.reloadEnd`) e o pente é UM objeto; a da escopeta não tem
     fim — ela acaba quando o tubo enche, quando a reserva acaba ou quando o
     jogador desiste, e cada cartucho é um evento independente que já credita
     munição sozinho (o game.js faz isso desde sempre, e o desktop depende
     disso: "cancelável mantendo o parcial"). Enfiar isso nas fases de
     `FASE_PENTE_FORA`/`FASE_LIMITE_GESTO` produziria um pente-fantasma numa
     arma que não tem pente — que é literalmente o defeito que esta rodada veio
     consertar, só que ao contrário.

     O QUE ESTA MÁQUINA FAZ, e o que ela DEIXA no game.js: ela decide QUANDO um
     cartucho pode entrar; quem credita `mag`/`reserve` continua sendo o
     `updateReload`. Assim o cancelamento, o estorno e o parcial continuam com
     uma regra só para desktop e VR — a referência §4.6 é explícita em não
     inventar uma segunda regra para o headset.

     DUAS TRAVAS, e as duas se medem:
       · REARME — a mão tem de SAIR da porta (`PORTA_REARME`) para o próximo
         cartucho valer. Sem isso, a mão parada na porta pede um cartucho por
         frame e a 72 Hz a escopeta enche em 83 ms.
       · PISO DE CADÊNCIA — nunca mais rápido que `gun.reloadPerShell`, que é o
         MESMO relógio do desktop. Referência §4.1 D5: os três caminhos gastam
         o mesmo tempo, porque transformar VR em vantagem competitiva num jogo
         multiplayer é o oposto do que a Xbox Accessibility Guideline 107 pede.

     E QUEM COMEÇOU MANDA ATÉ O FIM. Se a recarga nasceu do BOTÃO (Y esquerdo,
     ou o `KeyR` do teclado), `recOrigem` é `'botao'` e esta máquina não toca em
     nada: `consumirCartucho()` devolve `null` e o relógio do game.js segue como
     sempre. É a acessibilidade do Firewall Ultra — quem não consegue fazer o
     gesto aperta o botão e carrega na mesma cadência, sem modo separado.
     ================================================================ */
  function passoCartucho(gun, t, apoioMao, tato) {
    if (recEstado === 'ociosa') {
      recPorCartucho = true;
      recCartuchos = 0;
      recUltimoCartuchoT = t;
      portaArmada = true;
      cartuchoPulso = false;
      recEvento = null; recEventoCartucho = null;
      recOrigem = (tAgora - pedidoT) <= PEDIDO_JANELA ? 'gesto' : 'botao';
      recVia = recOrigem;
      recEstado = recOrigem === 'gesto' ? 'cartucho-espera' : 'cartucho-relogio';
    }
    if (recOrigem !== 'gesto') return;

    let d = Infinity;
    if (apoioMao) { apoioMao.getWorldPosition(_v4); d = _v4.distanceTo(_porta); }
    if (d >= PORTA_REARME) {
      portaArmada = true;
      if (recEstado === 'cartucho-entrando') recEstado = 'cartucho-espera';
    }
    /* O piso vem de `gun.reloadPerShell`, que é escrito pelo `startReload` do
       game.js — de propósito: a régua da cadência é a do desktop, e não um
       número que este módulo escolha para si. O fallback só existe para a arma
       que chegar aqui sem ter passado pelo `startReload`. */
    const piso = gun.reloadPerShell > 0
      ? gun.reloadPerShell
      : (gun.reloadTime || 0) / Math.max(1, (gun.magSize || 1) - (gun.mag || 0));
    if (recEstado === 'cartucho-espera' && portaArmada
        && d <= PORTA_MAX && (t - recUltimoCartuchoT) >= piso) {
      portaArmada = false;
      recEstado = 'cartucho-entrando';
      recCartuchos += 1;
      recUltimoCartuchoT = t;
      cartuchoPulso = true;
      /* CONGELADO no frame do crédito: a 72 Hz o instante em que a mão chega à
         porta escapa de qualquer amostragem de fora, e um teste que amostra
         mede outra coisa. */
      recEventoCartucho = { n: recCartuchos, distancia: d, t: tAgora, via: 'gesto' };
      /* A mão de APOIO sente o cartucho sair dela (`cartucho` sai na outra mão
         da que é pedida — ver a tabela de js/xr/xrhaptics.js); a mão da ARMA
         sente ele assentar, e esse pulso é o `recarga-pronta` que o game.js já
         emite ao creditar. Duas mãos, um evento. */
      if (tato) tato.emitir('cartucho', { mao: 'right' });
    }
  }

  function passoRecarga(gun, t, apoioMao, tato) {
    const k = fracaoRecarga(gun, t);
    if (k < 0) {
      zerarRecarga();
      return -1;
    }
    /* A ESCOPETA TEM CAMINHO PRÓPRIO. `parts.pump` é a mesma condição que o
       `startReload`/`updateReload` do game.js usa para escolher a recarga por
       cartucho: uma pergunta, uma resposta, nos dois lados. */
    if (gun.parts && gun.parts.pump) { passoCartucho(gun, t, apoioMao, tato); return k; }
    if (recPorCartucho) zerarRecarga();   // trocou de arma no meio: sem resíduo
    if (recEstado === 'ociosa') {
      /* Recarga COMEÇOU. O crédito de munição acontece só em `finishReload`, e
         é por isso que abortar no meio (coldrear) não come bala nenhuma.
         A ORIGEM é carimbada aqui, pela mesma janela da escopeta: pedido do
         PEITO há menos de `PEDIDO_JANELA` é gesto; o resto (botão Y, `KeyR`)
         é botão. */
      recOrigem = (tAgora - pedidoT) <= PEDIDO_JANELA ? 'gesto' : 'botao';
      recEstado = 'pente-fora'; recVia = null; recEvento = null; recPenteNaMao = false;
    }
    if (recEstado === 'pente-fora' && k >= FASE_PENTE_FORA) {
      recEstado = 'aguardando-pente';
      /* O PENTE-FANTASMA SÓ NASCE NO GESTO (2026-09-03). Por BOTÃO a arma
         recarrega sozinha com a coreografia de sempre (o pente do modelo
         cai e volta, game.js) — é a recarga de dois toques do POPULATION:
         ONE, "nenhum pente rastreado". Antes, o botão plantava um pente na
         mão de apoio do jogador mesmo sem ele ter pedido gesto nenhum, e
         ele ficava lá até o relógio assumir: um bloco preso à mão esquerda
         e o pente do modelo pendurado 19 cm abaixo da arma — o "cartucho
         da arma fora do lugar" do relato do dono (fotografado no kit:
         `aguardando-pente`, `xrPenteFantasma` no grafo, Y recém-apertado).
         Quem levar a mão ao peito continua ganhando o pente na mão e o
         encaixe por gesto; quem apertar Y não vê nada estranho na mão. */
      recPenteNaMao = recOrigem === 'gesto';
      if (recPenteNaMao && tato) tato.emitir('pegar', { mao: 'left' });   // o pente na mão de apoio
    }
    if (recEstado === 'aguardando-pente') {
      let d = Infinity;
      if (apoioMao) { apoioMao.getWorldPosition(_v4); d = _v4.distanceTo(_magwell); }
      if (d <= MAGWELL_MAX) encaixar('gesto', d, k, tato);
      else if (k >= FASE_LIMITE_GESTO) encaixar('tempo', d, k, tato);
    }
    return k;
  }

  /* ---------------------------------------------------------------- */
  /* As três zonas do CORPO (peito, ombro, quadril) contra a mão de apoio.
     Medidas sempre, recarregando ou não: é delas que sai a decisão do grip. */
  function lerZonas(apoio, cabeca, vista) {
    gripDPeito = gripDOmbro = gripDQuadril = gripDBoca = gripDMira = Infinity;
    if (!apoio || !cabeca) return;
    let yaw = 0;
    if (vista) { _eYaw.setFromQuaternion(_qVista.copy(vista), 'YXZ'); yaw = _eYaw.y; }
    const zona = (alvo, off) => alvo.fromArray(off).applyAxisAngle(_v5.set(0, 1, 0), yaw).add(cabeca);
    gripDPeito = _apoioMao.distanceTo(zona(_peito, PEITO_OFF));
    gripDOmbro = _apoioMao.distanceTo(zona(_ombro, OMBRO_OFF));
    gripDQuadril = _apoioMao.distanceTo(zona(_quadril, QUADRIL_OFF));
    gripDBoca = _apoioMao.distanceTo(zona(_quadril, BOCA_OFF));
    if (temSegmento) gripDMira = _apoioMao.distanceTo(_quadril.copy(_ocular).addScaledVector(_eixo, LUNETA_FRENTE));
  }

  /* ================================================================
     O GRIP ESQUERDO TEM VÁRIOS TRABALHOS, E QUEM ESCOLHE É O LUGAR DA MÃO.

     Decide UMA vez, no quadro em que o dedo desce, e vale até ele subir:

     · O LUGAR. Peito = pente (se há o que carregar), ombro = granada, quadril =
       kit, boca = comer, a mira da arma = trocar a mira, guarda-mão = segurar a
       arma, resto = agarrar o mundo. Zona sem trabalho (`pode`) não existe: com
       a vida cheia o quadril agarra o mundo como qualquer outro lugar. As zonas se
       sobrepõem de verdade (arma atravessada no peito), e ganha a mais PERTO em
       fração do próprio raio: a mão pousada no guarda-mão segura a arma mesmo
       que ele esteja na beira do peito. Empate exato, a ordem da lista.

     · A BORDA. Só o aperto que COMEÇA na zona pede o que ela dá. Aceitar o que
       já vinha apertado recarregava quem recolhia a arma ao peito com as duas
       mãos (0,24 m, 20 balas no pente) e gastava granada de quem passava o
       ombro segurando a arma.

     · A TRAVA. `js/xr/xrinteract.js` conta o tempo do grip para agarrar de
       longe; um modo que mudasse no meio do aperto abriria a porta com a
       contagem estourada, e recarregar apontado para um baú abria o baú.
     ================================================================ */
  function decidirGrip(gun, aperta, pode, mirarBotao, tato) {
    pedeRecargaPulso = pedeGranadaPulso = pedeKitMedicoPulso = pedeComerPulso = pedeMiraPulso = false;
    const naMao = coldreK < 0.5;
    /* "Há trabalho de carregador": a MESMA pergunta do `startReload` do game.js.
       Sem ela, a mão no peito com o pente cheio travaria o agarre por nada. */
    const temTrabalho = recEstado === 'aguardando-pente' || recEstado === 'cartucho-espera'
      || (recEstado === 'ociosa' && gun.mag < gun.magSize && gun.reserve > 0);
    let perto = 1 + 1e-9;   // na borda exata ainda é dentro
    gripLugar = 'agarrar';
    const zona = (nome, d, raio) => { if (d / raio < perto) { perto = d / raio; gripLugar = nome; } };
    if (naMao && temTrabalho) zona('pente', gripDPeito, PEITO_RAIO);
    if (!pode || pode.granada) zona('granada', gripDOmbro, OMBRO_RAIO);
    if (!pode || pode.kit) zona('kit', gripDQuadril, QUADRIL_RAIO);
    if (pode && pode.comer) zona('boca', gripDBoca, BOCA_RAIO);
    if (naMao) zona('apoio', gripDApoio, APOIO_PEGA);
    if (naMao && pode && pode.mira && recEstado === 'ociosa' && !engatado && !mirarBotao) zona('mira', gripDMira, LUNETA_RAIO);

    /* a mão solta que CHEGA a uma zona útil sente que chegou */
    if (gripLugar !== zonaSentida) {
      zonaSentida = gripLugar;
      if (tato && !aperta && gripLugar !== 'agarrar' && gripLugar !== 'apoio' && tAgora - zonaT >= ZONA_CARENCIA
          && (gripLugar !== 'pente' || gun.mag * 3 <= gun.magSize)) {   // no peito, só com o pente no fim
        zonaT = tAgora; tato.emitir('zona', { mao: 'left' });
      }
    }

    if (aperta && !gripAntes) {
      gripDesdeT = tAgora;
      if (prefs.apoio === 'alternar' && engatado) {   // a mão já está na arma: o toque larga
        gripModo = 'apoio'; querApoio = false;
      } else {
        gripModo = gripLugar;
        querApoio = gripModo === 'apoio';
        if (gripModo === 'granada') pedeGranadaPulso = true;
        else if (gripModo === 'kit') pedeKitMedicoPulso = true;
        else if (gripModo === 'boca') pedeComerPulso = true;
        else if (gripModo === 'mira') pedeMiraPulso = true;
        else if (gripModo === 'pente' && recEstado === 'ociosa') {
          pedeRecargaPulso = true;
          /* CARIMBO DA ORIGEM. O game.js só transforma este pulso em `KeyR` no
             quadro seguinte; quando `gun.reloading` acende, o pulso já morreu, e
             na escopeta a origem é a diferença entre "a mão manda" e "o relógio
             manda". */
          pedidoT = tAgora;
        }
      }
    } else if (!aperta) {
      gripModo = 'livre';
      if (prefs.apoio !== 'alternar' || !engatado) querApoio = false;
    }
    gripAntes = aperta;
  }

  /* a linha entre as mãos: 'chega' (a mão ainda vem), 'vale', 'sai' (a mão vai) */
  const _relMao = new THREE.Vector3(), _velMao = new THREE.Vector3();
  /* o pulso, no referencial do rig: girar o mundo pelo analógico não gasta o resíduo */
  const _pulsoAntes = new THREE.Quaternion(), _velPulso = new THREE.Vector3();
  let temPulso = false, fugiu = false, semVer = 0;   // semVer: s com as duas mãos na arma e o aparelho sem ver uma delas
  let linha = 'chega', forcaMax = 0, linhaT = 0, temRel = false;
  function soltarLinha() {
    if (refValida) _residuo.copy(_q1).invert().multiply(_qBase);   // a arma fica onde estava
    refValida = false;
  }

  /* No corte a lâmina começa apontada para o lado: o golpe espera ela cruzar a
     frente da vista, e sai de qualquer jeito quando o braço para. */
  const _mAntes = new THREE.Vector3(), _mAgora = new THREE.Vector3(), _lamina = new THREE.Vector3();
  let golpePulso = false, golpeEm = 'pronto', golpeV = 0, temMao = false;
  function lerGolpe(gun, mao, dt, vista, livre) {
    golpePulso = false;
    _mAgora.setFromMatrixPosition(mao.matrix);
    const v = temMao && dt > 0 ? _mAgora.distanceTo(_mAntes) / dt : 0;
    _mAntes.copy(_mAgora); temMao = true;
    if (!gun.melee || !livre) { golpeV = 0; golpeEm = 'pronto'; return; }
    if (v < GOLPE_SALTO) golpeV += (v - golpeV) * (1 - Math.exp(-dt / GOLPE_TAU));
    if (golpeEm === 'pronto' && golpeV >= GOLPE_VEL) golpeEm = 'indo';
    if (golpeEm === 'indo') {
      _lamina.copy(_muzzleMundo).sub(_gripMundo).normalize();
      const naFrente = !vista || _lamina.dot(_v5.set(0, 0, -1).applyQuaternion(vista)) >= GOLPE_VISTA;
      if (naFrente || golpeV < GOLPE_VEL) { golpePulso = true; golpeEm = 'foi'; }
    }
    if (golpeEm === 'foi' && golpeV < GOLPE_REARME) golpeEm = 'pronto';
  }

  /* ================================================================
     DE ONDE O TIRO SAI QUANDO A ARMA ESTÁ ENFIADA NA PAREDE.

     Em VR nada segura a mão do jogador: a 0,5 m de uma parede de 26 cm a boca
     do fuzil fica do outro lado, e o tiro, que nasce na estação da boca,
     matava quem estava atrás. A regra: o tiro só parte de onde se chega, sem
     furar nada, a partir do CORPO — corpo → cabeça → ocular → ao longo da LINHA
     DE MIRA até a boca. O primeiro sólido nesse caminho é onde ele bate.

     É a linha de mira que se testa, não o cano: a alça fica 6 a 20 cm acima
     dele, e quem vê o alvo por cima da mureta acerta mesmo com o cano roçando
     nela. E quando só a ocular está tapada (cabeça atrás da quina ou abaixo do
     topo), basta a CULATRA estar à vista.

     `null` = caminho livre: o tiro sai como sempre. Senão, de onde o raio
     parte, para onde, e a `boca` visível (traçante, foguete) do lado de cá.
     ================================================================ */
  function saidaDoTiro({ corpo, cabeca, ocular, dir, boca, bloqueio }) {
    const barra = (a, b) => {   // distância até o sólido entre a e b, ou -1
      const L = _tD.copy(b).sub(a).length();
      if (L < 1e-4) return -1;
      const h = bloqueio(a, _tD.multiplyScalar(1 / L), L);
      return h < L ? h : -1;
    };
    const preso = (de, rumo, h) => ({ origem: de.clone(), rumo: rumo.clone(),
      boca: de.clone().addScaledVector(rumo, Math.max(0, h - 0.05)) });
    let h = barra(corpo, cabeca);
    if (h >= 0) return preso(corpo, _tD, h);
    _tA.copy(ocular);
    let alcance = Math.max(0, _tB.copy(boca).sub(ocular).dot(dir));
    h = barra(cabeca, _tA);
    if (h >= 0) {
      _tB.copy(_tD);
      _tA.addScaledVector(dir, -CULATRA); alcance += CULATRA;
      if (barra(cabeca, _tA) >= 0) return preso(cabeca, _tB, h);
    }
    if (!(alcance > 1e-4)) return null;
    h = bloqueio(_tA, dir, alcance);
    return h < alcance ? preso(_tA, dir, h) : null;
  }

  /* O aparelho ainda VÊ as mãos? `emulatedPosition` é a resposta do WebXR para a
     posição inferida, e pose nula é mão sem pose nenhuma. Fora do quadro da sessão
     (teste que roda o laço à mão) o `getPose` lança: vale o normal. E o aviso só vale
     de aparelho que já disse "estou vendo": o emulador diz sempre que adivinha. */
  let jaViu = false, cegoT = 0;
  function semRastreio(xr) {
    const quadro = xr && xr.getFrame && xr.getFrame(), ref = quadro && xr.getReferenceSpace(), s = ref && xr.getSession();
    if (!s) return false;
    let cego = false;
    try {
      for (const f of s.inputSources) {
        if (!f.gripSpace || f.handedness === 'none') continue;
        const pose = quadro.getPose(f.gripSpace, ref);
        if (!pose || pose.emulatedPosition) cego = true; else jaViu = true;
      }
    } catch { return false; }
    return cego && jaViu;
  }

  /* Uma passada por frame, DEPOIS do applyFpsCamera (que escreve a pose de
     desktop no mesmo objeto). Tudo é calculado em mundo e convertido para o
     espaço do PAI no fim — assim funciona com a arma pendurada no punho ou,
     se o gripSpace não existir, no raio de mira, sem mudar uma linha. */
  function aplicar({
    gun, weaponRoot, punho, raio, apoio, cabeca, dt = 0, oculto = false,
    /* NOVOS, e todos OPCIONAIS de propósito: sem a fiação do game.js este
       módulo se comporta exatamente como antes (arma sempre na mão, sem guia,
       sem coreografia de recarga). Fiação pela metade não pode piorar o jogo. */
    t = 0, vista = null, empunhar, apoioBotao, mirarBotao = false, tato = null,
    /* quanto o grip esquerdo está apertado, 0..1: os dedos abrem antes de o botão largar */
    apoioForca,
    /* `renderer.xr`: diz quando o aparelho está adivinhando a posição da mão */
    xr = null,
    /* as câmeras da sessão (`renderer.xr.getCamera().cameras`) e o pai delas */
    olhos = null, rig = null,
    /* { kit, granada, comer, mira }: o que o aperto faria AGORA. Sem ele, kit e
       granada valem sempre e as outras duas não existem. */
    pode = null,
    /* quanto o gatilho está afundado, 0..1: o dedo que aperta levanta a arma */
    gatilho = 0,
  } = {}) {
    const mao = punho || raio;
    if (!gun || !gun.group || !weaponRoot || !weaponRoot.parent || !mao || !raio) return null;

    if (!vivo && WeaponRig.colimar) WeaponRig.colimar(true);
    vivo = true;
    tAgora = t;
    if (gunAtual && gunAtual !== gun) {
      if (tato) tato.emitir('troca', { mao: 'right' });
      devolverPente(gunAtual);
    }
    gunAtual = gun; peloBotao = !!mirarBotao;
    const geo = geometriaDe(gun);
    ajustarMiraNo(gun, geo);

    /* EMPUNHADURA. `undefined` = ninguém ligou o botão ainda: a arma fica na
       mão, que é o comportamento de antes desta rodada. */
    const empunhada = empunhar === undefined ? true : !!empunhar;
    if (empunhada !== empunhadaAntes) {
      if (tato) tato.emitir(empunhada ? 'pegar' : 'coldre', { mao: 'right' });
      empunhadaAntes = empunhada;
    }
    /* Passo LINEAR e não amortecido: `COLDRE_ANIM` é uma duração declarada em
       segundos, e um `damp` exponencial nunca chega ao fim — o que deixaria a
       arma "quase guardada" para sempre e o teste sem número inteiro para
       cobrar. */
    const passoColdre = COLDRE_ANIM > 0 ? Math.max(0, dt) / COLDRE_ANIM : 1;
    coldreK = clamp01(coldreK + (empunhada ? -passoColdre : passoColdre));

    mao.updateWorldMatrix(true, false);
    raio.updateWorldMatrix(true, false);
    weaponRoot.parent.updateWorldMatrix(true, false);
    mao.getWorldPosition(_punhoMundo);

    /* ---- direção do cano ---- */
    raio.getWorldQuaternion(_q1);                     // -Z = para onde o controle aponta; o roll segue o pulso

    /* ================================================================
       A SEGUNDA MÃO.

       ONDE: na LINHA do cano, não num ponto. A âncora `supportHand` fica a
       0,94 m do ombro no fuzil e o braço tem 0,59 m: num ponto só, ninguém
       pega. O pé da perpendicular corre pelo segmento `gripR → muzzle`, e a
       mão segura onde alcança.

       QUANDO: só com o grip apertado ali. Pegava a 0,20 m da linha SEM botão,
       e a mão que ia ao peito, ao ombro ou ao relógio passava por essa faixa e
       levava a arma. É o verbo do POPULATION: ONE ("Reach forward and use your
       grab button to two hand your gun").

       UMA MÃO, UM TRABALHO: carregando pente ou cartucho ela não segura a arma
       (senão o apoio gira a arma, a arma move a porta e a mão persegue um alvo
       que foge dela).
       ================================================================ */
    const carregandoCartucho = recPorCartucho && recOrigem === 'gesto'
      && (recEstado === 'cartucho-espera' || recEstado === 'cartucho-entrando');
    const podeApoiar = coldreK < 0.5 && !recPenteNaMao && !carregandoCartucho;
    gripDApoio = Infinity;
    if (apoio) {
      apoio.updateWorldMatrix(true, false);
      apoio.getWorldPosition(_apoioMao);
    }
    if (apoio && temSegmento) {
      _eixoLocal.copy(_muzzleMundo).sub(_gripMundo);
      const comp = _eixoLocal.length() || 1;
      _eixoLocal.multiplyScalar(1 / comp);
      /* a arma na mão e, mirando pelo botão, a arma DESENHADA */
      for (let i = _puxao.lengthSq() > 1e-6 ? 1 : 0; i >= 0; i--) {
        _v6.copy(_gripMundo).addScaledVector(_puxao, i);
        const s = Math.max(0, Math.min(comp, _v5.copy(_apoioMao).sub(_v6).dot(_eixoLocal)));
        _v6.addScaledVector(_eixoLocal, s);
        const d = _apoioMao.distanceTo(_v6);
        if (d < gripDApoio) { gripDApoio = d; _apoioMundo.copy(_v6); }
      }
    }
    lerZonas(apoio, cabeca, vista);
    decidirGrip(gun, !!apoioBotao, pode, mirarBotao, tato);
    lerGolpe(gun, mao, dt, vista, coldreK < 0.5 && !oculto && temSegmento);

    const vao = apoio ? _apoioMao.distanceTo(_punhoMundo) : 0;
    /* RASTREIO PERDIDO. Uma mão tampa a outra das câmeras do headset e o aparelho
       passa a ADIVINHAR onde ela está: escorrega uns centímetros e volta num
       quadro. Dela ainda se sabe o giro e o botão; a posição não gira a arma nem
       a tira da mão até o aparelho voltar a ver — ou até `CEGO_MAX`: dali em diante
       melhor a posição adivinhada que uma segunda mão que não manda nada. */
    const cego = (engatado || !jaViu) && semRastreio(xr) && engatado, voltou = cegoT > 0 && !cego;
    cegoT = cego ? cegoT + dt : 0; if (cego) semVer += dt;
    const perdida = voltou || (cego && cegoT < CEGO_MAX);
    if (querApoio && podeApoiar && !engatado && gripDApoio <= APOIO_PEGA && vao >= VAO_MIN) { engatado = true; fugiu = false; }
    else if (engatado && (!querApoio || !podeApoiar || (!perdida && (gripDApoio >= APOIO_SOLTA
        || vao < VAO_MIN * 0.7 || (refValida && _qBase.angleTo(_q1) > APOIO_ANGULO))))) {
      engatado = false;
      fugiu = querApoio && podeApoiar && vao >= VAO_MIN * 0.7;   // a mão foi embora com o grip apertado
      querApoio = querApoio && !podeApoiar && prefs.apoio !== 'alternar';   // escapou da mão: só outro aperto pega de novo
    }
    temApoio = engatado;
    if (temApoio !== apoiavaAntes) {
      apoiavaAntes = temApoio;
      if (temApoio && tato) { tato.emitir('apoio', { mao: 'left' }); tato.emitir('apoio', { mao: 'right' }); }
      forcaMax = linhaT = 0;
      if (!temApoio) soltarLinha();
    }
    /* A MÃO QUE CHEGA E A QUE VAI EMBORA NÃO GIRAM A ARMA. O jogador aperta com
       a mão ainda a caminho e abre os dedos com ela já saindo; valendo a linha
       entre as mãos nesses instantes, o cano levava 10° no aperto a 75 % do gesto
       e 11 a 33° quando a mão saía 0,10 a 0,15 s antes de o botão largar. Chegando,
       a linha só vale quando a mão para; dedos abrindo, a arma fica onde está. Mão
       rápida com o grip FECHADO continua mandando: é quem vira a arma de repente. */
    _v1.set(0, 0, 0);
    if (apoio) _v1.copy(_apoioMao).sub(_punhoMundo).applyQuaternion(_qVira.copy(_q1).invert());
    if (dt > 0 && temRel && apoio) _velMao.lerp(_v2.copy(_v1).sub(_relMao).divideScalar(dt), 1 - Math.exp(-dt / LINHA_TAU));
    _relMao.copy(_v1); temRel = !!apoio;
    const forca = apoioForca === undefined || prefs.apoio === 'alternar' ? 1 : apoioForca;
    forcaMax = Math.max(forcaMax - LINHA_AFROUXA * Math.max(0, dt), forca); linhaT += Math.max(0, dt);
    if (!temApoio) linha = 'chega';
    else if (perdida) { if (linha !== 'sai') soltarLinha(); linha = 'sai'; linhaT = 0; }
    else if (forca < forcaMax * LINHA_DEDOS) { soltarLinha(); linha = 'sai'; linhaT = 0; }
    else if (linha !== 'vale' && (_velMao.length() < LINHA_PARA || linhaT > LINHA_ESPERA)) linha = 'vale';
    /* ---- rotação de mundo do quadro óptico (-Z = cano, +Y ≈ topo da mão) ----
       A LINHA ENTRE AS MÃOS manda na arma pelo quanto ela GIROU desde o engate,
       não pelo valor absoluto. O guarda-mão desenhado fica acima do punho (19°
       no fuzil), então igualar o cano à linha empinava a arma nesse tanto toda
       vez que a mão encostava — o "aim shift when gripping with the off-hand"
       da referência §2.2 — e o filtro que disfarçava o salto deixava a arma
       120 ms atrás da mão, contra B2. */
    if (rig) rig.getWorldQuaternion(_qRig); else _qRig.identity();
    /* A ARMA FICA ONDE AS DUAS MÃOS A DEIXARAM. Virando 30° com as duas, o pulso
       vira uns 18; ao soltar, a arma voltava os 12 sozinha, com a mão parada. Agora
       quem gasta essa diferença é o próprio pulso: a cada grau que ele anda, ela
       fecha até meio. O que passa de `RESIDUO_FICA`, e o que a mão que fugiu
       arrastou, volta na hora como antes. */
    _qVira.copy(_qRig).invert().multiply(_q1);
    if (dt > 0) {
      _q2.copy(_pulsoAntes).invert().multiply(_qVira);                 // quanto o pulso virou neste quadro
      const w = temPulso ? 2 * Math.min(1, Math.hypot(_q2.x, _q2.y, _q2.z)) * Math.sign(_q2.w || 1) : 0;
      _v2.set(_q2.x, _q2.y, _q2.z); if (_v2.lengthSq() > 1e-16) _v2.normalize().multiplyScalar(w / dt); else _v2.set(0, 0, 0);
      _velPulso.lerp(_v2, 1 - Math.exp(-dt / PULSO_TAU));
      _pulsoAntes.copy(_qVira); temPulso = true;
    }
    const falta = 2 * Math.acos(Math.min(1, Math.abs(_residuo.w))), volta = 1 - Math.exp(-SUAVIZA_MAOS * Math.max(0, dt));
    if (linha === 'vale' || fugiu) _residuo.slerp(_qVira.identity(), volta);
    else if (linha !== 'sai' && falta > 1e-4) {
      const anda = Math.max(0, _velPulso.length() - PULSO_QUIETO) * Math.max(0, dt) / 2;
      _residuo.slerp(_qVira.identity(), Math.min(1, (anda + Math.max(0, falta - RESIDUO_FICA) * volta) / falta));
    }
    _qBase.copy(_q1).multiply(_residuo);
    if (temApoio && linha === 'vale') {
      _dirMaos.copy(_apoioMao).sub(_punhoMundo);
      const L = _dirMaos.length();
      if (!refValida) {
        _apoioRef.copy(_dirMaos).applyQuaternion(_qVira.copy(_qBase).invert());
        _rumo.set(0, 0, -1).applyQuaternion(_qBase).applyQuaternion(_qVira.copy(_qRig).invert());
        refValida = true;
      }
      _dirMaos.multiplyScalar(1 / L);
      /* ESCORREGAR NÃO É VIRAR. Com a mão a 3 cm do eixo, puxá-la de 28 para 7 cm
         gira a linha entre as mãos 17°, e a arma ia junto. Dois rumos explicam a
         mão onde ela está: o que segue a linha, e o que a deixa à mesma distância
         do cano. Virando, os dois andam iguais e a arma vai 1:1; escorregando, eles
         se afastam, um para cada lado, e a arma fica parada entre eles. */
      _qLinha.copy(_qBase).premultiply(_qVira.setFromUnitVectors(_v2.copy(_apoioRef).normalize().applyQuaternion(_qBase), _dirMaos));
      const { x, y, z } = _apoioRef, fundo = Math.sqrt(Math.max(L * L - x * x - y * y, L * L / 4)) * (z > 0 ? 1 : -1);
      _qVira.setFromUnitVectors(_v2.set(x, y, fundo).normalize().applyQuaternion(_qBase), _dirMaos).multiply(_qBase);
      _v5.set(0, 0, -1).applyQuaternion(_qVira);                    // o rumo que mantém a distância ao cano
      _qBase.copy(_qLinha); _qVira.copy(_qLinha).invert();           // daqui em diante, visto do rumo da linha
      _v5.applyQuaternion(_qVira); _v6.copy(_rumo).applyQuaternion(_qRig).applyQuaternion(_qVira);
      const entre = (b, eu) => Math.max(Math.min(0, b), Math.min(Math.max(0, b), eu));
      const lado = entre(Math.atan2(_v5.x, -_v5.z), Math.atan2(_v6.x, -_v6.z)), alto = entre(Math.asin(_v5.y), Math.asin(Math.max(-1, Math.min(1, _v6.y))));
      _v5.set(Math.sin(lado) * Math.cos(alto), Math.sin(alto), -Math.cos(lado) * Math.cos(alto));
      _qBase.multiply(_qVira.setFromUnitVectors(_v6.set(0, 0, -1), _v5));
      // a média, e não o último: com o último, cada empurrão do tremor ficava e a arma andava 2°
      _rumo.lerp(_v6.set(0, 0, -1).applyQuaternion(_qBase).applyQuaternion(_qVira.copy(_qRig).invert()), 1 - Math.exp(-dt / LINHA_MEDIA)).normalize();
      // onde a mão ficou vira a referência, sem mexer na arma: a folga entre os dois rumos fecha sozinha
      _apoioRef.lerp(_v2.copy(_dirMaos).multiplyScalar(L).applyQuaternion(_qVira.copy(_qBase).invert()), 1 - Math.exp(-dt / LINHA_ASSENTA));
    }
    /* A ARMA FIRME: o tremor e o puxão do dedo morrem aqui, ANTES da pose —
       a mira desenhada e o tiro leem a mesma. No referencial do rig: girar o
       mundo pelo analógico não é a mão se mexendo. */
    _q2.copy(_qBase).premultiply(_qVira.copy(_qRig).invert());
    Firmeza.passo(_q2, dt, { duas: temApoio, gatilho, peso: (PEGADA[arsenal.indexOf(gun)] || PEGADA[0]).peso });
    _q2.premultiply(_qRig);

    /* ---- para o espaço do pai (o punho, ou o raio se não houver grip) ---- */
    weaponRoot.parent.getWorldQuaternion(_q1);
    _q1.invert();
    weaponRoot.quaternion.copy(_q1).multiply(_q2).multiply(geo.qAlinha);

    /* ---- A INCLINAÇÃO DA RECARGA, QUE AGORA SOBREVIVE ----
       Ela era escrita pelo game.js em `weaponRoot.quaternion` e apagada por
       esta função no frame seguinte: no headset o gesto simplesmente não
       existia. Calculada AQUI, ela entra antes da posição — e isso não é
       detalhe de ordem, é o que mantém a arma na mão: a posição é derivada de
       `palma − q·gripR`, então girar ANTES gira a arma EM TORNO da palma, e
       `gripR` continua exatamente em cima dela (B1). Girar depois, ou somar
       deslocamento como o desktop faz (`−tilt·0,07` em Y), desgrudaria a arma
       do punho — que é o defeito que este módulo inteiro veio consertar. */
    const kRec = fracaoRecarga(gun, t);
    if (kRec >= 0) {
      const cant = suave(kRec, 0, 0.16) * (1 - suave(kRec, 0.8, 0.97)) * RECARGA_CANT;
      _eCant.set(cant * 0.32, 0, -cant * 0.38);
      weaponRoot.quaternion.multiply(_qCant.setFromEuler(_eCant));
    }

    _mInv.copy(weaponRoot.parent.matrixWorld).invert();
    _v1.copy(_punhoMundo).applyMatrix4(_mInv);        // a palma, no espaço do pai
    _v2.copy(geo.grip).applyQuaternion(weaponRoot.quaternion);
    weaponRoot.position.copy(_v1).sub(_v2);           // gripR EM CIMA da palma

    /* ---- O COLDRE ----
       Soltar não é DERROPAR: a arma vai para as costas. Num battle royale
       largar a arma no chão por erro de botão é perder a partida, e nenhuma
       fonte do gênero pede isso — o Alyx guarda em coldre de corpo, o
       Contractors deixa até recarregar a arma coldreada. O alvo é montado no
       espaço da VISTA (yaw da cabeça) porque coldre é do CORPO: pendurado na
       mão ele andaria junto com o que se está tentando guardar. */
    if (coldreK > 0 && cabeca) {
      let yaw = 0;
      if (vista) { _eYaw.setFromQuaternion(_qVista.copy(vista), 'YXZ'); yaw = _eYaw.y; }
      _v4.fromArray(COLDRE_OFF).applyAxisAngle(_v5.set(0, 1, 0), yaw).add(cabeca);
      _v4.applyMatrix4(_mInv);                        // o coldre, no espaço do pai
      /* a arma deitada nas costas: cano para baixo, culatra para fora */
      _eYaw.set(-Math.PI * 0.42, yaw, 0.35);
      _qCant.setFromEuler(_eYaw);
      _q2.copy(_q1).multiply(_qCant).multiply(geo.qAlinha);
      weaponRoot.quaternion.slerp(_q2, coldreK);
      _v2.copy(geo.grip).applyQuaternion(weaponRoot.quaternion);
      _v4.sub(_v2);
      weaponRoot.position.lerp(_v4, coldreK);
    }

    /* ---- a culatra na cara: a arma some, não é empurrada (ver CABECA_RAIO) ---- */
    _ocular.copy(geo.eye).applyQuaternion(weaponRoot.quaternion).add(weaponRoot.position)
      .applyMatrix4(weaponRoot.parent.matrixWorld);
    naCara = !!cabeca && _ocular.distanceTo(cabeca) < CABECA_RAIO;
    /* LANÇADOR NO OMBRO: a luneta encosta no rosto e é ali que ela deve estar.
       O que não pode é a cabeça entrar no TUBO — é a ele que se mede. */
    if (cabeca && geo.tubo) {
      _v1.copy(cabeca).applyMatrix4(_mInv).sub(weaponRoot.position)
        .applyQuaternion(_qCant.copy(weaponRoot.quaternion).invert());
      const [x, y, z0, z1] = geo.tubo;
      naCara = _v1.z > z0 && _v1.z < z1 && Math.hypot(_v1.x - x, _v1.y - y) < CABECA_RAIO;
    }
    weaponRoot.visible = !oculto && !naCara;

    /* ---- o SEGMENTO da arma no MUNDO, para o engate da próxima passada ----
       Uma passada de atraso, que é o que o código já fazia com a âncora: o
       engate do frame N usa a arma como ela ficou no frame N−1, e a alternativa
       (recalcular a pose duas vezes) custaria o dobro para mudar milímetros. */
    if (geo.muzzle) {
      _gripMundo.copy(geo.grip).applyQuaternion(weaponRoot.quaternion).add(weaponRoot.position)
        .applyMatrix4(weaponRoot.parent.matrixWorld);
      _muzzleMundo.copy(geo.muzzle).applyQuaternion(weaponRoot.quaternion).add(weaponRoot.position)
        .applyMatrix4(weaponRoot.parent.matrixWorld);
      temSegmento = true;
    } else temSegmento = false;

    /* ---- ADS FÍSICO: o olho está atrás da ocular e perto do eixo? ----
       O EIXO SAI DA POSE FINAL, não de `_qBase`, que é a direção ANTES da
       inclinação da recarga e do coldre: o descasamento é de até 13°.
       E O OLHO É UM DOS DOIS, o que estiver mais perto do eixo: medido do
       centro da cabeça, quem punha o olho exatamente na mira ficava com 3 cm
       de desvio e o ADS parava em 0,63. */
    _qPai.copy(_q1).invert();
    _eixo.copy(geo.bore).applyQuaternion(weaponRoot.quaternion).applyQuaternion(_qPai).normalize();
    let alvo = 0;
    if (cabeca) lerOlhos(olhos, rig, cabeca);
    if (cabeca && geo.temMira) {
      let recuo = 0, desvio = Infinity;
      for (const olho of _olhos) {
        _v1.copy(olho).sub(_ocular);
        const proj = _v1.dot(_eixo);
        const d = _v2.copy(_v1).addScaledVector(_eixo, -proj).length();
        if (d < desvio) { desvio = d; recuo = -proj; }  // positivo = olho ATRÁS da ocular
      }
      medida = { recuo, desvio };
      if (recuo >= RECUO_MIN && recuo <= RECUO_MAX) {
        /* borda suave nas duas pontas da janela: nada de ADS piscando quando o
           jogador segura a arma bem na fronteira */
        const janela = Math.min(1, (recuo - RECUO_MIN) / 0.05, (RECUO_MAX - recuo) / 0.10);
        alvo = clamp01(janela) * clamp01(1 - desvio / PERP_MAX);
      }
    } else if (cabeca) {
      medida = { recuo: 0, desvio: cabeca.distanceTo(_ocular) };
    }
    /* ADS POR BOTÃO (pedido do dono, 2026-08-29, revogando "ADS só por
       gesto físico" — ver o item 4 do cabeçalho deste arquivo, que descrevia
       a decisão ANTERIOR). Sem esta linha o botão só mexia `mouse.aiming`
       (espalhamento/retículo) e a arma ficava PARADA na pose de quadril —
       medido: 0,00 m de deslocamento segurando o gatilho, a mesma queixa que
       este módulo inteiro existe para resolver ("não consigo ver o buraco da
       mira da arma"). O botão força o mesmo alvo que o gesto físico chegaria
       a produzir sozinho — a transição continua sendo o MESMO `damp` suave
       de sempre, então "curta, estável e confortável" não muda, só o que a
       destrava. */
    if (mirarBotao) alvo = 1;
    /* Arma guardada não mira: o ADS é uma medida do olho contra a ocular, e com
       a arma nas costas essa medida existe mas não significa nada. */
    if (coldreK > 0.5) alvo = 0;
    adsT = damp(adsT, alvo, SUAVIZA_ADS, dt);

    /* O PUXÃO DE VERDADE (2026-08-30) — sem isto, `adsT` só alimentava a
       opacidade do guia e o retículo; a arma em si nunca saía da pose de
       quadril, seja o ADS medido pelo gesto físico OU pelo botão. Medido:
       0,00 m de deslocamento com o gatilho segurado, produto sem essa linha
       — relato do dono no aparelho: "eu deveria ver a MIRA da arma, não a
       arma". Aplicado AGORA, depois de `alvo`/`adsT` já medidos contra a
       pose NATURAL: se o puxão viesse antes, a medida do PRÓXIMO frame
       compararia o olho contra uma ocular que o próprio puxão moveu — um
       raio perseguindo o próprio rabo. E antes do `updateWorldMatrix` de
       baixo, para que poço do carregador, porta e o tiro (por
       `fonteDaMira`, item 3 do cabeçalho) leiam a pose JÁ puxada — mira e
       tiro continuam na mesma reta.
       Só desloca em linha reta: da ocular NATURAL até um ponto a
       `RECUO_ALVO_BOTAO` do olho AO LONGO DO EIXO ÓPTICO (`_eixo`, que é
       `geo.bore` levado ao mundo pela pose final — a mesma reta que a medida
       do ADS físico usa). Isso põe o OLHO SOBRE O EIXO da mira: desvio zero,
       ponto no centro da lente. A versão anterior (2026-08-30) puxava ao
       longo de `gripR → muzzle`, que é OUTRA reta — o punho fica abaixo e
       atrás do cano, e o ângulo entre as duas deixava a ocular ~6 cm FORA
       da linha do olho: o jogador via a ÓPTICA acima da vista e o ponto
       vermelho desenhado no corpo da arma, abaixo dela (fotografado no kit
       emulado, 2026-09-03). Era exatamente "vejo a arma, não a mira".
       O OLHO É O DOMINANTE (`prefs.olho`), não o centro da cabeça: no meio do
       nariz nenhum dos dois vê pela mira, e a massa cobria um ponto a 0,9–1,3 m
       de onde o tiro caía a 25 m.
       Nunca converge NO olho (ficaria `naCara`, que SOME a arma — o oposto
       do pedido).
       SÓ COM `mirarBotao`, NUNCA só por `adsT > 0`. O gesto físico sozinho já
       mede a mão de verdade contra a ocular; empurrar a arma TAMBÉM nesse
       caso desalinha a posição real do controle da posição medida, e a
       medida do PRÓXIMO frame passa a comparar o olho contra uma ocular que
       o puxão do frame anterior moveu — corrompeu exatamente o teste do
       gesto físico puro (`test/xr-weapon.test.js`, "mirar é FÍSICO"), que
       não aperta botão nenhum. E só com MIRA (`geo.temMira`): a faca não tem
       ocular, e puxar o eixo punho→boca dela pro olho seria uma lâmina na
       cara. */
    _puxao.set(0, 0, 0);
    if (mirarBotao && geo.temMira && cabeca && adsT > 0.001) {
      _v7.copy(_olhos[prefs.olho === 'esquerdo' ? 0 : 1])
        .addScaledVector(_eixo, RECUO_ALVO_BOTAO);   // ocular ALVO, no mundo
      _v8.copy(_ocular);                    // ocular NATURAL (calculada linhas acima), no mundo
      _puxao.copy(_v7).sub(_v8).multiplyScalar(adsT);
      weaponRoot.parent.worldToLocal(_v8);  // ambas convertidas pro espaço do PAI de
      weaponRoot.parent.worldToLocal(_v7);  // weaponRoot — o mesmo espaço de weaponRoot.position
      weaponRoot.position.addScaledVector(_v9.copy(_v7).sub(_v8), adsT);
    }

    /* O COICE GIRA EM TORNO DA PALMA, e é o de VR (`PEGADA`): o do monitor, que
       o game.js escreve aqui, é desenho de tela e deixava 1,74° no cano do
       fuzil para o tiro seguinte da rajada. */
    const kick = gun.group.parent;
    if (kick && kick !== weaponRoot) {
      const k = Coice.passo(dt) * (temApoio ? DUAS_MAOS : 1), p = Coice.pegada;
      kick.rotation.set(k * p.sobe * Math.PI / 180, 0, 0);
      _v2.copy(geo.grip).applyEuler(kick.rotation);
      kick.position.set(0, 0, k * p.recua).add(geo.grip).sub(_v2);
    }

    /* As matrizes de mundo da arma acabaram de ficar velhas (mudamos a pose do
       `weaponRoot` nesta função). Tudo daqui para baixo lê nós FILHOS — a mira,
       o poço do carregador, a mão do modelo — e ler antes de atualizar mediria
       a pose do frame passado. */
    weaponRoot.updateWorldMatrix(false, true);
    weaponRoot.getWorldPosition(_desenhadaP); weaponRoot.getWorldQuaternion(_desenhadaQ); temDesenhada = true;

    /* ---- o poço do carregador, no mundo ----
       Âncora INDEPENDENTE deste módulo: é o nó `mag` do modelo desenhado. Onde
       ele não existe (arma sem pente animado), cai no punho, que também é
       geometria do modelo. */
    if (gun.parts && gun.parts.mag) gun.parts.mag.getWorldPosition(_magwell);
    else _magwell.copy(geo.grip).applyQuaternion(weaponRoot.quaternion).add(weaponRoot.position)
      .applyMatrix4(weaponRoot.parent.matrixWorld);

    /* ---- a porta de carregamento, no mundo ----
       Mesma regra do poço: a âncora `ejection` é do PERFIL da arma, calibrada
       contra o modelo desenhado, e não é gerada aqui. `gun.group` já está com a
       matriz de mundo em dia (o `updateWorldMatrix` logo acima desceu por ele),
       então basta transformar — `localToWorld` não atualiza matriz nenhuma, e
       chamá-lo sem a atualização mediria a pose do frame passado. */
    if (geo.porta) _porta.copy(geo.porta).applyMatrix4(gun.group.matrixWorld);
    else _porta.copy(_magwell);

    /* ---- a proximidade da janela, SÓ para o háptico (nada é desenhado) ---- */
    const mostraGuia = !oculto && !naCara && coldreK < 0.5 && geo.temMira && weaponRoot.visible;
    guiaPerto = mostraGuia ? proximidadeDaJanela(medida.recuo, medida.desvio) : 0;

    /* Háptico da janela, na BORDA e com carência — ver MIRA_CARENCIA_MS. */
    const dentroDaJanela = guiaPerto >= 1 && adsT > 0.35;
    if (dentroDaJanela && !miraDentroAntes && (t * 1000 - miraUltimoPulso) >= MIRA_CARENCIA_MS) {
      if (tato) tato.emitir('mira', { mao: 'right' });
      miraUltimoPulso = t * 1000;
    }
    miraDentroAntes = dentroDaJanela;

    /* ---- A RECARGA, COM A MÃO DE VERDADE ---- */
    const maoApoio = apoio || null;
    passoRecarga(gun, t, maoApoio, tato);

    /* O PENTE-FANTASMA na mão de apoio, e a MÃO DO MODELO parando de mentir.
       Enquanto o jogador carrega o pente, a mão esquerda do boneco vai para
       onde a mão DELE está (limitada a `MAO_ALCANCE`, para o antebraço não
       esticar); e o pente da arma fica FORA até a mão chegar ao poço — que é o
       acoplamento que faltava: hoje o pente volta sozinho no relógio, com a mão
       do jogador parada em outro lugar. */
    /* na escopeta é um CARTUCHO: some ao entrar na arma, e o próximo aparece
       na mão quando ela se afasta da porta para buscá-lo */
    const levaCartucho = recPorCartucho && recOrigem === 'gesto' && recEstado === 'cartucho-espera' && gun.reserve > 0;
    const leva = !!maoApoio && (recPenteNaMao || levaCartucho);
    if (leva) criarPente(gun);
    if (penteFantasma) noGrafo(penteFantasma, maoApoio || penteFantasma.parent, leva);
    if (levaCartucho && !levavaCartucho && tato) tato.emitir('pegar', { mao: 'left' });
    levavaCartucho = levaCartucho;
    gun.recargaNaMao = gun.reloading && recOrigem === 'gesto';
    // o carregador está na mão: o da arma não fica pendurado embaixo dela
    if (gun.pecas && gun.pecas.mag) gun.pecas.mag.visible = !recPenteNaMao;

    /* a telha da 12 volta para a frente com um tranco na mão que a segura */
    if (gun.parts && gun.parts.pump && !gun.auto) {
      const atras = gun.cycleT > 0 && gun.cycleT < gun.cycleDur * 0.5;
      if (atras && !telhaAtras && temApoio && tato) tato.emitir('cartucho', { mao: 'right' });
      telhaAtras = atras;
    }

    const magProc = gun.parts && gun.parts.mag && gun.parts.mag.userData
      && gun.parts.mag.userData.authority !== 'clip' && gun.parts.mag.userData.base;
    if (magProc && (recEstado === 'pente-fora' || recEstado === 'aguardando-pente')) {
      const b = gun.parts.mag.userData.base;
      gun.parts.mag.position.y = b.y - 0.19;
      gun.parts.mag.rotation.x = b.rx - 0.55;
    }

    if (gun.parts && gun.parts.handL && gun.parts.handL.userData && gun.parts.handL.userData.base) {
      const hb = gun.parts.handL.userData.base;
      if (temApoio && geo.muzzle) {
        /* A mão do modelo pousa no GUARDA-MÃO desenhado e desliza com a real,
           limitada ao trecho em que há onde segurar (`trilho` do perfil): o
           alvo fica sempre dentro da arma, e a arma nunca estica. */
        const no = gun.parts.handL, e = no.userData.empunha;
        no.position.copy(hb.p);
        if (e && e.trilho) {
          maoApoio.getWorldPosition(_v4);
          gun.group.worldToLocal(_v4);
          no.position.z += Math.min(e.trilho[1], Math.max(e.trilho[0], _v4.z)) - e.centro.z;
        }
      } else if ((recPenteNaMao || carregandoCartucho) && maoApoio) {
        /* A MÃO DO MODELO SEGUE A MÃO DO JOGADOR — no gesto do pente E no da
           escopeta. Sem o segundo termo, o jogador leva a mão à porta de
           carregamento e a mão do boneco fica plantada no guarda-mão: o gesto
           que o jogo COBRA é o único que a tela não mostra. */
        gun.parts.handL.parent.updateWorldMatrix(true, false);
        _mInv.copy(gun.parts.handL.parent.matrixWorld).invert();
        maoApoio.getWorldPosition(_v4);
        _v4.applyMatrix4(_mInv);
        _v5.copy(_v4).sub(hb.p);
        const d = _v5.length();
        if (d > MAO_ALCANCE) _v4.copy(hb.p).addScaledVector(_v5.multiplyScalar(1 / d), MAO_ALCANCE);
        gun.parts.handL.position.copy(_v4);
      }
    }

    return {
      ads: adsT, mirando: adsT > 0.5 && coldreK < 0.5, duasMaos: temApoio, semVer, naCara,
      empunhada, coldre: coldreK, recarga: recEstado,
    };
  }

  /* O TIRO SAI DA ARMA QUE O JOGADOR VIU. O gatilho é lido ANTES do `aplicar`:
     nessa hora o punho já é o deste quadro e a pose da arma na mão ainda é a do
     quadro passado, e as duas juntas davam uma arma que nunca foi desenhada, com
     o tremor cru da mão que a firmeza tinha acabado de tirar. Medido a 72 quadros:
     0,29° em média entre a cruz e a bala, 25 cm a 50 m. */
  function segurar(weaponRoot) {
    if (!vivo || !temDesenhada || !weaponRoot || !weaponRoot.parent) return;
    const pai = weaponRoot.parent;
    weaponRoot.updateWorldMatrix(true, false);
    if (_v1.setFromMatrixPosition(weaponRoot.matrixWorld).distanceTo(_desenhadaP) > 1) return;   // teleporte
    weaponRoot.position.copy(pai.worldToLocal(_v1.copy(_desenhadaP)));
    weaponRoot.quaternion.copy(pai.getWorldQuaternion(_qCant).invert().multiply(_desenhadaQ));
    weaponRoot.updateWorldMatrix(false, true);
  }

  /* Sessão acabou (headset tirado, botão do sistema, bateria): o desktop tem
     que voltar intacto, incluindo o objeto da mira saindo do caminho. */
  function exit() {
    if (gunAtual) devolverPente(gunAtual);
    if (miraNo && miraNo.parent) miraNo.parent.remove(miraNo);
    /* SAIR DA SESSÃO EMPUNHANDO. Aro, ponto e pente saem do grafo — deixá-los
       pendurados mostraria um pente flutuante e um ponto vermelho no MONITOR
       depois de tirar o headset. E o estado volta a "arma na mão": a próxima
       sessão não pode nascer com a arma coldreada porque a anterior terminou
       com o botão no meio do caminho. */
    if (penteFantasma && penteFantasma.parent) penteFantasma.parent.remove(penteFantasma);
    armaDoNo = null; temDesenhada = false;
    if (WeaponRig.colimar) WeaponRig.colimar(false);
    vivo = false; gunAtual = null; Firmeza.reset(); Coice.reset();
    adsT = 0; engatado = false; temApoio = apoiavaAntes = refValida = temRel = temPulso = fugiu = false; linha = 'chega'; _residuo.identity(); naCara = false;
    coldreK = 0; empunhadaAntes = true; temSegmento = false;
    guiaPerto = 0; miraDentroAntes = false; miraUltimoPulso = -1e9;
    recEvento = null;
    zerarRecarga();
    pedeRecargaPulso = false; pedidoT = -1e9;
    pedeGranadaPulso = pedeKitMedicoPulso = pedeComerPulso = pedeMiraPulso = false; zonaSentida = 'agarrar'; zonaT = -1e9;
    golpePulso = temMao = false; golpeEm = 'pronto'; golpeV = 0;
    recUltimoCartuchoT = -1e9;
    /* O grip esquerdo volta a `livre`: a próxima sessão não pode nascer com o
       modo travado pelo aperto em que o jogador tirou o headset. */
    gripModo = 'livre'; gripLugar = 'agarrar'; gripAntes = querApoio = false; gripDesdeT = 0; _puxao.set(0, 0, 0);
    gripDPeito = gripDApoio = gripDOmbro = gripDQuadril = gripDBoca = gripDMira = Infinity;
  }

  return {
    aplicar, segurar, exit, prefs, saidaDoTiro,
    /* mirando pelo BOTÃO: a massa de mira e os dois olhos, no mundo, para saber
       por qual deles o jogador mira (js/xr/xrima.js). null = não está mirando assim */
    vistas: () => {
      const s = vivo && temDesenhada && peloBotao && adsT > 0.9 && gunAtual && WeaponRig.activeSight && coordsDaMira(gunAtual, WeaponRig.activeSight(gunAtual));
      if (!s) return null;
      const e = prefs.olho === 'esquerdo' ? 0 : 1;
      return { massa: _massa.fromArray(s.front).applyMatrix4(gunAtual.group.matrixWorld), usado: _olhos[e], outro: _olhos[1 - e] };
    },
    /* o game.js avisa que o tiro saiu: é daqui que o coice nasce */
    disparou: gun => Coice.tiro(arsenal.indexOf(gun)),
    firmeza: () => ({ ...Firmeza.estado(), coice: Coice.k }),
    /* O objeto que o game.js usa como `fonteDaMira()`: `getWorldPosition` dá a
       ocular e o -Z do quaternion de mundo dá o eixo óptico — exatamente o que
       `miraOrigem`/`miraDirecao` já fazem, sem mudar uma linha da conta. */
    miraNode: () => (vivo ? miraNo : null),
    mirando: () => vivo && adsT > 0.5 && coldreK < 0.5,
    ads: () => (vivo ? adsT : 0),
    duasMaos: () => temApoio,
    /* Arma guardada não atira e não recarrega — quem decide é o game.js, que
       tem o gate de tiro; aqui sai só o fato. */
    empunhada: () => coldreK < 0.5,
    coldre: () => coldreK,
    /* Pulso de UM frame: a mão de apoio entrou no peito pedindo recarga. O
       game.js traduz em `KeyR`, que é o mesmo caminho do botão e do teclado —
       gesto novo não pode significar recarga nova. */
    pedeRecarga: () => pedeRecargaPulso,
    /* Pulso de UM frame cada: a mão de apoio entrou no ombro (granada) ou no
       quadril (kit médico) com o grip. O game.js traduz em `KeyG`/`KeyQ`,
       o mesmo caminho já lido por `shootUpdate`/`useMedkit` no teclado — a
       validação de inventário/uso continua sendo a mesma de sempre. */
    pedeGranada: () => pedeGranadaPulso,
    pedeKitMedico: () => pedeKitMedicoPulso,
    pedeComer: () => pedeComerPulso,     // `KeyF`
    pedeMira: () => pedeMiraPulso,       // `KeyT`
    golpeou: () => golpePulso,           // a faca cortou: vale por um clique
    /* O ESTADO DA RECARGA, e o registro CONGELADO da transição. `poll` não
       serve: a 72 Hz o frame em que o pente encaixa escapa da amostragem, e um
       teste que amostra mede outra coisa. */
    recarga: () => ({
      estado: recEstado, via: recVia, penteNaMao: recPenteNaMao,
      /* A ESCOPETA, LEGÍVEL DE FORA. `porCartucho` diz que esta recarga é a de
         cartucho a cartucho; `origem` diz QUEM manda nela (o gesto ou o
         relógio); `cartuchos` é quantos o gesto já pediu. Sem `origem` não há
         como um teste distinguir "o gesto foi exigido" de "o botão salvou o
         jogador", que é a diferença entre a mecânica funcionar e ela ser
         enfeite. */
      porCartucho: recPorCartucho, origem: recOrigem, cartuchos: recCartuchos,
      mag: gunAtual ? gunAtual.mag : null,
      reserve: gunAtual ? gunAtual.reserve : null,
    }),
    recargaEventos: () => (recEvento ? { ...recEvento } : null),
    /* O ÚLTIMO CARTUCHO, CONGELADO no frame do crédito: número de ordem,
       distância da mão à porta e o instante. A 72 Hz o frame em que a mão chega
       à porta escapa de qualquer `poll`, e um teste que amostra mede outra
       coisa — é o mesmo motivo do `recargaEventos`. */
    cartuchoEventos: () => (recEventoCartucho ? { ...recEventoCartucho } : null),
    /* ================================================================
       O PORTÃO DO CARTUCHO, EM TRÊS ESTADOS — e o terceiro é o que importa.

       `null` = ESTE MÓDULO NÃO MANDA neste cartucho: fora de sessão, arma de
       pente, ou recarga que nasceu do botão. O game.js então segue com o
       relógio de `nextShellT`, exatamente como sempre — o desktop não muda uma
       linha e a acessibilidade não perde cadência.
       `true` = há um cartucho a creditar AGORA (borda, consumida na leitura).
       `false` = a mão ainda não chegou à porta.

       Consumir na leitura é intencional: o game.js chama isto uma vez por
       frame dentro do `updateReload`, e um pulso que sobrevivesse à leitura
       creditaria dois cartuchos com uma chegada só. O atraso é de UM frame
       (13,9 ms a 72 Hz), porque `updateReload` roda antes de `aplicar` no
       mesmo tick — a mesma folga já aceita no `apoiando` da interação, e
       irrelevante contra um piso de cadência de centenas de ms.
       ================================================================ */
    consumirCartucho: () => {
      if (!vivo || !recPorCartucho || recOrigem !== 'gesto') return null;
      const v = cartuchoPulso;
      cartuchoPulso = false;
      return v;
    },
    /* ================================================================
       QUAL DOS TRABALHOS O GRIP ESQUERDO ESTÁ FAZENDO NESTE FRAME.

       `gripOcupado()` é o que o game.js passa como `apoiando` para
       js/xr/xrinteract.js: a mão que tem outro trabalho não agarra o mundo. Com
       o botão SOLTO ela já responde pela mão pousada em QUALQUER zona: a
       interação roda antes desta função e o agarre direto dispara no PRIMEIRO
       quadro do aperto, então fechar a porta só no aperto fecharia tarde. Kit e
       granada ficavam de fora, e o kit usado ao lado do carro entrava nele.
       ================================================================ */
    gripOcupado: () => vivo && (temApoio || (gripAntes ? gripModo : gripLugar) !== 'agarrar'),
    gripEsquerdo: () => ({
      modo: gripModo,
      desde: gripDesdeT,
      dPeito: gripDPeito,
      dApoio: gripDApoio,
      dOmbro: gripDOmbro,
      dQuadril: gripDQuadril,
      dBoca: gripDBoca,
      dMira: gripDMira,
      lugar: gripLugar,
    }),
    /* A mira, medível de fora: a proximidade CONTÍNUA da janela (só alimenta
       o háptico) e — por contrato — NENHUM objeto: `aro` e `ponto` são `null`
       desde 2026-09-03 (o dono recusou qualquer retículo desenhado; a mira é
       a do modelo). Um teste que encontre algo pendurado no nó da mira tem de
       reprovar (`test/xr-arma-janela.test.js` varre o grafo). */
    guia: () => ({ perto: guiaPerto, opacidade: 0, aro: null, ponto: null }),
    estado: () => ({
      ativo: vivo,
      ads: adsT,
      mirando: vivo && adsT > 0.5,
      duasMaos: temApoio,
      naCara,
      mistura: temApoio ? 1 : 0,
      coldre: coldreK,
      empunhada: coldreK < 0.5,
      recarga: recEstado,
      recargaVia: recVia,
      recargaOrigem: recOrigem,
      cartuchos: recCartuchos,
      gripModo,
      gripDPeito,
      gripDApoio,
      guiaPerto,
      guiaOpacidade: 0,   // nada é desenhado na mira (2026-09-03)
      recuo: medida.recuo,
      desvio: medida.desvio,
      ocular: _ocular.toArray(),
      eixo: _eixo.toArray(),
      apoioAlvo: _apoioMundo.toArray(),
    }),
  };
}
