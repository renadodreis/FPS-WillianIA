/* O CORPO TEM PESO, e a cabeça é do jogador: o pé que pisa não patina, e o pouso
   dobra o joelho sem mexer a vista (js/fpbody.js, `passadaXR`). */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame, CHROME } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const DE_PE = 1.65;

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
            olho: v().setFromMatrixPosition(G.camera.matrixWorld).y, chao: MP.player.pos.y, x: MP.player.pos.x, z: MP.player.pos.z, pede: Math.hypot(MP.player.vel.x, MP.player.vel.z), noChao: MP.player.onGround }); }
        return s; };
      await L.ficar(ms, y, re); r.render = orig; return out;
    },
  };
  /* CAMPO ABERTO: disco de 14 m sem tronco, pedra, parede, veículo nem água, o mais plano do
     mapa. Correndo são ~11 m, e onde a pessoa nasce muda com o mapa: raspando numa árvore ou
     descendo uma encosta, o caso media o terreno e não o passo. */
  L.campo = () => {
    const R = 14, lim = MP.CFG.WORLD_SIZE * 0.42, pts = [];
    for (let x = -R; x <= R; x += 2) for (let z = -R; z <= R; z += 2) if (x * x + z * z <= R * R) pts.push([x, z]);
    let melhor = null;
    for (let cx = -lim; cx < lim; cx += 16) for (let cz = -lim; cz < lim; cz += 16) {
      const c = MP.heightAt(cx, cz); if (c < 2.5) continue;
      if (G.Car.vehicles.some(o => Math.hypot(o.group.position.x - cx, o.group.position.z - cz) < R + 5)) continue;
      let desnivel = 0;
      const livre = pts.every(([dx, dz]) => {
        const x = cx + dx, z = cz + dz, y = MP.heightAt(x, z);
        desnivel = Math.max(desnivel, Math.abs(y - c));
        if (desnivel > (melhor ? melhor.desnivel : 1.5) || Math.abs(G.groundAt(x, z, y + 0.5) - y) > 0.01) return false;
        if (G.obstaclesNear(x, z).some(o => o.corpo !== false && Math.hypot(o.x - x, o.z - z) < o.r + 2)) return false;
        const p = new T.Vector3(x, y, z); G.Structures.collide(p, 1.5, 1.7);
        return Math.hypot(p.x - x, p.z - z) < 1e-6;
      });
      if (livre) melhor = { x: cx, y: c, z: cz, desnivel };
    }
    return melhor;
  };
  L.y = undefined;
}

