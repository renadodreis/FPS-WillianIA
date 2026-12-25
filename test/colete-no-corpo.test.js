/* O COLETE NO CORPO DE QUEM JOGA (js/fpcolete.js). Era só uma barra.

   A régua é o PIXEL: o mesmo quadro desenhado com e sem o colete, um logo depois
   do outro, e o que mudou é o colete. No headset, olhando 75° para baixo; no
   monitor, a vista de jogo; de dia e de noite. O quadro sai com a exposição e a curva
   de tom do jogo, senão a cor medida não é a que se vê. `COLETE_FOTOS=<pasta>` guarda
   as imagens. */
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
  /* a mesma conta do ACESFilmicToneMapping do three, que ele só aplica na tela */
  const meio = new Float32Array(65536); for (let i = 0; i < 65536; i++) meio[i] = Math.max(0, T.DataUtils.fromHalfFloat(i)) || 0;
  const srgb = v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  const curva = v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081), corta = v => Math.min(1, Math.max(0, v));
  const tom = cru => {
    const px = new Uint8Array(cru.length), k = r.toneMappingExposure / 0.6;
    for (let i = 0; i < cru.length; i += 4) {
      const R = Math.min(meio[cru[i]], 1e3) * k, G = Math.min(meio[cru[i + 1]], 1e3) * k, B = Math.min(meio[cru[i + 2]], 1e3) * k;
      const x = curva(0.59719 * R + 0.35458 * G + 0.04823 * B), y = curva(0.07600 * R + 0.90834 * G + 0.01566 * B), z = curva(0.02840 * R + 0.13383 * G + 0.83777 * B);
      px[i] = srgb(corta(1.60475 * x - 0.53108 * y - 0.07367 * z)); px[i + 1] = srgb(corta(-0.10208 * x + 1.10813 * y - 0.00605 * z)); px[i + 2] = srgb(corta(-0.00327 * x - 0.07276 * y + 1.07602 * z)); px[i + 3] = 255;
    }
    return px;
  };
  /* claridade (L*) e viveza (C*) do CIE Lab de um pixel */
  const lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const f3 = v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const lab = (px, i) => { const R = lin[px[i]], G = lin[px[i + 1]], B = lin[px[i + 2]];
    const x = f3((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505), y = f3(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f3((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089);
    return [116 * y - 16, Math.hypot(500 * (x - y), 200 * (y - z))]; };
  /* o friso (os 12 % mais claros do colete) como o vê quem tem visão comum e quem tem
     protanopia, deuteranopia ou tritanopia: matrizes de Machado, Oliveira e Fernandes, 2009 */
  const OLHOS = [[1, 0, 0, 0, 1, 0, 0, 0, 1],
    [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
    [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
    [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900]];
  const labLin = ([R, G, B]) => { const x = f3((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505), y = f3(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f3((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)].map(v => +v.toFixed(1)); };
  const friso = (px, ids) => { const m = [0, 0, 0]; for (const i of ids) for (let c = 0; c < 3; c++) m[c] += lin[px[i + c]] / ids.length;
    return OLHOS.map(o => labLin([0, 1, 2].map(k => Math.max(0, o[3 * k] * m[0] + o[3 * k + 1] * m[1] + o[3 * k + 2] * m[2])))); };
  const quadro = () => {
    const c = new T.PerspectiveCamera(G.XR.presenting ? 90 : G.camera.fov, W / H, 0.08, 300);
    G.camera.updateWorldMatrix(true, false); G.camera.matrixWorld.decompose(c.position, c.quaternion, c.scale); c.updateMatrixWorld(true);
    const rt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType });
    const xr = r.xr.enabled, a = r.getRenderTarget(); r.xr.enabled = false; r.setRenderTarget(rt); r.clear(); r.render(G.scene || MP.scene, c);
    const cru = new Uint16Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, cru); r.setRenderTarget(a); r.xr.enabled = xr; rt.dispose();
    const px = tom(cru);
    return { px, calls: r.info.render.calls, programas: r.info.programs.length };
  };
  const png = px => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), im = x.createImageData(W, H);
    for (let j = 0; j < H; j++) im.data.set(px.subarray((H - 1 - j) * W * 4, (H - j) * W * 4), j * W * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x.putImageData(im, 0, 0); return cv.toDataURL('image/png'); };
  const muda = (a, b, lim = 24) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > lim) n++; return n; };
  window.__C = {
    NO_CORPO,
    async hora(tod) {
      G.Env.tod = tod; G.Env.weather = 'limpo'; await new Promise(x => setTimeout(x, 1500)); G.Env.tod = tod; await new Promise(x => setTimeout(x, 200));
      /* js/prewarm.js tira do corte de vista, até o oitavo desenho, um objeto de cada tipo que projeta sombra. No jogo são 8
         quadros de menu; aqui o quadro do jogo não desenha, e quem os gastava era a série: 109 comandos viravam 106 no meio */
      for (let i = 0; i < 10; i++) quadro();
    },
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
      const cor = [0, 0, 0], claro = []; let n = 0, vivo = 0;
      /* o colete: a claridade do pixel do meio e quanto dele é cor viva */
      for (let i = 0; i < nu.px.length; i += 4) {
        if (Math.abs(q[0].px[i] - nu.px[i]) + Math.abs(q[0].px[i + 1] - nu.px[i + 1]) + Math.abs(q[0].px[i + 2] - nu.px[i + 2]) < 8) continue;
        const [L, C] = lab(q[0].px, i); claro.push([L, i]); if (C > 40) vivo++;
      }
      claro.sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < nu.px.length; i += 4) {
        const [a, b, c] = [q[0].px[i], q[0].px[i + 1], q[0].px[i + 2]];
        if (Math.abs(a - nu.px[i]) + Math.abs(b - nu.px[i + 1]) + Math.abs(c - nu.px[i + 2]) < 25 || Math.max(a, b, c) - Math.min(a, b, c) < 30) continue;
        cor[0] += a; cor[1] += b; cor[2] += c; n++;
      }
      return { L: +(claro.length ? claro[claro.length >> 1][0] : 0).toFixed(1), vivo: +(vivo / Math.max(claro.length, 1)).toFixed(3), visto: claro.length, friso: friso(q[0].px, claro.slice(Math.floor(claro.length * 0.88)).map(x => x[1])), total: W * H, ruido: muda(nu.px, nu2.px), area: muda(nu.px, q[0].px), pintado: n, cor: cor.map(v => Math.round(v / Math.max(n, 1))),
        gasto: [muda(q[0].px, q[1].px), muda(q[0].px, q[2].px)], calls: [nu2.calls, ...q.map(x => x.calls)], programas: [nu2.programas, ...q.map(x => x.programas)],
        fotos: [nu, ...q].map(x => png(x.px)) };
    },
  };
}

