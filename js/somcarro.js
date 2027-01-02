//# allFunctionsCalledOnLoad
/* ================================================================
   O SOM DE QUEM DIRIGE. Gravações em loop sobre o motor harmônico.

   O motor é a soma das explosões: com `n` por volta, o tom é rpm/60·n. Antes o
   tom saía da VELOCIDADE (parado acelerando não subia, na troca de marcha não
   caía, patinando ficava mudo); agora sai da rotação de js/fisicacarro.js.

     buggy      o modelo é um sedã americano: V8, 4 explosões por volta, galopando
     esportivo  Wankel de dois rotores: 2 por volta, liso, gira a 8 000
     caminhão   6 em linha a diesel: 3 por volta, grave, com turbina

   Camadas de rodagem, derrapagem e vento filtrado: rolagem conforme o piso, pneu cantando (só em piso
   duro; na terra ele raspa), vento com o quadrado da velocidade.

   As vozes nascem na primeira vez que se dirige e ficam mudas depois; nenhum
   quadro cria nó de áudio. Sem AudioContext, tudo é no-op.
   ================================================================ */
const PERFIL = {
  normal: { lenta: 650, corte: 4800, n: 4, harm: [0.85, 1, 0.5, 0.42, 0.26, 0.2, 0.1, 0.08], brilho: 1300, vol: 0.12, ronco: 0.35, escape: 0.05 },
  sport: { lenta: 1000, corte: 8000, n: 2, harm: [0.12, 1, 0.18, 0.72, 0.2, 0.46, 0.14, 0.3, 0.1, 0.18], brilho: 3600, vol: 0.115, ronco: 0.2, escape: 0.07 },
  truck: { lenta: 620, corte: 2700, n: 3, harm: [0.7, 1, 0.8, 0.5, 0.42, 0.3, 0.2, 0.14], brilho: 900, vol: 0.15, ronco: 0.6, escape: 0.06, turbina: 0.02 },
};
export const rotacao = (perfil, rpm) => { const p = PERFIL[perfil] || PERFIL.normal; return p.lenta + (p.corte - p.lenta) * Math.max(0, Math.min(1.05, (rpm - 0.15) / 0.85)); };
export const tomDoMotor = (perfil, rpm) => rotacao(perfil, rpm) / 60 * (PERFIL[perfil] || PERFIL.normal).n;
/* a buzina: duas cornetas afastadas de uma terça (o caminhão, três e graves) */
export const CORNETAS = { normal: [415, 523], sport: [494, 622], truck: [185, 233, 277] };
const PARADO = { rpm: 0.15, gas: 0, deslize: 0, giraEmFalso: 0, chao: 4, piso: { solto: 0, aspero: 0, nome: 'terra' }, vf: 0, trocando: 0 };
/* O SOM NÃO DERRUBA O QUADRO. O navegador LANÇA erro quando um AudioParam recebe NaN, e isto roda dentro do
   tick do jogo: um carro que virou NaN na física (js/fisicacarro.js, `segurar`) parava o jogo INTEIRO aqui.
   Número que não é número fica fora do som; o quadro segue, e o console diz uma vez de onde veio. Não é conserto
   de física: a causa se conserta lá. */
const finito = (T, kmh, chuva) => { const s = T.piso || PARADO.piso; return [kmh, chuva, T.rpm, T.gas, T.deslize, T.giraEmFalso, T.chao, s.solto, s.aspero].every(Number.isFinite); };

