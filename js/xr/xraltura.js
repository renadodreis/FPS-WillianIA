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
export const OLHO_FAIXA = [1.40, 1.85];    // onde o olho pode ficar, com ajuste e tudo
export const AJUSTE_MAX = 0.20;            // ajuste fino do jogador (m)
export const AJUSTE_PASSO = 0.02;
export const MODOS_ALTURA = ['auto', 'sentado', 'empe'];
export const ROTULOS_ALTURA = { auto: 'AUTOMÁTICA', sentado: 'SENTADO', empe: 'EM PÉ' };

const LEITURA_MIN = 0.15;       // abaixo disto não é cabeça: é origem errada (`local`)
const REF_FAIXA = [0.45, 2.40];
/* SUBIR EXIGE SUSTENTAÇÃO: um pico (headset ajeitado na mão, rastreio pulando)
   não pode virar altura. LEVANTAR DA CADEIRA é inconfundível e vale mais cedo. */
const SUSTENTA = 0.75, SUSTENTA_LEVANTOU = 0.30, LEVANTOU = 0.18;
/* DESCER É AMBÍGUO: agachou ou sentou? Quem agacha mexe a cabeça, ou volta logo;
   quem senta fica. Tempo com a cabeça baixa e ESTÁVEL, contado 4x mais depressa
   andando no analógico (ninguém atravessa o mapa de cócoras de verdade) e parado
   enquanto mira ou atira. Com o jogo parado (menu, morto, no carro) não há
   cobertura para usar: bastam 3 s. */
const SENTOU_S = 30, SENTOU_ANDANDO = 4, SENTOU_CALMO_S = 3, SENTOU_PEDIU_S = 1.5;
const BAIXOU = 0.10, ESTAVEL = 0.12;
const SENTADO_FAIXA = [0.95, 1.38];        // onde a cabeça de quem está numa cadeira fica
/* AGACHAR FÍSICO, com histerese */
const AGACHA_ENTRA = 0.28, AGACHA_SAI = 0.20, AGACHA_CHEIO = 0.55;
/* A troca pequena desliza sem ninguém ver; a grande acontece no escuro. */
const DESLIZA = 0.05, SALTO = 0.06;        // m/s e m
const FOLGA_TETO = 0.15;                   // quanto o olho passa de `olhoDePe` sem medida nova

const trava = (v, [a, b]) => Math.min(b, Math.max(a, v));
const PARADO = { andando: false, ocupado: false, calmo: false, levanta: false };

export function criarAlturaXR({ armazem = null } = {}) {
  const guardado = () => { try { return JSON.parse(armazem.getItem(CHAVE)) || {}; } catch { return {}; } };
  const gravar = o => { try { armazem.setItem(CHAVE, JSON.stringify({ ...guardado(), ...o })); } catch { /* vale só nesta sessão */ } };
  const g0 = guardado();
  let modo = MODOS_ALTURA.includes(g0.altura) ? g0.altura : 'auto';
  let ajuste = Number.isFinite(g0.alturaAjuste) ? trava(g0.alturaAjuste, [-AJUSTE_MAX, AJUSTE_MAX]) : 0;

  let ref = 0, y = 0, desloc = 0, agachado = false, frac = 0, suspeita = false;
  let altoT = 0, altoMin = 0;              // candidato a referência mais alta
  let baixoT = 0, estavelT = 0, bMin = 0, bMax = 0, media = 0;   // cabeça baixa e parada
  let remedirT = -1, saltou = false;

  /* onde o olho fica no jogo quando a cabeça está na postura normal */
  function olhoDePe() {
    if (!ref) return OLHO_EM_PE;
    const base = modo === 'sentado' || (modo === 'auto' && ref < LIMIAR_EM_PE) ? OLHO_EM_PE : ref;
    return trava(base + ajuste, [Math.min(OLHO_FAIXA[0], base), OLHO_FAIXA[1]]);
  }
  const alvo = () => (ref ? olhoDePe() - ref : 0);

  /* o deslocamento já no lugar, de uma vez; `rapido` = já estava escuro */
  function encaixar(rapido = false) {
    const d = alvo();
    if (!rapido && Math.abs(d - desloc) > SALTO) saltou = true;
    desloc = d;
  }
  function adotar(v) {
    ref = trava(v, REF_FAIXA);
    altoT = baixoT = estavelT = 0;
  }

  function subiu(dt) {
    if (y <= ref) { altoT = 0; return; }
    altoMin = altoT > 0 ? Math.min(altoMin, y) : y;
    altoT += dt;
    const levantou = altoMin - ref >= LEVANTOU && altoMin >= LIMIAR_EM_PE - 0.08;
    if (altoT >= (levantou ? SUSTENTA_LEVANTOU : SUSTENTA)) adotar(altoMin);
  }

  function desceu(dt, s) {
    if (modo === 'empe' || y > ref - BAIXOU) { baixoT = estavelT = 0; return; }
    if (!estavelT) bMin = bMax = media = y;
    media += (y - media) * Math.min(1, dt / 0.4);      // adota onde a cabeça ficou, não o fim da descida
    bMin = Math.min(bMin, y); bMax = Math.max(bMax, y);
    if (bMax - bMin > ESTAVEL) { bMin = bMax = media = y; baixoT = estavelT = 0; }
    estavelT += dt;
    if (!s.ocupado) baixoT += dt * (s.andando ? SENTOU_ANDANDO : 1);
    const cadeira = media >= SENTADO_FAIXA[0] && media <= SENTADO_FAIXA[1];
    /* encurvar-se na cadeira também conta: a referência acompanha */
    const jaSentado = ref < LIMIAR_EM_PE;
    if (s.calmo ? estavelT >= SENTOU_CALMO_S
      : (cadeira || jaSentado) && (baixoT >= SENTOU_S || (s.levanta && estavelT >= SENTOU_PEDIU_S))) adotar(media);
  }

  function medir(dt, leitura, sinais = PARADO) {
    const s = sinais || PARADO;
    /* LEITURA DE ORIGEM ERRADA (~0, sem erro nenhum no console) não é agachar. */
    suspeita = !(Number.isFinite(leitura) && leitura > LEITURA_MIN);
    if (suspeita) { agachado = false; frac = 0; return; }
    y = leitura;
    if (!ref) { adotar(y); encaixar(true); }
    else if (remedirT >= 0) {
      remedirT -= dt;
      if (remedirT < 0) { adotar(y); encaixar(); }
    } else { subiu(dt); desceu(dt, s); }

    const queda = Math.max(0, ref - y);
    frac = Math.min(1, queda / AGACHA_CHEIO);
    if (queda >= AGACHA_ENTRA) agachado = true;
    else if (queda <= AGACHA_SAI) agachado = false;

    const falta = alvo() - desloc;
    if (Math.abs(falta) > SALTO) encaixar();
    else desloc += Math.sign(falta) * Math.min(Math.abs(falta), DESLIZA * dt);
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
      altoT = baixoT = estavelT = 0; remedirT = -1;
    },
    /* true uma vez por troca grande: quem desenha pisca a vista */
    saltou() { const s = saltou; saltou = false; return s; },
    /* O TETO: sentado que se levanta não espia por cima de nada enquanto a
       altura nova não é medida. Só morde com a vista erguida. */
    get desloc() {
      return desloc > 0 && y > 0 ? Math.max(0, Math.min(desloc, ref + desloc + FOLGA_TETO - y)) : desloc;
    },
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
