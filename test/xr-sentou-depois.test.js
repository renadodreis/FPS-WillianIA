/* ENTRA EM VR DE PÉ E DEPOIS SENTA. É o roteiro do laudo do revisor 2 (defeito 2),
   com os números dele: agachado para sempre, andava a 0,99 e corria a 1,00 m/s (de
   pé: 1,99 e 3,99), A e o analógico não levantavam, e RECENTRAR ainda deixava
   agachado quem tinha tentado o analógico antes.

   Mede o que a pessoa sente: metros por segundo e altura do olho sobre o chão. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame, CHROME } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

function instalar() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, d = window.__xrEmulado, P = MP.player;
  P.invulnUntil = 1e12; if (G.Passos) G.Passos.pular(); if (G.Animals) G.Animals.setEnabled(false);
  const S = window.__S = {
    alt: 1.65, re: 0,
    pose() {
      const t = performance.now() / 1000, tr = 0.006 * Math.sin(t * 1.7) + 0.004 * Math.sin(t * 5.3);
      d.position.set(0, S.alt + tr, S.re); d.quaternion.set(0, 0, 0, 1);
      d.controllers.left.position.set(-0.17, S.alt - 0.40, S.re - 0.34);
      if (!S.mirando) { d.controllers.right.position.set(0.17, S.alt - 0.36, S.re - 0.38); d.controllers.right.quaternion.set(0, 0, 0, 1); }
    },
    async esp(ms) { const t = performance.now(); while (performance.now() - t < ms) { S.pose(); await A.espera(15); } },
    async ir(alt, re = S.re, ms = 400) {
      const a = S.alt, r = S.re, t = performance.now();
      for (let k = 0; k < 1;) { k = Math.min(1, (performance.now() - t) / ms); S.alt = a + (alt - a) * k; S.re = r + (re - r) * k; S.pose(); await A.espera(15); }
    },
    async vel(y) {
      P.pos.set(120, G.groundAt(120, 60, 999), 60); P.vel.set(0, 0, 0);
      A.stick('left', 0, y); await S.esp(700);
      const x = P.pos.x, z = P.pos.z, t = performance.now(); await S.esp(1000);
      const v = Math.hypot(P.pos.x - x, P.pos.z - z) / ((performance.now() - t) / 1000);
      A.stick('left', 0, 0); await S.esp(500); return +v.toFixed(2);
    },
    olho: () => +(new T.Vector3().setFromMatrixPosition(MP.camera.matrixWorld).y - P.pos.y).toFixed(3),
    async med() { const anda = await S.vel(-0.85), corre = await S.vel(-1); return { olho: S.olho(), anda, corre }; },
    async botao(b) { A.botao('right', b, 1); await S.esp(150); A.botao('right', b, 0); await S.esp(1600); },
    async baixo() { A.stick('right', 0, 1); await S.esp(250); A.stick('right', 0, 0); await S.esp(1600); },
    /* pelo painel de verdade: abre no analógico direito, aponta e puxa o gatilho */
    async painel(id) {
      const linha = () => (G.XRUI.estado().linhas || []).find(l => l.id === id);
      if (!G.XRUI.aberto) { A.botao('right', 'thumbstick', 1); await S.esp(150); A.botao('right', 'thumbstick', 0); await S.esp(500); }
      if (!linha()) return `sem ${id}`;
      S.mirando = true;
      for (let i = 0; i < 4; i++) {
        const rig = G.XR.rig, c = d.controllers.right; rig.updateWorldMatrix(true, false);
        const v = new T.Vector3(...linha().centro).sub(rig.localToWorld(new T.Vector3(c.position.x, c.position.y, c.position.z))).normalize();
        const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, -1), v).premultiply(rig.getWorldQuaternion(new T.Quaternion()).invert());
        c.quaternion.set(q.x, q.y, q.z, q.w); await S.esp(80);
      }
      A.botao('right', 'trigger', 1); await S.esp(120); A.botao('right', 'trigger', 0); await S.esp(400);
      S.mirando = false; return 'ok';
    },
  };
  S.pose();
}

const dePe = (m, onde) => {
  assert.ok(Math.abs(m.olho - 1.62) < 0.05, `${onde}: olho a ${m.olho} m do chão`);
  assert.ok(m.anda > 1.8, `${onde}: anda a ${m.anda} m/s (de pé: 1,99)`);
  assert.ok(m.corre > 3.6, `${onde}: corre a ${m.corre} m/s (de pé: 3,99)`);
};

describe('entrou de pé e depois sentou', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, r;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 4198, initScripts: [
      'addEventListener(\'DOMContentLoaded\', () => { if (window.__xrEmulado) window.__xrEmulado.position.set(0, 1.65, 0); });'] });
    await h.play(instalar);
    r = await h.play(async () => {
      const S = window.__S, o = {};
      await S.esp(1500); o.emPe = await S.med();
      await S.ir(1.18, 0.34, 900);
      /* espera o corpo levantar sozinho, sem mexer em nada: o relógio do jogo anda mais
         devagar que o da parede com a máquina carregada, e 5,5 s fixos mediam no meio */
      const t = performance.now(); while (window.__MP.player.crouchT > 0.01 && performance.now() - t < 12000) await S.esp(100);
      o.levou = +((performance.now() - t) / 1000).toFixed(1); await S.esp(1000); o.recuou = await S.med();
      await S.ir(1.65, 0, 800); await S.esp(1500); o.dePe = await S.med();
      await S.ir(1.18); await S.esp(1500); o.reto = await S.med();
      await S.botao('a-button'); o.A = await S.med();
      await S.ir(1.65); await S.esp(1500); await S.ir(1.18); await S.esp(1500);
      await S.baixo(); o.analogico = await S.med();
      /* o caso preso: agachar do botão já ligado quando a pessoa senta, e RECENTRAR */
      await S.ir(1.65); await S.esp(1500); await S.baixo(); await S.ir(1.18); await S.esp(1500);
      o.painel = [await S.painel('recentrar'), window.__game.XRUI.aberto ? await S.painel('retomar') : 'fechado'];
      await S.esp(800); o.recentrar = await S.med();
      return o;
    });
    console.log('[sentou]', JSON.stringify(r));
  }, { timeout: 240000 });
  after(async () => { if (h) await h.close(); });

  it('a régua vale: de pé anda e corre no ritmo de sempre', () => {
    assert.ok(r.emPe.anda > 1.8 && r.emPe.corre > 3.6 && Math.abs(r.emPe.olho - 1.65) < 0.03, JSON.stringify(r.emPe));
  });
  it('sentou na cadeira: volta sozinho, sem botão e sem menu', () => {
    dePe(r.recuou, 'sentado');
    assert.ok(r.levou > 2 && r.levou < 12, `levou ${r.levou} s`);
  });
  it('levantou: a altura é a dele de novo', () => assert.ok(Math.abs(r.dePe.olho - 1.65) < 0.03 && r.dePe.corre > 3.6, JSON.stringify(r.dePe)));
  it('desceu reto, que é como quem se agacha: fica agachado', () => assert.ok(r.reto.olho < 1.25 && r.reto.corre < 1.3, JSON.stringify(r.reto)));
  it('...e A levanta', () => dePe(r.A, 'depois do A'));
  it('...e o analógico para baixo levanta', () => dePe(r.analogico, 'depois do analógico'));
  it('...e RECENTRAR levanta mesmo com o agachar do botão ligado antes', () => {
    assert.equal(r.painel[0], 'ok');
    dePe(r.recentrar, 'depois de recentrar');
  });
});
