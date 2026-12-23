/* ================================================================
   LUZ PONTUAL SÓ ONDE ELA ALCANÇA.

   O three calcula a BRDF inteira de TODA PointLight em TODO pixel PBR, mesmo
   com a luz apagada (o clarão da arma e o da granada ficam na cena com
   intensidade 0, para não recompilar shader) ou com o pixel fora do alcance:
   soma zero, pagando o preço cheio. Medido em VR (scripts/vr-gpu.js): 27–32 %
   do quadro nas três poses.

   `getPointLightInfo` já deixa `directLight.visible = false` quando a cor
   chega a zero, e a atenuação do three é exatamente zero além de `distance`.
   Falta só perguntar. O resultado por pixel é o mesmo.
   ================================================================ */
const PONTUAL = /(#pragma unroll_loop_start\s*for \( int i = 0; i < NUM_POINT_LIGHTS;[\s\S]*?)\n(\s*)RE_Direct\(/;

export function pularLuzSemAlcance(chunks) {
  const antes = chunks.lights_fragment_begin;
  const depois = antes.replace(PONTUAL, '$1\n$2if ( directLight.visible ) RE_Direct(');
  if (depois === antes) console.warn('[luz] o trecho de luz pontual do three mudou: a poda não entrou');
  chunks.lights_fragment_begin = depois;
  return depois !== antes;
}
