/* ================================================================
   O MERCADO NO CHÃO. O modelo é plano e o lugar é uma encosta: o estrado, os
   caixotes e os potes ficavam até 1 m no ar de um lado. E o que segurava corpo
   e bala era um cilindro de 4 m no meio de uma barraca de 9 × 12 m.

   ÂNCORA: os triângulos do GLB lidos do disco, na transformação do placeProp
   (game.js), com as peças soltas descidas por js/mercado.js. O chão é o relevo
   da semente. O que está sob teste são os sólidos de js/obstaculos.js.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Bots = require('../scripts/bots.js');
const { importar } = require('./helpers/pve-mundo');

const SEMENTES = [424242, 1, 7, 99, 987654, 20260928, 88, 31337];   // as duas últimas: encosta forte bem debaixo dos caixotes
const GLB = path.join(__dirname, '../assets/models/Cenários/mercado.glb');

describe('mercado: tudo pousa no chão, e o que segura é o que se vê', () => {
  let mundos, Ob, M;
  before(async () => {
    Ob = await importar('obstaculos.js'); M = await importar('mercado.js');
    const Par = await importar('paredes.js'), V = await importar('vulcao-solido.js'), { CFG } = await importar('config.js');
    const { tris, caixa } = V.lerTriangulosDoGLB(fs.readFileSync(GLB)), s = Ob.PROPS.mercado.altura / (caixa.max[1] - caixa.min[1]);
    const cx = (caixa.max[0] + caixa.min[0]) / 2, cz = (caixa.max[2] + caixa.min[2]) / 2;
    mundos = [];
    for (const semente of SEMENTES) {
      const t = await Bots.createBotTerrain(semente);
      const m = Par.construirMundoSolido({ worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
      const ob = Ob.construirObstaculos({ worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt, biomeAt: t.biomeAt, noise: (x, z) => t.simplex.noise(x, z),
        WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY, VOLCANO: t.VOLCANO, sitios: m.plano.sites, WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT });
      const r = ob.pois.mercado, A = M.assentamento(r, t.heightAt), P = new Float64Array(tris.length);
      for (let i = 0; i < tris.length; i += 3) { P[i] = (tris[i] - cx) * s; P[i + 1] = (tris[i + 1] - caixa.min[1]) * s; P[i + 2] = (tris[i + 2] - cz) * s; }
      const P0 = P.slice(); M.assentarVertices(P, A);
      for (const [x0, x1, y0, y1, z0, z1] of M.baseDoMercado(A)) for (const f of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) (m.base ||= []).push([[f[0], y0, f[1]], [f[2], y0, f[3]], [f[2], y1, f[3]]], [[f[0], y0, f[1]], [f[2], y1, f[3]], [f[0], y1, f[1]]]);
      const T = m.base.slice(); for (let i = 0; i < P.length; i += 9) T.push([0, 3, 6].map(k => [P[i + k], P[i + k + 1], P[i + k + 2]]));
      const c = Math.cos(r.ry), sn = Math.sin(r.ry), noMundo = (x, z) => [r.x + x * c + z * sn, r.z - x * sn + z * c];
      mundos.push({ semente, t, r, A, T, P0, P, noMundo, alt: (x, z) => t.heightAt(...noMundo(x, z)) - A.chao, solidos: ob.solidos.filter(o => o.sourceId === 'mercado') });
    }
  });
  /* a cota mais baixa da peça solta em volta de (x, z), no eixo do modelo; as caixas da base (as 16 primeiras) ficam de fora */
  const pe = (T, x, z, R) => { let m = Infinity; for (const t of T.slice(16)) for (const p of t) if (Math.hypot(p[0] - x, p[2] - z) < R && !(p[0] < 3.045 && Math.abs(p[2]) < 4.3)) m = Math.min(m, p[1]); return m; };

  it('nada boia: a base chega ao chão em toda a borda, e os potes pousam na areia', () => {
    for (const { semente, T, A, alt } of mundos) {
      const [x0, x1, y0, , z0, z1] = M.baseDoMercado(A)[0]; let vao = 0;
      for (let i = 0; i <= 20; i++) for (const [x, z] of [[x0 + (x1 - x0) * i / 20, z0], [x0 + (x1 - x0) * i / 20, z1], [x0, z0 + (z1 - z0) * i / 20], [x1, z0 + (z1 - z0) * i / 20]]) vao = Math.max(vao, y0 - alt(x, z));
      assert.ok(vao <= 0, `semente ${semente}: ${vao.toFixed(2)} m de ar debaixo da base`);
      // o meio de cada pote (os caixotes têm o caso deles, abaixo)
      for (const [nome, x, z, R] of [['pote', 2.52, -5.41, 0.7], ['pote', 3.72, -4.2, 0.77], ['garrafa', 1.13, 4.96, 0.5], ['garrafa', 1.24, -4.99, 0.41]]) {
        const v = pe(T, x, z, R) - alt(x, z);
        assert.ok(v <= 0.02 && v > -0.8, `semente ${semente}: o ${nome} de (${x}; ${z}) fica a ${v.toFixed(2)} m do chão`);
      }
    }
  });

  /* Os três caixotes de um lado desciam num bloco só, pelo canto mais fundo dos dois de baixo: na encosta um
     deles ficava até 0,89 m dentro da areia, de 1,16 m de altura. Agora cada um pousa no seu chão, e o de cima
     fica apoiado. O caixote se acha na malha ORIGINAL, pelo lugar dele no modelo: [x, z, graus, base, topo] */
  it('cada caixote pousa no seu chão, inteiro, e o de cima fica apoiado num de baixo', () => {
    const BAIXO = [[-0.305, -5.115, 50, 0.03, 1.19], [-1.81, -5.01, 70, 0.03, 1.19], [-0.305, 5.555, 50, 0.03, 1.19]], CIMA = [-1, -5.09, 19, 1.23, 2.39];
    for (const { semente, P0, P, alt } of mundos) {
      let estica = 0;
      for (let i = 0; i < P.length; i += 9) for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) { const lado = Q => Math.hypot(Q[i + a] - Q[i + b], Q[i + a + 1] - Q[i + b + 1], Q[i + a + 2] - Q[i + b + 2]); estica = Math.max(estica, Math.abs(lado(P) - lado(P0))); }
      assert.ok(estica < 1e-6, `semente ${semente}: um triângulo da malha esticou ${estica.toFixed(2)} m`);
      const caixote = ([cx, cz, g, y0, y1]) => {
        const c = Math.cos(g * Math.PI / 180), s = Math.sin(g * Math.PI / 180), V = [];
        for (let i = 0; i < P0.length; i += 3) { const dx = P0[i] - cx, dz = P0[i + 2] - cz; if (P0[i + 1] > y0 - 0.02 && P0[i + 1] < y1 + 0.02 && Math.abs(dx * c + dz * s) < 0.6 && Math.abs(dz * c - dx * s) < 0.6) V.push(i); }
        assert.ok(V.length >= 24, `só ${V.length} pontos do caixote de (${cx}; ${cz})`);
        const d = [0, 1, 2].map(k => P[V[0] + k] - P0[V[0] + k]);
        return { V, x: cx + d[0], z: cz + d[2], base: y0 + d[1], topo: y1 + d[1] };
      };
      const baixo = BAIXO.map(c => {
        const b = caixote(c), folga = Math.max(...b.V.filter(i => P[i + 1] < b.base + 0.03).map(i => P[i + 1] - alt(P[i], P[i + 2])));
        assert.ok(folga > -0.08 && folga < 0.03, `semente ${semente}: o canto mais à vista do caixote de (${c[0]}; ${c[1]}) está a ${folga.toFixed(2)} m do chão`);
        return b;
      });
      const c = caixote(CIMA), nivel = Math.abs(baixo[0].topo - baixo[1].topo);
      const sob = baixo.slice(0, 2).filter(b => c.base - b.topo > -0.02 && c.base - b.topo < 0.12);
      assert.ok(sob.length && (nivel < 0.08 || sob.some(b => Math.hypot(b.x - c.x, b.z - c.z) < 0.25)), `semente ${semente}: o de cima ficou no ar (degrau de ${nivel.toFixed(2)} m entre os de baixo)`);
    }
  });

  it('a bala passa onde é aberto e para onde há desenho', () => {
    let n = 0, noAr = 0, atravessa = 0, sorte = 7; const rnd = () => (sorte = (sorte * 48271) % 2147483647) / 2147483647;
    const { r, T, A, solidos } = mundos[0], c = Math.cos(r.ry), sn = Math.sin(r.ry), malhas = solidos.filter(o => o.malha), ex = [];
    assert.ok(malhas.length, 'o mercado não tem malha de bala');
    for (let i = 0; i < 4000; i++) {
      // de fora, a 9–14 m, para um ponto da barraca até 5 m de altura
      const a = rnd() * 2 * Math.PI, d = 9 + rnd() * 5, o = [Math.cos(a) * d, 0.6 + rnd() * 3, Math.sin(a) * d], q = [-4 + rnd() * 7.5, 0.3 + rnd() * 5, -5.5 + rnd() * 11], v = q.map((x, k) => (x - o[k]) * 1.8);
      let t = Infinity;
      for (const [p0, p1, p2] of T) { const e1 = p1.map((x, k) => x - p0[k]), e2 = p2.map((x, k) => x - p0[k]), h = [v[1] * e2[2] - v[2] * e2[1], v[2] * e2[0] - v[0] * e2[2], v[0] * e2[1] - v[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-12) continue;
        const w = o.map((x, k) => x - p0[k]), u = (w[0] * h[0] + w[1] * h[1] + w[2] * h[2]) / det; if (u < 0 || u > 1) continue; const g = [w[1] * e1[2] - w[2] * e1[1], w[2] * e1[0] - w[0] * e1[2], w[0] * e1[1] - w[1] * e1[0]], y = (v[0] * g[0] + v[1] * g[1] + v[2] * g[2]) / det; if (y < 0 || u + y > 1) continue;
        const k = (e2[0] * g[0] + e2[1] * g[1] + e2[2] * g[2]) / det; if (k > 1e-6 && k < t) t = k; }
      const O = [r.x + o[0] * c + o[2] * sn, A.chao + o[1], r.z - o[0] * sn + o[2] * c], D = [v[0] * c + v[2] * sn, v[1], -v[0] * sn + v[2] * c];
      let b = Infinity; for (const m of malhas) { const h = Ob.retaNaMalha(m.malha, ...O, ...D); if (h && h.t < b) b = h.t; }
      const L = Math.hypot(...v), dif = (Math.min(t, 1) - Math.min(b, 1)) * L; n++;
      if (dif > 0.2) { noAr++; if (ex.length < 6) ex.push(['no ar', +dif.toFixed(2), q.map(x => +x.toFixed(1))]); } else if (dif < -0.2) { atravessa++; if (ex.length < 6) ex.push(['atravessa', +dif.toFixed(2), q.map(x => +x.toFixed(1))]); }
    }
    assert.ok(noAr <= n * 0.03 && atravessa <= n * 0.03, `de ${n} tiros, ${noAr} param no ar e ${atravessa} atravessam o desenho: ${JSON.stringify(ex)}`);
  });

  it('o corpo encosta na borda do estrado: nem entra nas pontas, nem bate no ar', () => {
    for (const { semente, r, solidos, noMundo } of mundos) {
      const L = solidos.filter(o => o.corpo !== false), [x0, x1, z0, z1] = [-4.46, 3.04, -4.66, 4.58]; let entra = 0, ar = 0;
      const livre = (x, z) => { const [X, Z] = noMundo(x, z); return Math.min(...L.map(o => Math.hypot(X - o.x, Z - o.z) - o.r)); };
      assert.ok(Math.hypot(r.x - r.sitio.x, r.z - r.sitio.z) < 1e-9);
      for (let i = 1; i < 40; i++) for (const [x, z, nx, nz] of [[x0 + (x1 - x0) * i / 40, z0, 0, -1], [x0 + (x1 - x0) * i / 40, z1, 0, 1], [x0, z0 + (z1 - z0) * i / 40, -1, 0], [x1, z0 + (z1 - z0) * i / 40, 1, 0]]) {
        let d = 0; while (livre(x - nx * d, z - nz * d) > 0 && d < 3) d += 0.05; entra = Math.max(entra, d);
        if (z > -3 && z < 4 && Math.abs(x + 0.7) > 3.6) ar = Math.max(ar, -livre(x + nx * 0.1, z + nz * 0.1));   // nos lados compridos não há peça solta
      }
      assert.ok(entra <= 0.35, `semente ${semente}: o corpo entra ${entra.toFixed(2)} m na barraca`);
      assert.ok(ar <= 0, `semente ${semente}: o corpo bate ${ar.toFixed(2)} m antes da borda`);
      for (let x = x0 + 0.5; x < x1 - 0.5; x += 0.3) for (let z = z0 + 0.5; z < z1 - 0.5; z += 0.3) assert.ok(livre(x, z) < 0, `buraco no meio: (${x.toFixed(1)}; ${z.toFixed(1)})`);
    }
  });
});
