//# allFunctionsCalledOnLoad
/* ================================================================
   PROCURADO: quem abate civil passa a ser caçado por um tempo.

   O dono: "se o jogador abater civis, uma patrulha de robôs perseguidores passa
   a caçá-lo e atacá-lo por um período determinado (mecânica de procurado)". É a
   regra das estrelas de GTA, contada do jeito que a Rockstar descreve: o crime
   acende o nível, cada estrela traz mais polícia, e fugir da VISTA dela é o que
   faz a procura acabar mais cedo ("evade the police" — o cone de visão some do
   radar e o relógio corre). Aqui:

   · LIMPO → PROCURADO 1 ao abater um civil. Outro civil ou um robô da patrulha
     abatido sobe um nível (até 3) e o relógio volta ao cheio.
   · O relógio é de 90, 120 e 150 s; a patrulha tem 2, 3 e 4 robôs vivos.
   · 12 s sem robô nenhum o ver (contados da chegada da patrulha): BUSCA, o relógio
     corre em dobro. Visto, volta.
   · Acaba no zero, na morte e no JOGAR DE NOVO.

   Os números são proposta de desenho (laudo-ia T7), para o dono calibrar jogando.
   Puro: sem THREE, sem DOM, sem sorteio. Quem põe robô no mapa é js/patrulha.js;
   quem diz que houve crime é js/civis.js. test/procurado.test.js
   ================================================================ */

export const PROCURADO = Object.freeze({
  DURA_S: Object.freeze([0, 90, 120, 150]),    // por nível
  ROBOS: Object.freeze([0, 2, 3, 4]),          // vivos ao mesmo tempo, por nível
  MAX: 3,
  ESCAPA_S: 12,                                // sem ser visto, a busca esfria
  DOBRO: 2,                                    // e o relógio corre assim
  PENA: 100,                                   // pontos que um civil abatido tira
});

const AVISO = {
  1: { titulo: 'PROCURADO', sub: 'você abateu um civil · a patrulha vem aí' },
  sobe: n => ({ titulo: `PROCURADO · NÍVEL ${n}`, sub: 'mais robôs na patrulha' }),
  esfria: { titulo: 'FORA DA VISTA', sub: 'a busca esfria em dobro' },
  fim: { titulo: 'A PATRULHA DESISTIU', sub: 'você não é mais procurado' },
};

/* `avisar({ titulo, sub, prio })` é a fila única da tela (game.js); `ativo()` diz se é o solo */
export function criarProcurado({ avisar = () => {}, ativo = () => true, addScore = () => {} } = {}) {
  const E = { nivel: 0, resta: 0, busca: false, agora: 0, vistoEm: -99, olhadoEm: -99, crimes: 0, x: 0, y: 0, z: 0, onde: false, fimEm: -99, motivo: '' };
  const P = PROCURADO, _selo = { nivel: 0, resta: 0, busca: false };

  function limpar(motivo) {
    const tinha = E.nivel > 0;
    E.nivel = 0; E.resta = 0; E.busca = false; E.onde = false; E.motivo = motivo;
    if (tinha) E.fimEm = E.agora;
    return tinha;
  }

  /* `quem`: 'civil' ou 'robo'; `p`, onde foi (a patrulha começa a procurar ali) */
  function abateu(quem, p = null) {
    if (!ativo()) return;
    if (quem === 'civil') { E.crimes++; addScore(-P.PENA); }
    if (quem !== 'civil' && !E.nivel) return;          // robô sem procura não existe; se existir, não acende nada
    const antes = E.nivel;
    E.nivel = Math.min(P.MAX, E.nivel + 1);
    E.resta = P.DURA_S[E.nivel]; E.busca = false; E.vistoEm = E.agora;
    if (p) { E.x = p.x; E.y = p.y; E.z = p.z; E.onde = true; }
    if (!antes) avisar({ ...AVISO[1], prio: 'perigo' });
    else if (E.nivel > antes) avisar({ ...AVISO.sobe(E.nivel), prio: 'perigo' });
  }
  /* um robô da patrulha o viu agora, em `p` */
  function visto(p) {
    if (!E.nivel) return;
    E.vistoEm = E.olhadoEm = E.agora; E.busca = false;
    E.x = p.x; E.y = p.y; E.z = p.z; E.onde = true;
  }
  /* o carro mudou de cor na oficina (js/oficina.js): acaba aqui, se nenhum robô o viu há `s` segundos.
     `olhadoEm` é só de quem viu: `vistoEm` também recomeça no crime e na chegada da patrulha */
  function despistar(s) { return E.nivel > 0 && E.agora - E.olhadoEm >= s && limpar('pintura'); }
  /* a patrulha chegou (js/patrulha.js): a fuga conta daqui. Contada do crime, o "fora da vista"
     saía 4 a 6 s depois de os robôs chegarem, antes de algum ter tido tempo de procurar */
  function chegou() { if (E.nivel) E.vistoEm = E.agora; }
  /* `morto`: o jogador morreu (acaba aqui); `t` é o relógio do jogo */
  function update(dt, { morto = false } = {}) {
    E.agora += dt;
    if (!E.nivel) return;
    if (!ativo()) { limpar('fora'); return; }
    if (morto) { limpar('morte'); return; }
    const busca = E.agora - E.vistoEm > P.ESCAPA_S;
    if (busca && !E.busca) avisar({ ...AVISO.esfria, prio: 'nota' });
    E.busca = busca;
    E.resta -= dt * (busca ? P.DOBRO : 1);
    if (E.resta <= 0 && limpar('tempo')) avisar({ ...AVISO.fim, prio: 'nota' });
  }
  return {
    estado: E, abateu, visto, chegou, despistar, update,
    get nivel() { return E.nivel; },
    get robos() { return P.ROBOS[E.nivel]; },
    /* o que a tela mostra: estrelas e o tempo que falta, em segundos inteiros. Lido todo quadro
       (o selo da tela e o pulso do headset): o objeto é sempre o mesmo */
    selo() {
      if (!E.nivel) return null;
      _selo.nivel = E.nivel; _selo.resta = Math.max(0, Math.ceil(E.resta)); _selo.busca = E.busca;
      return _selo;
    },
    recomecar() { limpar('recomeco'); E.vistoEm = E.olhadoEm = -99; E.crimes = 0; E.fimEm = -99; E.agora = 0; },
  };
}
