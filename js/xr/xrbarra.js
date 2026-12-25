/* ================================================================
   A VIDA DOS CHEFES GRANDES NO HEADSET.

   Lá a barra da página não existe: contra o Colosso, o Visitante e o golem o jogador não
   sabia quanto faltava (docs/vr/criterio-aaa.md, H1). A do chefe que a página mostraria
   (js/barrachefe.js) fica em cima da cabeça dele, virada para quem olha, e de longe cresce
   com a distância: nunca tem menos de 6° de largura. Um comando de desenho, e só com
   chefe acordado. O dono do morro tem a dele (js/chefe.js).
   ================================================================ */
import * as THREE from 'three';
import { noSeed } from '../meshutils.js';

export const ALTO = { visitante: 4.6, colosso: 6.9, golem: 7 };      // m acima do pé: por cima da cabeça, dos chifres e do braço erguido
const LARGA = 0.94, ALTA = 0.11, CRESCE = 9;                         // até 9 m, do tamanho da do dono do morro

export function criarBarraNoMundo({ scene }) {
  const m = noSeed(() => new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), 2));
  m.name = 'barra-do-chefe'; m.frustumCulled = false; m.visible = false; scene.add(m);
  m.setColorAt(0, new THREE.Color(0.012, 0.012, 0.015)); m.setColorAt(1, new THREE.Color(1.5, 0.36, 0.06));
  const onde = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);

  /* `chefe`: o registro de js/barrachefe.js, ou null para apagar */
  function update(chefe, olho) {
    m.visible = !!chefe && chefe.id in ALTO; if (!m.visible) return;
    const p = chefe.pos(), resta = Math.max(0.001, Math.min(1, chefe.vida() / chefe.max())), a = Math.atan2(olho.x - p.x, olho.z - p.z);
    onde.set(p.x, p.y + ALTO[chefe.id], p.z);
    const t = Math.max(1, onde.distanceTo(olho) / CRESCE), lado = (resta - 1) * 0.45 * t;      // o que resta fica colado à esquerda
    _q.setFromAxisAngle(_y, a);
    m.setMatrixAt(0, _m.compose(onde, _q, _s.set(LARGA * t, ALTA * t, 0.02)));
    _p.set(onde.x + Math.cos(a) * lado + Math.sin(a) * 0.012, onde.y, onde.z - Math.sin(a) * lado + Math.cos(a) * 0.012);
    m.setMatrixAt(1, _m.compose(_p, _q, _s.set(0.9 * t * resta, 0.07 * t, 0.02)));
    m.instanceMatrix.needsUpdate = true;
  }
  return { update, onde: () => (m.visible ? onde : null), malha: m };
}
