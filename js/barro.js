//# allFunctionsCalledOnLoad
/* ================================================================
   O BARRO NO CARRO. Fora da pista o carro suja, mais depressa no molhado; atravessar
   o rio tira um pouco, e o LAVA-RÁPIDO do posto tira tudo e paga pelo que tirou.

   O desenho é do material dos carros, e do lote deles no headset (js/luzassada.js e
   js/lotecena.js chamam `comBarro`): nada de malha nem de textura nova. Os uniforms são
   um só para o jogo: dizem ONDE estão os carros sujos (o do jogador e os que ele largou),
   e o vértice que cai dentro da caixa de um deles sabe que é daquele carro. A lataria do
   vizinho não suja, e o painel visto de dentro também não: só a casca pega barro.
   ================================================================ */
export const BARRO = Object.freeze({
  CARROS: 3,
  ANDA_MS: 3, CHEIA_MS: 15,      // parado não suja; daqui para cima suja no ritmo cheio
  SECO_S: 50, MOLHADO_S: 18,     // s de terra até o máximo
  SECO_MAX: 0.7,                 // poeira seca não cobre tudo; barro, sim
  AGUA_S: 12, LAVA_S: 1.6, AVISA_M: 60, AVISA: 0.5,   // s para o rio, e para o lava-rápido, tirarem tudo
  PONTOS: 200, MINIMO: 0.15,     // o que a lavagem paga com o carro no máximo, e desde quanto vale
});
/* o pé do pneu no espaço do carro (medido nos três modelos: 0,53 a 0,57), e até onde o barro sobe no caminhão */
const PNEU = -0.56, ALTO = 2.4;
/* o que cada piso solta em cima do carro (os nomes são de js/pisos.js) */
const SUJA = Object.freeze({ terra: 1, areia: 0.8, cascalho: 0.5, grama: 0.7, rocha: 0.4 });

/* o barro do carro depois de `dt` s naquele piso. Puro */
export function sujar(tem, piso, vel, molhado, dt) {
  if (vel < BARRO.ANDA_MS) return tem;
  if (piso.nome === 'agua') return Math.max(0, tem - dt / BARRO.AGUA_S);
  const k = SUJA[piso.nome] || 0, max = BARRO.SECO_MAX + (1 - BARRO.SECO_MAX) * molhado;
  if (!k || tem >= max) return tem;
  return Math.min(max, tem + dt * k * Math.min(1, vel / BARRO.CHEIA_MS) / (BARRO.SECO_S + (BARRO.MOLHADO_S - BARRO.SECO_S) * molhado));
}
/* o que a lavagem paga, em dezenas */
export const pagaPor = tirou => (tirou < BARRO.MINIMO ? 0 : Math.round(BARRO.PONTOS * tirou / 10) * 10);

const N = BARRO.CARROS, lista = () => ({ value: Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, w: 0, toArray(a, o) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; a[o + 3] = this.w; } })) });
/* C: centro e quanto barro; F: a frente e meio comprimento; U: o alto e a altura; B: a cor e meia largura */
const uBarroC = lista(), uBarroF = lista(), uBarroU = lista(), uBarroB = lista();
export function comBarro(sh) {
  Object.assign(sh.uniforms, { uBarroC, uBarroF, uBarroU, uBarroB });
  const por = (onde, marca, texto) => { if (!sh[onde].includes(marca)) throw new Error('comBarro: sem ' + marca); sh[onde] = sh[onde].replace(marca, marka => marka + texto); };
  por('vertexShader', '#include <common>', `
uniform vec4 uBarroC[${N}]; uniform vec4 uBarroF[${N}]; uniform vec4 uBarroU[${N}]; uniform vec4 uBarroB[${N}]; varying vec4 vBarro; varying vec3 vBarroCor;`);
  por('vertexShader', '#include <project_vertex>', `
vBarro = vec4( 0.0 ); vBarroCor = vec3( 0.0 );
if ( uBarroC[ 0 ].w > 0.0 ) {
	vec4 barroP = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		barroP = batchingMatrix * barroP;
	#endif
	#ifdef USE_INSTANCING
		barroP = instanceMatrix * barroP;
	#endif
	barroP = modelMatrix * barroP;
	vec3 barroN = normalize( ( vec4( transformedNormal, 0.0 ) * viewMatrix ).xyz );
	for ( int i = 0; i < ${N}; i ++ ) {
		if ( uBarroC[ i ].w <= 0.0 ) break;
		vec3 d = barroP.xyz - uBarroC[ i ].xyz, f = uBarroF[ i ].xyz, u = uBarroU[ i ].xyz;
		vec3 q = vec3( dot( d, f ) / uBarroF[ i ].w, dot( d, u ) / uBarroU[ i ].w, dot( d, cross( f, u ) ) / uBarroB[ i ].w );
		if ( abs( q.x ) > 1.12 || abs( q.z ) > 1.2 || q.y < -0.2 || q.y > 1.1 ) continue;
		// a face que olha para dentro (porta, painel) não pega
		vBarro = vec4( q, uBarroC[ i ].w * smoothstep( -0.4, -0.15, dot( barroN, cross( f, u ) ) * q.z + dot( barroN, f ) * q.x ) ); vBarroCor = uBarroB[ i ].xyz;
	}
}`);
  por('fragmentShader', '#include <common>', `
varying vec4 vBarro; varying vec3 vBarroCor;
float barroGrao( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec4 h = vec4( 0.0, 57.0, 113.0, 170.0 ) + dot( i, vec3( 1.0, 57.0, 113.0 ) );
	vec4 a = fract( sin( h ) * 43758.5453 ), b = fract( sin( h + 1.0 ) * 43758.5453 ); vec4 m = mix( a, b, f.x ); return mix( mix( m.x, m.y, f.y ), mix( m.z, m.w, f.y ), f.z ); }`);
  /* roda e saia primeiro, teto por último; borrifo na borda da mancha. A casca é o que fica perto do lado de fora */
  const marca = sh.fragmentShader.includes('#include <metalnessmap_fragment>') ? '#include <metalnessmap_fragment>' : 'float metalnessFactor = vParteLuz.a;';
  por('fragmentShader', marca, `
if ( vBarro.w > 0.0 && gl_FrontFacing ) {
	float grao = 0.65 * barroGrao( vBarro.xyz * vec3( 9.0, 6.0, 5.0 ) ) + 0.35 * barroGrao( vBarro.xyz * vec3( 34.0, 24.0, 18.0 ) );
	float casca = smoothstep( 0.62, 0.86, max( abs( vBarro.x ), abs( vBarro.z ) ) );
	float barro = casca * 0.92 * smoothstep( 0.0, 0.22, vBarro.w * 1.15 - vBarro.y - ( grao - 0.42 ) * 0.9 );
	diffuseColor.rgb = mix( diffuseColor.rgb, vBarroCor * ( 0.75 + 0.5 * grao ), barro );
	roughnessFactor = mix( roughnessFactor, 0.95, barro ); metalnessFactor *= 1.0 - barro;
}`);
}

