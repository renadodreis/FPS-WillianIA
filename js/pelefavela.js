//# allFunctionsCalledOnLoad
/* ================================================================
   A PELE DA FAVELA: um material só para o morro inteiro.

   Cada vértice diz o que é (`aPele`: pele, semente, brilho, bandeiras) e o
   shader acha o resto pela posição no mundo, como a pele da cidade
   (js/urbano.js). Três texturas, todas pintadas em código no boot:

     - `pilha`: 16 peles de 2 × 2 m, uma camada cada. R é o claro-escuro, G diz
       onde vale a tinta do vértice e onde aparece o que há por baixo (junta,
       reboco, ferrugem), BA é a inclinação da superfície. Uma leitura dá cor E
       relevo, e o mipmap apaga os dois juntos ao longe, sem cintilar.
     - `atlas`: o que tem desenho próprio (janela, porta, letreiro, mural,
       pichação). O alfa é o que brilha à noite, ou o que a tinta cobre.
     - `luzes`: o chão do morro visto de cima, com a luz de cada poste e
       lâmpada já espalhada e parada nas paredes (`mapaDeLuz`). À noite o beco
       tem poça de luz sem NENHUMA luz do three na cena: luz nova recompila
       todos os shaders do jogo (test/luzes-sem-recompilar).

   Custo por pixel: duas leituras de dia, três à noite.
   ================================================================ */
import { ruidoDoSolo, LADO_RUIDO } from './solo.js';
import { PELE, LADO, METROS, pintaPeles } from './favelapeles.js';

export { PELE };
/* bandeiras de `aPele.w`: rente = desenho colado noutra face (ganha dela no z);
   dentro = recebe a luz da casa, não a da rua; sempre = brilha de dia também */
export const TRACO = Object.freeze({ RENTE: 1, GIRA: 2, METAL: 4, POLIDO: 8, VENTO: 16, SEMPRE: 32, PISCA: 64, DENTRO: 128 });

/* a tinta do chão dos becos. O shader também precisa dela: na divisa com a terra, os dois saem da mesma face */
export const CIMENTO = 0xa79d8c;

/* { tex, pinta }: a textura nasce sem dado, e `pinta` é o gerador que devolve os bytes dela */
export function pilhaDePeles(THREE) {
  const t = new THREE.DataArrayTexture(null, LADO, LADO, FUNDO.length);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4;
  return { tex: t, pinta: pintaPeles() };
}
/* o que aparece onde a tinta falta, em cor linear */
const FUNDO = [[1, 1, 1], [0.33, 0.31, 0.28], [0.44, 0.40, 0.34], [0.24, 0.23, 0.21], [0.20, 0.085, 0.04], [0.34, 0.33, 0.31], [0.17, 0.125, 0.085], [0.03, 0.022, 0.016],
  [0.30, 0.285, 0.26], [0.70, 0.67, 0.60], [0.085, 0.09, 0.075], [0.25, 0.24, 0.22], [0.67, 0.64, 0.58], [0.012, 0.03, 0.008], [0.10, 0.068, 0.042], [1, 1, 1]];

/* ---------------- o mapa de luz ---------------- */
/* A luz das lâmpadas, vista de cima: cor no RGB, altura da lâmpada no A. Cada
   uma anda até cada ponto do raio dela e para na primeira parede mais alta que
   a reta (`obras`: caixas com topo). O shader lê o ponto NA FRENTE da parede,
   então o outro lado da casa fica no escuro. */
