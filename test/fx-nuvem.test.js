/* ================================================================
   QA — 64 PARTÍCULAS E 24 TRAÇANTES EM UM COMANDO (Node puro).

   O DEFEITO (laudo de desempenho do morro, peso-6). Cada partícula de js/fx.js
   era uma malha e um comando de desenho: no tiroteio do morro 27 a 62 dos
   160-174 comandos do celular eram partícula, contra o alvo de 130 no total.

   A RÉGUA é o efeito de antes (test/helpers/fx-antigo.js, cópia literal), com
   os mesmos sorteios, lado a lado com o de agora a cada quadro: lugar, tamanho,
   giro, cor, opacidade, mistura e ordem de desenho. O pixel está em test/fx-tela.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path'), url = require('node:url');
const fxAntigo = require('./helpers/fx-antigo');

const sorteio = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

describe('js/fx.js desenha tudo em um comando, igual ao de antes', () => {
  let T, createFX;
  before(async () => {
    T = await import('three');
    ({ createFX } = await import(url.pathToFileURL(path.join(__dirname, '..', 'js/fx.js')).href));
  });

  /* um efeito numa cena própria, com o sorteio dele */
  function palco(novo, semente = 7) {
    const R = sorteio(semente), scene = new T.Scene(), camera = new T.PerspectiveCamera(75, 16 / 9, 0.08, 700);
    const deps = { rand: (a, b) => (b === undefined ? R() * a : a + R() * (b - a)), _v1: new T.Vector3(), scene, camera };
    return { FX: novo ? createFX(deps) : fxAntigo(T, deps), scene, camera };
  }
  /* o que cada um manda desenhar, na ordem em que desenha: tipo, matriz, cor, opacidade e se soma luz */
  const vistas = p => p.scene.children.filter(o => o.visible), v3 = new Float64Array(3);
  function lista(p) {
    const saida = [];
    for (const o of vistas(p)) {
      if (!o.isInstancedMesh) { o.updateMatrix(); saida.push({ haste: o.geometry.type === 'BoxGeometry', m: o.matrix.toArray(), c: [o.material.color.r, o.material.color.g, o.material.color.b, o.material.opacity], soma: o.material.blending === T.AdditiveBlending }); continue; }
      const m = new T.Matrix4(), cor = o.geometry.attributes.color;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m); const a = cor.getW(i), haste = a < -1.5;      // o alfa diz a mistura e a peça (cabeçalho de js/fx.js)
        saida.push({ haste, m: m.toArray(), c: [cor.getX(i), cor.getY(i), cor.getZ(i), haste ? -a - 2 : Math.abs(a)], soma: a < 0 });
      }
    }
    return saida;
  }
  /* o three desenha as malhas soltas da mais funda para a mais rasa */
  function naOrdemDoThree(l, camera) {
    const e = camera.updateMatrixWorld() || camera.matrixWorldInverse.elements;
    for (const x of l) { v3.set(x.m.slice(12, 15)); x.z = e[2] * v3[0] + e[6] * v3[1] + e[10] * v3[2] + e[14]; }
    return l.sort((x, y) => x.z - y.z);
  }
  const longe = (a, b, de = 0) => { let d = a.soma === b.soma && a.haste === b.haste ? 0 : 9; for (let i = de; i < 16; i++) d = Math.max(d, Math.abs(a.m[i] - b.m[i])); for (let i = 0; i < 4; i++) d = Math.max(d, Math.abs(a.c[i] - b.c[i])); return d; };

  it('nasce gastando do sorteio do mundo o mesmo que gastava', () => {
    const gasto = novo => {
      const meu = sorteio(5), original = Math.random; let n = 0;
      const scene = new T.Scene(), camera = new T.PerspectiveCamera(), deps = { rand: () => 0, _v1: new T.Vector3(), scene, camera };
      Math.random = () => { n++; return meu(); };
      try { if (novo) createFX(deps); else fxAntigo(T, deps); return [n, Math.random()]; } finally { Math.random = original; }
    };
    const antes = gasto(false), agora = gasto(true);
    console.log(`      números do sorteio gastos: antes ${antes[0]}, agora ${agora[0]}`);
    assert.ok(antes[0] > 0, 'a régua não gastou nada: o caso não mede');
    assert.deepEqual(agora, antes, 'o sorteio do mundo saiu do lugar: inimigo, bicho e alien nascem depois disto');
  });

  it('30 s de tiroteio: a mesma imagem quadro a quadro, na mesma ordem, em uma malha', () => {
    const A = palco(false), N = palco(true), R = sorteio(99), v = (a, b, c) => new T.Vector3(a, b, c), entre = (a, b) => a + R() * (b - a);
    const centro = v(471, 30, 22), dt = 1 / 60;
    let pior = 0, piorNasce = 0, ordem = 0, maxAntes = 0, maxAgora = 0, discos = 0, hastes = 0, misturados = 0;
    const cada = f => { f(A); f(N); };
    const nascer = () => {
      const p = v(entre(-9, 9), entre(-2, 6), entre(-9, 9)).add(centro), normal = v(entre(-1, 1), entre(0, 1), entre(-1, 1)).normalize(), q = R(), para = p.clone().add(v(entre(-40, 40), entre(-4, 4), entre(-40, 40)));
      if (q < 0.25) cada(x => x.FX.burst(p, normal, 'dirt'));
      else if (q < 0.5) cada(x => x.FX.burst(p, normal, 'spark'));
      else if (q < 0.75) cada(x => x.FX.burst(p, normal, 'blood'));
      else if (q < 0.8) cada(x => x.FX.confetti(p, 24));
      else { const vida = entre(0.1, 1), tam = entre(0.05, 0.6); cada(x => x.FX.spawnParticle(p, normal, 0x778899, tam, vida, -0.4, q > 0.9)); }
      for (let i = R() < 0.05 ? 26 : R() * 3 | 0; i > 0; i--) { para.x += 0.7; cada(x => x.FX.spawnTracer(p, para, q < 0.5 ? undefined : 0x52ffe6)); }
    };
    for (let i = 0; i < 1800; i++) {
      const giro = new T.Euler(Math.sin(i / 70) * 0.8, i / 50, 0, 'YXZ');
      cada(x => { x.camera.position.copy(centro); x.camera.quaternion.setFromEuler(giro); });
      const fogo = Math.sin(i / 90) > -0.4 ? 0.35 : 0;             // há pausas: a fila esvazia e enche de novo
      if (R() < fogo) nascer();
      cada(x => x.FX.update(dt));
      const antes = naOrdemDoThree(lista(A), A.camera), agora = lista(N);
      assert.equal(agora.length, antes.length, `quadro ${i}: ${agora.length} efeitos contra ${antes.length}`);
      antes.forEach((a, k) => { const d = longe(a, agora[k]); pior = Math.max(pior, d); if (d > 1e-3) ordem++; });
      const h = antes.filter(a => a.haste).length; hastes = Math.max(hastes, h); discos = Math.max(discos, antes.length - h);
      if (antes.some(a => a.soma) && antes.some(a => !a.soma)) misturados++;
      maxAntes = Math.max(maxAntes, vistas(A).length); maxAgora = Math.max(maxAgora, vistas(N).length);
      /* e o que nasce DEPOIS do update (partida online, destruição da cidade) já aparece neste quadro */
      if (R() < fogo / 2) {
        nascer();
        const a = lista(A), n = lista(N);
        assert.equal(n.length, a.length, `quadro ${i}: nasceu depois do update e não está no desenho (${n.length} contra ${a.length})`);
        /* o disco solto guardava giro e tamanho da vida anterior até o próximo update: no recém-nascido só lugar e cor se comparam */
        for (const x of a) piorNasce = Math.max(piorNasce, Math.min(...n.map(y => longe(x, y, x.haste ? 0 : 12))));
      }
    }
    for (let i = 0; i < 120; i++) cada(x => x.FX.update(dt));
    console.log(`      até ${discos} partículas e ${hastes} traçantes vivos; malhas na tela: antes até ${maxAntes}, agora até ${maxAgora}; maior diferença ${pior.toExponential(1)} (recém-nascido ${piorNasce.toExponential(1)}); ${misturados} quadros com as duas misturas; fora de ordem ${ordem}`);
    assert.deepEqual([discos, hastes], [64, 24], 'a fila nunca encheu: os limites não foram medidos');
    assert.ok(misturados > 200, 'quase nenhum quadro teve faísca e poeira juntas');
    assert.ok(maxAntes > 80, `a régua não passou de ${maxAntes} comandos: não há defeito para comparar`);
    assert.equal(maxAgora, 1, `${maxAgora} comandos de efeito num quadro`);
    assert.ok(pior < 1e-3, `o efeito saiu diferente em ${pior}`);
    assert.ok(piorNasce < 1e-3, `o recém-nascido saiu diferente em ${piorNasce}`);
    assert.equal(ordem, 0, `${ordem} efeitos fora da ordem de desenho`);
    assert.equal(vistas(N).length, 0, 'com tudo apagado ainda há comando de efeito');
  });

  it('o update não aloca nada, com as 64 vivas', () => {
    require('node:v8').setFlagsFromString('--expose-gc');
    const gc = require('node:vm').runInNewContext('gc'), usado = () => require('node:v8').getHeapStatistics().used_heap_size;
    const p = new T.Vector3(3, 2, -9), v = new T.Vector3(0, 1, 0), R = sorteio(3), aquece = palco(true).FX, { FX } = palco(true);
    for (let i = 0; i < 1900; i++) { if (i % 3 === 0) { aquece.burst(p, v, 'dirt'); aquece.burst(p, v, 'spark'); aquece.spawnTracer(p, v); } aquece.update(1 / 60); }
    for (let i = 0; i < 64; i++) FX.spawnParticle(p, v.set(R(), R(), R()), 0xffaa55, 0.1, 1e9, 0.0001, i % 2 === 0);
    /* o código só chega à forma final depois de umas 28 mil voltas; antes dela todo número quebrado é objeto, em qualquer arquivo */
    const janelas = [];
    for (let j = 0; j < 14; j++) { gc(); const a = usado(); for (let i = 0; i < 4000; i++) FX.update(1 / 60); janelas.push((usado() - a) / 4000); }
    const porQuadro = Math.min(...janelas);
    console.log(`      ${porQuadro.toFixed(1)} bytes por quadro (${janelas.map(x => x.toFixed(0)).join(' ')})`);
    assert.ok(porQuadro < 8, `${porQuadro.toFixed(0)} bytes por quadro`);
  });
});
