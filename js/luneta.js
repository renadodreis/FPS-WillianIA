//# allFunctionsCalledOnLoad
/* ================================================================
   A LUNETA DO MIRANTE (js/paradas.js desenha; aqui ela funciona).

   USAR nela marca no radar os QUANTOS baús cheios mais perto, por DURA_S: na
   borda, para o lado deles, quando estão longe. Baú aberto sai na hora; o
   trancado e o que já se vê do mirante não entram. Só no solo: na partida
   online os baús são do servidor, e saber onde estão seria vantagem.
   Nenhuma malha nova, nenhuma luz nova: o radar é o de sempre.
   ================================================================ */
import { relogio } from './lanchonete.js';
export const LUNETA = Object.freeze({
  ALCANCE_M: 1.5,      // o pé até o cano
  VE_M: 700, PERTO_M: 25,
  QUANTOS: 4,
  DURA_S: 240,
  ESPERA_S: 30,        // para olhar de novo
});

/* os baús que ela acha, de quem está em (x, z): os mais perto primeiro */
export function bausDaLuneta(baus, x, z) {
  return baus.filter(b => b.cheio && !b.fechado).map(b => ({ b, d: Math.hypot(b.x - x, b.z - z) }))
    .filter(q => q.d > LUNETA.PERTO_M && q.d < LUNETA.VE_M).sort((p, q) => p.d - q.d).slice(0, LUNETA.QUANTOS).map(q => q.b);
}

/* deps: { lugar (o mirante de paradasDe), state, baus () (js/interact.js, os do solo), avisar, solo (), som () } */
export function criarLuneta({ lugar, state, baus = () => [], avisar = () => {}, solo = () => true, som = null }) {
  const l = lugar && lugar.luneta;
  let t = 0, livreEm = 0, ate = 0, marcados = [];
  const olhar = {
    txt: 'OLHAR NA LUNETA',
    fn() {
      marcados = bausDaLuneta(baus(), l.x, l.z); livreEm = t + LUNETA.ESPERA_S; ate = t + LUNETA.DURA_S;
      const n = marcados.length;
      if (n && som) som();
      avisar(n ? `Luneta: ${n} ${n > 1 ? 'baús cheios marcados' : 'baú cheio marcado'} no radar` : 'Luneta: nenhum baú cheio à vista', 2600);
    },
  };
  /* usada, ela diz quando se olha de novo: calada por ESPERA_S, quem voltava a ela não sabia por quê */
  const espera = { txt: '', leitura: true, fn() {} };
  let faltaS = null;
  function esperando() {
    const s = Math.ceil(livreEm - t);
    if (s !== faltaS) { faltaS = s; espera.txt = `LUNETA DE NOVO EM ${relogio(s)}`; }
    return espera;
  }
  /* o que o aperto faz em `P` (js/interact.js) */
  function servico(P) {
    if (!l || !solo() || state.driving || state.flying) return null;
    if (Math.abs(P.y - l.piso) > 1 || Math.hypot(P.x - l.x, P.z - l.z) > LUNETA.ALCANCE_M) return null;
    return { x: l.x, y: l.y, z: l.z, acao: t < livreEm ? esperando() : olhar };
  }
  function update(dt = 0) {
    t += dt;
    if (marcados.length && t >= ate) marcados = [];
    if (marcados.some(b => !b.cheio)) marcados = marcados.filter(b => b.cheio);
  }
  /* um bauzinho dourado, em pé na tela; longe, na borda e menor */
  function pintar(ctx, C, alcance, eu, yaw) {
    if (!marcados.length || !solo()) return;
    for (const b of marcados) {
      let x = (b.x - eu.x) / alcance * C, y = (b.z - eu.z) / alcance * C;
      const d = Math.hypot(x, y), max = C * 0.8, longe = d > max;
      if (longe) { x *= max / d; y *= max / d; }
      ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw); if (longe) ctx.scale(0.8, 0.8);
      ctx.fillStyle = '#ffc93c'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.rect(-6, -4.5, 12, 9); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, -0.8); ctx.lineTo(6, -0.8); ctx.stroke();
      ctx.fillStyle = '#3a2a10'; ctx.fillRect(-1.5, -2, 3, 3.4);
      ctx.restore();
    }
  }
  function recomecar() { marcados = []; livreEm = ate = 0; }
  return { servico, update, pintar, recomecar, get marcados() { return marcados; } };
}
