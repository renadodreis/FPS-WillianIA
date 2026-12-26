/* ================================================================
   CHUVA DEBAIXO DE TETO DESENHADO — a gota que se vê, contra a malha que se vê.

   Chuva forte, a câmera no lugar, os quadros andando. Para cada gota VISÍVEL
   (escala lida das colunas da matriz: no three r185 a gota oculta é singular e
   decompose() devolve 1) sai um raio para CIMA da ponta dela contra as malhas
   DESENHADAS do lugar (não contra js/cover.js, que é a regra sob teste). Raio
   que bate em teto desenhado = gota dentro.

   1. Torre Nexus, os dez andares, quatro pontos por andar: a gota dentro da
      casca (|x|, |z| < 8,7 m do centro, abaixo do terraço). Âncora: as malhas
      da cidade e do interior (cityMesh, cityTrimMesh, cityInteriorMesh). Na
      fase 1 a escada chovia: 67 a 144 gotas por andar debaixo dos lances — o
      poço da escada saía aberto no terraço e nenhuma laje o cobria; hoje a
      casa de escada (js/paredes.js CASA) fecha o poço e o teto dela é laje.
   2. O mercado (e o refúgio, quando a semente o tem): a gota dentro do
      retângulo GIRADO do GLB com teto dele acima a menos de 8 m. Fase 1: 99
      gotas (o telhado climático não existia: js/cover.js addRoofMask).

   Controle positivo: gotas visíveis lá fora no mesmo quadro (> 1000), senão a
   chuva nem engatou e o zero não diria nada.

   Mutantes (o número que este arquivo deu):
   - o teto da casa de escada fora do telhado climático (game.js, o laço das
     lajes): 108 e 120 gotas no térreo e no 1º andar — caso 1 vermelho;
   - sem o Cover.addRoofMask do mercado (game.js placeProp): 199 gotas no
     mercado — caso 2 vermelho.
   (A ponta da gota em vez do meio, js/env.js, não muda este arquivo: medida
   contra o meio, ela não pega gota nenhuma a mais aqui.)

   Medido fora deste arquivo (os telhados são de outras frentes, relatório da
   torre): torres de vigia 10–23 gotas debaixo dos patamares da escada (igual
   à fase 1), cabanas 0–7 rente ao telhado inclinado (fase 1: 1–8), paradas
   9–39, casas do morro 0–12 numa caixa de 6 m, castelo 99 rente às ameias.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame } = require('./helpers/harness');

const PORT = 3488;

/* roda na página: liga a chuva, põe o jogador no ponto e lê as gotas por `quadros` quadros */
function contar({ pontos, quadros, malhas, raio, longe }) {
  const G = window.__game, MP = window.__MP, T = MP.THREE, P = MP.player, QA = window.QA;
  if (!window.__chuvaLigada) { G.Env.weather = 'chuva'; QA.tick(400); window.__chuvaLigada = true; }
  MP.scene.updateMatrixWorld(true);
  const alvos = malhas.map(n => MP.scene.getObjectByName(n)).filter(Boolean);
  const ray = new T.Raycaster(), up = new T.Vector3(0, 1, 0), m4 = new T.Matrix4(), q = new T.Vector3(), rain = MP.scene.getObjectByName('rainFx');
  let fora = 0, dentro = 0; const ex = [];
  for (const pt of pontos) {
    QA.reset(pt.x, pt.z);
    for (let f = 0; f < quadros; f++) {
      P.pos.set(pt.x, pt.y + 0.02, pt.z); P.vel.set(0, 0, 0);
      QA.tick(1, 1 / 20);
      if (f < 4) continue;
      for (let i = 0; i < rain.count; i++) {
        rain.getMatrixAt(i, m4);
        const e = m4.elements, sy = Math.hypot(e[4], e[5], e[6]);
        if (sy <= 0.01) continue;
        q.set(e[12], e[13] + 0.425 * sy, e[14]);
        if (q.y < MP.heightAt(q.x, q.z)) continue;          // já entrou no chão: ninguém a vê, e a base de pedra do mercado também desce ali
        if (!new Function('q', 'return ' + raio)(q)) { fora++; continue; }
        ray.set(q, up); ray.far = longe;
        /* telhado é o que está a mais de 2,3 m do chão, como no caso 3: a gota entre as ripas de um caixote vazado, na
           areia, contava uma vez em vinte rodadas */
        const h = ray.intersectObjects(alvos, true).find(h => h.point.y - MP.heightAt(q.x, q.z) > 2.3);
        if (h) { dentro++; if (ex.length < 4) ex.push([+q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2), h.object.name || h.object.parent && h.object.parent.name, +h.distance.toFixed(2)]); }
      }
    }
  }
  return { fora, dentro, ex, alvos: alvos.length };
}

