//# allFunctionsCalledOnLoad
/* ================================================================
   LANTERNAS ACESAS, DE NOITE, VISTAS DE LONGE: as dos eventos da pista (js/eventosdesenho.js) e as de todo carro
   aceso (`farol`, js/car.js).
   DE NOITE O CAMINHÃO NÃO SE VIA. Lataria verde-oliva escura na pista escura, e nada aceso atrás:
   o facho do farol (js/facho.js) só clareia o chão, e quem perseguia a carga em fuga via o caminhão
   a 28–55 m (de dia, a 120). A lanterna desenhada tem 10 cm: a 100 m, menos de um pixel. Então cada
   lanterna é um PONTO, como os olhos de gato da pista (js/estradadesenho.js): tamanho em pixel com
   piso, só do lado para onde ela aponta, e some com a névoa e com o dia. Sem luz do three, um
   comando só, e nenhum quando nada está aceso. A luz do cavalete pisca como a de obra ("55 to 75
   flashes per minute", MUTCD 2009, 6F.83); apagada, fica com APAGADA da força, e um quadro qualquer não a
   perde (o piso é escolha nossa, sem lastro). TAM: m de lanterna na conta do pixel; MIN e MAX: pixels; FOLGA: m.
   O carro do trânsito tinha o mesmo defeito: de noite, a 60 m, só a lataria; o caminhão visto de trás a 160 m, 2 pixels
   (de dia, 27). O disco aceso na lataria (js/car.js) é a luz de perto; o ponto, a de longe.
   A DO CAVALETE PISCA TAMBÉM DE DIA (DIA: a força dela ao meio-dia). No celular (razão 1, 390 linhas, 75°) um pixel
   cobre 0,59 m a 150 m, e as tábuas de 0,26 m apareciam e sumiam conforme caíam no centro de uma linha: ao meio-dia a
   madeira sumia a 140, a 110 e a 90 m. É a luz de obra "Type B": "used to warn road users during both daylight and
   nighttime hours", "capable of being visible on a sunny day [...] from a distance of 1,000 feet" (MUTCD 2009, 6F.83).
   Acende de dia só onde a tábua tem menos de um pixel (js/eventosdesenho.js, DIA_PX), e as duas se alternam.
   Quem quer luz de dia passa a força no ponto (`por`) e fecha com 1; `fechar(noite)` continua sendo a de só de noite.
   O PISCA-ALERTA TAMBÉM ACENDE DE DIA. Carro ou caminhão parado na faixa, no celular deitado, só se distinguia a 60 a 100 m
   (gente, a 40): a 80 km/h sobra pouco para desviar. "O condutor utilizará o pisca-alerta [...] em imobilizações ou situações
   de emergência" (CTB, art. 40, V): as duas setas juntas, no ritmo delas (o relé é um só), e de dia o ponto dele aparece onde a lente (SETA_M) tem menos de um pixel (`forcaDoAlerta`): de perto
   o disco na lataria basta, e no headset ele não é um comando a mais onde já se vê o carro. A seta não tem ponto de dia: de
   longe, o que pisca laranja de dia é sempre alerta.
   ================================================================ */
import * as THREE from 'three';

export const LANTERNA = Object.freeze({ TAM: 0.34, MIN: 3, MAX: 26, PISCA_HZ: 1.05, APAGADA: 0.3, DIA: 1, N: 16, FOLGA: 2,
  TRAS: [1.6, 0.11, 0.05], FRENTE: [1.1, 0.99, 0.77], OBRA: [1.5, 0.82, 0.12], SETA: [1.6, 0.62, 0.05],
  SETA_S: 0.36, SETA_M: 0.13 });   // s aceso (e apagado) da seta e do alerta; m da lente da seta (o disco de js/car.js)
/* a fase da seta e do alerta no instante `t` (s de JOGO: com o relógio da parede, a bancada de 1 ms por quadro via a luz
   sempre na mesma fase, e pausado ela seguia piscando), a mesma de todo carro */
export const setaAcesa = t => t % (2 * LANTERNA.SETA_S) < LANTERNA.SETA_S;
/* a força do ponto do pisca-alerta a `d` m do olho: a da noite, e de dia a inteira onde a lente tem menos de um pixel.
   `escala`: pixels por metro a 1 m (o uEscala das lanternas) */
