/* ================================================================
   OS AVISOS NA TELA (js/avisosdetela.js), com relógio e elementos de mentira.

   O que se mede é o que o jogador pode LER: a tela é amostrada a cada 20 ms e
   conta-se quanto tempo cada frase ficou visível. Antes, "COLOSSO ELIMINADO"
   ficava 0,02 s: a missão escrevia por cima no mesmo quadro.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const modulo = () => import(pathToFileURL(path.join(__dirname, '..', 'js', 'avisosdetela.js')));

const elemento = () => {
  const c = new Set();
  return { innerHTML: '', textContent: '', style: {}, filhos: [], className: '',
    classList: { add: x => c.add(x), remove: x => c.delete(x), has: x => c.has(x) }, replaceChildren(...f) { this.filhos = f; } };
};
async function tela() {
  const { criarAvisosDeTela } = await modulo();
  let t = 0, id = 0; const alarmes = new Map(), entrou = [];
  const banner = elemento(), centro = elemento(), itens = elemento(), visto = {}, ordem = [];
  const T = criarAvisosDeTela({ banner, centro, itens, agora: () => t, marcar: (f, ms) => { alarmes.set(++id, { f, em: t + ms }); return id; },
    desmarcar: i => alarmes.delete(i), criar: elemento, aoMostrar: (m, ms) => entrou.push([m.html, ms]) });
  const ler = () => {
    const l = [];
    if (banner.classList.has('show')) l.push(banner.innerHTML);
    if (centro.style.opacity === '1') l.push(centro.textContent);
    if (itens.classList.has('show')) l.push(...itens.filhos.map(f => f.textContent));
    return l;
  };
  /* anda no relógio disparando os alarmes na hora de cada um; a tela é lida a cada 20 ms */
  function anda(ms) {
    for (const fim = t + ms; t < fim;) {
      t += 20;
      for (const [i, a] of [...alarmes].sort((a, b) => a[1].em - b[1].em)) if (a.em <= t && alarmes.has(i)) { alarmes.delete(i); a.f(); }
      for (const x of ler()) { if (!visto[x]) ordem.push(x); visto[x] = (visto[x] || 0) + 20; }
    }
  }
  return { T, anda, ler, visto, ordem, entrou, banner, centro, itens };
}
const s = ms => (ms || 0) / 1000;

describe('Cada aviso fica o tempo de ler', () => {
  it('chefe morto, missão e arma no mesmo quadro: os três são lidos, na ordem', async () => {
    const p = await tela();
    p.T.avisar({ titulo: 'COLOSSO ELIMINADO', sub: 'pegue a ARMADURA do guardião · +2500 pts' });
    p.T.avisar({ titulo: 'MISSÃO CONCLUÍDA', sub: '+600 pts' });
    p.T.banner('PLASMA "VISITANTE" DESBLOQUEADA<small>tecla 5</small>', 4200);
    p.anda(12000);
    assert.equal(p.ordem.length, 3, p.ordem.join(' | '));
    assert.match(p.ordem[0], /COLOSSO/); assert.match(p.ordem[1], /MISSÃO/); assert.match(p.ordem[2], /PLASMA/);
    for (const f of p.ordem) assert.ok(s(p.visto[f]) >= 2, `"${f}" ficou ${s(p.visto[f])} s na tela`);
    assert.deepEqual(p.ler(), [], 'a tela não limpou');
  });
  it('banner e mensagem central não disputam o lugar: aparecem juntos', async () => {
    const p = await tela();
    p.T.banner('POSTO LIVRE<small>a caixa está junto da bandeira</small>', 4000);
    p.T.centro('GRANADAS CHEIAS 5/5', 2000);
    assert.equal(p.ler().length, 2);
    p.anda(6000);
    for (const f of p.ordem) assert.ok(s(p.visto[f]) >= 2, `"${f}" ficou ${s(p.visto[f])} s`);
  });
  it('dez banners em rajada: nenhum pisca, e os que não esperam caem inteiros', async () => {
    const p = await tela();
    for (let i = 0; i < 10; i++) { p.T.banner(`AVISO ${'ABCDEFGHIJ'[i]}`, 3000); p.anda(100); }
    p.anda(30000);
    assert.ok(p.ordem.length >= 4, `só ${p.ordem.length} dos dez`);
    for (const f of p.ordem) assert.ok(s(p.visto[f]) >= 2, `"${f}" ficou ${s(p.visto[f])} s`);
  });
});

