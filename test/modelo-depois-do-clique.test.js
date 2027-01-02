/* ================================================================
   O CARRO QUE CHEGA DEPOIS DO CLIQUE. Num celular no 4G o botão de jogar
   solta antes de os modelos dos carros chegarem, e o que se monta com eles
   (cabine, motorista, lentes, o caminhão do comboio) sai com o jogo na tela,
   uma fatia a cada 12 quadros. Num processador 4× mais lento:
     - as sete peças do corpo do motorista esperavam o PRIMEIRO carro, embora
       não dependam de carro nenhum: saíam no jogo, 12 a 47 ms cada;
     - a fatia do carro e a do caminhão caíam no MESMO quadro: 154 a 286 ms
       (em 8 de 8 partidas, entre 1,6 e 3,2 s).

   ÂNCORAS, nenhuma do código testado: o pedido do modelo na rede (segurado
   até o jogo começar), o quadro do navegador (`requestAnimationFrame`) e o
   TIPO de geometria que nasce dentro de cada fatia (o `setAttribute` do
   three). `LatheGeometry` só o corpo do motorista faz (a cabine não); a
   do caminhão é a `BufferGeometry` em que o modelo é assado.

   E O PRIMEIRO PASSO DA FÍSICA, que no menu não anda: ele ordenava a lista
   dos corpos e montava os prismas do relevo debaixo dos carros parados (no
   perfil, 100 ms de física no primeiro quadro, mediana de 8; aquecida no
   menu, 61). Âncoras do cannon-es: a ordenação por inserção e o
   guarda-prisma do heightfield.

   E O VULCÃO, que também vem da rede: o programa e as texturas dele subiam no
   desenho do primeiro quadro em que ele aparecia. Porta 4249.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

const ESPIA = `(() => {
  const R = window.__fatia = { q: 0, comecou: 0, fatias: [] };
  { const f = () => { R.q++; requestAnimationFrame(f); }; requestAnimationFrame(f); }
  /* cada programa ligado: com o jogo na tela? dentro do desenho (o quadro espera o driver) ou fora dele? */
  R.links = []; let desenhando = false;
  { const K = WebGL2RenderingContext.prototype, src = K.shaderSource, at = K.attachShader, lk = K.linkProgram;
    K.shaderSource = function (h, t) { h.__t = t; return src.call(this, h, t); }; K.attachShader = function (p, h) { (p.__h = p.__h || []).push(h.__t || ''); return at.call(this, p, h); };
    K.linkProgram = function (p) { const t = (p.__h || []).join(); R.links.push({ nome: (t.match(/#define SHADER_NAME (\\S+)/) || [])[1] || '', jogo: R.comecou > 0, desenhando, q: R.q, p, pilha: R.comecou > 0 ? (new Error().stack.match(/at \\S+ \\(\\S+\\/(js\\/\\w+|game)\\.js/g) || []).slice(0, 4).join(' ') : '' }); return lk.call(this, p); };
    /* a primeira leitura de cada programa (o three confere o erro dele ali, esperando a placa): dentro do desenho ou fora? */
    /* a textura que sobe DENTRO do desenho com o jogo na tela: de que imagem */
    const texNoDesenho = window.__texNoDesenho = []; for (const n of ['texImage2D', 'texSubImage2D']) { const f = K[n]; K[n] = function (...a) { if (desenhando && R.comecou > 0) texNoDesenho.push(a[a.length - 1]); return f.apply(this, a); }; }
    const il = K.getProgramInfoLog; R.leituras = new Map();
    K.getProgramInfoLog = function (p) { if (!R.leituras.has(p)) R.leituras.set(p, { desenho: desenhando, jogo: R.comecou > 0 }); return il.call(this, p); }; }
  let dentro = null;
  const iv = setInterval(() => { const G = window.__game, MP = window.__MP; if (!G || !G.state || !MP || !G.VistaVeiculo || !G.EventosVista) return; clearInterval(iv);
    { const c = MP.composer, f = c.render; c.render = function (...a) { desenhando = true; try { return f.apply(this, a); } finally { desenhando = false; } }; }
    const vistas = new WeakSet(), sa = MP.THREE.BufferGeometry.prototype.setAttribute;
    MP.THREE.BufferGeometry.prototype.setAttribute = function (...a) { if (dentro && !vistas.has(this)) { vistas.add(this); dentro.tipos[this.type] = (dentro.tipos[this.type] || 0) + 1; } return sa.apply(this, a); };
    const espiar = (o, k, quem) => { const f = o[k]; o[k] = function (...a) { const antes = dentro, d = dentro = { quem, q: R.q, jogo: G.state.started, tipos: {} };
      try { return f.apply(this, a); } finally { dentro = antes; if (Object.keys(d.tipos).length) R.fatias.push(d); } }; };
    espiar(G.VistaVeiculo, 'preparar', 'veiculo'); espiar(G.EventosVista, 'prepararCaminhao', 'caminhao');
    /* as leituras de textura dentro de cada fatia: a do caminhão lia a paleta inteira uma vez por malha */
    const gi = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (...a) { if (dentro) dentro.leituras = (dentro.leituras || 0) + 1; return gi.apply(this, a); };
    /* o primeiro passo da física do jogo: quantos prismas do relevo ele montou e quantos vizinhos fora de ordem a lista tinha */
    import('cannon-es').then(C => { const P = R.passo = { pronto: true, prismas: 0, fora: 0, n: 0 }, W = MP.world, st = W.step, so = C.SAPBroadphase.insertionSortX, gp = C.Heightfield.prototype.setCachedConvexTrianglePillar;
      let medindo = false;
      C.SAPBroadphase.insertionSortX = function (a) { if (medindo) for (let i = 1; i < a.length; i++) if (a[i - 1].aabb.lowerBound.x > a[i].aabb.lowerBound.x) P.fora++; return so.call(this, a); };
      C.Heightfield.prototype.setCachedConvexTrianglePillar = function (...a) { if (medindo) P.prismas++; return gp.apply(this, a); };
      W.step = function (...a) { const jogo = G.state.started; medindo = jogo && !P.n; if (jogo) P.n++; try { return st.apply(this, a); } finally { medindo = false; } }; });
    const S = G.state; let v = S.started;
    /* no quadro em que o jogo começa, quem do menu o driver já terminou (a pergunta não espera a placa): o que ainda liga
       é outra conta (o clique entra em até 1 s, pronto ou não) */
    const gl = MP.renderer.getContext(), ext = gl.getExtension('KHR_parallel_shader_compile');
    const prontos = () => { R.prontoNoInicio = new Set(); for (const l of R.links) if (!R.leituras.has(l.p) && (!ext || gl.getProgramParameter(l.p, ext.COMPLETION_STATUS_KHR))) R.prontoNoInicio.add(l.p); };
    Object.defineProperty(S, 'started', { configurable: true, get: () => v, set(x) { if (x && !v) { R.comecou = R.q; prontos(); } v = x; } }); }, 5);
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
    p.on('request', q => { if (segura && /\/assets\/models\/(Ve(%C3%AD|í)culos\/|Personagens\/alien|volcano\.)/.test(q.url())) { segurados.push(q); presos++; } else q.continue(); });
    await p.goto(`http://localhost:${h.port}/?tier=alto`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!document.getElementById("btnNew") && !!window.__game && !document.getElementById("btnNew").classList.contains("disabled") && !!(window.__fatia.passo || {}).pronto', { timeout: 150000, polling: 100 });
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
    assert.ok(caminhao.length >= 1, 'cenário: o caminhão não foi assado no jogo');   // em fatias (js/eventosdesenho.js): nenhuma no quadro do carro
    const juntos = caminhao.filter(f => carro.has(f.q));
    assert.equal(juntos.length, 0, `no quadro ${juntos.map(f => f.q - r.comecou)} do jogo saíram a fatia do carro e a do caminhão`);
  });

  /* o caminhão do comboio é assado com a cor da paleta em cada vértice. Cada malha desenhava a paleta numa tela e a lia
     inteira, e o modelo tem várias malhas com a mesma: 116 a 131 ms a fatia, num processador 4× mais lento. Uma leitura
     por textura diferente, e o assado sai igual (o hash da lataria e das rodas, antes e depois) */
  it('o caminhão lê cada paleta uma vez', async t => {
    const caminhao = r.fatias.filter(f => f.quem === 'caminhao');
    const paletas = await p.evaluate(() => { const v = window.__game.Car.vehicles.find(q => q.cfg.name === 'CAMINHÃO MILITAR' && q.modelStatus === 'ready'), s = new Set(), malhas = [0, 0];
      for (const [i, raiz] of [v.bodyRoot, v.visualWheels[0]].entries()) raiz.traverse(o => { if (o.isMesh && o.material.map && o.material.map.image) { s.add(o.material.map.image); malhas[i]++; } });
      return { imagens: s.size, malhas }; });
    /* o assado sai em fatias (js/eventosdesenho.js): a conta é a do assado inteiro, a soma delas */
    const leituras = caminhao.reduce((a, f) => a + (f.leituras || 0), 0);
    t.diagnostic(JSON.stringify({ leituras: caminhao.map(f => f.leituras || 0), ...paletas }));
    assert.ok(caminhao.length >= 1, 'cenário: o caminhão não foi assado');
    assert.ok(paletas.malhas[0] > paletas.imagens, `cenário: ${paletas.malhas[0]} malhas com textura na lataria, ${paletas.imagens} texturas`);
    assert.ok(leituras >= 1, 'cenário: as fatias do caminhão não leram paleta nenhuma (lida por outro caminho, esta conta não vê)');
    assert.ok(leituras <= paletas.imagens, `${leituras} leituras de textura para ${paletas.imagens} paleta(s)`);
  });

  /* a física não anda no menu, e o primeiro passo do jogo era o primeiro a consultar o broadphase: ordenava os
     ~1 370 corpos de uma lista fora de ordem e montava os prismas do relevo debaixo de cada carro parado */
  it('o primeiro passo da física não monta o que é fixo: isso sai no menu', t => {
    const P = r.passo;
    t.diagnostic(JSON.stringify(P));
    assert.ok(P && P.n > 1, 'cenário: a física não andou no jogo');
    assert.equal(P.prismas, 0, `o primeiro passo montou ${P.prismas} prismas do relevo`);
    // o mercado e o refúgio chegam da rede: depois do aquecimento, são 4 corpos parados para encaixar (sem ele, 19, e 282 prismas)
    assert.ok(P.fora <= 8, `o primeiro passo ordenou uma lista com ${P.fora} vizinhos fora de ordem`);
  });

  /* quem clica cedo e corre para o morro: com a fatia fixa, o que sobrava (0,3 a 0,8 s num celular lento) caía todo no
     quadro em que ele entra no alcance da câmera. O morro já está pronto aqui: o que se mede é quanto o laço do jogo PEDE */
  it('a fatia do morro cresce conforme o jogador chega perto do alcance', async t => {
    const pedidos = await p.evaluate(async () => {
      const MP = window.__MP, D = window.__game.Structures.favela.desenho, cz = (D.caixa.min.z + D.caixa.max.z) / 2, out = {}, falta = Object.getOwnPropertyDescriptor(D, 'falta'), ad = D.adiantar;
      let ms; Object.defineProperty(D, 'falta', { configurable: true, get: () => true }); D.adiantar = v => { ms = v; return true; };
      for (const sobra of [200, 60, 20, 3]) {
        const x = D.caixa.min.x - MP.camera.far - sobra; ms = null;
        for (let i = 0; i < 3; i++) { MP.player.pos.set(x, MP.groundAt(x, cz, 999), cz); MP.player.vel.set(0, 0, 0); await new Promise(f => requestAnimationFrame(f)); }
        out[sobra] = ms;
      }
      /* e a malha que fica pronta: além do alcance, os programas dela saem um por quadro (`estrear`); ao alcance, de uma vez */
      const A = window.__game.prewarm, w = A.warm, es = A.estrear; out.pronta = {};
      for (const sobra of [60, -20]) {
        const x = D.caixa.min.x - MP.camera.far - sobra, n = out.pronta[sobra] = { warm: 0, estrear: 0 };
        for (let i = 0; i < 3; i++) { MP.player.pos.set(x, MP.groundAt(x, cz, 999), cz); MP.player.vel.set(0, 0, 0); await new Promise(f => requestAnimationFrame(f)); }
        A.warm = m => { n.warm++; return Promise.resolve(); }; A.estrear = m => { n.estrear++; return Promise.resolve(); };
        /* o morro acaba no `update` do desenho: pela conta de leituras do `falta`, outro leitor dele gastava a única e nada saía */
        let acabou = false; const up = D.update; D.adiantar = () => false; D.update = function (...a) { acabou = true; return up.apply(this, a); };
        Object.defineProperty(D, 'falta', { configurable: true, get: () => !acabou });
        for (let i = 0; i < 3; i++) await new Promise(f => requestAnimationFrame(f));
        A.warm = w; A.estrear = es; D.update = up; Object.defineProperty(D, 'falta', { configurable: true, get: () => true }); D.adiantar = v => { ms = v; return true; };
      }
      Object.defineProperty(D, 'falta', falta); D.adiantar = ad; return out;
    });
    t.diagnostic(JSON.stringify(pedidos));
    assert.ok(pedidos[200] > 0 && pedidos[200] <= 10 && pedidos[60] === pedidos[200], `longe, a fatia é pequena: ${JSON.stringify(pedidos)}`);
    assert.ok(pedidos.pronta[60].estrear >= 1 && !pedidos.pronta[60].warm, `além do alcance, o morro ligou tudo de uma vez: ${JSON.stringify(pedidos.pronta)}`);
    assert.ok(pedidos.pronta[-20].warm >= 1, `ao alcance, o programa não pode esperar o quadro: ${JSON.stringify(pedidos.pronta)}`);
    assert.ok(pedidos[20] > pedidos[60] * 1.5 && pedidos[3] > pedidos[20] && pedidos[3] <= 30, `chegando, ela não cresceu: ${JSON.stringify(pedidos)}`);
  });

  /* o Visitante e os carros entravam na cena no quadro em que chegavam, e o programa deles era ligado no meio do desenho */
  it('o programa do modelo que chega no jogo é ligado fora do desenho', async t => {
    const o = await p.evaluate(() => { const nomes = new Set(); window.__MP.scene.traverse(m => { if (m.isMesh && (m.userData.importedCarModel || m.isSkinnedMesh)) for (const x of [].concat(m.material)) nomes.add(x.name); });
      return { links: window.__fatia.links.filter(l => l.jogo), nomes: [...nomes], carros: window.__game.Car.vehicles.filter(v => v.modelStatus === 'ready').length }; });
    const dele = o.links.filter(l => l.nome && (o.nomes.includes(l.nome) || ['eyes', 'default'].includes(l.nome)));
    t.diagnostic(JSON.stringify({ dele, outros: o.links.filter(l => !dele.includes(l)).map(l => l.nome + (l.desenhando ? '*' : '')), carros: o.carros }));
    assert.ok(dele.some(l => !l.desenhando) && o.carros >= 3, 'cenário: nenhum programa de modelo foi ligado com o jogo na tela');
    assert.deepEqual(dele.filter(l => l.desenhando), [], 'programa de modelo ligado no meio do desenho');
  });

  /* e ligava TODOS de uma vez: um carro traz até três programas novos, 7 a 9 ms cada só de montar e entregar ao driver num
     processador 4× mais lento, no mesmo quadro (js/prewarm.js, `estrear`). Agora um por quadro; e a primeira leitura de cada
     um (uniformes, atributos e a conferência de erro, que espera a placa) sai fora do desenho, como no aquecimento do menu.
     Âncoras: o `linkProgram` e o `getProgramInfoLog` do WebGL, o `requestAnimationFrame` do navegador */
  it('o modelo que chega no jogo liga um programa por quadro, e o desenho não é quem o lê primeiro', async t => {
    const o = await p.evaluate(() => { const R = window.__fatia, MP = window.__MP, nomes = new Set(), progs = new Set();
      MP.scene.traverse(m => { if (m.isMesh && (m.userData.importedCarModel || m.isSkinnedMesh)) for (const x of [].concat(m.material)) {
        nomes.add(x.name); const pp = MP.renderer.properties.get(x); for (const pg of (pp.programs ? pp.programs.values() : [])) progs.add(pg.program); } });
      const dele = R.links.filter(l => l.jogo && l.nome && (nomes.has(l.nome) || ['eyes', 'default'].includes(l.nome)));
      const porQuadro = {}, quem = {}; for (const l of dele) { porQuadro[l.q] = (porQuadro[l.q] || 0) + 1; quem[l.q] = (quem[l.q] || '') + l.nome + ' [' + l.pilha + '] '; }
      const doJogo = [...progs].filter(pg => dele.some(l => l.p === pg));
      return { porQuadro, quem, ligados: dele.length, lidos: doJogo.filter(pg => R.leituras.has(pg)).length, noDesenho: doJogo.filter(pg => (R.leituras.get(pg) || {}).desenho).length,
        lidosNoDesenho: doJogo.filter(pg => (R.leituras.get(pg) || {}).desenho).map(pg => dele.find(l => l.p === pg).nome), doJogo: doJogo.length }; });
    t.diagnostic(JSON.stringify(o));
    assert.ok(o.ligados >= 3 && o.doJogo >= 3, `cenário: ${o.ligados} programas de modelo ligados com o jogo na tela`);
    const pior = Math.max(...Object.values(o.porQuadro));
    assert.ok(pior <= 1, `${pior} programas de modelo ligados num quadro só: ${JSON.stringify(o.porQuadro)}`);
    assert.equal(o.noDesenho, 0, `${o.noDesenho} de ${o.doJogo} programas de modelo lidos pela primeira vez no meio do desenho`);
    /* e todos lidos antes de o modelo aparecer: o que ninguém leu ainda seria lido pelo primeiro desenho dele */
    assert.equal(o.lidos, o.doJogo, `${o.doJogo - o.lidos} programa(s) de modelo ainda por ler quando ele já estava na cena`);
  });

  /* o que o menu ligou e não desenhou (a arma, o acabamento dela) era lido pela primeira vez no desenho dos primeiros quadros
     do jogo: a conferência de erro pergunta ao driver pelo registro do programa e dos shaders, e o quadro espera a placa
     (js/prewarm.js, `ler`). Num celular lento, 3 a 5 leituras e 20 a 92 ms do primeiro quadro. Quem clica cedo entra no teto
     de 1 s com a fila pela metade: o que o driver aprontou é lido ali, no clique (`lerJa`); sem isso este caso falhava em 4 de 11
     com a máquina cheia */
  it('o que o menu ligou não é lido pela primeira vez no desenho do jogo', async t => {
    const o = await p.evaluate(() => { const R = window.__fatia, doMenu = R.links.filter(l => !l.jogo);
      const noJogo = doMenu.filter(l => { const x = R.leituras.get(l.p); return x && x.desenho && x.jogo; });
      return { doMenu: doMenu.length, lidosNoMenu: doMenu.filter(l => { const x = R.leituras.get(l.p); return x && !x.jogo; }).length,
        prontosPorLer: R.prontoNoInicio.size, noJogo: noJogo.filter(l => R.prontoNoInicio.has(l.p)).map(l => l.nome || '?'),
        aindaLigando: noJogo.filter(l => !R.prontoNoInicio.has(l.p)).map(l => l.nome || '?') }; });
    t.diagnostic(JSON.stringify(o));
    assert.ok(o.doMenu >= 50, `cenário: só ${o.doMenu} programas ligados no menu`);
    assert.deepEqual(o.noJogo, [], `${o.noJogo.length} programa(s) do menu, prontos quando o jogo começou, lidos pela primeira vez no desenho dele`);
  });

  /* o vulcão também vem da rede, e entrava na cena no instante em que chegava: com o jogo andando, a primeira vez que ele
     aparecia na tela o programa dele era ligado no meio do desenho, e as duas texturas de 512 × 512 subiam ali (medido num
     celular de 844 × 390 com o modelo segurado até o clique). Âncoras: o `linkProgram` e o `texSubImage2D` do WebGL, com a
     imagem que cada um recebe, e as texturas do modelo desenhado */
  it('o vulcão que chega no jogo liga o programa e sobe as texturas fora do desenho', async t => {
    await p.waitForFunction('window.__game.Volcano.modelReady', { timeout: 60000, polling: 250 });
    const o = await p.evaluate(async () => {
      const MP = window.__MP, V = window.__game.Volcano, x = V.VOLCANO.x + V.VOLCANO.r * 0.5, z = V.VOLCANO.z, R = window.__fatia;
      for (let i = 0; i < 20; i++) { MP.player.pos.set(x, MP.groundAt(x, z, 999), z); MP.player.vel.set(0, 0, 0); await new Promise(f => requestAnimationFrame(f)); }
      const c = MP.camera, T = MP.THREE, fr = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
      const progs = new Set(), imagens = new Set(); let naVista = 0;
      V.group.traverse(m => { if (!m.isMesh) return; if (fr.intersectsObject(m)) naVista++;
        for (const x of [].concat(m.material)) { const pp = MP.renderer.properties.get(x); for (const pg of (pp.programs ? pp.programs.values() : [])) progs.add(pg.program);
          for (const k of Object.keys(x)) if (x[k] && x[k].isTexture && x[k].image) imagens.add(x[k].image); } });
      const dele = R.links.filter(l => progs.has(l.p));
      return { naVista, imagens: imagens.size, ligados: dele.length, ligadosNoDesenho: dele.filter(l => l.desenhando).length, noJogo: dele.filter(l => l.jogo).length,
        texturasNoDesenho: window.__texNoDesenho.filter(im => imagens.has(im)).length };
    });
    t.diagnostic(JSON.stringify(o));
    assert.ok(o.naVista >= 1 && o.imagens >= 1, `cenário: o vulcão não está na vista, ou não tem textura: ${JSON.stringify(o)}`);
    assert.ok(o.noJogo >= 1, 'cenário: o programa do vulcão não foi ligado com o jogo na tela (o modelo chegou antes do clique?)');
    assert.equal(o.ligadosNoDesenho, 0, `${o.ligadosNoDesenho} programa(s) do vulcão ligado(s) no meio do desenho`);
    assert.equal(o.texturasNoDesenho, 0, `${o.texturasNoDesenho} subida(s) de textura do vulcão no meio do desenho`);
  });

  it('nenhum erro de página', () => assert.deepEqual(erros, []));
});
