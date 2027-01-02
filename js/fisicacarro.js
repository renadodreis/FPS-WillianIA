//# allFunctionsCalledOnLoad
/* ================================================================
   A FÍSICA DE QUEM DIRIGE.

   O RaycastVehicle do cannon-es anda sobre trilho: cancela 80 % da velocidade
   lateral por passo até um teto de 2,2 g, freia a 2,8 g, arranca a 2,5 g e, com
   `rollInfluence` 0,01, a carroceria não inclina. Medido em test/fisica-carro.

   Aqui o carro com motorista troca só a conta do pneu, da mola e do motor:

     MOLA    amortecedor de verdade (o de fábrica é duro na volta e na ida),
             batente no fim do curso e barra estabilizadora por eixo.
     PNEU    força pelo DESLIZE (ângulo de deriva e giro em falso juntos, num
             círculo só), que sobe até o pico e cai devagar para o valor de quem
             escorrega; carga maior rende um pouco menos. É daí que sai tudo o
             que se sente: a frente que lava, a traseira que solta e volta.
     MOTOR   potência por quilo, marchas com corte na troca, freio-motor.
     PESO    a força entra na altura do centro de rolagem (`rola`), e o corpo
             inclina, mergulha e senta porque a mola cede, não por animação.

   Carro SEM motorista (parado, solto, de outro jogador) segue na conta do
   cannon-es, sem mudar nada: é a que o servidor confere no carro solto.

   Corpo de carro tem massa de jogo (280–680 kg); por isso potência é por quilo.
   Nada aqui usa `Math.random`, e nada aloca por passo.
   ================================================================ */
import * as CANNON from 'cannon-es';
import { PISOS, MOLHADO, ondulacao } from './pisos.js';
import { pecaDe } from './pecas.js';

const G = 9.82, V0 = 3;                 // abaixo de V0 m/s o deslize se mede contra V0
const PICO_X = 0.12, PICO_Y = 0.14;     // deslize no pico: 12 % de giro em falso; 8° de deriva
const SUB = 8;                          // o giro da roda é mais rápido que o passo de 1/60
const RODA_M = 0.03;                    // massa de cada roda, em fração do carro
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* força do pneu por deslize normalizado: 0 → 1 no pico → `s` escorregando */
export const curva = (r, s) => (r < 1 ? r * (2 - r) : s + (1 - s) / (1 + 0.6 * (r - 1) * (r - 1)));

/* PERSONALIDADE. `potencia` W/kg já na roda; `marchas` = km/h em que cada uma
   corta. `pneu` [asfalto, solto] multiplica o atrito do piso; `freio` em g,
   `frente` = parte do freio no eixo da frente; `tracao` = parte do motor atrás.
   `rola`/`arfa`: fração da altura do centro de massa que inclina a carroceria.
   [LASTRO] ESPORTIVO: o modelo é um Mazda RX-7; 255 cv para ~1 290 kg dá
   146 W/kg no motor e ~124 na roda, 0–100 km/h na casa dos 5 s, e segura perto
   de 1 g. Mola em 1,6 Hz (OptimumG, Springs & Dampers 1: carro de passeio
   0,5–1,5 Hz, sedã de corrida 1,5–2,0) e 2–3°/g de rolagem (parte 2: sedã de
   corrida 1,0–1,8°/g; de rua, mais).
   [INFERÊNCIA] BUGGY (o modelo é um sedã americano dos anos 80) mole, macio e
   de traseira solta; CAMINHÃO de rali 6×6 (o militar de
   verdade tem ~16 W/kg e levaria um minuto para chegar a 80). As velocidades
   máximas são as de sempre: são elas que o mapa e o servidor conhecem. */
export const PERFIS = {
  'BUGGY': { potencia: 78, marchas: [21, 38, 56, 76], re: 24, troca: 0.26, pneu: [1.0, 1.7], freio: 0.85, frente: 0.6, abs: false, patina: 1.8,
    tracao: 0.85, rola: 0.55, arfa: 0.9, barra: [2.6, 1.6], ida: 0.30, volta: 0.42, motorFreio: 0.9, giro: 3.2, pendulo: 1.5, motor: 'normal' },
  'ESPORTIVO GT': { potencia: 124, marchas: [38, 60, 82, 103, 124], re: 32, troca: 0.11, pneu: [1.2, 0.98], freio: 1.08, frente: 0.62, abs: true, patina: 1.5,
    tracao: 0.68, rola: 0.5, arfa: 0.75, barra: [8, 6.5], ida: 0.34, volta: 0.5, motorFreio: 1.1, giro: 3.6, pendulo: 1.3, motor: 'sport' },
  'CAMINHÃO MILITAR': { potencia: 58, marchas: [15, 28, 45, 65, 88], re: 18, troca: 0.42, pneu: [0.86, 1.5], freio: 0.7, frente: 0.55, abs: false, patina: 1.6,
    tracao: 0.6, rola: 1.35, arfa: 1.5, barra: [3.4, 2.6], ida: 0.32, volta: 0.42, motorFreio: 1.3, giro: 1.5, pendulo: 1.3, motor: 'truck' },
};

