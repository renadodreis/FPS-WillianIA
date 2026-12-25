/* ================================================================
   QA — a cor do céu na tela (js/env.js, `corDoCeu`).

   O céu cru vai de 0,1 a mais de 10 e o limiar do bloom é 1. Duas queixas
   já saíram daí: o horizonte em volta toda passava do limiar e punha um véu
   branco no que se recorta nele, e a curva que segurava isso espremia
   vermelho, verde e azul no mesmo teto, então o azul virava branco.

   Este arquivo media os uniforms daquela curva (uGlare, GLARE_BASE,
   GLARE_MAX): igualdade com a própria configuração, que passava com o céu
   branco. A curva saiu, e agora se mede o céu DESENHADO, na luz linear da
   placa, que é a que o bloom lê. Os números de antes, no commit 989a198,
   estão na mensagem de cada caso.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('Cor do céu (Chrome headless)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 3295 });
    /* só o céu, sem mundo na frente, num quadro de 64 × 64 em ponto flutuante. Cada faixa é a volta toda de 0 a 16°
       acima do chão, separada pelo lado do sol (o rumo, sem a altura) */
    await h.play(() => {
      const G = window.QA.G, MP = window.QA.MP, T = MP.THREE, R = MP.renderer, N = 64;
      const alvo = new T.WebGLRenderTarget(N, N, { type: T.FloatType }), cena = new T.Scene(), lente = new T.PerspectiveCamera(30, 1, 0.1, 1000);
      let ceu = null; MP.scene.traverse(o => { if (o.material && o.material.uniforms && o.material.uniforms.sunPosition) ceu = o; });
      const b = new Float32Array(N * N * 4), v = new T.Vector3();
      const olha = (az, el) => { lente.position.set(0, 0, 0); lente.lookAt(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); lente.updateMatrixWorld(true); R.setRenderTarget(alvo); R.render(cena, lente); R.readRenderTargetPixels(alvo, 0, 0, N, N, b); };
      const cada = f => { for (let i = 0; i < N * N; i++) { v.set((i % N + 0.5) / N * 2 - 1, (Math.floor(i / N) + 0.5) / N * 2 - 1, 0.5).unproject(lente).normalize(); f(b[i * 4], b[i * 4 + 1], b[i * 4 + 2], v); } };
      const luz = (r, g, z) => r * 0.299 + g * 0.587 + z * 0.114;
      window.__ceu = (tod, clima) => {
        G.Env.weather = clima;
        for (let i = 0; i < 8; i++) { G.Env.tod = tod; G.Env.update(4, G.state.gameTime); }   // a chuva entra devagar
        G.Env.tod = tod; G.Env.update(1e-4, G.state.gameTime);
        const pai = ceu.parent; cena.add(ceu);
        const U = ceu.material.uniforms, sol = U.sunPosition.value.clone().normalize(), plano = Math.hypot(sol.x, sol.z);
        const q = { fora: 0, n: 0, pior: 0, sat: 0, sol: 0, lua: 0, luzes: [], poente: [0, 0, 0], oposto: [0, 0, 0] };
        for (let k = 0; k < 12; k++) {
          olha(k * Math.PI / 6, 0.14);
          cada((r, g, z, d) => {
            if (d.y < 0 || d.y > 0.28 || d.dot(sol) > 0.994) return;
            const l = luz(r, g, z), lado = (d.x * sol.x + d.z * sol.z) / plano / Math.hypot(d.x, d.z);
            q.n++; if (l > 1) q.fora++; q.pior = Math.max(q.pior, l); q.luzes.push(l);
            q.sat += 1 - Math.min(r, g, z) / Math.max(r, g, z);
            const onde = d.y < 0.12 && (lado > 0.7 ? q.poente : lado < -0.7 ? q.oposto : null);
            if (onde) { onde[0] += r; onde[1] += g; onde[2] += z; }
          });
        }
        for (const [nome, a] of [['sol', sol], ['lua', U.uLua.value]]) { olha(Math.atan2(a.z, a.x), Math.asin(a.y)); cada((r, g, z, d) => { if (d.dot(a) > 0.9995) q[nome] = Math.max(q[nome], luz(r, g, z)); }); }
        pai.add(ceu); R.setRenderTarget(null);
        q.luzes.sort((x, y) => x - y);
        return { fora: q.fora, n: q.n, pior: q.pior, sat: q.sat / q.n, sol: q.sol, lua: q.lua, meio: q.luzes[q.luzes.length >> 1], calor: q.poente[0] / q.poente[2], calorOposto: q.oposto[0] / q.oposto[2] };
      };
      /* o lago sozinho, visto da margem (olho a 1,7 m, olhando pouco abaixo do horizonte), em volta toda */
      let lago = null; MP.scene.traverse(o => { if (o.material && o.material.uniforms && o.material.uniforms.uShallow) lago = o; });
      window.__lago = (tod, clima) => {
        const { calor } = window.__ceu(tod, clima), pai = lago.parent, q = [0, 0, 0]; let n = 0;
        cena.add(lago);
        for (let k = 0; k < 6; k++) {
          olha(k * Math.PI / 3, 0); lente.position.set(0, lago.position.y + 1.7, 0); lente.updateMatrixWorld(true); R.setRenderTarget(alvo); R.render(cena, lente); R.readRenderTargetPixels(alvo, 0, 0, N, N, b);
          for (let i = 0; i < N * N / 2 - N; i++) { n++; for (let j = 0; j < 3; j++) q[j] += b[i * 4 + j]; }   // a metade de baixo do quadro
        }
        pai.add(lago); R.setRenderTarget(null);
        return { ceu: calor, lago: q[0] / q[2], barro: q[1] / q[2], brilho: luz(...q) / n };
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('longe do sol o horizonte não passa do limiar do bloom, em hora nenhuma; o sol passa', async t => {
    const r = await h.play(() => Object.fromEntries([0.30, 0.42, 0.50, 0.60, 0.72].map(tod => [tod, window.__ceu(tod, 'limpo')])));
    t.diagnostic(JSON.stringify(r));
    for (const [tod, q] of Object.entries(r)) {
      assert.ok(q.n > 10000, `cenário: só ${q.n} pixels de horizonte às ${tod}`);
      assert.equal(q.fora, 0, `às ${tod}, ${(q.fora / q.n * 100).toFixed(0)}% do horizonte passa do limiar (até ${q.pior.toFixed(2)}): vira véu branco no que se recorta nele`);
      assert.ok(q.sol > 1, `às ${tod} o sol chega a ${q.sol.toFixed(2)}: não floresce mais`);
    }
  });

  it('o horizonte do dia é azul, e não branco; com chuva fica cinza', async t => {
    const r = await h.play(() => [0.42, 0.50, 0.60].map(tod => [tod, window.__ceu(tod, 'limpo'), window.__ceu(tod, 'chuva')]));
    for (const [tod, limpo, chuva] of r) {
      t.diagnostic(`às ${tod}: cor ${limpo.sat.toFixed(2)} no tempo limpo e ${chuva.sat.toFixed(2)} na chuva`);
      assert.ok(limpo.sat > 0.6, `às ${tod} a cor do horizonte é ${limpo.sat.toFixed(2)} (0 é branco; espremido canal por canal dava 0,41 a 0,44)`);
      assert.ok(chuva.sat < limpo.sat - 0.15, `às ${tod} o céu de chuva tem cor ${chuva.sat.toFixed(2)} contra ${limpo.sat.toFixed(2)} do limpo: chove de céu azul`);
    }
  });

  it('o lago espelha o céu: azul de dia, cinza na chuva, malva no entardecer', async t => {
    const r = await h.play(() => ({ dia: window.__lago(0.42, 'limpo'), chuva: window.__lago(0.42, 'chuva'), tarde: window.__lago(0.72, 'limpo'), noite: window.__lago(0.90, 'limpo') }));
    t.diagnostic(Object.entries(r).map(([k, q]) => `${k}: vermelho/azul ${q.lago.toFixed(2)} no lago e ${q.ceu.toFixed(2)} no céu, verde/azul ${q.barro.toFixed(2)}, brilho ${q.brilho.toFixed(3)}`).join('; '));
    assert.ok(r.dia.lago < 0.4, `de dia o vermelho do lago é ${r.dia.lago.toFixed(2)} do azul debaixo de um céu de ${r.dia.ceu.toFixed(2)}: água cinza (era 0,54)`);
    assert.ok(r.chuva.lago > r.dia.lago + 0.15, `na chuva o lago tem ${r.chuva.lago.toFixed(2)} e no tempo limpo ${r.dia.lago.toFixed(2)}: lago azul debaixo de céu de chuva`);
    assert.ok(r.tarde.lago > r.dia.lago * 2.5, `no entardecer o vermelho do lago é ${r.tarde.lago.toFixed(2)} do azul e de dia ${r.dia.lago.toFixed(2)}: o sol se põe e a água não muda`);
    assert.ok(r.tarde.barro < 0.93, `no entardecer o verde do lago é ${r.tarde.barro.toFixed(2)} do azul: água cor de barro (era 1,04)`);
    // o teto do brilho: o lago espelha o céu, e com 0,378 ele ficava mais claro que a areia, um rosa-leite
    for (const k of ['dia', 'tarde']) assert.ok(r[k].brilho > 0.27 && r[k].brilho < 0.32, `${k}: o brilho do lago é ${r[k].brilho.toFixed(3)} (era 0,287 de dia e 0,293 no entardecer)`);
  });

  it('no fim da tarde o sol se põe laranja, de frente para a fachada do morro', async t => {
    const r = await h.play(() => {
      const { MP, G } = window.QA, A = MP.heightAt, f = { x: 0, z: 0 };
      // para onde o morro desce: a fachada olha para lá. Sai do relevo, que não sabe onde o sol anda
      for (let x = 480; x <= 530; x += 5) for (let z = 0; z <= 45; z += 5) { f.x += A(x - 4, z) - A(x + 4, z); f.z += A(x, z - 4) - A(x, z + 4); }
      const m = Math.hypot(f.x, f.z), bate = tod => {
        window.__ceu(tod, 'limpo'); G.tick(1e-5);
        let l = null; MP.scene.traverse(o => { if (o.isDirectionalLight && o.intensity > 0) l = o; });
        const d = l.position.clone().sub(l.target.position).normalize();
        return (d.x * f.x + d.z * f.z) / m;
      };
      return { fachada: [f.x / m, f.z / m], manha: bate(0.28), tarde: bate(0.72), ceu: window.__ceu(0.72, 'limpo') };
    });
    t.diagnostic(`fachada ${r.fachada.map(v => v.toFixed(2))}; luz nela ${r.manha.toFixed(2)} às 0.28 e ${r.tarde.toFixed(2)} às 0.72; vermelho/azul ${r.ceu.calor.toFixed(2)} do lado do sol e ${r.ceu.calorOposto.toFixed(2)} do outro`);
    assert.ok(r.tarde > 0.6, `às 0.72 a luz bate na fachada com ${r.tarde.toFixed(2)}: o morro fica no escuro na hora mais bonita (com o sol se pondo atrás dele era -0,96)`);
    assert.ok(r.manha < 0, `às 0.28 a luz bate na fachada com ${r.manha.toFixed(2)}: o sol nasce e se põe do mesmo lado`);
    assert.ok(r.ceu.calor > 2.5, `do lado do sol o vermelho é ${r.ceu.calor.toFixed(2)} vezes o azul: entardecer cinza (era 1,17)`);
    assert.ok(r.ceu.calor > r.ceu.calorOposto * 2, `os dois lados do céu têm a mesma cor (${r.ceu.calor.toFixed(2)} e ${r.ceu.calorOposto.toFixed(2)})`);
  });

  it('de noite o sol some do céu, com tempo limpo ou chuva, e a lua fica', async t => {
    const r = await h.play(() => [0.76, 0.78, 0.90, 0.20].flatMap(tod => ['limpo', 'chuva'].map(c => [tod, c, window.__ceu(tod, c)])));
    for (const [tod, clima, q] of r) {
      t.diagnostic(`às ${tod}, ${clima}: horizonte ${q.meio.toFixed(2)}, o mais claro ${q.pior.toFixed(2)}, onde o sol está ${q.sol.toFixed(2)}, lua ${q.lua.toFixed(2)}`);
      assert.ok(Math.max(q.pior, q.sol) < 0.45, `às ${tod} (${clima}) há um clarão de ${Math.max(q.pior, q.sol).toFixed(2)} no horizonte de ${q.meio.toFixed(2)}: o sol ficou aceso (era 1,82, e 0,97 em volta)`);
      assert.ok(q.meio > 0.135, `às ${tod} (${clima}) o horizonte caiu para ${q.meio.toFixed(3)}: gente em pé some contra ele`);
      if (clima === 'limpo') assert.ok(q.lua > 1, `às ${tod} a lua chega a ${q.lua.toFixed(2)}: não floresce`);
    }
  });

  it('boot limpo: sem erro de console nem pageerror', () => {
    assert.deepEqual(h.pageErrors, []);
    assert.deepEqual(h.consoleErrors, []);
  });
});
