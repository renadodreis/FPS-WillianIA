//# allFunctionsCalledOnLoad
/* ================================================================
   NUVENS: O MESMO RUÍDO, LIDO DE UMA TEXTURA.

   O Sky do three desenha a nuvem com 10 oitavas de value noise por pixel, e
   cada oitava faz 4 hashes com `sin()`: 40 senos por pixel de céu. A conta é
   uma interpolação bilinear entre valores aleatórios de uma grade, e isso é
   literalmente o que uma textura com filtro linear faz. A grade vira uma
   textura de 256 × 256, e cada oitava, uma leitura.

   A repetição a cada 256 células só acontece nas oitavas finas junto do
   horizonte, onde a nuvem já se apaga.

   E A PILHA DE 5 OITAVAS TAMBÉM VEM PRONTA. O Sky lê a pilha duas vezes por
   pixel, em escalas diferentes: eram 10 leituras. A soma é sempre a mesma
   função do lugar, então fica assada numa segunda textura: 2 leituras. São 32
   células de largura (a 1° do horizonte a nuvem está a 36 células e apagada) e
   duas amostras por célula da oitava mais fina; perto do meio do céu as células
   são as mesmas de antes, então as nuvens são as mesmas.
   ================================================================ */
const LADO = 256;
const CELULAS = 32, AMOSTRAS = 32, PILHA = CELULAS * AMOSTRAS;
const LIDAS = /\bfbm\( (cloudUV \* (?:1000|2000)\.0(?: \+ 3\.7)?) \)/g;
const RUIDO = /float noise\( vec2 p \) \{[\s\S]*?return mix\( mix\( a, b, f\.x \), mix\( c, d, f\.x \), f\.y \);\s*\}/;

/* as 5 oitavas somadas, de -16 a 16 células, fechando na borda */
function pilhaPronta(grade) {
  const v = new Float32Array(PILHA * PILHA);
  for (let o = 0, amp = 0.5; o < 5; o++, amp *= 0.5) {
    const n = CELULAS << o, passo = n / PILHA, linhas = new Map();
    const dobra = c => ((c + n / 2) % n + n) % n - n / 2 & LADO - 1;
    const em = k => { const p = (k + 0.5) * passo - n / 2, c = Math.floor(p), f = p - c; return [dobra(c), dobra(c + 1), f * f * (3 - 2 * f)]; };
    const cols = Array.from({ length: PILHA }, (_, k) => em(k));
    // a linha da grade já interpolada na horizontal: serve às várias linhas da textura entre duas células
    const linha = c => {
      if (!linhas.has(c)) linhas.set(c, Float32Array.from(cols, ([d, e, f]) => amp * (grade[c * LADO + d] * (1 - f) + grade[c * LADO + e] * f)));
      return linhas.get(c);
    };
    for (let y = 0, i = 0; y < PILHA; y++) {
      const [c, d, f] = em(y), A = linha(c), B = linha(d), g = 1 - f;
      for (let x = 0; x < PILHA; x++, i++) v[i] += A[x] * g + B[x] * f;
    }
  }
  const r = new Uint8Array(v.length);
  for (let i = 0; i < v.length; i++) r[i] = v[i] + 0.5;
  return r;
}

/* Chame dentro de `noSeed`: a textura gasta números do sorteio no UUID. */
export function nuvensPorTextura(THREE, material) {
  if (!RUIDO.test(material.fragmentShader)) {
    console.warn('[céu] o ruído do Sky do three mudou: as nuvens seguem no cálculo por pixel');
    return null;
  }
  const dados = new Uint8Array(LADO * LADO);
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    dados[y * LADO + x] = Math.floor((s - Math.floor(s)) * 256);
  }
  const t = new THREE.DataTexture(dados, LADO, LADO, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  material.uniforms.uRuido = { value: t };
  material.fragmentShader = material.fragmentShader.replace(RUIDO, `uniform sampler2D uRuido;
		float noise( vec2 p ) {
			vec2 i = floor( p );
			vec2 f = fract( p );
			return texture2D( uRuido, ( i + f * f * ( 3.0 - 2.0 * f ) + 0.5 ) / ${LADO}.0 ).r;
		}`);
  if ((material.fragmentShader.match(LIDAS) || []).length !== 2) {
    console.warn('[céu] a nuvem do Sky do three mudou: segue somando as oitavas por pixel');
    return t;
  }
  const p = new THREE.DataTexture(pilhaPronta(dados), PILHA, PILHA, THREE.RedFormat);
  p.wrapS = p.wrapT = THREE.RepeatWrapping;
  p.magFilter = THREE.LinearFilter;
  p.minFilter = THREE.LinearMipmapLinearFilter;
  p.generateMipmaps = true;
  p.needsUpdate = true;
  material.uniforms.uPilha = { value: p };
  material.fragmentShader = material.fragmentShader
    .replace('float fbm(', `uniform sampler2D uPilha;
		float pilha( vec2 p ) { return texture2D( uPilha, p / ${CELULAS}.0 + 0.5 ).r; }
		float fbm(`)
    .replace(LIDAS, 'pilha( $1 )');
  return t;
}
