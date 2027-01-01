/* ================================================================
   O QUE O MENU PREPARA SAI EM FATIAS. Num processador 4× mais lento, quatro
   trabalhos do carregamento caíam inteiros num quadro, no menu ou, para quem
   clica cedo, nos primeiros segundos de jogo:
     - a subida do atlas do morro para a placa (2048 × 2048): 77 a 113 ms de
       `texSubImage2D` numa chamada só;
     - a planta do telhado do mercado e do refúgio, no quadro em que o modelo
       chega: com ela, o do refúgio passava de 0,35 s;
     - a montagem de cada modelo de carro, com o recorte das rodas: 0,16 s;
     - a esfera da animação do Visitante, 33 poses: 0,2 a 0,36 s.

   ÂNCORAS, nenhuma do código testado: o que o WebGL recebe (e o que a placa
   devolve lida de volta), a chegada do sítio e
   do telhado (`Structures.sites`, `Cover.addRoofMask`) e em quantas tarefas seguidas a conta dele saiu, o `AnimationMixer` e
   a fronteira de tarefa (uma microtarefa posta na primeira pose só roda quando
   a tarefa acaba). Que o resultado é o mesmo de antes dizem, pela tela e pela
   chuva, test/carro-provisorio, test/chuva-sob-teto e os do morro.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

const ESPIA = `(() => {
  const R = window.__fatias = { q: 0, atlas: [], sitios: [], tetos: [], carros: [], poses: [] };
  { const f = () => { R.q++; requestAnimationFrame(f); }; requestAnimationFrame(f); }
  /* em que elo da corrente está a tarefa de agora: a que marca a seguinte com folga é a mesma conta, um elo adiante */
  let elo = 0; const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => { const n = ms > 0 ? elo + 1 : 1; return st(typeof f === 'function' ? (...x) => { elo = n; return f(...x); } : f, ms, ...a); };
  const K = WebGL2RenderingContext.prototype, ts = K.texSubImage2D;
  K.texSubImage2D = function (...a) { if (a.length >= 9 && ArrayBuffer.isView(a[8]) && a[4] >= 1024) R.atlas.push([R.q, a[4] * a[5], a[4], a[5]]); return ts.apply(this, a); };
  const iv = setInterval(() => { const G = window.__game, MP = window.__MP; if (!G || !MP || !G.Car || !G.Cover) return; clearInterval(iv);
    /* o carro fica pronto na mesma corrente em que a última tarefa da montagem dele acabou */
    for (const v of G.Car.vehicles) { let m = v.modelStatus; R.carros.push([v.cfg.name, m, 0]); const i = R.carros.length - 1; Object.defineProperty(v, 'modelStatus', { configurable: true, enumerable: true, get: () => m, set: x => { m = x; R.carros[i] = [v.cfg.name, x, elo]; } }); }
    const ss = G.Structures.sites, ps = ss.push; ss.push = function (...a) { for (const s of a) if (s && (s.type === 'mercado' || s.type === 'refúgio')) R.sitios.push([s.type, R.q]); return ps.apply(this, a); };
    const rm = G.Cover.addRoofMask; G.Cover.addRoofMask = function (a) { if (a.sourceId === 'poi') R.tetos.push([R.q, a.x, a.z, elo]); return rm.call(this, a); };
    /* as poses do Visitante: cada mistura nova é uma tarefa nova quando a microtarefa da anterior já rodou */
    const AM = MP.THREE.AnimationMixer.prototype, up = AM.update; let tarefa = 0, aberta = false;
    AM.update = function (dt) { if (this.getRoot && this.getRoot().isObject3D && !this.getRoot().parent) { if (!aberta) { aberta = true; tarefa++; queueMicrotask(() => { aberta = false; }); } R.poses.push([tarefa, R.q]); } return up.call(this, dt); };
  }, 2);
})();`;

describe('o que o menu prepara sai em fatias', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: 4241, autoStart: false, online: false, query: '?tier=alto', initScripts: [ESPIA] });
    await h.page.waitForFunction('!window.__game.Structures.favela.desenho.falta && window.__game.prewarm.pronto(["pos0"]) && window.__game.VistaVeiculo.preparado && window.__fatias.tetos.length >= window.__fatias.sitios.length && window.__fatias.sitios.length >= 1 && window.__fatias.poses.length >= 32',
      { timeout: 180000, polling: 200 });
    r = await h.page.evaluate(() => window.__fatias);
  });
  after(async () => { if (h) await h.close(); });

  it('o atlas do morro sobe em faixas, e a placa guarda os mesmos bytes, com os níveis de baixo', async t => {

    const placa = await h.play(() => {
      const MP = window.__MP, gl = MP.renderer.getContext(), tex = window.__game.Structures.favela.desenho.uniforms.uAtlas.value, w = MP.renderer.properties.get(tex).__webglTexture;
      const fnv = a => { let x = 2166136261 >>> 0; for (let i = 0; i < a.length; i++) { x ^= a[i]; x = Math.imul(x, 16777619) >>> 0; } return x; };
      const fb = gl.createFramebuffer(), antes = gl.getParameter(gl.FRAMEBUFFER_BINDING), L = tex.image.width, A = tex.image.height, nivel = n => {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, w, n);
        const a = new Uint8Array((L >> n) * (A >> n) * 4); gl.readPixels(0, 0, L >> n, A >> n, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      const n0 = nivel(0), n1 = nivel(1), media = a => a.reduce((s, v) => s + v, 0) / a.length;
      gl.bindFramebuffer(gl.FRAMEBUFFER, antes); gl.deleteFramebuffer(fb);
      return { L, A, igual: fnv(n0) === fnv(tex.image.data), m0: media(n0), m1: media(n1), versao: tex.version };
    });
    /* a faixa é a unidade: quantas cabem num quadro é o orçamento do `adiantar` (num PC rápido sobem quase todas
       juntas, em poucos ms; num processador 4× mais lento, uma por quadro) */
    const doAtlas = r.atlas.filter(x => x[2] === placa.L), por = new Map(); for (const [q, px] of doAtlas) por.set(q, (por.get(q) || 0) + px);
    const total = placa.L * placa.A, maior = Math.max(...doAtlas.map(x => x[1]));
    t.diagnostic(JSON.stringify({ ...placa, chamadas: doAtlas.map(x => x[3]).join(' '), outras: r.atlas.filter(x => x[2] !== placa.L).map(x => x[2] + 'x' + x[3]).join(' '), quadros: por.size, maiorNoQuadro: Math.max(...por.values()), maior }));
    assert.ok(doAtlas.length >= 1 && [...por.values()].reduce((s, v) => s + v, 0) >= total, 'cenário: o atlas não subiu');
    assert.ok(maior <= total / 4, `${(maior / total * 100).toFixed(0)} % do atlas numa chamada só`);
    assert.ok(placa.igual, 'o nível 0 da placa não é o dado do atlas');
    assert.ok(Math.abs(placa.m1 - placa.m0) < 0.1 * placa.m0, `nível 1 com média ${placa.m1.toFixed(1)} contra ${placa.m0.toFixed(1)} do nível 0: os níveis de baixo não saíram do atlas inteiro`);
  });

  it('a planta do telhado do mercado e do refúgio não chega no quadro do modelo', t => {
    t.diagnostic(JSON.stringify({ sitios: r.sitios, tetos: r.tetos.map(x => x[0]), tarefas: r.tetos.map(x => x[3]) }));
    assert.ok(r.sitios.some(s => s[0] === 'mercado'), 'cenário: o mercado não chegou');
    assert.equal(r.tetos.length, r.sitios.length, 'um telhado por modelo');
    r.sitios.forEach(([tipo, q], i) => assert.ok(r.tetos[i][0] > q, `${tipo}: o telhado no quadro ${r.tetos[i][0]}, o modelo no ${q}`));
    assert.ok(Math.max(...r.tetos.map(x => x[3])) >= 2, 'a conta do telhado inteira numa tarefa só');   // a do refúgio: 27 ms num PC, em tarefas de 4
  });

  it('a montagem de cada modelo de carro (o recorte das rodas) sai em várias tarefas', t => {
    const por = {}; for (const [n, , k] of r.carros) por[n] = Math.max(por[n] || 0, k);
    t.diagnostic(JSON.stringify(por));
    assert.ok(r.carros.every(c => c[1] === 'ready'), `cenário: ${JSON.stringify(r.carros)}`);
    for (const [n, k] of Object.entries(por)) assert.ok(k >= 2, `${n}: montado em ${k} tarefa`);   // 0: já estava pronto quando a espia chegou
  });

  it('as poses da esfera do Visitante saem em tarefas diferentes', t => {
    const por = new Map(); for (const [k] of r.poses) por.set(k, (por.get(k) || 0) + 1);
    t.diagnostic(JSON.stringify({ poses: r.poses.length, tarefas: por.size, maior: Math.max(0, ...por.values()), quadros: new Set(r.poses.map(p => p[1])).size }));
    assert.ok(r.poses.length >= 32, `cenário: ${r.poses.length} poses medidas`);
    /* quantas cabem numa tarefa é o orçamento de 4 ms de `aosPoucos`: num PC rápido são várias, nunca todas */
    assert.ok(Math.max(...por.values()) <= r.poses.length / 2, `${Math.max(...por.values())} de ${r.poses.length} poses numa tarefa só`);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
