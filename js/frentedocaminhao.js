//# allFunctionsCalledOnLoad
/* ================================================================
   O QUE ESTÁ NA FRENTE DO CAMINHÃO DE EVENTO (o comboio e a carga em fuga).

   O caminhão de evento anda numa ROTA assentada na faixa (js/eventos.js
   `tracar`), sem física de roda: o corpo dele no cannon é cinemático, e quem
   ele encontra é empurrado sem que ele sinta nada. Ele olhava 13 m em linha
   reta, no rumo da cabine, e freava a 4 m/s². Medido (a8-tmp/col, 2027-01-01,
   solo, QA.tick): a 16 m/s com o carro do jogador parado na faixa, empurrava o
   carro 2,8 a 7 m; a 25 m/s entrava 1,35 m na lataria dele por 41 quadros e o
   largava 12 a 21 m adiante; com um carro largado na faixa e o jogador atrás
   (aí nem olhava), o carro saía a 17–47 m/s; e a pé, a 25 m/s, o jogador era
   levado 15 m na frente da grade sem perder vida.

   Aqui:
   · A VISTA É PELA ROTA, não pela reta: na curva a reta sai da pista. Quem está
     na faixa dele é medido de lataria a lataria (a planta do casco de
     js/veiculo-vida.js, no giro de cada um), e o alcance é o que a freada
     pede: reação + v²/2a + o que quem vem de frente anda enquanto ele freia.
   · O LIMITE de velocidade diante de cada um: parar a FOLGA da lataria dele,
     ou andar atrás dele se ele anda no mesmo sentido.
   · A BATIDA que não deu para evitar é dos dois lados: o corpo do cannon
     empurra o outro (como sempre), e o caminhão perde a velocidade que o
     choque tira (conservação do momento com a massa do CAMINHÃO MILITAR,
     js/car.js); a pé, o dano é o do atropelamento (js/atropelar.js).

   [INFERÊNCIA] FREIO 7 m/s² é o que o comboio já usava para parar diante de
   quem barrava; REAGE 0,3 s é um quadro de decisão mais o tempo de pôr o pé.
   Puro: sem three, sem cannon. A rota é a Float32Array de 7 números por ponto
   (posição, quaternião), um ponto a cada PASSO metros.
   ================================================================ */
import { TIPOS } from './veiculo-vida.js';
import { danoDoAtropelo, ATROPELO } from './atropelar.js';

export const CAMINHAO = Object.freeze({
  FREIO: 7, REAGE_S: 0.3, FOLGA: 2.5,            // m/s², s, m de lataria a lataria onde ele quer parar
  VE_DE_FRENTE_S: 2,                              // s de quem vem de frente que ele conta além da própria freada
  MARGEM: 0.6,                                    // m de lado além das duas larguras: raspando não passa
  LADO_MS: 3, OUTRA: -3.8, ENCOSTA: 2.6,          // o desvio: m/s de lado; a outra faixa (− é a esquerda); o acostamento
  ALTURA: 4,                                      // m acima ou abaixo da faixa: debaixo da ponte (8,6 m) não está na frente dele
  PASSA_MS: 4,                                    // m/s que a fuga ganha para valer a pena ultrapassar quem anda devagar
  MASSA: 680,                                     // a do CAMINHÃO MILITAR (js/car.js)
  BATIDA_S: 0.5,                                  // um choque por outro a cada meio segundo (encostado, não conta de novo)
});
const K = TIPOS.caminhao.casco, FRENTE = K.max[0], TRAS = -K.min[0], MEIA = K.max[2];
export const PASSO_DA_ROTA = 2;
const PLANTA = new Map(Object.values(TIPOS).map(t => [t.nome, t.planta]));

/* quanto ele precisa ver para parar diante de quem anda a `vo` m/s pela rota (+ no mesmo sentido) */
export function alcance(v, vo = 0) {
  const C = CAMINHAO, a = C.FREIO, junta = Math.max(0, v - vo);
  const frear = vo >= 0 ? junta * junta / (2 * a) : v * v / (2 * a) + -vo * (v / a + C.VE_DE_FRENTE_S);
  return C.FOLGA + C.REAGE_S * junta + frear;
}
/* a velocidade que ainda dá para parar (ou seguir) a `m` m da lataria de quem anda a `vo` */
export function limite(m, vo = 0, v = 0) {
  const C = CAMINHAO, a = C.FREIO;
  /* dentro da folga, mais devagar que ele, e o espaço se abre: na velocidade dele, o caminhão ia atrás do próprio empurrão */
  if (vo >= 0) return vo * Math.min(1, Math.max(0, m / C.FOLGA)) + Math.sqrt(2 * a * Math.max(0, m - C.FOLGA));
  return Math.sqrt(2 * a * Math.max(0, m - C.FOLGA - -vo * (v / a + C.VE_DE_FRENTE_S)));
}

/* o candidato: { x, y, z, fx, fz (a frente dele, ou 0,0 sem giro), L, W (meia planta), vx, vz, quem, ref } */
export function candidatoDoCarro(o, v, quem) {
  const p = v.group.position, q = v.group.quaternion, b = v.chassisBody, pl = PLANTA.get(v.cfg && v.cfg.name) || [2.3, 1];
  o.x = p.x; o.y = p.y; o.z = p.z; o.L = pl[0]; o.W = pl[1]; o.quem = quem; o.ref = v; o.massa = (v.cfg && v.cfg.mass) || 420;
  if (q) { o.fx = 1 - 2 * (q.y * q.y + q.z * q.z); o.fz = 2 * (q.x * q.z - q.w * q.y); } else o.fx = o.fz = 0;
  o.vx = b ? b.velocity.x : 0; o.vz = b ? b.velocity.z : 0;
  return o;
}
export function candidatoDeGente(o, p, r, vel, quem, ref = null) {
  o.x = p.x; o.y = p.y; o.z = p.z; o.fx = o.fz = 0; o.L = o.W = r; o.vx = vel ? vel.x : 0; o.vz = vel ? vel.z : 0; o.quem = quem; o.ref = ref; o.massa = 80;
  return o;
}

