/* ================================================================
   A ALTURA DO JOGADOR EM VR: quem joga sentado vê e anda como quem está de pé.

   O DEFEITO. O jogo tomava a altura do aparelho ao pé da letra e nunca
   perguntava como a pessoa joga. Sentado (cabeça a ~1,15 m), ou com o chão do
   Quest marcado alto, a vista ficava dentro da grama, o boneco encolhia e
   dobrava o joelho. E quem entrou de pé e sentou depois passava o resto da
   sessão AGACHADO: corpo dobrado e metade da velocidade.

   A SAÍDA é a do gênero: desloca-se a ORIGEM na vertical, nunca a escala.
     Meta, Interaction SDK (StandingSetting): "Adjusts the Locomotor height
       offset when the player is seated, allowing them to remain at standing
       height during the experience."
     Godot XR Tools (player_body.gd, calibrate_player_height):
       player_height_offset = (player_height - base_height) / world_scale
     Half-Life: Alyx, Height Adjust: "Stand" é a opção recomendada sentado.

   DUAS ALTURAS, e confundi-las era o defeito:
     `ref`       a cabeça do jogador na postura normal DELE, medida no aparelho
     `olhoDePe`  onde o olho fica no jogo nessa postura (= ref + desloc)
   A cabeça continua 1:1: agachar 30 cm baixa a vista 30 cm, sentado ou de pé.

   DE ONDE SAI O LIMIAR DE 1,48 m. Olho sentado, a partir do assento: 0,70 a
   0,86 m (p5 a p95); com assento de 0,42 a 0,55 m dá 1,12 a 1,41 m. Olho de pé:
   1,42 m no p5 feminino, 1,54 m no masculino. As faixas se tocam em 1,42, e
   errar para o lado de erguer é inofensivo: a pessoa fica com a altura de todos.
   (Tabelas do NCSU Ergonomics Center; docs/vr/referencia-locomocao.md §2.6)

   NINGUÉM GANHA NADA COM ISSO NO ONLINE. O alvo é o olho do jogador de monitor
   (1,62 m), o ajuste fino tem teto, e o servidor recebe o mesmo `crouch`. Quem
   está sentado e se LEVANTA para espiar por cima do muro bate no TETO até a
   altura nova ser medida.

   PURO: sem three, sem DOM, sem Object3D (contrato do worldgen).
   ================================================================ */
import { CHAVE } from './xrturn.js';

export const OLHO_EM_PE = 1.62;            // o olho do monitor (game.js, player.eyeH)
export const LIMIAR_EM_PE = 1.48;          // referência abaixo disto não é gente de pé
export const OLHO_FAIXA = [1.40, 1.85];    // até onde o AJUSTE leva o olho
export const OLHO_MAX = 2.10;              // e o teto de quem é alto (criterio C1: 1,20 a 2,10 m)
export const AJUSTE_MAX = 0.20;            // ajuste fino do jogador (m)
export const AJUSTE_PASSO = 0.02;
export const MODOS_ALTURA = ['auto', 'sentado', 'empe'];
export const ROTULOS_ALTURA = { auto: 'AUTOMÁTICA', sentado: 'SENTADO', empe: 'EM PÉ' };

const LEITURA_MIN = 0.15;       // abaixo disto não é cabeça: é origem errada (`local`)
const REF_FAIXA = [0.45, 2.40];
/* SUBIR EXIGE SUSTENTAÇÃO: um pico (headset ajeitado na mão, rastreio pulando)
   não pode virar altura. LEVANTAR DA CADEIRA é inconfundível e vale mais cedo. */
