/* O COLETE NO CORPO DE QUEM JOGA (js/fpcolete.js). Era só uma barra.

   A régua é o PIXEL: o mesmo quadro desenhado com e sem o colete, um logo depois
   do outro, e o que mudou é o colete. No headset, olhando 75° para baixo; no
   monitor, a vista de jogo. `COLETE_FOTOS=<pasta>` guarda as imagens. */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bootGame, CHROME } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const NIVEIS = [[50, 'leve'], [100, 'tatico'], [150, 'pesado']];

async function instalar() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, r = MP.renderer;
  const { mostrarColete } = await import('/js/fpcolete.js');
  const { NO_CORPO } = await import('/js/acabamento.js');
  for (let i = 0; i < 300 && !(G.FpBody.ready || G.FpBody.failed); i++) await new Promise(x => setTimeout(x, 100));
  if (!G.FpBody.ready) throw new Error('FpBody não carregou');
  MP.player.invulnUntil = 1e12; if (G.Passos) G.Passos.pular();
  const W = 640, H = 480;
  const quadro = () => {
    const c = new T.PerspectiveCamera(G.XR.presenting ? 90 : G.camera.fov, W / H, 0.08, 300);
    G.camera.updateWorldMatrix(true, false); G.camera.matrixWorld.decompose(c.position, c.quaternion, c.scale); c.updateMatrixWorld(true);
    const rt = new T.WebGLRenderTarget(W, H); rt.texture.colorSpace = T.SRGBColorSpace;
    const xr = r.xr.enabled, a = r.getRenderTarget(); r.xr.enabled = false; r.setRenderTarget(rt); r.clear(); r.render(G.scene || MP.scene, c);
    const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(a); r.xr.enabled = xr; rt.dispose();
    return { px, calls: r.info.render.calls, programas: r.info.programs.length };
  };
  const png = px => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), im = x.createImageData(W, H);
    for (let j = 0; j < H; j++) im.data.set(px.subarray((H - 1 - j) * W * 4, (H - j) * W * 4), j * W * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x.putImageData(im, 0, 0); return cv.toDataURL('image/png'); };
  const muda = (a, b, lim = 24) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > lim) n++; return n; };
  window.__C = {
    NO_CORPO,
    /* a pessoa olha `graus` para baixo, com a cabeça a `y` e a arma no quadril */
    async pose(graus, y = 1.65) {
      const d = window.__xrEmulado, a = -graus * Math.PI / 360;
      d.position.set(0, y, 0); d.quaternion.set(Math.sin(a), 0, 0, Math.cos(a));
      d.controllers.left.position.set(-0.3, y - 0.65, -0.2); d.controllers.right.position.set(0.22, y - 0.6, -0.2);
      await new Promise(x => setTimeout(x, 1200));
    },
    /* quanto do quadro e quanto da ARMA o colete pesado cobre */
    cobre() {
      const g = MP.gun || G.gun; mostrarColete(0, 150); const nu = quadro().px;
      g.group.visible = false; const sem = quadro().px; g.group.visible = true;
      mostrarColete(150, 150); const com = quadro().px; let arma = 0, tapada = 0;
      const dif = (a, b, i) => Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24;
      for (let i = 0; i < nu.length; i += 4) if (dif(nu, sem, i)) { arma++; if (dif(nu, com, i)) tapada++; }
      return { quadro: muda(nu, com) / (W * H), arma, tapada, foto: png(com) };
    },
    /* nu, inteiro, metade e um quinto de um nível, tudo do MESMO instante */
    serie(max) {
      mostrarColete(0, max); const nu = quadro(); mostrarColete(0, max); const nu2 = quadro();
      const q = [1, 0.5, 0.2].map(k => { mostrarColete(max * k, max); return quadro(); });
      const cor = [0, 0, 0]; let n = 0;
      for (let i = 0; i < nu.px.length; i += 4) {
        const [a, b, c] = [q[0].px[i], q[0].px[i + 1], q[0].px[i + 2]];
        if (Math.abs(a - nu.px[i]) + Math.abs(b - nu.px[i + 1]) + Math.abs(c - nu.px[i + 2]) < 25 || Math.max(a, b, c) - Math.min(a, b, c) < 30) continue;
        cor[0] += a; cor[1] += b; cor[2] += c; n++;
      }
      return { total: W * H, ruido: muda(nu.px, nu2.px), area: muda(nu.px, q[0].px), pintado: n, cor: cor.map(v => Math.round(v / Math.max(n, 1))),
        gasto: [muda(q[0].px, q[1].px), muda(q[0].px, q[2].px)], calls: [nu.calls, ...q.map(x => x.calls)], programas: [nu.programas, ...q.map(x => x.programas)],
        fotos: [nu, ...q].map(x => png(x.px)) };
    },
  };
}

