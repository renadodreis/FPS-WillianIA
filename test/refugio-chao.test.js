/* ================================================================
   O REFÚGIO NA ÁRVORE NO CHÃO. O modelo é uma ILHA de pedra com a árvore em
   cima: apoiado pela ponta de baixo, o gramado dela ficava 3 m no ar. E o que
   segurava o corpo e a bala era um cilindro de 3,7 m de raio em volta de um
   tronco de meio metro: parede invisível, e bala parando no ar.

   ÂNCORA: os triângulos do GLB lidos do disco, na transformação do placeProp
   (escala pela altura, centro da caixa no lugar, giro ry). O que está sob
   teste é js/obstaculos.js (PROPS.refugio e os sólidos dele); que o cliente
   registra os mesmos sólidos é de test/paridade-semente/obstaculos-paridade.js.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Bots = require('../scripts/bots.js');
const { importar } = require('./helpers/pve-mundo');

const SEMENTES = [424242, 1, 7, 99, 987654, 20260928];
const GLB = path.join(__dirname, '../assets/models/Cenários/low_poly_tree_house.glb');

describe('refúgio na árvore: a ilha assenta no chão, e o que segura é o que se vê', () => {
  let mundos;
  before(async () => {
    const [Ob, Par, V, { CFG }] = [await importar('obstaculos.js'), await importar('paredes.js'), await importar('vulcao-solido.js'), await importar('config.js')];
    const { tris, caixa } = V.lerTriangulosDoGLB(fs.readFileSync(GLB)), P = Ob.PROPS.refugio;
    const s = P.altura / (caixa.max[1] - caixa.min[1]), cx = (caixa.max[0] + caixa.min[0]) / 2, cz = (caixa.max[2] + caixa.min[2]) / 2;
    mundos = [];
    for (const semente of SEMENTES) {
      const t = await Bots.createBotTerrain(semente);
      const m = Par.construirMundoSolido({ worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
      const ob = Ob.construirObstaculos({ worldSeed: semente, heightAt: t.heightAt, slopeAt: t.slopeAt, biomeAt: t.biomeAt, noise: (x, z) => t.simplex.noise(x, z),
        WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY, VOLCANO: t.VOLCANO, sitios: m.plano.sites, WORLD_SIZE: CFG.WORLD_SIZE, TREE_COUNT: CFG.TREE_COUNT, ROCK_COUNT: CFG.ROCK_COUNT });
      const r = ob.pois.refugio; if (!r) continue;
      const chao = t.heightAt(r.x, r.z), c = Math.cos(r.ry), sn = Math.sin(r.ry), T = [];
      for (let i = 0; i < tris.length; i += 9) T.push([0, 3, 6].map(k => { const x = (tris[i + k] - cx) * s, z = (tris[i + k + 2] - cz) * s;
        return [x * c + z * sn, chao + (tris[i + k + 1] - caixa.min[1]) * s - (P.afunda || 0), -x * sn + z * c]; }));   // em volta do lugar; y no mundo
      mundos.push({ semente, t, r, chao, T, solidos: ob.solidos.filter(o => o.sourceId === 'refúgio') });
    }
    assert.ok(mundos.length >= 4, `pré-condição: refúgio em ${mundos.length} de ${SEMENTES.length} sementes`);
  });
  /* alturas das faces do desenho na vertical de (x, z) */
  const naVertical = (T, x, z) => { const ys = [];
    for (const [a, b, c] of T) { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) ys.push(u * a[1] + v * b[1] + (1 - u - v) * c[1]); } return ys; };
  /* primeira face na horizontal de altura y, de fora (a `de` metros) para o eixo (ex, ez) */
  const primeira = (T, y, ang, ex, ez, de = 8) => { const dx = -Math.cos(ang), dz = -Math.sin(ang), ox = ex - dx * de, oz = ez - dz * de; let m = Infinity;
    for (const t of T) { const p = []; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if ((a[1] - y) * (b[1] - y) < 0) { const f = (y - a[1]) / (b[1] - a[1]); p.push([a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f]); } }
      if (p.length < 2) continue; const n = q => (q[0] - ox) * -dz + (q[1] - oz) * dx, na = n(p[0]), nb = n(p[1]); if (na * nb > 0 || na === nb) continue;
      const f = na / (na - nb), d = (p[0][0] + (p[1][0] - p[0][0]) * f - ox) * dx + (p[0][1] + (p[1][1] - p[0][1]) * f - oz) * dz; if (d > 0 && d < m) m = d; } return m; };

  it('a borda da ilha desce até o chão em toda a volta, e o gramado dela fica rente', () => {
    for (const { semente, t, r, chao, T } of mundos) {
      let vao = 0, alto = 0;
      for (let k = 0; k < 24; k++) for (const raio of [0.6, 1, 1.4]) {
        const a = k * Math.PI / 12, x = Math.cos(a) * raio, z = Math.sin(a) * raio, h = t.heightAt(r.x + x, r.z + z), ys = naVertical(T, x, z).filter(y => y < h + 4);
        if (!ys.length) continue;
        vao = Math.max(vao, Math.min(...ys) - h);
      }
      // o gramado do modelo vai até 3,37 m da ponta de baixo: 0,4 m acima do chão do lugar (acima disso é raiz e escada)
      for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, x = Math.cos(a) * 1.55, z = Math.sin(a) * 1.55, h = t.heightAt(r.x + x, r.z + z), ys = naVertical(T, x, z).filter(y => y < chao + 0.4); if (ys.length) alto = Math.max(alto, Math.max(...ys) - h); }
      assert.ok(vao <= 0.02, `semente ${semente}: ${vao.toFixed(2)} m de ar debaixo da ilha`);
      assert.ok(alto <= 0.8, `semente ${semente}: a beira do gramado fica ${alto.toFixed(2)} m acima do chão`);
    }
  });

  it('a bala para no tronco, não no ar em volta dele', () => {
    const { r, chao, T, solidos } = mundos[0], fator = 0.8, dif = [];
    const bala = solidos.filter(o => o.bala !== false), ex = bala[0].x - r.x, ez = bala[0].z - r.z;
    // de 1 m para cima há tronco em toda volta; abaixo disso são os arcos das raízes, vazados
    for (let h = 1.05; h <= 3.3; h += 0.25) for (let k = 0; k < 24; k++) {
      const a = k * Math.PI / 12, y = chao + h, desenho = primeira(T, y, a, ex, ez);
      let solido = Infinity;
      for (const o of bala) { if (o.y1 !== undefined && (y < o.y0 || y >= o.y1)) continue; const dx = -Math.cos(a), dz = -Math.sin(a), cx = ex - dx * 8 - (o.x - r.x), cz = ez - dz * 8 - (o.z - r.z), B = cx * dx + cz * dz, D = B * B - (cx * cx + cz * cz - o.r * o.r * fator); if (D > 0) solido = Math.min(solido, -B - Math.sqrt(D)); }
      assert.ok(Number.isFinite(solido), `${h.toFixed(2)} m do chão, ${k * 15}°: a bala atravessa o tronco`);
      dif.push(desenho - solido);
    }
    const noAr = dif.filter(d => d > 0.1).length, pior = Math.max(...dif);
    assert.ok(pior <= 0.25 && noAr <= dif.length * 0.05, `${noAr} de ${dif.length} tiros param no ar (pior ${pior.toFixed(2)} m antes do desenho)`);
  });

  it('o corpo encosta no que se vê: tronco de um lado, escada do outro', () => {
    const { r, chao, T, solidos } = mundos[0], [c] = solidos.filter(o => o.corpo !== false), folga = [];
    assert.ok(c && c.corpoAte > chao + 5, 'a casa em cima do tronco segura quem cai do helicóptero');
    for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, ex = c.x - r.x, ez = c.z - r.z; let d = Infinity; for (let h = 0.3; h <= 1.8; h += 0.25) d = Math.min(d, primeira(T, chao + h, a, ex, ez)); folga.push(8 - c.r - d); }
    const pior = Math.min(...folga);   // negativo: tantos metros de parede invisível
    assert.ok(pior >= -0.65 && Math.max(...folga) <= 0.5, `parede invisível de ${(-pior).toFixed(2)} m; o corpo entra ${Math.max(...folga).toFixed(2)} m no desenho`);
  });
});
