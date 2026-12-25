/* ================================================================
   QA — glare do céu (compressão soft-Reinhard adaptativa).

   Bug: no golden hour o `mieCoefficient` sobe ~10× (0,0008 -> 0,0078) e o
   halo do sol vira uma área enorme acima do limiar do bloom (1,0). O céu
   saturava em 1/0,55 = 1,82, então TODA radiância bruta acima de 2,22
   florescia — o horizonte inteiro virava borrão branco.

   Correção: a compressão vira uniform e acompanha o próprio halo. Fora do
   golden hour o valor é EXATAMENTE o antigo.

   E o que ficou de fora daquela correção: de dia, com 1/0,55 de teto, o céu
   rente ao chão ainda passava do limiar em volta toda, e o bloom punha um véu
   branco no morro e nas árvores de 40 m em diante. Longe do sol e da lua a cor
   agora para logo abaixo do limiar (js/env.js, `horizonteSemVeu`). O último
   caso mede isso no céu desenhado, na luz linear da placa: sem a função,
   2 a 37 % do anel de 0 a 16° acima do chão passa de 1.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('Glare do céu (Chrome headless)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 3295 }); });
  after(async () => { if (h) await h.close(); });

  const noCeu = fn => h.play(fn);

  it('o céu expõe uGlare e o shader realmente usa o uniform', async () => {
    const r = await noCeu(() => {
      let ceu = null;
      window.QA.MP.scene.traverse(o => {
        if (!ceu && o.material && o.material.uniforms && o.material.uniforms.sunPosition) ceu = o;
      });
      return {
        temUniform: !!(ceu && ceu.material.uniforms.uGlare),
        declara: !!(ceu && /uniform float uGlare;/.test(ceu.material.fragmentShader)),
        usa: !!(ceu && /1\.0 \+ uGlare \* texColor/.test(ceu.material.fragmentShader)),
        semLiteralAntigo: !!(ceu && !/1\.0 \+ 0\.55 \* texColor/.test(ceu.material.fragmentShader)),
      };
    });
    assert.equal(r.temUniform, true, 'uniform uGlare ausente');
    assert.equal(r.declara, true, 'o shader não declara uGlare — compilaria quebrado');
    assert.equal(r.usa, true, 'o shader não usa uGlare na compressão');
    assert.equal(r.semLiteralAntigo, true, 'sobrou o 0.55 fixo no shader');
  });

  it('dia normal NÃO muda: sem golden hour nem chuva, a compressão é a de antes', async () => {
    const r = await noCeu(() => {
      const G = window.QA.G;
      G.Env.weather = 'limpo';
      G.Env.tod = 0.50;              // meio-dia: goldenK = 0
      window.QA.tick(4);
      let ceu = null;
      window.QA.MP.scene.traverse(o => {
        if (!ceu && o.material && o.material.uniforms && o.material.uniforms.uGlare) ceu = o;
      });
      return { glare: ceu.material.uniforms.uGlare.value, golden: G.Env.goldenK,
        base: window.QA.MP.CFG.GLARE_BASE };
    });
    assert.equal(r.golden, 0, 'pré-condição: meio-dia não é golden hour');
    assert.equal(r.glare, r.base, `compressão do dia mudou: ${r.glare} != ${r.base}`);
  });

  it('golden hour aperta a compressão até o teto configurado', async () => {
    const r = await noCeu(() => {
      const G = window.QA.G;
      G.Env.weather = 'limpo';
      G.Env.tod = 0.72;              // pico do golden hour
      window.QA.tick(4);
      let ceu = null;
      window.QA.MP.scene.traverse(o => {
        if (!ceu && o.material && o.material.uniforms && o.material.uniforms.uGlare) ceu = o;
      });
      const CFG = window.QA.MP.CFG;
      return { glare: ceu.material.uniforms.uGlare.value, golden: G.Env.goldenK,
        mie: ceu.material.uniforms.mieCoefficient.value, max: CFG.GLARE_MAX, base: CFG.GLARE_BASE };
    });
    assert.equal(r.golden, 1, 'pré-condição: tod 0.72 tem que ser golden hour pleno');
    assert.ok(r.mie > 0.007, `pré-condição: halo de Mie não cresceu (${r.mie})`);
    assert.ok(Math.abs(r.glare - r.max) < 1e-6, `compressão não chegou ao teto: ${r.glare}`);
    assert.ok(r.glare > r.base, 'compressão não apertou no golden hour');
  });

  it('a faixa de céu que floresce encolhe pelo menos 2× no golden hour', async () => {
    // brilha acima de t onde t/(1+k*t) = 1  =>  t = 1/(1-k)
    const r = await noCeu(() => {
      const CFG = window.QA.MP.CFG;
      return { base: CFG.GLARE_BASE, max: CFG.GLARE_MAX };
    });
    const limiar = k => 1 / (1 - k);
    assert.ok(r.max < 1, 'GLARE_MAX >= 1 mataria o brilho do sol por completo');
    assert.ok(limiar(r.max) >= 2 * limiar(r.base),
      `barra do bloom subiu pouco: ${limiar(r.base).toFixed(2)} -> ${limiar(r.max).toFixed(2)}`);
  });

  it('chuva também aperta (mie sobe com o clima)', async () => {
    const r = await noCeu(() => {
      const G = window.QA.G;
      G.Env.tod = 0.50;
      G.Env.weather = 'limpo'; window.QA.tick(4);
      let ceu = null;
      window.QA.MP.scene.traverse(o => {
        if (!ceu && o.material && o.material.uniforms && o.material.uniforms.uGlare) ceu = o;
      });
      const limpo = ceu.material.uniforms.uGlare.value;
      G.Env.weather = 'chuva'; window.QA.tick(400); // weatherK sobe suavizado
      return { limpo, chuva: ceu.material.uniforms.uGlare.value };
    });
    assert.ok(r.chuva > r.limpo, `chuva não apertou a compressão: ${r.limpo} -> ${r.chuva}`);
  });

  it('longe do sol o horizonte não passa do limiar do bloom, em hora nenhuma; o sol passa', async t => {
    const r = await noCeu(() => {
      const G = window.QA.G, MP = window.QA.MP, T = MP.THREE, R = MP.renderer, N = 64, alvo = new T.WebGLRenderTarget(N, N, { type: T.FloatType }), cena = new T.Scene(), lente = new T.PerspectiveCamera(30, 1, 0.1, 1000);
      let ceu = null; MP.scene.traverse(o => { if (o.material && o.material.uniforms && o.material.uniforms.sunPosition) ceu = o; });
      const saida = {}, b = new Float32Array(N * N * 4), v = new T.Vector3(), sol = new T.Vector3();
      for (const tod of [0.30, 0.42, 0.50, 0.60, 0.72]) {
        G.Env.weather = 'limpo'; G.Env.tod = tod; window.QA.tick(4);
        const pai = ceu.parent, q = { fora: 0, n: 0, pior: 0, sol: 0 }; cena.add(ceu); sol.copy(ceu.material.uniforms.sunPosition.value).normalize();
        const olha = (az, el) => { lente.position.set(0, 0, 0); lente.lookAt(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); lente.updateMatrixWorld(true); R.setRenderTarget(alvo); R.render(cena, lente); R.readRenderTargetPixels(alvo, 0, 0, N, N, b); };
        const cada = f => { for (let i = 0; i < N * N; i++) { v.set((i % N + 0.5) / N * 2 - 1, (Math.floor(i / N) + 0.5) / N * 2 - 1, 0.5).unproject(lente).normalize(); f(b[i * 4] * 0.299 + b[i * 4 + 1] * 0.587 + b[i * 4 + 2] * 0.114, v); } };
        for (let k = 0; k < 12; k++) { olha(k * Math.PI / 6, 0.14); cada((l, d) => { if (d.y < 0 || d.y > 0.28 || d.dot(sol) > 0.994) return; q.n++; if (l > 1) q.fora++; q.pior = Math.max(q.pior, l); }); }
        olha(Math.atan2(sol.z, sol.x), Math.asin(sol.y)); cada((l, d) => { if (d.dot(sol) > 0.9995) q.sol = Math.max(q.sol, l); });
        pai.add(ceu); saida[tod] = q;
      }
      R.setRenderTarget(null); return saida;
    });
    t.diagnostic(JSON.stringify(r));
    for (const [tod, q] of Object.entries(r)) {
      assert.ok(q.n > 10000, `cenário: só ${q.n} pixels de horizonte às ${tod}`);
      assert.equal(q.fora, 0, `às ${tod}, ${(q.fora / q.n * 100).toFixed(0)}% do horizonte passa do limiar (até ${q.pior.toFixed(2)}): vira véu branco no que se recorta nele`);
      assert.ok(q.sol > 1, `às ${tod} o sol chega a ${q.sol.toFixed(2)}: não floresce mais`);
    }
  });

  it('boot limpo: sem erro de console nem pageerror', () => {
    assert.deepEqual(h.pageErrors, []);
    assert.deepEqual(h.consoleErrors, []);
  });
});
