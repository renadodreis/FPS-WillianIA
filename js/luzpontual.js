//# allFunctionsCalledOnLoad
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
import { irradianciaAtual } from './ceuambiente.js';

/* O texto que cada atalho substituiu, para scripts/vr-gpu.js e os testes
   desenharem o MESMO quadro com o shader do three e medirem a diferença. */
export const ORIGINAIS = {};
function trocar(chunks, nome, re, por, aviso) {
  const antes = chunks[nome];
  if (!re.test(antes)) { console.warn(`[luz] ${nome} do three mudou: ${aviso}`); return false; }
  if (!(nome in ORIGINAIS)) ORIGINAIS[nome] = antes;
  chunks[nome] = antes.replace(re, por);
  return true;
}

const PONTUAL = /(#pragma unroll_loop_start\s*for \( int i = 0; i < NUM_POINT_LIGHTS;[\s\S]*?)\n(\s*)RE_Direct\(/;

/* E perguntar ANTES da conta: `getPointLightInfo` fazia raiz, normalização e
   duas potências por luz por pixel para descobrir que o pixel está fora do
   alcance, e são seis luzes. A distância ao quadrado contra o alcance decide
   com um produto escalar. Medido (GPU integrada, --gpu=amd): as seis luzes, já
   sem a BRDF, ainda valiam 17 % do quadro da cidade. */
const INFO_PONTUAL = /void getPointLightInfo\([\s\S]*?light\.visible = \( light\.color != vec3\( 0\.0 \) \);\s*\}/;
const INFO_CURTA = `void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		float d2 = dot( lVector, lVector );
		light.color = vec3( 0.0 );
		light.direction = vec3( 0.0, 1.0, 0.0 );
		light.visible = pointLight.color.r + pointLight.color.g + pointLight.color.b > 0.0
			&& ( pointLight.distance <= 0.0 || d2 < pointLight.distance * pointLight.distance );
		if ( light.visible ) {
			float lightDistance = sqrt( d2 );
			light.direction = lVector / max( lightDistance, 1e-6 );
			light.color = pointLight.color * getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		}
	}`;

export function pularLuzSemAlcance(chunks) {
  const a = trocar(chunks, 'lights_fragment_begin', PONTUAL, '$1\n$2if ( directLight.visible ) RE_Direct(', 'a poda da luz pontual não entrou');
  const b = trocar(chunks, 'lights_pars_begin', INFO_PONTUAL, () => INFO_CURTA, 'a luz pontual fora de alcance segue sendo calculada');
  const c = sombraDoSol(chunks);
  return a && b && c;
}

/* ================================================================
   O SOL É UM SÓ, E SÓ TEM SOMBRA ONDE ELE BATE.

   O CSM com `fade` avalia a BRDF do sol uma vez POR CASCATA e mistura os
   acumuladores inteiros. As cascatas são o mesmo sol: a luz é linear, então
   somar antes o quanto de sol passa (Σ peso × sombra) e avaliar UMA vez dá o
   mesmo número. Com isso dá para perguntar primeiro se a face olha para o sol:
   na que está de costas (metade da cidade) a sombra não muda nada e não é lida.
   Depois da última cascata a sombra já valia peso zero, e também não é lida.

   E o disco de 5 leituras da sombra girava cada ponto com um `cos` e um `sin`
   próprios: girar os 5 pontos pela mesma matriz dá as mesmas coordenadas.
   ================================================================ */
const SOL_FADE = /#pragma unroll_loop_start\s*for \( int i = 0; i < NUM_DIR_LIGHTS; i \+\+ \) \{\s*directionalLight = directionalLights\[ i \];\s*getDirectionalLightInfo\( directionalLight, directLight \);\s*#if \( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS \)\s*\/\/ NOTE: Depth[\s\S]*?#pragma unroll_loop_end/;
const SOL_UNICO = `getDirectionalLightInfo( directionalLights[ 0 ], directLight );
		if ( dot( geometryNormal, directLight.direction ) > 0.0 ) {
			float solPassa = 0.0;
			#pragma unroll_loop_start
			for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
				#if ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
					cascade = CSM_cascades[ i ];
					cascadeCenter = ( cascade.x + cascade.y ) / 2.0;
					closestEdge = linearDepth < cascadeCenter ? cascade.x : cascade.y;
					margin = 0.25 * closestEdge * closestEdge;
					csmx = cascade.x - margin / 2.0;
					csmy = cascade.y + margin / 2.0;
					if ( linearDepth >= csmx && ( linearDepth < csmy || UNROLLED_LOOP_INDEX == CSM_CASCADES - 1 ) ) {
						float ratio = clamp( min( linearDepth - csmx, csmy - linearDepth ) / margin, 0.0, 1.0 );
						bool fimDaSombra = UNROLLED_LOOP_INDEX == CSM_CASCADES - 1 && linearDepth > cascadeCenter;
						float sombra = 1.0;
						if ( receiveShadow && ! ( fimDaSombra && ratio <= 0.0 ) ) {
							directionalLightShadow = directionalLightShadows[ i ];
							sombra = getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] );
						}
						solPassa += fimDaSombra ? mix( 1.0, sombra, ratio ) : sombra * ratio;
					}
				#endif
			}
			#pragma unroll_loop_end
			if ( solPassa > 0.0 ) {
				directLight.color *= solPassa;
				RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
			}
		}`;
const DISCO = /float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;\s*shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0, 5, phi \)[\s\S]*?\) \* 0\.2;/;
const DISCO_GIRADO = (() => {
  const pontos = [0, 1, 2, 3, 4].map(i => {
    const r = Math.sqrt((i + 0.5) / 5), t = i * 2.399963229728653;
    return `texture( shadowMap, vec3( shadowCoord.xy + giro * vec2( ${(r * Math.cos(t)).toFixed(7)}, ${(r * Math.sin(t)).toFixed(7)} ), shadowCoord.z ) )`;
  });
  return `float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				float cosPhi = cos( phi ) * radius, senPhi = sin( phi ) * radius;
				mat2 giro = mat2( cosPhi, senPhi, - senPhi, cosPhi );
				shadow = ( ${pontos.join(' +\n					')} ) * 0.2;`;
})();

