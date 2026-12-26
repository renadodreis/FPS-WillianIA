# Missão de 24/12/2026 — Morro do Vagalume, cidade, armas e castelo

O pedido veio em três fases, nesta ordem. As três estão no ar. Este arquivo
guarda o que entrou, o que foi decidido sem perguntar (e pode mudar), os números
da verificação e o que ficou de fora. As lições de código estão no `CLAUDE.md`.

## O que entrou

**Fase 1: morro e correções urgentes**
- Morro do Vagalume, favela na beira da estrada: casas, becos, escadaria, lajes e
  a mansão do chefe no alto, com guarnição e bandidos.
- Baú do chefe com prêmio; o item aparece, avisa e entra na bolsa.
- Tela do celular: o inventário abre e fecha, e não cobre mais o jogo.
- Grama fora de dentro das construções.

**Fase 2: torre, armas, veículos e vida na rua**
- Torre Nexus mobiliada nos dez andares, com guardas; terraço com helicóptero e
  bazuca.
- Bazuca que derruba helicóptero e o disco do Visitante, com tabela de armas nova.
- Carros, caminhões e helicóptero com cabine e motorista; posto que conserta.
- Civis, procurado, patrulha de robôs, cachorros e galinhas.
- Baús em todo o mapa, sem item saindo pela parede.

**Fase 3: acabamento e castelo**
- Quatro lojas com móveis (BAR DO ZECA, MERCADINHO SERRA, BARBEARIA, FARMÁCIA),
  cabanas, ruínas, posto e bases militares mobiliados.
- Castelo com escada maciça, poço, carroça e feno.
- Bichos com voz, nuvens e lago novos, faixa e aviso no limite do mapa, canteiros.
- Não chove mais debaixo de teto, e nada pisca quando a câmera anda.

## Decisões tomadas sem perguntar

**Combate**
- São 42 bandidos no morro, mas poucos atacam ao mesmo tempo.
- O foguete não persegue ninguém: assistência no projétil é proibida no projeto.
- Foguetes para destruir: carro 1, caminhão 2, helicóptero 2, disco do Visitante 3.
  A nave do battle royale continua intocável.
- Quem atira no morro de helicóptero, ou fica parado em cima dele, leva tiro no
  casco. O piloto nunca é alvo.
- Atropelar mata acima de 24 km/h.
- No headset, o coice da rajada ficou mais curto.

**Prêmios**
- O prêmio principal entra sozinho na bolsa depois de 12 s.
- As atrações (cama elástica, canhão, tiro ao alvo) não dão prêmio.
- No battle royale o baú do chefe fica sem guarda.
- A missão do morro vem no fim da lista de missões.

**Cidade e civis**
- Abater um civil tira 100 pontos e deixa o jogador procurado por 90, 120 ou
  150 s, com 2, 3 ou 4 robôs atrás.
- Os guardas da torre ficam nos andares 5, 7 e 9 e no terraço, além dos
  executivos nos andares pares.
- O chão da cidade é plano e fica na mesma altura em todo mapa.

**Veículos**
- Helicóptero sem piloto desce a 6 m/s e pousa. Se vinha a 14 m/s ou mais, explode.
- Helicóptero pilotado para em árvore, pedra, água e laje, sem levar dano.
- O posto conserta quem segura o botão por 3 s.
- A bomba do posto perde vida com bala: queima e solta fumaça por 20 s (só no solo).
- Mureta e peitoril seguram o carro.

**Mundo**
- Mesa, estante, tambor, lenha e banco seguram o corpo. Cadeira e entulho baixo
  não prendem.
- A bala passa por baixo da mesa e para no móvel.
- Os móveis aparecem até 200 m; dali em diante já é névoa.
- O contêiner da base militar fica fechado.
- Quem fica debaixo da rocha do vulcão sai por cima.

**Partida**
- JOGAR SOLO pode esperar até 1 s se o clique vier antes de o mapa terminar.
- Depois de uma queda de rede, a volta leva até 1,5 s.

