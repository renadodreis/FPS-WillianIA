# FPS-WillianIA — Battle Royale multiplayer (Node + socket.io + three.js)

Cliente three.js (`game.js`, `br-game.js`, ES modules em `js/`), servidor
socket.io (`server.js`). Leia os invariantes abaixo ANTES de mexer — cada um já
quebrou o jogo antes.

## Invariantes (quebram o jogo se ignorados)

- **A ordem de consumo do `Math.random` seedado é um contrato.** (Desde
  2026-09-28 construções e vegetação têm sorteio PRÓPRIO — js/paredes.js,
  js/obstaculos.js — e não consomem mais o stream; o que vem depois delas,
  inimigos, bichos e alien, continua sendo contrato.) A geração do mundo
  (`js/terrain.js`, `js/grass.js`, `js/structures.js`, baús) consome `rand` numa
  ordem fixa a partir do seed. Inserir, remover ou reordenar consumo muda o layout
  do mundo E quebra a reconstrução do terreno feita por bots/servidor a partir do
  mesmo seed. Ao mexer em worldgen, preserve a ordem — ou difira a geração pro fim
  (ex.: acumular clareiras e recriar a grama depois).
- **A destruição da cidade é mecânica INTENCIONAL do servidor** (mísseis, causa
  `city`, `city-destruction-protocol.js`). Nunca tratar como bug de colisão/dano;
  correções não podem bloquear os projéteis nem a cinemática.
- **Modelo client-authoritative com anti-cheat no servidor.** `server.js` valida
  dano/acertos (budget de dano, limite de flood, range, crédito de kill via
  `hitBy`). Ao mexer em combate no servidor, não reabra vetores — há
  `test/security-regression.test.js` cobrindo isso. Detalhes sensíveis de exploit
  ficam FORA do repo.
- **A fonte do castelo nunca é asset público.** Os GLBs autorais
  `castelo_reconstruido_escala_real.glb` e
  `assets/models/boss-castle.v1.glb` são locais/ignorados e o servidor bloqueia
  a v1. O runtime é `boss-castle.v2.optimized.glb`, reconstruído por
  `npm run build:castle`. Como recebe cache imutável, qualquer mudança de bytes
  exige uma v3 e a atualização conjunta do loader e dos testes.

- **O tiro tem TRÊS caminhos, e consertar um não alcança os outros.** `fire()`
  do `game.js` sai por hitscan, por `window.__BR_ballistics` (armas com
  `projSpeed`, que é o caminho do BR) e pelo ramo do foguete. Uma correção de
  mira feita só no hitscan deixou o BR errando 9,10 cm no fuzil e 20,00 cm no
  plasma, constante em toda distância — e erro de ORIGEM em projétil não fecha em
  distância nenhuma, então nem dá para compensar mirando mais alto. Ao mexer em
  mira, meça os três. **E meça nos DOIS modos:** o conserto do BR entrou atrás
  de `XR.presenting` com o comentário "fora de XR nada muda" — e fora de XR a
  bala seguia saindo da boca. Desktop e celular erraram 29–31 cm no quadril por
  um mês (mirar na cabeça passava entre a cabeça e o ombro).
  `test/br-mira-projetil.test.js` mede em pixel de tela contra o centro do
  canvas.
- **`Box3.setFromObject` num `SkinnedMesh` devolve caixa CONGELADA.** O
  `computeBoundingBox` do three É ciente da pose (passa por `applyBoneTransform`),
  mas o resultado é gravado em `mesh.boundingBox` e **nunca invalidado** — a
  caixa fica presa na pose em que alguém a pediu pela primeira vez.
  `js/fpbody.js` envenena esse cache no boot, de propósito, para calcular a
  escala. Consequência: **medir pose animada por caixa mede a RAIZ**. Meça por
  OSSO (`bone.getWorldPosition`) ou por vértice skinado (`getVertexPosition`).
  Três arquivos de teste desta base mediram a raiz achando que mediam os pés.
- **O servidor e os processos filhos dele só têm `dependencies`.** O Dockerfile
  roda `npm ci --omit=dev`. Qualquer coisa em `js/` que o `server.js` ou um filho
  dele importe arrasta as dependências junto — `js/terrain.js` importa `three`, e
  com `three` em devDependencies **os bots rodaram em produção sem terreno**:
  lista de baús vazia e altura fixa 4 em vez do relevo. A falha virava
  `console.warn` que o `stdio: 'ignore'` do spawn descartava. **Falha silenciosa
  por construção é pior que falha barulhenta** — ao spawnar filho, decida
  conscientemente se o stderr dele pode sumir.

- **As bibliotecas do cliente saem do PRÓPRIO servidor** (`/vendor/<pacote>@<versão>/`,
  server.js `BIBLIOTECAS_DO_CLIENTE`, cache imutável). O importmap buscava
  three, os addons e cannon-es no CDN — 26 requisições por boot — e uma que
  falhasse em 2 ms deixava o jogo em "CARREGANDO O MUNDO..." para sempre: no
  4G do jogador e na suíte (os "flakes de boot de XR", 1 → 9 arquivos por
  rodada, cresciam com o número de boots, não com a carga). O cliente usa
  `three@0.184.0` pelo alias `three-cliente` (o servidor e os bots seguem no
  `three` das dependências) — trocar a versão do cliente é decisão à parte.
  Tudo isso é `dependencies` (o Docker roda `--omit=dev`); árvore nova pede
  `npm install`. A importação que falha recarrega sozinha até 3 vezes, esperando mais a cada uma (celular trocando de Wi-Fi para 4G:
  `ERR_NETWORK_CHANGED`, que vem em rajada; era também a página de teste que "não abria" em 90 s). E o `index.html` tem um VIGIA: se o módulo do jogo não roda
  (erro de importação, ou 60 s), o botão diz e recarrega no toque — e tira o
  aviso de rotação da frente (`html.bootfalhou`): em retrato ele cobria o
  botão, e o "JOGAR ASSIM" dele só o módulo liga (E10). E se o módulo chegar
  DEPOIS do alarme (link lento), a 1ª linha do game.js desfaz o alarme —
  senão o aviso de rotação sumia a sessão inteira. Teste com módulo preso
  não espera `DOMContentLoaded` (com módulo, ele espera o módulo). Cache
  imutável só na resposta de SUCESSO (o 404/301 com um ano de cache a borda
  guardava), e as bibliotecas saem em gzip como os modelos. **Tudo que o
  celular vê ANTES do módulo rodar é HTML+CSS**: a classe `mobile` é posta
  por um script clássico no `<head>`, cópia da regra de `js/mobile.js`
  (paridade em `test/mobile-cedo`) — antes, ~4 s de "ESC pausa · ENTER" no
  4G e para sempre na tela de falha (C4). Teste de "texto na tela" lê o que
  tem ÁREA visível, não `innerText` (que inclui o `font-size: 0`).
- **O que se pega tem malha própria, e quem a esconde é o ESTADO.** A bazuca do
  terraço estava fundida na malha do interior da Torre: pega, continuava na caixa.
  Hoje `acompanharBazuca` (js/interact.js) lê `arsenal[3].locked` a cada quadro — a
  arma também chega por outro lado, e na partida online ali não se pega nada. O aviso
  que manda usar leva `vale` e se cala no uso (`calar`), senão espera na fila e
  aparece depois. `test/usar-apaga.test.js` mede os dois.
- **VR/WebXR: o jogo NÃO move a cabeça do jogador.** Em XR o three sobrescreve a
  pose da câmera todo frame relativa ao PAI — o grafo é `scene > xrRig > camera`,
  o jogo move o RIG (nos pés) e o headset move a câmera. `camera.position` deixa
  de ser coordenada de mundo. O rig NASCE PREGUIÇOSO porque todo `Object3D`
  consome 4 números do `Math.random` seedado no UUID, e criá-lo no boot
  deslocaria o worldgen de todos. Recoil, screen shake e passeio de câmera do
  menu continuam sendo calculados, mas não chegam na câmera: arrastar a vista de
  quem está de headset é enjoo, não game feel. Detalhes e armadilhas de
  ferramenta na skill `vr-quest` (`.claude/skills/vr-quest/`), que é para ser
  mantida atualizada.

## Regra permanente do porte VR (definida pelo dono do projeto)

**O desenvolvimento do VR não para até o dono mandar parar. Só ele pode
encerrar.** Enquanto não houver essa ordem, o estado padrão é: continuar
consertando o jogo.

- **Qualidade acima de tudo, e o critério é o dono.** "Passou nos testes" não é
  entrega; entrega é o jogo estar plenamente jogável no headset. Se ele disser
  que está ruim, está ruim — e o trabalho recomeça, sem discussão sobre escopo.
- **Nada de gambiarra.** Estudar a documentação e como os jogos de VR existentes
  resolvem o problema ANTES de codar. Trazer a experiência do que já funciona no
  gênero em vez de inventar.
- **Ciclo obrigatório a cada entrega: deploy → suíte completa → fix → redeploy,
  NESSA ORDEM.** Deploy é SEMPRE o primeiro passo, por padrão, sem precisar de
  aprovação por instância — confirmado pelo dono em 2026-08-30 depois de ver o
  fluxo invertido (suíte antes do deploy) numa rodada e pedir a correção
  explicitamente. `dev` → `hom` → `prod` (merge fast-forward, push pro `fork`)
  seguido do deploy mecânico de verdade no servidor (skill `deploy` +
  `deploy.env`) vêm ANTES de rodar `npm test`. Só depois disso a suíte roda; se
  ela achar erro, conserta a causa raiz e reempurra + redeploy — não é rodar a
  suíte e decidir se deploya, é deployar e usar a suíte pra confirmar (ou
  corrigir o que ela apontar).
- **Testes primários primeiro.** Testar o dublê em vez da plataforma já deixou
  passar cinco rodadas de "os controles não funcionam" com a suíte verde. Ver a
  skill `vr-quest`: o kit emulado é a base, e o teste mede a coisa (direção,
  ângulo, posição), nunca um proxy conveniente (distância, contagem).
- **Se acabarem os tokens, o dono manda `continue` e o desenvolvimento segue
  exatamente de onde parou.**

## Frente VR — como ela é tocada, e o que já custou caro

**O arranjo que funciona:** dois construtores em **git worktrees isoladas**
(`.claude/worktrees/`), com **posse de arquivo disjunta** e **faixas de porta
separadas**, mais um validador independente medindo a **árvore principal**.

- **Worktree não é capricho.** Um laudo registrou que outra frente editou a régua
  e o código enquanto o validador media, e a rodada inteira virou lixo. Enquanto
  o validador mede, a árvore principal não muda — nem para integrar entrega
  pronta. A fila espera.
- **Worktree isola ARQUIVO, não PORTA.** Agente e suíte usam as mesmas portas
  fixas por arquivo de teste. Não dispare agente enquanto `npm test` roda.
- **E a fila que espera pelo validador tem de esperar pela PORTA, não só pelo
  arquivo.** Um validador registrou ter encontrado `server.js` de duas outras
  worktrees vivos durante a rodada dele, um deles segurando a porta de um
  arquivo central da medição. Ele não descartou o laudo: mostrou 30 min de
  separação no relógio, ocupou uma porta própria para medir o que acontece
  (`FALHOU ALTO — servidor de QA encerrou antes do boot`, ou seja porta ocupada
  dá falha barulhenta, não número errado) e apontou que todo mutante mexeu o
  número na direção prevista e todo restore o trouxe de volta — o que um
  servidor estranho não faria. **Não colidiu por sorte de relógio.** Ao segurar
  a árvore para o validador, segure também as portas: nenhuma outra frente roda
  teste enquanto ele mede.
- **Posse disjunta não evita conflito SEMÂNTICO.** Duas entregas certas sozinhas
  quebraram juntas: uma moveu `correr` para o batente do analógico (para liberar
  a empunhadura ao agarrar) e a outra tinha testes que dirigiam o batente para
  medir *andar*. Os números denunciaram — "andar deu 2,800", que é a velocidade
  de corrida. Ao integrar duas frentes, rode os testes de UMA contra o código da
  OUTRA.
- **A fiação no `game.js` é do orquestrador.** Construtor entrega o trecho pronto
  para colar no relatório; quem cola é quem integra. Evita que dois agentes
  disputem o arquivo mais quente do repo.
- **Refutar é entrega boa.** Uma suspeita medida e derrubada com número vale
  tanto quanto um conserto. Briefing que só premia conserto produz conserto
  inventado.

### Onde mora o registro (não duplique número aqui — ele envelhece)

- `docs/vr/criterio-aaa.md` — **a régua**, 47 critérios. Oito deles só fecham com
  o aparelho ligado ou com um humano de headset, então o denominador honesto de
  qualquer placar é **39**. Quem constrói **não edita a régua**; argumenta no
  relatório.
- `docs/vr/validacao-<commit>.md` — um laudo por rodada de validação
  independente, com o placar, os defeitos novos medidos, e quantos deles
  nasceram de uma correção (esse último número é o melhor termômetro que a
  frente tem).
- `docs/vr/referencia-*.md` — a base de referência por assunto (locomoção, corpo,
  mira, interação, UI), com **fonte e citação literal**, e uma seção do que NÃO
  foi encontrado. Decisão de ergonomia sem lastro entra marcada como tal.
- `npm run vr:sessao` — o roteiro de sessão humana que destrava os oito
  critérios travados. Fala cada item em voz alta, colhe telemetria sozinho e
  escreve `aguardando humano`/`aguardando aparelho` onde não mediu.
- `.claude/skills/vr-quest/` — armadilhas de ferramenta do kit emulado. **Manter
  atualizada** é parte da entrega.

### O que a régua já cobrou, e que vale saber antes de mexer

- **Traduzir analógico em TECLA custa três coisas, e todas se medem.** O
  headset entregava o polegar como `KeyW/KeyA/KeyS/KeyD`: dava OITO direções
  (erro de 22,50° com o polegar a 22,5° do eixo, trocando de sinal a cada
  octante), UMA velocidade só (meio analógico e talo davam os mesmos
  1,693 m/s) e zona morta efetiva de 0,2805 contra os 0,18 declarados. O
  canal analógico já existia pronto em `js/xr/xrinput.js` e era descartado.
  Ao consertar: o canal **substitui** as teclas a pé e as MANTÉM escritas —
  `js/car.js` e `js/heli.js` dirigem por tecla e emudecem sem elas.
- **Zona morta por EIXO torce a diagonal.** Descontando a zona morta de cada
  eixo em separado, os dois encolhem o mesmo tanto em valor absoluto: a razão
  entre eles muda e o ângulo andado sai do pedido (medido: 9,79°). Radial —
  descontar da magnitude e preservar o versor — dá 0,00°. Nos eixos e nas
  diagonais exatas as duas contas coincidem, que é por que o teste de unidade
  não via diferença.
