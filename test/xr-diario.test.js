/* ================================================================
   DIÁRIO DA SESSÃO EM VR: quem joga sem cabo também vira medida. Âncora: a
   linha que chega ao LOG do servidor, com a pose e os tiros que o teste deu.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

describe('Diário do VR no log do servidor', { skip: !CHROME && 'sem Chrome' }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 4096, captureServerLog: true }); });
  after(async () => { if (h) await h.close(); });
  const linhas = () => h.serverLog().split('\n').filter(l => l.startsWith('[VR]'));
  const espera = async n => { for (let i = 0; i < 80 && linhas().length < n; i++) await new Promise(r => setTimeout(r, 250)); return linhas(); };

  it('sair do VR manda quadros, altura da cabeça e tiros por arma', async t => {
    await h.play(async () => {
      const A = window.__A, dev = window.__xrEmulado;
      dev.position.y = 1.21;
      await A.espera(2500);
      // o único inimigo: 20 m à frente e 1 m à DIREITA da linha do cano, com 40 cm de raio
      const G = window.__game, T = window.__MP.THREE, V3 = T.Vector3;
      const alvo = { alive: true, combate: true, semCorpo: true, group: new T.Group(), damage: () => false,
        hitSpheres() { return [{ c: this.group.position.clone().add(new V3(0, 1, 0)), r: 0.4, part: 'body' }]; } };
      const poe = () => { const m = G.mira(), o = new V3(...m.origem), d = new V3(...m.direcao), l = new V3().crossVectors(d, new V3(0, 1, 0)).normalize();
        for (const e of [...G.Enemies.list, ...G.Bosses]) e.alive = false;
        alvo.group.position.copy(o).addScaledVector(d, 20).addScaledVector(l, 1).add(new V3(0, -0.7, 0)); };
      G.extraTargets.length = 0; G.extraTargets.push(alvo); poe(); setInterval(poe, 4);
      A.botao('right', 'trigger', 1); await A.espera(900); A.botao('right', 'trigger', 0); await A.espera(500);
      await window.__MP.renderer.xr.getSession().end();
    });
    const l = (await espera(1))[0];
    assert.ok(l, `nenhuma linha [VR] no log; página: ${JSON.stringify(h.pageErrors)}; servidor: ${h.serverLog().slice(-300)}`);
    t.diagnostic(l);
    assert.match(l, / fim (solo|online) \d+s fps=\d+ /);
    const [, , meio] = /cabeça=([\d.]+)\/([\d.]+)\/([\d.]+)m/.exec(l);
    assert.ok(Math.abs(meio - 1.21) < 0.03, `cabeça a ${meio} m, o aparelho estava a 1,21`);
    const [, ok, n] = /acertos: .*?=(\d+)\/(\d+)/.exec(l) || [];
    assert.ok(+n >= 1, 'o tiro dado não entrou');
    assert.ok(+ok <= +n);
    const m = / a (\d+)m passou (\d+)cm mira ([+-][\d.]+)°dir ([+-][\d.]+)°alto/.exec(l);
    assert.ok(m, 'a linha não diz por onde o tiro passou');
    assert.ok(Math.abs(m[1] - 20) <= 1 && Math.abs(m[2] - 60) <= 8, `alvo a 20 m e a pele a 60 cm da reta; o log diz ${m[1]} m e ${m[2]} cm`);
    assert.ok(Math.abs(+m[3] + 2.9) < 0.6, `o tiro passou 2,9° à ESQUERDA do inimigo; o log diz ${m[3]}°`);
  });

  /* o dono jogou sentado, com a cabeça a 1,05 m, e o log não dizia se a vista subiu */
  it('sentado a 1,05 m: a linha diz a vista no jogo, o modo e o ajuste fino', async t => {
    for (const [modo, ajuste, vista, rotulo] of [['auto', 0.04, 1.66, 'AUTOMÁTICA ajuste=+4cm'], ['empe', 0, 1.05, 'EM PÉ ajuste=0cm']]) {
      const antes = linhas().length;
      await h.play(async (m, a) => {
        const A = window.__A, dev = window.__xrEmulado, G = window.__game;
        dev.position.y = 1.05; if (!G.XR.presenting) await G.XR.enter();
        G.XR.altura.preferir({ modo: m, ajuste: a });
        await A.espera(6000); await window.__MP.renderer.xr.getSession().end();
      }, modo, ajuste);
      const l = (await espera(antes + 1))[antes]; t.diagnostic(l);
      const [, cabeca] = /cabeça=[\d.]+\/([\d.]+)\//.exec(l), [, viu] = /vista=[\d.]+\/([\d.]+)\/[\d.]+m /.exec(l);
      assert.ok(Math.abs(cabeca - 1.05) < 0.03, l);
      assert.ok(Math.abs(viu - vista) < 0.04, `vista a ${viu} m, esperada a ${vista}`);
      assert.ok(l.includes(`altura=${rotulo} `), l);
    }
  });

  it('lixo e enxurrada não derrubam nem inundam o log', async () => {
    const url = `http://127.0.0.1:${h.port}/diag/vr`, antes = linhas().length;
    const manda = body => fetch(url, { method: 'POST', body }).then(r => r.status, () => 0);
    assert.equal(await manda('{{{'), 204);
    assert.equal(await manda('null'), 204);
    assert.equal(await manda('x'.repeat(5000)), 413);
    await manda(JSON.stringify({ fps: 'a', alt: [1e9, {}, null], vista: [-3, 99, 1.6, 1, 1], modo: 'constructor', aj: 1e9, armas: { 'x\n[VR] falso': { n: 1e12, ok: -5 } } }));
    const l = (await espera(antes + 1)).slice(antes);
    assert.equal(l.length, 1, 'a quebra de linha virou outra linha');
    assert.match(l[0], /fps=\? .*x \[VR\] falso=0\/9999/);
    assert.match(l[0], / vista=0\/4\/1\.6m altura=\? ajuste=\+50cm /);
    await Promise.all(Array.from({ length: 80 }, () => manda('{"fps":60}')));
    await new Promise(r => setTimeout(r, 400));
    assert.ok(linhas().length - antes <= 61, `${linhas().length - antes} linhas de 81 pedidos`);   // no pior caso o minuto vira no meio
  });
});

