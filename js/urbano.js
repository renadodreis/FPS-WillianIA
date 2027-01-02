//# allFunctionsCalledOnLoad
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
import { GLSL_DO_FACHO, UNIFORMS_DO_FACHO } from './facho.js';
import { ruidoDoSolo, LADO_RUIDO } from './solo.js';

/* uma telha de fachada: 3 vãos de 3 m por 2 andares de 3,4 m (o pé-direito da
   Torre Nexus, js/paredes.js) */
export const TELHA = { larg: 9, alt: 6.8, vaos: 3, andares: 2 };
// ponto da telha que é parede lisa: telhado e topo de muro leem só ele
export const UV_LISO = [0.002, 0.3];
/* as peles, uma camada da textura cada. `loja` é o térreo comercial: a fileira 0
   é a FRENTE (vitrine, porta, vitrine) e a 1, os lados (porta de enrolar,
   vitrine, parede com porta de serviço). `liso`, o térreo que se atravessa. */
export const PELE = Object.freeze({ concreto: 0, tijolo: 1, reboco: 2, vidro: 3, loja: 4, liso: 5 });
/* a camada viaja no próprio U, em múltiplos disto: inteiro, então não mexe no
   desenho (a telha se repete), e a malha segue sem atributo novo */
const SALTO = 64;

/* Pinta uma camada. `ret(estilo, x, y, w, h, vidro)`: retângulo em metros, do chão
   da telha para cima; `vidro` (0 a 1) é o que o shader trata como janela. */
