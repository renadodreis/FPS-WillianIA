/* ================================================================
   O FACHO DO FAROL NO CHÃO.
   O farol era o clarão da arma emprestado (js/car.js, `farol`): uma luz pontual a 4 m do
   para-choque, que clareava 4 m de pista. Quem dirigia a 80 km/h de noite só via os olhos de gato,
   e os carros do trânsito tinham o disco aceso e nenhuma luz na frente. Luz do three a mais muda a
   conta e recompila tudo; aqui o chão (pista, relevo e cidade, js/urbano.js) pergunta a
   até VIVOS fachos se está dentro deles: o de quem dirige e os dos carros acesos mais perto.
   Sem three, sem luz nova e sem comando a mais. De dia, e sem carro aceso, o laço nem começa.
   ================================================================ */
const VIVOS = 3;
/* ALCANCE: o farol baixo de verdade deixa ver de 40 a 60 m. ABRE: quanto o facho alarga por metro.
   LONGE_M: carro aceso além disso não ilumina chão que se veja */
export const FACHO = Object.freeze({ VIVOS, ALCANCE: 55, CHEIO_ATE: 10, LARGO: 1.2, ABRE: 0.2, FORCA: 2.4, LONGE_M: 180 });
/* cada um: onde está (x, z) e para onde aponta (x, z), com o comprimento valendo a força */
const vec4 = () => ({ x: 0, y: 0, z: 0, w: 0, toArray(a, o) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; a[o + 3] = this.w; } });
export const UNIFORMS_DO_FACHO = { uFacho: { value: Array.from({ length: VIVOS }, vec4) } };
const f = n => n.toFixed(3);
export const GLSL_DO_FACHO = `
uniform vec4 uFacho[ ${VIVOS} ];
vec3 fachoEm( vec2 p ) {
	float soma = 0.0;
	for ( int i = 0; i < ${VIVOS}; i ++ ) {
		vec4 q = uFacho[ i ]; float k = length( q.zw );
		if ( k < 0.01 ) continue;
		vec2 d = p - q.xy, r = q.zw / k;
		float a = dot( d, r ), l = ( d.y * r.x - d.x * r.y ) / ( ${f(FACHO.LARGO)} + ${f(FACHO.ABRE)} * max( a, 0.0 ) );
		float cai = 1.0 - smoothstep( ${f(FACHO.CHEIO_ATE)}, ${f(FACHO.ALCANCE)}, a );
		soma += k * smoothstep( 0.0, 4.0, a ) * cai * cai * exp( - l * l );
	}
	return vec3( 1.0, 0.9, 0.72 ) * soma;
}`;

/* o quadro: `carros` (js/car.js) com `aceso` já decidido, `eu` primeiro, e os outros pela distância até o olho */
const _perto = [];
export function apontarFachos(carros, eu, noite, olho) {
  _perto.length = 0;
  const longe = v => (v === eu || !olho ? 0 : Math.hypot(v.group.position.x - olho.x, v.group.position.z - olho.z));
  for (const v of carros) if (v.aceso && !v.destruido && longe(v) < FACHO.LONGE_M) _perto.push(v);
  if (_perto.length > 1) _perto.sort((a, b) => longe(a) - longe(b));
  UNIFORMS_DO_FACHO.uFacho.value.forEach((u, i) => {
    const v = _perto[i];
    if (!v) { u.x = u.y = u.z = u.w = 0; return; }
    const q = v.group.quaternion, p = v.group.position, m = v.cfg.half[0];
    const x = 1 - 2 * (q.y * q.y + q.z * q.z), z = 2 * (q.x * q.z - q.w * q.y), n = Math.hypot(x, z) || 1, k = noite * FACHO.FORCA * Math.min(1, n * 2) / n;   // a frente é +x; de pé na traseira não ilumina o chão
    u.x = p.x + x / n * m; u.y = p.z + z / n * m; u.z = x * k; u.w = z * k;
  });
}
