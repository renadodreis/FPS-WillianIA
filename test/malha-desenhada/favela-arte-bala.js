/* ================================================================
   MORRO DO VAGALUME: a bala e o desenho, nos dois sentidos.

   ÂNCORA: a malha desenhada (favelaCasca*, favelaMiudo*), não a lista de
   paredes nem a de móveis. Pontos sorteados por área na superfície; de uma
   origem a 3–16 m, do lado de fora, a reta até o ponto vai ao `Raycaster` do
   three contra tudo o que o morro desenha. O que é CORPO se decide pela
   geometria: da entrada na primeira face até sair pela primeira face de costas
   há 12 cm ou mais. Pano, folha, fogo, letreiro colado, cano e fio não seguram
   bala (o que balança leva a bandeira VENTO no próprio vértice). Onde há corpo,
   o `rayBlockedAt` do produto (o do tiro) para ali: a bala entra no máximo
   12 cm, medidos na direção da face. E o avesso: a reta 0,3 m ao lado, e a
   rente, a 2 cm da superfície, não param no ar.

   Medido: 23 de 1 487 passam (sobra pé de cadeira e braço de poste), 2 de
   1 614 livres e 1 de 1 372 rentes; a bala entra 0 cm na mediana, 4,6 cm em
   95 %. Antes das caixas seguirem o polígono desenhado: 57 de 1 518 e 64 de
   1 365 rentes.

   Mutantes, com o número que este arquivo deu:
   - quina da caixa no raio cheio em vez do polígono: 53 de 1 364 rentes;
   - caixa d'água sem a caixa do tanque: a bala atravessa 77 de 1 487;
   - caixa d'água com caixa de 1 m de raio: 52 de 1 605 livres param no ar,
     34 de 1 299 rentes, e 72 de 1 474 param antes do desenho.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

const N = 2600;

/* A subida é a de test/malha-desenhada.test.js: `ctx.h`, a página dividida. */
module.exports = ctx => describe('Morro do Vagalume: o que se desenha sólido segura a bala, e só ele', () => {
  let h, r;
  before(async () => {
    const { PELE, TRACO } = await import('../../js/pelefavela.js');
    h = ctx.h;
    r = await h.play((n, P) => {
      const G = window.__game, MP = window.__MP, T = MP.THREE;
      const malhas = G.Structures.favela.desenho.malhas.filter(m => m.isMesh), mat = malhas[0].material;
      malhas.forEach(m => m.updateWorldMatrix(true, true));
      const ladoAntes = mat.side;                                   // devolvido no fim: a página é dividida com os outros casos
      mat.side = T.DoubleSide;                                      // o Raycaster passa a ver a face por onde a reta SAI
      let s = 20261225; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), nn = new T.Vector3(), tris = []; let area = 0;
      malhas.forEach((m, k) => {
        const p = m.geometry.attributes.position, i = m.geometry.index;
        for (let t = 0; t < i.count; t += 3) {
          a.fromBufferAttribute(p, i.getX(t)); b.fromBufferAttribute(p, i.getX(t + 1)); c.fromBufferAttribute(p, i.getX(t + 2));
          const ar = nn.subVectors(b, a).cross(c.clone().sub(a)).length() / 2, y = (a.y + b.y + c.y) / 3;
          if (ar < 1e-5 || y - MP.heightAt((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3) < 0.2) continue;      // chão pintado
          area += Math.min(ar, 0.6); tris.push([k, t, area]);                            // parede grande não abafa o móvel
        }
      });
      const ponto = () => {
        const alvo = rnd() * area; let lo = 0, hi = tris.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (tris[m][2] < alvo) lo = m + 1; else hi = m; }
        const [k, t] = tris[lo], p = malhas[k].geometry.attributes.position, i = malhas[k].geometry.index;
        a.fromBufferAttribute(p, i.getX(t)); b.fromBufferAttribute(p, i.getX(t + 1)); c.fromBufferAttribute(p, i.getX(t + 2));
        let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
        return { p: a.clone().addScaledVector(b.clone().sub(a), u).addScaledVector(c.clone().sub(a), v), n: b.clone().sub(a).cross(c.clone().sub(a)).normalize() };
      };
      const rc = new T.Raycaster(), lanca = (o, d, longe) => { rc.set(o, d); rc.near = 0; rc.far = longe; return rc.intersectObjects(malhas, false); };
      // o relevo na frente do morro esconde o desenho e segura a bala antes dele: essa reta não diz nada (test/malha-desenhada/relevo-bala.js)
      const enterra = (o, d, ate) => { for (let t = 0; t < ate; t += 0.2) if (o.y + d.y * t - MP.heightAt(o.x + d.x * t, o.z + d.z * t) < 0.06) return true; return false; };
      const G4 = new Map(); for (const w of G.Structures.walls) if (w.x1 > 440 && !w.noBullet) for (let i = Math.floor(w.x0 / 4); i <= w.x1 / 4; i++) for (let j = Math.floor(w.z0 / 4); j <= w.z1 / 4; j++) { const k = i * 1000 + j; if (!G4.has(k)) G4.set(k, []); G4.get(k).push(w); }
      const dentro = v => (G4.get(Math.floor(v.x / 4) * 1000 + Math.floor(v.z / 4)) || []).some(w => v.x > w.x0 && v.x < w.x1 && v.y > w.y0 && v.y < w.y1 && v.z > w.z0 && v.z < w.z1);
      // folha, pano e fogo balançam ou não têm massa: a regra do jogo é a bala passar
      const macio = q => { const A = q.object.geometry.attributes.aPele, i = q.face.a, f = A.getX(i); return f === P.FOLHA || f === P.FOGO || !!(A.getW(i) & P.VENTO); };
      const frente = (q, d) => q.face.normal.dot(d) < 0;             // as malhas não têm giro nem escala: a normal já é do mundo
      const pele = q => { const g = q.object.geometry, i = q.face.a, A = g.attributes.aPele, C = g.attributes.color, cor = [0, 1, 2].map(k => Math.round(255 * [C.getX(i), C.getY(i), C.getZ(i)][k]).toString(16).padStart(2, '0')).join(''); return `${q.object.name.slice(6)} pele ${A.getX(i)} tr ${A.getW(i)} cor ${cor}`; };
      const out = { retas: 0, corpo: 0, fundos: [], passou: [], livres: 0, noAr: [], rentes: 0, noArRente: [] }, arr = v => v.toArray().map(q => +q.toFixed(2));
      for (let k = 0; k < n; k++) {
        const { p, n: m } = ponto(), yaw = Math.atan2(m.z, m.x) + (rnd() - 0.5) * 2, el = (rnd() - 0.4) * 1.1, d = new T.Vector3(Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el));
        if (d.dot(m) < 0.2) d.addScaledVector(m, 0.8).normalize();
        const o = p.clone().addScaledVector(d, 3 + rnd() * 13); if (o.y - MP.heightAt(o.x, o.z) < 0.3 || dentro(o)) continue;
        const dir = p.clone().sub(o), len = dir.length(); dir.multiplyScalar(1 / len);
        const q = lanca(o, dir, len + 6); if (!q.length) continue;
        if (!frente(q[0], dir) || macio(q[0]) || enterra(o, dir, q[0].distance - 0.2)) continue;
        out.retas++;
        const h0 = q[0], reto = -h0.face.normal.dot(dir), sai = q.find(w => !frente(w, dir)), grosso = (sai ? sai.distance : Infinity) - h0.distance;
        const tB = MP.rayBlockedAt(o, dir, len + 6);
        if (grosso >= 0.12) {
          out.corpo++;
          const fundo = (tB - h0.distance) * reto; out.fundos.push(+Math.min(fundo, 9).toFixed(3));
          if (!(Math.abs(fundo) <= 0.12)) out.passou.push({ quem: pele(h0), malha: +h0.distance.toFixed(2), bala: Number.isFinite(tB) ? +tB.toFixed(2) : null, grosso: +grosso.toFixed(2), ponto: arr(h0.point), n: arr(h0.face.normal), parou: Number.isFinite(tB) ? arr(o.clone().addScaledVector(dir, tB)) : null });
        }
        const nf = h0.face.normal.clone();
        {
          const o2 = o.clone().addScaledVector(nf, 0.3), p2 = h0.point.clone().addScaledVector(nf, 0.3), d2 = p2.clone().sub(o2), l2 = d2.length(); d2.multiplyScalar(1 / l2);
          if (!lanca(o2, d2, l2).length && !dentro(o2) && !enterra(o2, d2, l2)) { out.livres++; const t2 = MP.rayBlockedAt(o2, d2, l2); if (t2 < l2 - 0.05) out.noAr.push({ quem: pele(h0), o: arr(o2), p: arr(p2), onde: arr(o2.clone().addScaledVector(d2, t2)) }); }
        }
        if (grosso >= 0.12) {
          const u = new T.Vector3().crossVectors(nf, Math.abs(nf.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0)).normalize(), a2 = h0.point.clone().addScaledVector(nf, 0.02).addScaledVector(u, -0.6);
          if (!lanca(a2, u, 1.2).length && !dentro(a2) && !enterra(a2, u, 1.2)) { out.rentes++; const t3 = MP.rayBlockedAt(a2, u, 1.2); if (t3 < 1.2) out.noArRente.push({ quem: pele(h0), a: arr(a2), u: arr(u), t: +t3.toFixed(2) }); }
        }
      }
      mat.side = ladoAntes;
      return out;
    }, N, { FOLHA: PELE.FOLHA, FOGO: PELE.FOGO, VENTO: TRACO.VENTO });
  });

  const resumo = l => { const m = {}; for (const q of l) m[q.quem] = (m[q.quem] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${v}× ${k}`).join('; '); };
  const caso = (feitas, erros, minimo, teto, nome) => { assert.ok(feitas >= minimo, `cenário: só ${feitas} retas (${nome})`); assert.ok(erros.length <= feitas * teto, `${nome}: ${erros.length} de ${feitas} — ${resumo(erros)} — ex.: ${JSON.stringify(erros.slice(0, 3))}`); };
  it('reta que entra num corpo desenhado: a bala para nele (±12 cm)', t => { t.diagnostic(`${r.retas} retas, ${r.corpo} em corpo; a bala passou em ${r.passou.length}: ${resumo(r.passou)}`); caso(r.corpo, r.passou, 1200, 0.03, 'atravessou o desenho'); });
  it('reta 0,3 m ao lado, sem desenho nenhum: a bala passa', t => { t.diagnostic(`${r.livres} retas livres; parou no ar em ${r.noAr.length}: ${resumo(r.noAr)}`); caso(r.livres, r.noAr, 1000, 0.01, 'parou no ar'); });
  it('reta rente, a 2 cm da superfície: a caixa não sobra do desenho', t => { t.diagnostic(`${r.rentes} retas rentes; parou no ar em ${r.noArRente.length}: ${resumo(r.noArRente)}`); caso(r.rentes, r.noArRente, 1000, 0.01, 'parou rente ao desenho'); });
});
