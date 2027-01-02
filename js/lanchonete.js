//# allFunctionsCalledOnLoad
/* ================================================================
   A LANCHONETE da pista (js/paradas.js desenha; aqui ela funciona).

   No balcão, com o atendente no lugar dele, USAR pede um lanche: ele fica
   pronto em PREPARO_S, a vida enche e por DURA_S quem comeu se recupera mais
   cedo e mais depressa (`regenera`, que o jogo lê na recuperação de sempre).
   A cozinha serve de novo depois de ESPERA_S. Atendente que fugiu do tiro ou
   morreu não serve ninguém: o aviso diz por quê. Só no solo; na partida online
   a vida é do servidor. Nenhuma luz nova, nenhuma malha nova.
   ================================================================ */
export const LANCHE = Object.freeze({
  ALCANCE_M: 1.7,      // o pé até a beira do balcão
  LONGE_M: 5,          // quem sai daqui antes de ficar pronto perde o pedido
  ATENDE_M: 0.8,       // o atendente está no lugar dele
  PREPARO_S: 1.5,
  ESPERA_S: 120,
  CURA: 100,
  DURA_S: 180,
  ATRASO_S: 2, TAXA: 28,        // bem alimentado
});
/* a recuperação de quem não comeu: 5 s sem apanhar, 14 de vida por segundo */
export const SEM_LANCHE = Object.freeze({ ATRASO_S: 5, TAXA: 14 });

/* segundos como no relógio da bolsa: 1:05 */
export const relogio = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/* a distância de (x, z) à beira do balcão, um retângulo no chão */
export const ateOBalcao = (b, x, z) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));

/* `P` está do lado do freguês? `a`: quem atende. O baú destes lugares fica do lado de lá do balcão, e o segundo
   toque nele comprava sem querer */
export function doFregues(b, a, P) {
  const k = b.x1 - b.x0 < b.z1 - b.z0 ? 'x' : 'z', meio = (b[k + '0'] + b[k + '1']) / 2;
  return !a || (P[k] - meio) * (a.L[k] - meio) <= 0;
}

/* deps: { lugar (a lanchonete de paradasDe), player, state, atendente () (o civil do balcão), avisar, solo (), som (), mostrar (s) } */
export function criarLanchonete({ lugar, player, state, atendente = () => null, avisar = () => {}, solo = () => true, som = null, mostrar = () => {} }) {
  const b = lugar && lugar.balcao;
  let t = 0, prontoEm = -1, serveEm = 0, ate = 0, naTela = -1;
  const pedir = {
    txt: 'PEDIR UM LANCHE',
    fn() { prontoEm = t + LANCHE.PREPARO_S; serveEm = t + LANCHE.ESPERA_S; avisar('Saindo um lanche!', LANCHE.PREPARO_S * 1000); },
  };
  const vazio = { txt: 'NINGUÉM NO BALCÃO', leitura: true, fn() {} };
  /* SERVIDO, O BALCÃO DIZ QUANDO VOLTA. Ele se calava por ESPERA_S inteiros (o aviso e o aperto), com o
     atendente ali: quem voltava para outro lanche não sabia por que não era servido */
  const espera = { txt: '', leitura: true, fn() {} };
  let faltaS = null;
  function esperando() {
    const s = prontoEm >= 0 ? -1 : Math.ceil(serveEm - t);
    if (s !== faltaS) { faltaS = s; espera.txt = s < 0 ? 'SEU LANCHE ESTÁ SAINDO' : `LANCHE DE NOVO EM ${relogio(s)}`; }
    return espera;
  }
  const noLugar = () => {
    const a = atendente();
    return !!a && a.alive && a.estado === 'ROTINA' && Math.hypot(a.group.position.x - a.L.x, a.group.position.z - a.L.z) < LANCHE.ATENDE_M;
  };
  /* o que o aperto faz em `P` (js/interact.js) */
  function servico(P) {
    if (!b || !solo() || state.driving || state.flying) return null;
    if (Math.abs(P.y - lugar.y) > 1.5 || ateOBalcao(b, P.x, P.z) > LANCHE.ALCANCE_M || !doFregues(b, atendente(), P)) return null;
    return { x: Math.max(b.x0, Math.min(b.x1, P.x)), y: lugar.y + 1.1, z: Math.max(b.z0, Math.min(b.z1, P.z)), acao: !noLugar() ? vazio : t < serveEm ? esperando() : pedir };
  }
  const alimentado = () => t < ate;
  const regenera = () => (alimentado() ? LANCHE : SEM_LANCHE);
  function update(dt = 0) {
    t += dt;
    if (prontoEm >= 0) {
      if (player.dead || ateOBalcao(b, player.pos.x, player.pos.z) > LANCHE.LONGE_M) { prontoEm = -1; serveEm = 0; }   // foi embora: a cozinha não cobra a espera
      /* quem fugiu do tiro ou morreu no meio do preparo não entrega: o lanche saía igual, com o balcão vazio */
      else if (!noLugar()) { prontoEm = -1; serveEm = 0; avisar('Sem atendente, sem lanche', 2000); }
      else if (t >= prontoEm) {
        prontoEm = -1; ate = t + LANCHE.DURA_S;
        player.healPool = Math.max(player.healPool, LANCHE.CURA);
        if (som) som();
        avisar(`Bem alimentado: você se recupera mais depressa por ${LANCHE.DURA_S / 60} min`, 2600);
      }
    }
    if (player.dead) ate = 0;
    const falta = Math.max(0, Math.ceil(ate - t));
    if (falta !== naTela) mostrar(naTela = falta);
  }
  function recomecar() { prontoEm = -1; serveEm = 0; ate = 0; mostrar(naTela = 0); }   // já: no menu o quadro não roda
  return { servico, update, recomecar, alimentado, regenera };
}