- **Em XR o corpo resolve DEPOIS da arma, e isso virou contrato de frame.**
  `FpBody.update` morava dentro do `applyFpsCamera`; `XRArma.aplicar` roda
  ~1 700 linhas depois. O IK do braço resolvia contra a pose de DESKTOP da
  arma, e a arma ia para o controle em seguida: 0,4805 m de mão fora da
  empunhadura na tela — e 0,0000 m se medida lá dentro, que é a mesma reta
  comparada consigo mesma. Hoje o desktop resolve onde sempre resolveu e o XR
  resolve depois do `XRArma.aplicar`.
- **O `gripSpace` do WebXR É a mão do jogador**, não um lugar perto dela
  ("the centroid — the center of mass — of the user's fist", MDN). O braço do
  boneco mira o controle; a ARMA é que se acomoda às mãos. Mirando a âncora
  `supportHand` da arma, o alvo ficava a 0,94–1,07 m do ombro contra 0,5881 m
  de braço — fora de alcance por construção, com o cotovelo travado em 176°.
- **O giro artificial não pode ser removido**, por mais que ele incomode:
  VRC.Quest.Tracking.1 é requisito obrigatório de loja (sentado não pode
  exigir pivô > 90°) e o XAUR do W3C o trata como acessibilidade. O que se
  faz é oferecer DESLIGAR — é o que o Half-Life: Alyx fez. E ao desligar,
  a saída tem de vir ANTES dos dois ramos: cortar só o contínuo devolve o
  giro de graça a quem escolheu passos (medido: −45,000°).
- **Em VR não existe botão de ADS.** Oito de oito FPS de VR de referência
  medem a mira pelo gesto de trazer a arma ao olho. O botão pode ganhar
  trabalho VISÍVEL (empunhar, coldrear); o que não pode é ligar uma bandeira
  que muda espalhamento e não muda a tela — o jogador aperta e não vê nada,
  e foi exatamente esse o relato do dono.

- **A mira é geometria, não gosto.** A alça deste jogo fica **6 a 20 cm acima do
  cano** (é *sight height over bore*, aqui exagerada — um fuzil real tem ~4 cm).
  Com origem no cano e alvo na alça, os dois só concordam numa distância. A
  solução é separar o que se VÊ do que ACERTA: clarão sai da boca, e o raio
  balístico nasce **sobre a linha de mira**. **Correção de 2026-08-29:** a
  afirmação de que "traçante e clarão saem da boca (sempre saíram)" era falsa
  para o caminho do BR — `br-game.js` desenha o traçante a partir da ORIGEM
  BALÍSTICA, 6 a 20 cm acima da boca, que é o modo em que o dono joga. Vale
  para o hitscan e para o clarão, não para o BR. Zeragem
  dinâmica (convergir para o primeiro obstáculo) é proibida: ela faz o ponto de
  impacto **andar entre um tiro e o outro**, e aí não há como compensar na mão.
  **Exceção medida:** projétil VISÍVEL (o foguete) nasce na BOCA e voa paralelo à
  alça — origem deslocada num foguete detona perto de quem atirou (medido: 42 de
  dano em si mesmo).
- **Os limiares de conforto da parede são geometria.** Colisor do jogador
  r = 0,42 m e plano de corte da câmera em 0,08 m: **o outro lado do mundo
  aparece com 0,34 m de separação cabeça↔corpo**. Qualquer cortina que feche
  depois disso mostra o que não devia. E a outra ponta é obrigatória: em jogo
  normal a faixa negada tem ~1,3 cm, então cortina que dispara em encosto de
  parede troca um defeito por outro pior.
- **Debruçar e enfiar a cabeça na parede ocupam a MESMA faixa de separação**
  (0,3–0,6 m contra 0,3–1,0 m). Nenhum limiar de distância separa os dois — o que
  separa é o mundo. A saída é consultar o sólido na cabeça (é o gatilho primário
  do fade no Godot XR Tools; esta base tinha só o batente).
- **IK escala com a raiz.** Comprimento de osso medido no carregamento vale para
  raiz em escala 1; em VR a raiz do corpo vale ~0,89. Sem multiplicar, o solver
  pede um membro ~12 % mais longo do que existe — e o erro resultante é MAIOR que
  o excesso, porque a clavícula para de estender exatamente fora do alcance
  verdadeiro. Aconteceu na perna e no braço.
- **`XR.foraDoCorpo` tem teto e é lido fora do conforto.** É a separação que o
  mundo RECUSOU, limitada, com o excedente virando dívida paga na volta
  (descartar deixaria quem entra 3 m e sai 3 m dois metros fora do mundo).
  `js/interact.js` usa esse número como régua de alcance — mudar a semântica dele
  muda o alcance de interação.
- **`js/xr/` não pode ser a fronteira do porte.** Os defeitos que mais
  sobreviveram são os que moram FORA de `js/xr/`, porque toda posse de arquivo
  ficava dentro dela: `city-destruction-client.js` escreve `camera.fov`,
  `.position` e `.quaternion` direto (e `grep presenting` nele devolve zero), e
  `br-game.js` pilota queda livre por `camera.getWorldDirection`. Em XR
  `camera.quaternion` é a pose da cabeça **relativa ao rig** — ler direto dá erro
  de até 180°, e já custou movimento invertido e o `rotY` errado mandado ao
  servidor. A fonte única certa é `vistaMundo()` / `yawDaVista()`.

## Frente celular (toque)

O dono joga no CELULAR. Registro em `docs/mobile/`: `referencia-mira-toque.md`
e `referencia-bots.md` (fonte + citação literal), `criterio-aaa.md` (a régua,
escrita pelo validador — quem constrói não edita).

- **A assistência de mira NUNCA assiste quem o jogador não vê.** Parte do alvo
  só conta se está desenhada (no grafo da cena), no frustum/alcance da névoa,
  com o MESMO `rayBlockedAt` do tiro livre, e acima do topo da grama. Assistir
  alguém atrás da parede ou no mato é a mesma família do wallhack de grama.
  Mouse, XR, veículo e morte ficam sem assistência. Ela age na CÂMERA (alcança
  os três caminhos do tiro sem mexer no protocolo), nunca no projétil.
  O `rayBlockedAt` NÃO basta: ele não conhece veículo, copa, tenda nem o alvo
  do estande — atrás do caminhão militar a assistência agia em 22 de 26
  esconderijos com 0 px na tela. `js/oclusao.js` testa o que está DESENHADO.
  **Escolha o esconderijo de teste pela TELA (pixels), nunca pela linha de
  visada do produto** — senão o teste compara a reta consigo mesma.
- **Ordem do quadro fora de XR e fora do carro (a pé, voando e na volta da
  câmera): olhar, vista e veículo ANTES do tiro.** O tiro saía pela câmera do
  quadro ANTERIOR: 0,73° (64 cm a 50 m) arrastando o ATIRAR, 8,9 cm andando de
  lado, 72 cm no 1º tiro do helicóptero. Voando, a bala nasce onde a linha de
  mira passa pelo helicóptero (a câmera de perseguição fica 10 m atrás). XR
  mantém a ordem antiga (contrato de frame do corpo/arma); dirigindo também
  (física, e não se atira dirigindo).
- **O som se monta no menu e o 1º toque só o ADOTA** (`preparar`/`init`, js/sfx.js): até a adoção `ctx` fica nulo,
  porque som agendado num contexto suspenso sai todo de uma vez no `resume`. O ruído é preenchido na adoção (tira do
  sorteio semeado). Teste disso não lê `navigator.userActivation` (o `evaluate` do puppeteer ativa a página) e põe a
  regra de autoplay à mão: o Chrome sem cabeça deixa tocar sempre (`test/som-no-gesto`).
- **O `click` do MESMO toque é do botão apertado** (js/touchcontrols.js,
  `engolirFantasma`). O `preventDefault()` do `pointerdown` corta só o mouse
  de compatibilidade; o `click` do toque sai mesmo assim e o Chrome o entrega
  ao que está NO TOPO no ponto (a captura do ponteiro não segura). O ≡ pausa
  na descida, o #overlay aparece, e o `click` caía nele e RETOMAVA em 4–11 ms
  (ou abria o CONFIGURAÇÕES, conforme o viewport). O `click` que cai FORA do
  botão é engolido (≤ 32 px, até 0,8 s depois de soltar); no próprio botão
  segue (é o gesto que destrava o áudio); toque novo no lugar desarma.
  **Toque de teste é `Input.dispatchTouchEvent`**: `PointerEvent` despachado
  à mão não gera `click`, e foi assim que `touch-controls` ficou verde.
- **Usou, apagou.** O botão contextual (USAR, SAIR) lê a AÇÃO que existe agora
  (`Interact.podeUsar()`), nunca a opacidade do aviso: o aviso some aos poucos, e o
  USAR ficava na tela depois do baú, da alavanca, do carro e na partida online.
  Usar cala o convite por 0,6 s (`MUDO_S`; entrar em veículo e leitura não, sair
  sim: dois toques no SAIR punham de volta no carro), e baú usado só volta a
  convidar quem se afastou 10 m. Online o botão sai no toque e volta se o
  servidor recusa (`__BR_bauPedido`). O letreiro do headset obedece às mesmas
  duas pausas (`alvoDoUsar()` devolve `false`). Coisa nova que se usa entra em
  `test/usar-apaga`.
- **O aviso aceso é botão, então não passa do analógico** (style.css, deitado:
  `max-width` até `--stickR`, e quebra a linha). De 568 a 667 px ele cobria o
  alto do anel e o polegar ali não andava (`test/aviso-sobre-analogico`).
- **O que cura corre também em veículo** (`curarDoKit` e `recuperar`, game.js): o
  `playerUpdate` não roda ao volante nem no helicóptero, e o ✚ gastava o kit
  com a vida parada até sair (`test/kit-no-veiculo`).
- **O que não cabe na bolsa não cai.** `cabe` (js/recompensa.js) é a régua única
  de escolher o item e de pegá-lo. Com tudo cheio o acaso escolhia entre três
  itens que ninguém podia pegar, e sobrava "GRANADAS CHEIAS 5/5" em 3 de 4 baús.
- **Bot sem terreno é CEGO** (ouve e investiga, não atira) e grita no stderr.
  Antes, `lineOfSight(null)` via através de tudo.
- **Agachar é replicado** (`state.crouch` 0..1 → `playerUpdate.crouch`) e o
  servidor LIMITA: fora do chão vale 0, e quem percorre > 3,38 m/s em 0,5 s é
  repassado em pé (caminho somado, não deslocamento). O boneco remoto agacha e
  as esferas de acerto descem junto. **A grama cobre parte do agachado, não o
  esconde** (32,7 % visível contra 56,2 % em pé a 30 m — lâmina de 0,62 a
  1,33 m). Não existe postura deitada.
- **Teste que teleporta o jogador acumula punição do anti-teleporte e é
  EXPULSO ao passar de 120** — a partir daí o quadro desenha outra coisa e o
  teste mede lixo. Devolva o jogador à posição que o servidor aceitou.
- **Bots (`scripts/bots.js`) pensam em funções puras (`tickBots`) que o laço
  real chama** — o teste mede o código que roda. As constantes ficam no objeto
  `AI`, cada uma com a fonte. A queixa "apelão" era onisciência + prioridade ao
  humano + reação zero; o PUBG 12.1 cometeu o mesmo erro e reverteu por hotfix.
  O stderr dos bots agora chega no log do servidor.
  **Re-espiada (decisão do dono, B14):** reação e reaquisição valem em TODA
  volta; a janela de erro só rearma na 1ª volta seguida (escondido ≤ 3 s) do
  engajamento. O relógio literal do CoD4 (3 s desde o último disparo) devolve a
  imunidade no ciclo 3 s/2 s — medido. Quem se esconde > 3 s vira engajamento
  novo a cada volta e continua imune (consequência da régua B2).
  **O caminho do bot começa na casa livre em que ele nasce** (`rota`, scripts/bots.js): rente a um muro ela é a vizinha, e direto à
  quina seguinte ele raspava na barraca para sempre.
  **Bots conhecem os prédios** (B7): `js/paredes.js` reconstrói em Node, pela
  semente, as mesmas caixas do cliente (paridade testada). Terreno e paredes
  carregam JUNTOS — se um falhar o bot fica cego e grita no stderr (terreno sem
  paredes seria wallhack silencioso). A cidade troca de paredes no evento
  `cityDestruction` (`destroyed`; a cinemática ainda conta como de pé). O som
  atravessa parede. **Bots conhecem pedra, árvore, cacto, tenda e POIs**
  (`js/obstaculos.js`, sorteios próprios da semente; paridade com o
  `obstaclesNear` em `test/paridade-semente/obstaculos-paridade.js`). A regra é a do
  `rayBlockedAt` (r·√0,8 até 3,4 m do chão; fatia de tronco na faixa
  absoluta dela), CONTÍNUA dos dois lados — amostrada a cada 1,6 m, a bala do
  jogador passava por 899 de 1 855 obstáculos que barram o bot. Quem está no
  helicóptero não é alvo de bot (decisão do dono).
- **O corpo bate em tronco e pedra na FAIXA de altura deles** (a fatia de
  tronco tem a dela; mercado e refúgio, o topo DESENHADO — `corpoAte`, só
  para o corpo; o resto, o teto da regra, chão + 3,4 m) e só deixa de bater
  ACIMA DO PULO (topo + 1,7 m; o ápice é 1,6): sem a faixa o voo do canhão
  era empurrado de lado a 20 m de um tronco; sem a margem, o pulo passava por
  cima da tenda e caía dentro dela (teleporte de 1 m); sem o topo desenhado,
  quem caía do helicóptero ficava dentro do mercado entre 3,4 e 7 m.
- **Árvore é o MODELO desenhado, não o pivô.** De perto cada árvore é um GLB
  cujo tronco não fica no centro (retorcida a ~1 m, bosquete com 3 troncos em
  fila); o colisor era um círculo no pivô — de 175 troncos vistos da
  retorcida, 159 sem colisor, e pilar invisível ao lado. Hoje o colisor é
  espelho medido dos GLBs em `js/obstaculos.js` (`ARVORE.TRONCOS`, fatias de
  0,3 m porque o tronco afina e deita), o modelo é dado da árvore (não do
  `game.js` depois do GLB), a exclusão vale para os troncos, e muda (folha)
  não barra nada. **Âncora de teste é a malha desenhada** (`Raycaster` na
  InstancedMesh, `test/malha-desenhada/arvores-colisor.js`), medindo silhueta (centro e
  largura), não contagem de retas. **Armadilha do three:** o raycast da
  InstancedMesh testa a `boundingSphere` CACHEADA — depois do LOD repartir as
  instâncias ela é de outro lugar e o raio sai cedo (chame
  `computeBoundingSphere()` antes de medir).
