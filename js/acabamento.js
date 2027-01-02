//# allFunctionsCalledOnLoad
/* ================================================================
   ACABAMENTO DE ARMA — tirado da própria geometria, sem textura.

   O fuzil inicial tem 8 mil triângulos e UM material: preto, 2 % de brilho,
   sem mapa. A 40 cm do olho, no headset, era um borrão. O que faz uma arma
   parecer objeto é o que o uso deixa nela: aço à mostra nas quinas, sujeira
   nos sulcos, e plástico, alumínio e aço reagindo diferente à luz. Isso sai do
   ângulo entre as faces:

     quina  (convexa) → fio de metal claro, falhado
     sulco  (côncavo) → sombra de contato

   Cada vértice guarda a distância, em metros, até as arestas vivas do seu
   triângulo; interpolada, ela é exata em qualquer pixel. Uma malha, uma draw
   call, nenhuma leitura de textura.

   `acabarPano` faz o mesmo pelas mangas e luvas do jogador, que ficam a um
   palmo da arma: trama ripstop na manga, grão de couro na luva.
   ================================================================ */
import * as THREE from 'three';
import { noSeed } from './meshutils.js';
import { comLampadas } from './luzassada.js';

const LONGE = 1;                       // m: aresta que não é viva
const VIVA = Math.cos(28 * Math.PI / 180);
const uAco = { value: new THREE.Color(0.24, 0.245, 0.26) };

/* metal, rugosidade e quanto a quina gasta */
export const MATERIAIS = {
  aco:       { cor: [0.105, 0.110, 0.120], metal: 0.85, rug: 0.38, gasto: 0.7 },
  aluminio:  { cor: [0.060, 0.063, 0.070], metal: 0.55, rug: 0.48, gasto: 0.55 },
  polimero:  { cor: [0.205, 0.165, 0.105], metal: 0.0,  rug: 0.78, gasto: 0.12 },
  borracha:  { cor: [0.030, 0.031, 0.034], metal: 0.0,  rug: 0.88, gasto: 0.05 },
  // js/armaria.js. `metal` negativo = madeira: o veio corre ao longo do cano
  acoClaro:  { cor: [0.300, 0.305, 0.320], metal: 0.9,  rug: 0.30, gasto: 0.4 },
  fosco:     { cor: [0.012, 0.012, 0.013], metal: 0.0,  rug: 0.95, gasto: 0.0 },
  madeira:   { cor: [0.200, 0.085, 0.034], metal: -1.0, rug: 0.52, gasto: 0.0 },
  madeiraEscura: { cor: [0.105, 0.042, 0.018], metal: -1.0, rug: 0.62, gasto: 0.0 },
  marfim:    { cor: [0.780, 0.740, 0.600], metal: 0.0,  rug: 0.60, gasto: 0.0 },
  latao:     { cor: [0.600, 0.400, 0.130], metal: 0.9,  rug: 0.32, gasto: 0.2 },
  acoFosco:  { cor: [0.040, 0.041, 0.044], metal: 0.6,  rug: 0.55, gasto: 0.6 },
  oliva:     { cor: [0.090, 0.098, 0.044], metal: 0.0,  rug: 0.72, gasto: 0.2 },
  polimeroPreto: { cor: [0.036, 0.037, 0.040], metal: 0.0, rug: 0.70, gasto: 0.2 },
  gelo:      { cor: [0.420, 0.440, 0.450], metal: 0.1,  rug: 0.50, gasto: 0.5 },
  alerta:    { cor: [0.600, 0.170, 0.015], metal: 0.0,  rug: 0.55, gasto: 0.4 },
  quitina:   { cor: [0.075, 0.030, 0.110], metal: 0.55, rug: 0.28, gasto: 0.0 },
  osso:      { cor: [0.420, 0.380, 0.300], metal: 0.0,  rug: 0.55, gasto: 0.0 },
  plasma:    { cor: [0.020, 0.750, 0.600], metal: 0.0,  rug: 0.25, gasto: 0.0 },
  cartucho:  { cor: [0.420, 0.030, 0.026], metal: 0.0,  rug: 0.46, gasto: 0.0 },
};

const RUIDO = `float hashArma( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float ruidoArma( vec3 p ) {
	vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( hashArma( i ), hashArma( i + vec3( 1, 0, 0 ) ), f.x ), mix( hashArma( i + vec3( 0, 1, 0 ) ), hashArma( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
		mix( mix( hashArma( i + vec3( 0, 0, 1 ) ), hashArma( i + vec3( 1, 0, 1 ) ), f.x ), mix( hashArma( i + vec3( 0, 1, 1 ) ), hashArma( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`;

/* As ILHAS da malha (peças soltas entre si) e as arestas vivas, por posição:
   vértice de face dura vem duplicado no arquivo, então o índice não serve. */
