//# allFunctionsCalledOnLoad
/* ================================================================
   O CARRO ENQUANTO O MODELO NÃO CHEGA. No 4G o jogo começa de 2 a 7 s antes de
   os modelos dos carros chegarem, e ao lado da barraca do começo havia um tijolo
   vermelho parado no ar. Aqui ele é uma silhueta: casco, cabine de vidro escuro e
   quatro rodas no chão, tudo numa malha só. Contornos medidos dos GLBs.
   Quem chama embrulha em `noSeed`: nada aqui gasta o sorteio do mundo.
   ================================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const VIDRO = 0x1c2226;
const BORRACHA = 0x17181a;
/* [x0, x1, y0, y1, meia largura, vidro?] no espaço do grupo; +X é a frente. A cabine de vidro diz também onde fica o lado de
   dentro do carro, que não estraga (js/estrago.js) */
export const CONTORNO = {
  'BUGGY': [[-1.75, 1.8, -0.42, 0.05, 0.73], [-0.75, 0.6, 0.05, 0.54, 0.62, true]],
  'ESPORTIVO GT': [[-1.8, 0.45, -0.38, 0.3, 0.72], [0.45, 1.8, -0.38, 0.17, 0.72], [-0.95, 0.15, 0.3, 0.55, 0.55, true]],
  'CAMINHÃO MILITAR': [[-2, 2.5, -0.15, 0.45, 0.68], [-0.1, 0.8, 0.45, 1.85, 0.66, true], [0.8, 1.5, 0.45, 1.3, 0.66], [-2.2, -0.45, 0.45, 1.11, 0.72], [-2.35, -1.7, 1.11, 2.1, 0.64]],
};
export function silhueta(cfg, cor) {
  const pecas = [], C = new THREE.Color();
  const junta = (g, hex) => {
    C.setHex(hex); const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) C.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); pecas.push(g);
  };
  for (const [x0, x1, y0, y1, hz, vidro] of CONTORNO[cfg.name]) junta(new THREE.BoxGeometry(x1 - x0, y1 - y0, hz * 2).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), vidro ? VIDRO : cor);
  cfg.wheelsVis.forEach(([x, y, z], i) => {
    const r = Array.isArray(cfg.wheelRVis) ? cfg.wheelRVis[i] : cfg.wheelRVis;
    junta(new THREE.CylinderGeometry(r, r, cfg.wheelWVis, 12).rotateX(Math.PI / 2).translate(x, y + (cfg.comDrop || 0), z), BORRACHA);
  });
  const g = mergeGeometries(pecas); for (const p of pecas) p.dispose();
  return g;
}
