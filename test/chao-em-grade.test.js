/* ================================================================
   groundAt por GRADE (js/terrain.js) = varredura da lista inteira.

   A referência aqui é a regra escrita de novo, lendo `platforms` item a item:
   piso plano, rampa linear nos dois eixos, rampa com heightAt e superfície por
   (x, z). Os pisos cobrem canto de célula, coordenada negativa e piso maior que
   a célula; e a lista muda no meio (é o que a cidade faz ao cair e voltar).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function sorteador(s) {
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

describe('groundAt em grade', () => {
  let T, rnd;
  before(async () => {
    const { createTerrain } = await import('../js/terrain.js');
    const orig = Math.random; Math.random = sorteador(424242);
    T = createTerrain({ lerp, clamp }); Math.random = orig;
    T.buildHeightGrid(1100);
    rnd = sorteador(7);
    for (let i = 0; i < 420; i++) T.platforms.push(piso(i));
  });

  function piso(i) {
    // um terço cai em múltiplo exato de 8 m: a borda da célula é onde a grade erraria
    const q = v => (i % 3 === 0 ? Math.round(v / 8) * 8 : v);
    const x0 = q(rnd() * 400 - 200), z0 = q(rnd() * 400 - 200), x1 = x0 + (i % 40 === 0 ? 60 : 1 + rnd() * 14), z1 = z0 + 1 + rnd() * 14;
    const y = T.heightAt((x0 + x1) / 2, (z0 + z1) / 2) + rnd() * 9, base = { x0, x1, z0, z1, y, city: i % 5 === 0 };
    if (i % 7 === 1) return { ...base, ramp: true, axis: i % 2 ? 'x' : 'z', y0: y, y1: y + 3 };
    if (i % 11 === 2) return { ...base, ramp: true, axis: 'z', heightAt: z => y + Math.sin(z) * 0.4 };
    if (i % 13 === 3) return { ...base, superficie: (x, z) => (x > (x0 + x1) / 2 ? y + (z - z0) * 0.1 : -Infinity) };
    return base;
  }
  function porLista(x, z, curY) {
    let g = T.heightAt(x, z);
    for (const p of T.platforms) {
      if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
      let top = p.y;
      if (p.superficie) { top = p.superficie(x, z); if (!(top > -Infinity)) continue; }
      else if (p.ramp && p.heightAt) top = p.heightAt(p.axis === 'x' ? x : z);
      else if (p.ramp) top = lerp(p.y0, p.y1, clamp(p.axis === 'x' ? (x - p.x0) / (p.x1 - p.x0) : (z - p.z0) / (p.z1 - p.z0), 0, 1));
      if (top > g && top <= curY + 0.65) g = top;
    }
    return g;
  }
  function compara(n) {
    let difs = 0, pior = 0, emPiso = 0;
    for (let i = 0; i < n; i++) {
      // metade dos pontos nasce nas quinas e bordas dos próprios pisos
      const p = T.platforms[Math.floor(rnd() * T.platforms.length)], borda = i % 2;
      const x = borda ? (rnd() < 0.5 ? p.x0 : p.x1) : rnd() * 420 - 210, z = borda ? (rnd() < 0.5 ? p.z0 : p.z1) : rnd() * 420 - 210;
      const curY = T.heightAt(x, z) + rnd() * 12;
      const a = T.groundAt(x, z, curY), b = porLista(x, z, curY);
      if (b > T.heightAt(x, z)) emPiso++;
      if (a !== b) { difs++; pior = Math.max(pior, Math.abs(a - b)); }
    }
    return { difs, pior, emPiso };
  }

  it('dá a mesma altura que a lista inteira, inclusive na borda da célula', () => {
    const r = compara(20000);
    assert.ok(r.emPiso > 5000, `só ${r.emPiso} pontos caíram em piso: a comparação não exercita a grade`);
    assert.equal(r.difs, 0, `${r.difs} de 20000 pontos diferentes, pior ${r.pior.toFixed(3)} m`);
  });

  it('acompanha a lista que muda: a cidade cai, volta, e um piso troca pelo outro', () => {
    compara(10);                                                       // grade montada antes da mudança
    const salvos = T.platforms.filter(p => p.city);
    for (let i = T.platforms.length - 1; i >= 0; i--) if (T.platforms[i].city) T.platforms.splice(i, 1);
    assert.equal(compara(6000).difs, 0, 'cidade destruída');
    for (const p of salvos) T.platforms.push(p);
    assert.equal(compara(6000).difs, 0, 'cidade restaurada');
    T.platforms.pop(); T.platforms.push(piso(9999));                    // mesmo tamanho, outro piso no fim
    assert.equal(compara(6000).difs, 0, 'piso trocado com o mesmo tamanho de lista');
  });
});
