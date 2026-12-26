/* ================================================================
   A ENCOSTA E A BORDA DO MAPA (game.js, a cor do relevo; js/borda.js).

   Do laudo de quem jogou: "o morro em volta da favela é cinza-lilás e
   liso" (olho-5) e "a borda do mundo aparece do heliponto e do
   helicóptero, com capim solto sobre o vazio branco" (olho-19). A pedra era
   um cinza azulado, que ao lado do verde lê lilás, e a malha do relevo
   acabava em 550 m com o capim nascendo até 604.

   ÂNCORA: a malha DESENHADA (posições, triângulos e cores do terrainMesh).
   A inclinação sai dela, e não da conta que escolhe a cor.
   Porta 28531.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('a encosta e a borda do mapa', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 28531 }); });
  after(async () => { if (h) await h.close(); });

  it('a pedra da encosta é quente, com mata em manchas, e nenhuma mata nasce em duna', async t => {
    const r = await h.play(() => {
      const G = window.__game, g = G.terrainMesh.geometry, p = g.attributes.position, c = g.attributes.color, n = g.attributes.normal;
      const q = { pedras: 0, frias: 0, exemplo: null, encosta: 0, verde: 0, luz: 0, dunas: 0, verdes: 0 };
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), sobe = Math.sqrt(1 - n.getY(i) ** 2) / n.getY(i), r = c.getX(i), v = c.getY(i), a = c.getZ(i);
        if (Math.hypot(x - 420, z + 420) < 190 || Math.hypot(x + 340, z - 130) < 100) continue;                          // vulcão e cidade
        const favela = Math.abs(x - 540) < 130 && z > -140 && z < 260;
        if (sobe > 1.05 && (favela || y < 17) && v <= Math.max(r, a) * 1.02) { q.pedras++; if (a >= r) { q.frias++; q.exemplo = q.exemplo || [x, z, r, v, a].map(k => +k.toFixed(3)); } }
        if (favela && sobe > 0.6) { q.encosta++; q.luz += 0.2126 * r + 0.7152 * v + 0.0722 * a; if (v > r * 1.35) q.verde++; }
        if (G.biomeAt(x, z) < -0.5 && sobe > 0.35 && y > 1) { q.dunas++; if (v > r) q.verdes++; }
      }
      return q;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.pedras > 30 && r.encosta > 300 && r.dunas > 300, `cenário: ${r.pedras} pedras, ${r.encosta} de encosta, ${r.dunas} de duna`);
    assert.equal(r.frias, 0, `${r.frias} de ${r.pedras} vértices de pedra têm mais azul que vermelho (${r.exemplo}): lê lilás`);
    const parte = r.verde / r.encosta, luz = r.luz / r.encosta;
    assert.ok(parte > 0.45 && parte < 0.85, `${(parte * 100).toFixed(0)}% da encosta em volta da favela é verde: sem mancha ela é lisa`);
    // o cinza de antes dava 0,200. Com 0,164 o soldado a 80 m perdia 10 a 15 % do contraste contra ela, de dia e de noite
    assert.ok(luz > 0.195, `a encosta em volta da favela reflete ${luz.toFixed(3)}: escura assim ela esconde soldado`);
    assert.equal(r.verdes, 0, `${r.verdes} de ${r.dunas} vértices de duna viraram mata`);
  });

  it('para fora dos quatro lados há chão até a névoa fechar, e o capim de fora nasce em cima dele', async t => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, malha = G.terrainMesh, raio = new T.Raycaster(), d = new T.Vector3(), o = new T.Vector3();
      const M = MP.CFG.WORLD_SIZE / 2, neblina = MP.scene.fog.far, q = { raios: 0, vazios: 0, exemplo: null, capim: 0, solto: 0, pior: 0, funda: Infinity };
      malha.geometry.computeBoundingSphere(); malha.geometry.computeBoundingBox(); raio.far = 1e4;
      const alcance = malha.geometry.boundingBox.max.x;
      /* de quem voa a 30 m do chão, na última faixa em que se chega (539 m): olhando para fora e para baixo, chão ou névoa */
      for (let l = 0; l < 4; l++) for (let k = -5; k <= 5; k++) {
        const s = l * Math.PI / 2, fora = [Math.sin(s), Math.cos(s)], ao = [fora[1], -fora[0]], x = fora[0] * 539 + ao[0] * k * 100, z = fora[1] * 539 + ao[1] * k * 100;
        o.set(x, MP.heightAt(x, z) + 30, z);
        for (const giro of [-0.7, 0, 0.7]) for (const baixa of [0.06, 0.12, 0.25, 0.5]) {
          const c = Math.cos(giro), e = Math.sin(giro);
          d.set(fora[0] * c + ao[0] * e, -baixa, fora[1] * c + ao[1] * e).normalize(); raio.set(o, d); q.raios++;
          // sem chão na frente, o vazio só se vê se o raio passa da última malha antes de a névoa fechar
          const sai = Math.min(...[0, 2].map(e => (Math.sign(d.getComponent(e)) * alcance - o.getComponent(e)) / d.getComponent(e)).filter(v => v > 0));
          if (!raio.intersectObject(malha, false)[0] && sai < neblina) { q.vazios++; q.exemplo = q.exemplo || [x, z, giro, baixa].map(v => +v.toFixed(2)); }
        }
      }
      // o capim vai até 65 m do jogador, com a altura do relevo: a malha tem de estar lá embaixo dele
      d.set(0, -1, 0);
      for (let i = 0; i < 400; i++) {
        const l = i % 4, s = l * Math.PI / 2, fora = [Math.sin(s), Math.cos(s)], ao = [fora[1], -fora[0]], a = (i * 0.618034 % 1 - 0.5) * 2 * M, f = M + 1 + i * 0.754877 % 1 * 52;
        const x = fora[0] * f + ao[0] * a, z = fora[1] * f + ao[1] * a, chao = MP.heightAt(x, z); if (chao < -4.5) continue;
        o.set(x, 400, z); raio.set(o, d); const toque = raio.intersectObject(malha, false)[0], vao = (toque ? Math.abs(toque.point.y - chao) : 99) / (f - 539);
        q.capim++; q.pior = Math.max(q.pior, vao); if (vao > 0.06) q.solto++;   // visto do ponto mais perto a que se chega
      }
      /* o lago segue para fora do mapa (pedido do dono: a margem reta na borda some). A terra de fora abaixo da água tem de
         estar debaixo do plano DESENHADO do lago, lido da malha dele */
      const lago = MP.scene.children.find(o => o.isMesh && o.material.uniforms && o.material.uniforms.uDeep);
      lago.geometry.computeBoundingBox(); lago.updateMatrixWorld(true);
      const cobre = lago.geometry.boundingBox.clone().applyMatrix4(lago.matrixWorld);
      q.nivel = cobre.max.y; q.descoberta = 0; q.fundas = 0;
      const p = malha.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
        if (Math.max(Math.abs(x), Math.abs(z)) <= M + 1 || y >= q.nivel) continue;
        q.fundas++; q.funda = Math.min(q.funda, y);
        if (Math.abs(x) > cobre.max.x || Math.abs(z) > cobre.max.z) q.descoberta++;
      }
      return q;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.raios > 500 && r.capim > 250, `cenário: ${r.raios} raios, ${r.capim} pontos de capim`);
    assert.equal(r.vazios, 0, `${r.vazios} de ${r.raios} raios saem do mundo antes da névoa (por exemplo ${r.exemplo}): a borda aparece`);
    assert.ok(r.solto <= r.capim * 0.01, `${r.solto} de ${r.capim} tufos fora do mapa estão soltos do chão: do ponto mais perto vê-se um vão de até ${(Math.atan(r.pior) * 57.3).toFixed(1)}°`);
    assert.ok(r.fundas > 0, 'cenário: fora do mapa nenhuma terra fica abaixo da água (o lago de fora não foi medido)');
    assert.equal(r.descoberta, 0, `${r.descoberta} de ${r.fundas} vértices de fundo de lago fora do mapa ficam sem água em cima`);
  });

  it('dentro do mapa nada mudou de lugar: a malha é a altura que a bala, a roda e o pé usam', async () => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, p = G.terrainMesh.geometry.attributes.position, n = MP.CFG.TERRAIN_SEGS + 1, M = MP.CFG.WORLD_SIZE / 2;
      let pior = 0, fora = 0;
      for (let i = 0; i < n * n; i++) { const x = p.getX(i), z = p.getZ(i); if (Math.abs(x) > M + 0.01 || Math.abs(z) > M + 0.01) fora++; pior = Math.max(pior, Math.abs(p.getY(i) - MP.heightAt(x, z))); }
      return { pior, fora };
    });
    assert.equal(r.fora, 0, 'os primeiros vértices da malha não são mais a grade do mapa (a beira da estrada lê a cor por eles)');
    assert.ok(r.pior < 1e-3, `a malha saiu ${r.pior} m da altura do jogo`);
  });

  it('boot limpo: sem erro de console nem pageerror', () => {
    assert.deepEqual(h.pageErrors, []);
    assert.deepEqual(h.consoleErrors, []);
  });
});
