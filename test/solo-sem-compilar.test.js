/* ================================================================
   JOGAR SOLO NO INSTANTE EM QUE O BOTÃO SOLTA (laudo do peso, item 8).

   O aquecimento do menu ainda não tinha acabado, e o resto ligava com o jogo
   já na tela: no PC 16 a 32 programas nos primeiros 7 s (28 medidos aqui, com
   travada de 537 ms), no celular 27 a 30. Agora o clique fica guardado até a
   fila do solo esvaziar, por cerca de 1 s no máximo, e o botão diz que ouviu.
   O gesto não pode se perder: o navegador só trava o mouse com ele ativo.

   ÂNCORAS, nenhuma do código testado: o `linkProgram` do WebGL, o relógio do
   evento de clique, o instante em que o jogo começa (a escrita de
   `state.started`) e `navigator.userActivation` no pedido de trava do mouse.
   A página é a do jogador, sem os ganchos da bancada (que desliga o desenho e
   com ele o que a GPU liga na entrada: lá o defeito dava 0 programa). Porta 4226.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { foraDoLugar } = require('./helpers/fora-do-lugar.js');

const ESPIA = `(() => {
  const R = window.__solo = { links: [], noDesenho: [], lock: [], clique: 0, comecou: 0 };
  let desenhando = false;
  for (const K of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!K) continue;
    const f = K.prototype.linkProgram; K.prototype.linkProgram = function (p) { R.links.push(performance.now()); if (desenhando) R.noDesenho.push(performance.now()); return f.call(this, p); }; }
  const rpl = Element.prototype.requestPointerLock;
  Element.prototype.requestPointerLock = function (...a) { R.lock.push([performance.now(), navigator.userActivation.isActive]); try { return rpl.apply(this, a); } catch (e) { return undefined; } };
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#btnNew')) R.clique = performance.now(); }, true);
  const iv = setInterval(() => { const G = window.__game; if (!G || !G.state) return; clearInterval(iv);
    /* o desenho do morro: ainda faltava quando o carregamento acabou? e quanto cada quadro gastou nele */
    const D = G.Structures.favela.desenho, f = D.adiantar, M = R.morro = { faltava: D.falta, fatias: [], naEntrada: null };
    D.adiantar = ms => { if (window.__lento && !G.state.started) return true; const t = performance.now(), falta = f.call(D, ms); M.fatias.push(performance.now() - t); if (G.state.started) M.noJogo.push(performance.now() - t); return falta; };
    M.noJogo = []; M.desenhos = [];
    /* o que o gerador disse por último ('espera': a tinta não chegou do outro núcleo) e, a cada desenho da cena, se faltava o morro e onde estava o olho */
    const nx = D.monta.next.bind(D.monta); D.monta.next = (...a) => { const q = nx(...a); M.ultimo = q.value; return q; };
    const iv2 = setInterval(() => { const MP = window.__MP; if (!MP || !MP.renderer) return; clearInterval(iv2); const rd = MP.renderer.render;
      const cr = MP.composer.render; MP.composer.render = function (...a) { desenhando = true; try { return cr.apply(this, a); } finally { desenhando = false; } };
      MP.renderer.render = function (cena, cam) { if (cam === MP.camera && G.state.started) { const e = cam.matrixWorld.elements; M.desenhos.push([D.falta, M.ultimo === 'espera', e[12], e[13], e[14], cam.far]); } return rd.call(this, cena, cam); }; }, 5);
    const S = G.state; let v = S.started;
    Object.defineProperty(S, 'started', { configurable: true, get: () => v, set(x) { if (x && !v) R.comecou = performance.now(); v = x; } }); }, 5);
})();`;

const sleep = ms => new Promise(r => setTimeout(r, ms));

describe('JOGAR SOLO assim que o botão solta', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h, p;
  before(async () => {
    h = await bootGame({ port: 4226, autoStart: false, online: false, chromeArgs: ['--js-flags=--allow-natives-syntax'] });
    await h.page.goto('about:blank');   // a da bancada sai: o servidor fica, e a GPU é só da página do jogador
    p = await h.browser.newPage();
    await p.evaluateOnNewDocument(ESPIA);
    await p.setViewport({ width: 1280, height: 720 });
    await p.goto(`http://localhost:${h.port}/?tier=alto`, { waitUntil: 'domcontentloaded' });
  });
  after(async () => { if (h) await h.close(); });
  const play = (f, ...a) => p.evaluate(f, ...a);

  async function clicar() {
    await p.waitForFunction('!!document.getElementById("btnNew") && !!window.__game && !document.getElementById("btnNew").classList.contains("disabled")', { timeout: 120000, polling: 'mutation' });
    const q = await play(() => { const r = document.getElementById('btnNew').getBoundingClientRect(); window.__solo.clique = 0; window.__solo.comecou = 0; return [r.left + r.width / 2, r.top + r.height / 2]; });
    await p.mouse.click(q[0], q[1]);
    const logo = await play(() => ({ texto: document.getElementById('btnNew').textContent.trim(), pronto: window.__game.prewarm.pronto(['pos0']), jogando: window.__game.state.started }));
    await p.waitForFunction('window.__solo.comecou > 0', { timeout: 10000 });
    await sleep(7200);
    const r = await play(() => { const R = window.__solo, c = R.clique, s = R.comecou;
      return { espera: Math.round(s - c), antes: R.links.filter(t => t >= c && t < s).length, depois: R.links.filter(t => t >= s && t < s + 7000).length, noDesenho: R.noDesenho.filter(t => t >= s && t < s + 7000).length,
        lock: R.lock.filter(x => x[0] >= c).map(x => [Math.round(x[0] - c), x[1]]) }; });
    return { ...r, logo };
  }

  it('o jogo entra quando a fila do solo esvazia, em cerca de 1 s no máximo, o botão diz que ouviu, o gesto vale, e nada liga no desenho nos 7 s de jogo', async t => {
    const r = await clicar(); t.diagnostic(JSON.stringify(r));
    assert.equal(r.logo.pronto, false, 'cenário: o aquecimento já tinha acabado no clique (o caso não exercita a espera)');
    /* o que para o quadro é o programa ligado DENTRO do desenho (o do Visitante, chegando da rede: 2 programas, um quadro de
       60 ms em 5 de 5 entradas). O do modelo que chega agora sai em segundo plano (`estrear`, game.js), 8 ms por carro, e
       só a conta total o via. A fila do menu caindo inteira no jogo são 16 a 32, e passa dos dois tetos.
       O total, com a máquina cheia e TODOS os modelos chegando depois do clique: 12 medidos (carros 7, Visitante 2, corpo, morro) */
    assert.ok(r.noDesenho <= 1, `${r.noDesenho} programas ligados no meio do desenho nos 7 s de jogo (${r.antes} antes de entrar)`);
    assert.ok(r.depois <= 14, `${r.depois} programas ligados nos 7 s de jogo (${r.antes} antes de entrar)`);
    assert.equal(r.logo.texto, '⏳ ENTRANDO NO JOGO...', 'o botão não disse que ouviu o clique');
    assert.ok(r.espera <= 1600, `o jogo levou ${r.espera} ms para entrar`);
    assert.ok(r.lock.length && r.lock.every(x => x[1]), `o mouse foi pedido sem o gesto: ${JSON.stringify(r.lock)}`);
  });

  it('o carregamento não espera a malha do morro: ela é montada com o menu na tela, em fatias, e o jogo entra com ela pronta', async t => {
    const r = await play(() => { const M = window.__solo.morro, D = window.__game.Structures.favela.desenho, s = [...M.fatias].sort((a, b) => a - b), gastas = M.fatias.filter(q => q > 0.5);
      return { faltava: M.faltava, falta: D.falta, naCena: D.malhas.every(m => m.parent), fatias: gastas.length, soma: Math.round(gastas.reduce((a, b) => a + b, 0)), maior: Math.round(s[s.length - 1]) }; });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.faltava, true, 'o botão só soltou depois da malha inteira');
    assert.deepEqual([r.falta, r.naCena], [false, true], 'o jogo começou e o morro não está na cena');
    assert.ok(r.fatias >= 4 && r.maior <= r.soma * 0.6, `a malha saiu de uma vez: ${JSON.stringify(r)}`);
  });

  /* objeto que vira protótipo de outro ganha do V8 uma forma interna só dele. O aquecimento vestia cada peça assim: 324
     formas onde havia 33, e a varredura de matriz e a lista de desenho custavam o dobro em TODO quadro (+1,2 ms de JS;
     num celular com processador 4× mais lento, de 60 para 46 quadros por segundo). Quem diz a forma é o próprio V8 */
  it('depois do aquecimento as peças da cena seguem com as poucas formas internas de sempre', async t => {
    const r = await play(() => { const mesma = new Function('a', 'b', 'return %HaveSameMap(a, b)'), F = []; let nos = 0;
      window.__MP.scene.traverse(o => { nos++; const f = F.find(x => mesma(x.o, o)); if (f) f.n++; else F.push({ o, n: 1 }); });
      return { nos, formas: F.length, sozinhas: F.filter(f => f.n === 1).length }; });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.nos > 1500, 'cenário: a cena não está montada'); assert.ok(r.formas <= 80, `${r.formas} formas para ${r.nos} nós, ${r.sozinhas} delas de uma peça só`);
  });

  it('se a fila não esvazia, o teto solta o jogo em cerca de 1 s, e o gesto ainda vale', async t => {
    await play(() => { window.__game.voltarAoMenu(); const pw = window.__game.prewarm; window.__pronto = pw.pronto; pw.pronto = () => false; });
    try {
      const r = await clicar(); t.diagnostic(JSON.stringify(r));
      assert.equal(r.logo.texto, '⏳ ENTRANDO NO JOGO...');
      assert.ok(r.espera >= 900 && r.espera <= 1600, `o jogo levou ${r.espera} ms para entrar`);
      assert.ok(r.lock.length && r.lock.every(x => x[1]), `o mouse foi pedido sem o gesto: ${JSON.stringify(r.lock)}`);
    } finally { await play(() => { window.__game.prewarm.pronto = window.__pronto; }); }
  });

  it('com o menu aberto por mais tempo nada muda: o clique entra na hora', async t => {
    await play(() => window.__game.voltarAoMenu());
    await p.waitForFunction('window.__game.prewarm.pronto(["pos0"])', { timeout: 60000 });
    const r = await clicar(); t.diagnostic(JSON.stringify(r));
    assert.equal(r.logo.jogando, true, 'o clique com o aquecimento pronto não entrou no mesmo instante');
    assert.ok(r.espera <= 50, `${r.espera} ms`);
  });

  /* a prova desenha uma cópia de cada peça num palco à parte, e escrevia nela a matriz de quem não tem pai: com 12 s de
     menu o Mercado da cidade nascia em volta do jogador (laudo do headset, 25/12) */
  it('com o aquecimento INTEIRO feito, tudo é desenhado no lugar em que está', async t => {
    await play(() => window.__game.voltarAoMenu());
    await p.waitForFunction('window.__game.prewarm.pronto(["pos0", "pos4", "pos2"])', { timeout: 90000 });
    await play(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const r = await play(foraDoLugar); t.diagnostic(`${r.malhas} malhas à vista`);
    assert.ok(r.malhas > 250, 'cenário: a cena não está montada'); assert.deepEqual(r.erradas, []);
  });

  /* a cabine do piloto do helicóptero só se usa sentado nela, no headset. Montada no menu de quem não tem um, eram 5 malhas,
     14 mil vértices e uma textura no celular, e a fila do aquecimento crescia: o clique apressado entrava com programa por
     ligar (5 e 6 nos 7 s de jogo, no 1º caso). Âncora: o que está pendurado no grupo do helicóptero desenhado */
  it('sem headset à mão, a cabine do piloto do helicóptero não é montada no menu', async t => {
    const r = await play(async () => {
      const G = window.__game, nomes = [];
      G.Heli.group.traverse(o => { if (o.name === 'cabineDoPiloto' || o.name === 'velocimetroDaCabine') nomes.push(o.name); });
      return { headset: !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false), carros: G.VistaVeiculo.preparado, nomes };
    });
    t.diagnostic(JSON.stringify(r));
    assert.deepEqual([r.headset, r.carros], [false, true], 'cenário: o navegador diz que tem headset, ou o preparo dos carros não chegou ao fim');
    assert.deepEqual(r.nomes, [], 'peças da cabine do piloto montadas sem headset');
  });

  /* celular lento, clique no instante em que o botão solta: 1 s depois o jogo entra com o morro por montar. Ele acaba no
     primeiro quadro de jogo, e a tinta e os programas dele só subiam quando o jogador o via, a 445 m dali: 5,31 milhões de
     pixels e 2 programas de uma vez, no meio da luta. Âncoras: o que o WebGL recebe e o `linkProgram` */
  it('quem entra antes de o morro ficar pronto não paga por ele na primeira vista', async t => {
    await p.evaluateOnNewDocument('window.__lento = true');
    await p.goto(`http://localhost:${h.port}/?tier=alto`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!document.getElementById("btnNew") && !!window.__game && !document.getElementById("btnNew").classList.contains("disabled")', { timeout: 120000, polling: 'mutation' });
    const noMenu = await play(() => { document.getElementById('btnNew').click(); return window.__game.Structures.favela.desenho.falta; });
    await p.waitForFunction('window.__solo.comecou > 0 && !window.__game.Structures.favela.desenho.falta', { timeout: 20000 });
    await sleep(2500);
    const r = await play(async () => {
      const G = window.__game, MP = window.__MP, grupo = G.Structures.favela.desenho.malhas, pai = grupo[0].parent, gl = MP.renderer.getContext(), S = window.__solo;
      const quadros = n => new Promise(ok => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });
      for (const q of grupo) pai.remove(q);                                              // o resto do que se vê dali sobe antes, sem ele
      MP.player.pos.set(440, MP.groundAt(440, 22.5, 999), 22.5); MP.camera.rotation.set(0, -Math.PI / 2, 0); await quadros(60);
      const nomes = ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D']; let px = 0; const links = S.links.length;
      for (const n of nomes) { const f = gl[n], k = n.endsWith('3D') ? 5 : 4; gl[n] = function (...a) { const im = a[a.length - 1]; px += im && im.width ? im.width * im.height : (a[k] || 0) * (a[k + 1] || 0) * (k === 5 ? a[7] || 0 : 1); return f.apply(this, a); }; }
      pai.add(...grupo); await quadros(4); for (const n of nomes) delete gl[n];
      return { Mpx: +(px / 1e6).toFixed(2), links: S.links.length - links, visiveis: grupo.filter(m => m.visible).length, pausado: G.state.paused };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(noMenu && !r.pausado && r.visiveis >= 3, `cenário: ${JSON.stringify({ noMenu, ...r })}`);
    assert.equal(r.links, 0, 'programa ligado na primeira vista do morro'); assert.ok(r.Mpx < 0.5, `${r.Mpx} milhões de pixels de textura na primeira vista do morro`);
  });

  /* o resto do morro saía de uma vez no primeiro quadro de jogo: num processador 4× mais lento, 0,25 a 0,38 s do quadro mais
     longo da entrada. Com o morro além do alcance da vista (o jogador nasce a uns 450 m dele, a vista acaba em 420), sai em
     fatias. Lê as chamadas do caso anterior, que entrou com o morro inteiro por montar */
  it('longe da vista, o resto do morro sai em fatias no jogo, e nenhum desenho mostra o lugar dele vazio', async t => {
    const r = await play(() => { const M = window.__solo.morro, s = M.noJogo.filter(q => q > 0.5);
      return { fatias: s.length, soma: Math.round(s.reduce((a, b) => a + b, 0)), maior: Math.round(Math.max(...s)), desenhos: M.desenhos.length, faltando: M.desenhos.filter(d => d[0]).length }; });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.fatias >= 4 && r.maior <= r.soma * 0.6, `o resto saiu de uma vez no jogo: ${JSON.stringify(r)}`);
    assert.ok(r.desenhos > 0 && r.faltando > 0, `cenário: nenhum desenho de jogo com o morro por montar ${JSON.stringify(r)}`);
  });

  /* o outro lado: com o olho ao alcance do morro, ele sai de uma vez antes do desenho. O jogador é posto a 5 m dele no
     primeiro quadro de jogo. Âncora: a caixa da malha pronta e o `far` da câmera em cada desenho da cena */
  it('ao alcance da vista, o morro sai de uma vez antes do desenho, e a caixa do alcance contém a malha', async t => {
    await p.evaluateOnNewDocument('window.__lento = true; window.__perto = true');
    await p.goto(`http://localhost:${h.port}/?tier=alto`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!document.getElementById("btnNew") && !!window.__game && !document.getElementById("btnNew").classList.contains("disabled")', { timeout: 120000, polling: 'mutation' });
    await play(() => { const G = window.__game, MP = window.__MP, R = window.__solo;
      const leva = () => { if (!G.state.started) { requestAnimationFrame(leva); return; } R.morro.levado = G.Structures.favela.desenho.falta; MP.player.pos.set(440, MP.groundAt(440, 22.5, 999), 22.5); };
      requestAnimationFrame(leva); document.getElementById('btnNew').click(); });
    await p.waitForFunction('window.__solo.comecou > 0 && !window.__game.Structures.favela.desenho.falta', { timeout: 20000 });
    await sleep(500);
    const r = await play(() => { const MP = window.__MP, T = MP.THREE, D = window.__game.Structures.favela.desenho, M = window.__solo.morro, b = new T.Box3(), v = new T.Vector3();
      for (const m of D.malhas) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); }
      const dist = d => b.distanceToPoint(v.set(d[2], d[3], d[4]));
      const perto = M.desenhos.filter(d => dist(d) <= d[5]), vazios = perto.filter(d => d[0] && !d[1]).map(d => Math.round(dist(d)));
      return { levado: M.levado, desenhos: M.desenhos.length, perto: perto.length, vazios, dentro: D.caixa.containsBox(b), caixa: [b.min, b.max].map(q => [q.x, q.y, q.z].map(Math.round)) }; });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.levado === true && r.perto > 0, `cenário: o morro já estava pronto quando o jogador chegou, ou ninguém o desenhou de perto ${JSON.stringify(r)}`);
    assert.deepEqual(r.vazios, [], 'desenho com o olho ao alcance do morro e ele por montar');
    assert.equal(r.dentro, true, `a malha do morro passa da caixa do alcance: ${JSON.stringify(r.caixa)}`);
  });
});