export const LUZ_PASSO = 0.6;
export function mapaDeLuz(THREE, m) {
  const W = Math.ceil((m.x1 - m.x0) / LUZ_PASSO), H = Math.ceil((m.z1 - m.z0) / LUZ_PASSO), t = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  return { tex: t, pinta: espalhaLuz(t, m), origem: new THREE.Vector3(m.x0, m.y0, m.z0), escala: new THREE.Vector2(1 / (W * LUZ_PASSO), 1 / (H * LUZ_PASSO)) };
}
function* espalhaLuz(t, { x0, z0, y0, lampadas, obras, chao }) {
  const { data: d, width: W, height: H } = t.image, topo = new Float32Array(W * H).fill(-1e9);
  for (const b of obras) {
    const i0 = Math.max(0, Math.ceil((b.x0 - x0) / LUZ_PASSO - 0.5)), i1 = Math.min(W - 1, Math.floor((b.x1 - x0) / LUZ_PASSO - 0.5));
    const j0 = Math.max(0, Math.ceil((b.z0 - z0) / LUZ_PASSO - 0.5)), j1 = Math.min(H - 1, Math.floor((b.z1 - z0) / LUZ_PASSO - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) topo[j * W + i] = Math.max(topo[j * W + i], b.y1);
  }
  const soma = new Float32Array(W * H * 5); let feitas = 0;
  for (const l of lampadas) {
    if (++feitas % 16 === 0) yield;
    const ci = (l.x - x0) / LUZ_PASSO - 0.5, cj = (l.z - z0) / LUZ_PASSO - 0.5, R = l.raio / LUZ_PASSO;
    for (let j = Math.max(0, Math.ceil(cj - R)); j <= Math.min(H - 1, cj + R); j++) for (let i = Math.max(0, Math.ceil(ci - R)); i <= Math.min(W - 1, ci + R); i++) {
      const d = Math.hypot(i - ci, j - cj) / R;
      if (d >= 1) continue;
      const alvo = chao(x0 + (i + 0.5) * LUZ_PASSO, z0 + (j + 0.5) * LUZ_PASSO) + 0.6, n = Math.ceil(d * R);
      let passa = 1;
      for (let k = 1; k < n && passa; k++) { const t = k / n, q = Math.round(cj + (j - cj) * t) * W + Math.round(ci + (i - ci) * t); if (topo[q] > l.y + (alvo - l.y) * t + 0.3) passa = 0; }
      if (!passa) continue;
      const f = l.forca * (1 - d * d) ** 2, q = (j * W + i) * 5;
      soma[q] += l.cor[0] * f; soma[q + 1] += l.cor[1] * f; soma[q + 2] += l.cor[2] * f; soma[q + 3] += l.y * f; soma[q + 4] += f;
    }
  }
  yield;
  for (let q = 0; q < W * H; q++) {
    const s = soma[q * 5 + 4];
    for (let c = 0; c < 3; c++) d[q * 4 + c] = Math.min(255, 255 * Math.sqrt(soma[q * 5 + c] * 0.5));
    d[q * 4 + 3] = s > 0 ? Math.max(0, Math.min(255, (soma[q * 5 + 3] / s - y0) * 4)) : 0;
  }
  // o texel sem luz herda a altura do vizinho aceso: a interpolação não puxa a lâmpada para o fundo do morro
  for (let volta = 0; volta < 2; volta++) for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const q = j * W + i; if (!d[q * 4 + 3]) d[q * 4 + 3] = Math.max(d[(q - 1) * 4 + 3], d[(q + 1) * 4 + 3], d[(q - W) * 4 + 3], d[(q + W) * 4 + 3]); }
  t.needsUpdate = true;
}

