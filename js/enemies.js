/* SOLDADOS: patrulham um lugar, percebem por visão e som, investigam, chamam
   quem está ao lado, brigam de uma distância que dá para responder e voltam ao
   posto. Quem sabe o quê e quantos atiram juntos é js/mente.js; o passo é
   js/passo.js. deps explícitas. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fuseBody, corpoComSombra } from './meshutils.js';
import { pularEscondido, ossosSoNoDesenho } from './matrizes.js';
import { meleeBlocked, noHelicoptero, primeiroObstaculo, linhaLivre } from './aihelpers.js';
import { diretorDe, sorteador, noCampo, tempoDeNotar, anguloCurto, PESO } from './mente.js';
import { criarPasso, novoPasso, faseDaPassada } from './passo.js';

export function createEnemies(deps) {
  const { Chars, state = null } = deps;
  const { CFG, clamp, lerp, damp, rand, TAU, _v1, heightAt, groundAt = null, retaNoRelevo = null, slopeAt, terrainNormal, WATER_LEVEL, obstaclesNear, SFX, FX, scene, csmMat, Structures, addScore, addKillFeed, player, playerDamage, addTrauma, Car, Pickups, knuckleMat, lastShotInfo, worldSeed = 424242 } = deps;
  const D = diretorDe(player), sorte = sorteador(worldSeed ^ 0x501DAD);
  const passo = criarPasso({ Structures, obstaclesNear, heightAt, groundAt, WATER_LEVEL });
  // dois esquadrões: padrão (verde-oliva) e pesado (cinza-escuro com detalhe laranja)
  const clothG  = csmMat(new THREE.MeshStandardMaterial({ color: 0x4a5240, roughness: 0.75, metalness: 0.05 }));
  const clothH  = csmMat(new THREE.MeshStandardMaterial({ color: 0x363b46, roughness: 0.7, metalness: 0.1 }));
  const armorG  = csmMat(new THREE.MeshStandardMaterial({ color: 0x59626f, roughness: 0.45, metalness: 0.45 }));
  const armorH  = csmMat(new THREE.MeshStandardMaterial({ color: 0x272b34, roughness: 0.4, metalness: 0.55 }));
  const trimH   = csmMat(new THREE.MeshStandardMaterial({ color: 0x9c5018, roughness: 0.5, metalness: 0.3 }));
  const jointMat = csmMat(new THREE.MeshStandardMaterial({ color: 0x22252d, roughness: 0.6, metalness: 0.3 }));
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x200505, emissive: 0xff2417, emissiveIntensity: 2.8, roughness: 0.3 });
  const gunMat   = csmMat(new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.5, metalness: 0.5 }));

  const suitMat  = csmMat(new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.55, metalness: 0.1 }));
  const shirtMat = csmMat(new THREE.MeshStandardMaterial({ color: 0xe8e8ea, roughness: 0.7 }));
  const tieMat   = csmMat(new THREE.MeshStandardMaterial({ color: 0x8a1620, roughness: 0.6 }));
  const skinMat  = csmMat(new THREE.MeshStandardMaterial({ color: 0xc9a182, roughness: 0.75 }));
  /* 28 inimigos, 3 receitas de corpo: a geometria fundida é compartilhada
     (esqueleto e esfera continuam por boneco). Ver fuseBody(). */
  const bodyCache = new Map();
  function buildBody(heavy, suit) {
    const cloth = suit ? suitMat : heavy ? clothH : clothG;
    const armor = suit ? suitMat : heavy ? armorH : armorG;
    const g = new THREE.Group();
    const cast = m => { m.castShadow = true; return m; };
    /* Os membros eram Group e viraram Bone: mesmo Object3D, mesmo consumo de
       UUID (contrato do Math.random seedado intacto) e as MESMAS rotações lidas
       pelo FSM lá embaixo. A diferença é que agora o membro pode ser um osso da
       fusão em vez de um galho da cena — ver fuseBody() em js/meshutils.js. */
    const parts = { armL: new THREE.Bone(), armR: new THREE.Bone(), legL: new THREE.Bone(), legR: new THREE.Bone(), head: new THREE.Bone() };

    // tronco
    const torso = cast(new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.52, 6, 14), cloth));
    torso.position.y = 1.12; g.add(torso);
    if (suit) { // paletó aberto: camisa branca + gravata
      const shirt = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.46, 0.1, 1, 0.03), shirtMat);
      shirt.position.set(0, 1.22, 0.26); g.add(shirt);
      const tie = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.34, 0.04, 1, 0.015), tieMat);
      tie.position.set(0, 1.18, 0.31); tie.rotation.x = 0.06; g.add(tie);
    } else {
      const vest = cast(new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.52, 0.42, 2, 0.1), armor));
      vest.position.set(0, 1.22, 0.02); g.add(vest);
      for (let i = 0; i < 3; i++) {
        const pk = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.14, 0.06, 1, 0.02), jointMat);
        pk.position.set(-0.14 + i * 0.14, 1.1, 0.25); g.add(pk);
      }
      const pack = cast(new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.46, 0.2, 2, 0.06), heavy ? trimH : jointMat));
      pack.position.set(0, 1.3, -0.3); g.add(pack);
    }
    const belt = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.12, 0.4, 2, 0.04), jointMat);
    belt.position.set(0, 0.88, 0); g.add(belt);

    // cabeça articulada
    parts.head.position.y = 1.78;
    const skull = cast(new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), suit ? skinMat : jointMat));
    parts.head.add(skull);
    if (suit) { // cabelo + óculos escuros
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 10, 0, TAU, 0, Math.PI * 0.5), suitMat);
      hair.position.y = 0.05; parts.head.add(hair);
      const shades = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.07, 0.1, 1, 0.02), knuckleMat);
      shades.position.set(0, 0.03, 0.19); parts.head.add(shades);
    } else {
      const helmet = cast(new THREE.Mesh(new THREE.SphereGeometry(0.285, 16, 12, 0, TAU, 0, Math.PI * 0.58), armor));
      helmet.position.y = 0.04; parts.head.add(helmet);
      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 6, 16), armor);
      brim.rotation.x = Math.PI / 2; brim.position.y = 0.03; parts.head.add(brim);
      const visor = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.09, 0.12, 1, 0.03), visorMat);
      visor.position.set(0, 0.0, 0.2); parts.head.add(visor);
      if (heavy) {
        const crest = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 6), trimH);
        crest.position.y = 0.36; parts.head.add(crest);
      }
    }
    g.add(parts.head);

    // braços: ombreira + braço + cotovelo + antebraço dobrado + mão
    for (const [k, s] of [['armL', -1], ['armR', 1]]) {
      const p = parts[k];
      p.position.set(s * 0.42, 1.5, 0);
      const pad = cast(new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 9), armor));
      pad.scale.y = 0.85; p.add(pad);
      const upper = cast(new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.26, 5, 10), cloth));
      upper.position.y = -0.22; p.add(upper);
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), jointMat);
      elbow.position.y = -0.4; p.add(elbow);
      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.24, 5, 10), jointMat);
      fore.position.set(0, -0.56, 0.07); fore.rotation.x = -0.28; p.add(fore);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), jointMat);
      hand.position.set(0, -0.7, 0.14); p.add(hand);
      g.add(p);
    }
    // pernas: coxa + joelheira + canela + bota
    for (const [k, s] of [['legL', -1], ['legR', 1]]) {
      const p = parts[k];
      p.position.set(s * 0.17, 0.82, 0);
      p.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), jointMat));
      const thigh = cast(new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.26, 5, 10), cloth));
      thigh.position.y = -0.2; p.add(thigh);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), armor);
      knee.position.set(0, -0.38, 0.03); p.add(knee);
      const shin = cast(new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.24, 5, 10), jointMat));
      shin.position.y = -0.56; p.add(shin);
      const boot = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.12, 0.3, 1, 0.04), jointMat);
      boot.position.set(0, -0.74, 0.06); p.add(boot);
      g.add(p);
    }
    // arma do inimigo: receiver + cano + carregador + coronha
    const w = new THREE.Group();
    w.position.set(0.02, -0.62, 0.22);
    const recv = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.1, 0.4, 1, 0.02), gunMat); w.add(recv);
    const barr = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8), gunMat);
    barr.rotation.x = Math.PI / 2; barr.position.set(0, 0.02, 0.32); w.add(barr);
    const mg = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.14, 0.07, 1, 0.02), gunMat);
    mg.position.set(0, -0.1, 0.05); mg.rotation.x = -0.15; w.add(mg);
    const stk = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.07, 0.16, 1, 0.02), gunMat);
    stk.position.set(0, -0.01, -0.26); w.add(stk);
    parts.armR.add(w);
    const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({
      color: 0xffd9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    flash.position.set(0.02, -0.62, 0.72); parts.armR.add(flash);
    // opacidade 0 NÃO evita a draw call: o plano só existe nos 60 ms do tiro
    flash.visible = false;

    /* PERF: até aqui o boneco são ~32 (executivo) a 38 (soldado) meshes soltos,
       ou seja, uma draw call cada. Medido no viewport de celular, os 8
       executivos da Torre Nexus custavam 256 das 560 draw calls do frame.
       fuseBody junta tudo em UMA malha (`unir`: cor, rugosidade, metal e brilho
       viram atributo do vértice), usando os membros como ossos rígidos. Cor,
       sombra e pose ficam idênticas; o flash fica de fora porque tem material próprio e é ligado/
       desligado no tiro. O corpo tem que estar na origem e em repouso aqui,
       que é onde o esqueleto tira as inversas. */
    const { skeleton } = fuseBody(g, {
      bones: [g, parts.head, parts.armL, parts.armR, parts.legL, parts.legR],
      keep: [flash], unir: corpoComSombra(csmMat),
      cache: bodyCache, cacheKey: suit ? 'executivo' : heavy ? 'pesado' : 'padrao',
    });
    return { g, parts, flash, skeleton };
  }

  /* LINHA DE VISÃO e LINHA DE TIRO são a mesma regra da bala do jogador:
     parede, chão e tronco (js/aihelpers.js:primeiroObstaculo). Antes a visão
     só olhava parede + 11 amostras de chão, e o TIRO não olhava nada: saía
     sempre que o soldado "via" — e ele via o OLHO de quem estava em pé (1,5 m)
     mesmo com o jogador agachado atrás de um caixote de 1,4 m, e mandava a
     bala no PEITO agachado (0,95 m), através do caixote (80 de dano medido,
     test/pve-parede.test.js). */
  const mundo = { Structures, heightAt, retaNoRelevo, obstaclesNear };
  const hasLOS = (from, to) => linhaLivre(from, to, mundo);
  // o jogador está ao alcance do PvE? (morto não; no helicóptero não — ver aihelpers)
  const alcancavel = () => !player.dead && !noHelicoptero(state);
  /* onde fica a CABEÇA e o PEITO de verdade: o olho segue a câmera de
     game.js (lerp(1,62; 1,04; agachar)); o peito é o alvo de sempre do tiro */
  const olhoDoJogador = out => { out.copy(player.pos); out.y += lerp(1.62, 1.04, player.crouchT || 0); return out; };
  const peitoDoJogador = out => { out.copy(player.pos); out.y += lerp(1.5, 0.95, player.crouchT || 0); return out; };
  // temporários PRÓPRIOS: o `_v3` de game.js era o olho do jogador E o fim do
  // traçante de um tiro errado — o erro de um soldado virava a "visão" do
  // próximo da lista (o de trás da parede passava a ver o jogador)
  const _pOlho = new THREE.Vector3(), _eOlho = new THREE.Vector3(), _eFim = new THREE.Vector3(),
    _eV = new THREE.Vector3(), _eN = new THREE.Vector3();

  /* raio em que o soldado OUVE o tiro do jogador (sentidos, lá embaixo) — e
     por isso também o raio da briga: posto não renasce dentro dele */
  const OUVIDO = 75;
  /* até onde o tiro TIRA do posto; daí até OUVIDO ele só vira a cabeça. Todo
     mundo a 75 m largando o posto a cada disparo era metade do enxame */
  const VEM_OLHAR = 45;
  const VE = 50, VE_ATENTO = 78;          // m: patrulhando, e já sabendo do jogador
  const COLEIRA = 85;                     // até onde persegue antes de voltar ao posto
  /* a rajada se anuncia: ergue a arma, trava a mira e só então atira. A mira
     segue o jogador com atraso, então quem anda de lado sai dela */
  const AVISO_S = 0.55, MIRA_ATRASO = 0.32;

  /* ================================================================
     O ANDAR DO POSTO É A LAJE DELE (executivos da Torre Nexus).
     O executivo não usa escada: anda no piso `plan.floorY`. Antes a
     altura era `max(terreno, floorY)` e o x/z era livre — perseguindo
     quem estava na escada ele saía da laje e entrava no POÇO, parado no
     ar sobre o lance que desce ou enterrado no que sobe (medido: 844
     quadros fora da laje em 5 sorteios, test/torre-seguranca.test.js), e
     de lá atirava para baixo por entre os degraus. As lajes do andar são
     as caixas `noCollide` de js/paredes.js com topo no piso do posto; sem
     nenhuma (a cidade caiu), vale o terreno.
     ================================================================ */
  function lajesDoPosto(e) {
    if (!e.plan || e.plan.floorY === undefined) return null;
    const walls = Structures.walls;
    if (!walls) return null;
    if (e._lajesN !== walls.length || e._lajesU !== walls[walls.length - 1]) {
      e._lajes = walls.filter(b => b.noCollide && Math.abs(b.y1 - e.plan.floorY) < 1e-3);
      e._lajesN = walls.length; e._lajesU = walls[walls.length - 1];
    }
    return e._lajes;
  }
  const sobre = (lajes, x, z) => {
    for (let i = 0; i < lajes.length; i++) {
      const b = lajes[i];
      if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return true;
    }
    return false;
  };
  /* devolve o corpo à laje se o passo deste quadro o tirou dela (desliza
     no eixo que ainda cabe); `true` = ele está na laje do posto. Quem já
     estava fora dela (a cidade caiu, ou um cenário sem a laje dele) não é
     preso: segue a regra antiga, `pisoDe` abaixo. */
  function prenderNaLaje(e, px, pz) {
    const lajes = lajesDoPosto(e);
    if (!lajes || !lajes.length) return false;
    const p = e.group.position;
    if (sobre(lajes, p.x, p.z)) return true;
    if (!sobre(lajes, px, pz)) return false;
    if (sobre(lajes, px, p.z)) { p.x = px; e.ragVel.x = 0; }
    else if (sobre(lajes, p.x, pz)) { p.z = pz; e.ragVel.z = 0; }
    else { p.x = px; p.z = pz; e.ragVel.x = 0; e.ragVel.z = 0; }
    return true;
  }
  // piso sob o corpo: a laje do posto (se está nela); fora dela, o de sempre
  function pisoDe(e, naLaje) {
    const h = heightAt(e.group.position.x, e.group.position.z);
    if (!e.plan || e.plan.floorY === undefined) return h;
    return naLaje ? e.plan.floorY : Math.max(h, e.plan.floorY);
  }

  /* ================================================================
     POSTO NÃO RENASCE À VISTA. O inimigo de posto (executivo da torre,
     guarda da base) voltava em 7–12 s NO MESMO PONTO — medido no jogo: a
     9,18 m do jogador, com a linha de visada livre. Para quem estava ali
     isso é "ele não morre". A regra é a do diretor do Left 4 Dead
     (Michael Booth, "The AI Systems of Left 4 Dead", Valve, 2009): o
     nascimento procura "a spot near the Survivors, not visible to any of
     them" e os especiais usam "valid area in the AAS not visible by the
     Survivor team". Aqui: o relógio de 7–12 s continua, mas só vale com
     o posto E o corpo fora da vista do jogador e ele fora do raio da briga
     (OUVIDO). Até lá o corpo fica onde caiu. O soldado sem posto nasce
     sorteado a mais de 45 m e segue o ciclo de sempre.
     ================================================================ */
  const _post = new THREE.Vector3(), _corpo = new THREE.Vector3();
  const VISTA = CFG.VIEW_DIST || Infinity; // além da névoa nada é desenhado
  const avista = (olho, p) => olho.distanceTo(p) < VISTA && hasLOS(olho, p);
  function podeRenascer(e) {
    if (!e.plan) return true;
    const olho = olhoDoJogador(_pOlho);
    const py = e.plan.floorY !== undefined ? e.plan.floorY : heightAt(e.plan.x, e.plan.z);
    _post.set(e.plan.x, py + 1.5, e.plan.z);
    if (olho.distanceTo(_post) < OUVIDO) return false;
    if (avista(olho, _post)) return false;
    _corpo.copy(e.group.position); _corpo.y += 0.4;
    return !avista(olho, _corpo);
  }

  const NAMES = ['Sentinela', 'Vigia', 'Caçador', 'Lâmina', 'Falcão', 'Brutamontes'];
  const list = [];

  /* o soldado sem posto patrulhava o mapa e voltava em 7–12 s, a 45 m: matar não
     adiantava. Agora o lugar limpo fica limpo, e ele volta longe e sem ser visto */
  const VOLTA_S = [70, 110], NASCE_LONGE = 130;
  function randomSpawn() {
    for (let i = 0; i < 40; i++) {
      const a = rand(TAU), r = rand(70, CFG.WORLD_SIZE * 0.42);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x - player.pos.x, z - player.pos.z) > 45 && slopeAt(x, z) < 0.5 && heightAt(x, z) > WATER_LEVEL + 0.8) return { x, z };
    }
    return { x: 90, z: 90 };
  }

  /* C4 do critério AAA (docs/vr/criterio-aaa.md): humano ≈1,75 m, tolerância
     5%. O soldado comum/executivo nascia em scale 1, e `hitSpheres()` (mais
     abaixo) publica o topo da cabeça em 1,8+0,3 = 2,10 m nesse scale — 20%
     acima do alvo, sem justificativa de design escrita (diferente do
     `heavy`, que é grande de propósito — "Brutamontes"). `hitSpheres()` já
     multiplica tudo por `group.scale.y`, então corrigir o scale corrige
     malha e hitbox JUNTAS, sem dessincronizar uma da outra. 1,75/2,10 dá
     1,7500 m exato. */
  const HUMAN_SCALE = 1.75 / 2.1;

  function makeEnemy(idx, plan) {
    const heavy = !plan && idx % 4 === 3;
    const suit = !!(plan && plan.suit);
    const { g, parts, flash, skeleton } = buildBody(heavy, suit);
    // escala real fica em respawn() (chamado no fim deste construtor) — ele
    // sobrescreve qualquer scale posto aqui antes de existir `e`
    scene.add(pularEscondido(g));
    const e = {
      id: idx,
      heavy, suit, plan: plan || null,
      maxHp: heavy ? 180 : suit ? 120 : 100,
      flinchT: 0,
      name: (suit ? 'Executivo' : plan && plan.army ? 'Soldado' : heavy ? 'Brutamontes' : NAMES[idx % NAMES.length]) + '-' + String(idx + 1).padStart(2, '0'),
      group: g, parts, flash, skeleton, // skeleton: hook de QA do corpo fundido
      alive: true, health: 100,
      fsm: 'PATRULHA',
      home: { x: 0, z: 0 }, waypoints: [], wpIdx: 0,
      yaw: rand(TAU), walkPhase: rand(TAU), speedF: 0,
      lastKnown: new THREE.Vector3(),
      // losT -99: com 0 o soldado "via" o jogador nos 0,25 s iniciais do relógio
      senseAcc: rand(0.15), losT: -99, alertT: 0, agora: 0,
      burstLeft: 0, nextBurst: rand(1, 2), nextShot: 0, flashT: 0,
      ragVel: new THREE.Vector3(), ragSpin: 0, deadT: 0, respawnT: 0,
      passo: novoPasso(), medo: 0, avisoAte: 0, provocadoAte: -99, posto: null, postoAte: 0, olharBase: 0, paradoAte: 0, chegouEm: 0, tiroOuvido: -99,
      mira: new THREE.Vector3(), miraEm: -99, espera: 0, preso: false,
      sphCache: [{ c: new THREE.Vector3(), r: 0.3, part: 'head' },
                 { c: new THREE.Vector3(), r: 0.43, part: 'body' },
                 { c: new THREE.Vector3(), r: 0.4, part: 'body' },
                 { c: new THREE.Vector3(), r: 0.36, part: 'body' }],
      hitSpheres() {
        const p = this.group.position, s = this.group.scale.y;
        // o Guardião leva a cabeça à frente do corpo: a esfera vai aonde ela está desenhada
        const f = this.hasModel ? 0.13 * s : 0;
        this.sphCache[0].c.set(p.x + Math.sin(this.yaw) * f, p.y + (f ? 1.84 : 1.8) * s, p.z + Math.cos(this.yaw) * f); this.sphCache[0].r = 0.3 * s;
        this.sphCache[1].c.set(p.x, p.y + 1.22 * s, p.z); this.sphCache[1].r = 0.43 * s;
        this.sphCache[2].c.set(p.x, p.y + 0.78 * s, p.z); this.sphCache[2].r = 0.4 * s;
        this.sphCache[3].c.set(p.x, p.y + 0.36 * s, p.z); this.sphCache[3].r = 0.36 * s;
        return this.sphCache;
      },
      damage(dmg, hitPos, dir, head) {
        if (!this.alive) return false;
        this.health -= dmg;
        this.flinchT = 1; // reação de impacto
        // levar tiro acorda o inimigo
        this.lastKnown.copy(player.pos); this.medo = 1; this.provocadoAte = D.relogio + 10; this.losT = this.agora;
        if (this.fsm === 'PATRULHA' || this.fsm === 'ALERTA') this.fsm = 'PERSEGUIR';
        if (this.health <= 0) { this.die(dir, head ? 'na cabeça' : null); return true; }
        return false;
      },
      die(dir, headTag) {
        this.alive = false;
        this.fsm = 'MORTO';
        this.deadT = 0;
        if (this.mixer) this.mixer.timeScale = 0; // congela a pose no tombo
        this.respawnT = this.plan ? rand(7, 12) : sorte(...VOLTA_S);
        D.morreu(this, this.group.position.distanceTo(player.pos));
        this.ragVel.set(dir.x, 0, dir.z).normalize().multiplyScalar(rand(5, 8));
        this.ragVel.y = rand(3, 4.6);
        this.ragSpin = rand(-1, 1) > 0 ? 1 : -1;
        addKillFeed(`<b>Você</b> ▸ ${this.name}${headTag ? ' <b>· ' + headTag + '</b>' : ''}`);
        addScore(headTag ? 150 : 100, true);
        Pickups.drop(this.group.position, false, this.suit ? 'executivo' : this.heavy ? 'pesado' : 'soldado');   // todo inimigo entrega (js/recompensa.js)
      },
      respawn() {
        let s = this.plan ? { x: this.plan.x, z: this.plan.z } : randomSpawn();
        for (let i = 0; this.jaNasceu && !this.plan && i < 8 && Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < NASCE_LONGE; i++) s = randomSpawn();
        this.jaNasceu = true; this.medo = 0; this.avisoAte = 0; this.paradoAte = 0; Object.assign(this.passo, novoPasso());
        this.home = s;
        this.waypoints = [];
        const wr = this.plan ? [2.5, 5] : [9, 17];
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + rand(0.6);
          this.waypoints.push({ x: s.x + Math.cos(a) * rand(wr[0], wr[1]), z: s.z + Math.sin(a) * rand(wr[0], wr[1]) });
        }
        const gy = this.plan && this.plan.floorY !== undefined ? this.plan.floorY : heightAt(s.x, s.z);
        this.group.position.set(s.x, gy, s.z);
        this.group.rotation.set(0, this.yaw, 0);
        this.group.scale.setScalar(this.heavy ? 1.16 : HUMAN_SCALE);
        this.health = this.maxHp;
        this.alive = true;
        this.fsm = 'PATRULHA';
        if (this.mixer) this.mixer.timeScale = 1;
      },
    };
    e.respawn();
    list.push(e);
    return e;
  }
  for (let i = 0; i < CFG.ENEMY_COUNT; i++) makeEnemy(i);
  for (const c of Structures.enemyCamps) makeEnemy(list.length, c); // torre + bases militares

  /* ---- pele nova: GUARDIÃO mutante rigado (Guardiao.glb, anims Punch/Shoot/Walk).
     Troca só o VISUAL: FSM, hitbox e balanceamento continuam idênticos.
     Executivos (suit) mantêm o corpo procedural — são civis, não mutantes. */
  /* ALTURA: o Guardião anda CURVADO. Com 1,92 m de modelo e a escala de humano
     por cima, o soldado que o jogador via tinha de 1,50 a 1,62 m, "sempre
     agachando no solo", com a esfera da cabeça até 1,75 m: um palmo de ar que
     valia tiro na cabeça. 2,16 leva o topo desenhado a 1,75 m na média da
     passada; esferas, mira e dano não mudam. test/enemy-escala-c4.test.js mede
     o vértice. */
  if (Chars) Chars.character('/assets/models/Personagens/Guardiao.glb', { height: 2.16 })
    .then(mold => {
      for (const e of list) {
        if (e.suit) continue;
        const { root, mixer, actions, findNode } = mold.build();
        // esconde o boneco procedural, mas mantém os grupos (o FSM anima
        // parts.* e a lógica de mira/flash usa as âncoras)
        e.group.traverse(o => { if (o.isMesh) o.visible = false; });
        /* NOTA (comportamento PRÉ-EXISTENTE, não mexido nesta rodada): o
           traverse acima também apaga o plano do flash e nada o reacende — o
           inimigo com o GLB do Guardião nunca mostra fogo de cano. Marcar aqui
           impede que a troca de visibilidade nova (update) "conserte" isso por
           acidente e mude o visual sem pedido. */
        e.flashMuted = true;
        e.group.add(root);
        e.hasModel = true;
        e.mixer = mixer;
        e.actions = actions;
        e.animT = 0; // tempo de animação à espera de alguém ver (js/matrizes.js)
        e.animLeve = ossosSoNoDesenho(root, () => { if (e.animT > 0) { mixer.update(e.animT); e.animT = 0; } });
        if (actions.Walk) { actions.Walk.play(); actions.Walk.setEffectiveWeight(1); actions.Walk.timeScale = 0; }
        if (actions.Shoot) { actions.Shoot.setLoop(THREE.LoopOnce, 1); actions.Shoot.clampWhenFinished = false; }
        if (actions.Punch) { actions.Punch.setLoop(THREE.LoopOnce, 1); }
        const barrel = findNode('MuzzleFlash') || findNode('GunBarrel');
        if (barrel && e.flash) { barrel.add(e.flash); e.flash.position.set(0, 0, 0); }
        e.nextMelee = 0;
      }
    })
    .catch(err => console.error('Guardião GLB falhou — inimigos seguem procedurais:', err));

  /* tiro do inimigo: hitscan com spread, tracer e chance de errar */
  const _eFrom = new THREE.Vector3(), _eTo = new THREE.Vector3(), _eDir = new THREE.Vector3();
  function enemyFire(e) {
    e.flashT = 0.06;
    if (e.actions && e.actions.Shoot) e.actions.Shoot.reset().play();
    _eFrom.copy(e.group.position); _eFrom.y += 1.45 * e.group.scale.y;
    SFX.enemyShot(_eFrom); // som sai do cano: dá pra achar de onde levou tiro
    // mira no peito; se o peito está coberto e a cabeça não (quem espia por
    // cima da cobertura), mira na cabeça
    peitoDoJogador(_eTo);
    if (!hasLOS(_eFrom, _eTo)) olhoDoJogador(_eTo);
    // atira para onde a MIRA está; ela persegue o corpo com atraso (AVISO_S)
    _eDir.copy(_eTo).sub(_eFrom);
    if (e.miraEm > -99) { _eDir.x += e.mira.x - player.pos.x; _eDir.z += e.mira.z - player.pos.z; }
    _eDir.normalize();
    _eDir.x += rand(-0.045, 0.045); _eDir.y += rand(-0.03, 0.03); _eDir.z += rand(-0.045, 0.045);
    _eDir.normalize();
    // aproximação mais próxima do raio ao alvo
    _eV.copy(_eTo).sub(_eFrom);
    const proj = Math.max(0, _eV.dot(_eDir));
    _eFim.copy(_eFrom).addScaledVector(_eDir, proj);
    const miss = _eFim.distanceTo(_eTo);
    const range = _eFrom.distanceTo(_eTo);
    const acerta = miss < 0.5 && alcancavel();
    const ate = acerta ? proj : range + rand(2, 8);
    // a bala voa pela reta SORTEADA: parede, chão ou tronco no caminho param ela ali
    let bate = primeiroObstaculo(_eFrom, _eDir, ate, mundo);
    /* ...e o ACERTO vai para o corpo (_eTo), que é por onde o traçante passa
       e onde o dano cai. A reta sorteada só chega a 0,5 m dele: ela pode
       passar ao lado de um obstáculo que a reta até o corpo atravessa —
       medido no jogo real, 6 acertos com o traçante 1,0–1,3 cm dentro de um
       degrau da escada da Torre Nexus. Acerto exige as DUAS livres. */
    if (bate >= ate && acerta) {
      _eV.copy(_eTo).sub(_eFrom).normalize();
      const bateNoCorpo = primeiroObstaculo(_eFrom, _eV, range, mundo);
      if (bateNoCorpo < range) { _eDir.copy(_eV); bate = bateNoCorpo; }
    }
    if (bate < ate || (acerta && bate < range)) {
      _eFim.copy(_eFrom).addScaledVector(_eDir, bate);
      FX.spawnTracer(_eFrom, _eFim, 0xff8866);
      FX.burst(_eFim, _eN.copy(_eDir).negate(), 'spark');
      return;
    }
    if (acerta) {
      FX.spawnTracer(_eFrom, _eTo, 0xff8866);
      playerDamage((e.heavy ? rand(9, 14) : rand(6, 11)) | 0, _eFrom, { type: 'enemy' });
    } else {
      _eFim.copy(_eFrom).addScaledVector(_eDir, ate);
      _eFim.y = Math.max(_eFim.y, heightAt(_eFim.x, _eFim.z));
      FX.spawnTracer(_eFrom, _eFim, 0xff8866);
      if (_eFim.y <= heightAt(_eFim.x, _eFim.z) + 0.1) { terrainNormal(_eFim.x, _eFim.z, _eN); FX.burst(_eFim, _eN, 'dirt'); }
    }
  }

  /* quem viu avisa quem está ao lado: os dois mais próximos, não o mapa */
  function chamar(e, t) {
    let n = 0;
    for (const o of list) {
      if (o === e || !o.alive || o.fsm !== 'PATRULHA' || n >= 2) continue;
      if (o.group.position.distanceTo(e.group.position) > 20 || Math.abs(o.group.position.y - e.group.position.y) > 2.5) continue;
      o.fsm = 'ALERTA'; o.alertT = t; o.chegouEm = 0; o.lastKnown.copy(e.lastKnown); n++;
    }
  }

  function update(dt, t) {
    D.passo(t);
    for (const e of list) {
      const g = e.group;

      /* ---------- morto: ragdoll falso ----------
         O corpo cai no chão EM QUE MORREU e bate em parede: antes ele só
         conhecia o terreno — o executivo do 3º andar voava 7,6 m, passava
         pela fachada e caía 6,8 m até a rua. Soldado sem posto encolhe e
         some (renasce sorteado longe); o de posto fica caído até poder
         renascer fora da vista (podeRenascer). */
      if (!e.alive) {
        e.deadT += dt;
        if (e.deadT < 1.5) {
          const px = g.position.x, pz = g.position.z;
          e.ragVel.y -= 18 * dt;
          g.position.addScaledVector(e.ragVel, dt);
          Structures.collide(g.position, 0.3, 0.6);
          const naLaje = prenderNaLaje(e, px, pz);
          const gy = pisoDe(e, naLaje);
          if (g.position.y < gy) { g.position.y = gy; e.ragVel.multiplyScalar(0.6); e.ragVel.y = 0; }
          g.rotation.x = Math.min(Math.PI / 2, g.rotation.x + dt * 5) * 1;
          g.rotation.z += e.ragSpin * dt * 2.4;
          if (!e.plan && e.deadT > 1.1) {
            const k = 1 - (e.deadT - 1.1) / 0.4;
            g.scale.setScalar(Math.max(0.001, k));
          }
        } else {
          if (!e.plan) g.scale.setScalar(0.001);
          e.respawnT -= dt;
          if (e.respawnT <= 0) {
            if (podeRenascer(e)) { g.rotation.set(0, 0, 0); e.respawn(); }
            else e.respawnT = 0.5; // olha de novo daqui a meio segundo
          }
        }
        continue;
      }

      const dPlayer = g.position.distanceTo(player.pos);
      e.agora = t;

      /* ---------- atropelamento ---------- */
      if (Car.speedKmh() > 24 && g.position.distanceTo(Car.group.position) < 2.4) {
        _v1.copy(Car.chassisBody.velocity).normalize();
        e.die(_v1, null);
        addTrauma(0.2);
        continue;
      }
      /* longe de todo mundo o passo é mais grosso: a névoa fecha antes */
      let q = dt;
      if (dPlayer > 160 && dt > 0) { e.espera += dt; if (e.espera < 0.1) continue; q = e.espera; e.espera = 0; }

      /* ---------- sentidos (escalonado p/ performance) ---------- */
      e.senseAcc += q;
      const rumoP = Math.atan2(player.pos.x - g.position.x, player.pos.z - g.position.z), podeVer = alcancavel() && !D.emGraca;
      let sees;
      if (e.senseAcc > 0.16) {
        const passou = Math.min(0.4, e.senseAcc), sabe = e.fsm !== 'PATRULHA';
        e.senseAcc = 0;
        const alcance = (sabe ? VE_ATENTO : VE) * (1 - 0.35 * ((scene.userData && scene.userData.noite) || 0));
        // vê a CABEÇA (olho da câmera), não um olho fixo de quem está em pé
        const ve = podeVer && dPlayer < alcance && (sabe || noCampo(dPlayer, anguloCurto(rumoP - e.yaw), alcance, false)) &&
          hasLOS(_eOlho.set(g.position.x, g.position.y + 1.7 * g.scale.y, g.position.z), olhoDoJogador(_pOlho));
        e.medo = ve ? Math.min(1, e.medo + passou / tempoDeNotar(dPlayer, alcance, player.crouchT || 0)) : Math.max(0, e.medo - passou / 3.5);
        sees = ve && (sabe || e.medo >= 1);
        if (ve && !sees && e.medo > 0.3) e.olharPara = rumoP;            // desconfiou: para e encara
        else if (e.medo <= 0.3) e.olharPara = null;
        if (sees) { e.lastKnown.copy(player.pos); e.losT = t; }
        if (podeVer && !sabe) {
          /* passo perto e tiro por perto. Dois vão ver (D.podeInvestigar), o resto encara o lado do barulho */
          const passos = dPlayer < D.passos, tiro = lastShotInfo.t > t - 0.4 && lastShotInfo.t !== e.tiroOuvido;
          const dTiro = tiro ? g.position.distanceTo(lastShotInfo.pos) : Infinity;
          if (passos) e.medo = Math.min(1, e.medo + passou * 1.1);
          if ((passos && e.medo > 0.6) || dTiro < OUVIDO) {
            if (tiro) e.tiroOuvido = lastShotInfo.t;
            const erro = Math.min(dPlayer, dTiro) * 0.1;
            e.lastKnown.copy(tiro ? lastShotInfo.pos : player.pos);
            e.lastKnown.x += sorte(-erro, erro); e.lastKnown.z += sorte(-erro, erro);
            if ((passos || dTiro < VEM_OLHAR) && D.podeInvestigar(e, Math.min(dPlayer, dTiro))) { e.fsm = 'ALERTA'; e.alertT = t; e.chegouEm = 0; }
            else { e.olharPara = Math.atan2(e.lastKnown.x - g.position.x, e.lastKnown.z - g.position.z); e.paradoAte = t + 2.5; }
          }
        }
      } else {
        sees = t - e.losT < 0.25;
      }

      /* ---------- FSM ---------- */
      let moveTarget = null, moveSpeed = 0, aiming = false, olhar = null;
      if (e.fsm !== 'PATRULHA') { e.wpMelhor = undefined; e.olharPara = null; } // volta à patrulha com o relógio zerado
      switch (e.fsm) {
        case 'PATRULHA': {
          const wp = e.waypoints[e.wpIdx];
          const dWp = Math.hypot(wp.x - g.position.x, wp.z - g.position.z);
          /* PRESO: o ponto sorteado pode ficar atrás de uma parede ou no bolso
             entre dois caixotes (semente 1: guarda da base 103 s parado em
             120 s — test/pve-predios.test.js). js/passo.js contorna; se nem ele
             chega 0,5 m mais perto em 6 s, desiste do ponto e vai ao próximo. */
          if (e.wpMelhor === undefined || dWp < e.wpMelhor - 0.5) { e.wpMelhor = dWp; e.wpDesde = t; }
          if (sees) { e.fsm = 'PERSEGUIR'; chamar(e, t); break; }
          if (e.olharPara !== null && e.olharPara !== undefined) { olhar = e.olharPara; e.wpDesde = t; if (e.medo <= 0.3 && t > e.paradoAte) e.olharPara = null; break; }
          if (t < e.paradoAte) { olhar = e.olharBase + Math.sin(t * 0.8 + e.id) * 0.9; e.wpDesde = t; break; }
          if (dWp < 1.6 || e.preso || t - e.wpDesde > 6) {
            e.wpIdx = (e.wpIdx + 1) % e.waypoints.length;
            e.wpMelhor = undefined;
            // chegou: para, olha em volta e só então segue
            if (dWp < 1.6) { e.paradoAte = t + sorte(1.5, 5); e.olharBase = e.yaw; }
          }
          moveTarget = wp; moveSpeed = Math.hypot(e.home.x - g.position.x, e.home.z - g.position.z) > 30 ? 2.6 : 1.9;
          break;
        }
        case 'ALERTA': {
          if (sees) { e.fsm = 'PERSEGUIR'; chamar(e, t); break; }
          const dL = Math.hypot(e.lastKnown.x - g.position.x, e.lastKnown.z - g.position.z);
          if (t - e.alertT < 0.6) olhar = Math.atan2(e.lastKnown.x - g.position.x, e.lastKnown.z - g.position.z);   // para, vira, vai
          else if (dL > 2 && !e.preso && !e.chegouEm) { moveTarget = e.lastKnown; moveSpeed = 2.6; }
          else { if (!e.chegouEm) { e.chegouEm = t; e.olharBase = e.yaw; } olhar = e.olharBase + Math.sin((t - e.chegouEm) * 1.6) * 1.2; }
          if ((e.chegouEm && t - e.chegouEm > 5) || t - e.alertT > 18) { e.fsm = 'PATRULHA'; e.chegouEm = 0; e.medo = 0; }
          break;
        }
        case 'PERSEGUIR': {
          e.miraEm = -99;
          const dCasa = Math.hypot(e.home.x - g.position.x, e.home.z - g.position.z);
          if (sees && dPlayer < 26) { e.fsm = 'ATACAR'; e.posto = null; break; }
          if (dCasa > COLEIRA && dPlayer > 26 && D.relogio > e.provocadoAte) { e.fsm = 'PATRULHA'; e.medo = 0; break; }
          if (!sees && t - e.losT > 4) { e.fsm = 'ALERTA'; e.alertT = t; e.chegouEm = 0; break; }
          moveTarget = sees ? player.pos : e.lastKnown; moveSpeed = 4.2;
          break;
        }
        case 'ATACAR': {
          aiming = true; olhar = rumoP;
          if (!sees || dPlayer > 34) { e.fsm = 'PERSEGUIR'; e.burstLeft = 0; e.avisoAte = 0; D.soltar(e); break; }
          /* não fica plantado nem cola: troca de lugar entre uma rajada e outra,
             a uma distância que dá para responder. Atirando, fica parado */
          if (!e.burstLeft && !e.avisoAte && dPlayer > 3) {
            if (!e.posto || t > e.postoAte || e.preso) {
              const R = clamp(dPlayer, 9, 20), a = rumoP + Math.PI + sorte(0.25, 0.6) * (sorte() < 0.5 ? -1 : 1);
              e.posto = { x: player.pos.x + Math.sin(a) * R, z: player.pos.z + Math.cos(a) * R }; e.postoAte = t + sorte(2.5, 5);
            }
            moveTarget = e.posto; moveSpeed = 1.8;
          }
          break;
        }
      }

      /* ---------- locomoção ---------- */
      moveSpeed *= e.heavy ? 0.78 : 1;
      const px = g.position.x, pz = g.position.z, py = g.position.y, naLaje0 = !!(e.plan && e.plan.floorY !== undefined);
      e.passo.yaw = e.yaw;
      passo.andar(e.passo, g.position, moveTarget, moveSpeed, q, { olhar: aiming || sees ? rumoP : olhar, r: 0.42, h: 1.9,
        giro: e.fsm === 'PATRULHA' ? 3 : 6, chega: e.fsm === 'PATRULHA' ? 1 : 0.6, vizinhos: list, eu: e, piso: naLaje0 ? py : null });
      e.preso = e.passo.preso;
      if (naLaje0) g.position.y = pisoDe(e, prenderNaLaje(e, px, pz));
      e.yaw = e.passo.yaw;
      if (aiming) {     // a mira persegue o corpo com atraso
        if (e.miraEm < t - 0.5) e.mira.copy(player.pos); else e.mira.lerp(player.pos, 1 - Math.exp(-q / MIRA_ATRASO));
        e.miraEm = t;
      }

      /* ---------- orientação + animação procedural ---------- */
      const spd = e.passo.vel;
      e.speedF = damp(e.speedF, clamp(spd / 4.2, 0, 1), 8, q);
      g.rotation.y = e.yaw;

      const andou = e.passo.andou; e.passo.andou = 0;
      e.walkPhase += andou * 1.75;                              // a passada sai do chão andado
      const swing = Math.sin(e.walkPhase * 2) * 0.6 * e.speedF;
      e.flinchT = Math.max(0, e.flinchT - dt * 3.2);
      g.rotation.x = e.speedF * 0.14 - e.flinchT * 0.3;        // inclina pra frente ao correr, recua no flinch
      g.rotation.z = Math.sin(e.walkPhase) * 0.045 * e.speedF; // gingado lateral
      if (e.hasModel) {
        /* GUARDIÃO rigado: Walk na fase do CHÃO ANDADO (era o relógio: marchava
           parado e patinava andando); Punch quando o player cola */
        const W = e.actions.Walk;
        if (W && W.getClip) {
          const deRe = e.passo.vx * Math.sin(e.yaw) + e.passo.vz * Math.cos(e.yaw) < 0;
          e.chao = (e.chao || 0) + (deRe ? -andou : andou) / g.scale.y;
          W.time = faseDaPassada(e.chao) * W.getClip().duration;
          e.pesoW = damp(e.pesoW ?? 0.25, clamp(spd / 0.6, 0.25, 1), 10, dt);
          W.setEffectiveWeight(e.pesoW);
        }
        if (e.animLeve) e.animT += dt; else e.mixer.update(dt);
        if (aiming && dPlayer < 2.7 && t >= (e.nextMelee || 0) && e.actions.Punch &&
            alcancavel() && !meleeBlocked(g, player.pos, Structures, obstaclesNear)) {
          e.nextMelee = t + 2.4;
          e.actions.Punch.reset().play();
          /* o soco conecta no meio da animação — e o mundo pode ter mudado em
             380 ms: quem entrou atrás da parede ou no helicóptero não leva. Era
             sem checagem nenhuma: 9 de dano através da parede da cabana. */
          setTimeout(() => {
            if (e.alive && alcancavel() && g.position.distanceTo(player.pos) < 3 &&
                !meleeBlocked(g, player.pos, Structures, obstaclesNear)) {
              playerDamage(9, g.position, { type: 'enemy' });
            }
          }, 380);
        }
      } else {
        e.parts.legL.rotation.x = swing;
        e.parts.legR.rotation.x = -swing;
        // cabeça vasculha no estado de alerta
        if (e.fsm === 'ALERTA') e.parts.head.rotation.y = Math.sin(t * 2.2 + e.id * 1.7) * 0.7;
        else e.parts.head.rotation.y = damp(e.parts.head.rotation.y, 0, 6, dt);
        if (aiming) {
          // as DUAS mãos seguram a arma apontada pro player
          const dyAim = (player.pos.y + 1.4) - (g.position.y + 1.5);
          const pitch = Math.atan2(dyAim, dPlayer);
          const aimX = -Math.PI / 2 + clamp(-pitch, -0.6, 0.6);
          e.parts.armR.rotation.x = damp(e.parts.armR.rotation.x, aimX, 10, dt);
          e.parts.armL.rotation.x = damp(e.parts.armL.rotation.x, aimX + 0.14, 10, dt);
          e.parts.armL.rotation.z = damp(e.parts.armL.rotation.z, 0.6, 10, dt);
        } else {
          e.parts.armR.rotation.x = swing * 0.8;
          e.parts.armL.rotation.x = -swing * 0.8;
          e.parts.armL.rotation.z = damp(e.parts.armL.rotation.z, 0, 8, dt);
        }
      }
      g.position.y += Math.abs(Math.sin(e.walkPhase)) * 0.06 * e.speedF; // quica ao andar

      /* ---------- ataque em rajadas ---------- */
      if (aiming) {
        if (e.burstLeft > 0) {
          if (t >= e.nextShot) { e.burstLeft--; e.nextShot = t + 0.13; enemyFire(e); if (!e.burstLeft) D.soltar(e); }
        } else if (e.avisoAte) {
          D.pedir(e, e.heavy ? PESO.pesado : PESO.soldado, dPlayer, true);
          if (t >= e.avisoAte) { e.avisoAte = 0; e.burstLeft = 3; e.nextShot = t; e.nextBurst = t + rand(1.4, 2.4); }
        } else if (t >= e.nextBurst) {
          // só ergue a arma quem tem a vez; os outros se mexem e esperam
          if (D.pedir(e, e.heavy ? PESO.pesado : PESO.soldado, dPlayer, D.relogio < e.provocadoAte || dPlayer < 26)) { e.avisoAte = t + AVISO_S; if (SFX.enemyAim) SFX.enemyAim(g.position); }
          else e.nextBurst = t + 0.35;
        }
      } else e.avisoAte = 0;
      e.flashT = Math.max(0, e.flashT - dt);
      e.flash.visible = e.flashT > 0 && !e.flashMuted;
      e.flash.material.opacity = e.flashT > 0 ? 0.95 : 0;
      if (e.flashT > 0) e.flash.rotation.z = rand(TAU);
    }
  }

  /* partida nova sem recarregar a página (game.js): o instantâneo repõe vida,
     posto e posição; a memória e o golpe são daqui */
  function recomecar() {
    for (const e of list) {
      Object.assign(e.passo, novoPasso());
      e.medo = e.avisoAte = e.paradoAte = 0; e.miraEm = e.provocadoAte = e.tiroOuvido = e.losT = -99; e.posto = null;
    }
  }

  return { list, update, recomecar };
}
