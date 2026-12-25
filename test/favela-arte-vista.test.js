/* ================================================================
   MORRO DO VAGALUME: O QUE FOI FEITO PARA SER VISTO SE VÊ.

   ÂNCORA: a malha desenhada, dos dois lados. O letreiro é a face que leva a
   arte dele, e o marco são as faces que levam o vagalume pintado; o que tapa é
   qualquer triângulo do morro, ou o relevo. O olho fica a 1,62 m do chão, onde se
   anda (caminhos e becos), ou a 1,65 m no asfalto.

   O MARCO MUDOU: era um disco de neon de 5 m em pé na laje mais alta, visto de 24 %
   da estrada. Hoje o vagalume está pintado nos quatro lados da caixa-d'água da
   mansão (6,8 x 4,6 m cada), 13 m acima do telhado dela, e se vê de 53 a 74 % da
   estrada que passa pelo morro. Se ele se destaca do céu, de dia e de noite, quem
   mede é o pixel, em test/favela-arte-tela.

   Mutantes, com o número que este arquivo deu:
   1. `K.escondido` sempre falso (js/faveladesenho.js): 31 textos atrás de parede,
      banco, placa ou bananeira, até com os 2 m tapados;
   2. bananeira a 1,5 m da casa em vez de 2,6 (js/favelaenfeites.js): a folha tapa
      o CONSERTO, 30 cm numa semente e 42 noutra, que nem se lê inteiro;
   3. a caixa-d'água 13 m mais baixa, no telhado da mansão (`TORRE`, js/favela.js):
      vista de 0 a 3 % da estrada.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { favelaDesenhada, eixoDaPista, importar } = require('./helpers/favela-desenho.js');

const SEMENTES = [424242, 8, 777123, 3, 12, 2484178312, 826826201];
const NOMES = 'MORRO BAR MOTOTAXI BARBEARIA IGREJA LAN ACAI BAILE MERCADO SALAO DEPOSITO PADARIA PASTEL CONSERTO BAZAR GAS'.split(' '), TEXTOS = [...NOMES, ...'VENDE ALUGA GELO CAO cBAILE cGATO cFRETE cFUTEBOL cPIPA cSAMBA cRIFA cFEIRA pVGL pCRIA pPAZ pLUZ pTAG pAMOR pVIVE pVAGA pESTRELA'.split(' ')];
const G = 4, celula = (x, z) => Math.floor(x / G) * 4096 + Math.floor(z / G), longe = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/* triângulos numa grade de 4 m: o Raycaster do three varreria os 59 mil a cada reta */
function visada(malhas, chao) {
  const grade = new Map();
  for (const q of malhas) {
    const P = q.geometry.attributes.position.array, I = q.geometry.index.array;
    for (let i = 0; i < I.length; i += 3) {
      const v = [0, 1, 2].map(k => [...P.subarray(I[i + k] * 3, I[i + k] * 3 + 3)]), X = v.map(p => p[0]), Z = v.map(p => p[2]);
      for (let a = Math.floor(Math.min(...X) / G); a <= Math.max(...X) / G; a++) for (let b = Math.floor(Math.min(...Z) / G); b <= Math.max(...Z) / G; b++) { const k = a * 4096 + b; if (!grade.has(k)) grade.set(k, []); grade.get(k).push(v); }
    }
  }
  /* Möller–Trumbore, só a face da frente (é a que se desenha) */
  const bate = (o, d, ate, [a, b, c]) => {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], p = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * p[0] + e[1] * p[1] + e[2] * p[2]; if (det < 1e-9) return false;
    const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < 0 || u > 1) return false;
    const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], w = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det, t = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det;
    return w >= 0 && u + w <= 1 && t > 0.02 && t < ate;
  };
  return (o, p) => {
    const l = longe(o, p), d = [0, 1, 2].map(k => (p[k] - o[k]) / l), vistas = new Set();
    for (let k = 0; k <= l + 1; k++) {
      const x = o[0] + d[0] * Math.min(k, l), z = o[2] + d[2] * Math.min(k, l), c = celula(x, z);
      if (k > 0 && k < l && chao(x, z) > o[1] + d[1] * k) return false;
      if (vistas.has(c)) continue; vistas.add(c);
      for (const v of grade.get(c) || []) if (bate(o, d, l - 0.12, v)) return false;
    }
    return true;
  };
}

