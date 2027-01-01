/* ================================================================
   TRABALHO AOS POUCOS (js/aospoucos.js) e a planta do telhado em fatias
   (js/cover.js). Puro, sem navegador.

   A planta do refúgio na árvore levava 65 a 75 ms num quadro do menu, num
   processador 4× mais lento, junto com a chegada do modelo. Agora ela é um
   gerador tocado em tarefas curtas. ÂNCORAS: a conta inteira de uma vez
   (`plantaDoTelhado`, a de sempre) e o relógio de cada tarefa.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

describe('aos poucos', () => {
  /* cada passo leva 1 ms ou MAIS (a máquina cheia só alonga), então quem para no orçamento de 4 ms faz no máximo 4
     passos numa tarefa (o que passa dele é o último); e o `setTimeout` da folga nunca chega cedo. Nada aqui depende
     de a máquina estar livre */
  it('cada tarefa para no orçamento, descansa antes da seguinte, e o valor do gerador chega inteiro', async () => {
    const { aosPoucos } = await import('../js/aospoucos.js');
    const tarefas = []; let agora = null;
    const espera = ms => { const t = performance.now(); while (performance.now() - t < ms); };
    function* trabalho() {
      for (let i = 0; i < 40; i++) {
        if (agora === null) { agora = { ini: performance.now(), passos: 0 }; setImmediate(() => { tarefas.push(agora); agora = null; }); }
        agora.passos++; espera(1); agora.ult = performance.now(); yield;
      }
      return 'pronto';
    }
    const r = await aosPoucos(trabalho(), 4, 16);
    await new Promise(ok => setImmediate(ok));   // a promessa resolve antes do fim de tarefa da última
    assert.equal(r, 'pronto');
    const passos = tarefas.map(t => t.passos), folga = tarefas.slice(1).map((t, i) => t.ini - tarefas[i].ult);   // do último passo de uma ao primeiro da outra
    assert.equal(passos.reduce((a, b) => a + b, 0), 40, 'cenário: nem todo passo foi contado');
    assert.ok(Math.max(...passos) <= 4, `uma tarefa fez ${Math.max(...passos)} passos de 1 ms num orçamento de 4 ms`);
    // o quadro cabe na folga: tarefa atrás de tarefa enchia o intervalo entre dois quadros
    assert.ok(Math.min(...folga) > 16 - 2, `a menor folga entre duas tarefas foi ${Math.min(...folga).toFixed(1)} ms`);
  });

  it('erro no gerador rejeita a promessa', async () => {
    const { aosPoucos } = await import('../js/aospoucos.js');
    function* quebra() { yield; throw new Error('quebrou'); }
    await assert.rejects(aosPoucos(quebra()), /quebrou/);
  });

  it('a planta do telhado em fatias é a mesma da conta de uma vez, e nenhuma fatia passa de 400 triângulos', async () => {
    const { plantaDoTelhado, plantaEmFatias } = await import('../js/cover.js');
    // um telhado de duas águas de 12 × 9 m em 4 000 triângulos, a 3 m do chão, e caixotes soltos embaixo
    const tri = [];
    for (let i = 0; i < 40; i++) for (let k = 0; k < 50; k++) {
      const x0 = -6 + i * 0.3, x1 = x0 + 0.3, z0 = -4.5 + k * 0.18, z1 = z0 + 0.18, y = x => 3 + 1.2 * (1 - Math.abs(x) / 6);
      tri.push(x0, y(x0), z0, x1, y(x1), z0, x1, y(x1), z1, x0, y(x0), z0, x1, y(x1), z1, x0, y(x0), z1);
    }
    for (let c = 0; c < 30; c++) { const x = -5 + (c % 6) * 2, z = -4 + Math.floor(c / 6) * 2; tri.push(x, 0.9, z, x + 0.8, 0.9, z, x + 0.8, 0.9, z + 0.8); }
    const malhas = [{ pos: new Float32Array(tri) }], livre = (x, z) => 0.5 + 0.02 * x - 0.01 * z;
    const inteira = plantaDoTelhado(malhas, { livre });
    let passos = 0, r; const g = plantaEmFatias(malhas, { livre });
    while (!(r = g.next()).done) passos++;
    assert.deepEqual({ ...r.value, topos: [...r.value.topos] }, { ...inteira, topos: [...inteira.topos] });
    assert.ok(inteira.topos.some(t => t > 3), 'cenário: a planta não achou o telhado');
    assert.ok(passos >= Math.floor(2 * 4030 / 400) - 1, `${passos} fatias para ${4030} triângulos nas duas voltas`);
  });
});