- **Pedra: a bala usa a MALHA desenhada** (80 triângulos reconstruídos sem
  three em `js/obstaculos.js` — mesma deformação pelo simplex do terreno,
  mesma matriz —, Möller–Trumbore), e o corpo segue o círculo de sempre
  (`corpo: false` / `bala: false` no obstáculo). O círculo de 0,8·s deixava a
  borda visível sem colisão E parava bala no ar por cima de pedra baixa (58 e
  124 de 197 silhuetas). **Fatia em altura não serve para domo** (perto do
  topo o contorno encolhe e a fatia sai minúscula) e **casco convexo tapa a
  reentrância** (bala parando no ar até 25 cm fora) — só a malha deu 0 e 0.
  **Cacto idem** (os mesmos cilindros e esfera do `game.js`, gerados no
  layout de vértices do three em `formaDoCacto`), e **barril e tenda param
  no topo desenhado** — todo cilindro de obstáculo subia até 3,4 m e parava
  bala no ar por cima de coisa baixa (`test/malha-desenhada/cacto-colisor.js`).
  **A pedra BAIXA (escala ≤ 1,1, `seixo`, mais da metade das pedras) não é
  parede, mas não é fantasma:** a bala e a visada param na malha dela, o pé
  PISA nela (`pisosDasPedras`: a superfície de cima, nos cinco lugares da
  lista de pisos) e a roda SOBE nela (`perfilDaRoda`:
  roda redonda e rampa de 45°, num heightfield que só o raio da suspensão
  acha — grupo/máscara de corpo nenhum). Antes, sola e roda entravam até
  0,6–0,7 m na pedra desenhada. **Heightfield do cannon-es tem caixa
  infinita** (`calculateWorldAABB` é um TODO dele): sem a caixa própria, todo
  raio do mundo abria as 116 pedras (+0,7 a 1,7 ms por passo da física).
- **Veículo segura bala, mas não para sempre** (decisão do dono, 2026-09-28):
  vida AUTORITATIVA no servidor (`vehicleHit`/`vehicleBlast`, mesmas travas e
  orçamento do tiro em jogador), regra única em `js/veiculo-vida.js`. Inteiro,
  barra bala nos três caminhos, na vítima e na visada do bot (o ponto único é a
  composição de `Structures.rayHit/segBlocked` no game.js). Vida zero: para de
  proteger na hora, queima 5 s, explode e some; quem está dentro morre.
  O servidor passou a carregar `three` + terreno no boot (dependencies).
  **O carro SOLTO é do último motorista até parar**: a pose vai DENTRO do
  `state` dele (`solto`) e volta DENTRO do `playerUpdate` (servidor confere
  posse, janela, velocidade, chão e parede; o bot lê o mesmo `solto`). Antes
  o servidor e os outros ficavam com a pose da SAÍDA, a até 53 m de onde o
  carro parou. **Dois voláteis seguidos para o mesmo destino: o socket.io
  descarta o segundo** — um `carSolto` à parte no tique do `state` sumia com
  o ex-motorista por 2–2,65 s, e o `carRola` antes do `playerUpdate` fazia o
  mesmo no servidor (0 updates em 4 s, medido). Dado novo vai DENTRO do
  pacote que já existe.
  Teste disso em tempo de relógio: o laço do renderer segue rodando no
  harness, e `QA.tick` por cima faz o jogo andar MAIS RÁPIDO que o relógio
  (medido: 47 m/s aparentes a 105 km/h) — regra de servidor que mede
  velocidade por relógio recusa o que é legítimo. Use `sleep`, não tick.
  **As caixas do helicóptero são as PEÇAS desenhadas** (`caixasDoHeli`,
  19 caixas: fuselagem, cone em 2 fatias, leme, mastro, esquis e suportes
  em fatias — haste inclinada numa caixa só sobra no ar). Eram 2, e a bala
  atravessava leme, mastro e esquis. Âncora do teste: a SUPERFÍCIE das
  malhas amostrada a 2 cm (`test/malha-desenhada/heli-caixas-bala`) — por vértice, cilindro
  de um segmento só tem as pontas. `caixas[0]` é a fuselagem (fumaça e
  estilhaço leem só ela).
- **Marca `noBullet` em parede** (js/paredes.js): segura o CORPO mas deixa a
  bala passar — guarda-corpo vazado da escada da Torre Nexus (como o
  `playerclip` do Source). Antes barrava bala: 90 quadros de fuzil, 120 → 120
  de vida no segurança visto entre as barras. E o contrário também existia:
  degrau desenhado maciço sem colisão de bala (16/16 tiros atravessavam).
  **Desenho sólido tem de barrar bala; desenho vazado não.**
- **Acabamento da cidade é DADO em `js/paredes.js` (`acabamentoDaCidade`), e o
  `structures.js` desenha a partir dele.** Parapeito de todo telhado, pódio,
  cornija, porta, pilastras, casa de máquinas, caixa d'água, ar-condicionado,
  antena, bancos, floreira, hidrante, lixeira, postes e o acabamento de fora e
  do topo da Torre eram só desenho: a bala atravessava 318 de 329 retas que
  batiam neles (`test/malha-desenhada/acabamento-bala.js`, âncora na malha). Viraram
  lajes `city` `noCollide` (barram bala e visada, não mudam o andar). O
  sorteio do detalhe (LCG de semente constante 0xB111D5) mora lá, na mesma
  ordem: o desenho saiu IDÊNTICO (soma de vértices e cores das 4 malhas).
  **Peça nova que parece sólida entra no dado, não num `trimBox` solto.** O
  piso do pátio do castelo também (`foundation-slab`): 715 de 3 957 retas
  que furavam o piso passavam. **Caixa de bala MAIOR que o desenho é bala
  parando no ar:** o quadrado de lado 1,8·r no poste sobrava 2–4 cm na
  diagonal e a retícula ficou branca com o inimigo à vista; cilindro vira 5
  caixas DENTRO do círculo (`caixasDeBala`), e o teste mede a sobra com reta
  RENTE (2 cm fora da superfície), não só a 0,3 m. A quina de cada caixa cai em
  cima do polígono desenhado, no rumo dela: no raio do vértice passava 1,8 cm do
  tronco de 6 lados; no círculo inscrito a bala atravessava a quina do prisma. E
  o móvel que mora numa caixa que já existia tem de ENCHÊ-LA: na farmácia, 16,5 %
  das retas paravam em cima da pilha de papelão (`test/lojas-terreo`). **A lista de paredes
  dobrou (586 → 1 133)** e `rayHit` varre linear: blocos de 16 paredes
  consecutivas com caixa-união podam a varredura (3,45 µs por reta contra
  5,25 com a metade das paredes) — no cliente e na consulta dos bots.
- **A luz do poste no chão é uma mancha só** (`LUZ_DA_RUA`, js/urbano.js): textura
  da cidade inteira, multiplicada pela noite e somada em `mat.uniforms` (é onde o
  aquecimento acha a textura; só no `onBeforeCompile` ela subia no primeiro quadro
  da noite). Chão novo que chega até a cidade chama `manchaNoChao`. Peça da rua
  fora da calçada avisa a grama (`cityGrassFactor`, `POSTES_DAS_ENTRADAS`).
- **Enquanto o modelo do carro não chega, vale a silhueta** (`js/carroprovisorio.js`): no 4G são de 2 a 7 s com ela na tela. Modelo novo de carro
  pede o contorno dele lá (`test/carro-provisorio`).
- **Carro que se pega diz de longe, e a sucata diz que não anda** (`DICA`, js/interact.js): olhando para
  ele de 4,5 a 15 m, uma LEITURA (o aperto não pega carro de longe). A sucata entra em `sucatas` pela
  própria `sucata()` de js/paradas.js: sedã largado desenhado por outro caminho fica mudo (`test/carro-ou-sucata`).
  O letreiro do headset lê a mesma dica (`dicaNaTela`) e a mesma visada do baú (`veBau`): `test/xr-dica-carro`. E "fique parado"
  é aviso que se CALA (`calar`) quando o carro anda: bomba e oficina.
- **Online a bomba do posto é do servidor** (`estourarBomba`, regra em `BOMBA` de js/veiculo-vida.js): bala e
  estilhaço pelo `vehicleHit`/`vehicleBlast` com `bomba` no lugar de `v` (mesmas travas e balde), e o cliente só
  desenha o que ele manda (`bombaEstourou`, `init.bombas`). Explosão nova que pode pegar bomba ou carro passa pelo
  servidor também: só na tela de quem a causou, a bomba estourava para um e seguia inteira para os outros
  (`test/posto-servidor`, `test/posto-online`). Teste que leva o jogador por `groundAt(x, z, 999)` o põe no TETO
  da cobertura, e a explosão ali embaixo é recusada pela cobertura, não pelo código.
- **Os carros das paradas saem de `vaga` (js/paradas.js) e ficam no FIM da frota**
  (`vagasDaPista`, js/veiculo-vida.js): o índice é a identidade no protocolo, e
  cliente, servidor e bots leem a mesma lista. Vaga nova passa por
  `test/posto-abastecer` (nada em cima, um lado livre para sair) e nasce em
  `noSeed`. Abastecer ao volante (`TANQUE`) aumenta a força, nunca a velocidade
  máxima, que é a que o servidor conhece; online quem devolve a vida é ele.
  "Parado" na bomba e na garagem é o do servidor: dentro de `FOLGA_M` de onde parou (`ancora`), não só abaixo
  de `PARADO_MS`. Arrastando devagar, o cliente dizia "Tanque cheio" e o servidor recusava calado.
  E o servidor RESPONDE a quem pediu (`abastecer` com resposta: `espera`, `longe`): a tela só diz que encheu ou
  consertou com o sim dele. Com a rede voltando de uma queda o pedido chega antes da pose, e ele recusava calado.
- **A oficina da estrada funciona** (`js/oficina.js`): parar na garagem da direita conserta, pinta (`Car.pintar`) e
  tira a patrulha da cola de quem não está sendo visto. "Visto" é `olhadoEm`, só de robô que viu; `vistoEm` recomeça
  também quando a patrulha chega. A garagem fica VAZIA (`test/oficina` dirige os três modelos até o fundo: havia um
  carro de enfeite nela). Online é o mesmo pedido da bomba (`servicosDaPista`): o servidor conta as demãos
  (`veh.tinta`) e todos chegam à cor por `tintaDe`; quem entra no meio recebe a conta no `init`, antes de os modelos
  existirem (`corNova`, js/car.js). Material dividido entre carros do mesmo modelo é clonado antes de pintar, senão
  pinta o vizinho.
- **A oficina vende peças** (`js/pecas.js`, só no solo): pneu de terra, motor forte e blindagem, na garagem, um toque de BUZINA por peça (ao volante o
  USAR é sair do carro). São do carro (`v.pecas`) e somem quando ele é destruído. A máxima não muda: é a que o servidor conhece.
- **A lanchonete serve** (`js/lanchonete.js`, só no solo): no balcão, o lanche enche a vida e por 3 min a recuperação
  é mais cedo e mais rápida (`regenera`, lida em `game.js`). Quem serve é um civil de verdade (`atende`, js/civis.js):
  fugiu ou morreu, ninguém serve; e o trânsito não o pega emprestado. Serviço novo a pé entra como candidato em
  js/interact.js e na classe `servico` do letreiro do headset (js/xr/xrinteract.js): a bomba do posto consertava pelo X
  sem o headset dizer nada.
- **A luneta do mirante marca baús no radar** (`js/luneta.js`, só no solo): os quatro cheios mais perto. Candidato novo
  do USAR pede vaga em `cands` (js/interact.js, 10): faltando uma, o aperto lança erro no lugar em que todos coincidem.
- **O frete do celeiro** (`js/frete.js`, só no solo): quem trabalha lá (`frete`, js/civis.js) dá ovos para levar ao posto,
  à oficina e à lanchonete, nesta ordem. O que quebra ovo é a batida medida pela física (`Car.atual.eventos`), lida
  depois do `Car.update`; o prazo sai da distância pela pista. Paga direto na bolsa (`Pickups.creditar`), que é o que
  serve a quem está ao volante.
- **De noite se dorme nas casas da estrada** (`js/cama.js`, só no solo): a hora salta com a tela fechada (no headset, a
  piscada de sempre). O retângulo da cama sai de `casas` em js/paradas.js e tem de casar com a desenhada em
  js/mobilia-estrada.js (`test/cama`).
- **Veículo destruído volta à vaga no solo** (`js/guincho.js`): carro que explodiu ou afogou, e o helicóptero, depois de
  2,5 min e só longe e fora da vista. Quem muda a pose de um carro de uma vez copia também a `previous*` e a
  `interpolated*` do corpo, senão ele atravessa o mapa num quadro. Online a frota é do servidor: não volta.
  **`Car.atual` é o ÚLTIMO carro dirigido, nunca null**, também a pé: "quem está ao volante" é `state.driving && Car.atual`.
  Lido como o primeiro, o afogado de quem nadou embora ficava no lago para sempre (`test/guincho`).
- **O `recomecar` de quem desenha na tela apaga ele mesmo** (relógio, placar): no VOLTAR AO MENU o quadro não roda, e
  esperar o `update` seguinte deixava os ovos de antes na tela do menu e da sala (`test/frete`).
- **A câmera de quem dirige não passa para trás da parede** (`vistaDoCarro`, game.js): três retas do teto do
  carro até ela, e só puxa quando as três batem. Com uma reta só, cada poste da rua dava um tranco na vista
  (`test/camera-do-carro`).
- **A lâmpada das paradas ilumina pelo vértice** (`aLuz`, js/luzassada.js): cada vértice do pátio, da
  construção e do móvel guarda o que recebe, e o material soma conforme a noite. Nada de luz do three (muda a
  conta e recompila tudo). Peça grande perto de lâmpada é cortada em faces (`partes`), senão o meio do piso fica
  preto; lâmpada nova entra por `k.luz` e pronto (`test/paradas-noite-luz`); baú, carro que se pega e entrada têm de ter luz (`test/estrada-paradas`).
- **O farol ilumina o chão pelo material dele** (`js/facho.js`, dentro da `manchaNoChao` e da pele da cidade): até 3 carros acesos, sem
  luz do three. O clarão da arma, emprestado, só clareava 4 m. Chão novo chama `manchaNoChao` e já recebe (`test/paradas-noite-luz`).
  Desenhado no chão, ele não sabia de parede (ia para o relevo atrás da lanchonete): para onde 4 retas por facho batem
  (`paredeDoFacho`, js/car.js), retas que seguem o chão PISADO (`groundAt`; reta única passava por cima da oficina, e o relevo
  debaixo da ponte é o fundo do lago) e só veem PAREDE (`rayHitParedes`: carro, evento e vulcão são da composição da bala).
  Parede é o que tapa três retas paralelas: poste não.
- **O facho só clareia o CHÃO: de noite, o que está NA pista precisa de luz própria** (`LANTERNA`, js/eventosdesenho.js: ponto com
  piso em pixel, como os olhos de gato). O caminhão da fuga, escuro e sem nada aceso atrás, se distinguia a 28–55 m (de dia, 120);
  lanterna de 10 cm é menos de um pixel a 100 m. Coisa nova que para na pista acende lá, e se mede na TELA (`test/eventos-noite`).
- **No celular, peça fina na pista SOME e VOLTA de dia** (razão 1, 390 linhas, 75°: a 150 m um pixel cobre 0,59 m). As tábuas
  de 0,26 m do cavalete apareciam e sumiam conforme caíam no centro de uma linha, de 90 a 240 m; por isso a luz de obra dele
  pisca também de dia (Type B, MUTCD 6F.83), alternada, e só onde a tábua tem menos de um pixel (`DIA_PX`, js/eventosdesenho.js):
  de perto ela seria um comando a mais no teto do headset. Peça nova que se deve ver na pista se mede em 844 × 390
  (`test/bloqueio-dia-celular`).
