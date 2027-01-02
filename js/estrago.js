//# allFunctionsCalledOnLoad
/* ================================================================
   O ESTRAGO NO CARRO. O carro levava tiro e batida e continuava com cara de novo: só a porcentagem no
   painel e a fumaça no fim. Aqui o que ele PERDEU DE VIDA aparece na lataria: risco e tinta raspada,
   furo de bala, amassado, vidro trincado, e farol e lanterna quebrados (que então apagam de verdade:
   o disco, o ponto de longe e o facho no chão daquele lado, js/car.js e js/facho.js).

   A conta é só da VIDA (`estragoDe`), e a vida do carro é do servidor e já chega a todos
   (`vehicleHp`, js/veiculos.js): todo mundo vê o mesmo estrago, sem pacote novo. Onde cai cada
   amassado e qual farol quebra saem do índice do carro na frota, a identidade dele no protocolo.
   Consertar (oficina, bomba), o guincho e o começo da partida devolvem a vida, e o estrago vai junto.
   A batida não mexe na vida (js/car.js, a `collide`: "vida de veículo é do servidor"), então não estraga.

   Como o barro (js/barro.js): nada de malha nem de textura nova. Os uniforms são um só para o jogo,
   entram no material dos carros e no lote do headset pela MESMA função (`doCarro`, js/luzassada.js),
   dizem ONDE estão os carros estragados, e o vértice que cai na caixa de um deles sabe de quem é.
   Só a casca: o painel e o que fica dentro da cabine não estragam. O amassado é só LUZ (a normal
   muda, o vértice não): a bala para nas caixas de js/veiculo-vida.js, e o desenho não sai delas.
   ================================================================ */
import { TIPOS } from './veiculo-vida.js';
import { LENTE } from './facho.js';
import { CONTORNO, VIDRO } from './carroprovisorio.js';

export const ESTRAGO = Object.freeze({
  CARROS: 4,                    // quantos carros estragados se desenham de uma vez (os mais perto do olho)
  MINIMO: 0.015,                // abaixo disto (um tiro de escopeta no caminhão tira 5 %) não há o que mostrar
  LUZ_DE: 0.32, LUZ_ATE: 0.85,  // cada farol e lanterna quebra num ponto desta faixa, sorteado pelo carro
  LONGE_M: 160,                 // a fumaça também para aqui (js/veiculos.js)
  VIDROS: 6,                    // cores de vidro por vértice (o RX-7 funde o vidro na carroceria; a silhueta também)
});