export function criarDinamica(v, { pisoEm = () => PISOS.terra, molhado = () => 0, aoTrocar = null } = {}) {
  const P = PERFIS[v.cfg.name], b = v.chassisBody, W = v.vehicle.wheelInfos, m = b.mass;
  const fabrica = v.vehicle.updateVehicle.bind(v.vehicle);
  const k = v.cfg.suspStiff, raiz = Math.sqrt(k);
  const vmax = v.cfg.maxKmh / 3.6;
  /* mola de cada eixo na medida do peso que ele carrega: o carro fica reto */
  const xf = v.cfg.wheelsVis[0][0], xt = -v.cfg.wheelsVis[2][0], kEixo = [2 * k * xt / (xf + xt), 2 * k * xf / (xf + xt)];
  const roda = W.map((w, i) => ({ w: 0, atras: i > 1, comp: 0, antes: -1, N: 0, sx: 0, sy: 0, r: 0, fx: 0, fy: 0,
    piso: PISOS.terra, fwd: new CANNON.Vec3(), lado: new CANNON.Vec3(), vx: 0, vy: 0, chao: false }));
  /* o que o motorista pede; quem escreve é js/car.js */
  const cmd = { gas: 0, freio: 0, mao: false, re: false };
  const tele = {
    marcha: 1, rpm: 0.15, trocando: 0, gas: 0, freio: 0, deslize: 0, giraEmFalso: 0, solto: 0, chao: 0, rodas: roda,
    ax: 0, ay: 0, az: 0, piso: PISOS.terra, batente: 0, pouso: 0, batida: 0, trocou: 0, vf: 0, vl: 0, deriva: 0, desvirou: 0,
  };
  const F = new CANNON.Vec3(), R = new CANNON.Vec3(), L = new CANNON.Vec3(), VP = new CANNON.Vec3(), va = new CANNON.Vec3(), eixo = new CANNON.Vec3();
  let noAr = 0, dirigido = false, embreagem = 0;

  /* força do motor por quilo, no chão, na marcha engatada */
  function motor(dt, vRoda) {
    const M = P.marchas, topo = (cmd.re ? P.re : M[tele.marcha - 1]) / 3.6;
    const x = Math.abs(vRoda) / topo;
    if (tele.trocando > 0) tele.trocando = Math.max(0, tele.trocando - dt);
    else if (!cmd.re && tele.chao >= 2) {
      // quem manda trocar é a velocidade do CARRO: patinando, a roda enganava a caixa
      const kmh = Math.abs(tele.vf) * 3.6;
      if (kmh > M[tele.marcha - 1] * 0.95 && tele.marcha < M.length && cmd.gas > 0) trocar(tele.marcha + 1);
      else if (tele.marcha > 1 && kmh < M[tele.marcha - 2] * (cmd.gas > 0.8 ? 0.8 : 0.62)) trocar(tele.marcha - 1);
    }
    // rotação 0..1: abaixo do ponto da embreagem ela patina e o motor não morre
    const alvo = Math.max(0.16 + 0.3 * cmd.gas * (x < 0.45 ? 1 : 0), Math.min(1.04, x));
    const solto = tele.trocando > 0 || cmd.mao;
    const livre = solto ? (cmd.mao ? 0.16 + 0.84 * cmd.gas : x * 0.8) : alvo;
    tele.rpm += (livre - tele.rpm) * (1 - Math.exp(-dt * (solto ? 9 : 22)));
    embreagem = solto ? 0 : 1;
    if (solto) return 0;
    if (cmd.gas > 0 && !v.semMotor && !v.afogado) {
      // o torque cheio vem no meio da faixa; no corte ele some
      const giro = clamp(x, 0, 1.1), torque = giro > 1 ? Math.max(0, 1 - (giro - 1) * 14) : 0.86 + 0.34 * Math.sin(Math.PI * Math.min(1, 0.25 + giro * 0.62));
      const fim = clamp((vmax - Math.abs(tele.vf)) / 1.2, 0, 1);
      return (cmd.re ? -1 : 1) * cmd.gas * fim * torque * P.potencia / topo * (v.potencia ?? 1);
    }
    return -Math.sign(vRoda) * Math.min(1, Math.abs(vRoda) / 2) * P.motorFreio * (0.4 + 0.6 * Math.min(1, x));
  }
  function trocar(n) {
    const sobe = n > tele.marcha;
    tele.marcha = n; tele.trocando = P.troca;
    if (aoTrocar) aoTrocar(sobe);
  }

  function molas(dt) {
    let chao = 0, batente = 0, pior = 0;
    for (let i = 0; i < 4; i++) {
      const w = W[i], q = roda[i];
      v.vehicle.updateWheelTransform(i);
      v.vehicle.castRay(w);
      q.chao = !!w.raycastResult.body;
      if (!q.chao) { q.N = 0; q.comp = 0; q.antes = -1; w.suspensionForce = 0; continue; }
      chao++;
      const h = w.raycastResult.hitPointWorld;
      const corpo = w.raycastResult.body, duro = !(corpo.shapes[0] instanceof CANNON.Heightfield) || !!(corpo.userData && corpo.userData.duro);   // a pedra baixa também é heightfield
      const piso = pisoEm(h.x, h.z);
      q.piso = duro && piso.nome !== 'asfalto' ? PISOS.pedra : piso;      // ponte e laje são corpos, não relevo
      const alto = q.piso.aspero * ondulacao(h.x, h.z);
      w.suspensionLength = clamp(w.suspensionLength - alto, w.suspensionRestLength - w.maxSuspensionTravel, w.suspensionRestLength + w.maxSuspensionTravel);
      q.comp = w.suspensionRestLength - w.suspensionLength;
    }
    for (let i = 0; i < 4; i++) {
      const w = W[i], q = roda[i];
      if (!q.chao) continue;
      const par = roda[i ^ 1];
      if (q.antes < 0) { pior = Math.max(pior, -w.suspensionRelativeVelocity); q.antes = q.comp - clamp(-w.suspensionRelativeVelocity * dt, 0, 0.12); }
      const vel = clamp((q.comp - q.antes) / dt, -8, 12);
      q.antes = q.comp;
      let f = kEixo[q.atras ? 1 : 0] * q.comp + raiz * (vel > 0 ? P.ida : P.volta) * vel;
      if (vel > 2.5) f += raiz * 1.6 * (vel - 2.5);               // queda: o amortecedor endurece o curso inteiro
      const sobra = q.comp - w.maxSuspensionTravel * 0.74;       // batente de borracha
      /* a borracha engole a pancada: dura e amortecida na descida, e na volta quase
         não devolve. Elástica, o carro caía de 4,7 m e quicava a 2,7 */
      if (sobra > 0) {
        const f0 = k * 60 * sobra * sobra / 0.08;
        f += vel > 0 ? f0 + raiz * 1.2 * vel : f0 * 0.15 + raiz * 0.9 * vel;
        batente = Math.max(batente, sobra);
      }
      f += P.barra[q.atras ? 1 : 0] * (q.comp - par.comp);       // barra estabilizadora
      q.N = clamp(f * w.clippedInvContactDotSuspension, 0, 60) * m;
      w.suspensionForce = q.N;
      w.raycastResult.hitNormalWorld.scale(q.N * dt, F);
      w.raycastResult.hitPointWorld.vsub(b.position, R);
      b.applyImpulse(F, R);
    }
    tele.pouso = chao >= 2 && noAr > 0.18 ? Math.max(tele.pouso, pior) : tele.pouso;
    noAr = chao ? 0 : noAr + dt;
    tele.chao = chao; tele.batente = batente; tele.noAr = noAr;
  }

  function pneus(dt) {
    const N0 = m * G / 4, molha = molhado();
    let vRoda = 0, peso = 0, soltas = 0;
    for (let i = 0; i < 4; i++) {
      const w = W[i], q = roda[i], t = q.atras ? P.tracao : 1 - P.tracao;
      /* quem diz a rotação ao motor é a roda que carrega: a que ficou sem peso (o bico num canteiro) dispara, e a média das
         quatro punha o motor no corte: as do chão não recebiam força, e o carro não saía nem de ré */
      const leva = t * Math.min(1, q.N / (N0 * 0.25));
      vRoda += q.w * w.radius * leva; peso += leva; soltas += q.w * w.radius * t;
      if (!q.chao) continue;
      const n = w.raycastResult.hitNormalWorld;
      w.worldTransform.vectorToWorldFrame(eixo.set(0, 0, 1), q.lado);
      q.lado.vsub(n.scale(q.lado.dot(n), F), q.lado); q.lado.normalize();
      n.cross(q.lado, q.fwd); q.fwd.normalize();
      b.getVelocityAtWorldPoint(w.raycastResult.hitPointWorld, VP);
      q.vx = VP.dot(q.fwd); q.vy = VP.dot(q.lado);
    }
    const giro = peso > 0.02 ? vRoda / peso : soltas / 2;   // no ar, a média das quatro
    const am = motor(dt, giro) * m;
    let desl = 0, falso = 0, solto = 0, somaN = 0;
    for (const q of roda) somaN += q.N;
    for (let i = 0; i < 4; i++) {
      const w = W[i], q = roda[i], r = w.radius;
      const t = (q.atras ? P.tracao : 1 - P.tracao) / 2;
      let motriz = am * t;
      const parte = (q.atras ? 1 - P.frente : P.frente) / 2;
      let freio = cmd.freio * P.freio * G * m * parte;
      if (cmd.mao && q.atras) { freio = 1.4 * G * m / 2; motriz = 0; }
      const inercia = RODA_M * m * (embreagem && t ? P.giro : 1);   // o motor pesa junto com a roda engatada
      if (!q.chao) {
        const acel = (motriz - Math.sign(q.w) * Math.min(freio + 0.02 * m, Math.abs(q.w) * r * inercia / dt)) / (inercia * r);
        q.w = clamp(q.w + acel * dt, -vmax * 1.5 / r, vmax * 1.5 / r);
        q.r = q.sx = q.sy = q.fx = q.fy = 0;
        w.rotation -= q.w * dt; w.deltaRotation = 0;
        continue;
      }
      const s = q.piso, loose = s.pico < 0.78, cede = s.cede;
      const mu = s.pico * P.pneu[loose ? 1 : 0] * (loose ? pecaDe(v, 'pneu') : 1) * (1 - 0.13 * clamp(q.N / N0 - 1, -1, 1.6)) * (1 - (1 - MOLHADO) * molha);
      const cai = s.desliza / s.pico, teto = mu * q.N;
      const base = Math.max(Math.abs(q.vx), V0), sy = q.vy / base / (PICO_Y * cede);
      freio += s.rola * q.N;
      let fx = 0, fy = 0, ultimo = 0;
      const h = dt / SUB;
      for (let j = 0; j < SUB; j++) {
        const sx = (q.w * r - q.vx) / base / (PICO_X * cede), rho = Math.hypot(sx, sy);
        const f = rho > 1e-5 ? teto * curva(rho, cai) / rho : teto * 2;
        const px = f * sx, py = -f * sy;
        fx += px; fy += py; ultimo = rho;
        // ABS: no pico, solta; sem ele a roda trava e o carro segue reto
        const segura = P.abs && !(cmd.mao && q.atras) && sx < -1.05 && Math.abs(q.vx) > 2 ? 0.15 : 1;
        // o pé alivia quando a roda dispara: `patina` é até onde ele deixa ir
        const pe = motriz * sx > 0 && Math.abs(sx) > P.patina ? 0.35 : 1;
        const livre = q.w + (motriz * pe - px) / (inercia * r) * h;
        const para = freio * segura / (inercia * r) * h;
        q.w = Math.abs(livre) <= para ? 0 : livre - Math.sign(livre) * para;
        q.w = clamp(q.w, -vmax * 1.6 / r, vmax * 1.6 / r);
      }
      fx /= SUB; fy /= SUB;
      // parado, o pneu não empurra para o outro lado: no máximo zera o que há
      const meu = m * q.N / (somaN || 1), limY = meu * Math.abs(q.vy) / dt;
      if (Math.abs(fy) > limY) fy = Math.sign(fy) * limY;
      q.sx = (q.w * r - q.vx) / base; q.sy = q.vy / base; q.r = ultimo; q.fx = fx; q.fy = fy;
      desl = Math.max(desl, Math.min(3, ultimo) * Math.min(1, q.N / (N0 * 0.5)));
      falso = Math.max(falso, Math.abs(q.w * r - q.vx)); solto = Math.max(solto, s.solto);
      w.rotation -= q.w * dt; w.deltaRotation = 0; w.sliding = ultimo > 1;
      w.skidInfo = ultimo > 1 ? 1 / ultimo : 1;
      /* a força entra no chão, com a altura ao centro de massa multiplicada pelo
         centro de rolagem de cada eixo: é o que inclina e mergulha */
      w.raycastResult.hitPointWorld.vsub(b.position, R);
      b.vectorToLocalFrame(R, L);
      const y = L.y;
      q.fwd.scale(fx * dt, F); L.y = y * P.arfa; b.vectorToWorldFrame(L, R); b.applyImpulse(F, R);
      L.y = y * P.rola; b.vectorToWorldFrame(L, R); q.lado.scale(fy * dt, F); b.applyImpulse(F, R);
    }
    tele.deslize = desl; tele.giraEmFalso = falso; tele.solto = solto;
    tele.piso = roda[2].chao ? roda[2].piso : roda[3].piso;
  }

  /* cada roda tira a sua parte da velocidade, no plano do chão, até o atrito dela */
  function segurar(dt) {
    let somaN = 0;
    for (const q of roda) somaN += q.N;
    /* roda que encosta sem carregar peso (o carro subindo: um tranco, uma explosão, o quique) não segura nada, e a parte
       de cada uma é q.N/somaN: com as quatro em zero era 0/0, o impulso saía NaN e o carro sumia do mundo */
    if (!(somaN > 0)) return;
    for (let i = 0; i < 4; i++) {
      const w = W[i], q = roda[i];
      if (!q.chao) continue;
      const n = w.raycastResult.hitNormalWorld;
      b.getVelocityAtWorldPoint(w.raycastResult.hitPointWorld, VP);
      VP.vsub(n.scale(VP.dot(n), F), VP);
      const vel = VP.length(), imp = Math.min(vel * 0.9 * m * q.N / somaN, q.piso.pico * q.N * dt);
      if (vel < 1e-6) continue;
      w.raycastResult.hitPointWorld.vsub(b.position, R);
      b.applyImpulse(VP.scale(-imp / vel, F), R);
    }
  }

  /* NO AR e deitando: um carro de verdade capota aqui, e o jogador não tem como
     desvirar. No ar ele perde giro e volta devagar à horizontal; com roda no chão
     nada age até 28° de inclinação em relação ao piso. É ajuda de jogo, escrita
     como tal: não mexe em posição nem em velocidade, só no giro de arfar e tombar. */
  function aprumo(dt) {
    b.vectorToWorldFrame(eixo.set(0, 1, 0), R);
    if (tele.chao) {
      L.set(0, 0, 0);
      for (let i = 0; i < 4; i++) if (roda[i].chao) L.vadd(W[i].raycastResult.hitNormalWorld, L);
      L.normalize();
    } else L.set(0, 1, 0);
    const cos = clamp(R.dot(L), -1, 1), ang = Math.acos(cos), livre = tele.chao >= 3 ? 0.5 : tele.chao ? 0.3 : 0.06;
    const w = b.angularVelocity, sobe = w.dot(R);
    if (!tele.chao || ang > livre) {
      const some = 1 - Math.exp(-dt * (tele.chao ? 4 : 2.6));       // o giro em torno do eixo vertical fica
      R.scale(sobe, F); w.vsub(F, F); w.x -= F.x * some; w.y -= F.y * some; w.z -= F.z * some;
    }
    /* A DERRAPAGEM VOLTA: com o freio de mão solto, o giro que ainda ABRE o ângulo
       morre a partir de ~20° de deriva. Sem isto todo cavalo de pau virava pião:
       o contra-esterço de um polegar chega 0,2 s tarde. Puxado, gira à vontade. */
    const d = tele.deriva, abre = tele.chao >= 2 && !cmd.mao && Math.abs(tele.vf) > 2 ? sobe * d : 0;
    if (abre > 0) {
      const some = sobe * (1 - Math.exp(-dt * 9 * clamp((Math.abs(d) - 0.35) / 0.35, 0, 1)));
      w.x -= R.x * some; w.y -= R.y * some; w.z -= R.z * some;
    }
    /* O PÊNDULO. O carro não gira mais depressa do que o piso deixa a trajetória
       dobrar (µg/v): é a conta de um controle de estabilidade, com folga por carro
       ([INFERÊNCIA] a folga foi medida aqui, não tirada de tabela). Tecla e polegar são tudo
       ou nada, e cada correção virava o balanço seguinte: 1,2 rad/s para cá, 1,7
       para lá, e o esportivo saía da estrada na primeira curva. Freio de mão solta. */
    const vel = Math.abs(tele.vf);
    if (tele.chao >= 2 && !cmd.mao && vel > 6) {
      const giro = b.angularVelocity.dot(R), sobra = Math.abs(giro) - P.pendulo * tele.piso.pico * G / vel;
      if (sobra > 0) {
        const some = Math.sign(giro) * sobra * (1 - Math.exp(-dt * 14));
        w.x -= R.x * some; w.y -= R.y * some; w.z -= R.z * some;
      }
    }
    if (ang > livre) {
      R.cross(L, F);
      if (F.length() < 1e-3) b.vectorToWorldFrame(F.set(1, 0, 0), F);
      F.normalize();
      const a = Math.min(ang - livre, 0.8) * (tele.chao ? 26 : 9) * dt;
      w.x += F.x * a; w.y += F.y * a; w.z += F.z * a;
    }
  }

  /* VIRADO, DESVIRA. De lado ou de rodas para cima, parado, com o motorista dentro: 1,5 s depois
     o carro volta de pé no mesmo lugar e no mesmo rumo, meio metro acima (cai nas rodas). Antes não
     havia saída: o jogador descia e ia a pé. [INFERÊNCIA, sem lastro conferido nesta rodada] jogos
     de veículo arcade endireitam o carro capotado; 1,5 s e o limiar de ~70° (o "em pé" passa de
     0,35) são escolha daqui, pelo aceite do dono (≤ 2 s). */
  const DESVIRA_S = 1.5, DESVIRA_EM_PE = 0.35, DESVIRA_PARADO = 2;
  let virado = 0;
  function desvirar(dt) {
    b.vectorToWorldFrame(eixo.set(0, 1, 0), R);
    if (R.y > DESVIRA_EM_PE || b.velocity.length() > DESVIRA_PARADO || b.angularVelocity.length() > DESVIRA_PARADO) { virado = 0; return; }
    virado += dt;
    if (virado < DESVIRA_S) return;
    virado = 0;
    b.vectorToWorldFrame(eixo.set(1, 0, 0), F);
    b.quaternion.setFromAxisAngle(eixo.set(0, 1, 0), Math.atan2(-F.z, F.x));   // o rumo do nariz, nivelado
    b.position.y += 0.5;
    b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
    tele.desvirou++;
  }
  /* DE BARRIGA NUM DEGRAU, SAI. Canteiro, mureta baixa, pedra: com o casco apoiado as rodas quase não carregam e nem a ré tira.
     Pedal fundo, quase parado e casco apoiado em algo por meio segundo: um empurrão no rumo do pedal, que cresce até
     vencer o atrito do casco (0,3 g no pior caso) e acaba quando ele anda. Ajuda de jogo, como o `desvirar`; parede não é apoio. */
  const BARRIGA_S = 0.5, BARRIGA_MS = 2, BARRIGA_A = 5;
  let apoiado = 9, preso = 0;
  function desencalhar(dt) {
    apoiado += dt;
    if (cmd.gas < 0.3 || v.semMotor || v.afogado || Math.hypot(b.velocity.x, b.velocity.z) > BARRIGA_MS) { preso = 0; return; }
    for (const c of v.vehicle.world.contacts) if ((c.bi === b || c.bj === b) && Math.abs(c.ni.y) > 0.7 && c.enabled) { apoiado = 0; break; }
    if (apoiado > 0.2) { preso = 0; return; }      // o apoio pisca: o casco quica uns milímetros
    preso += dt;
    if (preso < BARRIGA_S) return;
    b.vectorToWorldFrame(eixo.set(cmd.re ? -1 : 1, 0, 0), F); F.y = 0; F.normalize();
    const a = BARRIGA_A * Math.min(1, (preso - BARRIGA_S) / 0.5) * dt;
    b.velocity.x += F.x * a; b.velocity.z += F.z * a;
  }
  function passo(dt) {
    if (!dirigido) { fabrica(dt); return; }
    desvirar(dt); desencalhar(dt);
    b.vectorToWorldFrame(eixo.set(1, 0, 0), F); tele.vf = b.velocity.dot(F);
    b.vectorToWorldFrame(eixo.set(0, 0, 1), F); tele.vl = b.velocity.dot(F);
    tele.deriva = Math.hypot(tele.vf, tele.vl) > 3 ? Math.atan2(tele.vl, Math.abs(tele.vf)) : 0;
    tele.gas = cmd.gas; tele.freio = cmd.freio;
    /* aceleração SENTIDA no banco, do passo anterior, no espaço do carro */
    b.velocity.vsub(va, F); va.copy(b.velocity);
    b.vectorToLocalFrame(F, L);
    tele.ax = L.x / dt; tele.ay = L.y / dt; tele.az = L.z / dt;
    molas(dt);
    aprumo(dt);
    /* parado sem pedal: a conta do deslize deixaria o carro escorrer na ladeira
       (força proporcional à velocidade); aqui ele fica, como quem segura no freio */
    if (Math.hypot(b.velocity.x, b.velocity.z) < 0.6 && !cmd.gas && tele.chao >= 3) {
      segurar(dt);
      for (const q of roda) { q.w = 0; q.r = q.sx = q.sy = q.fx = q.fy = 0; }
      motor(dt, 0);
      tele.deslize = tele.giraEmFalso = 0;
      return;
    }
    pneus(dt);
  }
  v.vehicle.updateVehicle = passo;

  return {
    cmd, tele, perfil: P,
    get dirigido() { return dirigido; },
    /* assumir e largar: as rodas saem na rotação do chão, sem tranco */
    set dirigido(s) {
      if (s === dirigido) return;
      dirigido = s;
      b.angularDamping = s ? 0.22 : 0.42;
      b.vectorToWorldFrame(eixo.set(1, 0, 0), F);
      const vf = b.velocity.dot(F);
      va.copy(b.velocity);
      roda.forEach((q, i) => { q.w = vf / W[i].radius; q.antes = -1; q.r = 0; });
      cmd.gas = cmd.freio = 0; cmd.mao = cmd.re = false;
      tele.marcha = 1 + P.marchas.findIndex(x => Math.abs(vf) * 3.6 < x * 0.95 || x === P.marchas[P.marchas.length - 1]);
      tele.trocando = 0; tele.pouso = 0; tele.deslize = tele.giraEmFalso = 0;
      if (!s) for (const w of W) w.brake = 0;
    },
  };
}

