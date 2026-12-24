/* ESQUELETOS: moram em ruína, torre e cabana, e guardam o lugar deles. Um por
   lugar. Percebem por visão e som, vêm até dois de cada vez, erram o golpe em
   quem sai da frente, perdem o rastro e voltam para casa (js/mente.js decide,
   js/passo.js anda). Até 23/12/2026 os sete sabiam onde o jogador estava, de
   qualquer distância, e voltavam 20 s depois de morrer: era o enxame.
   Modelo GLB com rig — caminhada, empunhadura e ataque são animados
   proceduralmente nos ossos. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { meleeBlocked, noHelicoptero, linhaLivre, corpoEmSolido } from './aihelpers.js';
import { diretorDe, sorteador, novaMente, pensar, provocar, anguloCurto, PESO } from './mente.js';
import { criarPasso, novoPasso } from './passo.js';
import { fundirPorAtlas, noSeed } from './meshutils.js';
import { pularEscondido, ossosSoNoDesenho } from './matrizes.js';

/* Mapa de eixos do rig (Sketchfab exporta em T-pose; tudo abaixo foi
   validado EMPIRICAMENTE com capturas por eixo — não confiar em intuição):
   - braço D (armR):   z<0 baixa da T-pose; x<0 avança, x>0 recua
   - antebraço D:      x<0 flexiona o cotovelo (mão sobe à frente)
   - braço E (armL):   x<0 baixa da T-pose; z segue o balanço frente/trás
   - coxas (thL/thR):  z>0 avança a perna (sagital); x abre lateral (NÃO usar)
   - panturrilhas:     x>0 dobra o joelho pra trás; z torce lateral (NÃO usar)
   - PÉS: filhos do rootJoint, NÃO das panturrilhas — girar a perna não move
     a bota. A passada é feita por translação local do osso do pé:
     -y avança, +z levanta; rotação x>0 = ponta da bota pra baixo.
   - a cimitarra do GLB (malha Circle_3) é 100% rígida em Hand.R e aponta
     na continuação do antebraço — é a única espada (não há malha procedural) */
const _poseEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _poseQuat = new THREE.Quaternion();

function smooth01(v) {
  const x = THREE.MathUtils.clamp(v, 0, 1);
  return x * x * (3 - 2 * x);
}

function canonicalBoneName(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function collectBones(root) {
  const byName = new Map();
  root.traverse(o => {
    if (o.isBone) byName.set(canonicalBoneName(o.name), o);
  });
  const pick = (...candidates) => {
    for (const candidate of candidates) {
      const exact = byName.get(canonicalBoneName(candidate));
      if (exact) return exact;
    }
    const normalized = candidates.map(canonicalBoneName);
    for (const [name, bone] of byName) {
      if (normalized.some(candidate => name.includes(candidate))) return bone;
    }
    return null;
  };
  return {
    hips: pick('Hips_Armature', 'Pelvis_Armature', 'Root_Armature'),
    spine: pick('Spine_Armature', 'Spine1_Armature'),
    chest: pick('Spine2_Armature', 'Chest_Armature', 'UpperSpine_Armature'),
    neck: pick('Neck_Armature'),
    head: pick('Head_Armature'),
    jaw: pick('Jaw2_Armature', 'Jaw_Armature'),
    shoulderL: pick('Shoulder.L_Armature', 'ShoulderL_Armature', 'Clavicle.L_Armature'),
    shoulderR: pick('Shoulder.R_Armature', 'ShoulderR_Armature', 'Clavicle.R_Armature'),
    armL: pick('Upperarm.L_Armature', 'UpperarmL_Armature'),
    armR: pick('Upperarm.R_Armature', 'UpperarmR_Armature'),
    foreL: pick('Forearm.L_Armature', 'Lowerarm.L_Armature', 'ForearmL_Armature'),
    foreR: pick('Forearm.R_Armature', 'Lowerarm.R_Armature', 'ForearmR_Armature'),
    handL: pick('Hand.L_Armature', 'HandL_Armature'),
    handR: pick('Hand.R_Armature', 'HandR_Armature'),
    thL: pick('Thigh.L_Armature', 'ThighL_Armature'),
    thR: pick('Thigh.R_Armature', 'ThighR_Armature'),
    calfL: pick('Calf.L_Armature', 'Shin.L_Armature', 'Lowerleg.L_Armature'),
    calfR: pick('Calf.R_Armature', 'Shin.R_Armature', 'Lowerleg.R_Armature'),
    footL: pick('Foot.L_Armature', 'FootL_Armature'),
    footR: pick('Foot.R_Armature', 'FootR_Armature'),
    toeL: pick('Toe.L_Armature', 'ToeL_Armature'),
    toeR: pick('Toe.R_Armature', 'ToeR_Armature'),
  };
}

function rememberRestPose(sk) {
  sk.rest = new Map();
  for (const bone of Object.values(sk.bones)) {
    if (bone && !sk.rest.has(bone)) {
      sk.rest.set(bone, {
        quaternion: bone.quaternion.clone(),
        position: bone.position.clone(),
      });
    }
  }
}

/* fases do golpe do frame corrente (ver animateSkeleton) */
let _aP = -1, _aW = 0, _aC = 0, _aR = 0;
function attackValue(carry, raised, strike) {
  if (_aP < 0) return carry;
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(THREE.MathUtils.lerp(carry, raised, _aW), strike, _aC),
    carry,
    _aR
  );
}

