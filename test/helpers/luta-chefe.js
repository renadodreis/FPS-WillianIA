/* A LUTA COM O CHEFE EM NODE: o morro de verdade (test/helpers/morro-node.js), js/chefe.js
   e um jogador razoável, que não é um robô: demora a reagir, erra metade dos tiros, sai de
   lado quando vê a reta vermelha, se esconde para sarar e foge do círculo da granada.
   As armas são as do game.js: fuzil de 26 de dano, 690 tiros por minuto, pente de 30, 150
   de reserva e 1,55 s de recarga; vida 100 que volta 14 por segundo depois de 5 s sem dano.
   O que cai no chão é de verdade (js/pickups.js): munição, kit e colete dos seguranças.

   `parado: true` é o jogador que não sai do lugar: ele tem de perder.

   `piloto()` põe o mesmo jogador no jogo de verdade, no navegador: a cabeça é a mesma, e
   as pernas e a mão são as do game.js (velocidade, gatilho, câmera, pente e recarga). */
'use strict';
const { importar } = require('./pve-mundo');
const { noMorro, cabeNoPainel } = require('./morro-node');

const FUZIL = { dano: 26, intervalo: 60 / 690, pente: 30, reserva: 150, recarga: 1.55 };
const ANDA = 5.2, MIRA = 3.4, RAIO = 0.42, VIDA = 100;

async function noChefe(M, { semente = 1, guardas = 6, armadura = 0, onde = null, avisos = null, ouro = false } = {}) {
  const { criarChefe } = await importar('chefe.js'), { createPickups } = await importar('pickups.js');
  let real = null, P = null, bolsa = null; const nada = () => {};
  /* de quem veio: o tiro sai de cima do atirador (js/enemies.js, `enemyFire`) */
  const bate = (d, de, info) => {
    if (P.player.dead) return;
    const p = real.e.group.position, fonte = info && info.type === 'explosion' ? 'granada' : Math.hypot(de.x - p.x, de.z - p.z) < 0.3 ? 'chefe' : 'guarda';
    const absorve = Math.min(P.player.armor, d * 0.7);                 // js/hitfeel-core.js, `armorAbsorb`
    P.player.armor -= absorve; P.golpes.push([P.t, d, fonte]); P.player.health -= d - absorve;
  };
  P = await noMorro(M, { semente, onde: onde || { x: 420, z: 25 }, deps: { playerDamage: bate, Pickups: { drop: (...a) => bolsa.drop(...a), spawn: nada } }, guarnicao: { chefe: { vivo: () => !!real && real.vivo() } } });
  P.player.health = P.player.maxHealth = VIDA; P.player.armor = armadura; P.player.radius = RAIO;
  Object.assign(P.player, { armorMax: 50, healPool: 0 });
  P.arma = { magSize: FUZIL.pente, mag: FUZIL.pente, reserve: FUZIL.reserva }; P.inventario = { nades: 3, nadesMax: 5, medkits: 1, medkitsMax: 3, meat: 0, meatMax: 6 };
  if (ouro) P.arma.group = await fuzilDoJogador();
  P.bolsa = bolsa = createPickups({ heightAt: M.heightAt, groundAt: P.groundAt, WATER_LEVEL: M.WATER_LEVEL, SFX: { pickup: nada }, scene: new P.THREE.Scene(), Structures: P.S, showBanner: nada, centerMsg: nada, getGun: () => P.arma,
    updateAmmoHUD: nada, updateInvHUD: nada, updateArmorHUD: nada, player: P.player, inventory: P.inventario, worldSeed: semente });
  P.estouros = []; P.premios = []; P.registros = []; P.bosses = []; P.flags = { chefe: false }; P.ativo = true; P.danoDoChefe = 0;
  real = P.C = criarChefe({ morro: M.morro, Enemies: P.E, player: P.player, state: P.state, Structures: P.S, groundAt: P.groundAt, lastShotInfo: P.tiro, heli: P.heli, scene: new P.THREE.Scene(), semente,
    playerDamage: bate, explodir: p => P.estouros.push({ t: P.t, p: p.clone(), vida: P.player.health }), Pickups: { spawn: bolsa.spawn, farol: bolsa.farol, entregar: o => { P.premios.push(o); bolsa.entregar(o); } }, arma: ouro ? P.arma : null, MFlags: P.flags, Bosses: P.bosses,
    barra: { registrar: o => P.registros.push(o) }, avisar: a => (avisos || P.avisos).push({ t: P.t, ...cabeNoPainel(a) }), setTimeScale: v => P.setTempo && P.setTempo(v), reforco: (n, q) => P.G.reforco(n, q), restam: () => P.restam ?? P.G.restam, ativo: () => P.ativo });
  P.andar = (seg, cada, dt = 1 / 60) => P.passo(seg, (t, d) => { P.C.update(d, t); P.bolsa.update(d, t); return cada ? cada(t, d) : undefined; }, dt);
  /* o resto do morro já caiu no caminho: ficam os `guardas` mais perto dele */
  const longe = e => Math.hypot(e.guarda.x - M.morro.chefe.x, e.guarda.z - M.morro.chefe.z);
  [...P.G.tropa].sort((a, b) => longe(a) - longe(b)).forEach((e, i) => { if (i >= guardas) { e.alive = false; e.health = 0; e.deadT = 99; e.respawnT = Infinity; } });
  return P;
}