export const forcaDoAlerta = (noite, escala, d) => Math.max(noite, LANTERNA.SETA_M * escala / Math.max(d, 1) < 1 ? LANTERNA.DIA : 0);
const ATRIBUTOS = ['position', 'color', 'aRumo'], NEVOA = 425;
/* `folga`: m que a luz pode estar atrás de algo e ainda aparecer */
export function criarLanternas({ nome, N = LANTERNA.N, folga = LANTERNA.FOLGA }) {
  const geo = new THREE.BufferGeometry();
  for (const nome of ATRIBUTOS) geo.setAttribute(nome, new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    name: 'lanternas', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uNoite: { value: 0 }, uEscala: { value: 400 }, uLonge: { value: NEVOA }, uFolga: { value: folga } },
    vertexShader: /* glsl */`
      attribute vec3 color; attribute vec3 aRumo; varying vec3 vCor; uniform float uNoite, uEscala, uLonge, uFolga;
      void main() {
        vec4 v = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * v;
        float d = - v.z;
        /* sai da própria lataria (no evento, de trás da carga, que passa 2 m da traseira do último caminhão): a fundura é a de uFolga m mais perto do olho, na mesma reta. Um recuo fixo na fundura
           cresce com o quadrado da distância: a 110 m valia 30 m, e a lanterna aparecia através de morro e de casa */
        vec4 perto = projectionMatrix * vec4( v.xyz * ( 1.0 - uFolga / max( d, 1.0 ) ), 1.0 );
        gl_Position.z = perto.z / perto.w * gl_Position.w;
        gl_PointSize = clamp( ${LANTERNA.TAM.toFixed(3)} * uEscala / max( d, 1.0 ), ${LANTERNA.MIN.toFixed(1)}, ${LANTERNA.MAX.toFixed(1)} );
        vec3 ao = normalize( cameraPosition - ( modelMatrix * vec4( position, 1.0 ) ).xyz );
        float lado = dot( aRumo, aRumo ) < 0.25 ? 1.0 : smoothstep( -0.05, 0.3, dot( ao, aRumo ) );
        vCor = color * uNoite * lado * ( 1.0 - smoothstep( 0.72 * uLonge, uLonge, d ) ) * smoothstep( 0.5, 3.0, d );
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vCor;
      void main() {
        float r = length( gl_PointCoord - 0.5 ) * 2.0;
        gl_FragColor = vec4( vCor * ( 1.0 - smoothstep( 0.3, 1.0, r ) ), 1.0 );
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Points(geo, mat);
  o.name = nome; o.frustumCulled = false; o.renderOrder = 2; o.visible = false;
  /* o tamanho em pixel sai da vista que desenha (no headset, cada olho) */
  const _vp = new THREE.Vector4();
  o.onBeforeRender = (r, sc, cam) => { r.getCurrentViewport(_vp); mat.uniforms.uEscala.value = _vp.w * 0.5 * cam.projectionMatrix.elements[5]; if (sc.fog) mat.uniforms.uLonge.value = sc.fog.far; };
  let n = 0;
  const P = geo.attributes.position.array, C = geo.attributes.color.array, D = geo.attributes.aRumo.array;
  return {
    o,
    comecar() { n = 0; },
    /* uma lanterna em `p`, da cor `cor` vezes `k`, virada para (rx, ry, rz) (zero: para todo lado) */
    por(p, cor, k, rx = 0, ry = 0, rz = 0) {
      if (n >= N) return;
      const i = n++ * 3;
      P[i] = p.x; P[i + 1] = p.y; P[i + 2] = p.z; C[i] = cor[0] * k; C[i + 1] = cor[1] * k; C[i + 2] = cor[2] * k; D[i] = rx; D[i + 1] = ry; D[i + 2] = rz;
    },
    fechar(noite) {
      o.visible = n > 0 && noite > 0.02;
      geo.setDrawRange(0, n); mat.uniforms.uNoite.value = noite;
      if (o.visible) for (const k of ATRIBUTOS) { geo.attributes[k].needsUpdate = true; geo.attributes[k].clearUpdateRanges(); geo.attributes[k].addUpdateRange(0, n * 3); }
    },
  };
}