const PINTA = {
  concreto(ret) {
    ret('#a8a49c', 0, 0, 9, 6.8);
    for (const y of [0, 3.4]) {
      ret('#bcb8af', 0, y, 9, 0.34); ret('#7d7a73', 0, y + 0.34, 9, 0.05); ret('#8a867f', 0, y + 3.32, 9, 0.08);
      for (const x of [0, 3, 6]) {
        ret('#949088', x - 0.02, y + 0.39, 0.04, 2.93);
        ret('#4a4f56', x + 0.42, y + 0.92, 2.16, 2.0);
        ret('#c4c0b7', x + 0.36, y + 0.82, 2.28, 0.1); ret('#77736c', x + 0.36, y + 0.74, 2.28, 0.08);
        for (const [q, w] of [[0.5, 0.96], [1.54, 0.96]]) { ret('#1c232b', x + q, y + 1.0, w, 1.84, 1); ret('#12171d', x + q, y + 2.6, w, 0.24, 1); }
      }
    }
  },
  tijolo(ret) {
    ret('#7d564d', 0, 0, 9, 6.8);                                   // junta escura
    const tons = ['#98655a', '#a26f61', '#8d5b51', '#a87b6b', '#865449'];
    for (let j = 0; j < 34; j++) for (let i = -1; i < 18; i++)
      ret(tons[(i * 7 + j * 13 + i * j * 3 + 700) % 5], i * 0.5 + (j % 2) * 0.25 + 0.02, j * 0.2 + 0.02, 0.46, 0.165);
    for (const y of [0, 3.4]) {
      ret('#cabda4', 0, y, 9, 0.22); ret('#5a3328', 0, y + 0.22, 9, 0.05);
      for (const x of [0, 3, 6]) for (const q of [0.42, 1.68]) {
        ret('#cabda4', x + q - 0.1, y + 2.72, 1.1, 0.24);           // verga clara
        ret('#d8ceb8', x + q - 0.1, y + 0.8, 1.1, 0.12); ret('#5a3328', x + q - 0.1, y + 0.72, 1.1, 0.08);
        ret('#e6e0d2', x + q, y + 0.92, 0.9, 1.8);                  // caixilho branco
        ret('#1b222a', x + q + 0.07, y + 0.99, 0.76, 1.1, 1); ret('#1b222a', x + q + 0.07, y + 2.15, 0.76, 0.5, 1);
      }
    }
  },
  reboco(ret) {
    ret('#cfc6b2', 0, 0, 9, 6.8);
    for (const y of [0, 3.4]) {
      ret('#e2dac8', 0, y, 9, 0.2); ret('#a59c88', 0, y + 0.2, 9, 0.04);
      for (const x of [0, 3, 6]) {
        ret('#e7e0cf', x + 0.4, y + 0.86, 1.4, 1.98);               // guarnição
        ret('#1c232b', x + 0.52, y + 0.98, 1.16, 1.74, 1);
        for (const q of [0.0, 1.8]) {                               // venezianas
          ret('#55705f', x + q + 0.02, y + 0.92, 0.38, 1.86);
          for (let k = 0; k < 9; k++) ret('#435a4c', x + q + 0.06, y + 1.0 + k * 0.2, 0.3, 0.07);
        }
        ret('#a59c88', x + 0.36, y + 0.78, 1.48, 0.08);
        ret('#b9b09c', x + 2.42, y + 0.2, 0.06, 3.2);               // calha
      }
    }
  },
  vidro(ret) {
    ret('#b4bec5', 0, 0, 9, 6.8);                                   // montante de alumínio
    for (const y of [0, 3.4]) for (const x of [0, 1.5, 3, 4.5, 6, 7.5]) {
      ret('#51606d', x + 0.04, y + 0.04, 1.42, 0.62);               // peitoril opaco
      ret('#212c37', x + 0.04, y + 0.72, 1.42, 2.62, 1);
    }
  },
  loja(ret) {
    ret('#b9b2a5', 0, 0, 9, 6.8);
    for (const y of [0, 3.4]) { ret('#4b4946', 0, y, 9, 0.34); ret('#8d877c', 0, y + 2.72, 9, 0.05); }
    // vitrine: moldura, fundo claro e o que está à venda
    const vitrine = (x, y, fundo, itens) => {
      ret('#2b2d30', x + 0.14, y + 0.34, 2.72, 2.32);
      ret(fundo, x + 0.22, y + 0.42, 2.56, 2.16, 0.5);
      ret('#5b4a37', x + 0.22, y + 0.42, 2.56, 0.16, 0.5);
      for (const [cor, a, b, w, h] of itens) ret(cor, x + a, y + b, w, h, 0.5);
      ret('#2b2d30', x + 1.47, y + 0.42, 0.06, 2.16);
    };
    // busto de costura num pé fino, sem cabeça nem perna: na vitrine nada pode parecer gente
    const manequim = (a, c) => [[c, a, 1.2, 0.34, 0.42], [c, a + 0.04, 1.05, 0.26, 0.15], ['#7a766e', a + 0.155, 0.62, 0.03, 0.43], ['#7a766e', a + 0.06, 0.58, 0.22, 0.04]];
    const prateleira = (y0, cores) => [['#6b5846', 0.3, y0 - 0.05, 1.1, 0.05], ...cores.map((c, i) => [c, 0.34 + i * 0.21, y0, 0.16, 0.2 + (i * 7 % 3) * 0.06])];
    vitrine(0, 0, '#d9c49a', [...manequim(0.42, '#b23a35'), ...manequim(0.95, '#2f6d8c'), ...manequim(1.72, '#e0a83a'), ...manequim(2.25, '#4d7a4a')]);
    vitrine(6, 0, '#cdd6d2', [...prateleira(0.95, ['#c8452f', '#e3b23c', '#3a7f5a', '#3b5f9a', '#c8452f']), ...prateleira(1.45, ['#e3b23c', '#7c3f86', '#c8452f', '#3a7f5a', '#e3b23c']),
      ...prateleira(1.95, ['#3b5f9a', '#c8452f', '#e3b23c', '#7c3f86', '#3a7f5a']), ['#8a5a34', 1.65, 0.58, 1.0, 0.72], ['#e8dcc0', 1.7, 1.3, 0.9, 0.16], ['#d06a3a', 1.8, 1.46, 0.3, 0.24], ['#d9a441', 2.2, 1.46, 0.34, 0.2]]);
    // porta de vidro de duas folhas
    ret('#2b2d30', 3.42, 0, 2.16, 2.66);
    for (const x of [3.52, 4.55]) { ret('#a98f63', x, 0.1, 0.93, 2.1, 0.55); ret('#7b6442', x, 0.1, 0.93, 0.5, 0.55); ret('#b8a57c', x, 2.28, 0.93, 0.3, 0.55); }
    ret('#d5d9dc', 4.36, 0.9, 0.05, 0.5); ret('#d5d9dc', 4.6, 0.9, 0.05, 0.5);
    ret('#f2efe6', 3.72, 1.45, 0.46, 0.22);                         // "aberto"
    // fileira 1: porta de enrolar
    ret('#3a3d41', 0.22, 3.4, 2.56, 2.7); ret('#7d8388', 0.3, 3.44, 2.4, 2.34);
    for (let k = 0; k < 23; k++) ret('#969ca1', 0.3, 3.46 + k * 0.1, 2.4, 0.055);
    ret('#5b6166', 0.22, 5.8, 2.56, 0.3); ret('#3f6f9a', 0.62, 4.1, 0.7, 0.42); ret('#c9513f', 1.2, 4.32, 0.9, 0.3); ret('#e0c14a', 0.9, 4.55, 0.42, 0.34);
    vitrine(3, 3.4, '#d6cdb4', [...prateleira(1.0, ['#7a4a28', '#c98b45', '#7a4a28', '#d9b06a', '#c98b45']), ...prateleira(1.6, ['#c98b45', '#d9b06a', '#7a4a28', '#c98b45', '#d9b06a']), ...manequim(1.8, '#6d4a7a'), ...manequim(2.25, '#3c5a4a')]);
    ret('#41564b', 6.4, 3.4, 1.0, 2.15); ret('#35473e', 6.5, 3.6, 0.8, 0.8); ret('#35473e', 6.5, 4.5, 0.8, 0.9); ret('#c9ccce', 7.22, 4.35, 0.08, 0.2);
    ret('#8f959a', 7.7, 4.5, 0.5, 0.75); ret('#767c81', 7.76, 4.56, 0.38, 0.6);   // relógio de luz
    ret('#d8d2c0', 8.35, 4.45, 0.42, 0.62); ret('#b3423a', 8.39, 4.75, 0.34, 0.26); // cartaz
  },
  liso(ret) {
    ret('#b7b3aa', 0, 0, 9, 6.8);
    for (let k = 1; k < 12; k++) ret('#98948b', 0, k * 0.6, 9, 0.035);
    for (let k = 0; k < 12; k++) for (let i = 0; i < 5; i++) ret('#a29e95', i * 1.8 + (k % 2) * 0.9, k * 0.6, 0.03, 0.6);
    ret('#55524d', 0, 0, 9, 0.85); ret('#6c6963', 0, 0.85, 9, 0.07);
  },
};