function poseBone(sk, bone, x = 0, y = 0, z = 0) {
  if (!bone) return;
  const rest = sk.rest.get(bone);
  if (!rest) return;
  _poseEuler.set(x, y, z, 'XYZ');
  _poseQuat.setFromEuler(_poseEuler);
  bone.quaternion.copy(rest.quaternion).multiply(_poseQuat);
}

/* pés são filhos do rootJoint: a passada é translação local + pitch */
function poseFoot(sk, bone, fwd, lift, pitch) {
  if (!bone) return;
  const rest = sk.rest.get(bone);
  if (!rest) return;
  _poseEuler.set(pitch, 0, 0, 'XYZ');
  _poseQuat.setFromEuler(_poseEuler);
  bone.quaternion.copy(rest.quaternion).multiply(_poseQuat);
  bone.position.copy(rest.position);
  bone.position.y -= fwd;
  bone.position.z += lift;
}

function animateSkeleton(sk, dt, t, moving) {
  if (!sk.bones || !sk.rest) return;
  const b = sk.bones;
  const targetMove = moving && !sk.attacking ? 1 : 0;
  sk.moveBlend += (targetMove - sk.moveBlend) * (1 - Math.exp(-10 * dt));
  /* a passada sai da DISTÂNCIA andada, não do relógio: com relógio o pé
     patinava a cada mudança de velocidade. 2,16 m por ciclo é o que o balanço
     do pé deste rig cobre no chão. */
  sk.phase += sk.passo.andou * Math.PI * 2 / 2.16; sk.passo.andou = 0;

  const walk = sk.moveBlend;
  const stride = Math.sin(sk.phase); // >0: perna E à frente
  const step = Math.cos(sk.phase);
  const swingL = Math.max(0, step);   // perna E no ar (indo pra frente)
  const swingR = Math.max(0, -step);  // perna D no ar
  const idle = Math.sin(t * 1.55 + sk.idlePhase);

  let attackP = -1;
  let wind = 0, cut = 0, recover = 0;
  if (sk.attacking) {
    attackP = THREE.MathUtils.clamp(sk.attackT / sk.attackDuration, 0, 1);
    wind = smooth01(attackP / 0.32);
    cut = smooth01((attackP - 0.32) / 0.27);
    recover = smooth01((attackP - 0.59) / 0.41);
  }

  // as fases do golpe passam por variáveis de módulo e `attackValue` vive
  // FORA da função: era uma closure nova por esqueleto POR FRAME (7 por
  // frame). animateSkeleton não é reentrante, então o estado é seguro.
  _aP = attackP; _aW = wind; _aC = cut; _aR = recover;

  // twist do torso no strike é pequeno de propósito: spine+chest giram o
  // frame do ombro inteiro e arrastariam a lâmina pra fora do eixo do player
  const chestTwist = attackValue(-stride * 0.045 * walk, -0.34, 0.12);
  const bodyLean = 0.04 * walk + attackValue(0, -0.08, 0.13);
  const bob = Math.abs(step) * 0.035 * walk + idle * 0.006;
  sk.model.position.y = sk.modelBaseY + bob;
  sk.model.quaternion.copy(sk.modelBaseQuaternion);
  _poseEuler.set(bodyLean, 0, -stride * 0.018 * walk, 'XYZ');
  sk.model.quaternion.multiply(_poseQuat.setFromEuler(_poseEuler));

  poseBone(sk, b.hips,
    0,
    -chestTwist * 0.25 + stride * 0.035 * walk,
    -stride * 0.055 * walk);
  poseBone(sk, b.spine,
    bodyLean * 0.35,
    chestTwist * 0.55,
    stride * 0.035 * walk);
  poseBone(sk, b.chest,
    bodyLean * 0.55,
    chestTwist,
    -stride * 0.04 * walk);
  poseBone(sk, b.neck,
    -bodyLean * 0.3 + idle * 0.01,
    -chestTwist * 0.22,
    -stride * 0.015 * walk);
  poseBone(sk, b.head,
    idle * 0.018 + (cut - recover) * 0.04,
    -chestTwist * 0.18,
    -stride * 0.012 * walk);

  // pernas: coxa balança no Z (sagital), joelho dobra no X da panturrilha
  // durante o balanço; o pé (preso ao root) faz a passada por translação
  poseBone(sk, b.thL, 0, 0, stride * 0.5 * walk);
  poseBone(sk, b.thR, 0, 0, -stride * 0.5 * walk);
  poseBone(sk, b.calfL, (0.08 + swingL * 0.9) * walk, 0, 0);
  poseBone(sk, b.calfR, (0.08 + swingR * 0.9) * walk, 0, 0);
  poseFoot(sk, b.footL, stride * 2.0 * walk, swingL * 0.85 * walk, -stride * 0.22 * walk);
  poseFoot(sk, b.footR, -stride * 2.0 * walk, swingR * 0.85 * walk, stride * 0.22 * walk);

  poseBone(sk, b.shoulderL, 0, -chestTwist * 0.18, 0);
  poseBone(sk, b.shoulderR, 0, -chestTwist * 0.12, 0);
  // braço E: rest é T-pose — baixa ~70° SEMPRE, balança em contrafase
  poseBone(sk, b.armL,
    -1.22 + attackValue(0, 0.25, -0.15),
    0,
    attackValue(stride * 0.3 * walk, -0.35, 0.3));
  poseBone(sk, b.foreL, 0, 0, attackValue(-0.3, -0.55, -0.15));

  // braço D (cimitarra): a lâmina sai PERPENDICULAR ao punho (-Z da mão),
  // então o pitch dela = flexão do cotovelo + x do punho. Carry = braço
  // baixo, cotovelo dobrado, lâmina diagonal pra cima; windup arma sobre o
  // ombro; strike varre pra frente e termina com a lâmina no player
  // (~15° abaixo da horizontal — resolvido analiticamente e validado)
  poseBone(sk, b.armR,
    attackValue(-0.25 + stride * 0.06 * walk, 0.75, -0.3),
    attackValue(0, -0.15, 0),
    attackValue(-1.12, -0.45, -1.0));
  poseBone(sk, b.foreR, attackValue(-0.95, -1.45, -0.25), 0, 0);
  poseBone(sk, b.handR,
    attackValue(0, -0.2, 0.56),
    attackValue(0.55, 0.35, 0),
    0);

  const jawOpen = Math.max(
    sk.targetDistance < 12 ? Math.max(0, Math.sin(t * 9 + sk.idlePhase)) * 0.2 : 0,
    sk.attacking ? Math.sin(Math.min(1, attackP / 0.45) * Math.PI) * 0.32 : 0
  );
  poseBone(sk, b.jaw, jawOpen, 0, 0);
}

