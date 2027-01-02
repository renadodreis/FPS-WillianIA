//# allFunctionsCalledOnLoad
/* ================================================================
   O FACHO DO FAROL NO CHÃO.
   O farol era o clarão da arma emprestado (js/car.js, `farol`): uma luz pontual a 4 m do
   para-choque, que clareava 4 m de pista. Quem dirigia a 80 km/h de noite só via os olhos de gato,
   e os carros do trânsito tinham o disco aceso e nenhuma luz na frente. Luz do three a mais muda a
   conta e recompila tudo; aqui o chão (pista, relevo e cidade, js/urbano.js) pergunta a
   até VIVOS fachos se está dentro deles: o de quem dirige e os dos carros acesos mais perto.
   Sem three, sem luz nova e sem comando a mais. De dia, e sem carro aceso, o laço nem começa.
   Desenhado no chão, o facho não sabe de parede: de frente para a lanchonete, metade dele ia para o
   relevo atrás dela. Cada um leva, por isso, até onde vai em LEQUE direções (`bate`, as paredes da bala),
   e a reta de cada direção só conta parede da largura de RENTE dos dois lados: um poste não apaga a pista.
   ================================================================ */
/* [z, altura, raio, x, x da seta] no meio da lanterna MODELADA, de frente e de trás (js/car.js e, no caminhão do evento,
   js/eventosdesenho.js). Os dois `x` são onde a lataria está ali, no eixo do carro, medidos na malha do modelo: modelo novo
   ou mexido pede medida nova, e test/carro-provisorio acusa. Achados por raio em cada partida, custavam 100 a 175 ms num
   quadro do menu (processador 4× mais lento); em pedaços, os carros levavam 6 s a mais para acender. */
export const LENTE = Object.freeze({
  'BUGGY': [[0.53, -0.11, 0.075, 1.671, 1.698], [0.53, -0.125, 0.065, -1.664, -1.733]],
  'ESPORTIVO GT': [[0.425, 0.12, 0.05, 1.614, 1.715], [0.45, 0.125, 0.05, -1.728, -1.754]],
  'CAMINHÃO MILITAR': [[0.48, 0.135, 0.075, 2.553, 2.454], [0.445, 0.25, 0.05, -1.91, -1.875]],
});

const VIVOS = 3;
/* ALCANCE: o farol baixo de verdade deixa ver de 40 a 60 m. ABRE: quanto o facho alarga por metro.
   LONGE_M: carro aceso além disso não ilumina chão que se veja; SOME_M antes dele o facho vai apagando (de uma vez, o
   asfalto acendia a 180 m). LEQUE: rad entre as 4 direções medidas. RENTE: m de cada lado da reta que a parede tem de cobrir */
export const FACHO = Object.freeze({ VIVOS, ALCANCE: 55, CHEIO_ATE: 10, LARGO: 1.2, ABRE: 0.2, FORCA: 2.4, LONGE_M: 180, SOME_M: 60, LEQUE: 0.18, RENTE: 0.7, FICA_M: 3 });
/* cada um: onde está (x, z) e para onde aponta (x, z), com o comprimento valendo a força; e até onde vai (m) em cada direção */
const vec4 = (v = 0) => ({ x: v, y: v, z: v, w: v, toArray(a, o) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; a[o + 3] = this.w; } });
const LIVRE = FACHO.ALCANCE + 2;
export const UNIFORMS_DO_FACHO = { uFacho: { value: Array.from({ length: VIVOS }, () => vec4()) }, uFachoAte: { value: Array.from({ length: VIVOS }, () => vec4(LIVRE)) } };
const f = n => n.toFixed(3);
export const GLSL_DO_FACHO = `
uniform vec4 uFacho[ ${VIVOS} ];
uniform vec4 uFachoAte[ ${VIVOS} ];
vec3 fachoEm( vec2 p ) {
	float soma = 0.0;
	for ( int i = 0; i < ${VIVOS}; i ++ ) {
		vec4 q = uFacho[ i ]; float k = length( q.zw );
		if ( k < 0.01 ) continue;
		vec2 d = p - q.xy, r = q.zw / k;
		float a = dot( d, r ), lat = d.y * r.x - d.x * r.y, l = lat / ( ${f(FACHO.LARGO)} + ${f(FACHO.ABRE)} * max( a, 0.0 ) );
		float cai = 1.0 - smoothstep( ${f(FACHO.CHEIO_ATE)}, ${f(FACHO.ALCANCE)}, a );
		// a parede: entre duas direções medidas, pelo inverso da distância (o canto da parede não acende meio leque)
		vec4 c = 1.0 / uFachoAte[ i ]; float t = clamp( atan( lat, a ) / ${f(FACHO.LEQUE)} + 1.5, 0.0, 3.0 );
		float ate = 1.0 / ( t < 1.0 ? mix( c.x, c.y, t ) : t < 2.0 ? mix( c.y, c.z, t - 1.0 ) : mix( c.z, c.w, t - 2.0 ) );
		soma += k * smoothstep( 0.0, 4.0, a ) * cai * cai * exp( - l * l ) * ( 1.0 - smoothstep( ate, ate + 1.0, length( d ) ) );
	}
	return vec3( 1.0, 0.9, 0.72 ) * soma;
}`;