/* As telhas: cor no RGB e, no alfa, o que é VIDRO. A luz acesa não é pintada: o
   shader sorteia janela por janela, senão a noite repetia o mesmo desenho a
   cada 9 m. */
export function telhasDeFachada(THREE) {
  const W = 512, H = 384, mx = W / TELHA.larg, my = H / TELHA.alt, nomes = Object.keys(PELE);
  const d = new Uint8Array(W * H * 4 * nomes.length);
  for (const nome of nomes) {
    const cor = document.createElement('canvas'); cor.width = W; cor.height = H;
    const masc = document.createElement('canvas'); masc.width = W; masc.height = H;
    const a = cor.getContext('2d', { willReadFrequently: true }), b = masc.getContext('2d', { willReadFrequently: true });
    PINTA[nome]((estilo, x, y, w, h, vidro = 0) => {
      const c = Math.round(vidro * 255);
      a.fillStyle = estilo; b.fillStyle = `rgb(${c},${c},${c})`;
      for (const q of [a, b]) q.fillRect(x * mx, H - (y + h) * my, w * mx, h * my);
    });
    const px = a.getImageData(0, 0, W, H).data, mk = b.getImageData(0, 0, W, H).data, base = PELE[nome] * W * H * 4;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, j = base + ((H - 1 - y) * W + x) * 4;    // a textura começa embaixo
      d[j] = px[i]; d[j + 1] = px[i + 1]; d[j + 2] = px[i + 2]; d[j + 3] = mk[i];
    }
  }
  const t = new THREE.DataArrayTexture(d, W, H, nomes.length);
  t.format = THREE.RGBAFormat;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