export function createSkeletons(deps) {
  const { rand, TAU, heightAt, groundAt = null, retaNoRelevo = null, WATER_LEVEL, SFX, scene, csmMat, addScore, addKillFeed,
    player, playerDamage, extraTargets, Pickups, Structures, obstaclesNear, state = null, lastShotInfo = null, worldSeed = 424242 } = deps;

  const COUNT = 7, HP = 90, MELEE_DMG = 12, MELEE_RANGE = 1.8;
  /* o golpe se anuncia: a espada sobe, range, e só desce aos 0,55 s. A mira
     trava na subida, então um passo para o lado ou para trás sai dele */
  const ATTACK_DURATION = 1.15, HIT_AT = 0.48, TRAVA_AT = 0.3;
  const MIN_SPAWN_SEPARATION = 24;
  const CEREBRO = { alcance: 38, ouve: 45, anda: 1.35, corre: 3.3, peso: PESO.esqueleto, golpe: MELEE_RANGE,
    cerco: 7.5, coleira: 60, procura: 11, passeio: 6 };
  const VOLTA_S = [150, 210], LONGE_M = 70;      // lugar limpo fica limpo
  const list = [];
  const sorte = sorteador(worldSeed ^ 0x5E1E70);
  const D = diretorDe(player);
  const passo = criarPasso({ Structures, obstaclesNear, heightAt, groundAt, WATER_LEVEL });
  let enabled = true;

  const mundo3 = { Structures, heightAt, retaNoRelevo, obstaclesNear };
  const _de = new THREE.Vector3(), _ate = new THREE.Vector3();
  const veJogador = p => {
    _de.set(p.x, p.y + 1.75, p.z);
    _ate.copy(player.pos); _ate.y += 1.55 - 0.55 * (player.crouchT || 0);
    return linhaLivre(_de, _ate, mundo3);
  };
  const mundo = { player, ve: veJogador, alcancavel: true, escuro: 0, tiro: lastShotInfo, agora: 0 };

  /* nascer e renascer (js/game.js chama no solo em VR, na entrada e no JOGAR DE
     NOVO): 15 s em que ninguém percebe nem ataca, e quem vinha atrás desiste */
  function iniciarOnboarding() {
    D.graca(15);
    for (const sk of list) { sk.mente.medo = 0; if (sk.mente.casa) { sk.mente.estado = 'VOLTA'; sk.mente.desde = D.relogio; } }
  }

  const api = { list, update, setEnabled, iniciarOnboarding, modelReady: false, diretor: D };

  function setEnabled(value) {
    enabled = !!value;
    for (const sk of list) {
      sk.enabled = enabled;
      sk.group.visible = enabled && sk.alive;
    }
  }

  const serve = (x, z) => Math.abs(x) < 520 && Math.abs(z) < 520 && heightAt(x, z) > WATER_LEVEL + 0.5 &&
    list.every(sk => !sk.mente.casa || Math.hypot(x - sk.mente.casa.x, z - sk.mente.casa.z) >= MIN_SPAWN_SEPARATION) &&
    !corpoEmSolido(_de.set(x, heightAt(x, z), z), 0.6, 1.9, Structures) &&
    !(typeof obstaclesNear === 'function' && obstaclesNear(x, z).some(o => o.corpo !== false && Math.hypot(o.x - x, o.z - z) < o.r + 0.6));
  /* A CASA de cada um: ruína, torre ou cabana do mapa, a mais afastada das que
     já têm dono; sem construção que sirva, um ponto seco qualquer */
  function acharCasa(cx, cz) {
    const sitios = ((Structures && Structures.sites) || []).filter(s => (s.type === 'ruína' || s.type === 'torre' || s.type === 'cabana')
      && Math.hypot(s.x - cx, s.z - cz) > 75);
    const folga = s => Math.min(...list.map(sk => (sk.mente.casa ? Math.hypot(s.x - sk.mente.casa.x, s.z - sk.mente.casa.z) : 1e4)), 1e4);
    sitios.sort((a, b) => folga(b) - folga(a) || a.x - b.x);
    for (const s of sitios) {
      if (folga(s) < MIN_SPAWN_SEPARATION + 12) break;
      for (let i = 0; i < 16; i++) {
        const a = sorte(TAU), r = s.r + 1 + (i % 4), x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
        if (serve(x, z)) return { x, z };
      }
    }
    for (let i = 0; i < 24; i++) {
      const a = sorte(TAU), r = sorte(90, 460), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (serve(x, z)) return { x, z };
    }
    for (const r of [90, 275, 460]) for (let i = 0; i < 48; i++) {
      const a = i / 48 * TAU, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (serve(x, z)) return { x, z };
    }
    return { x: cx + 90, z: cz };
  }

  function makeSkeleton() {
    const g = new THREE.Group();
    g.visible = false;
    scene.add(pularEscondido(g));
    const sk = {
      group: g, alive: false, enabled, hp: 0, yaw: 0, phase: rand(TAU), idlePhase: rand(TAU),
      side: list.length % 2 ? 1 : -1, // lado fixo do contorno (metade pra cada)
      hitT: 0, respawnT: 0, groanT: rand(6), bones: null, rest: null,
      mente: novaMente(sorte), passo: novoPasso(), casa: null, espera: 0,
      get estado() { return this.mente.estado; },
      model: null, modelBaseY: 0, modelBaseQuaternion: new THREE.Quaternion(),
      moveBlend: 0, attacking: false, attackT: 0, attackHit: false,
      attackDuration: ATTACK_DURATION, targetDistance: Infinity,
      sph: [{ c: new THREE.Vector3(), r: 0.45, part: 'body' }, { c: new THREE.Vector3(), r: 0.28, part: 'head' }],
      pos() { return g.position; },
      hitSpheres() {
        this.sph[0].c.set(g.position.x, g.position.y + 1.05, g.position.z);
        this.sph[1].c.set(g.position.x, g.position.y + 1.7, g.position.z);
        return this.sph;
      },
      damage(dmg) {
        if (!this.alive || !this.enabled) return false;
        this.hp -= dmg;
        provocar(this.mente, player, D);
        if (this.hp <= 0) {
          this.alive = false;
          this.attacking = false;
          this.group.visible = false;
          this.respawnT = sorte(...VOLTA_S);
          D.morreu(this.mente, this.targetDistance);
          addScore(90, true);
          addKillFeed('<b>Você</b> ▸ Esqueleto');
          Pickups.drop(g.position, false, 'esqueleto');   // todo inimigo entrega (js/recompensa.js)
          return true;
        }
        return false;
      },
    };
    list.push(sk);
    extraTargets.push(sk);
    return sk;
  }
  for (let i = 0; i < COUNT; i++) makeSkeleton();

  new GLTFLoader().load('/assets/models/skeleton.v1.glb', gltf => {
    const proto = gltf.scene;
    const box = new THREE.Box3().setFromObject(proto);
    const size = box.getSize(new THREE.Vector3());
    const s = 2.25 / size.y; // esqueleto de 2,25m — maior que o player: dá medo
    /* PERF: as QUATRO submalhas do GLB (corpo, crânio, pélvis, cimitarra)
       têm materiais IDÊNTICOS — `MeshPhysicalMaterial` branco, rugosidade 1,
       metalicidade 0, sem nenhum outro mapa — e o que as separa é só a
       textura de 256×256 de cada uma. Quatro malhas por esqueleto vezes sete
       esqueletos são 28 draw calls POR OLHO com todos na tela; medido em
       sessão immersive-vr, 8 estéreo por esqueleto visível. `fundirPorAtlas`
       junta as quatro texturas num atlas 2×2 e as quatro geometrias numa
       SkinnedMesh só — 4 calls viram 1 (ver js/meshutils.js, inclusive a
       correção de espaço de bind: este GLB traz uma skin por submalha, com
       `inverseBindMatrices` diferentes apesar da MESMA lista de 37 ossos).

       DEPOIS do `box` acima de propósito, e o MOTIVO ESTAVA ESCRITO ERRADO
       aqui — corrigido depois de ler o three r185 linha a linha.
       `SkinnedMesh.computeBoundingBox` É ciente da pose: ele passa por
       `getVertexPosition` → `applyBoneTransform` e usa `bones[].matrixWorld`.
       O que acontece de verdade é CACHE: `Box3.expandByObject` usa
       `object.boundingBox` quando ela já existe, e só a computa quando é
       `null` — depois disso ela NUNCA é invalidada, nem quando a pose muda.
       Então a caixa congela na primeira pose em que alguém a pediu.
       Aqui isso continua sendo a ordem certa: a correção de bind reescreve a
       posição de bind, e fundir antes mudaria `size.y` e, com ele, a escala e
       a altura de todo esqueleto do mapa. O que muda é a explicação — e ela
       importa, porque quem lesse "posição crua" concluiria que basta repor a
       pose antes de medir, quando o que é preciso é INVALIDAR a caixa
       (`mesh.boundingBox = null`) ou medir por OSSO. */
    const fundido = fundirPorAtlas(proto, { boundsFactor: 2.1 });
    if (!fundido) console.warn('[esqueletos] atlas recusado: as submalhas voltaram a custar uma draw call cada');
    /* PERF: o rig vinha com frustumCulled=false e seus 4 meshes eram enviados
       às 4 cascatas mesmo fora delas. Calcula o skin UMA vez no protótipo; os
       clones copiam a esfera. 2,1× cobre o extremo medido da cimitarra no
       strike (mínimo 1,968×) e ainda deixa 11 cm de margem em escala real.
       (A malha fundida já sai com a esfera inflada — o laço pula ela.) */
    proto.traverse(o => {
      if (!o.isSkinnedMesh || (fundido && o === fundido.malha)) return;
      o.computeBoundingSphere();
      if (o.boundingSphere) o.boundingSphere.radius *= 2.1;
    });
    const preparedMaterials = new Set();
    for (const sk of list) {
      /* `noSeed` PORQUE ISTO É O CONTRATO MAIS CARO DO REPOSITÓRIO. `cloneRig`
         cria um `Object3D` por osso, e todo `Object3D` gasta 4 números do
         `Math.random` seedado no UUID: sem a cerca, a quantidade de esqueletos
         entra na ORDEM DE CONSUMO do stream global e desloca o worldgen de
         todos os jogadores. Hoje isso não quebra nada porque a criação
         acontece depois de sítios/inimigos/boss/alien — ou seja, segura por
         ORDEM DE EXECUÇÃO, não por construção. Qualquer fatiamento de boot que
         mova esta linha para cima quebraria o mundo em silêncio.
         Conferido com test/carregamento-determinismo.test.js: a impressão
         digital do mundo não muda com a cerca. */
      const root = noSeed(() => cloneRig(proto)); // rig compartilhado quebra com .clone() comum
      root.scale.setScalar(s);
      root.position.y = -box.min.y * s; // pés no chão do grupo
      root.traverse(o => {
        if (o.isMesh || o.isSkinnedMesh) {
          o.castShadow = true;
          o.frustumCulled = true; // sphere skinned conservadora preparada acima
          const materials = Array.isArray(o.material) ? o.material : [o.material];
          for (const material of materials) {
            if (material && !preparedMaterials.has(material)) {
              preparedMaterials.add(material);
              csmMat(material);
            }
          }
        }
      });
      sk.model = root;
      sk.modelBaseY = root.position.y;
      sk.modelBaseQuaternion.copy(root.quaternion);
      sk.bones = collectBones(root);
      ossosSoNoDesenho(root);
      rememberRestPose(sk);
      sk.group.add(root);

      if (sk === list[0]) {
        const required = ['thL', 'thR', 'calfL', 'calfR', 'armR', 'foreR', 'handR', 'head'];
        const missing = required.filter(name => !sk.bones[name]);
        if (missing.length) console.warn('[esqueletos] ossos não encontrados:', missing.join(', '));
      }

      nascer(sk);
    }
    api.modelReady = true;
  }, undefined, e => console.warn('[esqueletos] modelo não carregou', e));

  function nascer(sk) {
    if (!sk.casa) { sk.casa = acharCasa(player.pos.x, player.pos.z); sk.mente.casa = { ...sk.casa }; }
    const { x, z } = sk.casa, m = sk.mente;
    sk.group.position.set(x, heightAt(x, z), z);
    m.casa = { x, z }; m.px = x; m.pz = z; m.estado = 'POSTO'; m.medo = 0; m.vendo = false; m.voltas = 0; m.ate = D.relogio + sorte(1, 8); m.base = sorte(TAU);
    Object.assign(sk.passo, novoPasso()); sk.passo.yaw = sk.yaw = m.base;
    sk.hp = HP; sk.alive = true;
    sk.attacking = false; sk.attackT = 0; sk.attackHit = false; sk.moveBlend = 0; sk.hitT = 0;
    sk.group.visible = enabled;
  }
  // a casa fora da vista e longe: ninguém brota na frente do jogador
  function podeVoltar(sk) {
    const d = Math.hypot(player.pos.x - sk.casa.x, player.pos.z - sk.casa.z);
    if (d < LONGE_M) return false;
    if (d > 150) return true;
    return !veJogador(_ate2.set(sk.casa.x, heightAt(sk.casa.x, sk.casa.z), sk.casa.z));
  }
  const _ate2 = new THREE.Vector3();

  function update(dt, t) {
    if (!enabled) return;
    D.passo(t);
    // no helicóptero ninguém caça nem acerta (js/aihelpers.js:noHelicoptero)
    const alcancavel = mundo.alcancavel = !player.dead && !noHelicoptero(state);
    mundo.agora = t; mundo.escuro = (scene.userData && scene.userData.noite) || 0;
    for (const sk of list) {
      const g = sk.group;
      if (!sk.alive) {
        if (!api.modelReady) continue;
        sk.respawnT -= dt;
        if (sk.respawnT <= 0 && !player.dead) { if (!sk.casa || podeVoltar(sk)) nascer(sk); else sk.respawnT = 3; }
        continue;
      }
      const p = g.position, m = sk.mente, c = sk.passo;
      /* longe de todo mundo o passo é mais grosso: a névoa fecha em 300 m */
      let q = dt;
      const dP = sk.targetDistance = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
      if (dP > 140 && dt > 0) { sk.espera += dt; if (sk.espera < 0.1) continue; q = sk.espera; sk.espera = 0; }
      pensar(m, CEREBRO, p, c.yaw, q, D, mundo, sorte);

      if (sk.attacking) {
        const k = sk.attackT / ATTACK_DURATION, trava = k > TRAVA_AT;
        // vira devagar enquanto ergue; na descida avança meio passo e não corrige mais
        const x = p.x + Math.sin(c.yaw), z = p.z + Math.cos(c.yaw);
        passo.andar(c, p, trava && k < HIT_AT && dP > 1.1 ? { x, z } : null, 2.2, q,
          { olhar: trava ? c.yaw : Math.atan2(player.pos.x - p.x, player.pos.z - p.z), giro: 3.2, vizinhos: list, eu: sk });
      } else {
        passo.andar(c, p, m.destino, m.vel, q, { olhar: m.olhar, giro: m.estado === 'CACA' ? 6 : 3.2, vizinhos: list, eu: sk,
          chega: m.estado === 'CACA' ? 1.1 : 0.7 });
        m.preso = c.preso;
      }
      sk.yaw = c.yaw; g.rotation.y = sk.yaw;

      sk.hitT = Math.max(0, sk.hitT - q);
      if (sk.attacking) {
        sk.attackT += q;
        const attackP = sk.attackT / ATTACK_DURATION;
        if (!sk.attackHit && attackP >= HIT_AT) {
          sk.attackHit = true;
          const hitDx = player.pos.x - p.x, hitDz = player.pos.z - p.z, hd = Math.hypot(hitDx, hitDz);
          // a lâmina desce na frente dele: quem saiu do caminho não leva
          const naFrente = hd < 0.6 || Math.abs(anguloCurto(Math.atan2(hitDx, hitDz) - c.yaw)) < 0.75;
          if (alcancavel && naFrente && hd < MELEE_RANGE + 0.25 &&
              !meleeBlocked(sk.group, player.pos, Structures, obstaclesNear)) {
            playerDamage(MELEE_DMG, p, { type: 'skeleton' });
          }
        }
        if (attackP >= 1) {
          sk.attacking = false; sk.attackT = 0; sk.attackHit = false;
          // bateu ou errou, sai do meio e cede a vez
          m.folgaAte = D.relogio + sorte(1.0, 1.8); m.saindoAte = D.relogio + 1.8; m.vez = false;
        }
      } else if (m.vez && dP < MELEE_RANGE && sk.hitT <= 0 && alcancavel && !D.emGraca &&
                 Math.abs(anguloCurto(Math.atan2(player.pos.x - p.x, player.pos.z - p.z) - c.yaw)) < 0.6 &&
                 !meleeBlocked(sk.group, player.pos, Structures, obstaclesNear)) {
        sk.attacking = true; sk.attackT = 0; sk.attackHit = false; sk.hitT = ATTACK_DURATION;
        SFX.groan(p);
      }

      animateSkeleton(sk, q, t, c.vel > 0.15);
      sk.groanT -= q;
      if (sk.groanT <= 0 && dP < 28) {
        sk.groanT = m.estado === 'CACA' ? sorte(4, 8) : sorte(9, 18);
        SFX.groan(p);
      }
    }
  }

  // partida nova sem recarregar a página: todos em casa, sem memória do jogador
  api.recomecar = () => { if (api.modelReady) list.forEach(nascer); };
  return api;
}