function analisar(pos, metros) {
  const n = pos.length / 3, tris = n / 3;
  const ids = new Map(), w = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * metros * 2e4)},${Math.round(pos[i * 3 + 1] * metros * 2e4)},${Math.round(pos[i * 3 + 2] * metros * 2e4)}`;
    let id = ids.get(k);
    if (id === undefined) ids.set(k, id = ids.size);
    w[i] = id;
  }
  const pai = Int32Array.from({ length: ids.size }, (_, i) => i);
  const raiz = x => { while (pai[x] !== x) x = pai[x] = pai[pai[x]]; return x; };
  const normais = new Float32Array(tris * 3), centros = new Float32Array(tris * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3();
  const arestas = new Map();
  for (let t = 0; t < tris; t++) {
    const i = t * 3;
    pai[raiz(w[i])] = raiz(w[i + 1]); pai[raiz(w[i + 1])] = raiz(w[i + 2]);
    a.fromArray(pos, i * 3); b.fromArray(pos, i * 3 + 3); c.fromArray(pos, i * 3 + 6);
    e.copy(b).sub(a).cross(c.clone().sub(a)).normalize().toArray(normais, t * 3);
    a.add(b).add(c).divideScalar(3).toArray(centros, t * 3);
    for (let k = 0; k < 3; k++) {         // aresta k = a oposta ao vértice k
      const p = w[i + (k + 1) % 3], q = w[i + (k + 2) % 3];
      const ch = p < q ? p * 4194304 + q : q * 4194304 + p;
      if (arestas.has(ch)) arestas.get(ch).push(i + k); else arestas.set(ch, [i + k]);
    }
  }
  const tipo = new Int8Array(n);          // 1 quina, -1 sulco, 0 lisa
  const na = new THREE.Vector3(), nb = new THREE.Vector3();
  for (const l of arestas.values()) {
    if (l.length !== 2) continue;         // borda aberta ou aresta de várias faces: não há ângulo a ler
    const ta = Math.floor(l[0] / 3), tb = Math.floor(l[1] / 3);
    na.fromArray(normais, ta * 3); nb.fromArray(normais, tb * 3);
    if (na.dot(nb) > VIVA) continue;
    // a face vizinha está ATRÁS do plano desta: convexa
    const fora = e.fromArray(centros, tb * 3).sub(a.fromArray(centros, ta * 3)).dot(na);
    tipo[l[0]] = tipo[l[1]] = fora < 0 ? 1 : -1;
  }
  return { w, raiz, tipo };
}

/* A CORONHA NÃO É CORTADA NA CARA. Com a arma no olho ela passa 4 a 7 cm abaixo
   dele, e o plano próximo da câmera (8 cm) a serrava antes de ela sair da
   vista: aparecia uma telha oca com o chão por dentro. Aqui o que fica atrás da
   alça (z > `Z`, no eixo da arma) desce quanto mais perto do rosto (`PERTO`,
   profundidade de câmera) e sai pela borda de baixo antes do corte. Baixar o
   plano próximo resolveria também, à custa de metade da precisão de
   profundidade do mapa inteiro. Não mexe em mira, cano, cabo nem sombra. */
export const DOBRA = Object.freeze({ Z0: 0.242, Z1: 0.265, PERTO: 0.16, FORCA: 1.8 });
export function dobra(z, fundo) {
  const k = Math.min(1, Math.max(0, (z - DOBRA.Z0) / (DOBRA.Z1 - DOBRA.Z0)));
  return k * k * (3 - 2 * k) * DOBRA.FORCA * Math.max(0, DOBRA.PERTO - fundo);
}
const g1 = v => v.toFixed(4);

function novoMaterial(metros) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 });
  mat.name = 'acabamentoArma';
  mat.onBeforeCompile = sh => {
    sh.uniforms.uAco = uAco;
    sh.uniforms.uMetros = { value: metros };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aAcab, aQuina, aSulco; uniform float uMetros;
varying vec3 vAcab, vQuina, vSulco, vPeca;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vAcab = aAcab; vQuina = aQuina; vSulco = aSulco; vPeca = position * uMetros;
// a coronha desce antes do plano próximo: a conta de \`dobra\`, para baixo na vista
float fundoArma = -( modelViewMatrix * vec4( position, 1.0 ) ).z;
transformed -= ( vec4( 0.0, 1.0, 0.0, 0.0 ) * modelViewMatrix ).xyz * smoothstep( ${g1(DOBRA.Z0)}, ${g1(DOBRA.Z1)}, position.z ) * ${g1(DOBRA.FORCA)} * max( 0.0, ${g1(DOBRA.PERTO)} - fundoArma );`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uAco; varying vec3 vAcab, vQuina, vSulco, vPeca;
${RUIDO}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float nArma = ruidoArma( vPeca * 260.0 );
float dQuina = min( vQuina.x, min( vQuina.y, vQuina.z ) ), dSulco = min( vSulco.x, min( vSulco.y, vSulco.z ) );
// largura nunca menor que o pixel: fio mais fino que isso cintila no headset
float larg = max( 0.0002 + 0.0008 * nArma, fwidth( dQuina ) );
float gasto = vAcab.z * ( 1.0 - smoothstep( larg * 0.4, larg, dQuina ) ) * smoothstep( 0.15, 0.55, nArma );
diffuseColor.rgb *= ( 0.86 + 0.28 * nArma ) * mix( 0.35, 1.0, smoothstep( 0.0, 0.0035, dSulco ) );
float madeira = step( vAcab.x, -0.5 );
float veio = ruidoArma( vPeca * vec3( 210.0, 210.0, 9.0 ) + ruidoArma( vPeca * 24.0 ) * 3.0 );
diffuseColor.rgb *= mix( 1.0, 0.55 + 0.85 * veio, madeira );
diffuseColor.rgb = mix( diffuseColor.rgb, uAco, gasto );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( vAcab.y + ( nArma - 0.5 ) * 0.14, 0.32, gasto );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix( max( vAcab.x, 0.0 ), 0.95, gasto );');
    comLampadas(sh);
  };
  mat.customProgramCacheKey = () => 'acabamentoArma';
  return mat;
}
/* o material ÚNICO das armas da armaria: posições já em metros */
let unico = null;
export const materialAcabado = () => (unico = unico || noSeed(() => novoMaterial(1)));