/* o `map` do material só liga o UV no shader (quem se lê é a pilha de telhas) */
export function mapaVazio(THREE) {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}

/* UV de uma caixa urbana JÁ no lugar: em metros de verdade, alinhada ao chão e
   ao eixo (ox, oz) do prédio, para o andar da janela ser o andar da laje e a
   parede cortada em duas pela porta seguir o mesmo ritmo. `frente` (N, S, E, O)
   é a face que ganha a fileira 0 da telha; as outras ficam com a 1 (só a loja). */
export function uvDeFachada(g, ox, oz, gy, pele = 'concreto', frente = null) {
  const c = PELE[pele] * SALTO, F = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] }[frente];
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
  for (let i = 0; i < U.count; i++) {
    if (Math.abs(N.getY(i)) > 0.5) { U.setXY(i, UV_LISO[0], UV_LISO[1]); continue; }   // topo: sempre a laje de concreto
    const ao = Math.abs(N.getX(i)) > 0.5 ? P.getZ(i) - oz : P.getX(i) - ox;
    const lado = F && N.getX(i) * F[0] + N.getZ(i) * F[1] < 0.5 ? 0.5 : 0;
    U.setXY(i, ao / TELHA.larg + 0.5 + c, (P.getY(i) - gy) / TELHA.alt + lado);
  }
}

const VARY = 'varying vec3 vUrb; varying vec3 vUrbN;';
/* o piso da quadra segue o relevo e não a cota da rua: quem é piso vem marcado no U */
export const U_PISO = 9;
/* ... e quem é folha: nem piso nem parede */
export const U_FOLHA = 17;
const L = `${LADO_RUIDO}.0`;

/* RUA E CONCRETO. Quem é o quê sai da altura, da face e do tom da peça. */
const RUA = `
if ( vPiso > 1.5 ) {
	diffuseColor.rgb *= ( 0.55 + 0.9 * texture2D( uSolo, ( vUrb.xz + vUrb.yy ) * ( 9.0 / ${L} ) ).r ) * ( 0.75 + 0.35 * vUrbN.y );
} else {
	float grao = texture2D( uSolo, ( abs( vUrbN.y ) > 0.5 ? vUrb.xz : vec2( vUrb.x + vUrb.z, vUrb.y ) ) * ( 23.0 / ${L} ) ).r;
	float tom = max( diffuseColor.r, diffuseColor.b );
	if ( vUrbN.y > 0.5 ) {
		float mancha = texture2D( uSolo, vUrb.zx * ( 0.55 / ${L} ) + 0.21 ).r;
		bool noChao = vPiso > 0.5 || vUrb.y < uChao + 0.3;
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
float vidro = 0.0, camada = 0.0;
vec3 telha = vec3( 1.0 );
#ifdef USE_MAP
	camada = floor( vMapUv.x / ${SALTO}.0 + 0.5 );
	vec4 lida = texture( uTelhas, vec3( vMapUv, camada ) );
	telha = lida.rgb;
	vidro = lida.a;
	// a tinta do prédio é da parede: não colore vidro nem o que está na vitrine
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0 ), step( 0.02, vidro ) ) * telha;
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
	// a vitrine (camada 4) acende quase sempre, e acende o que está nela
	totalEmissiveRadiance *= camada == ${PELE.loja}.0 ? ( s < 0.8 ? telha * vec3( 1.5, 1.25, 0.9 ) : vec3( 0.0 ) ) : morna * ( s < 0.4 ? vidro : 0.0 );
	vec3 olho = normalize( vUrb - cameraPosition ), r = reflect( olho, vUrbN );
	float f = 0.10 + 0.75 * pow( 1.0 - abs( dot( olho, vUrbN ) ), 4.0 );
	vec3 refl = mix( vec3( 0.30, 0.29, 0.27 ), mix( vec3( 1.0, 0.98, 0.93 ), vec3( 0.42, 0.55, 0.78 ), smoothstep( 0.0, 0.45, r.y ) ), smoothstep( -0.04, 0.06, r.y ) );
	#ifdef USE_ENVMAP
		totalEmissiveRadiance += refl * ( f * vidro * ( 0.7 + 0.5 * s2 ) * 2.6 * envMapIntensity );
	#endif
} else totalEmissiveRadiance = vec3( 0.0 );`;

