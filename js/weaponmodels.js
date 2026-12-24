/* Modelos 3D reais das armas em primeira pessoa.
   Segue o padrão de js/car.js: cache por URL, normalização por bounding box,
   fallback no modelo procedural se a rede falhar. Além da troca visual:
   - religa parts.mag/parts.bolt nos nós do GLB quando o modelo os tem
     (a coreografia de recarga existente passa a mover geometria real);
   - toca animações embutidas do GLB ("reload"/"bolt_slide" da sniper leve),
     encaixadas na duração de recarga/ciclo da arma;
   - reposiciona o muzzleAnchor pra boca real do cano. */
import * as THREE from 'three';
import { acabarArma } from './acabamento.js';
import { forjar } from './armaria.js';
import { noSeed } from './meshutils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function createWeaponModels(deps) {
  const { arsenal } = deps;
  const loader = new GLTFLoader();
  const cache = new Map();
  const live = []; // { gun, mixer?, actions?, prevReloading, prevCycle }

  function cached(url) {
    if (!cache.has(url)) cache.set(url, loader.loadAsync(url));
    return cache.get(url);
  }

  /* calibração por arma: rotação de fábrica, comprimento alvo (m), offset fino,
     posição da boca do cano e (opcional) nós do GLB pra religar nas âncoras.
     `flip`/`yaw`: DMR, bazuca e plasma nascem no arquivo com a coronha para a
     frente (e o plasma ainda torto 30°): o jogador apontava o cano para si.
     `partes`: peças SOLTAS de uma malha única que viram mecanismo de verdade
     (carregador, bomba, gatilho). O teste recebe a caixa da peça no espaço da
     arma; os vértices são os mesmos, só o índice é repartido. */
  const DEFS = [
    { idx: 0, url: '/assets/models/Armas/low_poly_m4_rifle.glb',
      len: 0.98, pos: [0, -0.012, 0.02], muzzle: [-0.004, 0.047, -0.47],
      partes: {
        mag: cx => cx.min.y < -0.14 && cx.max.z < 0.1,
        gatilho: cx => cx.min.z > 0.125 && cx.max.z < 0.16 && cx.min.y > -0.05 && cx.max.y < 0.012,
      },
      /* a malha é uma só, com 43 peças soltas; no arquivo o cano aponta para
         +Y e Z é a altura. A luneta é a outra malha. */
      acabamento: (cx, nome) => {
        const y = (cx.min.y + cx.max.y) / 2, z = (cx.min.z + cx.max.z) / 2;
        if (/^Cylinder/.test(nome)) return 'aluminio';
        if (cx.max.y < -0.2 && cx.max.z - cx.min.z > 0.2) return 'polimero';           // coronha
        if (y > 0.4 && y < 0.7 && cx.max.y - cx.min.y > 0.3) return 'polimero';        // guarda-mão
        if (z < -0.05 && y < 0) return 'polimero';                                     // punho
        if (y > 0.7) return 'aco';                                                     // cano, massa de mira
        if (z < 0 && cx.min.y > 0.1) return 'aco';                                     // carregador
        return 'aluminio';                                                             // caixa e trilho
      } },
    { idx: 1, forja: true },   // js/armaria.js
    // ("Magazine_2" deste GLB é na verdade a mira frontal — fica onde está;
    //  o pente visível da recarga é complemento do weaponrig na âncora mag)
    { idx: 2, url: '/assets/models/Armas/low-poly_Sniper_lenta_forte.glb',
      len: 1.28, flip: true, pos: [0, -0.005, -0.10], muzzle: [0, 0.044, -0.74],
      luneta: { x: 0, y: 0.106, r: 0.026, z: [-0.27, 0.24] } },
    { idx: 3, url: '/assets/models/Armas/bazooka.optimized.glb',
      len: 1.3, flip: true, pos: [0, 0.02, 0.30], muzzle: [0.0575, 0.04, -0.35],
      sightGlass: /glass/i }, // vidro do scope lateral: a mira olha ATRAVÉS dele
    { idx: 4, url: '/assets/models/Armas/low-poly_Arma_do_Alien.glb',
      len: 0.62, flip: true, yaw: -0.525, pos: [0, 0, 0], muzzle: [0, 0.041, -0.31],
      glow: 0x2ee6c8 },
    // armas NOVAS (índices 6/7 do arsenal): sniper leve com animações embutidas
    // e escopeta de rajada — os modelos "rápida fraca" da pasta de assets.
    // Sniper: mag_4/bolt_6 são controlados pelos CLIPS ("reload"/"bolt_slide");
    // reparentar quebraria o PropertyBinding do mixer (raiz = root do GLB) e a
    // pose dos tracks — clipOwned marca as âncoras procedurais como cedidas.
    { idx: 6, url: '/assets/models/Armas/low-poly_sniper_Rápida_Fraca.glb',
      len: 1.16, pos: [0, -0.005, -0.17], muzzle: [-0.0165, 0.025, -0.75],
      luneta: { x: -0.0165, y: 0.072, r: 0.021, z: [-0.12, 0.18] },
      clipOwned: ['mag', 'bolt'], anims: true },
    { idx: 7, url: '/assets/models/Armas/low-poly_Shotgun_rápida_fraca.glb',
      len: 0.96, pos: [0, 0.005, 0.13], muzzle: [0, 0.046, -0.35],
      strip: /^Lamp/, bind: { pump: /^Cube010$/ } }, // guarda-mão REAL vira a bomba
  ];

  function tuneMaterials(root, def) {
    root.traverse(obj => {
      if (!obj.isMesh) return;
      obj.castShadow = false;
      obj.receiveShadow = false;
      obj.frustumCulled = false; // arma na câmera: culling erra com bounding do modelo
      obj.userData.importedWeaponModel = true;
      if (def.sightGlass) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        if (mats.some(m => m && def.sightGlass.test(m.name || ''))) {
          obj.userData.sightGlass = true;
          // a mira olha ATRAVÉS deste vidro: opaco viraria um buraco preto no ADS
          for (const m of mats) {
            m.transparent = true;
            m.opacity = 0.25;
            m.depthWrite = false;
          }
        }
      }
      for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        if (!m || !m.isMeshStandardMaterial) continue;
        if (!m.map) {
          m.roughness = Math.max(m.roughness, 0.55);
          const l = m.color.r * 0.299 + m.color.g * 0.587 + m.color.b * 0.114;
          if (l > 0.72) m.color.multiplyScalar(0.72 / l); // evita clarão no bloom
        }
        if (def.glow && m.emissive && m.emissive.getHex() === 0)
          m.emissiveIntensity = 0;
      }
    });
  }

  /* `KHR_materials_pbrSpecularGlossiness`: o three deixou de ler, e a cor de
     fábrica ia embora com ele — a escopeta de rajada, toda preta e cinza no
     arquivo, era desenhada como metal BRANCO. */
  function corDoFormatoAntigo(root) {
    root.traverse(o => {
      const e = o.isMesh && o.material.userData.gltfExtensions
        && o.material.userData.gltfExtensions.KHR_materials_pbrSpecularGlossiness;
      if (!e || e.diffuseTexture) return;
      const m = o.material = o.material.clone();
      m.color.fromArray(e.diffuseFactor || [1, 1, 1]);
      m.metalness = 0.55;
      m.roughness = 0.5;
    });
  }

  /* arma sem textura ganha o acabamento tirado da geometria (js/acabamento.js) */
  function acabar(root, def, metros) {
    root.traverse(o => {
      if (!o.isMesh || Array.isArray(o.material) || o.material.map || o.material.normalMap
        || o.material.transparent || o.material.roughness < 0.12 || def.glow) return;   // < 0,12 é lente
      const m = o.material;
      acabarArma(o, {
        metros: metros * o.matrixWorld.getMaxScaleOnAxis(),
        porIlha: def.acabamento ? cx => def.acabamento(cx, o.name) : null,
        material: { cor: m.color.toArray(), metal: m.metalness, rug: m.roughness, gasto: m.metalness > 0.3 ? 0.55 : 0.15 },
      });
    });
  }

  function normalized(gltf, def) {
    const imported = gltf.scene.clone(true);
    const doomed = [];
    imported.traverse(o => {
      if (o.isLight || o.isCamera || (def.strip && def.strip.test(o.name))) doomed.push(o);
    });
    for (const o of doomed) o.parent && o.parent.remove(o);
    tuneMaterials(imported, def);
    corDoFormatoAntigo(imported);

    // auto-orientação: deita o eixo mais COMPRIDO do modelo em Z (cano no eixo
    // da mira); def.flip resolve o 180° (modelos que nascem de costas)
    const rawBox = new THREE.Box3().setFromObject(imported);
    const rs = rawBox.getSize(new THREE.Vector3());
    const pre = rs.x >= rs.z ? Math.PI / 2 : 0;
    const oriented = new THREE.Group();
    oriented.rotation.y = pre + (def.flip ? Math.PI : 0) + (def.yaw || 0);
    if (def.pitch) oriented.rotation.x = def.pitch;
    oriented.add(imported);
    oriented.updateMatrixWorld(true);
    const raw = new THREE.Box3().setFromObject(oriented);
    const size = raw.getSize(new THREE.Vector3());
    if (size.z < 1e-4) throw new Error('modelo de arma sem volume: ' + def.url);
    const s = def.len / size.z;
    acabar(oriented, def, s);
    const scaled = new THREE.Group();
    scaled.scale.setScalar(s);
    scaled.add(oriented);
    scaled.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scaled);
    // centraliza X/Y na empunhadura e recua o corpo: a origem do grupo da arma
    // é onde a mão direita segura (mesma convenção dos modelos procedurais)
    scaled.position.set(
      -(box.min.x + box.max.x) * 0.5 + (def.pos ? def.pos[0] : 0),
      -(box.min.y + box.max.y) * 0.5 + (def.pos ? def.pos[1] : 0),
      -(box.min.z + box.max.z) * 0.5 + (def.pos ? def.pos[2] : 0),
    );
    return scaled;
  }

  /* A LUNETA DO MODELO É MACIÇA: lentes pintadas, anéis e degraus por dentro do
     tubo. No monitor o overlay 2D cobre isso; no headset quem punha o olho na
     ocular via um disco preto (DMR) ou vermelho (AGULHA) e nada do alvo. Cada
     malha ganha um segundo ÍNDICE, sem as faces que atravessam o caminho da
     luz: `abrirLuneta` troca um pelo outro — mesmos vértices, mesmo material,
     mesma draw call. As paredes do tubo somem sozinhas (só a frente desenha). */
  function prepararLuneta(gun, root, { x, y, r, z }) {
    gun.luneta = [];
    const chapa = new THREE.Triangle(), ZERO = new THREE.Vector3();
    root.updateWorldMatrix(true, true);
    const m = new THREE.Matrix4(), inv = new THREE.Matrix4().copy(gun.group.matrixWorld).invert();
    const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), e = new THREE.Vector3();
    root.traverse(o => {
      if (!o.isMesh) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index, fica = [];
      const total = idx ? idx.count : pos.count;
      m.multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < total; i += 3) {
        const v = [0, 1, 2].map(k => (idx ? idx.getX(i + k) : i + k));
        v.forEach((q, k) => p[k].fromBufferAttribute(pos, q).applyMatrix4(m));
        n.copy(p[1]).sub(p[0]).cross(e.copy(p[2]).sub(p[0])).normalize();
        let tapa = Math.abs(n.z) > 0.12 && p.every(q => q.z > z[0] && q.z < z[1]
          && Math.hypot(q.x - x, q.y - y) < r * 1.8);
        if (tapa) {                                   // e a face chega perto do eixo?
          for (const q of p) q.set(q.x - x, q.y - y, 0);
          tapa = chapa.set(...p).closestPointToPoint(ZERO, e).length() < r * 0.85;
        }
        if (!tapa) fica.push(...v);
      }
      o.material.side = THREE.FrontSide;
      if (fica.length === total) return;
      const aberta = new THREE.BufferGeometry();
      for (const k of Object.keys(g.attributes)) aberta.setAttribute(k, g.attributes[k]);
      aberta.setIndex(fica);
      gun.luneta.push({ malha: o, cheia: g, aberta });
    });
  }
  function abrirLuneta(gun, abre) {
    if (!gun || !gun.luneta || gun.lunetaAberta === abre) return;
    gun.lunetaAberta = abre;
    for (const l of gun.luneta) l.malha.geometry = abre ? l.aberta : l.cheia;
  }

  /* reparte uma malha única em peças: cada ilha (faces ligadas por posição) cuja
     caixa passa no teste vai para a peça; o resto fica. Os atributos são
     COMPARTILHADOS — a placa recebe um índice a mais, não vértices a mais. */
  function repartir(gun, root, partes) {
    gun.pecas = {};
    root.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(gun.group.matrixWorld).invert();
    const malhas = [];
    root.traverse(o => { if (o.isMesh) malhas.push(o); });
    const v = new THREE.Vector3(), m = new THREE.Matrix4();
    for (const o of malhas) {
      const pos = o.geometry.attributes.position, idx = o.geometry.index;
      const n = idx ? idx.count : pos.count, vert = i => (idx ? idx.getX(i) : i);
      m.multiplyMatrices(inv, o.matrixWorld);
      const ids = new Map(), pai = [], id = new Int32Array(pos.count);
      const raiz = x => { while (pai[x] !== x) x = pai[x] = pai[pai[x]]; return x; };
      const P = [];
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        const k = `${Math.round(v.x * 2e4)},${Math.round(v.y * 2e4)},${Math.round(v.z * 2e4)}`;
        if (!ids.has(k)) { ids.set(k, pai.length); pai.push(pai.length); P.push(v.clone()); }
        id[i] = ids.get(k);
      }
      for (let i = 0; i < n; i += 3) {
        const a = raiz(id[vert(i)]);
        pai[raiz(id[vert(i + 1)])] = a; pai[raiz(id[vert(i + 2)])] = a;
      }
      const caixas = new Map();
      P.forEach((p, i) => {
        const r = raiz(i);
        if (!caixas.has(r)) caixas.set(r, new THREE.Box3());
        caixas.get(r).expandByPoint(p);
      });
      const dono = new Map(), listas = { resto: [] }, alcance = {};
      for (const [r, cx] of caixas) {
        const nome = Object.keys(partes).find(k => partes[k](cx)) || 'resto';
        dono.set(r, nome);
        (alcance[nome] = alcance[nome] || new THREE.Box3()).union(cx);
      }
      for (let i = 0; i < n; i += 3) {
        const nome = dono.get(raiz(id[vert(i)]));
        (listas[nome] = listas[nome] || []).push(vert(i), vert(i + 1), vert(i + 2));
      }
      if (Object.keys(listas).length === 1) continue;
      const so = lista => {
        const g = new THREE.BufferGeometry();
        for (const k of Object.keys(o.geometry.attributes)) g.setAttribute(k, o.geometry.attributes[k]);
        g.setIndex(lista);
        return g;
      };
      for (const nome of Object.keys(listas)) {
        if (nome === 'resto') continue;
        const peca = o.clone(false);
        peca.geometry = so(listas[nome]);
        o.parent.add(peca);
        // o gatilho gira em torno do topo; carregador e bomba já têm nó no rig
        let no = gun.parts[nome];
        if (!no) {
          no = new THREE.Group();
          alcance[nome].getCenter(no.position).setY(alcance[nome].max.y);
          gun.group.add(no);
        }
        no.updateWorldMatrix(true, false);
        no.attach(peca);
        gun.pecas[nome] = no;
      }
      o.geometry = so(listas.resto);
    }
  }

  function findNode(root, re) {
    let hit = null;
    root.traverse(o => { if (!hit && re.test(o.name)) hit = o; });
    return hit;
  }

  /* esconde só a geometria procedural da ARMA — âncoras (mag/pump/bolt) e mãos
     continuam existindo e animando (viram alvos invisíveis do rig FP) */
  function esconderProcedural(gun) {
    const keep = new Set();
    for (const k of ['handL', 'handR']) if (gun.parts[k]) gun.parts[k].traverse(o => keep.add(o));
    gun.group.traverse(o => { if (o.isMesh && !keep.has(o)) o.visible = false; });
  }

  /* arma da armaria: o corpo é uma malha, e cada peça que se mexe entra no nó
     que o rig já anima (ou ganha um, com o pivô em `eixo`) */
  function vestir(gun, { corpo, pecas, muzzle }) {
    esconderProcedural(gun);
    const root = new THREE.Group();
    root.add(corpo);
    gun.group.add(root);
    gun.group.updateWorldMatrix(true, true);
    gun.modelRoot = root;
    gun.modelStatus = 'ready';
    gun.pecas = {};
    for (const [nome, { malha, eixo }] of Object.entries(pecas)) {
      let no = gun.parts[nome];
      if (!no) {
        no = new THREE.Group();
        if (eixo) no.position.fromArray(eixo);
        gun.group.add(no);
      }
      gun.group.add(malha);
      malha.updateWorldMatrix(true, false);
      no.updateWorldMatrix(true, false);
      no.attach(malha);
      gun.pecas[nome] = no;
    }
    gun.muzzleAnchor.position.fromArray(muzzle);
  }

  async function attach(def) {
    const gun = arsenal[def.idx];
    if (!gun) return;
    if (def.forja) { noSeed(() => vestir(gun, forjar(def.idx))); return; }
    try {
      const gltf = await cached(def.url);
      const root = normalized(gltf, def);

      esconderProcedural(gun);

      gun.group.add(root);
      gun.modelRoot = root;
      gun.modelStatus = 'ready';
      gun.abrirLuneta = abre => abrirLuneta(gun, abre);

      if (def.luneta) noSeed(() => prepararLuneta(gun, root, def.luneta));
      if (def.partes) noSeed(() => repartir(gun, root, def.partes));

      // religa nós reais do GLB nas âncoras animadas (pente sai de verdade) —
      // SÓ em modelos sem clips; nós de clip ficam sob a raiz do mixer
      if (def.bind) {
        for (const [part, re] of Object.entries(def.bind)) {
          const anchor = gun.parts[part];
          const node = findNode(root, re);
          if (anchor && node) {
            anchor.attach(node); // preserva a pose mundial
            node.visible = true;
          }
        }
      }
      if (def.clipOwned) {
        for (const part of def.clipOwned) {
          if (gun.parts[part]) gun.parts[part].userData.authority = 'clip';
        }
      }
      // boca do cano na ponta real do modelo
      if (def.muzzle) gun.muzzleAnchor.position.set(...def.muzzle);

      // animações embutidas (sniper leve): recarga e ferrolho do próprio GLB
      if (def.anims && gltf.animations && gltf.animations.length) {
        const mixer = new THREE.AnimationMixer(root);
        const actions = {};
        for (const clip of gltf.animations) {
          const a = mixer.clipAction(clip);
          a.setLoop(THREE.LoopOnce);
          a.clampWhenFinished = false;
          actions[clip.name] = { action: a, dur: clip.duration };
        }
        live.push({ gun, mixer, actions, prevReloading: false, prevCycle: 0 });
      }
    } catch (err) {
      gun.modelStatus = 'fallback';
      gun.modelError = err instanceof Error ? err.message : String(err);
      console.error('Arma GLB falhou, mantendo procedural:', def.url, err);
    }
  }

  /* ---- carregamento priorizado ---------------------------------------
     Antes: `Promise.all(DEFS.map(attach))` disparava as 7 armas de uma vez no
     boot. Os bytes são os mesmos, mas a ORDEM não: num celular em 4G o modelo
     da arma que está NA MÃO disputava banda com a bazuca que o jogador talvez
     nunca destranque, e o decode das 7 caía junto no mesmo instante.

     Agora é uma fila ordenada (arma equipada → destrancadas → trancadas) com
     duas em voo. `request(idx)` fura a fila, e `update()` — que roda todo
     frame — chama sozinho quando uma arma destranca ou entra na mão. Ou seja:
     trocar de arma promove o download na hora, sem gancho novo no game.js.

     `ready` continua sendo "todas resolvidas". Não dá pra antecipá-la: o
     game.js só chama WeaponRig.attachComplements depois dela, e o perfil de
     mira/mecanismo que o rig escolhe depende do GLB já estar no lugar —
     resolver antes deixaria a arma inicial sem mira. Trocar isso exige um
     gancho por arma no game.js (ver PEDIDO no relatório). */
  const IN_FLIGHT = 2;

  function rankOf(def) {
    const gun = arsenal[def.idx];
    if (!gun) return 3;
    if (gun.group && gun.group.visible) return 0; // a que já está na mão
    return gun.locked ? 2 : 1;
  }

  const pendingQueue = DEFS.slice().sort((a, b) => rankOf(a) - rankOf(b));
  const inFlight = new Set();
  let remaining = DEFS.length;
  let finishAll;
  const ready = new Promise(resolve => { finishAll = resolve; });

  function start(def) {
    inFlight.add(def.idx);
    Promise.resolve(attach(def)).catch(() => {}).then(() => {
      inFlight.delete(def.idx);
      if (--remaining <= 0) finishAll();
      else pump();
    });
  }

  function pump() {
    while (inFlight.size < IN_FLIGHT && pendingQueue.length) start(pendingQueue.shift());
  }

  /* Fura a fila. Estoura o limite de voo de propósito: modelo atrasado na mão
     do jogador é pior que um download simultâneo a mais. */
  function request(idx) {
    const at = pendingQueue.findIndex(d => d.idx === idx);
    if (at >= 0) start(pendingQueue.splice(at, 1)[0]);
  }

  pump();

  function update(dt) {
    // destrancou ou entrou na mão: sobe pro topo da fila neste mesmo frame
    for (let i = pendingQueue.length - 1; i >= 0; i--) {
      const def = pendingQueue[i];
      const gun = arsenal[def.idx];
      if (!gun) continue;
      if (gun.locked && !(gun.group && gun.group.visible)) continue;
      pendingQueue.splice(i, 1);
      start(def);
    }
    for (const w of live) {
      const { gun, mixer, actions } = w;
      // recarga: encaixa o clipe "reload" na duração real da arma
      if (gun.reloading && !w.prevReloading && actions.reload) {
        const { action, dur } = actions.reload;
        action.reset();
        action.timeScale = dur / Math.max(gun.reloadTime, 0.1);
        action.play();
      }
      // fim/CANCELAMENTO da recarga: devolve mag_4/bolt_6 ao bind. Sem isto, trocar
      // de arma no meio da recarga só zera gun.reloading (game.js) e os nós clip-owned
      // congelavam fora do lugar. reset()+update(0) aplica o frame 0 (bind) mesmo com
      // a arma invisível; stop() desliga sem replay-fantasma.
      if (!gun.reloading && w.prevReloading && actions.reload) {
        const { action } = actions.reload;
        action.reset(); mixer.update(0); action.stop();
      }
      // pós-tiro: ferrolho
      if (gun.cycleT > w.prevCycle && actions.bolt_slide) {
        const { action, dur } = actions.bolt_slide;
        action.reset();
        action.timeScale = dur / 0.32;
        action.play();
      }
      w.prevReloading = gun.reloading;
      w.prevCycle = gun.cycleT;
      if (gun.group.visible) mixer.update(dt);
    }
  }

  function status() {
    return DEFS.map(d => ({
      idx: d.idx,
      url: d.url,
      status: arsenal[d.idx]
        ? arsenal[d.idx].modelStatus || (pendingQueue.includes(d) ? 'fila' : 'loading')
        : 'sem-arma',
    }));
  }

  return { ready, update, status, request, get queued() { return pendingQueue.length; } };
}
