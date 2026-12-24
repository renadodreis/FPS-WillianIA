/* ================================================================
   RIG DE CÂMERA XR.

   Em XR o jogo NÃO move a câmera: quem escreve `camera.position` e
   `camera.quaternion` todo frame é o three
   (`WebXRManager.updateUserCamera`), calculando a pose da cabeça
   RELATIVA AO PAI da câmera. Daí o grafo:

       scene > xrRig (o JOGO move) > camera (o HEADSET move)

   O rig mora nos PÉS do jogador, não nos olhos. A referência espacial é
   `local-floor`: a origem é o chão, e a altura do olho vem do headset.
   É isso que faz agachar virar agachar de verdade — e é por isso que
   `place()` recebe a cota do TERRENO, nunca a altura da câmera.

   E A POSE QUE O RIG LÊ É A DESTE FRAME, não a do anterior. O three só
   escreve `camera.position` dentro de `render()`, ou seja DEPOIS do tick:
   quem lê esse vetor durante o tick está lendo o frame passado. Ver
   `atualizarPose()` — foi este atraso, e não a decisão do limiar de passo,
   que fazia a vista levar um tranco de um frame ao recentrar.

   POR QUE O RIG NASCE PREGUIÇOSO: durante o boot o `Math.random` global
   vira um mulberry32 seedado (game.js:201) e cada `Object3D` gasta 4
   números desse fluxo só no UUID. A ordem de consumo é contrato — o
   servidor e os bots reconstroem o mesmo mundo da mesma seed. Um Group
   criado no boot deslocaria o mundo de todo mundo. Montar o controlador
   não cria nada; quem cria é `enter()`, que só acontece com o jogador
   apertando o botão, muito depois do worldgen.
   ================================================================ */

