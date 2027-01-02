/* ================================================================
   O PRIMEIRO QUADRO DO SOLO, o pior de toda entrada: 333 a 648 ms num processador 4× mais lento com a tela
   de celular, quase tudo código rodando pela primeira vez. Três contas, todas de TRABALHO (o relógio, com a
   máquina cheia, mede a fila do sistema):

   1. o que o V8 compila DENTRO do quadro. Sem a dica de compilação (`//# allFunctionsCalledOnLoad`, 1ª linha
      de cada módulo de js/ e do game.js) eram ~500 funções compiladas ali, uma a uma, na primeira chamada;
   2. o que o primeiro passo da física ainda montava: a ordem do broadphase e a tabela das paredes, refeitas
      porque corpos chegam depois do aquecimento do menu (js/fisicaleve.js, `ensaiarRodas`), e o código do passo
      do cannon-es, que a dica não alcança (`ensaiarPasso`, num mundo à parte);
   3. as lajes dos executivos da torre: cada um varria as ~1 130 paredes (js/enemies.js, uma lista por andar).

   E o que vale mais que o ganho: o ensaio do menu NÃO MUDA NADA (corpo, roda, mundo, sorteio), e a ordem do
   broadphase que ele deixa é a que o passo faria.

   ÂNCORAS, nenhuma do código testado: o log de funções do V8 (que função foi compilada entre a 1ª execução das
   duas marcas do quadro, e de que arquivo), a ordenação estática do cannon-es, o
   `filter` da própria lista de paredes e o toque no JOGAR SOLO da página do jogador, no laço de verdade.
   Porta 4251.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CHROME, bootGame } = require('./helpers/harness');

/* o log de funções do V8 (um arquivo por processo, `isolate-…-v8.log`, nesta pasta) */
const PASTA = fs.mkdtempSync(path.join(os.tmpdir(), 'primeiro-quadro-')), LOG = path.join(PASTA, 'v8.log');

/* marca o começo (a escrita de `state.started`) e o fim do 1º quadro do jogo (o callback do laço do three), com
   duas funções de nome único: a 1ª execução delas no log do V8 é o relógio dele */
const ESPIA = `(() => {
  const R = window.__pq = { comecou: 0, fim: 0, filtros: [], ordena: [], tabelas: [] };
  function marcaComecoPQ() { return 1; }
  function marcaFimPQ() { return 1; }
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = f => raf(Object.defineProperty(t => { const a = performance.now(); try { return f(t); } finally {
    if (f.name === 'onAnimationFrame' && R.comecou && a >= R.comecou && !R.fim) { R.fim = performance.now(); marcaFimPQ(); performance.mark('pqFim'); } } }, 'name', { value: f.name }));
  const iv = setInterval(() => { const G = window.__game, M = window.__MP; if (!G || !G.state || !M || !M.world) return; clearInterval(iv);
    const S = G.state; let v = S.started;
    Object.defineProperty(S, 'started', { configurable: true, get: () => v, set(x) { if (x && !v) { R.comecou = performance.now(); marcaComecoPQ(); performance.mark('pqComeco'); } v = x; } });
    /* a ordenação do cannon-es é estática na classe: quem ordena a lista passa por aqui */
    const C = M.world.broadphase.constructor;
    for (const k of ['insertionSortX', 'insertionSortY', 'insertionSortZ']) { const f = C[k]; C[k] = function (a) { R.ordena.push(performance.now()); return f.call(this, a); }; }
  }, 5);
})();`;

const sleep = ms => new Promise(r => setTimeout(r, ms));