/* O ATRITO DA LATARIA. O cannon-es limita o atrito de contato a µ·m·g, uma FORÇA, e o
   solver o aplica como IMPULSO do passo: 60 vezes demais, e sem olhar o quanto se
   aperta. Encostar de leve num muro freava o carro a 15 g por ponto de contato. Aqui, só
   para corpo de `latarias`, o teto é o de Coulomb: µ vezes o impulso contra a parede (o
   da chegada ou o que ela fez no passo anterior, o maior), dividido pelos contatos. */
const _n = new CANNON.Vec3(), _a = new CANNON.Vec3(), _b = new CANNON.Vec3();

/* A EMENDA DO GUARDA-CORPO. A barra é feita de caixas de 6 m, uma encostada na outra, e
   cada uma tem duas pontas que ninguém vê. Deslizando, o carro afunda uns centímetros e o
   bico achava a ponta da peça SEGUINTE: em 17 % das raspadas ele parava seco no meio da
   barra lisa. Quem já encosta numa peça não bate na ponta da vizinha; a ponta de verdade,
   onde a barra começa, continua lá. */
const comprida = o => o.userData && o.userData.sourceId === 'pista' && o.shapes[0].halfExtents && o.shapes[0].halfExtents.x > 1;
const naPonta = (c, o) => { o.quaternion.vmult(CANNON.Vec3.UNIT_X, _a); return Math.abs(_a.dot(c.ni)) > 0.6; };
function semEmendas(contatos, atritos, chave, outro) {
  for (const c of contatos) {
    const eu = chave(c), o = eu && outro(c, eu);
    if (!eu || !comprida(o) || !naPonta(c, o)) continue;
    if (contatos.some(d => { const p = chave(d) === eu && outro(d, eu); return p && p !== o && comprida(p) && !naPonta(d, p); })) {
      c.enabled = false;
      for (const f of atritos) if (f.ri.almostEquals(c.ri) && f.rj.almostEquals(c.rj)) f.enabled = false;
    }
  }
}

