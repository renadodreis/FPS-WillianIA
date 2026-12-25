/* ================================================================
   QA — NO HEADSET O MUNDO SE DESENHA DA FRENTE PARA TRÁS.

   O pixel que um prédio tapa não pode ter pago luz e sombra antes. A régua é a
   ordem em que a placa RECEBE os desenhos (`renderBufferDirect` embrulhado), e a
   distância sai do centro de cada malha e da câmera, não da lista do three. (Do
   CENTRO: malha fundida e instanciada tem o pivô na origem do mapa.)

   A ordem é por FAIXA de distância, quatro vezes maior a cada uma (2026-12-23): no
   Quest real falta processador, e só por distância trocava de programa 60 % mais
   no canhão. Fora de ordem é, então, desenhar algo a menos de UM QUARTO da
   distância de quem veio antes. O outro lado da conta está em test/xr-custo-por-comando.test.js.

   O TAPETE DE GRAMA fica fora da conta de distância: ele é uma malha só por detalhe, com o centro na origem do mapa, e por
   regra sai depois de todo sólido (js/xr/xrquality.js, `ordemDe`). Aqui se cobra isso dele.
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
            lista.push({ o, ro: o.renderOrder, grama: o.name === 'tapeteDeGrama', chao: o === G.terrainMesh, ceu: !!o.isSky, m: m.id, cam: c,
              z: v.copy((o.boundingSphere || g.boundingSphere).center).applyMatrix4(o.matrixWorld).applyMatrix4(c.matrixWorldInverse).z * -1 });
          return rbd.call(R, c, s, g, m, o, k);
        };
        // fora de XR o harness desliga o composer: o quadro é pedido aqui
        if (!R.xr.isPresenting) R.render(S, MP.camera);
        for (let i = 0; i < 40 && !pronta; i++) await espera(50);
        R.render = orig; R.renderBufferDirect = rbd;
        const cam = pronta[0].cam, l = pronta.filter(d => d.cam === cam), i = l.findIndex(d => d.chao), ceu = l.findIndex(d => d.ceu);
        const base = l.filter(d => d.ro === 0 && !d.grama), grama = l.findIndex(d => d.grama), ultimoSolido = l.length - 1 - [...l].reverse().findIndex(d => d.ro === 0 && !d.grama);
        const perto = d => Math.max(0, d.z);   // centro atrás da câmera: é quem cerca o jogador
        const conta = fora => { let n = 0; for (let k = 1; k < base.length; k++) if (fora(perto(base[k - 1]), perto(base[k]))) n++; return n; };
        const foraDeOrdem = conta((antes, z) => z < antes - 0.5), trocas = conta((antes, z) => z < antes / 4 - 0.5);
        return { n: l.length, base: base.length, faixas: new Set(base.map(d => Math.floor(Math.log(Math.max(1, d.z)) / Math.log(4)))).size, grama, ultimoSolido, foraDeOrdem, trocas, chao: i, opacosDepoisDoChao: l.slice(i + 1).filter(d => d.ro === 0).length, ceu };
      };
      const vr = await medir();
      await G.XR.exit(); await espera(800);
      return { vr, monitor: await medir() };
    });
    t.diagnostic(JSON.stringify(r));
    /* Pedia mais de 50 comandos; o cenário solto virou 8 comandos de lote (js/lotecena.js) e sobraram 44 na mesma vista.
       O que faz a cena valer é ter coisa em várias distâncias. */
    assert.ok(r.vr.base > 30 && r.vr.faixas >= 4 && r.vr.chao >= 0, `cenário: ${r.vr.base} comandos em ${r.vr.faixas} faixas de distância`);
    assert.ok(r.vr.grama > r.vr.ultimoSolido, 'a grama saiu antes de quem a tapa');
    assert.equal(r.vr.opacosDepoisDoChao, 0, 'o chão saiu antes de quem o tapa');
    assert.ok(r.vr.ceu < 0 || r.vr.ceu > r.vr.chao, 'o céu tem de vir depois do chão');
    assert.ok(r.vr.trocas === 0, `${r.vr.trocas} de ${r.vr.base} desenhos fora da faixa de distância`);
    assert.ok(r.monitor.foraDeOrdem > r.monitor.base * 0.1 && r.monitor.trocas > 0, 'fora da sessão a ordem do three não voltou');
  });
});
