/* ================================================================
   O CORPO SÓ PAGA O QUE SE VÊ (js/corpoforma.js, js/corpos.js).

   A malha do soldado é uma só, e carregava os 3 614 triângulos do terno do
   Executivo em cada soldado, zerados no shader: em cada olho e em cada cascata da
   sombra. Agora cada comando leva o TRECHO do índice que alguém na tela usa, e de
   longe saem as peças miúdas.

   A régua é o índice inteiro, que é o corpo que se modelou: triângulo por
   triângulo, o que os comandos mandam para a placa tem de ser o que cada um
   veste. O preço é contado do mesmo jeito que a placa conta: trecho × linhas.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { criarPalco, silhueta } = require('./helpers/inimigo-node');
const { CHROME, bootGame } = require('./helpers/harness');

const CLASSE_EM = 42 * 4 + 3, COLUNAS = 44;          // onde a linha do indivíduo diz o que ele veste
const PERTO = 8, LONGE = 90;

describe('Corpo em trechos: o que vai para a placa', () => {
  let P, E, ix, cl;
  before(async () => {
    P = await criarPalco();
    P.por('soldado');                                 // abre a espécie
    E = P.C.especies.soldado; ix = E.malha.geometry.index; cl = E.malha.geometry.attributes.aPeca;
  });
  /* gente em fila diante da câmera, cada um com a roupa e a distância dele */
  function cena(quem, fov = 70) {
    for (const c of E.lista) c.group.visible = false;
    P.cam.fov = fov; P.cam.position.set(0, 1.6, 0); P.cam.lookAt(0, 1.6, -100); P.cam.updateProjectionMatrix(); P.cam.updateMatrixWorld();
    const gente = quem.map(([roupa, d], i) => {
      const c = P.por('soldado', { classe: roupa, escala: 0.8333 });
      c.group.position.set((i - quem.length / 2) * 0.5 * d / 8, 0, -d); c.quadro(1 / 60);
      return c;
    });
    P.C.raiz.update(P.cam);
    return gente;
  }
  const comandos = () => [E.malha, E.miudas].filter(m => m && m.visible && m.geometry.instanceCount);
  const trecho = g => [g.drawRange.start, Math.min(ix.count, g.drawRange.start + g.drawRange.count)];
  const pagos = (lista = comandos()) => lista.reduce((s, m) => { const [a, b] = trecho(m.geometry); return s + (b - a) / 3 * m.geometry.instanceCount; }, 0);
  /* por linha da textura: quantas vezes cada triângulo que ela veste foi mandado */
  function desenhado(lista = comandos()) {
    const linhas = [];
    for (const m of lista) for (let l = 0; l < m.geometry.instanceCount; l++) {
      const veste = E.dados[l * COLUNAS * 4 + CLASSE_EM], M = linhas[l] || (linhas[l] = { veste, n: new Map() }), [a, b] = trecho(m.geometry);
      for (let t = a; t < b; t += 3) { const c = cl.getY(ix.getX(t)); if (!c || (c & veste)) M.n.set(t, (M.n.get(t) || 0) + 1); }
    }
    return linhas;
  }
  const inteiro = veste => { let n = 0; for (let t = 0; t < ix.count; t += 3) { const c = cl.getY(ix.getX(t)); if (!c || (c & veste)) n++; } return n; };
  const S = 1, X = 2, COLETE = 4, MOCHILA = 16;

  function completo(linhas, quantos) {
    assert.equal(linhas.length >= quantos, true, `pré-condição: ${linhas.length} linhas`);
    for (let l = 0; l < quantos; l++) {
      const M = linhas[l];
      assert.equal(M.n.size, inteiro(M.veste), `linha ${l} (veste ${M.veste}): ${M.n.size} triângulos de ${inteiro(M.veste)}`);
      assert.ok([...M.n.values()].every(v => v === 1), 'triângulo desenhado duas vezes');
    }
  }

  it('soldados de perto: corpo inteiro, num comando, sem os triângulos do Executivo', () => {
    cena([[S, PERTO], [S | COLETE, PERTO], [S | MOCHILA, PERTO], [S | COLETE | MOCHILA, 20]]);
    completo(desenhado(), 4);
    assert.equal(comandos().length, 1);
    assert.ok(pagos() / 4 < 4100, `${pagos() / 4} triângulos por soldado (eram 7 668)`);
  });
  it('com um Executivo na tela, ele e os soldados saem inteiros no mesmo comando', () => {
    cena([[S, PERTO], [X, PERTO], [S | COLETE, 12]]);
    completo(desenhado(), 3);
    assert.equal(comandos().length, 1);
  });
  it('perto e longe misturados: os de perto inteiros, os de longe só no contorno, em dois comandos', () => {
    cena([[S, LONGE], [S | COLETE, PERTO], [S, LONGE], [S | MOCHILA, 14], [S, LONGE], [S, LONGE]]);
    const linhas = desenhado(), dePerto = [S | COLETE, S | MOCHILA];
    assert.deepEqual(linhas.slice(0, 2).map(M => M.veste).sort((a, b) => a - b), dePerto.sort((a, b) => a - b), 'quem está perto não ficou nas primeiras linhas');
    completo(linhas, 2);
    assert.equal(comandos().length, 2);
    for (const M of linhas.slice(2)) assert.ok(M.n.size < inteiro(M.veste) * 0.85 && M.n.size > 1500, `de longe foram ${M.n.size} de ${inteiro(M.veste)}`);
    assert.ok(pagos() < 6 * 2800 + 2 * 1400, `${pagos()} triângulos`);
  });
  it('todos longe: um comando só; pela luneta voltam as peças miúdas', () => {
    cena([[S, LONGE], [S, LONGE], [S, 60]]);
    assert.equal(comandos().length, 1);
    assert.ok(pagos() / 3 < 2800, `${pagos() / 3} por soldado`);
    cena([[S, LONGE], [S, LONGE], [S, 60]], 12);
    completo(desenhado(), 3);
  });
  it('a sombra leva só o contorno, e devolve a malha como estava', () => {
    cena([[S, PERTO], [S | COLETE, PERTO]]);
    const g = E.malha.geometry, antes = pagos();
    E.malha.onBeforeShadow(); const sombra = pagos([E.malha]) / 2; E.malha.onAfterShadow();
    assert.ok(sombra < 2800 && sombra > 1500, `${sombra} triângulos na sombra`);
    assert.equal(pagos(), antes); assert.equal(g.instanceCount, 2);
    assert.ok(!E.miudas.castShadow);
  });
  it('de longe ninguém faz sombra: só as linhas de quem está perto vão ao mapa dela', () => {
    cena([[S, LONGE], [S, PERTO], [S, LONGE], [S, 20]]);
    const g = E.malha.geometry, antes = pagos();
    E.malha.onBeforeShadow(); assert.equal(g.instanceCount, 2, 'mandou a sombra de quem está a mais de 45 m'); E.malha.onAfterShadow();
    assert.equal(g.instanceCount, 4); assert.equal(pagos(), antes);
    cena([[S, LONGE], [S, LONGE]]);
    E.malha.onBeforeShadow(); assert.equal(g.instanceCount, 0); E.malha.onAfterShadow(); assert.equal(g.instanceCount, 2);
  });
  it('sem as miúdas o contorno recua menos de um pixel a 45 m: ninguém fica mais fino de longe', () => {
    let pior = 0, onde = '', falta = 0, total = 0;
    for (const [roupa, mira] of [[S, 0], [S, 1], [S | COLETE | MOCHILA, 1]]) {
      const c = P.por('soldado', { classe: roupa, escala: 0.8333 }); c.pose.mira = mira; for (let i = 0; i < 40; i++) c.quadro(1 / 60);
      const { tri } = P.desenho(c), contorno = []; let i = 0;
      for (let t = 0; t < ix.count; t += 3) { const k = cl.getY(ix.getX(t)); if (k && !(k & roupa)) continue; if (t >= E.trechos.executivo && t < E.trechos.contorno) contorno.push(tri[i]); i++; }
      assert.equal(i, tri.length, 'pré-condição: a ordem do índice é a do desenho');
      for (let a = 0; a < 6; a++) {
        const cheio = silhueta(tri, a * Math.PI / 6, 0.015), leve = silhueta(contorno, a * Math.PI / 6, 0.015);
        total += cheio.size;
        for (const k of cheio) if (!leve.has(k)) {
          falta++;
          const [x, y] = k.split(',').map(Number); let r = 1;
          busca: for (; r < 30; r++) for (let j = -r; j <= r; j++) if (leve.has((x + j) + ',' + (y - r)) || leve.has((x + j) + ',' + (y + r)) || leve.has((x - r) + ',' + (y + j)) || leve.has((x + r) + ',' + (y + j))) break busca;
          if (r * 0.015 > pior) { pior = r * 0.015; onde = `roupa ${roupa}, mira ${mira}, azimute ${a * 30}, célula ${k}`; }
        }
      }
    }
    const pixel = 2 * 45 * Math.tan(75 / 2 * Math.PI / 180) / 1080;      // m por pixel a 45 m, tela de 1080 linhas
    assert.ok(falta > 0, 'pré-condição: alguma coisa tem de sair do contorno');
    assert.ok(pior <= pixel * 1.05, `recua ${(pior * 100).toFixed(1)} cm (${onde}); um pixel são ${(pixel * 100).toFixed(1)}`);
    assert.ok(falta / total < 0.012, `some ${(100 * falta / total).toFixed(2)} % da silhueta`);
  });
});

