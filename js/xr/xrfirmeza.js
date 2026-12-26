/* ================================================================
   A FIRMEZA DA ARMA — tremor de mão, dedo no gatilho, peso e coice.

   POR QUÊ. No emulador a mira errava 0 m: alvo parado e mão imóvel. Na mão do
   dono a bala não acertava. Uma mão no ar treme 0,21–0,24° em média (Batmaz &
   Stuerzlinger, "The Effect of Rotational Jitter on 3D Pointing Tasks"), e o
   dedo que afunda levanta o controle ~0,65° no instante do clique (Wolf et
   al., CHI 2020, o "efeito Heisenberg"): 28 cm a 25 m. Uma arma de verdade tem
   3 a 7 kg e filtra as duas coisas; o controle tem 100 g. O Space Pirate
   Trainer descreve o mesmo defeito ("that tiny action actually rotates your
   gun by a tiny bit, sometimes just enough to miss the target").

   O FILTRO é o One-Euro (Casiez, Roussel & Vogel, CHI 2012): parado, corta o
   tremor; em movimento, abre e a arma segue a mão. A velocidade que o abre é a
   do VETOR alisado, não a do módulo: vaivém de tremor se cancela, giro de
   verdade não. O PESO é o mesmo filtro com menos abertura: arma pesada fica no
   máximo ~1° atrás da mão, e só enquanto ela gira.

   O QUE NÃO SE FILTRA: a posição. A palma manda na arma 1:1 (critério B1/B2).
   O tiro sai pela arma DESENHADA, então mira e bala continuam a mesma reta.

   Puro: recebe quaternions no referencial do RIG (o giro artificial é do
   jogo, não da mão, e não pode arrastar a arma).
   ================================================================ */
const G = Math.PI / 180;
export const FIRME = Object.freeze({
  UMA: 1.4, DUAS: 0.75,        // Hz: corte com a mão parada
  ABRE: 0.35,                  // Hz por °/s acima do SOSSEGO, numa arma leve
  SOSSEGO: 4,                  // °/s: o que sobra do tremor na velocidade alisada
  VEL: 2, RUMO: 0.4,           // Hz: alisamento da velocidade, e o da que vale no gatilho
  DEDO: 0.35, DEDO_DUAS: 0.15, DEDO_S: 0.35,   // Hz enquanto o dedo afunda, e por quanto tempo no máximo
  DEDO_MIN: 0.04,              // valor do gatilho que conta como "começou a apertar"
  DEDO_VIRA: 25,               // °/s: isto não é dedo, é o jogador virando a arma
  SALTO: 40,                   // ° num quadro: rastreio voltou ou a mira trocou; não alisa
});
const alfa = (hz, dt) => 1 - Math.exp(-2 * Math.PI * hz * dt);

