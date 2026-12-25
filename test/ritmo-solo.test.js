/* ================================================================
   O RITMO DO SOLO, em tempo de jogo e com os módulos de verdade.

   O dono, do headset: "ajustar a inteligência do esqueleto, eles vêm até mim e
   vai vindo em enxames, já está ficando chato". Medido em 23/12/2026 nesta mesma
   sonda, código de d534423, semente 424242, jogador parado dez minutos: 261
   chegadas a menos de 12 m, até 27 inimigos vindo ao mesmo tempo, até 18 deles
   de mais de 90 m. Parado, ninguém tem por que ser caçado; andando pelo mapa,
   o combate está nos lugares.

   "Vindo" é quem anda para o jogador E saiu do lugar dele (mais de 22 m de casa; a
   ronda tem até 17). Até 24/12/2026 bastava andar para o lado do jogador, e quem
   fazia a ronda a 400 m contava; só não aparecia porque além de 160 m o corpo andava
   aos trancos de 0,1 s, com velocidade zero entre um e outro. Hoje ele desliza
   (js/enemies.js, IA por distância). O teto desceu de 5 para 4 junto; as quatro são
   as criaturas da noite, que vêm devagar por desenho.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { criarSolo, esqueletosSemMalha } = require('./helpers/solo-node');

const vivos = W => [...W.Enemies.list, ...W.Skeletons.list, ...W.Night.list].filter(e => e.alive);

/* dia do jogo: 480 s, começa às 8 h (js/climate.js) */
const noiteEm = g => { const tod = (0.33 + g / 480) % 1; return 1 - Math.max(0, Math.min(1, (Math.sin((tod - 0.25) * 6.283) + 0.12) / 0.3)); };

async function dezMinutos({ rota = null, semente = 424242 }) {
  const W = await criarSolo({ semente }), P = W.player, dt = 1 / 30;
  P.pos.set(0, W.t.heightAt(0, 4), 4);
  let idx = 0;
  const pts = rota ? rota(W) : [], perto = new Map(), chegadas = [];
  let maxVindo = 0, maxDeLonge = 0, maxPerto = 0, sossego = 0, maiorSossego = 0;
  const ant = new Map();
  for (let i = 0; i < 600 * 30; i++) {
    const g = i * dt;
    W.Env.nightK = noiteEm(g); W.comum.scene.userData.noite = W.Env.nightK;
    if (pts.length) {
      const [x, z] = pts[idx % pts.length], dx = x - P.pos.x, dz = z - P.pos.z, d = Math.hypot(dx, dz);
      if (d < 3) idx++; else { P.pos.x += dx / d * 4.5 * dt; P.pos.z += dz / d * 4.5 * dt; P.pos.y = W.t.heightAt(P.pos.x, P.pos.z); }
    }
    P.health = 100;
    W.passo(dt);
    let vindo = 0, longe = 0, colados = 0;
    for (const e of vivos(W)) {
      const p = e.group.position, dx = P.pos.x - p.x, dz = P.pos.z - p.z, d = Math.hypot(dx, dz), a = ant.get(e);
      if (a) {
        const vx = (p.x - a[0]) / dt, vz = (p.z - a[1]) / dt, v = Math.hypot(vx, vz);
        a[2] = v > 0.6 && v < 12 && (vx * dx + vz * dz) / (v * d) > 0.85 ? a[2] + dt : 0;
        a[0] = p.x; a[1] = p.z;
        const casa = e.home || e.casa, saiu = !casa || Math.hypot(p.x - casa.x, p.z - casa.z) > 22;
        if (a[2] > 3 && saiu) { vindo++; if (d > 90) longe++; }
      } else ant.set(e, [p.x, p.z, 0]);
      if (d < 15) colados++;
      if (d < 12 && !perto.get(e)) { perto.set(e, g); chegadas.push(g); }
      if (d > 25) perto.delete(e);
      // o jogador mata quem fica 2 s por perto
      if (perto.has(e) && d < 12 && g - perto.get(e) > 2) { e.damage(9999, p, { x: 0, y: 0, z: 1, clone() { return this; } }); perto.delete(e); ant.delete(e); }
    }
    maxVindo = Math.max(maxVindo, vindo); maxDeLonge = Math.max(maxDeLonge, longe); maxPerto = Math.max(maxPerto, colados);
    sossego = colados ? 0 : sossego + dt; maiorSossego = Math.max(maiorSossego, sossego);
  }
  return { chegadas: chegadas.length, maxVindo, maxDeLonge, maxPerto, maiorSossego };
}

