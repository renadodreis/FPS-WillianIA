//# allFunctionsCalledOnLoad
/* Rig declarativo das armas em primeira pessoa.
   Fonte única de: pose de ADS por mira (eixo óptico eye→front mapeado pro -Z
   da câmera), âncoras de empunhadura/boca, acessórios de mira (tecla T) e
   mecanismos visuais. Nada aqui é autoridade de gameplay: dano, spread e
   validação do servidor não passam por este módulo.
   Coordenadas dos perfis: espaço local do gun.group, as mesmas em que
   js/armaria.js desenha a arma. `fb` = as do modelo procedural.

   A EMPUNHADURA (`empunha`) diz como cada mão fecha na arma DESENHADA:
     gripR / supportHand (em `anchors`) = o CENTRO do punho fechado, que é a
       definição do `gripSpace` do WebXR — nunca o osso do pulso;
     inclina = graus do eixo do punho acima da horizontal (90 = vertical);
     meia    = meia espessura do que a mão envolve (m);
     trilho  = de onde a onde (z) a mão de apoio desliza no guarda-mão.
   Até 2026-12 estes números eram os dos modelos PROCEDURAIS: no fuzil a mão
   agarrava o ar 5 cm à frente do punho, e na AGULHA segurava o carregador. */
import * as THREE from 'three';
import { noSeed } from './meshutils.js';
import { forjarEstojo } from './armaria.js';
import { materialAcabado } from './acabamento.js';

/* Do CENTRO do punho fechado ao OSSO do pulso, em metros, no quadro do grip
   (−Y = dedos, X = normal da palma). Medido na malha do helldiver em escala 1:
   o cabo assenta a 9,2 cm do pulso, rente aos nós (10,7 cm), e a superfície da palma
   fica a 3,1 cm do osso. */
export const PULSO = { dedos: 0.092, palma: 0.031 };
/* DO EIXO DO CABO AO CENTRO DA MÃO DESENHADA (média dos vértices dela), no mesmo
   quadro. O `gripSpace` é o centro do punho fechado, e o meio da mão deste
   boneco fica 1,4 cm para o lado dos nós e 0,7 cm para o do polegar: com o
   `gripR` no eixo do cabo, sete das oito armas punham a mão a 3,06–3,37 cm do
   controle (teto 3,00). Ao longo do cabo desconta tudo; na direção dos dedos,
   a metade, para o cabo da arma não sair de cima do cabo de verdade. O `gripR`
   dos perfis já vem deslocado disto, e o pulso volta o mesmo tanto: a mão não
   anda na arma, é a arma que anda na mão do jogador. */
const CENTRO_DA_MAO = { dedos: 0.007, cabo: 0.0078 };
/* Mão de apoio por baixo do guarda-mão: dedos para a direita, para a frente e
   um pouco para cima; a palma olha para cima, contra a arma. */
const DEDOS_NO_GUARDA = [0.75, 0.25, -0.6];

