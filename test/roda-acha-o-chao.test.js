/* A RODA ACHA O CHÃO. O raio da suspensão contra o Heightfield do cannon-es
   passava direto em 6 % do mapa (veja acertarCaixaDaCelula, js/terrain.js).
   Âncora: a altura do triângulo do relevo, que não passa pelo cannon. */
'use strict';
const { it } = require('node:test');
const assert = require('node:assert');
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

it('raio de roda curto acha o relevo em todo o mapa, na altura certa', async () => {
  const C = await import('cannon-es'), { createTerrain, acertarCaixaDaCelula } = await import('../js/terrain.js');
  let s = 424242; const orig = Math.random;
  Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let T; try { T = createTerrain({ lerp, clamp }); } finally { Math.random = orig; }
  T.buildHeightGrid(1100, 220);
  // a mesma montagem do game.js
  const n = 221, half = 550, data = [];
  for (let i = 0; i < n; i++) { data.push([]); for (let j = 0; j < n; j++) data[i].push(T.heightAt(-half + j * 5, -half + i * 5)); }
  const chao = new C.Body({ mass: 0 });
  chao.addShape(acertarCaixaDaCelula(new C.Heightfield(data, { elementSize: 5 })));
  chao.quaternion.set(-0.5, -0.5, -0.5, 0.5); chao.position.set(-half, 0, -half); chao.updateAABB();
  let perdidos = 0, pior = 0; const N = 20000;
  for (let i = 0; i < N; i++) {
    const x = ((i * 137.508) % 1000) - 499.97, z = ((i * 91.173) % 1000) - 499.97, h = T.heightAt(x, z);
    const r = new C.Ray(new C.Vec3(x, h + 0.13, z), new C.Vec3(x, h - 0.4, z)), R = new C.RaycastResult();
    r.intersectBody(chao, R);
    if (!R.hasHit) perdidos++; else pior = Math.max(pior, Math.abs(R.hitPointWorld.y - h));
  }
  assert.ok(perdidos <= N * 0.0005, `${perdidos} de ${N} rodas sem chão`);
  assert.ok(pior < 0.01, `o chão da roda fica a ${pior.toFixed(3)} m do relevo`);
});
