/* ================================================================
   NINGUÉM FICA PRESO, E NADA FICA FECHADO: em cada lugar do mapa (cabanas, ruínas, bases,
   torres de vigia, paradas da estrada, térreos da cidade e castelo), a pé a partir de fora.

   Mesa, estante e tambor passaram a segurar o corpo: um móvel no lugar errado fecha uma porta
   ou cria um canto de onde não se sai. RÉGUA (helpers/a-pe.js, escrita à mão com as regras do
   corpo): 1. toda casa de 0,25 m em que o corpo cabe, no andar de baixo, se alcança de fora;
   2. de todo lugar aonde se chega, volta-se; 3. quem cai em cima de qualquer coisa sai andando.
   O morro e a Torre Nexus têm teste próprio (favela-caminhos, torre-mobilia).
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { mundoComPisos } = require('./helpers/piso-node');
const { importar } = require('./helpers/pve-mundo');
const { criarPasseio, bolsos } = require('./helpers/a-pe');

const lugaresDe = m => { const p = m.mundo.plano; return [
  ...p.cabanas.map((c, i) => [`cabana ${i}`, c.x, c.z, 6.5]), ...p.ruinas.map((c, i) => [`ruína ${i}`, c.x, c.z, 8]), ...p.bases.map((c, i) => [`base ${i}`, c.x, c.z, 17]),
  ...p.torres.map((c, i) => [`torre de vigia ${i}`, c.x, c.z, 5]), ...m.pista.paradas.map(q => [`parada ${q.tipo}`, q.x, q.z, Math.max(q.hx, q.hz)]),
  ...m.mundo.cidade.interiores.map((c, i) => [`térreo ${i}`, c.bx, c.bz, 9.5]), ['castelo', p.forte.x, p.forte.z, 30]]; };

/* a pé, de 24 pontos em volta: { fechadas, semVolta } em metros do centro do lugar */
function passeia({ t, muros }, [, cx, cz, r]) {
  const F = r + 3, area = { x0: cx - F, x1: cx + F, z0: cz - F, z1: cz + F }, de = [], fechadas = [];
  const perto = muros.filter(w => w.x1 > area.x0 - 3 && w.x0 < area.x1 + 3 && w.z1 > area.z0 - 3 && w.z0 < area.z1 + 3), P = criarPasseio({ t, paredes: perto, area });
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12, q = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) / (F - 0.5), x = cx + Math.cos(a) / q, z = cz + Math.sin(a) / q, y = t.groundAt(x, z, t.heightAt(x, z) + 1);
    if (!P.bate(x, y, z)) de.push([x, z, y]);
  }
  const R = P.encher(de); let livres = 0;
  for (let x = cx - r; x <= cx + r; x += 0.25) for (let z = cz - r; z <= cz + r; z += 0.25) {
    const y = t.groundAt(x, z, t.heightAt(x, z) + 1.2); if (P.bate(x, y, z)) continue;
    livres++; if (!Number.isFinite(R.tempo(x, z, y, 0.25))) fechadas.push([+(x - cx).toFixed(2), +(z - cz).toFixed(2)]);
  }
  return { perto, livres, fechadas, semVolta: R.presos().map(([x, z]) => [+(x - cx).toFixed(2), +(z - cz).toFixed(2)]) };
}

describe('ninguém fica preso', () => {
  for (const semente of [424242, 1174428396]) it(`mapa ${semente}: tudo em que se cabe se alcança, e de tudo se volta`, async t0 => {
    const { criarConsultaParedes } = await importar('paredes.js'), m = await mundoComPisos(semente), w = { t: m.t, muros: m.S.walls }, L = lugaresDe(m), ruins = []; let livres = 0, quedas = 0;
    for (const l of L) {
      const r = passeia(w, l), [nome, cx, cz, raio] = l; livres += r.livres;
      if (r.fechadas.length) ruins.push(`${nome}: ${r.fechadas.length} casas fechadas, como ${r.fechadas[0]}`);
      if (r.semVolta.length) ruins.push(`${nome}: de ${r.semVolta.length} casas não se volta, como ${r.semVolta[0]}`);
      const b = bolsos({ t: m.t, empurrar: criarConsultaParedes(r.perto).empurrar, area: { x0: cx - raio, x1: cx + raio, z0: cz - raio, z1: cz + raio }, dentro: () => true }); quedas += b.quedas;
      for (const [x, z] of b.presos) ruins.push(`${nome}: quem cai em (${(x - cx).toFixed(1)}; ${(z - cz).toFixed(1)}) não sai`);
    }
    t0.diagnostic(`${L.length} lugares, ${livres} casas livres, ${quedas} quedas`);
    assert.ok(L.length >= 25 && livres > 100000 && quedas > 50000, 'cenário: faltou lugar'); assert.deepEqual(ruins, []);
  });

  it('o contrário: uma sala murada em cada lugar é acusada', async () => {
    const m = await mundoComPisos(424242), L = lugaresDe(m), c = 2.6, muros = m.S.walls.slice();
    for (const [, x, z] of L) for (const [a, b, d, e] of [[-c, -c, c, 0.2 - c], [-c, c - 0.2, c, c], [-c, -c, 0.2 - c, c], [c - 0.2, -c, c, c]]) muros.push({ x0: x + a, z0: z + b, x1: x + d, z1: z + e, y0: m.t.heightAt(x, z) - 3, y1: m.t.heightAt(x, z) + 7 });
    const mudos = L.filter(l => !l[0].startsWith('torre') && passeia({ t: m.t, muros }, l).fechadas.length < 20).map(l => l[0]);
    assert.deepEqual(mudos, []);
  });
});