describe('Diário do VR — a conta', () => {
  it('cada tiro acerta no máximo uma vez, e o que passou do prazo errou', async () => {
    const { createXrDiario } = await import('../js/xr/xrdiario.js');
    const saiu = [], d = createXrDiario({ enviar: x => saiu.push(x) });
    for (let i = 0; i < 100; i++) d.quadro(14, 1.6, i * 14);
    d.tiro('12', true, 1400); for (let i = 0; i < 8; i++) d.acerto(1401);      // oito chumbos, um acerto
    d.tiro('12', true, 2200);                                                  // este errou
    d.tiro('12', true, 5000); d.acerto(5100);
    d.tiro('FUZIL', false, 6000); d.acerto(6100);
    d.quadro(220, 1.6, 7000); d.fechar(7001, true); d.fechar(7002, true);
    assert.equal(saiu.length, 1);
    assert.deepEqual(saiu[0].armas, { '12+mira': { n: 3, ok: 2 }, FUZIL: { n: 1, ok: 1 } });
    assert.deepEqual([saiu[0].fps, saiu[0].pior, saiu[0].q200, saiu[0].fim], [71, 220, 1, true]);
  });

  it('erro que se repete para um lado aparece como lado, e tiro sem ninguém perto não vira erro de mira', async () => {
    const { createXrDiario } = await import('../js/xr/xrdiario.js');
    const saiu = [], d = createXrDiario({ enviar: x => saiu.push(x) });
    for (let i = 0; i < 200; i++) d.quadro(14, 1.2, i * 14);
    for (const m of [{ d: 24, falta: 2.1, lado: -5.1, alto: 0.2 }, { d: 26, falta: 2.3, lado: -5.3, alto: -0.1, barrado: true, outro: true, recusado: true }, { d: 25, falta: 2.2, lado: -4.9, alto: 0.1 }, null, null]) { d.tiro('FUZIL', true, 2000); d.linha(m); }
    d.fechar(3000, true);
    assert.deepEqual(saiu[0].armas, { 'FUZIL+mira': { n: 5, ok: 0, sa: 2, ba: 1, oo: 1, re: 1, d: 25, cm: 220, x: -5.1, y: 0.1 } });
  });
});
