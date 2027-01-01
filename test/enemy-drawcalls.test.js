/* ================================================================
   QA — QUANTO CUSTA DESENHAR OS INIMIGOS.

   Até 2026-12-23 este arquivo guardava a silhueta, casa decimal por casa
   decimal, do boneco de cápsulas e do GLB do Guardião. O dono pediu bonecos
   novos ("precisamos remodelar esse boneco"), e aqueles corpos saíram do jogo:
   os dourados deles saíram junto. Forma, passo, queda e esfera do corpo novo
   estão em test/corpos-inimigos.test.js, lidos dos triângulos. Aqui fica o que
   só o navegador diz: comando de desenho contado pelo three, o sol das cascatas,
   o clarão, o acerto pela bala do jogo — e o contrato do Math.random semeado.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { LER_PECAS } = require('./helpers/pecas');

/* stream seedado LOGO A JUSANTE da montagem dos inimigos: se ela consumir um
   `Math.random` a mais ou a menos, isto anda (e o mapa inteiro atrás).

   Os canários têm que ser IMUTÁVEIS depois do worldgen. `animais` era a
   POSIÇÃO do bicho — e posição de animal não é função da semente depois do
   boot: o harness mata todos e eles renascem em spawnPos() a cada 5 s, ou
   seja, é função do RELÓGIO. Passava por sorte e ia piscar sozinho num boot
   lento. O `size` é sorteado DENTRO do laço de criação (js/animals.js:109) e
   nunca mais muda: é o canário certo pro mesmo trecho de stream.

   RECAPTURADO em 2026-09-28: as construções passaram a sortear num PRNG
   próprio (js/paredes.js) e o stream seedado depois delas encurtou 5.923
   sorteios na seed 424242 — tudo aqui é a jusante. Os valores novos batem,
   campo a campo, com os que test/fusao-bichos/animais.js e
   test/carregamento-determinismo.test.js colheram por conta própria. Os
   anteriores estão no histórico deste arquivo.
   RECAPTURADO de novo em 2026-09-28: árvores, pedras e cactos passaram a
   sortear num PRNG próprio (js/obstaculos.js) para os bots os enxergarem
   (B7), e o stream seedado depois da vegetação encurtou 7.756 sorteios na
   seed 424242 — tudo aqui é a jusante. De novo, `casas` e `animais` batem com
   os que carregamento-determinismo e fusao-bichos/animais colheram por conta
   própria (três boots independentes).
   RECAPTURADO em 2026-12-24: a estrada em volta do mapa mudou o chão, e com
   ele quantas vezes cada lugar é recusado. Os mesmos números saem da árvore SEM
   os bonecos novos (c37ec4e), e as casas são as de carregamento-determinismo. */
const OURO_SEED = {
  casas: [[140.7524, 374.4036], [-271.1927, 327.0949], [213.0201, 374.241]],
  waypoints: [[151.7632, 378.1091], [-256.3823, 327.3808], [229.987, 374.821]],
  yaws: [5.9281, 1.3135, 2.2144],
  // 8 herbívoros com tamanho sorteado + 5 predadores de tamanho fixo (0,85)
  animais: [1.114, 0.9614, 1.04, 1.1126, 0.9815, 0.9279, 0.984, 1.0348,
    0.85, 0.85, 0.85, 0.85, 0.85],
};