- **Quem está a pé na beira da pista vira VULTO de longe** (`criarVultos`, js/vultos.js, chamado no fim do `Civis.update`): no celular o
  pedestre tinha 3 pixels a 104 m de dia. Um ponto opaco com piso de 7 px na cor da roupa, que só desenha enquanto o corpo tem menos de
  `CEDE`·7 px (de longe a calça some no asfalto), com fundura (sem ela o que vinha depois o cobria). De noite tem a luz do corpo: fora
  do facho não aparece, de propósito. Quem entra: `L.beira` (o lugar a menos de `BEIRA` m do eixo) ou o emprestado; nada de carona.
  A medida é na TELA, numa janela em volta dele (`test/vultos-celular`): de noite o céu muda pixels entre dois desenhos.
- **Carro aceso se vê de longe por um PONTO, não pelo disco** (`criarLanternas`, js/lanternas.js): o disco na lataria tem 10 cm, e a
  60 m sumia. Tamanho em pixel com piso, só do lado para onde a luz aponta, um comando para a frota toda. Ele sai da lataria por um
  recuo em METROS na fundura: fixo, atravessava morro e casa. Luz nova de coisa que se mexe na pista entra por ele (`test/carros-noite`).
- **Quem se mexe pergunta à lâmpada no vértice** (`comLampadas`, mesmo arquivo): carro, gente, arma e manga, com a
  mesma conta. Material novo de coisa que se mexe chama isso no fim do `onBeforeCompile` (ou `receberLampadas`, se é
  de fábrica: a marca o mantém no lote do headset). Até 6 lâmpadas por parada. `replace` de shader que não acha a
  marca não avisa: a luz das pessoas sumia calada, e por isso o encaixe agora lança erro.
- **Ao volante o aperto do tiro é a BUZINA** (`js/buzina.js`): clique, o botão do ATIRAR no celular e, no
  headset, o de recarregar (lá o gatilho acelera). Lê-se ANTES do `shootUpdate`, que consome o clique. Quem
  sai do caminho sai para o LADO da frente do carro, também com ele parado. Online vai dentro do `state`
  (`buz`), e o servidor só repassa de quem ele sabe que dirige (`test/buzina`).
- **A borda do mapa segura o carro** (`segurarNaBorda`, js/borda.js, no `postStep`): só a pé e no helicóptero havia limite, e o carro
  caía até 319 m por baixo do mapa com o jogador dentro. Freia a velocidade para fora, sem parede: parede contaria batida (`test/borda-carro`).
- **Roda no chão pode carregar ZERO** (js/fisicacarro.js): subindo (tranco, explosão, quique) as quatro encostam com `q.N = 0`.
  Conta que divide pela soma das cargas guarda o zero: em `segurar` era 0/0, o carro virava NaN e o quadro parava no
  `setTargetAtTime` do som do motor (`test/carro-subindo`). O som pula número inválido e avisa no console (`test/som-carro-nan`).
- **O motor ouve só a roda que carrega peso** (`pneus`, js/fisicacarro.js): com o bico num canteiro, a roda suspensa disparava, a média das
  quatro punha o motor no corte e as do chão não recebiam força. E carro de barriga num degrau ganha um empurrão no rumo do pedal
  (`desencalhar`), só quase parado e com apoio debaixo do casco (`test/car-fisica`).
- **O freio do carro sem motorista é por quilo** (`FREIO_PARADO`, js/car.js), e a faixa boa é estreita: de menos, escorre (o
  caminhão, com o 12 de todos, ia 1 km ladeira abaixo de 27°); de mais, o atrito do cannon passa do ponto e o carro treme e ANDA
  sem dormir (o buggy, com o mesmo 12, a 10°). Meça 5 min, não 30 s: o andar tremendo é de 1 km/h.
- **Vão de ponta prende o carro**: entre duas coisas a 0,2–2,4 m a mais que o comprimento dele, cada ré e cada frente encostam e o
  endireitam, e a manobra não ganha ângulo (corredor de 4,2 m do quintal, bico do caminhão a 4,2 m do celeiro, varanda). Peça ou
  vaga nova de parada passa por `test/carro-nao-prende` (busca em grade nos dois eixos e nas diagonais, só onde um carro chega); mover uma peça
  para fechar um vão já abriu outro duas vezes. Sonda que diz se ele sai segura o pedal até o carro PARAR: trocando no primeiro contato,
  nada encostado de lado sai, e ela acusa prisão onde o jogador sai.
- **O trânsito da estrada são os carros das paradas** (`js/transito.js`, só no solo): saem da vaga e voltam para
  ela fora da vista, com a física de quem joga e `v.piloto` no lugar do teclado. Nada de carro novo (o índice da
  frota é a identidade no protocolo). "Ninguém vê" se mede com três retas ACIMA do teto: pelo meio, a lataria do
  próprio carro tapa a reta, e com uma só basta um tronco. Onde o carro está na pista sai de `projetar`, não do
  `Estrada.em`, que no entroncamento devolve o ramal. Coisa nova que fecha a pista entra no que o motorista vê
  (`dirigir`): ele atravessava a madeira do bloqueio. No harness ele nasce desligado (`transito: true` liga).
- **Quem dirige encontra o trânsito DE FRENTE** (`rumo`, js/transito.js): ao volante pela pista, o carro nasce adiante, vindo na
  outra mão, e SEMPRE dentro da névoa (`ALEM_M` pela pista e `ALEM_PERTO` em linha reta: mais perto, um tronco junto do olho
  tapava a vista num quadro e o carro aparecia). O que nascia atrás, na mesma mão, nunca alcançava ninguém: 4 de 18 cruzavam
  com quem dirigia. `LONGE_M` tem de passar de `ALEM_M`, senão o carro volta para a vaga no quadro em que nasce.
- **Quem vem na contramão, o trânsito desvia** (`desvia`, js/transito.js): o jogador ao volante de frente, a menos de
  `CONTRA_FOLGA` de onde o carro ESTÁ (não do meio da faixa: na curva ele corta), faz buzinar, tirar o pé e encostar, como diante
  da madeira. Freando na faixa, esperava a batida: 7 em 9 carros, de frente, a 80 km/h na contramão; e mesmo na mão certa,
  cortando curva, havia batida a 29 m/s. Na bomba ele não sai da vaga (`!naBomba`).
  Vale também para quem corre o racha, que ultrapassa pela contramão: o trânsito o via como nada e os dois batiam de frente. E o rival só vai
  por ela com `VE_S` segundos livres (js/racha.js), não com 110 m fixos. Quem já encostou espera passar, senão volta na frente do outro.
- **O trânsito ultrapassa quem parou na faixa** (`c.passa`, js/transito.js): 6 s de buzina, ré, e passa pela beira se cabe, ou pela outra faixa livre.
  Antes ficava atrás para sempre. Velocidade de carro no motorista tem SINAL (`paraTras`): sem ele, frear indo de ré era acelerar para trás.
- **Quem o trânsito guia dá SETA** (`setaDe`, js/transito.js; os discos em `prepararLentes`, js/car.js): ao entrar e sair do posto e ao ultrapassar.
  Manobra nova do motorista entra em `setaDe`. O teste compara a seta com o lado por onde ele passou de verdade.
- **Quem para na faixa acende o PISCA-ALERTA** (`v.alerta`; CTB art. 40 V): o trânsito parado há mais de `ALERTA_S` fora da bomba,
  o carro que ele largou e o caminhão da fuga. São as duas setas juntas, e de dia um ponto de lanterna onde o disco tem menos de um
  pixel (`forcaDoAlerta`, js/lanternas.js). A fase é do relógio do JOGO (`setaAcesa(state.gameTime)`): teste que mede a luz espera
  o disco aceso. No `D.setas` (test/helpers/transito-pagina.js) o alerta é `A`, e um disco só aceso nele conta como seta trocada.
- **Só evento NA PISTA segura o trânsito** (`NA_PISTA`, js/eventos.js: bloqueio, fuga, comboio). Perguntar se há evento qualquer desligava a
  ultrapassagem, o posto e o nascer de carro enquanto um suprimento caía longe da estrada. Evento novo que toma a pista entra na lista.
- **O trânsito abastece** (`c.posto`, js/transito.js): quem vem na mão do posto sai da faixa, para rente à bomba e volta; com alguém na vaga, bomba explodida ou posto tomado (`serve`), segue.
  O lugar sai das `bombas` da parada (`vagaDaBomba`); a saída da faixa passa por dentro da placa de preços.
- **O racha** (`js/racha.js`, só no solo): quem corre contra o jogador é um carro do trânsito com `c.racha` (faixa,
  velocidade e aderência no lugar das do trânsito); a física é a mesma. Ele não some da lista enquanto corre, e o ritmo sai da
  máxima do carro do JOGADOR: vitória sobe o nível, derrota desce. A chegada se mede pela pista, não em linha reta (`test/racha`).
  Quem corre conta que o carro da frente ANDA (`anda`, `LIDER` em js/transito.js): sem isso, a 95 km/h ele via o jogador
  como coisa parada e ficava nos 66 m atrás, na mesma velocidade, até desistir.
  Quem corre anda no limite do pneu: conte com a chuva (`pega`), senão ele sai 17 m da pista. Teste de carro diz o tempo (`D.tempo`): o clima muda sozinho no meio do arquivo.
  O primeiro convite vem aos `PRIMEIRO_S` (8 s) de pista, e o rival nasce logo adiante e já devagar se uma curva o esconde (por trás, na
  serra, levava 40 s para alcançar). Quem foi INTERROMPIDO a caminho (alarme do morro, patrulha: `pode()` falso) não recusou nada e volta
  depois do respiro; os 60 s são de quem saiu da pista ou deu meia-volta. Antes: 58 a 88 s de pista até o convite (`test/racha`).
  Nascido à frente, ele conta o que o jogador GANHA em 1 s (`acelera`): medindo só a velocidade de agora, quem saía da curva acelerando chegava 25 km/h
  mais rápido e batia na traseira dele em metade das largadas daquela reta.
  Quem troca de faixa perto do jogador pergunta de que LADO ele está: a faixa livre do outro lado era ir por dentro do carro dele. Ficou para trás no
  meio da ultrapassagem, volta para a mão. Defeito de 1 em 25 largadas se mede com cem largadas semeadas, não repetindo o teste.
- **A carona** (`js/carona.js`, só no solo): quem espera no ponto de ônibus acena para quem chega dirigindo, entra sozinho com o carro parado
  ali e vai SENTADO ao lado (`noBanco`, js/civis.js: o olho do motorista espelhado). O corpo dele é o civil de sempre, em estado `VIAJA`: sem
  susto, sem alvo, sem passada (`corpo.px = NaN`). `test/carona` mede a cabeça contra o teto da lataria: ela furava.
- **Manobras** (`js/manobras.js`, só no solo): derrapagem, salto e passar rente em carro que anda pagam pontos e enchem o
  impulso do tanque. Os limites saem de uma volta de verdade a 80 km/h, que não pode dar nenhuma (`test/manobras`).
- **A loja do posto vende** (`js/loja.js`, só no solo): um botão só, no caixa; oferece o que mais falta e cabe (`cabe`/`falta`, js/recompensa.js),
  entre o que os pontos pagam. Quem serve no balcão é `atende: 'loja'` ou `'lanche'` (js/civis.js). Candidato novo do USAR pede vaga em `cands`, hoje 10.
- **O frentista das bombas** (`js/frentista.js`, só no solo) é um civil de verdade, o ÚLTIMO de `lugaresDosCivis`, fixo e fora do
  sorteio: os 30 de antes saem idênticos. Quem para ao volante o chama; ele anda só pelo ANEL das ilhas (a laje da ilha não é piso),
  e um trecho que passa rente à lataria ou pelo corredor adiante de quem dirige fecha (`trechoLivre`). O ganho é o motor forte em
  dobro e o barro fora; encher mais depressa foi medido e saiu (ele chega com o tanque quase cheio). Sem ele, o posto é o de
  sempre. Vaga, peça ou carro novo no pátio passa por `test/frentista`: o CORPO (esferas de acerto) contra a lataria DESENHADA,
  inclusive colado ao meio-fio, e a ponta do bico chega à lataria (o último passo sai do anel, `noToque`, e volta por ele). A lataria
  é a SUPERFÍCIE (triângulos, `test/helpers/lataria-pagina.js`), nunca a caixa das malhas nem o `cfg.half`: rodas e lona passam até
  0,6 m do corpo, e "a menos de 6 cm da caixa" era o bico 14–30 cm no ar. O último passo mira o perfil do modelo na altura da ponta
  (`perfilDe`, das caixas de bala); colado ao meio-fio ele serve por trás ou dá a volta pela quina (`toqueDe`). O passo se
  refaz NA CHEGADA com a caixa de agora, e sem ele não se serve: 2 cm de carro assentando punham o passo na ilha, e ele servia do anel,
  com o bico 1,1 m no ar (refaz o lugar, `REFAZ`, ou volta). Quem desce do
  carro não desce em cima de gente (`gente`, js/saida-veiculo.js, só no solo), e o jogador a pé fecha o trecho dele como um
  carro (`jogadorNoTrecho`): descendo por trás, no caminho de volta dele, ele atravessava o jogador. Carro
  que vem para cima dele é da regra de todo civil: outra, por distância, o fazia fugir de quem ia embora. O trânsito que ele
  atende é de `test/frentista-transito`. O aviso do centro anda no relógio da PAREDE: teste que lê a fala tica no ritmo dela.
- **O motorista que o jogador faz parar reage** (`js/motoristas.js` a regra, `js/confronto.js` o jogo, só no solo): batida forte, faixa fechada
  por `FECHA_S`, arma apontada de perto e o tiro do JOGADOR (`Veiculos.aoBala`, sem `de`) no pneu, no motor ou no vidro fazem o carro parar
  (`Transito.parar`), e quem desce foge, se rende, xinga ou desce armado. Ultrapassar não é motivo. O armado é UM soldado guardado desde a carga
  (antes do instantâneo, como a patrulha), com a GRADE, o aviso e a mira de todo inimigo; quem se rendeu sai da mira, do radar e da conta de abates
  (`desarmado`, js/enemies.js): executá-lo pagava pontos. Apontar é com a mira erguida; só olhar o carro não é.
  Atrás do caminhão ele não enxergava e ia embora sem atirar: sem ver, dá a volta até a ponta (`desvio`). Um
  confronto por vez (`criarPortao`). Matá-lo armado é defesa; rendido, é crime de civil. O pneu furado é o `radius` da roda, devolvido quando
  a vida volta cheia e no `recomecar`. Motivo novo entra em `MOTORISTAS.PARA` e no `reacaoDe`, e se mede com os sorteios de `test/motoristas`.
