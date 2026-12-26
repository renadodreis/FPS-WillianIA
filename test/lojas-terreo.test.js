/* ================================================================
   AS LOJAS DOS TÉRREOS (js/mobilia-cidade.js) — o que o jogador pisa e
   por onde passa, medido contra o RELEVO (Bots.createBotTerrain, a mesma
   conta do servidor) e contra a consulta de paredes que corpo e bala usam.

     • cada um dos 4 térreos é uma loja com nome (bar 1, mercadinho 3,
       barbearia 5, farmácia 9) e letreiro na fachada da frente;
     • o piso desenhado é plano e o relevo não passa dele em ponto nenhum da
       sala; o servidor acha esse piso debaixo do pé (topo de parede);
     • as três coberturas ficam no lugar, assentadas no piso;
     • da porta da frente à de trás passa um corpo de 0,42 m, com a mobília;
     • da rua à soleira não há degrau maior que 0,22 m;
     • nada da loja entra no carro (CANNON) e tudo é urbano (some no evento);
     • o peso: casca + recheio cabe no que o laudo T4 orçou.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const Bots = require('../scripts/bots.js');

const importar = f => import(url.pathToFileURL(path.join(__dirname, '..', 'js', f)).href);
const SEMENTES = [424242, 7, 777123, 99];
const R = 0.42;

describe('lojas dos térreos', () => {
  const casos = [];
  before(async () => {
    const P = await importar('paredes.js');
    for (const s of SEMENTES) {
      const t = await Bots.createBotTerrain(s);
      const mundo = P.construirMundoSolido({ worldSeed: s, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
      casos.push({ s, t, mundo });
    }
  });

  it('quatro lojas com nome, uma por térreo, e o letreiro na fachada da frente', () => {
    for (const { s, mundo } of casos) {
      const nomes = mundo.cidade.lojas.map(l => `${l.idx}:${l.nome}`);
      assert.deepEqual(nomes, ['1:bar', '3:mercadinho', '5:barbearia', '9:farmacia'], `semente ${s}`);
      for (const l of mundo.cidade.lojas) {
        const i = mundo.cidade.interiores.find(q => q.idx === l.idx), f = i.plan.frontFace;
        assert.equal(l.letreiros.length, 1, `${s} ${l.nome}: um letreiro`);
        const [a, b] = [l.letreiros[0].a, l.letreiros[0].b], m = [(a[0] + b[0]) / 2 - i.bx, (a[2] + b[2]) / 2 - i.bz];
        const fora = f === 'S' ? m[1] - i.plan.d / 2 : f === 'N' ? -m[1] - i.plan.d / 2 : f === 'E' ? m[0] - i.plan.w / 2 : -m[0] - i.plan.w / 2;
        assert.ok(fora > 0.1 && fora < 0.3, `${s} ${l.nome}: letreiro a ${fora.toFixed(2)} m da fachada da frente`);
        assert.ok(a[1] - i.gy > 3.2, `${s} ${l.nome}: letreiro acima do toldo`);
      }
    }
  });

  /* a cidade à noite (ramo vr-v-estrada-b) deu nome aos letreiros dos outros prédios
     (js/citylayout.js, `nome`) e desenha um por testeira; a loja mobiliada já tem o dela
     (js/mobilia-cidade.js). Um `nome` num térreo com sala punha mais dois letreiros por cima
     do da missão — e um FARMÁCIA na barbearia repetia a farmácia do lote 9. */
  it('cada loja tem um letreiro e um nome só, e nenhum nome se repete na cidade', () => {
    for (const { s, mundo } of casos) {
      const { acabamento, lojas, lotes } = mundo.cidade, porLote = new Map(lotes.map(L => [L.idx, new Set()]));
      acabamento.predios.forEach((pr, i) => { for (const p of pr.pecas) if (p.letreiro) porLote.get(lotes[i].idx).add(p.letreiro.nome); });
      for (const l of lojas) for (const q of l.letreiros) porLote.get(l.idx).add(q.texto);
      const deQuem = new Map();
      for (const [idx, nomes] of porLote) {
        assert.ok(nomes.size <= 1, `${s}: o lote ${idx} tem ${nomes.size} nomes nos letreiros: ${[...nomes].join(' + ')}`);
        for (const nome of nomes) {
          const chave = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
          assert.ok(!deQuem.has(chave), `${s}: "${nome}" no lote ${idx} e no ${deQuem.get(chave)}`);
          deQuem.set(chave, idx);
        }
      }
      for (const l of lojas) assert.deepEqual([...porLote.get(l.idx)], [l.letreiros[0].texto], `${s} ${l.nome}: o letreiro é o da loja`);
      // o atlas das placas (js/structures.js) tem 4 fileiras de 2 letreiros para os prédios sem loja
      const doAtlas = new Set(acabamento.predios.flatMap(pr => pr.pecas.filter(p => p.letreiro).map(p => p.letreiro.nome)));
      assert.ok(doAtlas.size <= 8, `${s}: ${doAtlas.size} nomes não cabem nas 8 vagas do atlas`);
    }
  });

  it('o piso é plano, nada do relevo passa dele, e o servidor acha o piso debaixo do pé', () => {
    for (const { s, t, mundo } of casos) for (const l of mundo.cidade.lojas) {
      const i = mundo.cidade.interiores.find(q => q.idx === l.idx), a = i.plan.w / 2 - 0.45, b = i.plan.d / 2 - 0.45;
      let pior = -Infinity, semPiso = 0;
      for (let x = -a + 0.1; x < a; x += 0.4) for (let z = -b + 0.1; z < b; z += 0.4) {
        const X = i.bx + x, Z = i.bz + z;
        pior = Math.max(pior, t.heightAt(X, Z) - l.piso.y);
        // superficieSob do servidor: o topo de parede mais alto abaixo do pé (a cobertura está acima dele)
        let topo = -Infinity;
        for (const w of mundo.paredes) if (X >= w.x0 && X <= w.x1 && Z >= w.z0 && Z <= w.z1 && w.y1 <= l.piso.y + 0.05 && w.y1 > topo) topo = w.y1;
        if (Math.abs(topo - l.piso.y) > 1e-9) semPiso++;
      }
      assert.ok(pior <= -0.02, `${s} ${l.nome}: o relevo passa ${pior.toFixed(3)} m do piso desenhado`);
      assert.equal(semPiso, 0, `${s} ${l.nome}: ${semPiso} pontos da sala sem o piso debaixo do pé`);
    }
  });

  it('as três coberturas ficam no lugar de sempre, assentadas no piso', () => {
    for (const { s, mundo } of casos) for (const l of mundo.cidade.lojas) {
      const L = mundo.cidade.lotes.find(q => q.idx === l.idx);
      assert.equal(L.interior.cobertura.length, 3);
      for (const c of L.interior.cobertura) {
        assert.ok(Math.abs((c.y - c.h / 2) - (l.piso.y - 0.1)) < 1e-9, `${s} ${l.nome}: cobertura com o pé a ${(c.y - c.h / 2 - l.piso.y).toFixed(3)} m do piso`);
        assert.ok(Math.abs(c.x - L.bx) < L.lot.w / 2 && Math.abs(c.z - L.bz) < L.d / 2);
      }
    }
  });

  /* a cobertura segura bala por inteiro; o móvel desenhado dentro dela tem de a encher. A pilha de
     caixas da farmácia só ia ao alto de um lado: 20 % das retas paravam no ar, em cima do lado baixo */
  it('a cobertura não segura bala onde não há móvel: a reta que ela barra bate no desenho', t => {
    const { mundo } = casos[0], rot = [];
    const caixa = p => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, y0: p.y - p.h / 2, y1: p.y + p.h / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 });
    const trecho = (o, d, b) => { let a = -Infinity, z = Infinity; ['x', 'y', 'z'].forEach((k, i) => { const p = (b[`${k}0`] - o[i]) / d[i], q = (b[`${k}1`] - o[i]) / d[i]; a = Math.max(a, Math.min(p, q)); z = Math.min(z, Math.max(p, q)); }); return z > Math.max(a, 0) ? [a, z] : null; };
    mundo.paredes.forEach((w, i) => {
      const m = /^lote#(\d+)\/cobertura$/.exec(mundo.origens[i]), loja = m && mundo.cidade.lojas.find(l => l.idx === +m[1]);
      if (!loja) return;
      const piso = loja.piso.y, cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2, perto = loja.pecas.map(caixa).filter(b => b.x1 > w.x0 && b.x0 < w.x1 && b.z1 > w.z0 && b.z0 < w.z1);
      let n = 0, ar = 0;
      /* de 24 rumos em volta, do olho e de agachado, para uma grade de pontos dentro da cobertura */
      for (let r = 0; r < 24; r++) for (const olho of [0.95, 1.62]) for (let u = 0.1; u < 1; u += 0.2) for (let v = 0.1; v < 1; v += 0.2) for (let y = 0.1; y < 1; y += 0.2) {
        const a = (r + 0.37) * Math.PI / 12, o = [cx + Math.cos(a) * 4, piso + olho, cz + Math.sin(a) * 4];
        const d = [w.x0 + (w.x1 - w.x0) * u - o[0], piso + y * (w.y1 - piso) - o[1], w.z0 + (w.z1 - w.z0) * v - o[2]], s = trecho(o, d, w);
        if (!s) continue;
        n++;
        if (!perto.some(b => { const c = trecho(o, d, b); return c && c[0] < s[1] && c[1] > s[0]; })) ar++;
      }
      assert.ok(n > 1000, `sonda cega na ${loja.nome}: ${n} retas`);
      rot.push([`${loja.nome} ${(100 * ar / n).toFixed(1)}%`, ar / n]);
    });
    t.diagnostic(rot.map(r => r[0]).join(' · '));
    assert.equal(rot.length, 12);
    assert.deepEqual(rot.filter(r => r[1] > 0.03).map(r => r[0]), [], 'cobertura que segura bala no ar');
  });

  it('da porta da frente à de trás passa um corpo de 0,42 m, com a mobília no lugar', () => {
    for (const { s, mundo } of casos) for (const l of mundo.cidade.lojas) {
      const i = mundo.cidade.interiores.find(q => q.idx === l.idx);
      const y = l.piso.y, passo = 0.2, n = Math.ceil((Math.max(i.plan.w, i.plan.d) + 6) / passo), o = -n * passo / 2;
      const livre = (x, z) => {   // o corpo cabe: nenhuma parede de corpo a menos de R, na altura do tronco
        for (const w of mundo.paredes) {
          if (w.noCollide || w.y1 <= y + 0.3 || w.y0 >= y + 1.7) continue;
          const dx = Math.max(w.x0 - x, 0, x - w.x1), dz = Math.max(w.z0 - z, 0, z - w.z1);
          if (dx * dx + dz * dz < R * R) return false;
        }
        return true;
      };
      const ponto = e => { const nx = { E: 1, O: -1 }[e.face] || 0, nz = { S: 1, N: -1 }[e.face] || 0; return [i.bx + e.x + nx * 1.6, i.bz + e.z + nz * 1.6]; };
      const [a, b] = i.plan.exits.map(ponto), idx = (x, z) => [Math.round((x - i.bx - o) / passo), Math.round((z - i.bz - o) / passo)];
      const [ia, ib] = [idx(...a), idx(...b)], visto = new Set([ia.join()]), fila = [ia];
      let chegou = false;
      while (fila.length && !chegou) {
        const [u, v] = fila.shift();
        for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const q = [u + du, v + dv], k = q.join();
          if (q[0] < 0 || q[1] < 0 || q[0] > n || q[1] > n || visto.has(k)) continue;
          visto.add(k);
          if (!livre(i.bx + o + q[0] * passo, i.bz + o + q[1] * passo)) continue;
          if (q[0] === ib[0] && q[1] === ib[1]) { chegou = true; break; }
          fila.push(q);
        }
      }
      assert.ok(chegou, `${s} ${l.nome}: não há caminho de 0,42 m de porta a porta`);
    }
  });

  it('da rua à soleira, nenhum degrau passa de 0,22 m', () => {
    for (const { s, t, mundo } of casos) for (const l of mundo.cidade.lojas) {
      const i = mundo.cidade.interiores.find(q => q.idx === l.idx);
      for (const e of i.plan.exits) {
        const nx = { E: 1, O: -1 }[e.face] || 0, nz = { S: 1, N: -1 }[e.face] || 0;
        let y = l.piso.y, pior = 0;
        for (let o = 0.05; o < 2; o += 0.1) {   // andando para fora pelo meio da porta
          const X = i.bx + e.x + nx * (0.225 + o), Z = i.bz + e.z + nz * (0.225 + o);
          let chao = t.heightAt(X, Z);
          for (const g of l.piso.degraus) if (X >= g.x0 && X <= g.x1 && Z >= g.z0 && Z <= g.z1) chao = Math.max(chao, g.y1);
          pior = Math.max(pior, y - chao); y = chao;
        }
        assert.ok(pior <= 0.22 + 1e-9, `${s} ${l.nome}, porta ${e.face}: degrau de ${pior.toFixed(3)} m`);
      }
    }
  });

  it('móvel de dentro cabe na sala (nem atravessa parede nem fura o forro); o da calçada pousa no chão que se vê', async () => {
    const Mb = await importar('mobilia-cidade.js');
    for (const { s, t, mundo } of casos) for (const l of mundo.cidade.lojas) {
      const i = mundo.cidade.interiores.find(q => q.idx === l.idx), a = i.plan.w / 2 - 0.45, b = i.plan.d / 2 - 0.45, teto = i.gy + i.gfH - 0.04;
      const ruaMin = new Map();
      for (const p of l.pecas) {
        if (p.grupo !== 'recheio' || p.desenho === false) continue;
        if (p.fora) { if (p.movel) ruaMin.set(p.movel, Math.min(ruaMin.get(p.movel) ?? Infinity, (p.y - p.h / 2) - Mb.chaoVisto(p.x, p.z, t.heightAt, mundo.cidade.gy))); continue; }
        const x0 = p.x - p.w / 2 - i.bx, x1 = p.x + p.w / 2 - i.bx, z0 = p.z - p.d / 2 - i.bz, z1 = p.z + p.d / 2 - i.bz;
        assert.ok(x0 >= -a - 0.02 && x1 <= a + 0.02 && z0 >= -b - 0.02 && z1 <= b + 0.02, `${s} ${l.nome}: peça fora da sala (${[x0, x1, z0, z1].map(v => v.toFixed(2))})`);
        assert.ok(p.y + p.h / 2 <= teto + 1e-6, `${s} ${l.nome}: peça fura o forro em ${(p.y + p.h / 2 - teto).toFixed(3)} m`);
        assert.ok(p.y - p.h / 2 >= l.piso.y - 0.11, `${s} ${l.nome}: peça enterrada no piso`);
      }
      for (const [m, d] of ruaMin) assert.ok(Math.abs(d) <= 0.03, `${s} ${l.nome}: móvel de calçada #${m} com o pé a ${d.toFixed(3)} m do chão`);
    }
  });

  it('tudo da loja é urbano e fica fora do carro', () => {
    for (const { mundo } of casos) {
      const daLoja = mundo.paredes.filter((w, k) => /^lote#\d+\/(bar|mercadinho|barbearia|farmacia)$/.test(mundo.origens[k]));
      assert.ok(daLoja.length > 20);
      for (const w of daLoja) { assert.equal(w.city, true); assert.equal(w.semCarro, true); }
      for (const l of mundo.cidade.lojas) for (const p of l.plataformas) assert.equal(p.city, true);
    }
  });

  it('o peso cabe no orçado: até 4 500 triângulos de móvel e 1 200 de casca por loja', () => {
    for (const l of casos[0].mundo.cidade.lojas) {
      const tris = g => l.pecas.filter(p => p.grupo === g && p.desenho !== false).length * 12 + l.malhas.filter(m => m.grupo === g).reduce((a, m) => a + 2 * m.tris.length / 3, 0);
      assert.ok(tris('recheio') <= 4500, `${l.nome}: ${tris('recheio')} triângulos de móvel`);
      assert.ok(tris('casca') <= 1200, `${l.nome}: ${tris('casca')} triângulos de casca`);
    }
  });
});
