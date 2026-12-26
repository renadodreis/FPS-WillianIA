/* ================================================================
   TORRE NEXUS — os móveis dos dez andares (js/paredes.js PLANTA_NEXUS), em Node.

   A régua é escrita aqui, à mão, a partir das PAREDES do mundo (o que barra o
   corpo do jogador e dos bots, a lista do servidor): uma grade de 0,25 m em
   cada andar; célula livre = o corpo (r = 0,42 m, da canela à cabeça: acima do
   degrau de 0,65 m e abaixo de 1,8 m) não encosta em parede de corpo. Andando
   em quatro direções a partir de onde a escada chega (no térreo, da porta):

   1. >= 99 % das células livres de cada andar são alcançáveis — móvel não
      fecha canto que se vê e não se alcança.
   2. A escada fica livre: nenhum móvel no poço nem no corredor de chegada do
      lance B (x de -6,725 a -4,9, z de -4,1 a -2,6), com folga de 0,3 m.
   3. Os postos dos guardas (js/guardasdatorre.js POSTOS) e dos Executivos
      (o plano do mundo) ficam em célula alcançável do andar deles.
   4. Dez andares com tema e móvel de verdade: pelo menos 6 peças de corpo por
      andar.

   Hoje: 100 % em todos os andares (0: 3902/3902 … 9: 3561/3561).
   Mutantes (o número que este arquivo deu):
   - um caixote no corredor de chegada do 1º andar: o andar inteiro fora do
     alcance (0 de 3268) — casos 1 e 2 vermelhos;
   - o posto do guarda do 5º andar em cima de um rack: caso 3 vermelho;
   - dois painéis fechando o canto NE do 4º andar: 6 células presas
     (99,85 %) — VERDE: bolsão menor que 1 % do andar passa, que é a régua.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');
const Bots = require('../scripts/bots.js');

const JS = path.join(__dirname, '..', 'js');
const importar = f => import(url.pathToFileURL(path.join(JS, f)).href);
const PASSO = 0.25, R = 0.42, DEGRAU = 0.65, CABECA = 1.8;

describe('Torre Nexus: os móveis', () => {
  let andares, postos, I, moveis;
  before(async () => {
    const [P, Gd] = await Promise.all([importar('paredes.js'), importar('guardasdatorre.js')]);
    const t = await Bots.createBotTerrain(424242);
    const mundo = P.construirMundoSolido({ worldSeed: 424242, heightAt: t.heightAt, slopeAt: t.slopeAt, WATER_LEVEL: t.WATER_LEVEL, CITY: t.CITY });
    const { nexus, cx, cz } = mundo.cidade;
    I = nexus.info;
    const perto = P.paredesDoJogo(mundo).filter(w => !w.noCollide && w.x1 > cx - 10 && w.x0 < cx + 10 && w.z1 > cz - 10 && w.z0 < cz + 10);
    moveis = nexus.ops.filter(o => o.tipo === 'movel');
    andares = [];
    for (let k = 0; k < I.floors; k++) {
      const y = k ? I.gy + k * I.fh : I.lobbyY;
      const corta = perto.filter(w => w.y1 > y + DEGRAU && w.y0 < y + CABECA);
      const M = Math.floor((I.half - R) / PASSO), lado = 2 * M + 1, livre = new Uint8Array(lado * lado);
      const noPoco = (x, z) => x < I.well.x1 + R && z < I.well.z1 + R;
      for (let i = 0; i < lado; i++) for (let j = 0; j < lado; j++) {
        const x = (i - M) * PASSO, z = (j - M) * PASSO;
        if (noPoco(x, z)) continue;
        const wx = cx + x, wz = cz + z;
        if (!corta.some(w => wx > w.x0 - R && wx < w.x1 + R && wz > w.z0 - R && wz < w.z1 + R)) livre[i * lado + j] = 1;
      }
      // de onde se chega: a escada (no térreo, a porta)
      const [sx, sz] = k ? [-5.8, -3.3] : [0, I.half - R - 0.1];
      const ini = Math.round(sx / PASSO + M) * lado + Math.round(sz / PASSO + M), visto = new Uint8Array(lado * lado), fila = [ini];
      if (livre[ini]) visto[ini] = 1;
      while (fila.length) {
        const c = fila.pop(), i = Math.floor(c / lado), j = c % lado;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, b = j + dj, n = a * lado + b;
          if (a < 0 || b < 0 || a >= lado || b >= lado || !livre[n] || visto[n]) continue;
          visto[n] = 1; fila.push(n);
        }
      }
      let nLivre = 0, nVisto = 0; for (let c = 0; c < livre.length; c++) { nLivre += livre[c]; nVisto += visto[c]; }
      const alcanca = (x, z) => { const i = Math.round(x / PASSO + M), j = Math.round(z / PASSO + M); return !!visto[i * lado + j]; };
      andares.push({ k, y, nLivre, nVisto, inicioLivre: !!livre[ini], alcanca });
    }
    postos = Gd.POSTOS.filter(p => p.k < I.floors).map(p => ({ nome: 'guarda', k: p.k, x: p.x, z: p.z }))
      .concat(mundo.plano.campsNexus.map(c => ({ nome: 'executivo', k: Math.round((c.floorY - I.gy) / I.fh), x: c.x - cx, z: c.z - cz })));
  });

  it('1 — >= 99 % das células livres de cada andar se alcançam da escada', t => {
    t.diagnostic(andares.map(a => `${a.k}: ${a.nVisto}/${a.nLivre}`).join(' · '));
    const ruins = andares.filter(a => !a.inicioLivre || a.nVisto / a.nLivre < 0.99).map(a => ({ k: a.k, livres: a.nLivre, alcancadas: a.nVisto, frac: +(a.nVisto / a.nLivre).toFixed(4), inicio: a.inicioLivre }));
    assert.ok(andares.every(a => a.nLivre > 1500), `pré-condição: andar com área livre de verdade (${andares.map(a => a.nLivre)})`);
    assert.deepEqual(ruins, [], `andares com canto fechado: ${JSON.stringify(ruins)}`);
  });

  it('2 — nenhum móvel no poço da escada nem no corredor de chegada do lance B', () => {
    const F = 0.3, zonas = [{ nome: 'poço', x0: I.well.x0, x1: I.well.x1, z0: I.well.z0, z1: I.well.z1 }, { nome: 'chegada', x0: I.xB0, x1: I.xB1, z0: I.zBot, z1: I.zBot + 1.5 }];
    const dentro = [];
    for (const m of moveis) for (const Z of zonas)
      if (m.x1 > Z.x0 - F && m.x0 < Z.x1 + F && m.z1 > Z.z0 - F && m.z0 < Z.z1 + F && m.nome !== 'carpete') dentro.push({ k: m.k, nome: m.nome, zona: Z.nome, x: [+m.x0.toFixed(2), +m.x1.toFixed(2)], z: [+m.z0.toFixed(2), +m.z1.toFixed(2)] });
    assert.deepEqual(dentro, [], `móvel na escada: ${JSON.stringify(dentro)}`);
  });

  it('3 — os postos dos guardas e dos Executivos ficam onde o andar se alcança', () => {
    assert.ok(postos.length >= 11, `pré-condição: ${postos.length} postos dentro dos andares`);
    const ruins = postos.filter(p => !andares[p.k].alcanca(p.x, p.z));
    assert.deepEqual(ruins, [], `posto fora do alcance: ${JSON.stringify(ruins)}`);
  });

  it('4 — dez andares mobiliados: >= 6 peças de corpo em cada um', () => {
    const por = Array.from({ length: I.floors }, (_, k) => moveis.filter(m => m.k === k && m.parede && !m.parede.noCollide).length);
    assert.ok(por.every(n => n >= 6), `peças de corpo por andar: ${por}`);
  });
});
