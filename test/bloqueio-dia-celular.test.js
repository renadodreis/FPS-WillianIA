/* ================================================================
   A MADEIRA DO BLOQUEIO, DE DIA, NO CELULAR DEITADO (js/eventosdesenho.js).
   O celular desenha na razão 1 (tier `mobile`): 390 linhas para 75° de campo, e a 150 m um pixel da tela cobre
   0,59 m. As duas tábuas do cavalete têm 0,26 m: mais finas que meio pixel, e cada uma aparecia ou sumia conforme
   caía no centro de uma linha. Dirigindo até ele a 80 km/h (o carro posto na faixa a cada quadro, o resto é o jogo),
   de dia ele sumia de 240 a 140 m (0 pixels) e só se distinguia, sem voltar a sumir, de 120 m; pela silhueta
   (20 pixels), de 80 m. O esportivo na máxima (118 km/h, 1 s de reação, na física do jogo) precisa de 77 m para
   sair 3,8 m de lado e de 87 m para parar; com chuva, 91 e 102 m.
   A régua é a do test/eventos-noite: o mesmo quadro com e sem a madeira (o cavalete e as luzes dele), 20 pixels
   com 16 de diferença, ou 2 com 64. Cobrado: em toda marca de 150 a 60 m, de dia, à tarde e com chuva, em 844 × 390
   e em 667 × 375 ao meio-dia. E o evento aparece sem compilar programa nenhum, dele ou do que ele põe à vista.
   Porta do sistema (port: 0).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

const MARCAS = [150, 140, 130, 120, 110, 100, 90, 80, 70, 60];
const visto = r => r.n16 >= 20 || r.n64 >= 2;

async function subir(viewport) {
  const h = await bootGame({ port: 0, online: false, query: '?mobile=1&tier=mobile', viewport: { ...viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } });
  await h.page.waitForFunction('window.__game && window.__game.EventosVista && window.__game.EventosVista.pronto', { timeout: 120000 });
  await h.play(async () => {
    const G = window.__game, MP = window.__MP, P = MP.player, E = G.Estrada, T = MP.THREE; await G.Car.ready;
    MP.renderer.setAnimationLoop(null); P.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Passos.calar(1e9);
    for (const t = performance.now(); (!G.prewarm.stats.runs || G.prewarm.stats.queued) && performance.now() - t < 60000;) { window.QA.tick(1); await new Promise(ok => setTimeout(ok, 30)); }
    /* o primeiro evento nunca vem antes de RITMO_EVENTO.PRIMEIRO_S de jogo: o bloqueio da bancada também não (a bancada
       começa a partida sem menu, e o que chega depois, como os carros, entra na fila do aquecimento com o jogo andando) */
    const { RITMO_EVENTO } = await import('/js/eventos.js');
    for (const t = performance.now(); (G.state.gameTime < RITMO_EVENTO.PRIMEIRO_S[0] || G.prewarm.stats.queued) && performance.now() - t < 90000;) { window.QA.tick(6); await new Promise(ok => setTimeout(ok, 0)); }
    G.renderQuality.apply(G.renderQuality.ceiling);         // a resolução do celular, não a que a escala automática baixou no boot
    const semRender = MP.composer.render; delete MP.composer.render; const comRender = MP.composer.render; MP.composer.render = semRender;
    const v = G.Car.vehicles.find(q => q.cfg.name === 'ESPORTIVO GT' && !q.destruido), b = v.chassisBody, Y = new T.Vector3(0, 1, 0), gl = MP.renderer.getContext();
    const chao = (x, z) => { const y = G.heightAt(x, z); return Math.max(y, G.groundAt(x, z, y + 12)); };   // na ponte, o tabuleiro
    const poe = (s, vel) => { const q = E.pontoEm(s), x = q.x - q.tz * 1.9, z = q.z + q.tx * 1.9;
      b.position.set(x, chao(x, z) + 0.9, z); b.velocity.set(q.tx * vel, 0, q.tz * vel); b.angularVelocity.setZero(); b.quaternion.setFromAxisAngle(Y, Math.atan2(-q.tz, q.tx)); b.wakeUp(); };
    const ler = () => { const w = gl.drawingBufferWidth, hh = gl.drawingBufferHeight, a = new Uint8Array(w * hh * 4); MP.composer.render = comRender; MP.composer.render(); MP.composer.render = semRender; gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    const V = G.EventosVista, lum = (a, i) => a[i] * 0.2126 + a[i + 1] * 0.7152 + a[i + 2] * 0.0722;
    /* o cavalete é o osso com as sete peças (quatro meias tábuas e três pés, montarCavalete) */
    const cavalete = () => V.raiz.children.find(o => o.isBone && o.children.filter(c => c.isBone).length === 7);
    const madeira = () => {
      const A = ler(), A2 = ler(), cv = cavalete(), L = V.lanternas, lv = L && L.visible;
      cv.scale.setScalar(1e-6); cv.updateMatrixWorld(true); if (L) L.visible = false;
      const B = ler();
      cv.scale.setScalar(1); cv.updateMatrixWorld(true); if (L) L.visible = lv;
      let n16 = 0, n64 = 0;
      for (let k = 0; k < A.length; k += 4) {
        if (Math.max(Math.abs(A[k] - A2[k]), Math.abs(A[k + 1] - A2[k + 1]), Math.abs(A[k + 2] - A2[k + 2])) >= 4) continue;
        const dc = Math.max(Math.abs(A[k] - B[k]), Math.abs(A[k + 1] - B[k + 1]), Math.abs(A[k + 2] - B[k + 2]));
        if (Math.abs(lum(A, k) - lum(B, k)) >= 16 || dc >= 24) n16++;
        if (dc >= 64) n64++;
      }
      return { n16, n64 };
    };
    window.__D = (tod, clima, kmh, marcas) => {
      const vel = kmh / 3.6, amb = () => { G.Env.tod = tod; G.Env.weather = clima; };
      if (G.Eventos.atual) G.Eventos.recomecar();
      for (const e of G.Enemies.list) if (!e.plan && e.respawn) e.respawn();
      let s = 300;
      poe(s, 0); for (let i = 0; i < 40; i++) { amb(); window.QA.tick(1); }
      if (!G.state.driving) { P.pos.set(b.position.x + 2.2, b.position.y, b.position.z); G.tryToggleCar(); window.QA.tick(10); }
      const passo = () => { amb(); s += vel / 60; poe(s, vel); window.QA.tick(1); };
      for (let i = 0; i < 240; i++) passo();
      let ev = null;
      for (let i = 0; i < 1800 && !ev; i++) { passo(); ev = G.Eventos.comecar('bloqueio'); }
      if (!ev) return { erro: 'o bloqueio não começou' };
      ler();                                          // o primeiro desenho com o pós de verdade compila o pós, que o harness não desenha
      const programas = new Set(MP.renderer.info.programs), M = G.Eventos.cena.barreira, out = [];
      let i0 = 0;
      for (let i = 0; i < 60 * 60 && i0 < marcas.length; i++) {
        passo();
        if (!G.Eventos.atual || !M.on || M.quebrou) return { erro: 'o bloqueio acabou antes', out };
        const f = G.Eventos.volante, n = Math.hypot(f.vx, f.vz) || 1, u = ((ev.cx - P.pos.x) * f.vx + (ev.cz - P.pos.z) * f.vz) / n;
        if (u > marcas[i0]) continue;
        while (i0 < marcas.length && u <= marcas[i0]) i0++;
        out.push({ u: +u.toFixed(1), ...madeira() });
      }
      /* NENHUM programa, do evento ou não: a lataria do caminhão da vaga a 253 m (PaletteMaterial001) compilava aqui, porque
         o GLB dele chega com o jogo andando e a fila do aquecimento só andava no menu (js/prewarm.js, `drenar`) */
      const novos = MP.renderer.info.programs.filter(q => !programas.has(q)).map(q => q.name);
      G.Eventos.recomecar();
      return { out, novos };
    };
  });
  return h;
}