export function criarFirmeza(THREE) {
  const cru = new THREE.Quaternion(), firme = new THREE.Quaternion(), dq = new THREE.Quaternion();
  const vel = new THREE.Vector3(), rumo = new THREE.Vector3(), w = new THREE.Vector3(), leva = new THREE.Vector3();
  let vivo = false, dedoT = -1, hz = 0;

  const giro = (out, a, b) => {            // rotação de a para b, em graus, no referencial do rig
    dq.copy(a).invert().premultiply(b);
    if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
    const s = Math.hypot(dq.x, dq.y, dq.z);
    return out.set(dq.x, dq.y, dq.z).multiplyScalar(s > 1e-9 ? 2 * Math.atan2(s, dq.w) / s / G : 0);
  };
  function reset() { vivo = false; dedoT = -1; vel.set(0, 0, 0); rumo.set(0, 0, 0); }

  /* escreve em `q` a orientação firme. `gatilho` 0..1; `peso` 1 = leve, 2,5 = bazuca */
  function passo(q, dt, { duas = false, peso = 1, gatilho = 0 } = {}) {
    if (!(dt > 0)) { if (vivo) q.copy(firme); return q; }
    if (!vivo || dt > 0.25 || cru.angleTo(q) / G > FIRME.SALTO) {
      cru.copy(q); firme.copy(q); vel.set(0, 0, 0); rumo.set(0, 0, 0); vivo = true;
      return q;
    }
    giro(w, cru, q).divideScalar(dt);
    cru.copy(q);
    vel.lerp(w, alfa(FIRME.VEL, dt));
    /* O DEDO: do começo do aperto até o tiro, desvio novo é do dedo. A arma
       segue no rumo que já tinha (quem acompanha um alvo continua nele). */
    if (gatilho > FIRME.DEDO_MIN) { if (dedoT < 0) { dedoT = 0; leva.copy(rumo); if (leva.length() < 2) leva.set(0, 0, 0); } else dedoT += dt; } else dedoT = -1;
    const noDedo = dedoT >= 0 && dedoT < FIRME.DEDO_S && vel.length() < FIRME.DEDO_VIRA;
    if (dedoT < 0) rumo.lerp(w, alfa(FIRME.RUMO, dt));
    const parado = duas ? FIRME.DUAS : FIRME.UMA;
    hz = noDedo ? (duas ? FIRME.DEDO_DUAS : FIRME.DEDO)
      : parado + FIRME.ABRE / peso * Math.max(0, vel.length() - FIRME.SOSSEGO);
    if (noDedo && leva.lengthSq() > 0) {
      const a = leva.length() * dt * G;
      firme.premultiply(dq.setFromAxisAngle(w.copy(leva).normalize(), a));
    }
    firme.slerp(q, alfa(hz, dt));
    return q.copy(firme);
  }
  return { passo, reset, estado: () => ({ hz, vel: vel.length(), dedoT }) };
}

/* ================================================================
   COICE E PESO POR ARMA, em VR (índice do arsenal).
     sobe  ° de pico no cano          recua  m de pico para trás (até 3 cm: mais que isso o cabo sai da palma)
     w     1/s: o pico vem em 1/w s, e em 5/w s a arma já voltou
     peso  quanto a arma se atrasa atrás da mão (1 = leve)
   A regra: na cadência da arma, o tiro seguinte sai com menos de 0,3° do
   anterior. No fuzil sobravam 1,74° a cada tiro da rajada, 76 cm a 25 m.
   A cabeça não entra em nada disto. Duas mãos: 60 % de tudo.
   ================================================================ */
export const PEGADA = Object.freeze([
  { sobe: 1.1, recua: 0.012, w: 54, peso: 1.3 },   // fuzil
  { sobe: 7.5, recua: 0.028, w: 13, peso: 1.5 },   // 12 de bomba
  { sobe: 3.6, recua: 0.022, w: 15, peso: 1.8 },   // DMR
  { sobe: 6.0, recua: 0.030, w: 8, peso: 2.5 },    // bazuca
  { sobe: 0.7, recua: 0.008, w: 38, peso: 1.0 },   // plasma
  { sobe: 0, recua: 0, w: 30, peso: 0.6 },         // faca
  { sobe: 3.0, recua: 0.018, w: 23, peso: 1.5 },   // sniper leve
  { sobe: 4.0, recua: 0.022, w: 22, peso: 1.6 },   // 12 automática (240 tiros/min: a mão volta em 1/4 s)
]);
export const DUAS_MAOS = 0.6;

/* mola criticamente amortecida: x(t) = pico · (w t) e^(1 − w t) */
export function criarCoice() {
  let x = 0, v = 0, p = PEGADA[0];
  return {
    tiro(i) { p = PEGADA[i] || PEGADA[0]; v += p.w * Math.E; },
    passo(dt) {                                  // solução exata: não depende do quadro
      const w = p.w, e = Math.exp(-w * dt), c = v + w * x;
      const nx = (x + c * dt) * e;
      v = (v - w * c * dt) * e; x = nx;
      return x;
    },
    reset() { x = v = 0; },
    get k() { return x; },
    get pegada() { return p; },
  };
}
