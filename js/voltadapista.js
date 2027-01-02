//# allFunctionsCalledOnLoad
/* ================================================================
   O QUE FAZER DIRIGINDO — só no solo.

   Medido em 24/12/2026 (jogador simulado, 7 min de pista, três sementes): 1 a 3
   inimigos a menos de 40 m e nada para pegar, abrir ou cumprir. Três coisas, e
   nenhuma malha nova:

   · ITENS NA FAIXA de quem dirige, um a cada 380 a 520 m. Nascem 140 m à frente
     (o facho de js/pickups.js aparece a 90) e são os de sempre: o que mais
     falta ao jogador. Pega-se passando por cima.
   · AS SETE PARADAS contam: "PARADA 3 DE 7". A sétima paga colete pesado.
   · A VOLTA é cronometrada, com recorde. O progresso é medido ao longo do
     eixo, então cortar pelo mapa não vale e ir e voltar não soma.

   O AVISO DAQUI ESPERA A VEZ. A tela tem um lugar só, e o último a falar apaga o
   anterior: "PARADA 3 DE 7" tiraria do rosto do jogador onde o suprimento caiu.
   Com outro aviso na tela o daqui aguarda até ESPERA_S, e depois disso já não
   interessa. Se o outro chegar depois, é ele que fica.

   Puro: sem THREE, sem DOM e sem o Math.random semeado.
   ================================================================ */