/* a mesma coisa vista pela placa: a imagem com os trechos é a imagem com o índice inteiro */
describe('Corpo em trechos: a imagem', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29040 }); });
  after(async () => { if (h) await h.close(); });

  it('com gente à vista, nenhum pixel muda; e o preço cai a menos de 60 %', async () => {
    const r = await h.play(() => {
      const G = window.QA.G, MP = window.QA.MP, T = MP.THREE, R = MP.renderer, S = MP.scene;
      const raiz = S.children.find(o => o.name === 'inimigos'), m = raiz.children.find(o => o.name === 'inimigos:soldado'), miudas = m.children[0], g = m.geometry;
      const sol = new T.DirectionalLight(0xffffff, 3), ceu = new T.AmbientLight(0xffffff, 1.2), vis = S.children.map(c => [c, c.visible]);
      for (const [c] of vis) if (c !== raiz) c.visible = false;
      sol.position.set(3, 5, 4); S.add(sol, ceu);
      const cam = new T.PerspectiveCamera(60, 16 / 9, 0.1, 400); cam.position.set(0, 1.5, 0); cam.lookAt(0, 1.2, -10); cam.updateMatrixWorld();
      const W = 960, H = 540, alvo = new T.WebGLRenderTarget(W, H), fundo = S.background, nevoa = S.fog, sombra = R.shadowMap.enabled;
      S.background = new T.Color(0x6f8f9f); S.fog = null; R.shadowMap.enabled = false;
      const gente = G.Enemies.list, foto = () => { R.setRenderTarget(alvo); R.clear(); R.render(S, cam); const b = new Uint8Array(W * H * 4); R.readRenderTargetPixels(alvo, 0, 0, W, H, b); return { b, tris: R.info.render.triangles, calls: R.info.render.calls }; };
      const difere = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
      const por = (lista, d0) => { gente.forEach(e => { e.group.visible = false; }); lista.forEach((e, i) => { e.group.visible = true; e.group.position.set((i % 6 - 2.5) * 1.05, 0, -d0 - Math.floor(i / 6) * 2); e.group.rotation.y = i * 1.1; }); };
      const mede = () => {
        const a = foto();
        /* o índice inteiro, as mesmas linhas e a mesma pose: é o desenho de antes */
        const up = raiz.update; raiz.update = () => {}; const dr = { ...g.drawRange }, mv = miudas.visible;
        g.setDrawRange(0, Infinity); miudas.visible = false; const cheio = foto();
        g.setDrawRange(dr.start + 3 * 44, dr.count); miudas.visible = mv; const torto = foto();        // controle: um bloco a menos
        m.visible = false; const vazio = foto(); m.visible = true; raiz.update = up;
        return { muda: difere(a.b, cheio.b), pinta: difere(a.b, vazio.b), controle: difere(a.b, torto.b), tris: a.tris, antes: cheio.tris, calls: a.calls };
      };
      const comuns = gente.filter(e => !e.heavy && !e.suit), ternos = gente.filter(e => e.suit), out = {};
      por(comuns.slice(0, 12), 4); out.soldados = mede();
      por([...comuns.slice(0, 5), ...ternos.slice(0, 4)], 4); out.comTerno = mede();
      R.setRenderTarget(null); S.remove(sol, ceu); S.background = fundo; S.fog = nevoa; R.shadowMap.enabled = sombra; for (const [c, v] of vis) c.visible = v;
      return { ...out, ternos: ternos.length, comuns: comuns.length };
    });
    for (const k of ['soldados', 'comTerno']) {
      const c = r[k];
      assert.ok(c.pinta > 960 * 540 * 0.03, `pré-condição (${k}): a gente pinta só ${c.pinta} pixels`);
      assert.ok(c.controle > 0, `pré-condição (${k}): tirar uma peça não mudou a imagem — a régua não vê`);
      assert.equal(c.muda, 0, `${k}: ${c.muda} pixels mudaram`);
      assert.equal(c.calls, 1);
    }
    assert.ok(r.soldados.tris < r.soldados.antes * 0.6, `${r.soldados.tris} triângulos contra ${r.soldados.antes}`);
  });
});