/* quanto do carro está estragado: 0 novo, 1 em chamas. Puro */
export function estragoDe(vida, vidaMax, estado = 'inteiro') {
  if (estado !== 'inteiro') return 1;
  if (!(vidaMax > 0) || !Number.isFinite(vida)) return 0;
  const d = 1 - Math.max(0, Math.min(vidaMax, vida)) / vidaMax;
  return d < ESTRAGO.MINIMO ? 0 : d;
}
/* o sorteio do carro `id` (o índice na frota) para a peça `j`, em [0, 1). Puro: a mesma conta em todas as telas */
export function sorteio(id, j) {
  let h = (Math.imul((Number(id) | 0) + 1, 0x9e3779b1) ^ Math.imul(j + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = (h ^ (h >>> 12)) >>> 0;
  return h / 4294967296;
}
/* as luzes quebradas, em bits: 1 farol esquerdo, 2 farol direito, 4 lanterna esquerda, 8 lanterna direita
   (direita é +Z do carro). Com mais estrago nunca desquebra. Puro */
export function luzesQuebradas(id, d) {
  let m = 0;
  for (let j = 0; j < 4; j++) if (d >= ESTRAGO.LUZ_DE + (ESTRAGO.LUZ_ATE - ESTRAGO.LUZ_DE) * sorteio(id, j)) m |= 1 << j;
  return m;
}
/* o farol do lado `lado` (-1 esquerdo, 1 direito) e a lanterna (`tras`) funcionam? */
export const acesa = (mascara, lado, tras = false) => !((mascara || 0) & (1 << ((tras ? 2 : 0) + (lado > 0 ? 1 : 0))));

const N = ESTRAGO.CARROS;
const vec4 = () => ({ x: 0, y: 0, z: 0, w: 0, toArray(a, o) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; a[o + 3] = this.w; } });
const lista = () => ({ value: Array.from({ length: N }, vec4) });
/* C: centro e quanto; F: a frente e o sorteio; U: o alto e as luzes quebradas; MIN e MAX: o casco da bala (e o lado de dentro da
   roda, e a meia largura da cabine); CAB: a cabine (x0, x1, y0, y1); LF e LT: farol e lanterna (x, y, z, raio); R: as rodas */
const U = { uEstC: lista(), uEstF: lista(), uEstU: lista(), uEstMin: lista(), uEstMax: lista(), uEstCab: lista(), uEstLF: lista(), uEstLT: lista(), uEstR: lista() };
const uEstVidroCor = { value: Array.from({ length: ESTRAGO.VIDROS }, () => ({ x: -1, y: -1, z: -1, toArray(a, o) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; } })) };
const vidros = new Set();
/* uma cor de vértice (linear) que é vidro. A silhueta entra já: o vidro dela é de vértice */
export function vidroDeVertice(r, g, b) {
  const k = [r, g, b].map(x => x.toFixed(4)).join();
  if (vidros.has(k) || vidros.size >= ESTRAGO.VIDROS) return;
  Object.assign(uEstVidroCor.value[vidros.size], { x: r, y: g, z: b }); vidros.add(k);
}
{ const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); vidroDeVertice(lin((VIDRO >> 16) / 255), lin((VIDRO >> 8 & 255) / 255), lin((VIDRO & 255) / 255)); }

