/* A REGRA DOS AVISOS DO HEADSET (js/xr/xravisos.js), em Node: quem fala, quem
   espera e quem já passou da hora. No headset: test/xr-avisos-juntos.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { importar } = require('./helpers/pve-mundo');

async function painel() {
  const { criarAvisos, NIVEL } = await importar('xr/xravisos.js');
  let t = 0, n = 0; const tela = [], itens = [];
  const A = criarAvisos({ agora: () => t * 1000, emissao: () => n, mostrarItem: (texto, ms) => itens.push({ t, texto, ms }),
    mostrar: (texto, ms) => { tela.push({ t: +t.toFixed(1), texto, ms }); return ++n; } });
  return { A, NIVEL, tela, itens, outro: () => n++, anda(s) { for (let i = 0; i < Math.round(s * 20); i++) { t += 0.05; A.update(); } }, textos: () => tela.map(x => x.texto) };
}

test('três chegam juntos: o evento fica, o item vai na linha dele, a missão espera a vez', async () => {
  const p = await painel(), E = { nivel: p.NIVEL.EVENTO };
  p.A.dizer('CAIXA NO CHÃO · fumaça a 120 m à frente', 4500, E); p.A.dizer('+45 munição', 900); p.A.dizer('MISSÃO CONCLUÍDA · granadas', 4200, E);
  assert.deepEqual(p.textos(), ['CAIXA NO CHÃO · fumaça a 120 m à frente']); assert.equal(p.itens.length, 1);
  p.anda(2.3); assert.equal(p.tela.length, 1, 'o evento não ficou o tempo de ler');
  p.anda(0.4); assert.equal(p.tela[1].texto, 'MISSÃO CONCLUÍDA · granadas');
  p.anda(6); assert.equal(p.A.ocupada(), false);
});

test('perigo corta na hora; quem mal apareceu volta depois', async () => {
  const p = await painel();
  p.A.dizer('SUPRIMENTO NO AR · 120 m à frente', 4500, { nivel: p.NIVEL.EVENTO }); p.anda(0.5);
  p.A.dizer('⚠ MÍSSEIS SE APROXIMANDO DA CIDADE', 3000); assert.equal(p.tela.at(-1).texto[0], '⚠');
  p.anda(3.2); assert.match(p.tela.at(-1).texto, /^SUPRIMENTO/);
  p.anda(2); p.A.dizer('SEM MUNIÇÃO · B: trocar de arma', 1600); p.anda(9);
  assert.equal(p.tela.length, 4, 'já lido, não volta');
});

/* 0,3 s depois da granada, "COLETE QUEBROU" tomava o painel e ela não voltava */
test('o perigo que manda sair daí não é coberto pelo que só conta, e corta esse', async () => {
  let p = await painel(); const granada = () => p.A.dizer('⚠ GRANADA · saia do círculo', 4200, { nivel: p.NIVEL.PERIGO, canal: 'chefe' });
  granada(); p.anda(0.3); p.A.dizer('COLETE QUEBROU', 1500); assert.equal(p.tela.length, 1, 'a granada saiu do painel com 0,3 s');
  p.anda(2.4); assert.equal(p.tela.at(-1).texto, 'COLETE QUEBROU');
  p = await painel();
  p.A.dizer('COLETE QUEBROU', 1500); p.anda(0.3); granada(); assert.match(p.tela.at(-1).texto, /GRANADA/);
});

test('nota espera o evento e vence; sem evento, a mais nova vale na hora', async () => {
  const p = await painel();
  p.A.dizer('Mira: holo', 1100); p.anda(0.1); p.A.dizer('Veículo ocupado!', 1400); assert.equal(p.tela.length, 2);
  p.anda(2); p.A.dizer('COLOSSO ELIMINADO · +2500', 4500, { nivel: p.NIVEL.EVENTO }); p.A.dizer('Veículo ocupado!', 1400);
  p.anda(8); assert.equal(p.tela.length, 3, 'nota velha apareceu depois da hora');
});

test('mesmo assunto substitui; quem esperou e deixou de valer não entra; emissão de fora libera o lugar', async () => {
  const p = await painel(), E = { nivel: p.NIVEL.EVENTO }; let vale = true;
  p.A.dizer('MISSÃO CONCLUÍDA · x', 4200, E);
  p.A.dizer('SUPRIMENTO NO AR · 120 m', 4500, { ...E, canal: 'evento', vale: () => vale });
  p.A.dizer('CAIXA NO CHÃO · 90 m', 4500, { ...E, canal: 'evento', vale: () => vale });
  assert.deepEqual(p.A.estado().fila, ['CAIXA NO CHÃO · 90 m']);
  vale = false; p.anda(6); assert.equal(p.tela.length, 1);
  p.A.dizer('🎯 3 — restam 20s', 700); p.A.dizer('🎯 4 — restam 19s', 700); assert.equal(p.tela.length, 3);
  p.anda(3); p.A.dizer('A · b', 4000, E); assert.equal(p.A.ocupada(), true); p.outro(); assert.equal(p.A.ocupada(), false);
  p.A.ocupar(3000); p.anda(2.9); assert.equal(p.A.ocupada(), true, 'banner do computador não segura a pista'); p.anda(0.2); assert.equal(p.A.ocupada(), false);
});

test('os itens de uma caixa cabem numa linha, e o resumo de um baú vai para o painel', async () => {
  const p = await painel(), { nivelDe, NIVEL } = await importar('xr/xravisos.js');
  for (const x of ['COLETE PESADO · segura 150 de dano', '+30 munição', '+ kit médico', '+2 granadas']) p.A.dizer(x, 900);
  p.anda(4);                                     // os quatro de uma caixa chegam juntos: nenhum se perde
  for (const i of p.itens) assert.ok(i.texto.length <= 24, i.texto);
  assert.equal(p.itens[0].texto, 'COLETE PESADO +150');
  assert.deepEqual(p.itens.map(i => i.texto), ['COLETE PESADO +150', '+30 munição', '+ kit médico', '+2 granadas']);
  for (let i = 1; i < 4; i++) assert.ok(p.itens[i].t - p.itens[i - 1].t >= 0.99, 'trocou antes de dar para ler');
  p.A.dizer('+ carne', 900); assert.equal(p.itens.at(-1).texto, '+2 granadas · + carne');
  assert.equal(p.tela.length, 0);
  p.A.dizer('+10 munição · +1 kit médico · +2 granadas', 900); assert.equal(p.tela.length, 1, 'não cabe na linha: vai para o painel');
  assert.equal(nivelDe('DMR "FALCÃO" · kit médico · +24 munição'), NIVEL.NOTA);
  assert.equal(nivelDe('+50 armadura', undefined, 4000), NIVEL.NOTA, 'baú só com armadura: 4 s, no painel');
  assert.equal(nivelDe('COLETE QUEBROU'), NIVEL.PERIGO);
});
