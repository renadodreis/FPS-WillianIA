/* ================================================================
   QA — O ATALHO DO FOSCO E A NUVEM POR TEXTURA NÃO MUDAM O QUADRO.

   js/luzpontual.js tira o especular de quem não reflete, e js/nuvens.js troca
   o ruído calculado por uma textura. Os dois existem para custar menos: a tela
   tem de continuar a mesma. A ÂNCORA é o próprio three: o mesmo quadro é
   desenhado com o shader dele, e a diferença é medida em pixel.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

const PORT = 4182;

describe('atalhos de shader contra o shader do three', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: PORT, viewport: { width: 960, height: 540 } });
    await h.play(() => {
      const G = window.__game, MP = window.__MP, R = MP.renderer, S = MP.scene, cam = MP.camera, C = MP.THREE.ShaderChunk;
      const gl = R.getContext();
      const quadro = () => {
        R.setRenderTarget(null); R.render(S, cam);
        const w = gl.drawingBufferWidth, a = gl.drawingBufferHeight, b = new Uint8Array(w * a * 4);
        gl.readPixels(0, 0, w, a, gl.RGBA, gl.UNSIGNED_BYTE, b);
        return { w, a, b };
      };
      window.__F = {
        quadro,
        pose: (x, z, alto) => { window.QA.reset(x, z); window.QA.tick(30); cam.position.y += alto; cam.lookAt(x + 30, cam.position.y - 4, z + 30); cam.updateMatrixWorld(true); MP.setTimeScale(0); },
        /* o shader original: o limiar do fosco sobe para onde ninguém chega */
        original: f => {
          const nomes = ['lights_physical_pars_fragment', 'lights_fragment_maps'], a = nomes.map(n => C[n]);
          const trocou = nomes.every(n => C[n].includes('roughness >= 0.7'));
          nomes.forEach(n => { C[n] = C[n].replaceAll('roughness >= 0.7', 'roughness >= 9.7'); });
          const ms = new Set(); S.traverse(o => { for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial) ms.add(m); });
          const k = new Map();
          for (const m of ms) { const o = m.customProgramCacheKey.bind(m); k.set(m, m.customProgramCacheKey); m.customProgramCacheKey = () => o() + '|orig'; m.needsUpdate = true; }
          const r = f();
          nomes.forEach((n, i) => { C[n] = a[i]; });
          for (const m of ms) { m.customProgramCacheKey = k.get(m); m.needsUpdate = true; }
          return { r, trocou, materiais: ms.size };
        },
        dif: (p, q) => {
          const d = []; let soma = 0;
          for (let i = 0; i < p.b.length; i += 4) { const x = Math.max(Math.abs(p.b[i] - q.b[i]), Math.abs(p.b[i + 1] - q.b[i + 1]), Math.abs(p.b[i + 2] - q.b[i + 2])); d.push(x); soma += x; }
          d.sort((x, y) => x - y);
          return { media: +(soma / d.length).toFixed(2), p99: d[Math.floor(d.length * 0.99)] };
        },
        cidade: G.Structures.heliSpot,
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  for (const pose of ['campo', 'cidade']) {
    it(`fosco (${pose}): o quadro é o do three, a menos de 2 níveis em média`, async t => {
      const r = await h.play(pose => {
        const F = window.__F, c = F.cidade;
        if (pose === 'campo') F.pose(30, 30, 0); else F.pose(c.x, c.z, 0);
        const a = F.quadro(), b = F.quadro();
        const o = F.original(() => F.quadro());
        return { ruido: F.dif(a, b), dif: F.dif(b, o.r), trocou: o.trocou, materiais: o.materiais };
      }, pose);
      t.diagnostic(JSON.stringify(r));
      assert.ok(r.trocou && r.materiais > 20, 'cenário: o shader original não chegou a ser desenhado');
      assert.ok(r.dif.media > r.ruido.media, 'cenário: os dois caminhos deram o mesmo quadro bit a bit, então o atalho não está ligado');
      assert.ok(r.dif.media < 2, `o quadro mudou ${r.dif.media} níveis em média`);
      assert.ok(r.dif.p99 <= 10, `1 % dos pixels mudou mais de ${r.dif.p99} níveis`);
    });
  }

  it('nuvens: a mesma cobertura e o mesmo contraste do ruído calculado', async t => {
    const r = await h.play(() => {
      const F = window.__F, MP = window.__MP, S = MP.scene, cam = MP.camera;
      F.pose(30, 30, 40); cam.rotation.set(0.9, 2.2, 0, 'YXZ'); cam.updateMatrixWorld(true);
      let ceu; S.traverse(o => { if (o.material && o.material.uniforms && o.material.uniforms.cloudCoverage) ceu = o; });
      const m = ceu.material, novo = m.fragmentShader;
      const est = q => { let s = 0, s2 = 0, n = 0; for (let i = 0; i < q.b.length; i += 4) { const l = q.b[i] * 0.2126 + q.b[i + 1] * 0.7152 + q.b[i + 2] * 0.0722; s += l; s2 += l * l; n++; } return { media: s / n, dp: Math.sqrt(s2 / n - (s / n) ** 2) }; };
      const cob = m.uniforms.cloudCoverage.value;
      const tex = est(F.quadro());
      m.uniforms.cloudCoverage.value = 0; const limpo = est(F.quadro()); m.uniforms.cloudCoverage.value = cob;
      m.fragmentShader = novo.replace(/return texture2D\( uRuido[^;]*;/, `
        float a = hash( i ), b = hash( i + vec2( 1.0, 0.0 ) ), c = hash( i + vec2( 0.0, 1.0 ) ), d = hash( i + vec2( 1.0, 1.0 ) );
        f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );`);
      const trocou = m.fragmentShader !== novo; m.needsUpdate = true;
      const calc = est(F.quadro());
      m.fragmentShader = novo; m.needsUpdate = true;
      return { tex, calc, limpo, trocou };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.trocou, 'cenário: o ruído calculado não voltou');
    assert.ok(Math.abs(r.calc.dp - r.limpo.dp) + Math.abs(r.calc.media - r.limpo.media) > 1, 'cenário: não há nuvem na vista');
    assert.ok(Math.abs(r.tex.media - r.calc.media) < 4, `brilho do céu ${r.tex.media.toFixed(1)} contra ${r.calc.media.toFixed(1)}`);
    assert.ok(Math.abs(r.tex.dp - r.calc.dp) < 4, `contraste ${r.tex.dp.toFixed(1)} contra ${r.calc.dp.toFixed(1)}`);
  });
});
