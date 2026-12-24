/* O aviso do jogo dito para quem está de headset (js/xr/xrtexto.js): sem HTML,
   sem emoji e sem tecla que o Touch não tem. Entradas: as frases reais do jogo. */
'use strict';
const { it, before } = require('node:test');
const assert = require('node:assert/strict');
let textoVR, chaveDoAviso;
before(async () => { ({ textoVR, chaveDoAviso } = await import('../js/xr/xrtexto.js')); });

it('troca tecla por botão e tira a marcação', () => {
  for (const [de, para] of [
    ['🛸 NA NAVE — [ESPAÇO] pra pular · auto em 41s', 'NA NAVE — A pra pular · auto em 41s'],
    ['🪂 paraquedas aberto — WASD pra planar', 'paraquedas aberto — ANALÓGICO ESQ. pra planar'],
    ['WASD voa · mouse mira · ESPAÇO/CTRL altura', 'Esquerdo: voa · A: sobe · Direito ↓: desce · X: sai'],
    ['ANALÓGICO ESQ.: voa · A: sobe · ANALÓGICO DIR. ↓: desce', 'Esquerdo: voa · A: sobe · Direito ↓: desce · X: sai'],
    ['clique na tela pra capturar o mouse', ''],
    ['Pointer lock indisponível — rodando sem travar o mouse', ''],
    ['+ carne (F para comer)', '+ carne'],
    ['🏆 <b>VITÓRIA</b><small>último de pé</small>', 'VITÓRIA · último de pé'],
    ['BAZUCA DESBLOQUEADA<small>tecla 4 para equipar</small>', 'BAZUCA DESBLOQUEADA · B: trocar de arma'],
    ['⚠ MÍSSEIS SE APROXIMANDO DA CIDADE', '⚠ MÍSSEIS SE APROXIMANDO DA CIDADE'],
    ['Elimine 6 inimigos', 'Elimine 6 inimigos'],
  ]) assert.equal(textoVR(de), para);
});
it('o contador andando é a mesma mensagem', () => {
  assert.equal(chaveDoAviso('auto em 41s'), chaveDoAviso('auto em 7s'));
  assert.notEqual(chaveDoAviso('auto em 41s'), chaveDoAviso('caindo'));
});
