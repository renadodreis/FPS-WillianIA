/* ================================================================
   DIRIGIR O CAMINHÃO EM VR VENDO A ESTRADA.

   A cabeça ia para o meio do chassi, que no caminhão é dentro da carroceria:
   0 % das direções à frente chegavam a 4 m sem bater na chapa do próprio carro.

   ÂNCORA: raio na malha DESENHADA do caminhão, a partir da `matrixWorld` da
   câmera depois do render, na direção em que a roda aponta.  Porta 27444.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

describe('a vista do caminhão em VR', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 27444 }); });
  after(async () => { if (h) await h.close(); });

  const medir = () => h.play(async () => {
    const G = window.__game, MP = window.__MP, T = MP.THREE, g = G.Car.group;
    g.updateWorldMatrix(true, true);
    const c = new T.Vector3().setFromMatrixPosition(MP.camera.matrixWorld), R = new T.Raycaster(), ms = [];
    R.layers.enableAll();   // na sessão as peças moram na camada do lote: sem isto o raio não acha nada e tudo parece livre
    g.traverse(o => { if (o.isMesh && o.visible) ms.push(o); });
    let livre = 0, n = 0;
    for (let a = -40; a <= 40; a += 5) for (let e = -10; e <= 10; e += 5) {
      const A = a * Math.PI / 180, E = e * Math.PI / 180;
      R.set(c, new T.Vector3(Math.cos(A) * Math.cos(E), Math.sin(E), Math.sin(A) * Math.cos(E)).applyQuaternion(g.quaternion));
      const k = R.intersectObjects(ms, false)[0]; n++;
      if (!k || k.distance > 4) livre++;
    }
    const q = new T.Quaternion().setFromRotationMatrix(MP.camera.matrixWorld);
    return { livre: livre / n, folga: c.y - G.heightAt(c.x, c.z), yaw: new T.Euler().setFromQuaternion(q, 'YXZ').y,
      dir: G.state.driving, nome: G.Car.cfg.name, local: g.worldToLocal(c).toArray() };
  });

  for (const altura of [1.65, 1.2]) {
    it(`quem entra com a cabeça a ${altura} m vê a estrada`, async () => {
      await h.play(async altura => {
        const G = window.__game, MP = window.__MP, dev = window.__xrEmulado;
        await G.Car.ready;
        MP.player.invulnUntil = 1e9;
        dev.position.y = altura;
        const v = G.Car.vehicles.find(x => x.cfg.name === 'CAMINHÃO MILITAR').group.position;
        MP.player.pos.set(v.x + 3, G.groundAt(v.x + 3, v.z, 999), v.z); MP.player.vel.set(0, 0, 0);
        await window.__A.espera(500);
        G.tryToggleCar();
        await window.__A.espera(900);
      }, altura);
      const r = await medir();
      assert.ok(r.dir && r.nome === 'CAMINHÃO MILITAR', `não entrou no caminhão (${r.nome})`);
      assert.ok(r.livre > 0.9, `só ${(r.livre * 100).toFixed(0)} % das direções à frente passam do caminhão`);
      assert.ok(r.folga > 1.2 && r.folga < 2.1, `folga olho–chão ${r.folga.toFixed(2)} m (C1)`);
      // a cabeça continua solta: debruçar 20 cm move a vista 20 cm, e nada a gira
      const d = await h.play(async () => {
        const MP = window.__MP, T = MP.THREE, dev = window.__xrEmulado, g = window.__game.Car.group;
        const p = () => g.worldToLocal(new T.Vector3().setFromMatrixPosition(MP.camera.matrixWorld));
        const a = p(); dev.position.y += 0.2; await window.__A.espera(250);
        const b = p(); dev.position.y -= 0.2; await window.__A.espera(150);
        return a.distanceTo(b);
      });
      assert.ok(Math.abs(d - 0.2) < 0.03, `erguer 0,20 m moveu a vista ${d.toFixed(2)} m`);
      const s = await h.play(async () => {
        const G = window.__game, MP = window.__MP; G.tryToggleCar(); await window.__A.espera(700);
        const c = new MP.THREE.Vector3().setFromMatrixPosition(MP.camera.matrixWorld);
        return { dir: G.state.driving, folga: c.y - G.heightAt(c.x, c.z) };
      });
      assert.equal(s.dir, false);
      assert.ok(Math.abs(s.folga - altura) < 0.15, `ao sair, o olho ficou a ${s.folga.toFixed(2)} m do chão`);
    });
  }
});
