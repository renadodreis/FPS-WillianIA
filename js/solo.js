//# allFunctionsCalledOnLoad
/* ================================================================
   O CHÃO DE PERTO.

   O terreno é uma cor por vértice a cada 5 m, lisa. Entre as folhas aparecia
   um verde claro e uniforme, mais claro que a raiz da própria grama, que está
   na sombra: lia como plástico. Aqui, no pixel:

     - debaixo da grama o verde escurece e a terra aparece em manchas;
     - todo solo (areia, barro, rocha) ganha grão.

   O escuro some com a distância: longe, a cor do terreno já faz o papel da
   copa da grama. O grão some sozinho, pelo mipmap da textura de ruído.
   ================================================================ */
import { noSeed } from './meshutils.js';

const LADO = 256;
export const LADO_RUIDO = LADO;

function texturaDeRuido(THREE) {
  const d = new Uint8Array(LADO * LADO);
  let s = 0x51F15E;
  for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[i] = s >>> 24; }
  const t = new THREE.DataTexture(d, LADO, LADO, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/* uma textura só para o mundo inteiro: campo e cidade (js/urbano.js) leem a mesma */
let ruido = null;
export const ruidoDoSolo = THREE => ruido || (ruido = noSeed(() => texturaDeRuido(THREE)));

/* Chame DEPOIS do csmMat: o CSM instala o `onBeforeCompile` dele, e este entra
   por cima sem o tirar. */
export function soloDetalhado(THREE, mat) {
  const u = mat.uniforms = { uSolo: { value: ruidoDoSolo(THREE) } };   // em `uniforms`, o aquecimento do menu acha a textura (js/prewarm.js)
  const doCsm = mat.onBeforeCompile;
  mat.onBeforeCompile = function (sh, r) {
    doCsm.call(this, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSolo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSolo = vec3( position.xz, 0.0 );')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSolo.z = length( mvPosition.xyz );');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSolo; uniform sampler2D uSolo;')
      .replace('#include <color_fragment>', `#include <color_fragment>
float graoSolo = 0.5 * texture2D( uSolo, vSolo.xy * ( 9.0 / ${LADO}.0 ) ).r + 0.5 * texture2D( uSolo, vSolo.yx * ( 41.0 / ${LADO}.0 ) ).r;
float manchaSolo = texture2D( uSolo, vSolo.yx * ( 0.9 / ${LADO}.0 ) + 0.37 ).r;
float verdeSolo = smoothstep( 0.0, 0.10, diffuseColor.g - max( diffuseColor.r, diffuseColor.b ) );
float pertoSolo = 1.0 - smoothstep( 10.0, 60.0, vSolo.z );
diffuseColor.rgb *= 0.76 + 0.48 * graoSolo;
vec3 terraSolo = mix( diffuseColor.rgb * 0.42, vec3( 0.075, 0.055, 0.032 ) * ( 0.5 + 1.0 * graoSolo ), smoothstep( 0.35, 0.75, manchaSolo ) * 0.75 );
diffuseColor.rgb = mix( diffuseColor.rgb, terraSolo, verdeSolo * pertoSolo );`);
  };
  mat.needsUpdate = true;
  return mat;
}
