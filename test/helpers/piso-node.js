/* ================================================================
   O QUE SE PISA, EM NODE: o relevo e as paredes de verdade (pve-mundo) mais os
   pisos que o cliente empilha em `platforms` — pátio e adarve do castelo, torres
   de vigia, Torre Nexus, telhados da cidade, ponte, paradas e a rocha do vulcão
   (js/structures.js, js/castle.js, js/volcano.js) — e as árvores e pedras na
   grade do cliente.

   A RÉGUA é escrita à mão aqui (`piso`, `livre`, `inunda`), lendo item a item as
   listas do mundo: nenhum teste compara js/entrega.js consigo mesmo.
   ================================================================ */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { mundoReal, comEstruturas, importar } = require('./pve-mundo');
const Bots = require('../../scripts/bots.js');

const _cache = new Map();
async function mundoComPisos(semente = 424242) {
  if (_cache.has(semente)) return _cache.get(semente);
  const { t, mundo, paredes } = await mundoReal(semente);
  const [Cas, Tor, Par, Est, Vul] = await Promise.all(['castle.js', 'watchtower.js', 'paradas.js', 'estrada.js', 'vulcao-solido.js'].map(importar));
  const S = await comEstruturas(paredes), P = t.platforms, poe = l => { for (const p of l) P.push(p); };
  const castelo = Cas.castleGeometry({ center: mundo.plano.forte, heightAt: t.heightAt });
  poe(castelo.walkSurfaces);
  for (const o of mundo.plano.torres) poe(Tor.towerPlatforms(o.x, o.z, o.y));
  poe(mundo.cidade.nexus.ops.filter(o => o.plataforma).map(o => o.plataforma));
  poe(mundo.cidade.lotes.map(({ volume: v }) => ({ x0: v.x - v.w / 2, x1: v.x + v.w / 2, z0: v.z - v.d / 2, z1: v.z + v.d / 2, y: v.y + v.h / 2 })));
  const pista = Est.pistaDoRelevo(t.heightAt);
  P.push(Par.pisoDaPonte(pista.ponte)); poe(Par.paradasDe(pista, t.heightAt).pisos);
  const vulcao = Vul.montarVulcao(fs.readFileSync(path.join(__dirname, '..', '..', Vul.VULCAO_GLB)), t.VOLCANO);
  P.push({ x0: vulcao.x0, x1: vulcao.x0 + vulcao.nx * vulcao.celula, z0: vulcao.z0, z1: vulcao.z0 + vulcao.nz * vulcao.celula,
    superficie: (x, z) => Vul.chaoDoVulcao(vulcao, x, z, t.heightAt, t.VOLCANO) });
  const { solidos } = await Bots.createBotObstacles(semente, t, mundo.plano);
  for (const { x, z, r, ...meta } of solidos) t.addObstacle(x, z, r, meta);

  /* ---------------- régua ---------------- */
  const piso = (x, z, y) => {
    let g = t.heightAt(x, z);
    for (const p of P) {
      if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
      let topo = p.y;
      if (p.superficie) topo = p.superficie(x, z);
      else if (p.ramp && p.heightAt) topo = p.heightAt(p.axis === 'x' ? x : z);
      else if (p.ramp) { const k = p.axis === 'x' ? (x - p.x0) / (p.x1 - p.x0) : (z - p.z0) / (p.z1 - p.z0); topo = p.y0 + (p.y1 - p.y0) * Math.max(0, Math.min(1, k)); }
      if (topo > g && topo <= y + 0.65) g = topo;
    }
    return g;
  };
  /* o corpo de 40 cm de raio e 1,7 m cabe em pé ali? */
  const livre = (x, y, z, r = 0.4) => {
    for (const b of paredes) {
      if (b.noCollide || y + 1.7 < b.y0 || y >= b.y1 - 0.12) continue;
      const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1);
      if (dx * dx + dz * dz < r * r) return false;
    }
    for (const o of solidos) {
      if (o.corpo === false || Math.hypot(o.x - x, o.z - z) >= o.r + r) continue;
      const topo = o.corpoAte ?? o.y1 ?? t.heightAt(o.x, o.z) + 3.4;
      if (y <= topo + 1.7 && !(o.y0 !== undefined && y + 1.7 < o.y0)) return false;
    }
    return true;
  };
  /* a pé a partir de `f`, em passos de 0,25 m: quais dos `alvos` ficam a um braço? */
  const inunda = (f, alvos, raio = 6) => {
    const y0 = piso(f.x, f.z, f.y + 0.3), ok = alvos.map(() => false), visto = new Set(['0,0,' + Math.round(y0 / 0.4)]), fila = [[0, 0, y0]], R2 = (raio / 0.25) ** 2;
    for (let q = 0; q < fila.length; q++) {
      const [i, k, y] = fila[q], X = f.x + i * 0.25, Z = f.z + k * 0.25;
      alvos.forEach((a, j) => { if (!ok[j] && Math.hypot(a.x - X, a.z - Z) < 0.6 && Math.abs(a.y - y) < 0.7) ok[j] = true; });
      if (ok.every(Boolean)) break;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const I = i + a, K = k + b, x = f.x + I * 0.25, z = f.z + K * 0.25;
        if (I * I + K * K > R2) continue;
        const ny = piso(x, z, y), c = I + ',' + K + ',' + Math.round(ny / 0.4);
        if (Math.abs(ny - y) > 0.66 || visto.has(c) || !livre(x, ny, z)) continue;
        visto.add(c); fila.push([I, K, ny]);
      }
    }
    return ok;
  };
  const out = { t, mundo, S, castelo, pista, vulcao, solidos, piso, livre, inunda,
    entrega: { groundAt: t.groundAt, heightAt: t.heightAt, collide: S.collide, obstaclesNear: t.obstaclesNear, WATER_LEVEL: t.WATER_LEVEL } };
  _cache.set(semente, out);
  return out;
}
const sorteador = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
module.exports = { mundoComPisos, sorteador, importar };
