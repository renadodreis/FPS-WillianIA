/* ================================================================
   A COTA DA VISTA: degrau não é tranco, pulo não é suavizado, e agachar no
   botão baixa a vista. Módulo puro (js/xr/xrrig.js), relógio na mão.

   Medido no jogo antes do conserto: 0,281 m num quadro só na soleira do
   castelo; e o botão de agachar movia a vista 0,000 m.
   ================================================================ */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

const DT = 1000 / 72, OLHO = 1.6;
describe('a cota da vista em VR', () => {
  let THREE, createXrRig, alvoTunel;
  before(async () => {
    THREE = await import('three');
    ({ createXrRig } = await import('../js/xr/xrrig.js'));
    alvoTunel = (await import('../js/xr/xrcomfort.js')).createXrComfort;
  });

  /* anda `ys` quadros; devolve a altura do olho no mundo em cada um */
  function corre(quadros) {
    const real = performance.now; let t = 1000;
    performance.now = () => t;
    try {
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
      scene.add(camera);
      const rig = createXrRig({ THREE, scene, camera });
      rig.enter(); camera.position.set(0, OLHO, 0);
      const out = [], v = new THREE.Vector3();
      for (const q of quadros) {
        t += DT;
        rig.place(q.x || 0, q.y, 0, 0, q.chao !== false, q.ag || 0);
        rig.place(q.x || 0, q.y, 0, 0, q.chao !== false, q.ag || 0);   // o jogo posiciona até 2x por quadro
        scene.updateMatrixWorld(true);
        out.push(v.setFromMatrixPosition(camera.matrixWorld).y);
      }
      return { out, rig };
    } finally { performance.now = real; }
  }
  const maior = l => Math.max(...l.slice(1).map((y, i) => Math.abs(y - l[i])));
  const N = 72, seq = f => Array.from({ length: N }, (_, i) => f(i));

  for (const [nome, sinal] of [['subir', 1], ['descer', -1]]) {
    it(`${nome} um degrau de 0,28 m: a vista leva vários quadros, e chega`, () => {
      const { out } = corre(seq(i => ({ x: i * 0.039, y: i < 20 ? 0 : sinal * 0.28 })));
      assert.ok(maior(out) < 0.07, `a vista saltou ${maior(out).toFixed(3)} m num quadro`);
      const chega = out.findIndex((y, i) => i >= 20 && Math.abs(y - OLHO - sinal * 0.28) < 0.02);
      assert.ok(chega > 0 && (chega - 20) * DT < 280, `levou ${((chega - 20) * DT).toFixed(0)} ms para chegar`);
    });
  }
  it('escada seguida: a folga olho–chão nunca sai de 1,20–2,10 m (C1)', () => {
    const q = seq(i => ({ x: i * 0.12, y: Math.floor(i / 3) * 0.3 }));
    corre(q).out.forEach((y, i) => assert.ok(y - q[i].y >= 1.2 && y - q[i].y <= 2.1, `folga ${(y - q[i].y).toFixed(2)} m`));
  });
  it('encosta de 40° é seguida sem atraso', () => {
    const q = seq(i => ({ x: i * 0.039, y: i * 0.039 * Math.tan(40 * Math.PI / 180) }));
    corre(q).out.forEach((y, i) => assert.ok(Math.abs(y - q[i].y - OLHO) < 1e-6));
  });
  it('pulo e pouso vão crus: a vista não atrasa nem afunda no chão', () => {
    const h = i => Math.max(0, 8.4 * (i - 10) * DT / 1000 - 11 * ((i - 10) * DT / 1000) ** 2);
    const q = seq(i => ({ y: i < 10 ? 0 : h(i), chao: i < 10 || (i > 12 && h(i) === 0) }));
    corre(q).out.forEach((y, i) => assert.ok(Math.abs(y - q[i].y - OLHO) < 1e-6, `quadro ${i}: ${(y - q[i].y - OLHO).toFixed(3)} m`));
  });
  it('agachar pelo botão baixa a vista ~0,38 m e a perna sabe quanto dobrar', () => {
    const { out, rig } = corre(seq(i => ({ y: 0, ag: Math.min(1, i / 30) })));
    assert.ok(Math.abs(out[0] - out.at(-1) - 0.38) < 0.01, `desceu ${(out[0] - out.at(-1)).toFixed(3)} m`);
    assert.ok(out.at(-1) >= 1.2, 'saiu da janela de C1');
    assert.ok(Math.abs(rig.rebaixo - 0.38) < 0.01);
  });
  it('a queda livre é medida como velocidade da vista, e a periferia fecha por ela', () => {
    const { rig } = corre(seq(i => ({ y: 200 - 46 * i * DT / 1000, chao: false })));
    assert.ok(Math.abs(rig.velocidadeVista - 46) < 3, `mediu ${rig.velocidadeVista.toFixed(1)} m/s`);
    const c = alvoTunel({ THREE, camera: new THREE.PerspectiveCamera() });
    c.anexar();
    for (let i = 0; i < 144; i++) c.update(1 / 72, 0, 2.8, 0, rig.velocidadeVista);
    assert.ok(c.tunel > 0.6 && c.tunel < 0.75, `túnel ${c.tunel.toFixed(2)}`);
    for (let i = 0; i < 100; i++) c.update(1 / 72, 0, 2.8, 0, 0);
    assert.equal(c.tunel, 0, 'pousou e a periferia não voltou');
  });
  it('salto de cenário é avisado uma vez; queda livre com engasgo de quadro não é salto', () => {
    const salto = corre(seq(i => ({ x: i < 30 ? 0 : 864, y: 0 })));
    assert.equal(salto.rig.saltou(), true);
    assert.equal(salto.rig.saltou(), false, 'avisou duas vezes');
    assert.equal(corre(seq(i => ({ y: 200 - 46 * i * DT / 1000, chao: false }))).rig.saltou(), false);
  });
  it('a piscada do salto escurece no mesmo quadro e abre em menos de 0,3 s', () => {
    const c = alvoTunel({ THREE, camera: new THREE.PerspectiveCamera() });
    c.anexar(); c.update(1 / 72, 0, 2.8);
    c.piscar(3);
    assert.equal(c.piscando, 1);
    let n = 0;
    while (c.piscando > 0 && n < 99) { c.update(1 / 72, 0, 2.8); n++; }
    assert.ok(n / 72 > 0.15 && n / 72 < 0.3, `durou ${(n / 72).toFixed(2)} s`);
  });
});
