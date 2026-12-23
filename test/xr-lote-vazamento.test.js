/* ================================================================
   QA — o lote do cenário esquece o que saiu da cena (js/lotecena.js).

   Na partida online cada morte larga uma caixa e o feixe dela, e quem pega a
   caixa a tira da cena. O lote guardava as duas para sempre e abria um lote por
   par: +120 lotes e +240 peças presas em 10 minutos, com uma volta por todas
   elas a cada quadro.
   A conta roda sem navegador (o módulo só precisa do three); a imagem e a volta
   de quem saiu, no jogo, em sessão de VR, com o relógio da página pulando os
   10 s que separam uma coleta da outra.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const v8 = require('node:v8');
const vm = require('node:vm');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

// a do br-game.js (spawnDrop): caixa acesa e feixe translúcido
const CAIXA = `(T, S, x, y, z) => {
  const g = new T.Group();
  const box = new T.Mesh(new T.BoxGeometry(0.5, 0.5, 0.5), new T.MeshStandardMaterial({ color: 0x223, emissive: 0x5ab0ff, emissiveIntensity: 1.4 }));
  box.position.y = 0.3; g.add(box);
  const feixe = new T.Mesh(new T.CylinderGeometry(0.16, 0.4, 26, 8, 1, true), new T.MeshBasicMaterial({ color: 0x5ab0ff, transparent: true, opacity: 0.35, depthWrite: false }));
  feixe.position.y = 13; g.add(feixe);
  g.position.set(x, y, z); S.add(g); return g;
}`;

describe('lote do cenário: a conta de uma partida longa', () => {
  let T, S, L, caixa, coleta, conta, agora, real, soltos;
  const pega = g => { S.remove(g); for (const o of g.children) { o.geometry.dispose(); o.material.dispose(); } };
  before(async () => {
    T = await import('three');
    const { createLoteCena } = await import('../js/lotecena.js');
    agora = 0; real = performance.now; performance.now = () => agora;
    S = new T.Scene(); soltos = 0;
    const csm = new Set(), csmMat = m => { m.onBeforeCompile = () => {}; csm.add(m); return m; };
    csmMat.unregister = m => csm.delete(m);
    const mat = new T.MeshStandardMaterial({ color: 0x888888 });
    for (let i = 0; i < 300; i++) { const o = new T.Mesh(new T.BoxGeometry(1, 1, 1), mat); o.position.set(i % 20, 0, -(i / 20 | 0) * 3 - 3); S.add(o); }
    L = createLoteCena({ scene: S, csmMat, emXR: () => true });
    const cam = new T.PerspectiveCamera(90, 1, 0.1, 500), faz = eval(CAIXA);
    caixa = i => faz(T, S, i % 7 - 3, 0, -5);
    const quadro = () => {
      S.updateMatrixWorld(); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); L.raiz.update(cam);
      for (const l of L.lotes) if (!l.contado) { l.contado = true; for (const o of [l.malha.geometry, l.tex]) o.addEventListener('dispose', () => soltos++); }
    };
    coleta = () => { agora += 10001; for (let q = 0; q < 20; q++) { agora++; quadro(); } };
    conta = () => ({ lotes: L.lotes.length, partes: L.lotes.reduce((s, l) => s + l.partes.length, 0), noCsm: csm.size, naRaiz: L.raiz.children.length,
      materiais: new Set(L.raiz.children.map(m => m.material)).size });
    coleta();
  });
  after(() => { performance.now = real; });

  it('10 minutos pegando caixas: os lotes não crescem, e nada fica preso', t => {
    const fracas = [];
    let vivas = [], pico = 0, naturais = null;
    for (let i = 0; i < 62; i++) {
      vivas.forEach(pega);
      vivas = [caixa(i), caixa(i + 3)];
      for (const g of vivas) fracas.push(new WeakRef(g));
      coleta();
      assert.ok(vivas.every(g => g.children.every(m => m.layers.mask !== 1)), `rodada ${i}: a caixa viva não está no lote, o caso não mede`);
      if (i === 1) naturais = conta();
      pico = Math.max(pico, L.lotes.length);
    }
    vivas.forEach(pega); vivas.length = 0; coleta(); coleta();
    const depois = conta();
    v8.setFlagsFromString('--expose_gc'); const gc = vm.runInNewContext('gc');
    return new Promise(r => setTimeout(r, 0)).then(() => {
      gc(); const presas = fracas.filter(w => w.deref()).length;
      t.diagnostic(JSON.stringify({ naturais, pico, depois, presas, soltos }));
      assert.ok(pico <= naturais.lotes + 1, `os lotes cresceram de ${naturais.lotes} para ${pico}`);
      for (const k of ['lotes', 'partes', 'noCsm', 'naRaiz', 'materiais']) assert.ok(depois[k] <= naturais[k], `${k}: ${naturais[k]} → ${depois[k]}`);
      assert.ok(presas <= 2, `${presas} de ${fracas.length} caixas pegas continuam presas na memória`);
      assert.ok(soltos >= 2 * 2 * 60, `só ${soltos} geometrias e texturas de lote foram devolvidas à placa`);
    });
  });

  it('caixas que FICAM, chegando aos pares: juntam-se em poucos lotes, cada uma num só', t => {
    const antes = conta(), vivas = [];
    for (let i = 0; i < 24; i++) { vivas.push(caixa(i), caixa(i + 1)); coleta(); }
    const depois = conta();
    t.diagnostic(JSON.stringify({ antes, depois }));
    const donos = o => L.lotes.reduce((s, l) => s + l.partes.filter(p => p.o === o && !p.fora).length, 0);
    for (const g of vivas) for (const o of g.children) assert.equal(donos(o), 1);
    assert.ok(depois.lotes - antes.lotes <= 8, `48 caixas em ${depois.lotes - antes.lotes} lotes`);
    vivas.forEach(pega); coleta();
  });
});

const RELOGIO = `(() => { const o = performance.now.bind(performance); let k = 0;
  performance.now = () => o() + k; window.__pula = ms => { k += ms; }; })();`;

describe('lote do cenário refeito no jogo, em VR', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 28110, initScripts: [RELOGIO, `window.__caixa = ${CAIXA};`] }); });
  after(async () => { if (h) await h.close(); });

  it('juntar e desfazer lote não muda a imagem nem compila nada; quem volta para a cena volta a ser desenhado', async t => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, R = MP.renderer, S = MP.scene, gl = R.getContext();
      G.player.invulnUntil = Infinity; G.Animals.setEnabled(false);
      const espera = ms => new Promise(f => setTimeout(f, ms));
      const quadros = n => new Promise(ok => { const s = R.xr.getSession(), q = () => (n-- ? s.requestAnimationFrame(q) : ok()); s.requestAnimationFrame(q); });
      const P = G.player.pos, faz = (dx, dz) => window.__caixa(T, S, P.x + dx, G.groundAt(P.x + dx, P.z + dz, 999), P.z + dz);
      const coleta = async () => { window.__pula(10001); await quadros(40); };   // a coleta anda aos poucos
      for (let i = 0; i < 40 && G.Enemies.list.filter(e => e.hasModel).length < 10; i++) await espera(250);
      for (let i = 0; i < 5; i++) await coleta();
      let pedido = null; const orig = R.render.bind(R);
      R.render = (s, c) => {
        orig(s, c);
        if (!pedido || s !== S) return;
        const w = gl.drawingBufferWidth, a = gl.drawingBufferHeight, b = new Uint8Array(w * a * 4);
        gl.readPixels(0, 0, w, a, gl.RGBA, gl.UNSIGNED_BYTE, b); const f = pedido; pedido = null; f(b);
      };
      const foto = async () => { await quadros(4); return new Promise(f => { pedido = f; }); };
      const difere = (p, q) => { let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 8) n++; return n; };
      const a = [faz(-1.5, -5), faz(1.5, -5)]; await coleta(); await quadros(30);
      const programas = R.info.programs.length, mats = G.csmDebug.shaderCount;
      const b = [faz(-0.5, -6), faz(0.5, -6)]; await coleta();
      S.remove(a[0]); await coleta();
      const compilou = R.info.programs.length - programas, registrou = G.csmDebug.shaderCount - mats;
      MP.setTimeScale(0); G.XR.rig.traverse(o => { if (/^xrHud/.test(o.name)) o.layers.mask = 1 << 25; });
      const lote = await foto(), nulo = await foto();
      G.LoteCena.debugLote(false); const solto = await foto(); G.LoteCena.debugLote(true);
      const todas = [a[1], ...b];
      for (const g of todas) S.remove(g);
      await coleta(); const sem = await foto(), camada = b[0].children[0].layers.mask;
      for (const g of todas) S.add(g);
      const naHora = await foto(); await coleta(); const volta = await foto(), noLote = b[0].children[0].layers.mask !== 1;
      MP.setTimeScale(1); for (const g of todas) S.remove(g);
      R.render = orig;
      return { compilou, registrou, nulo: difere(lote, nulo), solto: difere(lote, solto), sumiu: difere(lote, sem), naHora: difere(lote, naHora), volta: difere(lote, volta), camada, noLote };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.sumiu > 400, `sem as caixas só ${r.sumiu} pixels mudam: o caso não as vê`);
    assert.ok(r.nulo < r.sumiu / 20, `o mundo não parou: ${r.nulo}`);
    for (const k of ['solto', 'naHora', 'volta']) assert.ok(r[k] <= r.nulo + r.sumiu / 20, `${k}: ${r[k]} pixels diferentes`);
    assert.equal(r.compilou, 0, 'refazer o lote compilou programa no meio da partida');
    assert.equal(r.registrou, 0, 'refazer o lote registrou material novo no CSM');
    assert.equal(r.camada, 1, 'peça fora da cena ficou na camada do lote');
    assert.ok(r.noLote, 'quem voltou não entrou no lote de novo');
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