describe('O que passa na frente', () => {
  it('o mesmo aviso com o número andando troca no lugar, sem fila', async () => {
    const p = await tela();
    for (let n = 41; n > 31; n--) { p.T.centro(`renasce em ${n}s`, 1200); p.anda(1000); }
    assert.equal(p.ler()[0], 'renasce em 32s'); assert.deepEqual(p.T.estado().fila, []);
  });
  it('PERIGO corta; o cortado volta e completa a leitura', async () => {
    const p = await tela();
    p.T.centro('SEU COLETE É MELHOR', 2200); p.anda(500);
    p.T.centro('⚠ MÍSSEIS SE APROXIMANDO DA CIDADE', 3000);
    assert.match(p.ler()[0], /MÍSSEIS/);
    p.anda(6000);
    assert.ok(s(p.visto['SEU COLETE É MELHOR']) >= 2, `${s(p.visto['SEU COLETE É MELHOR'])} s`);
  });
  /* a granada do chefe estoura 2,9 s depois do aviso: atrás do "COLETE QUEBROU" ele só entrava
     2,2 s depois, e a frase ficava na tela até passar o estouro */
  it('PERIGO corta PERIGO: a granada não espera o colete, e o colete não cobre a granada', async () => {
    const granada = { titulo: '⚠ GRANADA', sub: 'saia do círculo', prio: 'perigo', ms: 1800, canal: 'chefe' };
    let p = await tela();
    p.T.centro('COLETE QUEBROU', 1500); p.anda(300); p.T.avisar(granada);
    assert.match(p.ler()[0], /GRANADA/, `0,3 s depois do colete a tela ainda diz "${p.ler()[0]}"`);
    p.anda(6000);
    for (const f of ['COLETE QUEBROU', '⚠ GRANADA · saia do círculo']) assert.ok(s(p.visto[f]) >= 2, `"${f}" ficou ${s(p.visto[f])} s`);
    p = await tela();
    p.T.avisar(granada); p.anda(300); p.T.centro('COLETE QUEBROU', 1500);
    assert.match(p.ler()[0], /GRANADA/, 'o colete quebrado tirou a granada da tela');
    p.anda(6000); assert.deepEqual(p.ordem, ['⚠ GRANADA · saia do círculo', 'COLETE QUEBROU']);
  });
  it('o perigo de antes não volta por cima do de agora', async () => {
    const p = await tela();
    p.T.centro('⚠ DANO CRÍTICO — saia do veículo!', 1800); p.anda(400); p.T.centro('🔥 VEÍCULO EM CHAMAS — SAIA!', 2600);
    assert.match(p.ler()[0], /EM CHAMAS/); p.anda(8000);
    assert.equal(s(p.visto['⚠ DANO CRÍTICO — saia do veículo!']), .4); assert.ok(s(p.visto['🔥 VEÍCULO EM CHAMAS — SAIA!']) >= 2.5);
  });
  it('a resposta de um botão entra na hora: a do aperto anterior sai de vez, a nota volta', async () => {
    const p = await tela(), botao = { canal: 'botao' };
    p.T.centro('KITS CHEIOS 3/3', 2000); p.anda(300); p.T.centro('Mira: Red Dot', 1100, botao);
    assert.deepEqual(p.ler(), ['Mira: Red Dot']);
    p.anda(300); p.T.centro('Mira: Luneta 2x', 1100, botao); assert.deepEqual(p.ler(), ['Mira: Luneta 2x'], 'a tela diz a mira de antes');
    p.anda(8000);
    assert.equal(s(p.visto['Mira: Red Dot']), .3); assert.ok(s(p.visto['KITS CHEIOS 3/3']) >= 2);
    p.T.centro('COLETE QUEBROU', 1500); p.anda(200); p.T.centro('Mira: Ferro', 1100, botao); assert.deepEqual(p.ler(), ['COLETE QUEBROU'], 'botão não passa de perigo');
  });
  /* os três veículos respondem ao mesmo aperto; só o helicóptero esperava a vez, e a tela
     dizia "KITS CHEIOS" a quem tinha acabado de apertar E para voar */
  it('"Helicóptero ocupado!" é resposta de botão: entra no aperto, por cima da nota', async () => {
    const THREE = await import('three'), { createHeli } = await import(pathToFileURL(path.join(__dirname, '..', 'js', 'heli.js'))), p = await tela();
    const heli = createHeli({ CFG: { WORLD_SIZE: 2000 }, _v1: new THREE.Vector3(), groundAt: () => 0, SFX: {}, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), csmMat: m => m,
      Structures: { heliSpot: { x: 0, y: 0, z: 0 } }, ui: {}, state: {}, keys: {}, mouse: {}, player: { pos: new THREE.Vector3(1, 0, 0) }, centerMsg: p.T.centro });
    p.T.centro('KITS CHEIOS 3/3', 2000); p.anda(300);
    const tinha = globalThis.window; globalThis.window = { __BR_heliTaken: true };
    try { assert.equal(heli.tryEnter(), false); } finally { globalThis.window = tinha; }
    assert.deepEqual(p.ler(), ['Helicóptero ocupado!']);
  });
  it('a vitória corta o banner que estiver na tela', async () => {
    const p = await tela();
    p.T.banner('CAIXA CAINDO<small>120 m à frente</small>', 4000); p.anda(200);
    p.T.banner('🏆 <b>VITÓRIA</b><small>último de pé</small>', 5000, { prio: 4 });
    assert.match(p.ler()[0], /VITÓRIA/);
  });
});

