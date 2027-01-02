//# allFunctionsCalledOnLoad
/* ================================================================
   QUEM ESTÁ A PÉ NA BEIRA DA PISTA, VISTO DE LONGE NO CELULAR.
   Medido no celular deitado (844 × 390, resolução cheia), de dia: um pedestre na faixa tinha 13 pixels de
   altura a 43 m, 4 a 73 m e 2 a 102 m (a perna escura some no asfalto). Quem vem a 90 km/h tem 25 m/s: a
   70 m são menos de 3 s para ver, entender e desviar. É o defeito das tábuas do cavalete (js/eventosdesenho.js,
   DIA_PX) e da lanterna de 10 cm (js/lanternas.js): coisa fina de longe tem menos de um pixel.
   A saída é a mesma: um PONTO, com piso em pixel, só onde o corpo desenhado fica menor que o piso, e que some
   quando o corpo cresce (de perto nada muda). Não é luz: tem a cor da roupa, a luz do dia ou da noite, o facho
   do farol (js/facho.js) e a névoa, e a fundura testa contra o mundo (atrás do morro não aparece). De noite, além do
   facho, o vulto é tão escuro quanto o corpo: no asfalto escuro nenhum dos dois se vê, e fazê-lo brilhar seria inventar luz.
   Só quem está na beira (BEIRA m do eixo, `beira(c)`) entra: é quem o carro pode pegar. Um comando, e nenhum sem ninguém.
   Quem não é civil entra por `incluir(c, beira)`: o motorista que desce ARMADO é um soldado (js/confronto.js), com a camisa no
   corpo (`corpo.tinta`), e de dia, a 78 m, ele mudava 6 a 7 pixels na tela do celular enquanto o civil que desce do mesmo carro tinha o vulto.
   MIN: pixels de altura do vulto; ALTO: m do corpo na conta do pixel. CEDE: o vulto fica até o corpo ter CEDE·MIN pixels na
   conta, porque de longe a calça some no asfalto e o corpo aparece com 60 % da altura (a 65 m, 5 de 7,8). DIA e NOITE: a luz
   do vulto, de dia e de noite fora do facho (de noite o corpo desenhado tinha 0,22 da de dia, medido na mesma tela); N: vagas.
   ================================================================ */
import { GLSL_DO_FACHO, UNIFORMS_DO_FACHO } from './facho.js';

export const VULTO = Object.freeze({ MIN: 7, CEDE: 1.6, ALTO: 1.75, LARGO: 0.36, DIA: 0.8, NOITE: 0.22, BEIRA: 9, N: 8, LONGE_M: 320 });

export function criarVultos({ THREE, scene, beira }) {
  const N = VULTO.N, geo = new THREE.BufferGeometry(), P = new Float32Array(N * 3), C = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    name: 'vultos', fog: true,   // opaco, com fundura: sem ela o que se desenha depois, mais longe, o cobria
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uEscala: { value: 400 }, uNoite: { value: 0 } }]),
    vertexShader: /* glsl */`
      attribute vec3 color; varying vec3 vCor; varying float vK; uniform float uEscala, uNoite;
      #include <fog_pars_vertex>
      ${GLSL_DO_FACHO}
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * mvPosition;
        float alto = ${VULTO.ALTO.toFixed(3)} * uEscala / max( - mvPosition.z, 1.0 );   // os pixels do corpo desenhado
        gl_PointSize = ${VULTO.MIN.toFixed(1)};
        vK = step( alto, ${(VULTO.MIN * VULTO.CEDE).toFixed(2)} );
        vec3 luz = vec3( mix( ${VULTO.DIA.toFixed(3)}, ${VULTO.NOITE.toFixed(3)}, uNoite ) ) + fachoEm( ( modelMatrix * vec4( position, 1.0 ) ).xz ) * uNoite;
        vCor = color * luz;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vCor; varying float vK;
      #include <fog_pars_fragment>
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        if ( vK < 0.02 || abs( q.x ) > ${(VULTO.LARGO / 2).toFixed(3)} ) discard;
        gl_FragColor = vec4( vCor * ( q.y > 0.05 ? 0.45 : 1.0 ), 1.0 );   // da cintura para baixo, a calça
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  Object.assign(mat.uniforms, UNIFORMS_DO_FACHO);   // os mesmos objetos: o que js/car.js aponta vale aqui
  const o = new THREE.Points(geo, mat);
  o.name = 'vultos'; o.frustumCulled = false; o.visible = false;
  const _vp = new THREE.Vector4();
  o.onBeforeRender = (r, sc, cam) => { r.getCurrentViewport(_vp); mat.uniforms.uEscala.value = _vp.w * 0.5 * cam.projectionMatrix.elements[5]; };
  scene.add(o);
  const _c = new THREE.Color(), mais = [], maisBeira = [];
  let n = 0;
  function por(c, olho) {
    const p = c.group.position;
    if (Math.abs(p.x - olho.x) + Math.abs(p.z - olho.z) > VULTO.LONGE_M) return;
    const j = n++ * 3, s = c.group.scale.y;
    P[j] = p.x; P[j + 1] = p.y + (c.sentado ? 0.62 : 0.92) * s; P[j + 2] = p.z;   // o meio do corpo, em pé ou sentado
    if (c.L) _c.setHex(c.L.tinta); else if (c.corpo && c.corpo.tinta) _c.copy(c.corpo.tinta); else _c.setHex(c.tinta);
    C[j] = _c.r; C[j + 1] = _c.g; C[j + 2] = _c.b;
  }
  /* `gente`: quem pode aparecer ({ group, alive, L.tinta }); `olho`: de onde se vê */
  function update(gente, olho, noite) {
    n = 0;
    for (let i = 0; i < gente.length && n < N; i++) { const c = gente[i]; if (c.alive && c.group.visible && beira(c)) por(c, olho); }
    for (let i = 0; i < mais.length && n < N; i++) { const c = mais[i]; if (c.alive && c.group.visible && maisBeira[i](c)) por(c, olho); }
    o.visible = n > 0; geo.setDrawRange(0, n); mat.uniforms.uNoite.value = noite;
    if (n) for (const a of [geo.attributes.position, geo.attributes.color]) { a.needsUpdate = true; a.clearUpdateRanges(); a.addUpdateRange(0, n * 3); }
  }
  /* quem não é civil, com a regra dele de estar na beira: `c` = { group, alive, corpo.tinta } */
  function incluir(c, naBeira) { if (!mais.includes(c)) { mais.push(c); maisBeira.push(naBeira); } }
  return { o, update, incluir };
}
