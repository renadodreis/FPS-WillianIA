//# allFunctionsCalledOnLoad
/* ================================================================
   MANOBRAS (só no solo): dirigir bem rende. Três coisas contam, e todas saem do
   que a física já mede (js/fisicacarro.js):

   · DERRAPAGEM: o carro de lado, segurado; paga pelo tempo e pelo ângulo.
   · SALTO: as quatro rodas fora do chão.
   · POR UM TRIZ: passar raspando em carro que vem ou que vai, sem encostar.

   Uma logo depois da outra multiplica. Os pontos enchem o IMPULSO, que é o mesmo
   do tanque cheio do posto: mais força para arrancar, a máxima não muda. Bateu,
   perde a que estava valendo e a sequência.

   Medido no jogo: uma volta a 80 km/h pela faixa não dá nenhuma derrapagem nem
   salto; o freio de mão numa curva dá 1 s a 27°. Na chuva o buggy escorregava
   sozinho e ganhava 15 em sete minutos: molhada, só paga a que se pediu.

   Puro: sem THREE e sem DOM.
   ================================================================ */
export const MANOBRA = Object.freeze({
  MOLHADA: 0.3, PEDIDA_S: 1.5,                                     // com chuva daqui para cima, só a que o freio de mão pediu há até isto
  ABRE: 0.22, PICO: 0.35, KMH: 40, DERIVA_S: 0.7, PTS_DERIVA: 60,   // rad que contam, e que ela tem de atingir; s; pontos por s
  AR_S: 0.5, PTS_AR: 150,                                          // s com as quatro rodas no ar; pontos por s
  TRIZ_M: 1.1, TRIZ_MS: 12, PTS_TRIZ: 100, MEXE_MS: 3,             // m de vão entre as latarias; m/s de um para o outro; carro parado não conta
  CONFERE_S: 0.35, BATEU: 1,                                       // a que acabou de sair espera isto por uma batida; m/s
  SEQUENCIA_S: 5, VEZES: 3, TETO: 250,                             // até quando a próxima multiplica, até quanto, e o máximo de uma só
  ENCHE: 400, IMPULSO_S: 8,                                        // pontos que enchem o impulso; s que ele dura
});
const M = MANOBRA;

/* deps: { Car, player, state, comboio () (js/eventos.js: os caminhões dos eventos não estão em Car.vehicles),
   addScore, avisar (msg, ms, regra), solo (), som (), molhado () (0..1) } */
export function criarManobras({ Car, player, state, comboio = () => [], addScore = () => {}, avisar = () => {}, solo = () => true, som = () => {}, molhado = () => 0 }) {
  let deriva, pico, pedida, mao, ar, vale, seq, desdeA, carga, feitas;
  const antes = new Map();                        // carro -> quantos m à frente do jogador ele estava no quadro anterior
  function largar() { deriva = pico = ar = 0; pedida = false; mao = Infinity; vale = null; antes.clear(); }
  function recomecar() { largar(); seq = 0; desdeA = Infinity; carga = 0; feitas = 0; }
  recomecar();
  const sair = (nome, pts) => {
    /* duas no mesmo instante são uma só: fica a maior */
    if (vale && vale.pts >= pts) return;
    vale = { nome, pts: Math.min(M.TETO, Math.round(pts / 10) * 10), t: M.CONFERE_S };
  };
  function pagar() {
    seq = desdeA < M.SEQUENCIA_S ? Math.min(M.VEZES, seq + 1) : 1; desdeA = 0; feitas++;
    const pts = vale.pts * seq; addScore(pts); carga += pts;
    let msg = `${vale.nome} +${pts}${seq > 1 ? ` ×${seq}` : ''}`;
    if (carga >= M.ENCHE) { carga = 0; const v = Car.atual; v.turbo = Math.max(v.turbo || 0, M.IMPULSO_S); msg = `IMPULSO! ${vale.nome} +${pts}`; som(); }
    vale = null;
    avisar(msg, 1100, { canal: 'manobra', validade: 1500, vale: () => !!state.driving });
  }
  function update(dt) {
    const v = Car.atual;
    if (!state.driving || player.dead || !v || !v.din || !solo()) { if (deriva || ar || vale || antes.size) largar(); desdeA = Infinity; return; }
    desdeA += dt;
    if (v.eventos.batida > M.BATEU) { largar(); seq = 0; desdeA = Infinity; return; }
    if (vale && (vale.t -= dt) <= 0) pagar();
    const T = v.din.tele, g = Math.abs(T.deriva), vel = Math.hypot(T.vf, T.vl);
    mao = v.din.cmd.mao ? 0 : mao + dt;
    if (g > M.ABRE && vel * 3.6 > M.KMH && T.chao >= 2 && T.vf > 0) { deriva += dt; pico = Math.max(pico, g); pedida ||= mao < M.PEDIDA_S || molhado() < M.MOLHADA; }
    else if (deriva) { if (pedida && deriva >= M.DERIVA_S && pico >= M.PICO) sair('DERRAPAGEM', deriva * M.PTS_DERIVA * Math.min(2, pico / M.PICO)); deriva = pico = 0; pedida = false; }
    if (!T.chao) ar += dt;
    else if (ar) { if (ar >= M.AR_S) sair('SALTO', ar * M.PTS_AR); ar = 0; }
    /* por um triz: no quadro em que o outro cruza o meu través */
    const b = v.chassisBody, V = b.velocity, n = Math.hypot(V.x, V.z);
    if (n < M.TRIZ_MS / 2) { antes.clear(); return; }
    const fx = V.x / n, fz = V.z / n, meia = v.cfg.half;
    const cruza = (id, p, q, larg) => {
      const dx = p.x - b.position.x, dz = p.z - b.position.z, u = dx * fx + dz * fz, era = antes.get(id);
      if (Math.abs(u) > 30) { if (era !== undefined) antes.delete(id); return; }
      antes.set(id, u);
      if (era === undefined || (era > 0) === (u > 0)) return;
      const rel = Math.abs((q.x - V.x) * fx + (q.z - V.z) * fz), vao = Math.abs(dz * fx - dx * fz) - meia[2] - larg;
      /* o salto maior que o passo é carro que mudou de lugar de uma vez */
      if (rel < M.TRIZ_MS || Math.abs(u - era) > rel * dt * 2 + 0.5 || Math.hypot(q.x, q.z) < M.MEXE_MS || vao > M.TRIZ_M || vao < -0.4) return;
      sair('POR UM TRIZ', M.PTS_TRIZ * (1.5 - Math.max(0, vao) / M.TRIZ_M / 2));
    };
    for (const o of Car.vehicles) if (o !== v && !o.destruido) cruza(o, o.chassisBody.position, o.chassisBody.velocity, o.cfg.half[2]);
    for (const c of comboio()) if (c.on && c.item && c.item.corpo) cruza(c, c.position, c.item.corpo.velocity, 1.2);
  }
  return { update, recomecar, get carga() { return carga; }, get feitas() { return feitas; }, get sequencia() { return desdeA < M.SEQUENCIA_S ? seq : 0; } };
}
