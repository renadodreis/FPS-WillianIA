/* ================================================================
   O CHÃO E OS BAÚS QUE O SERVIDOR CONHECE, SEM SUBIR O SERVIDOR: o trecho do
   próprio server.js que monta o sólido da semente e diz quem alcança cada baú,
   rodado aqui com um `match` de mentira. É o texto do arquivo, não uma cópia.
   ================================================================ */
'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const RAIZ = path.join(__dirname, '..', '..');

async function soloDoServidor(semente) {
  const fonte = fs.readFileSync(path.join(RAIZ, 'server.js'), 'utf8'), a = fonte.indexOf('function carregarRegrasDeVeiculo()'), b = fonte.indexOf('/* estado da partida: id (índice da frota');
  assert.ok(a > 0 && b > a, 'o trecho do sólido mudou de lugar no server.js');
  const { mulberry32 } = await import(path.join(RAIZ, 'js', 'paredes.js')), match = { seed: semente };
  const S = new Function('require', '__dirname', 'fs', 'path', 'mulberry32', 'match', `let VV = null, MundoNode = null; const frotaCache = new Map(), relevoCache = new Map(), soloCache = new Map(), terrenoCache = new Map();
    ${fonte.slice(a, b)}; return { carregarRegrasDeVeiculo, frotaDaSemente, soloDaSemente, superficieSob, bausDaPartida, bauAoAlcance, guardados: { frotaCache, relevoCache, soloCache, terrenoCache } };`)(require, RAIZ, fs, path, mulberry32, match);
  await S.carregarRegrasDeVeiculo(); S.frotaDaSemente(semente); match.solo = S.soloDaSemente(semente); assert.ok(match.solo, 'o servidor não montou o sólido');
  match.alturaDoChao = match.solo.heightAt;
  return { ...S, match };
}
module.exports = { soloDoServidor };
