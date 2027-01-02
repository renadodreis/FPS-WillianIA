//# allFunctionsCalledOnLoad
/* lagos nas bacias do terreno — extraído de game.js; deps explícitas */
import * as THREE from 'three';
import { ALEM_DA_BORDA } from './borda.js';

export function createWater(deps) {
  const { CFG, WATER_LEVEL, scene, sunDir } = deps;
  const uniforms = {
    uTime:    { value: 0 },
    uSunDir:  { value: sunDir.clone().normalize() },
    uDeep:    { value: new THREE.Color(0x14424f) },
    uShallow: { value: new THREE.Color(0x2c7e88) },
    uSky:     { value: new THREE.Color(0xbcd8ee) },
    ...THREE.UniformsLib.fog,
  };
  /* A onda é desenhada POR PIXEL: a normal sai da derivada analítica de uma soma de
     ondas em vWPos.xz e uTime, no fragment. Antes ela vinha do vértice, numa malha de
     23 m com uma onda de 15 m: a normal interpolada não andava, e o reflexo do sol
     pulsava no lugar. A onda mais curta some com a distância (antes de serrilhar). */
  const mat = new THREE.ShaderMaterial({
    uniforms, fog: true, transparent: true,
    vertexShader: /* glsl */`
      #include <common>
      #include <fog_pars_vertex>
      varying vec3 vWPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform vec3 uSunDir, uDeep, uShallow, uSky;
      varying vec3 vWPos;
      // uma onda: direção (unitária), número de onda k (rad/m), altura a (m), velocidade c (m/s)
      vec2 onda(vec2 p, vec2 d, float k, float a, float c, float t) {
        return d * (a * k * cos(k * (dot(d, p) - c * t)));
      }
      void main() {
        vec2 p = vWPos.xz;
        float dist = length(cameraPosition - vWPos);
        float t = uTime;
        // a inclinação (a·k) é o que o olho vê; a velocidade é metade da de águas fundas, √(g/k)/2
        vec2 g = onda(p, vec2(0.80, 0.60), 0.12, 0.25, 4.5, t)            // 52 m: o balanço longo
               + onda(p, vec2(-0.47, 0.88), 0.41, 0.12, 2.45, t)
                 * (1.0 - smoothstep(250.0, 420.0, dist))                 // 15 m
               + onda(p, vec2(0.96, -0.28), 0.93, 0.054, 1.62, t)
                 * (1.0 - smoothstep(120.0, 300.0, dist))                 // 6,8 m
               + onda(p, vec2(-0.71, -0.70), 2.1, 0.021, 1.08, t)
                 * (1.0 - smoothstep(30.0, 90.0, dist))                   // 3 m: só de perto
               + onda(p, vec2(0.20, 0.98), 4.3, 0.008, 0.75, t)
                 * (1.0 - smoothstep(12.0, 40.0, dist));                  // 1,5 m: a crespa da beira
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vWPos);
        float fres = pow(1.0 - max(dot(V, N), 0.0), 2.2);
        vec3 col = mix(uDeep, uShallow, 0.35 + 0.3 * sin(vWPos.x * 0.05 + vWPos.z * 0.06));
        col = mix(col, uSky, fres * 0.66);            // era 0,75: com a onda mais mansa o espelho clareava o lago até o rosa-leite no fim da tarde
        vec3 H = normalize(V + uSunDir);
        col += pow(max(dot(N, H), 0.0), 90.0) * 0.85; // brilho do sol
        gl_FragColor = vec4(col, 0.86);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  /* o lago não acaba na borda do mapa: o plano vai até a última volta do relevo de
     fora (js/borda.js, 420 m), onde a névoa já fechou. Sem onda no vértice, 8×8 basta */
  const lado = CFG.WORLD_SIZE + 2 * ALEM_DA_BORDA;
  const geo = new THREE.PlaneGeometry(lado, lado, 8, 8);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_LEVEL;
  scene.add(mesh);
  return { update(t) { uniforms.uTime.value = t; }, uniforms, mesh };
}