const SUSTENTA = 0.75, SUSTENTA_LEVANTOU = 0.30, LEVANTOU = 0.18;
/* DESCER É AMBÍGUO: agachou ou sentou? A altura não responde (a cabeça de quem se
   ajoelha e a de quem usa uma cadeira ficam na mesma faixa) e o tempo também não
   (quem se esconde fica parado 30 s). O que separa é o EQUILÍBRIO: de cócoras o
   peso tem de ficar sobre os pés e a cabeça desce reta; na cadeira o quadril vai
   para trás do calcanhar e leva a cabeça junto. Então:
     recuou na descida  → sentou, depois de SENTOU_S sem mirar nem atirar
     desceu reto        → agachou, e FICA agachado; mas quem ANDA pelo analógico
                          com o tronco firme está apoiado numa cadeira (`firmeza`)
     foi para a frente  → ajoelhou, e FICA agachado
   Quem continua na dúvida resolve apertando PULAR ou o analógico de agachar (é o
   pedido de ficar de pé; `duvida()` faz o visor avisar), ou andando no analógico por um tempo que ninguém aguenta de cócoras. Morto, no
   carro ou fora da partida não há cobertura para perder: 3 s bastam.
   Na dúvida vale AGACHADO: errar para esse lado custa velocidade, errar para o
   outro põe a cabeça de quem se escondia na frente da mira de alguém. */
const RECUOU = 0.18, DESCIDA_S = 4;        // m para trás, e em quanto tempo a descida termina
const SENTOU_S = 5, SENTOU_ANDANDO_S = 45, SENTOU_CALMO_S = 3, SENTOU_PEDIU_S = 0.8;
const PEDIDO_VALE = 1.5;                   // o botão apertado antes de a cabeça assentar ainda conta
const DUVIDA_S = 6, DUVIDA_MAX = 2;        // quando o visor pergunta, e quantas vezes por sessão
/* TRONCO FIRME. Sentado o corpo balança menos que sobre os pés (Fujimoto e Ashida 2020:
   docs/vr/referencia-locomocao.md §2.6). Medido no PESCOÇO, e não no olho: virar a
   cabeça leva o aparelho 10 cm para o lado sem o corpo sair do lugar. Só conta
   ANDANDO: quem se esconde fica no lugar. Ficam de fora quem foi para a frente
   (ajoelhou, que também é firme) e quem desceu até o calcanhar (de cócoras). */
const PESCOCO = 0.10, BLOCO_S = 3, BALANCO_MAX = 0.045, BLOCOS_FIRMES = 3;
const AJOELHOU = [0.10, 0.30], COCORAS = 0.63;     // m para a frente; cabeça ÷ altura de pé
const ERROU_S = 60;                        // levantou logo depois de erguido por firmeza: era agachamento
/* EM PÉ guardado e a cabeça na altura de cadeira: pergunta UMA vez por sessão, e só
   troca com o botão SEGURADO (um toque é pulo) */
const OFERTA_ESPERA_S = 30, OFERTA_S = 8, OFERTA_SEGURA_S = 0.8;
const CURVOU_S = 30;                       // já sentado e escorregou na cadeira, sem agachar
const BAIXOU = 0.10, ESTAVEL = 0.12;
const SENTADO_FAIXA = [0.95, 1.38];        // onde a cabeça de quem está numa cadeira fica
/* AGACHAR FÍSICO, com histerese */
const AGACHA_ENTRA = 0.28, AGACHA_SAI = 0.20, AGACHA_CHEIO = 0.55;
/* A TROCA NÃO SALTA: a vista sobe ou desce como a de quem se levanta, em TROCA_S.
   Só pisca o que a pessoa pediu (RECENTRAR, menu) ou o que o sistema já mexeu. */
const TROCA_S = 0.9, SALTO = 0.06;
const FOLGA_TETO = 0.15;                   // quanto o olho passa de `olhoDePe` sem medida nova

const trava = (v, [a, b]) => Math.min(b, Math.max(a, v));
const PARADO = { andando: false, ocupado: false, calmo: false, levanta: false, aceita: false };