export const NA_PISTA = Object.freeze({
  CADA: [380, 520], ADIANTE: 140, FAIXA: 1.9,   // m entre itens; m à frente; m à direita do eixo
  PORTE: 2.6, SOBE: 0.35,                       // quantas vezes o item a pé, e quanto acima: a 24 m, do volante, o normal é um ponto
  PEGA: 2.6, NO_EIXO: 9, KMH_MIN: 15,           // m do centro do carro ao item; m do eixo que ainda é pista
  CORTE: 45, FORA_S: 75, VALENDO: 150,          // salto que é atalho; s fora da pista que cancelam; m até anunciar
  ESPERA_S: 8, PAGO_S: 20,                      // s que o aviso espera a tela; o que dá prêmio espera mais
  PARADA: 14,                                   // m além do terreno da parada: a pista passa nesta faixa
});
const NOME = { posto: 'posto de gasolina', casas: 'casas', celeiro: 'celeiro', oficina: 'oficina', lanchonete: 'lanchonete', mirante: 'mirante' };
export const relogio = s => { const t = Math.round(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

export function criarVoltaDaPista({ Estrada, player, state, Pickups, avisar, ocupada = () => false, addScore = () => {}, sorte = Math.random, ativo = () => true,
  recorde = { ler: () => 0, gravar() {} } }) {
  const TOTAL = Estrada.comprimento, paradas = Estrada.paradas;
  let vistas, falta, volta, fila;
  const grandes = [];                             // { p, era, idade, y, cai, t }: o item é emprestado do pool e volta ao tamanho dele
  const intervalo = () => NA_PISTA.CADA[0] + sorte() * (NA_PISTA.CADA[1] - NA_PISTA.CADA[0]);
  const zerarVolta = () => { volta = { s: null, soma: 0, t: 0, fora: 0, dita: false }; };
  function recomecar() { vistas = new Set(); falta = 160; fila = []; devolver(true); zerarVolta(); }
  recomecar();

  const dizer = (html, ms, espera = NA_PISTA.ESPERA_S) => fila.push({ html, ms, resta: espera });
  function falar(dt) {
    for (const f of fila) f.resta -= dt;
    fila = fila.filter(f => f.resta > 0);
    if (fila.length && !ocupada()) { const f = fila.shift(); avisar(f.html, f.ms); }
  }
  function porItem(s, sentido) {
    const q = Estrada.pontoEm(s + sentido * NA_PISTA.ADIANTE), l = sentido * NA_PISTA.FAIXA;
    engrandecer(Pickups.drop({ x: q.x - q.tz * l, y: q.y, z: q.z + q.tx * l }, false, 'executivo'));
  }
  /* o item que o pool deu (Pickups.drop ou spawn) cresce e sobe; `cai` metros acima, desce até lá */
  function engrandecer(p, cai = 0) {
    if (!p) return;
    const i = grandes.findIndex(g => g.p === p);            // o pool reusou uma peça que já estava grande
    if (i >= 0) grandes.splice(i, 1);
    p.y += NA_PISTA.SOBE;
    grandes.push({ p, era: p.root.scale.x, idade: 0, y: p.y, cai, t: 0 });
    p.root.scale.setScalar(p.root.scale.x * NA_PISTA.PORTE);
    p.y += cai; p.root.position.y = p.y;
  }
  /* prêmio de evento na pista (js/eventosvolante.js): do mesmo tamanho, pego do mesmo jeito */
  function soltar(x, z, tipo, q, cai) { engrandecer(Pickups.spawn({ x, y: Estrada.em(x, z)?.y, z }, tipo, q), cai); }
  function cair(dt) {
    for (const g of grandes) if (g.cai > 0) { g.t += dt; g.p.y = g.y + Math.max(0, g.cai - 4.9 * g.t * g.t); if (g.p.y === g.y) g.cai = 0; }
  }
  function devolver(todos = false) {
    for (let i = grandes.length - 1; i >= 0; i--) {
      const g = grandes[i];
      // idade que anda para trás: o pool deu a peça, ainda viva, a um inimigo que morreu
      if (todos || !g.p.live || g.p.age < g.idade) { g.p.root.scale.setScalar(g.era); grandes.splice(i, 1); } else g.idade = g.p.age;
    }
  }
  /* o ímã de js/pickups.js é de quem está a pé: puxa devagar, e o carro já passou.
     Aqui, passou por cima, entrou; o que não cabe na bolsa vira outra coisa */
  function pegar(x, z) {
    for (const g of grandes) {
      const o = g.p.root.position;
      if (g.p.live && Math.hypot(o.x - x, o.z - z) <= NA_PISTA.PEGA) Pickups.recolher(g.p, true);
    }
  }
  function contarParada(x, z) {
    for (let i = 0; i < paradas.length; i++) {
      const p = paradas[i];
      if (vistas.has(i) || Math.abs(x - p.x) > p.hx + NA_PISTA.PARADA || Math.abs(z - p.z) > p.hz + NA_PISTA.PARADA) continue;
      vistas.add(i);
      if (vistas.size < paradas.length) { dizer(`PARADA ${vistas.size} DE ${paradas.length}<small>${NOME[p.tipo] || p.tipo}</small>`, 2600); return; }
      dizer(`PISTA COMPLETA<small>${Pickups.creditar([['colete3']], 800)}</small>`, 4200, NA_PISTA.PAGO_S);
      return;
    }
  }
  function cronometrar(dt, q) {
    if (volta.s !== null) volta.t += dt;
    if (!q) { volta.fora += dt; if (volta.fora > NA_PISTA.FORA_S) zerarVolta(); return 0; }
    volta.fora = 0;
    if (volta.s === null) { volta.s = q.s; return 0; }
    let ds = q.s - volta.s; ds -= Math.round(ds / TOTAL) * TOTAL;
    if (Math.abs(ds) > NA_PISTA.CORTE) { zerarVolta(); volta.s = q.s; return 0; }
    volta.s = q.s; volta.soma += ds;
    const marca = recorde.ler();
    if (!volta.dita && Math.abs(volta.soma) > NA_PISTA.VALENDO) {
      volta.dita = true;
      dizer(`VOLTA VALENDO<small>${marca > 0 ? `recorde ${relogio(marca)}` : 'complete a pista'}</small>`, 2600);
    }
    if (Math.abs(volta.soma) >= TOTAL) {
      const t = volta.t, melhor = !(marca > 0) || t < marca;
      if (melhor) recorde.gravar(t);
      addScore(melhor ? 500 : 200);
      dizer(`VOLTA EM ${relogio(t)}<small>${melhor ? 'recorde novo! +500 pts' : `recorde ${relogio(marca)} · +200 pts`}</small>`, 4200, NA_PISTA.PAGO_S);
      volta.t = 0; volta.soma = 0;
    }
    return ds;
  }

  function update(dt) {
    if (grandes.length) { devolver(); cair(dt); }
    if (!ativo() || player.dead) return;
    if (fila.length) falar(dt);
    const { x, z } = player.pos, dirige = !!state.driving;
    if ((dirige || vistas.size) && !state.flying) contarParada(x, z);   // voando, `player.pos` é o chão lá embaixo
    const e = dirige ? Estrada.em(x, z) : null, q = e && e.via === Estrada.circuito.id && e.d < NA_PISTA.NO_EIXO ? e : null;
    const ds = cronometrar(dt, q);
    if (dirige) pegar(x, z);
    if (!q || Math.abs(ds) < NA_PISTA.KMH_MIN / 3.6 * dt) return;
    falta -= Math.abs(ds);
    if (falta <= 0 && !ocupada()) {   // pegar o item também fala: não em cima do aviso de um evento
      falta = intervalo(); porItem(q.s, Math.sign(ds));
    }
  }
  return { update, recomecar, soltar, get paradas() { return vistas.size; }, get volta() { return { ...volta }; } };
}
