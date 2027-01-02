//# allFunctionsCalledOnLoad
/* ================================================================
   A LUZ DAS LÂMPADAS DAS PARADAS, ASSADA NO VÉRTICE (`aLuz`).
   A lâmpada do teto (js/paradas.js, `luz`) brilhava e não iluminava:
   de noite o pátio do posto, a loja e a bomba eram pretos. Luz do three
   custa um programa novo em cada material quando a conta muda, e textura
   de chão não alcança parede nem bomba. Aqui cada vértice guarda quanto
   recebe (uma vez, na montagem), e o material soma isso conforme a noite.
   Sem luz, sem textura e sem comando a mais.
   ================================================================ */
import { comBarro } from './barro.js';
import { comEstrago } from './estrago.js';
/* ALCANCE: raio no chão da lâmpada do posto, a 4,7 m; a mais baixa alcança menos.
   REBATE: o que chega em quem está de lado para a lâmpada (teto, lado da bomba); de costas (a parede
   da loja, por fora), nada.
   RASANTE: o que o chão devolve além da cor dele (a conta do js/urbano.js). */
const LUZ = { ALCANCE: 13, REBATE: 0.1, FORCA: 2.6, RASANTE: 0.05, FACE_M: 1.6 };

function porLugar(THREE, lampadas) {
  const c = new THREE.Color(), L = lampadas.map(q => {
    c.setHex(q.cor);
    return { x: q.x, y: q.y - q.h / 2, z: q.z, a: q.w / 2, b: q.d / 2, r: LUZ.ALCANCE * Math.min(1, q.w * q.d / 4 + 0.7), cor: [c.r, c.g, c.b] };
  });
  // por lugar: quase todo vértice do mundo está longe de todas
  const lugares = [];
  for (const l of L) {
    let g = lugares.find(q => Math.hypot(q.x - l.x, q.z - l.z) < 45);
    if (!g) lugares.push(g = { x: l.x, z: l.z, lampadas: [] });
    g.lampadas.push(l);
  }
  return { L, lugares };
}
/* `lampadas`: as caixas `luzes` das paradas (centro, tamanho e cor), que olham para baixo */
export function criarLuzAssada(THREE, lampadas) {
  const { L, lugares } = porLugar(THREE, lampadas);
  const soma = [0, 0, 0], alto = 45 + LUZ.ALCANCE;
  function em(x, y, z, nx, ny, nz) {
    soma[0] = soma[1] = soma[2] = 0;
    for (const g of lugares) {
      if (Math.abs(g.x - x) > alto || Math.abs(g.z - z) > alto) continue;
      for (const l of g.lampadas) {
        const px = Math.max(l.x - l.a, Math.min(l.x + l.a, x)) - x, pz = Math.max(l.z - l.b, Math.min(l.z + l.b, z)) - z, py = l.y - y;
        const d2 = px * px + pz * pz + py * py;
        if (d2 > l.r * l.r || py < -0.5) continue;                  // a lâmpada olha para baixo
        const d = Math.sqrt(d2) || 1e-3, corte = (1 - d2 / (l.r * l.r)) ** 2;
        const lado = (px * nx + py * ny + pz * nz) / d, frente = Math.max(0, lado), desce = Math.max(0, py / d);
        const v = corte * (LUZ.REBATE * Math.max(0, Math.min(1, 1 + 2 * lado)) + frente * (0.35 + 0.65 * desce) * Math.min(1, 14 / (d2 + 4)));
        for (let k = 0; k < 3; k++) soma[k] += l.cor[k] * v;
      }
    }
    return soma;
  }
  return {
    em,
    perto: (x, z, folga) => L.some(l => Math.hypot(l.x - x, l.z - z) < l.r + folga),
    /* em quantas partes cortar uma face de `m` metros: só no vértice, o meio de um piso grande ficava preto */
    partes: m => Math.max(1, Math.min(12, Math.ceil(m / LUZ.FACE_M))),
    /* grava `aLuz` na geometria; (dx, dy, dz) leva a posição dela ao mundo */
    assar(geo, dx = 0, dy = 0, dz = 0) {
      const p = geo.attributes.position, n = geo.attributes.normal, t = new Uint8Array(p.count * 4);
      for (let i = 0; i < p.count; i++) {
        const v = em(p.getX(i) + dx, p.getY(i) + dy, p.getZ(i) + dz, n.getX(i), n.getY(i), n.getZ(i));
        for (let k = 0; k < 3; k++) t[i * 4 + k] = Math.min(255, Math.round(v[k] * 160));
      }
      geo.setAttribute('aLuz', new THREE.BufferAttribute(t, 4, true));
      return geo;
    },
  };
}

