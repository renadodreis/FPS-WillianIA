/* ================================================================
   A MALHA DESENHADA É A ÂNCORA — uma subida para doze contratos.

   Onze arquivos subiam o MESMO jogo (bootGame padrão: online, autoStart,
   semente 424242) só para ler a cena: retas contra a malha desenhada
   (Raycaster ou triângulos) e o `rayBlockedAt` do produto, ou a malha do
   relevo. Nenhum muda o mundo que o outro mede. Cada um segue no próprio
   módulo, em test/malha-desenhada/, com o nome que tinha (a falha diz qual
   contrato quebrou); aqui só se sobe a página e se diz a ordem.

   O que cada módulo devolve do que mexe:
   - árvores, cacto e pedra levam o jogador (QA.reset) e rodam o jogo
     (QA.tick) para o LOD repartir — cada um chama computeBoundingSphere por
     conta própria, porque o LOD de um reparte as instâncias do seguinte;
   - o morro devolve o `side` do material que ele dobra;
   - o de longe (recheio-longe) PARA o laço do renderer: vai por último.

   MALHA_ORDEM=a,b,c roda os módulos nessa ordem (para conferir que nenhum
   depende do anterior); o recheio-longe fica no fim de qualquer jeito.
   MALHA_SO=a,b roda SÓ esses, numa página só deles: o --test-name-pattern
   pula o caso mas não o `before` que mede, então ele não isola nada.

   Porta 4150.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

const PORT = 4150;
const MODULOS = {
  'acabamento-bala': require('./malha-desenhada/acabamento-bala.js'),
  'arvores-colisor': require('./malha-desenhada/arvores-colisor.js'),
  'cacto-colisor': require('./malha-desenhada/cacto-colisor.js'),
  'pedras-colisor': require('./malha-desenhada/pedras-colisor.js'),
  'heli-caixas-bala': require('./malha-desenhada/heli-caixas-bala.js'),
  'carros-caixas-bala': require('./malha-desenhada/carros-caixas-bala.js'),
  'favela-arte-bala': require('./malha-desenhada/favela-arte-bala.js'),
  'vulcao-bala': require('./malha-desenhada/vulcao-bala.js'),
  'relevo-bala': require('./malha-desenhada/relevo-bala.js'),
  'encosta-borda': require('./malha-desenhada/encosta-borda.js'),
  'impacto-som': require('./malha-desenhada/impacto-som.js'),
};
const ULTIMO = 'recheio-longe';
MODULOS[ULTIMO] = require('./malha-desenhada/recheio-longe.js');

const lista = v => (process.env[v] || '').split(',').map(s => s.trim()).filter(Boolean);
const pedida = lista('MALHA_ORDEM'), so = lista('MALHA_SO');
for (const nome of pedida.concat(so)) if (!MODULOS[nome]) throw new Error(`não há módulo ${nome} em test/malha-desenhada/`);
const ordem = (so.length ? so : pedida.concat(Object.keys(MODULOS).filter(n => !pedida.includes(n))))
  .filter(n => n !== ULTIMO).concat(so.length && !so.includes(ULTIMO) ? [] : [ULTIMO]);

describe('a malha desenhada é a âncora (uma subida)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  const ctx = {};
  before(async () => { ctx.h = await bootGame({ port: PORT }); });
  after(async () => { if (ctx.h) await ctx.h.close(); });

  for (const nome of ordem) MODULOS[nome](ctx);

  it('boot limpo: sem erro de console nem pageerror', () => {
    assert.deepEqual(ctx.h.pageErrors, []);
    assert.deepEqual(ctx.h.consoleErrors, []);
  });
});
