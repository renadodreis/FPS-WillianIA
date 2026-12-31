/* ================================================================
   PARIDADE PELA SEMENTE — paredes e obstáculos, uma subida por semente.

   test/paridade-semente/paredes-paridade.js e obstaculos-paridade.js
   comparam o que o CLIENTE monta com o que o Node (o caminho dos bots e do
   servidor) calcula pela semente. Os dois subiam o jogo nas MESMAS seis
   combinações (424242, 1, 138, 150, 987654 e 424242 com ?mobile=1), em
   menu (autoStart: false): agora cada combinação sobe uma vez e os dois
   leem da mesma página, cada um no seu describe, com os casos de antes.

   - A armadilha do Math.random das paredes vai em toda subida: ela embrulha
     o stream seedado e devolve os MESMOS valores, então o mundo que os
     obstáculos medem é o mesmo (o caso "createStructures consome ZERO" e a
     grade conferem isso nas seis).
   - A leitura é na ordem em que cada arquivo lia: as paredes logo depois da
     subida, a grade depois dos POIs (que chegam por GLB).
   - O consumidor assíncrono das paredes pede outra subida (outro
     initScripts) e segue com a dele; a regra da bala dos obstáculos usa a
     página da 424242 de desktop, que fica aberta até o fim.

   Portas 4060–4066.
   ================================================================ */
'use strict';
const { describe, before, after } = require('node:test');
const { CHROME, bootGame } = require('./helpers/harness.js');
const Par = require('./paridade-semente/paredes-paridade.js');
const Ob = require('./paridade-semente/obstaculos-paridade.js');

const PORTA = 4060;
// semente, query, armadilha com pilha (só numa: ~10 s a mais de boot). 138/150
// são as da varredura de 500 sementes que achou base invadindo a órbita do
// Golem (test/castle-layout.test.js).
const CASOS = [
  ['424242', '', true],
  ['1', '', false],
  ['138', '', false],
  ['150', '', false],
  ['987654', '', false],
  // celular: o preset móvel não pode encostar no mundo sólido
  ['424242', '?mobile=1', false],
];

describe('paridade pela semente: cliente (jogo real) × Node (caminho dos bots)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  /* a 424242 de desktop: o mundo de controle do consumidor e a página da regra */
  const controle = { mundo: null, d: null };
  after(async () => { if (controle.d && controle.d.h) await controle.d.h.close(); });

  CASOS.forEach(([semente, query, pilha], i) => {
    describe(`semente ${semente}${query ? ' ' + query : ''}`, () => {
      const d = { semente, pilha };
      const eControle = semente === '424242' && !query;
      before(async () => {
        d.h = await bootGame({ port: PORTA + i, worldSeed: semente, autoStart: false, query, initScripts: [Par.armadilha(pilha)] });
        if (eControle) controle.d = d;
        d.paredes = { jogo: await d.h.play(Par.lerDoJogo), node: await Par.doNode(semente) };
        d.obst = { jogo: await Ob.lerDoJogo(d.h), node: await Ob.doNode(semente) };
        if (eControle) controle.mundo = d.paredes.jogo.mundo;
      });
      after(async () => { if (d.h && !eControle) await d.h.close(); });

      describe('paredes', () => Par.casos(d));
      describe('obstáculos', () => Ob.casos(d));
    });
  });

  Par.consumidor(PORTA + 6, controle);
  Ob.regra(controle);
});

Par.sensibilidade();
Ob.sensibilidade();