const passeio = W => {
  const alvo = [...W.Skeletons.list].map(sk => sk.casa).filter(Boolean);
  if (!alvo.length) { W.passo(1 / 30); alvo.push(...W.Skeletons.list.map(sk => sk.casa)); }
  const b = W.S.baseSites[0], pts = [[b.x + 14, b.z + 14], ...alvo.map(c => [c.x + 7, c.z + 5])], o = [];
  let c = [0, 0];
  while (pts.length) { pts.sort((p, q) => Math.hypot(p[0] - c[0], p[1] - c[1]) - Math.hypot(q[0] - c[0], q[1] - c[1])); c = pts.shift(); o.push(c); }
  return o;
};

describe('Dez minutos de solo', () => {
  it('parado: ninguém atravessa o mapa atrás do jogador, e quase ninguém chega', async t => {
    const r = await dezMinutos({});
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.chegadas <= 12, `${r.chegadas} chegadas em 10 min parado (eram 261)`);
    assert.ok(r.maxVindo <= 4, `${r.maxVindo} vindo ao mesmo tempo (eram 27)`);
    assert.ok(r.maxPerto <= 3, `${r.maxPerto} a menos de 15 m ao mesmo tempo (eram 9)`);
    assert.ok(r.maiorSossego >= 60, `o maior sossego durou ${r.maiorSossego.toFixed(0)} s`);
  });
  it('andando de lugar em lugar: há combate, com respiro entre um e outro', async t => {
    const r = await dezMinutos({ rota: passeio });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.chegadas >= 5 && r.chegadas <= 30, `${r.chegadas} encontros em 10 min de passeio`);
    assert.ok(r.maiorSossego >= 40, `o maior sossego durou ${r.maiorSossego.toFixed(0)} s`);
  });
});

/* arena plana, sem parede: quem está em volta, com o jogador à vista */
async function arena(preparar) {
  const W = await criarSolo({ inimigos: 0, camps: false });
  W.S.walls.length = 0; W.S.sites = [];
  const plano = { heightAt: () => 0, groundAt: () => 0, slopeAt: () => 0, obstaclesNear: () => [], retaNoRelevo: null, WATER_LEVEL: -50 };
  const { importar } = require('./helpers/pve-mundo');
  const deps = { ...W.comum, ...plano, extraTargets: [] };
  W.player.pos.set(0, 0, 0);
  const { createSkeletons } = await importar('skeletons.js');
  const Sk = esqueletosSemMalha(W.THREE, () => createSkeletons(deps));
  const N = (await importar('night.js')).createNight({ ...deps, Env: { nightK: 1 } });
  const E = (await importar('enemies.js')).createEnemies({ ...deps, CFG: { ...deps.CFG, ENEMY_COUNT: 4 } });
  E.list.forEach((e, i) => e.group.position.set(4000 + i * 50, 0, 4000));
  const golpes = W.golpes; golpes.length = 0;
  let g = 0;
  const A = { ...W, Sk, N, E, golpes, get g() { return g; },
    passo(s, por = () => {}) { for (let i = 0; i < Math.round(s * 60); i++) { g += 1 / 60; W.state.gameTime = g; Sk.update(1 / 60, g); N.update(1 / 60, g); E.update(1 / 60, g); por(g); } } };
  A.passo(1 / 60);
  for (const sk of Sk.list) { sk.group.position.set(3000 + Sk.list.indexOf(sk) * 60, 0, 3000); }
  if (preparar) await preparar(A);
  return A;
}
const por = (e, x, z, yaw = Math.atan2(-x, -z)) => { e.alive = true; e.group.visible = true; e.group.position.set(x, 0, z); if (e.passo) e.passo.yaw = yaw; e.yaw = yaw; e.group.rotation.y = yaw; };

