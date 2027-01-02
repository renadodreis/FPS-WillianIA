/* ================================================================
   QA — prewarm.js (linkagem antecipada de programas WebGL).
   Roda em Node puro: o renderer é dublê, nada de GL de verdade.

   Contrato: todo material precisa ter programa linkado ANTES do
   tiroteio. Linkar no meio do frame trava 30-200 ms; linkar no lobby
   não custa nada. Warm repetido não pode refazer trabalho.
   ================================================================ */
'use strict';
const { describe, it, before, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

let P;
before(async () => { P = await import('../js/prewarm.js'); });

let uid = 0;
const tex = () => ({ isTexture: true, uuid: `t${uid++}` });
const mat = (extra = {}) => ({ uuid: `m${uid++}`, ...extra });

/* Nó mínimo com o mesmo contrato de Object3D.traverse. */
function node(children = [], material = null) {
  const self = {
    children, material,
    isMesh: !!material,
    traverse(fn) { fn(self); for (const c of children) c.traverse(fn); },
  };
  return self;
}

function fakeRenderer({ async: useAsync = true, throwOn = null } = {}) {
  const calls = { compile: 0, compileAsync: 0, initTexture: [] };
  const r = {
    calls,
    initTexture(t) {
      if (throwOn === 'initTexture') throw new Error('sem contexto GL');
      calls.initTexture.push(t.uuid);
    },
    compile() {
      if (throwOn === 'compile') throw new Error('sem contexto GL');
      calls.compile++;
    },
  };
  if (useAsync) r.compileAsync = async () => {
    if (throwOn === 'compileAsync') throw new Error('sem contexto GL');
    calls.compileAsync++;
  };
  return r;
}

const scene = () => node();
const camera = {};

describe('prewarm — caminho feliz', () => {
  it('prefere compileAsync (KHR_parallel_shader_compile) quando existe', async () => {
    const renderer = fakeRenderer({ async: true });
    const root = node([node([], mat())]);
    const pw = P.createPrewarm({ renderer, scene: root, camera });
    await pw.warm();
    assert.equal(renderer.calls.compileAsync, 1);
    assert.equal(renderer.calls.compile, 0, 'compile síncrono trava a thread: só como fallback');
  });

  it('cai pro compile síncrono quando compileAsync não existe', async () => {
    const renderer = fakeRenderer({ async: false });
    const root = node([node([], mat())]);
    await P.createPrewarm({ renderer, scene: root, camera }).warm();
    assert.equal(renderer.calls.compile, 1);
  });

  it('sobe as texturas dos materiais junto (upload no lobby, não no tiro)', async () => {
    const renderer = fakeRenderer();
    const a = tex(), b = tex();
    const root = node([node([], mat({ map: a, normalMap: b, color: 0xff0000 }))]);
    const pw = P.createPrewarm({ renderer, scene: root, camera });
    const r = await pw.warm();
    assert.deepEqual(renderer.calls.initTexture.sort(), [a.uuid, b.uuid].sort());
    assert.equal(r.textures, 2);
    assert.equal(r.materials, 1);
  });

  it('aceita material em array (multi-material)', async () => {
    const renderer = fakeRenderer();
    const root = node([node([], [mat(), mat()])]);
    const r = await P.createPrewarm({ renderer, scene: root, camera }).warm();
    assert.equal(r.materials, 2);
  });
});

describe('prewarm — não repete trabalho', () => {
  it('segundo warm da mesma cena não chama o compilador de novo', async () => {
    const renderer = fakeRenderer();
    const root = node([node([], mat())]);
    const pw = P.createPrewarm({ renderer, scene: root, camera });
    await pw.warm();
    const r2 = await pw.warm();
    assert.equal(renderer.calls.compileAsync, 1, 'nada novo na cena: warm é no-op');
    assert.equal(r2.materials, 0);
    assert.equal(r2.skipped, true);
  });

  it('material novo depois do primeiro warm dispara um warm novo', async () => {
    const renderer = fakeRenderer();
    const root = node([node([], mat())]);
    const pw = P.createPrewarm({ renderer, scene: root, camera });
    await pw.warm();
    root.children.push(node([], mat()));
    const r2 = await pw.warm();
    assert.equal(renderer.calls.compileAsync, 2);
    assert.equal(r2.materials, 1, 'só o material novo entra na conta');
  });

  it('invalidate força relinkagem (troca de sombra recompila shader)', async () => {
    const renderer = fakeRenderer();
    const root = node([node([], mat())]);
    const pw = P.createPrewarm({ renderer, scene: root, camera });
    await pw.warm();
    pw.invalidate();
    await pw.warm();
    assert.equal(renderer.calls.compileAsync, 2);
  });
});

describe('prewarm — fila de assets tardios', () => {
  it('schedule adia o warm; flush executa na janela segura', async () => {
    const renderer = fakeRenderer();
    const pw = P.createPrewarm({ renderer, scene: scene(), camera });
    const glb = node([node([], mat())]);
    pw.schedule(glb);
    assert.equal(renderer.calls.compileAsync, 0, 'GLB caiu no meio da partida: não linka agora');
    assert.equal(pw.stats.queued, 1);
    const r = await pw.flush();
    assert.equal(r.materials, 1);
    assert.equal(pw.stats.queued, 0);
  });

  /* o menu só corta de plano com a fila vazia (`mayTour`, game.js): ela dizia zero assim que o flush começava */
  it('enquanto o flush trabalha, a fila não diz que acabou', async () => {
    let solta; const renderer = fakeRenderer(); renderer.compileAsync = () => new Promise(r => { solta = r; });
    const pw = P.createPrewarm({ renderer, scene: node([node([], mat())]), camera });
    pw.schedule(node([node([], mat())]));
    const f = pw.flush(); assert.equal(pw.stats.queued, 2); solta(); await new Promise(setImmediate);
    assert.equal(pw.stats.queued, 1, 'a cena ainda não foi aquecida'); solta(); await f; assert.equal(pw.stats.queued, 0);
  });

  it('flush com fila vazia ainda cobre a cena principal', async () => {
    const renderer = fakeRenderer();
    const root = node([node([], mat())]);
    await P.createPrewarm({ renderer, scene: root, camera }).flush();
    assert.equal(renderer.calls.compileAsync, 1);
  });
});

/* O programa da sombra não sai do `compile`, e a chave dele conta as luzes: no headset (4 cascatas viram 2) o primeiro baú que
   projetava sombra compilava com o jogador andando. No jogo de verdade: test/eventos-vr, 1 a 2 programas no caminho do comboio
   sem a chamada de game.js ou sem o `needsUpdate`, 0 com os dois. */
describe('prewarm — um de cada tipo passa pelo mapa de sombra no menu', () => {
  it('o mais leve de cada tipo fica sem o corte pela vista por 8 desenhos, e volta como era; mudou a conta de luzes, de novo', async () => {
    const T = await import('three'), cena = new T.Scene(), sol = new T.DirectionalLight(), sol2 = new T.DirectionalLight(), geo = n => new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const m = new T.MeshStandardMaterial(), leve = new T.Mesh(geo(30), m), pesado = new T.Mesh(geo(300), m), muitos = new T.InstancedMesh(geo(30), m, 4), escondido = new T.Mesh(geo(3), m), semSombra = new T.Mesh(geo(3), m);
    for (const o of [leve, pesado, muitos, escondido]) o.castShadow = true; escondido.visible = false; cena.add(sol, sol2, pesado, leve, muitos, escondido, semSombra);
    let dele = 0; leve.onBeforeShadow = () => { dele++; }; const meu = leve.onBeforeShadow, prof = new T.MeshDepthMaterial();
    const pw = P.createPrewarm({ renderer: { shadowMap: { enabled: true } }, scene: cena, camera: new T.PerspectiveCamera() }), soltos = () => [leve, pesado, muitos, escondido, semSombra].map(o => !o.frustumCulled);
    const desenha = (o, n) => { for (let i = 0; i < n; i++) o.onBeforeShadow(null, o, null, null, o.geometry, prof, null); };
    pw.sombras(); pw.sombras(); assert.deepEqual(soltos(), [true, false, true, false, false]);
    desenha(leve, 7); assert.ok(!leve.frustumCulled); desenha(leve, 1); desenha(muitos, 8);
    assert.deepEqual(soltos(), [false, false, false, false, false]); assert.equal(leve.onBeforeShadow, meu, 'o gancho do próprio objeto se perdeu'); assert.equal(dele, 8); assert.equal(prof.version, 16, 'o three só confere o programa com o `needsUpdate`');
    pw.sombras(); assert.deepEqual(soltos(), [false, false, false, false, false], 'aqueceu duas vezes a mesma conta de luzes');
    cena.remove(sol2); pw.sombras(); pw.sombras(); assert.deepEqual(soltos(), [true, false, true, false, false]);
  });
});

describe('prewarm — nunca derruba o jogo', () => {
  for (const throwOn of ['compileAsync', 'compile', 'initTexture']) {
    it(`engole falha de ${throwOn} (headless/contexto perdido) e segue`, async () => {
      const renderer = fakeRenderer({ async: throwOn !== 'compile', throwOn });
      const root = node([node([], mat({ map: tex() }))]);
      const pw = P.createPrewarm({ renderer, scene: root, camera });
      await assert.doesNotReject(() => pw.warm());
      assert.ok(pw.stats.errors >= 1, 'falha é contada, não propagada');
    });
  }

  it('renderer ausente não quebra o boot', async () => {
    const pw = P.createPrewarm({ renderer: null, scene: scene(), camera });
    await assert.doesNotReject(() => pw.warm());
  });

  /* O loop chama isto sem await. Uma promise rejeitada aqui vira
     unhandledrejection no console do jogador — e o prewarm é otimização,
     não pode virar erro visível. */
  it('travessia que explode não rejeita a promise (loop chama sem await)', async () => {
    const renderer = fakeRenderer();
    const podre = { traverse() { throw new Error('nó corrompido'); } };
    const pw = P.createPrewarm({ renderer, scene: podre, camera });
    await assert.doesNotReject(() => pw.warm());
    await assert.doesNotReject(() => pw.flush());
    assert.ok(pw.stats.errors >= 1, 'falha tem que ser contada');
  });

  it('flush não rejeita nem quando um item da fila está podre', async () => {
    const renderer = fakeRenderer();
    const pw = P.createPrewarm({ renderer, scene: scene(), camera });
    pw.schedule({ traverse() { throw new Error('GLB meio carregado'); } });
    pw.schedule(node([node([], mat())]));
    const r = await pw.flush();
    assert.equal(r.materials, 1, 'item bom da fila tem que passar mesmo assim');
    assert.equal(pw.stats.queued, 0, 'fila drenada apesar do item podre');
  });
});

/* A FATIA prepara cada SITUAÇÃO de desenho (contagem de luzes, monitor ou headset)
   sem pôr nada na cena e sem deixar rastro no material. */
describe('prewarm — fatias por contexto', () => {
  let T;
  before(async () => { T = await import('three'); });
  const buffer = { nome: 'buffer do pós' };
  function montar({ custo = 0, pronto = () => true } = {}) {
    const S = new T.Scene(), feitos = [], progs = new Map();
    let alvo = buffer, t = 0;
    const renderer = {
      properties: { get: m => ({ currentProgram: progs.get(m) }) }, shadowMap: { enabled: true },
      info: { render: { calls: 7 }, autoReset: true }, xr: { enabled: true }, desenhos: [], subidas: [],
      getRenderTarget: () => alvo, setRenderTarget: a => { alvo = a; },
      initTexture(x) { this.subidas.push(x); },
      compile(o, cam, palco) {
        t += custo;
        let luzes = 0; palco.traverseVisible(l => { if (l.isLight) luzes++; });
        const p = { program: {}, isReady: pronto, lidos: 0, getUniforms() { this.lidos++; }, getAttributes() {} };
        progs.set(o.material, p);
        feitos.push({ m: o.material, luzes, alvo, cascatas: o.material.defines && o.material.defines.CSM_CASCADES, p, naCena: S.children.length });
      },
      render(palco, cam) { this.desenhos.push([palco.children.filter(o => o.isMesh).length, alvo, this.xr.enabled]); },
    };
    const pw = P.createPrewarm({ renderer, scene: S, camera: new T.PerspectiveCamera(), alvo: () => buffer, palco: new T.Scene(),
      olhoDoEnsaio: new T.PerspectiveCamera(), novaProfundidade: () => new T.MeshDepthMaterial() });
    return { S, pw, renderer, feitos, real: performance.now, relogio() { performance.now = () => t; }, passa: ms => { t += ms; } };
  }
  const caixa = (m, sombra) => { const o = new T.Mesh(new T.BoxGeometry(), m); o.castShadow = !!sombra; return o; };
  const rodar = (pw, c, n = 50) => { let i = 0; while (pw.fatia(c, 1000) && ++i < n); return i; };

  it('cada contexto compila com as luzes e o alvo dele, e a cena não muda', () => {
    const k = montar(), sol = new T.DirectionalLight(), longe = new T.DirectionalLight(), apagada = new T.PointLight(), nave = new T.PointLight();
    apagada.visible = false; k.S.add(sol, longe, apagada, caixa(new T.MeshStandardMaterial()));
    rodar(k.pw, [{ id: 'a', alvo: () => buffer }, { id: 'nave', luzes: [nave], alvo: () => buffer }, { id: 'vr', fora: [longe], alvo: () => null }]);
    assert.deepEqual(k.feitos.map(f => [f.luzes, f.alvo]), [[2, buffer], [3, buffer], [1, null]]);
    assert.equal(k.S.children.length, 4);
    assert.equal(k.renderer.getRenderTarget(), buffer, 'o alvo voltou');
    assert.ok(k.pw.pronto(['a', 'nave', 'vr']) && !k.pw.pronto(['outro']));
  });

  /* quem vira protótipo de outro objeto ganha do V8 uma forma interna só dele (medido no jogo em
     test/solo-sem-compilar): a peça vestida para o aquecimento leva os dados da de verdade, sem encostar nela */
  it('a peça vai ao compilador com os dados dela, e volta com a mesma forma interna de uma que nunca foi', () => {
    require('node:v8').setFlagsFromString('--allow-natives-syntax'); const mesma = new Function('a', 'b', 'return %HaveSameMap(a, b)');
    const k = montar(), foram = [], prova = {}, longe = new T.Scene(), compila = k.renderer.compile, novas = () => [caixa(new T.MeshStandardMaterial(), true), new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 3), new T.SkinnedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial())];
    k.renderer.compile = function (o, ...a) { foram.push(o); return compila.call(this, o, ...a); };
    k.renderer.render = palco => { palco.updateMatrixWorld(); foram.push(palco.children.find(f => f.isMesh)); };   // o `render` do three começa por aí
    /* o grupo está longe da origem, e a peça tem a dela dentro dele: o Mercado, a bandeira do castelo e a casa na árvore
       eram desenhados em cima de onde o jogador nasce, porque a prova escrevia neles a matriz LOCAL */
    const pecas = novas(), irmas = novas(), grupo = p => { const g = new T.Group(); g.position.set(-236, 7, 112); p.forEach(o => o.position.set(3, 1, 0)); return g.add(...p); };
    k.S.add(grupo(pecas)); longe.add(grupo(irmas)); k.S.updateMatrixWorld(); longe.updateMatrixWorld();
    const c = [{ id: 'a', alvo: () => buffer, prova }]; rodar(k.pw, c); rodar(k.pw, c);
    pecas.forEach((o, i) => { assert.deepEqual(o.matrixWorld.elements, irmas[i].matrixWorld.elements, 'a prova levou a peça para outro lugar do mundo'); if (o.isSkinnedMesh) assert.deepEqual(o.bindMatrixInverse.elements, irmas[i].bindMatrixInverse.elements, 'e os ossos dela'); });
    pecas.forEach((o, i) => { const v = foram.filter(f => f.geometry === o.geometry); assert.ok(v.length >= 2, 'cenário: a peça não passou pelo compilador e pela prova');
      for (const f of v) { assert.notEqual(f, o); for (const q of ['id', 'matrixWorld', 'modelViewMatrix', 'normalMatrix', 'position', 'instanceMatrix', 'skeleton', 'bindMatrix']) assert.equal(f[q], o[q], q); assert.deepEqual([f.children.length, f.visible, f.frustumCulled], [0, true, false]); }
      assert.ok(mesma(o, irmas[i]), `${o.isInstancedMesh ? 'InstancedMesh' : o.type}: ficou com uma forma só dela`); });
  });

  it('a mudança do material vale só durante a compilação', () => {
    const k = montar(), m = new T.MeshStandardMaterial(); m.defines = { CSM_CASCADES: 4 };
    k.S.add(caixa(m));
    rodar(k.pw, [{ id: 'vr', alvo: () => null, vestir: x => { x.defines.CSM_CASCADES = 2; return () => { x.defines.CSM_CASCADES = 4; }; } }]);
    assert.equal(k.feitos[0].cascatas, 2); assert.equal(m.defines.CSM_CASCADES, 4);
  });

  it('para no tempo dado e continua no quadro seguinte', () => {
    const k = montar({ custo: 3 });
    for (let i = 0; i < 9; i++) k.S.add(caixa(new T.MeshStandardMaterial()));
    k.relogio();
    try {
      const c = [{ id: 'vr', alvo: () => null }], por = [];
      for (let antes = 0; k.pw.fatia(c, 4); antes = k.feitos.length) por.push(k.feitos.length - antes);
      assert.ok(Math.max(...por) <= 2, `${por}`); assert.equal(k.feitos.length, 9);
    } finally { performance.now = k.real; }
  });

  it('não lê o programa que o driver ainda está linkando', () => {
    let ok = false; const k = montar({ pronto: () => ok });
    k.S.add(caixa(new T.MeshStandardMaterial()));
    const c = [{ id: 'vr' }];
    assert.equal(k.pw.fatia(c, 1000), true); assert.equal(k.pw.fatia(c, 1000), true);
    assert.equal(k.feitos[0].p.lidos, 0); assert.equal(k.pw.pronto(['vr']), false);
    ok = true; k.pw.fatia(c, 1000);
    assert.equal(k.feitos[0].p.lidos, 1); assert.equal(k.pw.pronto(['vr']), true);
  });

  it('quem projeta sombra ganha o programa da sombra, e o entregue é desenhado uma vez na miniatura', () => {
    const k = montar(), g = new T.Group(), mini = { nome: 'mini' };
    g.add(caixa(new T.MeshStandardMaterial({ map: new T.Texture({}) }), true));
    k.pw.entregar(g);
    const c = [{ id: 'vr', alvo: () => null, miniatura: mini }];
    rodar(k.pw, c); rodar(k.pw, c);
    assert.deepEqual(k.feitos.map(f => [f.m.type, f.alvo]), [['MeshStandardMaterial', null], ['MeshDepthMaterial', buffer]]);
    assert.deepEqual(k.renderer.desenhos, [[1, mini, false]]);
    assert.equal(k.renderer.subidas.length, 1);
    assert.deepEqual([k.renderer.info.render.calls, k.renderer.info.autoReset, k.renderer.xr.enabled], [7, true, true]);
    assert.equal(k.pw.stats.queued, 0, 'o que é só do headset não entra na fila do monitor');
  });

  it('quem só se desenha com uma conta de luzes (a nave, `soCom`) só é preparado nela, iluminado ou não, mesmo depois de entrar na cena', () => {
    const k = montar(), nave = new T.Group(), luzes = n => Array.from({ length: n }, () => new T.PointLight());
    nave.add(caixa(new T.MeshStandardMaterial({ name: 'casco' }))); nave.add(caixa(new T.MeshBasicMaterial({ name: 'janela' })));
    for (const o of nave.children) o.userData.soCom = 4;
    k.S.add(caixa(new T.MeshStandardMaterial({ name: 'chao' }))); k.pw.entregar(nave);
    const c = [{ id: 'a0', luzes: [] }, { id: 'a4', luzes: luzes(4) }, { id: 'a2', luzes: luzes(2) }], nomes = () => k.feitos.map(f => f.m.name).sort();
    rodar(k.pw, c); rodar(k.pw, c);
    assert.deepEqual(nomes(), ['casco', 'chao', 'chao', 'chao', 'janela']);
    k.S.add(nave); k.pw.invalidate(); k.feitos.length = 0;
    rodar(k.pw, [c[0], c[2]]); rodar(k.pw, [c[0], c[2]]);
    assert.deepEqual(nomes(), ['chao', 'chao'], 'a nave no céu foi preparada para a conta de quando ela já foi embora');
  });

  /* a queda da cidade troca a conta de luzes de todos: cinquenta programas prontos, mas nunca
     desenhados, seguravam a tela do PC por até 400 ms no quadro do impacto */
  it('na prova, cada programa é desenhado UMA vez depois de pronto, com as luzes do contexto; quem estreia nele, malha por malha', () => {
    let ok = false; const k = montar({ pronto: () => ok }), prova = { nome: 'prova' }, visto = [], ruina = new T.MeshStandardMaterial();
    k.renderer.render = palco => { const o = palco.children.find(f => f.isMesh); visto.push([o.material.type, palco.children.filter(f => f.isLight).length, k.renderer.getRenderTarget()]); };
    k.S.add(caixa(new T.MeshStandardMaterial(), true));
    const c = [{ id: 'a', alvo: () => buffer, prova }, { id: 'b', luzes: [new T.PointLight(), new T.PointLight()], alvo: () => buffer, prova, estreiam: () => [caixa(ruina), caixa(ruina), caixa(ruina)] }];
    k.pw.fatia(c, 1000); assert.deepEqual(visto, [], 'desenhou com o driver ainda ligando: a tela esperava por ele');
    ok = true; rodar(k.pw, c); rodar(k.pw, c);
    const de = n => visto.filter(v => v[1] === n).map(v => v[0]).sort();
    assert.deepEqual(de(0), ['MeshDepthMaterial', 'MeshStandardMaterial']);
    assert.deepEqual(de(2), ['MeshDepthMaterial', ...Array(4).fill('MeshStandardMaterial')]);
    assert.ok(visto.every(v => v[2] === prova)); assert.equal(k.renderer.getRenderTarget(), buffer, 'o alvo voltou');
    assert.ok(k.pw.pronto(['a', 'b']));
  });

  it('sombra: quem só a liga no meio da partida diz antes, e a conta de luzes de ANTES da entrada em VR também sai pronta', () => {
    const k = montar(), sol = new T.DirectionalLight(), longe = new T.DirectionalLight(), o = caixa(new T.MeshStandardMaterial());
    o.userData.sombraDepois = true; k.S.add(sol, longe, o);
    rodar(k.pw, [{ id: 'vr', fora: [longe], alvo: () => null }]);
    assert.deepEqual(k.feitos.filter(f => f.m.isMeshDepthMaterial).map(f => f.luzes), [1, 2]);
    assert.equal(o.castShadow, false, 'o aquecimento não liga a sombra de ninguém');
  });

  it('uma peça por programa primeiro: a repetida só vai depois de todos os contextos terem o deles', () => {
    const k = montar(), ids = new Map();
    const compile = k.renderer.compile;
    // o dublê do cache do three: mesma cor e mesma conta de luzes, mesmo programa
    k.renderer.compile = function (o, cam, palco) {
      compile.call(this, o, cam, palco);
      const f = k.feitos[k.feitos.length - 1], ch = `${f.m.color.getHex()}|${f.luzes}`;
      if (!ids.has(ch)) ids.set(ch, ids.size);
      f.p.id = ids.get(ch);
    };
    for (const cor of [1, 1, 2, 1, 2]) k.S.add(caixa(new T.MeshStandardMaterial({ color: cor })));
    const lampada = new T.PointLight(), nave = new T.PointLight();
    rodar(k.pw, [{ id: 'vr0', familia: 'vr' }, { id: 'vr1', familia: 'vr', luzes: [lampada] }, { id: 'vr2', familia: 'vr', luzes: [lampada, nave] }]);
    assert.deepEqual(k.feitos.map(f => f.luzes), [0, 0, 0, 0, 0, 1, 1, 2, 2, 1, 1, 1, 2, 2, 2]);
    assert.deepEqual(new Set(k.feitos.slice(5, 7).map(f => f.m.color.getHex())), new Set([1, 2]));
  });

  it('luz da cena que acende no meio do menu refaz o contexto; entrar em VR, com a mesma conta, não', () => {
    const k = montar(), sol = new T.DirectionalLight(), longe = new T.DirectionalLight(), farol = new T.PointLight();
    farol.visible = false; k.S.add(sol, longe, farol, caixa(new T.MeshStandardMaterial()));
    k.relogio();
    try {
      const menu = [{ id: 'vr0', familia: 'vr', fora: [longe] }], sessao = [{ id: 'vr0', familia: 'vr' }];
      const gira = c => { for (let i = 0; i < 6; i++) { k.passa(600); k.pw.fatia(c, 1000); } };
      gira(menu); assert.deepEqual(k.feitos.map(f => f.luzes), [1]);
      longe.visible = false; gira(sessao); assert.equal(k.feitos.length, 1, 'refez o que já estava pronto');
      farol.visible = true; gira(sessao); assert.deepEqual(k.feitos.map(f => f.luzes), [1, 2]);
    } finally { performance.now = k.real; }
  });
});

