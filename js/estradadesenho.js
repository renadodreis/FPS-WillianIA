//# allFunctionsCalledOnLoad
/* ================================================================
   A ESTRADA DESENHADA. O dado (traçado, altura, móveis) é de js/estrada.js;
   aqui só há malha e shader.

     - `pistaMesh`: o pavimento inteiro numa malha. Faixa, acostamento, marca de
       pneu, remendo e poeira da beira saem do shader, por metro de pista: uma
       leitura de textura a mais que o chão, nenhuma malha a mais.
     - `letreirosDaPista`: tudo o que tem letra ou brilha (nome de parada, placa,
       lâmpada do teto) num atlas só. O letreiro aceso não é luz: é cor que a
       noite não apaga; a placa comum só devolve um pouco, como a refletiva.
     - `fiosDaRede`: os fios entre os postes, em linhas.
     - `olhosDeGato`: os tachões refletivos. São pontos SEM luz: acendem com a
       noite (scene.userData.noite) e somem do quadro de dia.
   Chame dentro de `noSeed`: objeto do three consome o Math.random semeado.
   ================================================================ */
import { malhaDaPista } from './estrada.js';
import { paradasDe, moveisDe } from './paradas.js';
import { ruidoDoSolo, LADO_RUIDO } from './solo.js';
import { manchaNoChao } from './urbano.js';
import { criarLuzAssada, receberLuzAssada } from './luzassada.js';

const L = `${LADO_RUIDO}.0`;
const ASFALTO = `
{
	float lado = vPista.x, s = vPista.y, al = abs( lado );
	float fino = texture2D( uSolo, vPistaXZ * ( 31.0 / ${L} ) ).r, largo = texture2D( uSolo, vPistaXZ.yx * ( 0.7 / ${L} ) + 0.13 ).r;
	float fl = fwidth( lado ) + 1e-4, fs = fwidth( s ) + 1e-4;
	// asfalto: mais claro no acostamento, escuro onde o pneu passa
	vec3 asf = vec3( 0.062, 0.062, 0.066 ) * ( 0.62 + 0.5 * fino + 0.42 * largo );
	asf *= 1.0 + 0.3 * smoothstep( 3.6, 3.9, al );
	float trilha = 1.0 - smoothstep( 0.0, 0.55, abs( abs( al - 1.8 ) - 0.8 ) );
	asf *= 1.0 - 0.2 * trilha;
	// remendo: trechos de 7 m em que uma faixa escureceu, com a borda gasta (0,9 m, torta)
	float bloco = floor( s / 7.0 ), quem = fract( sin( bloco * 12.9898 + sign( lado ) * 4.7 ) * 43758.5453 );
	float torta = 1.1 * ( largo - 0.5 ) + 0.5 * ( fino - 0.5 );
	asf *= 1.0 - 0.2 * step( 0.88, quem ) * ( 1.0 - smoothstep( 1.8, 2.7, abs( mod( s, 7.0 ) - 3.5 ) + torta ) )
		* smoothstep( 0.2, 0.9, al + 0.5 * torta ) * ( 1.0 - smoothstep( 2.6, 3.4, al + 0.5 * torta ) );
	// tinta: borda branca, eixo amarelo (tracejado 4 m por 8 m; dupla na curva)
	float borda = ( 1.0 - smoothstep( 0.07, 0.07 + fl, abs( al - 3.6 ) ) ) * ( lado < 0.0 ? vMarca.x : vMarca.y );
	float traco = 1.0 - smoothstep( -0.5 * fs, 0.5 * fs, abs( mod( s, 12.0 ) - 6.0 ) - 2.0 );
	float simples = ( 1.0 - smoothstep( 0.06, 0.06 + fl, al ) ) * traco;
	float dupla = 1.0 - smoothstep( 0.05, 0.05 + fl, abs( al - 0.13 ) );
	float eixo = mix( simples, dupla, step( 0.5, vMarca.z ) );
	float gasta = 0.55 + 0.45 * smoothstep( 0.25, 0.6, 0.6 * fino + 0.4 * largo );
	asf = mix( asf, vec3( 0.62, 0.62, 0.6 ), clamp( borda, 0.0, 1.0 ) * gasta );
	asf = mix( asf, vec3( 0.66, 0.42, 0.05 ), clamp( eixo, 0.0, 1.0 ) * gasta );
	// a terra da beira invade o acostamento
	float terra = smoothstep( 4.15, 5.25, al + 1.3 * ( largo - 0.5 ) + 0.5 * ( fino - 0.5 ) );
	diffuseColor.rgb = mix( asf, diffuseColor.rgb * ( 0.7 + 0.5 * fino ), terra );
}`;

