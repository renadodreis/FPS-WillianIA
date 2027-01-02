//# allFunctionsCalledOnLoad
/* ================================================================
   A OFICINA da pista (js/paradas.js desenha; aqui ela funciona).

   Entrar de carro na garagem da direita e parar por SERVICO_S: o carro sai
   inteiro e de cor nova. No solo, procurado que troca de cor some para a
   patrulha (o Pay 'n' Spray de GTA), desde que nenhum robô o esteja vendo
   nessa hora: com um na cola, o carro sai pintado e a procura continua.
   Online quem conserta e pinta é o servidor (o mesmo pedido da bomba do posto:
   `servicosDaPista`, js/veiculo-vida.js): ele conta as demãos de cada carro, e
   todos chegam à mesma cor por `tintaDe`, também quem entra no meio da partida.
   Uma vez por entrada. No solo, feito o serviço, ela oferece as peças (js/pecas.js). Nenhuma luz nova, nenhuma malha nova.
   ================================================================ */
import { TANQUE, BOX } from './veiculo-vida.js';
import { proximaPeca } from './pecas.js';

export const OFICINA = Object.freeze({
  SERVICO_S: 3,
  VISTO_S: 2,          // robô que o viu há menos que isto ainda sabe qual é o carro
  AVISA_M: 45,         // de longe, para quem precisa dela
});
/* as tintas: do esportivo, a cor da lataria; dos outros, que vêm de textura, o que multiplica a cor dela */
export const TINTAS = Object.freeze({
  lataria: Object.freeze([0x1f7a46, 0x6a35b5, 0xe2601c, 0x14171c, 0xaab0b6, 0x2a6de8, 0xd61f30, 0xe0a21a]),
  textura: Object.freeze([0x8fe070, 0xff7a50, 0xb080ff, 0x505860, 0xffd060, 0xffffff]),
});
/* a próxima tinta depois de `atual`: nunca a mesma, sem sorteio */
export const proximaTinta = (lista, atual) => lista[(lista.indexOf(atual) + 1) % lista.length];
/* a cor de um carro depois de `n` demãos (o que o servidor conta); 0 é a de fábrica */
export const tintaDe = (fabrica, n) => { const l = fabrica != null ? TINTAS.lataria : TINTAS.textura; return n > 0 ? l[(l.indexOf(fabrica) + n) % l.length] : null; };

