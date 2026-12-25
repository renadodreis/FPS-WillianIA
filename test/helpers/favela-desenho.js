/* ================================================================
   A FAVELA DESENHADA, EM NODE: as malhas de verdade de js/faveladesenho.js sobre
   o relevo de verdade da semente. Só a tela de pintar é de mentira: o atlas sai
   em branco, e nada aqui julga cor de textura.
   ================================================================ */
'use strict';
const Bots = require('../../scripts/bots.js');
const { importar } = require('./pve-mundo.js');

const prontas = new Map();
function telaDeMentira() {
  if (globalThis.document) return;
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (t, k, v) => ((t[k] = v), true) });
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
}
/* `tinta` leva a montagem até o fim, com as texturas; `sorteios` conta os `Math.random` dela (os objetos do three nascem antes, no `noSeed` do jogo) */
async function favelaDesenhada(semente = 424242, { celular = false, guarda = true, tinta = false } = {}) {
  const chave = `${semente}|${celular}`;
  if (prontas.has(chave)) return prontas.get(chave);
  telaDeMentira();
  const THREE = await import('three'), F = await importar('favela.js'), D = await importar('faveladesenho.js');
  const t = await Bots.createBotTerrain(semente), m = F.montadaDe(t.heightAt);
  const desenho = D.desenharFavela({ scene: new THREE.Scene(), montada: m, heightAt: t.heightAt, csmMat: x => x, celular });
  const sorteio = Math.random; let sorteios = 0; Math.random = () => { sorteios++; return sorteio(); };
  try { for (let q; !(q = desenho.monta.next()).done;) if (!tinta && q.value === 'malha') break; } finally { Math.random = sorteio; }
  const pronta = { t, m, desenho, THREE, sorteios, malhas: desenho.malhas.filter(q => q.isMesh) };
  if (guarda) prontas.set(chave, pronta);
  return pronta;
}

/* o eixo da pista perto do morro, da polilinha do circuito: [ax, az, bx, bz] por trecho, no sentido dela */
function eixoDaPista(t) {
  const P = t.heightAt.pista.circuito.pontos, l = [];
  P.forEach((p, i) => { const q = P[(i + 1) % P.length]; if (p.x > 400 && p.z > -140 && p.z < 190) l.push([p.x, p.z, q.x, q.z]); });
  return l;
}
/* metros até o eixo; negativo do lado de lá da estrada (o morro fica a leste) */
function doEixo(eixo, x, z) {
  let m = Infinity, lado = 1;
  for (const [ax, az, bx, bz] of eixo) {
    const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), px = ax + dx * k, pz = az + dz * k, d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < m) { m = d; lado = x >= px ? 1 : -1; }
  }
  return Math.sqrt(m) * lado;
}
/* a malha em retalhos: um por triângulo, com o que ele mostra ({ v, n, area, meio, pele, luz, bits, cor, uv, malha }), em células de 2 m.
   `piso(x, z, teto)` é a face de cima mais alta ali: [altura, retalho, uv.x no ponto]; `reta(o, d, ate)`, a primeira face de frente: [metros, retalho] */
function leitura(malhas) {
  const G = 2, cel = (x, z) => Math.floor(x / G) * 4096 + Math.floor(z / G), todos = [], grade = new Map();
  for (const m of malhas) {
    const g = m.geometry, [P, T, C, U] = ['position', 'aPele', 'color', 'uv'].map(k => g.attributes[k].array), I = g.index.array;
    for (let i = 0; i < I.length; i += 3) {
      const j = [I[i], I[i + 1], I[i + 2]], k = j[0] * 4, v = j.map(q => [P[q * 3], P[q * 3 + 1], P[q * 3 + 2]]), n = cruz(menos(v[1], v[0]), menos(v[2], v[0])), a = Math.hypot(...n);
      const r = { v, n: n.map(q => q / a), area: a / 2, meio: [0, 1, 2].map(q => (v[0][q] + v[1][q] + v[2][q]) / 3), pele: T[k], luz: T[k + 2], bits: T[k + 3], cor: [C[k], C[k + 1], C[k + 2]], uv: j.map(q => [U[q * 2], U[q * 2 + 1]]), malha: m.name }; todos.push(r);
      const X = v.map(p => p[0]), Z = v.map(p => p[2]);
      for (let c = Math.floor(Math.min(...X) / G); c <= Math.max(...X) / G; c++) for (let d = Math.floor(Math.min(...Z) / G); d <= Math.max(...Z) / G; d++) { const q = c * 4096 + d; if (!grade.has(q)) grade.set(q, []); grade.get(q).push(r); }
    }
  }
  const piso = (x, z, teto) => {
    let m = [-Infinity];
    for (const r of grade.get(cel(x, z)) || []) {
      if (r.n[1] < 0.2 || r.bits & 16) continue;                     // o que balança no vento (16) é folha, e não piso
      const [a, b, c] = r.v, d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]), u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, w = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
      if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
      const y = u * a[1] + w * b[1] + (1 - u - w) * c[1]; if (y < teto && y > m[0]) m = [y, r, u * r.uv[0][0] + w * r.uv[1][0] + (1 - u - w) * r.uv[2][0]];
    }
    return m;
  };
  const bate = (o, d, [a, b, c]) => { const e = menos(b, a), f = menos(c, a), p = cruz(d, f), det = ponto(e, p); if (det < 1e-9) return Infinity; const s = menos(o, a), u = ponto(s, p) / det, q = cruz(s, e), w = ponto(d, q) / det, t = ponto(f, q) / det; return u >= 0 && w >= 0 && u + w <= 1 && t > 1e-4 ? t : Infinity; };
  const reta = (o, d, ate) => { let m = ate, quem = null; const vistas = new Set(); for (let k = 0; k <= m + 0.6; k += 0.5) { const c = cel(o[0] + d[0] * k, o[2] + d[2] * k); if (vistas.has(c)) continue; vistas.add(c); for (const r of grade.get(c) || []) { const t = bate(o, d, r.v); if (t < m) { m = t; quem = r; } } } return [m, quem]; };
  return { todos, piso, reta };
}
const menos = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], ponto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
module.exports = { favelaDesenhada, leitura, eixoDaPista, doEixo, importar };
