/* ================================================================
   O CARRO QUE CHEGA DEPOIS DO CLIQUE. Num celular no 4G o botão de jogar
   solta antes de os modelos dos carros chegarem, e o que se monta com eles
   (cabine, motorista, lentes, o caminhão do comboio) sai com o jogo na tela,
   uma fatia a cada 12 quadros. Num processador 4× mais lento:
     - as sete peças do corpo do motorista esperavam o PRIMEIRO carro, embora
       não dependam de carro nenhum: saíam no jogo, 12 a 47 ms cada;
     - a fatia do carro e a do caminhão caíam no MESMO quadro: 190 a 290 ms
       (em 8 de 8 partidas, entre 1,6 e 3,2 s).

   ÂNCORAS, nenhuma do código testado: o pedido do modelo na rede (segurado
   até o jogo começar), o quadro do navegador (`requestAnimationFrame`) e o
   TIPO de geometria que nasce dentro de cada fatia (o `setAttribute` do
   three). `LatheGeometry` só o corpo do motorista faz (a cabine não); a
   do caminhão é a `BufferGeometry` em que o modelo é assado. Porta 4249.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

const ESPIA = `(() => {
  const R = window.__fatia = { q: 0, comecou: 0, fatias: [] };
  { const f = () => { R.q++; requestAnimationFrame(f); }; requestAnimationFrame(f); }
  let dentro = null;
  const iv = setInterval(() => { const G = window.__game, MP = window.__MP; if (!G || !G.state || !MP || !G.VistaVeiculo || !G.EventosVista) return; clearInterval(iv);
    const vistas = new WeakSet(), sa = MP.THREE.BufferGeometry.prototype.setAttribute;
    MP.THREE.BufferGeometry.prototype.setAttribute = function (...a) { if (dentro && !vistas.has(this)) { vistas.add(this); dentro.tipos[this.type] = (dentro.tipos[this.type] || 0) + 1; } return sa.apply(this, a); };
    const espiar = (o, k, quem) => { const f = o[k]; o[k] = function (...a) { const antes = dentro, d = dentro = { quem, q: R.q, jogo: G.state.started, tipos: {} };
      try { return f.apply(this, a); } finally { dentro = antes; if (Object.keys(d.tipos).length) R.fatias.push(d); } }; };
    espiar(G.VistaVeiculo, 'preparar', 'veiculo'); espiar(G.EventosVista, 'prepararCaminhao', 'caminhao');
    const S = G.state; let v = S.started;
    Object.defineProperty(S, 'started', { configurable: true, get: () => v, set(x) { if (x && !v) R.comecou = R.q; v = x; } }); }, 5);
})();`;

describe('o modelo do carro que chega depois do clique', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h, p, r, presos = 0;
  const erros = [];
  before(async () => {
    h = await bootGame({ port: 4249, autoStart: false, online: false });
    await h.page.goto('about:blank');
    p = await h.browser.newPage();
    p.on('pageerror', e => erros.push(String(e)));
    await p.evaluateOnNewDocument(ESPIA);
    await p.setViewport({ width: 1280, height: 720 });
    const segurados = []; let segura = true;
    await p.setRequestInterception(true);
    p.on('request', q => { if (segura && /\/assets\/models\/Ve(%C3%AD|í)culos\//.test(q.url())) { segurados.push(q); presos++; } else q.continue(); });
    await p.goto(`http://localhost:${h.port}/?tier=alto`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!document.getElementById("btnNew") && !!window.__game && !document.getElementById("btnNew").classList.contains("disabled")', { timeout: 150000, polling: 'mutation' });
    const c = await p.evaluate(() => { const b = document.getElementById('btnNew').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await p.mouse.click(c[0], c[1]);
    await p.waitForFunction('window.__fatia.comecou > 0', { timeout: 60000 });
    segura = false; for (const q of segurados.splice(0)) q.continue();
    await p.waitForFunction('window.__game.VistaVeiculo.preparado && window.__game.EventosVista.pronto', { timeout: 150000, polling: 250 });
    r = await p.evaluate(() => window.__fatia);
  });
  after(async () => { if (h) await h.close(); });

  it('as peças do corpo do motorista saem no menu, sem esperar carro', t => {
    const corpo = f => f.tipos.LatheGeometry || 0;
    const noMenu = r.fatias.filter(f => !f.jogo && f.quem === 'veiculo' && corpo(f)).length;
    const noJogo = r.fatias.filter(f => f.jogo && f.quem === 'veiculo');
    t.diagnostic(JSON.stringify({ presos, noMenu, noJogo: noJogo.map(f => f.tipos) }));
    assert.ok(presos >= 3, `cenário: só ${presos} pedidos de modelo de carro segurados`);
    assert.ok(noJogo.length >= 3, 'cenário: nenhuma fatia de carro no jogo (o modelo chegou antes do clique?)');
    const doCorpo = noJogo.filter(corpo);
    assert.equal(doCorpo.length, 0, `${doCorpo.length} peça(s) do corpo montada(s) com o jogo na tela: ${JSON.stringify(doCorpo.map(f => f.tipos))}`);
    assert.ok(noMenu >= 1, 'as peças do corpo não saíram no menu');
  });

  it('a fatia do carro e a do caminhão nunca caem no mesmo quadro', t => {
    const caminhao = r.fatias.filter(f => f.jogo && f.quem === 'caminhao'), carro = new Set(r.fatias.filter(f => f.jogo && f.quem === 'veiculo').map(f => f.q));
    t.diagnostic(JSON.stringify({ caminhao: caminhao.map(f => f.q - r.comecou), carro: [...carro].map(q => q - r.comecou) }));
    assert.equal(caminhao.length, 1, 'cenário: o caminhão não foi assado no jogo');
    const juntos = caminhao.filter(f => carro.has(f.q));
    assert.equal(juntos.length, 0, `no quadro ${juntos.map(f => f.q - r.comecou)} do jogo saíram a fatia do carro e a do caminhão`);
  });

  it('nenhum erro de página', () => assert.deepEqual(erros, []));
});
