/* ================================================================
   O TOQUE EM JOGAR SÓ DESTRAVA O SOM. No celular o primeiro gesto da página
   costuma ser o JOGAR, e o navegador só solta o áudio dentro de um gesto. O
   toque montava o som inteiro (js/sfx.js, `init`): o AudioContext, os
   barramentos, os compressores, a acústica, o buffer de ruído. Num
   processador 4× mais lento, 100 a 104 ms dentro do toque (57 só do
   construtor do AudioContext), e a tarefa dele passava de 110 ms.

   O construtor não precisa de gesto: quem precisa é o `resume`. O grafo se
   monta com o menu na tela e o toque o adota. Nada pode soar antes (o
   contexto fica fora do alcance dos sons até o gesto), nem mudar: o grafo é
   o mesmo, nó por nó, e o ruído tira do sorteio o mesmo tanto, na mesma hora.

   ÂNCORAS, nenhuma do código testado: o construtor do AudioContext e os
   `create*` do BaseAudioContext (quantos nós, de que tipo, em que tarefa), o
   toque do DevTools (`Input.dispatchTouchEvent`), o `resume` com a ativação
   do usuário (`navigator.userActivation`), a taxa de amostragem do contexto
   e o grafo que o código ANTERIOR montava, contado nó por nó (215ceaa).
   Porta do sistema.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { criarDedos } = require('./helpers/toque');

/* o grafo do `init` em 215ceaa (montado inteiro no gesto), por tipo de nó */
const GRAFO_DE_ANTES = { createGain: 15, createBiquadFilter: 3, createDynamicsCompressor: 3, createWaveShaper: 1, createDelay: 5, createStereoPanner: 5, createBuffer: 1 };
/* só o grafo do `init` faz estes; a trilha do menu, que nasce no toque, não */
const SO_DO_GRAFO = ['createDynamicsCompressor', 'createWaveShaper', 'createDelay', 'createStereoPanner', 'createBuffer'];

const ESPIA = `(() => {
  const R = window.__som = { ctores: [], nos: [], resumes: [], gesto: 0, toque: 0 };
  const AC = window.AudioContext;
  /* A REGRA DO CELULAR (a do Chrome, "Autoplay policy"): o contexto criado fora de um gesto nasce suspenso, e o resume só
     vale dentro de um. O Chrome sem cabeça deixa tocar sempre (nem a bandeira --autoplay-policy muda isso), e a ativação do
     navegador não serve de régua: o puppeteer avalia com gesto, e cada espera da bancada ativa a página. O gesto aqui é a
     tarefa do toque do DevTools */
  const rs = AC.prototype.resume;
  window.AudioContext = function (...a) { const c = new AC(...a); R.ctores.push({ gesto: R.gesto > 0 }); R.c = c; if (!(R.gesto > 0)) c.suspend(); return c; };
  window.AudioContext.prototype = AC.prototype;
  const B = BaseAudioContext.prototype;
  for (const k of Object.getOwnPropertyNames(B)) { if (!/^create/.test(k) || typeof B[k] !== 'function') continue;
    const f = B[k]; B[k] = function (...a) { if (this === R.c) R.nos.push([k, R.gesto > 0]); return f.apply(this, a); }; }
  AC.prototype.resume = function (...a) { const g = R.gesto > 0; R.resumes.push([g, navigator.userActivation.isActive]); return g ? rs.apply(this, a) : new Promise(() => {}); };
  /* a tarefa do toque: do pointerdown (este ouvinte vem antes de todos) até a tarefa seguinte */
  document.addEventListener('pointerdown', () => { R.gesto++; R.toque++; setTimeout(() => { R.gesto--; }, 0); }, { capture: true });
  const iv = setInterval(() => { const MP = window.__MP; if (!MP || !MP.SFX) return; clearInterval(iv); const S = MP.SFX, f = S.init;
    /* o grafo no instante em que o som é adotado, e quanto o ruído tirou do sorteio ali dentro */
    S.init = function (...a) { if (R.adotado) return f.apply(this, a);
      const rnd = Math.random; let n = 0; Math.random = function () { n++; return rnd.call(this); };
      try { return f.apply(this, a); } finally { Math.random = rnd;
        if (S.debugAudio().ctx) { R.adotado = { sorteios: n, gesto: R.gesto > 0, taxa: R.c && R.c.sampleRate, grafo: {} }; for (const [k] of R.nos) R.adotado.grafo[k] = (R.adotado.grafo[k] || 0) + 1; } } }; }, 2);
})();`;