export function atritoDaLataria(world, latarias) {
  const fase = world.narrowphase, original = fase.getContacts, conta = new Map(), meus = [];
  const chave = e => (latarias.has(e.bi) ? e.bi : latarias.has(e.bj) ? e.bj : null);
  const outro = (e, eu) => (e.bi === eu ? e.bj : e.bi);
  const ficha = (eu, o, cria) => {
    let m = conta.get(eu); if (!m) { if (!cria) return null; conta.set(eu, m = new Map()); }
    let f = m.get(o); if (!f && cria) m.set(o, f = { n: 0, antes: 0 });
    return f;
  };
  fase.getContacts = function getContacts(p1, p2, w, result, velhos, atritos, pool) {
    for (const m of conta.values()) m.clear();
    // antes que o cannon-es reaproveite os contatos do passo passado. Não por `velhos`: ali
    // também estão os que sobraram de passos bem mais antigos
    for (const c of meus) { const eu = chave(c); if (eu) ficha(eu, outro(c, eu), true).antes += Math.max(0, c.multiplier || 0) * w.dt; }
    original.call(this, p1, p2, w, result, velhos, atritos, pool);
    meus.length = 0; semEmendas(result, atritos, chave, outro);
    for (const c of result) if (chave(c)) { c.multiplier = 0; meus.push(c); }
    for (const f of atritos) { const eu = chave(f); if (eu && f.enabled) ficha(eu, outro(f, eu), true).n += 0.5; }   // duas tangentes por contato
    for (let i = 0; i + 1 < atritos.length; i += 2) {
      const f = atritos[i], g = atritos[i + 1], eu = chave(f);
      if (!eu || !f.enabled) continue;
      f.t.cross(g.t, _n);
      f.bi.angularVelocity.cross(f.ri, _a); _a.vadd(f.bi.velocity, _a);
      f.bj.angularVelocity.cross(f.rj, _b); _b.vadd(f.bj.velocity, _b);
      _a.vsub(_b, _a);
      const k = ficha(eu, outro(f, eu)), massa = 1 / (f.bi.invMass + f.bj.invMass), mu = w.defaultContactMaterial.friction;
      const teto = mu * Math.max(k.antes, massa * Math.abs(_a.dot(_n)), massa * w.gravity.length() * w.dt * Math.abs(_n.y)) / k.n;
      // a 1ª tangente vai para onde ele escorrega: em diagonal as duas somavam 41 % a mais
      _a.vsub(_n.scale(_a.dot(_n), _b), _a);
      if (_a.lengthSquared() > 0.01) { _a.normalize(); f.t.copy(_a); _n.cross(_a, g.t); }
      f.minForce = g.minForce = -teto; f.maxForce = g.maxForce = teto;
    }
  };
}

