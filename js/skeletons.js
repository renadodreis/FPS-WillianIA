//# allFunctionsCalledOnLoad
/* ESQUELETOS: moram em ruína, torre e cabana, e guardam o lugar deles. Um por
   lugar. Percebem por visão e som, vêm até dois de cada vez, erram o golpe em
   quem sai da frente, perdem o rastro e voltam para casa (js/mente.js decide,
   js/passo.js anda). Até 23/12/2026 os sete sabiam onde o jogador estava, de
   qualquer distância, e voltavam 20 s depois de morrer: era o enxame.
   O corpo e a animação são de js/corpos.js (era um GLB com 37 ossos por
   esqueleto, e o pé patinava porque a passada vinha do relógio). */
import * as THREE from 'three';
import { pularEscondido } from './matrizes.js';
import { corposDe } from './corpos.js';
import { meleeBlocked, noHelicoptero, linhaLivre, corpoEmSolido } from './aihelpers.js';
import { diretorDe, sorteador, novaMente, pensar, provocar, anguloCurto, PESO } from './mente.js';
import { criarPasso, novoPasso } from './passo.js';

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
  const list = [], Corpos = corposDe(scene, csmMat);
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

  const api = { list, update, setEnabled, iniciarOnboarding, modelReady: true, diretor: D };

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
      group: g, corpo: Corpos.corpo('esqueleto', g, { chao: heightAt, tinta: [0xffffff, 0xe6d9bd, 0xcfd6c4][list.length % 3] }), alive: false, enabled, hp: 0, yaw: 0, phase: rand(TAU), idlePhase: rand(TAU),
      side: list.length % 2 ? 1 : -1, // lado fixo do contorno (metade pra cada)
      hitT: 0, respawnT: 0, groanT: rand(6),
      mente: novaMente(sorte), passo: novoPasso(), casa: null, espera: 0,
      get estado() { return this.mente.estado; },
      attacking: false, attackT: 0, attackHit: false,
      attackDuration: ATTACK_DURATION, targetDistance: Infinity,
      pos() { return g.position; },
      hitSpheres() { return this.corpo.esferas(); },
      damage(dmg, onde, dir) {
        if (!this.alive || !this.enabled) return false;
        this.hp -= dmg;
        this.corpo.sentir(onde, dir, dmg);
        provocar(this.mente, player, D);
        if (this.hp <= 0) {
          this.alive = false;
          this.attacking = false;
          this.group.visible = false;
          this.corpo.morrer(dir ? dir.x : g.position.x - player.pos.x, dir ? dir.z : g.position.z - player.pos.z);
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

  function nascer(sk) {
    if (!sk.casa) { sk.casa = acharCasa(player.pos.x, player.pos.z); sk.mente.casa = { ...sk.casa }; }
    const { x, z } = sk.casa, m = sk.mente;
    sk.group.position.set(x, heightAt(x, z), z);
    m.casa = { x, z }; m.px = x; m.pz = z; m.estado = 'POSTO'; m.medo = 0; m.vendo = false; m.voltas = 0; m.ate = D.relogio + sorte(1, 8); m.base = sorte(TAU);
    Object.assign(sk.passo, novoPasso()); sk.passo.yaw = sk.yaw = m.base;
    sk.hp = HP; sk.alive = true;
    sk.attacking = false; sk.attackT = 0; sk.attackHit = false; sk.hitT = 0;
    sk.group.visible = enabled; sk.corpo.viver();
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
        if (sk.corpo.caido) sk.corpo.quadro(dt);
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

      const pose = sk.corpo.pose, briga = m.estado === 'CACA';
      pose.mira = briga && dP < 16 || sk.attacking ? 1 : 0;
      pose.golpe = sk.attacking ? sk.attackT / ATTACK_DURATION : -1;
      pose.aviso = sk.attacking && !sk.attackHit ? 1 : briga ? 0.3 : 0;      // as órbitas acendem antes do golpe
      const lado = briga || m.estado === 'SUSPEITA' ? Math.atan2(player.pos.x - p.x, player.pos.z - p.z) - c.yaw : 0;
      pose.cabeca += (Math.max(-0.9, Math.min(0.9, anguloCurto(lado))) - pose.cabeca) * Math.min(1, q * 6);
      sk.corpo.quadro(q);
      sk.groanT -= q;
      if (sk.groanT <= 0 && dP < 28) {
        sk.groanT = m.estado === 'CACA' ? sorte(4, 8) : sorte(9, 18);
        SFX.groan(p);
      }
    }
  }

  // partida nova sem recarregar a página: todos em casa, sem memória do jogador
  api.recomecar = () => list.forEach(nascer);
  // cada um já na casa dele: não há mais modelo para esperar
  for (const sk of list) nascer(sk);
  return api;
}
