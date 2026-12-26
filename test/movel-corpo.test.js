/* O MÓVEL SEGURA O CORPO, em Node puro, três sementes: paradas da estrada, cabanas, ruínas e bases.
   O laudo da Fase 3 andou por dentro da mesa, da estante, dos tambores e da lenha: o volume deles
   segurava a bala e deixava passar o corpo (centro do jogador 122 quadros dentro da estante).
   Âncora: a peça DESENHADA. Em pé no centro de cada peça com altura de gente, o corpo (raio 0,42 m,
   a regra do `collide`) tem de encostar em algo que o segura. A cadeira fica de fora, por decisão:
   enfiada debaixo da mesa, ela só prenderia quem anda pela sala.
   E a cabana tem PISO: o pé fica no assoalho e no tablado desenhados (ficava 23 cm dentro deles), o
   relevo não fura o assoalho e da porta se desce até o chão. */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert');
const { mundoComPisos, importar } = require('./helpers/piso-node');

const SEMENTES = [424242, 777, 99], R = 0.42, GENTE = 1.7;
describe('O móvel segura o corpo', () => {
  const M = new Map();
  let P, D;
  before(async () => {
    [P, D] = await Promise.all(['paredes.js', 'paradas.js'].map(importar));
    for (const s of SEMENTES) M.set(s, await mundoComPisos(s));
  });
  // o corpo em pé em (x, z) com o pé em y encosta em alguma parede de corpo?
  const segura = (muros, x, y, z) => muros.some(b => y + GENTE >= b.y0 && y < b.y1 - 0.12
    && Math.max(b.x0 - x, 0, x - b.x1) ** 2 + Math.max(b.z0 - z, 0, z - b.z1) ** 2 < R * R);
  const caixa = p => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y - p.h / 2, y1: p.y + p.h / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 });

  it('em pé dentro de mesa, estante, tambor, lenha, cama ou caixote não se fica', () => {
    const passa = [];
    let vistas = 0;
    for (const [semente, W] of M) {
      const { mundo } = W, muros = mundo.paredes.filter(b => !b.noCollide);
      const paradas = D.paradasDe(W.pista, W.t.heightAt), lugares = [
        ...paradas.recheios.map((r, i) => [`parada ${i}`, mundo.pecas.paradas.filter(p => Math.hypot(p.x - r.x, p.z - r.z) < 40)]),
        ...['cabanas', 'ruinas'].flatMap(k => mundo.pecas[k].map((l, i) => [`${k} ${i}`, l])), ...mundo.pecas.quarteis.map((q, i) => [`base ${i}`, q.pecas])];
      for (const [nome, pecas] of lugares) {
        const cadeiras = pecas.filter(p => p.cadeira).map(caixa);
        for (const p of pecas) {
          if (p.oculta || !(p.recheio || p.casca) || Math.min(p.w, p.d) < 0.25) continue;
          const c = caixa(p), y = W.piso(p.x, p.z, W.piso(p.x, p.z, c.y0 + 0.3));   // de novo: do chão o pé já sobe o que tem até 0,65 m
          if (c.y1 < y + 0.3 || c.y0 > y + 1.2) continue;                                   // tapete, forro, quadro no alto
          // o entulho da ruína: parede de corpo não tem degrau, e onze pedras de 30 cm viravam onze muros
          if (nome.startsWith('ruinas') && c.y1 < y + 0.45) continue;
          if (cadeiras.some(q => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1)) continue;
          vistas++;
          if (!segura(muros, p.x, y, p.z)) passa.push(`${semente} ${nome}: peça ${p.w.toFixed(2)}×${p.h.toFixed(2)}×${p.d.toFixed(2)} cor ${p.cor.toString(16)} em ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
        }
      }
    }
    assert.ok(vistas > 1500, `só ${vistas} peças conferidas`);
    assert.deepEqual(passa.slice(0, 12), [], `${passa.length} de ${vistas} peças deixam o corpo passar`);
  });

  it('na cabana o pé fica no assoalho e no tablado desenhados, e o relevo não fura o piso', () => {
    const ruim = [];
    for (const [semente, W] of M) W.mundo.plano.cabanas.forEach((c, i) => {
      const { W: w, D: d } = P.dimensoesCabana(c.flip), pecas = W.mundo.pecas.cabanas[i];
      const topo = (cor, minimo) => Math.max(...pecas.filter(p => p.cor === cor && p.w > minimo && p.d > 1).map(p => p.y + p.h / 2));
      const assoalho = topo(0x7c5a3a, 3), tablado = topo(0x7a5530, 2);
      assert.ok(Number.isFinite(assoalho) && Number.isFinite(tablado), 'sem assoalho ou tablado desenhado');
      for (let x = -w / 2 + 0.2; x < w / 2 - 0.1; x += 0.3) for (let z = -d / 2 + 0.2; z < d / 2 - 0.1; z += 0.3) {
        const pe = W.piso(c.x + x, c.z + z, assoalho), chao = W.t.heightAt(c.x + x, c.z + z);
        if (Math.abs(pe - assoalho) > 0.03) ruim.push(`${semente} cabana ${i}: pé ${(pe - assoalho).toFixed(2)} m do assoalho em ${x.toFixed(1)}, ${z.toFixed(1)}`);
        if (chao > assoalho) ruim.push(`${semente} cabana ${i}: o relevo fura o assoalho ${(chao - assoalho).toFixed(2)} m`);
      }
      const pe = W.piso(c.x, c.z + d / 2 + 0.8, tablado), chao = W.t.heightAt(c.x, c.z + d / 2 + 0.8);
      if (Math.abs(pe - Math.max(tablado, chao)) > 0.03) ruim.push(`${semente} cabana ${i}: pé ${(pe - tablado).toFixed(2)} m do tablado`);
    });
    assert.deepEqual([...new Set(ruim)].slice(0, 10), []);
  });

  it('do chão se sobe até o meio da cabana, sem degrau que o pé não vença', () => {
    const presa = [];
    for (const [semente, W] of M) W.mundo.plano.cabanas.forEach((c, i) => {
      const { D: d } = P.dimensoesCabana(c.flip), z = c.z + d / 2 + 4, L = W.perto(c.x, c.z, 12);
      const [ok] = L.inunda({ x: c.x, z, y: W.t.heightAt(c.x, z) }, [{ x: c.x, y: L.piso(c.x, c.z, c.y + 0.3), z: c.z }], 9);
      if (!ok) presa.push(`${semente} cabana ${i} em ${c.x.toFixed(0)}, ${c.z.toFixed(0)}`);
    });
    assert.deepEqual(presa, []);
  });

  it('a pilha de lenha e a cama de campanha não param a bala no ar', () => {
    const ar = [];
    for (const [semente, W] of M) {
      const { mundo } = W;
      const olha = (nome, pecas) => {
        const des = pecas.filter(p => !p.oculta).map(caixa);
        for (const v of pecas.filter(p => p.oculta && p.solida && !p.soCorpo && !p.cadeira).map(caixa)) {
          // na face de cada volume, o ponto mais longe de qualquer peça desenhada
          for (let i = 0; i <= 6; i++) for (let k = 0; k <= 6; k++) for (const [x, y, z] of [[v.x0, v.y0 + (v.y1 - v.y0) * i / 6, v.z0 + (v.z1 - v.z0) * k / 6], [v.x1, v.y0 + (v.y1 - v.y0) * i / 6, v.z0 + (v.z1 - v.z0) * k / 6],
            [v.x0 + (v.x1 - v.x0) * k / 6, v.y0 + (v.y1 - v.y0) * i / 6, v.z0], [v.x0 + (v.x1 - v.x0) * k / 6, v.y0 + (v.y1 - v.y0) * i / 6, v.z1]]) {
            if (y < W.t.heightAt(x, z)) continue;
            const m = Math.min(...des.map(q => Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.y0 - y, 0, y - q.y1), Math.max(q.z0 - z, 0, z - q.z1))));
            if (m > 0.15) ar.push([+m.toFixed(2), `${semente} ${nome}: ${m.toFixed(2)} m do desenho em ${x.toFixed(2)}, ${(y - v.y0).toFixed(2)} do pé, ${z.toFixed(2)}`]);
          }
        }
      };
      mundo.pecas.cabanas.forEach((l, i) => olha(`cabana ${i}`, l));
      mundo.pecas.quarteis.forEach((q, i) => olha(`base ${i}`, q.pecas.filter(p => p.parte === 'cama')));
    }
    ar.sort((a, b) => b[0] - a[0]);
    assert.deepEqual(ar.slice(0, 6).map(a => a[1]), [], `${ar.length} pontos no ar`);
  });
});