function conferir(onde, s, minimo) {
  const pasta = process.env.COLETE_FOTOS;
  for (const [i, [max, nome]] of NIVEIS.entries()) {
    const r = s[i];
    if (pasta) r.fotos.forEach((f, k) => fs.writeFileSync(path.join(pasta, `${onde}-${nome}-${['nu', '100', '50', '20'][k]}.png`), Buffer.from(f.split(',')[1], 'base64')));
    delete r.fotos;
    console.log(`[colete ${onde}] ${max}: ${JSON.stringify(r)}`);
  }
  for (const [i, [max]] of NIVEIS.entries()) {
    const r = s[i];
    assert.equal(r.ruido, 0, 'cenário: a cena mudou entre dois quadros do mesmo instante');
    assert.ok(r.area > r.total * minimo, `o colete de ${max} aparece em ${r.area} de ${r.total} pixels`);
    assert.ok(r.gasto[0] > r.area * 0.12 && r.gasto[1] > r.gasto[0], `o desgaste do de ${max} não se vê: ${r.gasto} de ${r.area} pixels`);
    assert.deepEqual([...new Set(r.calls)], [r.calls[0]], 'o colete custou comando de desenho');
    assert.deepEqual([...new Set(r.programas)], [r.programas[0]], 'o colete recompilou shader');
  }
  const [l, t, p] = s.map(x => x.cor);
  assert.ok(l[1] > l[0] && l[1] > l[2], `o leve é verde: ${l}`);
  assert.ok(t[2] > t[0] + 40, `o tático é azul: ${t}`);
  assert.ok(p[0] > p[2] + 40, `o pesado é âmbar: ${p}`);
  assert.ok(s[0].pintado < s[1].pintado && s[1].pintado < s[2].pintado, `cada nível tem mais peça: ${s.map(x => x.pintado)}`);
}

describe('o colete aparece no corpo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  after(async () => { if (h) await h.close(); });

  it('no headset, olhando para baixo', async () => {
    h = await bootEmVR(bootGame, { port: 4201 });
    await h.play(instalar);
    await h.play(() => window.__C.pose(75));
    conferir('vr', await h.play(() => [50, 100, 150].map(m => window.__C.serie(m))), 0.03);
  });

  it('sem tapar a vista nem a arma no quadril', async () => {
    const pasta = process.env.COLETE_FOTOS;
    for (const [graus, y, teto] of [[0, 1.65, 0.001], [20, 1.65, 0.02], [45, 1.65, 0.25], [45, 1.1, 0.25], [75, 1.1, 0.35]]) {
      const r = await h.play(async (g, y) => { await window.__C.pose(g, y); return window.__C.cobre(); }, graus, y);
      if (pasta) fs.writeFileSync(path.join(pasta, `cobre-${graus}-${y}.png`), Buffer.from(r.foto.split(',')[1], 'base64'));
      console.log(`[colete cobre] ${graus}° a ${y} m: ${(100 * r.quadro).toFixed(1)} % da vista, ${r.tapada} de ${r.arma} pixels da arma`);
      assert.ok(r.quadro <= teto, `olhando ${graus}° para baixo o colete ocupa ${(100 * r.quadro).toFixed(1)} % da vista`);
      assert.ok(r.arma > 500, `cenário: a arma aparece em só ${r.arma} pixels`);
      assert.ok(r.tapada < r.arma * 0.05, `o colete tapa ${r.tapada} de ${r.arma} pixels da arma`);
    }
  });

  it('e quem manda é a proteção do jogador, a cada quadro', async () => {
    const r = await h.play(async () => {
      const P = window.__MP.player, u = window.__C.NO_CORPO, o = [];
      for (const [a, m] of [[40, 50], [10, 50], [50, 50], [0, 50]]) { P.armor = a; P.armorMax = m; await new Promise(x => setTimeout(x, 300)); o.push([u.uColete.value.x, +u.uColete.value.y.toFixed(2)]); }
      return o;
    });
    assert.deepEqual(r, [[1, 0.8], [1, 0.2], [1, 1], [0, 0]]);
    await h.close(); h = null;
  });

  it('no monitor, na manga', async () => {
    h = await bootGame({ port: 4202, autoStart: true });
    await h.play(instalar);
    await h.play(() => new Promise(x => setTimeout(x, 1200)));
    conferir('monitor', await h.play(() => [50, 100, 150].map(m => window.__C.serie(m))), 0.0005);
  });
});
