/* ================================================================
   QUEM FALA NO PAINEL DO HEADSET. Módulo puro: sem THREE, sem DOM.

   O painel tem um lugar só, e o último a falar apagava o anterior: pegar
   munição ("+45 munição") tirava da vista onde o suprimento caiu, e quem lê
   um aviso de VR leva mais de um segundo para achá-lo. A regra é uma:

     PERIGO  mísseis, veículo em chamas, sem munição: corta quem estiver. O que
             manda SAIR DAÍ (⚠) não é coberto pelo que só conta ("COLETE QUEBROU"
             0,3 s depois apagava a granada do chefe); esse espera.
     EVENTO  evento do mapa, missão, chefe, arma nova: corta NOTA; outro
             EVENTO espera a vez (e quem está na tela sai em LEITURA_S).
     NOTA    resposta a um botão e dica da partida: a mais nova vale sobre a
             outra; com EVENTO na tela, espera.
     ITEM    "+45 munição", "COLETE LEVE +50": linha pequena própria,
             em cima do painel. Não disputa lugar com ninguém.

   Espera tem VALIDADE: passou, não aparece mais (um "Veículo ocupado!" de três
   segundos atrás mente). `vale()` é a segunda pergunta, feita só a quem ESPEROU,
   na hora de entrar. `canal`: quem é do mesmo assunto não espera, substitui.
   Quem foi cortado antes de dar para ler volta para a fila, enquanto valer.
   ================================================================ */
import { chaveDoAviso } from './xrtexto.js';
import { PERIGO, URGE } from '../avisosdetela.js';

export const NIVEL = Object.freeze({ ITEM: 0, NOTA: 1, EVENTO: 2, PERIGO: 3 });
export const LEITURA_S = 2.5, CORTE_S = 1.2, FILA_MAX = 4, ITENS = 3;
export const VALIDADE_S = Object.freeze({ [NIVEL.NOTA]: 2.5, [NIVEL.EVENTO]: 8, [NIVEL.PERIGO]: 4 });
const ITEM = /^\+\s?\S|· segura \d+ de dano$/;
const ITEM_MS = 1600, ITEM_S = 1;   // o que dura mais que isto é o resumo de um baú, resposta a um botão, e vai para o painel
const curto = t => t.replace(/ · segura (\d+) de dano$/, ' +$1');   // na linha pequena, com letra que se lê

export function nivelDe(texto, base = NIVEL.NOTA, ms = 0) {
  if (PERIGO.test(texto)) return NIVEL.PERIGO;
  return base === NIVEL.NOTA && ITEM.test(texto) && ms <= ITEM_MS ? NIVEL.ITEM : base;
}

/* `mostrar(texto, ms, opcoes)` põe no painel e devolve o número desta emissão;
   `emissao()` diz qual foi a última: se outro mexeu no painel, o lugar não é
   mais nosso. `mostrarItem(texto, ms)` pinta a linha pequena. */
export function criarAvisos({ agora, mostrar, emissao = null, mostrarItem = () => {}, itemCabe = t => t.length <= 24 }) {
  let atual = null, fila = [], fora = 0, chegando = [], linha = { itens: [], desde: 0, fim: 0 };
  const seg = () => agora() / 1000;
  const noAr = t => !!atual && t < atual.fim && (!emissao || emissao() === atual.emissao);

  function por(m, t) {
    const dur = m.ms / 1000;
    atual = { ...m, desde: t, fim: t + dur, emissao: 0 };
    atual.emissao = mostrar(m.texto, m.ms, m.opcoes);
  }
  function esperar(m) {
    fila = fila.filter(f => !(m.canal ? f.canal === m.canal : f.chave === m.chave));
    fila.push(m);
    fila.sort((a, b) => b.nivel - a.nivel || a.nasceu - b.nasceu);
    fila.length = Math.min(fila.length, FILA_MAX);
  }
  /* quem cabe junto sai junto; quem não cabe entra quando a linha já deu para ler */
  function andarItens(t) {
    while (chegando.length) {
      const viva = t < linha.fim, junto = viva ? [...linha.itens, chegando[0]] : [chegando[0]];
      const cabe = junto.length <= ITENS && itemCabe(junto.join(' · '));
      if (viva && !cabe && t - linha.desde < ITEM_S) return;
      linha = { itens: cabe ? junto : [chegando[0]], desde: t, fim: t + ITEM_MS / 1000 };
      chegando.shift();
      mostrarItem(linha.itens.join(' · '), ITEM_MS);
    }
  }

  function dizer(texto, ms = 1800, { nivel, canal = null, validade, vale = null, opcoes } = {}) {
    if (!texto) return null;
    const t = seg(), n = nivelDe(texto, nivel, ms);
    if (n === NIVEL.ITEM && itemCabe(curto(texto))) { if (chegando.length < 6) chegando.push(curto(texto)); andarItens(t); return 'item'; }
    const m = { texto, ms, nivel: n || NIVEL.NOTA, urge: URGE.test(texto), canal, chave: chaveDoAviso(texto), nasceu: t, ate: t + (validade || Math.max(VALIDADE_S[n || NIVEL.NOTA], n <= NIVEL.NOTA ? ms / 1000 : 0)), vale, opcoes };
    if (!noAr(t)) { if (!fila.length) { por(m, t); return 'tela'; } esperar(m); andar(t); return 'fila'; }
    const mesmo = canal ? canal === atual.canal : m.chave === atual.chave;
    if (mesmo || m.nivel > atual.nivel || (m.nivel === atual.nivel && n !== NIVEL.EVENTO && (m.urge || !atual.urge))) {
      const a = atual;
      por(m, t);
      if (!mesmo && (m.nivel > a.nivel || (m.urge && !a.urge)) && t - a.desde < CORTE_S && a.ate > t) esperar(a);
      return 'tela';
    }
    esperar(m);
    return 'fila';
  }

  function andar(t) {
    if (!fila.length) return;
    fila = fila.filter(f => f.ate > t);
    if (!fila.length) return;
    /* tem gente do mesmo peso esperando: quem está na tela fica o tempo de ler */
    if (noAr(t) && !(fila[0].nivel >= atual.nivel && t - atual.desde >= LEITURA_S)) return;
    while (fila.length) { const f = fila.shift(); if (!f.vale || f.vale()) { por(f, t); return; } }
  }

  return {
    dizer, update() { if (fila.length) andar(seg()); if (chegando.length) andarItens(seg()); },
    /* quem pode esperar pergunta antes (js/voltadapista.js) */
    ocupada: () => fila.length > 0 || noAr(seg()) || seg() < fora,
    /* o banner do computador e do celular, que não passa por este painel */
    ocupar(ms) { fora = seg() + ms / 1000; },
    limpar() { atual = null; fila = []; chegando = []; linha.fim = 0; fora = 0; },
    estado: () => ({ atual: atual && { texto: atual.texto, nivel: atual.nivel }, fila: fila.map(f => f.texto), itens: [...linha.itens] }),
  };
}