describe('passo e pouso em VR', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 4197 });
    await h.play(instalar);
    const campo = await h.play(async y => { const L = window.__L; L.aberto = L.campo(); await L.ficar(1500, y); return L.aberto; }, DE_PE);
    console.log('[campo]', JSON.stringify(campo));
    assert.ok(campo, 'nenhum campo aberto no mapa');
  }, { timeout: 180000 });
  after(async () => { if (h) await h.close(); });

  /* de lado é onde o passo antigo mais aparecia: a perna ia para a frente e o corpo não */
  /* encostado no limite do mapa, em diagonal, metade do que se pede não anda: é onde o
     pé que seguia a velocidade pedida, e não o chão andado, deslizava */
  for (const [nome, x, z, min] of [['andando', 0, -0.88, 1.2], ['de lado', 0.88, 0, 1.2], ['correndo', 0, -1, 3], ['raspando', NaN, NaN, 0.9]]) {
    it(`${nome}, o pé que pisa fica parado no mundo`, async () => {
      const q = await h.play(async (x, z) => {
        const A = window.__A, L = window.__L, G = window.__game, MP = window.__MP;
        const aoCampo = async () => { MP.player.pos.set(L.aberto.x, L.aberto.y, L.aberto.z); MP.player.vel.set(0, 0, 0); await L.ficar(500); };
        await aoCampo();
        if (x === null) {
          const lim = MP.CFG.WORLD_SIZE * 0.49, y = G.yawDaVista(), k = 0.88 * Math.SQRT1_2;
          let pz = 0; while (MP.heightAt(lim, pz) < 2.5 && pz < 300) pz += 10;
          MP.player.pos.set(lim, MP.heightAt(lim, pz) + 0.1, pz);
          x = k * (Math.cos(y) - Math.sin(y)); z = k * (Math.sin(y) + Math.cos(y));      // rumo (+X, +Z) do mundo
        }
        A.stick('left', x, z); await L.ficar(900); const o = await L.quadros(1800); A.stick('left', 0, 0);
        await aoCampo(); return o;
      }, Number.isFinite(x) ? x : null, Number.isFinite(z) ? z : null);
      /* só vale o pé que está no chão a janela inteira: correndo há voo entre um passo e outro */
      let n = 0, vel = 0, pede = 0, patina = 0, pisou = 0;
      const chao = { l: Math.min(...q.map(s => s.l[1] - s.chao)), r: Math.min(...q.map(s => s.r[1] - s.chao)) };
      for (let i = 4; i < q.length; i++) {
        const a = q[i - 4], b = q[i], dt = (b.t - a.t) / 1000;
        vel += Math.hypot(b.x - a.x, b.z - a.z) / dt; pede += b.pede; n++;
        for (const k of ['l', 'r']) {
          if (!q.slice(i - 4, i + 1).every(s => s[k][1] - s.chao - chao[k] < 0.02)) continue;
          patina += Math.hypot(b[k][0] - a[k][0], b[k][2] - a[k][2]) / dt; pisou++;
        }
      }
      const corpo = vel / n, pe = patina / pisou, rende = vel / pede;
      console.log(`[passo] ${nome}: corpo a ${corpo.toFixed(2)} m/s (${(100 * rende).toFixed(0)} % do pedido), pé no chão a ${pe.toFixed(2)} m/s, ${pisou} de ${2 * n} janelas`);
      assert.ok(n > 40 && corpo > min, `amostra ruim: ${n} janelas a ${corpo.toFixed(2)} m/s`);
      /* em campo aberto anda o que pediu; raspando, não — senão o caso não é o que o nome diz */
      if (nome === 'raspando') assert.ok(rende < 0.85, `não raspou: andou ${(100 * rende).toFixed(0)} % do pedido`);
      else assert.ok(rende > 0.93, `algo segurou o corpo: andou ${(100 * rende).toFixed(0)} % do pedido`);
      assert.ok(pisou > n * 0.15, `quase não pisa: ${pisou} de ${2 * n}`);
      assert.ok(pe / corpo < 0.1, `o pé no chão patina a ${(100 * pe / corpo).toFixed(0)} % da velocidade do corpo`);
    });
  }

  it('pulo e pouso: o corpo cede, a cabeça não', async () => {
    const q = await h.play(async () => { const A = window.__A, L = window.__L; const tato = window.__game.XRTato, orig = tato.emitir; window.__pousos = []; tato.emitir = (e, c) => { if (e === 'pouso') window.__pousos.push(c.velocidade); return orig(e, c); };
      const p = L.quadros(1800); await A.espera(150); A.botao('right', 'a-button', 1); await A.espera(120); A.botao('right', 'a-button', 0); const q = await p; tato.emitir = orig; return q; });
    const pousos = await h.play(() => window.__pousos);
    const i = q.findIndex((s, k) => k > 0 && s.noChao && !q[k - 1].noChao);
    assert.ok(i > 0, 'não pulou');
    assert.ok(pousos.length === 1 && pousos[0] > 5, `as mãos sentem o pouso uma vez: ${JSON.stringify(pousos)}`);
    const antes = q[0].olho - q[0].corpo, depois = q.slice(i, i + 12);
    const cede = Math.max(...depois.map(s => (s.olho - s.corpo) - antes)), olho = depois.map(s => s.olho - s.chao);
    console.log(`[pouso] corpo cedeu ${(cede * 100).toFixed(1)} cm, cabeça ${(100 * (Math.max(...olho) - Math.min(...olho))).toFixed(1)} cm`);
    assert.ok(cede > 0.015 && cede <= 0.055, `o corpo cedeu ${(cede * 100).toFixed(1)} cm no pouso`);
    assert.ok(Math.max(...olho) - Math.min(...olho) < 0.02, `a cabeça andou ${(100 * (Math.max(...olho) - Math.min(...olho))).toFixed(1)} cm no pouso`);
  });
});
