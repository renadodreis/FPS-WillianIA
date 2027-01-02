//# allFunctionsCalledOnLoad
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
import { noSeed } from './meshutils.js';
import { montarFantasma } from './corpoforma.js';
import { corposDe } from './corpos.js';
import { pularEscondido } from './matrizes.js';

export function createNight(deps) {
  const { rand, TAU, heightAt, groundAt = null, retaNoRelevo = null, lastShotInfo = null, worldSeed = 424242, WATER_LEVEL, SFX, scene, csmMat, Structures, obstaclesNear, addScore, addKillFeed, state, player, playerDamage, extraTargets, Pickups, Env, MFlags } = deps;
  for (let i = 0; i < 8; i++) Math.random();      // os dois materiais do zumbi de cápsulas
  const gMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.7 })   // grava profundidade: sem ela o rosto aparecia pela nuca;
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x100000, emissive: 0xff3214, emissiveIntensity: 3 });
  const list = [];
  const Corpos = corposDe(scene, csmMat);
  const D = diretorDe(player), sorte = sorteador(worldSeed ^ 0x40173);
  const passo = criarPasso({ Structures, obstaclesNear, heightAt, groundAt, WATER_LEVEL });
  /* o corpo do zumbi é de js/corpos.js; fica o consumo do Math.random semeado
     das nove cápsulas que ele era (o alien nasce depois) */
  function makeZombie() {
    const g = new THREE.Group();
    for (let i = 0; i < 64; i++) Math.random();
    return g;
  }
  let formaF = null; // uma geometria para todos os fantasmas (js/corpoforma.js)
  function makeGhost() {
    const g = new THREE.Group();
    for (let i = 0; i < 32; i++) Math.random();      // idem: o corpo, a cauda e os dois olhos de antes
    return noSeed(() => {
      formaF = formaF || montarFantasma();
      const veu = new THREE.Mesh(formaF.manto, gMat);
      g.add(veu, new THREE.Mesh(formaF.olhos, eyeMat));
      return { g, veu };
    });
  }
  function makeCreature(ghost) {
    const feito = ghost ? makeGhost() : { g: makeZombie(), veu: null };
    const g = feito.g, cor = [0xffffff, 0xe8d9c0, 0xc9e0d2][list.length % 3];
    g.visible = false;
    scene.add(pularEscondido(g));
    const c = {
      corpo: ghost ? null : Corpos.corpo('zumbi', g, { chao: heightAt, tinta: cor }),
      /* DE LONGE ele é um VULTO, de perto tem cara: o céu da lua ilumina a sombra
         (js/luar.js), e a pele clara a 15 m ficava com a luz do mato e sumia nele.
         Escurece de 5 a 12 m; a forma, os olhos e o que a bala acerta não mudam */
      tom(d) { this.corpo.tinta.setHex(cor).multiplyScalar(1 - 0.78 * THREE.MathUtils.smoothstep(d, 5, 12)); },
      ghost, group: g, veu: feito.veu, // o véu pulsa a opacidade (era children[0])
      alive: false, hp: 0, yaw: 0, phase: rand(TAU), hitT: 0, groanT: rand(4),
      mente: novaMente(sorte), passo: novoPasso(), golpeT: -1, bateu: false, brota: 1, targetDistance: Infinity,
      get estado() { return this.mente.estado; },
      sph: ghost ? [{ c: new THREE.Vector3(), r: 0.42, part: 'body' }, { c: new THREE.Vector3(), r: 0.25, part: 'head' }] : null,
      pos() { return g.position; },
      hitSpheres() {
        if (!this.ghost) return this.corpo.esferas();
        const { x, y, z } = g.position, S = this.sph;
        S[0].c.set(x, y + 1.0, z); S[1].c.set(x, y + 1.6, z);
        return S;
      },
      damage(dmg, onde, dir) {
        if (!this.alive) return false;
        this.hp -= dmg;
        if (this.corpo) this.corpo.sentir(onde, dir, dmg);
        provocar(this.mente, player, D);
        if (this.hp <= 0) {
          this.alive = false;
          this.group.visible = false;
          addScore(this.ghost ? 120 : 80, true);
          addKillFeed(`<b>Você</b> ▸ ${this.ghost ? 'Fantasma' : 'Zumbi'}`);
          if (this.corpo) this.corpo.morrer(dir ? dir.x : g.position.x - player.pos.x, dir ? dir.z : g.position.z - player.pos.z);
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
  let fundo = 0;                                   // s de noite fechada: a missão pede a noite, não um instante dela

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
  const NOITE_S = 8;
  let proximo = 4;

  function nascer(ghost) {
    const c = list.find(o => !o.alive && o.ghost === ghost && !(o.corpo && o.corpo.caido && o.corpo.morte < 7));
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
      c.group.position.copy(_nasce); c.group.scale.y = 1; c.group.rotation.set(0, c.yaw, 0); c.group.visible = true; if (c.corpo) c.corpo.viver();
      if (ghost) SFX.whisper(_nasce); else SFX.groan(_nasce);
      return true;
    }
    return false;
  }

  function update(dt, t) {
    D.passo(t);
    const nk = Env.nightK;
    if (nk > 0.8) fundo += dt;
    if (fundo > NOITE_S && nk < 0.2 && state.started) MFlags.night = true;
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
      if (!c.alive) { if (c.corpo && c.corpo.caido) c.corpo.quadro(dt); continue; }
      const g = c.group, m = c.mente, p = g.position, cfg = c.ghost ? FANTASMA : ZUMBI;
      if (nk < 0.4) { // amanheceu: derretem
        g.scale.y = Math.max(0.01, g.scale.y - dt * 0.8);
        p.y -= dt * 1.2;
        if (g.scale.y <= 0.02) { c.alive = false; g.visible = false; g.scale.y = 1; }
        continue;
      }
      const dP = c.targetDistance = p.distanceTo(player.pos);
      if (dP > 170) { c.alive = false; g.visible = false; D.soltar(m); continue; }   // ficou para trás: devolve a vaga
      if (!c.ghost) c.tom(dP);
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
      c.phase += dt * 4; c.passo.andou = 0;
      if (c.ghost) {
        p.y = heightAt(p.x, p.z) + 0.5 + Math.sin(c.phase) * 0.25;
        c.veu.material.opacity = 0.7 + Math.sin(t * 3 + c.phase) * 0.12;
      } else {
        const pose = c.corpo.pose, briga = m.estado === 'CACA' || m.estado === 'PROCURA';
        pose.mira = briga ? 1 : 0; pose.golpe = c.golpeT >= 0 ? c.golpeT / 1.05 : -1; pose.aviso = c.golpeT >= 0 && !c.bateu ? 1 : 0;
        pose.cabeca += ((briga ? Math.max(-0.8, Math.min(0.8, anguloCurto(rumo - c.yaw))) : 0) - pose.cabeca) * Math.min(1, dt * 5);
        c.corpo.quadro(dt);
      }
      g.rotation.y = c.yaw;
      c.groanT -= dt;
      if (c.groanT <= 0 && dP < 30) {
        c.groanT = sorte(5, 11);
        if (c.ghost) SFX.whisper(p); else SFX.groan(p);
      }
    }
  }
  /* JOGAR DE NOVO: todos de volta à terra, os caídos também. O relógio da noite
     zera junto: com ele cheio, a missão da noite se cumpria sozinha no 1º quadro */
  function recomecar() {
    for (const c of list) {
      c.alive = false; c.hp = 0; c.hitT = 0; c.golpeT = -1;
      c.group.visible = false; c.group.scale.y = 1;
      if (c.corpo) c.corpo.viver();
      D.soltar(c.mente); Object.assign(c.mente, novaMente(sorte));
    }
    fundo = 0; proximo = 4;
  }
  return { update, list, recomecar };
}