describe('Morro do Vagalume: o que foi feito para ser visto se vê', () => {
  const placas = [], marco = [];
  before(async () => {
    const At = await importar('favelaatlas.js'), copa = At.uvDaArte('muralCopa');
    for (const s of SEMENTES) {
      const { m, t, malhas } = await favelaDesenhada(s, { guarda: false }), livre = visada(malhas, t.heightAt), pista = [];
      for (const [ax, az, bx, bz] of eixoDaPista(t)) { const L = Math.hypot(bx - ax, bz - az); for (let k = 0; k < L; k += 6) { const x = ax + (bx - ax) * k / L, z = az + (bz - az) * k / L; pista.push([x, t.heightAt(x, z) + 1.65, z]); } }
      const olhos = [...pista, ...m.caminhos.nos.map(p => [p.x, p.y + 1.62, p.z])];
      for (const v of m.vias) { const x = v.x1 - v.x0 > v.z1 - v.z0; for (let k = (x ? v.x0 : v.z0) + 0.6; k < (x ? v.x1 : v.z1); k += 1.2) for (const w of [0.3, 0.7]) olhos.push(x ? [k, v.y + 1.62, v.z0 + (v.z1 - v.z0) * w] : [v.x0 + (v.x1 - v.x0) * w, v.y + 1.62, k]); }
      const faces = [];                                                             // as do vagalume do marco
      for (const q of malhas) {
        const P = q.geometry.attributes.position.array, N = q.geometry.attributes.normal.array, U = q.geometry.attributes.uv.array, I = q.geometry.index.array, V = k => [...P.subarray(k * 3, k * 3 + 3)];
        for (let i = 0; i < I.length; i += 3) {
          const j = [I[i], I[i + 1], I[i + 2]], dentro = r => j.every(k => U[k * 2] > r[0] - 1e-4 && U[k * 2] < r[2] + 1e-4 && U[k * 2 + 1] > r[1] - 1e-4 && U[k * 2 + 1] < r[3] + 1e-4);
          if (I[i + 3] !== I[i] || I[i + 4] !== I[i + 2]) continue;
          if (dentro(copa)) { faces.push({ c: [...j, I[i + 5]].map(V), n: [0, 1, 2].map(k => N[j[0] * 4 + k] / 127) }); continue; }
          const nome = TEXTOS.find(n => { const r = At.uvDaArte(n); return dentro(r) && Math.abs(Math.max(...j.map(k => U[k * 2])) - Math.min(...j.map(k => U[k * 2])) - r[2] + r[0]) < 1e-3; });
          if (!nome) continue;
          const c = [...j, I[i + 5]].map(V), n = [0, 1, 2].map(k => Math.round(N[j[0] * 4 + k] / 127)), meio = [0, 1, 2].map(k => (c[0][k] + c[2][k]) / 2), larg = Math.max(longe(c[0], c[1]), longe(c[1], c[2])), am = [];
          const em = (u, w, d = 0) => [0, 1, 2].map(k => (c[0][k] * (1 - u) + c[1][k] * u) * (1 - w) + (c[3][k] * (1 - u) + c[2][k] * u) * w + n[k] * d);
          for (const u of [0.08, 0.29, 0.5, 0.71, 0.92]) for (const w of [0.25, 0.75]) am.push(em(u, w));
          // coluna por coluna das letras: o que está pendurado logo na frente delas
          let tapa = 0; for (let i = 0; i < 40; i++) if (![0.3, 0.7].every(w => livre(em((i + 0.5) / 40, w, 0.9), em((i + 0.5) / 40, w)))) tapa += larg / 40;
          // de frente (até 66° da normal) e perto o bastante para ler: 9 larguras
          let le = 0; if (NOMES.includes(nome)) for (const o of olhos) { const d = longe(o, meio); if (d < 1.4 || d > 6 + larg * 9 || [0, 1, 2].reduce((a, k) => a + (o[k] - meio[k]) * n[k], 0) < d * 0.4) continue; le = Math.max(le, am.filter(p => livre(o, p)).length / am.length); if (le === 1) break; }
          const outro = placas.find(p => p.s === s && p.nome === nome && longe(p.meio, meio) < 0.5);          // placa de duas faces: basta uma
          if (outro) outro.le = Math.max(outro.le, le); else placas.push({ s, nome, meio, larg, le, tapa });
        }
      }
      const ve = o => faces.some(({ c, n }) => {
        const p = (u, w) => [0, 1, 2].map(k => (c[0][k] * (1 - u) + c[1][k] * u) * (1 - w) + (c[3][k] * (1 - u) + c[2][k] * u) * w), m = p(0.5, 0.5);
        if ([0, 1, 2].reduce((a, k) => a + (o[k] - m[k]) * n[k], 0) < longe(o, m) * 0.3) return false;      // de lado demais não se vê o que está pintado
        return [0.1, 0.3, 0.5, 0.7, 0.9].flatMap(u => [0.15, 0.5, 0.85].map(w => livre(o, p(u, w)))).filter(Boolean).length > 7;
      });
      marco.push({ s, faces: faces.length, larg: Math.min(...faces.map(f => longe(f.c[0], f.c[1]))), alto: Math.min(...faces.map(f => longe(f.c[1], f.c[2]))), ve: pista.filter(ve).length / pista.length });
    }
  });

  it('todo nome de comércio se lê inteiro de algum lugar em que se anda', t => {
    const l = placas.filter(p => NOMES.includes(p.nome)); t.diagnostic(`${l.length} letreiros em ${SEMENTES.length} sementes`);
    assert.ok(l.length >= SEMENTES.length * 16, `cenário: só ${l.length} letreiros`);
    assert.deepEqual(l.filter(p => p.le < 1).map(p => `semente ${p.s}: ${p.nome} em (${p.meio.map(v => v.toFixed(1))}) lê ${(p.le * 100).toFixed(0)}%`), []);
  });
  it('nada pendurado na frente das letras: poste, cano, toldo', t => {
    t.diagnostic(`${placas.length} textos`); assert.ok(placas.length >= SEMENTES.length * 40, `cenário: só ${placas.length} textos`);
    // mutante: `arruma` sem a copa das plantas (js/faveladesenho.js): na semente 8 a folha do pneu tapa 32 cm do VAGA
    // no nome do comércio, nada; pichação e cartaz convivem com um guidão ou um botijão
    assert.deepEqual(placas.filter(p => p.tapa > (NOMES.includes(p.nome) ? 0.02 : p.larg * 0.2)).map(p => `semente ${p.s}: ${p.nome} em (${p.meio.map(v => v.toFixed(1))}): ${(p.tapa * 100).toFixed(0)} cm tapados`), []);
  });
  it('o vagalume do alto do morro se vê de meia estrada', t => {
    t.diagnostic(marco.map(q => `${q.s}: ${(q.ve * 100).toFixed(0)}%`).join(', '));
    for (const q of marco) { assert.ok(q.faces === 4 && q.larg > 6 && q.alto > 4.4, `semente ${q.s}: ${q.faces} faces de ${q.larg.toFixed(1)} x ${q.alto.toFixed(1)} m`); assert.ok(q.ve >= 0.4, `semente ${q.s}: visto de ${(q.ve * 100).toFixed(0)}% dos pontos da estrada`); }
  });
});
