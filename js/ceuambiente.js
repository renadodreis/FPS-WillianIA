/* ================================================================
   A LUZ AMBIENTE VEM DO CÉU, não de uma sala.

   O ambiente era o `RoomEnvironment` do three: um estúdio fechado, com paredes
   cinza e lâmpadas de teto. Todo metal, vidro e pele do jogo refletia essa
   sala no meio do campo, e a sombra recebia o mesmo cinza de todos os lados —
   é o aspecto "de plástico". Aqui é um domo: azulado em cima, claro no
   horizonte, a cor do chão embaixo e o clarão largo do sol do lado dele.

   O azul é MENOR que o do céu desenhado, de propósito: com a cor dele o
   asfalto na sombra saía azul-marinho e a grama, esmeralda.

   Gerado UMA vez, no boot: refazer por hora do dia custaria um engasgo no
   headset, e a intensidade já acompanha o dia (js/env.js).
   ================================================================ */
const VERT = `varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;
const FRAG = `varying vec3 vDir;
uniform vec3 uSol; uniform float uGanho;
void main() {
	vec3 d = normalize( vDir );
	vec3 alto = vec3( 0.50, 0.60, 0.78 ), horizonte = vec3( 1.04, 1.01, 0.95 ), chao = vec3( 0.36, 0.33, 0.23 );
	float h = clamp( d.y, 0.0, 1.0 );
	vec3 ceu = mix( horizonte, alto, 1.0 - pow( 1.0 - h, 3.0 ) );
	// o chão perto do horizonte pega a névoa; debaixo dos pés é só terra e grama
	vec3 baixo = mix( horizonte * 0.55, chao, smoothstep( 0.0, 0.25, -d.y ) );
	vec3 c = mix( baixo, ceu, smoothstep( -0.02, 0.02, d.y ) );
	c += vec3( 1.0, 0.82, 0.58 ) * ( 9.0 * pow( max( dot( d, uSol ), 0.0 ), 60.0 ) );
	gl_FragColor = vec4( c * uGanho, 1.0 );
}`;

/* Chame dentro de `noSeed`: tudo aqui gasta números do sorteio nos UUIDs. */
export function ambienteDoCeu(THREE, renderer, sol, ganho = 2.6) {
  const cena = new THREE.Scene();
  const domo = new THREE.Mesh(
    new THREE.SphereGeometry(10, 48, 24),
    new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, toneMapped: false,
      uniforms: { uSol: { value: sol.clone().normalize() }, uGanho: { value: ganho } },
    }));
  cena.add(domo);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const textura = pmrem.fromScene(cena).texture;
  pmrem.dispose();
  domo.geometry.dispose(); domo.material.dispose();
  return textura;
}