/* até onde o facho que sai de (x, y, z) para (fx, fz) vai nas 4 direções do leque. `bate(x, y, z, dx, dz, max)`: m (no plano) até a
   primeira parede, ou Infinity. Vale a MAIS LONGE das três retas paralelas: parede é o que tapa as três */
const ANGULOS = [-1.5, -0.5, 0.5, 1.5].map(j => [Math.cos(j * FACHO.LEQUE), Math.sin(j * FACHO.LEQUE)]), CAMPOS = ['x', 'y', 'z', 'w'];
function medirAte(ate, bate, x, y, z, fx, fz) {
  ANGULOS.forEach(([c, s], j) => {
    const dx = c * fx - s * fz, dz = s * fx + c * fz;   // girado para o lado em que o shader conta o ângulo
    let m = 0;
    for (const o of [0, -FACHO.RENTE, FACHO.RENTE]) { m = Math.max(m, bate(x - dz * o, y, z + dx * o, dx, dz, FACHO.ALCANCE)); if (!(m < LIVRE)) break; }
    ate[CAMPOS[j]] = Math.max(0.5, Math.min(m, LIVRE));   // nunca 0: o shader divide por ele
  });
}

/* o quadro: `carros` (js/car.js) com `aceso` já decidido, `eu` primeiro, e os outros pela distância até o olho */
const _perto = [], _acesos = new Set(), meia = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function apontarFachos(carros, eu, noite, olho, bate = null) {
  _perto.length = 0;
  const longe = v => (v === eu || !olho ? 0 : Math.hypot(v.group.position.x - olho.x, v.group.position.z - olho.z));
  for (const v of carros) if (v.aceso && !v.destruido && (v.luzQuebrada & 3) !== 3 && longe(v) < FACHO.LONGE_M) _perto.push(v);
  /* quem já tem facho só o perde para quem está FICA_M mais perto: dois carros lado a lado, com a posição tremendo da
     rede, trocavam o último facho entre si quase 30 vezes por segundo */
  const peso = v => (v === eu ? -Infinity : longe(v)) - (_acesos.has(v) ? FACHO.FICA_M : 0);
  if (_perto.length > 1) _perto.sort((a, b) => peso(a) - peso(b));
  _acesos.clear(); for (let i = 0; i < Math.min(FACHO.VIVOS, _perto.length); i++) _acesos.add(_perto[i]);
  const ates = UNIFORMS_DO_FACHO.uFachoAte.value;
  UNIFORMS_DO_FACHO.uFacho.value.forEach((u, i) => {
    const v = _perto[i], ate = ates[i];
    if (!v) { u.x = u.y = u.z = u.w = 0; return; }
    const q = v.group.quaternion, p = v.group.position, m = v.cfg.half[0], some = 1 - meia(FACHO.LONGE_M - FACHO.SOME_M, FACHO.LONGE_M, longe(v));
    /* o farol quebrado (js/estrago.js, bit 1 o esquerdo, 2 o direito) não ilumina: com um só, metade, saindo dele */
    const esq = v.luzQuebrada & 1 ? 0 : 1, dir = v.luzQuebrada & 2 ? 0 : 1, lado = esq === dir ? 0 : (dir - esq) * LENTE[v.cfg.name][0][0];
    const x = 1 - 2 * (q.y * q.y + q.z * q.z), z = 2 * (q.x * q.z - q.w * q.y), n = Math.hypot(x, z) || 1, k = noite * FACHO.FORCA * some * (esq + dir) / 2 * Math.min(1, n * 2) / n;   // a frente é +x; de pé na traseira não ilumina o chão
    u.x = p.x + x / n * m - z / n * lado; u.y = p.z + z / n * m + x / n * lado; u.z = x * k; u.w = z * k;
    if (bate) medirAte(ate, bate, u.x, p.y, u.y, x / n, z / n);
    else ate.x = ate.y = ate.z = ate.w = LIVRE;
  });
}