const GLSL_COMUM = `
uniform vec4 uEstC[ ${N} ]; uniform vec4 uEstF[ ${N} ]; uniform vec4 uEstU[ ${N} ]; uniform vec4 uEstMin[ ${N} ]; uniform vec4 uEstMax[ ${N} ];
varying vec4 vEst;`;
const GLSL_FRAG = `
uniform vec4 uEstCab[ ${N} ]; uniform vec4 uEstLF[ ${N} ]; uniform vec4 uEstLT[ ${N} ]; uniform vec4 uEstR[ ${N} ];
uniform vec3 uEstVidroCor[ ${ESTRAGO.VIDROS} ]; uniform float uEstVidro;
float estH( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
vec2 estH2( vec2 p ) { vec3 q = fract( p.xyx * vec3( 0.1031, 0.1030, 0.0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.xx + q.yz ) * q.zy ); }
float estV( vec2 p ) { vec2 i = floor( p ), t = fract( p ); t = t * t * ( 3.0 - 2.0 * t );
	return mix( mix( estH( i ), estH( i + vec2( 1.0, 0.0 ) ), t.x ), mix( estH( i + vec2( 0.0, 1.0 ) ), estH( i + vec2( 1.0, 1.0 ) ), t.x ), t.y ); }
/* o relevo de um campo de altura (m) na normal, pela derivada na tela (a conta do bumpmap do three) */
vec3 estRelevo( vec3 sp, vec3 sn, vec2 dh, float fd ) {
	vec3 sx = dFdx( sp ), sy = dFdy( sp ), r1 = cross( sy, sn ), r2 = cross( sn, sx );
	float det = dot( sx, r1 ) * fd;
	return normalize( abs( det ) * sn - sign( det ) * ( dh.x * r1 + dh.y * r2 ) );
}
/* o furo mais perto em células de \`lado\` m: a distância (m), o sorteio dele e onde ele está */
vec4 estFuro( vec2 uv, vec2 so, float lado, float dens ) {
	vec2 g = floor( uv / lado ); vec4 m = vec4( 1e3, 0.0, 0.0, 0.0 );
	for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) {
		vec2 id = g + vec2( float( i ), float( j ) ), h = estH2( id + so );
		if ( estH( id.yx * 1.37 + so ) >= dens ) continue;
		vec2 o = ( id + 0.15 + 0.7 * h ) * lado; float r = length( uv - o );
		if ( r < m.x ) m = vec4( r, h.x, o );
	}
	return m;
}
/* os riscos: um segmento reto por célula, comprido no comprimento do carro. \`px\`: m por pixel. Mais fino que um pixel, o risco
   fica da largura do pixel e mais fraco na mesma conta: de longe a mancha riscada clareia, não pisca */
float estRiscos( vec2 uv, vec2 so, float dens, float px ) {
	vec2 cel = vec2( 0.55, 0.045 ), g = floor( uv / cel ); float m = 0.0;
	for ( int j = -2; j <= 2; j ++ ) for ( int i = -1; i <= 1; i ++ ) {
		vec2 id = g + vec2( float( i ), float( j ) ), h = estH2( id * 1.31 + so.yx );
		if ( h.x >= dens ) continue;
		float ang = ( estH( id + so ) - 0.5 ) * 0.25, meia = 0.08 + 0.36 * fract( h.y * 7.3 );
		vec2 dir = vec2( cos( ang ), sin( ang ) ), d = uv - ( id + vec2( 0.5, h.y ) ) * cel;
		float t = clamp( dot( d, dir ), - meia, meia ), r = length( d - dir * t );
		float w = 0.0014 * ( 1.0 - 0.75 * abs( t ) / meia ), aw = max( w, px );
		m = max( m, ( 1.0 - smoothstep( 0.5 * aw, aw, r ) ) * w / aw );
	}
	return m;
}
/* as duas células mais perto (Voronoi): a aresta entre elas é a trinca */
float estTrinca( vec2 uv, vec2 so ) {
	vec2 g = floor( uv ); float a = 9.0, b = 9.0;
	for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) {
		vec2 id = g + vec2( float( i ), float( j ) ); float r = length( uv - id - estH2( id + so ) );
		if ( r < a ) { b = a; a = r; } else if ( r < b ) b = r;
	}
	return b - a;
}`;

/* acrescenta o estrago ao shader de um MeshStandardMaterial. `vidro`: o material é vidro (o do buggy e o do caminhão
   são materiais próprios; o do RX-7 e o da silhueta são cor de vértice, \`vidroDeVertice\`), ou a expressão GLSL que diz se a
   PEÇA é vidro (o lote do headset, js/lotecena.js: um material para muitas peças). Falha alto, como o barro */