describe('o toque em JOGAR só destrava o som', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h, p, antes, r;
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
    /* a montagem do menu: até 20 s para os nós do grafo existirem (sem ela, nada existe antes do toque) */
    await p.waitForFunction(n => window.__som.nos.filter(x => !x[1]).length >= n, { timeout: 20000, polling: 200 }, Object.values(GRAFO_DE_ANTES).reduce((a, b) => a + b, 0)).catch(() => {});
    antes = await p.evaluate(() => ({ estado: window.__som.c && window.__som.c.state, vivo: window.__MP.SFX.debugAudio().ctx, ctores: window.__som.ctores.length, toques: window.__som.toque }));
    const cdp = await p.target().createCDPSession();
    const c = await p.evaluate(() => { const b = document.getElementById('btnNew').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    try {
      await criarDedos(cdp).tap(1, c[0], c[1]);
      await p.waitForFunction('!!window.__som.adotado && window.__game.state.started', { timeout: 30000, polling: 100 });
      await new Promise(f => setTimeout(f, 300));   // o resume responde depois da tarefa
    } finally { await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
    r = await p.evaluate(() => { const R = window.__som, gesto = {}; for (const [k, g] of R.nos) if (g) gesto[k] = (gesto[k] || 0) + 1;
      return { ctores: R.ctores, gesto, resumes: R.resumes, estado: R.c && R.c.state, adotado: R.adotado }; });
  });
  after(async () => { if (h) await h.close(); });

  it('no toque não nasce AudioContext nem nó do grafo: só o destravar e a trilha do menu', t => {
    t.diagnostic(JSON.stringify({ antes, ctores: r.ctores, gesto: r.gesto }));
    assert.equal(antes.toques, 0, 'cenário: a página recebeu um toque antes do JOGAR');
    const noGesto = r.ctores.filter(c => c.gesto).length;
    assert.equal(noGesto, 0, `${noGesto} AudioContext construído(s) dentro do toque`);
    const doGrafo = SO_DO_GRAFO.filter(k => r.gesto[k]).map(k => `${k} ${r.gesto[k]}`);
    assert.deepEqual(doGrafo, [], `nós do grafo montados dentro do toque: ${doGrafo.join(', ')}`);
    assert.equal(r.ctores.length, 1, `${r.ctores.length} AudioContexts na sessão`);
  });

  it('antes do toque nada soa; no toque ele destrava, com o gesto ativo', t => {
    t.diagnostic(JSON.stringify({ antes, resumes: r.resumes, estado: r.estado, adotado: r.adotado && r.adotado.gesto }));
    assert.equal(antes.vivo, false, 'o som já estava vivo antes do gesto');
    assert.equal(r.adotado.gesto, true, 'o som não foi adotado no toque');
    /* nascido antes do gesto, ele só toca se o toque o retomar (o construtor dentro do toque já nasce tocando) */
    if (!r.ctores[0].gesto) assert.ok(r.resumes.some(([g, ativo]) => g && ativo), `nenhum resume dentro do toque, com o gesto ativo: ${JSON.stringify(r.resumes)}`);
    assert.equal(r.estado, 'running', `o contexto ficou ${r.estado}`);
  });

  it('o grafo é o de antes, nó por nó, e o ruído tira do sorteio o mesmo tanto, no gesto', t => {
    t.diagnostic(JSON.stringify(r.adotado));
    assert.deepEqual(r.adotado.grafo, GRAFO_DE_ANTES);
    let esperado = 0; while (esperado < r.adotado.taxa * 1.2) esperado++;   // o laço do ruído vai de 0 até a duração em amostras
    assert.equal(r.adotado.sorteios, esperado, `o ruído tirou ${r.adotado.sorteios} do sorteio (taxa ${r.adotado.taxa})`);
  });

  it('nenhum erro de página', () => assert.deepEqual(erros, []));
});
