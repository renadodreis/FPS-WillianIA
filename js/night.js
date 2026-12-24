/* CRIATURAS DA NOITE.
   ZUMBI: levanta do chão longe do jogador, vaga devagar, percebe por visão e
   som, agarra de frente. Lento e forte. FANTASMA: atravessa parede, vem reto e
   em silêncio, toca e some. Até 23/12/2026 os 14 nasciam a 26–55 m do jogador,
   cada um a cada ~4 s, e corriam para ele até o amanhecer: 191 das 261
   chegadas de dez minutos parado. Agora quem decide quando nasce mais um é o
   diretor (js/mente.js), e ninguém nasce à vista. */
import * as THREE from 'three';
import { meleeBlocked, noHelicoptero, corpoEmSolido, linhaLivre } from './aihelpers.js';
import { diretorDe, sorteador, novaMente, pensar, provocar, anguloCurto, PESO } from './mente.js';
import { criarPasso, novoPasso } from './passo.js';
import { fuseBody, corpoComSombra } from './meshutils.js';
import { pularEscondido } from './matrizes.js';

export function createNight(deps) {
  const { rand, TAU, heightAt, groundAt = null, retaNoRelevo = null, lastShotInfo = null, worldSeed = 424242, WATER_LEVEL, SFX, scene, csmMat, Structures, obstaclesNear, addScore, addKillFeed, state, player, playerDamage, extraTargets, Pickups, Env, MFlags } = deps;
  const zMat = csmMat(new THREE.MeshStandardMaterial({ color: 0x5a7a3e, roughness: 0.85 }));
  const zRag = csmMat(new THREE.MeshStandardMaterial({ color: 0x3c3a30, roughness: 0.9 }));
  const gMat = new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.28, depthWrite: false });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x100000, emissive: 0xff3214, emissiveIntensity: 3 });
  const list = [];
  const D = diretorDe(player), sorte = sorteador(worldSeed ^ 0x40173);
  const passo = criarPasso({ Structures, obstaclesNear, heightAt, groundAt, WATER_LEVEL });
  const bodyCache = new Map(); // 9 zumbis e 5 fantasmas = 2 geometrias, não 14
  function makeZombie() {
    const g = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.5, 5, 10), zRag);
    torso.position.y = 1.1; torso.castShadow = true; g.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 9), zMat);
    head.position.y = 1.75; g.add(head);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), eyeMat);
      eye.position.set(s * 0.09, 1.78, 0.2); g.add(eye);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.55, 4, 8), zMat);
      arm.position.set(s * 0.38, 1.35, 0.3);
      arm.rotation.x = -Math.PI / 2 + 0.2; g.add(arm); // braços esticados
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.5, 4, 8), zRag);
      leg.position.set(s * 0.16, 0.45, 0); g.add(leg);
    }
    /* PERF: o zumbi não articula nada (só cambaleia o grupo inteiro), então as
       9 peças viram UMA malha (`unir`). Sem ossos:
       nenhuma parte gira sozinha. Ver fuseBody() em js/meshutils.js. */
    fuseBody(g, { cache: bodyCache, cacheKey: 'zumbi', unir: corpoComSombra(csmMat) });
    return g;
  }
  function makeGhost() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), gMat);
    body.scale.y = 1.3; body.position.y = 1.4; g.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.9, 10, 1, true), gMat);
    tail.rotation.x = Math.PI; tail.position.y = 0.75; g.add(tail);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), eyeMat);
      eye.position.set(s * 0.13, 1.5, 0.32); g.add(eye);
    }
    // véu (corpo + cauda, mesmo material translúcido) num só; olhos noutro
    const { meshes } = fuseBody(g, { cache: bodyCache, cacheKey: 'fantasma' });
    return { g, veu: meshes.find(m => m.material === gMat) || meshes[0] };
  }
  function makeCreature(ghost) {
    const feito = ghost ? makeGhost() : { g: makeZombie(), veu: null };
    const g = feito.g;
    g.visible = false;
    scene.add(pularEscondido(g));
    const c = {
      ghost, group: g, veu: feito.veu, // o véu pulsa a opacidade (era children[0])
      alive: false, hp: 0, yaw: 0, phase: rand(TAU), hitT: 0, groanT: rand(4),
      mente: novaMente(sorte), passo: novoPasso(), golpeT: -1, bateu: false, brota: 1, targetDistance: Infinity,
      get estado() { return this.mente.estado; },
      sph: [{ c: new THREE.Vector3(), r: 0.45, part: 'body' }, { c: new THREE.Vector3(), r: 0.3, part: 'head' }],
      pos() { return g.position; },
      hitSpheres() {
        this.sph[0].c.set(g.position.x, g.position.y + 1.1, g.position.z);
        this.sph[1].c.set(g.position.x, g.position.y + (this.ghost ? 1.4 : 1.75), g.position.z);
        return this.sph;
      },
      damage(dmg) {
        if (!this.alive) return false;
        this.hp -= dmg;
        provocar(this.mente, player, D);
        if (this.hp <= 0) {
          this.alive = false;
          this.group.visible = false;
          addScore(this.ghost ? 120 : 80, true);
          addKillFeed(`<b>Você</b> ▸ ${this.ghost ? 'Fantasma' : 'Zumbi'}`);
          D.morreu(this.mente, this.targetDistance);
          Pickups.drop(g.position, false, this.ghost ? 'fantasma' : 'zumbi');   // todo inimigo entrega (js/recompensa.js)
          return true;
        }
        return false;
      },
    };
    list.push(c);
    extraTargets.push(c);
    return c;
  }
  for (let i = 0; i < 9; i++) makeCreature(false);
  for (let i = 0; i < 5; i++) makeCreature(true);
  let wasDeepNight = false;

  /* mordida/toque não atravessa parede/árvore/pedra — fantasma flutua e
     ATRAVESSA parede (design: é fantasma), mas o golpe precisa de contato
     real: com o centro dentro do sólido ele não toca ninguém do outro lado
     (antes tocava — 7 de dano de dentro da casca da Torre Nexus, medido em
     test/pve-parede.test.js). Ver meleeBlocked() em aihelpers.js. */
  const _nasce = new THREE.Vector3(), _de = new THREE.Vector3(), _ate = new THREE.Vector3();
  const mundo3 = { Structures, heightAt, retaNoRelevo, obstaclesNear };
  const veJogador = p => {
    _de.set(p.x, p.y + 1.6, p.z);
    _ate.copy(player.pos); _ate.y += 1.55 - 0.55 * (player.crouchT || 0);
    return linhaLivre(_de, _ate, mundo3);
  };
  const mundo = { player, ve: veJogador, alcancavel: true, escuro: 1, tiro: lastShotInfo, agora: 0 };
  const ZUMBI = { alcance: 30, ouve: 50, anda: 0.85, corre: 2.4, peso: PESO.zumbi, golpe: 1.6, cerco: 7, coleira: 90, procura: 14, passeio: 14, noturno: true };
  const FANTASMA = { alcance: 40, ouve: 40, anda: 1.2, corre: 3.4, peso: PESO.fantasma, golpe: 1.5, cerco: 11, coleira: 90, procura: 8, passeio: 18, noturno: true };
  /* quantos por vez e de quanto em quanto tempo. A noite dura ~4 minutos */
  const MAX_ZUMBI = 4, MAX_FANTASMA = 2, INTERVALO = [16, 28], NASCE = [45, 85];
  let proximo = 4;

  function nascer(ghost) {
    const c = list.find(o => !o.alive && o.ghost === ghost);
    if (!c) return false;
    for (let i = 0; i < 10; i++) {
      const a = sorte(TAU), r = sorte(...NASCE), x = player.pos.x + Math.cos(a) * r, z = player.pos.z + Math.sin(a) * r;
      if (Math.abs(x) > 530 || Math.abs(z) > 530 || heightAt(x, z) < WATER_LEVEL + 0.5) continue;
      _nasce.set(x, heightAt(x, z), z);
      /* nem DENTRO de prédio (14,3 % dos nascimentos na cidade caíam num lote), nem à vista */
      if (corpoEmSolido(_nasce, 0.5, 1.8, Structures)) continue;
      if (typeof obstaclesNear === 'function' && obstaclesNear(x, z).some(o => o.corpo !== false && Math.hypot(o.x - x, o.z - z) < o.r + 0.5)) continue;
      if (i < 9 && veJogador(_nasce)) continue;        // campo aberto: a última tentativa brota do chão, longe
      if (i === 9 && r < 65) return false;
      c.alive = true; c.hp = ghost ? 50 : 70; c.hitT = 0; c.golpeT = -1; c.brota = ghost ? 1 : 0;
      c.mente.casa = null; c.mente.medo = 0; Object.assign(c.passo, novoPasso()); c.passo.yaw = c.yaw = sorte(TAU);
      c.group.position.copy(_nasce); c.group.scale.y = 1; c.group.visible = true;
      if (ghost) SFX.whisper(_nasce); else SFX.groan(_nasce);
      return true;
    }
    return false;
  }

  function update(dt, t) {
    D.passo(t);
    const nk = Env.nightK;
    if (nk > 0.8) wasDeepNight = true;
    if (wasDeepNight && nk < 0.2 && state.started) { MFlags.night = true; }
    // no helicóptero ninguém persegue nem toca (js/aihelpers.js:noHelicoptero)
    const alcancavel = mundo.alcancavel = !player.dead && !noHelicoptero(state);
    mundo.agora = t;
    if (nk > 0.65 && !player.dead && !D.calmo && !D.emGraca && (proximo -= dt) <= 0) {
      let z = 0, f = 0;
      for (const c of list) if (c.alive) { if (c.ghost) f++; else z++; }
      const ghost = f < MAX_FANTASMA && (z >= MAX_ZUMBI || sorte() < 0.33);
      proximo = (ghost || z < MAX_ZUMBI) && nascer(ghost) ? sorte(...INTERVALO) : 2;
    }
    for (const c of list) {
      if (!c.alive) continue;
      const g = c.group, m = c.mente, p = g.position, cfg = c.ghost ? FANTASMA : ZUMBI;
      if (nk < 0.4) { // amanheceu: derretem
        g.scale.y = Math.max(0.01, g.scale.y - dt * 0.8);
        p.y -= dt * 1.2;
        if (g.scale.y <= 0.02) { c.alive = false; g.visible = false; g.scale.y = 1; }
        continue;
      }
      const dP = c.targetDistance = p.distanceTo(player.pos);
      if (dP > 170) { c.alive = false; g.visible = false; D.soltar(m); continue; }   // ficou para trás: devolve a vaga
      if (c.brota < 1) {                                   // sai da terra antes de andar
        c.brota = Math.min(1, c.brota + dt / 1.6);
        p.y = heightAt(p.x, p.z) - 1.9 * (1 - c.brota) ** 2; g.rotation.y = c.yaw;
        continue;
      }
      pensar(m, cfg, p, c.yaw, dt, D, mundo, sorte);
      /* não sabe onde o jogador está, mas o rumo da perambulação puxa para o lado
         dele: quem fica a noite toda parado recebe visita de vez em quando */
      if (m.estado === 'POSTO' && !D.calmo && m.casa && dP > 18) {
        const k = 0.45 * dt / dP; m.casa.x += (player.pos.x - m.casa.x) * k; m.casa.z += (player.pos.z - m.casa.z) * k;
      }
      const dx = player.pos.x - p.x, dz = player.pos.z - p.z, plano = Math.hypot(dx, dz), rumo = plano > 1e-4 ? Math.atan2(dx, dz) : c.yaw;
      const golpeando = c.golpeT >= 0;
      if (c.ghost) {
        /* atravessa parede: anda reto, mas com inércia e giro como todos */
        const q = c.passo, ir = golpeando ? null : m.destino, vel = golpeando ? 0 : m.vel;
        const alvo = m.olhar !== null || golpeando ? (golpeando ? rumo : m.olhar) : ir ? Math.atan2(ir.x - p.x, ir.z - p.z) : c.yaw;
        const falta = anguloCurto(alvo - c.yaw); c.yaw += Math.max(-3.5 * dt, Math.min(3.5 * dt, falta * Math.min(1, dt * 6)));
        let vx = 0, vz = 0;
        if (ir) { const ax = ir.x - p.x, az = ir.z - p.z, d = Math.hypot(ax, az) || 1, v = vel * Math.min(1, d / 1.2); vx = ax / d * v; vz = az / d * v; }
        const k = Math.min(1, dt * 3); q.vx += (vx - q.vx) * k; q.vz += (vz - q.vz) * k; q.vel = Math.hypot(q.vx, q.vz);
        p.x += q.vx * dt; p.z += q.vz * dt;
        m.preso = false;
      } else {
        passo.andar(c.passo, p, golpeando ? null : m.destino, m.vel, dt, { olhar: golpeando ? (c.golpeT < 0.3 ? rumo : c.yaw) : m.olhar,
          giro: 2.6, r: 0.4, vizinhos: list, eu: c, chega: m.estado === 'CACA' ? 1 : 0.7 });
        c.yaw = c.passo.yaw; m.preso = c.passo.preso;
      }
      c.hitT = Math.max(0, c.hitT - dt);
      /* O AGARRÃO se anuncia: ergue os braços, e quem recua ou sai de lado escapa.
         O toque do fantasma é mais rápido, e ele some depois de tocar. */
      if (golpeando) {
        c.golpeT += dt;
        const quando = c.ghost ? 0.35 : 0.6;
        if (!c.bateu && c.golpeT >= quando) {
          c.bateu = true;
          if (dP < 1.85 && alcancavel && Math.abs(anguloCurto(rumo - c.yaw)) < 0.8 && !meleeBlocked(g, player.pos, Structures, obstaclesNear)) {
            playerDamage(c.ghost ? 7 : 13, p, { type: c.ghost ? 'ghost' : 'zombie' });
            if (c.ghost) { SFX.whisper(p); c.alive = false; g.visible = false; D.soltar(m); continue; }
          }
        }
        if (c.golpeT > quando + 0.45) { c.golpeT = -1; c.hitT = c.ghost ? 0.8 : 1.2; m.folgaAte = D.relogio + sorte(0.8, 1.5); m.saindoAte = D.relogio + 1.8; m.vez = false; }
      } else if (m.vez && dP < 1.6 && c.hitT <= 0 && alcancavel && !D.emGraca && (plano < 0.6 || Math.abs(anguloCurto(rumo - c.yaw)) < 0.7) && !meleeBlocked(g, player.pos, Structures, obstaclesNear)) {
        c.golpeT = 0; c.bateu = false;
      }
      c.phase += c.ghost ? dt * 4 : c.passo.andou * 4; c.passo.andou = 0;    // cambaleia pelo chão andado
      if (c.ghost) {
        p.y = heightAt(p.x, p.z) + 0.5 + Math.sin(c.phase) * 0.25;
        c.veu.material.opacity = 0.2 + Math.sin(t * 3 + c.phase) * 0.1;
      } else g.rotation.z = Math.sin(c.phase * 0.7) * 0.08;
      g.rotation.y = c.yaw;
      c.groanT -= dt;
      if (c.groanT <= 0 && dP < 30) {
        c.groanT = sorte(5, 11);
        if (c.ghost) SFX.whisper(p); else SFX.groan(p);
      }
    }
  }
  return { update, list };
}
