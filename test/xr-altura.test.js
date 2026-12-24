/* JOGAR SENTADO, no jogo de verdade (runtime emulado): a pessoa entra com a
   cabeça a 1,15 m, joga, agacha pelo analógico, levanta da cadeira e senta de
   novo. O que se mede é o que ela vê: olho ao chão do jogo, joelho e sola da
   malha desenhada, mãos nos controles, velocidade de quem está de pé.

   Relato do dono (23/12): "prioridade na altura do boneco em relação ao VR".
   Antes: olho a 1,15 m, joelho dobrado; quem sentou depois de entrar ficava
   agachado para sempre, na metade da velocidade. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame, CHROME } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const SENTADO = 1.15;

function instalar() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, dev = window.__xrEmulado;
  const v = () => new T.Vector3();
  MP.player.invulnUntil = 1e12; if (G.Passos) G.Passos.pular();
  const L = window.__L = {
    re: 0,   // metros para trás de onde a pessoa começou
    /* a pessoa inteira desce: cabeça e controles juntos, com o tremor de sempre */
    pose(y, re = L.re) {
      const t = performance.now() / 1000, tr = 0.006 * Math.sin(t * 1.7) + 0.004 * Math.sin(t * 5.3);
      L.y = y; L.re = re; dev.position.set(0, y + tr, re); dev.quaternion.set(0, 0, 0, 1);
      dev.controllers.left.position.set(-0.22, y - 0.45, re - 0.25); dev.controllers.right.position.set(0.16, y - 0.36, re - 0.38);
    },
    async ficar(ms, y = L.y, re = L.re) {
      const y0 = L.y ?? y, r0 = L.re, t0 = performance.now();
      for (;;) { const k = Math.min(1, (performance.now() - t0) / Math.min(ms, 800)); L.pose(y0 + (y - y0) * k, r0 + (re - r0) * k);
        if (performance.now() - t0 >= ms) break; await A.espera(20); }
    },
    m() {
      const F = G.FpBody, b = F.bones, chao = MP.player.pos.y, olho = v().setFromMatrixPosition(G.camera.matrixWorld);
      const ang = (a, j, c) => { const q = j.getWorldPosition(v()); return a.getWorldPosition(v()).sub(q).angleTo(c.getWorldPosition(v()).sub(q)) * 180 / Math.PI; };
      let sola = 1e9; const w = v();
      F.bodyRoot.traverse(o => { if (!o.isSkinnedMesh) return; const n = o.geometry.attributes.position.count;
        for (let i = 0; i < n; i++) { o.getVertexPosition(i, w); w.applyMatrix4(o.matrixWorld); if (w.y < sola) sola = w.y; } });
      return { olho: olho.y - chao, joelho: Math.min(ang(b.leg1L, b.leg2L, b.footL), ang(b.leg1R, b.leg2R, b.footR)), sola: sola - chao,
        ombro: b.upR.getWorldPosition(v()).y - olho.y, crouchT: MP.player.crouchT, vel: Math.hypot(MP.player.vel.x, MP.player.vel.z),
        maoD: b.haR.getWorldPosition(v()).distanceTo(G.XR.punho('right').getWorldPosition(v())), noChao: MP.player.onGround };
    },
    async toque() { A.stick('right', 0, 1); await A.espera(200); A.stick('right', 0, 0); await L.ficar(900); },
    /* amostra `ms` de quadros DESENHADOS: pés, olho e corpo no mundo */
    async quadros(ms, y, re) {
      const r = MP.renderer, orig = r.render, out = [];
      r.render = function (...a) { const s = orig.apply(this, a);
        if (a[1] === G.camera) { const b = G.FpBody.bones, p = q => { const w = q.getWorldPosition(v()); return [w.x, w.y, w.z]; };
          out.push({ t: performance.now(), l: p(b.footL), r: p(b.footR), corpo: G.FpBody.bodyRoot.getWorldPosition(v()).y,
            olho: v().setFromMatrixPosition(G.camera.matrixWorld).y, chao: MP.player.pos.y, x: MP.player.pos.x, z: MP.player.pos.z, noChao: MP.player.onGround }); }
        return s; };
      await L.ficar(ms, y, re); r.render = orig; return out;
    },
  };
  L.y = undefined;
}

