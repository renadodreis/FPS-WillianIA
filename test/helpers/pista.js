/* PISTA DE PROVAS EM NODE: o `createCar` do jogo, com o cannon-es do jogo, num
   mundo sem navegador. O relevo entra pelo mesmo Heightfield do game.js. O GLB
   não carrega aqui (a rede não existe): as medidas da física vêm do cfg. */
'use strict';
const PASSO = 1 / 60;

async function pista({ altura = () => 0, pisoFixo = null, hz = 60, raiz = '../..' } = {}) {
  const CANNON = await import('cannon-es'), THREE = await import('three');
  const { createCar } = await import(`${raiz}/js/car.js`);
  const { ordenarSoSeMudou, aliviarMundo } = await import(`${raiz}/js/fisicaleve.js`);
  const { installFastSAP } = await import(`${raiz}/js/sapbroadphase.js`);
  const { acertarCaixaDaCelula } = await import(`${raiz}/js/terrain.js`);
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  world.broadphase = ordenarSoSeMudou(installFastSAP(new CANNON.SAPBroadphase(world)));
  aliviarMundo(world);
  world.allowSleep = true;
  world.defaultContactMaterial.friction = 0.3;
  world.defaultContactMaterial.restitution = 0.05;
  const elem = 5, n = 241, half = 600, data = [];
  for (let i = 0; i < n; i++) { data.push([]); for (let j = 0; j < n; j++) data[i].push(altura(-half + j * elem, -half + i * elem)); }
  const chao = new CANNON.Body({ mass: 0 });
  chao.addShape(acertarCaixaDaCelula(new CANNON.Heightfield(data, { elementSize: elem })));   // a do game.js
  chao.quaternion.set(-0.5, -0.5, -0.5, 0.5);
  chao.position.set(-half, 0, -half);
  chao.updateAABB();
  world.addBody(chao);
  const calado = console.error; console.error = () => {};
  const keys = {}, state = { driving: false, paused: false }, move = { active: false, px: 0, py: 0 };
  const nada = () => {}, SFX = new Proxy({}, { get: () => nada }), FX = { spawnParticle: nada, burst: nada };
  const heightAt = (x, z) => {
    const fx = (x + half) / elem, fz = (z + half) / elem, i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const h = (a, b) => data[Math.max(0, Math.min(n - 1, b))][Math.max(0, Math.min(n - 1, a))];
    return tx + tz <= 1 ? h(i, j) + (h(i + 1, j) - h(i, j)) * tx + (h(i, j + 1) - h(i, j)) * tz
      : h(i + 1, j + 1) + (h(i, j + 1) - h(i + 1, j + 1)) * (1 - tx) + (h(i + 1, j) - h(i + 1, j + 1)) * (1 - tz);
  };
  const Car = createCar({ damp: (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rand: (a = 0, b = 1) => a + (b - a) * 0.5,
    _v1: new THREE.Vector3(), _v2: new THREE.Vector3(), heightAt, SFX, FX, scene: new THREE.Scene(), world, csmMat: m => m,
    Structures: { carSpots: [{ type: 'sport', x: 40, z: -6, ry: 0 }, { type: 'truck', x: 80, z: -6, ry: 0 }] },
    ui: { speedVal: {} }, state, keys, getMove: () => move });
  // a 2ª pista do mesmo processo espera um pedido de rede que o three já deu por perdido
  await Promise.race([Car.ready.catch(() => {}), new Promise(r => setTimeout(r, 50))]);
  console.error = calado;
  if (pisoFixo && Car.pisos) Car.pisos.ligar(() => pisoFixo);
  const eu = { x: 0, y: 1, z: 0 }, q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3();
  let t = 0;
  function quadro(dt = 1 / hz) { world.step(PASSO, dt, 3); Car.update(dt, t += dt); }
  function por(nome, { x = 0, z = 0, yaw = 0, kmh = 0 } = {}) {
    const v = Car.vehicles.find(c => c.cfg.name === nome), b = v.chassisBody;
    for (const k in keys) keys[k] = false;
    move.active = false; state.driving = false;
    Car.setCur(v);
    // os outros saem da pista: o carro da medida anterior ficava no caminho
    Car.vehicles.forEach((o, i) => { if (o !== v) { o.chassisBody.position.set(-560 + i * 12, heightAt(-560 + i * 12, -560) + 0.75, -560); o.chassisBody.velocity.set(0, 0, 0); } });
    b.position.set(x, heightAt(x, z) + 0.75, z);
    b.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw);
    b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.wakeUp();
    for (let i = 0; i < 120; i++) quadro(PASSO);
    if (kmh) b.velocity.set(Math.cos(yaw) * kmh / 3.6, 0, -Math.sin(yaw) * kmh / 3.6);
    state.driving = true;
    return v;
  }
  /* roda `s` segundos com o comando de `f(t)` e devolve a fita, um item por quadro */
  function roda(v, s, f = () => ({}), olho = null) {
    const fita = [], b = v.chassisBody; let ant = b.velocity.clone();
    for (let i = 0, N = Math.round(s * hz); i < N; i++) {
      const c = f(i / hz) || {};
      keys.KeyW = c.gas === 1; keys.KeyS = c.freio === 1; keys.KeyA = c.esq === 1; keys.KeyD = c.dir === 1; keys.Space = !!c.mao;
      if (c.px !== undefined) { move.active = true; move.px = c.px; move.py = c.py || 0; }
      quadro();
      q.copy(b.quaternion); e.setFromQuaternion(q, 'YZX');
      const inv = q.clone().invert(), vl = v3.copy(b.velocity).applyQuaternion(inv).clone();
      const a = v3.copy(b.velocity).sub(ant).multiplyScalar(hz).applyQuaternion(inv).clone(); ant = b.velocity.clone();
      fita.push({ t: i / hz, x: v.group.position.x, y: v.group.position.y, z: v.group.position.z, kmh: Math.hypot(b.velocity.x, b.velocity.z) * 3.6,
        yaw: e.y, tomba: e.x * 180 / Math.PI, arfa: e.z * 180 / Math.PI, vf: vl.x, vl: vl.z, ax: a.x, az: a.z, ay: a.y, wy: b.angularVelocity.y,
        deriva: Math.atan2(vl.z, Math.abs(vl.x)) * 180 / Math.PI, chao: v.vehicle.wheelInfos.filter(w => w.raycastResult.body).length,
        din: v.din ? { marcha: v.din.tele.marcha, rpm: v.din.tele.rpm, deslize: v.din.tele.deslize, falso: v.din.tele.giraEmFalso, ay: v.din.tele.ay } : null,
        olho: olho ? v3.fromArray(olho).applyQuaternion(v.group.quaternion).add(v.group.position).clone() : null });
    }
    return fita;
  }
  return { CANNON, THREE, world, Car, keys, state, move, heightAt, por, roda, quadro, eu };
}
module.exports = { pista };
