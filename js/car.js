//# allFunctionsCalledOnLoad
import * as THREE from 'three';
import { apontarFachos, LENTE } from './facho.js';
import { criarLanternas, LANTERNA, setaAcesa, forcaDoAlerta } from './lanternas.js';
import * as CANNON from 'cannon-es';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildCarRig } from './carwheels.js';
import { aosPoucos } from './aospoucos.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noSeed } from './meshutils.js';
import { silhueta } from './carroprovisorio.js';
import { TANQUE } from './veiculo-vida.js';
import { pecaDe } from './pecas.js';
import { pularEscondido } from './matrizes.js';
import { receberLampadas } from './luzassada.js';
import { vidroDeVertice, acesa } from './estrago.js';
import { criarPisos } from './pisos.js';
import { criarDinamica, atritoDaLataria, porParaChoque } from './fisicacarro.js';
import { criarRastro } from './rastrocarro.js';
import { pisoDaRoda } from './citylayout.js';

/* O ANALÓGICO COMO VOLANTE E PEDAL (headset). Virado em tecla ele só sabia
   esterço cheio ou nenhum: encostar o polegar jogava o carro na curva inteira, e
   com a vista acompanhando o carro isso é solavanco no jogador.
   O curso do polegar é um círculo e o pedido é um quadrado: na diagonal cheia o
   jogador quer acelerar tudo E virar tudo, como nas teclas. O centro do esterço é
   mais fino que a ponta, e virar de lado não freia (faixa morta do pedal). */
export function volanteAnalogico(px, py) {
  const m = Math.max(Math.abs(px), Math.abs(py));
  if (m < 1e-3) return { esterco: 0, pedal: 0 };
  const k = Math.min(1, Math.hypot(px, py)) / m, x = px * k, y = py * k, morta = 0.25;
  const p = Math.max(0, (Math.abs(y) - morta) / (1 - morta));
  return { esterco: -Math.sign(x) * Math.abs(x) ** 1.5, pedal: Math.sign(y) * p };
}