export function criarAlturaXR({ armazem = null } = {}) {
  const guardado = () => { try { return JSON.parse(armazem.getItem(CHAVE)) || {}; } catch { return {}; } };
  const gravar = o => { try { armazem.setItem(CHAVE, JSON.stringify({ ...guardado(), ...o })); } catch { /* vale só nesta sessão */ } };
  const g0 = guardado();
  let modo = MODOS_ALTURA.includes(g0.altura) ? g0.altura : 'auto';
  let ajuste = Number.isFinite(g0.alturaAjuste) ? trava(g0.alturaAjuste, [-AJUSTE_MAX, AJUSTE_MAX]) : 0;

  let ref = 0, y = 0, desloc = 0, agachado = false, frac = 0, suspeita = false;
  let altoT = 0, altoMin = 0;              // candidato a referência mais alta
  let quietoT = 0, andouT = 0, estavelT = 0, bMin = 0, bMax = 0, media = 0;   // cabeça baixa e parada
  let pedidoT = 0, duvidou = false, duvidas = 0, perguntar = false;
  let foraT = 0, recuou = false, ajoelhou = false;   // desde que saiu do alto, e para onde foi
  const pes = { x: 0, z: 0, x0: 0, x1: 0, z0: 0, z1: 0, t: 0 };   // o pescoço, e a caixa dele no bloco
  let firmes = 0, erguidoT = -1, desconfia = false;
  let baixoT = 0, ofertaT = -1, seguraT = 0, ofertou = false, oferecer = false, aceitou = false;
  const alto = { x: 0, z: 0, fx: 0, fz: -1, tem: false }, aqui = { x: 0, z: 0 };
  let trocaT = TROCA_S, trocaDe = 0;       // o deslize em curso
  let remedirT = -1, saltou = false;

  /* onde o olho fica no jogo quando a cabeça está na postura normal */
  function olhoDePe() {
    if (!ref) return OLHO_EM_PE;
    const base = modo === 'sentado' || (modo === 'auto' && ref < LIMIAR_EM_PE) ? OLHO_EM_PE : ref;
    return trava(base + ajuste, [Math.min(OLHO_FAIXA[0], base), Math.max(OLHO_FAIXA[1], Math.min(base, OLHO_MAX))]);
  }
  const alvo = () => (ref ? olhoDePe() - ref : 0);

  /* o deslocamento já no lugar, de uma vez; `rapido` = já estava escuro */
  function encaixar(rapido = false) {
    const d = alvo();
    if (!rapido && Math.abs(d - visivel()) > SALTO) saltou = true;
    desloc = trocaDe = d; trocaT = TROCA_S;
  }
  /* o que se vê: o teto só morde com a vista erguida (ver `desloc` no fim) */
  function visivel() {
    return desloc > 0 && y > 0 ? Math.max(0, Math.min(desloc, Math.max(olhoDePe(), OLHO_EM_PE) + FOLGA_TETO - y)) : desloc;
  }
  /* parte de onde a vista ESTÁ: com o teto mordendo, partir do valor cheio era um salto */
  function adotar(v) {
    trocaDe = desloc = visivel(); trocaT = 0;
    ref = trava(v, REF_FAIXA);
    altoT = 0; subiuDeVez();
  }
  function subiuDeVez() { quietoT = andouT = estavelT = foraT = pedidoT = pes.t = firmes = 0; recuou = ajoelhou = duvidou = false; }
  /* blocos de 3 s andando: firme soma, balançou desconta */
  function firmeza(dt, c) {
    const x = c.x - c.fx * PESCOCO, z = c.z - c.fz * PESCOCO, k = pes.t ? Math.min(1, dt / 0.2) : 1;
    pes.x += (x - pes.x) * k; pes.z += (z - pes.z) * k;
    if (!pes.t) { pes.x0 = pes.x1 = pes.x; pes.z0 = pes.z1 = pes.z; }
    pes.x0 = Math.min(pes.x0, pes.x); pes.x1 = Math.max(pes.x1, pes.x); pes.z0 = Math.min(pes.z0, pes.z); pes.z1 = Math.max(pes.z1, pes.z);
    pes.t += dt;
    if (pes.t < BLOCO_S) return;
    firmes = Math.max(0, firmes + (Math.hypot(pes.x1 - pes.x0, pes.z1 - pes.z0) < BALANCO_MAX ? 1 : -1)); pes.t = 0;
  }
  /* devolve true quando a pessoa segurou o botão */
  function oferta(dt, s) {
    if (modo !== 'empe') { ofertaT = -1; return false; }
    if (ofertaT >= 0) {
      ofertaT -= dt; seguraT = s.aceita ? seguraT + dt : 0;
      return seguraT >= OFERTA_SEGURA_S;
    }
    if (ofertou) return false;
    if (y >= LIMIAR_EM_PE) baixoT = 0;
    else if (y >= SENTADO_FAIXA[0] && y <= SENTADO_FAIXA[1] && !s.ocupado && !s.calmo) baixoT += dt;
    if (baixoT >= OFERTA_ESPERA_S && !s.aceita) { ofertou = oferecer = true; ofertaT = OFERTA_S; seguraT = 0; }
    return false;
  }
  function deslizar(dt) {
    if (trocaT >= TROCA_S) return;
    trocaT = Math.min(TROCA_S, trocaT + dt);
    const k = trocaT / TROCA_S;
    desloc = trocaDe + (alvo() - trocaDe) * k * k * (3 - 2 * k);
  }

  function subiu(dt) {
    if (y <= ref) { altoT = 0; return; }
    altoMin = altoT > 0 ? Math.min(altoMin, y) : y;
    altoT += dt;
    const levantou = ref < LIMIAR_EM_PE && altoMin - ref >= LEVANTOU && altoMin >= LIMIAR_EM_PE - 0.08;
    if (altoT >= (levantou ? SUSTENTA_LEVANTOU : SUSTENTA)) adotar(altoMin);
  }

  function desceu(dt, s, c) {
    const kPos = Math.min(1, dt / 0.4);
    if (c) { aqui.x += (c.x - aqui.x) * kPos; aqui.z += (c.z - aqui.z) * kPos; }
    if (modo === 'empe' || y > ref - BAIXOU) {
      subiuDeVez();
      /* onde a pessoa estava em pé, e para onde olhava, com atraso de propósito:
         quem vai sentar joga o tronco à frente ANTES de descer */
      if (c) {
        const k = alto.tem ? Math.min(1, dt / 0.6) : 1;
        if (!alto.tem) { aqui.x = c.x; aqui.z = c.z; }
        alto.x += (c.x - alto.x) * k; alto.z += (c.z - alto.z) * k;
        alto.fx += (c.fx - alto.fx) * k; alto.fz += (c.fz - alto.fz) * k; alto.tem = true;
      }
      return;
    }
    foraT += dt;
    if (!estavelT) bMin = bMax = media = y;
    media += (y - media) * kPos;           // adota onde a cabeça ficou, não o fim da descida
    bMin = Math.min(bMin, y); bMax = Math.max(bMax, y);
    if (bMax - bMin > ESTAVEL) { bMin = bMax = media = y; quietoT = andouT = estavelT = 0; }
    estavelT += dt;
    pedidoT = s.levanta ? PEDIDO_VALE : Math.max(0, pedidoT - dt);
    quietoT = s.ocupado ? 0 : quietoT + dt;
    if (s.andando && !s.ocupado) andouT += dt;
    if (alto.tem && foraT <= DESCIDA_S) {
      const n = Math.hypot(alto.fx, alto.fz) || 1;
      const avancou = ((aqui.x - alto.x) * alto.fx + (aqui.z - alto.z) * alto.fz) / n;
      recuou = -avancou >= RECUOU; ajoelhou = avancou >= AJOELHOU[0] && avancou <= AJOELHOU[1];
    }
    const cadeira = media >= SENTADO_FAIXA[0] && media <= SENTADO_FAIXA[1];
    if (c && s.andando && !s.ocupado) firmeza(dt, c);
    const apoiado = firmes >= BLOCOS_FIRMES && !ajoelhou && !desconfia && media >= ref * COCORAS;
    const sentou = s.calmo ? estavelT >= SENTOU_CALMO_S
      : ref < LIMIAR_EM_PE ? !agachado && quietoT >= CURVOU_S
        : cadeira && ((recuou && quietoT >= SENTOU_S) || apoiado || andouT >= SENTOU_ANDANDO_S);
    const pediu = pedidoT > 0 && estavelT >= SENTOU_PEDIU_S && (cadeira || ref < LIMIAR_EM_PE);
    if (sentou || pediu) { const porFirmeza = apoiado && !pediu; adotar(media); erguidoT = porFirmeza ? 0 : -1; return; }
    if (cadeira && agachado && !duvidou && !recuou && quietoT >= DUVIDA_S && duvidas < DUVIDA_MAX) { duvidou = perguntar = true; duvidas++; }
  }

  /* `cabeca` = { x, z, fx, fz }: posição e frente no cômodo, em metros. Sem ela não
     há como ver o recuo, e a dúvida fica do lado do AGACHADO. */
  function medir(dt, leitura, sinais = PARADO, cabeca = null) {
    const s = sinais || PARADO;
    /* LEITURA DE ORIGEM ERRADA (~0, sem erro nenhum no console) não é agachar. */
    suspeita = !(Number.isFinite(leitura) && leitura > LEITURA_MIN);
    if (suspeita) { agachado = false; frac = 0; return; }
    y = leitura;
    if (!ref) { adotar(y); encaixar(true); }
    else if (remedirT >= 0) {
      remedirT -= dt;
      if (remedirT < 0) { adotar(y); encaixar(); }
    } else { subiu(dt); desceu(dt, s, cabeca); }

    /* a subida vem em pedaços (a referência acompanha), então quem diz que levantou é a cabeça */
    if (erguidoT >= 0) {
      if (y >= LIMIAR_EM_PE) { desconfia = true; erguidoT = -1; } else if ((erguidoT += dt) > ERROU_S) erguidoT = -1;
    }
    if (oferta(dt, s)) { modo = 'auto'; gravar({ altura: modo }); ofertaT = -1; aceitou = true; adotar(y); }

    const queda = Math.max(0, ref - y);
    frac = Math.min(1, queda / AGACHA_CHEIO);
    if (queda >= AGACHA_ENTRA) agachado = true;
    else if (queda <= AGACHA_SAI) agachado = false;

    deslizar(dt);
  }

  return {
    medir,
    /* AGORA esta é a postura normal: RECENTRAR, e escolher o modo no menu */
    calibrar() { if (y > 0) { adotar(y); encaixar(); } },
    /* a origem mudou por fora (recentrar do sistema, chão redefinido, aparelho
       de volta à cabeça): mede de novo quando a pose assentar */
    remedir(em = 0.35) { if (ref) remedirT = em; },
    /* sessão nova, pessoa em outra postura */
    zerar() {
      ref = y = desloc = frac = 0; agachado = suspeita = saltou = false;
      altoT = baixoT = 0; ofertaT = erguidoT = -1; ofertou = oferecer = aceitou = desconfia = false; subiuDeVez(); duvidas = 0; perguntar = false; remedirT = -1; trocaT = TROCA_S; trocaDe = 0; alto.tem = false;
    },
    /* true uma vez: parado e baixo há tempo, sem dar para saber se sentou */
    duvida() { const p = perguntar; perguntar = false; return p; },
    /* true uma vez: EM PÉ guardado e a pessoa sentada. Segurar o botão troca para AUTOMÁTICA */
    ofereceu() { const o = oferecer; oferecer = false; return o; },
    /* true uma vez: a pessoa segurou o botão */
    trocouPorOferta() { const o = aceitou; aceitou = false; return o; },
    /* true uma vez por troca grande e PEDIDA: quem desenha pisca a vista */
    saltou() { const s = saltou; saltou = false; return s; },
    /* O TETO: sentado que se levanta não espia por cima de nada enquanto a
       altura nova não é medida. Só morde com a vista erguida. */
    get desloc() { return visivel(); },
    get olhoDePe() { return olhoDePe(); },
    get ref() { return ref; },
    get altura() { return y; },
    get agachado() { return agachado; },
    get frac() { return frac; },
    get suspeita() { return suspeita; },
    get sentado() { return !!ref && ref < LIMIAR_EM_PE; },
    /* --- menu --- */
    get modo() { return modo; },
    get rotulo() { return ROTULOS_ALTURA[modo]; },
    get ajuste() { return ajuste; },
    preferir({ modo: m, ajuste: a } = {}) {
      if (MODOS_ALTURA.includes(m) && m !== modo) {
        modo = m; gravar({ altura: m });
        if (y > 0) adotar(y);              // quem escolhe está na postura em que vai jogar
      }
      if (Number.isFinite(a)) {
        ajuste = Math.round(trava(a, [-AJUSTE_MAX, AJUSTE_MAX]) * 100) / 100;
        gravar({ alturaAjuste: ajuste });
      }
      encaixar();
    },
    proximo() { this.preferir({ modo: MODOS_ALTURA[(MODOS_ALTURA.indexOf(modo) + 1) % MODOS_ALTURA.length] }); },
    ajustar(sinal) { this.preferir({ ajuste: ajuste + Math.sign(sinal) * AJUSTE_PASSO }); },
  };
}
