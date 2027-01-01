# Testes: qual comando, em que hora

| Hora | Comando | Quanto leva | O que garante |
|---|---|---|---|
| Editando, a cada mudança | `npm run test:perto` | alvo de 3 min | os arquivos que a mudança alcança; diz o que deixou de fora |
| Antes de rodar, para ver a escolha | `npm run test:perto -- --mostrar` | 1 s | nada roda |
| Mudou o VR | `npm run test:vr` | ~10 min | a frente de VR inteira + vizinhos |
| Depois de uma rodada com falha | `npm run test:falhas` | o que falhou | só o que falhou na última rodada desta árvore |
| Antes de `hom`, e no ciclo deploy → suíte → conserto | `npm test` ou `node scripts/run-tests.js --grupos=3` | ~1 h com 3 grupos | **a única que vale como verde** |
| Antes de commitar | `npm run lint` | ~10 s (com cache) | eslint + guarda das dependências do servidor |
| Placa de vídeo livre e quer medir de novo | `npm run test:gpu` | ~25 min | integrada contra RTX, sozinhas e duas ao mesmo tempo |

`test:perto` **não substitui** a bateria. O ciclo do dono continua deploy → suíte COMPLETA → conserto → redeploy.

## O que o runner faz (scripts/run-tests.js)

- **Registro**: cada arquivo grava a duração, a de cada caso de primeiro nível (o `duration_ms` do TAP), a carga e se
  falhou em `~/.cache/fps-testes/duracoes.json` (`QA_DURACOES` troca). Fora da árvore porque as rodadas completas rodam
  em cópias e worktrees. Grava a cada arquivo: rodada interrompida não perde o que mediu. As últimas 10 passagens de
  cada arquivo ficam em `historico` (flake que volta em rodadas diferentes vai para conserto).
- **Fila**: o que falhou na última rodada desta árvore primeiro; depois o mais longo primeiro. No fim, os dez mais caros
  e o caso mais longo de cada um.
- **Faixa dos puros** (`--puros=K`, só com `--grupos` > 1, padrão 4): arquivo sem navegador, servidor nem porta
  (`scripts/testes-grafo.js` decide) roda ao lado, sem ocupar lugar de navegador.
- **Porta do sistema**: o arquivo de navegador que só fala com o jogo por `h.port` recebe `QA_PORTA_LIVRE=1` (o servidor
  escuta na 0) e sai da trava por porta fixa. O resto trava como antes. `QA_PORTA_LIVRE=0` desliga.
- **Sem opção nenhuma é a suíte de sempre**: um arquivo por vez, `--test-concurrency=1`, triagem igual (falhou → isolado
  até 3×, dois passes seguidos = flake). Continuam valendo `node --test test/x.test.js`, `QA_PORTAS`, `--grupos`, `--so`.

**Antes e depois** (27 arquivos: toque, VR, pixel, servidor, partida online, trânsito, som, boot; `--grupos=2`, o de
antes com `QA_PORTAS=720`, o de depois com `--puros=4` e a porta do sistema; N=5 pares alternados, carga 5 a 17):
fila principal 392/373/355/285/294 s antes, 349/294/337/265/268 s depois (mais rápido nos 5 pares, mediana 355 → 294 s).
Nos dois lados os mesmos 277 casos; as falhas que apareceram foram de tempo sob carga, dos dois lados
(`solo-sem-compilar`, `postura-avatar`, `xr-controle-anda`), e nos pares 4 e 5 os 27 passaram inteiros antes e depois.

## A subida do jogo (test/helpers/harness.js, navegador.js)

Para onde vão os segundos (sonda `etapas.js`, N=5, carga 1,4 a 6): servidor 0,74–0,85 s · Chrome 0,13–0,17 s ·
`goto` até `domcontentloaded` 0,17–0,30 s · rede termina em ~1,3 s · `window.__game` em ~2,6 s · morro montado em ~3,3 s.
No perfil de CPU de uma subida (N=1): 1,1 s no three (352 ms no `onFirstUse`, a espera da compilação dos shaders),
o resto é o jogo montando o mundo (carro, estrada, grama, terreno, nuvens).

O que se reaproveita com isolamento honesto, e o que mediu:

