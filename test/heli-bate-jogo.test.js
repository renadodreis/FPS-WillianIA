/* PILOTADO, O HELICÓPTERO BATE NO MUNDO (js/heli.js), no laço real do jogo e com a fiação de verdade. Que o obstáculo
   está onde a tela o desenha é de test/malha-desenhada/arvores-colisor e test/malha-desenhada/cacto-colisor; aqui se mede o voo contra ele. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('helicóptero pilotado no mundo do jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 4137 });
    await h.play(() => {
      const { G, MP } = window.QA, H = G.Heli;
      /* voa de (x, y, z), no rumo `yaw`, `s` segundos com a tecla; devolve o rastro e a velocidade de cada quadro */
      window.voa = (x, y, z, yaw, s, tecla = 'KeyW') => {
        window.QA.clearInput();
        H.group.position.set(x, y, z); H.group.rotation.set(0, yaw, 0);
        MP.player.pos.set(x, y, z);
        G.state.flying = false;
        if (!H.tryEnter()) throw new Error('não embarcou');
        G.keys[tecla] = true;
        const rastro = [];
        for (let i = 0; i < s * 60; i++) { window.QA.tick(1); rastro.push([H.group.position.x, H.group.position.y, H.group.position.z, Math.hypot(H.vel.x, H.vel.z)]); }
        G.keys[tecla] = false; G.state.flying = false; H.vel.set(0, 0, 0);
        return rastro;
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('rente ao chão contra o tronco, a pedra e o cacto: não entra neles, e a velocidade morre na batida', async () => {
    const r = await h.play(() => {
      const { MP, G } = window.QA, out = [];
      for (const tipo of ['tree', 'rock', 'cactus']) {
        /* um obstáculo do tipo com 30 m de campo livre a oeste (nada sólido no corredor de 6 m) */
        const vistos = new Set(); let alvo = null, y = 0;
        for (let x = -480; x <= 480 && !alvo; x += 14) for (let z = -480; z <= 480 && !alvo; z += 14) for (const o of G.obstaclesNear(x, z)) {
          if (o.sourceId !== tipo || o.corpo === false || vistos.has(o)) continue;
          vistos.add(o);
          if (tipo === 'rock' && o.r < 1.1) continue;
          const base = MP.heightAt(o.x, o.z);
          let livre = base > 1, alto = base;
          for (let d = 0; d <= 34 && livre; d += 2) {
            const px = o.x - d - 1.5 - o.r, h0 = MP.heightAt(px, o.z);
            alto = Math.max(alto, h0);
            if (MP.groundAt(px, o.z, 999) > h0 + 0.05) livre = false;
            for (const q of G.obstaclesNear(px, o.z)) if (Math.hypot(q.x - o.x, q.z - o.z) > 2.5 && Math.abs(q.z - o.z) < q.r + 3 && q.x < o.x + 2 && q.x > o.x - 38) { livre = false; break; }
          }
          y = alto + 0.7;
          if (livre && y < base + 1) alvo = o;
        }
        if (!alvo) { out.push({ tipo, achou: false }); continue; }
        const v = window.voa(alvo.x - 30, y, alvo.z, 0, 3), dist = v.map(p => Math.hypot(p[0] - alvo.x, p[2] - alvo.z));
        const i = v.findIndex((p, k) => k > 20 && p[3] < v[k - 1][3] - 4);      // o quadro da batida
        out.push({ tipo, achou: true, r: alvo.r, perto: Math.min(...dist), antes: i > 0 ? v[i - 1][3] : 0, depois: i > 0 ? v[i][3] : 99 });
      }
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    for (const q of r) {
      assert.ok(q.achou, `sem ${q.tipo} com campo livre`);
      assert.ok(q.perto > q.r + 1.6, `${q.tipo}: a fuselagem chegou a ${q.perto.toFixed(2)} m do centro (raio ${q.r.toFixed(2)})`);
      assert.ok(q.antes > 15 && q.depois < q.antes * 0.6, `${q.tipo}: ${q.antes.toFixed(1)} m/s antes e ${q.depois.toFixed(1)} depois da batida`);
    }
  });

  it('no lago desce até a água e para em cima dela; do heliponto decola, passeia sobre a cidade e nada invisível o segura', async () => {
    const r = await h.play(() => {
      const { MP, G } = window.QA, A = MP.WATER_LEVEL;
      const lago = window.voa(-176, A + 12, -440, 0, 4, 'ControlLeft').at(-1);
      const S = G.Structures.heliSpot;
      const sobe = window.voa(S.x, S.y + 0.6, S.z, 0, 1.5, 'Space').at(-1);
      const passeio = window.voa(-340, MP.heightAt(-340, 40) + 75, 40, -Math.PI / 2, 7);
      return { agua: A, fundo: MP.heightAt(-176, -440), lago: lago[1], sobe: sobe[1] - S.y, desvio: Math.max(...passeio.map(p => Math.abs(p[0] + 340))), andou: passeio.at(-1)[2] - 40 };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.fundo < r.agua - 2, 'cenário: o lago é raso');
    assert.ok(r.lago > r.agua + 0.4 && r.lago < r.agua + 0.7, `no lago parou a ${(r.lago - r.agua).toFixed(2)} m da água`);
    assert.ok(r.sobe > 5, `não decolou do heliponto (${r.sobe.toFixed(1)} m)`);
    assert.ok(r.desvio < 0.05 && r.andou > 110, `a 75 m de altura foi desviado ${r.desvio.toFixed(2)} m (andou ${r.andou.toFixed(0)} m)`);
  });
});