describe('jogar sentado em VR', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 4196, initScripts: [
      `addEventListener('DOMContentLoaded', () => { if (window.__xrEmulado) window.__xrEmulado.position.set(0, ${SENTADO}, 0); });`] });
    await h.play(instalar);
    await h.play(async y => { await window.__L.ficar(1500, y); }, SENTADO);
  }, { timeout: 180000 });
  after(async () => { if (h) await h.close(); });

  it('entra sentado: olho a 1,62 m, perna esticada, sola no chão, mão no controle', async () => {
    const m = await h.play(() => window.__L.m());
    assert.ok(Math.abs(m.olho - 1.62) < 0.03, `olho a ${m.olho.toFixed(3)} m do chão`);
    /* 1 cm de respiração já dobra 10° (perna reta: 169°); o defeito dava 83° */
    assert.ok(m.joelho > 150, `joelho a ${m.joelho.toFixed(0)}°: corpo dobrado com a pessoa parada`);
    assert.ok(Math.abs(m.sola) < 0.04, `sola a ${m.sola.toFixed(3)} m do chão`);
    assert.ok(m.ombro < -0.10, `ombro ${m.ombro.toFixed(3)} m em relação ao olho`);
    assert.ok(m.maoD < 0.12, `mão a ${m.maoD.toFixed(3)} m do controle`);
    assert.equal(m.crouchT < 0.01, true);
  });

  it('sentado, o analógico para baixo agacha e devolve', async () => {
    const [a, b] = await h.play(async () => { const L = window.__L; await L.toque(); const a = L.m(); await L.toque(); return [a, L.m()]; });
    assert.ok(a.crouchT > 0.95 && a.olho > 1.18 && a.olho < 1.30, `agachado: crouchT ${a.crouchT.toFixed(2)}, olho a ${a.olho.toFixed(3)} m`);
    assert.ok(a.joelho < 140, `joelho a ${a.joelho.toFixed(0)}° agachado`);
    assert.ok(a.sola > -0.05, `a malha entrou ${(-a.sola).toFixed(3)} m no chão`);
    assert.ok(b.crouchT < 0.05 && Math.abs(b.olho - 1.62) < 0.03, `não levantou: olho a ${b.olho.toFixed(3)} m`);
  });

  it('levanta da cadeira, se agacha 30 s parado, e senta de novo, sem abrir menu e sem a vista saltar', async () => {
    const r = await h.play(async () => {
      const L = window.__L, A = window.__A, o = {};
      await L.ficar(2600, 1.68, -0.35); o.dePe = L.m();
      await L.ficar(1000, 1.20, -0.40);
      const q = await L.quadros(30000); o.agachado = L.m(); o.subiu = Math.max(...q.map(s => s.olho - s.chao));
      await L.ficar(1500, 1.68, -0.35); o.voltou = L.m();
      const troca = L.quadros(8500, 1.15, 0); const s = await troca; o.sentou = L.m();
      /* o maior degrau da vista entre dois quadros, descontado o que o relógio andou */
      o.salto = 0; for (let i = 1; i < s.length; i++) o.salto = Math.max(o.salto, Math.abs(s[i].olho - s[i].chao - s[i - 1].olho + s[i - 1].chao) - 1.2 * (s[i].t - s[i - 1].t) / 1000);
      A.stick('left', 0, -0.88); await L.ficar(1200); o.vel = L.m().vel; A.stick('left', 0, 0); await L.ficar(400);
      return o;
    });
    console.log('[altura]', JSON.stringify(r));
    assert.ok(Math.abs(r.dePe.olho - 1.68) < 0.04, `de pé: olho a ${r.dePe.olho.toFixed(3)} m`);
    assert.ok(r.agachado.crouchT > 0.95 && r.subiu < 1.26, `30 s agachado: crouchT ${r.agachado.crouchT.toFixed(2)}, a vista chegou a ${r.subiu.toFixed(3)} m`);
    assert.ok(r.voltou.crouchT < 0.05, 'levantou e continuou agachado');
    assert.ok(r.sentou.crouchT < 0.05 && Math.abs(r.sentou.olho - 1.62) < 0.05, `sentou e ficou agachado: crouchT ${r.sentou.crouchT.toFixed(2)}, olho a ${r.sentou.olho.toFixed(3)} m`);
    assert.ok(r.salto < 0.03, `a vista saltou ${(100 * r.salto).toFixed(1)} cm num quadro`);
    assert.ok(r.vel > 1.5, `andando a ${r.vel.toFixed(2)} m/s`);
  });
});