| Ideia | Medido | Decisão |
|---|---|---|
| Chrome lançado junto com o servidor (não depois) | −126 ms na subida (N=6, carga 3–4,5) | entrou |
| Cache de shader do ANGLE semeado no perfil NOVO | −293 ms (N=5 pares, carga 3–3,7); com o anterior, −388 ms (N=6) | entrou; arquivo que mede compilação ou subida sobe frio |
| Cache HTTP + cache de código V8 (`--disk-cache-dir`) | 0 (média fria 3 286 ms, quente 3 266 ms, N=5) | fora |
| Servidor quente (2ª página no mesmo servidor) | 0 (3 321 ms contra 3 286, N=5) | fora |
| Perfil inteiro reaproveitado | −485 ms, mas leva localStorage de um arquivo para o outro | fora: é estado |
| Navegador aberto, contexto novo por subida | o lançamento (0,13–0,17 s) já some atrás do servidor | fora: ganho zero, risco de dividir o processo de GPU |

O teste que fecha o navegador, mata o servidor ou passa `chromeArgs` continua com o dele: cada subida é um servidor novo e
um perfil novo. O cache de shader troca só o TEMPO de compilar, nunca o número de programas; mesmo assim sobe frio
quem tem no nome `compil|prewarm|no-menu|boot|carregamento|caixa-preta|primeiros-passos|textura|sombra|luzes`, ou no
texto `compil|.programs|prewarm`. `QA_CACHE_GPU=0` (ou `bootGame({ cacheGpu: false })`) desliga.

`h.tempos` diz quanto cada etapa levou; `QA_TEMPOS=1` imprime. `h.placa` diz a placa que o WebGL do jogo usou.

## Placa de vídeo

`QA_GPU=auto` (padrão) · `integrada` (o GL nativo; `gpu` é o nome antigo) · `nvidia` (ANGLE sobre Vulkan com o ICD da
NVIDIA, sem PRIME) · `swiftshader`. Sem a placa pedida cai para o que existir e avisa; pedir placa e receber software
falha ALTO (no `auto`, avisa). `--gpu=dividir` no runner alterna os grupos entre as duas.

Medido em 31/12 com a RTX LIVRE (no `nvidia-smi` só o Xorg, 53–131 MiB; o python do dono não estava nela), carga 3
a 23 em 12 núcleos. Cada "navegador" = sonda (subida + 600 passos + 60 quadros com `readPixels`) + `xr-vinheta-pixel` +
`postura-avatar`. N=5 rodadas, ordem das configurações girando (`scripts/medir-gpu.js`, medianas):

| Configuração | Parede | Testes | Subida | 600 passos | 60 quadros |
|---|---|---|---|---|---|
| integrada | 49,9 s | 42,5 s | 5 368 ms | 982 ms | 1 014 ms |
| RTX | 58,3 s | 49,7 s | 6 364 ms | 820 ms | 903 ms |
| integrada + integrada | 58,8 s | 51,3 s | 5 489 ms | 1 487 ms | 1 665 ms |
| RTX + RTX | 63,0 s | 47,6 s | 8 193 ms | 1 110 ms | 1 153 ms |
| integrada + RTX (dividir) | 60,8 s | 50,5 s | 7 653 ms | 1 335 ms | 1 085 ms |

- A RTX desenha um pouco mais rápido e SOBE mais devagar (Vulkan), e os testes são CPU: no total ela perde, sozinha
  e em dupla. Dividir a carga entre as duas não rendeu (60,8 s contra 58,8 s das duas na integrada).
- **Os testes de pixel MUDAM de resultado na RTX.** Os 25 arquivos que leem pixel, um runner em cada placa ao mesmo
  tempo (carga 14 a 43): integrada 201/202, RTX 199/202. `avisos-legiveis` (contraste do aviso sobre o fundo:
  "MISSÃO CONCLUÍDA" 2,39:1, "FOGUETE NO AR" 1,09:1) falhou 4 de 6 vezes na RTX e 0 de 3 na integrada;
  `aim-visibilidade` (custo da oclusão por quadro, 1,15 ms) 4 de 4 na RTX e 0 de 1 na integrada. O `postura-avatar`
  falha igual nas duas e igual no código de antes (33,8 % contra 48 %, já falhava no HEAD a8f9621).
- Por isso o `auto` continua a integrada. Trocar pede investigar esses dois arquivos primeiro.

Para repetir com a RTX livre: `npm run test:gpu` (ou `-- --n=10`). Ele imprime a condição (carga, processos na RTX).

## Mais em paralelo

- **Portas**: só 15 portas eram disputadas entre arquivos (por ~30 arquivos). A trava quase não segurava ninguém; o que
  a porta do sistema resolve é a COLISÃO com outra frente ou outra cópia rodando junto (o `QA_PORTAS` à mão). 278 dos
  314 arquivos de navegador recebem a porta do sistema; os outros 36 e os 42 de servidor seguem com a deles, travados.
  Arquivo de navegador que usa a constante da porta fora do `bootGame` (ex.: `boot-sem-cdn`) falha ALTO com
  `QA_PORTAS`, como sempre falhou: não é efeito disto.
