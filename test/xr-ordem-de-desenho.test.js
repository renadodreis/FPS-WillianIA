/* ================================================================
   QA — NO HEADSET O MUNDO SE DESENHA DA FRENTE PARA TRÁS.

   O pixel que um prédio tapa não pode ter pago luz e sombra antes. A régua é a
   ordem em que a placa RECEBE os desenhos (`renderBufferDirect` embrulhado), e a
   distância sai da matriz de cada objeto e da câmera, não da lista do three.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

describe('ordem de desenho na sessão de VR', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 4186 }); });
  after(async () => { if (h) await h.close(); });

  it('opacos do perto para o longe, o chão por último e o céu depois; no monitor, a ordem do three', async t => {
    const r = await h.play(async () => {
      const MP = window.__MP, G = window.__game, R = MP.renderer, S = MP.scene, T = MP.THREE;
      const espera = ms => new Promise(f => setTimeout(f, ms));
      await espera(1500);
      const v = new T.Vector3();
      const medir = async () => {
        const rbd = R.renderBufferDirect; let lista = null, pronta = null;
        const orig = R.render;
        R.render = function (s, c) { if (s === S && !pronta) lista = []; orig.call(R, s, c); if (lista && !pronta) { pronta = lista; } lista = null; };
        R.renderBufferDirect = function (c, s, g, m, o, k) {
          // fora do passe de sombra (lá o material é de profundidade) e uma vista só
          if (lista && !m.isMeshDepthMaterial && !m.isMeshDistanceMaterial && !m.transparent && s === S)
            lista.push({ o, ro: o.renderOrder, chao: o === G.terrainMesh, ceu: !!o.isSky, m: m.id, cam: c,
              z: v.setFromMatrixPosition(o.matrixWorld).applyMatrix4(c.matrixWorldInverse).z * -1 });
          return rbd.call(R, c, s, g, m, o, k);
        };
        // fora de XR o harness desliga o composer: o quadro é pedido aqui
        if (!R.xr.isPresenting) R.render(S, MP.camera);
        for (let i = 0; i < 40 && !pronta; i++) await espera(50);
        R.render = orig; R.renderBufferDirect = rbd;
        const cam = pronta[0].cam, l = pronta.filter(d => d.cam === cam), i = l.findIndex(d => d.chao), ceu = l.findIndex(d => d.ceu);
        const base = l.filter(d => d.ro === 0);
        let trocas = 0; for (let k = 1; k < base.length; k++) if (base[k].z < base[k - 1].z - 0.5) trocas++;
        return { n: l.length, base: base.length, trocas, chao: i, opacosDepoisDoChao: l.slice(i + 1).filter(d => d.ro === 0).length, ceu };
      };
      const vr = await medir();
      await G.XR.exit(); await espera(800);
      return { vr, monitor: await medir() };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.vr.base > 50 && r.vr.chao >= 0, 'cenário: quase nada na vista');
    assert.equal(r.vr.opacosDepoisDoChao, 0, 'o chão saiu antes de quem o tapa');
    assert.ok(r.vr.ceu < 0 || r.vr.ceu > r.vr.chao, 'o céu tem de vir depois do chão');
    assert.ok(r.vr.trocas <= r.vr.base * 0.03, `${r.vr.trocas} de ${r.vr.base} desenhos fora da ordem de distância`);
    assert.ok(r.monitor.trocas > r.monitor.base * 0.1, 'fora da sessão a ordem do three não voltou');
  });
});