/* a malha do fuzil que o jogador segura, como js/weaponmodels.js a pendura */
async function fuzilDoJogador() {
  const THREE = await import('three'), { forjar } = await importar('armaria.js'), f = forjar(0), g = new THREE.Group();
  g.add(f.corpo, ...Object.values(f.pecas).map(p => p.malha));
  return g;
}

function sorteio(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* chance de um tiro pegar alguém de `meia` m de meia largura a `d` m, com a mão errando `erro` graus */
function acerta(meia, d, erro) {
  const x = Math.atan2(meia, d) * 180 / Math.PI / erro / Math.SQRT2, t = 1 / (1 + 0.3275911 * x);
  return 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
}
/* devolve o que aconteceu; `ate` é o teto em segundos, `erro` o da mão dele em graus */
function lutar(P, { erro = 2.4, reacao = 0.35, desvio = 0.3, semente = 1, parado = false, esquiva = true, foge = true, ate = 180, olhar = null, comeco = null } = {}) {
  const { player, C, S, THREE } = P, r = sorteio(4242 + semente * 977), { rotas: R } = P.G, chefe = C.e, pos = player.pos;
  const olho = new THREE.Vector3(), alvo = new THREE.Vector3(), dir = new THREE.Vector3(), prova = new THREE.Vector3();
  const J = { recarrega: 0, tiro: 0, serie: 0, alvo: null, desde: 0, lado: r() < 0.5 ? -1 : 1, ladoEm: 0, rota: null, i: 0, esconde: false, no: -1, viuGranada: 0, viuAviso: 0 };
  const F = { venceu: false, morreu: false, acordou: NaN, contato: NaN, fim: NaN, dano: 0, granadas: 0, noAnel: 0, rajadas: 0, exposto: 0, tempo: {}, de: {}, tiros: 0, acertos: 0, minVida: VIDA, semVer: 0, maxSemVer: 0, lugares: [], fases: [], passos: 0, fora: 0, recuos: 0 };
  if (comeco) { pos.set(comeco.x, comeco.y, comeco.z); }
  const ve = e => { const p = e.group.position; if (!e.alive || p.distanceTo(pos) > 45) return false; olho.set(pos.x, pos.y + 1.62, pos.z); return !S.segBlocked(olho, alvo.set(p.x, p.y + 1.25, p.z)) || !S.segBlocked(olho, alvo.set(p.x, p.y + 1.75 * e.group.scale.y, p.z)); };
  const pisa = (x, z, y) => { const g = P.groundAt(x, z, y + 0.1); return Math.abs(g - y) < 0.66 ? g : null; };
  function anda(dx, dz, vel, dt) {
    const d = Math.hypot(dx, dz); if (d < 1e-6) return 0;
    if (P.pernas) return P.pernas(dx / d, dz / d, Math.min(vel, d / dt), dt, F);
    const x0 = pos.x, z0 = pos.z, k = Math.min(1, vel * dt / d);
    prova.set(pos.x + dx * k, pos.y, pos.z + dz * k); S.collide(prova, RAIO, 1.7);
    let g = P.groundAt(prova.x, prova.z, pos.y + 0.1);
    if (g < pos.y - 1.2) {                               // não pula da laje; fresta no piso ele passa no embalo
      prova.x += dx / d * 0.35; prova.z += dz / d * 0.35; S.collide(prova, RAIO, 1.7);
      g = P.groundAt(prova.x, prova.z, pos.y + 0.1); if (g < pos.y - 0.66) return 0;
    }
    pos.set(prova.x, g, prova.z);
    const m = Math.hypot(pos.x - x0, pos.z - z0); F.passos += m; return m / (vel * dt);
  }
  /* enchente em volta do jogador: caminho até o ponto mais perto em que `serve(q)` */
  function caminho(serve, raio = 11, C0 = 0.7) {
    const casas = new Map(), fila = [{ i: 0, j: 0, x: pos.x, y: pos.y, z: pos.z, de: null, d: 0 }]; casas.set('0,0', 1);
    while (fila.length) {
      const a = fila.shift();
      if (a.de && serve(a)) { const c = []; for (let q = a; q.de; q = q.de) c.push(q); return c.reverse(); }
      if (a.d > raio) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = (a.i + di) + ',' + (a.j + dj); if (casas.has(k)) continue; casas.set(k, 1);
        const x = pos.x + (a.i + di) * C0, z = pos.z + (a.j + dj) * C0, y = pisa(x, z, a.y); if (y === null) continue;
        prova.set(x, y, z); S.collide(prova, RAIO, 1.7); if (Math.hypot(prova.x - x, prova.z - z) > 0.05) continue;
        fila.push({ i: a.i + di, j: a.j + dj, x, y, z, de: a, d: a.d + C0 });
      }
    }
    return null;
  }
  /* o nó de menos chão até lá entre os que ele alcança em reta */
  const entrada = para => {
    const { dist } = R.campo(para); let m = -1, melhor = Infinity;
    R.nos.forEach((q, i) => { const n = Math.hypot(q.x - pos.x, q.z - pos.z) * 1.2 + dist[i]; if (n < melhor && Math.abs(q.y - pos.y) < 0.8 && !S.segBlocked(olho.set(pos.x, pos.y + 0.5, pos.z), alvo.set(q.x, q.y + 0.5, q.z))) { melhor = n; m = i; } });
    return m < 0 ? R.entrar(pos.x, pos.y, pos.z, para) : m;
  };
  const inimigos = [chefe, ...P.G.tropa];
  const escondido = q => { for (const e of inimigos) if (e.alive && e.group.position.distanceTo(pos) < 40) { const p = e.group.position; for (const h of [1.2, 1.72]) if (!S.segBlocked(olho.set(q.x, q.y + h, q.z), alvo.set(p.x, p.y + 1.43, p.z))) return false; } return true; };
  const segue = (dt, vel) => { const q = J.rota && J.rota[J.i]; if (!q) return false; if (Math.hypot(q.x - pos.x, q.z - pos.z) < 0.25) { if (++J.i >= J.rota.length) { J.rota = null; return false; } return true; } if (anda(q.x - pos.x, q.z - pos.z, vel, dt) < 0.2) J.presoEm = (J.presoEm || 0) + dt; else J.presoEm = 0; if (J.presoEm > 0.5) { J.rota = null; J.presoEm = 0; } return true; };

  let golpes = P.golpes.length, ultimoDano = -99, estouros = P.estouros.length, burst = 0;
  const passar = (t, dt) => {
    if (player.dead) { if (!F.morreu) { F.morreu = true; F.fim = t; } return false; }
    if (C.acordado() && !(F.acordou >= 0)) F.acordou = t;
    if (F.fases[F.fases.length - 1] !== C.fase) { F.fases.push(C.fase); }
    if (F.lugares[F.lugares.length - 1] !== C.lugar) F.lugares.push(C.lugar);
    if (chefe.burstLeft && !burst) F.rajadas++; burst = chefe.burstLeft;
    while (golpes < P.golpes.length) { const g = P.golpes[golpes++]; F.dano += g[1]; F.de[g[2]] = (F.de[g[2]] || 0) + g[1]; ultimoDano = t; if (g[2] === 'granada') F.noAnel++; }
    while (estouros < P.estouros.length) { estouros++; F.granadas++; }
    F.minVida = Math.min(F.minVida, player.health);
    if (player.health <= 0) { player.dead = true; F.morreu = true; F.fim = t; return false; }
    if (!chefe.alive) { F.venceu = true; F.fim = t; return false; }
    if (!P.mao) {
      const cura = Math.min(player.healPool, 55 * dt); player.healPool -= cura;
      player.health = Math.min(VIDA, player.health + cura + (t - ultimoDano > 5 ? 14 * dt : 0));
    }

    /* ---- olhos ---- */
    const veChefe = ve(chefe);
    if (C.acordado()) { F.semVer = veChefe ? 0 : F.semVer + dt; F.maxSemVer = Math.max(F.maxSemVer, F.semVer); }
    let quem = veChefe ? chefe : null, md = veChefe ? chefe.group.position.distanceTo(pos) * 0.6 : 99;
    for (const e of P.G.tropa) { if (!e.alive) continue; const d = e.group.position.distanceTo(pos); if (d < md && ve(e)) { quem = e; md = d; } }
    if (quem !== J.alvo) { J.alvo = quem; J.desde = t; }
    if (C.acordado() && veChefe && !(F.contato >= 0)) F.contato = t;
    if (F.contato >= 0) {                                 // para onde foi o tempo
      const o = C.estado.indo ? 'mudanca' : quem && quem !== chefe ? 'guardas' : J.esconde ? 'sarando' : J.recarrega ? 'recarga' : veChefe ? 'tiro' : 'procura';
      F.tempo[o] = (F.tempo[o] || 0) + dt; if (veChefe) F.exposto += dt;
    }

    /* ---- mão ---- */
    const arma = P.arma, recarrega = () => { if (arma.reserve > 0 && !J.recarrega) J.recarrega = t + FUZIL.recarga; };
    if (!P.mao && J.recarrega && t >= J.recarrega) { const n = Math.min(arma.magSize - arma.mag, arma.reserve); J.recarrega = 0; arma.mag += n; arma.reserve -= n; }
    let atirando = false;
    if (P.mao) atirando = P.mao(quem && !J.esconde && t - J.desde > reacao ? quem : null, erro * (J.correu ? 1.35 : 1), J, F, r);
    else if (quem && !J.recarrega && !J.esconde && t - J.desde > reacao) {
      atirando = arma.mag > 0;
      if (t >= J.tiro && atirando) {
        J.tiro = t + FUZIL.intervalo; if (++J.serie >= 9) { J.serie = 0; J.tiro += 0.28; }
        F.tiros++; P.tiro.pos.copy(pos); P.tiro.t = t;
        const d = quem.group.position.distanceTo(pos), p = acerta(quem === chefe ? 0.34 : 0.28, d, erro * (J.correu ? 1.35 : 1) * (quem.passo && quem.passo.vel > 2 ? 1.3 : 1));      // atirar correndo, ou em quem corre, é pior
        if (r() < p) { F.acertos++; const cab = r() < 0.12; dir.copy(quem.group.position).sub(pos).normalize(); alvo.copy(quem.group.position); alvo.y += cab ? 1.8 : 1.3; quem.damage(FUZIL.dano * (cab ? 2 : 1), alvo, dir, cab); }
        if (--arma.mag <= 0) recarrega();
      } else if (!atirando) recarrega();
    } else if (!quem && arma.mag < 22) recarrega();
    if (!P.mao) F.reserva = arma.reserve;

    /* ---- pernas ---- */
    J.correu = false;
    if (parado) return olhar ? olhar(t, dt, F) : undefined;
    const G = C.granada;
    if (G.viva && foge && Math.hypot(G.para.x - pos.x, G.para.z - pos.z) < 5.3 && Math.abs(G.para.y - pos.y) < 2.5) {
      if (!J.viuGranada) { J.viuGranada = t; J.rota = null; }
      if (t - J.viuGranada > 0.45) { if (!J.rota) { J.rota = caminho(q => Math.hypot(q.x - G.para.x, q.z - G.para.z) > 5.2, 12); J.i = 0; } J.correu = true; segue(dt, 7); }
      return olhar ? olhar(t, dt, F) : undefined;
    }
    J.viuGranada = 0;
    if (player.health < 38 && !J.esconde) { J.esconde = true; J.rota = null; F.recuos++; }
    if (J.esconde && player.health > 88) { J.esconde = false; J.rota = null; }
    if (t < (J.foge || 0) && !J.esconde) { J.correu = true; segue(dt, 6); return olhar ? olhar(t, dt, F) : undefined; }
    if (J.esconde) {
      if (escondido(pos)) J.rota = null;
      else { if (!J.rota) { J.rota = caminho(escondido, 14); J.i = 0; } J.correu = true; segue(dt, 7); }
      return olhar ? olhar(t, dt, F) : undefined;
    }
    /* a reta vermelha: sai de lado */
    if (chefe.avisoAte && veChefe && esquiva) { if (!J.viuAviso) { J.viuAviso = t; J.ladoEm = 0; } } else if (!chefe.burstLeft) J.viuAviso = 0;
    const p = chefe.group.position, dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz) || 1;
    if (J.viuAviso && t - J.viuAviso > desvio) {
      if (anda(-dz * J.lado, dx * J.lado, 4.6, dt) < 0.35) { if (t > J.ladoEm) { J.lado = -J.lado; J.ladoEm = t + 0.3; J.aperto = (J.aperto || 0) + 1; } }
      if (J.aperto > 1) { J.aperto = 0; const c = caminho(escondido, 6); if (c) { J.rota = c; J.i = 0; J.foge = t + 1.6; } }      // sem lado para onde ir: sai da vista
      J.correu = true; J.rota = null;
      return olhar ? olhar(t, dt, F) : undefined;
    }
    const naEscada = J.no >= 0 && R.modo(J.no, R.campo(J.rumo).prox[J.no]) === 2 || (J.rumo >= 0 && Math.abs(R.nos[J.no < 0 ? 0 : J.no].y - pos.y) > 0.4 && J.no >= 0);      // da escada se sai antes de brigar
    if (quem && !naEscada) {
      J.rota = null; J.no = -1;
      const q = quem.group.position, ex = q.x - pos.x, ez = q.z - pos.z, ed = Math.hypot(ex, ez) || 1;
      if (t > J.ladoEm + 1.2) { J.lado = -J.lado; J.ladoEm = t; }
      /* balança sem se tirar da linha de tiro: na porta de 1,6 m, 3 m para cada lado é sumir metade do tempo */
      if (S.segBlocked(olho.set(pos.x - ez / ed * J.lado * 0.5, pos.y + 1.62, pos.z + ex / ed * J.lado * 0.5), alvo.set(q.x, q.y + 1.3, q.z))) { J.lado = -J.lado; J.ladoEm = t; }
      const chega = ed > 17 ? 1 : ed < 5 ? -1 : 0;
      anda(-ez / ed * J.lado * 0.8 + ex / ed * chega, ex / ed * J.lado * 0.8 + ez / ed * chega, atirando ? MIRA * 0.7 : MIRA, dt);
      return olhar ? olhar(t, dt, F) : undefined;
    }
    /* ninguém à vista: vai atrás pelo grafo do morro */
    const no = R.perto(p.x, p.y, p.z);
    if (J.volta) { if (segue(dt, ANDA)) return olhar ? olhar(t, dt, F) : undefined; J.volta = false; J.no = -1; }
    if (J.no < 0 || J.rumo !== no) { J.no = entrada(no); J.rumo = no; }
    const n = R.nos[J.no], nd = Math.hypot(n.x - pos.x, n.z - pos.z);
    if (nd < 0.35) { const prox = R.campo(no).prox[J.no]; if (prox === J.no) { if (!J.rota) { J.rota = caminho(q => { olho.set(q.x, q.y + 1.62, q.z); return !S.segBlocked(olho, alvo.set(p.x, p.y + 1.5, p.z)); }, 14); J.i = 0; } segue(dt, 3.6); } else J.no = prox; }
    else if (anda(n.x - pos.x, n.z - pos.z, d < 14 && Math.abs(p.y - pos.y) < 1.5 ? MIRA : ANDA, dt) < 0.1) { J.travou = (J.travou || 0) + dt; if (J.travou > 0.4) { J.travou = 0; J.no = -1; const no = m => q => Math.hypot(q.x - m.x, q.z - m.z) < 0.6 && Math.abs(q.y - m.y) < 0.5; J.rota = caminho(no(n), 14, 0.35) || caminho(q => R.nos.some(m => no(m)(q)), 20, 0.35); J.i = 0; J.volta = !!J.rota; } } else J.travou = 0;      // guarda-corpo no meio: dá a volta
    return olhar ? olhar(t, dt, F) : undefined;
  };
  P.andar(ate, passar);
  const fim = Number.isFinite(F.fim) ? F.fim : P.t;
  F.dura = fim - F.contato; F.subida = F.contato - F.acordou; F.exposto /= F.dura;      // a luta conta de quando um vê o outro
  F.restava = Math.max(0, chefe.health) + Math.max(0, chefe.colete);
  return F;
}