/* Quem, da lista, está na faixa do caminhão em `u` da rota `R`, deslocado `lado` m para a direita da faixa,
   até `ate` m adiante do para-choque. Devolve o mais apertado (o menor `limite`) em `out`:
   { m: lataria a lataria pela rota (≤ 0 é encostado), vo: a velocidade dele pela rota, w: onde ele está de lado, deLado: a meia largura
   dele de lado, lim: a velocidade em que ainda se para (0 encostado: nunca negativa, que era andar de ré) } ou null */
export function naFaixa(R, u, lado, ate, lista, n, v, out) {
  const N = R.length / 7, i0 = Math.max(0, Math.floor(u / PASSO_DA_ROTA)), iN = Math.min(N - 2, Math.ceil((u + FRENTE + ate + 8) / PASSO_DA_ROTA));
  if (iN <= i0) return null;
  const ox = R[i0 * 7], oz = R[i0 * 7 + 2], raio = ate + FRENTE + 12;
  let melhor = Infinity, achou = false;
  for (let k = 0; k < n; k++) {
    const c = lista[k];
    if ((c.x - ox) ** 2 + (c.z - oz) ** 2 > raio * raio) continue;
    /* o ponto da rota mais perto dele, a partir de um pouco atrás do caminhão */
    let j = -1, d2 = Infinity;
    for (let i = Math.max(0, i0 - 3); i <= iN; i++) { const e = (R[i * 7] - c.x) ** 2 + (R[i * 7 + 2] - c.z) ** 2; if (e < d2) { d2 = e; j = i; } }
    if (d2 > 100 || Math.abs(c.y - R[j * 7 + 1]) > CAMINHAO.ALTURA) continue;   // a altura da faixa LÁ, que na ladeira não é a daqui
    if (j >= N - 1) j = N - 2;
    const ax = R[j * 7], az = R[j * 7 + 2], tx0 = R[j * 7 + 7] - ax, tz0 = R[j * 7 + 9] - az, tl = Math.hypot(tx0, tz0) || 1, tx = tx0 / tl, tz = tz0 / tl;
    const dx = c.x - ax, dz = c.z - az, ao = j * PASSO_DA_ROTA + dx * tx + dz * tz, w = dx * -tz + dz * tx;
    /* o que ele ocupa pela rota e de lado, no giro dele */
    const cs = Math.abs(c.fx * tx + c.fz * tz), sn = Math.abs(c.fx * tz - c.fz * tx), semGiro = !c.fx && !c.fz;
    const pelaRota = semGiro ? c.L : cs * c.L + sn * c.W, deLado = semGiro ? c.W : sn * c.L + cs * c.W;
    if (Math.abs(w - lado) >= MEIA + deLado + CAMINHAO.MARGEM) continue;
    const m = ao - pelaRota - (u + FRENTE);
    if (m < -(FRENTE + TRAS) || m > ate) continue;             // ao lado ou atrás dele: não é da frente
    const vo = c.vx * tx + c.vz * tz, lim = m <= 0 ? -1 : limite(m, vo, v);
    if (lim < melhor) { melhor = lim; achou = true; out.m = m; out.vo = vo; out.w = w; out.deLado = deLado; out.lim = Math.max(0, lim); out.quem = c.quem; out.ref = c.ref; out.massa = c.massa; out.L = c.L; }
  }
  return achou ? out : null;
}

/* A BATIDA dos dois lados. O corpo do caminhão no cannon é cinemático: empurra o outro como se tivesse massa
   infinita, e o caminhão não sentia nada. Aqui ele devolve o que deu: a velocidade que o carro da frente GANHOU
   de um quadro para o outro colado nele (o que o motor de um carro dá num quadro não passa de 0,2 m/s), vezes a
   razão das massas, sai da dele (conservação do momento). Quem está a pé é empurrado pelo `empurrar` de
   js/eventos.js e leva o dano do atropelamento (js/atropelar.js), um golpe a cada BATIDA_S.
   `memo`: Map quem → { t, vo } do último quadro em que ele estava na frente. Devolve a velocidade nova */
export function bater(v, d, agora, memo, ferir) {
  if (!d) return v;
  const k = memo.get(d.ref);
  if (d.quem === 'pe') {
    const junta = v - d.vo;
    if (d.m > 0.25 || junta < 0.3 || (k && agora - k.t < CAMINHAO.BATIDA_S)) return v;
    memo.set(d.ref, { t: agora, vo: d.vo });
    const dano = danoDoAtropelo(junta * 3.6);
    if (dano > 0) ferir(Math.min(dano, ATROPELO.MATA), d);
    return v;
  }
  memo.set(d.ref, { t: agora, vo: d.vo });
  if (!k || agora - k.t > 0.1 || d.m > 1) return v;
  const ganhou = d.vo - k.vo;
  return ganhou > 0.5 ? Math.max(0, v - ganhou * d.massa / CAMINHAO.MASSA) : v;
}
export const MEDIDAS_DO_CAMINHAO = Object.freeze({ FRENTE, TRAS, MEIA });
