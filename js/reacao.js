//# allFunctionsCalledOnLoad
/* ================================================================
   O CORPO SENTE O TIRO.

   Era um número só: qualquer acerto inclinava o tronco para trás, igual na
   cabeça e na canela, viesse de onde viesse. E inclinava também as esferas de
   acerto: a cabeça saía de baixo da mira a cada bala que pegava.

   Agora cada parte tem a sua mola, empurrada na direção da bala:
   · cabeça: chicoteia no pescoço, e o tronco vai um pouco atrás;
   · peito: o tronco cede e TORCE conforme o lado em que pegou; a cabeça atrasa;
   · braço: é jogado, solta a arma por um instante e puxa o ombro;
   · perna: o joelho cede e o quadril cai para aquele lado, com o pé no lugar.

   Isto é DESENHO: mexe na cópia dos ossos que vai para a placa. A pose que
   responde pelo tiro (js/corpos.js, `esferas`) não se mexe, e as molas têm
   batente curto para o corpo desenhado não sair de cima dela.

   Custo: só quem foi atingido há pouco, a menos de PERTO, e no máximo VERBA por
   quadro. Nada aqui aloca nem sorteia. test/reacao-tiro.test.js
   ================================================================ */
export const VERBA = 8, PERTO = 45;
const PESO = { soldado: 1, esqueleto: 1.1, zumbi: 0.9, robo: 0.5, golem: 0.24 };
/* molas: tronco (tomba x, tomba z, torce), cabeça (x, z), braços (x, y, z), joelhos */
const TX = 0, TZ = 1, TY = 2, CX = 3, CZ = 4, BE = 5, BD = 8, JE = 11, JD = 12, N = 13;
const TETO = [0.17, 0.17, 0.4, 0.42, 0.42, 0.95, 0.6, 0.95, 0.8, 0.6, 0.8, 0.13, 0.13];
const W = 17, AMORTECE = 2 * 0.5 * W;             // volta em ~0,35 s, passando um pouco do ponto

export const novaDor = () => ({ a: new Float32Array(N), v: new Float32Array(N), viva: false, parte: 'peito', forca: 0, em: -9 });
export function esquecer(D) { D.a.fill(0); D.v.fill(0); D.viva = false; D.em = -9; }

/* `dx, dz`: rumo da bala no corpo (frente = +z, esquerda = +x); `lado`: braço de
   alavanca do ponto atingido em torno do eixo do corpo, em metros; `r`: do ombro
   ao punho atingido, unitário */
export function empurrar(D, especie, parte, dx, dz, lado, r, dano, agora) {
  const F = Math.min(1.25, 0.4 + dano / 75), f = F * PESO[especie], v = D.v;
  D.viva = true; D.parte = parte; D.forca = F; D.em = agora;
  if (parte === 'cabeca') { v[CX] += 13 * f * dz; v[CZ] -= 13 * f * dx; v[TX] += 3 * f * dz; v[TZ] -= 3 * f * dx; }
  else if (parte === 'bracoE' || parte === 'bracoD') {
    // o giro que leva o PUNHO no rumo da bala, esteja o braço caído ou na arma: r × d
    const i = parte === 'bracoE' ? BE : BD, s = i === BE ? 1 : -1;
    v[i] += 27 * f * r.y * dz; v[i + 1] += 27 * f * (r.z * dx - r.x * dz); v[i + 2] += -27 * f * r.y * dx + 4 * f * s; v[TY] -= 9 * f * s * dz; v[TX] += 1.5 * f * dz; v[TZ] -= 1.5 * f * dx;
  } else if (parte === 'pernaE' || parte === 'pernaD') {
    const e = parte === 'pernaE'; v[e ? JE : JD] += 3.4 * f; v[TX] += 3.4 * f; v[TZ] -= (e ? 3.6 : -3.6) * f;
  } else {
    const k = parte === 'tudo' ? 1.6 : 1;
    v[TX] += 6 * k * f * dz; v[TZ] -= 6 * k * f * dx; v[TY] += Math.max(-10, Math.min(10, 60 * lado)) * f; v[CX] -= 5 * k * f * dz; v[CZ] += 5 * k * f * dx;
    v[BE + 2] += 5 * k * f; v[BD + 2] -= 5 * k * f;
  }
}

/* um quadro das molas. Passo curto: num quadro de 50 ms a mola não estoura */
export function molas(D, dt) {
  const n = Math.min(6, Math.max(1, Math.ceil(dt / 0.012))), h = Math.min(dt, 0.072) / n; let vive = false;
  for (let i = 0; i < N; i++) {
    let a = D.a[i], v = D.v[i];
    if (a === 0 && v === 0) continue;
    for (let k = 0; k < n; k++) {
      v += (-W * W * a - AMORTECE * v) * h; a += v * h;
      if (a > TETO[i]) { a = TETO[i]; if (v > 0) v = 0; } else if (a < -TETO[i]) { a = -TETO[i]; if (v < 0) v = 0; }
    }
    if (Math.abs(a) < 1e-3 && Math.abs(v) < 0.03) a = v = 0; else vive = true;
    D.a[i] = a; D.v[i] = v;
  }
  D.viva = vive;
}

/* aplica as molas a `os` (a cópia dos ossos). `K`: as contas de js/corpos.js */
export function aplicar(D, os, md, O, K) {
  const a = D.a, j = Math.max(0, a[JE]) + Math.max(0, a[JD]);
  if (j > 0.002) K.agachar(os, md, j * md.tam);
  if (a[TX] || a[TZ] || a[TY]) K.girar(os, O.torso, a[TX], a[TY], a[TZ], K.TRONCO);
  if (a[CX] || a[CZ]) K.girar(os, O.cabeca, a[CX], 0, a[CZ], K.CABECA);
  if (a[BE] || a[BE + 1] || a[BE + 2]) K.girar(os, O.bracoE, a[BE], a[BE + 1], a[BE + 2], K.ESQUERDO);
  if (a[BD] || a[BD + 1] || a[BD + 2]) K.girar(os, O.bracoD, a[BD], a[BD + 1], a[BD + 2], K.DIREITO);
}

/* COMO CAI, conforme onde pegou o último tiro. `espera`: quanto fica de pé;
   `dura`: do começo do tombo ao chão; `agacha`: quanto o quadril desce antes, em
   metros; `giro`: quanto roda em torno de si; `desvia`: quanto o tombo puxa para o
   lado da perna atingida */
export const TOMBO = {
  cabeca: { espera: 0.03, dura: 0.5, agacha: 0.26, giro: 0, desvia: 0 },
  peito: { espera: 0.07, dura: 0.6, agacha: 0.14, giro: 0.25, desvia: 0 },
  braco: { espera: 0.1, dura: 0.64, agacha: 0.16, giro: 0.95, desvia: 0 },
  perna: { espera: 0.26, dura: 0.52, agacha: 0.42, giro: 0.2, desvia: 0.5 },
  tudo: { espera: 0, dura: 0.42, agacha: 0.05, giro: 0.5, desvia: 0 },
};