/* O ATAQUE À CIDADE troca a contagem de luzes duas vezes, e o lobby deixa tudo
   pronto: aqui, o que faltava para nenhum programa ficar para a hora. */
describe('prewarm — nada fica para o ataque', () => {
  let T;
  before(async () => { T = await import('three'); });
  /* dublê do three: um programa por (material, contagem de luzes); o transparente
     dos dois lados liga costas e frente, e só a frente fica no material */
  function montar({ pronto = () => true } = {}) {
    const S = new T.Scene(), props = new Map(), programs = [], feitos = [];
    const renderer = {
      info: { programs, render: {} }, shadowMap: { enabled: true }, xr: {},
      properties: { get(m) { if (!props.has(m)) props.set(m, {}); return props.get(m); } },
      getRenderTarget: () => null, setRenderTarget() {}, initTexture() {},
      compile(raiz, cam, palco) {
        let luzes = 0; palco.traverseVisible(l => { if (l.isLight) luzes++; });
        raiz.traverse(o => {
          const m = o.material; if (!m) return;
          const doisLados = m.transparent && m.side === T.DoubleSide && !m.forceSinglePass;
          for (const lado of doisLados ? ['costas', 'frente'] : ['unico']) {
            const p = { program: {}, lidos: 0, lado, isReady: pronto, getUniforms() { this.lidos++; }, getAttributes() {} };
            programs.push(p); this.properties.get(m).currentProgram = p;
          }
          feitos.push({ o, m, luzes });
        });
      },
    };
    const pw = P.createPrewarm({ renderer, scene: S, camera: new T.PerspectiveCamera(), alvo: () => null, palco: new T.Scene(),
      olhoDoEnsaio: new T.PerspectiveCamera(), novaProfundidade: () => new T.MeshDepthMaterial() });
    return { S, pw, renderer, programs, feitos };
  }
  const caixa = m => new T.Mesh(new T.BoxGeometry(), m);
  const luzes = n => Array.from({ length: n }, () => new T.PointLight());
  const rodar = (pw, c, ...a) => { for (let i = 0; i < 80 && pw.fatia(c, 1000, ...a); i++); };

  it('quem não conta luz fica com um programa só; o iluminado e o transparente dos dois lados ganham um por contagem', () => {
    const k = montar(), ceu = new T.MeshBasicMaterial(), casa = new T.MeshStandardMaterial(), anel = new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide });
    k.S.add(caixa(ceu), caixa(casa), caixa(anel));
    rodar(k.pw, [{ id: 'a' }, { id: 'b', luzes: luzes(3) }, { id: 'c', luzes: luzes(2) }]);
    const contagens = m => k.feitos.filter(f => f.m === m).map(f => f.luzes).sort();
    assert.deepEqual([contagens(ceu), contagens(casa), contagens(anel)], [[0], [0, 2, 3], [0, 2, 3]]);
  });

  it('o transparente dos dois lados sai com os DOIS programas lidos: o que faltasse parava a tela no primeiro desenho', () => {
    const k = montar();
    k.S.add(caixa(new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide })));
    rodar(k.pw, [{ id: 'a' }]);
    assert.deepEqual(k.programs.map(p => [p.lado, p.lidos]), [['costas', 1], ['frente', 1]]);
  });

  it('a versão do material sai carimbada: sem isso o primeiro desenho refaz a chave com as luzes daquela hora', () => {
    const k = montar(), nova = new T.MeshBasicMaterial(), usada = new T.MeshBasicMaterial();
    nova.needsUpdate = true; k.renderer.properties.get(usada).__version = 7;
    k.S.add(caixa(nova), caixa(usada));
    rodar(k.pw, [{ id: 'a' }]);
    assert.equal(k.renderer.properties.get(nova).__version, nova.version);
    assert.equal(k.renderer.properties.get(usada).__version, 7, 'quem já foi desenhado é do three');
  });

  it('sombra que se apaga no meio do menu sai em todas as contagens: vale a que foi anotada', () => {
    const k = montar(), o = caixa(new T.MeshStandardMaterial()); o.castShadow = true; k.S.add(o);
    const c = [{ id: 'a' }, { id: 'b', luzes: luzes(3) }];
    k.pw.fatia(c, 1000, 1); o.castShadow = false; rodar(k.pw, c);
    assert.deepEqual(k.feitos.filter(f => f.m.isMeshDepthMaterial).map(f => f.luzes), [0, 3]);
  });

  it('não passa de `noAr` programas à espera do driver', () => {
    const k = montar({ pronto: () => false });
    for (let i = 0; i < 9; i++) k.S.add(caixa(new T.MeshStandardMaterial()));
    for (let i = 0; i < 5; i++) k.pw.fatia([{ id: 'a' }], 1000, 2);
    assert.equal(k.programs.length, 2);
  });

  it('as luzes da nave saem da conta sem pedir sombra a mais, e a conta é a do lobby', () => {
    const k = montar(), sol = new T.DirectionalLight(), nave = luzes(4), o = caixa(new T.MeshStandardMaterial());
    o.castShadow = true; k.S.add(sol, o);
    rodar(k.pw, [{ id: 'b', luzes: luzes(3) }]);
    const antes = k.feitos.length;
    assert.deepEqual(k.feitos.map(f => f.luzes), [4, 4], 'material e sombra, com o sol e as 3 do ataque');
    k.S.add(...nave);
    const relogio = performance.now; let t = relogio.call(performance);
    try { performance.now = () => (t += 700); rodar(k.pw, [{ id: 'b', luzes: luzes(3), fora: nave }]); } finally { performance.now = relogio; }
    assert.equal(k.feitos.length, antes, 'refez o que o lobby já tinha feito');
    const semLobby = montar(); semLobby.S.add(new T.DirectionalLight(), ...nave, o);
    rodar(semLobby.pw, [{ id: 'b', luzes: luzes(3), fora: nave }]);
    assert.deepEqual(semLobby.feitos.map(f => f.luzes), [4, 4], 'quem entra direto na nave');
  });

  it('o que a fatia aprontou o flush não liga de novo na contagem da hora', async () => {
    const k = montar(), missil = caixa(new T.MeshBasicMaterial());
    k.pw.entregar(missil); rodar(k.pw, [{ id: 'a' }]);
    assert.equal(k.feitos.length, 1, 'cenário: a peça entregue não foi aprontada');
    k.S.add(missil, ...luzes(2)); await k.pw.flush();
    assert.equal(k.feitos.length, 1);
  });

  it('flush: um modelo que chega depois compila sozinho, com todo objeto que veste o material novo', async () => {
    const k = montar(), casa = new T.MeshStandardMaterial(), chegou = new T.MeshStandardMaterial();
    k.S.add(caixa(casa)); await k.pw.flush();
    assert.equal(k.feitos.length, 1);
    const a = caixa(chegou), b = new T.InstancedMesh(new T.BoxGeometry(), chegou, 2); k.S.add(a, b);
    await k.pw.flush();
    assert.deepEqual(k.feitos.slice(1).map(f => f.o), [a, b]);
  });

  /* O MODELO QUE CHEGA COM O JOGO ANDANDO. O quadro é o nosso: cada `quadro()` é um requestAnimationFrame */
  describe('estreia: um programa por quadro', () => {
    let fila, antes, solto;
    const quadro = async () => { const q = fila; fila = []; for (const f of q) f(); await new Promise(r => setImmediate(r)); };
    beforeEach(() => { solto = false; fila = []; antes = globalThis.requestAnimationFrame; globalThis.requestAnimationFrame = f => fila.push(f); });
    afterEach(() => { solto = true; if (antes) globalThis.requestAnimationFrame = antes; else delete globalThis.requestAnimationFrame; });
    const carro = (...ms) => { const g = new T.Group(); for (const m of ms) g.add(caixa(m)); return g; };
    const ate = async (p, n = 60) => { let foi = false, i = 0; p.then(() => { foi = true; }); while (!foi && i < n) { await quadro(); i++; } return foi ? i : Infinity; };

    it('o segundo carro do mesmo modelo espera o programa que o primeiro ainda liga', async () => {
      let pronto = false; const k = montar({ pronto: () => pronto || solto }), m = new T.MeshStandardMaterial(), entrou = [];
      k.pw.estrear(carro(m)).then(() => entrou.push(1)); k.pw.estrear(carro(m)).then(() => entrou.push(2));
      for (let i = 0; i < 10; i++) await quadro();
      assert.equal(k.programs.length, 1, 'cenário: o material é um só');
      assert.deepEqual(entrou, [], 'entrou na cena com o programa ainda ligando: quem o esperaria era o desenho');
      pronto = true; for (let i = 0; i < 10; i++) await quadro();
      assert.deepEqual(entrou.sort(), [1, 2]);
    });

    it('o que drena no solo (a cabine e o motorista que vêm com o carro) também liga um por quadro', async () => {
      const k = montar(); k.pw.schedule(carro(new T.MeshStandardMaterial(), new T.MeshStandardMaterial(), new T.MeshStandardMaterial()));
      const fim = k.pw.drenar(); let foi = false; fim.then(() => { foi = true; });
      let pior = k.programs.length;
      for (let i = 0; i < 40 && !foi; i++) { const n = k.programs.length; await quadro(); pior = Math.max(pior, k.programs.length - n); }
      assert.ok(foi && k.programs.length === 3, `cenário: ${k.programs.length} programas`);
      assert.equal(pior, 1, `${pior} programas num quadro só`);
      assert.ok(k.programs.every(p => p.lidos === 1), 'programa entregue sem a primeira leitura');
    });

    it('enquanto o driver liga o de um modelo, o quadro serve ao seguinte', async () => {
      const k = montar(), lento = new T.MeshStandardMaterial(), b = carro(new T.MeshStandardMaterial());
      const a = k.pw.estrear(carro(lento)), segundo = k.pw.estrear(b);
      await quadro(); k.programs[0].isReady = () => solto;   // solto: o caso que falha no meio não prende o arquivo
      assert.ok(await ate(segundo) < 10, 'o segundo modelo ficou parado atrás do que o driver ainda liga');
      k.programs[0].isReady = () => true;
      assert.ok(await ate(a) < 10);
    });

    it('sem quadro da janela (o headset para os dela) a estreia anda pelo relógio', async () => {
      const k = montar(), p = k.pw.estrear(carro(new T.MeshStandardMaterial(), new T.MeshStandardMaterial()));
      const foi = await Promise.race([p, new Promise(r => setTimeout(r, 4000, 'parou'))]);
      assert.equal(foi, true, 'a estreia ficou parada sem requestAnimationFrame');
    });
  });
});