- **Quem leva a BATIDA andando encosta antes de descer, e o carro largado volta para a vaga** (`c.bateu`, `devolverLargados`,
  js/transito.js): parando na hora, a batida na saída da oficina deixava o caminhão atravessado na frente dela para sempre (7 de 7).
  O tiro no vidro não: encostando, ele parava a 23–40 m de quem atirou, e o armado desistia sem atirar.
  Encostado ao lado do guard-rail (`guardasDe`), e só ali, a lataria do caminhão fica `FOLGA_GUARDA` antes dele, e o `acerto` da faixa só soma NA
  faixa, não a caminho dela (menos na bomba: lá ele parava 0,9 m mais longe): com 1 cm de folga, ou somando na transição, o caminhão batia na ponta do guard-rail (8 de 9 trechos). A
  volta é a regra do guincho (longe, fora da vista do carro E da vaga, vaga livre) depois de `LARGADO_S` (`test/carro-largado`).
- **Quem não é civil e anda na beira vira vulto por `Civis.incluirVulto`** (o motorista armado, js/confronto.js). A faixa refletiva no
  vulto, de noite, foi feita e saiu: ele cede ao corpo a uns 40 m, e a faixa apagava justo quando o farol chegava perto.
- **O carro suja e o lava-rápido limpa** (`js/barro.js`): sem malha nem textura; os uniforms dizem onde estão os carros sujos, e entram no material
  deles e no do lote do headset pela MESMA função (`doCarro`, js/luzassada.js). Só a casca pega barro, nunca o painel (`test/barro`).
  Online o barro é de quem dirige: vai DENTRO do `state` dele (0..100 e a cor), o servidor repassa só o de quem ele sabe que
  dirige e o guarda para o `init`. Os outros viam limpo o carro com 63 % de barro (`test/barro-online`).
- **O carro mostra o estrago** (`js/estrago.js`, pela mesma `doCarro` do barro): é conta da VIDA (`estragoDe`), que online é do
  servidor e chega a todos no `vehicleHp`. Sem pacote novo, e quem devolve a vida (oficina, bomba, guincho, JOGAR DE NOVO) devolve a
  lataria. Batida não marca: ela não mexe na vida. Farol quebrado (`v.luzQuebrada`) se lê por `acesa` em todos os que acendem: disco,
  ponto de longe, facho e clarão de quem dirige. Vidro é `cfg.vidros` no material, ou COR de vértice no RX-7 fundido e na silhueta
  (`vidroDeVertice`). A caixa do carro tem folga de 10 cm: o disco do farol do caminhão fica 7 cm fora do casco, e com 6 cm o farol
  quebrado continuava aceso. Carro com o GRUPO escondido não entra nas vagas, então teste que tira o vizinho da foto esconde as MALHAS.
  No lote do headset o material é um para muitas peças: o vidro é da PEÇA (6º texel, `vParteVidro`), não do material. O menu não
  passa pelo `Estrago.update`: quem devolve a vida fora do quadro do jogo chama `Estrago.recomecar()` (o `resetarPartida` chama).
  Teste de estrago com o passo zero: a câmera que volta do carro e a grama que se refaz também param, e o olho do jogo fica longe.
  **O helicóptero e os caminhões dos eventos estragam pela mesma regra** (as vagas de `criarEstrago`, pela vida do item em
  `Veiculos.itens`). Os caminhões são UMA InstancedMesh sem atributo por instância: cada um é uma vaga com a caixa dele no mundo, e
  o vértice de cada instância só cai na sua (caixa maior que o casco marca o vizinho). Material com `customProgramCacheKey` sai
  do lote do headset: o do helicóptero leva `userData.loteCsm` (js/lotecena.js), senão 13 das 17 peças viram desenho a mais
  (`test/estrago-heli-caminhao`). O `Estrago.update` roda depois de TODO veículo andar no quadro: antes, a marca ficava até 0,8 m atrás da lataria.
- **Chão novo por cima do relevo diz ao pneu o que é** (`Car.pisos.ligar`): o pátio das paradas era asfalto na tela e grama para a física, e o
  chão batido (beira da pista, casas, celeiro, bases) também. O teste compara o piso com a COR pintada no relevo (`test/barro`).
- **Evento para quem dirige nasce à FRENTE** (`aFrente`, js/eventos.js): 10 de 18 comboios nasciam para trás, avisavam e
  sumiam. Lugar novo de evento passa por ele, e o que já ficou para trás não fala.
- **Relógio novo da estrada aparece nas três telas** (racha, ovos, lanche): no computador é o `.invItem`; no celular o
  `#inv` era escondido inteiro e ninguém via nenhum dos três, e hoje mostra um só, o mais urgente, debaixo da vida
  (`test/hud-cruz-livre` acende todos); no headset é o `relogio` do pulso, ou a fala, para quem está ao volante.
- **O radar abre para quem dirige ou voa** (`js/mapadapista.js`: 95 m a pé, 240 ao volante) e cada parada tem placa nele. Quem
  desenha no radar recebe o alcance (`pintar(ctx, C, alcance, …)`, `MiniMap.alcance`): 95 escrito à mão cai no lugar errado. São
  três superfícies com a mesma conta: a tela (worker), a camada de cima e o pulso. O carro longe só vai para a borda no solo:
  online ele pode estar com outro (`test/mapa-da-pista`).
- **Piloto de teste não olha para a frente** (`guiar` com `livre` infinito): ele empurra quem vai adiante até os dois saírem da
  pista, e isso se lê como defeito do outro carro. Grave as duas trajetórias antes de mexer no motorista do trânsito.
- **Malha `soDesenho`** (js/paradas.js, `malha`) é enfeite a até 12 cm de algo que
  segura a bala. Peça que fica para fora (para-choque) não leva a marca.
- **`Car.vehicles` não tem os caminhões dos eventos**: são corpos da frota
  (`Eventos.cena.carros`, velocidade em `c.item.corpo`). Quem reage a carro lê os
  dois: o comboio passava por dentro do cervo parado na faixa.
- **O caminhão de evento vê pela ROTA e bate dos dois lados** (`js/frentedocaminhao.js`): o corpo dele no cannon é
  cinemático, empurra como massa infinita e ele não sentia nada. Olhava 13 m em linha reta (a fuga, só depois de
  ultrapassada): a 25 m/s entrava 1,35 m no carro parado, e o largado saía a 17–47 m/s. Alcance = reação + v²/2a + o
  que quem vem de frente anda; a fuga contorna o largado pela outra faixa (livre desde ao lado dele), para diante do
  jogador; na batida perde o que o outro ganhou (razão das massas), e a pé é atropelamento. O `lim` −1 é "encostado":
  velocidade pedida nunca abaixo de 0 (ele dava ré). Mede-se a LATARIA, não centro a centro (`test/caminhao-na-faixa`).
- **Canhão e atrações saem da SEMENTE** (`planejarAtracoes` em
  `js/maptoys-core.js`, via `construirObstaculos().atracoes`): antes cada
  módulo lia `Structures.sites` AO VIVO, que ganha o mercado e o refúgio
  depois do `await` do GLB deles — onde as atrações nasciam dependia da rede,
  e o bot não sabia do painel do campo de tiro. O painel (9 × 3,4 m) é PAREDE
  (corpo e bala) no cliente e no bot (`paredesDasAtracoes`), assentado como as
  construções; antes o bot deu 10 acertos num humano que a tela escondia atrás
  dele. **Teste de bala contra um sólido descarta a reta que outro sólido
  corta antes** (relevo rente, tronco) — senão acusa "parou cedo" onde a tela
  também para. O totem de fogos (corpo e bala: tem altura de gente) e a
  carreta e as rodas do canhão (só bala: o jogador ENTRA no canhão, e o curso
  de argolas é desenhado para o tiro que sai do centro dele — na trajetória
  REAL, com o arrasto do voo, `trajetoriaDoCanhao`: pela balística ideal a 5ª
  argola ficava depois do pouso e o curso não completava; a CARGA puxa o
  jogador da beira para o centro — se nenhum veículo ou obstáculo estiver no
  caminho; barra o caminho que entra MAIS FUNDO do que o jogador já está, no
  círculo e no helicóptero (`profundidadeNaFuselagem`): dentro/fora não basta,
  o corpo empurrado fica na face exata e a rotação o arredonda 1 ulp para
  dentro, e "começou dentro" deixava atravessar a fuselagem inteira — e o
  voo vai para a ARGOLA que a mira cruza (ou 30 m à frente): da beira, voar na
  direção da câmera saía paralelo, e mirando a 1ª argola o ponto a 30 m
  ficava fora do curso; a mira lê `vistaMundo()` (em XR, com giro
  artificial, `camera.quaternion` errava o giro inteiro); o curso é UM voo,
  reinicia com o pé no chão por 0,25 s (o `onGround` do helicóptero vaza no
  quadro da saída); o tempo é arredondado a centésimos ANTES de comparar e
  gravar — teste disso no laço REAL: com `QA.tick` o passo fixo dá 1,80 s
  exatos e esconde o ruído) também seguram
  bala (`test/atracoes-bala`, âncora na malha nomeada). O desenho do totem
  ASSENTA junto com a caixa (pedestal até o chão mais baixo — sem ele a bala
  parava no ar na fresta da encosta), e cilindro desenhado com N lados usa o
  raio INSCRITO no polígono (`r·cos(π/N)`): os fatores do `CILINDRO` são de
  círculo, e a quina passava 2,2 cm do desenho. Teste de borda RENTE precisa
  de muitos azimutes — a quina só aparece numa janela de ±7°. A lista ÚNICA é
  `paredesDasAtracoes`, e o cliente a empilha inteira no fim do
  `createMapToys`, na ordem do bot e do servidor. O cano do canhão gira para
  mirar e fica de fora — desenho que se mexe não é parede.
- **O vulcão desenhado segura bala** (`js/vulcao-solido.js`: o GLB lido sem
  three, na MESMA transformação do `js/volcano.js`, grade XZ de 2 m +
  Möller–Trumbore). O relevo é uma grade 56 × 56 de 8 bits do modelo e a
  rocha desenhada passa dele em 45 % da superfície (até 6,7 m na saia; a
  calota de lava cobre o poço da cratera): 417 de 513 retas atravessavam a
  rocha. Entra na composição única de `Structures.rayHit/segBlocked` e no
  `lineOfSight` do bot (que lê o GLB do disco). **O corpo pisa na rocha
  desenhada** (`chaoDoVulcao`: plataforma `superficie(x, z)` no `groundAt`,
  parede onde ela sobe mais que o degrau de 0,65 m; o bot anda no maior dos
  dois) — **menos a calota de lava** que cobre o poço da cratera: pisar nela
  é afundar na lava (cai no poço do relevo e queima pela regra de sempre).
  Carro ainda roda no heightfield do relevo — e quem SAI dele debaixo da
  rocha sobe para a superfície (corpo dentro da rocha, venha de onde vier,
  sobe); o painel do campo de tiro tem corpo CANNON próprio (nasce depois do
  laço de boot). **No QA o `composer.render` é no-op: nada atualiza a
  `matrixWorld` de modelo carregado depois do boot** — teste que lê vértice
  ou faz raycast nele chama `updateWorldMatrix(true, true)` antes.
- **A vítima aceita o dano se o TRONCO OU a CABEÇA estão alcançáveis**
  (`youWereHit`, br-game.js). Com um ponto só (pé + 1 m), em pé atrás de
  mureta na cintura o jogador ficava IMUNE com a cabeça de fora (vida 100 com
  o tiro do anfitrião), e com esse ponto dentro de um sólido (pedra em pé na
  encosta, degrau da escada) recusava tudo e atirava. O empurrão da malha
  (pedra/cacto) cobre tronco e olho, e debaixo dos degraus baixos da escada
  da Torre há bloqueio só de corpo (`vao`, o `playerclip` do Source).
  **Os pontos são os que o atirador VÊ**: centros das esferas de acerto do
  boneco remoto (`esferasDoCorpo`, a mesma conta, com o avanço da
  inclinação agachado) e o alto do capacete. Com o OLHO (1,62 m) no lugar da
  cabeça, atrás de muro de 1,62–1,94 m a tela mostrava o alto da cabeça e a
  vítima recusava.
- **O relevo da bala é EXATO** (`retaNoRelevo`, js/terrain.js): a grade é
  plano por triângulo, então entre dois cruzamentos de aresta (x, z e a
  diagonal b–d) a reta menos o chão é linear — sinal nas pontas e
  interpolação. A marcha de 1,6 m furava crista desenhada (85 de 160 retas
  que raspam por baixo) e segmento mais curto que o passo nem olhava o chão
  (o quadro da balística). `rayBlockedAt` e a visão dos inimigos PvE usam a
  mesma função; origem enterrada (granada no chão) tem 1 m para sair do chão.
  Âncora do teste: os triângulos do `terrainMesh` (`test/malha-desenhada/relevo-bala`).
- **Posse de veículo (`enterCar`/`leaveCar`) sai DEPOIS do `state` do
  tique**: antes, o evento normal ocupava o transporte e o `state` volátil
  sumia a cada entrada e saída (volátil emitido logo depois de outro envio
  no mesmo tique se perde).
- **O servidor conhece o chão que SUSTENTA** (`soloDaSemente` +
  `superficieSob`): relevo, piso das paredes da semente (nos dois estados da
  cidade, e as atrações), as superfícies do castelo e das torres de vigia e a
  rocha do vulcão — o que está ABAIXO da pose, não o mais alto da coluna. O
  castelo sai de `castleGeometry` (js/castle.js, pura: a MESMA conta que o
  `createCastle` materializa), as torres de `towerPlatforms`. **Acabamento
  `noCollide` não sustenta**: o helicóptero do cliente atravessa caixa
  d'água, poste e cobertura, e contá-los tirava o piloto legítimo que
  pairava por baixo (laudo a9a4ffd, P3). Para o CORPO do carro solto as
  lajes contam (só o acabamento fica de fora). Piloto precisa de 0,4 m sobre
  esse chão; carro solto no ar segue a parábola da decolagem e não atravessa
  parede; a janela do carro solto só abre para quem DIRIGIU.
  **O que o cliente PISA o servidor tem de conhecer, peça por peça**: os
  degraus da escada da Torre são caixas de bala com topo no meio do degrau,
  e no começo de cada um a rampa que o cliente anda ficava sem chão debaixo
  (o lance do andar de baixo, 3,3 m) — as plataformas do interior da Torre
  entram no estado "de pé" (somem com a cidade destruída). Carro solto: a
  parábola é um TETO, não a trajetória — subida pela velocidade horizontal
  do pacote (o deslocamento medido subestimava com o jitter), ancorada no
  último pacote ACEITO (ancorada em "agora", cada recusa a renovava).
  **Mecanismo que não muda o carro honesto e abre o desonesto SAI**: o
  QUIQUE (reiniciar a parábola no toque entre pacotes) deixava o carro
  pairar a ~2,8 m por quiques seguidos — a folga entrava na energia e
  voltava no teto do arco novo — e nenhuma das sete saídas reais precisava
  dele; a janela de meio segundo na decolagem tinha efeito medido zero.
  Saíram os dois (laudo f672d81). A parede se testa por uma GRADE 3 × 5 do
  casco (`VV.TIPOS`): pela reta do centro o carro entrava na porta com
  metade dentro da parede, e só pelos cantos um pilar de 0,5 m passava
  entre as linhas. A saída vem DENTRO do `state` (`largar`), e o `carFree`
  sai depois do `playerUpdate` volátil.
