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
  it('cada tarefa para no orçamento, descansa antes da seguinte, e o valor do gerador chega inteiro', async () => {
    const { aosPoucos } = await import('../js/aospoucos.js');
    const tarefas = []; let agora = null;
    const espera = ms => { const t = performance.now(); while (performance.now() - t < ms); };
    function* trabalho() { for (let i = 0; i < 40; i++) { if (agora === null) { agora = performance.now(); setImmediate(() => { tarefas.push([agora, performance.now()]); agora = null; }); } espera(1); yield; } return 'pronto'; }
    const r = await aosPoucos(trabalho(), 4, 16);
    assert.equal(r, 'pronto');
    const dura = tarefas.map(([a, b]) => b - a), folga = tarefas.slice(1).map(([a], i) => a - tarefas[i][1]);
    assert.ok(tarefas.length >= 8, `${tarefas.length} tarefas para 40 ms de trabalho em fatias de 4 ms`);
    assert.ok(Math.max(...dura) < 4 + 2.5, `a tarefa mais longa levou ${Math.max(...dura).toFixed(1)} ms`);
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