/* ---------------- o shader ---------------- */
const VARY = 'varying vec3 vFavP; varying vec3 vFavN; varying vec4 vFavT; varying vec2 vFavUv;';
const L = `${LADO_RUIDO}.0`;
const bit = n => `( mod( floor( bits / ${n}.0 ), 2.0 ) > 0.5 )`;
const VERTICE = `#include <begin_vertex>
vFavP = position; vFavN = normal; vFavT = aPele; vFavUv = uv;
float bits = floor( aPele.w + 0.5 );
if ${bit(TRACO.VENTO)} {
	// pano e bandeirinha: preso em uv.x = 0, solto em 1
	float f = uTempo * 2.1 + uv.y * 40.0 + position.x * 0.7 + position.z * 0.9;
	transformed += vec3( sin( f ), 0.25 * sin( f * 1.7 ), cos( f * 0.83 ) ) * uv.x * 0.10;
}
if ( aPele.x > ${PELE.FOGO}.0 - 0.5 && aPele.x < ${PELE.FOGO}.5 ) transformed.xz += vec2( sin( uTempo * 9.0 + position.y * 7.0 + aPele.y ), cos( uTempo * 7.3 + position.y * 9.0 ) ) * uv.y * 0.09;`;
const COR = `
vec3 favLuz = vec3( 0.0 ), favDn = vec3( 0.0 );
float favVidro = 0.0, favRug = 0.0, favMetal = 0.0;
{
	float bits = floor( vFavT.w + 0.5 ), tipo = floor( vFavT.x + 0.5 ), sem = vFavT.y / 255.0, forca = vFavT.z / 255.0;
	float noite = ${bit(TRACO.SEMPRE)} ? 1.0 : uNoite;
	if ${bit(TRACO.PISCA)} noite *= 0.72 + 0.28 * sin( uTempo * 13.0 + sem * 40.0 ) * sin( uTempo * 5.3 + sem * 90.0 );
	vec3 tinta = vColor.rgb * vColor.rgb, na = abs( vFavN ), c;
	float longe = smoothstep( 10.0, 70.0, vViewPosition.z );
	bool deitado = na.y > 0.6, sobre = tipo > 31.5, dentro = ${bit(TRACO.DENTRO)};
	float camada = sobre ? tipo - 32.0 : tipo;
	if ( camada < 15.5 ) {
		vec2 m = deitado ? vFavP.xz : na.x > na.z ? vFavP.zy : vFavP.xy;
		vec3 T = ! deitado && na.x > na.z ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 ), B = deitado ? vec3( 0.0, 0.0, 1.0 ) : vec3( 0.0, 1.0, 0.0 );
		// terra que gira é chão misto, e pedra que gira é caco de cerâmica: pedaço de 12 cm, e não laje de 40. Em diagonal, a repetição não faz fila com a parede
		bool gira = ${bit(TRACO.GIRA)}, misto = gira && camada == ${PELE.TERRA}.0, caco = gira && camada == ${PELE.PEDRA}.0;
		if ( caco ) m = mat2( 3.2, 1.2, -1.2, 3.2 ) * m;
		gira = gira && ! misto && ! caco;
		vec4 t = texture( uPeles, vec3( ( gira ? m.yx : m ) * ${(1 / METROS).toFixed(2)} + sem * vec2( 7.0, 3.0 ), camada ) );
		float resta = t.g, cimento = 0.0;
		if ( caco ) t.r = mix( 0.5, t.r, 0.72 ) * ( 0.84 + 0.32 * texture2D( uSolo, vFavP.xz * ( 2.3 / ${L} ) + 0.4 ).r );
		if ( misto ) {
			// chão de beco: uv.x diz quanto dele é cimento, e a borda da calçada quebrada sai do ruído
			float r = 0.62 * texture2D( uSolo, m * ( 1.7 / ${L} ) + 0.13 ).r + 0.38 * texture2D( uSolo, m.yx * ( 6.3 / ${L} ) + 0.71 ).r;
			cimento = smoothstep( -0.035, 0.035, vFavUv.x * 1.2 - 0.1 - r );
			t = mix( t, texture( uPeles, vec3( m * ${(1 / METROS).toFixed(2)}, ${PELE.CIMENTO}.0 ) ), cimento );
			t.r *= 1.0 - 0.45 * cimento * ( 1.0 - cimento ) * 4.0;
			resta = t.g; tinta = mix( tinta, uCimento, cimento );
		}
		// mancha larga no chão e escorrido na parede: é o que tira a cara de telha repetida
		float suja = texture2D( uSolo, deitado ? vFavP.zx * ( 0.5 / ${L} ) + 0.21 : vec2( ( vFavP.x + vFavP.z ) * ( 2.6 / ${L} ), vFavP.y * ( 0.13 / ${L} ) ) ).r;
		if ( camada == ${PELE.PINTURA}.0 ) {
			// descasca onde a água escorre, e cada casa um tanto
			float cai = ( 0.16 + 0.26 * fract( sem * 7.31 ) ) * ( 1.0 - smoothstep( 0.30, 0.62, suja ) ) * ( dentro ? 0.5 : 1.0 );
			resta = smoothstep( cai - 0.035, cai + 0.035, t.g );
			t.r *= 1.0 - 0.30 * resta * ( 1.0 - resta ) * 4.0;
		} else if ( camada == ${PELE.CONCRETO}.0 || camada == ${PELE.CIMENTO}.0 || camada == ${PELE.LAJE}.0 || camada == ${PELE.TERRA}.0 ) {
			// a mancha da telha só aparece aqui e ali, senão ela carimba o chão de 2 em 2 m
			resta = 1.0 - ( 1.0 - resta ) * smoothstep( 0.42, 0.72, texture2D( uSolo, m * ( 0.9 / ${L} ) + 0.37 ).r );
		}
		c = mix( mix( uFundo[ int( camada ) ], uFundo[ ${PELE.CIMENTO} ], cimento ), tinta, resta ) * t.r * 2.0;
		vec2 n = t.ba * 2.0 - 1.0;
		favDn = gira ? T * n.y + B * n.x : T * n.x + B * n.y;
		// parede lisa e parede de dentro não pegam chuva: a sujeira nelas é um terço
		c *= mix( 0.95, 0.70 + 0.46 * suja, camada < 0.5 || dentro ? 0.3 : 1.0 ) * vColor.a;
		if ( sobre ) {
			vec4 a = texture2D( uAtlas, vFavUv );
			vec3 p = a.rgb * ( 0.55 + 0.9 * t.r ) * ( 0.84 + 0.2 * suja );
			c = mix( c, p, a.a );
			if ( ! dentro ) favLuz += a.rgb * ( a.a * forca * noite );
		} else if ( ! dentro ) favLuz += tinta * ( forca * mix( 2.6, 5.0, longe ) * noite );
	} else if ( camada < ${PELE.JANELA}.5 ) {
		vec4 a = texture2D( uAtlas, vFavUv );
		c = a.rgb * 0.72;		// esquadria branca ao sol passava do limiar do bloom e a janela ganhava halo
		favVidro = a.a;
		// de perto a luz tem teto, e o que é claro no desenho guarda a cor: a vitrine do salão era um retângulo branco. De longe ela tem de furar a névoa
		float m = dot( a.rgb, vec3( 0.3333 ) ), x = a.a * ( 0.30 + 1.9 * m ) * forca;
		favLuz += tinta * mix( vec3( 1.0 ), a.rgb / max( m, 0.05 ), 0.6 ) * ( mix( 1.2 * x / ( 1.0 + 0.9 * x ), 4.6 * x, longe ) * noite );
	} else if ( camada < ${PELE.LETREIRO}.5 ) {
		vec4 a = texture2D( uAtlas, vFavUv );
		c = a.rgb;
		favLuz += a.rgb * ( ( 0.22 + 0.78 * a.a ) * forca * mix( 1.7, 3.0, longe ) * noite );
	} else if ( camada < ${PELE.PORTA}.5 ) {
		vec4 a = texture2D( uAtlas, vFavUv );
		c = mix( a.rgb * tinta * 2.6, a.rgb, a.a ) * vColor.a;
	} else if ( camada < ${PELE.AGUA}.5 ) {
		// duas ondas que andam em sentidos opostos e a rede de luz no fundo
		float o1 = texture2D( uSolo, vFavP.xz * ( 7.0 / ${L} ) + uTempo * 0.006 ).r, o2 = texture2D( uSolo, vFavP.zx * ( 9.0 / ${L} ) - uTempo * 0.007 ).r;
		float rede = 1.0 - smoothstep( 0.0, 0.10, abs( o1 - o2 ) );
		c = tinta * ( 0.75 + 0.9 * rede );
		favDn = vec3( o1 - 0.5, 0.0, o2 - 0.5 ) * 0.35; favVidro = 0.8;
		favLuz += tinta * ( ( 0.8 + 1.5 * rede ) * forca * 2.2 * noite );
	} else {
		// chama: branca na raiz, vermelha na ponta
		c = vec3( 0.02 );
		favLuz += mix( mix( vec3( 3.4, 2.1, 0.7 ), vec3( 2.9, 0.95, 0.12 ), smoothstep( 0.0, 0.5, vFavUv.y ) ), vec3( 1.1, 0.12, 0.02 ), smoothstep( 0.5, 1.0, vFavUv.y ) ) * ( 0.8 + 0.3 * sin( uTempo * 17.0 + vFavP.y * 6.0 + sem * 50.0 ) );
	}
	// no cômodo o céu não entra, e a luz ambiente do three não sabe disso: visto da rua o vão é escuro, e de
	// perto o olho se acostuma. O forro recebe a que o piso devolve; à noite, a lâmpada da casa
	if ( dentro ) {
		c *= mix( mix( 0.62, 0.22, smoothstep( 4.0, 16.0, vViewPosition.z ) ), 1.0, uNoite );
		favLuz += c * mix( vec3( vFavN.y < -0.5 ? 0.46 : 0.16 ), vec3( 1.7, 1.04, 0.50 ) * forca, uNoite );
	} else {
		// a névoa clareia tudo no alto do morro; a tinta de longe já sai mais escura e mais viva para compensar
		c *= mix( vec3( 1.0 ), clamp( c * 1.7 + 0.12, 0.35, 1.0 ), smoothstep( 35.0, 140.0, vViewPosition.z ) * ( 1.0 - uNoite ) );
	}
	if ( ! dentro && uNoite > 0.01 ) {
		vec4 l = texture2D( uLuzes, ( vFavP.xz + vFavN.xz * 0.55 - uLuzO.xz ) * uLuzE );
		float dy = vFavP.y - uLuzO.y - l.a * 63.75;
		// chão acima da lâmpada não recebe dela; na parede ela sobe pouco e desce muito
		float cai = dy > 0.0 ? exp( - dy * dy * 0.45 ) : exp( - dy * dy * 0.03 );
		if ( deitado ) cai *= vFavN.y > 0.0 ? 1.0 - smoothstep( -0.5, 0.2, dy ) : smoothstep( -0.5, 0.2, dy );
		vec3 rua = c * l.rgb * l.rgb * ( cai * 2.7 * uNoite );
		// parede iluminada não é lâmpada: somada ao sol baixo ou à lua ela fica abaixo do limiar do bloom (a capela branca virava um clarão)
		favLuz += rua / max( 1.0, dot( rua, vec3( mix( 2.2, 0.55, smoothstep( 0.4, 1.0, uNoite ) ) ) ) );
	}
	favMetal = ${bit(TRACO.METAL)} ? 1.0 : 0.0;
	favRug = ${bit(TRACO.POLIDO)} ? 1.0 : 0.0;
	diffuseColor.rgb = c;
}`;
/* o vidro devolve o céu do lado certo: a mesma conta das janelas da cidade */
const BRILHO = `#include <emissivemap_fragment>
totalEmissiveRadiance += favLuz;
#ifdef USE_ENVMAP
if ( favVidro > 0.02 ) {
	vec3 olho = normalize( vFavP - cameraPosition ), r = reflect( olho, normalize( vFavN + favDn ) );
	float f = 0.07 + 0.70 * pow( clamp( 1.0 - abs( dot( olho, vFavN ) ), 0.0, 1.0 ), 4.0 );
	vec3 refl = mix( vec3( 0.30, 0.29, 0.27 ), mix( vec3( 1.0, 0.98, 0.93 ), vec3( 0.42, 0.55, 0.78 ), smoothstep( 0.0, 0.45, r.y ) ), smoothstep( -0.04, 0.06, r.y ) );
	totalEmissiveRadiance += refl * ( f * favVidro * 2.4 * envMapIntensity );
}
#endif`;