describe('Aviso velho não aparece', () => {
  it('na espera, o do mesmo assunto toma o lugar do anterior; o que perdeu a validade some', async () => {
    const p = await tela(); let vale = true;
    p.T.avisar({ titulo: 'COLOSSO ELIMINADO' });
    p.T.banner('CAIXA CAINDO<small>200 m</small>', 4000, { canal: 'evento' });
    p.T.banner('CAIXA NO CHÃO<small>180 m</small>', 4000, { canal: 'evento', vale: () => vale });
    vale = false;
    p.anda(15000);
    assert.deepEqual(p.ordem, ['COLOSSO ELIMINADO']);
  });
  it('calar tira o banner e chama o próximo; o reinício limpa tudo', async () => {
    const p = await tela();
    p.T.banner('CAIXA NO CHÃO<small>180 m</small>', 4000); p.T.banner('PISTA LIVRE', 3000);
    p.T.calar('CAIXA NO CHÃO<small>175 m</small>');
    assert.deepEqual(p.ler(), ['PISTA LIVRE']);
    p.T.centro('oi', 2000); p.T.ganhar([['nade', 1, n => `+${n}`]]); p.T.banner('OUTRO', 2000);
    p.T.limpar(); p.anda(8000);
    assert.deepEqual(p.ler(), []); assert.equal(p.ordem.length, 0);
  });
});

