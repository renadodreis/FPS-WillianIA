//# allFunctionsCalledOnLoad
/* ================================================================
   A SOMBRA ENCOSTA EM QUEM A FAZ.

   O viés do mapa de sombra é em profundidade NORMALIZADA, e o alcance da luz do
   CSM é de 2 000 m: o `-0.00022` que havia aqui eram 0,44 m ao longo do raio do
   sol. Tudo a menos de 44 cm do chão não fazia sombra nenhuma: a das pernas
   sumia e a do corpo começava 31 a 54 cm à frente do pé. No headset, todo mundo
   flutuava.

   Aqui o viés é em METROS e sai do tamanho do ponto do mapa de cada cascata.
   Pode ser pequeno porque o three guarda no mapa a face de TRÁS de todo material
   de um lado só: a face que o sol ilumina não está lá para se sombrear a si
   mesma. Quem é de DOIS lados está, e o viés pequeno a encheria de listras (22 %
   da encosta iluminada do vulcão, medido). Volume fechado de dois lados que
   também recebe sombra passa por `soCostas`: as listras de longe, que já havia,
   vão embora junto. Lâmina solta (a lona da tenda) segue com os dois lados.

   Com o viés certo, quem ainda apagava a perna era o PONTO do mapa: 10,5 cm no
   headset, mais grosso que uma canela. Dentro da sessão o CSM recortava pela
   proporção da JANELA do navegador, que fica atrás do headset, e o mapa cobria
   largura que lente nenhuma mostra. E o filtro espalhava a borda por três
   pontos; na cascata de perto ele fecha pela metade.
   ================================================================ */
export const VIES_PONTOS = 0.4;    // viés, em pontos do mapa: 3 cm de perto
const RAIO_PERTO = 0.5;            // filtro da borda na cascata de perto, em pontos do mapa
const COSTAS = 1;                  // THREE.BackSide

/* o ponto do mapa muda com a tela, o alcance e o número de cascatas (a sessão de
   VR troca os dois): refazer a conta é parte de refazer os recortes */
export function assentarSombra(csm, { emXR = () => false } = {}) {
  const recortar = csm.updateFrustums;
  const ajustar = () => {
    for (const l of csm.lights) {
      const c = l.shadow.camera, ponto = (c.right - c.left) / l.shadow.mapSize.width;
      l.shadow.bias = -VIES_PONTOS * ponto / (c.far - c.near);
    }
  };
  csm.updateFrustums = function () {
    const cam = this.camera, janela = cam.aspect, P = cam.projectionMatrix.elements;
    if (emXR()) cam.aspect = P[5] / P[0];      // a das lentes: o three não a escreve na câmera
    recortar.call(this);
    cam.aspect = janela;
    ajustar();
  };
  csm.lights[0].shadow.radius = RAIO_PERTO;
  ajustar();
  return csm;
}

export function soCostas(material) { material.shadowSide = COSTAS; return material; }
