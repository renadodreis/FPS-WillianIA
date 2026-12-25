/* ================================================================
   QUANTOS MUNDOS O SERVIDOR GUARDA. Ele monta o sólido da semente (relevo, paredes,
   morro, vegetação, baús) para a partida atual e, na troca, para a seguinte. Guardava
   cinco: 93 MB de heap e buffers depois de seis mapas, memória parada numa máquina
   pequena; com dois são 54.
   Com o limite antigo (`> 4`) este teste acha três mundos já na terceira partida.
   ================================================================ */
'use strict';
const { it } = require('node:test');
const assert = require('node:assert/strict');
const { soloDoServidor } = require('./helpers/solo-do-servidor.js');

it('em seis partidas seguidas, ficam na memória só o mapa de agora e o seguinte', async () => {
  const S = await soloDoServidor(1);
  for (let seguinte = 2; seguinte <= 6; seguinte++) {
    const atual = S.soloDaSemente(seguinte - 1); assert.ok(atual, 'a partida ficou sem o sólido dela');
    S.frotaDaSemente(seguinte); const proximo = S.soloDaSemente(seguinte);
    for (const [nome, c] of Object.entries(S.guardados)) assert.deepEqual([...c.keys()], [seguinte - 1, seguinte], nome);
    assert.ok(proximo && S.soloDaSemente(seguinte - 1) === atual && S.soloDaSemente(seguinte) === proximo, 'montou de novo o que já tinha');
  }
});
