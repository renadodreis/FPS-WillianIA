//# allFunctionsCalledOnLoad
/* ================================================================
   A CARONA: quem espera no ponto de ônibus pede para ir junto.

   Os pontos da estrada tinham gente sentada e mais nada. Agora, com o jogador
   ao volante chegando perto, a pessoa levanta e acena. Parou no ponto, ela entra
   pela porta do lado, senta no banco ao lado e diz aonde vai. Quem não quer,
   segue: nada se pede e nenhum botão muda de função.

   São três jeitos de viajar, um de cada vez:
     pressa   quer chegar logo: passou do prazo, a nota cai;
     calma    acima de VEL_CALMA por mais de um instante, a nota cai;
     emocao   entra com nota baixa e gosta de derrapagem, salto e fina (js/manobras.js).
   Batida derruba a nota de todos. Sem nota nenhuma, a pessoa desce. No pátio de
   destino, parado, ela paga pela distância e pela nota. Só no solo: prêmio de
   partida online é do servidor. Quem anda, senta e acena é o civil de
   js/civis.js; aqui ficam as regras.
   ================================================================ */
import { pelaPista } from './frete.js';

export const CARONA = Object.freeze({
  VE_M: 120, FALA_M: 80,     // a que distância levanta e acena, e a que distância o jogo diz para que serve
  PARA_M: 18, PARA_MS: 1.2,  // carro parado a tanto de quem espera: a faixa de lá também serve
  QUASE_M: 45, QUASE_S: 1.5, // parou antes do ponto: o jogo diz, senão a pessoa só acena
  REPETE_S: 300,             // a mesma dica, para quem passa direto
  ESPERA_S: 90,              // depois de uma viagem, até outra pessoa pedir
  DESTINOS: ['lanchonete', 'mirante', 'posto', 'celeiro', 'oficina'], LONGE_M: 450,
  JEITOS: ['pressa', 'calma', 'emocao'],
  NOTA: 5, NOTA_EMOCAO: 2,
  MS: 17, FOLGA_S: 25, ATRASO_S: 15,      // 61 km/h pela pista; e cada tanto de atraso tira uma estrela
  VEL_CALMA: 90, CALMA_S: 1.5, DE_NOVO_S: 5,
  BATE: 3, BATE_FORTE: 7, POUSA: 5, ENTRE_S: 0.8,
  PARADO_MS: 1.5, FORA_S: 25,             // quanto a pessoa espera sozinha no carro
  PTS_M: 0.2, PTS_NOTA: 100,
});
const C = CARONA;
const NOME = { posto: 'POSTO', oficina: 'OFICINA', lanchonete: 'LANCHONETE', mirante: 'MIRANTE', celeiro: 'CELEIRO' };
const PEDE = { pressa: 'tem pressa', calma: 'quer ir com calma', emocao: 'quer emoção: derrape e salte' };
const estrelas = n => '★'.repeat(n) + '☆'.repeat(C.NOTA - n);
export const prazoDaCarona = m => Math.round(m / C.MS + C.FOLGA_S);
/* o que a pessoa paga: [itens, pontos] */
export function pagamentoDaCarona(nota, metros) {
  return [nota >= C.NOTA ? [['ammo', 1], ['med', 1]] : nota >= 3 ? [['ammo', 0]] : [], Math.round(metros * C.PTS_M / 10) * 10 + nota * C.PTS_NOTA];
}
/* quantas estrelas uma batida de `f` m/s (ou um pouso de `p`) tira; quem quer emoção gosta do pouso */
export function perdeNaBatida(f = 0, p = 0, jeito = '') {
  return Math.max(f > C.BATE_FORTE ? 2 : f > C.BATE ? 1 : 0, p > C.POUSA && jeito !== 'emocao' ? 1 : 0);
}

/* deps: { lugares (paradasDe, com hx e hz), Estrada, player, state, Civis (js/civis.js: quem espera, `acenar`, `embarcar`, `viajar`, `largar`),
   Car, manobras () (quantas o jogador já fez), creditar (Pickups), avisar, banner, pode () (nem racha, nem frete, nem patrulha atrás), solo (),
   som { entrou, pagou }, mostrar (nota, s) (s: null sem prazo; nota 0 apaga) } */