export function createXrRig({ THREE, scene, camera, renderer = null }) {
  let rig = null;
  let paiAnterior = null;
  let poseSalva = null;
  let dentro = false;
  /* passo FÍSICO acumulado: o quanto o jogador andou pelo cômodo e o jogo
     ainda não absorveu. Ver o cabeçalho de `place`. */
  let passoX = 0, passoZ = 0;
  /* O QUE O MUNDO RECUSOU. Separado do passo de propósito: isto NUNCA é
     oferecido ao colisor (ver `devolverPasso`), e é a separação entre a
     cabeça e o corpo do jogador — o número que o escurecimento de intrusão
     consome (js/xr/xrcomfort.js). */
  let foraX = 0, foraZ = 0;
  /* A DÍVIDA: o que o mundo recusou ALÉM do teto de `fora` (ver
     `devolverPasso`). Não move a vista — a vista já parou no teto, com a tela
     preta — e é paga pelo passo de volta antes de qualquer outra coisa. Sem
     ela, entrar 3 m e sair 3 m deixaria o jogador 2 m fora do lugar. */
  let exX = 0, exZ = 0;
  let carenciaEscoa = 0;   // frames em que o mundo recusou; enquanto isso, não escoa
  let cabecaX = 0, cabecaZ = 0, temBase = false;
  let pedidoRebase = 0;   // frames de carência do reset de referencial (ver rebasear)
  /* O ÚLTIMO GIRO ARTIFICIAL COMANDADO. `rastrear()` leva o passo do espaço do
     rig para o mundo com ele, e quem o escreve é `place()`. O passo que o
     jogador deu entre o frame passado e este aconteceu SOB o giro do frame
     passado, então usar o último comandado é o certo — e é o único disponível
     quando quem chama é o contrato de frame, que não posiciona nada. */
  let yawAtual = 0;
  /* Alguém já mediu o passo NESTE frame? O contrato de frame (`rastrear`) mede
     no começo; `place()` mede só se ninguém mediu, e é isso que mantém idêntico
     o comportamento de quem só chama `place()` — os testes de unidade do
     módulo, e a ação de recentrar. */
  let rastreado = false;
  /* O CORPO, como o jogo o comandou no último `place()`. Serve à régua de
     separação (ver `separacaoM`), que precisa de um alvo que não venha do
     acumulado do próprio rig. */
  let corpoX = 0, corpoZ = 0, temCorpo = false;
  /* O ALARME DO DESCARTE. `PASSO_HUMANO_MAX` descarta em silêncio, e silêncio
     foi exatamente o que transformou um frame não rastreado em 1,000 m de
     mundo deslizando: com o painel de pausa aberto o passo físico não era
     medido, e ao fechar o metro inteiro chegava como UM salto — o guarda o
     classificava como recentrar (decisão certa para o sinal que recebeu) e o
     jogava fora, e o rig replantava a cabeça sobre o corpo. Em operação sadia
     isto fica em zero; diferente de zero em jogo é um frame que ninguém
     rastreou. Falha silenciosa por construção é pior que falha barulhenta. */
  let saltoDescartado = 0, saltosDescartados = 0;

  /* transform LOCAL da câmera antes de entrar: em XR ele é sobrescrito
     todo frame, então sem cópia não há como devolver o desktop intacto */
  function salvarPose() {
    poseSalva = {
      position: camera.position.clone(),
      quaternion: camera.quaternion.clone(),
      scale: camera.scale.clone(),
    };
  }

  function enter() {
    if (dentro) return rig;
    if (!rig) {
      rig = new THREE.Group();
      rig.name = 'xrRig';
      scene.add(rig);
    }
    paiAnterior = camera.parent;
    salvarPose();
    rig.add(camera);
    /* zera o local: a pose de desktop (altura do olho, giro do mouse) já
       está descrita pelo rig, e deixá-la aqui somaria duas vezes */
    camera.position.set(0, 0, 0);
    camera.quaternion.identity();
    camera.scale.set(1, 1, 1);
    /* zera o passo físico: a sessão nova começa com o jogador onde ele está,
       e a base é redefinida no primeiro `place` (a pose real da cabeça só
       chega no primeiro frame da sessão — antes disso seria um passo falso). */
    passoX = 0; passoZ = 0; foraX = 0; foraZ = 0; exX = 0; exZ = 0; carenciaEscoa = 0;
    temBase = false; pedidoRebase = 0;
    yawAtual = 0; rastreado = false; temCorpo = false;
    saltoDescartado = 0; saltosDescartados = 0;
    resto = 0; baixo = 0; erguido = 0; saltou = false; antesT = 0; velT = 0; velVista = 0;
    dentro = true;
    return rig;
  }

  function exit() {
    if (!dentro) return;
    if (paiAnterior) paiAnterior.add(camera);
    else if (camera.parent) camera.parent.remove(camera);
    if (poseSalva) {
      camera.position.copy(poseSalva.position);
      camera.quaternion.copy(poseSalva.quaternion);
      camera.scale.copy(poseSalva.scale);
    }
    dentro = false;
  }

  /* A POSE DESTE FRAME, NÃO A DO FRAME ANTERIOR — e é por isso que três
     correções seguidas erraram o alvo: quem trabalha com a pose do frame
     passado está sempre consertando o passado.

     A ordem do three (r185) num frame de XR é:

       1. `WebXRManager.onAnimationFrame` pega `frame.getViewerPose()` e
          escreve as sub-câmeras de OLHO (`cameraXR.cameras[i].matrix`);
       2. …e só ENTÃO chama o callback do jogo — o `tick()`;
       3. o `tick()` termina em `renderer.render()`, que só ali chama
          `xr.updateCamera(camera)` (three.module.js:17637) e escreve
          `camera.position`/`quaternion`.

     Ou seja: `camera.position` lido dentro do `tick` é a pose que o passo 3
     do frame ANTERIOR deixou. O rig era posicionado, todo frame, para uma
     cabeça que já não estava mais ali. Andando isso são ~2 cm e ninguém vê;
     num recentrar, num piso redefinido ou numa perda de rastreio é o offset
     inteiro, e a VISTA leva um tranco de 0,78 a 3,00 m por um frame — com o
     jogador parado no lugar. Medido em sessão imersiva: salto de pose de
     1,00 m num frame → 1,0000 m de deslocamento da vista; recentrar a
     0,55/−0,55 m do centro → 0,7778 m.

     O CONSERTO É PEDIR AO THREE QUE ESCREVA A POSE AGORA. `xr.updateCamera()`
     é API pública (existe justamente para quem desliga `cameraAutoUpdate`) e
     é IDEMPOTENTE: ela compõe `camera.matrix` a partir de
     `parent.matrixWorld⁻¹ × cameraXR.matrixWorld`, e como o próprio
     `cameraXR.matrixWorld` acabou de ser montado como `parent.matrixWorld ×
     (pose)`, o pai CANCELA — o resultado não depende de onde o rig está neste
     instante, e o `render()` logo adiante recalcula tudo de novo com o rig já
     no lugar e chega no mesmo número.

     POR QUE NÃO LER `xr.getCamera().matrix` DIRETO, que seria mais curto: essa
     matriz é a do OLHO ESQUERDO (`cameraXR.matrix.copy(cameras[0].matrix)`),
     não a da cabeça. A câmera do jogo recebe a câmera de UNIÃO, que
     `setProjectionFromUnion` desloca para o meio dos olhos. Medido aqui: a
     diferença é constante e vale meia distância interpupilar — 0,0315 m com a
     cabeça PARADA. Trocar a fonte por essa matriz consertaria o atraso e
     plantaria 3 cm de desvio lateral no mundo inteiro. `updateCamera()` faz a
     conta da união com o código do próprio three, e não há o que divergir.

     Sem `renderer` (testes de unidade do módulo) isto é um no-op e quem
     escreve `camera.position` é o próprio teste. */
  function atualizarPose() {
    const xr = renderer && renderer.xr;
    if (!xr || xr.isPresenting !== true || typeof xr.updateCamera !== 'function') return false;
    /* Sem sub-câmera não houve pose ainda (primeiro frame, rastreio perdido):
       `updateCamera` cairia no ramo de câmera única e zeraria a pose. */
    const xrCam = typeof xr.getCamera === 'function' ? xr.getCamera() : null;
    if (!xrCam || !xrCam.cameras || xrCam.cameras.length === 0) return false;
    /* Pedida de 2 a 4 vezes por quadro (`sync`, `place`, vistas). Com o mesmo
       quadro do aparelho e as mesmas entradas, a saída é a que já está escrita:
       0,9 ms do Quest iam em refazê-la. Qualquer entrada diferente refaz. */
    const quadro = typeof xr.getFrame === 'function' ? xr.getFrame() : null;
    if (quadro && quadro === poseQuadro && mesmaPose()) return true;
    xr.updateCamera(camera);
    poseQuadro = quadro;
    guardarPose();
    return true;
  }
  let poseQuadro = null;
  const _poseVista = new Float64Array(26);
  const _poseAgora = new Float64Array(26);
  function lerPose(v) {
    const p = camera.position, q = camera.quaternion, e = camera.parent ? camera.parent.matrixWorld.elements : null;
    v[0] = p.x; v[1] = p.y; v[2] = p.z; v[3] = q.x; v[4] = q.y; v[5] = q.z; v[6] = q.w;
    v[7] = camera.near; v[8] = camera.far; v[9] = camera.layers.mask;
    for (let i = 0; i < 16; i++) v[10 + i] = e ? e[i] : 0;
  }
  const guardarPose = () => lerPose(_poseVista);
  function mesmaPose() {
    lerPose(_poseAgora);
    for (let i = 0; i < 26; i++) if (_poseAgora[i] !== _poseVista[i]) return false;
    return true;
  }

  /* `y` é a cota do CHÃO sob o jogador; `yaw` é o giro artificial, somado ao
     giro real da cabeça pelo próprio headset.

     O GIRO PIVOTA NA CABEÇA, NÃO NA ORIGEM DO RIG — e isto foi um defeito
     medido, não um refinamento. Antes daqui, `place` fazia
     `rig.position.set(x,y,z); rig.rotation.y = yaw`: o rig girava em torno da
     PRÓPRIA ORIGEM. Só que o headset quase nunca está sobre ela — o jogador
     anda pelo cômodo. Com a cabeça 0,71 m fora do centro, um passo de 45°
     TELEPORTAVA a cabeça 55,4 cm de lado (a corda do arco). O mundo girava e
     escorregava embaixo do jogador ao mesmo tempo: é o "viro com o controle e
     move igual PC, esse movimento não existe em VR" do relato. Nenhum jogo de
     VR gira assim; todos giram em torno do eixo vertical que passa pela
     cabeça. Aqui a conta é: coloque o rig de modo que a cabeça caia no ponto
     pedido, seja qual for o yaw.

     O PASSO FÍSICO NÃO PODE SUMIR NESSA CONTA. Se a cabeça é fixada em (x,z)
     todo frame, andar pelo cômodo deixa de mover o jogador — o jogo passaria a
     ARRASTAR a cabeça de volta, que é a coisa proibida. Por isso o
     deslocamento físico é medido aqui e ACUMULADO (`passoX/passoZ`): a cabeça
     vai para `(x,z) + passo`. Sem mais nada, o comportamento é o de sempre
     (andar pelo cômodo anda). Quem chama pode DRENAR esse passo com
     `consumirPasso()` e somá-lo na posição de jogo — aí o colisor passa a
     seguir a cabeça, e a cota do terreno passa a ser amostrada embaixo dela.
     A cabeça não pula na troca: o que entra em `x,z` sai de `passo`. */
  /* ================================================================
     MEDIR O PASSO FÍSICO É CONTRATO DE FRAME, NÃO DECISÃO DE ESTADO.

     Isto morava dentro de `place()`, e `place()` mora dentro do
     `applyFpsCamera` — que DOIS estados do jogo tiram do caminho do tick (o
     painel de pausa aberto e a cinemática da cidade). O jogador andava 1 m
     pelo quarto e o resultado medido era:

         a vista andou ............ 1,0000 m   (certo: rastreio nunca para)
         o COLISOR andou .......... 0,0000 m   (o corpo dele ficou para trás)
         separação cabeça↔corpo ... 1,0236 m   (teto de C2: 0,10 m)
         XR.foraDoCorpo ........... 0,0000 m   (nenhuma cortina acendeu)
         AO FECHAR O PAINEL ....... 1,0000 m de mundo deslizando EM UM FRAME

     As duas metades do estrago vêm da MESMA linha ausente. Sem medir, o passo
     nunca entra no acumulado, `consumirPasso()` não tem o que entregar e o
     colisor fica plantado — e a cabeça, que o headset move de qualquer jeito,
     sai de cima dele até 1 m sem que o rig saiba (por isso `foraDoCorpo` em
     zero: ele é a separação que o MUNDO recusou, e o mundo não recusou nada).
     Quando `place()` volta, o metro inteiro chega como UM delta, estoura
     `PASSO_HUMANO_MAX` e é descartado como recentrar — o guarda está certo,
     quem o alimenta é que estava errado (é a ressalva de F3 no laudo).

     Separar resolve os dois de uma vez e resolve para SEMPRE: quem chama isto
     é o `sync()` (js/xr/xrboot.js), que roda uma vez por frame em TODO estado,
     antes de qualquer código encostar em câmera — o mesmo lugar e o mesmo
     motivo de `atualizarPose()`. Nenhum estado novo do jogo re-arma a
     armadilha, porque nenhum estado passa por fora do `sync()`.

     O QUE ELE NÃO FAZ: posicionar. O rig só é reposicionado por `place()`, e
     é isso que mantém a distinção honesta — rastrear é obrigação de frame,
     posicionar é decisão do jogo. Com o rig parado a cabeça segue andando
     sozinha (ela é filha dele e quem a escreve é o three), e o colisor anda o
     mesmo tanto pelo dreno: os dois ficam juntos sem ninguém arrastar
     ninguém.

     Chamar duas vezes no mesmo frame não conta o passo duas vezes — `cabecaX`
     já foi atualizada e o segundo delta é zero. O que roda duas vezes é o
     escoamento, 6 mm; acontece só quando o jogador aperta RECENTRAR (que
     chama `place()` fora do tick) e é menor que o próprio tremor da mão.
     ================================================================ */
  function rastrear() {
    if (!dentro || !rig) return;
    atualizarPose();             // a pose DESTE frame, não a do anterior (ver acima)
    const hx = camera.position.x, hz = camera.position.z;
    const c = Math.cos(yawAtual), s = Math.sin(yawAtual);
    /* Um reset pendente vira base nova AQUI, com a pose já atualizada, e leva
       o acumulado junto: depois de o referencial mudar, o acumulado descreve um
       mundo que não existe mais. */
    /* CARÊNCIA, não um frame só. O evento `reset` chega ANTES de a pose nova
       alcançar a câmera — medido: rebasear no frame do evento pegava a pose
       VELHA, e o salto da origem entrava como passo nos frames seguintes, com
       a trilha do deslocamento subindo em degraus de 0,15 m até completar a
       distância inteira. Alguns frames de carência cobrem a latência sem
       precisar adivinhar a ordem em que o navegador entrega as duas coisas.
       O custo é ignorar até ~4 cm de caminhada real durante a carência, e só
       quando o jogador recentra — que é justamente quando ele está parado. */
    /* Rebasear NÃO zera o acumulado. Zerar era a versão "descartar"
       ressuscitada num lugar novo: com 3 m de passo pendente, morto, a vista
       ficava 2,9981 m fora do lugar PARA SEMPRE. O acumulado é onde a cabeça
       está; o que o rebase apaga é a MEMÓRIA DA POSE ANTERIOR, para o próximo
       delta não medir contra um referencial que já não existe. */
    if (pedidoRebase > 0) { pedidoRebase--; temBase = false; }
    if (!temBase) { cabecaX = hx; cabecaZ = hz; temBase = true; }
    // passo do cômodo desde o frame anterior, levado do espaço do rig pro mundo
    const dx = hx - cabecaX, dz = hz - cabecaZ;
    cabecaX = hx; cabecaZ = hz;
    /* Salto grande demais para ser passo: aceita a pose e segue sem acumular.
       É o que cobre recentrar, redefinição de piso e falha de rastreio, sem
       depender da ordem em que o runtime entrega pose e evento.
       O tamanho do que foi jogado fora fica gravado (ver `saltoDescartado`):
       enquanto isto for medido todo frame, um descarte em jogo denuncia um
       frame que ninguém rastreou — que é como o mundo deslizou 1 m. */
    const salto = Math.hypot(dx, dz);
    if (salto > PASSO_HUMANO_MAX) { saltoDescartado = salto; saltosDescartados++; }
    if (salto <= PASSO_HUMANO_MAX) {
      let px = dx * c + dz * s;
      let pz = -dx * s + dz * c;
      /* ANDAR DE VOLTA PAGA A DÍVIDA PRIMEIRO. O jogador que entrou com a
         cabeça no muro e saiu de lá não pode arrastar o colisor para trás: o
         corpo dele nunca chegou a entrar. A componente do passo que aponta
         para DENTRO do `fora` abate o `fora` e não vira passo; o resto segue
         normal. Sem isto o colisor dispara para trás quando o jogador sai —
         a versão espelhada de atravessar a parede.

         E SÃO DUAS CAMADAS DE DÍVIDA, nesta ordem: primeiro o EXCEDENTE (o
         que ficou além do teto de `fora`, que não moveu a vista na ida e
         portanto não pode movê-la na volta), depois o `fora` visível (que
         moveu, e desfaz na mesma medida). Trocar a ordem, ou pular a
         primeira camada, é o que faria o jogador sair da parede num lugar
         diferente daquele em que entrou. */
      const abate = (ax, az, aplica) => {
        const m = Math.hypot(ax, az);
        if (m <= 1e-9) return;
        const ux = ax / m, uz = az / m;
        const proj = px * ux + pz * uz;
        if (proj >= 0) return;
        const usa = Math.min(-proj, m);
        aplica(ux * usa, uz * usa);
        px += ux * usa; pz += uz * usa;
      };
      abate(exX, exZ, (dx2, dz2) => { exX -= dx2; exZ -= dz2; });
      abate(foraX, foraZ, (dx2, dz2) => { foraX -= dx2; foraZ -= dz2; });
      passoX += px;
      passoZ += pz;
    }
    /* O OBSTÁCULO SAIU DA FRENTE? A porta abre, a cidade cai, o carro anda.
       O que estava fora escoa de volta para o passo — devagar, e só depois de
       alguns frames sem ninguém recusar. Despejar tudo de uma vez seria o
       teleporte de colisor que o anti-cheat do servidor lê como trapaça; não
       escoar nunca deixaria o corpo plantado atrás de uma parede que não
       existe mais. Enquanto o mundo continuar recusando, `devolverPasso`
       renova a carência e nada escoa. */
    if (carenciaEscoa > 0) carenciaEscoa--;
    else {
      /* A DÍVIDA ESCOA PRIMEIRO, e em silêncio: ela não move nada (não está
         na vista nem no colisor), então perdoá-la só refaz o mapa entre o
         quarto do jogador e o mundo — que é o que `rebasear()` faz de
         propósito. Perdoar é obrigatório: sem isto, o jogador que insistiu
         2 m contra um muro que depois CAIU teria 2 m de caminhada morta ao
         voltar, pagando dívida de uma parede que não existe mais. */
      let m = Math.hypot(exX, exZ);
      if (m > 1e-9) {
        /* …E SÓ COM O JOGADOR PARADO. Perdoar dívida enquanto ele CAMINHA é
           refazer o mapa quarto↔mundo debaixo de um passo que está sendo
           medido contra esse mapa: medido, entrar 3 m e sair 3 m terminava
           0,3360 m atrás do lugar (exatamente 56 frames × 0,006). Parado, o
           perdão não tem passo nenhum contra o que divergir — é o mesmo
           raciocínio de `rebasear()`. */
        if (Math.hypot(dx, dz) < PARADO_MAX) {
          const k = Math.min(1, ESCOA_FORA / m);
          exX -= exX * k; exZ -= exZ * k;
        }
      } else {
        m = Math.hypot(foraX, foraZ);
        if (m > 1e-9) {
          const k = Math.min(1, ESCOA_FORA / m);
          passoX += foraX * k; passoZ += foraZ * k;
          foraX -= foraX * k; foraZ -= foraZ * k;
        }
      }
    }
    rastreado = true;
  }

  /* POSICIONAR O RIG. Mede o passo antes SÓ se ninguém mediu neste frame —
     assim quem chama apenas `place()` (os testes de unidade deste módulo)
     continua com o comportamento de sempre, e quem honra o contrato de frame
     não conta o passo duas vezes.

     A MARCA SÓ É LIMPA POR QUEM A ACENDEU AQUI, e isso não é detalhe: o painel
     chama `place()` fora do tick (a ação RECENTRAR), e nesse frame `place()`
     roda DUAS vezes. Limpando a marca sempre, a segunda passada mediria de
     novo — e o segundo `rastrear()` consumiria mais um frame da carência de
     rebase, que é justamente a proteção que RECENTRAR precisa: ela existe
     porque o evento `reset` chega antes de a pose nova alcançar a câmera, e
     gastá-la em dobro ressuscita o deslocamento em degraus de 0,15 m. Com a
     marca do `sync()` intacta, a segunda passada só posiciona.

     `atualizarPose()` de novo é de graça e é idempotente (ver o cabeçalho):
     `rastrear()` já a chamou, mas `place()` não pode depender de quem passou
     antes — é a mesma razão pela qual o `sync()` chama e ela continua aqui. */
  /* DEGRAU NÃO É ELEVADOR. O corpo do jogo sobe o degrau inteiro num quadro
     (medido no castelo: 0,28 m), e num monitor isso é um tranco; no headset é o
     chão saltando debaixo de quem está parado. A cota da VISTA alcança a do corpo
     em ~0,1 s ("avoid sudden camera height changes; gentle step handling", IWSDK).
     Só o EXCESSO sobre uma rampa andável entra no resíduo: encosta segue crua.
     Só no chão, nos dois quadros: pulo, queda e pouso são trajetória, e suavizar
     o pouso afundaria a vista. O resíduo tem teto porque C1 cobra a folga
     cabeça–chão entre 1,20 e 2,10 m em todo quadro. */
  const DEGRAU_RAMPA = 1.2, DEGRAU_MIN = 0.03, DEGRAU_TETO = 0.32, DEGRAU_TAU = 0.075;
  /* AGACHAR PELO BOTÃO BAIXA A VISTA ("allows users to lower their viewpoint",
     Meta): antes o corpo agachava para os outros e o jogador seguia vendo de pé.
     Desloca a origem, nunca a escala. 0,38 m: de 1,60 fica 1,22, dentro de C1.
     Quem joga sentado desce na proporção da própria altura. */
  const AGACHAR_DESCE = 0.38, AGACHAR_FRACAO = 0.24;
  let resto = 0, baixo = 0, erguido = 0, antesX = 0, antesY = 0, antesZ = 0, antesT = 0, antesNoChao = false;
  /* SALTO DE CENÁRIO (virar espectador, trocar de quem se assiste, renascer):
     medido 864 m num quadro, às claras. O xrboot.js pisca a vista com isto. */
  const SALTO_M = 12, SALTO_MS = 90;
  let saltou = false;
  let velVista = 0, velX = 0, velY = 0, velZ = 0, velT = 0;
  const agora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function cotaDaVista(x, y, z, noChao) {
    const t = agora();
    const dt = antesT ? Math.min(0.1, (t - antesT) / 1000) : 0;
    const dx = x - antesX, dy = y - antesY, dz = z - antesZ, h = Math.hypot(dx, dz);
    if (dt > 0) {
      resto *= Math.exp(-dt / DEGRAU_TAU);
      if (noChao && antesNoChao && h < 1.5) {
        const sobra = Math.abs(dy) - DEGRAU_RAMPA * h;
        if (sobra > DEGRAU_MIN) resto -= Math.sign(dy) * sobra;
        if (Math.abs(dy) > 1) resto = 0;     // teleporte
      } else if (!noChao) resto *= 0.8;
      resto = Math.min(DEGRAU_TETO, Math.max(-DEGRAU_TETO, resto));
    }
    if (antesT && Math.hypot(h, dy) > Math.max(SALTO_M, SALTO_MS * (t - antesT) / 1000)) saltou = true;
    antesX = x; antesY = y; antesZ = z; antesT = t; antesNoChao = noChao;
    /* Velocidade com que o JOGO leva a vista. Amostra própria, a cada 50 ms:
       `place` roda mais de uma vez por quadro. Salto de cenário não é velocidade. */
    const dv = (t - velT) / 1000;
    if (dv >= 0.05) {
      const v = Math.hypot(x - velX, y - velY, z - velZ) / dv;
      velVista += ((velT && v < 90 ? v : 0) - velVista) * Math.min(1, dv / 0.15);
      velX = x; velY = y; velZ = z; velT = t;
    }
    return y + resto;
  }

  /* `desloc`: quanto a ORIGEM sobe para quem joga sentado (js/xr/xraltura.js).
     A cabeça continua 1:1; o chão do jogo é que fica abaixo do chão do aparelho. */
  function place(x, y, z, yaw, noChao = false, agachado = 0, desloc = 0) {
    if (!dentro || !rig) return;
    erguido = desloc;
    baixo = Math.min(AGACHAR_DESCE, AGACHAR_FRACAO * Math.max(0, camera.position.y + desloc)) * Math.min(1, Math.max(0, agachado));
    // fora do XR não existe rig — e criar um custaria rand
    yawAtual = yaw;
    if (!rastreado) { rastrear(); rastreado = false; }
    atualizarPose();
    const hx = camera.position.x, hz = camera.position.z;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    corpoX = x; corpoZ = z; temCorpo = true;
    rig.rotation.y = yaw;
    /* rig = alvo da cabeça menos a posição da cabeça já girada pelo yaw.
       A cabeça vai para (x,z) + passo + FORA: o `fora` é o que mantém a vista
       onde o corpo do jogador realmente está, com o colisor parado na parede. */
    rig.position.set(
      x + passoX + foraX - (hx * c + hz * s),
      cotaDaVista(x, y, z, noChao === true) + erguido - baixo,
      z + passoZ + foraZ - (-hx * s + hz * c),
    );
  }

  /* A SEPARAÇÃO CABEÇA↔CORPO DE VERDADE, medida na geometria: onde o rig está
     AGORA mais a pose do headset AGORA, contra o corpo que o jogo comandou no
     último `place()`. Nada disto sai do acumulado do próprio rig.

     POR QUE ELA NÃO PODE SER `foraDoCorpoM`, que é o que a cortina consome:
     aquele número é a separação que o MUNDO recusou, e existe separação que o
     mundo nunca viu. No defeito do painel de pausa a cabeça estava 1,0236 m
     fora do corpo e `foraDoCorpo` lia 0,0000 — porque nenhuma parede tinha
     recusado nada; o que faltava era o rig ser rastreado. Uma régua que só
     pergunta ao produto não enxerga o que o produto não sabe.

     Lida durante o tick, a pose é a que o `render()` do frame anterior
     escreveu (é o atraso que `atualizarPose()` existe para corrigir); lida
     depois do render, é exata. Para QA, meça depois do render. */
  function separacaoM() {
    if (!dentro || !rig || !temCorpo) return 0;
    const c = Math.cos(rig.rotation.y), s = Math.sin(rig.rotation.y);
    const hx = camera.position.x, hz = camera.position.z;
    const wx = rig.position.x + (hx * c + hz * s);
    const wz = rig.position.z + (-hx * s + hz * c);
    return Math.hypot(wx - corpoX, wz - corpoZ);
  }

  /* Devolve (e zera) o passo físico ainda não absorvido pelo jogo, em MUNDO.
     Quem chama soma isso na posição do jogador ANTES da física do frame: daí
     em diante o colisor está debaixo da cabeça, e não onde o jogador estava
     quando entrou na sessão. Chamar é opcional; não chamar mantém o
     comportamento antigo. */
/* Quanto o jogador pode andar FISICAMENTE em um frame. A 72 Hz, caminhar
   depressa (1,5 m/s) dá ~2 cm por frame — 15 cm é sete vezes essa folga, e
   ainda assim menor que qualquer parede do jogo.

   POR QUE UM TETO, e por que DESCARTAR o excedente em vez de represá-lo:

   - **Salto grande atravessa parede.** A colisão do jogo empurra para fora do
     volume, mas não varre o caminho: um salto de 3 m aparece do outro lado e é
     empurrado pelo lado errado. Medido: 3,000 m atravessando direção que o
     próprio jogo reportava bloqueada.
   - **Recentrar não é andar.** `recenter()` muda a ORIGEM, não move ninguém —
     e o jogador era deslocado no mundo pela distância dele ao centro (medido:
     0,72 m e 0,59 m). O rig não distingue os dois; o teto distingue.
   - **Represar vira teleporte.** Enquanto o jogo não drenava (morto, dirigindo),
     o passo acumulava — 1,200 m morto, 1,005 m dirigindo — e o colisor saltava
     tudo de uma vez no frame em que voltava. Descartar o excedente é a escolha
     certa: o jogador não "tem direito" a metros guardados de quando não estava
     jogando. */
  const PASSO_MAX = 0.15;
  /* Frames de carência depois de um reset de referencial. Três cobrem a
     latência medida entre o evento e a pose nova chegar na câmera. */
  /* SALTO QUE NENHUM HUMANO DÁ. A 72 Hz, andar depressa cobre ~2 cm por frame;
     35 cm seriam 25 m/s. Um delta desse tamanho não é caminhada: é recentrar,
     é o piso sendo redefinido, ou é o rastreio perdendo e reencontrando a
     cabeça. Nos três casos a resposta certa é a mesma — aceitar a pose nova
     como referência e NÃO gerar passo.

     Por que isto e não o evento `reset`: a ordem em que o runtime entrega a
     pose nova e o evento NÃO é garantida, e a versão anterior deste arquivo
     apostou na ordem errada. O comentário afirmava que o evento vinha antes;
     medido no runtime, a pose é escrita de forma SÍNCRONA e o evento é só
     enfileirado — a pose chega primeiro, o passo espúrio nasce, e a carência
     de frames chegava tarde. Um limiar físico não precisa saber a ordem.

     O evento continua sendo escutado, como sinal extra e barato. */
  const PASSO_HUMANO_MAX = 0.35;
  const REBASE_FRAMES = 3;
  /* Volta do `fora` para o passo, por frame, quando o mundo para de recusar.
     0,006 m a 72 Hz ≈ 0,43 m/s: mais lento que qualquer caminhada, então o
     colisor alcança a cabeça andando, nunca saltando. */
  const ESCOA_FORA = 0.006;
  /* TETO DA SEPARAÇÃO CABEÇA↔CORPO, em metros: o `max_head_distance` do Godot
     XR Tools. O motivo, o custo em A6 e por que o excedente vira dívida em vez
     de sumir estão no cabeçalho de `devolverPasso`. */
  const FORA_TETO = 1.0;
  /* "Parado" para efeito de perdoar dívida: 2 mm por frame são 0,14 m/s a
     72 Hz — abaixo do tremor de quem está de pé sem andar. */
  const PARADO_MAX = 0.002;
  /* Frames de carência depois de uma recusa. Dois bastam: a recusa chega uma
     vez por frame enquanto o jogador estiver empurrando a parede. */
  const ESCOA_CARENCIA = 2;
  function consumirPasso(alvo, limite = PASSO_MAX) {
    const out = alvo || { x: 0, z: 0 };
    const m = Math.hypot(passoX, passoZ);
    if (m > limite) {
      /* Entrega o teto e SUBTRAI só o entregue. O resto CONTINUA no acumulado
         — e isso não é detalhe de implementação, é o desenho: o acumulado É a
         posição da cabeça em relação ao colisor. Mexer nele move a vista.

         As três versões erradas deste mesmo trecho, todas medidas:
           1. represar (não drenar quando o jogo não podia absorver) →
              1,2 m guardados despejados de uma vez, o COLISOR teleportava;
           2. descartar o excedente → a cabeça era ARRASTADA de volta: morto,
              um passo físico de 0,80 m movia a vista 0,000 m;
           3. cortar o acumulado num teto → a VISTA saltava pela diferença,
              com fórmula exata `acumulado − 2,15` (5 m davam 2,85 m de pulo).

         O teto protege só o COLISOR, que é quem atravessa parede se pular. A
         0,15 m por frame ele alcança 2 m de atraso em menos de 0,2 s, sem que
         a cabeça sinta nada — quem se aproxima é o corpo. */
      const k = limite / m;
      out.x = passoX * k; out.z = passoZ * k;
      passoX -= out.x; passoZ -= out.z;
    } else {
      out.x = passoX; out.z = passoZ;
      passoX = 0; passoZ = 0;
    }
    return out;
  }

  /* O QUE A PAREDE REJEITOU VOLTA PRA CÁ — E NÃO PARA O DRENO DO COLISOR.

     Duas coisas erradas já foram medidas neste mesmo ponto, e a segunda
     nasceu da correção da primeira:

     1. NÃO devolver: o passo saía do acumulado, a colisão empurrava
        `player.pos` de volta e a CABEÇA era arrastada junto — 3,0 m de
        caminhada real moviam a vista 0,82 m e depois nada. O mundo travava
        enquanto o jogador andava de verdade no quarto dele.
     2. Devolver para `passoX/passoZ`: no frame seguinte o `consumirPasso`
        oferecia tudo de novo ao colisor, 0,15 m por frame, sem parar. Medido
        na validação de `fa9ed86`: **10 m de caminhada física contra
        estrutura, o colisor andou 10,9623 m** — atravessou. Em multijogador
        isso não é desconforto, é vetor de trapaça.

     Agora o recusado vira `fora`: ele mantém a cabeça onde o corpo do jogador
     realmente está (a vista não trava, A6) e NUNCA é oferecido ao colisor (a
     parede segura o corpo, C2). O preço é a cabeça ficar adiante do corpo, e
     esse preço é PAGO NA TELA — `js/xr/xrcomfort.js` escurece a vista conforme
     a separação cresce, que é o `head_behavior_mode: Fade` do Godot XR Tools.
     Sem o escurecimento, isto seria espiar-parede de escala de sala.

     ---------------------------------------------------------------
     O TETO, E POR QUE O EXCEDENTE VIRA DÍVIDA EM VEZ DE SUMIR.

     Isto somava sem clamp, e a validação de `2d55610` mediu **8,4140 m** de
     separação numa caminhada só (era 0,1331 m antes da mudança). Com a tela
     preta isso não é vantagem visual, mas o corpo do jogador — e o cano da
     arma, que anda com a cabeça — fica arbitrariamente fundo dentro de
     geometria; `server.js:912` chega a descartar a replicação do traçante
     passados 5 m de separação entre a boca do cano e `player.pos`.

     O teto é **1,00 m**, que é o `max_head_distance` do Godot XR Tools
     (`@export_range(0.0, 2.0, 0.01) var max_head_distance = 1.0`).

     ELE CUSTA A LETRA DE A6: acima dele a vista para de responder ao passo
     físico. O que o defende é que a cortina de `js/xr/xrcomfort.js` está em
     1,0000 desde 0,32 m de separação — três vezes antes. Não existe display
     deixando de responder; existe display preto. A exceção está declarada,
     com amarra em código, em `EXCECOES` de `js/xr/xrcomfort.js`: ela só vale
     enquanto a cortina fechar ESTRITAMENTE antes do teto.

     E O EXCEDENTE NÃO É JOGADO FORA. Descartar seria a terceira versão errada
     deste mesmo ponto: o jogador que entra 3 m e sai 3 m teria a vista andando
     1 m para dentro e 3 m para fora, e terminaria **2 m atrás de onde
     começou**, com o mundo deslocado por baixo dele para sempre. O excedente
     vira DÍVIDA (`exX/exZ`), e o passo de volta paga a dívida ANTES de mexer
     na vista (ver `place`). Entrar e sair devolve a cabeça no lugar. */
  function devolverPasso(dx, dz) {
    foraX += dx; foraZ += dz;
    const m = Math.hypot(foraX, foraZ);
    if (m > FORA_TETO) {
      const k = FORA_TETO / m;
      exX += foraX * (1 - k); exZ += foraZ * (1 - k);
      foraX *= k; foraZ *= k;
    }
    carenciaEscoa = ESCOA_CARENCIA;
  }

  /* RECENTRAR NÃO É ANDAR. `recenter()` (ou o `reset` que o sistema dispara ao
     redefinir o piso/origem) muda o REFERENCIAL, não move ninguém no mundo. Sem
     isto, a mudança de origem chega como um passo físico gigante e o jogador é
     teleportado pelo próprio tamanho do deslocamento dele até o centro —
     medido: 0,78 m fora do centro, 0,7778 m de deslocamento; a 1,41 m, 1,4142.
     Rebasear apaga a memória da pose anterior e joga fora o acumulado, porque
     depois de um reset o acumulado descreve um mundo que não existe mais. */
  function rebasear() {
    /* MARCA, não executa. O evento `reset` chega ANTES de o `place()` deste
       frame ler a pose nova: zerar aqui apagaria um acumulado que ainda não
       existe, e logo depois o `place()` mediria o salto da origem como passo
       físico e o jogador seria teleportado do mesmo jeito. Medido: a trilha do
       deslocamento subia em degraus de 0,15 m — o próprio teto de entrega,
       escoando um passo que nunca deveria ter nascido.
       Com a marca, quem consome é o `place()`, na ordem certa, seja qual for
       a ordem em que o navegador entrega as duas coisas. */
    pedidoRebase = REBASE_FRAMES;
  }

  /* A leitura que todo código de jogo deveria usar no lugar de
     `camera.position`: com pai, a posição local não é a do mundo. */
  function headWorldPosition(target) {
    return camera.getWorldPosition(target);
  }

  return {
    enter, exit, place, headWorldPosition, consumirPasso, devolverPasso, rebasear,
    /* O CONTRATO DE FRAME: medir o passo físico. Chamado pelo `sync()`
       (js/xr/xrboot.js) uma vez por frame, em TODO estado do jogo — inclusive
       naqueles em que o `place()` não roda. Ver o cabeçalho de `rastrear`. */
    rastrear,
    /* Exposto para o `sync()` (js/xr/xrboot.js) chamar no COMEÇO do frame: o
       `place()` já se protege sozinho, mas ele roda tarde no tick, e todo o
       resto (corpo, alcance de interação, HUD, mira) lia a mesma pose velha. */
    atualizarPose,
    get rig() { return rig; },
    get velocidadeVista() { return velVista; },
    /* consome: true uma vez por salto */
    saltou() { const s = saltou; saltou = false; return s; },
    /* onde está o CHÃO DO JOGO, a partir da origem do rig: acima dela no agachar
       por botão, abaixo com a vista erguida de quem joga sentado */
    get rebaixo() { return baixo - resto - erguido; },
    get entered() { return dentro; },
    get passoPendente() { return { x: passoX, z: passoZ }; },
    /* SEPARAÇÃO CABEÇA↔CORPO que o mundo recusou, em metros e em MUNDO.
       É o que alimenta o escurecimento de intrusão: enquanto isto for zero o
       jogador está dentro do mundo jogável, e quanto maior, mais fundo a
       cabeça dele está em algo sólido. */
    get foraDoCorpo() { return { x: foraX, z: foraZ }; },
    get foraDoCorpoM() { return Math.hypot(foraX, foraZ); },
    /* O TETO, para quem precisa saber que ele existe sem importar o módulo. */
    get foraTeto() { return FORA_TETO; },
    /* A DÍVIDA que não coube no teto (ver `devolverPasso`). Não é separação:
       não move a vista e não entra em régua de alcance nenhuma. Existe para o
       QA poder provar que ela é PAGA na volta em vez de descartada. */
    get dividaM() { return Math.hypot(exX, exZ); },
    /* A SEPARAÇÃO DE VERDADE, em metros (ver `separacaoM`). Diferente de
       `foraDoCorpoM`: aquele é o que o mundo recusou, este é onde a cabeça
       está. Os dois coincidem quando o rig é rastreado todo frame — e é a
       divergência entre eles que denuncia quando ele não é. */
    get separacaoM() { return separacaoM(); },
    /* O ALARME DO DESCARTE (ver a declaração). Zero em operação sadia. */
    get saltoDescartadoM() { return saltoDescartado; },
    get saltosDescartados() { return saltosDescartados; },
  };
}