export function createEstrada({ THREE, CANNON, world, scene, csmMat, heightAt, pista, corDoChao }) {
  const m = malhaDaPista(pista, heightAt);
  // pátio das paradas: o mesmo asfalto, sem faixa (lado 3 cai entre o eixo e a borda)
  for (const q of paradasDe(pista, heightAt).patios) {
    const nx = Math.ceil((q.x1 - q.x0) / 2.5), nz = Math.ceil((q.z1 - q.z0) / 2.5), b = m.pos.length / 3;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = q.x0 + (q.x1 - q.x0) * i / nx, z = q.z0 + (q.z1 - q.z0) * j / nz;
      m.pos.push(x, heightAt(x, z) + 0.05, z); m.uv.push(3, 3); m.marca.push(0, 0, 0);
      if (i && j) { const d = b + i * (nz + 1) + j, a = d - nz - 1; m.idx.push(a - 1, a, d, a - 1, d, d - 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3));
  g.setAttribute('aPista', new THREE.Float32BufferAttribute(m.uv, 2));
  g.setAttribute('aMarca', new THREE.Float32BufferAttribute(m.marca, 3));
  const cor = new Float32Array(m.pos.length), c = new THREE.Color();
  for (let i = 0; i < cor.length; i += 3) { corDoChao(m.pos[i], m.pos[i + 2], c); cor[i] = c.r; cor[i + 1] = c.g; cor[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
  g.setIndex(m.idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();

  const mat = csmMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }));   // longe, 5 cm não vencem a precisão do z
  const u = mat.uniforms = { uSolo: { value: ruidoDoSolo(THREE) } }, doCsm = mat.onBeforeCompile;   // em `uniforms`, o aquecimento do menu acha a textura
  mat.onBeforeCompile = function (sh, r) {
    doCsm.call(this, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aPista; attribute vec3 aMarca; varying vec2 vPista; varying vec2 vPistaXZ; varying vec3 vMarca;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPista = aPista; vMarca = aMarca; vPistaXZ = position.xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPista; varying vec2 vPistaXZ; varying vec3 vMarca; uniform sampler2D uSolo;')
      .replace('#include <color_fragment>', `#include <color_fragment>${ASFALTO}`);
  };
  mat.customProgramCacheKey = () => 'estrada';
  manchaNoChao(mat, 'vPistaXZ');   // a luz dos postes onde a estrada entra na cidade
  criarLuzAssada(THREE, paradasDe(pista, heightAt).luzes).assar(g); receberLuzAssada(mat, scene, 0.16);   // e a das lâmpadas das paradas: o asfalto (6 %) só devolve de raspão
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'pistaMesh';
  mesh.userData.peleDoChao = true; // fora da grade da oclusão da mira (js/oclusao.js)
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;      // dá a volta no mapa: está sempre no quadro
  mesh.renderOrder = 0.7;          // antes da grama (0,8 no VR, js/xr/xrquality.js) e do terreno (0,9): o z corta o que está debaixo dela
  scene.add(mesh);

  const olhos = criarOlhos({ THREE, scene, pista, heightAt });
  const letreiros = criarLetreiros({ THREE, scene, paradas: paradasDe(pista, heightAt), moveis: moveisDe(pista, heightAt) });
  criarFios({ THREE, scene, fios: moveisDe(pista, heightAt).fios });
  // guarda-corpo e poste param o carro (o corpo a pé bate nos círculos do dado)
  for (const c of moveisDe(pista, heightAt).corpos) {
    const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(c.hx, c.hy, c.hz)) });
    b.position.set(c.x, c.y, c.z);
    b.quaternion.setFromEuler(0, Math.atan2(-c.tz, c.tx), c.inclina, 'YZX');
    b.userData = { category: 'rigid', sourceId: 'pista', hardForVehicle: true };
    b.updateAABB();
    world.addBody(b);
  }
  mesh.onBeforeRender = () => { const n = scene.userData.noite || 0; olhos.visible = n > 0.05; olhos.material.uniforms.uNoite.value = n; letreiros.userData.uNoite.value = n; };
  return { mesh, olhos };
}