/* deps: { lugar (a oficina de paradasDe), Veiculos, Car, state, quemProcura (), avisar, banner, solo (), FX, som (), vetor (), Pecas (js/pecas.js), pontos () } */
const PINTANDO = 'Na oficina… fique parado', SEM_RESPOSTA = 'Sem resposta do servidor: fique parado', ESPERA_S = 0.5;
export function criarOficina({ lugar, Veiculos, Car, state, quemProcura = () => null, avisar = () => {}, calar = () => {}, banner = () => {}, solo = () => true, FX = null, som = null, vetor, Pecas = null, pontos = () => 0 }) {
  const box = lugar && lugar.box, deLado = lugar && (lugar.frente === 'L' || lugar.frente === 'O');
  const _p = vetor(), _v = vetor(), pintados = new Set();
  let conta = 0, dentro = null, vidaAntes = 0, tinta = 0, gotas = 0, giro = 0, avisou = false;
  const ancora = { x: 0, z: 0 };   // onde parou: o servidor conta o tempo DENTRO de FOLGA_M daqui (como no posto, js/posto.js)

  const nivel = () => { const q = quemProcura(); return q ? q.nivel : 0; };
  const noBox = p => {
    const ax = Math.abs(p.x - box.x), az = Math.abs(p.z - box.z);
    return (deLado ? az : ax) < BOX.MEIA && (deLado ? ax : az) < BOX.FUNDO && Math.abs(p.y - lugar.y) < 2.5;
  };
  const corDe = v => (v.tinta !== undefined ? v.tinta : v.cfg.bodyTint);
  function borrifar(v, dt) {
    if (!FX) return;
    const g = v.group.position, [hx, , hz] = v.cfg.half;
    for (gotas += dt * 70; gotas >= 1; gotas--) {
      const a = (giro += 2.39996), c = Math.cos(a), s = Math.sin(a);      // ângulo de ouro: sem Math.random
      _p.set(c * (hx + 0.5), 0.15 + 0.5 * Math.sin(a * 1.7), s * (hz + 0.5)).applyQuaternion(v.group.quaternion).add(g);
      _v.set(-c * 1.1, 0.25, -s * 1.1).applyQuaternion(v.group.quaternion);
      FX.spawnParticle(_p, _v, tinta, 0.13, 0.5, 0.4);
    }
  }
  /* ONLINE o "consertado e pintado" só vem com o SIM do servidor (`responder`, o mesmo do posto, js/posto.js):
     recusado, a tela dizia que consertou e a vida não voltava. `espera`: pede de novo em ESPERA_S */
  let pedido = 0, pedidos = 0;
  function resposta(n, v, r) {
    if (r && r.ok) {
      if (dentro === v) { pedido = 0; conta = -1; calar(PINTANDO); }
      if (state.driving && Car.atual === v) { avisar('Carro consertado e pintado', 1800); if (som) som(); }
      return;
    }
    if (n !== pedido || dentro !== v) return;   // já saiu, ou começou de novo
    pedido = 0;
    const motivo = r && r.motivo;
    if (motivo === 'espera') { conta = OFICINA.SERVICO_S - ESPERA_S; avisar(PINTANDO, 1000); return; }
    if (motivo === 'semResposta') { conta = 1e-9; avisar(SEM_RESPOSTA, OFICINA.SERVICO_S * 1000); return; }   // conta de novo, sem anunciar a tinta outra vez
    conta = -1;
    avisar(motivo === 'longe' ? 'Entre até o fundo da garagem' : 'A oficina não atendeu este carro', 2200);
  }
  function pronto(v, it) {
    if (!solo()) {
      if (!Veiculos.rede || !Veiculos.rede.abastecer) return;
      const n = pedido = ++pedidos;
      Veiculos.rede.abastecer(it, r => resposta(n, v, r));
      return;
    }
    Veiculos.aplicarVida(it.id, it.vidaMax);
    Car.pintar(v, tinta); v.tinta = tinta; pintados.add(v);
    const procurado = quemProcura(), era = procurado ? procurado.nivel : 0;
    if (era && procurado.despistar(OFICINA.VISTO_S)) banner({ titulo: 'PINTURA NOVA', sub: 'a patrulha perdeu você', prio: 'nota' });
    else avisar(era ? 'A patrulha está vendo você: despiste e volte' : 'Carro consertado e pintado', 2400);
    if (som) som();
  }
  const parou = () => { pedido = 0; if (conta > 0) { conta = 0; calar(PINTANDO); calar(SEM_RESPOSTA); } };   // andou antes da hora: o aviso sai da tela com ele
  const sair = () => { if (dentro && Pecas) Pecas.calar(); parou(); dentro = null; };
  function update(dt = 0) {
    if (!box) return;
    if (Pecas && Pecas.instaladas && !solo()) Pecas.recomecar();
    const v = state.driving && !state.paused ? Car.atual : null, it = v && Veiculos.itens.find(i => i.ref === v);
    if (!it || !it.inteiro) { sair(); return; }
    const p = v.group.position, d = Math.hypot(p.x - box.x, p.z - box.z), precisa = it.vida < it.vidaMax || (solo() && nivel() > 0), peca = Pecas && solo() && proximaPeca(v);
    if (d > OFICINA.AVISA_M * 1.5) avisou = false;
    else if (d < OFICINA.AVISA_M && !avisou && precisa && dentro !== v) { avisou = true; avisar(solo() ? 'Oficina: entre na garagem para consertar e pintar' : 'Oficina: entre na garagem para consertar', 2600); }
    else if (d < OFICINA.AVISA_M && !avisou && peca && pontos() >= peca.preco && dentro !== v) { avisou = true; avisar('Oficina: peças para o carro na garagem', 2600); }
    if (!noBox(p)) { sair(); return; }
    if (dentro !== v) { dentro = v; conta = 0; vidaAntes = it.vida; }
    if (conta < 0 && Pecas && solo()) { if (Car.speedKmh() < TANQUE.PARADO_MS * 3.6) Pecas.update(v, dt); else Pecas.calar(); return; }
    if (conta < 0 || Car.speedKmh() >= TANQUE.PARADO_MS * 3.6) { parou(); return; }
    if (conta && Math.hypot(p.x - ancora.x, p.z - ancora.z) > TANQUE.FOLGA_M) { conta = 0; pedido = 0; }   // andou: recomeça
    if (!conta) { tinta = proximaTinta(v.cfg.bodyTint != null ? TINTAS.lataria : TINTAS.textura, corDe(v)); avisou = true; avisar(PINTANDO, OFICINA.SERVICO_S * 1000); ancora.x = p.x; ancora.z = p.z; }
    if (it.vida < vidaAntes) { conta = 0; pedido = 0; }   // apanhou: recomeça
    vidaAntes = it.vida;
    borrifar(v, dt);
    if (pedido || (conta += dt) < OFICINA.SERVICO_S) return;   // online: à espera da resposta, ainda na oficina
    if (solo()) conta = -1;
    pronto(v, it);
  }
  /* a oficina no radar de quem dirige procurado: a gota de tinta, na borda quando está longe */
  function pintar(ctx, C, alcance, eu, yaw) {
    if (!box || !solo() || !state.driving || !nivel()) return;
    let x = (box.x - eu.x) / alcance * C, y = (box.z - eu.z) / alcance * C;
    const d = Math.hypot(x, y), max = C * 0.8;
    if (d > max) { x *= max / d; y *= max / d; }
    ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw);
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.quadraticCurveTo(7, 0, 5, 4); ctx.arc(0, 3.4, 5.2, 0.1, Math.PI - 0.1); ctx.quadraticCurveTo(-7, 0, 0, -9); ctx.closePath();
    ctx.fillStyle = '#4cd6ff'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.fill();
    ctx.restore();
  }
  /* JOGAR DE NOVO: cada carro volta à cor de fábrica */
  function recomecar() {
    for (const v of pintados) { Car.pintar(v, null); v.tinta = undefined; }
    if (Pecas) Pecas.recomecar();
    pintados.clear(); dentro = null; avisou = false; conta = 0; pedido = 0;
  }
  return { box, update, pintar, recomecar };
}
