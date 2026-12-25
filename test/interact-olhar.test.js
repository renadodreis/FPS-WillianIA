/* ================================================================
   CAIXA, BAÚ, HELICÓPTERO OU CARRO — o aperto é do que se olha
   (js/interact.js `escolherPeloOlhar`). No terraço da Torre a caixa da
   bazuca e o helicóptero ficam a poucos metros: o aviso tem de dizer o que
   o E/USAR/X vai fazer, e quem olha a caixa não decola. No empate, a caixa.
   A âncora é o ângulo de cada alvo, tirado aqui à mão (atan2 no plano).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');

const importar = f => import(url.pathToFileURL(path.join(__dirname, '..', 'js', f)).href);
const olharPara = graus => ({ x: Math.cos(graus * Math.PI / 180), y: 0, z: Math.sin(graus * Math.PI / 180) });

describe('js/interact.js — escolher pelo olhar', () => {
  let I;
  before(async () => { I = await importar('interact.js'); });
  const o = { x: 0, y: 1.6, z: 0 };
  /* a caixa a 0°, o helicóptero a 40°, os dois a 3 m e na altura do olho */
  const cena = () => [{ alvo: 'bazuca', caixa: true, x: 3, y: 1.6, z: 0 }, { alvo: 'heli', caixa: false, x: 3 * Math.cos(0.698), y: 1.6, z: 3 * Math.sin(0.698) }];

  it('olhando cada um, vence ele', () => {
    for (const [graus, quem] of [[0, 'bazuca'], [-20, 'bazuca'], [40, 'heli'], [70, 'heli'], [26, 'heli']]) {
      const c = cena();
      assert.equal(I.escolherPeloOlhar(c, 2, o, olharPara(graus)).alvo, quem, `olhando a ${graus}°`);
    }
  });
  it('no meio (até 8° de diferença) vence a caixa', () => {
    for (const graus of [17, 20, 23]) {
      const c = cena();
      const a = Math.abs(graus - 0), b = Math.abs(graus - 40);
      assert.ok(Math.abs(a - b) <= 8.01, 'o caso tem de ser empate');
      assert.equal(I.escolherPeloOlhar(c, 2, o, olharPara(graus)).alvo, 'bazuca', `olhando a ${graus}°`);
    }
  });
  it('sem olho (dublê, ou antes do primeiro quadro), a caixa', () => {
    const c = cena().reverse();
    assert.equal(I.escolherPeloOlhar(c, 2, null, null).alvo, 'bazuca');
  });
  it('um só candidato, ele; nenhum, nada', () => {
    const c = cena();
    assert.equal(I.escolherPeloOlhar(c, 1, o, olharPara(90)).alvo, 'bazuca');
    assert.equal(I.escolherPeloOlhar(c, 0, o, olharPara(90)), null);
  });
});
