/* ================================================================
   QA — QUEM MIRA COM O OUTRO OLHO ACERTA DEPOIS DE DOIS APERTOS.

   O DEFEITO. O botão põe a arma no olho direito. Quem cobre o inimigo com a
   massa vista pelo ESQUERDO atira 4,9° para o lado: 0 de 42 tiros a 37 m, com a
   mesma mão que dá 48 de 48 pelo olho certo.

   A ÂNCORA é a câmera de cada olho (depois do render) e a massa de mira do
   modelo: o alvo do teste fica sempre na reta olho → massa, a 25 m, que é o que
   "mirar por aquele olho" quer dizer. O acerto é o `damage` do alvo.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');
const { instalarMaos } = require('./helpers/maosxr');

describe('a mira aprende o olho do jogador', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 28433 });
    await h.play(instalarMaos);
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, V = window.__V, V3 = T.Vector3;
      const alvo = { alive: true, combate: true, semCorpo: true, group: new T.Group(), golpes: 0, damage() { this.golpes++; return false; },
        hitSpheres() { return [{ c: this.group.position.clone().add(new V3(0, 1, 0)), r: 0.3, part: 'body' }]; } };
      G.extraTargets.length = 0; G.extraTargets.push(alvo);
      V.lado = 'direito';
      const poe = () => {
        for (const e of [...G.Enemies.list, ...G.Bosses]) e.alive = false;
        const g = G.gun, s = G.WeaponRig.activeSight(g), c = (g.modelStatus === 'fallback' && s.fb) ? s.fb : s;
        const o = V.olho(V.lado), m = new V3(...c.front).applyMatrix4(g.group.matrixWorld);
        alvo.group.position.copy(o).addScaledVector(m.sub(o).normalize(), 25).add(new V3(0, -1, 0));
      };
      const r = MP.renderer.render; MP.renderer.render = function (...a) { const z = r.apply(this, a); if (a[0] === MP.scene) poe(); return z; };
      /* n tiros, um por aperto, pela massa vista por `lado`: quantos entraram no alvo */
      V.serie = async (lado, n) => {
        V.lado = lado; const g = G.gun; let ok = 0;
        for (let i = 0; i < n; i++) {
          g.mag = g.magSize; g.reloading = false; await V.esp(350);
          const antes = alvo.golpes, m = g.mag;
          window.__A.botao('right', 'trigger', 1); for (let k = 0; k < 100 && g.mag === m; k++) await V.esp(4);
          window.__A.botao('right', 'trigger', 0); await V.esp(60);
          if (alvo.golpes > antes) ok++;
        }
        return { ok, olho: G.XRArma.prefs.olho };
      };
      await V.descanso(); await V.arma(2); window.__A.botao('right', 'squeeze', 1);   // DMR: um tiro por aperto
      await V.esp(1500);
    });
  });
  after(async () => { if (h) await h.close(); });

  it('pelo olho de sempre, dez tiros não trocam nada', async t => {
    const r = await h.play(() => window.__V.serie('direito', 10));
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.olho, 'direito');
    assert.ok(r.ok >= 9, `${r.ok} de 10 no alvo pelo olho direito`);
  });
  it('pelo outro olho, os seis primeiros erram, a arma passa para ele e o resto acerta', async t => {
    const r = await h.play(async () => ({ antes: await window.__V.serie('esquerdo', 6), depois: (await window.__V.esp(1200), await window.__V.serie('esquerdo', 10)) }));
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.antes.ok <= 1, `${r.antes.ok} de 6 antes de aprender: o cenário não reproduz o defeito`);
    assert.equal(r.antes.olho, 'esquerdo', 'a arma não aprendeu o olho');
    assert.ok(r.depois.ok >= 9, `${r.depois.ok} de 10 depois de aprender`);
  });
  it('o olho aprendido continua depois de sair e entrar no VR, e depois de recarregar a página', async t => {
    const le = () => h.play(() => ({ arma: window.__game.XRArma.prefs.olho, menu: window.__game.XRUI.prefs.olhoMira }));
    const entrar = async () => {
      await h.page.waitForFunction("!!document.getElementById('btnVR') && !!window.__game && !window.__game.XR.presenting", { timeout: 90000, polling: 200 });
      await h.page.evaluate(() => document.getElementById('btnVR').click());
      await h.page.waitForFunction('window.__game.XR.presenting === true', { timeout: 60000, polling: 100 });
    };
    const r = { antes: await le() };
    await h.play(() => window.__MP.renderer.xr.getSession().end());
    await entrar(); r.voltou = await le();
    await h.page.reload({ waitUntil: 'domcontentloaded' });
    await entrar(); r.recarregou = await le();
    t.diagnostic(JSON.stringify(r));
    for (const [quando, v] of Object.entries(r)) assert.deepEqual(v, { arma: 'esquerdo', menu: 'esquerdo' }, quando);
  });
});

describe('a prova que troca o olho', () => {
  const novo = async () => {
    const { criarOlhoAprendido } = await import('../js/xr/xrima.js');
    const r = { trocas: 0 }; r.o = criarOlhoAprendido({ trocar: () => r.trocas++ }); return r;
  };
  const dentro = { d: 25, falta: 0 }, longe = { d: 25, falta: 1.9 };

  it('uma rajada só não basta, e um tiro mirado certo zera a conta', async () => {
    const r = await novo();
    for (let i = 0; i < 12; i++) r.o.tiro(longe, dentro, 1000 + i * 87);        // doze tiros, um aperto
    assert.equal(r.trocas, 0);
    r.o.tiro(dentro, longe, 3000);
    for (let i = 0; i < 5; i++) r.o.tiro(longe, dentro, 4000 + i * 500);
    assert.equal(r.trocas, 0);
    r.o.tiro(longe, dentro, 7000);
    assert.equal(r.trocas, 1);
  });
  it('errar longe pelos dois olhos não é prova; a segunda troca exige o dobro; quem escolheu no menu manda', async () => {
    const r = await novo();
    for (let i = 0; i < 30; i++) r.o.tiro(longe, i % 2 ? longe : null, i * 500);
    assert.equal(r.trocas, 0);
    for (let i = 0; i < 6; i++) r.o.tiro(longe, dentro, 20000 + i * 500);
    assert.equal(r.trocas, 1);
    for (let i = 0; i < 11; i++) r.o.tiro(longe, dentro, 30000 + i * 500);
    assert.equal(r.trocas, 1);
    r.o.escolheu();
    for (let i = 0; i < 30; i++) r.o.tiro(longe, dentro, 40000 + i * 500);
    assert.equal(r.trocas, 1);
  });
});