## Verificação

- Suíte completa na versão `13a0122`: 477 de 482 arquivos verdes de primeira. As
  cinco falhas eram do teste (duas liam o código por dentro, duas dependiam de
  sorteio com amostra pequena, uma foi a máquina cheia) e foram resolvidas em
  `b7f063a`, a versão no ar.
- Suíte completa na versão final, `3b6dc21` (26/12): 482 de 489 arquivos verdes de
  primeira. Os outros sete passaram duas vezes seguidas sozinhos: seis caíram com a
  máquina cheia, e um lia `/proc`, que o roteiro da bateria escondia.
- Ponta a ponta com dois jogadores: 24 de 24. Três partidas online seguidas pelo
  lobby: nenhum erro.
- Ninguém fica preso: 31 lugares em 4 mapas, cerca de 105 mil quedas por mapa.
- Três validadores independentes (missão, consertos, aparelhos) aprovaram. O único
  defeito novo foi o peso do morro num celular fraco, consertado em `13a0122`.
- Dois revisores leram esse conserto. Acharam um defeito, só no headset: a mais de
  200 m, com o plasma, a ajuda de mira não agia em alvo que anda. Resolvido.
- Memória parada em cinco JOGAR DE NOVO seguidos, no PC, no celular e no headset.
- Aceite final (26/12, versão `0599e14`): quatro jogadores refizeram os 26 pontos do
  pedido no celular, nos lugares do mapa, na luta e no headset simulado. 20 passaram
  inteiros, 6 em parte, nenhum foi reprovado. Um cético refez cada defeito que eles
  acharam e confirmou cinco, todos pequenos: o aviso do cofre, a bazuca que ficava na
  caixa e o "do COLOSSO" na bolsa (consertados, veja "Depois da missão"); a entrada em
  VR com processador lento e a cidade que não cai no solo (escritos aqui).

Comandos de desenho por quadro, média em volta do lugar, de dia:

| Lugar   | PC antes | PC agora | Celular antes | Celular agora |
|---------|---------:|---------:|--------------:|--------------:|
| Início  |      220 |      205 |           154 |           143 |
| Cidade  |      210 |      169 |           138 |            97 |
| Posto   |      161 |      142 |           117 |            96 |
| Castelo |      240 |      202 |           162 |           131 |
| Estrada |      161 |      150 |           121 |           102 |
| Morro   |      163 |      131 |           113 |            73 |
| Mansão  |      158 |      136 |           112 |            80 |

"Antes" no morro é o terreno vazio que havia ali. No headset os comandos ficaram
perto do que eram: 108 no início (igual), 110 na cidade (eram 95) e 108 no castelo
(eram 99), com menos triângulos nos três (de 1,0–1,1 milhão para 0,85–0,99).

Quadros por segundo no celular com o processador 4 vezes mais lento, lado a lado:

| Lugar          | Fase 1 | Antes do conserto | Agora |
|----------------|-------:|------------------:|------:|
| Praça do morro |     57 |                48 |    57 |
| Escadaria      |     60 |                55 |    60 |

Esses números só valem lado a lado, na mesma hora. Medido de novo em 26/12, depois de
a máquina reiniciar e com outro navegador aberto, tudo saiu mais baixo, inclusive a
versão da coluna "Agora" (`13a0122`): 38 na praça e 39 na escadaria. A versão no ar
(`3b6dc21`) deu 39 e 39 ao lado dela, então nada do que entrou depois pesou. No início
e na cidade ela também empata com a de antes dos últimos consertos (`001e26c`): 44
contra 45 e 52 contra 52.

## O que ficou de fora

- O alto do torreão do castelo não tem escada. Já era assim.
- O passeio da muralha da frente do castelo não se alcança andando, e 55 de 3 989
  retas de tiro ainda atravessam a pedra dele (eram 425).
