/* ================================================================
   O PISCA-ALERTA DE QUEM PARA NA FAIXA, DE DIA, NO CELULAR DEITADO (js/car.js, js/lanternas.js).
   Medido antes, nesta régua e neste trecho: o caminhão militar parado, no fim da tarde (0,74), só se distinguia a
   133 m (a 155 e 178 m, não); o buggy em 667 × 375 ao meio-dia, a 155 m (a 178 m, 3 pixels). O esportivo na máxima precisa de 87 m para
   parar (102 m com chuva, test/bloqueio-dia-celular). Ao meio-dia em 844 × 390 o caminhão e o esportivo já passavam a
   régua a 178 m sem luz nenhuma (de 2 a 7 pixels): esses dois casos dizem que a luz não apaga o que já se via.
   Quem o trânsito parou ou largou na pista acende as duas setas juntas (test/transito diz quem acende e quem não), e de
   dia o ponto da lanterna aparece onde a lente tem menos de um pixel.
   Dirigindo até ele a 80 km/h (o carro do jogador posto na faixa a cada quadro, o resto é o jogo), com a luz ACESA
   (a fase do relé: metade do tempo ela está apagada, e apagado vale o carro sozinho): a régua do test/eventos-noite,
   o mesmo quadro com e sem o carro parado (a lataria e os pontos dele), 20 pixels com 16 de diferença, ou 2 com 64,
   em toda marca de 200 a 60 m. E de perto, onde o disco na lataria já se vê, o ponto não acende: nenhum comando a mais.
   Porta do sistema (port: 0).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

const MARCAS = [200, 180, 160, 140, 120, 100, 80, 60, 20];
const visto = r => r.n16 >= 20 || r.n64 >= 2;

async function subir(viewport) {
  const h = await bootGame({ port: 0, online: false, query: '?mobile=1&tier=mobile', viewport: { ...viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } });
  await h.play(async () => {
    const G = window.__game, MP = window.__MP, P = MP.player, E = G.Estrada, T = MP.THREE; await G.Car.ready;
    MP.renderer.setAnimationLoop(null); P.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Passos.calar(1e9);
    for (const t = performance.now(); (G.state.gameTime < 12 || G.prewarm.stats.queued) && performance.now() - t < 60000;) { window.QA.tick(6); await new Promise(ok => setTimeout(ok, 0)); }
    G.renderQuality.apply(G.renderQuality.ceiling);         // a resolução do celular, não a que a escala automática baixou no boot
    const semRender = MP.composer.render; delete MP.composer.render; const comRender = MP.composer.render; MP.composer.render = semRender;
    const gl = MP.renderer.getContext(), Y = new T.Vector3(0, 1, 0), L = G.Car.lanternas;
    const chao = (x, z) => { const y = G.heightAt(x, z); return Math.max(y, G.groundAt(x, z, y + 12)); };
    const poe = (v, s, vel) => { const q = E.pontoEm(s), x = q.x - q.tz * 1.9, z = q.z + q.tx * 1.9, b = v.chassisBody;
      G.Car.wake(v); b.position.set(x, chao(x, z) + 0.9, z); b.velocity.set(q.tx * vel, 0, q.tz * vel); b.angularVelocity.setZero(); b.quaternion.setFromAxisAngle(Y, Math.atan2(-q.tz, q.tx)); };
    const ler = () => { const w = gl.drawingBufferWidth, hh = gl.drawingBufferHeight, a = new Uint8Array(w * hh * 4); MP.composer.render = comRender; MP.composer.render(); MP.composer.render = semRender; gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    const lum = (a, i) => a[i] * 0.2126 + a[i + 1] * 0.7152 + a[i + 2] * 0.0722;
    /* sem o carro parado: a lataria e os pontos que estão nele (os de outro carro aceso ficam) */
    const medir = alvo => {
      const A = ler(), A2 = ler(), at = L.geometry.attributes, n = L.geometry.drawRange.count, o = alvo.group.position, guarda = [];
      for (let i = 0; i < n; i++) if (Math.hypot(at.position.getX(i) - o.x, at.position.getZ(i) - o.z) < 4) { guarda.push([i, at.color.getX(i), at.color.getY(i), at.color.getZ(i)]); at.color.setXYZ(i, 0, 0, 0); }
      at.color.needsUpdate = true; alvo.group.visible = false;
      const B = ler();
      alvo.group.visible = true; for (const [i, x, y, z] of guarda) at.color.setXYZ(i, x, y, z); at.color.needsUpdate = true;
      let n16 = 0, n64 = 0;
      for (let k = 0; k < A.length; k += 4) {
        if (Math.max(Math.abs(A[k] - A2[k]), Math.abs(A[k + 1] - A2[k + 1]), Math.abs(A[k + 2] - A2[k + 2])) >= 4) continue;
        const dc = Math.max(Math.abs(A[k] - B[k]), Math.abs(A[k + 1] - B[k + 1]), Math.abs(A[k + 2] - B[k + 2]));
        if (Math.abs(lum(A, k) - lum(B, k)) >= 16 || dc >= 24) n16++;
        if (dc >= 64) n64++;
      }
      return { n16, n64, pontos: guarda.length };
    };
    /* o trecho mais reto da volta com 360 m abertos à frente: sem relevo entre o olho e o carro, fora das paradas e das pontes */
    let s0 = null, melhor = Infinity;
    for (let s = 50; s < E.comprimento; s += 25) {   // a volta é fechada: pontoEm dá a volta
      const p = E.pontoEm(s); let pior = 0, livre = true;
      for (const d of [30, 80, 140, 200, 260, 330]) {
        const q = E.pontoEm(s + d); pior = Math.max(pior, Math.abs((q.x - p.x) * -p.tz + (q.z - p.z) * p.tx));
        const ay = G.heightAt(p.x, p.z) + 1.6, by = G.heightAt(q.x, q.z) + 0.7;
        for (let k = 1; k < 30 && livre; k++) { const x = p.x + (q.x - p.x) * k / 30, z = p.z + (q.z - p.z) * k / 30; if (G.heightAt(x, z) > ay + (by - ay) * k / 30 - 0.15) livre = false; }
      }
      if (livre && pior < melhor && !E.naParada(p.x, p.z, 60) && [0, 50, 100, 150, 200, 250, 300, 350].every(d => { const q = E.pontoEm(s + d), e = E.em(q.x, q.z); return e && !e.vao; })) { melhor = pior; s0 = s; }
    }
    window.__AL = (nome, tod, clima, kmh, marcas) => {
      if (s0 === null) return { erro: 'nenhum trecho reto e aberto' };
      const eu = G.Car.vehicles.find(q => q.cfg.name === 'ESPORTIVO GT' && !q.destruido), alvo = G.Car.vehicles.find(q => q.cfg.name === nome && q !== eu && !q.destruido);
      const amb = () => { G.Env.tod = tod; G.Env.weather = clima; }, vel = kmh / 3.6, sT = s0 + 340;
      let s = s0;
      poe(eu, s, 0); for (let i = 0; i < 30; i++) { amb(); window.QA.tick(1); }
      if (!G.state.driving || G.Car.atual !== eu) { if (G.state.driving) { G.tryToggleCar(); window.QA.tick(5); } poe(eu, s, 0); window.QA.tick(2); P.pos.set(eu.chassisBody.position.x + 2.2, eu.chassisBody.position.y, eu.chassisBody.position.z); G.tryToggleCar(); window.QA.tick(10); }
      if (G.Car.atual !== eu || !G.state.driving) return { erro: 'não entrou no esportivo' };
      alvo.alerta = true; while (G.Car.prepararLentes(alvo));
      const passo = () => { amb(); s += vel / 60; poe(eu, s, vel); poe(alvo, sT, 0); window.QA.tick(1); };
      for (let i = 0; i < 180; i++) passo();
      const out = []; let i0 = 0;
      for (let i = 0; i < 60 * 30 && i0 < marcas.length; i++) {
        passo();
        const u = sT - s;
        if (u > marcas[i0]) continue;
        while (i0 < marcas.length && u <= marcas[i0]) i0++;
        /* o quadro sai na fase do relé: acesa, e depois apagada (o disco na lataria é dela) */
        for (let k = 0; k < 60 && !alvo.lentes.seta[0].visible; k++) passo();
        const on = medir(alvo);
        for (let k = 0; k < 60 && alvo.lentes.seta[0].visible; k++) passo();
        const off = medir(alvo);
        out.push({ u: +(sT - s).toFixed(0), on, off });
      }
      alvo.alerta = false; poe(alvo, sT + 900, 0); window.QA.tick(2);
      return { out, s0, melhor: +melhor.toFixed(2) };
    };
  });
  return h;
}

