/* ================================================================
   TORRE NEXUS — o último lance antes do terraço (relato do dono: "bug
   visual/luz na última escadaria antes do terraço").

   1. ESCURO: a fração de pixels com luminância < 24/255 na TELA (composer de
      verdade, sem o no-op do harness) subindo o último lance não passa da do
      lance de baixo + 5 pontos, ao meio-dia de chuva fraca (0,42), ao meio-dia
      (0,5) e à noite (0,95). Na fase 1 o teto do último lance era preto: o
      poço saía aberto no terraço sem luminária própria.
   2. PULO NO PATAMAR: de pé no último patamar, pular sobe mais de 1,2 m (o
      teto não segura) e não empurra o corpo para o lado (<= 2 cm).
   3. O VÃO DO LANCE A NO TERRAÇO: dentro da casa de escada, andando para o
      norte pela faixa do lance A (x = -7,84), o corpo não cai no poço: o
      guarda-corpo em z = zBot segura (sem ele se caía 2,2 m).

   Contra o código da fase 1 (d3b8ca2), os três vermelhos, com o número:
   - à noite o último lance tinha 13,72 % de tela escura contra 8,35 % do de
     baixo (hoje 8,11 contra 8,21);
   - o pulo no patamar empurrava 0,62 m para o lado (hoje 0);
   - andando para o norte caía 2,23 m no poço (hoje 0).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame } = require('./helpers/harness');

const PORT = 3490;

describe('Torre Nexus: o último lance', { timeout: 300000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: PORT, worldSeed: '424242', query: '?tier=alto', online: false, viewport: { width: 640, height: 360 } });
    await h.fixarResolucao();
    await h.play(() => { delete window.__MP.composer.render; });    // o harness troca por no-op: aqui se mede a imagem
  });
  after(async () => { if (h) await h.close(); });

  it('1 — o último lance não é mais escuro que o de baixo (+5 pontos), em três horas do dia', async t => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, S = G.Structures, N = S.NEXUS_INTERIOR, R = MP.renderer, gl = R.getContext();
      const cx = S.heliSpot.x, cz = S.heliSpot.z, P = MP.player;
      MP.weaponRoot.visible = false; if (window.__FP && window.__FP.bodyRoot) window.__FP.bodyRoot.visible = false;
      G.Env.weather = 'limpo';
      const escuro = (k, tod) => {
        const yb = N.gy + k * N.fh, topo = k + 1 === N.floors ? N.towerTopY : yb + N.fh;
        const o = [cx - 5.81, yb + 2.65 + 1.62, cz - 5.6], alvo = [cx - 5.6, topo + 1.4, cz - 1.0];
        G.state.cinematic = false;
        for (let i = 0; i < 10; i++) { P.pos.set(o[0], o[1] - 1.62, o[2]); P.vel.set(0, 0, 0); G.Env.tod = tod; G.tick(0.05); }
        G.state.cinematic = true;
        MP.camera.position.set(...o); MP.camera.lookAt(...alvo); MP.camera.updateMatrixWorld(true);
        MP.scene.updateMatrixWorld(true); if (MP.csm) MP.csm.update();
        MP.composer.render();
        const w = gl.drawingBufferWidth, hh = gl.drawingBufferHeight, b = new Uint8Array(w * hh * 4);
        gl.readPixels(0, 0, w, hh, gl.RGBA, gl.UNSIGNED_BYTE, b);
        let n = 0; for (let i = 0; i < b.length; i += 4) if (b[i] * 0.299 + b[i + 1] * 0.587 + b[i + 2] * 0.114 < 24) n++;
        G.state.cinematic = false;
        return +(100 * n / (w * hh)).toFixed(2);
      };
      return [0.42, 0.5, 0.95].map(tod => ({ tod, ultimo: escuro(N.floors - 1, tod), abaixo: escuro(N.floors - 2, tod) }));
    });
    t.diagnostic(JSON.stringify(r));
    for (const x of r) assert.ok(x.ultimo <= x.abaixo + 5, `tod ${x.tod}: último lance ${x.ultimo} % escuro, o de baixo ${x.abaixo} % (${JSON.stringify(r)})`);
  });

  it('2 — pular no último patamar: sobe > 1,2 m e não empurra para o lado', async t => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, S = G.Structures, N = S.NEXUS_INTERIOR, P = MP.player;
      const cx = S.heliSpot.x, cz = S.heliSpot.z, x = cx - 7.3, z = cz - 8.0;
      const yb = N.gy + (N.floors - 1) * N.fh, chao = MP.groundAt(x, z, yb + 2.6);
      window.QA.reset(x, z); P.pos.set(x, chao, z); P.vel.set(0, 0, 0); P.onGround = true;
      window.QA.tick(10);
      const x0 = P.pos.x, z0 = P.pos.z, y0 = P.pos.y;
      MP.justPressed.add('Space'); G.keys.Space = true; window.QA.tick(1); G.keys.Space = false;
      let topo = y0, lado = 0;
      for (let i = 0; i < 90; i++) { window.QA.tick(1); topo = Math.max(topo, P.pos.y); lado = Math.max(lado, Math.hypot(P.pos.x - x0, P.pos.z - z0)); }
      return { patamar: +(chao - yb).toFixed(2), sobe: +(topo - y0).toFixed(3), lado: +lado.toFixed(3), volta: +(P.pos.y - y0).toFixed(3) };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.patamar > 1 && r.patamar < 2.5, `pré-condição: o pé no patamar (${r.patamar} m acima do 9º andar)`);
    assert.ok(r.sobe > 1.2, `o pulo subiu só ${r.sobe} m (teto segurando?) ${JSON.stringify(r)}`);
    assert.ok(r.lado <= 0.02, `o pulo empurrou ${r.lado} m para o lado ${JSON.stringify(r)}`);
    assert.ok(Math.abs(r.volta) < 0.05, `voltou ao patamar ${JSON.stringify(r)}`);
  });

  it('3 — o vão do lance A no terraço: andando para o norte dentro da casa de escada, não se cai no poço', async t => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, S = G.Structures, N = S.NEXUS_INTERIOR, P = MP.player;
      const cx = S.heliSpot.x, cz = S.heliSpot.z, x = cx - 7.84;
      window.QA.reset(x, cz - 3.2); P.pos.set(x, N.towerTopY, cz - 3.2); P.vel.set(0, 0, 0); P.onGround = true;
      let baixo = Infinity, norte = Infinity;
      MP.camera.position.set(x, N.towerTopY + 1.62, cz - 3.2); MP.camera.lookAt(x, N.towerTopY + 1.62, cz - 20);
      G.keys.KeyW = true;
      for (let i = 0; i < 150; i++) { MP.camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z); MP.camera.lookAt(P.pos.x, P.pos.y + 1.62, P.pos.z - 20); window.QA.tick(1); baixo = Math.min(baixo, P.pos.y); norte = Math.min(norte, P.pos.z - cz); }
      G.keys.KeyW = false;
      return { caiu: +(N.towerTopY - baixo).toFixed(2), norte: +norte.toFixed(2), zBot: N.zBot };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.norte < -3.6, `pré-condição: andou até a beira do poço (z local ${r.norte}, o vão começa em ${r.zBot})`);
    assert.ok(r.caiu < 0.3, `caiu ${r.caiu} m no poço ${JSON.stringify(r)}`);
  });
});
