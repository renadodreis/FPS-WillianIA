/* ================================================================
   O LUGAR DO MOTORISTA. Módulo puro.

   No monitor quem mostra a estrada é a câmera de perseguição, e `player.pos` é
   só o meio do chassi. Em VR a cabeça ia parar nesse ponto. No caminhão ele fica
   dentro da carroceria, com a chapa a 11 cm do rosto: dirigia-se sem ver NADA.

   Os vidros do caminhão são opacos no modelo: de dentro da cabine também não se
   vê a estrada (0 % das direções livres, medido por raio na malha desenhada). O
   olho vai para logo à frente do para-brisa, por cima do capô, na altura de quem
   dirige. Metros no espaço do chassi.

   A altura desconta a cabeça de quem ENTRA (sentado no sofá ou em pé na sala, o
   olho cai no mesmo lugar), e só nesse instante: depois o corpo manda, 1:1.
   A vista não gira com o veículo (D5 da régua: 0 rad de rotação imposta).

   Buggy e esportivo ficam de fora: o teto deles está a 1,10 e 1,45 m do chão, o
   vidro do esportivo também é opaco, e a régua (C1) pede o olho a 1,20 m ou mais.
   Neles a cabeça passa por cima do teto e a estrada aparece.
   ================================================================ */
export const BANCO = { 'CAMINHÃO MILITAR': [0.85, 1.4, -0.4] };

export function criarAssento({ THREE, camera }) {
  const v = new THREE.Vector3();
  let quem = null, cabeca = 0;
  return {
    /* devolve o PISO do rig (o olho menos a cabeça de quem entrou), ou null */
    de(veiculo) {
      const b = veiculo && veiculo.cfg && BANCO[veiculo.cfg.name];
      if (!b) { quem = null; return null; }
      if (quem !== veiculo.group) {
        const y = camera.position.y;
        if (!(y > 0.4)) return null;      // o aparelho ainda não entregou a pose
        quem = veiculo.group; cabeca = y;
      }
      v.fromArray(b).applyQuaternion(veiculo.group.quaternion).add(veiculo.group.position);
      v.y -= cabeca;
      return v;
    },
    sair() { quem = null; },
  };
}