describe('Quantos atacam ao mesmo tempo', () => {
  it('seis esqueletos em volta: no máximo dois na vez, os outros esperam fora do alcance', async () => {
    const A = await arena();
    A.Sk.list.slice(0, 6).forEach((sk, i) => por(sk, Math.sin(i * 1.047) * 11, Math.cos(i * 1.047) * 11));
    A.player.health = 1e6;
    let maxVez = 0, maxColado = 0, atacou = 0;
    A.passo(20, () => {
      maxVez = Math.max(maxVez, A.Sk.list.filter(s => s.mente.vez || s.attacking).length);
      maxColado = Math.max(maxColado, A.Sk.list.filter(s => Math.hypot(s.group.position.x, s.group.position.z) < 3.2).length);
      atacou += A.Sk.list.some(s => s.attacking) ? 1 : 0;
    });
    assert.ok(atacou > 0, 'pré-condição: alguém atacou');
    assert.ok(maxVez <= 2, `${maxVez} atacando ao mesmo tempo`);
    assert.ok(maxColado <= 4, `${maxColado} colados no jogador (dois atacando, dois recuando)`);
  });

  /* o posto no caminho do jogador: quem mora ali passeava por cima dele, e o que
     acabou de bater saía devagar enquanto o seguinte entrava. No navegador deram
     QUATRO esqueletos colados (test/xr-onboarding-inimigos) */
  it('sete com a casa colada no jogador: nunca três encostados, e quem mora ali não o atravessa', async () => {
    let maior = 0, passeio = 0;
    for (const [x, z, graca] of [[74, 30, 1], [85, 30, 0], [52, 69, 1]]) {
      const W = await criarSolo({ noite: 0 }), S = W.Skeletons, P = W.player;
      P.pos.set(x, W.t.heightAt(x, z), z); P.health = P.maxHealth = 1e6;
      if (graca) S.iniciarOnboarding();
      S.list.forEach((sk, i) => { const a = i / 7 * Math.PI * 2; sk.alive = true; sk.group.position.set(x + Math.cos(a) * 2, P.pos.y, z + Math.sin(a) * 2); });
      for (let i = 1; i <= 90 * 60; i++) {
        S.update(1 / 60, i / 60);
        const colados = S.list.filter(sk => sk.attacking || sk.targetDistance < 1.6);
        maior = Math.max(maior, colados.length);
        if (i > 60) passeio += colados.filter(sk => sk.estado === 'POSTO').length / 60;
      }
    }
    assert.ok(maior <= 2, `${maior} encostados ao mesmo tempo`);
    assert.ok(passeio < 0.5, `quem não sabe do jogador passou ${passeio.toFixed(1)} s por cima dele`);
  });

  it('depois de apanhar bastante vem um descanso: quem espera não entra', async () => {
    const A = await arena();
    A.Sk.list.slice(0, 6).forEach((sk, i) => por(sk, Math.sin(i * 1.047) * 11, Math.cos(i * 1.047) * 11));
    A.player.health = 1e6;
    const D = A.Sk.diretor; let descansou = false, tempoSemGolpe = 0, maior = 0, n = 0;
    A.passo(110, () => {
      if (D.fase === 'DESCANSO') descansou = true;
      if (A.golpes.length === n) maior = Math.max(maior, tempoSemGolpe += 1 / 60); else { tempoSemGolpe = 0; n = A.golpes.length; }
    });
    assert.ok(n >= 4, `pré-condição: o jogador apanhou (${n} golpes)`);
    assert.ok(descansou && maior >= 10, `o maior intervalo sem golpe durou ${maior.toFixed(1)} s`);
  });
});