/* tachão refletivo a cada 12 m no eixo e nas bordas: âmbar no meio, branco na
   direita, vermelho na contramão */
function criarOlhos({ THREE, scene, pista, heightAt }) {
  const pos = [], cor = [];
  for (const via of pista.vias) for (let i = 2; i < via.pontos.length - 2; i += 4) {
    const p = via.pontos[i];
    for (const [l, r, g, b] of [[0, 1, 0.62, 0.12], [3.78, 1, 0.95, 0.85], [-3.78, 1, 0.95, 0.85]]) {
      const x = p.x - p.tz * l, z = p.z + p.tx * l;
      pos.push(x, (p.vao ? p.y : heightAt(x, z)) + 0.09, z); cor.push(r, g, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  const o = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uNoite: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 color; varying vec3 vCor; uniform float uNoite;
      void main() {
        vec4 v = modelViewMatrix * vec4( position, 1.0 );
        gl_Position = projectionMatrix * v;
        gl_Position.z -= 0.0002 * gl_Position.w;
        float d = - v.z;
        gl_PointSize = clamp( 260.0 / max( d, 1.0 ), 2.0, 9.0 );
        vCor = color * uNoite * ( 1.0 - smoothstep( 60.0, 230.0, d ) ) * smoothstep( 1.0, 5.0, d );
      }`,
    fragmentShader: `varying vec3 vCor;
      void main() {
        float r = length( gl_PointCoord - 0.5 ) * 2.0;
        gl_FragColor = vec4( vCor * ( 1.0 - smoothstep( 0.2, 1.0, r ) ), 1.0 );
        #include <colorspace_fragment>
      }`,
  }));
  o.name = 'olhosDeGato'; o.visible = false; o.frustumCulled = false; o.renderOrder = 2;
  scene.add(o);
  return o;
}

/* ---------------- letreiros ---------------- */
export const ATLAS = { L: 1024, A: 1024 };
/* cada letreiro: retângulo no atlas (px) e como se pinta */
export const PINTURA = (() => {
  const nome = (txt, fundo, cor, x, y, w, h, fonte) => ({ x, y, w, h, pinta(c) {
    c.fillStyle = fundo; c.fillRect(x, y, w, h); c.fillStyle = cor; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `bold ${fonte}px "Arial Narrow", Arial, sans-serif`; c.fillText(txt, x + w / 2, y + h / 2 + fonte * 0.04, w - 16); } });
  const aviso = (a, b, x, y) => ({ x, y, w: 256, h: 108, pinta(c) {
    c.fillStyle = '#12603a'; c.fillRect(x, y, 256, 108); c.strokeStyle = '#e8ece6'; c.lineWidth = 5; c.strokeRect(x + 7, y + 7, 242, 94);
    c.fillStyle = '#f2f4ee'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 40px Arial, sans-serif'; c.fillText(a, x + 128, y + 40, 226); c.font = 'bold 30px Arial, sans-serif'; c.fillText(b, x + 128, y + 80, 226); } });
  const losango = (lado, x, y) => ({ x, y, w: 128, h: 128, pinta(c) {
    c.fillStyle = '#17181a'; c.fillRect(x, y, 128, 128);
    c.save(); c.translate(x + 64, y + 64); c.scale(lado, 1); c.fillStyle = '#e9b013'; c.beginPath(); c.moveTo(0, -60); c.lineTo(60, 0); c.lineTo(0, 60); c.lineTo(-60, 0); c.fill();
    c.strokeStyle = '#17181a'; c.lineWidth = 9; c.beginPath(); c.moveTo(-14, 32); c.lineTo(-14, 6); c.quadraticCurveTo(-14, -10, 8, -10); c.stroke();
    c.fillStyle = '#17181a'; c.beginPath(); c.moveTo(6, -26); c.lineTo(30, -10); c.lineTo(6, 6); c.fill(); c.restore(); } });
  const seta = (lado, x, y) => ({ x, y, w: 96, h: 128, pinta(c) {
    c.fillStyle = '#17181a'; c.fillRect(x, y, 96, 128); c.save(); c.translate(x + 48, y + 64); c.scale(lado, 1); c.fillStyle = '#e9b013';
    c.beginPath(); c.moveTo(-30, -56); c.lineTo(2, -56); c.lineTo(36, 0); c.lineTo(2, 56); c.lineTo(-30, 56); c.lineTo(4, 0); c.fill(); c.restore(); } });
  return {
    'POSTO SERRA AZUL': nome('POSTO SERRA AZUL', '#9a2f22', '#fff3d6', 0, 0, 1024, 60, 50),
    'CONVENIÊNCIA': nome('CONVENIÊNCIA', '#9a2f22', '#fff3d6', 0, 62, 512, 62, 52),
    'OFICINA · BORRACHARIA': nome('OFICINA · BORRACHARIA', '#2b2f33', '#ffb03a', 0, 126, 1024, 82, 66),
    'LANCHONETE': nome('LANCHONETE', '#1d5b61', '#ffd98a', 0, 210, 1024, 124, 104),
    'CAFE': { x: 514, y: 62, w: 148, h: 62, pinta(c) { c.fillStyle = '#1d5b61'; c.fillRect(514, 62, 148, 62); c.fillStyle = '#ffd98a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 50px Arial, sans-serif'; c.fillText('CAFÉ', 588, 96); } },
    'ONIBUS': nome('ÔNIBUS', '#24506e', '#f2f4ee', 664, 62, 260, 62, 46),
    'MIRANTE': nome('MIRANTE DA SERRA', '#4a5b3f', '#f4ecd2', 0, 336, 484, 128, 54),
    'PRECOS': { x: 488, y: 336, w: 180, h: 248, pinta(c) {
      c.fillStyle = '#8d2a1f'; c.fillRect(488, 336, 180, 248); c.fillStyle = '#fff3d6'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 34px Arial, sans-serif'; c.fillText('SERRA AZUL', 578, 362, 168);
      ['GASOLINA 5,89', 'ETANOL 3,99', 'DIESEL 6,09'].forEach((t, i) => { c.fillStyle = '#120f0e'; c.fillRect(498, 390 + i * 64, 160, 54); c.fillStyle = '#ffb347'; c.font = 'bold 27px Arial, sans-serif'; c.fillText(t, 578, 418 + i * 64, 150); }); } },
    'LAVA-RAPIDO': nome('LAVA-RÁPIDO', '#2f6d94', '#f2f8fb', 0, 466, 484, 60, 50),
    'AR E AGUA': nome('AR E ÁGUA', '#9a2f22', '#fff3d6', 0, 528, 230, 60, 40),
    'PINTURA E CONSERTO': nome('PINTURA E CONSERTO', '#2b2f33', '#4cd6ff', 0, 942, 600, 60, 46),
    // o visor da bomba: total, litros e preço em números de cristal líquido
    'BOMBA': { x: 232, y: 528, w: 74, h: 60, pinta(c) {
      c.fillStyle = '#0c1210'; c.fillRect(232, 528, 74, 60); c.textAlign = 'right'; c.textBaseline = 'middle';
      [['142,07', '#ffb347', 17], ['24,12', '#ffb347', 15], ['5,89', '#8fd8a0', 12]].forEach(([t, cor, f], i) => { c.fillStyle = cor; c.font = `bold ${f}px "Courier New", monospace`; c.fillText(t, 301, [541, 560, 576][i]); }); } },
    'P_POSTO': aviso('POSTO', '130 m', 0, 590), 'P_LANCHONETE': aviso('LANCHONETE', '130 m', 258, 590), 'P_OFICINA': aviso('OFICINA', '130 m', 516, 590),
    'P_MIRANTE': aviso('MIRANTE', '130 m', 0, 700), 'CIDADE': aviso('CENTRO', 'acesso à cidade', 258, 700),
    'P_LANCHONETE_100': aviso('LANCHONETE', '100 m', 670, 340), 'P_CASAS': aviso('CASAS', 'cama a 130 m', 766, 700), 'P_CELEIRO': aviso('CELEIRO', 'frete a 130 m', 590, 812),
    'CURVA_D': losango(1, 0, 812), 'CURVA_E': losango(-1, 130, 812), 'SETA_D': seta(1, 260, 812), 'SETA_E': seta(-1, 358, 812),
    'V80': { x: 456, y: 812, w: 128, h: 128, pinta(c) { c.fillStyle = '#5c6063'; c.fillRect(456, 812, 128, 128); c.fillStyle = '#c22a22'; c.beginPath(); c.arc(520, 876, 62, 0, 7); c.fill(); c.fillStyle = '#f2f4ee'; c.beginPath(); c.arc(520, 876, 49, 0, 7); c.fill(); c.fillStyle = '#17181a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 58px Arial, sans-serif'; c.fillText('80', 520, 880); } },
    BRANCO: { x: 700, y: 700, w: 60, h: 60, pinta(c) { c.fillStyle = '#ffffff'; c.fillRect(700, 700, 60, 60); } },
  };
})();

function criarLetreiros({ THREE, scene, paradas, moveis }) {
  const tela = document.createElement('canvas'); tela.width = ATLAS.L; tela.height = ATLAS.A;
  const ctx = tela.getContext('2d');
  for (const k in PINTURA) PINTURA[k].pinta(ctx);
  const tex = new THREE.CanvasTexture(tela);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const pos = [], uv = [], cor = [], idx = [];
  const face = (q, [r, g, b, aceso], c4) => {
    const b0 = pos.length / 3, m = 3;
    for (const c of c4) pos.push(...c);
    const u0 = (q.x + m) / ATLAS.L, u1 = (q.x + q.w - m) / ATLAS.L, v0 = 1 - (q.y + q.h - m) / ATLAS.A, v1 = 1 - (q.y + m) / ATLAS.A;
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    for (let i = 0; i < 4; i++) cor.push(r, g, b, aceso);
    idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
  };
  for (const l of [...paradas.letreiros, ...moveis.letreiros]) {
    // a direita de quem LÊ: a face olha para (nx, nz)
    const rx = l.nz * l.w / 2, rz = -l.nx * l.w / 2, h = l.h / 2;
    face(PINTURA[l.texto], [1, 1, 1, l.fosca ? 0.12 : 1], [[l.x - rx, l.y - h, l.z - rz], [l.x + rx, l.y - h, l.z + rz], [l.x + rx, l.y + h, l.z + rz], [l.x - rx, l.y + h, l.z - rz]]);
  }
  const c = new THREE.Color(), g = new THREE.BufferGeometry();
  // lâmpada: a face de baixo da caixa; com `para` (holofote), a que olha para aquele ponto
  const acender = luzes => {
    for (const q of luzes) {
      c.setHex(q.cor);
      const y = q.y - q.h / 2 - 0.005, a = q.w / 2, b = q.d / 2;
      if (q.para) {
        const v = Math.sign(q.para.z - q.z), z = q.z + v * (b + 0.005), t = y + q.h;
        face(PINTURA.BRANCO, [c.r, c.g, c.b, 1.6], [[q.x - v * a, y, z], [q.x + v * a, y, z], [q.x + v * a, t, z], [q.x - v * a, t, z]]);
        continue;
      }
      face(PINTURA.BRANCO, [c.r, c.g, c.b, 1.6], [[q.x - a, y, q.z - b], [q.x + a, y, q.z - b], [q.x + a, y, q.z + b], [q.x - a, y, q.z + b]]);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aCor', new THREE.Float32BufferAttribute(cor, 4));
    g.setIndex(idx);
  };
  acender(paradas.luzes);
  const uNoite = { value: 0 };
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uNoite = uNoite;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCor; varying vec4 vLetra;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLetra = aCor;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLetra; uniform float uNoite;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vLetra.rgb * mix( 0.72, 1.15 * vLetra.a, uNoite );');
  };
  mat.customProgramCacheKey = () => 'letreiros';
  const m = new THREE.Mesh(g, mat);
  m.name = 'letreirosDaPista'; m.frustumCulled = false; m.userData.uNoite = uNoite;
  m.userData.acender = acender;            // as bases militares nascem depois da pista (js/structures.js) e põem as lâmpadas delas aqui
  scene.add(m);
  return m;
}

function criarFios({ THREE, scene, fios }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(fios.flatMap(p => [p.x, p.y, p.z]), 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1a1b1d }));
  l.name = 'fiosDaRede'; l.frustumCulled = false;
  scene.add(l);
}