- **Modelo 3D vai em gzip no fio** (server.js, `modeloGz`): a borda comprime
  o JS mas passa `model/gltf-binary` cru — medido em produção, o fuzil chegava
  com os mesmos 557 KB do disco, e os modelos são 14 dos 17 MB do boot em 4G.
  Cada .glb é comprimido UMA vez (threadpool do zlib, em memória; em produção
  pré-aquecido depois do boot) — comprimir por pedido disputaria a única vCPU
  com a partida. 13,83 → 7,94 MB. `Vary: Accept-Encoding`, ETag próprio, e a
  fonte v1 do castelo segue 404 (`test/modelos-gzip`, âncora nos bytes do
  disco).
- **Inimigo de POSTO (Executivos da torre, guardas) não renasce à vista:** só
  com o jogador a > 75 m e sem ver o posto nem o corpo (Left 4 Dead, Valve
  2009). O corpo cai no piso do andar em que morreu, não no terreno.
- **O pé da rampa do castelo morre no relevo** (`aterroDoPe`, js/paredes.js): a ponta dela tem uma altura só e o morro é torto, e
  sobrava um degrau de até 1,5 m em que o carro batia. Entra no mundo como a pedra baixa (`seixo`): pé, roda, bala, servidor e bots
  de uma vez. Aterro ou calçada nova que se pisa segue o mesmo caminho (`test/castelo-pe-da-rampa`).
- **Construção se ASSENTA no terreno** (`js/paredes.js`): fundação até o ponto
  mais baixo da pegada, muro de base em trechos que descem a encosta, caixote
  no chão debaixo dele, portão e rampa do castelo com aterro. Antes, peça
  montada na altura do centro flutuava até 8,2 m na encosta e bicho, jogador e
  bala passavam por baixo. **Teste que escolhe parede pela altura da CAIXA
  erra** (caixote com fundação tem caixa de 2,1 m): use altura acima do chão.
  **Peça que desce sozinha dentro de uma malha só** (os caixotes do mercado,
  js/mercado.js) se separa pelo CONTORNO dela, não por um círculo: a quina que
  ficava fora do raio não descia, e o caixote aparecia rasgado em todos os
  mapas. O teste confere que nenhum triângulo estica.
- **Evento na estrada nasce longe de tudo o que está nela** (`Estrada.avulsos`,
  carros largados, gente na rua) e lê o estado do jogo pelo CAMINHO do jogo: a
  missão era passada num objeto que só tinha `set`, e lê-lo dava `undefined`,
  calado. O teste com dublê passava. Quem dirige olha a pista e não para: evento
  para ele se vê a 100 m, cabe na faixa e não freia o carro.

## Frente multiplayer

Registro em `docs/multiplayer/`: `criterio.md` (a régua, escrita pelo auditor —
quem constrói não edita) e um `auditoria-<commit>.md` por rodada.

- **Pronto = `hello`.** O socket conecta no começo do módulo do jogo, antes do
  mundo; o ouvinte do `matchStart` só existe depois do boot do BR, no MESMO
  bloco síncrono que emite o `hello` (multiplayer-client.js `boot`). Quem não
  mandou `hello` quando a partida começa entra ESPECTADOR (`participa` em
  server.js) — antes ficava VIVO na nave sem nunca mandar estado (o fantasma,
  86 s até o backstop). O roster leva `carregando`; o `hello` responde a fase
  por ack, e o cliente que perdeu o `matchStart` recarrega (`__BR_aoHello`).
  **Cliente de teste sem `hello` não entra na partida — e um `await
  matchStart` sem timeout TRAVA a suíte** (já aconteceu).
- **Queda não é saída.** Queda involuntária (`transport close/error`, `ping
  timeout`) de quem está vivo em partida guarda o personagem por
  `RECONEXAO_S` (120 s): a connection state recovery do socket.io devolve o
  MESMO id e os eventos perdidos, e o servidor reencaixa sem `init` (que faria
  o cliente recarregar). Sair por escolha (`disconnect()` do cliente) e
  expulsão saem na hora (`sairDaSala`). **Página fechada em PLAYING é
  `transport close`**: teste que fecha página e espera vitória imediata espera
  120 s — use `RECONEXAO_S` baixo ou `disconnect()`.
  **O veículo de quem caiu fica sem ninguém** (`SEM_REDE`, js/veiculo-vida.js):
  0,5 s depois de a conexão fechar (ou 1,5 s calado com ela VIVA: em segundo plano sai um `state` por segundo,
  e o helicóptero de quem minimizou descia até o chão), o servidor deixa o carro rolar até parar
  e o helicóptero descer (HELI_SOLTO), e repassa DENTRO do `playerUpdate` de
  quem caiu (outros e bots seguem). A tela dele faz a mesma conta enquanto o
  `state` não sai (`S.calado`, br-game.js `mudo`). Na volta, a mais de
  `ENCAIXE_M` do servidor, a pose é recusada sem punição e o `carRola` com
  `teu` reencaixa (mantendo a velocidade). No menu a física não anda: o `state` de quem está num
  veículo continua saindo, senão o servidor o faria rolar (21 m, medido).
  Bicho e inimigo só existem na tela: explosão que o servidor decide os fere
  pelo `ferirLocais` (js/grenades.js), a bomba do posto inclusive
  (`test/volante-sem-rede`, `-tela`, `test/posto-bicho-online`).
- **Segundo plano é rotina no celular.** A aba oculta não roda rAF; o `state`
  sai do `setInterval`. Tudo o que o `state` leva tem de existir sem quadro: a
  cabine (`shipLocalPos`) nasce no `matchStart`, e o salto do watchdog
  reprojeta na pose ATUAL da nave — só com quadro velho (com tela viva, o
  salto sai da posição desenhada: test/ship 16.11 cobra "sem teleporte").
  **O puppeteer desliga o estrangulamento de timers por padrão**: segundo
  plano de verdade é janela minimizada (rAF para) e, para timers, Chrome sem
  as bandeiras `--disable-background-*`.
- **Rota da nave dentro do quadrado da queda** (±530; a queda prende em
  ±542): fora dele o salto saía preso na borda e o anti-teleporte via
  78–230 m num pacote — strike em quem joga limpo em 56,5 % das partidas.
- **Sala vazia só volta à fábrica depois de `SALA_VAZIA_S` (60 s) vazia**: no
  `nextMatch` todos recarregam juntos e a sala esvazia por ~250 ms.
- **Relógio da partida pelo `pingx`** (hora do servidor, amostra de menor ida
  e volta): o offset do boot vinha de um `init` recebido segundos antes —
  quem entra no meio via a partida atrasada. Teste de relógio: servidor,
  navegador e teste rodam na MESMA máquina, então o relógio dela é a régua.
- **Esfriamento do código diz que é espera** (`esfriando`, `faltam`) e não
  apaga o código salvo. A política (5 erros por IP) é do dono.
- **No solo a fila do aquecimento drena no jogo** (`drenarNoSolo`, game.js; `prewarm.drenar`): o `flush` só roda no menu e na
  pausa, e o que chegava depois do clique (os carros da estrada, o material dos caminhões dos eventos) compilava na primeira vez
  que aparecia, no meio do primeiro bloqueio. Um programa por fatia, depois de `DRENA_DEPOIS_S` (a entrada é de
  `test/solo-sem-compilar`) e antes do primeiro evento (`test/bloqueio-dia-celular` cobra 0 programa com ele na tela).
- **O que só a partida pede nasce na sala, fora da cena** (`prepararNave`,
  br-game.js, pelo `LOBBY.aoAbrir`). A nave nascia no `matchStart`, e os
  programas dela seguravam a tela no começo da partida. Peça que só se desenha
  com uma conta de luzes leva `userData.soCom` (js/prewarm.js). No `beginMatch`
  nada compila: `renderer.compile` ali liga o programa da TELA, e fora do
  headset o jogo é desenhado no alvo do pós. `test/luzes-sem-recompilar` cobra 0
  programa no quadro em que a partida começa.
- **Material novo compila com as luzes daquela hora, mesmo sem ser iluminado.**
  O three põe a conta de luzes na chave de TODO programa, `MeshBasic` e `Sprite`
  inclusive; quem não é iluminado só não TROCA quando a conta muda. Peça que
  estreia no meio da partida (o aviso do headset, na nave, com as 4 luzes dela)
  leva um molde por conta (`userData.soCom`). Entrar ou sair do VR recadastra as
  peças (`prewarm.recadastrar`): o programa de um material é o do último contexto
  que o usou. `test/entrar-sem-compilar` cobra 0 programa e 0 textura ao entrar
  em VR (eram 189 e 23).
- **Baú e espólio só saem de onde se vê** (`veOBau`, js/baus.js): a mesma conta
  no cliente, que oferece, no letreiro do headset e no servidor, que confere com
  folga de 1,5 s. Botão que oferece o que o servidor recusa mente ao jogador
  (`test/bau-ve`). O baú do SOLO (js/interact.js) passa pela mesma regra: o das paradas,
  a 1,5–2,4 m da parede, abria do lado de fora (`test/bau-solo-parede`).
- **Quem entra no meio assenta cada carro na pose do `init`** (`assentar`, js/veiculos.js): o `init` já a trazia e
  ninguém a usava, e o carro largado longe aparecia na vaga de fábrica, a 103,65 m do que os outros viam.
  O helicóptero também (`Heli.assentar`; estava no heliponto, a 114 m). O `init` chega ANTES do mundo montar
  (`chegouEm`): o que anda sozinho no servidor anda também nesse intervalo, e pelo relógio da parede, não pelo do
  jogo (abaixo de 20 quadros por segundo ele fica para trás: 9,34 m no ar, `test/heli-entra-no-meio`).
- **Teste de multiplayer de verdade = navegadores pelo lobby**, não
  `startBRMatch` (pula a nave) nem dublê de socket. Partida, `nextMatch` com
  recarga, queda com o `pingTimeout` de produção (o QA usa 10 min) e rede
  degradada só aparecem assim.

## Frente favela (Morro do Vagalume)

A favela fica a leste da estrada, morro acima (x > 460, z de −38 a 88). É dado puro: a planta é uma só, e
da semente só vem a cota da pista na entrada. Quem mexe nela mexe em cliente,
servidor e bots ao mesmo tempo.

- **O dado é um, e o desenho sai dele.** `js/favela.js` (`montadaDe(heightAt)`)
  dá peças, pisos, casas, guardas e caminhos; `js/favelamoveis.js`, os móveis;
  `js/faveladesenho.js` só faz malha. Toda caixa de `pecas` é desenhada onde
  está, face por face: o que se vê é o que segura bala. **Enfeite que parece
  sólido entra no dado**; varal, fio, roupa e antena não têm caixa.
- **O corpo anda em `pisos`, não no degrau desenhado.** Degrau sem rampa no meio
  dele enterra a bota: nas escadarias largas eram 14 cm, até 31, porque se
  andava no relevo por baixo. O teto é de 200 pisos próprios
  (`test/favela-sitio`), fora os topos de móvel e uma rampa por escadaria.
- **Todo caminho novo passa pelo grafo** (`caminhos`: conexo, cada aresta
  provada com o `js/passo.js` de verdade nos dois sentidos). A guarnição e o
  chefe andam só por ele (`js/rota.js`); porta ou beco fora do grafo é lugar
  aonde ninguém vai.
- **Muitos no morro, poucos atirando.** São 41 com posto, no máximo quatro saem
  atrás do jogador, e quem atira ao mesmo tempo é limite de `js/mente.js`
  (`GRADE`), o mesmo do resto do mapa. O dono pediu mais de 30 e, na véspera,
  reclamara de "enxame": número no LUGAR, não em cima do jogador. Não aumente o
  `GRADE` para deixar o morro mais difícil.
- **Helicóptero não limpa o morro de graça** (`CONTRA_HELI`, js/guarnicao.js):
  quem atira nele de cima, ou paira a menos de 25 m por mais de 6 s, leva tiro
  no CASCO, nunca no piloto. Soldado também não mata motorista com o carro
  inteiro (decisão do dono sobre veículo).
- **Prêmio de objetivo tem uma porta só**, `Pickups.entregar`: aparece, avisa e,
  se ninguém pegar em 12 s, entra na bolsa sozinho. Chefe que chama
  `Pickups.drop` volta a "matei e não ganhei nada".
- **Aviso tem uma fila só**, `avisar({ titulo, sub, cor, prio })`. O headset
  leva 26 letras por linha e corta o subtítulo no ` · `: o que vem antes dele
  tem de caber sozinho (`cabeNoPainel`, test/helpers/morro-node.js).
- **Construção nova diz a pegada dela à grama** (`js/chaolimpo.js`; na favela,
  `nus`). Medida copiada à mão envelhece no dia em que a parede muda.
- **Baú é do servidor** (`js/baus.js`, no `init`): o navegador desenha onde ele
  diz. Lugar novo passa por `cabeDePe` e pela visada de 14 das 24 direções.
- **Branco de parede tem teto** (`cal`, js/favelaobra.js). No fim da tarde o sol
  bate de frente no morro, e a capela branca passava do limiar do bloom em 30 %
  da tela. Cor clara nova: `test/favela-arte-tela` cobra menos de 2 %.
- **Halo que se acumula soma em luz linear, sem `colorspace_fragment`.** O
  headset desenha direto no quadro final: com a conversão, o morro visto de 200 m
  à noite virava borrão branco (858 pixels por milhão contra 15). Efeito que
  soma (`AdditiveBlending`) se confere com pós (tela) e sem (XR).
- **Textura que só o shader conhece** (uniform posto no `onBeforeCompile`)
  precisa estar também em `material.uniforms`, com `needsUpdate`, para subir no
  menu (`js/prewarm.js`). Senão ela sobe no quadro em que o primeiro bicho ou
  jogador aparece (`test/textura-no-menu`).
- **Reta em trechos SOBREPÕE os trechos.** `segBlocked` não vê a parede em que o
  trecho começa: emenda exatamente na face, e nenhum dos dois a enxerga.
- **A malha do morro é montada com o menu na tela** (`montarOMorro`, game.js),
  8 ms por quadro. No carregamento ela prendia o botão 0,2 s no PC e perto de
  1 s num celular. Quem clica no instante em que o botão solta entra em até 1 s
  e nada liga (`test/solo-sem-compilar`); o resto do morro sai em fatias no jogo
  enquanto ele está além do `far` da câmera (`D.caixa`), e de uma vez ao alcance
  dela, antes do desenho (`morroDoQuadro`). De uma vez no 1º quadro era 0,25 a
  0,38 s num celular lento. A fatia não é menor que um passo do gerador: passo
  novo do morro não passa de 6 % dele, e na GEOMETRIA (até o 'malha', o que a
  página monta; a tinta é do worker) de 3 % (`test/morro-em-fatias`), e a fatia cresce
  conforme o jogador chega ao alcance (`morroDoQuadro`): fixa, a sobra caía no quadro da chegada, 0,3 a 0,8 s num celular lento. Passo
  menor custa quadros: num processador 4× mais lento o morro fica pronto ~4 s
  mais tarde no jogo (16 → 20 s depois do clique), cada quadro no orçamento.
