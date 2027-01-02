//# allFunctionsCalledOnLoad
/* ================================================================
   A LOJA DO POSTO (js/paradas.js desenha; aqui ela vende).

   Os pontos não compravam nada. No balcão da CONVENIÊNCIA, com o vendedor no
   lugar dele, USAR compra UMA coisa: a que mais falta na bolsa e cabe nela, entre
   as que o jogador pode pagar. Um botão só, como no resto do jogo, e o aviso diz
   o que é e quanto custa antes do aperto; comprou, o próximo é o que passou a
   faltar mais. O preço sai dos pontos que estão na tela.

   Só no solo. Nenhuma malha nova: o balcão, a registradora e o vendedor já existiam.
   ================================================================ */
import { cabe, falta } from './recompensa.js';
import { ateOBalcao, doFregues } from './lanchonete.js';

export const LOJA = Object.freeze({
  ALCANCE_M: 1.5, ATENDE_M: 0.8,
  /* [o que entra na bolsa, a qualidade (js/recompensa.js), o nome no aviso, pontos] */
  ITENS: Object.freeze([['med', 0, 'KIT', 300], ['colete2', 0, 'COLETE', 800], ['nade', 1, 'GRANADAS', 250], ['ammo', 1, 'MUNIÇÃO', 150]]),
});

/* { item, falta }: `falta` 0 dá para pagar, senão quantos pontos faltam. Null: nada cabe */
export function oferta(contexto, pontos) {
  const quer = LOJA.ITENS.filter(([tipo]) => cabe(tipo, contexto)).map(item => ({ item, nota: falta(item[0], contexto) })).sort((a, b) => b.nota - a.nota);
  if (!quer.length) return null;
  /* o que falta mais entre o que dá para pagar; o que não falta só se oferece quando nada mais falta */
  const paga = quer.filter(q => q.item[3] <= pontos), bom = paga.find(q => q.nota > 0.02) || (quer[0].nota <= 0.02 ? paga[0] : null);
  if (bom) return { item: bom.item, falta: 0 };
  const alvo = quer.filter(q => q.nota > 0.02).sort((a, b) => a.item[3] - b.item[3])[0] || quer[0];
  return { item: alvo.item, falta: Math.max(1, alvo.item[3] - pontos) };
}

/* deps: { lugar (o posto de paradasDe), player, state, inventory, arma () , pontos (), cobrar (pts), creditar (Pickups), vendedor () (o civil do balcão), avisar, solo (), som () } */
export function criarLoja({ lugar, player, state, inventory, arma, pontos, cobrar, creditar, vendedor = () => null, avisar = () => {}, solo = () => true, som = null }) {
  const b = lugar && lugar.balcao, contexto = { player, inventory, get gun() { return arma(); } };
  const vender = { txt: '', fn() {
    const o = oferta(contexto, pontos()); if (!o || o.falta) return;
    const [tipo, q, , preco] = o.item, veio = creditar([[tipo, q]]);
    cobrar(preco); if (som) som();
    avisar(`${veio} · restam ${pontos()} pts`, 2000);
  } };
  const semPontos = { txt: '', leitura: true, fn() {} }, vazio = { txt: 'NINGUÉM NO CAIXA', leitura: true, fn() {} };
  const noLugar = () => { const a = vendedor(); return !!a && a.alive && a.estado === 'ROTINA' && Math.hypot(a.group.position.x - a.L.x, a.group.position.z - a.L.z) < LOJA.ATENDE_M; };
  /* o que o aperto faz em `P` (js/interact.js) */
  function servico(P) {
    if (!b || !solo() || state.driving || state.flying || player.dead) return null;
    if (Math.abs(P.y - lugar.y) > 1.5 || ateOBalcao(b, P.x, P.z) > LOJA.ALCANCE_M || !doFregues(b, vendedor(), P)) return null;
    let acao = vazio;
    if (noLugar()) {
      const o = oferta(contexto, pontos()); if (!o) return null;
      acao = o.falta ? semPontos : vender;
      acao.txt = o.falta ? `${o.item[2]}: FALTAM ${o.falta} PTS` : `COMPRAR ${o.item[2]} · ${o.item[3]} PTS`;
    }
    return { x: Math.max(b.x0, Math.min(b.x1, P.x)), y: lugar.y + 1.1, z: Math.max(b.z0, Math.min(b.z1, P.z)), acao };
  }
  return { servico };
}