function sombraDoSol(chunks) {
  // só há o que trocar depois de o CSM instalar o trecho dele
  const a = !/CSM_FADE/.test(chunks.lights_fragment_begin)
    || trocar(chunks, 'lights_fragment_begin', SOL_FADE, () => SOL_UNICO, 'o sol segue avaliado por cascata');
  const b = trocar(chunks, 'shadowmap_pars_fragment', DISCO, () => DISCO_GIRADO, 'a sombra segue girando ponto a ponto');
  return a && b;
}

/* ================================================================
   FOSCO NÃO REFLETE, ENTÃO NÃO PAGA REFLEXO.

   Terreno, grama, parede, árvore e pano são dielétricos com rugosidade ≥ 0,7:
   o especular deles vale ~5 % do difuso e não tem forma. O three calcula
   assim mesmo: um GGX por luz e uma SEGUNDA leitura do mapa de ambiente por
   pixel. No Quest o jogo é limitado por GPU, e trocar o material por um plano
   derruba o quadro em 67–78 % (scripts/vr-gpu.js): o custo é este.

   Aqui o fosco recebe esses 5 % como uma constante somada ao difuso, mais o
   brilho rasante do céu e do sol de frente: sem ele o asfalto (mais escuro que
   os 4 % de reflexo) perdia até 19 níveis de 255 ao longe e ficava um borrão. É desvio
   por PIXEL, e não material novo: vale para tudo o que carregar depois, sem
   recompilar nada ao entrar em VR. Metal, vidro, água e arma seguem no
   caminho completo.

   E o caminho completo também emagrece. A compensação de espalhamento múltiplo
   lê a tabela DFG duas vezes POR LUZ e só pesa em metal áspero (no dielétrico
   ela é da ordem de 0,04²); fora dele fica o GGX simples. No ambiente, a mesma
   tabela era lida duas vezes no mesmo ponto, para o lado dielétrico e o metálico:
   uma conta com a cor já misturada dá o mesmo em metal 0 e em metal 1.
   ================================================================ */
