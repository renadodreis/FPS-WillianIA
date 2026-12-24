/* ================================================================
   QA — MIROU NO CORPO, ACERTOU. Gatilho de verdade, inimigo de verdade, e uma
   mão que TREME.

   O DEFEITO (relato do dono): "quando mira a bala não acerta os adversários".
   Todo teste de mira desta base media 0 m porque a mão emulada fica imóvel.
   Aqui o controle treme como uma mão no ar (0,21/0,24/0,21° de desvio médio
   absoluto, 4 a 12 Hz: Batmaz & Stuerzlinger) e o dedo que aperta o levanta
   0,65° (Wolf et al., CHI 2020).

   A MEDIDA: de cada tiro, a bala registrada como acerto (o `damage` do alvo)
   e, à parte, se a reta dela passa pela MALHA desenhada. A mão é apontada para
   o peito antes de tremer; o teste não corrige nada depois.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');
const { instalarMaos } = require('./helpers/maosxr');
const { instalarCorpo } = require('./helpers/corpo-pagina');

/* roda DENTRO da página */
function instalarAlvos() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, V = window.__V, D = window.__D = {};
  const E = G.Enemies.list, sold = E.find(e => !e.heavy && (e.suit || e.guard || (e.plan && e.plan.army))) || E[0];
  D.alvos = { esqueleto: G.Skeletons.list[0], soldado: sold, zumbi: G.Night.list.find(c => !c.ghost), robo: E.find(e => e !== sold && !e.suit && !e.heavy) };
  /* descampado plano, sem obstáculo — e com a reta LIVRE pela regra do próprio
     jogo: só pelo relevo, os 25 m caíam atrás de uma parede e nada contava */
  const livre = (x, z, y0) => [0.5, 1.2, 1.7].every(h => {
    const o = new T.Vector3(x, y0 + 1.5, z), d = new T.Vector3(x, G.groundAt(x, z - 53, 999) + h, z - 53).sub(o), L = d.length();
    return !(MP.rayBlockedAt(o, d.normalize(), L) < L);
  });
  let melhor = null;
  for (let x = -300; x <= 300; x += 20) for (let z = -300; z <= 300; z += 20) {
    let s = 0; const y0 = G.heightAt(x, z); if (y0 < 2) continue;
    for (let d = 2; d <= 54; d += 4) { s = Math.max(s, Math.abs(G.heightAt(x, z - d) - y0)); if (G.obstaclesNear(x, z - d).length) s += 0.6; }
    if ((!melhor || s < melhor.s) && livre(x, z, y0)) melhor = { x, z, s };
  }
  D.lugar = melhor;
  D.pega = (nome, dist) => {
    const a = D.a = D.alvos[nome]; D.dist = dist; D.vx = D.x = 0; D.acertos = [];
    for (const o of Object.values(D.alvos)) if (o && o !== a) o.group.position.y = -200;
    a.hp = a.maxHp = 1e9; a.damage = (d, p) => { D.acertos.push(p.clone()); return false; };
  };
  D.poe = () => {
    const a = D.a; if (!a) return;
    const x = D.lugar.x + D.x, z = D.lugar.z - D.dist;
    a.group.scale.y = 1;      // de dia, em solo, o zumbi derrete (js/night.js): o alvo murchava no meio do caso
    a.alive = true; a.group.visible = true; a.group.position.set(x, G.groundAt(x, z, 999), z); a.group.updateMatrixWorld(true);
  };
  D.peito = () => D.a.group.position.clone().add(new T.Vector3(0, 1.2, 0));
  window.__BR_shotMiss = (o, e) => { D.fim = e.clone(); };
  const F = [4.3, 5.9, 7.4, 9.1, 11.3], fase = [0, 1, 2].map(() => F.map(() => 0));
  D.novaFase = () => fase.forEach(f => f.forEach((_, i) => { f[i] = Math.random() * 6.283; }));
  const treme = (e, t) => F.reduce((s, f, i) => s + Math.sin(6.283 * f * t + fase[e][i]), 0) * Math.sqrt(2 / F.length) * [0.21, 0.24, 0.21][e] / 0.798 * Math.PI / 180;
  D.base = new T.Quaternion(); D.dedo = 0;
  D.mao = () => {
    const t = performance.now() / 1000, k = D.treme ? 1 : 0;
    const q = D.base.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(k * treme(0, t) + D.dedo, k * treme(1, t), k * treme(2, t), 'YXZ')));
    window.__xrEmulado.controllers.right.quaternion.set(q.x, q.y, q.z, q.w);
  };
  setInterval(() => {
    const n = performance.now();
    if (D.a && D.vx) { D.x += D.vx * (n - D.tp) / 1000; if (Math.abs(D.x) > 1.6) D.vx = -Math.sign(D.x) * Math.abs(D.vx); }
    D.tp = n; D.poe(); if (D.vivo) D.mao();
  }, 4);
  // a IA e o vento não tiram o alvo do lugar entre o relógio de cima e o quadro
  const desenha = MP.renderer.render; MP.renderer.render = function (...a) { D.poe(); return desenha.apply(this, a); };
  const raio = new T.Raycaster();
  D.noDesenho = (o, d) => {
    const ms = window.__malhasDoCorpo(D.a);
    raio.set(o, d); raio.near = 0; raio.far = 200;
    return raio.intersectObjects(ms, false).length > 0;
  };
  D.aponta = async () => {      // a mão firme leva a linha de mira ao peito
    D.treme = false; D.dedo = 0;
    for (let i = 0; i < 16; i++) {
      const m = G.mira(), o = new T.Vector3(...m.origem), d = new T.Vector3(...m.direcao), w = D.peito().sub(o).normalize();
      const rig = G.XR.rig.getWorldQuaternion(new T.Quaternion());
      D.base.premultiply(new T.Quaternion().setFromUnitVectors(d, w).premultiply(rig.clone().invert()).multiply(rig)).normalize();
      D.mao(); await V.quadros(2);
      if (d.angleTo(w) < 4e-4) break;
    }
    D.treme = true;
  };
  D.rodada = async ({ arma, modo, alvo, dist, vx = 0, n }) => {
    if (!D.alvos[alvo]) return null;
    D.vivo = false; if (G.gunIndex !== arma || !D.pronto) { await V.descanso(); await V.arma(arma); D.pronto = true; }
    D.pega(alvo, dist); D.poe();
    MP.player.pos.set(D.lugar.x, G.groundAt(D.lugar.x, D.lugar.z, 999), D.lugar.z); MP.player.vel.set(0, 0, 0);
    D.base.identity(); D.treme = false; D.vivo = true; D.mao(); await V.quadros(2);
    V.por('right', V.dePe([0.17, -0.36, -0.38]));
    window.__A.botao('right', 'squeeze', modo === 'botao' ? 1 : 0); await V.esp(350);
    if (modo === 'olho') for (let k = 0; k < 14; k++) {
      const g = G.gun, s = G.WeaponRig.activeSight(g); g.group.updateWorldMatrix(true, false);
      const e = new T.Vector3(...s.eye).applyMatrix4(g.group.matrixWorld);
      V.por('right', V.mundo('right').add(V.olho('direito').add(new T.Vector3(0, 0, -0.24)).sub(e).multiplyScalar(0.6))); await V.quadros(2);
    }
    await D.aponta(); D.vx = vx;
    const tiros = [];
    for (let guarda = 0; tiros.length < n && guarda < n * 2; guarda++) {
      const g = G.gun; g.mag = g.magSize; g.reserve = 90; g.reloading = false; D.novaFase(); D.dedo = 0;
      if (vx) await D.aponta(); else await V.esp(300);
      for (const t0 = performance.now(); performance.now() - t0 < 120;) { D.dedo = 0.0114 * (performance.now() - t0) / 120; await V.esp(6); }
      D.acertos.length = 0; D.fim = null;
      let m = g.mag; window.__A.botao('right', 'trigger', 1);
      for (let k = 0; k < (g.auto ? 3 : 1) && tiros.length < n; k++) {
        for (let w = 0; w < 200 && g.mag === m; w++) await V.esp(3);
        if (g.mag === m) break;
        m = g.mag;
        const o = new T.Vector3(...G.origemDoTiro()), d = new T.Vector3(...G.direcaoDoTiro()), fim = D.acertos[0] || D.fim;
        const mi = new T.Vector3(...G.miraDoTiro().direcao), c = D.peito().sub(o).normalize();
        tiros.push({ erro: mi.angleTo(c) * 57.3, acertou: D.acertos.length > 0, passou: D.noDesenho(o, fim ? fim.clone().sub(o).normalize() : d) });
        D.acertos.length = 0; D.fim = null;
      }
      window.__A.botao('right', 'trigger', 0); await V.esp(450);
    }
    D.vivo = false; window.__A.botao('right', 'squeeze', 0);
    return tiros;
  };
}
module.exports = { instalarAlvos };

