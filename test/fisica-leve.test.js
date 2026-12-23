/* A física leve (js/fisicaleve.js) tem de dar o MESMO resultado que o cannon-es
   de fábrica, bit a bit: mesmo mundo, mesmos empurrões, 400 quadros. A âncora é
   o cannon-es sem tocar. O evento `collide` só se compara até a primeira remoção
   de corpo: a matriz de fábrica é por ÍNDICE, `removeBody` renumera todos e ela
   anuncia de novo contato que já existia (o jogo não ouve esse evento). */
'use strict';
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

let CANNON, L, SAP;
before(async () => {
  CANNON = await import('cannon-es');
  L = await import('../js/fisicaleve.js');
  SAP = await import('../js/sapbroadphase.js');
});
const sorteio = s => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);

function mundo(semente, leve) {
  const r = sorteio(semente);
  const w = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  w.broadphase = SAP.installFastSAP(new CANNON.SAPBroadphase(w));
  if (leve) L.ordenarSoSeMudou(w.broadphase);
  w.allowSleep = true;
  const add = (massa, forma, x, y, z) => {
    const b = new CANNON.Body({ mass: massa, shape: forma });
    b.position.set(x, y, z);
    b.updateAABB();
    b.allowSleep = true; b.sleepSpeedLimit = 0.15; b.sleepTimeLimit = 0.6;
    w.addBody(b);
    return b;
  };
  const antes = Math.floor(r() * 60);
  for (let i = 0; i < antes; i++) add(0, new CANNON.Box(new CANNON.Vec3(1 + r(), 1 + r(), 1 + r())), (r() - 0.5) * 60, 0.5, (r() - 0.5) * 60);
  if (leve) L.aliviarMundo(w);
  add(0, new CANNON.Box(new CANNON.Vec3(60, 1, 60)), 0, -1, 0);
  const soltos = [];
  for (let i = 0; i < 9; i++) soltos.push(add(5 + r() * 9, i % 2 ? new CANNON.Sphere(0.6) : new CANNON.Box(new CANNON.Vec3(0.7, 0.5, 0.9)), (r() - 0.5) * 24, 2 + r() * 6, (r() - 0.5) * 24));
  for (let i = 0; i < 40; i++) add(0, new CANNON.Box(new CANNON.Vec3(0.8, 1.5, 0.8)), (r() - 0.5) * 60, 1, (r() - 0.5) * 60);
  const contatos = [];
  soltos.forEach((b, i) => b.addEventListener('collide', e => contatos.push(i + ':' + w.stepnumber + ':' + e.body.mass)));
  return { w, soltos, contatos, r };
}

function rodar(semente, leve) {
  const m = mundo(semente, leve), foto = [];
  let removido = null, ate = 0;
  for (let q = 0; q < 400; q++) {
    if (q % 90 === 60) { const b = m.soltos[Math.floor(m.r() * 9)]; b.wakeUp(); b.velocity.set((m.r() - 0.5) * 20, 5, (m.r() - 0.5) * 20); }
    if (q === 150) { ate = m.contatos.length; removido = m.w.bodies.find(b => b.mass === 0 && b.shapes[0].halfExtents.x < 2); m.w.removeBody(removido); }
    if (q === 220) m.w.addBody(removido);
    if (q === 260) { removido.position.x += 7; removido.aabbNeedsUpdate = true; }
    m.w.step(1 / 60, 1 / 60 + (q % 3) * 0.004, 3);
    if (q % 5 === 0) for (const b of m.soltos) foto.push(b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.w, b.velocity.y, b.sleepState, b.interpolatedPosition.x, b.interpolatedQuaternion.y);
  }
  return { foto, contatos: m.contatos.slice(0, ate), passos: m.w.stepnumber, corpos: m.w.bodies.length, moveis: m.w.moveis };
}

describe('Física leve — a mesma conta do cannon-es', () => {
  it('20 mundos, posição, giro, sono e contato idênticos', () => {
    let dormiu = 0, bateu = 0;
    for (let s = 1; s <= 20; s++) {
      const a = rodar(s * 7919, false), b = rodar(s * 7919, true);
      assert.deepEqual(b.foto, a.foto, `mundo ${s}: a simulação divergiu`);
      assert.deepEqual(b.contatos, a.contatos, `mundo ${s}: contatos diferentes`);
      assert.equal(b.passos, a.passos); assert.equal(b.corpos, a.corpos);
      assert.equal(b.moveis.length, 9);
      bateu += a.contatos.length;
      for (let i = 6; i < a.foto.length; i += 9) if (a.foto[i] === 2) dormiu++;
    }
    assert.ok(bateu > 100 && dormiu > 200, `o mundo do teste precisa bater e dormir (${bateu}, ${dormiu})`);
  });
});
