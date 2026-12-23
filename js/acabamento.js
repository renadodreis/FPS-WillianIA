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
   ================================================================ */
import * as THREE from 'three';
import { noSeed } from './meshutils.js';

const LONGE = 1;                       // m: aresta que não é viva
const VIVA = Math.cos(28 * Math.PI / 180);
const uAco = { value: new THREE.Color(0.24, 0.245, 0.26) };

/* metal, rugosidade e quanto a quina gasta */
export const MATERIAIS = {
  aco:       { cor: [0.105, 0.110, 0.120], metal: 0.85, rug: 0.38, gasto: 0.7 },
  aluminio:  { cor: [0.060, 0.063, 0.070], metal: 0.55, rug: 0.48, gasto: 0.55 },
  polimero:  { cor: [0.205, 0.165, 0.105], metal: 0.0,  rug: 0.78, gasto: 0.12 },
  borracha:  { cor: [0.030, 0.031, 0.034], metal: 0.0,  rug: 0.88, gasto: 0.05 },
};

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
vAcab = aAcab; vQuina = aQuina; vSulco = aSulco; vPeca = position * uMetros;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform vec3 uAco; varying vec3 vAcab, vQuina, vSulco, vPeca;
float hashArma( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float ruidoArma( vec3 p ) {
	vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( hashArma( i ), hashArma( i + vec3( 1, 0, 0 ) ), f.x ), mix( hashArma( i + vec3( 0, 1, 0 ) ), hashArma( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
		mix( mix( hashArma( i + vec3( 0, 0, 1 ) ), hashArma( i + vec3( 1, 0, 1 ) ), f.x ), mix( hashArma( i + vec3( 0, 1, 1 ) ), hashArma( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
float nArma = ruidoArma( vPeca * 260.0 );
float dQuina = min( vQuina.x, min( vQuina.y, vQuina.z ) ), dSulco = min( vSulco.x, min( vSulco.y, vSulco.z ) );
// largura nunca menor que o pixel: fio mais fino que isso cintila no headset
float larg = max( 0.0002 + 0.0008 * nArma, fwidth( dQuina ) );
float gasto = vAcab.z * ( 1.0 - smoothstep( larg * 0.4, larg, dQuina ) ) * smoothstep( 0.15, 0.55, nArma );
diffuseColor.rgb *= ( 0.86 + 0.28 * nArma ) * mix( 0.35, 1.0, smoothstep( 0.0, 0.0035, dSulco ) );
diffuseColor.rgb = mix( diffuseColor.rgb, uAco, gasto );`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( vAcab.y + ( nArma - 0.5 ) * 0.14, 0.32, gasto );')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix( vAcab.x, 0.95, gasto );');
    };
    mat.customProgramCacheKey = () => 'acabamentoArma';
    mesh.geometry = geo;
    mesh.material = mat;
    return mesh;
  });
}
