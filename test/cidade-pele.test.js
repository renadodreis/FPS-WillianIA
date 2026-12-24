/* ================================================================
   QA — A PELE DA CIDADE (js/urbano.js), medida em pixel.

   Rua, calçada e parede eram uma cor chapada, e a fachada repetia 9 fileiras
   de janela a cada 7 m. Aqui: o chão tem grão, o andar da janela tem o
   pé-direito da Torre (3,4 m) e cada janela é UMA coisa só — a primeira versão
   sorteava a luz por pixel (a normal exata caía na borda de um `floor`) e a
   janela saía gradeada.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('pele da cidade', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: 4188 });
    r = await h.play(async () => {
      const MP = window.__MP, G = window.__game, R = MP.renderer, T = MP.THREE, F = G.Structures;
      let fach, rua; MP.scene.traverse(o => { if (o.name === 'cityMesh') fach = o; if (o.name === 'cityTrimMesh') rua = o; });
      const W = 128, alvo = new T.WebGLRenderTarget(W, W), cam = new T.PerspectiveCamera(50, 1, 0.1, 400);
      const foto = (de, para) => {
        cam.position.copy(de); cam.up.set(0, 1, Math.abs(para.y - de.y) > 3 && de.x === para.x ? -1 : 0).normalize(); cam.lookAt(para); cam.updateMatrixWorld(true);
        const antes = R.getRenderTarget(); R.setRenderTarget(alvo); R.render(MP.scene, cam);
        const b = new Uint8Array(W * W * 4); R.readRenderTargetPixels(alvo, 0, 0, W, W, b); R.setRenderTarget(antes);
        return b;
      };
      const desvio = (b, x0, x1, y0, y1) => {
        let s = 0, q = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = b[(y * W + x) * 4 + 1]; s += v; q += v * v; n++; }
        return +Math.sqrt(Math.max(0, q / n - (s / n) ** 2)).toFixed(2);
      };
      // chão: o meio da rua do heliponto, de cima
      const c = F.heliSpot, ray = new T.Raycaster(), chao = [];
      for (let i = 0; i < 24 && chao.length < 6; i++) {
        const x = c.x + 34 + i * 1.7, z = c.z + 34 - i * 0.9;
        ray.set(new T.Vector3(x, 400, z), new T.Vector3(0, -1, 0));
        const hit = ray.intersectObjects([rua, fach], false)[0];
        if (!hit || hit.object !== rua) continue;
        chao.push(desvio(foto(new T.Vector3(x, hit.point.y + 3, z), hit.point), 32, 96, 32, 96));
      }
      // fachada: metros de altura por andar da textura, lidos da malha
      const P = fach.geometry.attributes.position, U = fach.geometry.attributes.uv, N = fach.geometry.attributes.normal, I = fach.geometry.index;
      const alt = [], janelas = [];
      for (let f = 0; f < I.count; f += 6) {
        const v = [0, 1, 2, 5].map(k => I.getX(f + k));
        if (Math.abs(N.getY(v[0])) > 0.5) continue;
        const ys = v.map(k => P.getY(k)), us = v.map(k => U.getY(k)), dy = Math.max(...ys) - Math.min(...ys);
        if (dy < 8) continue;
        alt.push(+(dy / ((Math.max(...us) - Math.min(...us)) * 2)).toFixed(3));
        // centro de uma folha de vidro desta face: vão m, andar k
        const n = new T.Vector3().fromBufferAttribute(N, v[0]), A = new T.Vector3().fromBufferAttribute(P, v[0]), eixo = Math.abs(n.x) > 0.5 ? 'z' : 'x';
        const u0 = U.getX(v[0]) - 64 * Math.round(U.getX(v[0]) / 64), a0 = A[eixo], v0 = U.getY(v[0]), y0 = A.y, lados = v.map(k => P.getX(k) * (eixo === 'x') + P.getZ(k) * (eixo === 'z'));
        let daFace = 0;
        for (let m = -3; m <= 3; m++) for (let k = 2; k < 6; k++) {
          const p = A.clone(); p[eixo] = a0 + (m / 3 + 0.98 / 9 - u0 + 0) * 9; p.y = y0 + (k / 2 + 1.7 / 6.8 - v0) * 6.8;
          if (p[eixo] < Math.min(...lados) + 0.6 || p[eixo] > Math.max(...lados) - 0.6 || p.y > Math.max(...ys) - 1 || p.y < Math.min(...ys) + 1) continue;
          // de viés, como na foto do defeito: de frente a normal interpolada sai exata
          const de = p.clone().addScaledVector(n, 6); de[eixo] += 9; de.y -= 3;
          ray.set(de, p.clone().sub(de).normalize()); const hit = ray.intersectObjects([rua, fach], false)[0];
          if (!hit || hit.object !== fach || Math.abs(hit.distance - de.distanceTo(p)) > 0.1 || daFace > 2 || janelas.length > 60) continue;
          daFace++; cam.fov = 1.6; cam.updateProjectionMatrix();
          const b = foto(de, p); // por linha: a grade era vertical, e o horizonte refletido muda com a altura
          let d = 0; for (let y = 44; y < 84; y++) d += desvio(b, 44, 84, y, y + 1) / 40;
          janelas.push(+d.toFixed(2));
        }
      }
      alvo.dispose();
      return { chao, alt: [...new Set(alt)], janelas };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('asfalto e calçada têm grão', t => {
    t.diagnostic(JSON.stringify(r.chao));
    assert.ok(r.chao.length >= 4, 'cenário: não achou chão urbano');
    assert.ok(Math.min(...r.chao) > 0.8, `trecho chapado: desvio ${Math.min(...r.chao)} níveis`);
  });
  it('o andar da janela tem 3,4 m em toda fachada', () => {
    assert.deepEqual(r.alt, [3.4]);
  });
  it('cada vidro é uma coisa só, sem grade', t => {
    t.diagnostic(JSON.stringify(r.janelas));
    assert.ok(r.janelas.length >= 12, `cenário: só ${r.janelas.length} vidros`);
    assert.ok(Math.max(...r.janelas) < 1.5, `vidro com ${Math.max(...r.janelas)} níveis de desvio`);
  });
});