/* `porIlha(caixa)` devolve o nome em MATERIAIS para cada peça; sem ele, a malha
   inteira usa `material` ({ cor, metal, rug, gasto }). `metros` = metros por
   unidade da malha. */
export function acabarArma(mesh, { metros = 1, porIlha = null, material = MATERIAIS.aluminio } = {}) {
  return noSeed(() => {
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    const pos = Float32Array.from({ length: geo.attributes.position.count * 3 },
      (_, i) => geo.attributes.position.getComponent(Math.floor(i / 3), i % 3));
    const { w, raiz, tipo } = analisar(pos, metros);
    const n = pos.length / 3;

    const daIlha = new Map();
    if (porIlha) {
      const caixas = new Map(), v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const r = raiz(w[i]);
        if (!caixas.has(r)) caixas.set(r, new THREE.Box3());
        caixas.get(r).expandByPoint(v.fromArray(pos, i * 3));
      }
      for (const [r, cx] of caixas) daIlha.set(r, MATERIAIS[porIlha(cx)] || material);
    }

    const cor = new Float32Array(n * 3), acab = new Float32Array(n * 3);
    const quina = new Float32Array(n * 3).fill(LONGE), sulco = new Float32Array(n * 3).fill(LONGE);
    const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], l = new THREE.Vector3();
    for (let i = 0; i < n; i += 3) {
      const m = daIlha.get(raiz(w[i])) || material;
      for (let k = 0; k < 3; k++) {
        p[k].fromArray(pos, (i + k) * 3);
        cor.set(m.cor, (i + k) * 3);
        acab.set([m.metal, m.rug, m.gasto], (i + k) * 3);
      }
      const area2 = l.copy(p[1]).sub(p[0]).cross(p[2].clone().sub(p[0])).length();
      for (let k = 0; k < 3; k++) {
        if (!tipo[i + k]) continue;
        const base = p[(k + 1) % 3].distanceTo(p[(k + 2) % 3]);
        const alvo = tipo[i + k] > 0 ? quina : sulco;
        // na aresta a distância é 0; no vértice oposto, a altura do triângulo
        for (let q = 0; q < 3; q++) alvo[(i + q) * 3 + k] = q === k ? area2 / Math.max(base, 1e-9) * metros : 0;
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    geo.setAttribute('aAcab', new THREE.BufferAttribute(acab, 3));
    geo.setAttribute('aQuina', new THREE.BufferAttribute(quina, 3));
    geo.setAttribute('aSulco', new THREE.BufferAttribute(sulco, 3));
    geo.deleteAttribute('uv');

    mesh.geometry = geo;
    mesh.material = novoMaterial(metros);
    return mesh;
  });
}

/* O colete (js/fpcolete.js) é peça da malha do corpo: x = nível, y = resto de
   proteção. A peça que o jogador não tem vira um ponto, e o tecido queima do ruído
   para fora conforme o resto cai. Uniformes, e não material: nada recompila. */
export const NO_CORPO = { uColete: { value: new THREE.Vector2() }, uColeteCor: { value: new THREE.Color() }, uColetePano: { value: new THREE.Color() } };