/* o depth bias da peça rente, em unidades do z: 1,3e-6 são ~11 passos do buffer
   de 24 bits (8 cm a 100 m), como o polygonOffset da pista */
const RENTE = `#include <project_vertex>
gl_Position.z -= mod( bits, 2.0 ) * 1.3e-6 * gl_Position.w;`;

/* Chame DEPOIS do csmMat (o CSM instala o onBeforeCompile dele) e dentro de
   `noSeed`. Devolve os uniforms que mudam com a hora. */
export function peleDaFavela(THREE, mat, { pilha, atlas, luz }) {
  const u = {
    uSolo: { value: ruidoDoSolo(THREE) }, uPeles: { value: pilha }, uAtlas: { value: atlas }, uLuzes: { value: luz.tex },
    uLuzO: { value: luz.origem }, uLuzE: { value: luz.escala }, uFundo: { value: FUNDO.map(c => new THREE.Vector3(...c)) }, uCimento: { value: new THREE.Color(CIMENTO) },
    uNoite: { value: 0 }, uTempo: { value: 0 },
  };
  const doCsm = mat.onBeforeCompile;
  mat.onBeforeCompile = function (sh, r) {
    doCsm.call(this, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aPele; uniform float uTempo; ${VARY}`)
      .replace('#include <begin_vertex>', VERTICE)
      .replace('#include <project_vertex>', RENTE);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${VARY} uniform sampler2D uSolo; uniform highp sampler2DArray uPeles; uniform sampler2D uAtlas; uniform sampler2D uLuzes; uniform vec3 uLuzO; uniform vec3 uCimento; uniform vec2 uLuzE; uniform vec3 uFundo[ 16 ]; uniform float uNoite; uniform float uTempo;`)
      .replace('#include <color_fragment>', COR)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif ( favMetal > 0.5 ) { metalnessFactor = 0.95; roughnessFactor = 0.32; } else if ( favRug > 0.5 ) roughnessFactor = 0.3;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( normal + ( viewMatrix * vec4( favDn, 0.0 ) ).xyz );')
      .replace('#include <emissivemap_fragment>', BRILHO);
  };
  const chave = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${chave()}|favela`;
  mat.uniforms = u;   // é onde js/prewarm.js e js/xr/multiview.js acham as texturas: sem isto subiam todas no primeiro quadro com o morro à vista
  mat.needsUpdate = true;
  return u;
}
