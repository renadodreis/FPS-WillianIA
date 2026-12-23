/* ================================================================
   A PELE DA CIDADE: asfalto, calçada, concreto e vidro.

   Rua, calçada e parede eram UMA cor cada; a fachada era um canvas de 64 × 128
   que repetia 9 fileiras de janela a cada 7 m (uma pessoa de pé ocupava dois
   andares) e pintava janela até no telhado. A cidade lia como maquete.

   Aqui a cor de vértice continua mandando no TOM de cada peça, e o pixel ganha
   o que falta de escala: grão, mancha, junta de placa e escorrido, da MESMA
   textura de ruído do chão do campo (js/solo.js). Custo por pixel: duas
   leituras na rua, duas na fachada (eram duas, mapa e mapa de luz).

   As malhas urbanas nascem no lugar (sem transform), então a posição do vértice
   já é a do mundo e a normal do vértice, a da face.
   ================================================================ */
import { ruidoDoSolo, LADO_RUIDO } from './solo.js';

/* uma telha de fachada: 3 vãos de 3 m por 2 andares de 3,4 m (o pé-direito da
   Torre Nexus, js/paredes.js) */
export const TELHA = { larg: 9, alt: 6.8, vaos: 3, andares: 2 };
// ponto da telha que é parede lisa: telhado e topo de muro leem só ele
export const UV_LISO = [0.002, 0.3];

/* A telha: cor no RGB e, no alfa, o que é VIDRO. A luz acesa não é pintada: o
   shader sorteia janela por janela, senão a noite repetia o mesmo desenho a
   cada 9 m. */
