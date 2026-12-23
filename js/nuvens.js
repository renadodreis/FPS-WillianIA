/* ================================================================
   NUVENS: O MESMO RUÍDO, LIDO DE UMA TEXTURA.

   O Sky do three desenha a nuvem com 10 oitavas de value noise por pixel, e
   cada oitava faz 4 hashes com `sin()`: 40 senos por pixel de céu. A conta é
   uma interpolação bilinear entre valores aleatórios de uma grade, e isso é
   literalmente o que uma textura com filtro linear faz. A grade vira uma
   textura de 256 × 256, e cada oitava, uma leitura.

   A repetição a cada 256 células só acontece nas oitavas finas junto do
   horizonte, onde a nuvem já se apaga.
   ================================================================ */
const LADO = 256;
const RUIDO = /float noise\( vec2 p \) \{[\s\S]*?return mix\( mix\( a, b, f\.x \), mix\( c, d, f\.x \), f\.y \);\s*\}/;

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
  return t;
}