export function createCar(deps) {
  const { getMove = () => null, damp, _v1, _v2, heightAt, SFX, FX, scene, world, csmMat, Structures, ui, state, keys, stampTrack = null,
    surfaceAt = null, molhado = () => 0, nivelDaAgua = -Infinity, avisar = () => {}, groundAt = null, estrear = () => null } = deps;
  const Pisos = criarPisos({ surfaceAt, cidade: pisoDaRoda });
  /* REST longo: o raio da roda no cannon nasce no ponto de conexão e mede
     rest+raio. Com rest curto a conexão ficava ~0,4 m do chão e AFUNDAVA no
     barranco em rampas laterais — raio nascia DENTRO do terreno, o contato
     sumia e o carro encalhava na diagonal (medido em QA). Rest 0,55 sobe a
     origem do raio (~0,65 m) mantendo a roda em repouso no MESMO lugar. */
  const SUSP_REST = 0.55;
  // deflexão estática: o cannon escala a força da mola pela massa do chassi,
  // então ela é g/(4k) pra qualquer veículo — e o comprimento em repouso da
  // suspensão é SUSP_REST - g/(4k)
  const suspStatic = stiff => SUSP_REST - 9.82 / (4 * stiff);
  const _cv1 = new CANNON.Vec3();
  const _rayFrom = new CANNON.Vec3(), _rayTo = new CANNON.Vec3();
  const _wq = new THREE.Quaternion(), _wq2 = new THREE.Quaternion(), _wv = new THREE.Vector3();
  const modelLoader = new GLTFLoader();
  const templateCache = new Map(); // por URL: rig + métricas prontos (1x por GLB)
  const wheelRadius = (cfg, i) => Array.isArray(cfg.wheelRVis) ? cfg.wheelRVis[i] : cfg.wheelRVis;
  const PARKED_SPEED_SQ = 0.15 * 0.15;
  const PARKED_SLEEP_TIME = 1.5;
  /* FREIO DE ESTACIONAMENTO do carro sem motorista, por quilo: o do esportivo (12 para 420 kg, ~0,7 g). Era 12 para os
     três, e a faixa boa é estreita: de menos, escorre; de mais, o atrito do cannon passa do ponto (cada roda zera a
     velocidade sozinha, as quatro somam) e o carro treme e ANDA sem nunca dormir. Medido em 5 min, rampas de 5° a 35°
     (test/car-fisica): o caminhão com 12 ia embora de 27° para cima (1 km em 5 min), com 29 andava tremendo de 15° para
     cima; o buggy com 12 andava de 10°, com 6 ia embora a 35°. Com este número os três ficam (até 0,2 m) até 30°. */
  const FREIO_PARADO = 12 / 420;

  /* apoio estático real sob (x,z): terreno físico E lajes/asfalto/telhado —
     heightAt sozinho não enxerga as ruas elevadas da cidade */
  function staticGroundY(x, z) {
    const base = heightAt(x, z);
    _rayFrom.set(x, base + 6, z);
    _rayTo.set(x, base - 8, z);
    let best = -Infinity;
    world.raycastAll(_rayFrom, _rayTo, {}, res => {
      if (res.body.mass === 0 && res.hitPointWorld.y > best) best = res.hitPointWorld.y;
    });
    return best > -1e8 ? best : base;
  }

  /* ---- fábrica de veículos (RaycastVehicle) ---- */
  function createPhysics(cfg, x, z, ry = 0) {
    /* nasce APOIADO: altura por roda (com o yaw do spawn), pela relação real
       chassisY = apoio + raio - centroVisualY — nada de cair de alto nem de
       nascer enterrado numa laje/encosta */
    const cy = Math.cos(ry), sy = Math.sin(ry);
    let spawnY = -Infinity;
    for (let i = 0; i < 4; i++) {
      const [wx, wyC, wz] = cfg.wheelsVis[i];
      const sup = staticGroundY(x + wx * cy + wz * sy, z - wx * sy + wz * cy);
      spawnY = Math.max(spawnY, sup + wheelRadius(cfg, i) - wyC + 0.03);
    }
    /* CG BAIXO: a origem do corpo (= centro de massa no cannon) fica perto da
       altura dos eixos e a caixa do collider sobe +comDrop pra continuar
       envolvendo a lataria. Com o CG no centro geométrico (~1,2 m acima do
       contato) e o eixo traseiro REAL dos modelos (bem perto do CG), o torque
       do motor empinava o carro no arranque (medido em QA). */
    const drop = cfg.comDrop || 0;
    const chassisBody = new CANNON.Body({
      mass: cfg.mass,
      position: new CANNON.Vec3(x, spawnY - drop, z),
    });
    /* casco físico: caixa única (padrão) ou composição por cfg.shapes —
       [{half, off}] com off relativo ao CENTRO da caixa histórica (y=comDrop).
       Caminhão: casco alto de comprimento total + BARRIGA curta entre eixos —
       ângulo de ataque/saída real; encalhe de CRISTA (entre eixos) continua
       existindo de propósito (relevo legítimo, dá ré). */
    const shapes = cfg.shapes || [{ half: cfg.half, off: [0, 0, 0] }];
    for (const s of shapes)
      chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(s.half[0], s.half[1], s.half[2])),
        new CANNON.Vec3(s.off[0], drop + s.off[1], s.off[2]));
    porParaChoque(chassisBody, { half: cfg.half, casco: drop + shapes[0].off[1] - shapes[0].half[1],
      chao: drop + cfg.wheelsVis[0][1] - wheelRadius(cfg, 0) });
    if (ry) chassisBody.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), ry);
    chassisBody.angularDamping = 0.42;
    chassisBody.linearDamping = 0.02;
    // PERF: carro parado dorme (o solver pula o corpo); acorda ao entrar/colidir.
    // Limite BAIXO: com 0.4 ele dormia no meio da gangorra de assentamento e
    // congelava apoiado só na diagonal (2 rodas no ar).
    chassisBody.allowSleep = true;
    chassisBody.sleepSpeedLimit = 0.15;
    chassisBody.sleepTimeLimit = 1.2;
    const vehicle = new CANNON.RaycastVehicle({ chassisBody, indexRightAxis: 2, indexForwardAxis: 0, indexUpAxis: 1 });
    const stiff = cfg.suspStiff || 22;
    for (let i = 0; i < 4; i++) {
      const [wx, wyC, wz] = cfg.wheelsVis[i];
      vehicle.addWheel({
        radius: wheelRadius(cfg, i),
        directionLocal: new CANNON.Vec3(0, -1, 0),
        suspensionStiffness: stiff,
        suspensionRestLength: SUSP_REST,
        frictionSlip: cfg.grip || 1.4,
        // amortecimento maior que o histórico (2.3): com molas mais macias o
        // carro parado ficava quicando micro-oscilações sem nunca dormir
        dampingRelaxation: 3.5,
        dampingCompression: 4.4,
        maxSuspensionForce: 100000,
        rollInfluence: 0.01,
        axleLocal: new CANNON.Vec3(0, 0, 1),
        // conexão = centro visual da roda + suspensão estática: em repouso a
        // roda física cai EXATAMENTE no centro da roda do modelo
        chassisConnectionPointLocal: new CANNON.Vec3(wx, wyC + drop + suspStatic(stiff), wz),
        maxSuspensionTravel: 0.3,
        customSlidingRotationalSpeed: -30,
        useCustomSlidingRotationalSpeed: true,
      });
    }
    vehicle.addToWorld(world);
    return { chassisBody, vehicle };
  }

  // Visual barato enquanto o GLB chega (e fallback se houver erro de rede).
  // ATENÇÃO: o material nasce AQUI, um por chamada — nunca é compartilhado
  // entre veículos. É o que autoriza `dropPlaceholder` a dar baixa nele.
  function buildPlaceholder(cfg, color) {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),   // fica pelo sorteio do mundo, que ele gasta; o desenho é a silhueta
      /* o material do modelo (a luz das paradas, o barro e o estrago, js/luzassada.js): a silhueta leva tiro como o carro */
      receberLampadas(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.5 })),
    );
    mesh.geometry.dispose(); mesh.geometry = noSeed(() => silhueta(cfg, color));
    mesh.castShadow = true;
    group.add(mesh);
    scene.add(group);
    return group;
  }

  /* Baixa do placeholder quando o GLB assume. `csmMat.unregister` tira o
     material de csmMaterials E de csm.shaders (js/castle.js:571 usa o mesmo
     gancho): sem isso ficavam 6 materiais mortos — um por veículo — presos no
     CSM pra sempre, com uniforme atualizado todo frame e estragando
     csmDebug.materialCount, que é dourado de teste.

     `dispose()` do MATERIAL fica de fora DE PROPÓSITO, e não por descuido:
     `attachModel` roda quando o GLB chega, que é exatamente a janela em que
     `renderer.compileAsync` do prewarm está fazendo polling em
     `properties.get(material).currentProgram`. Descartar o material apaga
     essas properties, o polling do three estoura DENTRO do próprio setTimeout
     (fora do alcance de qualquer try/catch nosso) e a promise do compileAsync
     nunca resolve — o prewarm morre travado. Medido: 4 de 6 boots com erro de
     página `Cannot read properties of undefined (reading 'isReady')`, contra
     0 de 4 sem o dispose. O material fica sem referência forte (properties é
     WeakMap) e o programa de GL dele é uma permutação comum, compartilhada com
     dezenas de outros materiais — não sobra nada mensurável.
     A geometria continua sendo descartada: geometria ninguém consulta depois. */
  const releaseMaterial = csmMat && typeof csmMat.unregister === 'function'
    ? material => csmMat.unregister(material)
    : null;
  function dropPlaceholder(group) {
    const materiais = new Set();
    group.traverse(obj => {
      if (!obj.isMesh || obj.userData.importedCarModel) return;
      if (obj.geometry) obj.geometry.dispose();
      for (const m of Array.isArray(obj.material) ? obj.material : [obj.material])
        if (m) materiais.add(m);
    });
    if (releaseMaterial) for (const m of materiais) releaseMaterial(m);
  }

  function removeAuxiliaryNodes(root) {
    const remove = [];
    root.traverse(obj => {
      if (/^floor$/i.test(obj.name)) remove.push(obj);
    });
    for (const obj of remove) if (obj.parent) obj.parent.remove(obj);
  }

  /* O CAMINHÃO É MILITAR, e o GLB vem laranja e rosa, com o vidro branco e opaco (estourava no bloom).
     A paleta dele (64 × 4 pixels) é repintada uma vez: laranja vira oliva, bege vira lona, o resto fica.
     O comboio (js/eventosdesenho.js) sai deste mesmo modelo, já pintado. */
  function pintarDeGuerra(raiz) {
    const feitas = new Set(), cor = new THREE.Color(), h = {};
    raiz.traverse(o => {
      const m = o.isMesh && o.material, t = m && m.map;
      if (!t || !t.image) return;
      if (m.name === 'PaletteMaterial002') { m.color.setRGB(0.012, 0.017, 0.02); m.roughness = 0.28; }
      if (feitas.has(t.source)) return;
      feitas.add(t.source);
      const tela = document.createElement('canvas'), x = tela.getContext('2d');
      tela.width = t.image.width; tela.height = t.image.height; x.drawImage(t.image, 0, 0);
      const px = x.getImageData(0, 0, tela.width, tela.height), d = px.data;
      for (let i = 0; i < d.length; i += 4) {
        cor.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace).getHSL(h);
        if (h.s > 0.45 && h.h > 0.02 && h.h < 0.13) cor.setHSL(0.2, 0.26, h.l * 0.42);
        else if (h.s > 0.05 && (h.h < 0.12 || h.h > 0.95) && h.l > 0.1) cor.setHSL(0.16, 0.24, h.l * 0.62);
        else continue;
        const v = cor.getHex(THREE.SRGBColorSpace); d[i] = v >> 16; d[i + 1] = v >> 8 & 255; d[i + 2] = v & 255;
      }
      x.putImageData(px, 0, 0); t.image = tela; t.needsUpdate = true;
    });
  }

  /* Clona e normaliza o GLB pro espaço do chassi (frente +X, escala do
     collider, fundo do modelo em cfg.groundOffset). Materiais tratados aqui;
     o TINT de lataria fica pra instanciação (é por veículo). */
  function normalizedModel(source, cfg) {
    const imported = source.clone(true);
    removeAuxiliaryNodes(imported);
    if (cfg.militar) pintarDeGuerra(imported);
    imported.traverse(obj => {
      if (!obj.isMesh) return;
      // pintura fosca nos materiais sem textura: com o sol do deserto + bloom,
      // lataria clara e lisa estourava num clarão branco
      for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        if (m && cfg.vidros.includes(m.name)) m.userData.vidro = true;   // trinca, não risca (js/estrago.js)
        if (m && m.isMeshStandardMaterial && !m.map) {
          m.roughness = 0.85; m.metalness = 0.05;
          // albedo 1.0 sob o sol estoura o limiar do bloom (carro vira clarão):
          // rebaixa só os tons quase-brancos pra um branco de tinta
          const l = m.color.r * 0.299 + m.color.g * 0.587 + m.color.b * 0.114;
          if (l > 0.72) m.color.multiplyScalar(0.72 / l);
        }
      }
    });

    // O jogo usa +X como frente. Alguns Sketchfab vêm com o comprimento em Z.
    const oriented = new THREE.Group();
    oriented.rotation.y = cfg.modelYaw || 0;
    oriented.add(imported);
    oriented.updateMatrixWorld(true);
    const raw = new THREE.Box3().setFromObject(oriented);
    const rawSize = raw.getSize(new THREE.Vector3());
    if (rawSize.x < 1e-4 || rawSize.y < 1e-4 || rawSize.z < 1e-4)
      throw new Error(`Modelo de veículo sem volume: ${cfg.modelUrl}`);

    // X/Z acompanham exatamente o collider; Y preserva a proporção longitudinal.
    const targetX = cfg.half[0] * 2 * 0.98;
    const targetZ = cfg.half[2] * 2 * 0.98;
    const scaled = new THREE.Group();
    scaled.scale.set(targetX / rawSize.x, targetX / rawSize.x, targetZ / rawSize.z);
    scaled.add(oriented);
    scaled.updateMatrixWorld(true);

    let box = new THREE.Box3().setFromObject(scaled);
    scaled.position.set(
      -(box.min.x + box.max.x) * 0.5,
      cfg.groundOffset - box.min.y,
      -(box.min.z + box.max.z) * 0.5,
    );
    scaled.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(scaled);
    const size = box.getSize(new THREE.Vector3());
    return {
      root: scaled,
      metrics: { sizeX: size.x, sizeY: size.y, sizeZ: size.z, minY: box.min.y, maxY: box.max.y },
    };
  }

  /* Preparação por URL (1x por GLB): normaliza + recorta o rig de rodas.
     A geometria preparada é COMPARTILHADA entre instâncias do mesmo modelo. */
  function prepareTemplate(cfg) {
    const url = cfg.modelUrl;
    if (!templateCache.has(url)) {
      templateCache.set(url, modelLoader.loadAsync(url).then(async gltf => {
        const { root, metrics } = normalizedModel(gltf.scene, cfg);
        try {
          const rig = await aosPoucos(buildCarRig(root, cfg));
          return { rig, metrics, fallbackRoot: null, rigError: null };
        } catch (err) {
          console.error(`Rig de rodas indisponível pra ${url}:`, err);
          return { rig: null, metrics, fallbackRoot: root, rigError: err.message || String(err) };
        }
      }));
    }
    return templateCache.get(url);
  }

  const WHEEL_NAMES = ['Wheel_FR', 'Wheel_FL', 'Wheel_RR', 'Wheel_RL']; // ordem de cfg.wheelsVis (+Z = direita)

  function instantiateMesh(part, cfg) {
    let material = part.material;
    // cor por veículo SÓ na lataria (material nomeado no cfg): o template é
    // compartilhado entre os carros, então o clone é obrigatório
    if (cfg.bodyTint != null && material && !Array.isArray(material) && material.name === cfg.bodyMaterial) {
      material = material.clone();
      material.color.setHex(cfg.bodyTint);
    }
    const mesh = new THREE.Mesh(part.geometry, material);
    mesh.castShadow = false; // CSM tem 4 cascatas: sombra por submalha quadruplicaria draw calls.
    mesh.receiveShadow = false;
    mesh.userData.importedCarModel = true;
    /* de quais materiais do GLB esta malha veio (o rig funde os que só
       diferem na cor). Diagnóstico e prova de que a cor de cada origem
       continua chegando nos mesmos triângulos — ver test/car-drawcalls. */
    mesh.userData.carFontes = part.fontes || null;
    return mesh;
  }

  async function attachModel(v) {
    try {
      const tpl = await prepareTemplate(v.cfg);
      const novo = new THREE.Group(), rodas = [];
      let corpo;
      if (tpl.rig) {
        const bodyRoot = new THREE.Group();
        bodyRoot.name = 'CarBody';
        // offset CONSTANTE carroceria–chassi: a geometria foi calibrada com a
        // origem no centro do collider; a origem física fica comDrop abaixo (CG)
        bodyRoot.position.y = v.cfg.comDrop || 0;
        for (const p of tpl.rig.bodyParts) {
          bodyRoot.add(instantiateMesh(p, v.cfg));
          /* o vidro fundido na carroceria (o RX-7) é cor de vértice: quem estraga precisa saber qual */
          if (p.material.vertexColors) for (const f of p.fontes || []) if (v.cfg.vidros.includes(f.nome)) vidroDeVertice(...f.rgb);
        }
        novo.add(corpo = bodyRoot);
        tpl.rig.wheels.forEach((wr, i) => {
          const pivot = new THREE.Group();
          pivot.name = WHEEL_NAMES[i];
          pivot.position.copy(wr.center);
          for (const p of wr.parts) pivot.add(instantiateMesh(p, v.cfg));
          novo.add(pivot); rodas.push(pivot);
        });
      } else {
        // fallback: GLB inteiro parado (rodas fundidas, sem duplicata) — o
        // veículo continua jogável e NENHUM hack move o visual pro terreno
        const root = tpl.fallbackRoot.clone(true);
        root.position.y += v.cfg.comDrop || 0; // mesmo referencial do rig
        root.traverse(obj => {
          if (!obj.isMesh) return;
          obj.userData.importedCarModel = true;
          if (v.cfg.bodyTint != null && obj.material && !Array.isArray(obj.material) &&
              obj.material.name === v.cfg.bodyMaterial) {
            obj.material = obj.material.clone();
            obj.material.color.setHex(v.cfg.bodyTint);
          }
        });
        novo.add(corpo = root);
      }
      novo.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) receberLampadas(m); });   // a luz das paradas
      await estrear(novo);   // com o jogo andando, a silhueta fica na tela até o programa do modelo estar pronto
      // Remove só o placeholder; o grupo é a identidade usada pela física/multiplayer.
      dropPlaceholder(v.group);
      v.group.clear();
      for (const o of [...novo.children]) v.group.add(o);
      v.modelMetrics = tpl.metrics; v.bodyRoot = corpo;
      if (tpl.rig) {
        v.visualWheels = rodas;
        v.wheelRig = tpl.rig.wheels.map(wr => ({
          center: wr.center.clone(), radius: wr.radius, width: wr.width,
          bakedSteer: wr.bakedSteer, tris: wr.tris, islands: wr.islands,
        }));
        v.wheelRigStatus = 'ready';
      } else { v.wheelRigStatus = 'fallback'; v.wheelRigError = tpl.rigError; }
      if (v.corNova != null) pintar(v, v.corNova);   // pintado antes de o modelo chegar (entrou no meio da partida)
      v.modelStatus = 'ready';
    } catch (err) {
      v.modelStatus = 'fallback';
      v.wheelRigStatus = 'error';
      v.modelError = err instanceof Error ? err.message : String(err);
      console.error(`Falha ao carregar ${v.cfg.modelUrl}:`, err);
    }
  }
  /* ---- frota ---- */
  const vehicles = [], latarias = new Set();
  atritoDaLataria(world, latarias);
  /* ONDE O CARRO ESTÁ NESTE QUADRO. A física anda em passos de 1/60 s e a tela do
     Quest em 1/72: um quadro em seis não tinha passo nenhum, e a 100 km/h o mundo
     inteiro parava e saltava 46 cm, doze vezes por segundo, na cara de quem está
     sentado ali. O que sobrou no acumulador vira pose: posição e giro seguem na
     velocidade que têm. Com passo exato (sobra zero) é a pose da física. */
  const _bat = new THREE.Vector3(), _batN = new THREE.Vector3();
  const _wv3 = new THREE.Vector3(), _wq3 = new THREE.Quaternion();
  function poseDoQuadro(v) {
    const b = v.chassisBody, sobra = Math.min(world.accumulator || 0, 1 / 60);
    v.group.position.copy(b.position);
    v.group.quaternion.copy(b.quaternion);
    if (sobra < 1e-5 || !(state.driving && v === cur)) return;
    v.group.position.addScaledVector(b.velocity, sobra);
    const w = b.angularVelocity, a = Math.hypot(w.x, w.y, w.z);
    if (a > 1e-4) v.group.quaternion.premultiply(_wq3.setFromAxisAngle(_wv3.set(w.x / a, w.y / a, w.z / a), a * sobra));
  }

  /* O CARRO DOS OUTROS chega da rede só com posição e rumo, e andava como uma tábua:
     reto no morro e reto na curva. Aqui ele deita no chão que as rodas tocam e joga o
     peso para fora da curva e para a frente no freio, com o tanto que o MESMO carro
     joga quando é dirigido aqui (rad por m/s², medido em js/fisicacarro.js: 0,46°,
     0,28° e 0,52° de lado; 0,34°, 0,2° e 0,46° no freio). Só o desenho: a física e o
     que vai pela rede não mudam, e as rodas continuam onde a suspensão as pôs. */
  const PESO = { 'BUGGY': [0.008, 0.0059], 'ESPORTIVO GT': [0.0048, 0.0034], 'CAMINHÃO MILITAR': [0.0091, 0.008] };
  const _incE = new THREE.Euler(0, 0, 0, 'YZX'), limita = (x, m) => Math.max(-m, Math.min(m, x));
  function inclinar(v, dt) {
    const h = v.outro && v.remoteHint && v.remoteHint.ttl > 0 ? v.remoteHint : null, vis = v.cfg.wheelsVis;
    const I = v.inclina ||= { x: 0, z: 0, vel: h ? h.speed : 0, a: 0, lado: 0 }, passa = k => 1 - Math.exp(-k * dt);
    // a rede dá a pose 10 vezes por segundo, com soluço: duas médias até virar
    // aceleração. Mais depressa que isto o freio aparece melhor, e o soluço balança o carro
    const vel = h ? h.speed : 0, L = vis[0][0] - vis[2][0];
    if (!v.outro) I.vel = 0;
    I.a += (limita((vel - I.vel) * 3, 9) - I.a) * passa(5);
    I.vel += (vel - I.vel) * passa(3);
    I.lado += ((h ? limita(vel * vel * Math.tan(h.steer) / L, 9) : 0) - I.lado) * passa(5);
    let frente = 0, direita = 0;
    if (v.outro) {
      const y = v.vehicle.wheelInfos.map((w, i) => {
        if (w.raycastResult.hasHit) return w.raycastResult.hitPointWorld.y;
        _wv3.set(vis[i][0], 0, vis[i][2]).applyQuaternion(v.group.quaternion).add(v.group.position);
        return heightAt(_wv3.x, _wv3.z);                    // no morro, a flecha da roda de cima nasce debaixo do chão
      });
      frente = Math.atan2((y[0] + y[1] - y[2] - y[3]) / 2, L);
      direita = Math.atan2((y[0] + y[2] - y[1] - y[3]) / 2, vis[0][2] - vis[1][2]);
    }
    const [kx, kz] = PESO[v.cfg.name] || [0, 0];
    I.x += (limita(kx * I.lado - direita, 0.6) - I.x) * passa(9);
    I.z += (limita(kz * I.a + frente, 0.6) - I.z) * passa(9);
    if (!v.outro && Math.abs(I.x) + Math.abs(I.z) < 1e-3) { v.inclina = null; return; }
    v.group.quaternion.multiply(_wq3.setFromEuler(_incE.set(I.x, 0, I.z)));
  }

  /* O VOLANTE. O esterço cheio é o que o pneu da frente APROVEITA naquela
     velocidade: a curva mais fechada que o piso segura (entre-eixos · µg / v²) mais a
     deriva do pico do pneu. Além disso a roda só arrasta, e quem dirige por tecla ou
     polegar, que é tudo ou nada, jogava o carro de um lado ao outro: na estrada, o
     esportivo saía a 88 km/h numa curva de 80 m. Freio de mão puxado: esterço livre,
     derrapar é o pedido. E a direção tem CASTER: com a traseira escapando, a roda da frente
     quer apontar para onde o carro VAI, e devolve sozinha parte do contra-esterço;
     é o que deixa segurar a derrapagem com um polegar.
     Com o ARO NA MÃO (headset) nenhuma força volta para o braço, e quem corrige 0,2 s
     depois serpenteia até sair: o buggy a 70 km/h e o caminhão a 65, na estrada. As
     rodas da frente descontam a guinada que passa da que o volante pede, até 0,1 rad;
     o aro não se mexe na mão, e o freio de mão solta tudo. */
  const CASTER = 0.7, DERIVA_LIVRE = 0.09, ENTRE_EIXOS = 2.2, DERIVA_PICO = 0.12;
  function esterco(v, pedido, dt, direto) {
    const T = v.din.tele, vel = Math.max(1, Math.abs(T.vf)), s = T.piso;
    const solta = keys.Space && !v.piloto, max = solta ? v.cfg.steer : Math.min(v.cfg.steer, ENTRE_EIXOS * s.pico * 9.82 / (vel * vel) + DERIVA_PICO * s.cede);
    let alvo = pedido * max;
    if (!direto && T.vf > 4 && Math.abs(T.deriva) > DERIVA_LIVRE)
      alvo -= CASTER * (T.deriva - Math.sign(T.deriva) * DERIVA_LIVRE);
    if (direto && T.vf > 4 && !solta) {
      const segura = s.pico * 9.82 / vel, quer = T.vf * alvo / (ENTRE_EIXOS * (1 + 0.003 * vel * vel));
      alvo += limita((limita(quer, segura) - v.chassisBody.angularVelocity.y) * 0.15, 0.1);
    }
    alvo = Math.max(-v.cfg.steer, Math.min(v.cfg.steer, alvo));
    v.steerCur = damp(v.steerCur, alvo, direto ? 30 : v.cfg.volante || 7, dt);
    v.vehicle.setSteeringValue(v.steerCur, 0);
    v.vehicle.setSteeringValue(v.steerCur, 1);
  }

  /* os pedais: para trás freia enquanto anda para a frente, e só então dá ré */
  function pedais(v, y, mao) {
    const c = v.din.cmd, vf = v.din.tele.vf;
    c.re = y < 0 ? vf < 1.2 : y > 0 ? false : c.re && vf < 0.5;
    c.gas = y > 0 ? (vf < -1.2 ? 0 : y) : c.re ? -y : 0;
    c.freio = y < 0 && !c.re ? -y : y > 0 && vf < -1.2 ? y : 0;
    c.mao = mao;
  }

  /* ENTRAR E SAIR: porta, banco que cede, porta que fecha, chave e motor. Tudo em
     0,8 s, no som e no banco, e sem tomar o comando de ninguém: "já entra dirigindo"
     (decisão do dono). Quem senta com o pedal no fundo pula a chave e sai andando
     (test/veiculo-toque: 0,2 km/h em meio segundo quando o motor esperava). A vista não balança com isso (em VR ela pisca e abre sentada). */
  const PORTA_FECHA = 0.28, CHAVE = 0.36, MOTOR_PEGA = 0.8, PESO_DE_GENTE = 80;
  function banco(v, sinal) {   // o peso de quem senta, no lado dele
    const b = v.chassisBody, lado = new CANNON.Vec3(0, 0, -0.35);
    b.vectorToWorldFrame(lado, lado);
    b.wakeUp();
    b.applyImpulse(new CANNON.Vec3(0, -sinal * Math.min(PESO_DE_GENTE * 1.6, b.mass * 0.45), 0), lado);
  }
  function embarcar() {
    const v = cur, som = SFX.carro ? SFX.carro() : null;
    v.embarque = 0;
    if (som) som.porta(false);
    banco(v, 1);
  }
  function embarcando(v, dt) {
    const a = v.embarque, d = v.embarque = v.din.cmd.gas > 0.05 && a < CHAVE ? CHAVE : a + dt, som = SFX.carro ? SFX.carro() : null;
    if (som && a < PORTA_FECHA && d >= PORTA_FECHA) som.porta(true);
    if (a < CHAVE && d >= CHAVE) SFX.engineStart(v.cfg.engine);
    if (d > MOTOR_PEGA) v.embarque = null;
  }
  function desembarcar() {
    const som = SFX.carro ? SFX.carro() : null;
    cur.embarque = null;
    if (som) { som.porta(false); setTimeout(() => som.porta(true), 260); }
    if (cur.chassisBody.velocity.lengthSquared() < 4) banco(cur, -1);
  }

  /* FARÓIS E LUZ DE FREIO, sem luz nova: contagem de luz que muda recompila tudo.
     Dirigindo não se atira, e a luz do clarão da arma está à toa: de noite ela vai
     para o chão à frente do carro. As lentes são discos acesos colados na lataria
     (`prepararLentes`, no menu). */
  /* SETA: só quem o trânsito guia (`v.seta`: 1 direita, -1 esquerda). Um disco na frente e um atrás, de cada
     lado, debaixo da lanterna; a mesma malha serve às duas vistas, porque o disco só tem a face de fora.
     PISCA-ALERTA (`v.alerta`, quem o trânsito parou na faixa ou largou): as duas setas juntas, e de longe o ponto
     também de dia (js/lanternas.js, `forcaDoAlerta`). Quem o jogador dirige não tem alerta: ele não o liga. */
  const SETA = { cor: 0xff9a14, raio: LANTERNA.SETA_M / 2, mat: null };
  const MOLDE_LENTE = {};   // os discos de cada MODELO: os carros iguais dividem a malha
  let clarao = null, noiteK = 0;
  /* o facho no chão (js/facho.js) para na parede da bala: m no plano até ela. A reta segue o chão em trechos de FACHO_TRECHO,
     à altura do farol: reta única ia para cima da parede quando o relevo atrás dela subia (a oficina). Só parede, não a
     composição da bala do game.js: a sombra de um carro de 2 m não cabe no leque de 4 retas, e ele apagaria um leque inteiro.
     O chão é o que se pisa (`groundAt`): na ponte o relevo é o fundo do lago, e a reta que o seguia entrava no tabuleiro */
  const _fo = new THREE.Vector3(), _fb = new THREE.Vector3(), _fd = new THREE.Vector3(), FACHO_TRECHO = 8;
  const chaoDoFacho = (x, z, y) => (groundAt ? groundAt(x, z, y) : heightAt(x, z));
  const paredeDoFacho = (x, y, z, dx, dz, max) => {
    let chao = chaoDoFacho(x, z, y);
    const alto = y - chao;
    _fo.set(x, y, z);
    for (let a = 0; a < max; a += FACHO_TRECHO) {
      const b = Math.min(max, a + FACHO_TRECHO), bx = x + dx * b, bz = z + dz * b;
      chao = chaoDoFacho(bx, bz, chao + alto);
      _fb.set(bx, chao + alto, bz); _fd.subVectors(_fb, _fo); const n = _fd.length(), h = b - a;
      const t = (Structures.rayHitParedes || Structures.rayHit)(_fo, _fd.multiplyScalar(1 / n), n);
      if (t < n) return a + t * h / n;
      _fo.copy(_fb);
    }
    return Infinity;
  };
  const lentes = v => { prepararLentes(v); return v.lentes || null; };
  // luz própria num material de lataria: em VR ela entra no lote do carro, sem comando
  const luzDe = cor => receberLampadas(new THREE.MeshStandardMaterial({ color: 0, emissive: cor, roughness: 1 }));   // o farol quebrado apaga (js/estrago.js)
  /* o programa dos discos, para o aquecimento do menu (game.js): os discos nascem com o modelo do carro, e no 4G o modelo chega
     depois do menu. Sem a amostra, o disco ligava o programa dele no quadro em que o primeiro carro acendia, de noite */
  const amostraDasLentes = noSeed(() => new THREE.Group().add(new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), luzDe(0xfff2cf))));
  /* os discos de um carro: farol, freio e as duas setas, 2 cm para fora da lataria (o lugar é o dado de LENTE, js/facho.js).
     Devolve true na vez em que os cria */
  function prepararLentes(v) {
    if (!v.bodyRoot || v.lentes) return false;
    const L = LENTE[v.cfg.name], molde = MOLDE_LENTE[v.cfg.name] ||= {};
    const disco = (i, lado, seta) => {
      const [z, y, raio, x, xSeta] = L[i], sinal = i ? -1 : 1;
      return new THREE.CircleGeometry(seta ? SETA.raio : raio, 12).rotateY(sinal * Math.PI / 2)
        .translate((seta ? xSeta : x) + sinal * 0.02, seta ? y - raio - SETA.raio : y, lado * z);
    };
    const acende = (qual, discos, mat) => {
      const m = new THREE.Mesh(molde[qual] ||= mergeGeometries(discos()), mat);
      pularEscondido(m).visible = false; v.group.add(m);
      return m;
    };
    noSeed(() => {
      SETA.mat ||= luzDe(SETA.cor);
      v.lentes = {
        frente: acende('frente', () => [disco(0, -1), disco(0, 1)], luzDe(0xfff2cf)),
        tras: acende('tras', () => [disco(1, -1), disco(1, 1)], luzDe(0xff2a1a)),
        seta: [-1, 1].map(lado => acende('seta' + lado, () => [disco(0, lado, true), disco(1, lado, true)], SETA.mat)),
      };
    });
    return true;
  }
  /* a luz de LONGE: um ponto por lanterna (js/lanternas.js), um comando para a frota inteira, e nenhum sem carro aceso */
  const luzes = noSeed(() => criarLanternas({ nome: 'carros-lanternas', N: 64, folga: 0.5 }));
  noSeed(() => scene.add(luzes.o));
  const _lp = new THREE.Vector3(), _lf = new THREE.Vector3();
  function acenderDeLonge(v, freia, pisca, alerta, noite) {
    const L = LENTE[v.cfg.name], { position: p, quaternion: q } = v.group;
    _lf.set(1, 0, 0).applyQuaternion(q);
    const por = (i, lado, seta, cor, k) => {
      const [z, y, raio, x, xSeta] = L[i], s = i ? -1 : 1;
      _lp.set((seta ? xSeta : x) + s * 0.04, seta ? y - raio - SETA.raio : y, lado * z).applyQuaternion(q).add(p);
      luzes.por(_lp, cor, k, _lf.x * s, _lf.y * s, _lf.z * s);
    };
    for (let lado = -1; lado <= 1; lado += 2) {   // a luz quebrada (js/estrago.js) não acende de longe
      if (v.aceso && acesa(v.luzQuebrada, lado)) por(0, lado, false, LANTERNA.FRENTE, noite);
      if ((v.aceso || freia) && acesa(v.luzQuebrada, lado, true)) por(1, lado, false, LANTERNA.TRAS, (freia ? 1 : 0.55) * noite);
      if (alerta) { por(0, lado, true, LANTERNA.SETA, alerta); por(1, lado, true, LANTERNA.SETA, alerta); }
    }
    if (pisca) { por(0, pisca, true, LANTERNA.SETA, noite); por(1, pisca, true, LANTERNA.SETA, noite); }
  }
  /* `olho`: de onde se vê. O disco só tem a face de fora: de cada carro acende o
     da frente OU o de trás, e o pé do motorista, que no escuro ninguém vê, sai de
     cena no lugar dele (js/xr/xrveiculo.js): carro dos outros aceso não custa nada. */
  function farol(luz, noite, olho = null) {
    noiteK = noite;
    const aceso = state.driving && noite > 0.35 && cur.embarque === null;
    luzes.comecar();
    for (const v of vehicles) {
      const eu = v === cur && state.driving, L = eu ? lentes(v) : v.lentes, I = v.inclina;
      if (v.piloto) v.freando = v.din.cmd.freio > 0.05 || v.din.cmd.mao;
      else if (!v.outro) v.freando = false;
      /* dos outros só se sabe que perdem velocidade: a aceleração CONTRA o sentido em que andam. De ré a velocidade é
         negativa, e pela aceleração sozinha quem acelerava para trás acendia o freio, e quem freava de ré não (test/car-outros) */
      else if (I) v.freando = I.a * Math.sign(I.vel) < (v.freando ? -1 : -2.2);
      if (eu) v.alerta = false;
      if (!L) continue;
      const acesa = setaAcesa(state.gameTime), alerta = !!v.alerta && !v.destruido && acesa;
      const pisca = v.piloto && v.seta && !v.alerta && acesa ? v.seta : 0;
      if (L.seta) for (const i of [0, 1]) if (L.seta[i]) L.seta[i].visible = alerta || pisca === (i ? 1 : -1);
      const freia = eu ? v.din.cmd.freio > 0.05 || v.din.cmd.mao : v.freando;
      const lado = olho ? _wv3.copy(olho).sub(v.group.position).dot(_bat.set(1, 0, 0).applyQuaternion(v.group.quaternion)) : 0;
      v.aceso = eu ? aceso : !!v.outro && noite > 0.35;
      if (L.frente) L.frente.visible = v.aceso && lado >= 0;
      if (L.tras) { L.tras.visible = (freia || v.aceso) && lado <= 0; L.tras.material.emissive.setHex(freia ? 0xff2a1a : 0x7a140c); }
      const k = alerta && v.group.visible ? forcaDoAlerta(noite > 0.35 ? noite : 0, luzes.o.material.uniforms.uEscala.value, olho ? Math.hypot(olho.x - v.group.position.x, olho.z - v.group.position.z) : 0) : 0;
      if (v.group.visible && !v.destruido && ((noite > 0.35 && (v.aceso || freia || pisca)) || k > 0.02)) acenderDeLonge(v, noite > 0.35 && freia, noite > 0.35 && pisca, k, noite > 0.35 ? noite : 0);
    }
    luzes.fechar(1);   // a força de cada ponto já vai nele: a noite nas lanternas, e no alerta também o dia
    apontarFachos(vehicles, state.driving ? cur : null, noite, olho, paredeDoFacho);
    if (!luz) return;
    if (!aceso) { if (clarao) { luz.distance = clarao.distance; luz.decay = clarao.decay; clarao = null; } return; }
    clarao ||= { distance: luz.distance, decay: luz.decay };
    /* com um farol quebrado, metade da luz, do lado do que sobrou; com os dois, nada */
    const esq = acesa(cur.luzQuebrada, -1), dir = acesa(cur.luzQuebrada, 1), lz = LENTE[cur.cfg.name][0][0];
    luz.distance = 30; luz.decay = 1.4; luz.intensity = 42 * noite * (esq + dir) / 2;
    luz.position.set(cur.cfg.half[0] + 4.2, 0.9, esq === dir ? 0 : dir ? lz : -lz).applyQuaternion(cur.group.quaternion).add(cur.group.position);
  }
  /* no monitor a vista abre com a velocidade: 68° parado, 84° no talo (em graus
     inteiros, porque cada mudança refaz as cascatas de sombra) */
  const visao = () => Math.round(68 + 16 * Math.min(1, (speedKmh() / 115) ** 1.5));

  function resumeSuspension(v) {
    if (v._suspensionActive) return;
    world.addEventListener('preStep', v.vehicle.preStepCallback);
    v._suspensionActive = true;
    v._parkedT = 0;
  }
  function wakeVehicle(v) {
    v._parkedT = 0;
    resumeSuspension(v);
    // Poses remotas são escritas diretamente no body. O chamador usa wake()
    // antes da escrita; a flag permanece suja até o broadphase seguinte.
    v.chassisBody.aabbNeedsUpdate = true;
    v.chassisBody.wakeUp();
  }
  function suspendParked(v) {
    if (!v._suspensionActive) return;
    world.removeEventListener('preStep', v.vehicle.preStepCallback);
    v._suspensionActive = false;
    v.chassisBody.sleep();
  }
  function makeVehicle(cfg, x, z, ry) {
    const { chassisBody, vehicle } = createPhysics(cfg, x, z, ry || 0);
    const v = {
      cfg, chassisBody, vehicle, group: cfg.build(),
      bodyRoot: null, visualWheels: null, wheelRig: null, wheelRigStatus: 'loading',
      remoteHint: null, // dica visual de rede (nunca autoridade): giro/esterço
      steerCur: 0, lastThrottle: 0, modelStatus: 'loading', modelUrl: cfg.modelUrl, modelMetrics: null,
      _parkedT: 0, _suspensionActive: true,
    };
    latarias.add(v.chassisBody);
    v.din = criarDinamica(v, { pisoEm: Pisos.pisoEm, molhado, aoTrocar: sobe => { v.din.tele.trocou = sobe ? 1 : -1; } });
    /* BATIDA: a velocidade PERDIDA contra coisa sólida. O motor engasga na medida,
       e quem sente é o som, o controle e a lataria (faísca). Vida de veículo e de
       gente é do servidor: batida não mexe nela. */
    v.chassisBody.addEventListener('collide', e => {
      if (!v.din.dirigido || !e.contact || !e.contact.enabled) return;
      const f = Math.abs(e.contact.getImpactVelocityAlongNormal()), T = v.din.tele;
      // raspar no chão não é batida: a normal tem de ser de parede
      if (f < 2 || Math.abs(e.contact.ni.y) > 0.7 || f <= T.batida) return;
      T.batida = f; T.frente = f / Math.max(f, v.chassisBody.velocity.length());   // 1 = de frente, 0 = raspando
      if (f > 6) { v.engasga = Math.max(v.engasga, Math.min(1.4, f * 0.09)); T.trocando = Math.max(T.trocando, 0.3); }
      const p = e.contact.bi === v.chassisBody ? e.contact.ri : e.contact.rj, n = e.contact.ni, b = v.chassisBody.position;
      if (f > 4) FX.burst(_bat.set(p.x + b.x, p.y + b.y, p.z + b.z), _batN.set(n.x, n.y, n.z), 'spark');
    });
    v.engasga = 0; v.embarque = null; v.maos = null; v.eventos = { trocou: 0, batida: 0, pouso: 0, frente: 0, encosta: false };
    chassisBody.addEventListener('wakeup', () => resumeSuspension(v));
    vehicles.push(v);
    return v;
  }
  /* wheelsVis: centros VISUAIS das rodas no espaço do chassi (calibrados por
     ativo a partir da geometria real do GLB — ver js/carwheels.js). A física
     nasce dela: conexão da suspensão, raio da roda e altura de spawn.
     groundOffset: fundo do modelo no espaço do chassi (referencial da
     calibração; era derivado do antigo wheelR ilustrativo). */
  const CFG_BUGGY = { name: 'BUGGY', mass: 280, half: [1.8, 0.38, 0.85],
    wheelsVis: [[1.147, -0.993, 0.612], [1.147, -0.993, -0.612], [-0.814, -0.993, 0.612], [-0.814, -0.993, -0.612]],
    wheelRVis: 0.207, wheelWVis: 0.16, groundOffset: -1.2, suspStiff: 24, comDrop: 0.65,
    // grip 1.9: com 1.4 o círculo de fricção (maxImpulse = grip×suspensão×dt)
    // era consumido pelo LATERAL em rampas ≥12° e o forward saturava em ~zero —
    // buggy estolava parado em corredor dirigível (test/car-terrain-traversal)
    force: 1650, steer: 0.55, brake: 32, maxKmh: 72, grip: 1.9, engine: 'normal',
    modelUrl: '/assets/models/Veículos/gumball-car.optimized.glb', modelYaw: Math.PI / 2, vidros: ['PaletteMaterial002'],
    build: () => buildPlaceholder(CFG_BUGGY, 0xe8562a) };
  const CFG_TRUCK = { name: 'CAMINHÃO MILITAR', mass: 680, half: [2.7, 0.55, 1.05],
    wheelsVis: [[1.673, -0.387, 0.916], [1.673, -0.387, -0.916], [-0.812, -0.343, 0.916], [-0.812, -0.343, -0.916]],
    wheelRVis: [0.437, 0.437, 0.481, 0.481], wheelWVis: 0.22, groundOffset: -1.47, suspStiff: 20, comDrop: 0.3,
    force: 3600, steer: 0.45, brake: 55, maxKmh: 84, grip: 2.0, engine: 'truck', // idem buggy: 1.6 estolava em hill-start ≥14°
    // encalhe de barriga MEDIDO (test/car-hillstart): a caixa única tocava o
    // terreno 348/360 frames na diagonal ≥14°. Duas caixas: casco y[0.05..0.85]
    // no footprint todo + barriga y[-0.25..0.05] SÓ entre eixos.
    shapes: [
      { half: [2.7, 0.40, 1.05], off: [0, 0.15, 0] },
      { half: [1.0, 0.15, 0.95], off: [0.4, -0.40, 0] },
    ],
    modelUrl: '/assets/models/Veículos/truck-drifter.optimized.glb', modelYaw: 0, militar: true, vidros: ['PaletteMaterial002'],
    build: () => buildPlaceholder(CFG_TRUCK, 0x46523a) };
  const mkSport = c => ({ name: 'ESPORTIVO GT', mass: 420, half: [1.9, 0.32, 0.88],
    wheelsVis: [[1.14, -0.745, 0.61], [1.14, -0.745, -0.61], [-0.985, -0.744, 0.6], [-0.985, -0.744, -0.6]],
    wheelRVis: 0.28, wheelWVis: 0.24, groundOffset: -1.06, suspStiff: 26, comDrop: 0.5,
    force: 5200, steer: 0.5, brake: 60, maxKmh: 118, grip: 2.2, awd: true, engine: 'sport',
    modelUrl: '/assets/models/Veículos/mazda-rx7.v2.glb', modelYaw: Math.PI, vidros: ['Material_3', 'Material_4', 'Material_5'],
    bodyTint: c, bodyMaterial: '02_-_Default', // pinta a carroceria, preserva o resto
    build() { return buildPlaceholder(this, c); } });
  let cur = makeVehicle(CFG_BUGGY, 7.5, -6);
  for (const s of Structures.carSpots) {
    if (s.pista) noSeed(() => makeVehicle(s.type === 'truck' ? CFG_TRUCK : s.type === 'buggy' ? CFG_BUGGY : mkSport(0xe0a21a), s.x, s.z, s.ry));   // os da estrada não gastam o sorteio do mundo
    else if (s.type === 'truck') makeVehicle(CFG_TRUCK, s.x, s.z, s.ry);
    else makeVehicle(mkSport(s.type === 'sport2' ? 0x2a6de8 : 0xd61f30), s.x, s.z, s.ry);
  }
  const ready = Promise.all(vehicles.map(attachModel));
  const Rastro = criarRastro({ scene, heightAt });

  function update(dt) {
    for (const v of vehicles) {
      if (v.destruido) continue; // explodiu: fora do mundo (js/veiculos.js)
      const hasDriver = state.driving && v === cur;
      const driven = hasDriver && !state.paused && !v.semRede;   // sem rede (br-game.js `mudo`): ninguém no pedal, como o servidor o vê
      /* o motorista do trânsito (js/transito.js): os mesmos pedais e o mesmo volante, sem o que é de quem joga */
      const piloto = !hasDriver && v.piloto ? v.piloto : null;
      afogar(v, hasDriver);
      v.din.dirigido = driven || !!piloto;
      const remoteActive = !!(v.remoteHint && v.remoteHint.ttl > 0);
      if (hasDriver || remoteActive || piloto) {
        if (!v._suspensionActive ||
            v.chassisBody.sleepState === v.chassisBody.constructor.SLEEPING) wakeVehicle(v);
        else {
          v._parkedT = 0;
          v.chassisBody.wakeUp();
        }
      }
      if (driven) {
        const move = getMove(), analogico = move && move.active ? volanteAnalogico(move.px, move.py) : null;
        const fwdIn = analogico ? analogico.pedal : (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
        const steerIn = analogico ? analogico.esterco : (keys['KeyA'] ? 1 : 0) - (keys['KeyD'] ? 1 : 0); // +steer vira à esquerda
        v.chassisBody.quaternion.vmult(_cv1.set(1, 0, 0), _cv1);
        const fwdSpeed = v.chassisBody.velocity.dot(_cv1);
        v.engasga = Math.max(0, v.engasga - dt);
        if (v.embarque !== null) embarcando(v, dt);
        v.turbo = Math.max(0, (v.turbo || 0) - dt);
        v.potencia = v.engasga > 0 ? 0.15 : (v.turbo > 0 ? TANQUE.FORCA : 1) * pecaDe(v, 'motor');   // tanque cheio e motor forte: arranca mais, a máxima é a mesma
        /* as mãos no volante e nos gatilhos (headset, js/xr/xrveiculo.js): o aro
           seguro manda no esterço; o gatilho soma com o analógico, vale o maior */
        const M = v.maos;
        const naMao = M && M.volante !== null;
        esterco(v, naMao ? M.volante : steerIn, dt, naMao);
        pedais(v, M && M.freio > 0.02 ? -M.freio : M && M.gas > Math.abs(fwdIn) ? M.gas : fwdIn, !!keys['Space']);
        /* o que o pedal pede, na unidade de sempre (telemetria do QA; quem anda
           é js/fisicacarro.js) */
        for (let i = 0; i < 4; i++) v.vehicle.applyEngineForce(v.cfg.force * 0.5 * v.din.cmd.gas * (v.din.cmd.re ? -1 : 1), i);
        /* trilha na grama: segmento anterior→atual de cada roda TRASEIRA em
           contato real, só em movimento (>2 m/s). Onde não há lâmina
           (asfalto/água/deserto: escala ~0 na geração) a marca é inócua. */
        if (stampTrack && Math.abs(fwdSpeed) > 2) {
          if (!v._trk) v._trk = [null, null];
          for (let k = 0; k < 2; k++) {
            const info = v.vehicle.wheelInfos[2 + k];
            if (!info.isInContact) { v._trk[k] = null; continue; }
            const hp = info.raycastResult.hitPointWorld;
            const prev = v._trk[k];
            if (!prev) { v._trk[k] = { x: hp.x, z: hp.z }; continue; }
            const ddx = hp.x - prev.x, ddz = hp.z - prev.z;
            if (ddx * ddx + ddz * ddz > 0.16) {          // passo de 0,4 m
              stampTrack(prev.x, prev.z, hp.x, hp.z);
              prev.x = hp.x; prev.z = hp.z;
            }
          }
        } else if (v._trk) v._trk = null;
      } else if (piloto) {
        const T = v.din.tele;
        v.potencia = v.engasga > 0 ? 0.15 : 1; v.engasga = Math.max(0, v.engasga - dt);
        esterco(v, piloto.esterco, dt, false);
        pedais(v, piloto.gas, piloto.mao);
        T.trocou = T.batida = T.pouso = 0;
      } else {
        /* freio de estacionamento: impulso por roda e por passo, na MEDIDA DA MASSA (FREIO_PARADO) */
        for (let i = 0; i < 4; i++) { v.vehicle.setBrake(FREIO_PARADO * v.chassisBody.mass, i); v.vehicle.applyEngineForce(0, i); }
        /* carro pilotado por REMOTO: a pose vem da rede com velocidade zerada
           (br-game.js), então o cannon não gira as rodas sozinho. A dica
           visual (validada/clampada lá) alimenta o MESMO pipeline visual —
           wheelInfo.rotation/steering — sem nenhuma autoridade física. */
        const h = v.remoteHint;
        if (h && h.ttl > 0) {
          h.ttl -= dt;
          v.vehicle.setSteeringValue(h.steer, 0);
          v.vehicle.setSteeringValue(h.steer, 1);
          const dtc = Math.min(dt, 0.1);
          // convenção do cannon (indexUpAxis 1): frente = rotation NEGATIVA
          for (let i = 0; i < 4; i++)
            v.vehicle.wheelInfos[i].rotation -= h.speed * dtc / v.vehicle.wheelInfos[i].radius;
        }
      }
      /* visual = física, sem retoque: o grupo segue o chassi e cada pivô de
         roda segue o worldTransform do RaycastVehicle (suspensão + esterço +
         giro), convertido pro espaço local do grupo (escala unitária). */
      poseDoQuadro(v);
      _wq.copy(v.chassisBody.quaternion).invert();
      if (hasDriver || piloto) v.inclina = null;
      else if (v.outro || v.inclina) { inclinar(v, dt); _wq.copy(v.group.quaternion).invert(); }
      /* NO MENU A FÍSICA NÃO RODA — e sem ela a pose do RaycastVehicle é
         mentira. `stepPhysics` só existe no caminho de jogo (game.js); no
         menu cada módulo se atualiza sozinho, sem simulação. Com zero passo,
         `suspensionLength` fica em 0 (contra 0,55 de repouso) e nenhuma roda
         tem contato de raycast, então `updateWheelTransform` cola o pneu no
         ponto de conexão: ele sobe ~1,1 m, vai parar na altura da janela e
         flutua meio metro do chão. Era o primeiro plano do passeio de câmera
         do menu — a apresentação do jogo — com as rodas dentro da lataria.
         Enquanto a física não rodou, os pivôs ficam na pose calibrada com que
         o js/carwheels.js os montou (cfg.wheelsVis), que é exatamente a pose
         de carro parado. */
      const fisicaAtiva = world.stepnumber > 0;
      /* Pose de REPOUSO, no referencial do grupo. `cfg.wheelsVis` está no
         referencial VISUAL do chassi, e o grupo fica na origem FÍSICA — que é
         o centro de massa, `comDrop` ABAIXO da visual (ver createPhysics). A
         lataria já compensa isso (bodyRoot.position.y = comDrop); os pivôs de
         roda não compensavam, e em jogo ninguém percebia porque a pose física
         os sobrescreve todo frame. Sem física, a falta de compensação enterra
         o pneu exatamente `comDrop` no chão. */
      if (!fisicaAtiva) {
        if (v.visualWheels) {
          const dropVis = v.cfg.comDrop || 0;
          for (let i = 0; i < 4; i++) {
            const [wx, wyC, wz] = v.cfg.wheelsVis[i];
            v.visualWheels[i].position.set(wx, wyC + dropVis, wz);
            v.visualWheels[i].quaternion.identity();
          }
        }
        continue;
      }
      for (let i = 0; i < 4; i++) {
        v.vehicle.updateWheelTransform(i);
        if (!v.visualWheels) continue;
        const wt = v.vehicle.wheelInfos[i].worldTransform;
        const pivot = v.visualWheels[i];
        const o = v.chassisBody.position;
        _wv.set(wt.position.x - o.x, wt.position.y - o.y, wt.position.z - o.z).applyQuaternion(_wq);
        pivot.position.copy(_wv);
        _wq2.set(wt.quaternion.x, wt.quaternion.y, wt.quaternion.z, wt.quaternion.w);
        pivot.quaternion.copy(_wq).multiply(_wq2);
      }
      if (!hasDriver && !remoteActive && !piloto && v._suspensionActive) {
        const supported = v.vehicle.wheelInfos.reduce(
          (n, w) => n + (w.raycastResult.body ? 1 : 0), 0);
        const speedSq = v.chassisBody.velocity.lengthSquared() +
          v.chassisBody.angularVelocity.lengthSquared();
        if (supported >= 3 && speedSq < PARKED_SPEED_SQ) {
          v._parkedT += dt;
          if (v._parkedT >= PARKED_SLEEP_TIME) suspendParked(v);
        } else {
          v._parkedT = 0;
        }
      }
    }
    // o que o veículo atual faz ouvir e deixa para trás
    const kmh = speedKmh();
    /* o que ACONTECEU nos passos deste quadro: som, controle e câmera leem daqui */
    const T = cur.din.tele, E = cur.eventos, som = SFX.carro ? SFX.carro() : null;
    E.trocou = T.trocou; E.batida = T.batida; E.pouso = T.pouso > 2.5 ? T.pouso : 0;
    E.frente = T.batida ? T.frente : 0;
    E.encosta = world.contacts.some(c => (c.bi === cur.chassisBody || c.bj === cur.chassisBody) && Math.abs(c.ni.y) <= 0.7);
    T.trocou = T.batida = T.pouso = 0;
    if (state.driving && som) {
      if (E.trocou) som.trocou(E.trocou > 0);
      if (E.batida) som.batida(E.batida);
      if (E.pouso) som.pouso(E.pouso);
    }
    if (state.driving && !state.paused) Rastro.rodar(cur, dt);
    Rastro.quadro(dt);
    SFX.engineUpdate(kmh, state.driving && !state.paused && !(cur.embarque < CHAVE && cur.embarque !== null), T.gas, cur.cfg.engine, T, molhado());
    if (state.driving) ui.speedVal.textContent = Math.round(kmh);
  }

  /* DEBAIXO D'ÁGUA O MOTOR MORRE (js/fisicacarro.js lê `afogado`): com a lâmina d'água acima do
     centro do chassi — o motor está ali — ele para de puxar, e volta quando o carro sai. Antes o
     carro andava no fundo do lago como na estrada */
  const AFOGA_M = 0.1;
  function afogar(v, dirigindo) {
    const af = v.chassisBody.position.y < nivelDaAgua + AFOGA_M;
    if (af && !v.afogado && dirigindo) avisar('Motor afogado', 1600);
    v.afogado = af;
  }
  function speedKmh() { return cur.chassisBody.velocity.length() * 3.6; }
  /* `soLivre`: pula o carro em que outro jogador já está. É o que os convites
     de ENTRAR leem; sem isso o convite boiava em cima de quem estava dirigindo */
  function nearest(p, soLivre = false) {
    const cheios = soLivre && typeof window !== 'undefined' ? window.__BR_takenCars : null;
    let best = vehicles[0], bd = 1e9;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (soLivre && v.piloto && v.chassisBody.velocity.lengthSquared() > 9) continue;   // o carro que passa não convida ninguém
      if (v.destruido || (cheios && cheios.has(i))) continue; // explodiu: não se entra no que não existe
      const d = p.distanceTo(v.group.position);
      if (d < bd) { bd = d; best = v; }
    }
    return { v: best, d: bd };
  }

  /* EXPLODIU (js/veiculos.js): sai da física e da cena. O índice na frota
     fica — é a identidade do veículo no protocolo (`carOwners`, `car` do
     `state`). O grupo desce para longe: quem mede distância até ele (o
     empurrão do jogador em game.js, o prompt de ENTRAR) não o acha mais. */
  const LONGE_Y = -5000;
  function remover(v) {
    if (!v || v.destruido) return;
    v.destruido = true;
    v.semMotor = true;
    v.vehicle.removeFromWorld(world);   // corpo + o callback de suspensão
    v._suspensionActive = false;
    v.remoteHint = null;
    scene.remove(v.group);
    v.group.position.y = LONGE_Y;
  }
  /* solo, JOGAR DE NOVO: devolve o veículo inteiro (a pose vem do reset) */
  function restaurar(v) {
    if (!v) return;
    v.semMotor = false;
    if (!v.destruido) return;
    v.destruido = false;
    v.vehicle.addToWorld(world);
    v._suspensionActive = true;
    v._parkedT = 0;
    scene.add(v.group);
  }

  /* PINTURA NOVA (js/oficina.js): `cor` na lataria, ou null para a de fábrica. O esportivo já tem o material só
     dele; nos outros o da paleta é dividido entre os carros do modelo, e ganha um próprio na primeira tinta */
  function pintar(v, cor) {
    const nome = v.cfg.bodyMaterial || 'PaletteMaterial001', hex = cor != null ? cor : v.cfg.bodyTint != null ? v.cfg.bodyTint : 0xffffff;
    v.corNova = cor; v.barro = 0;
    if (v.bodyRoot) v.bodyRoot.traverse(o => {
      if (!o.isMesh || Array.isArray(o.material) || o.material.name !== nome) return;
      if (v.cfg.bodyTint == null && !o.material.userData.soDele) { o.material = noSeed(() => o.material.clone()); o.material.userData.soDele = true; receberLampadas(o.material); }
      o.material.color.setHex(hex);
    });
  }

  return {
    pintar, vehicles, nearest, update, speedKmh, ready, pisos: Pisos, rastro: Rastro, embarcar, desembarcar, farol, prepararLentes, amostraDasLentes, lanternas: luzes.o, visao, get noite() { return noiteK; }, wake: v => { if (!v.destruido) wakeVehicle(v); }, remover, restaurar,
    setCur(v) {
      cur = v;
      if (!v.destruido) wakeVehicle(v);
    },
    get cfg() { return cur.cfg; },
    get atual() { return cur; },
    get vehicle() { return cur.vehicle; },
    get chassisBody() { return cur.chassisBody; },
    get group() { return cur.group; },
  };
}