export function createWeaponRig(deps) {
  const { arsenal, camera } = deps;
  const _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
  const _m = new THREE.Matrix4();

  /* As miras são ABERTAS e a linha delas nasce junto com o desenho
     (js/armaria.js): anel fantasma e poste nas armas de ferro, tubo oco de 42 mm
     nas de luneta. Nada flutua no ar: nem ponto, nem retículo projetado. */
  const PROFILES = [
    { idx: 0, sights: [
        { id: 'iron', label: 'Anel e poste', type: 'iron', eye: [0, 0.112, 0.138], front: [0, 0.112, -0.3785], eyeRelief: 0.28, fov: 55, reticle: 'none',
          fb: { eye: [0, 0.0915, 0.0], front: [0, 0.0915, -0.8] } },
        // acessórios da tecla T, por cima do anel
        { id: 'reddot', label: 'Red Dot', type: 'redDot', eye: [0, 0.142, 0.07], front: [0, 0.142, -0.6], eyeRelief: 0.3, fov: 48, reticle: 'dot',
          mountY: 0.072, mountZ: 0.07 },
        { id: 'scope2x', label: 'Luneta 2x', type: 'scope', eye: [0, 0.148, 0.12], front: [0, 0.148, -0.4], eyeRelief: 0.24, fov: 36, reticle: 'overlay',
          mountY: 0.072, mountZ: 0.03 },
      ],
      anchors: { muzzle: [0, 0.045, -0.510], gripR: [0, -0.0467, 0.1969], supportHand: [0, 0.045, -0.150], ejection: [0.018, 0.044, 0.050],
        fb: { gripR: [0, -0.115, 0.17], supportHand: [0, 0.004, -0.38], muzzle: [0, 0.028, -0.94] } },
      empunha: { r: { inclina: 72, meia: 0.014 }, l: { meia: 0.025, trilho: [-0.29, -0.12] } },
      mechanisms: { trigger: { parte: 'gatilho' }, mag: { pos: [0, -0.05, 0.043] }, shellPort: true } },
    { idx: 1, sights: [
        // anel fantasma de 17,6 mm e poste de 2,6 mm (js/armaria.js, `trovao`)
        { id: 'bead', label: 'Anel fantasma', type: 'iron', eye: [0, 0.116, 0.140], front: [0, 0.116, -0.507], eyeRelief: 0.3, fov: 62, reticle: 'none',
          fb: { eye: [0, 0.075, 0.0], front: [0, 0.075, -0.69] } },
      ],
      anchors: { muzzle: [0, 0.055, -0.525], gripR: [0, -0.0467, 0.2129], supportHand: [0, 0.015, -0.205], ejection: [0.022, 0.05, 0.045],
        fb: { gripR: [0, -0.1, 0.21], supportHand: [0, -0.008, -0.38], muzzle: [0, 0.045, -0.73] } },
      empunha: { r: { inclina: 72, meia: 0.015 }, l: { meia: 0.024, trilho: [-0.30, -0.20] } },
      mechanisms: { trigger: { parte: 'gatilho' }, loadShell: { pos: [0.03, 0.05, 0.045] }, shellPort: true } },
    { idx: 2, sights: [
        { id: 'scope', label: 'Luneta', type: 'scope', eye: [0, 0.124, 0.140], front: [0, 0.124, 0.085], lente: 0.0274, eyeRelief: 0.2, fov: 26, reticle: 'overlay',
          fb: { eye: [0, 0.115, 0.14], front: [0, 0.115, -0.18] } },
      ],
      anchors: { muzzle: [0, 0.045, -0.722], gripR: [0, -0.0542, 0.2022], supportHand: [0, 0.032, -0.175], ejection: [0.021, 0.05, 0.040],
        fb: { gripR: [0, -0.11, 0.2], supportHand: [0, 0, -0.42], muzzle: [0, 0.026, -1.12] } },
      empunha: { r: { inclina: 63, meia: 0.0155 }, l: { meia: 0.025, trilho: [-0.33, -0.13] } },
      mechanisms: { trigger: { parte: 'gatilho' }, mag: { pos: [0, -0.02, 0.022] }, shellPort: true } },
    { idx: 3, sights: [
        // alça e massa num braço à esquerda do tubo, em quadro aberto
        { id: 'launcher', label: 'Anel do lançador', type: 'iron', eye: [-0.072, 0.115, 0.180], front: [-0.072, 0.115, -0.260], eyeRelief: 0.34, fov: 55, reticle: 'none',
          fb: { eye: [0.055, 0.096, 0.25], front: [0.055, 0.096, -0.4] } },
      ],
      /* `tubo` = eixo do lançador [x, y, da boca, à traseira]: a mira fica 13 cm ao LADO dele */
      anchors: { tubo: [0.0575, 0.04, -0.40, 0.241], muzzle: [0.0575, 0.04, -0.40], gripR: [0.0575, -0.0808, 0.0343], supportHand: [0.0575, -0.078, -0.231],
        fb: { tubo: [0, 0.02, -0.82, 0.5], gripR: [0, -0.1, 0.13], supportHand: [0, -0.09, -0.16], muzzle: [0, 0.02, -0.82] } },
      empunha: { r: { inclina: 85, meia: 0.0145 }, l: { inclina: 90, meia: 0.013 } },
      mechanisms: { trigger: { parte: 'gatilho' }, loadedRocket: { parte: 'foguete' } } },
    { idx: 4, sights: [
        { id: 'holo', label: 'Anel de osso', type: 'iron', eye: [0, 0.110, 0.105], front: [0, 0.110, -0.2295], eyeRelief: 0.32, fov: 58, reticle: 'none',
          fb: { eye: [0, 0.110, 0.12], front: [0, 0.110, -0.3] } },
      ],
      anchors: { muzzle: [0, 0.040, -0.305], gripR: [0, -0.0409, 0.1764], supportHand: [0, 0.020, -0.070],
        fb: { gripR: [0, -0.1, 0.17], supportHand: [0, 0.01, -0.3], muzzle: [0, 0.01, -0.6] } },
      empunha: { r: { inclina: 65, meia: 0.015 }, l: { meia: 0.030, trilho: [-0.10, -0.04] } },
      // célula de energia (sem estojo balístico!) + emissor que pulsa no tiro
      mechanisms: { trigger: { parte: 'gatilho' }, mag: { pos: [0, -0.128, 0.216] },
        energyCell: { size: [0.026, 0.030, 0.036], off: [0, 0, 0] },
        emitter: { pos: [0, 0.040, -0.288], r: 0.0105 } } },
    { idx: 5, melee: true, sights: [],
      // botão direito = pose de guarda (ex-adsV da faca), NUNCA scope/retículo
      guard: { pos: [0.16, -0.19, -0.4], roll: 0.1 },
      anchors: { muzzle: [0, 0.012, -0.262], gripR: [0, 0.0086, 0.0115], supportHand: [-0.24, -0.16, 0.28] },
      // o cabo cruza a palma em diagonal, como se segura faca de ponta para a frente
      empunha: { r: { inclina: 45, meia: 0.013 } },
      mechanisms: {} },
    { idx: 6, sights: [
        { id: 'scope', label: 'Luneta', type: 'scope', eye: [0, 0.115, 0.150], front: [0, 0.115, 0.050], lente: 0.0329, eyeRelief: 0.22, fov: 30, reticle: 'overlay',
          fb: { eye: [0, 0.115, 0.14], front: [0, 0.115, -0.18] } },
      ],
      anchors: { muzzle: [0, 0.045, -0.725], gripR: [0, -0.0464, 0.1871], supportHand: [0, 0.026, -0.155], ejection: [0.021, 0.05, 0.030],
        fb: { gripR: [0, -0.11, 0.2], supportHand: [0, 0, -0.42], muzzle: [0, 0.026, -1.12] } },
      empunha: { r: { inclina: 74, meia: 0.014 }, l: { meia: 0.020, trilho: [-0.31, -0.10] } },
      mechanisms: { trigger: { parte: 'gatilho' }, mag: { pos: [0, -0.03, 0.026] }, shellPort: true } },
    { idx: 7, sights: [
        { id: 'bead', label: 'Anel fantasma', type: 'iron', eye: [0, 0.116, 0.128], front: [0, 0.116, -0.4045], eyeRelief: 0.32, fov: 62, reticle: 'none',
          fb: { eye: [0, 0.075, 0.0], front: [0, 0.075, -0.69] } },
      ],
      anchors: { muzzle: [0, 0.050, -0.450], gripR: [0, -0.0487, 0.1929], supportHand: [0, -0.055, -0.169], ejection: [0.024, 0.046, 0.030],
        fb: { gripR: [0, -0.1, 0.21], supportHand: [0, -0.008, -0.38], muzzle: [0, 0.045, -0.73] } },
      empunha: { r: { inclina: 72, meia: 0.015 }, l: { inclina: 87, meia: 0.016 } },
      mechanisms: { trigger: { parte: 'gatilho' }, loadShell: { pos: [0.03, 0.046, 0.03] }, shellPort: true } },
  ];

  const byGun = new Map(); // gun -> { profile, sightIdx, poseCache, reticles, built }
  arsenal.forEach((gun, i) => {
    const profile = PROFILES.find(p => p.idx === i);
    if (profile) byGun.set(gun, { profile, sightIdx: 0, poseCache: new Map(), reticles: [], built: false });
  });
  const stateOf = gun => byGun.get(gun) || null;

  /* coordenadas efetivas da mira: GLB calibrado ou fallback procedural */
  function sightCoords(gun, sight) {
    if (gun.modelStatus === 'fallback' && sight.fb) return sight.fb;
    return sight;
  }

  /* âncoras efetivas: as do modelo desenhado, ou as do procedural se o GLB falhou */
  function ancoras(gun) {
    const st = stateOf(gun);
    const A = st ? st.profile.anchors : {};
    return gun.modelStatus === 'fallback' && A.fb ? { ...A, ...A.fb } : A;
  }

  /* A pose da mão na arma, no espaço do `gun.group`: `q` é o quadro do grip
     (−Z = do mindinho ao polegar, −Y = dedos, X = normal da palma) e `pulso` é
     onde o OSSO tem de ficar para o CENTRO do punho cair em `centro`. */
  function poeMao(gun, no, centro, e, lado) {
    const q = new THREE.Quaternion();
    if (e.inclina !== undefined) q.setFromAxisAngle(_xAxis, THREE.MathUtils.degToRad(e.inclina));
    else {
      const f = new THREE.Vector3().fromArray(DEDOS_NO_GUARDA).normalize();
      const n = new THREE.Vector3(0, 1, 0).addScaledVector(f, -f.y).normalize();
      f.negate();
      q.setFromRotationMatrix(_m.makeBasis(n, f, new THREE.Vector3().crossVectors(n, f)));
    }
    const C = lado > 0 ? CENTRO_DA_MAO : { dedos: 0, cabo: 0 };
    const pulso = new THREE.Vector3(lado * (PULSO.palma + e.meia), PULSO.dedos + C.dedos, C.cabo).applyQuaternion(q);
    no.userData.empunha = { q, pulso, vertical: e.inclina !== undefined, trilho: e.trilho || null, centro: centro.clone() };
    no.position.copy(centro).add(pulso);
    // handL pode morar num grupo de mecanismo (bomba), que não tem rotação
    if (no.parent && no.parent !== gun.group) no.position.sub(no.parent.position);
    if (no.userData.base) no.userData.base.p.copy(no.position);
  }

  /* mapeia o eixo óptico (eye→front, up de referência) pro eixo da câmera:
     forward vira -Z, up vira +Y; o olho fica a eyeRelief da ocular. */
  function computePose(gun, sight) {
    const c = sightCoords(gun, sight);
    const eye = new THREE.Vector3().fromArray(c.eye);
    const f = new THREE.Vector3().fromArray(c.front).sub(eye).normalize();
    const upHint = _v3.fromArray(sight.up || [0, 1, 0]);
    const r = new THREE.Vector3().crossVectors(f, upHint);
    if (r.lengthSq() < 1e-8) r.set(1, 0, 0); else r.normalize();
    const u = new THREE.Vector3().crossVectors(r, f).normalize();
    _m.makeBasis(r, u, _v2.copy(f).negate());
    const quat = new THREE.Quaternion().setFromRotationMatrix(_m).invert();
    const pos = new THREE.Vector3(0, 0, -sight.eyeRelief).sub(eye.applyQuaternion(quat));
    return { pos, quat };
  }

  function activeSight(gun) {
    const st = stateOf(gun);
    if (!st || !st.profile.sights.length) return null;
    return st.profile.sights[st.sightIdx % st.profile.sights.length];
  }

  const _hip = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  function hipPose(gun) {
    // hip um tico mais alto/perto que hipV: as mãos do rig entram no quadro
    _hip.pos.copy(gun.hipV); _hip.pos.y += 0.05; _hip.pos.z += 0.06;
    _hip.quat.identity();
    return _hip;
  }

  const _guard = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  const _guardEuler = new THREE.Euler();
  function adsPose(gun) {
    const st = stateOf(gun);
    const s = activeSight(gun);
    if (!st || !s) {
      // faca/sem perfil: botão direito vira pose de guarda, não ADS de firearm
      const g = st && st.profile.guard;
      if (g) {
        _guard.pos.fromArray(g.pos);
        _guard.quat.setFromEuler(_guardEuler.set(0, 0, g.roll || 0));
        return _guard;
      }
      return hipPose(gun);
    }
    const key = s.id + ':' + (gun.modelStatus || 'procedural');
    if (!st.poseCache.has(key)) st.poseCache.set(key, computePose(gun, s));
    return st.poseCache.get(key);
  }

  function cycleSight(gun) {
    const st = stateOf(gun);
    if (!st || st.profile.sights.length < 2) return null;
    st.sightIdx = (st.sightIdx + 1) % st.profile.sights.length;
    return activeSight(gun);
  }
  function invalidatePose(gun) { const st = stateOf(gun); if (st) st.poseCache.clear(); }

  /* referência de mira "usável": 0 enquanto não há nada alinhado na tela,
     1 quando o ADS está quase completo. O crosshair só some com isto > 0. */
  function sightRefK(gun, adsT) {
    if (!activeSight(gun)) return 0; // faca: crosshair nunca some
    return THREE.MathUtils.clamp((adsT - 0.75) / 0.2, 0, 1);
  }

  /* ---------- acessórios de mira construídos SOBRE o GLB (tecla T) ---------- */
  const MAT = {
    black: new THREE.MeshStandardMaterial({ color: 0x16191e, metalness: 0.6, roughness: 0.44 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x343a42, metalness: 0.82, roughness: 0.3 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x0a1013, roughness: 0.12, metalness: 0.4, transparent: true, opacity: 0.4, depthWrite: false }),
  };
  /* A CRUZ É COLIMADA, como a de uma luneta de verdade: o vidro a mostra na
     DIREÇÃO do cano, de onde quer que o olho a veja, e ela corre no vidro quando
     a cabeça sai do centro. Pintada no tubo, cada milímetro de olho fora do eixo
     a punha 18 cm longe do ponto de impacto a 50 m. Só no headset: no monitor o
     tiro sai do centro da tela. Cada fio nasce no centro do vidro, com o -Z dele
     no eixo da mira; `vidro` é o raio em que o desenho é recortado. */
  const colimada = { value: 0 };
  function reticleMat(color, vidro) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uColimada = colimada; sh.uniforms.uVidro = { value: vidro };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uColimada;\nvarying vec2 vNoVidro;')
        .replace('#include <project_vertex>', `
          vec3 centro = modelViewMatrix[3].xyz, eixo = -normalize(modelViewMatrix[2].xyz);
          vec3 corre = (eixo * dot(centro, eixo) - centro) * uColimada;   // zero com o olho no eixo
          transformed.xy += vec2(dot(corre, modelViewMatrix[0].xyz), dot(corre, modelViewMatrix[1].xyz));
          vNoVidro = transformed.xy;
          #include <project_vertex>`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uVidro;\nvarying vec2 vNoVidro;')
        .replace('#include <clipping_planes_fragment>', 'if (dot(vNoVidro, vNoVidro) > uVidro * uVidro) discard;\n#include <clipping_planes_fragment>');
    };
    mat.customProgramCacheKey = () => 'reticuloColimado';
    return mat;
  }
  function markGlass(obj) { obj.userData.sightGlass = true; return obj; }

  function buildSightAttachment(gun, sight, st) {
    const c = sightCoords(gun, sight);
    const [ex, ey] = c.eye;
    const g = new THREE.Group();
    g.userData.sightAttachment = true;
    if (sight.type === 'redDot') {
      const mz = sight.mountZ ?? 0.1;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.036, Math.max(0.012, ey - 0.03 - sight.mountY), 0.075), MAT.black);
      base.position.set(ex, (sight.mountY + ey - 0.03) / 2, mz);
      g.add(base);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 8, 16), MAT.black);
      ring.position.set(ex, ey, mz);
      g.add(ring);
      const lens = markGlass(new THREE.Mesh(new THREE.CircleGeometry(0.024, 16), MAT.glass));
      lens.position.set(ex, ey, mz);
      g.add(lens);
      const mat = reticleMat(0xff2222, 0.024);
      const dot = markGlass(new THREE.Mesh(new THREE.CircleGeometry(0.0035, 8), mat));
      dot.position.set(ex, ey, mz - 0.003);
      g.add(dot);
      st.reticles.push({ sight, mat });
    } else if (sight.type === 'scope' && sight.mountY !== undefined) { // luneta 2x do fuzil
      const mz = sight.mountZ ?? 0.05;
      for (const dz of [-0.055, 0.055]) {
        const mount = new THREE.Mesh(new THREE.BoxGeometry(0.022, Math.max(0.012, ey - sight.mountY), 0.028), MAT.black);
        mount.position.set(ex, (sight.mountY + ey) / 2, mz + dz);
        g.add(mount);
      }
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.2, 12, 1, true), MAT.black);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(ex, ey, mz);
      g.add(tube);
      for (const dz of [-0.1, 0.1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.005, 8, 16), MAT.black);
        ring.position.set(ex, ey, mz + dz);
        g.add(ring);
      }
      const mat = reticleMat(0x111111, 0.027);
      const h = markGlass(new THREE.Mesh(new THREE.PlaneGeometry(0.108, 0.0016), mat));
      h.position.set(ex, ey, mz);
      const v = markGlass(new THREE.Mesh(new THREE.PlaneGeometry(0.0016, 0.108), mat));
      v.position.set(ex, ey, mz - 0.001);
      g.add(h, v);
      st.reticles.push({ sight, mat });
    } else if (sight.type === 'scope') {
      /* luneta do próprio modelo: só a cruz, na PONTA DA FRENTE do tubo */
      const r = sight.lente || 0.026, mat = reticleMat(0x0a0a0a, r), z = c === sight ? c.front[2] : c.eye[2] - 0.006;
      for (const [w, h] of [[r * 4, 0.0007], [0.0007, r * 4]]) {
        const fio = markGlass(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat));
        fio.position.set(ex, ey, z);
        g.add(fio);
      }
      st.reticles.push({ sight, mat, grupo: g });
    } else {
      return null; // 'iron': a referência é a geometria da própria arma
    }
    return g;
  }

  /* ---------- mecanismos visuais (bind pose salvo; delta por frame) ---------- */
  /* ESTE GASTO É CONTRATO: aqui nascia o material dos blocos pretos que viraram
     peça do modelo. Isto roda no boot, com o `Math.random` seedado, e o UUID
     dele levava 4 números: sem eles, inimigos e alien nascem em outro lugar.
     Os outros quatro são os materiais do estojo, do cartucho e do foguete, que
     hoje saem da armaria com o material comum das armas. */
  for (let i = 0; i < 5; i++) THREE.MathUtils.generateUUID();
  function buildMechanisms(gun, st) {
    const M = st.profile.mechanisms || {};
    const reg = st.mech = {};
    if (M.trigger) {
      let obj;
      if (M.trigger.parte && gun.pecas) obj = gun.pecas[M.trigger.parte];
      if (obj) reg.trigger = { obj, baseQ: obj.quaternion.clone() }; // update()/mechState já guardam m.trigger?
    }
    if (M.energyCell && gun.parts.mag) {
      const obj = new THREE.Mesh(new THREE.BoxGeometry(...M.energyCell.size),
        new THREE.MeshStandardMaterial({ color: 0x05201f, emissive: 0x2ee6c8, emissiveIntensity: 1.3, roughness: 0.4 }));
      obj.position.fromArray(M.energyCell.off || [0, 0, 0]);
      gun.parts.mag.add(obj);
      reg.cell = { obj };
    }
    if (M.loadShell) { // cartucho que aparece na mão/porta durante a recarga
      const obj = forjarEstojo(true, true);
      obj.position.fromArray(M.loadShell.pos);
      obj.visible = false;
      gun.group.add(obj);
      reg.loadShell = { obj };
    }
    // a ogiva fica fora do tubo enquanto há munição
    if (M.loadedRocket && gun.pecas) reg.rocket = { obj: gun.pecas[M.loadedRocket.parte] };
    if (M.emitter) { // núcleo do plasma pulsa no disparo
      const mat = new THREE.MeshStandardMaterial({ color: 0x05201f, emissive: 0x2ee6c8, emissiveIntensity: 1.0, roughness: 0.4 });
      const obj = new THREE.Mesh(new THREE.SphereGeometry(M.emitter.r, 10, 8), mat);
      obj.position.fromArray(M.emitter.pos);
      gun.group.add(obj);
      reg.emitter = { mat };
    }
    reg.shellPort = !!M.shellPort;
  }

  /* ESTOJOS no mundo: limite fixo, tempo de vida, sem corpo de física. Saem pela
     janela do lado DIREITO DA ARMA (não da câmera: com a arma deitada na mão do
     headset o estojo saía para dentro dela). A 12 de bomba só cospe o dela
     quando a telha chega atrás; as outras, no tiro.
     UMA malha instanciada por tipo (fuzil e 12): era uma malha por estojo, e o
     fuzil em rajada punha até 16 desenhos a mais no quadro do tiroteio. O
     material é uma cópia do das armas (mesmo shader), só para o aquecimento
     ver a variante instanciada como coisa nova e ligá-la no menu. */
  const SHELLS = [], SHELL_MAX = 16, TELHA_ATRAS = 0.2;
  let estojos = null;
  const _mShell = new THREE.Matrix4(), _um = new THREE.Vector3(1, 1, 1), _qShell = new THREE.Quaternion(), _yShell = new THREE.Vector3(0, 1, 0);
  function malhasDosEstojos() {
    if (estojos) return estojos;
    noSeed(() => {
      const base = materialAcabado(), mat = base.clone();
      mat.onBeforeCompile = base.onBeforeCompile; mat.customProgramCacheKey = base.customProgramCacheKey;
      estojos = [0, 1].map(doze => {
        const molde = forjarEstojo(doze, false);
        const m = new THREE.InstancedMesh(molde.geometry, mat, SHELL_MAX);
        m.name = doze ? 'estojos-12' : 'estojos';
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false; m.castShadow = m.receiveShadow = false;
        m.count = 0; m.visible = false;
        return m;
      });
      for (let i = 0; i < SHELL_MAX; i++) SHELLS.push({ pos: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), spin: 0, ttl: 0, live: false, solto: false, doze: 0, idade: 0, gun: null, porta: null, espera: 0 });
    });
    return estojos;
  }
  function ejectShell(gun) {
    const st = stateOf(gun);
    if (!st || !st.mech || !st.mech.shellPort || !st.profile.anchors.ejection || !camera.parent) return;
    const doze = gun.pellets > 1 ? 1 : 0;
    const malhas = malhasDosEstojos();
    /* solto, e não no pai da câmera: em VR ela mora no rig, que anda com o jogador */
    let cena = camera.parent;
    while (cena.parent) cena = cena.parent;
    for (const m of malhas) if (m.parent !== cena) cena.add(m);
    let s = SHELLS.find(x => !x.live);
    if (!s) { s = SHELLS[0]; for (const x of SHELLS) if (x.idade > s.idade) s = x; }   // cheio: recicla o mais antigo
    s.doze = doze; s.idade = 0;
    s.gun = gun; s.porta = st.profile.anchors.ejection;
    s.espera = doze && !gun.auto ? TELHA_ATRAS : 0;
    s.ttl = 1.2; s.live = true; s.solto = false;
    if (!s.espera) soltar(s);
    escreverEstojos();
  }
  function soltar(s) {
    const g = s.gun.group;
    g.updateWorldMatrix(true, false);
    s.pos.fromArray(s.porta).applyMatrix4(g.matrixWorld);
    g.getWorldQuaternion(s.q);
    s.vel.set(1.7 + Math.random() * 0.8, 1.2 + Math.random() * 0.7, 0.5).applyQuaternion(s.q);
    s.spin = 9 + Math.random() * 10;
    s.solto = true;
  }
  /* os soltos de cada tipo, em fila no começo da malha dele */
  function escreverEstojos() {
    if (!estojos) return;
    const n = [0, 0];
    for (const s of SHELLS) {
      if (!s.live || !s.solto) continue;
      estojos[s.doze].setMatrixAt(n[s.doze]++, _mShell.compose(s.pos, s.q, _um));
    }
    for (let k = 0; k < 2; k++) {
      const m = estojos[k];
      if (n[k] || m.count) m.instanceMatrix.needsUpdate = true;
      m.count = n[k]; m.visible = n[k] > 0;
    }
  }
  function updateShells(dt) {
    if (!estojos) return;
    for (const s of SHELLS) {
      if (!s.live) continue;
      s.idade += dt;
      if (s.espera > 0) { s.espera -= dt; if (s.espera <= 0) soltar(s); continue; }
      s.ttl -= dt;
      if (s.ttl <= 0) { s.live = false; continue; }
      s.vel.y -= 9.8 * dt;
      s.pos.addScaledVector(s.vel, dt);
      s.q.multiply(_qShell.setFromAxisAngle(_yShell, s.spin * dt)).multiply(_qShell.setFromAxisAngle(_xAxis, s.spin * 0.6 * dt));
    }
    escreverEstojos();
  }

  /* o que a mão leva até a arma na recarga: o próprio carregador dela, ou o
     cartucho. Malha com a geometria e o material do desenho. */
  function municaoNaMao(gun) {
    const st = stateOf(gun), m = st && st.mech;
    if (!m) return null;
    const no = gun.pecas && gun.pecas.mag;
    return m.loadShell ? m.loadShell.obj : m.cell ? m.cell.obj : (no && no.children.find(o => o.isMesh)) || null;
  }

  function attachComplements(gun) { noSeed(() => montarComplementos(gun)); }
  function montarComplementos(gun) {
    const st = stateOf(gun);
    if (!st || st.built) return;
    st.built = true;
    // empunhadura: as âncoras das mãos (alvos do IK do fpbody) vêm do perfil
    const A = ancoras(gun), E = st.profile.empunha || {}, P = gun.parts;
    if (P.handR && E.r) poeMao(gun, P.handR, _v3.fromArray(A.gripR), E.r, 1);
    if (P.handL && E.l) poeMao(gun, P.handL, _v3.fromArray(A.supportHand), E.l, -1);
    /* o nó do carregador vai para o POÇO do modelo desenhado: é dele que o
       pente sai e é nele que a mão de recarga tem de chegar (MAGWELL_MAX). O
       que o weaponmodels já pendurou ali fica parado no mundo. */
    const poco = (st.profile.mechanisms || {}).mag;
    if (poco && P.mag && gun.modelStatus !== 'fallback') {
      const presos = P.mag.children.filter(o => o.userData.importedWeaponModel);
      for (const o of presos) gun.group.attach(o);
      P.mag.position.fromArray(poco.pos);
      P.mag.rotation.set(0, 0, 0);
      P.mag.userData.base = { y: poco.pos[1], rx: 0 };
      P.mag.updateMatrixWorld(true);
      for (const o of presos) P.mag.attach(o);
    }
    for (const s of st.profile.sights) {
      const mesh = buildSightAttachment(gun, s, st);
      if (mesh) {
        s.mesh = mesh;
        mesh.visible = false;
        gun.group.add(mesh);
      }
    }
    buildMechanisms(gun, st);
    applySightVisibility(gun);
  }

  function applySightVisibility(gun) {
    const st = stateOf(gun);
    if (!st) return;
    const act = activeSight(gun);
    for (const s of st.profile.sights) if (s.mesh) s.mesh.visible = s === act;
    invalidatePose(gun);
  }

  /* por frame: retículo do acessório (só com a janela alinhada) + mecanismos.
     Tudo idempotente a partir do estado (lastShot/cycleT/reloading) — nada
     acumula, então troca/cancelamento restauram sozinhos o bind pose. */
  const _trigQ = new THREE.Quaternion();
  const _xAxis = new THREE.Vector3(1, 0, 0);
  function update(dt, t, gun, adsT) {
    updateShells(dt);
    const st = stateOf(gun);
    if (!st) return;
    const act = activeSight(gun);
    const k = sightRefK(gun, adsT);
    for (const r of st.reticles) {
      r.mat.opacity = r.sight === act ? k * 0.95 : 0;
      if (r.grupo) r.grupo.visible = r.mat.opacity > 0;   // a cruz da luneta só existe mirando
    }
    const mech = st.mech;
    if (!mech) return;
    const fireK = THREE.MathUtils.clamp(1 - (t - gun.lastShot) / 0.12, 0, 1);
    if (mech.trigger) {
      const { obj, baseQ } = mech.trigger;
      obj.quaternion.copy(baseQ).multiply(_trigQ.setFromAxisAngle(_xAxis, -fireK * 0.35));
    }
    if (mech.rocket) mech.rocket.obj.visible = gun.mag > 0; // some no tiro, volta no finishReload
    if (mech.emitter) mech.emitter.mat.emissiveIntensity = 1.0 + fireK * 3.5;
    if (mech.loadShell) {
      let vis = false;
      if (gun.reloading && !gun.recargaNaMao) { // aparece em pulsos, no ritmo da mão indo à porta
        const rk = THREE.MathUtils.clamp(1 - (gun.reloadEnd - t) / gun.reloadTime, 0, 1);
        vis = rk > 0.2 && rk < 0.92 && Math.sin(rk * Math.PI * 5) > 0.15;
      }
      mech.loadShell.obj.visible = vis;
    }
  }

  function status() {
    return arsenal.map((gun, idx) => ({
      idx, name: gun.name, model: gun.modelStatus || 'procedural',
      sight: (activeSight(gun) || { id: null }).id,
      sights: stateOf(gun) ? stateOf(gun).profile.sights.length : 0,
    }));
  }
  function inspect(idx) {
    const st = stateOf(arsenal[idx]);
    return st ? st.profile : null;
  }
  /* estado VIVO dos mecanismos (leitura p/ QA): transform atual de cada peça */
  function mechState(idx) {
    const gun = arsenal[idx];
    const st = stateOf(gun);
    if (!st || !st.mech) return null;
    const m = st.mech;
    return {
      trigger: m.trigger ? m.trigger.obj.quaternion.toArray().map(v => +v.toFixed(5)) : null,
      boltZ: gun.parts.bolt ? +gun.parts.bolt.position.z.toFixed(5) : null,
      boltAuthority: gun.parts.bolt ? (gun.parts.bolt.userData.authority || 'procedural') : null,
      magY: gun.parts.mag ? +gun.parts.mag.position.y.toFixed(5) : null,
      magAuthority: gun.parts.mag ? (gun.parts.mag.userData.authority || 'procedural') : null,
      pumpZ: gun.parts.pump ? +gun.parts.pump.position.z.toFixed(5) : null,
      pumpZ0: gun.parts.pump ? +gun.parts.pump.userData.z0.toFixed(5) : null,
      loadShellVisible: m.loadShell ? m.loadShell.obj.visible : null,
      rocketVisible: m.rocket ? m.rocket.obj.visible : null,
      emitterIntensity: m.emitter ? +m.emitter.mat.emissiveIntensity.toFixed(3) : null,
      shellPort: m.shellPort,
    };
  }

  /* métricas de alinhamento em mundo/câmera — só leitura, para QA/testes. */
  function getAlignmentMetrics(idx, sightId) {
    const gun = arsenal[idx];
    const st = stateOf(gun);
    if (!st) return null;
    const s = sightId ? st.profile.sights.find(x => x.id === sightId) : activeSight(gun);
    if (!s) return null;
    const c = sightCoords(gun, s);
    gun.group.updateWorldMatrix(true, false);
    camera.updateMatrixWorld(true);
    const eyeW = new THREE.Vector3().fromArray(c.eye).applyMatrix4(gun.group.matrixWorld);
    const frontW = new THREE.Vector3().fromArray(c.front).applyMatrix4(gun.group.matrixWorld);
    const axis = frontW.clone().sub(eyeW).normalize();
    const camDir = camera.getWorldDirection(new THREE.Vector3());
    const ndcFront = frontW.clone().project(camera);
    const ndcEye = eyeW.clone().project(camera);
    return {
      sight: s.id,
      angleErrDeg: THREE.MathUtils.radToDeg(axis.angleTo(camDir)),
      ndcFront: [ndcFront.x, ndcFront.y],
      ndcEye: [ndcEye.x, ndcEye.y],
      eyeCam: eyeW.applyMatrix4(camera.matrixWorldInverse).toArray(),
    };
  }

  return {
    colimar: sim => { colimada.value = sim ? 1 : 0; },
    adsPose, hipPose, activeSight, cycleSight, invalidatePose, sightRefK,
    miras: gun => (stateOf(gun) ? stateOf(gun).profile.sights.length : 0),
    status, inspect, ancoras, mechState, getAlignmentMetrics,
    attachComplements, applySightVisibility, update, ejectShell, municaoNaMao,
    get shellsAlive() { return SHELLS.filter(s => s.live).length; }, // QA/pool
    shellMax: SHELL_MAX,
    /* as duas malhas instanciadas: o game.js as aquece no menu */
    estojos: malhasDosEstojos,
  };
}
