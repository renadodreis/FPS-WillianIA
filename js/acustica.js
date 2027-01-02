//# allFunctionsCalledOnLoad
/* Reflexões da arma local e adaptação do ouvido a explosões próximas.
   Um grafo por contexto. UI e música passam fora dele. */
export function criarAcustica(ctx, armas, ambiente, entrada, saida) {
  const ouvido = ctx.createBiquadFilter();
  ouvido.type = 'highshelf';
  ouvido.frequency.value = 1800;
  ouvido.gain.value = 0;
  entrada.connect(ouvido);
  ouvido.connect(saida);

  // A via direta preserva o ataque. Só o retorno perde agudos e ganha
  // largura estéreo. Não reenviar o tiro remoto: o pan indica o atirador.
  const disparo = ctx.createGain();
  disparo.connect(armas);
  const parede = ctx.createBiquadFilter();
  parede.type = 'lowpass';
  parede.frequency.value = 4300;
  parede.Q.value = -3;
  disparo.connect(parede);
  const sala = ctx.createGain(), rua = ctx.createGain();
  sala.gain.value = 0;
  rua.gain.value = 0.024;
  parede.connect(sala);
  parede.connect(rua);
  function reflexao(origem, segundos, lado, nivel) {
    const atraso = ctx.createDelay(0.2), ganho = ctx.createGain();
    atraso.delayTime.value = segundos;
    ganho.gain.value = nivel;
    origem.connect(atraso);
    atraso.connect(ganho);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = lado;
      ganho.connect(pan);
      pan.connect(armas);
    } else ganho.connect(armas);
  }
  reflexao(sala, 0.021, -0.56, 1);
  reflexao(sala, 0.037, 0.72, 0.73);
  reflexao(sala, 0.061, -0.24, 0.38);
  reflexao(rua, 0.083, 0.59, 1);
  reflexao(rua, 0.127, -0.68, 0.66);

  return {
    disparo,
    local(exposicao, urbano) {
      sala.gain.setTargetAtTime(0.24 * (1 - exposicao), ctx.currentTime, 0.044);
      rua.gain.setTargetAtTime((0.024 + 0.16 * urbano) * exposicao, ctx.currentTime, 0.07);
    },
    explosao(distancia, coberta) {
      if (distancia >= 16) return;
      const intensidade = (1 - distancia / 16) * (coberta ? 0.32 : 1);
      // Deixa passar o primeiro impacto. Uma segunda explosão prolonga a
      // recuperação sem somar dois cortes ou reiniciar o volume de repente.
      const t = ctx.currentTime;
      function recuar(param, alvo, normal) {
        param.cancelScheduledValues(t);
        param.setTargetAtTime(alvo, t + 0.038, 0.028);
        param.setTargetAtTime(normal, t + 0.21, 0.34);
      }
      recuar(ouvido.gain, -10 * intensidade, 0);
      recuar(ambiente.gain, 1 - 0.83 * intensidade, 1);
    },
  };
}
