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
import { GLSL_DO_FACHO, UNIFORMS_DO_FACHO, FACHO } from './facho.js';

/* A FAIXA REFLETIVA, DE NOITE. Com o farol baixo, quem está a pé na beira só se via até onde o facho clareia o chão: no
   celular, 15 pixels a 45 m, 9 a 60 m, 2 a 100 m. Na vida real é igual, e o que muda é o refletivo: "about 40 m with no
   retroreflectors, 96 m with torso stripes, 156 m with wrist and ankle stripes" (Luoma, Schumann e Traube, 1996, farol
   baixo; o número saiu do resumo, o texto inteiro não foi lido). O refletivo devolve a luz para quem a mandou: só acende
   no leque do farol (o mesmo de js/facho.js, até RETRO_M) e para quem está junto do farol (OBS, rad: o ângulo, visto de quem
   reflete, entre o farol e o olho: a câmera de quem dirige fica 9 m atrás do farol, quase na mesma reta, e visto do outro lado da
   pista, a 70 m, o ângulo acendia 3 pixels que a vida real não acende). São as duas faixas de um colete, no
   ponto do vulto (peito e cintura), da cor do farol: nada de luz nova, nem comando, nem programa a mais (é o mesmo material). */
export const VULTO = Object.freeze({ MIN: 7, CEDE: 1.6, ALTO: 1.75, LARGO: 0.36, DIA: 0.8, NOITE: 0.22, BEIRA: 9, N: 8, LONGE_M: 320,
  RETRO_M: 160, RETRO_DE: 0.6, OBS: [0.12, 0.26], RETRO: 1.4 });
const f3 = n => n.toFixed(3);

export function criarVultos({ THREE, scene, beira }) {
  const N = VULTO.N, geo = new THREE.BufferGeometry(), P = new Float32Array(N * 3), C = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    name: 'vultos', fog: true,   // opaco, com fundura: sem ela o que se desenha depois, mais longe, o cobria
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uEscala: { value: 400 }, uNoite: { value: 0 } }]),
    vertexShader: /* glsl */`
      attribute vec3 color; varying vec3 vCor; varying float vK, vRetro; uniform float uEscala, uNoite;
      #include <fog_pars_vertex>
      ${GLSL_DO_FACHO}
      /* o refletivo: no leque de cada farol, até RETRO_M, para quem olha de junto dele */
      float retroEm( vec2 p ) {
        float soma = 0.0; vec2 olho = normalize( cameraPosition.xz - p );
        for ( int i = 0; i < ${FACHO.VIVOS}; i ++ ) {
          vec4 q = uFacho[ i ]; float k = length( q.zw );
          if ( k < 0.01 ) continue;
          vec2 d = p - q.xy, r = q.zw / k;
          float a = dot( d, r ), l = ( d.y * r.x - d.x * r.y ) / ( ${f3(FACHO.LARGO)} + ${f3(FACHO.ABRE)} * max( a, 0.0 ) );
          float obs = dot( olho, normalize( q.xy - p ) );
          soma += k * smoothstep( 4.0, 12.0, a ) * ( 1.0 - smoothstep( ${f3(VULTO.RETRO_DE * VULTO.RETRO_M)}, ${f3(VULTO.RETRO_M)}, a ) ) * exp( - l * l )
            * smoothstep( ${f3(Math.cos(VULTO.OBS[1]))}, ${f3(Math.cos(VULTO.OBS[0]))}, obs );
        }
        return min( 2.0 * soma / ${f3(FACHO.FORCA)}, 1.0 );   // a metade do farol já acende a faixa inteira: refletivo é muito mais claro que pano
      }
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * mvPosition;
        float alto = ${VULTO.ALTO.toFixed(3)} * uEscala / max( - mvPosition.z, 1.0 );   // os pixels do corpo desenhado
        gl_PointSize = ${VULTO.MIN.toFixed(1)};
        vK = step( alto, ${(VULTO.MIN * VULTO.CEDE).toFixed(2)} );
        vec2 chao = ( modelMatrix * vec4( position, 1.0 ) ).xz;
        vec3 luz = vec3( mix( ${VULTO.DIA.toFixed(3)}, ${VULTO.NOITE.toFixed(3)}, uNoite ) ) + fachoEm( chao ) * uNoite;
        vCor = color * luz;
        vRetro = uNoite > 0.02 ? retroEm( chao ) : 0.0;   // a força do farol já leva a noite
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vCor; varying float vK, vRetro;
      #include <fog_pars_fragment>
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        if ( vK < 0.02 || abs( q.x ) > ${(VULTO.LARGO / 2).toFixed(3)} ) discard;
        vec3 cor = vCor * ( q.y > 0.05 ? 0.45 : 1.0 );   // da cintura para baixo, a calça
        float faixa = ( q.y > -0.36 && q.y < -0.21 ) || abs( q.y ) < 0.07 ? vRetro : 0.0;   // as duas do colete, no peito e na cintura: uma linha de pixel cada (no tornozelo, o mato da beira tapava)
        gl_FragColor = vec4( mix( cor, vec3( 1.0, 0.93, 0.78 ) * ${f3(VULTO.RETRO)}, faixa ), 1.0 );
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
