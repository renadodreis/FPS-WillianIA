/* ================================================================
   O PÉ DA RAMPA DO CASTELO: da relva até o portão sem degrau.

   A ponta da rampa tem 4 m de largura e uma altura só, a do chão mais alto debaixo dela, e o morro ali é torto: sobrava um degrau
   em todos os mapas (medido em 20: o lado pior a 0,80 m na mediana, 1,48 m no máximo). O carro batia nele e pulava, perdendo metade
   da velocidade, e em 11 dos 20 mapas quem vinha a pé por aquele lado não subia (o passo é de 0,65 m). Um aterro liga a ponta ao
   relevo (js/paredes.js, `aterroDoPe`), e entra no mundo como a pedra baixa: o pé pisa, a roda sobe, a bala para.

   Mundo de verdade em Node, com os pisos que o servidor e os bots usam (test/helpers/piso-node.js).
   ================================================================ */
'use strict';
const { it } = require('node:test');
const assert = require('node:assert/strict');
const { mundoComPisos } = require('./helpers/piso-node.js');

const SEMENTES = [424242, 555, 5, 2, 34, 138];   // o pior degrau, o morro que despenca na frente, o que sobe na frente

it('do chão até a rampa não há degrau, em nenhuma faixa dela, e a ladeira é de carro', async () => {
  for (const s of SEMENTES) {
    const W = await mundoComPisos(s), { x: cx, z: cz } = W.mundo.castelo.center, passo = 0.1;
    let pior = 0, onde = '', graus = 0;
    for (let x = -1.8; x <= 1.81; x += 0.6) {
      let antes = W.piso(cx + x, cz + 26, 99);
      const alturas = [antes];
      for (let z = 26 + passo; z < 40; z += passo) {
        const q = W.piso(cx + x, cz + z, 99); if (Math.abs(q - antes) > pior) { pior = Math.abs(q - antes); onde = `x ${x.toFixed(1)} z ${z.toFixed(1)}`; }
        antes = q; alturas.push(q);
      }
      for (let i = 0; i + 10 < alturas.length; i++) graus = Math.max(graus, Math.atan(Math.abs(alturas[i + 10] - alturas[i])) * 180 / Math.PI);
    }
    console.log(`      semente ${s}: maior degrau ${(pior * 100).toFixed(0)} cm em ${onde}; ladeira ${graus.toFixed(0)}°`);
    assert.ok(pior < 0.12, `semente ${s}: degrau de ${pior.toFixed(2)} m em ${onde}`);
    assert.ok(graus < 32, `semente ${s}: ladeira de ${graus.toFixed(0)}°`);
  }
});

it('quem chega de lado também sobe, e a bala não atravessa o aterro', async () => {
  for (const s of SEMENTES) {
    const W = await mundoComPisos(s), { center: c, approachY } = W.mundo.castelo, z = c.z + 27;
    for (const lado of [-1, 1]) {
      let y = W.t.heightAt(c.x + lado * 6, z), preso = null;
      for (let d = 6; d >= 0; d -= 0.1) { const topo = W.piso(c.x + lado * d, z, 99); if (topo > y + 0.65) preso = d; y = topo; }
      assert.equal(preso, null, `semente ${s}: de lado, o corpo para a ${preso} m do eixo`);
    }
    const { criarConsultaObstaculos } = await import('../js/obstaculos.js'), tapa = (a, b) => criarConsultaObstaculos(W.solidos, { heightAt: W.t.heightAt }).segmentoBloqueado(a, b);
    for (const lado of [-1, 1]) {
      const x = c.x + lado * 1.8, chao = W.t.heightAt(x, z), alto = approachY - W.t.heightAt(x, c.z + 26.5);
      if (alto < 0.5) continue;
      const y = chao + alto * 0.4, a = { x: x + lado * 5, y: Math.max(y, W.t.heightAt(x + lado * 5, z) + 0.3), z }, b = { x: c.x, y, z };
      assert.equal(tapa(a, b), true, `semente ${s}: a bala passou por dentro do aterro, a ${(alto * 0.4).toFixed(2)} m do chão`);
    }
  }
});