- Os andares 1 e 3 da torre não têm guarda.
- As casas mais altas do topo do morro não foram feitas. De longe (299 m), a torre
  do morro tem uns 10 pixels.
- Parte do sinal no chão do limite do mapa fica escondida pelo mato.
- Destruir a cidade ainda prende o quadro por 76 ms num celular fraco.
- No JOGAR SOLO a cidade não cai sozinha: a queda é da partida online. Já era assim
  antes da missão. Caindo, ela leva a Torre com a bazuca, o helicóptero e os guardas.

## Depois da missão (26/12)

**O botão USAR** ficava na tela do celular depois de abrir um baú, pegar a bazuca,
puxar uma alavanca ou sair do carro. Agora usou, apagou.
- O botão some em até 36 ms, no solo e na partida online com rede lenta. Se o
  servidor recusa o baú, ele volta.
- Guardar e pegar coisas num baú vazio só é oferecido a quem foi embora (10 m) e
  voltou com a bolsa cheia, ou com algo guardado ali. Vale no PC, no celular e no
  headset.
- No carro o botão diz SAIR, e a caixa que ensina a sair some em 4 s. Dois toques
  nele não põem de volta no carro.
- De bolsa cheia, o baú e os inimigos deixavam no chão item que não cabia
  ("GRANADAS CHEIAS 5/5"), em 3 de 4 baús. Agora só cai o que cabe.
- Aberto o cofre da cidade, a tela demorava até 2 s para dizer o que fazer e, depois do
  saque, seguia mandando usar por mais 3 s. Agora o aviso vem na hora e sai em 0,25 s.
- A bazuca e os foguetes continuavam desenhados na caixa do terraço depois de pegos.
  Agora saem de lá com a arma. O feixe do ninho do atirador e as marcas dos segredos no
  radar também se apagam. Na partida online, onde ali não se pega nada, a caixa está
  vazia, e o feixe e as marcas não aparecem.
- Quem quebrava o cadeado do cofre de longe e entrava depois ainda lia "cofre lacrado".
- A lista do TAB dizia "do COLOSSO" ao lado de qualquer colete. Saiu.

**Os quatro ramos de VR de 24/12**
- Armas: a arma aponta para onde o controle aponta. No ar.
- Cidade à noite: luz no chão embaixo de cada poste, fachadas e letreiros. No ar,
  nos três aparelhos.
- Eventos para quem dirige: bloqueio na pista e carga em fuga, nos três aparelhos.
  No ar. Em 7 minutos ao volante, o tempo sem nada à vista caiu de 203–225 s para
  99–116 s, e nenhum evento freia o carro.
- Entrar em VR sem congelar: com 6 s ou mais de menu, entrar no headset não prepara
  mais nada na hora (eram 189 programas e 23 texturas, com quadro de até 83 ms; o pior
  agora é de 17 ms). Do JOGAR à queda da cidade também não, na partida online e no solo
  (nele, com a queda provocada pelo teste). No ar. Quem clica em VR nos 2 primeiros
  segundos ainda espera como antes. Medido no headset simulado; no Quest de verdade, não.
  Os 6 s valem para o processador deste PC. Com ele 4 vezes mais lento (simulado), entrar
  com 6 a 12 s de menu prende um quadro de 0,2 s (era 1,1 s), e só com 20 s não prepara
  nada na hora. Dar mais tempo por quadro ao preparo não encurta isso e deixa o menu mais
  lento (medido).

**Sobras pequenas consertadas**
- Os bichos saem da frente dos caminhões do comboio.
- Na farmácia, a pilha de caixas e a gôndola seguravam bala onde não havia nada
  desenhado (16,5 % e 8,4 % das retas; agora 0,1 % e 0,2 %).
- No mercado, a quina de cada caixote ficava para trás quando ele descia até o
  chão, e ele aparecia rasgado em todos os mapas. Em 2 de 12 mapas, um deles ficava
  quase todo dentro da areia. Agora cada caixote pousa inteiro no seu chão.
