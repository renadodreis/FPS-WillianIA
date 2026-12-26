/* ================================================================
   MURETA BAIXA SEGURA O CARRO.

   O casco físico começa a 0,52–0,82 m do chão (mais baixo ele encalhava na
   crista do morro), e tudo o que é sólido e mais baixo que isso passava por
   baixo: o buggy atravessava o peitoril de 0,7 m e estacionava dentro da loja do
   posto. O para-choque fecha essa faixa, e só PAREDE o enxerga: com o terreno, a
   ponte e a rampa nada muda.

   Pista de provas em Node, com o `createCar` e o cannon do jogo. A âncora é o
   BICO DESENHADO do carro (a ponta do casco do cfg) contra a face da mureta.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { pista } = require('./helpers/pista.js');

const NOMES = ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR'];
let P, F;
before(async () => { P = await pista({ pisoFixo: 'asfalto' }); F = await import('../js/fisicacarro.js'); });

/* a parede como o game.js a cria */
function mureta(alto, { x = 0, grosso = 0.5, parede = true } = {}) {
  const C = P.CANNON, b = new C.Body({ mass: 0, shape: new C.Box(new C.Vec3(grosso / 2, alto / 2, 8)) });
  if (parede) F.ehParede(b);
  b.position.set(x + grosso / 2, alto / 2, 0); b.updateAABB(); P.world.addBody(b);
  return () => P.world.removeBody(b);
}
const bico = (v, f) => Math.max(...f.map(q => q.x)) + v.cfg.half[0];

describe('Para-choque: o que é baixo e sólido segura o carro', () => {
  for (const nome of NOMES) {
    it(`${nome}: peitoril de 0,7 m segura a 20, 40 e 70 km/h, e engradado de 0,6 m a 30`, () => {
      // cada saída cai noutra fração do passo da física: a 70 km/h são 0,32 m por passo
      for (const [alto, kmh, dx] of [[0.7, 20, 0], [0.7, 40, 0.1], [0.7, 70, 0], [0.7, 70, 0.08], [0.7, 70, 0.16], [0.7, 70, 0.24], [0.6, 30, 0]]) {
        const tira = mureta(alto), v = P.por(nome, { x: -22 - dx, z: 0, kmh }), f = P.roda(v, kmh < 35 ? 3.2 : 2, () => ({ gas: 1 }));
        tira();
        assert.ok(bico(v, f) < 0.35, `a ${kmh} km/h contra ${alto} m o bico entrou ${bico(v, f).toFixed(2)} m`);
        assert.ok(bico(v, f) > -0.4, `a ${kmh} km/h parou no ar, ${(-bico(v, f)).toFixed(2)} m antes da mureta`);
      }
    });

    it(`${nome}: meio-fio de 0,16 m e degrau de 0,3 m ele sobe, como antes`, () => {
      for (const alto of [0.16, 0.3]) {
        const tira = mureta(alto, { grosso: 14 }), v = P.por(nome, { x: -14, z: 0, kmh: 20 }), f = P.roda(v, 3, () => ({ gas: 1 }));
        tira();
        assert.ok(f.at(-1).x > 6, `parou no degrau de ${alto} m (x ${f.at(-1).x.toFixed(1)})`);
      }
    });
  }

  it('o que não é parede não vê o para-choque, e a inércia do carro é a de antes', () => {
    for (const nome of NOMES) {
      const v = P.Car.vehicles.find(c => c.cfg.name === nome), b = v.chassisBody, C = P.CANNON;
      const sem = new C.Body({ mass: b.mass });
      b.shapes.forEach((s, i) => { if (s.collisionFilterMask === -1) sem.addShape(new C.Box(s.halfExtents.clone()), b.shapeOffsets[i]); });
      assert.ok(b.shapes.length > sem.shapes.length, `${nome} não tem para-choque`);
      for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(b.inertia[k] - sem.inertia[k]) < 1e-6 * sem.inertia[k], `${nome}: inércia ${k} ${b.inertia[k].toFixed(1)} em vez de ${sem.inertia[k].toFixed(1)}`);
    }
    const tira = mureta(0.6, { parede: false }), v = P.por('BUGGY', { x: -14, z: 0, kmh: 30 }), f = P.roda(v, 2.5, () => ({ gas: 1 }));
    tira();
    assert.ok(f.at(-1).x > 4, 'uma coisa que não é parede (rampa, ponte) passou a segurar o carro');
  });
});
