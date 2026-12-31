/* O SOM DO CARRO NÃO DERRUBA O QUADRO (js/somcarro.js, `finito`). O navegador lança erro quando um AudioParam
   recebe número não finito ("setTargetAtTime ... non-finite"), e o som do motor roda dentro do tick do jogo: um
   carro que virou NaN na física parava o jogo inteiro ali (a causa daquele NaN se conserta em js/fisicacarro.js,
   test/carro-subindo). Aqui o AudioContext de papel lança como o do navegador.
     - telemetria com NaN ou infinito não chega a parâmetro nenhum, e o quadro não lança;
     - o som não fica mudo depois: o quadro seguinte, com número de verdade, mexe no motor de novo.
   REINJEÇÃO: sem o `if (!finito(...))` do `quadro`, o primeiro caso lança "non-finite". Sem navegador. */
'use strict';
const { it } = require('node:test');
const assert = require('node:assert/strict');

function contexto() {
  const nos = [], ruins = [];
  const par = v => ({ value: v, setTargetAtTime(x, t, k) { if (![x, t, k].every(Number.isFinite)) { ruins.push(x); throw new TypeError("Failed to execute 'setTargetAtTime' on 'AudioParam': The provided float value is non-finite."); } this.value = x; }, setValueAtTime(x) { this.value = x; }, cancelScheduledValues() {} });
  const no = tipo => { const n = { tipo, gain: par(1), frequency: par(440), Q: par(1), playbackRate: par(1), connect(d) { return d; }, start() {}, stop() {}, setPeriodicWave() { this.onda = true; } }; nos.push(n); return n; };
  return { nos, ruins, currentTime: 0, createOscillator: () => no('osc'), createGain: () => no('gain'), createBiquadFilter: () => no('filtro'), createBufferSource: () => no('ruido'), createPeriodicWave: () => ({}) };
}
const tele = o => ({ rpm: 0.5, gas: 1, deslize: 0.2, giraEmFalso: 0.1, chao: 4, trocando: 0, piso: { nome: 'asfalto', solto: 0, aspero: 0.0015 }, ...o });

it('telemetria inválida não chega ao som nem lança, e o som segue vivo depois', async () => {
  const { criarSomCarro } = await import('../js/somcarro.js');
  const avisos = [], warn = console.warn; console.warn = (...a) => avisos.push(a[0]);
  try {
    for (const [nome, T, kmh] of [['kmh NaN', tele(), NaN], ['rotação NaN', tele({ rpm: NaN }), 30], ['rodas NaN', tele({ chao: NaN }), 30],
      ['deslize infinito', tele({ deslize: Infinity }), 30], ['piso sem número', tele({ piso: { nome: 'terra', solto: NaN, aspero: 0 } }), 30]]) {
      const ctx = contexto(), som = criarSomCarro({ ctx, saida: {}, ruido: {} });
      som.ligar('sport', true); ctx.currentTime = 3;
      const motor = ctx.nos.find(n => n.onda).frequency;
      assert.doesNotThrow(() => som.quadro(T, kmh, 0), `${nome}: o quadro lançou`);
      assert.deepEqual(ctx.ruins, [], `${nome}: chegou ao som ${ctx.ruins}`);
      const antes = motor.value;
      som.quadro(tele({ rpm: 0.9 }), 80, 0);
      assert.ok(motor.value !== antes && Number.isFinite(motor.value), `${nome}: o motor ficou mudo depois (${antes} → ${motor.value})`);
    }
    assert.ok(avisos.length >= 1 && /som do carro/.test(avisos[0]), 'o console não disse nada');
  } finally { console.warn = warn; }
});