describe('O que cada um sabe', () => {
  it('não percebe de costas a 30 m; de frente percebe, e não na hora', async () => {
    const A = await arena();
    const [a] = A.Sk.list; por(a, 0, 30, 0);          // olha para o outro lado
    A.passo(0.9);
    assert.notEqual(a.estado, 'CACA', 'percebeu de costas, a 30 m');
    por(a, 0, 22); a.mente.casa = null; A.passo(0.15);
    assert.notEqual(a.estado, 'CACA', 'percebeu no primeiro décimo de segundo');
    let quando = -1; const g0 = A.g;
    A.passo(4, g => { if (quando < 0 && a.estado === 'CACA') quando = g - g0; });
    assert.ok(quando > 0.2 && quando < 3, `a 22 m, de frente, percebeu em ${quando.toFixed(2)} s`);
  });

  it('perde o jogador de vista, procura, desiste e volta para casa', async () => {
    const A = await arena();
    const [a] = A.Sk.list; por(a, 0, 14);
    A.passo(2);
    assert.equal(a.estado, 'CACA', 'pré-condição: está caçando');
    const visto = new Set();
    A.player.pos.set(600, 0, 600);
    A.passo(60, () => visto.add(a.estado));
    assert.ok(visto.has('PROCURA') && visto.has('VOLTA'), `estados: ${[...visto]}`);
    const d = Math.hypot(a.group.position.x, a.group.position.z - 14);
    assert.ok(a.estado === 'POSTO' && d < 9, `depois de 60 s: ${a.estado}, a ${d.toFixed(1)} m de casa`);
  });

  it('um tiro não esvazia o mapa: no máximo dois vão olhar', async () => {
    const A = await arena();
    A.Sk.list.forEach((sk, i) => por(sk, Math.sin(i * 0.9) * 41, Math.cos(i * 0.9) * 41, Math.atan2(Math.sin(i * 0.9), Math.cos(i * 0.9))));
    A.passo(0.3);
    A.lastShotInfo.pos.set(0, 0, 0); A.lastShotInfo.t = A.g;
    let foram = 0;
    A.passo(3, () => { foram = Math.max(foram, A.Sk.list.filter(s => s.estado === 'INVESTIGA' || s.estado === 'CACA').length); });
    assert.ok(foram >= 1 && foram <= 2, `${foram} saíram do posto por um tiro`);
  });

  it('15 s de graça ao nascer: nem quem está ao lado ataca', async () => {
    const A = await arena();
    A.Sk.iniciarOnboarding();
    por(A.Sk.list[0], 0, 6); por(A.N.list[0], 5, 0);
    A.passo(14.5);
    assert.equal(A.golpes.length, 0);
    A.passo(12);
    assert.ok(A.golpes.length > 0, 'a graça não acaba');
  });
});