describe('Inimigos — um comando de desenho por espécie', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: 3246 });
    r = await h.play(() => {
      const G = window.QA.G, MP = window.QA.MP, R = MP.renderer, cam = MP.camera, S = MP.scene;
      const semente = {
        casas: G.Enemies.list.slice(0, 3).map(e => [+e.home.x.toFixed(4), +e.home.z.toFixed(4)]),
        waypoints: G.Enemies.list.slice(0, 3).map(e => [+e.waypoints[0].x.toFixed(4), +e.waypoints[0].z.toFixed(4)]),
        yaws: G.Enemies.list.slice(0, 3).map(e => +e.yaw.toFixed(4)),
        animais: G.Animals.list.map(a => +a.size.toFixed(4)),
      };
      const raiz = S.children.find(o => o.name === 'inimigos');
      const vis = new Map(); S.children.forEach(c => { vis.set(c, c.visible); if (c !== raiz && !c.isLight) c.visible = false; });
      R.shadowMap.enabled = false; R.info.autoReset = true;
      const dono = G.Chefe.e, grupos = { soldado: G.Enemies.list.filter(e => !e.heavy && e !== dono && !(e.plan && e.plan.especie)),   // o motorista armado (js/confronto.js) é soldado com corpo de civil: sai no lote dos civis
        robo: G.Enemies.list.filter(e => e.heavy), esqueleto: G.Skeletons.list, zumbi: G.Night.list.filter(c => !c.ghost) };
      const todos = [...Object.values(grupos).flat(), dono];
      const conta = (lista, atras) => {
        todos.forEach(e => { e.group.visible = false; });
        lista.forEach((e, i) => { e.group.visible = true; e.group.position.set((i % 9 - 4) * 1.1, 0, -Math.floor(i / 9) * 1.5 + (atras ? 60 : 0)); });
        cam.position.set(0, 1.5, 9); cam.rotation.set(0, 0, 0); cam.updateMatrixWorld(true);
        R.setRenderTarget(null); R.render(S, cam);
        return { calls: R.info.render.calls, tris: R.info.render.triangles };
      };
      const fundo = conta([]).calls, custo = {};
      for (const k in grupos) { const c = conta(grupos[k]); custo[k] = { n: grupos[k].length, calls: c.calls - fundo, tris: c.tris }; }
      const tudo = conta(todos.filter(e => e !== dono)), comDono = conta(todos), atras = conta(todos, true);
      S.children.forEach(c => { c.visible = vis.get(c); }); R.shadowMap.enabled = true;
      return { semente, custo, tudo: tudo.calls - fundo, dono: { calls: comDono.calls - tudo.calls, tris: comDono.tris - tudo.tris }, atras: atras.calls - fundo, malhas: raiz.children.length,
        semCsm: raiz.children.filter(m => !G.csmDebug.hasMaterial(m.material)).length, sombra: raiz.children.every(m => m.castShadow && m.customDepthMaterial),
        glb: performance.getEntriesByType('resource').map(e => e.name).filter(n => /Guardiao|skeleton\.v1/.test(n)), modelos: performance.getEntriesByType('resource').filter(e => e.name.includes('.glb')).length };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('todos os soldados do mapa: 1; todos os robôs, esqueletos e zumbis: 1 cada', () => {
    for (const [k, c] of Object.entries(r.custo)) {
      assert.ok(c.n >= 3, `pré-condição: só ${c.n} de ${k}`);
      assert.equal(c.calls, 1, `${c.n} de ${k} custam ${c.calls} comandos`);
      assert.ok(c.tris > c.n * 1000, `pré-condição: ${c.tris} triângulos na tela`);
    }
    assert.equal(r.tudo, 4, `os quatro tipos juntos custam ${r.tudo}`);
  });
  /* o dono do morro (js/chefe.js, 25/12) é um só no mapa: as peças dele saem num comando
     próprio, e só com ele à vista. A gente comum não paga por elas */
  it('o dono do morro à vista: mais 1 comando, com um soldado e menos de 2 mil triângulos dele', () => {
    const dele = r.dono.tris - r.custo.soldado.tris / r.custo.soldado.n;
    assert.equal(r.dono.calls, 1); assert.ok(dele > 1000 && dele < 2000, `${dele} triângulos só dele`);
  });
  it('atrás da câmera, zero', () => assert.equal(r.atras, 0));
  it('recebem o sol das cascatas e projetam a própria pose na sombra', () => {
    assert.equal(r.malhas, 5);   // eram 4; a espécie `civil` (js/corpoforma.js) tem a malha dela
    assert.equal(r.semCsm, 0); assert.equal(r.sombra, true);
  });
  it('os dois modelos antigos não são mais baixados', () => { assert.ok(r.modelos > 5, `cenário: só ${r.modelos} modelos na lista do navegador`); assert.deepEqual(r.glb, []); });
  it('o stream seedado do worldgen não andou (contrato do Math.random)', () => assert.deepEqual(r.semente, OURO_SEED));

  it('a bala do jogo acerta a cabeça desenhada, e o corpo reage', async () => {
    const q = await h.play(() => {
      const QA = window.QA, G = QA.G, MP = QA.MP;
      QA.reset(30, 30);
      const e = G.Enemies.list.find(x => !x.heavy && !x.suit), P = MP.player.pos;
      e.alive = true; e.group.visible = true; e.colete = 0;
      e.group.position.set(P.x, MP.groundAt(P.x, P.z + 8, 999), P.z + 8);
      e.health = e.maxHp;
      const cabeca = e.hitSpheres().find(s => s.part === 'head').c, antes = e.health;
      QA.aimAt(cabeca.x, cabeca.y, cabeca.z);
      G.mouse.clicked = true; G.mouse.shooting = true; QA.tick(2); G.mouse.clicked = false; G.mouse.shooting = false;
      return { antes, depois: e.health, reagiu: e.corpo.pose.impacto > 0 || !e.alive };
    });
    assert.ok(q.depois < q.antes, `${q.antes} -> ${q.depois}`);
    assert.ok(q.reagiu, 'o corpo não acusou o golpe');
  });

  it('o fogo de cano só existe enquanto o tiro dura', async () => {
    const q = await h.play(() => {
      const G = window.QA.G, e = G.Enemies.list.find(x => x.alive), fogo = () => e.corpo.pose.fogo;
      const v = [fogo()]; e.flashT = 0.06; G.Enemies.update(1 / 240, 1); v.push(fogo()); e.flashT = 0; G.Enemies.update(1 / 240, 1); v.push(fogo());
      return v;
    });
    assert.deepEqual(q, [false, true, false]);
  });
});