- **Puros ao mesmo tempo** (16 arquivos puros, 177 casos; N=5 por K, ordem girando; carga 5,7 a 28, com dois
  navegadores de outra medida rodando junto na maior parte): K=1 mediana 99 s · K=2 55 s · K=4 42 s · K=6 32 s.
  **Zero falhas nas 20 rodadas.** O padrão é 4 (2,35×): o CLAUDE.md registra falha de tempo com 4 grupos de
  NAVEGADOR (carga 24), e K=6 sobre 3 navegadores não foi medido.
- **Navegadores ao mesmo tempo**: não medi mais de 2 (a máquina é dividida com outras frentes). `--grupos=3` segue
  o que o dono usa; `test:perto` usa 2.
- Conta, não medida: com as durações da rodada de 31/12 (509 arquivos, 11 626 s), `--grupos=3` leva 3 875 s e
  `--grupos=3 --puros=4` 3 628 s (−6 %), se os puros não encarecerem os outros.

## test:perto

Escolhe por pontos (o próprio teste mudou; usa um helper mudado; importa o módulo mudado pelo grafo estático;
tem o nome do módulo; cita o arquivo; menciona o nome; as palavras raras das linhas mudadas num arquivo largo —
`game.js`, `br-game.js`, `server.js`, `index.html`, `style.css`, onde o grafo não serve porque o jogo importa tudo) e
pelo mapa escrito `scripts/testes-mapa.json` (o que nada disso vê: o anti-cheat a cada mudança do servidor, a ordem do
`Math.random` no worldgen, o motor dos testes). Enche o orçamento pela duração registrada, com 2 navegadores e 4 puros. O teste que mudou entra sempre; quando só eles já
passam do alvo, os outros ganham mais 90 s.

**Prova** (`npm run test:perto -- --prova=34`): nos 34 commits mais recentes que mudaram código E teste, entrando só
o código, ele escolheria 45 dos 51 testes que os commits mudaram (88 %). Os 6 de fora: 4 não cabem no orçamento
(`hud-cruz-livre` leva 180 s sozinho, duas vezes; `server.test` 154 s; `manobras`) e 2 não são alcançáveis pelo código
(`br-bot-visual`, conserto de flake no próprio teste; `volta-da-pista-jogo`, ajuste de efeito colateral). Nos 14 mais
recentes, 19 de 24; nos 20 anteriores, que não usei para ajustar a regra, 26 de 27.

**Defeito reinjetado** (`js/borda.js`: a borda deixa de segurar o carro): escolheu 54 arquivos (estimativa 178 s),
rodou em 196 s mais 91 s de triagem (carga 4 a 7), e `borda-carro` falhou ("passou do limite do jogador: longe
587,08") e foi classificado REGRESSÃO REAL. Com o código de volta, `borda-carro` passou.

## Lint

`npm run lint` = eslint + `scripts/checar-deps-servidor.js`.

- Regras do núcleo fora do `recommended` que a base inteira já passa (zero ocorrências em 2026-12-31): `eqeqeq` (smart),
  `array-callback-return`, `no-template-curly-in-string`, `no-unreachable-loop`, `no-throw-literal`,
  `prefer-promise-reject-errors`, `radix` e outras (lista em `eslint.config.js`).
- Lições do CLAUDE.md como regra, cada uma conferida com o defeito reinjetado (vermelho) e com a forma certa (verde):
  `camera.quaternion` e `camera.getWorldDirection` no `br-game.js` e no `city-destruction-client.js`; `stdio: 'ignore'`
  em filho do `server.js`. A porta fixa ≥ 32768 em teste é a regra `fps/porta-efemera` (`scripts/eslint/regras.js`).
- Guarda das dependências: percorre o grafo do `server.js` (e do filho que ele sobe, `scripts/bots.js`) e falha se um
  pacote alcançado não estiver em `dependencies`. Com `three` movido para devDependencies: `three (importado por
  js/terrain.js)`, saída 1.
- Medidas e recusadas: `no-promise-executor-return` (590 avisos, é o `new Promise(r => setTimeout(r, n))`),
  `no-use-before-define` (533), `no-loop-func` (148), `require-atomic-updates` (179), `no-self-compare` (7, todos testes
  de NaN de propósito), `Box3.setFromObject` em teste (20, nenhum em SkinnedMesh conferido), checkJs (950 erros, todos
  de inferência nos 13 de maior sinal lidos).
