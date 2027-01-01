/* ================================================================
   OS CACOS DA GARRAFA NA TELA DO CELULAR (js/quebraveis.js, `tamanhoDoCaco`).
   A 3 m, em 844 × 390, os cacos de um terço da maior medida da garrafa cobriam 34 pixels cada (mediana): lasca que não se
   lê como vidro. Os cacos agora somam a área do vidro da peça, até a metade dela. A garrafa quebra pelo TIRO de verdade, no
   laço do jogo (o tique), e o tamanho se mede na malha desenhada: o contorno projetado de cada instância.
   Porta do sistema (port: 0).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('Os cacos da garrafa no celular (844 × 390)', { skip: !CHROME && 'Chrome não encontrado', timeout: 180000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 0, online: false, viewport: { width: 844, height: 390 }, query: '?mobile=1' });
    await h.play(async () => {
      const { G, MP } = window.QA; MP.renderer.setAnimationLoop(null); MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null;
      if (G.Transito) G.Transito.ligado = false;
    });
  });
  after(async () => { if (h) await h.close(); });

  /* a garrafa do bar, quebrada pelo tiro de verdade, vista a 3 m e em
     pé, na tela do celular. Cada caco é o contorno dos 8 cantos dele projetados (a área do casco na tela, em pixel de CSS).
     Antes: 34 pixels na mediana, a lasca que não se lê. A reserva de vagas é fixa (RESERVA): o número de cacos não muda */
  it('os cacos da garrafa, a 3 m: se leem, e cabem na reserva', async t => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, T = MP.THREE, Q = G.Quebra, P = MP.player, cam = MP.camera;
      const L = Q.lugares.find(l => l.nome === 'bar');
      const o = L && L.objs.filter(b => b.tipo === 'garrafa' && b.estado === 0).sort((a, b) => a.cy - b.cy)[0];
      if (!o) return { erro: 'sem garrafa no bar' };
      /* de onde se vê a garrafa, a 1,8 m, com a reta do olho livre (a mesma regra do test/quebraveis) */
      const cx = (L.x0 + L.x1) / 2, cz = (L.z0 + L.z1) / 2; let alvo = null;
      for (let i = 0; i < 16 && !alvo; i++) {
        const a = Math.atan2(cz - o.cz, cx - o.cx) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8, x = o.cx + Math.cos(a) * 1.8, z = o.cz + Math.sin(a) * 1.8, g = MP.groundAt(x, z, o.cy + 0.5);
        const olho = new T.Vector3(x, g + 1.62, z), d = new T.Vector3(o.cx, o.cy, o.cz).sub(olho), len = d.length(); d.normalize();
        if (MP.rayBlockedAt(olho, d, len) >= len - 0.05 && g > o.cy - 2.2 && g < o.cy + 0.3) { P.pos.set(x, g, z); P.vel.set(0, 0, 0); P.onGround = true; alvo = [o.cx, o.cy, o.cz]; }
      }
      if (!alvo) return { erro: 'sem lugar de onde atirar' };
      const tick = n => { for (let i = 0; i < n; i++) { cam.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z); cam.lookAt(...alvo); window.QA.tick(1); } };
      /* o recheio é um LOD e só quebra o que está desenhado: o laço está parado e o pós não desenha, então um desenho de verdade */
      const desenhar = () => { MP.scene.updateMatrixWorld(true); MP.renderer.render(MP.scene, cam); };
      const n0 = Q.estado().vagas; G.mouse.aiming = true; tick(40); desenhar();
      G.mouse.clicked = G.mouse.shooting = true; tick(1); G.mouse.clicked = G.mouse.shooting = false; tick(300); G.mouse.aiming = false;
      if (o.estado !== 2) return { erro: 'a garrafa não quebrou' };
      /* os cacos dela, o centro deles, e o olho a 3 m, no mesmo chão, com a reta livre */
      const m = Q.malha, a = m.instanceMatrix.array, cs = [], c = new T.Vector3();
      for (let k = 0; k < m.count; k++) { const b = k * 16; if ((a[b] || a[b + 1] || a[b + 2]) && Math.hypot(a[b + 12] - o.cx, a[b + 14] - o.cz) < 1.5) { cs.push(k); c.x += a[b + 12]; c.y += a[b + 13]; c.z += a[b + 14]; } }
      if (!cs.length) return { erro: 'sem caco' };
      c.multiplyScalar(1 / cs.length);
      let olho = null;
      for (let k = 0; k < 24 && !olho; k++) {
        const an = k / 24 * Math.PI * 2, x = c.x + Math.cos(an) * 3, z = c.z + Math.sin(an) * 3, g = MP.groundAt(x, z, c.y + 1);
        const ol = new T.Vector3(x, g + 1.62, z), d = c.clone().sub(ol), len = d.length(); d.normalize();
        if (Math.abs(g - c.y) < 0.5 && MP.rayBlockedAt(ol, d, len) >= len - 0.1) olho = ol;
      }
      if (!olho) return { erro: 'sem visada a 3 m' };
      cam.position.copy(olho); cam.lookAt(c); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
      const W = MP.renderer.domElement.clientWidth, H = MP.renderer.domElement.clientHeight, M = new T.Matrix4(), px = [];
      for (const k of cs) {
        M.fromArray(a, k * 16); const pts = [];
        for (const sx of [-0.5, 0.5]) for (const sy of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) { const v = new T.Vector3(sx, sy, sz).applyMatrix4(M).project(cam); pts.push([(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]); }
        pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        const cr = (p0, p1, p2) => (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]), lo = [], up = [];
        for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
        for (const p of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
        const casco = lo.slice(0, -1).concat(up.slice(0, -1)); let ar = 0;
        for (let i = 0; i < casco.length; i++) { const p = casco[i], q = casco[(i + 1) % casco.length]; ar += p[0] * q[1] - q[0] * p[1]; }
        const e = new T.Vector3(); M.decompose(new T.Vector3(), new T.Quaternion(), e);
        px.push({ area: Math.abs(ar) / 2, lado: Math.max(e.x, e.y, e.z) });
      }
      px.sort((p, q) => p.area - q.area);
      const peca = Math.max(...o.faixas.map(f => Math.max(f.p.w, f.p.h, f.p.d)));
      return { W, H, n: cs.length, cacos: Q.TIPOS.garrafa.cacos, vagas: Q.estado().vagas - n0, dist: +olho.distanceTo(c).toFixed(2), chao: +Math.hypot(olho.x - c.x, olho.z - c.z).toFixed(2), mediana: +px[px.length >> 1].area.toFixed(1), maior: +px[px.length - 1].lado.toFixed(3), peca };
    });
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.erro, undefined, r.erro);
    assert.deepEqual([r.W, r.H], [844, 390], 'cenário: a tela não é a do celular');
    assert.ok(Math.abs(r.chao - 3) < 0.01, `cenário: a ${r.chao} m no chão`);
    assert.ok(r.n >= r.cacos * 0.8, `cenário: ${r.n} cacos dos ${r.cacos} da garrafa`);
    assert.ok(r.vagas <= r.cacos, `a garrafa gastou ${r.vagas} vagas da reserva para ${r.cacos} cacos`);
    assert.ok(r.mediana >= 45, `o caco mediano cobre ${r.mediana} pixels a 3 m`);
    assert.ok(r.maior <= r.peca * 0.5 * 1.25 + 1e-6, `o maior caco tem ${r.maior} m, numa garrafa de ${r.peca} m`);
  });

  it('nenhum erro de página', async () => { assert.deepEqual(await h.play(() => window.__game.errors.slice(0, 3)), []); assert.deepEqual(h.pageErrors, []); });
});
