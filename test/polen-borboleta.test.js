/* ================================================================
   O PÓLEN E AS BORBOLETAS (js/amb.js).

   Do laudo de quem jogou (olho-26): "pólen quadrado e borboletas de cartão
   aparecem dentro de casa". O ponto da placa de vídeo é um quadrado, e nem
   um nem outro sabia de teto.

   ÂNCORA: o grão, no pixel, com o shader do jogo; a sala, por raios contra a
   malha DESENHADA da favela, e não pela consulta de teto que o produto usa.
   Porta 28532.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('o pólen e as borboletas', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 28532 }); });
  after(async () => { if (h) await h.close(); });

  it('o grão de pólen é redondo', async t => {
    const r = await h.play(() => {
      const MP = window.__MP, T = MP.THREE, R = MP.renderer, motes = MP.scene.getObjectByName('polen'), p = motes.geometry.attributes.position, guarda = p.array.slice();
      const L = 256, alvo = new T.WebGLRenderTarget(L, L), cena = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, 0.01, 50), pai = motes.parent, antes = R.getRenderTarget(), q = new Uint8Array(L * L * 4);
      p.array.fill(-1e4); p.setXYZ(0, 0, 0, 0); p.needsUpdate = true;       // um grão só, no meio do quadro
      const pos = motes.position.clone(); motes.position.set(0, 0, 0); cena.add(motes); cam.position.set(0, 0, 0.12); cena.updateMatrixWorld(true); cam.updateMatrixWorld(true);
      R.setRenderTarget(alvo); R.setClearColor(0, 1); R.clear(); R.render(cena, cam); R.readRenderTargetPixels(alvo, 0, 0, L, L, q); R.setRenderTarget(antes);
      pai.add(motes); motes.position.copy(pos); p.array.set(guarda); p.needsUpdate = true; alvo.dispose();
      let x0 = L, x1 = -1, y0 = L, y1 = -1, n = 0; const luz = (x, y) => q[(y * L + x) * 4];
      for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) if (luz(x, y) > 2) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return { lado: x1 - x0 + 1, alto: y1 - y0 + 1, cheio: n / ((x1 - x0 + 1) * (y1 - y0 + 1)), meio: luz(L / 2, L / 2), quina: luz(x0, y0) };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.lado > 60 && r.lado < 250 && Math.abs(r.lado - r.alto) < 4, `cenário: o grão tem ${r.lado} × ${r.alto} pixels`);
    assert.ok(r.cheio < 0.82, `o grão enche ${(r.cheio * 100).toFixed(0)}% do quadrado em volta dele (um disco enche 79%)`);
    assert.ok(r.meio > 60 && r.quina <= 2, `luz no meio ${r.meio}, na quina ${r.quina}`);
  });

  it('dentro de casa não há nem um nem outro, e do lado de fora eles seguem no ar', async t => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, P = MP.player, F = G.Structures.favela, malhas = F.desenho.malhas.filter(q => q.isMesh), rc = new T.Raycaster(), o = new T.Vector3(), d = new T.Vector3(), m = new T.Matrix4(), v = new T.Vector3();
      const motes = MP.scene.getObjectByName('polen'), asas = MP.scene.getObjectByName('borboletas'), base = MP.heightAt(440, 22);
      malhas.forEach(q => q.updateWorldMatrix(true, true));
      const raio = (p, dx, dy, dz, ate) => { rc.set(o.copy(p), d.set(dx, dy, dz)); rc.far = ate; const c = rc.intersectObjects(malhas, false)[0]; return c ? c.distance : Infinity; };
      const mede = (x, z, alto, sorte = 0.5) => {
        const y = MP.groundAt(x, z, alto === undefined ? 999 : base + alto), olho = new T.Vector3(x, y + 1.62, z);
        const c = { x0: x - raio(olho, -1, 0, 0, 40), x1: x + raio(olho, 1, 0, 0, 40), z0: z - raio(olho, 0, 0, -1, 40), z1: z + raio(olho, 0, 0, 1, 40), y0: y, y1: olho.y + raio(olho, 0, 1, 0, 9) };
        const q = { area: (c.x1 - c.x0) * (c.z1 - c.z0), teto: c.y1 - y, grao: 0, fora: 0, chegaram: 0, presas: 0 }, quadros = 90;
        const anda = n => { for (; n > 0; n--) { P.pos.set(x, y, z); P.vel.set(0, 0, 0); G.tick(1 / 60); P.pos.set(x, y, z); } };
        for (let i = 0; i < quadros; i++) {
          anda(1); motes.updateMatrixWorld(true);
          for (let k = 0; k < motes.geometry.attributes.position.count; k++) {
            v.fromBufferAttribute(motes.geometry.attributes.position, k).applyMatrix4(motes.matrixWorld); if (v.y < y - 50) continue;
            if (v.x > c.x0 && v.x < c.x1 && v.z > c.z0 && v.z < c.z1 && v.y > c.y0 && v.y < c.y1) q.grao++; else q.fora++;
          }
        }
        /* as borboletas: com o dado parado as 22 sorteiam o mesmo lugar (em 0,5, 24,5 m a oeste do jogador; em 0, 7 m a leste).
           Pondo o jogador do outro lado, elas são mandadas para o meio da sala */
        const dado = Math.random, vai = Math.cos(sorte * 2 * Math.PI) * (7 + 35 * sorte); Math.random = () => sorte;
        try { for (let i = 0; i < 40; i++) { P.pos.set(i ? x - vai : x - 250, y, z); P.vel.set(0, 0, 0); G.tick(1 / 60); } } finally { Math.random = dado; }
        for (let k = 0; k < asas.count; k += 2) {
          asas.getMatrixAt(k, m); if (Math.hypot(m.elements[0], m.elements[1], m.elements[2]) < 0.01) continue;
          v.setFromMatrixPosition(m); if (Math.hypot(v.x - x, v.z - z) < 3.5) q.chegaram++;
          if (v.x > c.x0 && v.x < c.x1 && v.z > c.z0 && v.z < c.z1) q.presas++;
        }
        q.grao /= quadros; q.fora /= quadros;
        return q;
      };
      return { chefe: mede(527.4, 28.8, 26.5, 0), capela: mede(489.7, 23.9, 11.5), campo: mede(300, 60) };
    });
    t.diagnostic(JSON.stringify(r));
    for (const [onde, q] of [['na sala do chefe', r.chefe], ['na capela', r.capela]]) {
      assert.ok(q.area > 15 && q.area < 400 && q.teto > 2 && q.teto < 7, `cenário: ${onde} há ${q.area.toFixed(0)} m² com teto a ${q.teto.toFixed(1)} m`);
      assert.equal(q.grao, 0, `${onde} há ${q.grao.toFixed(1)} grãos de pólen no ar`);
      assert.ok(q.fora > 5, `${onde}, da janela para fora há ${q.fora.toFixed(1)} grãos: o pólen sumiu do mundo inteiro`);
      assert.equal(q.presas, 0, `das 22 borboletas mandadas para lá, ${q.presas} voam ${onde}`);
    }
    assert.ok(r.campo.fora + r.campo.grao > 69 && r.campo.chegaram === 22, `no campo aberto há ${(r.campo.fora + r.campo.grao).toFixed(0)} de 70 grãos, e das 22 borboletas mandadas para lá chegaram ${r.campo.chegaram}`);
  });

  it('borboleta desvia de quem olha: nenhuma asa a menos de 1 m do olho (de perto ela é um painel na tela)', async t => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, P = MP.player, asas = MP.scene.getObjectByName('borboletas'), m = new T.Matrix4(), v = new T.Vector3(), olho = new T.Vector3();
      const abertas = [], posicao = k => { asas.getMatrixAt(k, m); return Math.hypot(m.elements[0], m.elements[1], m.elements[2]) < 0.01 ? null : v.setFromMatrixPosition(m); };
      const anda = (x, z) => { const y = MP.groundAt(x, z, 999); P.pos.set(x, y, z); P.vel.set(0, 0, 0); G.tick(1 / 60); P.pos.set(x, y, z); olho.set(x, y + 1.62, z); };
      for (let i = 0; i < 60; i++) anda(300, 60);
      for (let k = 0; k < asas.count; k += 2) if (posicao(k)) abertas.push(k);
      let perto = Infinity, chegou = 0;
      for (const k of abertas.slice(0, 10)) for (let i = 0; i < 90; i++) {   // vai ao encontro dela, e ela segue voando em volta
        const p = posicao(k); if (!p) break;
        anda(p.x, p.z);
        for (let j = 0; j < asas.count; j++) { const q = posicao(j); if (q) { const d = q.distanceTo(olho); perto = Math.min(perto, d); if (d < 3) chegou++; } }
      }
      return { abertas: abertas.length, perto, chegou };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.abertas >= 10 && r.chegou > 100, `cenário: ${r.abertas} borboletas no ar, ${r.chegou} quadros a menos de 3 m`);
    assert.ok(r.perto >= 1, `uma asa passou a ${r.perto.toFixed(2)} m do olho`);
  });

  it('boot limpo: sem erro de console nem pageerror', () => {
    assert.deepEqual(h.pageErrors, []);
    assert.deepEqual(h.consoleErrors, []);
  });
});