describe('Criaturas da noite — zumbi e fantasma fundidos', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 3248 }); });
  after(async () => { if (h) await h.close(); });

  it('zumbi não tem malha própria (é instância) e fantasma tem 2', async () => {
    const r = await h.play(LER => {
      const G = window.QA.G;
      const ler = (0, eval)('(' + LER + ')')(window.QA.MP.THREE);
      const conta = c => {
        const cores = new Set(); let n = 0;
        c.group.traverse(o => {
          if (!o.isMesh) return;
          n++; for (const p of ler(o, cor => cor).pecas) cores.add(p.chave);
        });
        return { n, cores: [...cores].sort() };
      };
      const z = G.Night.list.find(c => !c.ghost), f = G.Night.list.find(c => c.ghost);
      const C = f.veu && f.veu.geometry.attributes.color, alfas = [], tons = new Set();
      for (let i = 0; C && i < C.count; i++) { alfas.push(C.getW(i)); tons.add([C.getX(i), C.getY(i), C.getZ(i)].map(v => v.toFixed(1)).join()); }
      return { zumbi: conta(z), fantasma: conta(f), temVeu: !!f.veu, noVertice: !!(C && f.veu.material.vertexColors), tons: tons.size,
        barra: Math.min(...alfas), peito: Math.max(...alfas) };
    }, LER_PECAS);
    // fantasma: o véu é translúcido e pulsa, então não entra na malha única
    assert.equal(r.zumbi.n, 0, 'o zumbi voltou a ter malha só dele');
    assert.equal(r.fantasma.n, 2, 'fantasma não fundiu como esperado');
    // olhos, e a mortalha: material branco, com a cor e a barra que se desfaz no vértice
    assert.deepEqual(r.fantasma.cores, ['100000', 'ffffff']);
    assert.ok(r.noVertice && r.tons > 3, `a mortalha perdeu a cor do vértice (${r.tons} tons)`);
    assert.ok(r.barra < 0.1 && r.peito > 0.9, `a barra não se desfaz: opacidade de ${r.barra} a ${r.peito}`);
    assert.ok(r.temVeu, 'fantasma sem referência do véu: a pulsação de opacidade quebra');
  });

  it('o véu do fantasma continua pulsando a opacidade', async () => {
    const r = await h.play(() => {
      const G = window.QA.G;
      const f = G.Night.list.find(c => c.ghost);
      f.alive = true; f.hp = 50; f.group.visible = true;
      // Env.nightK é getter: força noite fechada só durante a amostragem
      const orig = Object.getOwnPropertyDescriptor(G.Env, 'nightK');
      Object.defineProperty(G.Env, 'nightK', { get: () => 1, configurable: true });
      const amostras = [];
      try {
        for (let i = 0; i < 40; i++) { G.Night.update(1 / 60, i / 6); amostras.push(f.veu.material.opacity); }
      } finally { Object.defineProperty(G.Env, 'nightK', orig); }
      f.alive = false; f.group.visible = false;
      return { min: Math.min(...amostras), max: Math.max(...amostras) };
    });
    assert.ok(r.max - r.min > 0.05, `opacidade do véu parada (${r.min}..${r.max})`);
  });
});

