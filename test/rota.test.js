/* ================================================================
   POR ONDE IR (js/rota.js), no grafo de verdade do morro (js/favela.js).

   Prova independente: a menor distância refeita aqui por Bellman-Ford, com os pesos
   declarados, e o passo de verdade (js/passo.js) andando a rota inteira.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { morroReal, chaoSobre } = require('./helpers/morro-node');
const { importar, comEstruturas } = require('./helpers/pve-mundo');

let M, R, F;
before(async () => { M = await morroReal(); F = await importar('rota.js'); R = F.criarRotas(M.morro.caminhos); });

describe('Rotas do morro', () => {
  it('o caminho é o mais curto: bate com Bellman-Ford de todo posto até a sala do chefe', () => {
    const { nos, arestas } = M.morro.caminhos, PESO = { chao: 1, escada: 1.25, laje: 2.5 }, para = M.morro.chefe.no, d = new Float64Array(nos.length).fill(Infinity);
    d[para] = 0;
    for (let muda = true; muda;) { muda = false; for (const [a, b, tipo] of arestas) { const c = Math.hypot(nos[a].x - nos[b].x, nos[a].y - nos[b].y, nos[a].z - nos[b].z) * PESO[tipo]; if (d[a] + c < d[b] - 1e-9) { d[b] = d[a] + c; muda = true; } if (d[b] + c < d[a] - 1e-9) { d[a] = d[b] + c; muda = true; } } }
    const { dist, prox } = R.campo(para);
    for (const g of M.morro.guardas) {
      assert.ok(Math.abs(dist[g.no] - d[g.no]) < 0.01, `do nó ${g.no}: ${dist[g.no].toFixed(1)} m, e o mais curto tem ${d[g.no].toFixed(1)}`);
      const r = R.rota(g.no, para); assert.equal(r[r.length - 1], para);
      for (let i = 1; i < r.length; i++) assert.ok(prox[r[i - 1]] === r[i] && dist[r[i]] < dist[r[i - 1]], 'a rota andou para longe');
    }
  });

  it('altura conta: quem está na laje e quem está no beco debaixo dela partem de nós diferentes', () => {
    const lajes = M.morro.guardas.filter(g => g.tipo === 'laje'); assert.ok(lajes.length >= 10);
    for (const g of lajes) {
      assert.equal(R.perto(g.x, g.y, g.z), g.no, 'a laje do posto');
      const embaixo = R.perto(g.x, M.heightAt(g.x, g.z), g.z);
      assert.ok(M.morro.caminhos.nos[embaixo].y < g.y - 1.5, `${g.x.toFixed(0)};${g.z.toFixed(0)}: do chão ele mandou para o nó de cima`);
    }
  });

  it('quem está no meio do trecho sai pela ponta que chega antes, sem voltar ao começo', () => {
    const { nos, arestas } = M.morro.caminhos, para = M.morro.chefe.no, { dist } = R.campo(para); let n = 0;
    for (const [a, b, tipo] of arestas) {
      if (tipo !== 'chao' || Math.hypot(nos[a].x - nos[b].x, nos[a].z - nos[b].z) < 6) continue;
      const meio = { x: (nos[a].x + nos[b].x) / 2, y: (nos[a].y + nos[b].y) / 2, z: (nos[a].z + nos[b].z) / 2 }, i = R.entrar(meio.x, meio.y, meio.z, para);
      if (i !== a && i !== b) continue;                // cruza com outro trecho no meio
      n++; assert.equal(i, dist[a] < dist[b] ? a : b, `trecho ${a}–${b}: voltou para trás`);
    }
    assert.ok(n > 20, `só ${n} trechos compridos`);
  });

  /* a escada passa rente à laje da casa do lado: pela geometria, quem está nela e muda de
     destino saía por cima das casas e dava a volta no morro (o par da ronda, 40 m a pé) */
  it('quem está no meio do trecho e muda de destino sai por uma das duas pontas dele, a mais curta', () => {
    const { nos, arestas } = M.morro.caminhos, destinos = M.morro.guardas.map(g => g.no).filter((n, i, l) => l.indexOf(n) === i), p = { x: 0, y: 0, z: 0 }; let n = 0, fora = 0;
    for (const [a, b] of arestas) for (const k of [0.25, 0.5, 0.75]) for (const para of destinos) {
      const A = nos[a], B = nos[b], { dist } = R.campo(para), l = Math.hypot(B.x - A.x, B.z - A.z) || 1;      // ninguém anda no fio do eixo: meio metro ao lado
      p.x = A.x + (B.x - A.x) * k - (B.z - A.z) / l * 0.5; p.y = A.y + (B.y - A.y) * k; p.z = A.z + (B.z - A.z) * k + (B.x - A.x) / l * 0.5;
      const i = R.sair(p, a, b, para), outro = i === a ? b : a, ate = q => dist[q] + Math.hypot(nos[q].x - p.x, nos[q].z - p.z);
      n++; assert.ok((i === a || i === b) && ate(i) <= ate(outro) + 1e-3, `trecho ${a}–${b} a ${k}, para ${para}: saiu por ${i}`);
      const g = R.entrar(p.x, p.y, p.z, para); if (g !== a && g !== b) fora++;
    }
    assert.ok(n > 10000 && fora > 0, `cenário: ${n} casos, ${fora} em que a geometria daria outro trecho`);
  });

  /* o trecho mais perto podia estar do outro lado da mureta, e o nó atrás da mesa da laje:
     chamado para a rua, o guarda empurrava uma das duas até a partida acabar. Os cantos são
     medidos aqui, no piso e nas paredes de verdade, e quem prova é o passo de verdade */
  it('de qualquer canto em volta do posto o corpo chega ao caminho: primeiro à porta dele, depois ao nó', async () => {
    const S = await comEstruturas(M.paredes), groundAt = chaoSobre(M.heightAt, M.pisos), { criarPasso, novoPasso } = await importar('passo.js'); S.collide = (await importar('paredes.js')).criarConsultaParedes(M.paredes).empurrar;
    const passo = criarPasso({ Structures: S, obstaclesNear: () => [], heightAt: M.heightAt, groundAt }), Q = F.criarRotas(M.morro.caminhos, undefined, passo.reto), largo = M.morro.guardas.find(g => g.tipo === 'portao').no, ruins = [], l = { x: 0, y: 0, z: 0 }; let n = 0, portas = 0;
    for (const g of M.morro.guardas) for (let i = 0; i < 12; i++) {
      const dx = Math.sin(i / 6 * Math.PI), dz = Math.cos(i / 6 * Math.PI), p = { x: g.x, y: g.y, z: g.z };
      for (let k = 0.3; k <= 4.5; k += 0.3) { const x = l.x = g.x + dx * k, z = l.z = g.z + dz * k, y = l.y = groundAt(x, z, p.y + 0.1); S.collide(l, 0.42, 1.9); if (Math.abs(y - p.y) > 0.4 || Math.hypot(l.x - x, l.z - z) > 0.02) break; p.x = x; p.y = y; p.z = z; }
      const de = `${p.x.toFixed(1)};${p.y.toFixed(1)};${p.z.toFixed(1)}`, no = Q.entrar(p.x, p.y, p.z, largo), porta = Q.porta && { ...Q.porta }, trilho = Q.modoDaqui === F.ESCADA, c = novoPasso(); let t = 0; n++; if (porta) portas++;
      for (const q of porta ? [porta, Q.nos[no]] : [Q.nos[no]]) while (Math.hypot(q.x - p.x, q.z - p.z) > 0.35 && t < 15) { passo.andar(c, p, q, 2.8, 1 / 60, { r: 0.42, h: 1.9, giro: 6, chega: 0.1, queda: 1, trilho: trilho && q !== porta }); t += 1 / 60; }
      if (t >= 15) ruins.push(`de ${de} ao nó ${no}: 15 s, e está em ${p.x.toFixed(1)};${p.y.toFixed(1)};${p.z.toFixed(1)}`);
    }
    assert.deepEqual(ruins, []); assert.ok(n === M.morro.guardas.length * 12 && portas > 5, `cenário: ${n} cantos, ${portas} pela porta`);
  });

  /* mutante: escada andada como rua (sem trilho) deixa rotas paradas no pé dela. Cortando as
     quinas (`cortar`) as mesmas rotas têm de chegar, sem cair, e mais curtas */
  it('o soldado completa as 82 rotas entre o largo e os postos, a 2,6 e a 3,8 m/s, sem cair; e cortando a quina, por menos chão', async t => {
    const S = await comEstruturas(M.paredes), groundAt = chaoSobre(M.heightAt, M.pisos), { criarPasso, novoPasso } = await importar('passo.js'); S.collide = (await importar('paredes.js')).criarConsultaParedes(M.paredes).empurrar;
    const passo = criarPasso({ Structures: S, obstaclesNear: () => [], heightAt: M.heightAt, groundAt }), largo = M.morro.guardas.find(g => g.tipo === 'portao').no, ruins = [], andou = { nos: 0, corta: 0 };
    for (const jeito of ['nos', 'corta']) {
      const Q = F.criarRotas(M.morro.caminhos, undefined, jeito === 'corta' ? passo.reto : undefined);
      for (const vel of [2.6, 3.8]) for (const g of M.morro.guardas) for (const [de, para] of [[g.no, largo], [largo, g.no]]) {
        const { prox } = Q.campo(para), p = { ...Q.nos[de] }, c = novoPasso(), G = { no: prox[de], antes: de, modo: Q.modo(de, prox[de]) }; let t = 0, ar = 0, n = 0, chegou = de === para;
        while (!chegou && t < 300) {
          if (n++ % 18 === 0) { const era = { ...G }; Q.cortar(G, p, para); if (G.no !== era.no) assert.ok(G.modo === era.modo && G.modo !== F.LAJE && prox[G.antes] === G.no, `cortou de ${era.no} a ${G.no}, modo ${era.modo}`); }
          const q = Q.nos[G.no], reto = G.modo === F.RUA && G.no !== para && Q.modo(G.no, prox[G.no]) === F.RUA;
          passo.andar(c, p, q, G.modo === F.ESCADA ? Math.min(vel, 2.8) : vel, 1 / 60, { r: 0.42, h: 1.9, giro: 6, chega: 0.1, segue: reto, queda: G.modo === F.LAJE ? 1 : 0, trilho: G.modo === F.ESCADA }); t += 1 / 60;
          if (Math.abs(p.y - groundAt(p.x, p.z, p.y + 0.3)) > 0.35) ar++;
          if (Math.hypot(q.x - p.x, q.z - p.z) < (reto ? 0.7 : 0.35) && Math.abs(q.y - p.y) < 1.2) { if (G.no === para) chegou = true; else { G.modo = Q.modo(G.no, prox[G.no]); G.antes = G.no; G.no = prox[G.no]; } }
        }
        andou[jeito] += c.andou;
        if (!chegou || ar > 3) ruins.push(`${jeito} ${vel} m/s ${de}→${para}: ${chegou ? `${ar} quadros no ar` : `parou em ${p.x.toFixed(1)};${p.y.toFixed(1)};${p.z.toFixed(1)}`}`);
      }
    }
    assert.deepEqual(ruins, []); t.diagnostic(`de nó em nó ${andou.nos.toFixed(0)} m, cortando ${andou.corta.toFixed(0)}`);
    assert.ok(andou.corta < andou.nos * 0.98, `cortou só ${(100 - andou.corta / andou.nos * 100).toFixed(1)} % do chão`);
  });
});
