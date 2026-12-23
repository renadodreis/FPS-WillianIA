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

/* ================================================================
   FOSCO NÃO REFLETE, ENTÃO NÃO PAGA REFLEXO.

   Terreno, grama, parede, árvore e pano são dielétricos com rugosidade ≥ 0,7:
   o especular deles vale ~5 % do difuso e não tem forma. O three calcula
   assim mesmo: um GGX por luz e uma SEGUNDA leitura do mapa de ambiente por
   pixel. No Quest o jogo é limitado por GPU, e trocar o material por um plano
   derruba o quadro em 67–78 % (scripts/vr-gpu.js): o custo é este.

   Aqui o fosco recebe esses 5 % como uma constante somada ao difuso. É desvio
   por PIXEL, e não material novo: vale para tudo o que carregar depois, sem
   recompilar nada ao entrar em VR. Metal, vidro, água e arma seguem no
   caminho completo.
   ================================================================ */
const FOSCO = '( material.roughness >= 0.7 && material.metalness <= 0.1 )';

export function pularBrilhoDeFosco(chunks) {
  const trocas = [
    ['lights_physical_pars_fragment',
      /reflectedLight\.directSpecular \+= irradiance \* BRDF_GGX_Multiscatter\([^;]*;/,
      m => `if ( ${FOSCO} ) reflectedLight.directDiffuse += irradiance * material.specularColor * 0.15;\n\telse ${m}`],
    ['lights_physical_pars_fragment',
      /\tvec3 singleScatteringDielectric = vec3\( 0\.0 \);/,
      m => `\tif ( ${FOSCO} ) {
\t\treflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * ( material.diffuseContribution * 0.97 + material.specularColor * 0.7 );
\t\treturn;
\t}
${m}`],
    ['lights_fragment_maps',
      /radiance \+= getIBLRadiance\( geometryViewDir, geometryNormal, material\.roughness \);/,
      m => `if ( ! ${FOSCO} ) ${m}`],
  ];
  let ok = true;
  for (const [nome, re, por] of trocas) {
    const antes = chunks[nome];
    if (re.test(antes)) chunks[nome] = antes.replace(re, por);
    else { ok = false; console.warn(`[luz] ${nome} do three mudou: o fosco segue pagando reflexo`); }
  }
  return ok;
}