/* roda na página (test/helpers/harness.js): `Piloto.lutar(op)` joga uma luta inteira */
function pilotoNaPagina() {
  const { G, MP } = window.QA, T = MP.THREE, player = MP.player, fala = { x: 0, z: 0, vel: 0 }, prova = new T.Vector3(), alvo = new T.Vector3(), giro = new T.Quaternion(), eixo = new T.Vector3();
  const amort = dt => Math.exp(-11 * dt);                 // o quanto o playerUpdate freia num quadro sem tecla
  function mundo() {
    const P = { player, C: G.Chefe, S: G.Structures, G: G.Morro, THREE: T, groundAt: MP.groundAt, golpes: [], estouros: [], tiro: { pos: new T.Vector3(), t: 0 }, get t() { return G.state.gameTime; } };
    let mirou = 0, erroX = 0, erroY = 0, pausa = 0, pente = -1, serie = 0;
    /* a velocidade que, depois do freio, dá o passo pedido; quem bate em parede e quem cai é o jogo que diz */
    P.pernas = (x, z, vel, dt, F) => {
      const p = player.pos, feito = fala.vel ? Math.hypot(p.x - fala.x, p.z - fala.z) / (fala.vel * dt) : 1;
      let k = vel * dt;
      prova.set(p.x + x * k, p.y, p.z + z * k); P.S.collide(prova, player.radius, 1.7);
      if (P.groundAt(prova.x, prova.z, p.y + 0.1) < p.y - 1.2) {
        k += 0.35; prova.set(p.x + x * k, p.y, p.z + z * k); P.S.collide(prova, player.radius, 1.7);
        if (P.groundAt(prova.x, prova.z, p.y + 0.1) < p.y - 0.66) return 0;
      }
      player.vel.x = x * k / dt / amort(dt); player.vel.z = z * k / dt / amort(dt); F.passos += vel * dt * Math.min(1, feito);
      fala.x = p.x; fala.z = p.z; fala.vel = vel; fala.anda = true;
      return feito;
    };
    /* a mira cai em volta do peito, com o erro da mão; outro erro a cada tiro */
    P.mao = (quem, erro, J, F, r) => {
      const arma = G.arsenal[G.gunIndex], t = G.state.gameTime, gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
      if (pente >= 0 && arma.mag < pente) { F.tiros += pente - arma.mag; if (++serie >= 9) { serie = 0; pausa = t + 0.28; } mirou = 0; }
      pente = arma.mag; J.recarrega = arma.reloading ? 1 : 0; F.reserva = arma.reserve;
      if (!mirou) { mirou = 1; erroX = gauss() * erro * Math.PI / 180; erroY = gauss() * erro * 0.6 * Math.PI / 180; }
      const c = MP.camera, p = quem ? quem.group.position : null;
      if (p) {
        c.position.set(player.pos.x, player.pos.y + 1.62, player.pos.z); c.lookAt(alvo.set(p.x, p.y + 1.25 * quem.group.scale.y / 0.8333, p.z));
        c.quaternion.premultiply(giro.setFromAxisAngle(eixo.set(0, 1, 0), erroX)).multiply(giro.setFromAxisAngle(eixo.set(1, 0, 0), erroY)); c.updateMatrixWorld(true);
      }
      G.mouse.aiming = !!p && P.deMira; G.mouse.shooting = !!p && t >= pausa;
      if (!p && !arma.reloading && arma.mag < 22 && arma.reserve > 0) MP.justPressed.add('KeyR');
      return !!p && !arma.reloading;
    };
    P.andar = (ate, passar) => {
      const dt = 1 / 60, t0 = P.t; let anel = false;
      while (P.t - t0 < ate) {
        const antes = player.health + player.armor; fala.anda = false;
        if (passar(P.t, dt) === false) break;
        if (!fala.anda) fala.vel = player.vel.x = player.vel.z = 0;      // quem solta a tecla na beira da escada não escorrega 40 cm para fora dela
        G.tick(dt);
        const caiu = antes - player.health - player.armor; if (caiu > 0.5) P.golpes.push([P.t, caiu, 'alguem']);
        if (anel && !P.C.granada.viva) P.estouros.push({ t: P.t }); anel = P.C.granada.viva;
        if (P.cada && P.cada(P.t) === false) break;
      }
      G.mouse.shooting = G.mouse.aiming = false;
    };
    return P;
  }
  window.Piloto = { mundo, lutar };
}
/* o que injetar: as funções daqui, como texto */
const piloto = () => `const FUZIL = ${JSON.stringify(FUZIL)}, ANDA = ${ANDA}, MIRA = ${MIRA}, RAIO = ${RAIO}, VIDA = ${VIDA};\n${sorteio}\n${acerta}\n${lutar}\n(${pilotoNaPagina})();`;
module.exports = { noChefe, lutar, piloto, fuzilDoJogador, FUZIL };