/* deps: { THREE, Car, state, lava (o ponto no mapa), dentro (p) (o carro está debaixo dos canos), molhado (), addScore, avisar, solo (), som () } */
export function criarBarro({ THREE, Car, state, lava = null, dentro = () => false, molhado = () => 0, addScore = () => {}, avisar = () => {}, solo = () => true, som = () => {} }) {
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), cor = new THREE.Color();
  let tirou = 0, avisou = false;
  const poe = (u, i, v, w) => Object.assign(u.value[i], { x: v.x, y: v.y, z: v.z, w });
  function desenhar(olho) {
    const sujos = Car.vehicles.filter(v => (v.barro || 0) > 0.01 && v.modelMetrics && !v.destruido);
    if (sujos.length > N) { const d = v => (v === Car.atual ? -1 : v.group.position.distanceToSquared(olho)); sujos.sort((a, b) => d(a) - d(b)); }
    for (let i = 0; i < N; i++) {
      const v = sujos[i]; if (!v) { uBarroC.value[i].w = 0; continue; }
      const g = v.group, m = v.modelMetrics; X.set(1, 0, 0).applyQuaternion(g.quaternion); Y.set(0, 1, 0).applyQuaternion(g.quaternion);
      poe(uBarroF, i, X, m.sizeX / 2); poe(uBarroU, i, Y, Math.min(ALTO, m.maxY + v.cfg.comDrop - PNEU)); poe(uBarroB, i, { x: v.barroCor.r, y: v.barroCor.g, z: v.barroCor.b }, m.sizeZ / 2);
      poe(uBarroC, i, X.copy(g.position).addScaledVector(Y, PNEU), v.barro);
    }
  }
  function update(dt, olho) {
    const v = Car.atual;
    if (state.driving && v && v.din && !v.destruido && !state.paused) {
      const T = v.din.tele, vel = Math.hypot(T.vf, T.vl), tem = v.barro || 0;
      if (tem > 0 && dentro(v.group.position)) {
        v.barro = Math.max(0, tem - dt / BARRO.LAVA_S); tirou += tem - v.barro;
        if (!v.barro) { const pts = solo() ? pagaPor(tirou) : 0; tirou = 0; if (pts) { addScore(pts); som(); avisar(`Carro limpo +${pts} pts`, 1800); } }
      } else {
        tirou = 0;
        if (!avisou && lava && tem > BARRO.AVISA && Math.hypot(v.group.position.x - lava.x, v.group.position.z - lava.z) < BARRO.AVISA_M) { avisou = true; avisar('Lava-rápido: passe por dentro e tire o barro', 2600); }
        if (T.chao >= 2) v.barro = sujar(tem, T.piso, vel, molhado(), dt);
        if (v.barro > tem) { cor.setHex(T.piso.cor).multiplyScalar(0.62 - 0.27 * molhado()); if (v.barroCor) v.barroCor.lerp(cor, Math.min(1, dt / 6)); else v.barroCor = cor.clone(); }
      }
    }
    for (const c of Car.vehicles) if (c.destruido) c.barro = 0;
    desenhar(olho);
  }
  function recomecar() { tirou = 0; avisou = false; for (const v of Car.vehicles) v.barro = 0; }
  return { update, recomecar };
}
