/* ================================================================
   O MUNDO QUE O SERVIDOR GUARDA, e como ele monta o da próxima partida. O sólido da
   semente (relevo, paredes, morro, vegetação, baús) leva de 1 a 3 s numa vCPU: ele é
   montado em etapas, com o laço livre entre elas, e nunca há mais de dois na memória
   (guardava cinco: 93 MB depois de seis mapas; com dois são 54).
   A troca de partida no servidor de verdade é de test/proxima-partida.test.js.
   ================================================================ */
'use strict';
const { it } = require('node:test');
const assert = require('node:assert/strict');
const { soloDoServidor } = require('./helpers/solo-do-servidor.js');

const dorme = ms => new Promise(r => setTimeout(r, ms));
const cpu = () => { const c = process.cpuUsage(); return (c.user + c.system) / 1000; };   // ms de processador: com a máquina cheia, o relógio de parede dobra
const retrato = m => JSON.stringify([m.frota, m.solo.baus.lista, m.solo.forte, m.solo.deFe.piso, m.solo.destruida.piso, m.solo.deFe.plataformas.map(p => [p.x0, p.x1, p.z0, p.z1, p.y])]);

it('em seis partidas seguidas, ficam na memória só o mapa de agora e o seguinte', async () => {
  const S = await soloDoServidor(1);
  for (let seguinte = 2; seguinte <= 6; seguinte++) {
    const atual = S.mundoDaSemente(seguinte - 1); assert.ok(atual.solo && atual.frota, 'a partida ficou sem o mundo dela');
    const proximo = S.mundoDaSemente(seguinte);
    assert.deepEqual([...S.mundos.keys()], [seguinte - 1, seguinte]);
    assert.ok(proximo.solo && S.mundoDaSemente(seguinte - 1) === atual && S.mundoDaSemente(seguinte) === proximo, 'montou de novo o que já tinha');
  }
});

it('montado em etapas o mundo é o mesmo, e o laço nunca fica preso pela conta inteira', async () => {
  const S = await soloDoServidor(7), deUmaVez = retrato(S.mundoDaSemente(12)); S.mundos.clear();
  const voltas = []; let antes = cpu(), andando = true;
  const laco = () => { const t = cpu(); voltas.push(t - antes); antes = t; if (andando) setTimeout(laco, 1); };
  setTimeout(laco, 1); S.adiantarMundo(12);
  for (let i = 0; i < 400 && !S.mundos.has(12); i++) await dorme(50);
  andando = false;
  assert.ok(S.mundos.has(12), 'em 20 s as etapas não acabaram');
  const preso = Math.max(...voltas), conta = voltas.reduce((a, b) => a + b, 0);
  console.log(`      ${conta.toFixed(0)} ms de conta; o laço preso por no máximo ${preso.toFixed(0)} (${(100 * preso / conta).toFixed(0)} %)`);
  assert.equal(retrato(S.mundos.get(12)), deUmaVez, 'o mundo montado em etapas saiu outro');
  assert.ok(preso < 0.55 * conta, `o laço ficou preso por ${preso.toFixed(0)} dos ${conta.toFixed(0)} ms`);
});

it('quem precisa do mundo no meio da montagem o recebe pronto, uma vez só', async () => {
  const S = await soloDoServidor(7);
  S.adiantarMundo(21); await dorme(120);
  const m = S.mundoDaSemente(21); assert.ok(m.solo && m.frota);
  await dorme(400); assert.equal(S.mundoDaSemente(21), m, 'a montagem adiantada continuou e trocou o mundo');
});
