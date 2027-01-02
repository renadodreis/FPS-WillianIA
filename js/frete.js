//# allFunctionsCalledOnLoad
/* ================================================================
   O FRETE DO CELEIRO (js/paradas.js desenha; aqui ele funciona).

   Quem trabalha no celeiro entrega uma bandeja de OVOS para levar a outra
   parada: primeiro o posto, depois a oficina, depois a lanchonete. Batida e
   pouso forte ao volante quebram ovo; o tempo sai da distância pela pista.
   Chegou no pátio e parou, está entregue: pagam pelos ovos inteiros, direto na
   bolsa, e a cada três entregas vem um colete. Só no solo: prêmio de partida
   online é do servidor. Nenhuma malha nova, nenhuma luz nova.
   ================================================================ */
import { relogio } from './lanchonete.js';
export const FRETE = Object.freeze({
  ALCANCE_M: 2.2,      // o pé até quem entrega
  NO_LUGAR_M: 1,
  OVOS: 12,
  DESTINOS: ['posto', 'oficina', 'lanchonete'],
  MS: 11, FOLGA_S: 45, // 40 km/h pela pista, mais o que se perde para entrar no carro
  BATE: 3, POUSA: 5, POR_OVO: 1.5, // m/s que o ovo aguenta (de lado, caindo) e quantos a mais quebram outro
  ENTRE_S: 0.5,        // a mesma batida não conta duas vezes
  PARADO_MS: 1.5,
  ESPERA_S: 20,
  PTS_OVO: 50, CHEIO_PTS: 300, COLETE_A_CADA: 3,
});
const NOME = { posto: 'POSTO', oficina: 'OFICINA', lanchonete: 'LANCHONETE' };

/* metros pela pista entre dois lugares, pelo lado mais curto */
export function pelaPista(E, a, b) {
  const p = E.em(a.x, a.z), q = E.em(b.x, b.z), reto = Math.hypot(a.x - b.x, a.z - b.z);
  if (!p || !q || p.via !== q.via) return reto * 1.4;
  const d = Math.abs(p.s - q.s);
  return Math.max(reto, Math.min(d, E.comprimento - d));
}
export const prazoDo = m => Math.round(m / FRETE.MS + FRETE.FOLGA_S);
/* quantos ovos uma batida de `f` m/s (ou um pouso de `p`) quebra */
export function quebrados(f = 0, p = 0) {
  const de = (v, aguenta) => (v > aguenta ? Math.ceil((v - aguenta) / FRETE.POR_OVO) : 0);
  return Math.max(de(f, FRETE.BATE), de(p, FRETE.POUSA));
}
/* o que pagam por `n` ovos inteiros: [itens, pontos] */
export function pagamento(n, feitas = 0) {
  const itens = n >= FRETE.OVOS ? [['ammo', 2], ['med', 2], ['nade', 1]] : n >= 8 ? [['ammo', 1], ['med', 1]] : [['ammo', 0]];
  if (feitas > 0 && feitas % FRETE.COLETE_A_CADA === 0) itens.push(['colete2']);
  return [itens, n * FRETE.PTS_OVO + (n >= FRETE.OVOS ? FRETE.CHEIO_PTS : 0)];
}

/* deps: { lugares (paradasDe, com hx e hz), Estrada, player, state, quem () (o civil do celeiro), eventos () (batida e pouso do carro
   dirigido, js/car.js), kmh (), creditar (Pickups), avisar, banner, solo (), som { pegou, quebrou, pagou }, mostrar (ovos, s) } */