export function comEstrago(sh, vidro = false) {
  Object.assign(sh.uniforms, U, { uEstVidroCor, uEstVidro: { value: vidro === true ? 1 : 0 } });
  const por = (onde, marca, texto, antes = false) => { if (!sh[onde].includes(marca)) throw new Error('comEstrago: sem ' + marca); sh[onde] = sh[onde].replace(marca, m => (antes ? texto + m : m + texto)); };
  por('vertexShader', '#include <common>', GLSL_COMUM);
  por('vertexShader', '#include <project_vertex>', `
vEst = vec4( 0.0 );
if ( uEstC[ 0 ].w > 0.0 ) {
	vec4 estW = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		estW = batchingMatrix * estW;
	#endif
	#ifdef USE_INSTANCING
		estW = instanceMatrix * estW;
	#endif
	estW = modelMatrix * estW;
	for ( int i = 0; i < ${N}; i ++ ) {
		if ( uEstC[ i ].w <= 0.0 ) break;
		vec3 d = estW.xyz - uEstC[ i ].xyz, fr = uEstF[ i ].xyz, up = uEstU[ i ].xyz;
		vec3 p = vec3( dot( d, fr ), dot( d, up ), dot( d, cross( fr, up ) ) );
		if ( any( lessThan( p, uEstMin[ i ].xyz - 0.1 ) ) || any( greaterThan( p, uEstMax[ i ].xyz + 0.1 ) ) ) continue;   // o disco do farol fica 2 cm fora da lataria
		vEst = vec4( p, float( i ) + 1.0 );
	}
}`);
  por('fragmentShader', '#include <common>', GLSL_COMUM + GLSL_FRAG);
  /* depois da normal (o amassado é luz) e do barro (o risco corta a sujeira); antes da luz, que lê a cor */
  por('fragmentShader', '#include <normal_fragment_maps>', `
float estApaga = 0.0;
if ( vEst.w > 0.5 ) {
	int estI = int( vEst.w - 0.5 );
	float estD = uEstC[ estI ].w, semente = uEstF[ estI ].w;
	int mascara = int( uEstU[ estI ].w + 0.5 );
	vec3 fr = uEstF[ estI ].xyz, up = uEstU[ estI ].xyz, la = cross( fr, up ), p = vEst.xyz;
	vec3 mn = uEstMin[ estI ].xyz, mx = uEstMax[ estI ].xyz, c = 0.5 * ( mn + mx ), hl = 0.5 * ( mx - mn ), q = ( p - c ) / hl;
	vec3 nw = inverseTransformDirection( normal, viewMatrix ), nl = vec3( dot( nw, fr ), dot( nw, up ), dot( nw, la ) ), an = abs( nl );
	/* o plano da peça: o lado, a frente (ou a traseira) e o alto. O risco corre no comprimento do carro */
	vec2 uv = an.z >= max( an.x, an.y ) ? p.xy : an.x >= an.y ? vec2( p.z, p.y ) : p.xz;
	vec2 so = vec2( semente * 7.13, semente * 3.71 );
	/* AMASSADOS: bacias rasas em lugares sorteados pelo carro, uma a mais a cada 15 % de vida perdida */
	float alto = 0.0, bacia = 0.0, escala = clamp( hl.y / 0.5, 1.0, 1.6 );
	for ( int k = 0; k < 5; k ++ ) {
		float t = 0.1 + 0.15 * float( k );
		if ( estD < t ) break;
		vec3 r = vec3( estH( vec2( semente, float( k ) * 3.1 ) ), estH( vec2( float( k ) * 5.3, semente * 1.7 ) ), estH( vec2( semente * 2.3 + float( k ), 9.1 ) ) );
		vec3 qc = r.x < 0.62 ? vec3( mix( -0.75, 0.75, r.y ), mix( -0.35, 0.2, r.z ), r.x < 0.31 ? 1.0 : -1.0 )
			: vec3( r.x < 0.81 ? 1.0 : -1.0, mix( -0.5, 0.0, r.z ), mix( -0.6, 0.6, r.y ) );
		vec3 dc = p - ( c + hl * qc ); float raio = mix( 0.22, 0.4, r.z ) * escala;
		float kk = clamp( 1.0 - dot( dc, dc ) / ( raio * raio ), 0.0, 1.0 );
		alto -= mix( 0.02, 0.06, clamp( ( estD - t ) * 2.5, 0.0, 1.0 ) ) * kk * kk;
		bacia = max( bacia, kk );
	}
	alto += 0.0025 * bacia * ( estV( uv * 24.0 + so ) - 0.5 );
	vec3 estNormal = estRelevo( - vViewPosition, normal, vec2( dFdx( alto ), dFdy( alto ) ), faceDirection );
	/* RISCOS: finos, no comprimento, em manchas que crescem com o estrago. A largura nunca passa de um pixel: de longe,
	   a mancha riscada fica mais clara, não pisca */
	float px = length( fwidth( uv ) );   // a derivada fica fora dos ramos; riscos e lascas são contas da lataria, lá dentro
	/* a peça: vidro, farol ou lanterna, roda, a cabine por dentro */
	bool vidro = ${typeof vidro === 'string' ? `( ${vidro} )` : 'uEstVidro > 0.5'};
	#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
		for ( int k = 0; k < ${ESTRAGO.VIDROS}; k ++ ) if ( uEstVidroCor[ k ].x >= 0.0 && distance( vColor.rgb, uEstVidroCor[ k ] ) < 0.004 ) vidro = true;
	#endif
	float luz = 0.0;
	for ( int j = 0; j < 4; j ++ ) {
		vec4 L = j < 2 ? uEstLF[ estI ] : uEstLT[ estI ];
		/* a lente (o disco de js/car.js e a do modelo atrás dele), e só o que olha para a frente dela */
		vec3 e = ( p - vec3( L.x, L.y, ( j == 0 || j == 2 ? -1.0 : 1.0 ) * L.z ) ) / vec3( 0.1, L.w * 1.6, L.w * 1.6 );
		if ( dot( e, e ) < 1.0 && nl.x * ( j < 2 ? 1.0 : -1.0 ) > 0.3 ) luz = ( ( mascara >> j ) & 1 ) == 1 ? 1.0 : 0.5;
	}
	vec4 R = uEstR[ estI ], cab = uEstCab[ estI ];
	bool roda = ( abs( p.x - R.x ) < R.w || abs( p.x - R.y ) < R.w ) && p.y < R.z && abs( p.z ) > uEstMin[ estI ].w;
	bool dentro = p.x > cab.x && p.x < cab.y && p.y > cab.z && p.y < cab.w && abs( p.z ) < uEstMax[ estI ].w;
	/* a face que olha para fora, perto da casca (o lado, a frente e a traseira, o teto) */
	float fora = smoothstep( -0.35, -0.1, nl.x * q.x + nl.z * q.z + nl.y * max( q.y, 0.0 ) );
	float casca = fora * smoothstep( 0.5, 0.7, max( max( abs( q.x ), abs( q.z ) ), q.y ) );
	casca *= 1.0 - smoothstep( 0.5, 0.7, nl.y ) * ( 1.0 - smoothstep( -0.1, 0.05, q.y ) );   // o que olha para cima rente ao chão é assoalho e soleira
	if ( luz > 0.75 ) {
		/* QUEBRADA: apaga, fica o plástico escuro e a trinca */
		estApaga = 1.0;
		float tr = 1.0 - smoothstep( 0.0, 0.06, estTrinca( uv / 0.022, so ) );
		diffuseColor.rgb = mix( vec3( 0.02 ), vec3( 0.3 ), tr * 0.8 ); roughnessFactor = 0.35; metalnessFactor = 0.0;
	} else if ( vidro && luz == 0.0 ) {
		/* TRINCADO: a teia de cada tiro (furo branco, raios e anéis) e, com muito estrago, o vidro estilhaçado */
		vec4 fu = estFuro( uv, so, 0.3, 0.55 * smoothstep( 0.15, 0.9, estD ) );
		float teia = 0.0;
		if ( fu.x < 0.2 ) {
			vec2 dv = uv - fu.zw; float r = fu.x, raios = 7.0 + floor( fu.y * 5.0 );
			float arco = abs( fract( atan( dv.y, dv.x ) / 6.2832 * raios + fu.y * 3.0 ) - 0.5 ) * r * 6.2832 / raios;
			float w = 0.0007 + 0.0016 * ( 1.0 - r / 0.2 );
			teia = ( 1.0 - smoothstep( w, w * 2.0, arco ) ) * ( 1.0 - smoothstep( 0.08, 0.2, r ) );
			float anel = abs( fract( r / 0.034 + fu.y ) - 0.5 ) * 0.034;
			teia = max( teia, ( 1.0 - smoothstep( 0.0008, 0.0018, anel ) ) * step( estV( vec2( atan( dv.y, dv.x ) * 2.0, r * 30.0 ) + so ), 0.5 ) * ( 1.0 - smoothstep( 0.03, 0.09, r ) ) );
			teia = max( teia, 1.0 - smoothstep( 0.005, 0.016, r ) );
		}
		/* estilhaçado: o vidro fica leitoso, com a trinca em cacos por cima */
		float estilhaco = smoothstep( 0.0, 0.3, ( estD - 0.55 ) * 2.0 - estV( uv * 2.2 + so ) );
		if ( estilhaco > 0.0 ) teia = max( teia, estilhaco * max( 0.15, 1.0 - smoothstep( 0.0, 0.05, estTrinca( uv / 0.06, so ) ) ) );
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.72, 0.75, 0.76 ), teia * 0.9 );
		diffuseColor.a = max( diffuseColor.a, teia * 0.9 );
		roughnessFactor = mix( roughnessFactor, 0.6, teia ); metalnessFactor *= 1.0 - teia;
	} else if ( luz == 0.0 && !roda && !dentro && casca > 0.0 ) {
		float giro = ( estV( uv * 0.5 + so * 1.3 ) - 0.5 ) * 0.7, cg = cos( giro ), sg = sin( giro ), manchas = estV( uv * 0.8 + so );
		float risco = estRiscos( vec2( cg * uv.x + sg * uv.y, cg * uv.y - sg * uv.x ), so, 0.6 * smoothstep( 0.0, 0.2, manchas - ( 1.0 - 0.85 * estD ) ), px );
		/* TINTA RASPADA: placas de borda viva, cinza de fundo, nunca marrom de barro */
		float lascas = estV( uv * 14.0 + so * 2.0 ) * 0.6 + estV( uv * 38.0 + so ) * 0.4;
		float lasca = smoothstep( 0.0, 0.015, lascas - ( 1.03 - 0.25 * smoothstep( 0.3, 1.0, estD ) ) ) * step( 0.5, manchas );
		/* FUROS de bala: o buraco preto, o aro de metal e a tinta que saiu em volta */
		vec4 fu = estFuro( uv, so, 0.15, 0.32 * estD );
		float furo = 1.0 - smoothstep( 0.006, 0.009, fu.x ), aro = ( 1.0 - smoothstep( 0.011, 0.016, fu.x ) ) - furo;
		float fundo = max( lasca, 0.85 * ( 1.0 - smoothstep( 0.016, 0.03, fu.x ) ) );
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.16, 0.165, 0.17 ), fundo * casca );
		roughnessFactor = mix( roughnessFactor, 0.8, fundo * casca ); metalnessFactor *= 1.0 - fundo * casca;
		float brilho = max( risco, aro ) * casca;
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.66, 0.66, 0.64 ), brilho );
		roughnessFactor = mix( roughnessFactor, 0.32, brilho ); metalnessFactor = mix( metalnessFactor, 0.9, brilho );
		diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - 0.22 * bacia * bacia * casca ), vec3( 0.008 ), furo * casca );
		/* FULIGEM, com o carro perto do fogo (de 55 % de estrago para cima): preta e fosca, mais na frente, onde fica o motor.
		   É o que se lê a 30 m, junto do vidro estilhaçado e da fumaça */
		/* a mancha é grande: no plano da peça, a troca de plano na quina redonda (a do helicóptero) virava uma emenda reta. Uma
		   projeção só, que não depende da normal e não degenera em nenhuma das três faces */
		vec2 uvF = p.xy + 0.55 * p.z;
		float fuligem = smoothstep( 0.0, 0.2, estV( uvF * 1.3 + so * 0.7 ) * 0.7 + estV( uvF * 6.0 + so ) * 0.3 + 0.25 * max( q.x, 0.0 ) - ( 1.4 - 0.75 * smoothstep( 0.55, 1.0, estD ) ) ) * casca;
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012, 0.011, 0.01 ), fuligem * 0.92 );
		roughnessFactor = mix( roughnessFactor, 1.0, fuligem ); metalnessFactor *= 1.0 - fuligem;
		normal = normalize( mix( normal, estNormal, casca ) );
	}
}`);
  /* o farol quebrado não acende: o disco (js/car.js) e a lanterna do modelo */
  por('fragmentShader', '#include <emissivemap_fragment>', '\ntotalEmissiveRadiance *= 1.0 - estApaga;');
}

