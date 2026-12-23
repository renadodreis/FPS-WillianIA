/* ================================================================
   QA — A LUZ DO QUADRO EM VR: UM SOL SÓ, E LUZ PONTUAL SÓ ONDE ALCANÇA.

   O DEFEITO: o preset da sessão apagava o `castShadow` das cascatas
   distantes. No shader do CSM, luz direcional SEM sombra não é "cascata
   apagada": cai no laço das luzes comuns e ilumina o mundo inteiro, sem
   sombra. No headset o sol valia ~3× perto do jogador (medido: contribuição
   2,1× na tela) e a sombra sumia lavada. Nenhum teste via, porque o que
   existia cobrava exatamente `castShadow: [true, true, false, false]`.

   E a luz pontual custava 27–32 % do quadro (scripts/vr-gpu.js): todo pixel
   PBR calculava a BRDF de todas, inclusive as de intensidade 0 e as fora do
   alcance, para somar zero.

   A ÂNCORA é o PIXEL lido do framebuffer da sessão, não a lista de luzes.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const PORT = 4130;

describe('a luz do quadro em VR', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT });
    await h.play(async () => {
      const MP = window.__MP, G = window.__game, R = MP.renderer, S = MP.scene;
      const espera = ms => new Promise(f => setTimeout(f, ms));
      await espera(1500);
      MP.setTimeScale(0);
      const gl = R.getContext(), orig = R.render.bind(R);
      let pedido = null;
      R.render = (s, c) => {
        orig(s, c);
        if (!pedido || s !== S) return;
        const w = gl.drawingBufferWidth, a = gl.drawingBufferHeight, b = new Uint8Array(w * a * 4);
        gl.readPixels(0, 0, w, a, gl.RGBA, gl.UNSIGNED_BYTE, b);
        const f = pedido; pedido = null; f({ w, a, b });
      };
      const quadro = async () => { await espera(500); return new Promise(f => { pedido = f; }); };
      const lum = q => {               // terço de baixo: chão, onde o sol bate
        let t = 0, n = 0;
        for (let y = 0; y < q.a * 0.35; y += 2) for (let x = 0; x < q.w; x += 2) {
          const i = (y * q.w + x) * 4;
          t += q.b[i] * 0.2126 + q.b[i + 1] * 0.7152 + q.b[i + 2] * 0.0722; n++;
        }
        return t / n;
      };
      window.__luz = { quadro, lum, espera, G, S, R,
        luzes: tipo => { const l = []; S.traverse(o => { if (o[tipo]) l.push(o); }); return l; } };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('o sol ilumina UMA vez: nenhuma luz direcional visível fica fora das cascatas', async t => {
    const r = await h.play(async () => {
      const { quadro, lum, luzes } = window.__luz;
      const sois = luzes('isDirectionalLight');
      const normal = lum(await quadro());
      const acesos = sois.filter(l => l.visible);
      // a referência: só as luzes que projetam sombra, que o shader trata como UM sol
      const extras = acesos.filter(l => !l.castShadow);
      extras.forEach(l => { l.visible = false; });
      const umSol = lum(await quadro());
      acesos.forEach(l => { l.visible = false; });
      const semSol = lum(await quadro());
      acesos.forEach(l => { l.visible = true; });
      await quadro();
      return { normal, umSol, semSol };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.umSol - r.semSol > 1, 'cenário: o sol nem aparece no quadro, não há o que medir');
    const vezes = (r.normal - r.semSol) / (r.umSol - r.semSol);
    assert.ok(Math.abs(vezes - 1) < 0.1, `o sol entra ${vezes.toFixed(2)}× na imagem do headset`);
  });

  it('as cascatas do shader são as que existem — e a última alcança o fim', async () => {
    const r = await h.play(() => {
      const { S, G, luzes } = window.__luz;
      const defs = new Set();
      S.traverse(o => { for (const m of [].concat(o.material || []))
        if (G.csmDebug.hasMaterial(m)) defs.add(m.defines.CSM_CASCADES); });
      return { defs: [...defs], sois: luzes('isDirectionalLight').filter(l => l.visible).length };
    });
    assert.deepEqual(r.defs, [r.sois],
      'CSM_CASCADES diferente do número de sóis: além da última cascata o chão perde o sol');
  });

  it('luz pontual fora do alcance não muda um pixel — e o shader nem a calcula', async () => {
    const r = await h.play(async () => {
      const { quadro, luzes, R, S, G } = window.__luz;
      const fora = luzes('isPointLight').filter(l => l.intensity === 0);
      const media = (p, q) => { let t = 0; for (let i = 0; i < p.b.length; i++) t += Math.abs(p.b[i] - q.b[i]); return t / p.b.length; };
      // e a cena deriva um pouco entre capturas. Efeito REAL da luz aparece em
      // toda troca liga/desliga; deriva, não — por isso o MENOR das quatro.
      const por = v => fora.forEach(l => { l.visible = v; });
      const qs = [];
      for (let k = 0; k < 5; k++) { por(k % 2 === 0); qs.push(await quadro()); }
      const dif = Math.min(...qs.slice(1).map((q, k) => media(q, qs[k])));
      // o programa que a GPU de fato recebeu
      const gl = R.getContext();
      let com = 0, sem = 0;
      S.traverse(o => { for (const m of [].concat(o.material || [])) {
        if (!G.csmDebug.hasMaterial(m)) continue;
        const p = R.properties.get(m).currentProgram;
        if (!p) continue;
        const src = gl.getShaderSource(p.fragmentShader);
        if (!/pointLights\s*\[/.test(src)) continue;
        if (/if\s*\(\s*directLight\.visible\s*\)\s*RE_Direct/.test(src)) com++; else sem++;
      } });
      return { fora: fora.length, dif, com, sem };
    });
    assert.ok(r.fora >= 1, 'cenário: nenhuma luz apagada na cena');
assert.ok(r.dif <= 0.1, `apagar luz de intensidade 0 mudou o quadro em ${r.dif.toFixed(3)}/255 na média`);
    assert.ok(r.com > 0 && r.sem === 0, `${r.sem} materiais ainda calculam a BRDF de luz que não alcança o pixel`);
  });

  it('o céu é o ÚLTIMO opaco: não pinta o que o terreno cobre logo depois', async () => {
    const seq = await h.play(async () => {
      const { S, quadro } = window.__luz;
      const seq = [], alvos = [];
      S.traverse(o => { if (o.isMesh && o.material && !o.material.transparent) alvos.push([o, o.onBeforeRender]); });
      for (const [o, f] of alvos)
        o.onBeforeRender = function (r, cena, cam, ...a) { seq.push([`${r.info.render.frame}/${cam.id}`, o.isSky ? 1 : 0]); return f.call(this, r, cena, cam, ...a); };
      await quadro();
      for (const [o, f] of alvos) o.onBeforeRender = f;
      return seq;
    });
    // por OLHO: em estéreo o segundo olho inteiro vem depois do céu do primeiro
    const quadros = new Map();
    for (const [f, ceu] of seq) quadros.set(f, [...(quadros.get(f) || []), ceu]);
    const um = [...quadros.values()].find(q => q.includes(1) && q.length > 40);
    assert.ok(um, 'cenário: nenhum quadro com céu e cena');
    const depois = um.slice(um.indexOf(1)).filter(x => !x).length;
    assert.equal(depois, 0, `${depois} opacos desenhados DEPOIS do céu: ele pagou o pixel que eles cobrem`);
  });
});
