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
