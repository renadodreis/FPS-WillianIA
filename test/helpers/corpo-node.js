/* O corpo do jogador montado em Node, na pose de descanso: a mesma escala, giro e
   lugar do js/fpbody.js, com a gola já fechada. Espaço da raiz: o olho é a origem. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const GLB = path.join(__dirname, '../../assets/models/Personagens/low_poly_helldiver_rig.glb');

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

/* `antesDaGola(raiz)` roda com o corpo montado e a gola ainda como o modelo traz */
async function montarCorpo({ raio = 0.30, antesDaGola = null } = {}) {
  globalThis.self ??= globalThis;
  const T = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { fecharGola } = await import('../../js/fpgola.js');
  const g = await new Promise((ok, erro) => new GLTFLoader().parse(semTextura(fs.readFileSync(GLB)), '', ok, erro));
  const orient = new T.Group(), cx = new T.Box3().setFromObject(g.scene), raiz = new T.Group();
  orient.rotation.y = Math.PI; orient.scale.setScalar(1.78 / (cx.max.y - cx.min.y) * 1.18); orient.add(g.scene);
  orient.updateMatrixWorld(true);
  const c = new T.Box3().setFromObject(orient);
  orient.position.set(-(c.min.x + c.max.x) / 2, 0.2 - c.max.y, -(c.min.z + c.max.z) / 2 + 0.05);   // topo da cabeça a 0,2 m do olho
  raiz.add(orient); raiz.updateMatrixWorld(true);
  const ossos = [], fora = [];
  g.scene.traverse(o => { if (o.isBone) ossos.push(o); if (o.isSkinnedMesh && o.material.name === 'Helmet') fora.push(o); });
  for (const o of fora) o.parent.remove(o);
  const osso = n => ossos.find(o => o.name.replace(/[.\s]/g, '').startsWith(n));
  const olho = new T.Vector3(0, 0, -0.10);
  if (antesDaGola) antesDaGola({ T, raiz, olho });
  fecharGola({ model: g.scene, raiz, cabeca: osso('Head_'), peito: osso('Chest'), olho, raio });
  raiz.updateMatrixWorld(true);
  return { T, model: g.scene, raiz, osso, olho };
}
module.exports = { montarCorpo };