if (require.main === module || process.env.NODE_TEST_CONTEXT) describe('em VR, mirou no corpo, acertou', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 28423, online: false });
    await h.play(instalarMaos);
    await new Promise(r => setTimeout(r, 4000));      // os modelos dos bichos chegam
    assert.equal(await h.play(() => !!window.__BR_active || !!window.__MP_active), false, 'pré-condição: modo solo');
    await h.play(instalarCorpo);
    await h.play(instalarAlvos);
  });
  after(async () => { if (h) await h.close(); });

  /* [arma, modo, alvo, distância, m/s de lado, tiros, mínimo de acertos]
     A 25 m são 27 tiros: com 9, um só a mais fora reprovava quem acerta 96 %
     (43 de 45 medidos) uma vez em vinte. O mínimo é o mesmo. */
  const CASOS = [
    [0, 'botao', 'esqueleto', 25, 0, 27, 0.85], [0, 'botao', 'soldado', 25, 0, 27, 0.85],
    [0, 'quadril', 'esqueleto', 10, 0, 9, 0.85], [0, 'quadril', 'zumbi', 25, 0, 18, 0.7],
    [1, 'botao', 'esqueleto', 10, 0, 4, 1], [1, 'quadril', 'soldado', 10, 0, 4, 1],
  ];
  for (const [arma, modo, alvo, dist, vx, n, min] of CASOS)
    it(`arma ${arma}, ${modo}, ${alvo} a ${dist} m: ≥ ${min * 100} % dos tiros acertam`, async () => {
      const r = await h.play(o => window.__D.rodada(o), { arma, modo, alvo, dist, vx, n });
      assert.ok(r && r.length >= n * 0.6, `só ${r && r.length} tiros saíram: nada foi medido`);
      const ac = r.filter(t => t.acertou).length, pas = r.filter(t => t.passou).length, orfaos = r.filter(t => t.passou && !t.acertou).length;
      const erro = r.reduce((s, t) => s + t.erro, 0) / r.length;
      console.log(`      ${ac}/${r.length} acertos · ${pas} passaram pelo desenho · ${orfaos} passaram e NÃO contaram · mira a ${erro.toFixed(2)}° do peito`);
      assert.ok(erro > 0.02, 'a mão não tremeu: o caso não exercita o defeito');
      assert.ok(ac / r.length >= min, `${ac} de ${r.length} tiros acertaram`);
      assert.ok(pas >= n * 0.5, `só ${pas} balas passaram pelo corpo desenhado: a âncora não está medindo`);
      assert.ok(orfaos <= Math.ceil(r.length * 0.1), `${orfaos} balas atravessaram o corpo desenhado sem contar`);
    });
  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