describe('Chuva debaixo de teto desenhado', { timeout: 400000 }, () => {
  let h;
  before(async () => { h = await bootGame({ port: PORT, worldSeed: '424242', query: '?tier=baixo', online: false }); });
  after(async () => { if (h) await h.close(); });

  it('1 — Torre Nexus: zero gotas dentro da casca nos dez andares', async () => {
    const lugar = await h.play(() => {
      const S = window.__game.Structures, N = S.NEXUS_INTERIOR;
      return { cx: S.heliSpot.x, cz: S.heliSpot.z, gy: N.gy, fh: N.fh, nf: N.floors, topo: N.towerTopY };
    });
    const ruins = [];
    for (let k = 0; k < lugar.nf; k++) {
      const y = lugar.gy + (k ? k * lugar.fh : 0);
      const pontos = [[2, 2], [-2, 5], [5, -5], [-6, -6]].map(([dx, dz]) => ({ x: lugar.cx + dx, y, z: lugar.cz + dz }));
      const raio = `Math.abs(q.x - ${lugar.cx}) < 8.7 && Math.abs(q.z - ${lugar.cz}) < 8.7 && q.y < ${lugar.topo}`;
      const r = await h.play(contar, { pontos, quadros: 20, malhas: ['cityMesh', 'cityTrimMesh', 'cityInteriorMesh'], raio, longe: 40 });
      assert.equal(r.alvos, 3, 'pré-condição: as três malhas da cidade na cena');
      assert.ok(r.fora > 1000, `andar ${k}: a chuva não engatou (${r.fora} gotas lá fora)`);
      if (r.dentro) ruins.push({ k, ...r });
    }
    assert.deepEqual(ruins, [], `gotas dentro da torre: ${JSON.stringify(ruins)}`);
  });

  it('2 — o mercado (e o refúgio): zero gotas debaixo do telhado desenhado', async () => {
    const lugares = await h.play(() => window.__game.Structures.sites.filter(s => s.type === 'mercado' || s.type === 'refúgio').map(s => ({ tipo: s.type, x: s.x, z: s.z, r: s.r })));
    assert.ok(lugares.some(l => l.tipo === 'mercado'), 'pré-condição: o mercado foi carregado');
    for (const L of lugares) {
      // a malha do GLB: a raiz que game.js (placeProp) pôs no centro exato do sítio
      const nome = await h.play(L => {
        const raiz = window.__MP.scene.children.find(o => o.isGroup && Math.hypot(o.position.x - L.x, o.position.z - L.z) < 0.01);
        if (!raiz) return null;
        raiz.name = raiz.name || 'qa-' + L.tipo;
        return raiz.name;
      }, L);
      assert.ok(nome, `pré-condição: a malha do ${L.tipo} na cena`);
      const pontos = [{ x: L.x + L.r + 1.5, y: await h.play(L => window.__MP.groundAt(L.x + L.r + 1.5, L.z, 999), L), z: L.z }];
      const raio = `Math.hypot(q.x - ${L.x}, q.z - ${L.z}) < ${L.r + 1}`;
      const r = await h.play(contar, { pontos, quadros: 24, malhas: [nome], raio, longe: 8 });
      assert.ok(r.fora > 1000, `${L.tipo}: a chuva não engatou (${r.fora})`);
      assert.equal(r.dentro, 0, `${L.tipo}: ${r.dentro} gotas debaixo do telhado desenhado ${JSON.stringify(r.ex)}`);
    }
  });

  it('3 — em volta deles, a céu aberto, chove: o telhado climático é a planta do desenho, não a caixa do modelo', async () => {
    const r = await h.play(() => {
      const MP = window.__MP, T = MP.THREE, C = window.__game.Cover, ray = new T.Raycaster(), baixo = new T.Vector3(0, -1, 0), o = new T.Vector3(), out = [];
      for (const s of window.__game.Structures.sites.filter(q => q.type === 'mercado' || q.type === 'refúgio')) {
        const raiz = MP.scene.children.find(q => q.isGroup && Math.hypot(q.position.x - s.x, q.position.z - s.z) < 0.01); raiz.updateWorldMatrix(true, true);
        let ceu = 0, seco = 0, teto = 0, molha = 0;
        // a primeira coisa desenhada de cima para baixo, até 2,3 m do chão (abaixo disso é caixote, não telhado)
        const tem = (x, z, y) => { o.set(x, y + 30, z); ray.set(o, baixo); ray.far = 30 - 2.3; return ray.intersectObject(raiz, true).length > 0; };
        for (let x = s.x - s.r; x <= s.x + s.r; x += 0.75) for (let z = s.z - s.r; z <= s.z + s.r; z += 0.75) {
          const y = MP.heightAt(x, z), perto = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].map(([a, b]) => tem(x + a, z + b, y));
          const coberto = C.isCovered(x, y + 1.2, z);
          if (perto.every(Boolean)) { teto++; if (!coberto) molha++; } else if (!perto.some(Boolean)) { ceu++; if (coberto) seco++; }
        }
        out.push({ tipo: s.type, ceu, seco, teto, molha });
      }
      return out;
    });
    console.log(`      ${r.map(q => `${q.tipo}: céu aberto ${q.seco}/${q.ceu} secos, debaixo do teto ${q.molha}/${q.teto} molhados`).join('; ')}`);
    for (const q of r) { assert.ok(q.ceu > 40 && q.teto >= 5, JSON.stringify(q)); assert.ok(q.seco <= q.ceu * 0.02, `${q.tipo}: ${q.seco} de ${q.ceu} pontos a céu aberto sem chuva`); assert.equal(q.molha, 0, `${q.tipo}: ${q.molha} de ${q.teto} pontos debaixo do teto com chuva`); }
  });
});
