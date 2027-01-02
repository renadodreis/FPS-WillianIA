/* ================================================================
   A ENTRADA DO SOLO SEM QUADRO LONGO. Num celular no 4G o botão de jogar
   solta antes de os modelos dos veículos chegarem, e o que se monta com eles
   sai com o jogo na tela. Num processador 4× mais lento (perfil de CPU do
   Chrome, N=5 entradas):
     - a cabine de cada carro (js/cabines.js) era montada de uma vez, numa
       chamada só: 40 a 48 ms no quadro em que saía;
     - a lataria do caminhão dos eventos era assada no 6º quadro depois de o
       modelo chegar, 26 a 47 ms, em cima dos quadros mais longos da entrada,
       embora o primeiro evento só venha aos 28 s; e o programa dela era
       ligado no mesmo quadro (mais 7 a 22 ms);
     - e no PC a 1ª gravação da caixa-preta (br-game.js) perguntava o nome da
       placa ao driver, que espera a fila da placa inteira: 17 a 80 ms num
       dos primeiros quadros (5 de 5 entradas). O nome já tinha sido lido no
       boot (js/gputier.js).

   ÂNCORAS, nenhuma do código testado: o pedido do modelo na rede (segurado
   até o jogo começar), o relógio do navegador em volta de cada chamada que o
   laço do jogo faz, o grupo de cada veículo e a chamada do WebGL.
   Porta do sistema.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

const UNMASKED_RENDERER_WEBGL = 37446;
const ESPIA = `(() => {
  const R = window.__entrada = { comecou: 0, placa: 0, passos: [], caminhao: [] };
  /* programa ligado na MESMA tarefa em que a lataria foi assada (o resto dela, até a próxima microtarefa) */
  let assando = null;
  { const lk = WebGL2RenderingContext.prototype.linkProgram; WebGL2RenderingContext.prototype.linkProgram = function (p) { if (assando) assando.links++; return lk.call(this, p); }; }
  for (const K of [WebGLRenderingContext, WebGL2RenderingContext]) { const gp = K.prototype.getParameter;
    K.prototype.getParameter = function (n) { if (n === ${UNMASKED_RENDERER_WEBGL}) R.placa++; return gp.call(this, n); }; }
  const iv = setInterval(() => { const G = window.__game; if (!G || !G.state || !G.VistaVeiculo || !G.VistaVeiculo.cabines || !G.EventosVista) return; clearInterval(iv);
    /* cada chamada que o laço faz à cabine: quanto levou, de que veículo, com o jogo na tela? */
    const C = G.VistaVeiculo.cabines, p = C.preparar;
    C.preparar = function (nome, grupo, ...a) { const t = performance.now(), r = p.call(this, nome, grupo, ...a), ms = performance.now() - t;
      if (r) R.passos.push({ nome, g: grupo.uuid, ms, jogo: G.state.started }); return r; };
    const E = G.EventosVista, pc = E.prepararCaminhao;
    E.prepararCaminhao = function (...a) { const antes = E.pronto, r = pc.apply(this, a);
      if (r && !antes) { R.caminhao.push(assando = { jogo: G.state.started, t: G.state.gameTime, evento: !!G.Eventos.atual, links: 0 }); Promise.resolve().then(() => { assando = null; }); }
      return r; };
    const S = G.state; let v = S.started;
    Object.defineProperty(S, 'started', { configurable: true, get: () => v, set(x) { if (x && !v) R.comecou = performance.now(); v = x; } }); }, 5);
})();`;

describe('a entrada do solo sem quadro longo', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h, p, r, presos = 0;
  const erros = [];
  before(async () => {
    h = await bootGame({ port: 0, autoStart: false, online: false });
    await h.page.goto('about:blank');
    p = await h.browser.newPage();
    p.on('pageerror', e => erros.push(String(e)));
    await p.evaluateOnNewDocument(ESPIA);
    await p.setViewport({ width: 1280, height: 720 });
    const segurados = []; let segura = true;
    await p.setRequestInterception(true);
    p.on('request', q => { if (segura && /\/assets\/models\/Ve(%C3%AD|í)culos\//.test(q.url())) { segurados.push(q); presos++; } else q.continue(); });
    await p.goto(`http://localhost:${h.port}/?tier=alto`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!document.getElementById("btnNew") && !!window.__game && !document.getElementById("btnNew").classList.contains("disabled")', { timeout: 150000, polling: 100 });
    const c = await p.evaluate(() => { const b = document.getElementById('btnNew').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await p.mouse.click(c[0], c[1]);
    await p.waitForFunction('window.__entrada.comecou > 0', { timeout: 60000 });
    segura = false; for (const q of segurados.splice(0)) q.continue();
    await p.waitForFunction('window.__game.VistaVeiculo.preparado && window.__game.EventosVista.pronto', { timeout: 200000, polling: 250 });
    r = await p.evaluate(() => ({ ...window.__entrada, prontoEm: window.__game.state.gameTime }));
  });
  after(async () => { if (h) await h.close(); });

  it('a cabine sai em passos, e nenhum passo é a cabine inteira', t => {
    const porCabine = new Map();
    for (const s of r.passos) { if (!porCabine.has(s.g)) porCabine.set(s.g, { nome: s.nome, jogo: s.jogo, ms: [] }); porCabine.get(s.g).ms.push(s.ms); }
    const gt = [...porCabine.values()].filter(c => c.nome === 'ESPORTIVO GT');
    t.diagnostic(JSON.stringify({ presos, cabines: [...porCabine.values()].map(c => `${c.nome}${c.jogo ? ' (jogo)' : ''}: ${c.ms.map(x => x.toFixed(1)).join(' ')}`) }));
    assert.ok(presos >= 3, `cenário: só ${presos} pedidos de modelo de veículo segurados`);
    assert.ok(gt.length >= 2 && gt.every(c => c.jogo), `cenário: ${gt.length} cabines do esportivo montadas com o jogo na tela`);
    const poucos = gt.filter(c => c.ms.length < 2);   // numa chamada só era a cabine inteira
    assert.equal(poucos.length, 0, `${poucos.length} cabine(s) do esportivo saíram numa chamada só: ${JSON.stringify(poucos.map(c => c.ms.length))}`);
    /* a parte do maior passo na cabine inteira: passo único é 1. Os passos miúdos vão juntos até 2 ms (PASSO_MS), então numa
       máquina rápida são poucos. Vale a MENOR das cabines: um passo que perde o processador no meio só cresce (com a máquina
       cheia a mediana foi a 0,76, com uma de 0,55), e um passo grande demais aparece em todas */
    const partes = gt.map(c => Math.max(...c.ms) / c.ms.reduce((a, b) => a + b, 0)).sort((a, b) => a - b);
    assert.ok(partes[0] <= 0.7, `o maior passo é ${(partes[0] * 100).toFixed(0)} % da cabine, na melhor de ${partes.length}: ${partes.map(x => x.toFixed(2)).join(' ')}`);
  });

  it('a lataria do caminhão dos eventos sai depois da entrada, antes do primeiro evento', t => {
    t.diagnostic(JSON.stringify(r.caminhao));
    assert.equal(r.caminhao.length, 1, 'cenário: a lataria do caminhão não foi assada (ou foi mais de uma vez)');
    const c = r.caminhao[0];
    assert.ok(c.jogo, 'cenário: o caminhão saiu no menu (o modelo chegou antes do clique?)');
    assert.ok(c.evento || c.t >= 8, `saiu aos ${c.t.toFixed(2)} s de jogo, sem evento na pista: em cima dos quadros da entrada`);
    assert.ok(c.t < 28, `saiu aos ${c.t.toFixed(2)} s de jogo: o primeiro evento pode vir aos 28 s`);
    /* sem evento na pista o programa dela vai para a fila que drena no solo, em outro quadro */
    assert.ok(c.evento || c.links === 0, `${c.links} programa(s) ligado(s) na mesma tarefa em que a lataria foi assada`);
  });

  it('o nome da placa é lido do driver uma vez só na sessão inteira', t => {
    t.diagnostic(JSON.stringify({ leituras: r.placa, jogo: r.prontoEm }));
    assert.ok(r.prontoEm > 3, 'cenário: a sessão não durou o bastante para a caixa-preta gravar');
    assert.equal(r.placa, 1, `${r.placa} leituras do nome da placa (cada uma espera a fila da placa inteira)`);
  });

  it('nada quebrou na página', () => {
    assert.deepEqual(erros, []);
  });
});
