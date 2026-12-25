/* Malhas à vista cuja `matrixWorld` GUARDADA (é com ela que o quadro desenha) não bate com a pose de verdade: posição,
   giro e escala dela e dos pais, recompostos aqui, sem mexer em nada. Função de página: page.evaluate(foraDoLugar).
   Só escreve quem foi medido. Quem chama espera um quadro desenhado antes. */
'use strict';
const foraDoLugar = () => {
  const MP = window.__MP, T = MP.THREE, cena = MP.scene, m = new T.Matrix4(), l = new T.Matrix4(), erradas = []; let malhas = 0;
  cena.traverseVisible(o => {
    if (!o.isMesh) return;
    const pais = []; let raiz = o; for (; raiz && raiz !== cena; raiz = raiz.parent) pais.push(raiz);
    if (raiz !== cena) return;
    m.identity(); for (let i = pais.length - 1; i >= 0; i--) { const k = pais[i]; if (k.matrixAutoUpdate) l.compose(k.position, k.quaternion, k.scale); else l.copy(k.matrix); m.multiply(l); }
    malhas++;
    const a = o.matrixWorld.elements, b = m.elements, d = Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]);
    if (d > 0.5) erradas.push(`${pais.map(k => k.name || k.type).slice(0, 4).join('<')}: desenhada em ${[a[12], a[13], a[14]].map(x => x.toFixed(0))}, e é em ${[b[12], b[13], b[14]].map(x => x.toFixed(0))}`);
  });
  return { malhas, erradas };
};
module.exports = { foraDoLugar };