describe('o primeiro quadro do solo', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h, p, r = null;
  before(async () => {
    h = await bootGame({ port: 4251, autoStart: false, online: false, cacheGpu: false,
      chromeArgs: [`--js-flags=--log-function-events --logfile=${LOG}`] });
    await h.page.goto('about:blank');   // a da bancada sai: a página é a do jogador
    p = await h.browser.newPage();
    await p.evaluateOnNewDocument(ESPIA);
    await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await p.goto(`http://localhost:${h.port}/?tier=alto&mobile=1`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!document.getElementById("btnNew") && !!window.__game && !document.getElementById("btnNew").classList.contains("disabled")', { timeout: 200000, polling: 250 });
    /* os corpos que chegam depois do botão (8, medido): a lista fica do mesmo tamanho por 3 s, e nisso o ensaio do menu
       (de 2 em 2 s) já passou por ela. Sem o ensaio o primeiro passo a reordena de qualquer jeito */
    await play(() => new Promise(ok => { const L = window.__MP.world.broadphase.axisList; let n = -1, desde = performance.now();
      const iv = setInterval(() => { if (L.length !== n) { n = L.length; desde = performance.now(); } if (performance.now() - desde > 3000) { clearInterval(iv); ok(); } }, 250); }));
  });
  after(async () => { if (h) await h.close(); });
  const play = (f, ...a) => p.evaluate(f, ...a);

  /* PRIMEIRO o quadro: os outros casos rodam o ensaio na página, e o código que ele compila não estaria frio no quadro */
  it('JOGAR SOLO: o primeiro quadro do jogo não reordena o broadphase e não varre as paredes por executivo', async t => {
    /* o `filter` da própria lista de paredes: quem procura as lajes de um andar passa por ele */
    await play(() => { const w = window.__game.Structures.walls, R = window.__pq; Object.defineProperty(w, 'filter', { configurable: true, writable: true, value(...a) { R.filtros.push(performance.now()); return Array.prototype.filter.apply(this, a); } });
      R.tabelas.push(window.__MP.world.broadphase.tabelas); });
    const b = await play(() => { const r = document.getElementById('btnNew').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await p.touchscreen.tap(b[0], b[1]);
    await p.waitForFunction('window.__pq.fim > 0', { timeout: 60000 });
    r = await play(() => { const R = window.__pq, dentro = x => x >= R.comecou && x <= R.fim;
      R.tabelas.push(window.__MP.world.broadphase.tabelas);
      delete window.__game.Structures.walls.filter;
      return { ms: Math.round(R.fim - R.comecou), filtros: R.filtros.filter(dentro).length, ordena: R.ordena.filter(dentro).length, tabelas: R.tabelas[1] - R.tabelas[0] }; });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.ordena + r.tabelas, 0, `o primeiro passo reordenou o broadphase ${r.ordena} vez(es) e tabelou as paredes ${r.tabelas}`);
    assert.ok(r.filtros <= 6, `${r.filtros} varreduras da lista de paredes no primeiro quadro (uma por executivo, sem a lista por andar)`);
  });

  /* DE VOLTA AO MENU, que é onde o ensaio roda: com o jogo andando os corpos mexem, e a caixa deles e a ordem do broadphase
     ficam para o próximo passo refazer (o raio as refaria antes, do mesmo jeito). Espera uma volta do ensaio automático (os
     40 raios das rodas) e mais uma folga; a do teste, logo depois, não pode mudar nada */
  it('o ensaio do menu (o raio das rodas e o passo num mundo à parte) não mexe em corpo, roda, mundo, contador nem sorteio, e a ordem que deixa é a do passo', async t => {
    await play(() => window.__game.voltarAoMenu());
    await play(() => new Promise(ok => { const W = window.__MP.world, rt = W.rayTest; let n = 0;
      W.rayTest = function (...a) { n++; return rt.apply(this, a); };
      const iv = setInterval(() => { if (n >= 40 && !window.__game.state.started) { clearInterval(iv); W.rayTest = rt; setTimeout(ok, 2500); } }, 100); }));
    const r = await play(async () => {
      const fl = await import('/js/fisicaleve.js'), { ensaiarRodas, ensaiarPasso } = fl;
      const CANNON = await import('cannon-es');
      const G = window.__game, W = window.__MP.world, B = W.broadphase, L = B.axisList, k = ['x', 'y', 'z'][B.axisIndex];
      const v3 = v => [v.x, v.y, v.z], q4 = q => [q.x, q.y, q.z, q.w];
      const corpo = b => [b.id, b.type, b.sleepState, b.timeLastSleepy, b.collisionResponse, b.aabbNeedsUpdate, b.wakeUpAfterNarrowphase,
        ...v3(b.position), ...q4(b.quaternion), ...v3(b.velocity), ...v3(b.angularVelocity), ...v3(b.force), ...v3(b.torque),
        ...v3(b.previousPosition), ...v3(b.interpolatedPosition), ...q4(b.interpolatedQuaternion), ...v3(b.aabb.lowerBound), ...v3(b.aabb.upperBound)];
      const roda = w => { const o = []; for (const [n, x] of Object.entries(w)) { if (typeof x === 'number' || typeof x === 'boolean') o.push(n, x); else if (x && typeof x.x === 'number') o.push(n, ...v3(x)); }
        const rr = w.raycastResult; o.push('rr', rr.hasHit, rr.distance, rr.hitFaceIndex, rr.suspensionLength, rr.directionWorld ? v3(rr.directionWorld) : 0, ...v3(rr.hitPointWorld), ...v3(rr.hitNormalWorld), rr.body && rr.body.id); return o; };
      const foto = (w = W, carros = G.Car.vehicles.map(v => v.vehicle)) => JSON.stringify({ corpos: w.bodies.map(corpo), lista: w.broadphase.axisList.map(b => b.id), rodas: carros.map(v => v.wheelInfos.map(roda)),
        mundo: [w.stepnumber, w.time, w.accumulator, w.contacts.length, w.broadphase.dirty, w.bodies.length],
        contadores: [CANNON.Body, CANNON.Shape, CANNON.Material, CANNON.ContactMaterial, CANNON.Equation, CANNON.Constraint].map(C => C.idCounter) });
      const antes = foto(), ordemAntes = L.slice();
      let sorteios = 0; const mr = Math.random; Math.random = function () { sorteios++; return mr.call(this); };
      let raios = 0; const rt = W.rayTest; W.rayTest = function (...a) { raios++; return rt.apply(this, a); };
      let passos = 0, mini = null;
      try {
        for (const _ of ensaiarRodas(W, () => G.Car.vehicles.map(v => v.vehicle))) ;
        /* o passo ensaiado num mundo à parte, montado como o do jogo; os contadores de número do cannon-es voltam */
        for (const _ of ensaiarPasso(w => { mini = w; w.allowSleep = true; return null; })) passos++;
      } finally { Math.random = mr; W.rayTest = rt; }
      const depois = foto();
      /* NUM MUNDO NOVO, que o ensaio nunca viu: no do jogo o ensaio automático já passou, e o que ele ligasse e não desligasse já estaria
         na foto de antes (com o `collisionResponse` sem volta, este caso ficava verde e os carros parados, sem colisão) */
      const novo = (() => {
        const { aliviarMundo, aquecerMundo, ordenarSoSeMudou } = fl, w = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) }), carros = [];
        w.broadphase = ordenarSoSeMudou(new CANNON.SAPBroadphase(w)); aliviarMundo(w); w.allowSleep = true;
        const chao = new CANNON.Body({ mass: 0 }); chao.addShape(new CANNON.Box(new CANNON.Vec3(40, 1, 40))); chao.position.set(0, -1, 0); w.addBody(chao);
        for (let i = 0; i < 3; i++) {
          const b = new CANNON.Body({ mass: 1200, position: new CANNON.Vec3(8 * i - 8, 0.7, 0) }); b.addShape(new CANNON.Box(new CANNON.Vec3(2, 0.5, 0.9)));
          const c = new CANNON.RaycastVehicle({ chassisBody: b, indexRightAxis: 2, indexForwardAxis: 0, indexUpAxis: 1 });
          for (const [x, z] of [[1.4, 0.8], [1.4, -0.8], [-1.4, 0.8], [-1.4, -0.8]]) c.addWheel({ radius: 0.35, directionLocal: new CANNON.Vec3(0, -1, 0), suspensionRestLength: 0.5, axleLocal: new CANNON.Vec3(0, 0, 1), chassisConnectionPointLocal: new CANNON.Vec3(x, 0, z) });
          w.addBody(b); c.addToWorld(w); carros.push(c);
        }
        for (const _ of aquecerMundo(w)) ;
        const a = JSON.parse(foto(w, carros)); let n = 0, achou = 0; const rtN = w.rayTest; w.rayTest = function (de, ate, res) { n++; rtN.call(this, de, ate, res); if (res.hasHit && res.body === chao) achou++; };
        for (const _ of ensaiarRodas(w, () => carros)) ;
        for (const _ of ensaiarPasso(x => { x.allowSleep = true; return null; })) ;
        const d = JSON.parse(foto(w, carros));
        return { n, achou, difs: Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(d[k])) };
      })();
      /* a ordem que o passo faria: a mesma lista, ordenada de forma estável pela caixa no eixo do broadphase */
      const esperada = ordemAntes.slice().sort((a, b) => a.aabb.lowerBound[k] - b.aabb.lowerBound[k]).map(b => b.id);
      const difs = []; const A = JSON.parse(antes), D = JSON.parse(depois);
      for (const chave of ['corpos', 'rodas', 'mundo', 'contadores']) if (JSON.stringify(A[chave]) !== JSON.stringify(D[chave])) difs.push(chave);
      return { novo, raios, sorteios, difs, ordemCerta: JSON.stringify(D.lista) === JSON.stringify(esperada), ordenada: L.every((b, i) => !i || L[i - 1].aabb.lowerBound[k] <= b.aabb.lowerBound[k]),
        veiculos: G.Car.vehicles.length, corposN: W.bodies.length, passos, passosMini: mini ? mini.stepnumber : 0, contatosMini: mini ? mini.contacts.length : 0 };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.veiculos > 5, `cenário: ${r.veiculos} carros`);
    assert.equal(r.raios, r.veiculos * 4, 'cenário: um raio por roda');
    assert.deepEqual(r.novo, { n: 12, achou: 12, difs: [] }, 'num mundo que nunca foi ensaiado, o ensaio mudou alguma coisa');
    assert.ok(r.passosMini >= 10 && r.contatosMini > 0, `cenário: o mundo à parte andou ${r.passosMini} passos com ${r.contatosMini} contatos`);
    assert.deepEqual(r.difs, [], `o ensaio mudou: ${r.difs.join(', ')}`);
    assert.equal(r.sorteios, 0, `o ensaio sorteou ${r.sorteios} vezes`);
    assert.ok(r.ordemCerta && r.ordenada, 'a ordem do broadphase depois do ensaio não é a ordenação estável que o passo faria');
  });

  /* POR ÚLTIMO o log do V8: ele só chega inteiro ao disco com a página fechada */
  it('o primeiro quadro do jogo não compila o código do jogo nem o passo do cannon-es', async t => {
    assert.ok(r, 'cenário: o quadro não foi medido');
    await p.close();   // o processo da página fecha e o log dela chega inteiro ao disco
    /* no log do V8: a compilação de uma função (`interpreter`, o bytecode) entre a 1ª execução das duas marcas */
    let linhas = null;
    for (let i = 0; i < 40 && !linhas; i++) {
      for (const f of fs.readdirSync(PASTA)) { const x = fs.readFileSync(path.join(PASTA, f), 'utf8'); if (x.includes(',marcaFimPQ')) linhas = x.split('\n'); }
      if (!linhas) await sleep(250);
    }
    assert.ok(linhas, 'cenário: o log do V8 da página não chegou ao disco');
    const url = new Map(); let u0 = null, u1 = null; const comp = [];
    for (const l of linhas) { const x = l.split(',');
      if (x[0] === 'script-details') url.set(x[1], x[2].split('?')[0]);
      else if (x[0] === 'function' && x[1] === 'interpreter') { if (x[7] === 'marcaComecoPQ') u0 = +x[6]; else if (x[7] === 'marcaFimPQ') u1 = +x[6]; else comp.push([x[2], +x[6]]); } }
    assert.ok(u0 !== null && u1 !== null, 'cenário: as marcas do quadro não estão no log do V8');
    const noQuadro = comp.filter(([, us]) => us > u0 && us < u1), frias = new Map();
    for (const [sid] of noQuadro) { const m = /\/(js\/[^/]+\.js|game\.js)$/.exec(url.get(sid) || ''); if (m) frias.set(m[1], (frias.get(m[1]) || 0) + 1); }
    const lista = [...frias].sort((a, b) => b[1] - a[1]).map(([a, n]) => `${a} ${n}`), doJogo = [...frias.values()].reduce((a, b) => a + b, 0);
    const cannon = noQuadro.filter(([sid]) => /cannon-es/.test(url.get(sid) || '')).length;
    t.diagnostic(JSON.stringify({ ms: r.ms, compiladas: noQuadro.length, doJogo, cannon, frias: lista.slice(0, 12) }));
    /* sem a dica, 489 funções compiladas no quadro (84 do game.js, 15 do js/fpbody.js, 20 do js/interact.js...); com ela, as
       que sobram são do cannon-es, do three, do socket.io e de js/xr/ (73, medido) */
    assert.ok(doJogo <= 10, `${doJogo} funções de módulos do jogo compiladas no primeiro quadro (falta a dica na 1ª linha?): ${lista.join(', ')}`);
    /* o passo do cannon-es, ensaiado no mundo à parte: sem o ensaio eram 41 funções dele no quadro */
    assert.ok(cannon <= 12, `${cannon} funções do cannon-es compiladas no primeiro quadro (o passo não foi ensaiado no menu?)`);
  });
});
