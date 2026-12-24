/* O CORPO VISTO DE CIMA NÃO PODE SER OCO. Em VR a pessoa olha para baixo, e o
   tronco aparecia por dentro: a gola que ficava perto demais do olho era apagada
   e nada tampava o buraco (98,8 % do corpo na vista era avesso).

   Puro: o GLB do disco, a conta do js/fpgola.js, e raios do olho contra a malha. */
'use strict';
const { it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const GLB = path.join(__dirname, '../assets/models/Personagens/low_poly_helldiver_rig.glb');
const RAIO = 0.30;
let T, E, antes, depois, raiz;

/* o loader do three quer DOM só para textura: tira as imagens do JSON */
function semTextura(b) {
  const n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n));
  delete j.images; delete j.textures; delete j.samplers;
  j.materials = j.materials.map(m => ({ name: m.name, doubleSided: m.doubleSided }));
  let s = JSON.stringify(j); while (Buffer.byteLength(s) % 4) s += ' ';
  const J = Buffer.from(s), bin = b.subarray(20 + n), h = Buffer.alloc(20);
  b.copy(h, 0, 0, 12); h.writeUInt32LE(20 + J.length + bin.length, 8); h.writeUInt32LE(J.length, 12); h.writeUInt32LE(0x4e4f534a, 16);
  const o = Buffer.concat([h, J, bin]);
  return o.buffer.slice(o.byteOffset, o.byteOffset + o.length);
}

/* triângulos em espaço da raiz, na pose de descanso */
function malha() {
  const t = [], v = new T.Vector3();
  raiz.updateMatrixWorld(true);
  raiz.traverse(m => {
    if (!m.isSkinnedMesh) return;
    const P = m.geometry.attributes.position, I = m.geometry.index.array, w = [];
    for (let i = 0; i < P.count; i++) w.push(v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).clone());
    for (let k = 0; k < I.length; k += 3) t.push([w[I[k]], w[I[k + 1]], w[I[k + 2]]]);
  });
  return t;
}

/* o que a pessoa vê olhando 45° e 75° para baixo: quantos raios batem no avesso */
function avesso(tris) {
  const p = new T.Vector3(), n = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), ray = new T.Ray(E.clone(), new T.Vector3());
  let dentro = 0, corpo = 0;
  for (const graus of [-45, -75]) {
    const R = new T.Matrix4().makeRotationX(graus * Math.PI / 180);
    for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) {
      ray.direction.set(x / 18, y / 18, -1).transformDirection(R);
      let best = Infinity, hit = null;
      for (const t of tris) if (ray.intersectTriangle(t[0], t[1], t[2], false, p)) { const d = p.distanceTo(E); if (d < best) { best = d; hit = t; } }
      if (!hit) continue;
      corpo++;
      n.crossVectors(a.subVectors(hit[1], hit[0]), b.subVectors(hit[2], hit[0]));
      if (n.dot(ray.direction) > 0) dentro++;
    }
  }
  return { corpo, frac: dentro / corpo };
}

before(async () => {
  globalThis.self ??= globalThis;
  T = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { fecharGola } = await import('../js/fpgola.js');
  const g = await new Promise((ok, erro) => new GLTFLoader().parse(semTextura(fs.readFileSync(GLB)), '', ok, erro));
  /* a montagem do js/fpbody.js: escala, giro e o topo da cabeça a 0,2 m do olho */
  const orient = new T.Group(), cx = new T.Box3().setFromObject(g.scene);
  orient.rotation.y = Math.PI; orient.scale.setScalar(1.78 / (cx.max.y - cx.min.y) * 1.18); orient.add(g.scene);
  orient.updateMatrixWorld(true);
  const c = new T.Box3().setFromObject(orient);
  orient.position.set(-(c.min.x + c.max.x) / 2, 0.2 - c.max.y, -(c.min.z + c.max.z) / 2 + 0.05);
  raiz = new T.Group(); raiz.add(orient); raiz.updateMatrixWorld(true);
  let cabeca, peito; const fora = [];
  g.scene.traverse(o => { if (o.isBone && o.name.startsWith('Head_')) cabeca = o; if (o.isBone && o.name.startsWith('Chest')) peito = o;
    if (o.isSkinnedMesh && o.material.name === 'Helmet') fora.push(o); });
  for (const o of fora) o.parent.remove(o);
  E = new T.Vector3(0, 0, -0.10);
  antes = malha().filter(t => t.every(p => p.distanceTo(E) >= RAIO));   // o corte antigo: some o triângulo
  fecharGola({ model: g.scene, raiz, cabeca, peito, olho: E, raio: RAIO });
  depois = malha();
});

it('a régua enxerga o defeito: com o corte antigo o tronco aparece por dentro', () => {
  const r = avesso(antes);
  assert.ok(r.corpo > 400 && r.frac > 0.9, `avesso em ${(100 * r.frac).toFixed(1)} % de ${r.corpo} raios`);
});

it('olhando para baixo, nenhum raio entra no corpo', () => {
  const r = avesso(depois);
  assert.ok(r.corpo > 400, `só ${r.corpo} raios acharam corpo`);
  assert.equal(r.frac, 0, `${(100 * r.frac).toFixed(1)} % do corpo na vista é o avesso do tronco`);
});

it('e nada chega mais perto do olho do que a bolha manda', () => {
  const tri = new T.Triangle(), p = new T.Vector3();
  let min = Infinity;
  for (const t of depois) { tri.set(...t); min = Math.min(min, tri.closestPointToPoint(E, p).distanceTo(E)); }
  assert.ok(min > RAIO * 0.97, `malha a ${min.toFixed(3)} da raiz, bolha de ${RAIO}`);
});