/* PARA-CHOQUE. O casco começa a 0,5–0,8 m do chão (mais baixo, encalhava na crista do morro), e
   mureta, peitoril e engradado passavam por baixo dele: o buggy estacionava dentro da loja do posto.
   Esta caixa vai do casco até a altura que a roda não sobe (com 0,34 m do chão ela segura de 0,6 m para cima), e só PAREDE a enxerga (`ehParede`): para
   o terreno, a rampa e a ponte ela não existe. Fica 3 cm para dentro do casco, que continua sendo
   quem encosta na parede alta, e não entra na conta da inércia: o carro se dirige igual. */
const PAREDE = 2, PARA_CHOQUE = 4, DO_CHAO = 0.34;
export function porParaChoque(corpo, { half, casco, chao }) {   // casco: o fundo dele; chao: onde a roda pisa (os dois no corpo)
  const h = (casco - chao - DO_CHAO) / 2;
  if (h < 0.03) return;
  const caixa = new CANNON.Box(new CANNON.Vec3(half[0] - 0.03, h, half[2] - 0.03)), I = corpo.inertia.clone(), inv = corpo.invInertia.clone();
  caixa.collisionFilterGroup = PARA_CHOQUE; caixa.collisionFilterMask = PAREDE;
  corpo.addShape(caixa, new CANNON.Vec3(0, casco - h, 0));
  corpo.inertia.copy(I); corpo.invInertia.copy(inv); corpo.updateInertiaWorld(true);
}
export function ehParede(corpo) {
  for (const s of corpo.shapes) s.collisionFilterGroup |= PAREDE;
  return corpo;
}
