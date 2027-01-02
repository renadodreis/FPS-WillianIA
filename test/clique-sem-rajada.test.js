/* ================================================================
   O CLIQUE NO SOLO NÃO LIGA UMA RAJADA DE PROGRAMAS NUM QUADRO SÓ. O clique
   fica guardado até a fila do solo esvaziar (game.js, `pedirSolo`, no máximo
   1 s), e o `flush` do menu segue rodando nesse tempo. Numa rede lenta o que
   chegou no menu ainda está por ligar, e o `flush` ligava tudo de uma vez:
   num celular de 844 × 390, processador 4× mais lento e rede de 1,6 Mbit/s,
   29 programas num quadro de 450 ms logo depois do clique (os vizinhos, 150
   a 350). Agora o flush começa no quadro seguinte ao clique e vai em pedaços
   até o teto dele, e o que sobrar no teto sai de uma vez, como antes: a
   entrada não espera mais. A conta dos pedaços, quadro a quadro, está em
   test/prewarm (relógio do teste).

   O cenário é posto pelo teste, sem depender da hora em que o modelo chega:
   30 malhas de programa próprio entram na cena no instante do clique, numa
   camada que a câmera não desenha (assim só o `flush` as liga: o desenho e as
   fatias dos contextos não olham essa camada).

   ÂNCORAS, nenhuma do código testado: o `linkProgram` do WebGL (com o nome do
   shader de cada malha do teste), o quadro do navegador
   (`requestAnimationFrame`), o relógio do clique e a escrita de
   `state.started`. Porta do sistema.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

const N = 30;
const ESPIA = `(() => {
  const R = window.__raj = { q: 0, links: [], clique: 0, comecou: 0, tClique: 0, tComecou: 0, flushes: [] };
  { const f = () => { R.q++; requestAnimationFrame(f); }; requestAnimationFrame(f); }
  const K = WebGL2RenderingContext.prototype, lk = K.linkProgram, src = K.shaderSource, at = K.attachShader;
  K.shaderSource = function (h, t) { h.__t = t; return src.call(this, h, t); };
  K.attachShader = function (p, h) { (p.__h = p.__h || []).push(h.__t || ''); return at.call(this, p, h); };
  K.linkProgram = function (p) { const nome = ((p.__h || []).join().match(/#define SHADER_NAME (\\S+)/) || [])[1] || ''; R.links.push([R.q, nome, R.comecou > 0]); return lk.call(this, p); };
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#btnNew')) { R.clique = R.q; R.tClique = performance.now(); R.porPor && R.porPor(); } }, true);
  const iv = setInterval(() => { const G = window.__game; if (!G || !G.state || !G.prewarm) return; clearInterval(iv);
    const S = G.state; let v = S.started;
    Object.defineProperty(S, 'started', { configurable: true, get: () => v, set(x) { if (x && !v) { R.comecou = R.q; R.tComecou = performance.now(); } v = x; } });
    /* cada flush: o quadro, quando começou e quando acabou */
    const f = G.prewarm.flush; G.prewarm.flush = function (...a) { const x = { q: R.q, t0: performance.now(), t1: 0 }; R.flushes.push(x);
      return Promise.resolve(f.apply(this, a)).finally(() => { x.t1 = performance.now(); }); }; }, 5);
})();`;

describe('o clique no solo não liga uma rajada de programas num quadro só', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h, p, r;
  const erros = [];
  before(async () => {
    h = await bootGame({ port: 0, autoStart: false, online: false });
    await h.page.goto('about:blank');
    p = await h.browser.newPage();
    p.on('pageerror', e => erros.push(String(e)));
    await p.evaluateOnNewDocument(ESPIA);
    await p.setViewport({ width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 2, isLandscape: true });
    await p.goto(`http://localhost:${h.port}/`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!document.getElementById("btnNew") && !!window.__game && !document.getElementById("btnNew").classList.contains("disabled")', { timeout: 150000, polling: 200 });
    /* as malhas do teste: programa próprio cada uma (o nome do shader é a marca), fora da camada da câmera */
    await p.evaluate(n => {
      const MP = window.__MP, T = MP.THREE, g = new T.BoxGeometry(0.1, 0.1, 0.1);
      window.__raj.porPor = () => { for (let i = 0; i < n; i++) {
        const m = new T.Mesh(g, new T.ShaderMaterial({ name: 'rajada' + i, defines: { RAJADA: i }, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: 'void main() { gl_FragColor = vec4(float(RAJADA) / 64.0, 0.0, 0.0, 1.0); }' }));
        m.layers.set(31); MP.scene.add(m); } };
    }, N);
    const cdp = await p.target().createCDPSession();
    const c = await p.evaluate(() => { const b = document.getElementById('btnNew').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    try {
      /* o clique cai 250 ms depois do começo de um flush já acabado, a hora ruim: na vez seguinte (o menu faz um por
         segundo) sobravam 200 ms até o prazo, um quadro, e tudo caía nele ({"4":30}, [6,24]). Com o clique o flush
         começa no quadro seguinte, seja qual for a hora. (Clicando 800 ms depois, a vez seguinte caía no começo da janela,
         e o teste passava sem isso.) */
      for (let i = 0; ; i++) {
        const f = await p.evaluate(() => { const F = window.__raj.flushes, x = F[F.length - 1]; return x && x.t1 ? { t0: x.t0, t1: x.t1, agora: performance.now() } : null; });
        if (f && f.agora - f.t0 < 200) { await new Promise(ok => setTimeout(ok, Math.max(0, 250 - (f.agora - f.t0)))); break; }
        if (i > 400) throw new Error('cenário: nenhum flush curto no menu');
        await new Promise(ok => setTimeout(ok, 25));
      }
      await p.mouse.click(c[0], c[1]);
      await p.waitForFunction('window.__raj.comecou > 0', { timeout: 30000, polling: 100 });
      await p.evaluate(() => new Promise(f => setTimeout(f, 1500)));
    } finally { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
    r = await p.evaluate(() => { const R = window.__raj, dele = R.links.filter(l => /^rajada\d+$/.test(l[1])), porQuadro = {};
      for (const [q] of dele) porQuadro[q - R.clique] = (porQuadro[q - R.clique] || 0) + 1;
      return { porQuadro, ligados: dele.length, noJogo: dele.filter(l => l[2]).length, espera: Math.round(R.tComecou - R.tClique), quadros: R.comecou - R.clique,
        flushes: R.flushes.filter(x => x.q >= R.clique && x.q <= R.comecou).map(x => x.q - R.clique) }; });
  });
  after(async () => { if (h) await h.close(); });

  it('o que o flush liga com o clique esperando sai em pedaços, e tudo antes de o jogo começar', t => {
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.flushes.length >= 1 && r.quadros >= 3, `cenário: nenhum flush entre o clique e a entrada, ou a entrada em ${r.quadros} quadros`);
    assert.equal(r.ligados, N, `cenário: ${r.ligados} dos ${N} programas do teste ligados`);
    assert.equal(r.noJogo, 0, `${r.noJogo} programa(s) do teste ligado(s) depois de o jogo começar`);
    const pior = Math.max(...Object.values(r.porQuadro));
    /* em pedaços pelos quadros que faltam até o teto: com 3 quadros ou mais, nenhum leva a metade */
    assert.ok(pior <= N / 2, `${pior} dos ${N} programas ligados num quadro só: ${JSON.stringify(r.porQuadro)}`);
  });

  it('a entrada não espera mais por isso', t => {
    t.diagnostic(JSON.stringify({ espera: r.espera }));
    assert.ok(r.espera <= 1600, `o jogo levou ${r.espera} ms para entrar`);
  });

  it('nenhum erro de página', () => assert.deepEqual(erros, []));
});