export function criarCarona({ lugares, Estrada, player, state, Civis, Car, manobras = () => 0, creditar = () => '', avisar = () => {}, banner = () => {}, pode = () => true, solo = () => true, som = {}, mostrar = () => {} }) {
  const destinos = C.DESTINOS.map(t => lugares.find(l => l.tipo === t)).filter(Boolean), quem = Civis.list.filter(c => c.L.onde === 'onibus');
  let t = 0, livreEm = 0, falaEm = 0, vez = 0, feitas = 0, viagem = null, chama = null, disse = null, parado = 0, quase = 0, naTela = '';
  const vel = () => Math.abs(Car.speedKmh()) / 3.6;
  const longe = c => Math.hypot(c.group.position.x - player.pos.x, c.group.position.z - player.pos.z);

  function paraOnde(c) {
    const de = c.L, opcoes = destinos.map((l, i) => ({ l, m: pelaPista(Estrada, de, l), i: (i - vez + destinos.length * 99) % destinos.length })).filter(o => o.m > C.LONGE_M);
    return opcoes.sort((a, b) => a.i - b.i)[0] || null;
  }
  /* pela pista, o caminho mais curto até `l` começa atrás do carro? */
  function paraTras(l) {
    const b = Car.atual.chassisBody, p = b.position, q = b.quaternion, a = Estrada.em(p.x, p.z), z = Estrada.em(l.x, l.z);
    const fx = 1 - 2 * (q.y * q.y + q.z * q.z), fz = 2 * (q.x * q.z - q.w * q.y);
    if (!a || !z || a.via !== z.via) return (l.x - p.x) * fx + (l.z - p.z) * fz < 0;
    const d = ((z.s - a.s) % Estrada.comprimento + Estrada.comprimento) % Estrada.comprimento;
    return (d < Estrada.comprimento / 2 ? 1 : -1) * (a.tx * fx + a.tz * fz) < 0;
  }
  function calar() { if (chama) { Civis.acenar(chama, false); chama = null; } parado = 0; }
  /* ninguém no carro ainda: quem está no ponto vê o carro chegar */
  function procurar(dt) {
    if (!state.driving || state.flying || t < livreEm) { calar(); return; }
    if (chama && (!chama.alive || !['ACENA', 'EMBARCA'].includes(chama.estado) || longe(chama) > C.VE_M + 25)) calar();
    if (!chama) {
      if (!pode()) return;             // só para começar: quem já acenou não senta na cara de quem está freando
      disse = disse && longe(disse) > C.VE_M + 25 ? null : disse;
      const c = quem.find(q => q.alive && !q.emprestado && q.estado === 'ROTINA' && longe(q) < C.VE_M);
      if (!c || !paraOnde(c)) return;
      Civis.acenar(c, true); chama = c;
    }
    const d = longe(chama), v = vel();
    if (d < C.FALA_M && disse !== chama) { disse = chama; if (t >= falaEm) { falaEm = t + C.REPETE_S; avisar('Carona: pare no ponto', 2600); } }
    if (chama.estado === 'ACENA') {
      parado = d < C.PARA_M && v < C.PARA_MS ? parado + dt : 0;
      if (parado > 0.3) Civis.embarcar(chama, Car.atual);
      quase = v >= C.PARA_MS ? 0 : d >= C.PARA_M && d < C.QUASE_M ? quase + dt : quase;
      if (quase > C.QUASE_S) { quase = -Infinity; avisar('Chegue mais perto do ponto', 2400); }
    } else if (v > 3 || d > C.PARA_M + 4) Civis.acenar(chama, true);      // o carro saiu: fica para a próxima
    else if (chama.chegou) partir(chama);
  }
  function partir(c) {
    const { l: para, m } = paraOnde(c), jeito = C.JEITOS[vez % C.JEITOS.length], s = prazoDaCarona(m);
    viagem = { c, v: Car.atual, para, m, jeito, nota: jeito === 'emocao' ? C.NOTA_EMOCAO : C.NOTA, ate: jeito === 'pressa' ? t + s : Infinity, corre: 0, bateu: -9, fora: 0, manobras: manobras() };
    chama = null; vez++;
    Civis.viajar(c, Car.atual);
    if (som.entrou) som.entrou();
    const V = viagem;
    banner({ titulo: `CARONA: ${NOME[para.tipo]}`, sub: `${PEDE[jeito]} · ${paraTras(para) ? 'dê meia-volta' : 'siga em frente'}`, prio: 'evento', vale: () => viagem === V });
  }
  /* a viagem acabou; `corre`: a pessoa sai fugindo */
  function fim(corre = false) { const V = viagem; viagem = null; livreEm = t + C.ESPERA_S; Civis.largar(V.c, V.v, corre); }
  function perder(porque, corre) { fim(corre); banner({ titulo: 'CARONA PERDIDA', sub: porque, prio: 'evento' }); }
  function tirar(n, diz) {
    const V = viagem; V.nota = Math.max(0, V.nota - n);
    avisar(V.nota ? `${diz} ${estrelas(V.nota)}` : 'Pare, eu desço aqui!', V.nota ? 1700 : 2600);
  }
  const noPatio = p => Math.abs(player.pos.x - p.x) < p.hx && Math.abs(player.pos.z - p.z) < p.hz;
  function levar(dt) {
    const V = viagem, aqui = state.driving && Car.atual === V.v;
    if (V.v.destruido || V.v.semMotor || V.v.afogado) { perder('a pessoa pulou do carro', true); return; }
    V.fora = aqui ? 0 : V.fora + dt;
    if (V.fora > C.FORA_S) { perder('cansou de esperar'); return; }
    if (!aqui) return;
    const e = V.v.eventos || {}, n = t - V.bateu > C.ENTRE_S ? perdeNaBatida(e.batida, e.pouso, V.jeito) : 0;
    if (n) { V.bateu = t; tirar(n, 'Cuidado!'); }
    if (V.jeito === 'pressa' && t >= V.ate) { V.ate = t + C.ATRASO_S; tirar(1, 'Atrasou!'); }
    if (V.jeito === 'calma') {
      V.corre = Car.speedKmh() > C.VEL_CALMA ? V.corre + dt : Math.min(0, V.corre + dt);
      if (V.corre > C.CALMA_S) { V.corre = -C.DE_NOVO_S; tirar(1, 'Mais devagar!'); }
    }
    if (V.jeito === 'emocao' && manobras() > V.manobras) {
      const era = V.nota; V.nota = Math.min(C.NOTA, V.nota + manobras() - V.manobras); V.manobras = manobras();
      if (V.nota === C.NOTA && era < C.NOTA) avisar(`Que viagem! ${estrelas(V.nota)}`, 1700);
    }
    if (!V.nota) { if (vel() < 3) perder('a pessoa desistiu'); return; }
    if (noPatio(V.para) && vel() < C.PARADO_MS) {
      const [itens, pts] = pagamentoDaCarona(V.nota, V.m), nota = V.nota;
      feitas++; fim();
      if (som.pagou) som.pagou();
      banner({ titulo: nota === C.NOTA ? 'VIAGEM PERFEITA' : 'CARONA ENTREGUE', sub: creditar(itens, pts), prio: 'evento' });
    }
  }
  function update(dt = 0) {
    t += dt;
    if (!solo() || player.dead) { calar(); if (viagem) fim(); } else if (viagem) levar(dt); else procurar(dt);
    const V = viagem, s = V && V.jeito === 'pressa' ? Math.max(0, Math.ceil(V.ate - t)) : null, chave = V ? `${V.nota} ${s}` : '';
    if (chave !== naTela) { naTela = chave; mostrar(V ? V.nota : -1, s); }
  }
  /* no radar, uma pessoa: em cima de quem acena, e depois no lugar aonde ela vai (longe, na borda) */
  function pintar(ctx, raio, alcance, eu, yaw) {
    const p = viagem ? viagem.para : chama ? chama.group.position : null;
    if (!p) return;
    let x = (p.x - eu.x) / alcance * raio, y = (p.z - eu.z) / alcance * raio;
    const d = Math.hypot(x, y), max = raio * 0.8;
    if (d > max) { if (!viagem) return; x *= max / d; y *= max / d; }
    ctx.save(); ctx.translate(x, y); ctx.rotate(-yaw);
    ctx.fillStyle = '#ffd84d'; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, 6, 5.6, Math.PI, 0); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -3.6, 3.6, 0, Math.PI * 2); ctx.stroke(); ctx.fill();
    ctx.restore();
  }
  function recomecar() { viagem = chama = disse = null; livreEm = falaEm = parado = 0; vez = feitas = 0; naTela = ''; mostrar(-1, null); }   // já: no menu o quadro não roda
  return { update, pintar, recomecar, get viagem() { return viagem; }, get chama() { return chama; }, get feitas() { return feitas; } };
}