export function criarFrete({ lugares, Estrada, player, state, quem = () => null, eventos = () => null, kmh = () => 0, creditar = () => '', avisar = () => {}, banner = () => {},
  solo = () => true, som = {}, mostrar = () => {} }) {
  const casa = lugares.find(l => l.tipo === 'celeiro'), destinos = FRETE.DESTINOS.map(t => lugares.find(l => l.tipo === t)).filter(Boolean);
  let t = 0, vez = 0, feitas = 0, livreEm = 0, carga = null, naTela = '';
  const proximo = () => destinos[vez % destinos.length];
  const pegar = {
    get txt() { return `LEVAR OVOS: ${NOME[proximo().tipo]}`; },
    fn() {
      const para = proximo(), prazo = prazoDo(pelaPista(Estrada, casa, para));
      carga = { para, ovos: FRETE.OVOS, ate: t + prazo, bateu: -9 };
      if (som.pegou) som.pegou();
      banner({ titulo: 'LEVE OS OVOS', sub: `${NOME[para.tipo]} · sem bater o carro`, prio: 'evento', vale: () => !!carga });
    },
  };
  const vazio = { txt: 'NINGUÉM NO CELEIRO', leitura: true, fn() {} };
  /* entre um frete e outro, quem entrega diz quando tem mais (como a luneta): calado, parecia quebrado */
  const espera = { txt: '', leitura: true, fn() {} };
  let faltaS = null;
  function esperando() {
    const s = Math.ceil(livreEm - t);
    if (s !== faltaS) { faltaS = s; espera.txt = `MAIS OVOS EM ${relogio(s)}`; }
    return espera;
  }
  /* o que o aperto faz em `P` (js/interact.js) */
  function servico(P) {
    if (!casa || !destinos.length || !solo() || carga || state.driving || state.flying) return null;
    const q = quem();
    if (!q) return null;
    const la = Math.hypot(P.x - q.L.x, P.z - q.L.z) < FRETE.ALCANCE_M && Math.abs(P.y - q.L.y) < 1.5;
    if (!la) return null;
    const g = q.group.position, ai = q.alive && q.estado === 'ROTINA' && Math.hypot(g.x - q.L.x, g.z - q.L.z) < FRETE.NO_LUGAR_M;
    return { x: q.L.x, y: q.L.y + 1.1, z: q.L.z, acao: !ai ? vazio : t < livreEm ? esperando() : pegar };
  }
  const fim = () => { carga = null; livreEm = t + FRETE.ESPERA_S; };
  function perder(porque) { fim(); banner({ titulo: 'FRETE PERDIDO', sub: porque, prio: 'evento' }); }
  const noPatio = p => Math.abs(player.pos.x - p.x) < p.hx && Math.abs(player.pos.z - p.z) < p.hz;
  function update(dt = 0) {
    t += dt;
    if (carga && (player.dead || !solo())) fim();
    if (carga) {
      const e = state.driving ? eventos() : null, n = e && t - carga.bateu > FRETE.ENTRE_S ? quebrados(e.batida, e.pouso) : 0;
      if (n) {
        const foi = Math.min(n, carga.ovos); carga.ovos -= foi; carga.bateu = t;
        if (som.quebrou) som.quebrou();
        if (carga.ovos) avisar(`${foi} ${foi > 1 ? 'ovos quebraram' : 'ovo quebrou'}! ${carga.ovos > 1 ? `Restam ${carga.ovos}` : 'Resta 1'}`, 1600);
      }
      if (!carga.ovos) perder('todos os ovos quebraram');
      else if (t >= carga.ate) perder('o tempo acabou');
      else if (noPatio(carga.para) && !state.flying && (!state.driving || Math.abs(kmh()) / 3.6 < FRETE.PARADO_MS)) {
        const [itens, pts] = pagamento(carga.ovos, feitas + 1), n = carga.ovos;
        feitas++; vez++; fim();
        if (som.pagou) som.pagou();
        banner({ titulo: n === FRETE.OVOS ? 'NENHUM OVO QUEBRADO' : 'FRETE ENTREGUE', sub: creditar(itens, pts), prio: 'evento' });
      }
    }
    const s = carga ? Math.max(0, Math.ceil(carga.ate - t)) : 0, chave = carga ? `${carga.ovos} ${s}` : '';
    if (chave !== naTela) { naTela = chave; mostrar(carga ? carga.ovos : 0, s); }
  }
  /* o ovo no radar: em cima da parada; longe, na borda, para o lado dela */
  function pintar(ctx, C, alcance, eu, yaw) {
    if (!carga) return;
    let x = (carga.para.x - eu.x) / alcance * C, y = (carga.para.z - eu.z) / alcance * C;
    const d = Math.hypot(x, y), max = C * 0.8;
    if (d > max) { x *= max / d; y *= max / d; }
    ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw);
    ctx.fillStyle = '#fff3d6'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(0, 0, 5.4, 7.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  /* apaga o relógio já: no menu (VOLTAR AO MENU) o quadro não roda, e os ovos de antes ficavam na tela */
  function recomecar() { carga = null; livreEm = 0; vez = feitas = 0; naTela = ''; mostrar(0, 0); }
  return { servico, update, pintar, recomecar, get carga() { return carga; }, get feitas() { return feitas; } };
}
