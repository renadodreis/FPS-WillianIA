/* ================================================================
   O OLHO NO MUNDO — a pose de quem vê, para quem lê `camera.position`.

   Em XR a câmera é filha do rig (`scene > xrRig > camera`), então
   `camera.position` e `camera.quaternion` são a pose da cabeça DENTRO do
   quarto do jogador: uns (0; 1,6; 0) em qualquer ponto do mapa. Quem os lê
   como coordenada de mundo trabalha na ORIGEM do mapa, em silêncio. Medido em
   sessão emulada, com o jogador em (120; 60): o tiro a 3 m da orelha soava a
   136,8 m; a granada nascia no centro do mapa; a chuva e a neve caíam lá.

   Este objeto tem a mesma cara (`position`, `quaternion`,
   `getWorldDirection`) e responde sempre em MUNDO. Fora de XR devolve os
   próprios objetos da câmera: o desktop lê o mesmo número de antes.

   A pose é composta dos transforms LOCAIS (rig ∘ cabeça), não da
   `matrixWorld`: essa só é refeita no render e atrasaria um quadro.
   ================================================================ */
export function criarOlhoDoMundo({ THREE, camera, presente = () => false }) {
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion();
  const rigDe = () => (presente() ? camera.parent : null);
  return {
    get position() {
      const rig = rigDe();
      return rig ? _p.copy(camera.position).applyQuaternion(rig.quaternion).add(rig.position) : camera.position;
    },
    get quaternion() {
      const rig = rigDe();
      return rig ? _q.copy(rig.quaternion).multiply(camera.quaternion) : camera.quaternion;
    },
    getWorldDirection(alvo) { return alvo.set(0, 0, -1).applyQuaternion(this.quaternion); },
  };
}
