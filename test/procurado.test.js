/* ================================================================
   PROCURADO (js/procurado.js): o relógio, os níveis e o que a tela recebe.
   O dono: "se o jogador abater civis, uma patrulha de robôs perseguidores passa
   a caçá-lo e atacá-lo por um período determinado". Relógio de jogo simulado.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { cabeNoPainel } = require('./helpers/morro-node');

async function novo({ ativo = () => true } = {}) {
  const { criarProcurado, PROCURADO } = await import('../js/procurado.js');
  const avisos = [], pontos = [];
  const W = criarProcurado({ avisar: a => avisos.push(cabeNoPainel(a)), ativo, addScore: n => pontos.push(n) });
  const correr = (s, cada = null, dt = 1 / 30) => { for (let t = 0; t < s - 1e-9; t += dt) { W.update(dt); if (cada) cada(t); } };
  return { W, P: PROCURADO, avisos, pontos, correr };
}

describe('Procurado', () => {
  it('limpo não há selo; o civil abatido acende o nível 1 e avisa por quê', async () => {
    const { W, avisos, pontos } = await novo();
    assert.equal(W.selo(), null);
    W.abateu('civil', { x: 1, y: 2, z: 3 });
    assert.deepEqual(W.selo(), { nivel: 1, resta: 90, busca: false });
    assert.equal(W.robos, 2);
    assert.equal(avisos.length, 1); assert.match(avisos[0].sub, /civil/);
    assert.deepEqual(pontos, [-100]);
  });

  it('cada abate sobe um nível até 3, e o relógio volta ao cheio: 90, 120, 150 s e 2, 3, 4 robôs', async () => {
    const { W, correr } = await novo(), vistos = [];
    W.abateu('civil');
    for (const [n, s, r] of [[2, 120, 3], [3, 150, 4], [3, 150, 4]]) {
      correr(5, () => W.visto({ x: 0, y: 0, z: 0 }));
      W.abateu(n === 2 ? 'robo' : 'civil');
      vistos.push([W.nivel, W.selo().resta, W.robos]);
      assert.deepEqual([W.nivel, W.selo().resta, W.robos], [n, s, r]);
    }
  });

  it('robô abatido sem procura não acende nada', async () => {
    const { W } = await novo();
    W.abateu('robo'); assert.equal(W.nivel, 0);
  });

  it('visto o tempo todo, o nível 1 dura 90 s de relógio; o fim é avisado uma vez', async () => {
    const { W, avisos, correr } = await novo();
    W.abateu('civil'); let fim = -1;
    correr(100, t => { if (W.nivel) W.visto({ x: 0, y: 0, z: 0 }); else if (fim < 0) fim = t; });
    assert.ok(Math.abs(fim - 90) < 0.1, `acabou em ${fim.toFixed(2)} s`);
    assert.equal(avisos.filter(a => /DESISTIU/.test(a.titulo)).length, 1);
  });

  it('12 s fora da vista: busca, e o relógio corre em dobro — sem ser visto, o nível 1 dura 12 + 39 s', async () => {
    const { W, avisos, correr } = await novo();
    W.abateu('civil'); let fim = -1, busca = -1;
    correr(80, t => { if (busca < 0 && W.selo() && W.selo().busca) busca = t; if (!W.nivel && fim < 0) fim = t; });
    assert.ok(Math.abs(busca - 12) < 0.1, `busca em ${busca.toFixed(2)} s`);
    assert.ok(Math.abs(fim - (12 + (90 - 12) / 2)) < 0.15, `acabou em ${fim.toFixed(2)} s`);
    assert.equal(avisos.filter(a => /FORA DA VISTA/.test(a.titulo)).length, 1);
  });

  it('a fuga conta da chegada da patrulha: com ela chegando aos 7 s, a busca começa aos 19 s', async () => {
    const { W, correr } = await novo();
    W.abateu('civil'); let busca = -1;
    correr(7); W.chegou();
    correr(20, t => { if (busca < 0 && W.selo().busca) busca = 7 + t; });
    assert.ok(Math.abs(busca - 19) < 0.1, `busca aos ${busca.toFixed(2)} s`);
  });

  it('ser visto na busca volta ao relógio normal', async () => {
    const { W, correr } = await novo();
    W.abateu('civil'); correr(13);
    assert.equal(W.selo().busca, true);
    W.visto({ x: 5, y: 0, z: 5 }); W.update(1 / 30);
    assert.equal(W.selo().busca, false);
    const antes = W.estado.resta; correr(1); assert.ok(Math.abs(antes - W.estado.resta - 1) < 0.05);
    assert.deepEqual([W.estado.x, W.estado.z], [5, 5]);
  });

  it('a morte e o JOGAR DE NOVO acabam com tudo, sem aviso de fim', async () => {
    const { W, avisos } = await novo();
    W.abateu('civil'); W.update(0.1, { morto: true });
    assert.equal(W.selo(), null);
    W.abateu('civil'); W.recomecar();
    assert.equal(W.selo(), null); assert.equal(W.estado.crimes, 0);
    assert.equal(avisos.filter(a => /DESISTIU/.test(a.titulo)).length, 0);
  });

  it('fora do solo (battle royale) nada acende, e o que estava aceso apaga', async () => {
    let solo = false;
    const { W, avisos, pontos } = await novo({ ativo: () => solo });
    W.abateu('civil');
    assert.equal(W.selo(), null); assert.equal(avisos.length, 0); assert.equal(pontos.length, 0);
    solo = true; W.abateu('civil'); solo = false; W.update(0.1);
    assert.equal(W.selo(), null);
  });
});
