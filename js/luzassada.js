/* ================================================================
   A LUZ DAS LÂMPADAS DAS PARADAS, ASSADA NO VÉRTICE (`aLuz`).
   A lâmpada do teto (js/paradas.js, `luz`) brilhava e não iluminava:
   de noite o pátio do posto, a loja e a bomba eram pretos. Luz do three
   custa um programa novo em cada material quando a conta muda, e textura
   de chão não alcança parede nem bomba. Aqui cada vértice guarda quanto
   recebe (uma vez, na montagem), e o material soma isso conforme a noite.
   Sem luz, sem textura e sem comando a mais.
   ================================================================ */
/* ALCANCE: raio no chão da lâmpada do posto, a 4,7 m; a mais baixa alcança menos.
   REBATE: o que chega em quem está de lado para a lâmpada (teto, lado da bomba); de costas (a parede
   da loja, por fora), nada.
   RASANTE: o que o chão devolve além da cor dele (a conta do js/urbano.js). */
const LUZ = { ALCANCE: 13, REBATE: 0.1, FORCA: 2.6, RASANTE: 0.05, FACE_M: 1.6 };

/* `lampadas`: as caixas `luzes` das paradas (centro, tamanho e cor), que olham para baixo */
export function criarLuzAssada(THREE, lampadas) {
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