/* a mesma série de dia e de noite; as fotos saem antes de qualquer cobrança */
async function dias(h, onde) {
  const o = {};
  for (const [hora, tod] of [['dia', 0.5], ['noite', 0]]) {
    await h.play(t => window.__C.hora(t), tod);
    o[hora] = anotar(`${onde}-${hora}`, await h.play(() => [50, 100, 150].map(m => window.__C.serie(m))));
  }
  return o;
}

function anotar(onde, s) {
  const pasta = process.env.COLETE_FOTOS;
  for (const [i, [max, nome]] of NIVEIS.entries()) {
    const r = s[i];
    if (pasta) r.fotos.forEach((f, k) => fs.writeFileSync(path.join(pasta, `${onde}-${nome}-${['nu', '100', '50', '20'][k]}.png`), Buffer.from(f.split(',')[1], 'base64')));
    delete r.fotos;
    console.log(`[colete ${onde}] ${max}: ${JSON.stringify(r)}`);
  }
  return s;
}

function conferir({ dia: s, noite }, minimo) {
  for (const [i, [max]] of NIVEIS.entries()) {
    const r = s[i];
    assert.equal(r.ruido, 0, 'cenário: a cena mudou entre dois quadros do mesmo instante');
    assert.ok(r.area > r.total * minimo, `o colete de ${max} aparece em ${r.area} de ${r.total} pixels`);
    assert.ok(r.gasto[0] > r.area * 0.12 && r.gasto[1] > r.gasto[0], `o desgaste do de ${max} não se vê: ${r.gasto} de ${r.area} pixels`);
    assert.deepEqual([...new Set(r.calls)], [r.calls[0]], 'o colete custou comando de desenho');
    assert.deepEqual([...new Set(r.programas)], [r.programas[0]], 'o colete recompilou shader');
  }
  for (const [i, [max]] of NIVEIS.entries()) {
    assert.equal(noite[i].ruido, 0, 'cenário: a cena da noite mudou entre dois quadros');
    assert.deepEqual([...new Set([...noite[i].calls])], [noite[i].calls[0]], 'à noite o colete custou comando de desenho');
    assert.deepEqual([...new Set(noite[i].programas)], [noite[i].programas[0]], 'à noite o colete recompilou shader');
    assert.ok(noite[i].friso[0][0] > 15, `à noite o friso do de ${max} não se lê: claridade ${noite[i].friso[0][0]}`);
    assert.ok(noite[i].visto > s[i].visto * 0.6, `de noite o de ${max} some: ${noite[i].visto} pixels contra ${s[i].visto} de dia`);
  }
  for (const [hora, x] of [['dia', s], ['noite', noite]]) for (const [o, olho] of ['comum', 'protanopia', 'deuteranopia', 'tritanopia'].entries()) for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) {
    const d = Math.hypot(...x[a].friso[o].map((v, k) => v - x[b].friso[o][k]));
    console.log(`[friso ${hora}] ${olho}: ${NIVEIS[a][0]} contra ${NIVEIS[b][0]} = ${d.toFixed(1)}`);
    assert.ok(d > 8, `${hora}, ${olho}: friso de ${NIVEIS[a][0]} e de ${NIVEIS[b][0]} se confundem (${d.toFixed(1)})`);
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
    const o = await dias(h, 'vr');
    await h.play(() => window.__C.hora(0.5));
    conferir(o, 0.03);
    /* sóbrio no pano, vivo só no friso; de dia a claridade do pano separa os três sem
       cor nenhuma. À noite o pano é preto em qualquer cor: aí a conta é a do friso */
    const [verde, azul, areia] = o.dia.map(x => x.L);
    assert.ok(verde - azul > 12 && areia - verde > 12, `claridades juntas: verde ${verde}, azul ${azul}, areia ${areia}`);
    for (const [i, [max]] of NIVEIS.entries()) assert.ok(o.dia[i].vivo < 0.3, `o de ${max} grita: ${(100 * o.dia[i].vivo).toFixed(0)} % em cor viva`);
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
    conferir(await dias(h, 'monitor'), 0.0005);
  });
});