/* o número de sorteio de um veículo: o índice na frota para os carros; o helicóptero e os caminhões dos eventos têm id de texto
   ('heli', 'comboio0'...), e cada um sai com o seu. Puro */
export function numeroDe(id) {
  if (typeof id === 'number') return id;
  let h = 0x811c9dc5;
  for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return 1000 + h % 100000;
}

/* deps: { THREE, Car, Veiculos }. `update(olho)` a cada quadro: quem está estragado, e as luzes quebradas em `v.luzQuebrada`.
   Três famílias, a MESMA regra da vida: o carro da frota (o grupo dele), o helicóptero (`Heli.group`, sem roda, sem farol e sem
   cabine) e o caminhão dos eventos (a pose é a do js/eventos.js, `c.position` e `c.quaternion`, e a forma é a do
   caminhão da frota: é o mesmo GLB, js/eventosdesenho.js). Os caminhões são UMA InstancedMesh, e cada um estraga sozinho porque
   a vaga é a caixa dele no mundo: o vértice da instância cai só na sua. `recomecar()` depois de a vida voltar */
export function criarEstrago({ THREE, Car, Veiculos }) {
  const poe = (u, i, x, y, z, w) => { const q = U[u].value[i]; q.x = x; q.y = y; q.z = z; q.w = w; };   // sem objeto novo por quadro
  const _X = new THREE.Vector3(), _Y = new THREE.Vector3();
  const vivos = [];
  let caminhao = null;   // o cfg do caminhão da frota: a forma do caminhão dos eventos
  /* a pose, a forma e quem guarda o estrago de cada item; null: não se desenha estragado (o destroço, o que não é veículo) */
  function formaDe(it) {
    const v = it.ref;
    if (v && v.cfg && Car.vehicles.includes(v)) return v.destruido ? null : v.group;
    if (it.tipo === 'heli' || it.tipo === 'caminhao') return it.grupo || null;
    return null;
  }
  const visivel = (it, g) => (it.tipo === 'heli' || it.ref.cfg ? g.visible : g.on);
  /* quem guarda `estrago` e `luzQuebrada`: o carro, o Heli, e o caminhão do evento (o que o js/eventosdesenho.js lê) */
  const donoDe = (it, g) => (it.tipo === 'heli' || (it.ref && it.ref.cfg) ? it.ref : g);
  const porLonge = (a, b) => a._longe - b._longe;
  /* o que é fixo por modelo (as lentes, a cabine, o raio da roda): uma conta por modelo, não por quadro */
  const formas = new Map();
  function formaDoModelo(cfg) {
    let f = formas.get(cfg);
    if (!f) {
      const r = Array.isArray(cfg.wheelRVis) ? cfg.wheelRVis : [cfg.wheelRVis];
      f = { L: LENTE[cfg.name], cont: CONTORNO[cfg.name].find(c => c[5]), rr: Math.max(0, ...r) * 1.12 };
      formas.set(cfg, f);
    }
    return f;
  }
  function update(olho) {
    vivos.length = 0;
    if (!caminhao) { const c = Car.vehicles.find(v => v.cfg.name === 'CAMINHÃO MILITAR'); caminhao = c ? c.cfg : null; }
    for (const it of Veiculos.itens) {
      const g = formaDe(it);
      if (!g) { if (it.ref && it.ref.cfg) { it.ref.estrago = 0; it.ref.luzQuebrada = 0; } continue; }
      const dono = donoDe(it, g);
      if (it.tipo === 'caminhao' && !it.ref.cfg && !caminhao) continue;
      const d = estragoDe(it.vida, it.vidaMax, it.estado);
      dono.estrago = d; if (it._num === undefined) it._num = numeroDe(it.id);
      dono.luzQuebrada = d && it.tipo !== 'heli' ? luzesQuebradas(it._num, d) : 0;
      if (d <= 0 || !visivel(it, g)) continue;
      const p = g.position, longe = olho ? Math.hypot(p.x - olho.x, p.z - olho.z) : 0;
      if (longe > ESTRAGO.LONGE_M) continue;
      it._longe = it.ref === Car.atual ? -1 : longe;
      vivos.push(it);
    }
    if (vivos.length > N) vivos.sort(porLonge);
    for (let i = 0; i < N; i++) {
      const it = vivos[i];
      if (!it) { U.uEstC.value[i].w = 0; continue; }
      const g = formaDe(it), dono = donoDe(it, g), T = TIPOS[it.tipo], n = it._num;
      _X.set(1, 0, 0).applyQuaternion(g.quaternion); _Y.set(0, 1, 0).applyQuaternion(g.quaternion);
      poe('uEstC', i, g.position.x, g.position.y, g.position.z, dono.estrago);
      poe('uEstF', i, _X.x, _X.y, _X.z, (n * 0.6180339 % 1 + 1) % 1 * 97);
      poe('uEstU', i, _Y.x, _Y.y, _Y.z, dono.luzQuebrada);
      if (it.tipo === 'heli') {
        /* sem roda (raio zero), sem farol (as lentes longe de tudo) e sem cabine (vazia). As pás do rotor ficam dentro da caixa e
           não pegam estrago: medido, 0 pixel mudado nelas de cima, de lado e de baixo, então não há exclusão para elas */
        poe('uEstMin', i, T.casco.min[0], T.casco.min[1], T.casco.min[2], 0);
        poe('uEstMax', i, T.casco.max[0], T.casco.max[1], T.casco.max[2], 0);
        poe('uEstCab', i, 0, 0, 0, 0);
        poe('uEstLF', i, 1e3, 1e3, 0, 0.01); poe('uEstLT', i, 1e3, 1e3, 0, 0.01);
        poe('uEstR', i, 0, 0, 0, 0);
        continue;
      }
      const cfg = it.ref.cfg || caminhao, { L, cont, rr } = formaDoModelo(cfg), rodas = cfg.wheelsVis;
      poe('uEstMin', i, T.casco.min[0], T.casco.min[1], T.casco.min[2], Math.abs(rodas[0][2]) - cfg.wheelWVis / 2 - 0.03);
      /* a cabine por dentro: do assoalho ao pé do vidro, o painel e o pé do motorista até 0,55 m à frente dele, e de lado até
         a porta por dentro (a soleira de quem senta no RX-7 fica a 0,6 m do meio, a lataria a 0,73). O teto fica de fora */
      poe('uEstMax', i, T.casco.max[0], T.casco.max[1], T.casco.max[2], Math.min(T.casco.max[2] - 0.1, cont[4] + 0.12));
      poe('uEstCab', i, cont[0] - 0.1, cont[1] + 0.55, T.casco.min[1] - 0.1, cont[3] - 0.08);
      poe('uEstLF', i, L[0][3], L[0][1], L[0][0], L[0][2]); poe('uEstLT', i, L[1][3], L[1][1], L[1][0], L[1][2]);
      poe('uEstR', i, rodas[0][0], rodas[2][0], rodas[0][1] + (cfg.comDrop || 0) + rr, rr);
    }
  }
  /* o reinício da partida (JOGAR DE NOVO, VOLTAR AO MENU) devolve a vida, e o menu desenha o mundo sem o quadro do jogo chegar
     aqui: os uniforms se refazem na hora, da vida que ficou */
  const recomecar = () => update(null);
  return { update, recomecar, get desenhados() { return vivos.slice(0, N).map(it => it.id); } };
}
