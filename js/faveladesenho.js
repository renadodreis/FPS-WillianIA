/* ================================================================
   DESENHO DA FAVELA (provisório): as caixas da planta pintadas por função, com
   portas e janelas chapadas. Serve para olhar o volume e a circulação.
   ================================================================ */
import * as THREE from 'three';

const COR = { casa: 0xb7a28c, fundacao: 0x8d8a83, parede: 0xb98a6c, laje: 0xa3a099, degrau: 0x9b978d, passarela: 0x8f9296, prancha: 0x8a6a48, mureta: 0xa59f94, frade: 0xd9b44a, bloco: 0x9a9a96,
  soleira: 0x8d8a83, barricada: 0x7d7f80, divisa: 0x9c9890, muro: 0xd8d0bf, pilar: 0xcfc7b6, verga: 0xd8d0bf, poste: 0x6d7174, telha: 0x4f7f9b, piscina: 0x4fb3d9, porta: 0x5d4632, janela: 0x2a3540 };
const TIJOLO = [0xb5654a, 0xa9573f, 0xbf7352, 0xa39d92, 0x968f84, 0x7fa9c0, 0xd3b25a, 0xc27a80, 0x86ac88, 0xd6cdbb];

export function desenharFavela({ scene, montada, csmMat }) {
  const pos = [], nor = [], cor = [], idx = [], c = new THREE.Color();
  const face = (q, n) => { const k = pos.length / 3; for (const p of q) { pos.push(...p); nor.push(...n); cor.push(c.r, c.g, c.b); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const caixa = ({ x0, x1, y0, y1, z0, z1 }) => {
    face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0]); face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
    face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]); face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]);
    face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]); face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
  };
  const porId = new Map(montada.casas.map(q => [q.id, q]));
  for (const p of montada.pecas) {
    const casa = porId.get(p.casa);
    c.setHex(casa && casa.uso === 'casa' && (p.parte === 'casa' || p.parte === 'parede') ? TIJOLO[casa.semente % TIJOLO.length] : casa && casa.uso === 'mansao' && p.parte === 'parede' ? 0xe9e2d3 : COR[p.parte] || 0x8a8478);
    caixa(p);
  }
  for (const q of montada.casas) for (const [lista, tom] of [[q.portas, COR.porta], [q.entravel ? [] : q.janelas, COR.janela]]) for (const v of lista) {
    c.setHex(tom); const e = 0.03;
    if (v.face === 'O') caixa({ x0: q.x0 - e, x1: q.x0, y0: v.y0, y1: v.y1, z0: v.z0, z1: v.z1 });
    if (v.face === 'L') caixa({ x0: q.x1, x1: q.x1 + e, y0: v.y0, y1: v.y1, z0: v.z0, z1: v.z1 });
    if (v.face === 'N') caixa({ x0: v.x0, x1: v.x1, y0: v.y0, y1: v.y1, z0: q.z0 - e, z1: q.z0 });
    if (v.face === 'S') caixa({ x0: v.x0, x1: v.x1, y0: v.y0, y1: v.y1, z0: q.z1, z1: q.z1 + e });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); g.setIndex(idx);
  const malha = new THREE.Mesh(g, csmMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 })));
  malha.name = 'favela'; malha.castShadow = malha.receiveShadow = true;
  scene.add(malha);
  return { malhas: [malha], update() {}, colisorVisual: malha };
}