- **Pano de janela é estreito** (12 cm, js/favelafachada.js): cortina deixa bala
  e visão passar, e larga ela escondia o soldado que atirava de dentro.
- **Peça da cena nunca vira protótipo nem empresta a matriz.** O aquecimento
  vestia cada uma com `Object.create(peça)`. O V8 dá uma forma interna só dele a
  quem vira protótipo: 33 formas viraram 324, e TODO quadro do jogo ficou 1,2 ms
  mais caro (num celular lento, de 60 para 46 quadros por segundo). E o `render`
  do palco escrevia na `matrixWorld` dividida a pose de quem não tem pai, que
  `js/matrizes.js` não refaz: com 12 s de menu, o Mercado nascia em volta do
  jogador. É cópia rasa, com `updateMatrixWorld` vazio; `test/solo-sem-compilar`
  conta as formas e as malhas fora do lugar.
- **Mudar o tamanho do canvas apaga a imagem.** A troca da resolução automática
  espera o quadro seguinte e entra ANTES do desenho (`resMudou`, game.js); depois
  dele, a tela piscava preta.
- **O que o menu prepara não cabe num quadro só** (CPU 4× mais lenta, `test/menu-em-fatias`). Textura grande
  sobe em faixas (`subirEmFaixas`, js/subirtextura.js: o atlas do morro era 77–113 ms de `texSubImage2D` numa
  chamada), e conta que não precisa do quadro vai por `aosPoucos` (js/aospoucos.js): a planta do telhado do
  mercado e do refúgio, o recorte das rodas de cada modelo de carro e a esfera da animação do Visitante. Fatia pequena demais atrasa o fim
  (em jogo o `preparar` dos veículos só vem a cada 12 quadros), e o que é fixo por modelo nem se calcula: o lugar das
  lentes é dado (`LENTE`, js/facho.js), e `test/carro-provisorio` o confere na lataria. O que aparece na tela (o modelo,
  o corpo) continua no quadro em que chega; só a conta muda de quadro.
- **Conta adiantada no menu precisa de fatia também no jogo** (`adiantar`, js/guardasdatorre.js): o clique apressado
  de um celular lento chega com 0 a 2 dos 14 postos da torre prontos, e o resto caía inteiro no `decidir` (até 105 ms
  num quadro). Teste disso conta TRABALHO (visadas), não ms: com a máquina cheia o relógio mede a fila do sistema
  (`test/guardas-no-menu`).
- **Fila que espera o modelo só espera o que depende dele** (`feitio`, js/motorista.js): as peças do motorista esperavam o
  primeiro carro chegar da rede e, para quem clica cedo, saíam no jogo; e duas filas de modelo no mesmo quadro somam (a do
  carro e a do caminhão, a cada 12 quadros: 154 a 286 ms juntas, hoje em quadros diferentes). O teste disso segura os
  modelos na rede até o jogo começar (`test/modelo-depois-do-clique`): sem isso o PC rápido os recebe ainda no menu.
- **O que o modelo da rede monta com o jogo andando sai em PASSOS, e o que pode esperar espera a entrada** (`test/entrada-em-passos`):
  a cabine é um gerador (`montar`, js/cabines.js: uma malha por `yield`, até `PASSO_MS` por chamada; `pronta` termina o resto
  na hora de sentar), e a lataria do caminhão dos eventos só se assa depois de `DRENA_DEPOIS_S` ou com evento na pista
  (de uma vez, 40–48 e 26–47 ms num celular lento, nos quadros da entrada). Peça nova da cabine entra com `yield` depois dela.
  O nome da placa é lido do driver UMA vez, no boot (`gpuTier.gpu`): o `getParameter` de novo esperava a fila da placa.
- **Modelo que chega com o jogo andando só troca o corpo provisório depois do programa pronto** (`estrear`, game.js):
  posto na cena no quadro em que chegava, o programa era ligado no meio do desenho e o quadro esperava o driver. Modelo
  novo que vem da rede passa por ele (`test/modelo-depois-do-clique` cobra 0 programa de modelo ligado no desenho).
  E ele liga **UM programa por quadro** (`estrear`, js/prewarm.js; o `drenar` do solo e o morro além do alcance também):
  o `warm` ligava todos juntos, até 5 num quadro, 9 a 28 ms cada num processador 4× mais lento, e o primeiro desenho
  ainda lia o programa (a conferência de erro espera a placa). O transparente dos dois lados é uma peça por lado, e o
  material que outra estreia ainda liga espera por ela: o 2º carro do mesmo modelo entrava e ligava no desenho. O
  mesmo teste conta programas por quadro e quem leu cada um primeiro. Chamar `warm` com o jogo andando volta ao burst.
  E a PRIMEIRA LEITURA do programa (uniformes e a conferência de erro, que espera a placa) é trabalho à parte: o
  `compileAsync` não a faz, e o que o menu ligou sem desenhar (a arma) era lido no 1º quadro do jogo. O `warm` põe cada
  programa numa fila que se lê já pronto (`ler`; o que sobra no teto de 1 s do clique, `lerJa`, 40 a 76 ms ainda no menu); o mesmo teste cobra 0 programa do menu lido no desenho do jogo.
- **A física não anda no menu, e o 1º passo do jogo montava o que é fixo** (a ordem do broadphase e os prismas do relevo
  debaixo dos carros parados): `aquecerMundo` (js/fisicaleve.js) faz isso no menu, com resultado igual bit a bit
  (`test/fisica-leve`). Cache nova do cannon-es que só nasce no primeiro passo entra ali.
- **O primeiro quadro do jogo era código rodando pela primeira vez** (489 funções compiladas nele, de ~60 módulos). Todo
  módulo do jogo (`game.js`, `js/*.js`) começa por `//# allFunctionsCalledOnLoad` (dica de compilação do V8: compila na
  carga, não no primeiro uso); módulo novo leva a linha. O que é de fora (cannon-es) se ENSAIA no menu sem mudar nada:
  o passo num mundo à parte (os contadores de número do cannon-es voltam) e o raio das rodas no mundo do jogo com
  resultado à parte (`ensaiarPasso`, `ensaiarRodas`, js/fisicaleve.js). Ensaio novo prova que não muda corpo, roda,
  contador nem sorteio (`test/primeiro-quadro`), e conta por executivo vira conta por andar (`lajesDoPosto`).
  O teste mede o quadro ANTES de chamar o ensaio na página: chamado antes, ele aquece o código e o quadro sai frio por
  obra do teste. E o assado da lataria do caminhão é gerador (`assar`, js/eventosdesenho.js): 4 ms por chamada.

## Mundo mobiliado (lojas, paradas, cabanas, bases, torre, castelo)

- **A lista de pisos mora em CINCO lugares e tem de ser igual**: `js/structures.js`
  (cliente), `server.js` (`montarSolo`), `scripts/bots.js`,
  `test/helpers/piso-node.js` e `test/helpers/cidade-node.js`. Piso novo só no
  cliente: o servidor recusa quem pisa nele e o bot anda por dentro.
- **O corpo bate se `pés < topo − 0,12` e `pés + altura ≥ base`**
  (`Structures.collide`, espelhada em `corpoEmSolido` de js/aihelpers.js e em
  js/passo.js). Na peça: `laje` segura só a bala, `soCorpo` só o corpo, `oculta`
  é volume que não se desenha. **Móvel segura os dois** (`test/movel-corpo`):
  313 de 2 796 peças deixavam o jogador andar por dentro. Cadeira e entulho
  baixo não prendem, de propósito. Móvel novo passa por `test/ninguem-preso`: nada
  de porta fechada nem de canto de onde não se sai.
- **Bala só para no que está na tela, também de longe** (`test/malha-desenhada/recheio-longe`).
  O móvel é um LOD por lugar que some a 200 m (`RECHEIO_PERTO`; a névoa começa
  a 210). Encurtar essa distância devolve o tiro que para no ar.
- **Duas peças nunca terminam no mesmo plano** (`test/faces-coladas`): com cores
  diferentes, a superfície pisca quando a câmera anda. O espelho do bar piscava
  inteiro. O revestimento da parede tem 3 cm, e o enfeite pendurado começa a
  4,5. Fundo demais também é defeito: quatro quadros nunca tinham aparecido,
  engolidos pela parede.
- **O olho (1,62 m) não encosta em pano.** A lona da barraca descia até a altura
  dele, e de dentro se via o pátio através dela. Onde o teto desce, o corpo
  para antes (`RENTE`, js/base-militar.js), e a lona sobe com o chão.
- **A chuva pergunta ao telhado desenhado** (`climaDoCampo` e `climaDaCidade`,
  js/telhados.js; `plantaDoTelhado`, js/cover.js). Caixa em volta de uma planta
  em L seca o quintal.
- **Vidro que quebra tem o que mostrar atrás** (`porDentro`, js/mobilia-*.js): fundo e mercadoria dentro da espessura do vidro inteiro, marcados
  `atras`. `test/faces-coladas` os mede sem o vidro: peça que nem assim aparece é peça perdida.
- **O que quebra é enfeite com física, nunca parede** (`js/quebraveis.js`): garrafa, copo, prato, lata, TV,
  vidro de geladeira, espelho, cadeira, vitrine e janela. A marca mora no dado de quem desenha
  (`quebra(k, tipo, …)` em js/mobilia-cidade.js e js/mobilia-estrada.js; o vidro da janela é `vidro` do kit
  e `vidros` de js/paradas.js) e só pega peça NÃO sólida: a lista de paredes (corpo, bala, visada, servidor e
  bots) não muda, então online cada um quebra na própria tela sem que isso proteja ninguém. A peça some da
  malha fundida pelos vértices dela (a faixa que structures.js grava), os cacos são uma InstancedMesh de 640
  vagas com física própria que dorme. Quem chama: hitscan e faca (game.js), projétil (br-game.js), foguete
  (`Rockets.aoPassar`), explosão (`aoExplodir`), carro e corpo no laço. Coisa nova que quebra passa por
  `test/quebraveis`, e o que se cria lá dentro é `semSorteio` (uma sequência só: com a semente de novo a
  cada chamada, material, malha e geometria saíam com o mesmo uuid, e o aquecimento conhece material pelo
  uuid). O caco bate nas caixas que seguram o CORPO pela grade (`paredesEmVolta`) mais as lajes do lugar:
  pela lista do lugar, a prateleira de fora engolia o caco. E só assenta no apoio de BAIXO: encostado de
  lado, girava para a parede e para o chão em quadros alternados e não dormia (+27 % de trabalho; seis
  granadas na barbearia ainda rolavam 5 s depois). O PISO é de cada caco (`medirPiso`), não do
  golpe: com um plano só, 43 de 300 cacos do balcão paravam a 1 m do chão. O TAMANHO é `tamanhoDoCaco`: os cacos somam a área do
  vidro da peça, até a metade dela (um terço da maior medida dava 34 pixels por caco a 3 m no celular, lasca que não se lê).
  **Quebra o tiro de QUEM a tela vê**: soldado, guarda e motorista armado pelo `risco` de js/enemies.js (a reta inteira,
  antes de o traçante encurtar perto do olho: `deps.aoBala`), e online o tiro e o foguete dos outros pelo `playerFired` e
  pelo `remoteBlast` (br-game.js), sem pacote novo. Tiro novo que desenha traçante passa por um desses. **O morro quebra
  pelo mesmo `quebra(k, tipo, …)`** (js/favelapecas.js; janela pintada em js/favelafachada.js), gravado no rascunho da
  obra e entregue em `desenho.quebraveis` depois do `fecha`: a malha é uma só e não muda. TV e janela pintada não somem,
  MORREM (`morta`: pele LISO, luz 0, no formato do atributo dela; `ecos`, o halo da janela acesa), e a volta ao menu
  devolve o atributo byte a byte. Os lugares do morro entram aos poucos no `update` (as paredes numa grade, por índice numa CÓPIA da lista, porque a cidade que cai no meio tira
  paredes da viva: `test/quebraveis-cidade-cai`; marcar a
  parede mudaria a forma dela no V8; depois um lugar por quadro) e ficam num BLOCO no fim da lista, com uma caixa só: reta
  que não a toca pula os 101 (no bar, com a CPU 4× lenta, 13,8 µs por reta contra
  29–47 sem o bloco). **O caco de vidro é a cor que atravessa** (o `aBrilho` 1 do shader dos cacos): a tinta escura da
  garrafa saturada e acesa, o reflexo do ambiente tingido por ela. Sem isso, a garrafa marrom era uma lasca cinza (saturação
  mediana 0,16 na tela do celular a 3 m; com, 0,77).
- **Escondido ainda custa.** A varredura de matrizes (js/matrizes.js) visita todo
  nó da cena: reserva que passa a partida invisível leva `pularEscondido`, e nó
  vazio de GLB se poda (`podar`, js/scenery.js; o barril tinha 25). Eram 1 130
  nós escondidos por quadro (itens no chão, arma, cabine, cidade caída), e num
  celular 4 vezes mais lento a praça do morro ia a 48 quadros por segundo; sem
  eles, 57. `test/matrizes-leves` diz quem voltou. O que um LOD acende depois da
  varredura nasce com `updateMatrixWorld(true)`; e quem acende e mede no mesmo
  quadro (teste com `Raycaster`) chama `updateWorldMatrix(true, true)` antes.
- **Consulta à lista de paredes passa pela grade** (`paredesEmVolta`, `collide`,
  `rayHit`), e à dos inimigos, pelo descarte por lugar (`CORPO`, js/aimassist.js):
  a pose de quem está longe da reta não se resolve. Quem mira ADIANTADO (o ímã do
  VR com projétil lento: 7 m à frente a 200 m) diz a `folga` ao `Corpo.naReta`,
  senão o alvo de agora parece longe. Dublê de `Structures` em teste leva
  `paredesEmVolta`: sem ela o teste mede a volta reserva, não o caminho do jogo.

## Fluxo de trabalho (git flow)

`dev` → `hom` → `prod`. Trabalho novo sai de `dev`; `hom` é o que está em
homologação; `prod` é o que está no ar. Nada entra em `hom` sem `npm test`
verde, e nada entra em `prod` sem ter passado por `hom`.

**`origin` é o repositório do WILL (`wewewe21`), `fork` é o do Renato
(`renadodreis`).** Empurrar vai para o `fork`. Mandar coisa para o `origin` é
mexer no repositório de outra pessoa — só com pedido explícito.

## Testes

- **Suíte completa:** `npm test` (`scripts/run-tests.js` já roda sequencial com
  `--test-concurrency=1`; ~15–30 min conforme a carga gráfica).