/* A LUZ DOS POSTES E DAS VITRINES, pintada: um mapa de quanta luz chega em cada
   ponto do chão da cidade e das entradas (160 m, 0,6 m por ponto). O asfalto da avenida à
   noite era preto. `quanto()` diz de 0 a 1 o quão noite é. */
const LADO_MANCHA = 256, MANCHA_M = 160, FORCA_MANCHA = 2.8;
/* UMA luz para os quatro materiais (fachada, acabamento, relevo e estrada). Relevo e estrada
   nascem antes da cidade: levam estes uniforms vazios em `mat.uniforms`, e o manchasDeLuz os
   preenche antes do menu, que é quando o aquecimento acha a textura neles. */
let noite = () => 0;
const LUZ_DA_RUA = { uMancha: { value: null }, uCentro: { value: { x: 0, y: 0 } }, uNoite: { get value() { return noite() * FORCA_MANCHA; } }, ...UNIFORMS_DO_FACHO };
export function manchasDeLuz(THREE, { cx, cz, lotes, acabamento, lojas = [] }, quanto) {
  const n = LADO_MANCHA, soma = new Float32Array(n * n * 3), passo = MANCHA_M / n;
  const acende = (raio, x0, x1, z0, z1, [r, g, b], luz) => {
    const i0 = Math.max(0, Math.floor((x0 - raio) / passo + n / 2)), i1 = Math.min(n - 1, Math.ceil((x1 + raio) / passo + n / 2));
    const j0 = Math.max(0, Math.floor((z0 - raio) / passo + n / 2)), j1 = Math.min(n - 1, Math.ceil((z1 + raio) / passo + n / 2));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = (i + 0.5 - n / 2) * passo, z = (j + 0.5 - n / 2) * passo, k = (j * n + i) * 3;
      const v = luz(Math.hypot(x - Math.min(x1, Math.max(x0, x)), z - Math.min(z1, Math.max(z0, z))), x, z);
      soma[k] += r * v; soma[k + 1] += g * v; soma[k + 2] += b * v;
    }
  };
  // poste: lâmpada a 5,6 m, a conta do cosseno, e zero a 12 m
  for (const p of acabamento.postes) {
    const x = p.foco.x - cx, z = p.foco.z - cz;
    acende(12, x, x, z, z, [1, 0.74, 0.42], d => (1 + (d / 5.6) ** 2) ** -2 * Math.max(0, 1 - (d / 12) ** 2));
  }
  // vitrine: uma faixa na frente da loja (as quatro mobiliadas, js/mobilia-cidade.js, também)
  const mobiliadas = new Set(lojas.map(l => l.idx));
  for (const { lot, idx, bx, bz, d } of lotes) {
    if (lot.terreo !== 'loja' && !mobiliadas.has(idx)) continue;
    const [nx, nz] = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] }[lot.face], x = bx - cx + nx * lot.w / 2, z = bz - cz + nz * d / 2;
    const u = (nx ? d : lot.w) / 2 - 1;
    acende(5, x - (nz ? u : 0), x + (nz ? u : 0), z - (nx ? u : 0), z + (nx ? u : 0), [0.8, 0.66, 0.42],
      (r, px, pz) => ((px - x) * nx + (pz - z) * nz > -0.6 ? 0.8 * Math.max(0, 1 - r / 5) ** 2 : 0));
  }
  // a Torre (18 × 18 no centro): o saguão é de vidro nos quatro lados e fica aceso; sem isto a praça era preta ao pé dele
  acende(15, -9, 9, -9, 9, [0.92, 0.76, 0.5], (r, x, z) => (Math.max(Math.abs(x), Math.abs(z)) > 8.6 ? 1.15 * Math.max(0, 1 - r / 15) ** 2 : 0));
  const px = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.min(255, Math.round(soma[i * 3 + c] * 200)); px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  LUZ_DA_RUA.uMancha.value = t; LUZ_DA_RUA.uCentro.value = new THREE.Vector2(cx, cz); noite = quanto;
  return LUZ_DA_RUA;
}
const DECL_MANCHA = 'uniform sampler2D uMancha; uniform vec2 uCentro; uniform float uNoite;' + GLSL_DO_FACHO;
const chega = xz => `texture2D( uMancha, ( ${xz} - uCentro ) / ${MANCHA_M}.0 + 0.5 ).rgb`;
/* o que o chão devolve além da cor dele: visto de raspão, o asfalto brilha debaixo do
   poste. Só com a cor (2 %), a avenida ficava a 8 de 255 ao lado da calçada a 72. */