/* O FLUSH COM O CLIQUE DO SOLO ESPERANDO (game.js `pedirSolo`: o clique espera até 1 s, o prazo é 950 ms). O relógio, o
   quadro e o temporizador são do teste; a âncora é a conta dele: quantos quadros COMEÇAM antes do prazo, contados a partir
   do começo do flush, e nenhum quadro pode levar mais que a sua parte. O flush começa no quadro seguinte ao clique (game.js
   zera `prewarmNextAt` no clique), então o começo cai entre 0 e um quadro depois dele. */
describe('prewarm — o flush com o clique esperando se espalha pelos quadros até o prazo', () => {
  const N = 30, CLIQUE = 10000, PRAZO = CLIQUE + 950;
  async function rodar(F, s) {
    const guardado = { p: Object.getOwnPropertyDescriptor(globalThis, 'performance'), raf: globalThis.requestAnimationFrame, st: globalThis.setTimeout };
    let relogio = CLIQUE, q = 0, raf = [], timers = [];
    const porQuadro = {}, tick = () => new Promise(r => setImmediate(r));
    Object.defineProperty(globalThis, 'performance', { configurable: true, writable: true, value: { now: () => relogio } });
    globalThis.requestAnimationFrame = f => raf.push(f);
    globalThis.setTimeout = (f, ms = 0) => timers.push({ em: relogio + ms, f });
    try {
      const objs = Array.from({ length: N }, () => node([], mat()));
      const renderer = { initTexture() {}, compile() {}, compileAsync(root) { let n = 0; root.traverse(() => n++); porQuadro[q] = (porQuadro[q] || 0) + n; return Promise.resolve(); } };
      const pw = P.createPrewarm({ renderer, scene: node(objs), camera });
      relogio = CLIQUE + s;
      let feito = false, solto = false;
      pw.flush({ prazo: () => (solto ? 0 : PRAZO), quadro: F }).then(() => { feito = true; });
      for (let k = 0; k < 100 && !feito; k++) {
        await tick();
        const prox = relogio + F;
        for (const t of timers.splice(0).sort((a, b) => a.em - b.em)) if (t.em < prox) { relogio = Math.max(relogio, t.em); q = 'prazo'; t.f(); await tick(); } else timers.push(t);
        if (!solto && prox >= CLIQUE + 1000) { relogio = CLIQUE + 1000; solto = true; q = 'clique'; pw.acabarJa(); await tick(); }
        relogio = prox; q = k + 1;
        for (const f of raf.splice(0)) f(relogio);
      }
      await tick();
      return porQuadro;
    } finally {
      if (guardado.p) Object.defineProperty(globalThis, 'performance', guardado.p);
      if (guardado.raf) globalThis.requestAnimationFrame = guardado.raf; else delete globalThis.requestAnimationFrame;
      globalThis.setTimeout = guardado.st;
    }
  }
  for (const F of [150, 300]) for (const s of [0, F / 3, (2 * F) / 3]) {
    it(`quadros de ${F} ms, o flush começando ${s} ms depois do clique`, async () => {
      let quadros = 0; for (let t = CLIQUE + s; t < PRAZO; t += F) quadros++;
      const r = await rodar(F, s), soma = Object.values(r).reduce((a, b) => a + b, 0), pior = Math.max(...Object.values(r));
      assert.equal(soma, N, `cenário: ${soma} de ${N} ligados: ${JSON.stringify(r)}`);
      assert.ok(!r.prazo && !r.clique, `sobrou para o prazo ou para o clique: ${JSON.stringify(r)}`);
      assert.ok(pior <= Math.ceil(N / quadros), `${pior} de ${N} num quadro só, com ${quadros} quadros até o prazo: ${JSON.stringify(r)}`);
    });
  }
});
