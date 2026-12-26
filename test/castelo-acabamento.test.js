/* ================================================================
   CASTELO — acabamento: o que o jogador PISA e o que a bala ACERTA tem de
   ser o que está desenhado. Node puro, sem navegador.

   1. Torreão: a soleira da porta fica em 1,20 e o piso de dentro em 0,36
      (as duas medidas são do GLB: a peça da fachada começa no vão em 1,20, o
      piso do torreão termina em 0,361). O corpo sobe 0,65 por degrau: quem
      entrava andando só saía pulando (laudo da torre: parado em z −5,97 em
      260 quadros). Aqui o corpo ANDA de dentro para o pátio com a consulta de
      paredes do jogo (criarConsultaParedes, o `collide` do cliente e dos
      bots) e o chão das superfícies do castelo (a regra do groundAt dele).
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = require('node:url');

const importar = f => import(url.pathToFileURL(path.join(__dirname, '..', 'js', f)).href);

/* a regra do groundAt do castelo (js/castle.js, createCastle): a superfície
   mais alta que não passa de 0,65 m acima dos pés */
function chao(superficies, x, z, y) {
  let g = 0;
  for (const p of superficies) {
    if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
    const top = p.ramp ? (p.heightAt ? p.heightAt(z) : p.y0 + (p.y1 - p.y0) * Math.max(0, Math.min(1, (z - p.z0) / (p.z1 - p.z0)))) : p.y;
    if (top > g && top <= y + 0.65) g = top;
  }
  return g;
}

/* anda em linha reta de (x, z0) para z1, 5 cm por quadro, raio 0,42 e 1,70 de
   altura (o corpo do jogador); devolve onde parou e o maior degrau vencido */
function andar(geo, q, x, y, z0, z1) {
  const O = geo.placement.originY, pos = { x, y: O + y, z: z0 }, passo = Math.sign(z1 - z0) * 0.05;
  let parado = 0, maiorSubida = 0, naSoleira = Infinity;
  for (let i = 0; i < 2000 && parado < 30; i++) {
    const zAntes = pos.z;
    pos.z += passo;
    const g = chao(geo.walkSurfaces, pos.x, pos.z, pos.y);
    maiorSubida = Math.max(maiorSubida, g - pos.y);
    pos.y = g;
    q.empurrar(pos, 0.42, 1.7);
    if (pos.z > -5.5 && pos.z < -4.7) naSoleira = Math.min(naSoleira, pos.y - O);
    parado = Math.abs(pos.z - zAntes) < 0.01 ? parado + 1 : 0;
    if ((z1 - pos.z) * passo <= 0) break;
  }
  return { z: pos.z, y: pos.y - O, maiorSubida, naSoleira };
}

describe('castelo: acabamento', () => {
  let geo, q, P;
  before(async () => {
    const C = await importar('castle.js');
    P = await importar('paredes.js');
    geo = C.castleGeometry({ center: { x: 0, z: 0 }, heightAt: () => 0 });
    q = P.criarConsultaParedes(geo.colliders);
  });

  it('torreão: quem entra andando sai andando, pelo vão inteiro da porta', t => {
    for (const x of [0, -0.7, 0.7]) {
      const sai = andar(geo, q, x, 0.36, -9, 1);
      const entra = andar(geo, q, x, 0.16, 1, -9);
      t.diagnostic(`x ${x}: sai até z ${sai.z.toFixed(2)} (maior degrau ${sai.maiorSubida.toFixed(2)} m), entra até z ${entra.z.toFixed(2)} y ${entra.y.toFixed(2)}`);
      assert.ok(sai.z > 0.9, `x ${x}: quem sai do torreão andando para em z ${sai.z.toFixed(2)}`);
      // a soleira desenhada (GLB) tem topo em 1,20: os pés passam POR CIMA dela, não por dentro
      assert.ok(Math.abs(sai.naSoleira - 1.2) < 0.01, `x ${x}: pés a ${sai.naSoleira.toFixed(2)} m na soleira (desenho: 1,20)`);
      assert.ok(sai.maiorSubida <= 0.25, `x ${x}: degrau de ${sai.maiorSubida.toFixed(2)} m na saída`);
      assert.ok(entra.z < -8.9 && Math.abs(entra.y - 0.36) < 0.01, `x ${x}: quem entra para em z ${entra.z.toFixed(2)}, y ${entra.y.toFixed(2)}`);
    }
  });

  it('torreão: a soleira continua barrando quem anda rente ao chão fora do vão da porta', () => {
    // bicho baixo (0,6 m) no pátio, ao lado dos degraus de fora (x 1,5..5), indo para o torreão
    const O = geo.placement.originY, pos = { x: 3, y: O + 0.16, z: -4 };
    for (let i = 0; i < 60; i++) { pos.z -= 0.05; q.empurrar(pos, 0.3, 0.6); }
    assert.ok(pos.z > -4.66, `o bicho entrou na parede do torreão até z ${pos.z.toFixed(2)}`);
  });
});
