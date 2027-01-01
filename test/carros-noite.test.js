/* ================================================================
   OS CARROS ACESOS, DE NOITE, VISTOS DE LONGE (js/lanternas.js, `acenderDeLonge` em js/car.js).
   O disco aceso na lataria tem 10 cm: a 60 m já não se via luz nenhuma no carro do trânsito, e o caminhão visto de trás
   a 160 m eram 2 pixels (de dia, 27). Mede-se a TELA: o mesmo quadro com e sem as luzes do carro, numa reta da estrada
   escolhida pelo relevo; a cor diz qual.
   VERMELHOS: sem os pontos (0 a 2 pixels a 110 m); o rumo trocado; o freio com a força da lanterna; a seta sem ponto; acesos de
   dia; o recuo fixo na fundura (a luz atravessa a parede). Tirar o material do aquecimento NÃO fica vermelho: o programa é o
   das lanternas dos eventos, que o menu já prepara.
   Porta do sistema (port: 0).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('os carros acesos, de noite', { skip: !CHROME && 'Chrome não encontrado', timeout: 180000 }, () => {
  let h;
  const mede = o => h.play(o => window.__mede(o), o);
  before(async () => {
    h = await bootGame({ port: 0, online: false, viewport: { width: 1280, height: 720 } });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, P = MP.player, E = G.Estrada, R = MP.renderer, gl = R.getContext();
      await G.Car.ready; R.setAnimationLoop(null); P.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null; G.Passos.calar(1e9);
      for (const t = performance.now(); (!G.prewarm.stats.runs || G.prewarm.stats.queued) && performance.now() - t < 60000;) { window.QA.tick(1); await new Promise(ok => setTimeout(ok, 30)); }
      const semRender = MP.composer.render; delete MP.composer.render; const comRender = MP.composer.render; MP.composer.render = semRender;
      const ler = () => { const w = gl.drawingBufferWidth, a = new Uint8Array(w * gl.drawingBufferHeight * 4); MP.composer.render = comRender; MP.composer.render(); MP.composer.render = semRender; gl.readPixels(0, 0, w, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
      const V = G.Car.vehicles, eu = V.find(v => v.cfg.name === 'BUGGY'), Y = new T.Vector3(0, 1, 0), lado = E.pontoEm(0) && 1.9;
      /* a reta: 220 m de pista sem curva e sem lombada entre o olho e o carro */
      let s0 = null, menor = 2;
      for (let s = 50; s < 4000; s += 25) {
        const p = E.pontoEm(s), q = E.pontoEm(s + 220), y = G.heightAt(p.x, p.z) + 1.6, yq = G.heightAt(q.x, q.z) + 0.5; let pior = 0, livre = true;
        for (let k = 1; k < 20; k++) { const f = k / 20, m = E.pontoEm(s + 220 * f); pior = Math.max(pior, Math.abs((m.x - p.x) * -p.tz + (m.z - p.z) * p.tx)); if (G.heightAt(p.x + (q.x - p.x) * f, p.z + (q.z - p.z) * f) > y + (yq - y) * f - 0.2) livre = false; }
        if (livre && pior < menor) { menor = pior; s0 = s; }
      }
      const poe = (v, s, dir) => { const q = E.pontoEm(s), tx = q.tx * dir, tz = q.tz * dir, x = q.x - q.tz * lado, z = q.z + q.tx * lado, b = v.chassisBody; b.position.set(x, G.heightAt(x, z) + 0.9, z); b.velocity.setZero(); b.angularVelocity.setZero(); b.quaternion.setFromAxisAngle(Y, Math.atan2(-tz, tx)); b.wakeUp(); };
      window.__mede = ({ nome, d, costas = true, tod = 0, freio = false, seta = 0, muro = false }) => {
        if (s0 == null) return { erro: 'nenhuma reta' };
        const v = V.find(q => q.cfg.name === nome && q !== eu), i = V.indexOf(v), fixa = () => { G.Env.tod = tod; G.Env.weather = 'limpo'; poe(eu, s0, 1); poe(v, s0 + d, costas ? 1 : -1); };
        poe(eu, s0, 1); window.QA.tick(2);
        if (!G.state.driving) { P.pos.set(eu.chassisBody.position.x + 2, eu.chassisBody.position.y, eu.chassisBody.position.z); G.tryToggleCar(); window.QA.tick(20); }
        G.Transito.ocupados.add(i);                        // é por aqui que o jogo sabe que há alguém ao volante
        for (let k = 0; k < 30; k++) { fixa(); window.QA.tick(1); }
        const programas = new Set(R.info.programs), olho = MP.camera.position, luz = () => G.Car.farol(null, G.Env.nightK, olho), L = G.Car.lanternas, r = { dirige: G.state.driving, acesas: L.visible, outro: !!v.outro };
        let m = null;
        if (muro) { const p = v.group.position, n = Math.hypot(p.x - olho.x, p.z - olho.z), f = (n - 8) / n; m = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshBasicMaterial({ color: 0, side: T.DoubleSide, fog: false })); m.position.set(olho.x + (p.x - olho.x) * f, olho.y, olho.z + (p.z - olho.z) * f); m.lookAt(olho); MP.scene.add(m); m.updateMatrixWorld(true); }
        const cmd = v.din.cmd, antes = { freio: cmd.freio, mao: cmd.mao };
        v.piloto = {}; cmd.freio = freio ? 1 : 0; cmd.mao = false; v.seta = seta;
        for (const t = performance.now(); performance.now() - t < 2000;) { G.state.gameTime += 1 / 60; luz(); if (!seta || v.lentes.seta.some(x => x.visible)) break; }   // a seta pisca pelo relógio do jogo: anda até o lado aceso
        const A = ler();
        /* apaga só as luzes deste carro: o facho no asfalto fica igual nos dois quadros */
        for (const x of [v.lentes.frente, v.lentes.tras, ...v.lentes.seta]) x.visible = false;
        { const g = L.geometry, pos = g.attributes.position, cor = g.attributes.color, c = v.group.position; for (let k = 0; k < g.drawRange.count; k++) if (Math.hypot(pos.getX(k) - c.x, pos.getZ(k) - c.z) < 4) cor.setXYZ(k, 0, 0, 0); cor.clearUpdateRanges(); cor.needsUpdate = true; }
        const B = ler();
        v.seta = 0; v.piloto = null; Object.assign(cmd, antes); if (m) MP.scene.remove(m); G.Transito.ocupados.delete(i);
        const s = { px: 0, r: 0, g: 0, b: 0 }; for (let k = 0; k < A.length; k += 4) { const q = [0, 1, 2].map(c => A[k + c] - B[k + c]); if (Math.max(...q) >= 24) { s.px++; s.r += q[0]; s.g += q[1]; s.b += q[2]; } }
        return { ...r, ...s, novos: R.info.programs.filter(q => !programas.has(q) && /lanternas/.test(q.name)).length };
      };
      window.__mede({ nome: 'ESPORTIVO GT', d: 60 });        // o primeiro desenho com o pós de verdade compila o pós, que o harness não desenha
    });
  });
  after(async () => { if (h) await h.close(); });

  for (const nome of ['ESPORTIVO GT', 'CAMINHÃO MILITAR']) for (const d of [110, 200]) it(`${nome} a ${d} m: lanterna vermelha por trás, farol claro pela frente`, async t => {
    const tras = await mede({ nome, d }), frente = await mede({ nome, d, costas: false });
    t.diagnostic(JSON.stringify({ tras, frente }));
    assert.ok(!tras.erro && tras.dirige && tras.outro, `cenário: ${JSON.stringify(tras)}`);
    assert.ok(tras.px >= 4 && tras.r > 2 * tras.g, `por trás: ${JSON.stringify(tras)}`);
    assert.ok(frente.px >= 4 && frente.g > 0.6 * frente.r, `pela frente: ${JSON.stringify(frente)}`);
    assert.equal(tras.novos + frente.novos, 0, 'programa das lanternas compilado no meio do jogo');
  });

  it('freando, a luz de trás é mais forte que a lanterna', async t => {
    const so = await mede({ nome: 'ESPORTIVO GT', d: 110 }), freio = await mede({ nome: 'ESPORTIVO GT', d: 110, freio: true });
    t.diagnostic(`lanterna ${so.r}, freio ${freio.r}`);
    assert.ok(freio.r > 1.25 * so.r, `lanterna ${so.r}, freio ${freio.r}`);
  });

  it('a seta acende âmbar', async t => {
    const so = await mede({ nome: 'CAMINHÃO MILITAR', d: 60 }), seta = await mede({ nome: 'CAMINHÃO MILITAR', d: 60, seta: 1 });
    t.diagnostic(JSON.stringify({ so, seta }));
    const r = seta.r - so.r, g = seta.g - so.g, b = seta.b - so.b;   // o que ela soma: encosta na lanterna, e contar pixel não serve
    assert.ok(r > 200 && g > 0.4 * r && b < 0.5 * g, `sem seta ${JSON.stringify(so)}, com seta ${JSON.stringify(seta)}`);
  });

  it('a luz não atravessa parede, e de dia não há luz de longe', async () => {
    const muro = await mede({ nome: 'ESPORTIVO GT', d: 200, muro: true }), dia = await mede({ nome: 'ESPORTIVO GT', d: 110, tod: 0.5 });
    assert.equal(muro.px, 0, `${muro.px} pixels de luz através da parede`);
    assert.equal(dia.acesas, false, 'lanternas desenhadas ao meio-dia');
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
