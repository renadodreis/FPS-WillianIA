//# allFunctionsCalledOnLoad
/* ================================================================
   EFEITOS — object pooling: nada é criado/destruído durante o loop.

   As 64 partículas e os 24 traçantes saem em UM comando de desenho. Eram uma
   malha, e um comando, cada: no tiroteio do morro 27 a 62 dos comandos do celular
   eram partícula. Cada instância é um disco virado para a câmera ou uma haste, e a
   fila vai de trás para a frente, na ordem em que o three desenhava as malhas soltas.

   O alfa da instância diz tudo da mistura:
      0 a  1   tinta: cobre o fundo (poeira, sangue, confete)
     -1 a  0   luz: soma no fundo (faísca)
     -3 a -2   luz, e a instância é haste (traçante)
   ================================================================ */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noSeed } from './meshutils.js';

const PART_N = 64, TRACER_N = 24, TRACER_S = 0.07;

function malhaDosEfeitos() {
  const n = PART_N + TRACER_N;
  const disco = new THREE.CircleGeometry(0.55, 8), haste = new THREE.BoxGeometry(0.025, 0.025, 1);   // octógono ~redondo, barato
  for (const [g, v] of [[disco, 0], [haste, 1]]) g.setAttribute('traco', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));
  const geo = mergeGeometries([disco, haste]);
  geo.setAttribute('color', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));

  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, premultipliedAlpha: true });
  mat.onBeforeCompile = s => {
    // a peça que não é a desta instância some num ponto só
    s.vertexShader = 'attribute float traco;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      if ( ( traco > 0.5 ) != ( color.a < - 1.5 ) ) gl_Position = vec4( 2.0 );`);
    // com a cor já multiplicada, o fundo fica com (1 - alfa): quem soma luz manda alfa zero
    s.fragmentShader = s.fragmentShader.replace('#include <premultiplied_alpha_fragment>', `
      float forca = gl_FragColor.a < - 1.5 ? - gl_FragColor.a - 2.0 : abs( gl_FragColor.a );
      gl_FragColor = vec4( gl_FragColor.rgb * forca, max( gl_FragColor.a, 0.0 ) );`);
  };
  mat.customProgramCacheKey = () => 'efeitos';

  const m = new THREE.InstancedMesh(geo, mat, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.name = 'efeitos'; m.count = 0; m.visible = false; m.frustumCulled = false;
  m.boundingSphere = new THREE.Sphere();   // o centro é o efeito mais perto: é por ele que o three ordena a malha com vidro e fumaça
  return m;
}

/* as malhas soltas de antes gastavam isto do sorteio do mundo (4 por malha,
   material e geometria), e tudo que nasce depois delas depende da conta */
const SORTEIO_DE_ANTES = 712;

export function createFX(deps) {
  for (let i = 0; i < SORTEIO_DE_ANTES; i++) Math.random();
  return noSeed(() => montarFX(deps));
}