describe('A linha do que se ganhou', () => {
  it('o mesmo tipo soma; tipos diferentes ficam lado a lado', async () => {
    const p = await tela(), ammo = n => `+${n} munição`;
    p.T.ganhar([['ammo', 45, ammo]]); p.anda(300); p.T.ganhar([['ammo', 90, ammo], ['nade', 2, n => `+${n} granadas`]]);
    assert.deepEqual(p.ler(), ['+135 munição', '+2 granadas']);
    p.T.ganhar([['colete n3', 150, () => 'COLETE PESADO · segura 150 de dano']]);
    assert.ok(p.ler().includes('COLETE PESADO +150'));
    p.anda(2000); assert.equal(p.ler().length, 3); p.anda(2000); assert.deepEqual(p.ler(), []);
    p.T.ganhar([['ammo', 45, ammo]]); assert.deepEqual(p.ler(), ['+45 munição'], 'somou com o que já tinha saído da tela');
  });
  it('a cor vem do tipo do item', async () => {
    const p = await tela(); p.T.ganhar([['colete n2', 100, () => 'x']]);
    assert.match(p.itens.filhos[0].className, /\bganho\b.*\bcolete\b/);
  });
});

describe('Como morri', () => {
  const ULTIMA = 'JOGAR DE NOVO recomeça no acampamento · só as armas ficam';
  it('a tela de morte diz quem, de que lado e a que distância; o golpe de perto, o tiro de cima, o carro e a lava também', async () => {
    const { comoMorri } = await modulo(), um = o => comoMorri(o)[0];
    assert.equal(um({ causa: 'enemy', nome: 'Vigia-33', dist: 15.2, lado: 'atrás' }), 'Vigia te acertou pelas costas, a 15 m');
    assert.equal(um({ causa: 'enemy', nome: 'Vigia-33', dist: 20, alto: 9, lado: 'à frente' }), 'Vigia te acertou do alto, a 20 m');
    assert.equal(um({ causa: 'enemy', nome: 'Vigia-33', dist: 20, alto: 9, lado: 'atrás' }), 'Vigia te acertou pelas costas, a 20 m', 'de costas é o que ele precisa saber primeiro');
    assert.equal(um({ causa: 'enemy', nome: 'Vigia-33', dist: 60, alto: 9, lado: 'à direita' }), 'Vigia te acertou pela direita, a 60 m', 'nove metros a sessenta de distância não é o alto');
    assert.equal(um({ causa: 'enemy', nome: 'Pesado-4', dist: 1.2, lado: 'à esquerda' }), 'Pesado te pegou pela esquerda');
    assert.equal(um({ causa: 'zombie', dist: 1, lado: 'atrás' }), 'Um zumbi te pegou pelas costas'); assert.equal(um({ causa: 'enemy', dist: 40, lado: 'à frente' }), 'Um tiro te acertou de frente, a 40 m', 'quem atirou já caiu');
    assert.equal(um({ causa: 'explosion', dist: 2.4, lado: 'à frente' }), 'Uma explosão perto demais'); assert.equal(um({ causa: 'explosion' }), 'O veículo explodiu com você dentro'); assert.equal(um({ causa: 'lava' }), 'A lava te queimou');
  });
  it('no morro diz quantos faltavam; e todo rumo do jogo tem frase', async () => {
    const { comoMorri } = await modulo(), { ladoDe } = await import(pathToFileURL(path.join(__dirname, '..', 'js', 'eventos.js')));
    assert.deepEqual(comoMorri({ causa: 'lava', faltam: 22 }), ['A lava te queimou', 'Faltavam 22 no morro', ULTIMA]); assert.equal(comoMorri({ causa: 'lava', faltam: 1 })[1], 'Faltava só 1 no morro');
    assert.deepEqual(comoMorri({ causa: 'lava' }), ['A lava te queimou', ULTIMA], 'fora do morro não se fala dele'); assert.deepEqual(comoMorri({ causa: 'environment' }), [ULTIMA], 'sem saber de quê, não inventa');
    const lados = new Set();
    for (let g = 0; g < 360; g += 5) { const a = g * Math.PI / 180, lado = ladoDe({ x: 0, z: -1 }, Math.sin(a) * 9, -Math.cos(a) * 9); lados.add(lado); for (const dist of [1, 9]) assert.match(comoMorri({ causa: 'enemy', nome: 'Vigia-1', dist, lado })[0], /^Vigia te (pegou|acertou) (de frente|pelas costas|pela direita|pela esquerda)/, `${g}°`); }
    assert.equal(lados.size, 4);
  });
});
