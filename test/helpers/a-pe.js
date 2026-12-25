/* ================================================================
   ATÉ ONDE O JOGADOR VAI A PÉ, E EM QUANTO TEMPO.

   Enche uma grade de 0,25 m com as regras do corpo (game.js): raio 0,42, 1,7 m
   de altura, sobe degrau de até 0,65 m, cai de qualquer altura, corre a 8,6 m/s,
   pula 1,6 m para cima e, correndo, por cima de um vão, ou desce da beirada devagar,
   rente à parede. O chão é o `groundAt` do jogo e as paredes são as do jogo; as rotas
   da favela (`caminhos`) não entram na conta: é por isso que ela serve de prova para elas.

   Estado = casa da grade + altura em passos de 0,5 m (a laje e o beco debaixo
   dela são dois estados). O tempo é o do caminho mais curto na grade de 16
   direções, que alonga uma reta em até 2,7 %: nunca encurta.
   ================================================================ */
'use strict';
const P = 0.25, R = 0.41, ALTO = 1.7, DEGRAU = 0.65, VEL = 8.6, PULO = 1.6, V0 = 8.4, G = 22, CEL = 4;

const VIZ = [];
for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if ((a || b) && (a % 2 || b % 2)) VIZ.push([a, b, Math.hypot(a, b) * P]);
const RUMOS = Array.from({ length: 16 }, (_, k) => [Math.cos(k * Math.PI / 8), Math.sin(k * Math.PI / 8)]);

/* `area` {x0,x1,z0,z1}; `t` = terreno com os pisos já em `t.platforms`; `fechado(x, z, y)`
   corta um lugar (para medir uma rota sem a outra) */