const FOSCO = '( material.roughness >= 0.7 && material.metalness <= 0.1 )';

export function pularBrilhoDeFosco(chunks) {
  const trocas = [
    ['lights_physical_pars_fragment',
      /reflectedLight\.directSpecular \+= irradiance \* BRDF_GGX_Multiscatter\([^;]*;/,
      m => `if ( ${FOSCO} ) {
		// contra a luz até o asfalto e a manga brilham: aí vale a conta do three; no resto, a constante
		float contra = dot( geometryViewDir, directLight.direction );
		if ( contra < -0.2 && dotNL > 0.0 ) reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
		else reflectedLight.directDiffuse += irradiance * material.specularColorBlended * ( 0.15 + 0.25 * ( 1.0 - contra ) * ( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ) ) );
	}
	else if ( dotNL > 0.0 ) {
		if ( material.metalness > 0.3 && material.roughness > 0.3 ) ${m}
		else reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	}`],
    ['lights_physical_pars_fragment',
      /computeMultiscattering\( geometryNormal, geometryViewDir, material\.specularColor,[^;]*;\s*computeMultiscattering\( geometryNormal, geometryViewDir, material\.diffuseColor,[^;]*;/,
      () => `computeMultiscattering( geometryNormal, geometryViewDir, material.specularColorBlended, material.specularF90, material.roughness, singleScatteringDielectric, multiScatteringDielectric );
		singleScatteringMetallic = singleScatteringDielectric;
		multiScatteringMetallic = multiScatteringDielectric;`],
    ['lights_physical_pars_fragment',
      /\tvec3 singleScatteringDielectric = vec3\( 0\.0 \);/,
      m => `\tif ( ${FOSCO} ) {
\t\t// rente à superfície o fosco também espelha o céu: ajuste da tabela DFG em 0,7–1
\t\tfloat rente = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), r2 = rente * rente;
\t\t// a parede espelha o horizonte, mais claro que a média que ilumina ela; o chão, o alto do céu
\t\tfloat deitado = abs( dot( geometryNormal, viewMatrix[ 1 ].xyz ) );
\t\tvec3 brilho = material.specularColorBlended * ( 0.9 - 0.6 * deitado + 0.4 * r2 ) + 0.05 * r2 * rente * ( 3.55 - 3.0 * material.roughness );
\t\treflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * ( material.diffuseContribution * 0.97 + brilho );
\t\treturn;
\t}
${m}`],
    ['lights_fragment_maps',
      /radiance \+= getIBLRadiance\( geometryViewDir, geometryNormal, material\.roughness \);/,
      m => `if ( ! ${FOSCO} ) ${m}`],
  ];
  let ok = true;
  for (const [nome, re, por] of trocas) ok = trocar(chunks, nome, re, por, 'o fosco segue pagando reflexo') && ok;
  return ambientePorPolinomio(chunks) && ok;
}

/* a irradiância do ambiente sai do polinômio de js/ceuambiente.js, e não da
   textura. O ambiente do jogo é um só (o domo do céu), então os números entram
   no shader como constante. */
function ambientePorPolinomio(chunks) {
  const c = irradianciaAtual();
  if (!c) return true;
  const v = q => `vec3( ${c[q].map(x => x.toFixed(6)).join(', ')} )`;
  return trocar(chunks, 'envmap_physical_pars_fragment',
    /vec4 envMapColor = textureCubeUV\( envMap, envMapRotation \* worldNormal, 1\.0 \);\s*return PI \* envMapColor\.rgb \* envMapIntensity;/,
    () => `vec3 n = worldNormal;
			vec3 e = ${v(0)} + ${v(1)} * n.x + ${v(2)} * n.y + ${v(3)} * n.z
				+ ${v(4)} * ( n.x * n.y ) + ${v(5)} * ( n.y * n.z ) + ${v(6)} * ( 3.0 * n.z * n.z - 1.0 )
				+ ${v(7)} * ( n.x * n.z ) + ${v(8)} * ( n.x * n.x - n.y * n.y );
			return max( e, vec3( 0.0 ) ) * envMapIntensity;`,
    'o ambiente do fosco segue saindo da textura');
}
