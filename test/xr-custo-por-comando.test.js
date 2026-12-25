/* O CUSTO POR COMANDO EM VR (js/xr/xrquality.js). No Quest 3 o limite é o
   processador, e trocar de programa é o que mais custa por comando: o three
   reenvia luz, sombra e cascata a cada troca. Aqui se conta a chamada ao driver,
   que é igual no emulado e no aparelho, e se confere que a imagem é a mesma. */
'use strict';
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const { bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');
const { CAMADAS } = require('./helpers/camadas');

const CONTA = `(() => { const P = WebGL2RenderingContext.prototype, C = globalThis.__gl = {};
  for (const n of ['useProgram']) { const o = P[n]; P[n] = function (...a) { C[n] = (C[n] || 0) + 1; return o.apply(this, a); }; } })();`;

const OLHO_DO_QUEST = 'window.__tamanhoDoOlho = [1512, 1584];';   // o corte do miúdo é em pixel do aparelho

describe('Cascata distante: quando pode esperar (conta pura)', () => {
  let criarEsperaDaCascata;
  before(async () => { ({ criarEsperaDaCascata } = await import('../js/xr/xrquality.js')); });
  const pose = (grau, x = 0) => { const a = grau * Math.PI / 180; const m = Array(16).fill(0); m[8] = Math.sin(a); m[10] = Math.cos(a); m[12] = x; return m; };
  const refeitas = (n, f) => { const e = criarEsperaDaCascata(); let k = 0; for (let i = 0; i < n; i++) if (!e(f(i))) k++; return k; };

  test('parado: uma em três; virando a cabeça depressa ou dirigindo: antecipa', () => {
    assert.strictEqual(refeitas(30, () => pose(0)), 10);
    assert.strictEqual(refeitas(30, i => pose(i * 5)), 30, '360 °/s tem de refazer todo quadro');
    assert.strictEqual(refeitas(30, i => pose(0, i * 0.4)), 15, '29 m/s tem de refazer a cada 2 quadros');
  });
});

describe('Ordem por programa (conta pura)', () => {
  test('uma luz acende, os materiais trocam de programa, e a ordem do quadro seguinte já é a nova', async () => {
    const { criarOrdemDeDesenho } = await import('../js/xr/xrquality.js');
    let quadro = 1, programa = { 1: 7, 2: 8, 3: 7, 4: 8 };
    const ordem = criarOrdemDeDesenho(m => programa[m.id], undefined, () => quadro);
    const lista = [4, 3, 2, 1].map(id => ({ id, groupOrder: 0, renderOrder: 0, z: 2, object: {}, material: { id } }));
    const trocas = () => { const p = [...lista].sort(ordem).map(q => programa[q.material.id]); return p.filter((v, i) => i && v !== p[i - 1]).length; };
    assert.strictEqual(trocas(), 1);
    quadro++; programa = { 1: 7, 2: 7, 3: 8, 4: 8 };
    assert.strictEqual(trocas(), 1, `a ordem segue a do quadro anterior: ${trocas()} trocas de programa em 4 desenhos`);
  });
});

describe('Custo por comando em VR', () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 27810, initScripts: [OLHO_DO_QUEST, CAMADAS, CONTA] });
    await h.play(() => {
      const G = window.__game, x = -90, z = 380;   // o canhão: o pior lugar medido no Quest
      G.player.invulnUntil = Infinity; G.player.pos.set(x, G.groundAt(x, z, 999) + 1, z); G.player.vel.set(0, 0, 0);
    });
    /* Peça por peça, sem os lotes: é o que a ordem e o corte enxergam. Com os
       lotes do cenário (js/lotecena.js) as peças miúdas já saem juntas e não
       sobra o que contar aqui. */
    await h.play(() => { window.__game.LoteCena.debugLote(false); window.__game.Grass.debugTapete(false); });
    await new Promise(r => setTimeout(r, 2500));
  }, { timeout: 180000 });
  after(async () => { if (h) await h.close(); });

  test('ao menos 15 % a menos de trocas de programa, com a mesma imagem', { timeout: 120000 }, async t => {
    const r = await h.play(async () => {
      const R = window.__MP.renderer, C = window.__camadas, gl = window.__gl;
      const { criarOrdemDeDesenho, daFrentePraTras: antiga } = await import('/js/xr/xrquality.js');
      const nova = criarOrdemDeDesenho(m => { const p = R.properties.get(m).currentProgram; return p ? p.id : 0; });
      const conta = async n => { await new Promise(ok => { const s = R.xr.getSession(), q = () => (n-- ? s.requestAnimationFrame(q) : ok()); s.requestAnimationFrame(q); }); };
      // só o passe opaco dos dois olhos: é o que esta ordem ordena
      const mede = async () => {
        await conta(3); let n = 0; const rbd = R.renderBufferDirect;
        R.renderBufferDirect = function (c, cena, g, m, ...a) { const antes = gl.useProgram; rbd.call(R, c, cena, g, m, ...a); if (cena && !m.transparent) n += gl.useProgram - antes; };
        const f = R.info.render.frame; await conta(20); R.renderBufferDirect = rbd; return n / (R.info.render.frame - f);
      };
      const doProduto = await mede();
      R.setOpaqueSort(antiga); const comAntiga = await mede();
      const a = C.olhos(), a2 = C.olhos();
      R.setOpaqueSort(nova); const b = C.olhos(), comNova = await mede();
      return { doProduto, comAntiga, comNova, comandos: R.info.render.calls,
        dif: [C.diferenca(a[0], b[0]), C.diferenca(a[1], b[1])], ruido: C.diferenca(a[0], a2[0]), claro: a[0].reduce((s, v) => s + v, 0) / a[0].length };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.comandos > 300 && r.claro > 20, `cenário: ${r.comandos} comandos, brilho ${r.claro}`);
    /* A conta somava sombra e vidro, 36 a 42 trocas por quadro que esta ordem não alcança (o vidro sai de trás para a
       frente), e com menos materiais no jogo elas passaram a pesar: 108 contra 126 no total, 14 %. No passe opaco são
       68 a 70 contra 90. O piso é 58, os 29 programas de cada olho. */
    assert.ok(r.doProduto < r.comAntiga * 0.85, `trocas de programa no passe opaco: ${r.doProduto.toFixed(0)} contra ${r.comAntiga.toFixed(0)} só por distância`);
    /* a do jogo está instalada desde o começo da sessão, e as luzes já mudaram: guardando para sempre o programa de cada
       material ela dava 74 a 76, contra 68 a 70 de uma ordem recém-criada */
    assert.ok(r.doProduto <= r.comNova + 3, `a ordem do jogo envelheceu: ${r.doProduto.toFixed(0)} trocas de programa, contra ${r.comNova.toFixed(0)} de uma recém-criada`);
    assert.ok(Math.max(...r.dif) <= 0.05, `a ordem mudou a imagem: ${r.dif} % dos pixels`);
  });

  test('nenhum material é dado por novo a cada quadro', { timeout: 60000 }, async t => {
    const r = await h.play(async () => {
      const MP = window.__MP, R = MP.renderer, v = new Map();
      (MP.scene || window.__game.scene).traverse(o => { for (const m of [].concat(o.material || [])) v.set(m, m.version); });
      const f = R.info.render.frame; await new Promise(ok => setTimeout(ok, 700));
      return { quadros: R.info.render.frame - f, novos: [...v].filter(([m, a]) => m.version - a > 3).map(([m, a]) => `${m.name || m.type} +${m.version - a}`), materiais: v.size };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.quadros > 8 && r.materiais > 100, JSON.stringify(r));
    assert.deepStrictEqual(r.novos, []);
  });

  test('a cascata distante é refeita um quadro em três', { timeout: 60000 }, async t => {
    const r = await h.play(async () => {
      const G = window.__game, s = window.__MP.renderer.xr.getSession(), masc = [];
      await new Promise(ok => { let n = 30; const q = () => { masc.push(G.csmDebug.scheduledUpdateMask); if (n--) s.requestAnimationFrame(q); else ok(); }; s.requestAnimationFrame(q); });
      return { feitas: masc.filter(m => m & 2).length, total: masc.length, exemplo: masc.slice(0, 6) };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.feitas >= r.total / 3 - 2 && r.feitas <= r.total / 3 + 3, `refeita ${r.feitas} de ${r.total}`);
  });

  test('a sombra que espera é a mesma que a refeita: no pior giro e no pior passo permitidos', { timeout: 90000 }, async t => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, C = window.__camadas, Q = G.XR.qualidade, d = window.__xrEmulado, s = MP.renderer.xr.getSession();
      const quadros = n => new Promise(ok => { const q = () => (n-- ? s.requestAnimationFrame(q) : ok()); s.requestAnimationFrame(q); });
      const sol = []; (MP.scene || G.scene).traverse(o => { if (o.isDirectionalLight && o.castShadow && o.visible) sol.push(o); });
      const x = -340, z = 109;   // cidade
      // para onde olhar: o lado em que a cascata distante mais pinta (sem ela, quanto da tela muda)
      const semDistante = () => { sol[1].shadow.intensity = 0; const sem = C.olhos(); sol[1].shadow.intensity = 1; sol[1].shadow.needsUpdate = true; return C.diferenca(sem[0], C.olhos()[0], 16); };
      const lados = []; let rumo = 0, melhor = -1;
      // m metros para TRÁS de onde se olha
      const leva = m => { const r = rumo * Math.PI / 180, a = x + m * Math.sin(r), b = z + m * Math.cos(r); G.player.pos.set(a, G.groundAt(a, b, 999) + 1, b); G.player.vel.set(0, 0, 0); };
      const vira = g => { const a = g * Math.PI / 360; d.quaternion.set(0, Math.sin(a), 0, Math.cos(a)); };
      leva(0); await quadros(60);
      for (let g = 0; g < 360; g += 45) { vira(g); await quadros(6); const q = semDistante(); lados.push(q); if (q > melhor) { melhor = q; rumo = g; } }
      vira(rumo); await quadros(10);
      const pode = Q.cascataPodeEsperar, sai = {};
      for (const [nome, grau, passo] of [['parado', 0, 0], ['giro', 3.9, 0], ['passo', 0, 0.45], ['longe', 0, 0]]) {
        const longe = nome === 'longe' ? 120 : 0;            // controle: mapa feito 120 m atrás e olhando para trás não cobre a cidade
        if (longe) leva(longe);
        vira(rumo - (longe ? 180 : grau)); await quadros(longe ? 40 : 8);
        let desce = false; Object.defineProperty(Q, 'cascataPodeEsperar', { value: () => desce, configurable: true, writable: true });
        await quadros(2); desce = true;                      // a distante fica com o mapa de ANTES do movimento
        d.position.x += passo;
        // salto > 20 m ou > 30° num quadro refaz tudo, e o sol andar 2° (~2,7 s) também
        for (let g = 180; longe && g > 0;) { g = Math.max(0, g - 25); vira(rumo - g); await quadros(0); }
        for (let m = longe; m > 0;) { m = Math.max(0, m - 15); leva(m); await quadros(0); }
        vira(rumo); await quadros(longe ? 25 : 4);            // o salto fecha a cortina de conforto: espera abrir
        const velha = C.olhos();
        sol[1].shadow.needsUpdate = true; const nova = C.olhos();
        sai[nome] = C.diferenca(velha[0], nova[0], 16); d.position.x -= passo;
      }
      Object.defineProperty(Q, 'cascataPodeEsperar', { value: pode, configurable: true, writable: true });
      // e o cenário tem sombra distante para perder: sem ela, quanto muda?
      sai.semSombra = semDistante();   // depois de tudo, a cena ainda é a mesma
      sai.rumo = rumo; sai.lados = lados; sai.luzes = sol.length;
      return sai;
    });
    t.diagnostic(JSON.stringify(r));
    assert.strictEqual(r.luzes, 2);
    assert.ok(r.semSombra > 0.3, `cenário sem sombra distante à vista: ${r.semSombra} %`);
    assert.ok(r.longe > 0.3, `a régua não vê sombra velha: o mapa feito longe muda ${r.longe} %`);
    for (const k of ['parado', 'giro', 'passo']) assert.ok(r[k] <= 0.3, `${k}: ${r[k]} % dos pixels mudam ao refazer a sombra`);
  });

  test('o que não passa de dois pixels não vira comando, e gente vira sempre', { timeout: 120000 }, async t => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, R = MP.renderer, C = window.__camadas, F = T.Frustum.prototype, d = window.__xrEmulado, s = R.xr.getSession();
      const quadros = n => new Promise(ok => { const q = () => (n-- ? s.requestAnimationFrame(q) : ok()); s.requestAnimationFrame(q); });
      const doProduto = F.intersectsObject; G.XR.qualidade.restaurar(); const doThree = F.intersectsObject; G.XR.qualidade.aplicar();
      const produto = F.intersectsObject, vistas = [];
      for (const [x, z] of [[-90, 380], [0, 4], [-340, 109]]) {
        G.player.pos.set(x, G.groundAt(x, z, 999) + 1, z); G.player.vel.set(0, 0, 0); await quadros(60);
        for (const g of [0, 90, 180, 270]) {
          const a = g * Math.PI / 360; d.quaternion.set(0, Math.sin(a), 0, Math.cos(a)); await quadros(4);
          F.intersectsObject = doThree; const p = C.olhos(), sem = R.info.render.calls;
          F.intersectsObject = produto; const q = C.olhos();
          vistas.push({ sem, com: R.info.render.calls, dif: C.diferenca(p[0], q[0]) });
        }
      }
      // a mesma malha, do mesmo tamanho e no mesmo lugar: sozinha some, com um osso na família fica
      const olho = R.xr.getCamera().cameras[0], pos = new T.Vector3().setFromMatrixPosition(olho.matrixWorld), frente = new T.Vector3(0, 0, -1).transformDirection(olho.matrixWorld);
      const px = r => { const k = olho.projectionMatrix.elements[5] * olho.viewport.w / 2; return r * k; };   // distância em que a esfera de raio r tem 1 px de raio
      const vidas = {};
      for (const [nome, fator, osso] of [['maior', 0.8, false], ['menor', 1.25, false], ['gente', 1.25, true]]) {
        const g = new T.Group(), m = new T.Mesh(new T.SphereGeometry(0.1, 6, 6), new T.MeshBasicMaterial()); let n = 0;
        m.onBeforeRender = () => n++; g.add(m); if (osso) g.add(new T.Bone());
        g.position.copy(pos).addScaledVector(frente, px(0.1) * fator); MP.scene.add(g); g.updateMatrixWorld(true);
        C.olhos(); vidas[nome] = n; MP.scene.remove(g);
      }
      return { instalado: doProduto !== doThree, voltou: doThree === T.Frustum.prototype.intersectsObject || /_sphere/.test(doThree.toString()), vistas, vidas };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.instalado && r.voltou, 'o corte é da sessão: entra com o preset e sai com ele');
    assert.deepStrictEqual(r.vidas, { maior: 2, menor: 0, gente: 2 });
    const soma = k => r.vistas.reduce((a, v) => a + v[k], 0);
    assert.ok(soma('com') < soma('sem') * 0.95, `${soma('com')} comandos contra ${soma('sem')}`);
    assert.ok(Math.max(...r.vistas.map(v => v.dif)) <= 0.01, `o corte apareceu na tela: ${r.vistas.map(v => v.dif)}`);
  });

  test('sair da sessão devolve o passe duplo do vidro', { timeout: 60000 }, async () => {
    const vidros = () => h.play(() => { let um = 0, dois = 0; (window.__MP.scene || window.__game.scene).traverse(o => { for (const m of [].concat(o.material || [])) if (m.name === 'PaletteMaterial002' && m.transparent) { if (m.forceSinglePass) um++; else dois++; } }); return { um, dois }; });
    const dentro = await vidros();
    await h.play(() => { window.__game.XR.qualidade.restaurar(); });
    const fora = await vidros();
    await h.play(() => { window.__game.XR.qualidade.aplicar(); });
    assert.ok(dentro.um > 0 && dentro.dois === 0, JSON.stringify(dentro));
    assert.ok(fora.dois === dentro.um && fora.um === 0, JSON.stringify(fora));
  });
});
