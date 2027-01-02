//# allFunctionsCalledOnLoad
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

/* A IRRADIÂNCIA DO DOMO EM 9 NÚMEROS. O fosco (parede, chão, árvore, pano) só
   usa do ambiente a média em volta da normal, e essa média é um polinômio de 2º
   grau da direção (Ramamoorthi & Hanrahan 2001). O three a busca numa textura
   de cubo desdobrado, com troca de face e filtro à mão, em TODO pixel do jogo:
   17–18 % do quadro da cidade. A soma abaixo é a MESMA cor do FRAG, integrada
   uma vez no boot; test/luz-fosca.test.js compara com a textura, em pixel. */
export function irradianciaDoCeu(sol, ganho = 2.6) {
  const L = Math.hypot(sol.x, sol.y, sol.z), sx = sol.x / L, sy = sol.y / L, sz = sol.z / L;
  const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const ALTO = [0.50, 0.60, 0.78], HORIZ = [1.04, 1.01, 0.95], CHAO = [0.36, 0.33, 0.23], SOL = [1.0, 0.82, 0.58];
  // base real de ordem 2 e o peso do cosseno em cada banda (π, 2π/3, π/4)
  const base = (x, y, z) => [0.282095, 0.488603 * x, 0.488603 * y, 0.488603 * z, 1.092548 * x * y, 1.092548 * y * z,
    0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)];
  const COS = [Math.PI, 2.094395, 2.094395, 2.094395, 0.785398, 0.785398, 0.785398, 0.785398, 0.785398];
  const sh = COS.map(() => [0, 0, 0]);
  // o domo só depende da altura: em x e z a integral dele se anula
  const NY = 180;
  for (let i = 0; i < NY; i++) {
    const y = -1 + (2 * i + 1) / NY, dw = (2 / NY) * 2 * Math.PI, zz = (1 - y * y) / 2;   // média de x² e de z² no anel
    const h = Math.max(0, y), k = 1 - (1 - h) ** 3, b = suave(0, 0.25, -y), m = suave(-0.02, 0.02, y);
    const B = [0.282095, 0, 0.488603 * y, 0, 0, 0, 0.315392 * (3 * zz - 1), 0, 0.546274 * (zz - y * y)];
    for (let c = 0; c < 3; c++) {
      const ceu = HORIZ[c] + (ALTO[c] - HORIZ[c]) * k, baixo = HORIZ[c] * 0.55 * (1 - b) + CHAO[c] * b;
      for (let q = 0; q < 9; q++) sh[q][c] += (baixo + (ceu - baixo) * m) * ganho * dw * B[q];
    }
  }
  // o clarão do sol, 9·cos⁶⁰, é redondo em volta do sol: integral fechada por banda
  const T = 2 * Math.PI * 9, banda = [T / 61, T / 62, T * (1.5 / 63 - 0.5 / 61)], Bs = base(sx, sy, sz);
  for (let q = 0; q < 9; q++) for (let c = 0; c < 3; c++) sh[q][c] += SOL[c] * ganho * banda[q === 0 ? 0 : q < 4 ? 1 : 2] * Bs[q];
  // já com a base e o cosseno dentro: 1, x, y, z, xy, yz, 3zz-1, xz, xx-yy
  const N = [0.282095, 0.488603, 0.488603, 0.488603, 1.092548, 1.092548, 0.315392, 1.092548, 0.546274];
  return sh.map((v, q) => v.map(c => c * N[q] * COS[q]));
}

let doDomo = null;
/* os coeficientes do último domo gerado (null = ainda não há ambiente) */
export const irradianciaAtual = () => doDomo;

/* Chame dentro de `noSeed`: tudo aqui gasta números do sorteio nos UUIDs. */
export function ambienteDoCeu(THREE, renderer, sol, ganho = 2.6) {
  doDomo = irradianciaDoCeu(sol, ganho);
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