function criarPasseio({ t, paredes, area, pulo = true, fechado = null }) {
  const { x0, z0 } = area, nx = Math.round((area.x1 - x0) / P) + 1, nz = Math.round((area.z1 - z0) / P) + 1, grade = new Map();
  for (const w of paredes) {
    if (w.noCollide || w.x1 < x0 - 1 || w.x0 > area.x1 + 1 || w.z1 < z0 - 1 || w.z0 > area.z1 + 1) continue;
    for (let a = Math.floor((w.x0 - 0.5) / CEL); a <= Math.floor((w.x1 + 0.5) / CEL); a++)
      for (let b = Math.floor((w.z0 - 0.5) / CEL); b <= Math.floor((w.z1 + 0.5) / CEL); b++) { const k = a * 4096 + b; if (!grade.has(k)) grade.set(k, []); grade.get(k).push(w); }
  }
  const nada = [];
  const bate = (x, y, z) => {
    for (const w of grade.get(Math.floor(x / CEL) * 4096 + Math.floor(z / CEL)) || nada) {
      if (y + ALTO < w.y0 || y >= w.y1 - 0.12) continue;
      const cx = x < w.x0 ? w.x0 : x > w.x1 ? w.x1 : x, cz = z < w.z0 ? w.z0 : z > w.z1 ? w.z1 : z;
      if ((x - cx) ** 2 + (z - cz) ** 2 < R * R) return true;
    }
    return false;
  };
  const chave = (i, j, y) => (j * nx + i) * 512 + (Math.round(y * 2) & 511);

  /* de onde se parte: [[x, z, y]] */
  function encher(origens) {
    const custo = new Map(), pos = new Map(), veio = new Map(), arcos = [], fila = [], pronto = new Set();
    const sobe = v => { fila.push(v); let i = fila.length - 1; while (i) { const q = (i - 1) >> 1; if (fila[q][0] <= fila[i][0]) break; [fila[q], fila[i]] = [fila[i], fila[q]]; i = q; } };
    const tira = () => { const v = fila[0], u = fila.pop(); if (fila.length) { fila[0] = u; let i = 0; for (;;) { let q = i; const a = 2 * i + 1, b = a + 1;
      if (a < fila.length && fila[a][0] < fila[q][0]) q = a; if (b < fila.length && fila[b][0] < fila[q][0]) q = b; if (q === i) break; [fila[q], fila[i]] = [fila[i], fila[q]]; i = q; } } return v; };
    const poe = (i, j, y, c, de) => {
      if (fechado && fechado(x0 + i * P, z0 + j * P, y)) return;
      const k = chave(i, j, y); if (de >= 0) arcos.push(de, k);
      if (c < (custo.get(k) ?? Infinity) - 1e-9) { custo.set(k, c); pos.set(k, [i, j, y]); veio.set(k, de); sobe([c, k]); }
    };
    for (const [x, z, y] of origens) poe(Math.round((x - x0) / P), Math.round((z - z0) / P), y, 0, -1);
    while (fila.length) {
      const [c, k] = tira(); if (pronto.has(k)) continue; pronto.add(k);
      const [i, j, y] = pos.get(k), x = x0 + i * P, z = z0 + j * P, par = !(i & 1) && !(j & 1);
      let beira = false;
      for (const [a, b, d] of VIZ) {
        const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz) continue;
        const X = x0 + u * P, Z = z0 + v * P, g = t.groundAt(X, Z, y);
        if (d > 0.3) { const mx = (x + X) / 2, mz = (z + Z) / 2, m = t.groundAt(mx, mz, y); if (bate(mx, Math.max(m, Math.min(y, g)), mz)) { beira = true; continue; } }
        if (g < y - 0.7) beira = true;
        if (bate(X, Math.max(g, y - 0.3), Z)) {
          beira = true;
          if (pulo && par) { const h = t.groundAt(X, Z, y + PULO - DEGRAU); if (h > y + 0.12 && h <= y + PULO && !bate(X, h, Z) && !bate(x, h, z)) poe(u, v, h, c + d / VEL + 0.25, k); }
          continue;
        }
        if (bate(X, g, Z)) { beira = true; continue; }
        poe(u, v, g, c + d / VEL, k);
      }
      if (pulo && beira && par) for (const [dx, dz] of RUMOS) for (let T = 0.05; T < 2.4; T += 0.05) {
        const X = x + dx * VEL * T, Z = z + dz * VEL * T, Y = y + V0 * T - G / 2 * T * T;
        if (X < x0 || X > area.x1 || Z < z0 || Z > area.z1) break;
        const g = t.groundAt(X, Z, Y - 0.5);
        if (g >= Y && T > 0.1) {
          const u = Math.round((X - x0) / P), v = Math.round((Z - z0) / P), xx = x0 + u * P, zz = z0 + v * P, gg = t.groundAt(xx, zz, g);
          if (Math.abs(gg - g) < 0.7 && !bate(X, g, Z) && !bate(xx, gg, zz)) poe(u, v, gg, c + T, k);
          break;
        }
        if (bate(X, Y, Z)) break;
      }
      if (beira) for (const [dx, dz] of RUMOS) for (let d = 0.5; d < 1.1; d += 0.25) {      // um passo para fora da beirada
        const u = Math.round((x + dx * d - x0) / P), v = Math.round((z + dz * d - z0) / P), X = x0 + u * P, Z = z0 + v * P, g = t.groundAt(X, Z, y);
        if (g > y - 0.7 || u < 0 || v < 0 || u >= nx || v >= nz) continue;
        let livre = true; for (let h = y; livre && h > g; h -= 0.8) livre = !bate(X, h, Z);
        if (livre && !bate(X, g, Z)) { poe(u, v, g, c + d / 3 + Math.sqrt(2 * (y - g) / G), k); break; }
      }
    }
    const perto = (x, z, y, folga, f) => {
      const n = Math.round(folga / P), i = Math.round((x - x0) / P), j = Math.round((z - z0) / P); let m = Infinity, km = -1;
      for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const dy of [-0.5, 0, 0.5]) { const q = chave(i + a, j + b, y + dy); if (f(q) < m) { m = f(q); km = q; } }
      return [m, km];
    };
    const de = k => custo.get(k) ?? Infinity;
    return {
      estados: custo.size,
      /* segundos até (x, z, y), com folga em metros */
      tempo: (x, z, y, folga = 0.5) => perto(x, z, y, folga, de)[0],
      caminho(x, z, y, folga = 0.5) { const l = []; let [, k] = perto(x, z, y, folga, de); while (k !== undefined && k !== -1) { const [i, j, h] = pos.get(k); l.push([x0 + i * P, z0 + j * P, h]); k = veio.get(k); } return l.reverse(); },
      /* onde se chega e de onde não se volta às origens: [[x, z, y]] */
      presos() {
        const volta = new Map(); for (let i = 0; i < arcos.length; i += 2) { const a = volta.get(arcos[i + 1]); if (a) a.push(arcos[i]); else volta.set(arcos[i + 1], [arcos[i]]); }
        const bons = new Set(), pilha = []; for (const [k, de0] of veio) if (de0 === -1) { bons.add(k); pilha.push(k); }
        while (pilha.length) for (const q of volta.get(pilha.pop()) || nada) if (!bons.has(q)) { bons.add(q); pilha.push(q); }
        const l = []; for (const [k, p] of pos) if (!bons.has(k)) l.push([x0 + p[0] * P, z0 + p[1] * P, p[2]]);
        return l;
      },
    };
  }
  return { encher, bate };
}
module.exports = { criarPasseio };