const RASANTE = '0.05';
/* a mesma luz no chão que não é da cidade e chega até ela: a estrada (js/estradadesenho.js)
   e o relevo (game.js). Chame com o material pronto (depois do onBeforeCompile dele).
   `xz` = varying da posição no mundo */
export function manchaNoChao(mat, xz) {
  Object.assign(mat.uniforms || (mat.uniforms = {}), LUZ_DA_RUA);
  const antes = mat.onBeforeCompile, chave = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = function (sh, r) {
    antes.call(this, sh, r);
    Object.assign(sh.uniforms, LUZ_DA_RUA);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${DECL_MANCHA}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if ( uNoite > 0.01 && all( lessThan( abs( ${xz} - uCentro ), vec2( ${MANCHA_M / 2}.0 ) ) ) ) totalEmissiveRadiance += ( diffuseColor.rgb + ${RASANTE} ) * ${chega(xz)} * uNoite;
if ( uNoite > 0.01 ) totalEmissiveRadiance += ( diffuseColor.rgb + ${RASANTE} ) * fachoEm( ${xz} );   // e a do farol`);
  };
  mat.customProgramCacheKey = () => `${chave()}|mancha`;
  mat.needsUpdate = true;
  return mat;
}
/* a parede recebe o que chega ao chão um palmo à frente dela, e menos com a altura */
const MANCHA = `
if ( uNoite > 0.01 ) {
	float alto = vUrb.y - uChao;
	if ( alto < 4.0 ) totalEmissiveRadiance += ( diffuseColor.rgb + ${RASANTE} * step( 0.5, vUrbN.y ) ) * fachoEm( vUrb.xz ) * ( 1.0 - smoothstep( 1.0, 4.0, alto ) );
	if ( alto < 5.4 ) {
		vec3 chega = ${chega('vUrb.xz + vUrbN.xz * 0.7')};
		totalEmissiveRadiance += ( diffuseColor.rgb + ${RASANTE} * step( 0.5, vUrbN.y ) ) * chega * ( uNoite * ( vUrbN.y > 0.5 ? 1.0 : 0.6 * smoothstep( -0.2, 0.0, vUrbN.y + 0.1 ) ) * ( 1.0 - smoothstep( 3.2, 5.4, alto ) ) );
	}
}`;

/* Chame DEPOIS do csmMat (o CSM instala o onBeforeCompile dele) e dentro de
   `noSeed`. `gy` é a cota da rua. */
export function peleUrbana(THREE, mat, { gy, fachada = false }) {
  const u = mat.uniforms = { uSolo: { value: ruidoDoSolo(THREE) }, uChao: { value: gy }, ...LUZ_DA_RUA };   // em `uniforms`, o aquecimento do menu acha as texturas
  if (fachada) u.uTelhas = { value: telhasDeFachada(THREE) };
  const doCsm = mat.onBeforeCompile;
  mat.onBeforeCompile = function (sh, r) {
    doCsm.call(this, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VARY}${fachada ? '' : ' varying float vPiso;'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvUrb = position; vUrbN = normal;${fachada ? '' : ` vPiso = step( ${U_PISO - 1}.0, uv.x ) + step( ${U_FOLHA - 1}.0, uv.x );`}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${VARY} uniform sampler2D uSolo; uniform float uChao; ${DECL_MANCHA} ${fachada ? 'uniform highp sampler2DArray uTelhas;' : 'varying float vPiso;'}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fachada ? PAREDE : RUA}`);
    if (fachada) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '');
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', (fachada ? VIDRO : '') + MANCHA);
  };
  const chave = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => `${chave()}|urbano${fachada ? 'F' : 'R'}`;
  mat.needsUpdate = true;
  return mat;
}