- **Enquanto edita:** `npm run test:perto` roda em uns 3 min só o que a mudança alcança e diz o que deixou de fora; `npm run
  test:falhas` repete o que falhou. Não vale como verde. Qual comando em que hora, e as medidas (a RTX é mais LENTA que a placa
  integrada aqui): `docs/testes.md`. Teste que o `test:perto` devia ter escolhido e não escolheu vira regra em `scripts/testes-mapa.json`.
- **Um arquivo:** `node --test test/<arquivo>.test.js`.
- **Contratos que dividem uma subida moram numa pasta** e o `.test.js` de
  mesmo nome só sobe a página e diz a ordem: `test/malha-desenhada/` (onze
  leituras da malha desenhada, boot padrão; `MALHA_SO=nome` roda um só, porque
  o `--test-name-pattern` pula o caso mas roda o `before` que mede).
  Teste novo que só LÊ a cena no boot padrão entra lá; o que muda o mundo, não.
  `test/paridade-semente/` (paredes e obstáculos, cliente × Node, uma subida
  por semente, com a armadilha do `Math.random` das paredes em todas).
  Blocos do mesmo arquivo que dividem uma sessão começam por um `limpar` que
  devolve o estado e CONFERE; achou sujeira, o bloco seguinte sobe outra
  sessão (`test/xr-controle-anda.test.js`): um defeito que derruba o quadro
  num bloco não pode cancelar os outros.
- **Vários arquivos à mão:** SEMPRE `--test-concurrency=1` — testes de browser usam
  portas fixas por arquivo que colidem em paralelo. (Testes de socket usam portas
  altas 21000+/23000+/26000+ — ou `PORT=0`, com a porta lida do log "Servidor BR
  no ar em http://localhost:N".) **Porta fixa ≥ 32768 é bomba:** é a faixa
  efêmera do Linux (32768–60999), e qualquer conexão de saída da máquina pode
  estar nela — `security-regression` (33000+) virou "regressão real" com
  `EADDRINUSE`. Servidor de teste novo: `PORT=0`.
- **Teste longo com partida BR tem a destruição da cidade aos 90 s de relógio
  de PAREDE** (flag `cidade`, ligada por padrão), e a cinemática toma a câmera.
  Onde ela cai depende de quanto o setup demorou: `aim-visibilidade` passava ou
  não conforme a cinemática pegasse a varredura (61 de 130 casos com a câmera
  a 200 m de altura). Se o teste não é sobre o evento, `flags: { cidade: false }`.
  **E teste que conta PIXEL fixa também a hora: `ciclo: 'dia'`.** No `auto` o
  relógio anda com a partida, e à noite o boneco some no limiar de cor
  (`postura-avatar`: 102 px de dia, 0 à noite — lido como regressão).
  **E a resolução:** a automática desce com quadro lento, e o halo do morro dava
  3× mais pixel branco a 600 × 450 que a 800 × 600 (`setAutoRes` em 0, como
  `favela-arte-tela`).
- **Suíte em paralelo:** `node scripts/run-tests.js --grupos=3` (trava por
  porta, triagem isolada no fim). Com 4 a máquina passou de carga 24 em 12
  núcleos e testes de tempo caíram.
- **O relógio do teste é o do JOGO** (`state.gameTime`), não o da parede. Na
  máquina cheia o jogo anda devagar: 2 s de parede deram 1,4 s de giro
  (−257° onde se esperavam −355°). E o jogo não para enquanto se mede: um aviso
  dele tomou o lugar do que o teste fotografava, e a granada solta a 3,2 m do
  baú voou para a bolsa no meio da conta. Cale ou limpe o que está em volta
  antes de medir. Parar o laço (`renderer.setAnimationLoop(null)`) não serve no
  celular: sem quadro novo o jogo se pausa e o HUD some.
- **Suíte isolada com `bwrap --unshare-pid` leva `--proc /proc`:**
  `proxima-partida` lê a CPU do servidor em `/proc/<pid>/stat`.
- **Flake ≠ bug.** Testes de browser (puppeteer-core + Chrome/swiftshader) têm
  portas fixas e o boot da página pode passar de 60 s sob carga. Antes de chamar
  uma falha de regressão: re-rode SÓ aquele arquivo isolado 2–3×. O runner exige
  duas passagens isoladas consecutivas para classificar flake; se continuar
  falhando, é regressão real.
- **Não matar a porta 3000** — costuma ser o servidor ao vivo do dev.
- **e2e:** `npm run test:e2e` (Python, precisa de ambiente/Chrome).
- **TDD:** teste primeiro (RED), implementa (GREEN). `npm run lint` limpo (eslint,
  `no-unused-vars` é erro).

## Commits

- Não expor IP, DNS ou detalhes de infraestrutura/deploy em commits nem em docs.

## Lições de método (custaram caro, valem para o repo inteiro)

- **Uma medição só não é baseline, e medição sem condição declarada não é
  medida.** Um número de boot publicado com poucas execuções virou critério de
  aprovação, foi "refutado" por uma medição feita com a máquina carregada, e a
  refutação estava errada. Só com N=14 e condição escrita (máquina ociosa, cache
  frio) o assunto fechou. Sinal de máquina carregada no próprio artefato: o
  `html` levando ~1 s em vez de ~200–450 ms.
- **Teste verde não prova tela certa.** Cinco arquivos de teste de rig de roda
  passavam enquanto o carro aparecia com as rodas na altura da janela na PRIMEIRA
  tela que todo jogador vê — porque todos bootavam já em jogo, e o menu não tinha
  teste. O buraco não era de cobertura de código, era de cobertura de ESTADO.
- **Auditoria de quem escreveu não é auditoria.** Nesta base, sete defeitos reais
  só apareceram em revisão independente — inclusive defeitos introduzidos por
  correções de outros defeitos. Cada rodada de "está pronto" tinha algo atrás.
- **Cuidado com o que mede o harness em vez do produto.** `startBRMatch` pula a
  fase da nave DE PROPÓSITO; uma sonda que lê a fase logo depois "prova" que o
  jogo não começa da nave — e não prova nada.
- **Não dispare agente enquanto `npm test` roda.** A suíte usa portas fixas por
  arquivo, e o agente roda os testes DELE nas mesmas portas: a suíte lê um
  arquivo pela metade ou não consegue subir o servidor, e o resultado vira
  "regressão real" que não existe. Aconteceu duas vezes: `xr-haptics` (carga) e
  `xr-body` (porta 3422 tomada pelo agente que tinha aquele arquivo). Ordem
  certa: agentes terminam, árvore fica limpa, ENTÃO a suíte roda.
- **Triagem de flake feita sob carga NÃO é triagem.** O runner re-roda o arquivo
  isolado até 3× e chama de REGRESSÃO REAL o que não passar duas vezes
  seguidas. Isso pressupõe máquina ociosa — e com agentes rodando testes em
  paralelo o isolamento é só de porta, não de CPU. Aconteceu: `xr-haptics` foi
  classificado como regressão real com 3 falhas isoladas consecutivas, passou
  4× isolado logo depois, e a suíte inteira em máquina limpa (load 1,23) passou
  sem tocá-lo. **Antes de investigar uma "regressão real", confira a carga** —
  é a mesma lição da medição de boot, que só fechou com condição declarada.
- **`git add -A` com agente trabalhando na árvore commita o trabalho dele pela
  metade — inclusive MUTANTE de teste.** Aconteceu: um agente estava numa rodada
  de reinjeção de defeito (para provar que os testes pegam), e um `git add -A`
  de outra frente varreu o arquivo no meio disso. Foi commitado, e DEPLOYADO,
  `loBlade.scale(0.35, 1, 1)` — lâmina de grama 35% mais estreita, ou seja,
  **wallhack contra quem está deitado no mato**, no desktop e no celular. O
  guarda de wallhack não pegou porque o teste dele estava sendo mutado no mesmo
  instante. Com agente ativo: `git add` só dos arquivos que são SEUS, conferidos
  um a um com `git diff --cached`.
- **Suíte interrompida deixa servidor órfão segurando porta fixa, e isso lê
  como regressão.** Testes de browser sobem `server.js` numa porta fixa por
  arquivo; matar a suíte no meio (Ctrl+C, task cancelada) deixa esse processo
  vivo, reparentado pro init. A próxima execução do MESMO arquivo falha com
  `test did not finish before its parent and was cancelled` — que parece defeito
  de código e é porta ocupada. Já custou uma investigação inteira. `npm run
  test:vr` limpa órfão PROVADO (processo do `server.js` deste repo com pai
  morto) antes de rodar, e nunca encosta na porta 3000.
  Hoje quem limpa é o zelador (`test/helpers/zelador.js`): teste que sobe o servidor à mão pega o `spawn` de lá, e quem abre o
  navegador sem o `bootGame` chama `cuidar(browser.process())`. Morto o teste, seja como for, os dois vão junto.
- **Monitor com `pgrep` casa com a própria linha de comando.** `until ! pgrep -f
  "run-tests"` nunca termina, porque o shell que o executa contém `run-tests`.
- **Placar de suíte relatado por agente não vale sem o processo MORTO.** Em
  2026-09-03 um agente de QA devolveu "168 pass / 0 fail" em 10,7 min — e o
  `scripts/run-tests.js` dele ainda estava vivo 31 min depois (o segundo
  agente o encontrou em `xr-mao-controle`). Ele leu o log pela metade e
  chamou de resultado. Enquanto isso o orquestrador rodou cinco arquivos
  "isolados" nas mesmas portas, achando a máquina livre. Antes de aceitar um
  placar: `ps -eo pid,etime,cmd | grep run-tests` tem de estar VAZIO, e o
  número tem de vir da linha final do próprio runner, não de contagem de
  `ok`. E antes de rodar QUALQUER teste: o mesmo `ps` — inclusive para os
  seus próprios.

- **"Teste que passa por acidente" já apareceu DEZ vezes nesta base, e é a
  família de defeito mais cara que ela tem.** Não é falta de cobertura: é teste
  verde sobre produto quebrado. Os formatos vistos até agora, todos reais:
  1. **Asserção que não pode falhar** — `|dir| ≈ 1` depois de `.normalize()`;
     `getFramebufferScaleFactor() === 1` num getter que não existe; tabela de
     prioridade comparada consigo mesma.
  2. **Comparar uma reta com ela mesma** — o teste da mira lia `miraDoTiro()`, e
     o código faz `_rayDir.copy(_miraDirDoTiro)`: distância zero por álgebra. Com
     o eixo óptico girado 6° (≈105 cm de erro a 10 m) o teste calculava 1,86e-15 m.
  3. **Medir o eixo em que o defeito não aparece** — o caso do alinhamento media
     a componente AO LONGO do cano; a que decide é a perpendicular. Uma arma com
     o cano cinco metros para o lado passava.
  4. **O teste dirigir o produto em vez de observá-lo** — `xr-hud.test.js`
     montava o próprio condutor: arrancando `XRHud.update()` do loop do jogo, os
     NOVE casos continuavam verdes.
  5. **Ler `visible` sem perguntar se está no grafo da cena** — objeto com
     `visible: true` e sem pai não é desenhado por ninguém. Comentando uma linha,
     `xr-radial.test.js` ficava 11 de 12 verde.
  6. **Outro guarda segurando o caso** — o caso do baú através da parede passava
     com o desconto arrancado, porque quem o segurava era o teto de 0,35 m. A
     afirmação escrita nele era falsa.
  7. **`||` com um termo que se satisfaz sozinho** — "vida subiu OU kits caíram",
     e a vida deste jogo sobe sozinha.
  8. **Dublê bom demais** — o dublê de parede era um clamp perfeito, e o teste
     passava com o defeito reinjetado. Trocado por bloco com espessura, e
     acrescentada a medida da CAUSA (quanto o dreno ofereceu ao colisor), que é
     imune a dublê.
  9. **Cenário que não exercita o limiar** — com a sonda ligada, "encostar de
     leve" nunca chegava a testar o limiar, porque a porta fechava antes.

  10. **A condição que valida o caso é a que esconde o defeito** — o teste de
     "a cabeça manda no jogo" precisa do giro artificial em ZERO para que
     régua e leitura vivam no mesmo espaço; e com o rig em zero
     `camera.quaternion` **é** a pose de mundo, então o mutante que troca
     `yawDaVista()` por `camera.quaternion` passa verde nos seis ângulos. A
     saída não foi enfraquecer o caso: foi ACRESCENTAR o complementar, com
     giro artificial diferente de zero e régua independente (transformada do
     rig + ângulo comandado). Ele pega o mesmo mutante a 156,29°.

  **A defesa que funciona é uma só: reinjete o defeito e veja o teste ficar
  vermelho, com número.** Se não muda de cor, não testa nada. E ancore a medida
  em algo INDEPENDENTE do código sob teste — o cano é geometria do modelo
  desenhado, então serve de âncora para a mira; a linha de mira não serve, porque
  é ela que gera o raio.

- **Congele no instante do evento o que você vai comparar.** Ler o cano depois do
  disparo mede o RECUO: numa automática são 0,88° (15 cm a 10 m) e na bazuca,
  que tem o coice mais pesado do arsenal, foram 42 cm de "defeito" inexistente.
  O mesmo vale para a linha de mira. Em XR some a isso o fato de a pose da câmera
  ser escrita pelo three DENTRO do `render()`: amostre com
  `setFromMatrixPosition(camera.matrixWorld)` DEPOIS do render, nunca
  `getWorldPosition()` — um sampler que ignorou isso compunha `rig(N) × pose(N−1)`
  e os dois erros se cancelavam exatamente.

- **Auditoria de quem escreveu não é auditoria — e isso vale para o
  orquestrador.** Em duas rodadas seguidas os piores defeitos foram escritos por
  quem coordenava, e foi a revisão independente que os achou: a mira que valia só
  metade do jogo, e o teste que devia prová-la e não podia falhar.

- **Mas régua que mede a coisa errada se REESCREVE — com pesquisa e com o
  motivo no arquivo.** B7 cobrava "origem do tiro a ≤ 5 cm da boca" e reprovava
  sete das oito armas com os mesmos dígitos por cinco rodadas. Os sete números
  saem de `js/weaponrig.js` com uma calculadora, sem o jogo rodando: são a
  altura de alça de cada perfil ao quarto decimal. **O critério media o ASSET e
  chamava de comportamento**, e nenhuma mudança em `fire()` mexia nele. A
  distinção que vale: afrouxar é baixar o teto para caber; reescrever é trocar a
  grandeza porque a antiga não descrevia defeito. O novo B7 tem cinco asserções
  que podem reprovar contra uma que era inalcançável por construção. **Quem
  constrói continua sem editar a régua** — isso é decisão de produto.
- **Régua não se afrouxa para desbloquear a própria frente.** Quando B7 (origem a
  ≤ 5 cm do cano) e B3 (tiro na linha de mira) se mostraram geometricamente
  incompatíveis, o teto do TESTE foi afrouxado com o motivo escrito no arquivo, e
  o texto do CRITÉRIO ficou intocado esperando decisão do dono. Critério que a
  implementação reescreve para si mesma deixa de ser critério.