/* ================================================================
   fuseBody — BANDEIRAS DE RENDER DA PEÇA ORIGINAL (Node puro, sem Chrome).

   A fusão agrupa peças num balde e desenha o balde. Tudo que estava na peça e
   não entra na chave do balde é DESCARTADO em silêncio: sem erro, sem warning
   e sem teste falhando. `castShadow` já estava na chave (é o que preserva a
   silhueta que projeta). `receiveShadow`, `visible`, `renderOrder`, `layers` e
   `frustumCulled` não estavam — hoje nenhuma peça de js/enemies.js ou
   js/night.js usa nenhum deles, então não havia bug vivo; no dia em que
   alguém puser renderOrder numa viseira translúcida, o flag some.

   Estes testes são o alarme: peças que divergem numa bandeira NÃO podem cair
   no mesmo balde, e a malha fundida tem que sair com a bandeira da peça.
   ================================================================ */
describe('fuseBody — bandeiras de render da peça original', () => {
  let THREE, fuseBody;
  before(async () => {
    THREE = await import('three');
    ({ fuseBody } = await import('../js/meshutils.js'));
  });

  /* funde N peças do MESMO material, cada uma passada por um ajuste, e
     devolve as malhas que sobraram na raiz. */
  const fundir = ajustes => {
    const root = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ color: 0x336699 });
    ajustes.forEach((ajuste, i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), material);
      m.position.x = i * 1.5;
      ajuste(m);
      root.add(m);
    });
    fuseBody(root);
    return root.children.filter(o => o.isMesh);
  };
  const nada = () => {};

  it('peças idênticas continuam virando UMA malha (a fusão não pode desandar)', () => {
    const malhas = fundir([nada, nada, nada]);
    assert.equal(malhas.length, 1, 'a chave ficou fina demais e a fusão parou de fundir');
  });

  for (const [nome, aplicar, ler] of [
    ['receiveShadow', m => { m.receiveShadow = true; }, m => m.receiveShadow],
    ['renderOrder', m => { m.renderOrder = 3; }, m => m.renderOrder],
    ['visible', m => { m.visible = false; }, m => m.visible],
    ['frustumCulled', m => { m.frustumCulled = false; }, m => m.frustumCulled],
    ['layers', m => m.layers.set(2), m => m.layers.mask],
  ]) {
    it(`peça com ${nome} divergente não é fundida junto e mantém o valor`, () => {
      const malhas = fundir([nada, aplicar]);
      assert.equal(malhas.length, 2,
        `peça com ${nome} próprio entrou no balde alheio — a bandeira sumiu sem aviso`);
      const padrao = fundir([nada])[0];
      const valores = malhas.map(ler);
      assert.ok(valores.includes(ler(padrao)),
        `nenhuma malha fundida ficou com o ${nome} padrão`);
      assert.ok(valores.some(v => v !== ler(padrao)),
        `o ${nome} da peça divergente não chegou na malha fundida`);
    });
  }

  it('castShadow continua separando os baldes (silhueta de sombra peça a peça)', () => {
    const malhas = fundir([nada, m => { m.castShadow = true; }]);
    assert.equal(malhas.length, 2);
    assert.deepEqual(malhas.map(m => m.castShadow).sort(), [false, true]);
  });
});