const casos = (nome, viewport, lista) => describe(`o pisca-alerta de quem para na faixa, de dia, celular ${nome}`, { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h;
  before(async () => { h = await subir(viewport); });
  after(async () => { if (h) await h.close(); });
  for (const [rotulo, veiculo, tod, clima] of lista) {
    it(`${veiculo} ${rotulo}: aceso, se distingue em toda marca de 200 a 60 m, e de perto não acende o ponto`, async t => {
      const r = await h.play((n, tod, clima, m) => window.__AL(n, tod, clima, 80, m), veiculo, tod, clima, MARCAS);
      assert.ok(!r.erro, r.erro);
      t.diagnostic(`trecho em ${r.s0} (${r.melhor} m de lado)`); t.diagnostic(r.out.map(q => `${q.u} m: ${q.on.n16}/${q.on.n64} (${q.on.pontos} pontos), apagada ${q.off.n16}/${q.off.n64}`).join(' · '));
      assert.equal(r.out.length, MARCAS.length, 'nem toda marca foi medida');
      const longe = r.out.filter(q => q.u > 40), cegas = longe.filter(q => !visto(q.on));
      assert.deepEqual(cegas.map(q => q.u), [], `o ${veiculo} parado não se distingue, com a luz acesa, a ${cegas.map(q => q.u).join(', ')} m`);
      /* de dia: à tarde a noite já acende as lanternas todas, e a do alerta com elas */
      const perto = r.out.filter(q => q.u <= 40);
      if (tod === 0.5) assert.ok(perto.length && perto.every(q => q.on.pontos === 0), `de perto o ponto acendeu: ${JSON.stringify(perto)}`);
    });
  }
});

casos('844 × 390', { width: 844, height: 390 }, [['ao meio-dia', 'CAMINHÃO MILITAR', 0.5, 'limpo'], ['à tarde', 'CAMINHÃO MILITAR', 0.74, 'limpo'], ['ao meio-dia', 'ESPORTIVO GT', 0.5, 'limpo']]);
casos('667 × 375', { width: 667, height: 375 }, [['ao meio-dia', 'BUGGY', 0.5, 'limpo']]);