/* o material soma a luz assada. Chame depois do csmMat e dos outros `onBeforeCompile` */
export function receberLuzAssada(mat, scene, rasante = LUZ.RASANTE) {
  const antes = mat.onBeforeCompile, chave = mat.customProgramCacheKey.bind(mat);
  const uLuzNoite = { get value() { return (scene.userData.noite || 0) * LUZ.FORCA; } };
  mat.onBeforeCompile = function (sh, r) {
    antes.call(this, sh, r);
    sh.uniforms.uLuzNoite = uLuzNoite;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLuz; varying vec3 vLuz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLuz = aLuz.rgb;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLuz; uniform float uLuzNoite;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ( diffuseColor.rgb + ${rasante.toFixed(3)} ) * vLuz * uLuzNoite;`);
  };
  mat.customProgramCacheKey = () => `${chave()}|assada${rasante}`;
  return mat;
}

/* ---------------- quem se mexe: carro e gente ----------------
   A luz deles não se assa. O vértice pergunta às lâmpadas do lugar mais perto da câmera (no máximo
   `VIVAS`), com a MESMA conta do `em`: quem para no pátio fica na luz do pátio. Os uniforms são um só
   para o jogo; de dia, e longe das paradas, `uLampK` é zero e o vértice nem entra no laço. */
const VIVAS = 6;
const vec4s = () => ({ value: Array.from({ length: VIVAS }, () => ({ x: 0, y: 0, z: 0, w: 0, toArray(a, o) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; a[o + 3] = this.w; } })) });
const uLampP = vec4s(), uLampT = vec4s(), uLampC = vec4s(), uLampK = { value: 0 };
export function criarLampadasVivas(THREE, scene, lampadas) {
  const { lugares } = porLugar(THREE, lampadas);
  let atual = null;
  return {
    LONGE_M: 170,
    get lugar() { return atual; },
    /* (x, z): a câmera */
    update(x, z) {
      let g = null, m = this.LONGE_M;
      for (const q of lugares) { const d = Math.hypot(q.x - x, q.z - z); if (d < m) { m = d; g = q; } }
      uLampK.value = g ? (scene.userData.noite || 0) * LUZ.FORCA : 0;
      if (!g || g === atual) return;
      atual = g;
      for (let i = 0; i < VIVAS; i++) {
        const l = g.lampadas[i];
        Object.assign(uLampP.value[i], l ? { x: l.x, y: l.y, z: l.z, w: l.r } : { w: 0 });
        if (!l) continue;
        Object.assign(uLampT.value[i], { x: l.a, y: l.b }); Object.assign(uLampC.value[i], { x: l.cor[0], y: l.cor[1], z: l.cor[2] });
      }
    },
  };
}
/* acrescenta a luz ao shader de um MeshStandardMaterial. Quem tem `onBeforeCompile` próprio chama isto no fim dele */
export function comLampadas(sh) {
  Object.assign(sh.uniforms, { uLampP, uLampT, uLampC, uLampK });
  /* falha alto: o corpo das pessoas troca o trecho do brilho próprio, e a luz sumia calada */
  const por = (onde, marca, texto) => { if (!sh[onde].includes(marca)) throw new Error('comLampadas: sem ' + marca); sh[onde] = sh[onde].replace(marca, marca + texto); };
  por('vertexShader', '#include <common>', `
uniform vec4 uLampP[${VIVAS}]; uniform vec4 uLampT[${VIVAS}]; uniform vec4 uLampC[${VIVAS}]; uniform float uLampK; varying vec3 vLamp;`);
  por('vertexShader', '#include <project_vertex>', `
vLamp = vec3( 0.0 );
if ( uLampK > 0.0 ) {
	vec4 lampP = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		lampP = batchingMatrix * lampP;
	#endif
	#ifdef USE_INSTANCING
		lampP = instanceMatrix * lampP;
	#endif
	lampP = modelMatrix * lampP;
	vec3 lampN = normalize( ( vec4( transformedNormal, 0.0 ) * viewMatrix ).xyz );
	for ( int i = 0; i < ${VIVAS}; i ++ ) {
		vec4 L = uLampP[ i ];
		if ( L.w <= 0.0 ) break;
		vec3 v = vec3( clamp( lampP.x, L.x - uLampT[ i ].x, L.x + uLampT[ i ].x ), L.y, clamp( lampP.z, L.z - uLampT[ i ].y, L.z + uLampT[ i ].y ) ) - lampP.xyz;
		float d2 = dot( v, v );
		if ( d2 > L.w * L.w || v.y < -0.5 ) continue;
		float d = max( sqrt( d2 ), 0.001 ), corte = 1.0 - d2 / ( L.w * L.w ), lado = dot( v, lampN ) / d;
		vLamp += uLampC[ i ].rgb * corte * corte * ( ${LUZ.REBATE.toFixed(3)} * clamp( 1.0 + 2.0 * lado, 0.0, 1.0 ) + max( lado, 0.0 ) * ( 0.35 + 0.65 * max( v.y / d, 0.0 ) ) * min( 1.0, 14.0 / ( d2 + 4.0 ) ) );
	}
	vLamp *= uLampK * ${(160 / 255).toFixed(4)};
}`);
  por('fragmentShader', '#include <common>', '\nvarying vec3 vLamp;');
  por('fragmentShader', '#include <lights_physical_fragment>', `\ntotalEmissiveRadiance += ( diffuseColor.rgb + ${LUZ.RASANTE.toFixed(3)} ) * vLamp;`);
}
/* material de fábrica (o dos carros, do GLB): a luz das paradas, o barro (js/barro.js) e o estrago (js/estrago.js). A marca diz
   ao lote do headset (js/lotecena.js) que ele continua sendo o de fábrica: o material do lote recebe os mesmos três, pela mesma
   função. O three chama isto como método do material (`this`): o vidro é um uniform dele, e o programa é um só. O material do
   lote é um para muitas peças, e nele o vidro é da PEÇA (`vidroDaPeca`: a textura do lote diz, js/lotecena.js) */
export function doCarro(sh) {
  const u = (this && this.userData) || {};
  comLampadas(sh); comBarro(sh); comEstrago(sh, u.vidroDaPeca ? 'vParteVidro > 0.5' : !!u.vidro);
}
export function receberLampadas(mat) {
  if (mat.onBeforeCompile === doCarro || !mat.isMeshStandardMaterial) return mat;   // a marca vai no clone, a função não
  mat.userData.lampadas = true;
  mat.onBeforeCompile = doCarro;
  mat.customProgramCacheKey = () => 'lampadas';
  return mat;
}