const casos = (nome, viewport, climas) => describe(`a madeira do bloqueio de dia, celular ${nome}`, { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h;
  before(async () => { h = await subir(viewport); });
  after(async () => { if (h) await h.close(); });
  for (const [rotulo, tod, clima] of climas) {
    it(`${rotulo}: a madeira se distingue em toda marca de 150 a 60 m, e nada compila`, async t => {
      const r = await h.play((tod, clima, m) => window.__D(tod, clima, 80, m), tod, clima, MARCAS);
      assert.ok(!r.erro, r.erro);
      t.diagnostic(r.out.map(q => `${q.u} m: ${q.n16}/${q.n64}`).join(' · '));
      assert.equal(r.out.length, MARCAS.length, 'nem toda marca foi medida');
      assert.deepEqual(r.novos, [], `programa(s) compilado(s) com o bloqueio na tela: ${r.novos.join(', ')}`);
      const cegas = r.out.filter(q => !visto(q));
      assert.deepEqual(cegas, [], `a madeira não se distingue a ${cegas.map(q => q.u).join(', ')} m (pede 20 pixels com 16 de diferença, ou 2 com 64)`);
    });
  }
});

casos('844 × 390', { width: 844, height: 390 }, [['ao meio-dia', 0.5, 'limpo'], ['à tarde', 0.74, 'limpo'], ['com chuva', 0.5, 'chuva']]);
casos('667 × 375', { width: 667, height: 375 }, [['ao meio-dia', 0.5, 'limpo']]);