function montarFX({ rand, _v1, scene, camera }) {
  const malha = malhaDosEfeitos();
  scene.add(malha);
  const lugares = malha.instanceMatrix.array, tintas = malha.geometry.attributes.color.array;

  const parts = [], tracers = [];
  for (let i = 0; i < PART_N + TRACER_N; i++) {
    const traco = i < PART_N ? null : new THREE.Matrix4();
    (traco ? tracers : parts).push({ traco, soma: !!traco, pos: new THREE.Vector3(), vel: new THREE.Vector3(), cor: new THREE.Color(), lugar: 0, life: 0, max: 1, size: 1, grav: 0 });
  }
  const todos = [...parts, ...tracers];
  const fila = new Uint8Array(todos.length), perto = new Float64Array(todos.length);   // quem é desenhado primeiro, e o quão perto da câmera cada um está
  const vista = new THREE.Matrix4(), giro = vista.elements;                            // o giro da câmera; a 3ª coluna aponta para quem olha

  /* Direto nos vetores: número quebrado que passa por função que o V8 não embute
     vira objeto (com `compose` e `setXYZW`, 500 bytes por quadro para o coletor). */
  function pintar(e) {
    const k = e.life / e.max, m = e.lugar * 16, c = e.lugar * 4;
    const G = e.traco ? e.traco.elements : giro, s = e.traco ? 1 : e.size * (0.6 + 0.4 * k);
    const a = e.traco ? 2 + 0.9 * k : Math.min(1, k * 2);
    for (let j = 0; j < 12; j++) lugares[m + j] = G[j] * s;
    lugares[m + 12] = e.pos.x; lugares[m + 13] = e.pos.y; lugares[m + 14] = e.pos.z;
    tintas[c] = e.cor.r; tintas[c + 1] = e.cor.g; tintas[c + 2] = e.cor.b; tintas[c + 3] = e.soma ? -a : a;
    malha.instanceMatrix.needsUpdate = malha.geometry.attributes.color.needsUpdate = true;
    malha.boundingSphere.center.copy(e.pos);
  }
  /* quem nasce entra no fim da fila JÁ, sem esperar o `update`; quem toma a vez de
     um vivo fica no lugar dele */
  function nascer(e, life) {
    if (e.life <= 0) e.lugar = malha.count++;
    malha.visible = true;
    e.life = e.max = life;
    pintar(e);
  }

  /* ---- tracers (hitscan visual) ---- */
  const haste = new THREE.Object3D();
  let tracerIdx = 0;
  function spawnTracer(from, to, color = 0xffe9a8) {
    const t = tracers[tracerIdx]; tracerIdx = (tracerIdx + 1) % TRACER_N;
    haste.position.lerpVectors(from, to, 0.5);
    haste.lookAt(to);
    haste.scale.set(1, 1, Math.max(0.1, from.distanceTo(to)));
    haste.updateMatrix();
    t.traco.copy(haste.matrix);
    t.pos.copy(haste.position);
    t.cor.setHex(color);
    nascer(t, TRACER_S);
  }

  /* ---- partículas (faísca de impacto, poeira, sangue estilizado) ---- */
  let partIdx = 0;
  function spawnParticle(pos, vel, color, size, life, grav = 9, additive = false) {
    const p = parts[partIdx]; partIdx = (partIdx + 1) % PART_N;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.cor.setHex(color);
    p.soma = additive;
    p.size = size; p.grav = grav;
    nascer(p, life);
  }
  function burst(pos, normal, kind) {
    // kind: 'dirt' | 'spark' | 'blood'
    const n = kind === 'blood' ? 7 : 6;
    for (let i = 0; i < n; i++) {
      _v1.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(1.2, 4.2));
      _v1.addScaledVector(normal, rand(2, 4.5));
      if (kind === 'dirt')  spawnParticle(pos, _v1, i % 2 ? 0x8a6f48 : 0x6f8a48, rand(0.05, 0.13), rand(0.3, 0.6), 14);
      if (kind === 'spark') spawnParticle(pos, _v1, i % 2 ? 0xffd27a : 0xfff6d8, rand(0.03, 0.07), rand(0.15, 0.3), 7, true);
      if (kind === 'blood') spawnParticle(pos, _v1, i % 2 ? 0xc8332a : 0x8f1f18, rand(0.06, 0.15), rand(0.35, 0.7), 13);
    }
  }

  /* confete alegre do Canhão de Circo — reaproveita o pool de partículas */
  const CONFETTI = [0xff5d5d, 0xffd24a, 0x53c7ff, 0x8ce65a, 0xff8ad4, 0xffffff];
  function confetti(pos, n = 16) {
    for (let i = 0; i < n; i++) {
      _v1.set(rand(-1, 1), rand(0.4, 1.4), rand(-1, 1)).normalize().multiplyScalar(rand(3, 7.5));
      spawnParticle(pos, _v1, CONFETTI[(rand(0, CONFETTI.length)) | 0], rand(0.07, 0.16), rand(0.8, 1.4), 8);
    }
  }

  function update(dt) {
    vista.makeRotationFromQuaternion(camera.quaternion);   // uma leitura por quadro: em VR ela é composta (js/xr/xrolho.js)
    let n = 0;
    for (let i = 0; i < todos.length; i++) {
      const e = todos[i];
      if (e.life <= 0 || (e.life -= dt) <= 0) continue;
      e.vel.y -= e.grav * dt;
      e.pos.addScaledVector(e.vel, dt);
      perto[i] = giro[8] * e.pos.x + giro[9] * e.pos.y + giro[10] * e.pos.z;
      let j = n++;
      for (; j > 0 && perto[fila[j - 1]] > perto[i]; j--) fila[j] = fila[j - 1];
      fila[j] = i;
    }
    for (let i = 0; i < n; i++) { const e = todos[fila[i]]; e.lugar = i; pintar(e); }
    malha.count = n; malha.visible = n > 0;
  }
  return { spawnTracer, spawnParticle, burst, confetti, update };
}