describe('Dá para desviar', () => {
  /* quem anda para trás e de lado quando o golpe sobe não leva; quem fica, leva */
  for (const [nome, pegar, sobe] of [
    ['esqueleto', A => A.Sk.list[0], e => e.attacking],
    ['zumbi', A => A.N.list.find(c => !c.ghost), e => e.golpeT >= 0],
  ]) it(nome, async () => {
    const levou = async foge => {
      const A = await arena(), e = pegar(A); e.hp = 70; por(e, 0, 5);
      let desde = -1;
      A.passo(8, g => {
        A.player.health = 100;
        if (sobe(e)) { if (desde < 0) desde = g; } else desde = -1;
        if (foge && desde >= 0 && g - desde > 0.25) {   // 0,25 s é o tempo de reação de quem está vendo
          const p = e.group.position, d = Math.hypot(A.player.pos.x - p.x, A.player.pos.z - p.z) || 1;
          A.player.pos.x += (A.player.pos.x - p.x) / d * 4.2 / 60; A.player.pos.z += (A.player.pos.z - p.z) / d * 4.2 / 60;
        }
      });
      return A.golpes.length;
    };
    const parado = await levou(false), fugindo = await levou(true);
    assert.ok(parado >= 2, `pré-condição: parado leva (${parado})`);
    assert.equal(fugindo, 0, `recuando no anúncio ainda levou ${fugindo} golpe(s)`);
  });

  it('soldado: a rajada se anuncia e quem corre de lado leva bem menos', async () => {
    const levou = async corre => {
      let dano = 0, aviso = Infinity;
      for (let k = 0; k < 4; k++) {
        const A = await arena(), e = A.E.list[0]; por(e, 0, 16);
        let mirou = -1;
        A.passo(14, g => {
          A.player.health = 100;
          if (e.avisoAte && mirou < 0) mirou = g;
          if (e.burstLeft === 2 && mirou > 0) { aviso = Math.min(aviso, g - mirou); mirou = -1; }
          if (corre) { const a = g * 5 / 16 + k; A.player.pos.set(Math.sin(a) * 6, 0, Math.cos(a) * 6 - 6); }
        });
        dano += A.golpes.length;
      }
      return { dano, aviso };
    };
    const p = await levou(false), c = await levou(true);
    assert.ok(p.dano >= 6, `pré-condição: parado leva (${p.dano} tiros)`);
    assert.ok(p.aviso >= 0.45, `atirou ${p.aviso.toFixed(2)} s depois de erguer a arma`);
    assert.ok(c.dano <= p.dano * 0.5, `correndo levou ${c.dano} de ${p.dano}`);
  });

  it('robô: lento, carrega por mais de um segundo, e quem corre de lado leva menos da metade', async () => {
    const levou = async corre => {
      let dano = 0, aviso = Infinity, pisa = 0;
      for (let k = 0; k < 4; k++) {
        const A = await arena(), e = A.E.list.find(x => x.heavy) || A.E.list[0]; por(e, 0, 18);
        assert.ok(e.heavy, 'pré-condição: é o robô');
        /* já sabe do jogador, e "de lado" é de lado, a 5 m/s. Antes o jogador dava voltas de
           1,9 m/s (metade do tempo indo e vindo na linha do tiro) e a conta fechava porque em
           dois dos quatro sorteios o robô levava 7 s para notar alguém a 30 m, de noite */
        e.fsm = 'PERSEGUIR'; e.losT = A.g; e.lastKnown.copy(A.player.pos);
        let mirou = -1; const olhos = [];
        A.passo(14, g => {
          A.player.health = 1e6; pisa = Math.max(pisa, e.passo.vel);
          if (e.avisoAte) { if (mirou < 0) mirou = g; olhos.push(e.corpo.pose.aviso); }
          if (e.burstLeft === 4 && mirou > 0) { aviso = Math.min(aviso, g - mirou); mirou = -1; }
          if (corre) { const a = g * 5 / 18 * (k % 2 ? 1 : -1); A.player.pos.set(Math.sin(a) * 18, 0, 18 - Math.cos(a) * 18); }
        });
        assert.ok(Math.max(...olhos) > 0.9, 'o olho não acendeu durante a carga');
        dano += A.golpes.length;
      }
      return { dano, aviso, pisa };
    };
    const p = await levou(false), c = await levou(true);
    assert.ok(p.dano >= 6, `pré-condição: parado leva (${p.dano} tiros)`);
    assert.ok(p.aviso >= 1, `atirou ${p.aviso.toFixed(2)} s depois de começar a carregar`);
    assert.ok(p.pisa < 3.3, `robô a ${p.pisa.toFixed(1)} m/s`);
    assert.ok(c.dano <= p.dano * 0.5, `correndo levou ${c.dano} de ${p.dano}`);
  });
  it('robô: tiro nas costas, no reator, vale 60 % a mais', async () => {
    const A = await arena(), e = A.E.list.find(x => x.heavy); por(e, 0, 18); e.yaw = 0;
    const tira = z => { e.health = 180; e.damage(30, e.group.position, { x: 0, y: 0, z }); return 180 - e.health; };
    assert.equal(tira(-1), 30); assert.equal(tira(1), 48);
  });
});
