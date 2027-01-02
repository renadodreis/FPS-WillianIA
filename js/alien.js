//# allFunctionsCalledOnLoad
/* VISITANTE — boss alienígena — extraído de game.js; deps explícitas */
import * as THREE from 'three';
import { noHelicoptero } from './aihelpers.js';
import { pularEscondido, ossosSoNoDesenho } from './matrizes.js';
import * as Disco from './navecaida.js';
import { sorteador } from './mente.js';

export function createAlien(deps) {
  const { rand, TAU, _v1, _v2, heightAt, biomeAt, WATER_LEVEL, CITY, SFX, FX, scene, csmMat, addScore, addKillFeed, showBanner, state, player, playerDamage, Bosses, Pickups, MFlags, setTimeScale, Structures = null, Chars = null, barra = null,
    semente = 0, VOLCANO = null, sitios = [], explodir = null, explodirFx = null, avisar = null, estrear = () => null } = deps;
  /* O LUGAR DA QUEDA sai de um sorteio PRÓPRIO da semente (js/navecaida.js): o servidor
     e os bots o reconstroem para o disco segurar bala e corpo. Este laço é o de antes e
     fica, sem uso: ele GASTA do Math.random seedado, e o que vem depois (inimigos, bichos)
     nasce onde nascia só se o gasto for o mesmo */
  for (let i = 0; i < 200; i++) {
    const a = rand(TAU), r = rand(180, 430);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (biomeAt(x, z) < -0.3 && heightAt(x, z) > WATER_LEVEL + 1.5 && Math.hypot(x - CITY.x, z - CITY.z) > 110) break;
  }
  const SITE = Disco.sitioDoDisco({ worldSeed: semente, heightAt, biomeAt, WATER_LEVEL, CITY, VOLCANO, sitios });
  const sy = heightAt(SITE.x, SITE.z);
  const pecasDoDisco = {};
  // disco voador acidentado
  {
    const hull = csmMat(new THREE.MeshStandardMaterial({ color: 0x7d8894, metalness: 0.85, roughness: 0.3 }));
    const saucer = new THREE.Mesh(new THREE.SphereGeometry(7, 24, 12), hull);
    saucer.scale.set(1, 0.22, 1);
    saucer.position.set(SITE.x, sy + 0.8, SITE.z);
    saucer.rotation.z = 0.28;
    saucer.castShadow = true;
    scene.add(saucer);
    pecasDoDisco.casco = hull;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 10, 0, TAU, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x4dffd2, transparent: true, opacity: 0.35, emissive: 0x2affd0, emissiveIntensity: 0.6 }));
    dome.position.set(SITE.x, sy + 2.0, SITE.z);
    dome.rotation.z = 0.28;
    scene.add(dome);
    pecasDoDisco.cupula = dome.material;
    const ringG = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.25, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0x0a2a22, emissive: 0x35ffc8, emissiveIntensity: 2.2 }));
    ringG.rotation.x = Math.PI / 2 + 0.28;
    ringG.position.set(SITE.x, sy + 1.1, SITE.z);
    scene.add(ringG);
    pecasDoDisco.anel = ringG.material;
  }
  // o Visitante
  const skin = csmMat(new THREE.MeshStandardMaterial({ color: 0x9fb8a8, roughness: 0.6 }));
  const eyeM = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.15, metalness: 0.6 });
  const group = new THREE.Group();
  const parts = {};
  {
    const cast = m => { m.castShadow = true; return m; };
    const torso = cast(new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.0, 6, 12), skin));
    torso.position.y = 2.2; group.add(torso);
    parts.head = new THREE.Group();
    parts.head.position.y = 3.35;
    const skull = cast(new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), skin));
    skull.scale.set(1, 1.25, 1.05);
    parts.head.add(skull);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9), eyeM);
      eye.scale.set(1, 1.5, 0.6);
      eye.position.set(s * 0.26, 0.05, 0.42);
      eye.rotation.z = s * 0.4;
      parts.head.add(eye);
    }
    group.add(parts.head);
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.5, 2.85, 0);
      const a1 = cast(new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.9, 4, 8), skin));
      a1.position.y = -0.55; arm.add(a1);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), skin);
      hand.position.y = -1.1; arm.add(hand);
      parts[s < 0 ? 'armL' : 'armR'] = arm;
      group.add(arm);
      const leg = cast(new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.9, 4, 8), skin));
      leg.position.set(s * 0.22, 0.85, 0);
      group.add(leg);
    }
  }
  // altura no PONTO DELE (sy é a altura do disco, 6m ao lado — numa duna
  // inclinada o Visitante nascia até 2m enterrado)
  const irParaCasa = () => group.position.set(SITE.x + 6, heightAt(SITE.x + 6, SITE.z + 6), SITE.z + 6);
  irParaCasa();
  scene.add(pularEscondido(group));

  /* pele nova: alien rigado (alien.optimized.glb) com a animação embutida
     "Take 001" em loop — FSM/hitbox/dano continuam os mesmos */
  let mixer = null, hasModel = false, animT = 0, animLeve = false;
  if (Chars) Chars.character('/assets/models/Personagens/alien.optimized.glb', { height: 3.7 })
    .then(async mold => {
      const inst = mold.build();
      await estrear(inst.root);   // com o jogo andando, o corpo de antes fica até o programa deste estar pronto
      group.traverse(o => { if (o.isMesh) o.visible = false; }); // corpo procedural some
      group.add(inst.root);
      mixer = inst.mixer;
      hasModel = true;
      animLeve = ossosSoNoDesenho(inst.root, () => { if (animT > 0) { mixer.update(animT); animT = 0; } });
      const take = Object.values(inst.actions)[0];
      if (take) take.play();
    })
    .catch(err => console.error('Alien GLB falhou — Visitante segue procedural:', err));

  /* VIDA 1200 (era 1900) — "o ET está muito forte pra matar ele" (dono).
     Medido em test/pve-visitante-ttk.test.js, fuzil a 80 % no corpo com
     recargas: 12,65 s e 93 disparos com 1900 — mais que os ~6–8 s em que ele
     mata um jogador parado (13–16 de dano/s medidos com o orbe de sempre).
     Referência de gênero: chefe de BR vale 2,5× a ~12× a vida efetiva de um
     jogador (Fortnite: Brutus 400 de escudo + 100 de vida contra 200 do
     jogador; os mais duros chegam a ~2 500). Aqui o "jogador" de referência é
     o soldado comum (100): 1200 = 12×, o topo da faixa, porque ele ainda é
     o chefe que dá o rifle de plasma. Fuzil a 80 %: 6,6 s, dois pentes.
     DECISÃO A CONFIRMAR COM O DONO: o dano dele (orbe) ficou igual. */
  /* ORBE — rebalanceio pelo relato do dono ("o ET está muito forte pra matar
     ele") e pelo P1 da régua (o fuzil a 80 % tem de derrubá-lo ANTES de ele
     matar um jogador parado a 20 m). Antes: rajada tripla a cada 1,6 s, até
     21 por orbe, laterais podendo convergir — no jogo o jogador morria em
     5,4–7,3 s contra 7,8 s do fuzil. DECISÃO A CONFIRMAR COM O DONO. */
  const ORBE = { dano: 12, base: 4, cadencia: 1.8, abertura: 1.6 };
  const _peito = new THREE.Vector3(), _lado = new THREE.Vector3();
  const INICIO = { alive: true, active: false, hp: 1200, hpMax: 1200, yaw: 0, phase: 0, nextShot: 0, blinkT: 6, deadT: -1, respawnT: 0 };
  const B = { ...INICIO };
  // no helicóptero ele não persegue, não atira e o orbe não fere (js/aihelpers.js)
  const alcancavel = () => !player.dead && !noHelicoptero(state);
  const _alvoCorpo = new THREE.Vector3();
  const _moveFrom = new THREE.Vector3(), _moveTo = new THREE.Vector3();
  function tryMoveTo(x, z) {
    if (Math.abs(x) > 520 || Math.abs(z) > 520 || heightAt(x, z) <= WATER_LEVEL + 0.5) return false;
    _moveFrom.copy(group.position); _moveFrom.y += 1;
    _moveTo.set(x, heightAt(x, z) + 1, z);
    if (Structures && typeof Structures.segBlocked === 'function' && Structures.segBlocked(_moveFrom, _moveTo)) return false;
    group.position.x = x;
    group.position.z = z;
    if (Structures && typeof Structures.collide === 'function') Structures.collide(group.position, 0.55, 3.8);
    return true;
  }
  const orbs = [];
  const orbMat = new THREE.MeshStandardMaterial({ color: 0x03130f, emissive: 0x35ffc8, emissiveIntensity: 4, roughness: 0.3 });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), orbMat);
    m.visible = false; scene.add(m);
    orbs.push({ m, vel: new THREE.Vector3(), live: false, life: 0 });
  }
  const sph = [
    { c: new THREE.Vector3(), r: 0.75, part: 'head' },
    { c: new THREE.Vector3(), r: 0.62, part: 'body' },
    { c: new THREE.Vector3(), r: 0.45, part: 'body' },
  ];
  function hitSpheres() {
    const p = group.position;
    sph[0].c.set(p.x, p.y + 3.35, p.z);
    sph[1].c.set(p.x, p.y + 2.2, p.z);
    sph[2].c.set(p.x, p.y + 1.0, p.z);
    return sph;
  }
  function damage(dmg, hitPos, dir, part) {
    if (!B.alive || B.deadT >= 0) return false;
    B.active = true;
    B.hp -= dmg * (part === 'head' ? 1.4 : 1);
    if (B.hp <= 0) {
      B.alive = false; B.deadT = 0; B.respawnT = 150;
      addScore(0, true);
      addKillFeed('<b>Você</b> ▸ <b>O VISITANTE</b>');
      SFX.victory();
      setTimeScale(0.3);
      setTimeout(() => { setTimeScale(1); }, 900);
      /* tomba para -Z, como o Colosso: o prêmio cai fora do corpo. A arma entra na mesma frase */
      const { x, y, z } = group.position, corpo = (a, b) => Math.abs(a - x) < 1.2 && b < z + 1 && b > z - 4.6;
      Pickups.entregar({ fonte: 'visitante', x, y, z, evita: corpo, pts: 2000, arma: 4, itens: [['ammo', 2], ['med', 2], ['nade', 1], ['colete2']], titulo: 'VISITANTE ELIMINADO' });
      MFlags.alien = true;
      return true;
    }
    return false;
  }
  /* a volta depois da morte e o JOGAR DE NOVO: de pé, inteiro e à vista */
  /* O DISCO: a forma é a de js/navecaida.js (a mesma do servidor e dos bots) e
     segura bala, foguete e corpo, inteiro ou não. Três foguetes no casco o
     explodem no solo: a explosão grande sai de três clarões seguidos da MESMA
     luz da granada (nenhuma luz nova), a carcaça escurece e fica, e o prêmio e
     o aviso saem uma vez. No BR e no multijogador ele só segura: a carcaça não
     é sincronizada, e a forma não muda. */
  const formaDoDisco = Disco.montarDisco(SITE, heightAt);
  const COR = { casco: pecasDoDisco.casco.color.getHex(), metal: pecasDoDisco.casco.metalness, cupula: pecasDoDisco.cupula.emissiveIntensity,
    vidro: pecasDoDisco.cupula.opacity, anel: pecasDoDisco.anel.emissiveIntensity };
  const DI = { vida: Disco.VIDA, inteiro: true, estouros: 0, proximo: 0 };
  const sorte = sorteador(0xD15C0);   // o espetáculo sorteia à parte: nada novo no Math.random semeado
  const _centro = new THREE.Vector3(formaDoDisco.c[0], formaDoDisco.c[1] + 1, formaDoDisco.c[2]);
  const _fogo = new THREE.Vector3();
  function arruinar() {
    pecasDoDisco.casco.color.setHex(0x2b2a28); pecasDoDisco.casco.metalness = 0.35;
    pecasDoDisco.cupula.emissiveIntensity = 0; pecasDoDisco.cupula.opacity = 0.12;
    pecasDoDisco.anel.emissiveIntensity = 0;
  }
  function explodirDisco() {
    DI.inteiro = false; DI.estouros = 3; DI.proximo = 0;
    if (explodir) explodir(_centro, 'VEICULO');
    arruinar();
    for (let i = 0; i < 26; i++) {
      _v1.set(sorte(-1, 1), sorte(0.3, 1.2), sorte(-1, 1)).normalize().multiplyScalar(sorte(6, 14));
      FX.spawnParticle(_centro, _v1, i % 3 ? 0xffb347 : 0x9fffe8, sorte(0.3, 0.7), sorte(0.4, 0.9), 6, true);
    }
    const { x, z } = SITE;
    if (Pickups) Pickups.entregar({ fonte: 'disco', x: x + 9.5, y: heightAt(x + 9.5, z), z, pts: 600,
      evita: (px, pz) => Math.hypot(px - x, pz - z) < Disco.CASCO.r + 0.8, itens: [['ammo', 1], ['nade', 1]], titulo: 'DISCO DESTRUÍDO', sub: 'pegue os itens' });
    else if (avisar) avisar('DISCO DESTRUÍDO', 2500);
    addKillFeed('<b>Você</b> ▸ <b>O DISCO</b>');
  }
  const disco = {
    forma: formaDoDisco,
    get inteiro() { return DI.inteiro; }, get vida() { return DI.vida; },
    reta: (o, d, max) => Disco.retaNoDisco(formaDoDisco, o.x, o.y, o.z, d.x, d.y, d.z, max),
    segmento: (a, b) => Disco.segmentoNoDisco(formaDoDisco, a, b),
    chao: (x, z) => Disco.chaoDoDisco(formaDoDisco, x, z),
    /* toda explosão do jogador passa aqui (js/grenades.js, `aoExplodir`) */
    explosao(p, kind) {
      if (!DI.inteiro || window.__BR_active || window.__MP_active) return 0;
      const dano = Disco.danoNoDisco(kind, Disco.distanciaAoDisco(formaDoDisco, p.x, p.y, p.z));
      if (!(dano > 0)) return 0;
      DI.vida -= dano;
      if (DI.vida <= 0) explodirDisco();
      return dano;
    },
    update(dt) {
      if (DI.estouros <= 0) return;
      DI.proximo -= dt;
      if (DI.proximo > 0) return;
      DI.estouros--; DI.proximo = 0.28;
      _fogo.set(_centro.x + sorte(-4, 4), _centro.y + sorte(-0.5, 1.5), _centro.z + sorte(-4, 4));
      if (explodirFx) explodirFx(_fogo);
    },
    recomecar() {
      DI.vida = Disco.VIDA; DI.inteiro = true; DI.estouros = 0;
      pecasDoDisco.casco.color.setHex(COR.casco); pecasDoDisco.casco.metalness = COR.metal;
      pecasDoDisco.cupula.emissiveIntensity = COR.cupula; pecasDoDisco.cupula.opacity = COR.vidro;
      pecasDoDisco.anel.emissiveIntensity = COR.anel;
    },
  };
  function renascer() {
    Object.assign(B, INICIO);
    for (const o of orbs) { o.live = false; o.m.visible = false; }
    group.visible = true; group.rotation.set(0, 0, 0);
    irParaCasa();
  }
  function update(dt, t) {
    disco.update(dt);
    for (const o of orbs) {
      if (!o.live) continue;
      o.life -= dt;
      _v2.copy(o.m.position).addScaledVector(o.vel, dt);
      if (Structures && Structures.segBlocked(o.m.position, _v2)) {
        o.live = false; o.m.visible = false;
        FX.burst(o.m.position, _v1.set(0, 1, 0), 'spark');
        continue;
      }
      o.m.position.copy(_v2);
      o.m.scale.setScalar(1 + Math.sin(t * 26) * 0.15);
      /* distância até o PEITO (o orbe mira pos + 1,2 m): medida nos pés, o
         orbe mirado no peito passava a ~1,2 m do "jogador" e não estourava —
         o dano vinha dos laterais (laudo validacao-070502f.md, P1) */
      const d = o.m.position.distanceTo(_peito.copy(player.pos).setY(player.pos.y + 1.1));
      if (o.life <= 0 || d < 1.2 || o.m.position.y < heightAt(o.m.position.x, o.m.position.z) + 0.2) {
        o.live = false; o.m.visible = false;
        FX.burst(o.m.position, _v1.set(0, 1, 0), 'spark');
        /* a explosão precisa ALCANÇAR o corpo: parede entre o estouro e o
           jogador segura (a mesma regra do orbe do Colosso). Antes o raio de
           4 m valia através de tudo — 14 de dano dentro da cabana, medido. */
        if (o.life > 0 && d < 4 && alcancavel() &&
            !(Structures && Structures.segBlocked(o.m.position, _alvoCorpo.copy(player.pos).setY(player.pos.y + 1)))) {
          playerDamage(Math.round(ORBE.dano * (1 - d / 5)) + ORBE.base, o.m.position, { type: 'alien' });
        }
      }
    }
    if (!B.alive) {
      if (B.deadT >= 0) {
        B.deadT += dt;
        group.rotation.x = -Math.min(1.4, B.deadT * 1.5);
        if (B.deadT > 1) group.position.y = heightAt(group.position.x, group.position.z) - (B.deadT - 1) * 0.8;
        if (B.deadT > 3) { B.deadT = -1; group.visible = false; }
      } else {
        B.respawnT -= dt;
        if (B.respawnT <= 0 && Math.hypot(player.pos.x - SITE.x, player.pos.z - SITE.z) > 70) renascer();   // nem em cima do jogador
      }
      return;
    }
    const dP = group.position.distanceTo(player.pos);
    if (!B.active) {
      if (dP < 45 && alcancavel()) { B.active = true; SFX.roar(group.position); showBanner('O VISITANTE<small>algo saiu dos destroços...</small>', 3000); }
      group.position.y = heightAt(group.position.x, group.position.z) + Math.sin(t * 1.2) * 0.1;
      return;
    }
    B.phase += dt;
    // teleporte lateral (blink)
    B.blinkT -= dt;
    if (B.blinkT <= 0 && dP < 60 && alcancavel()) {
      B.blinkT = rand(4, 7);
      FX.burst(group.position, _v1.set(0, 1, 0), 'spark');
      const a = rand(TAU);
      if (tryMoveTo(group.position.x + Math.cos(a) * 10, group.position.z + Math.sin(a) * 10)) {
        FX.burst(group.position, _v1.set(0, 1, 0), 'spark');
      }
    }
    // persegue flutuando
    const dx = player.pos.x - group.position.x, dz = player.pos.z - group.position.z;
    const d = Math.hypot(dx, dz);
    if (d > 12 && alcancavel()) {
      tryMoveTo(group.position.x + dx / d * 3.4 * dt,
        group.position.z + dz / d * 3.4 * dt);
    }
    B.yaw = Math.atan2(dx, dz);
    group.rotation.y = B.yaw;
    group.position.y = heightAt(group.position.x, group.position.z) + 0.25 + Math.sin(B.phase * 2) * 0.15;
    if (hasModel) {
      if (animLeve) animT += dt; else mixer.update(dt); // "Take 001" em loop dá vida ao corpo inteiro
    } else {
      parts.armR.rotation.x = -1.2; // mão erguida disparando
      parts.armL.rotation.x = Math.sin(B.phase * 1.5) * 0.3;
    }
    // tiro triplo de plasma
    if (dP < 70 && state.gameTime >= B.nextShot && alcancavel()) {
      B.nextShot = state.gameTime + ORBE.cadencia;
      /* só o orbe central mira o jogador; os laterais abrem PARA OS LADOS com
         afastamento garantido (antes `rand(-2,2)·i` podia dar 0 e os três
         convergiam: 63 de dano numa rajada, medido) */
      _lado.set(-(player.pos.z - group.position.z), 0, player.pos.x - group.position.x).normalize();
      for (let i = 0; i < 3; i++) {
        const o = orbs.find(o => !o.live);
        if (!o) break;
        o.live = true; o.m.visible = true; o.life = 4.5;
        o.m.position.set(group.position.x, group.position.y + 2.8, group.position.z);
        _v2.copy(player.pos); _v2.y += 1.2;
        if (i > 0) _v2.addScaledVector(_lado, (i === 1 ? -1 : 1) * (ORBE.abertura + rand(0, 1)));
        o.vel.copy(_v2).sub(o.m.position).normalize().multiplyScalar(22);
        SFX.bossShot(o.m.position);
      }
    }
  }
  /* `group`: o corpo DESENHADO. Assistência e retícula perguntam "está
     desenhado?" por `group`/`mesh` (js/aimassist.js isRendered) — sem ele o chefe
     era sempre `oculto`: a cruz nunca avermelhava e a assistência nunca agia
     nele (laudo validacao-070502f.md, C12). */
  if (barra) barra.registrar({ id: 'visitante', nome: 'O VISITANTE', vida: () => B.hp, max: () => B.hpMax, pos: () => group.position, ativo: () => B.alive && B.active });
  const api = { update, damage, hitSpheres, group, recomecar: () => { renascer(); disco.recomecar(); }, disco, get alive() { return B.alive; }, pos: () => group.position, state: B, name: 'VISITANTE', SITE,
    orbs }; // gancho de QA (test/pve-parede.test.js): o pool de orbes, só leitura
  Bosses.push(api);
  return api;
}