export function criarSomCarro({ ctx, saida, ruido, amostras, estalo = () => {}, golpe = () => {} }) {
  let buz = null, V = null, perfil = '', ligado = false, partida = 0, antesGas = 0, avisou = false;
  const agora = () => ctx.currentTime;
  const vai = (p, v, k = 0.05) => p.setTargetAtTime(v, agora(), k);
  const ganho = (v, para) => { const g = ctx.createGain(); g.gain.value = v; g.connect(para); return g; };
  const filtro = (tipo, f, q, para) => { const b = ctx.createBiquadFilter(); b.type = tipo; b.frequency.value = f; b.Q.value = q; b.connect(para); return b; };
  const chiado = (para, vel = 1) => { const s = ctx.createBufferSource(); s.buffer = ruido; s.loop = true; s.playbackRate.value = vel; s.connect(para); s.start(); return s; };
  const osc = (tipo, f, para) => { const o = ctx.createOscillator(); if (tipo) o.type = tipo; o.frequency.value = f; o.connect(para); o.start(); return o; };

  function montar() {
    const tudo = ganho(0, saida), v = { tudo };
    if (amostras) {
      v.motores = {};
      for (const nome of Object.keys(PERFIL)) v.motores[nome] = amostras.camada(nome, tudo);
      v.pneu = amostras.camada('skid', tudo);
      v.piso = amostras.camada('road', tudo);
      v.spray = amostras.camada('spray', tudo);
      v.vento = amostras.camada('wind', tudo);
    }
    // MOTOR: uma onda com os harmônicos do cilindro, outra quase igual por cima (o bloco treme)
    v.mGanho = ganho(0, tudo); v.mPassa = filtro('lowpass', 600, 0.9, v.mGanho);
    v.o1 = osc(null, 30, ganho(0.6, v.mPassa)); v.o2 = osc(null, 30, ganho(0.4, v.mPassa));
    v.sub = osc('sine', 20, v.ronco = ganho(0.3, v.mGanho));
    v.escG = ganho(0, tudo); v.escF = filtro('bandpass', 140, 1, v.escG); chiado(v.escF, 0.7);
    v.turG = ganho(0, tudo); v.tur = osc('sine', 3000, v.turG);
    // PNEU: rolagem, raspada na terra, e o canto no asfalto (dois tons que batem)
    v.rolG = ganho(0, tudo); v.rolF = filtro('bandpass', 500, 0.5, v.rolG); chiado(v.rolF);
    v.rasG = ganho(0, tudo); v.rasF = filtro('bandpass', 1400, 0.7, v.rasG); chiado(v.rasF, 1.3);
    v.canG = ganho(0, tudo); v.canF = filtro('bandpass', 900, 5, v.canG);
    v.can1 = osc('sawtooth', 820, v.canF); v.can2 = osc('sawtooth', 871, v.canF); chiado(ganho(0.8, v.canF), 1.1);
    v.venG = ganho(0, tudo); v.venF = filtro('bandpass', 500, 0.4, v.venG); chiado(v.venF, 0.8);
    return v;
  }
  function afinar(nome) {
    if (V.motores && perfil) V.motores[perfil](0);
    perfil = PERFIL[nome] ? nome : 'normal';
    const h = (PERFIL[nome] || PERFIL.normal).harm, re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1);
    h.forEach((a, i) => { im[i + 1] = a * (i % 3 === 2 ? -1 : 1); re[i + 1] = a * 0.3 * (i % 2 ? 1 : -1); });
    const onda = ctx.createPeriodicWave(re, im);
    V.o1.setPeriodicWave(onda); V.o2.setPeriodicWave(onda);
  }

  return {
    get ligado() { return ligado; },
    /* a chave: o motor de arranque gira 0,45 s e o motor pega com uma acelerada */
    ligar(nome = 'normal', quente = false) {
      V ||= montar();
      if (nome !== perfil) afinar(nome);
      ligado = true; antesGas = 0;
      partida = quente ? null : agora();
      vai(V.tudo.gain, 1, 0.02);
      if (!quente && !amostras?.tocar('starter', V.tudo, 0.29, perfil === 'truck' ? 0.85 : perfil === 'sport' ? 1.13 : 1)) {
        for (let i = 0; i < 4; i++) estalo(0.02 + i * 0.115, 0.1, 0.07, 420, 160);
      }
    },
    desligar() {
      if (!V || !ligado) return;
      ligado = false;
      vai(V.tudo.gain, 0, 0.16); vai(V.o1.frequency, 12, 0.2); vai(V.o2.frequency, 12, 0.2);
    },
    quadro(T = PARADO, kmh = 0, chuva = 0) {
      if (!V || !ligado) return;
      if (!finito(T, kmh, chuva)) {
        if (!avisou) { avisou = true; console.warn('som do carro: a física mandou número inválido, quadro de som pulado', { kmh, rpm: T.rpm, chao: T.chao }); }
        return;
      }
      const P = PERFIL[perfil] || PERFIL.normal, ms = kmh / 3.6, s = T.piso || PARADO.piso, chao = Math.min(1, T.chao / 2);
      // partida: arrasta, pega e assenta na lenta
      const tp = partida === null ? 9 : agora() - partida;
      const rpm = tp < 0.45 ? -0.02 : Math.max(T.rpm, tp < 1.3 ? 0.15 + 0.3 * Math.max(0, 1 - (tp - 0.45) / 0.85) : 0);
      const f = rotacao(perfil, 0.15) * 0.4 / 60 * P.n, tom = rpm < 0 ? f : tomDoMotor(perfil, rpm);
      const gas = T.trocando > 0 ? 0 : T.gas, k = Math.max(0, rpm);
      /* harm[0] é MEIA explosão: a fundamental da onda é metade do tom */
      vai(V.o1.frequency, tom / 2, 0.03); vai(V.o2.frequency, tom / 2 * 1.007, 0.03); vai(V.sub.frequency, tom / 2, 0.04);
      vai(V.mPassa.frequency, (220 + P.brilho * k) * (0.55 + 0.75 * gas), 0.05);
      // A faixa do motor acompanha o giro, inclusive em ponto morto e durante
      // as trocas. A fundamental mais discreta conserva a afinação da física.
      const carga = 0.5 + 0.3 * gas + 0.35 * k;
      const gravado = V.motores && V.motores[perfil](tp < 0.45 ? 0.07 : 0.27 * carga,
        tp < 0.45 ? 0.48 : 0.59 + k * (perfil === 'truck' ? 0.86 : 1.23), 0.05);
      vai(V.mGanho.gain, (gravado ? 0.19 : 1) * (tp < 0.45 ? 0.05 : P.vol * carga), 0.05);
      vai(V.ronco.gain, P.ronco * (1 - 0.5 * k), 0.1);
      vai(V.escF.frequency, 90 + tom * 1.2, 0.05); vai(V.escG.gain, (gravado ? 0.2 : 1) * P.escape * (0.25 + gas * 0.75) * (0.4 + k), 0.06);
      vai(V.tur.frequency, 1800 + 5200 * k, 0.25); vai(V.turG.gain, (P.turbina || 0) * (gravado ? 0.13 : 1) * k * (0.3 + gas), 0.3);
      // soltou o acelerador lá em cima: o escapamento estoura
      if (P.corte > 7000 && antesGas > 0.6 && T.gas < 0.1 && k > 0.6) for (let i = 0; i < 3; i++) estalo(0.05 + i * 0.09 * (1 + (i % 2) * 0.4), 0.05, 0.16, 1500, 200);
      antesGas = T.gas;
      const roda = Math.min(1, ms / 30), solto = Math.max(s.solto, s.aspero * 20);
      vai(V.rolF.frequency, s.solto > 0.5 ? 1500 + ms * 30 : s.solto > 0 ? 340 + ms * 8 : 620 + ms * 14, 0.1);
      // Em água rasa a roda espirra mesmo sem chuva. Em piso solto a
      // água escorre e o ruído de rodagem continua predominando.
      const agua = s.nome === 'agua' ? 1 : chuva * (1 - 0.75 * s.solto);
      const spray = V.spray && V.spray(chao * roda * agua * 0.125, 0.78 + roda * 0.48, 0.12);
      const base = 0.025 + 0.09 * solto + (spray ? 0 : 0.035 * chuva);
      const rolando = V.piso && V.piso(chao * roda * base, 0.65 + roda * 0.71);
      vai(V.rolG.gain, rolando ? 0 : chao * roda * (0.035 + 0.07 * solto), 0.08);
      const duro = s.solto < 0.2 && s.nome !== 'agua', passa = Math.min(1, Math.max(0, T.deslize - 0.85) / 0.9) * Math.min(1, (ms + T.giraEmFalso) / 5) * chao;
      const canto = duro ? passa * (1 - 0.7 * chuva) : 0;
      const cantando = V.pneu && V.pneu(canto * 0.165, 0.82 + roda * 0.29, 0.055);
      vai(V.canG.gain, cantando ? 0 : canto * 0.075, 0.05);
      const nota = 760 + 160 * Math.min(1, ms / 25) - 90 * Math.min(1, T.deslize / 3);
      vai(V.can1.frequency, nota, 0.08); vai(V.can2.frequency, nota * 1.062, 0.08); vai(V.canF.frequency, nota * 1.15, 0.08);
      vai(V.rasG.gain, duro ? 0 : passa * 0.13, 0.06);
      const vento = Math.min(1, (ms / 33) ** 2);
      const ventando = V.vento && V.vento(vento * 0.068, 1.14 + roda * 0.44, 0.22);
      vai(V.venF.frequency, 300 + ms * 22, 0.2); vai(V.venG.gain, ventando ? 0 : 0.09 * vento, 0.2);
    },
    trocou(sobe) { if (ligado) { golpe(perfil === 'truck' ? 70 : 110, 0.07, 0.08); if (perfil === 'truck' && sobe) estalo(0.05, 0.28, 0.07, 5200, 2600); } },
    /* `forca` em m/s perdidos na batida; lata, estrutura e, forte, vidro */
    batida(forca) {
      const k = Math.min(1, forca / 14);
      if (amostras?.tocar('crash', saida, 0.12 + 0.47 * k, 1.2 - 0.3 * k)) return;
      golpe(62, 0.28, 0.25 + 0.5 * k); estalo(0, 0.12 + 0.2 * k, 0.2 + 0.45 * k, 2600, 180);
      if (k > 0.35) { estalo(0.05, 0.3, 0.25 * k, 900, 120); estalo(0.09, 0.25, 0.16 * k, 7000, 3500); }
    },
    pouso(forca) { const k = Math.min(1, forca / 9); golpe(48, 0.22, 0.15 + 0.4 * k); estalo(0.02, 0.14, 0.08 + 0.2 * k, 500, 90); if (k > 0.4) estalo(0.1, 0.1, 0.09 * k, 2200, 700); },
    /* fora do `tudo`: ela toca com o motor desligado, e nasce no primeiro toque */
    buzina(on, nome = 'normal') {
      if (!buz && !on) return;
      if (!buz) { const g = ganho(0, saida), f = filtro('lowpass', 2600, 0.8, g); buz = { g, nome: '', o: [0, 1, 2].map(() => { const v = ganho(0, f), o = osc('sawtooth', 200, v); return { o, v }; }) }; }
      if (on && buz.nome !== nome) {
        buz.nome = nome;
        const c = CORNETAS[nome] || CORNETAS.normal;
        buz.o.forEach(({ o, v }, i) => { o.frequency.value = c[i] || c[0]; v.gain.value = c[i] ? 1 / c.length : 0; });
      }
      vai(buz.g.gain, on ? 0.2 : 0, on ? 0.012 : 0.03);
    },
    /* porta: a de fora abre com um clique; a de dentro fecha com peso */
    porta(fecha) {
      if (amostras?.tocar(fecha ? 'door' : 'click', saida, fecha ? 0.36 : 0.17, fecha ? 1 : 0.74)) return;
      if (!fecha) { estalo(0, 0.03, 0.14, 3000, 1200); estalo(0.07, 0.12, 0.05, 700, 300); return; }
      golpe(92, 0.12, 0.3); estalo(0, 0.07, 0.24, 1100, 160); estalo(0.03, 0.03, 0.1, 3200, 1400);
    },
  };
}
