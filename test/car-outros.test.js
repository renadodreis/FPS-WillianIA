/* O CARRO DOS OUTROS deita no morro e joga o peso na curva, sem tocar na física.
   A rede só traz posição e rumo. Âncora: o MESMO carro dirigido aqui, com a física
   do jogo, na mesma curva; e a inclinação do terreno. Node puro. */
'use strict';
const { it } = require('node:test');
const assert = require('node:assert/strict');
const { pista } = require('./helpers/pista.js');
const CARROS = ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR'], G = 180 / Math.PI;

/* repete a fita como a rede: posição e rumo num corpo reto, e a dica de br-game.js a 10 Hz.
   `comSinal`: a dica leva a velocidade de frente com o sinal, como a de br-game.js (de ré, negativa) */
function remoto(P, v, fita, soluco = 0, comSinal = false) {
  const b = v.chassisBody, L = v.cfg.wheelsVis[0][0] - v.cfg.wheelsVis[2][0], e = new P.THREE.Euler(), r = [];
  P.state.driving = false; v.outro = true;
  fita.forEach((q, i) => {
    if (i % 6 === 0) { const s = (comSinal ? q.vf : q.kmh / 3.6) * (1 + soluco * (((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 2 - 1)); v.remoteHint = { speed: s, steer: s > 1 ? Math.atan2(q.wy * L, s) : 0, ttl: 0.35 }; }
    P.Car.wake(v);
    b.position.set(q.x, q.y, q.z); b.velocity.setZero(); b.angularVelocity.setZero();
    b.quaternion.setFromAxisAngle(new P.CANNON.Vec3(0, 1, 0), q.yaw);
    P.quadro(); P.Car.farol(null, 0);
    e.setFromQuaternion(v.group.quaternion, 'YZX');
    r.push({ rola: e.x * G, arfa: e.z * G, freia: v.freando, cima: new P.THREE.Vector3(0, 1, 0).applyQuaternion(v.group.quaternion) });
  });
  v.outro = false; v.remoteHint = null;
  return r;
}
const media = (l, k, a, b) => l.slice(a, b).reduce((t, q) => t + q[k], 0) / (b - a);

it('na curva e no freio, inclina o que o mesmo carro dirigido inclina', async () => {
  const P = await pista({ pisoFixo: 'asfalto' });
  for (const n of CARROS) for (const px of [-0.5, 0.5]) {
    const v = P.por(n, { x: -300, z: 100, kmh: 45 }), eu = P.roda(v, 2.5, t => (t < 1.7 ? { px, py: 0.6 } : { px: 0, py: -1 }));
    const dele = remoto(P, v, eu), a = media(eu, 'tomba', 60, 100), d = media(dele, 'rola', 60, 100);
    const af = media(eu, 'arfa', 118, 140), df = media(dele, 'arfa', 118, 140);
    console.log(`      ${n} curva ${px}: dirigido ${a.toFixed(2)}°, dele ${d.toFixed(2)}°; freio ${af.toFixed(2)}° e ${df.toFixed(2)}°, luz ${dele.findIndex((q, i) => i > 101 && q.freia) - 102} quadros depois`);
    assert.ok(Math.abs(a) > 1.2, `${n}: a curva não inclina ninguém, o caso não mede`);
    assert.ok(Math.sign(a) === Math.sign(d) && Math.abs(d / a) > 0.6 && Math.abs(d / a) < 1.4, `${n}: ${d} contra ${a}`);
    assert.ok(df < -0.1 && df > af, `${n}: no freio ${df} contra ${af}`);
    const acende = dele.findIndex((q, i) => i > 101 && q.freia);
    assert.ok(acende > 0 && acende < 146 && !dele.slice(40, 102).some(q => q.freia), `${n}: luz de freio no quadro ${acende}, freio no 102`);
  }
});

/* DE RÉ a velocidade da dica é negativa. A luz de freio lia só a aceleração: quem acelerava para trás
   acendia o freio na tela dos outros (1,5 s numa ré de 0 a 34 km/h, na partida online), e quem freava de ré
   não acendia nada. O motorista aqui vê o que o pedal pede (`cmd.freio`); o outro tem de ver o mesmo */
it('de ré, a luz de freio é de quem freia, não de quem acelera para trás', async () => {
  const P = await pista({ pisoFixo: 'asfalto' });
  for (const n of CARROS) {
    const v = P.por(n, { x: -300, z: 100 }), eu = P.roda(v, 4, t => (t < 2.2 ? { freio: 1 } : { gas: 1 }));
    const freou = eu.findIndex((q, i) => i > 132 && q.vf > -1.2), dele = remoto(P, v, eu, 0, true);
    const atras = dele.slice(12, 132).filter(q => q.freia).length, acende = dele.findIndex((q, i) => i > 132 && q.freia);
    console.log(`      ${n}: de ré a ${(-eu[131].vf * 3.6).toFixed(0)} km/h, freio aceso ${atras} de 120 quadros acelerando; freando (do 133 ao ${freou}) acende no ${acende}`);
    assert.ok(eu[131].vf < -4 && freou > 140, `${n}: o caso não andou de ré (${eu[131].vf.toFixed(2)} m/s)`);
    assert.equal(atras, 0, `${n}: acelerando de ré, a luz de freio acendeu em ${atras} quadros`);
    assert.ok(acende > 132 && acende < freou, `${n}: freando de ré (quadros 133 a ${freou}) a luz acendeu no ${acende}`);
  }
});

it('no morro, deita no chão: de frente, de ré e de lado', async () => {
  const P = await pista({ altura: x => Math.tan(14 / G) * x, pisoFixo: 'grama' });
  const normal = new P.THREE.Vector3(-Math.sin(14 / G), Math.cos(14 / G), 0);
  for (const n of CARROS) for (const yaw of [0, Math.PI, Math.PI / 2, 0.7]) {
    const v = P.por(n, { x: 60, z: 100, yaw }), y = v.chassisBody.position.y, x = v.chassisBody.position.x;
    const r = remoto(P, v, Array.from({ length: 90 }, () => ({ x, y, z: 100, yaw, kmh: 0, wy: 0 }))).pop();
    const erro = r.cima.angleTo(normal) * G;
    console.log(`      ${n} rumo ${(yaw * G).toFixed(0)}°: arfa ${r.arfa.toFixed(1)}, rola ${r.rola.toFixed(1)}, ${erro.toFixed(1)}° fora do chão`);
    assert.ok(erro < 2, `${n} rumo ${yaw}: ${erro}° entre o teto do carro e a normal do morro`);
  }
});

it('soluço de rede em linha reta não balança o carro nem pisca o freio', async () => {
  const P = await pista({ pisoFixo: 'asfalto' });
  for (const n of CARROS) {
    const v = P.por(n, { x: -300, z: 100, kmh: 60 }), y = v.chassisBody.position.y;
    const r = remoto(P, v, Array.from({ length: 240 }, (_, i) => ({ x: -300 + i * 0.28, y, z: 100, yaw: 0, kmh: 60, wy: 0 })), 0.14).slice(90);
    const m = Math.max(...r.map(q => Math.abs(q.arfa)));
    console.log(`      ${n}: arfa no máximo ${m.toFixed(2)}°`);
    assert.ok(m < 0.9, `${n} balança ${m}°`);
    assert.ok(!r.some(q => q.freia), `${n}: luz de freio sem frear`);
  }
});

it('quem sai do carro devolve a pose à física, sem ficar torto', async () => {
  const P = await pista({ pisoFixo: 'asfalto' }), v = P.por('ESPORTIVO GT', { x: -300, z: 100 });
  const y = v.chassisBody.position.y, q = { x: -300, y, z: 100, yaw: 0, kmh: 50, wy: 0.6 };
  const r = remoto(P, v, Array.from({ length: 60 }, () => q));
  assert.ok(Math.abs(r.pop().rola) > 1);
  for (let i = 0; i < 90; i++) P.quadro();
  const a = v.group.quaternion, b = v.chassisBody.quaternion;
  assert.equal(v.inclina, null);
  assert.ok(Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w) > 0.99999);
});