/* Pano e couro sobre a malha SKINADA do corpo. Só muda o shader do material que
   ela já tem: mesmos vértices, mesmo mapa, mesma draw call. O desenho mora na
   posição de REPOUSO, então dobra junto com o braço. `ehLuva(osso)` separa a
   luva da manga pelo peso do vértice; `metros` = metros por unidade da malha. */
export function acabarPano(mesh, { metros = 1, ehLuva = () => false } = {}) {
  const geo = mesh.geometry, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  if (!mesh.skeleton || !si || !sw || geo.attributes.aLuva) return mesh;
  const daLuva = mesh.skeleton.bones.map(o => (ehLuva(o) ? 1 : 0));
  const luva = new Float32Array(geo.attributes.position.count);
  for (let i = 0; i < luva.length; i++)
    for (let k = 0; k < 4; k++) luva[i] += daLuva[si.getComponent(i, k)] * sw.getComponent(i, k);
  geo.setAttribute('aLuva', new THREE.BufferAttribute(luva, 1));
  const mat = mesh.material;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uMetros = { value: metros };
    Object.assign(sh.uniforms, NO_CORPO);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aLuva; attribute vec3 aColete; uniform float uMetros; uniform vec2 uColete;
varying float vLuva; varying vec3 vPano, vPanoN; varying vec2 vColete;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vLuva = aLuva; vPano = position * uMetros; vPanoN = normal;
vColete = vec2( step( 0.5, aColete.x ), aColete.z );
if ( aColete.x > uColete.x + 0.5 || aColete.y > uColete.y ) transformed = vec3( 0.0 );`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vLuva; varying vec3 vPano, vPanoN; varying vec2 vColete;
uniform vec2 uColete; uniform vec3 uColeteCor, uColetePano;
${RUIDO}
// fio que alarga até o pixel e some quando não cabe mais nele: nada cintila
float fioPano( float x ) {
	float w = fwidth( x ), d = abs( fract( x ) - 0.5 );
	return ( 1.0 - smoothstep( 0.05, 0.05 + max( w, 0.06 ), d ) ) * ( 1.0 - smoothstep( 0.25, 0.6, w ) );
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 nPano = abs( vPanoN );
vec2 qPano = nPano.x > nPano.y && nPano.x > nPano.z ? vPano.yz : ( nPano.y > nPano.z ? vPano.xz : vPano.xy );
float luvaP = smoothstep( 0.45, 0.55, vLuva );
float usoP = ruidoArma( vPano * 38.0 ), graoP = ruidoArma( vPano * 420.0 );
graoP = mix( graoP, 0.5, smoothstep( 0.4, 1.0, length( fwidth( vPano ) ) * 420.0 ) );
float tramaP = max( fioPano( qPano.x * 180.0 ), fioPano( qPano.y * 180.0 ) );
diffuseColor.rgb *= mix( ( 0.80 + 0.30 * usoP ) * ( 1.0 + 0.28 * tramaP ),
	( 0.50 + 0.22 * usoP ) * ( 0.72 + 0.56 * graoP ), luvaP );
float danoP = 1.0 - uColete.y, limiarP = 0.20 * smoothstep( 0.0, 0.1, danoP ) + 0.42 * danoP;
float rasgoP = ruidoArma( vPano * 34.0 ) * 0.7 + ruidoArma( vPano * 110.0 ) * 0.3 - limiarP;
vec3 coleteP = ( vColete.y > 1.5 ? uColeteCor : mix( vec3( 0.028, 0.030, 0.033 ), uColetePano, vColete.y ) ) * ( 0.80 + 0.30 * usoP ) * ( 1.0 + 0.28 * tramaP );
coleteP = mix( coleteP, vec3( 0.30, 0.25, 0.17 ), ( 1.0 - smoothstep( 0.0, 0.05, abs( rasgoP ) ) ) * step( 0.001, danoP ) );  // fibra à mostra na beira
coleteP = mix( vec3( 0.010, 0.009, 0.008 ), coleteP, max( smoothstep( -0.02, 0.02, rasgoP ), step( danoP, 0.001 ) ) );
diffuseColor.rgb = mix( diffuseColor.rgb, coleteP, vColete.x );`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix( 0.94 - 0.10 * tramaP, 0.50 + 0.22 * graoP + 0.12 * usoP, luvaP );`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor = 0.0;`)
      // o friso do colete é fita refletiva: à noite o pano some e é nele que se lê o nível
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += coleteP * 0.2 * vColete.x * step( 1.5, vColete.y );`);
    comLampadas(sh);
  };
  mat.customProgramCacheKey = () => 'acabamentoPano';
  return mesh;
}