export function telhaDeFachada(THREE) {
  const W = 512, H = 384, mx = W / TELHA.larg, my = H / TELHA.alt;
  const cor = document.createElement('canvas'); cor.width = W; cor.height = H;
  const masc = document.createElement('canvas'); masc.width = W; masc.height = H;
  const a = cor.getContext('2d'), b = masc.getContext('2d', { willReadFrequently: true });
  // y em metros, do chão da telha para cima
  const ret = (c, estilo, x, y, w, h) => { c.fillStyle = estilo; c.fillRect(x * mx, H - (y + h) * my, w * mx, h * my); };
  ret(a, '#6d727a', 0, 0, TELHA.larg, TELHA.alt);
  ret(b, '#000', 0, 0, TELHA.larg, TELHA.alt);
  for (let f = 0; f < TELHA.andares; f++) {
    const y0 = f * TELHA.alt / TELHA.andares;
    ret(a, '#7e848c', 0, y0, TELHA.larg, 0.34);            // testa da laje
    ret(a, '#50555d', 0, y0 + 0.34, TELHA.larg, 0.05);     // sombra em cima dela
    ret(a, '#5a5f67', 0, y0 + 3.32, TELHA.larg, 0.08);     // e debaixo da seguinte
    for (let v = 0; v < TELHA.vaos; v++) {
      const x0 = v * TELHA.larg / TELHA.vaos;
      ret(a, '#646971', x0 - 0.02, y0 + 0.39, 0.04, 2.93); // junta do painel
      ret(a, '#3b4047', x0 + 0.42, y0 + 0.92, 2.16, 2.0);  // recuo escuro em volta
      ret(a, '#8a9098', x0 + 0.36, y0 + 0.82, 2.28, 0.1);  // peitoril
      ret(a, '#4b5057', x0 + 0.36, y0 + 0.74, 2.28, 0.08); // sombra do peitoril
      for (const [x, w] of [[0.5, 0.96], [1.54, 0.96]]) {  // duas folhas
        ret(a, '#1c232b', x0 + x, y0 + 1.0, w, 1.84);
        ret(a, '#12171d', x0 + x, y0 + 2.6, w, 0.24);      // sombra da verga no vidro
        ret(b, '#fff', x0 + x, y0 + 1.0, w, 1.84);
      }
    }
  }
  const px = a.getImageData(0, 0, W, H).data, mk = b.getImageData(0, 0, W, H).data;
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, j = ((H - 1 - y) * W + x) * 4;    // a textura começa embaixo
    d[j] = px[i]; d[j + 1] = px[i + 1]; d[j + 2] = px[i + 2]; d[j + 3] = mk[i];
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/* UV de uma caixa urbana JÁ no lugar: em metros de verdade, alinhada ao chão e
   ao eixo (ox, oz) do prédio, para o andar da janela ser o andar da laje e a
   parede cortada em duas pela porta seguir o mesmo ritmo. */
export function uvDeFachada(g, ox, oz, gy) {
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
  for (let i = 0; i < U.count; i++) {
    if (Math.abs(N.getY(i)) > 0.5) { U.setXY(i, UV_LISO[0], UV_LISO[1]); continue; }
    const ao = Math.abs(N.getX(i)) > 0.5 ? P.getZ(i) - oz : P.getX(i) - ox;
    U.setXY(i, ao / TELHA.larg + 0.5, (P.getY(i) - gy) / TELHA.alt);
  }
}

const VARY = 'varying vec3 vUrb; varying vec3 vUrbN;';
const L = `${LADO_RUIDO}.0`;

/* RUA E CONCRETO. Quem é o quê sai da altura, da face e do tom da peça. */
const RUA = `
{
	float grao = texture2D( uSolo, ( abs( vUrbN.y ) > 0.5 ? vUrb.xz : vec2( vUrb.x + vUrb.z, vUrb.y ) ) * ( 23.0 / ${L} ) ).r;
	float tom = max( diffuseColor.r, diffuseColor.b );
	if ( vUrbN.y > 0.5 ) {
		float mancha = texture2D( uSolo, vUrb.zx * ( 0.55 / ${L} ) + 0.21 ).r;
		bool noChao = vUrb.y < uChao + 0.3;
		if ( noChao && tom > 0.42 ) {
			// tinta gasta: o asfalto volta por baixo
			diffuseColor.rgb = mix( diffuseColor.rgb * 0.8, vec3( 0.05 ), smoothstep( 0.42, 0.78, 0.55 * grao + 0.45 * mancha ) );
		} else if ( noChao && tom > 0.05 ) {
			// placas de 1,5 m com a junta escura; a junta some antes de cintilar
			vec2 q = vUrb.xz / 1.5, l = abs( fract( q ) - 0.5 ), af = fwidth( q );
			float junta = max( smoothstep( 0.5 - 0.012 - af.x, 0.5 - 0.012 + af.x, l.x ), smoothstep( 0.5 - 0.012 - af.y, 0.5 - 0.012 + af.y, l.y ) );
			float placa = fract( dot( floor( q ), vec2( 0.7548, 0.5698 ) ) );
			diffuseColor.rgb *= ( 0.74 + 0.24 * grao + 0.3 * mancha + 0.1 * placa ) * ( 1.0 - 0.5 * junta * ( 1.0 - smoothstep( 0.08, 0.35, max( af.x, af.y ) ) ) );
		} else {
			diffuseColor.rgb *= 0.5 + 0.7 * grao + 0.6 * mancha;
		}
	} else {
		// parede: escorrido vertical, e o pé dela mais sujo
		float escorre = texture2D( uSolo, vec2( ( vUrb.x + vUrb.z ) * ( 3.1 / ${L} ), vUrb.y * ( 0.16 / ${L} ) ) ).r;
		diffuseColor.rgb *= ( 0.72 + 0.16 * grao + 0.34 * escorre ) * ( 0.72 + 0.28 * smoothstep( 0.0, 1.6, vUrb.y - uChao ) );
	}
}`;

const PAREDE = `
float vidro = 0.0;
#ifdef USE_MAP
	vidro = sampledDiffuseColor.a;
	{
		float escorre = texture2D( uSolo, vec2( ( vUrb.x + vUrb.z ) * ( 2.3 / ${L} ), vUrb.y * ( 0.12 / ${L} ) ) ).r;
		diffuseColor.rgb *= mix( ( 0.74 + 0.46 * escorre ) * ( 0.7 + 0.3 * smoothstep( 0.0, 3.0, vUrb.y - uChao ) ), 1.0, vidro );
	}
#endif`;

/* JANELA: umas acesas, umas com cortina, e o vidro devolve o céu do lado certo.
   O reflexo é o do ambiente do jogo (js/ceuambiente.js) em duas cores, com o
   ganho dele: acompanha o dia sozinho. */
const VIDRO = `
if ( vidro > 0.02 ) {
	// o + 0,5 tira a normal exata da borda do floor: sem ele o sorteio mudava por pixel
	vec2 cel = floor( vMapUv * vec2( ${TELHA.vaos}.0, ${TELHA.andares}.0 ) ) + floor( vUrbN.xz * 7.0 + 0.5 );
	float s = fract( sin( dot( cel, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ), s2 = fract( s * 57.31 );
	vec3 morna = s2 < 0.6 ? vec3( 1.0, 0.66, 0.24 ) : s2 < 0.85 ? vec3( 1.0, 0.82, 0.46 ) : vec3( 0.5, 0.68, 1.0 );
	totalEmissiveRadiance *= morna * ( s < 0.4 ? vidro : 0.0 );
	vec3 olho = normalize( vUrb - cameraPosition ), r = reflect( olho, vUrbN );
	float f = 0.10 + 0.75 * pow( 1.0 - abs( dot( olho, vUrbN ) ), 4.0 );
	vec3 refl = mix( vec3( 0.30, 0.29, 0.27 ), mix( vec3( 1.0, 0.98, 0.93 ), vec3( 0.42, 0.55, 0.78 ), smoothstep( 0.0, 0.45, r.y ) ), smoothstep( -0.04, 0.06, r.y ) );
	#ifdef USE_ENVMAP
		totalEmissiveRadiance += refl * ( f * vidro * ( 0.7 + 0.5 * s2 ) * 2.6 * envMapIntensity );
	#endif
} else totalEmissiveRadiance = vec3( 0.0 );`;

/* Chame DEPOIS do csmMat (o CSM instala o onBeforeCompile dele) e dentro de
   `noSeed`. `gy` é a cota da rua. */
export function peleUrbana(THREE, mat, { gy, fachada = false }) {
  const uSolo = { value: ruidoDoSolo(THREE) }, uChao = { value: gy };
  const doCsm = mat.onBeforeCompile;
  mat.onBeforeCompile = function (sh, r) {
    doCsm.call(this, sh, r);
    sh.uniforms.uSolo = uSolo; sh.uniforms.uChao = uChao;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VARY}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUrb = position; vUrbN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${VARY} uniform sampler2D uSolo; uniform float uChao;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fachada ? PAREDE : RUA}`);
    if (fachada) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', VIDRO);
  };
  const chave = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${chave()}|urbano${fachada ? 'F' : 'R'}`;
  mat.needsUpdate = true;
  return mat;
}
