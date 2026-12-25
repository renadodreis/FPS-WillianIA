/* ================================================================
   QA — testes de JOGABILIDADE (mecânicas reais do jogo).
   Roda o jogo inteiro num Chrome headless (WebGL por software) e
   avança o tempo com __game.tick(1/60) — determinístico, sem rAF.
   Cobre: movimento, pulo, gravidade, colisão, tiro, recarga, dano,
   armadura, morte, cura, regen, veículos, slide e dia/noite.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('Jogabilidade (Chrome headless + tick manual)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 3198 }); });
  after(async () => { if (h) await h.close(); });
  const play = (fn, ...args) => h.play(fn, ...args);

  /* PRIMEIRO teste do arquivo DE PROPÓSITO: o passeio do menu escreve
     `camera.fov` direto (js/menuscene.js), mas quem é dono do FOV em jogo é
     `fovCur` (game.js) — e applyFpsCamera só reescreve a câmera quando o alvo
     se AFASTA de fovCur. No spawn os dois valem 75, a diferença é zero e a
     atribuição nunca acontece: a partida inteira rodava com o FOV do último
     plano do menu (~48° — visão de túnel) até o primeiro ADS/sprint, que
     então fazia o FOV SALTAR num frame. Qualquer cenário de mira rodando
     antes mascararia a regressão, por isso este vem antes de todos. */
  it('dado o começo da partida, então o FOV do passeio do menu não vaza pro jogo', async t => {
    const r = await play(() => {
      const MP = window.__MP;
      const fovSpawn = MP.camera.fov;
      window.QA.reset();
      window.QA.tick(120, 1 / 60); // 2s parado: nada deveria mexer no FOV
      return { fovSpawn, fovDepois: MP.camera.fov, started: window.__game.state.started };
    });
    assert.ok(r.started, 'a partida nem começou');
    assert.ok(Math.abs(r.fovSpawn - 75) < 0.5,
      `FOV no spawn é ${r.fovSpawn}°, esperado 75° (FOV do menu vazou pra partida)`);
    assert.ok(Math.abs(r.fovDepois - 75) < 0.5, `FOV 2s depois é ${r.fovDepois}°, esperado 75°`);
  });

  it('dado W segurado, então o jogador anda; e com SHIFT corre mais rápido', async t => {
    const r = await play(() => {
      const QA = window.QA;
      QA.reset();
      const p0 = QA.pos();
      QA.tick(60);
      const parado = QA.fwdDelta(p0);
      QA.reset();
      const p1 = QA.pos();
      QA.G.keys.KeyW = true;
      QA.tick(60);
      const andou = QA.fwdDelta(p1);
      QA.reset();
      const p2 = QA.pos();
      QA.G.keys.KeyW = true; QA.G.keys.ShiftLeft = true;
      QA.tick(60);
      const correu = QA.fwdDelta(p2);
      return { parado, andou, correu };
    });
    assert.ok(r.parado < 0.2, `andou parado: ${r.parado}m`);
    assert.ok(r.andou > 2.5, `andou só ${r.andou}m em 1s`);
    assert.ok(r.correu > r.andou * 1.3, `correr (${r.correu}m) não supera andar (${r.andou}m)`);
  });

  it('dado ESPAÇO, então pula uma vez — e no ar não pula de novo', async t => {
    const r = await play(() => {
      const QA = window.QA, P = QA.MP.player;
      QA.reset();
      QA.MP.justPressed.add('Space');
      QA.tick(1);
      const subiu = P.vel.y;
      QA.tick(8); // no ar
      const noAr = !P.onGround;
      QA.MP.justPressed.add('Space'); // tenta pulo duplo
      QA.tick(1);
      const velAposDuplo = P.vel.y;
      QA.tick(240); // até pousar
      return { subiu, noAr, velAposDuplo, pousou: P.onGround };
    });
    assert.ok(r.subiu > 5, `pulo fraco: vel.y=${r.subiu}`);
    assert.ok(r.noAr, 'não saiu do chão');
    assert.ok(r.velAposDuplo < r.subiu, 'pulo duplo no ar não devia existir');
    assert.ok(r.pousou, 'nunca pousou de volta');
  });

  it('dado o jogador solto no ar, então a gravidade o traz de volta ao chão', async t => {
    const r = await play(() => {
      const QA = window.QA, P = QA.MP.player;
      QA.reset();
      P.pos.y += 25;
      P.onGround = false;
      QA.tick(300);
      const gy = QA.MP.groundAt(P.pos.x, P.pos.z, P.pos.y);
      return { noChao: P.onGround, delta: Math.abs(P.pos.y - gy) };
    });
    assert.ok(r.noChao, 'ficou flutuando');
    assert.ok(r.delta < 0.5, `parou a ${r.delta}m do chão`);
  });

  it('dada uma parede de construção, então o jogador não atravessa', async t => {
    const r = await play(() => {
      const QA = window.QA, P = QA.MP.player, S = QA.G.Structures;
      // parede alta o bastante pra barrar um humano
      const b = S.walls.find(w => {
        if (w.noCollide || (w.y1 - w.y0) < 2 || (w.x1 - w.x0) < 2) return false;
        const wz = (w.z0 + w.z1) / 2;
        const gApp = QA.MP.groundAt(w.x0 - 3, wz, 999); // chão de quem se aproxima
        return w.y0 < gApp + 0.5 && w.y1 > gApp + 1.9;  // não dá pra pular por cima
      });
      if (!b) return null;
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      QA.reset(b.x0 - 3, cz);
      P.pos.y = QA.MP.groundAt(b.x0 - 3, cz, 999);
      QA.aimAt(cx, P.pos.y + 1.6, cz); // olha pra parede
      QA.G.keys.KeyW = true;
      QA.tick(120); // 2s empurrando
      return { x: P.pos.x, limite: b.x0, raio: P.radius };
    });
    if (!r) { t.skip('pré-condição não encontrada nesta seed'); return; }
    assert.ok(r.x <= r.limite - r.raio + 0.15, `atravessou: x=${r.x.toFixed(2)} limite=${r.limite.toFixed(2)}`);
  });

  it('dado um carro parado, então o jogador não passa por dentro dele', async t => {
    const r = await play(() => {
      const QA = window.QA, P = QA.MP.player, car = QA.G.Car.group.position;
      QA.reset(car.x - 6, car.z);
      QA.aimAt(car.x, car.y + 1, car.z);
      QA.G.keys.KeyW = true;
      QA.tick(120);
      const d = Math.hypot(P.pos.x - car.x, P.pos.z - car.z);
      return { d };
    });
    assert.ok(r.d > 1.2, `entrou no chassi: distância ${r.d.toFixed(2)}m`);
  });

  it('dado um tiro no inimigo à frente, então ele perde vida e a munição desce', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G, P = QA.MP.player;
      QA.reset(60, 60);
      const e = G.Enemies.list.find(x => x.alive);
      if (!e) return null;
      e.group.position.set(P.pos.x + 10, QA.MP.heightAt(P.pos.x + 10, P.pos.z), P.pos.z);
      G.switchWeapon(0); // fuzil
      const gun = G.gun;
      gun.mag = gun.magSize; gun.reloading = false;
      const hp0 = e.health, mag0 = gun.mag;
      QA.aimAt(e.group.position.x, e.group.position.y + 1.1, e.group.position.z);
      G.mouse.aiming = true; // ADS: spread mínimo
      QA.tick(3);
      G.mouse.shooting = true; G.mouse.clicked = true;
      QA.tick(10);
      G.mouse.shooting = false; G.mouse.aiming = false;
      return { hp0, hp1: e.health, mag0, mag1: gun.mag, morreu: !e.alive };
    });
    if (!r) { t.skip('pré-condição não encontrada nesta seed'); return; }
    assert.ok(r.mag1 < r.mag0, 'não gastou munição');
    assert.ok(r.hp1 < r.hp0 || r.morreu, `inimigo intacto (hp ${r.hp0} -> ${r.hp1})`);
  });

  it('dado o pente vazio e R, então recarrega no tempo da arma', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G;
      QA.reset();
      G.switchWeapon(0);
      const gun = G.gun;
      gun.mag = 0; gun.reserve = 90; gun.reloading = false;
      QA.MP.justPressed.add('KeyR');
      QA.tick(1);
      const recarregando = gun.reloading;
      QA.tick(Math.ceil(gun.reloadTime * 60) + 10);
      return { recarregando, mag: gun.mag, magSize: gun.magSize, reserve: gun.reserve };
    });
    assert.ok(r.recarregando, 'não entrou em recarga');
    assert.equal(r.mag, r.magSize, 'pente não encheu');
    assert.ok(r.reserve < 90, 'reserva não desceu');
  });

  it('dado dano com colete, então a armadura absorve 70% até quebrar', async t => {
    const r = await play(() => {
      const QA = window.QA, P = QA.MP.player;
      QA.reset();
      P.armor = 50;
      QA.MP.playerDamage(30, null);
      return { health: P.health, armor: P.armor };
    });
    assert.equal(r.armor, 29, `armadura errada: ${r.armor}`);       // 50 - 21
    assert.equal(r.health, 91, `vida errada: ${r.health}`);         // 100 - 9
  });

  it('dado dano letal, então o jogador morre de verdade', async t => {
    const r = await play(() => {
      const QA = window.QA, P = QA.MP.player;
      QA.reset();
      QA.MP.playerDamage(9999, null);
      const dead = P.dead, hp = P.health;
      QA.reset(); // revive pros próximos testes
      return { dead, hp, vivo: !QA.MP.player.dead };
    });
    assert.ok(r.dead, 'sobreviveu a 9999 de dano');
    assert.equal(r.hp, 0);
    assert.ok(r.vivo, 'reset não reviveu');
  });

  it('dado um kit médico (Q), então a vida sobe gradualmente', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G, P = QA.MP.player;
      QA.reset();
      P.health = 40;
      G.inventory.medkits = 1;
      QA.MP.justPressed.add('KeyQ');
      QA.tick(1);
      const kits = G.inventory.medkits, pool = P.healPool;
      QA.tick(90); // 1.5s curando
      return { kits, pool, health: P.health };
    });
    assert.equal(r.kits, 0, 'kit não foi consumido');
    assert.ok(r.pool > 0, 'healPool vazio');
    assert.ok(r.health > 55, `curou pouco: ${r.health}`);
  });

  /* 90 de vida e um kit de 65: 55 ficavam guardados, com a borda verde acesa, e curavam sozinhos no tiro seguinte */
  it('dado um kit que cura mais do que falta, então a sobra não fica guardada para depois', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G, P = QA.MP.player, borda = document.getElementById('healFx');
      QA.reset(); P.health = 90; G.inventory.medkits = 1;
      QA.MP.justPressed.add('KeyQ'); QA.tick(120);
      const cheia = P.health, borda1 = +getComputedStyle(borda).opacity;
      P.health = 60; P.lastDamageT = G.state.gameTime; QA.tick(60);
      return { cheia, borda1, depois: P.health };
    });
    assert.equal(r.cheia, 100, 'o kit não curou'); assert.equal(r.borda1, 0, `vida cheia e a borda verde a ${r.borda1}`);
    assert.equal(r.depois, 60, `levou um tiro e curou ${(r.depois - 60).toFixed(0)} sem usar nada`);
  });

  it('dados 5s sem tomar dano, então a vida regenera sozinha', async t => {
    const r = await play(() => {
      const QA = window.QA, P = QA.MP.player;
      QA.reset();
      P.health = 50;
      P.lastDamageT = QA.MP.state.gameTime - 10;
      QA.tick(60);
      return { health: P.health };
    });
    assert.ok(r.health > 55, `não regenerou: ${r.health}`);
  });

  it('dado o carro, então entra, acelera de verdade e sai ao lado', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G;
      QA.reset();
      G.teleportToCar();
      QA.tick(2);
      G.tryToggleCar();
      const dirigindo = G.state.driving;
      const c0 = [G.Car.group.position.x, G.Car.group.position.z];
      G.keys.KeyW = true;
      QA.tick(180); // 3s de acelerador
      const kmh = G.Car.speedKmh();
      const andou = Math.hypot(G.Car.group.position.x - c0[0], G.Car.group.position.z - c0[1]);
      G.keys.KeyW = false;
      G.tryToggleCar();
      const saiu = !G.state.driving;
      const dPlayer = QA.MP.player.pos.distanceTo(G.Car.group.position);
      return { dirigindo, kmh, andou, saiu, dPlayer };
    });
    assert.ok(r.dirigindo, 'não entrou no carro');
    assert.ok(r.kmh > 5, `não acelerou: ${r.kmh.toFixed(1)} km/h`);
    assert.ok(r.andou > 3, `carro não saiu do lugar: ${r.andou.toFixed(1)}m`);
    assert.ok(r.saiu, 'não saiu do carro');
    assert.ok(r.dPlayer < 8, 'saiu longe demais do carro');
  });

  it('dado o helicóptero, então decola com ESPAÇO', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G, P = QA.MP.player;
      QA.reset();
      const h = G.Heli.group.position;
      P.pos.set(h.x + 2, h.y, h.z);
      QA.tick(1);
      G.tryToggleCar(); // tryEnter do heli
      const voando = G.state.flying;
      const y0 = h.y;
      G.keys.Space = true;
      QA.tick(180);
      const subiu = G.Heli.group.position.y - y0;
      G.keys.Space = false;
      G.tryToggleCar(); // sai
      return { voando, subiu };
    });
    assert.ok(r.voando, 'não entrou no heli');
    assert.ok(r.subiu > 2, `não decolou: subiu ${r.subiu.toFixed(1)}m`);
  });

  it('dado o helicóptero em voo, então dá pra ATIRAR e a bala nasce no heli', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G, P = QA.MP.player;
      QA.reset();
      const h = G.Heli.group.position;
      P.pos.set(h.x + 2, h.y, h.z);
      QA.tick(1);
      G.tryToggleCar(); // entra no heli
      const voando = G.state.flying;
      const gun = G.arsenal[0];
      const locked0 = gun.locked;
      gun.locked = false;
      G.switchWeapon(0);
      QA.tick(70);
      gun.mag = gun.magSize; gun.reloading = false; gun.lastShot = -99;
      const mag0 = gun.mag;
      G.mouse.shooting = true; G.mouse.clicked = true;
      QA.tick(3);
      G.mouse.shooting = false; G.mouse.clicked = false;
      const mag1 = gun.mag;
      G.tryToggleCar(); // sai
      gun.locked = locked0;
      return { voando, mag0, mag1 };
    });
    assert.ok(r.voando, 'não entrou no heli');
    assert.ok(r.mag1 < r.mag0, `não atirou do heli (mag ${r.mag0} → ${r.mag1})`);
  });

  it('dado sprint + CTRL, então desliza (slide)', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G, P = QA.MP.player;
      QA.reset();
      G.keys.KeyW = true; G.keys.ShiftLeft = true;
      QA.tick(90); // ganha velocidade
      QA.MP.justPressed.add('ControlLeft');
      G.keys.ControlLeft = true;
      QA.tick(1);
      return { slideT: P.slideT };
    });
    assert.ok(r.slideT > 0, `não deslizou (slideT=${r.slideT})`);
  });

  it('dado um disparo em rajada, então o recoil levanta a mira e depois assenta', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G, MP = QA.MP;
      QA.reset();
      G.switchWeapon(0);
      G.gun.mag = G.gun.magSize; G.gun.reloading = false;
      QA.tick(30); // câmera assenta
      const pitch0 = MP.camera.rotation.x;
      G.mouse.shooting = true; G.mouse.clicked = true;
      QA.tick(12); // rajada de ~0.2s
      const pitchBurst = MP.camera.rotation.x;
      G.mouse.shooting = false;
      QA.tick(90); // recuperação
      const pitchAfter = MP.camera.rotation.x;
      return { sub: pitchBurst - pitch0, volta: Math.abs(pitchAfter - pitch0), pico: Math.abs(pitchBurst - pitch0) };
    });
    assert.ok(r.sub > 0.004, `recoil não subiu a mira (${r.sub.toFixed(4)} rad)`);
    assert.ok(r.volta < r.pico, 'mira não assentou depois da rajada');
  });

  it('dada a IA ligada e um inimigo à vista, então ele sai da patrulha e engaja', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G, P = QA.MP.player;
      QA.reset(40, 40);
      const e = G.Enemies.list.find(x => x.alive);
      if (!e) return null;
      e.group.position.set(40, QA.MP.heightAt(40, 28), 28); // 12m à frente, área plana
      e.fsm = 'PATRULHA';
      e.alertT = 0; e.losT = 0;
      // patrulha só enxerga dentro do cone de visão: aponta o inimigo pro
      // jogador (o yaw herdado varia com quanto a IA andou nos testes antes)
      e.yaw = Math.atan2(P.pos.x - 40, P.pos.z - 28);
      // primeiro "sense" já no primeiro tick, ANTES da patrulha girar o corpo
      // rumo ao waypoint herdado — sem isto o resultado dependia da sorte do
      // waypoint (qualquer mudança na sequência de rand() upstream flipava)
      e.senseAcc = 1;
      window.__BR_active = false; // liga a IA só neste teste
      const hp0 = P.health;
      QA.tick(300); // 5s de jogo
      window.__BR_active = true;  // congela de novo
      const fsm = e.fsm;
      e.group.position.set(-400, QA.MP.heightAt(-400, -400), -400); // some daqui
      return { fsm, tomouDano: P.health < hp0 };
    });
    if (!r) { t.skip('pré-condição não encontrada nesta seed'); return; }
    assert.ok(r.fsm !== 'PATRULHA' || r.tomouDano,
      `inimigo ignorou o jogador a 12m (fsm=${r.fsm})`);
  });

  it('dada uma granada no pé do inimigo, então ele perde vida', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G;
      QA.reset(50, 50);
      const e = G.Enemies.list.find(x => x.alive);
      if (!e) return null;
      e.group.position.set(55, QA.MP.heightAt(55, 55), 55);
      e.health = 100;
      G.Grenades.explode(e.group.position.clone());
      return { hp: e.health, morreu: !e.alive };
    });
    if (!r) { t.skip('pré-condição não encontrada nesta seed'); return; }
    assert.ok(r.hp < 100 || r.morreu, 'explosão não feriu o inimigo');
  });

  it('dado dano no COLOSSO, então o hp do boss desce', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G, THREE = QA.MP.THREE;
      const hp0 = G.Boss.state.hp;
      G.Boss.damage(60, G.Boss.pos().clone(), new THREE.Vector3(0, 0, 1), 'body');
      return { hp0, hp1: G.Boss.state.hp };
    });
    assert.ok(r.hp1 < r.hp0, `boss não levou dano (${r.hp0} -> ${r.hp1})`);
  });

  it('dadas as teclas 1-6 e o scroll, então as armas trocam', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G, MP = QA.MP;
      QA.reset();
      for (const w of G.arsenal) w.locked = false; // QA: arsenal liberado
      const nomes = [];
      // 1-3: atalhos do núcleo (justPressed)
      for (const [key, idx] of [['Digit1', 0], ['Digit2', 1], ['Digit3', 2]]) {
        MP.justPressed.add(key); QA.tick(1);
        nomes.push([G.gun.name, G.arsenal[idx].name]);
      }
      // 4-6: atalhos do BR (listener de keydown real, só em fase PLAY)
      const faseAntes = window.__BR_debug.S.phase;
      window.__BR_debug.S.phase = 'PLAY';
      for (const [key, idx] of [['Digit4', 3], ['Digit5', 4], ['Digit6', 5]]) {
        window.dispatchEvent(new KeyboardEvent('keydown', { code: key, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: key, bubbles: true }));
        QA.tick(1);
        nomes.push([G.gun.name, G.arsenal[idx].name]);
      }
      window.__BR_debug.S.phase = faseAntes;
      // scroll: roda pra próxima arma destravada
      const antes = G.gun.name;
      window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120 }));
      QA.tick(1);
      const depoisScroll = G.gun.name !== antes;
      return { nomes, depoisScroll };
    });
    for (const [got, want] of r.nomes) assert.equal(got, want, `atalho trocou pra ${got}, esperado ${want}`);
    assert.ok(r.depoisScroll, 'scroll do mouse não trocou de arma');
  });

  it('dado F com carne no inventário, então come e recupera vida', async t => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G, P = QA.MP.player;
      QA.reset();
      P.health = 40;
      G.inventory.meat = 1;
      QA.MP.justPressed.add('KeyF');
      QA.tick(1);
      const carne = G.inventory.meat;
      QA.tick(90);
      return { carne, health: P.health };
    });
    assert.equal(r.carne, 0, 'carne não foi consumida');
    assert.ok(r.health > 45, `não curou comendo: ${r.health}`);
  });

  it('dado T, então o acessório da mira troca (aviso + mira ativa do rig)', async t => {
    const r = await play(() => {
      const QA = window.QA;
      QA.reset();
      QA.G.switchWeapon(0);
      const antes = QA.G.WeaponRig.activeSight(QA.G.gun).id;
      QA.MP.justPressed.add('KeyT');
      QA.tick(1);
      const depois = QA.G.WeaponRig.activeSight(QA.G.gun).id, msg = document.getElementById('centerMsg');
      /* os avisos fazem fila (js/avisosdetela.js): o de perigo do caso anterior termina de ser lido antes */
      return new Promise(r => { const t0 = performance.now(), v = setInterval(() => {
        if (/mira/i.test(msg.textContent) || performance.now() - t0 > 3000) { clearInterval(v); r({ msg: msg.textContent, antes, depois }); } }, 50); });
    });
    assert.ok(/mira/i.test(r.msg), `sem aviso de troca de mira: "${r.msg}"`);
    assert.notEqual(r.antes, r.depois, 'T não trocou a mira ativa do rig');
  });

  /* quem apertou está olhando: a resposta esperava 2,2 s atrás de um "GRANADAS CHEIAS" */
  it('dada outra nota na tela, então a resposta do botão aparece na hora', async t => {
    const r = await play(() => {
      const { QA } = window, { G, MP } = QA, msg = document.getElementById('centerMsg'), diz = () => (msg.style.opacity === '1' ? msg.textContent : ''), out = {};
      QA.reset(); G.switchWeapon(0); const nota = () => { G.Tela.limpar(); MP.centerMsg('GRANADAS CHEIAS 5/5', 2000); };
      nota(); MP.justPressed.add('KeyT'); QA.tick(1); out.mira = diz();
      nota(); const tranca = G.arsenal[6].locked; G.arsenal[6].locked = true; G.switchWeapon(6); G.arsenal[6].locked = tranca; out.arma = diz();
      G.Tela.limpar(); return out;
    });
    assert.match(r.mira, /^Mira: /); assert.match(r.arma, /^Arma trancada/);
  });

  it('dado TAB, então o painel de inventário abre — e fecha no segundo toque', async t => {
    const r = await play(() => {
      const QA = window.QA;
      QA.reset();
      QA.MP.justPressed.add('Tab'); QA.tick(1); // TAB é toggle por pressão
      const aberto = document.getElementById('invPanel').classList.contains('open');
      QA.MP.justPressed.add('Tab'); QA.tick(1);
      const fechado = !document.getElementById('invPanel').classList.contains('open');
      return { aberto, fechado };
    });
    assert.ok(r.aberto, 'TAB não abriu o inventário');
    assert.ok(r.fechado, 'inventário não fechou ao soltar TAB');
  });

  it('dado ENTER, então o chat da sala abre — e ESC fecha sem vazar teclas pro jogo', async t => {
    const r = await play(() => {
      const QA = window.QA;
      QA.reset();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true }));
      const input = document.getElementById('brChatInput');
      const abriu = input && input.style.display === 'block';
      // digita W com o chat aberto: o jogo NÃO pode andar
      input.focus();
      const p0 = QA.pos();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
      QA.tick(30);
      const andou = QA.fwdDelta(p0);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
      const fechou = input.style.display === 'none';
      return { abriu, andou, fechou };
    });
    assert.ok(r.abriu, 'ENTER não abriu o chat');
    assert.ok(r.andou < 0.3, `teclas vazaram pro jogo com o chat aberto (andou ${r.andou.toFixed(2)}m)`);
    assert.ok(r.fechou, 'ESC não fechou o chat');
  });

  it('dado o tempo passando, então o dia avança (Env.tod)', async t => {
    const r = await play(() => {
      const QA = window.QA;
      const t0 = QA.G.Env.tod;
      QA.tick(120);
      return { t0, t1: QA.G.Env.tod };
    });
    assert.ok(r.t1 > r.t0, 'relógio do mundo parado');
  });

  it('dado timeScale=0,25, então o FPS continua medindo os frames reais', async () => {
    const fps = await play(() => {
      const QA = window.QA;
      QA.reset();
      QA.MP.setTimeScale(0.25);
      QA.tick(240, 1 / 60);
      const measured = QA.G.fps;
      QA.MP.setTimeScale(1);
      return measured;
    });
    assert.ok(fps >= 55 && fps <= 65, `FPS deveria ficar perto de 60, mas reportou ${fps}`);
  });

  it('dado um frame de 100 ms, então G.perf expõe os substeps e o tempo descartado reais', async () => {
    const r = await play(() => {
      const QA = window.QA, world = QA.MP.world, fixedDt = 1 / 60;
      QA.reset();
      const perfRef = QA.G.perf;
      const stepsBefore = world.stepnumber;
      const accumulatorBefore = world.accumulator;
      QA.G.tick(0.1);
      const steps = world.stepnumber - stepsBefore;
      const droppedMs = Math.max(0,
        accumulatorBefore + 0.1 - steps * fixedDt - world.accumulator) * 1000;
      return {
        sameObject: perfRef === QA.G.perf,
        actualSteps: steps,
        expectedDroppedMs: droppedMs,
        physicsSteps: QA.G.perf && QA.G.perf.physicsSteps,
        physicsDroppedMs: QA.G.perf && QA.G.perf.physicsDroppedMs,
        simulationCoverage: QA.G.perf && QA.G.perf.simulationCoverage,
        frameMs: QA.G.perf && QA.G.perf.frameMs,
      };
    });
    assert.ok(r.sameObject, 'G.perf deve ser pré-alocado e reutilizado');
    assert.equal(r.physicsSteps, r.actualSteps, 'substeps reportados divergem do World.stepnumber');
    assert.ok(r.actualSteps >= 1 && r.actualSteps <= 3, `substeps inesperados: ${r.actualSteps}`);
    assert.ok(r.expectedDroppedMs > 40, `tick longo não descartou tempo (${r.expectedDroppedMs} ms)`);
    assert.ok(Math.abs(r.physicsDroppedMs - r.expectedDroppedMs) < 0.01,
      `tempo descartado: esperado ${r.expectedDroppedMs}, recebido ${r.physicsDroppedMs}`);
    assert.ok(Math.abs(r.simulationCoverage - (1 - r.expectedDroppedMs / 100)) < 0.001,
      `cobertura de simulação incorreta: ${r.simulationCoverage}`);
    assert.ok(Math.abs(r.frameMs - 100) < 0.001, `frameMs deveria ser 100, recebido ${r.frameMs}`);
  });

  it('dado atraso real de 100 ms, então simulationCoverage também revela o clamp de 50 ms', async () => {
    const r = await play(() => {
      const G = window.QA.G;
      const originalNow = performance.now;
      let fakeNow = originalNow.call(performance);
      performance.now = () => fakeNow;
      try {
        G.tick(0); // sincroniza lastNow com o relógio controlado
        fakeNow += 100;
        G.tick(); // caminho real: aplica o clamp existente de 50 ms
        return { ...G.perf };
      } finally {
        performance.now = originalNow;
      }
    });
    assert.ok(Math.abs(r.frameMs - 100) < 0.001, `frame real deveria ser 100 ms, recebeu ${r.frameMs}`);
    assert.ok(r.physicsDroppedMs < 0.01,
      `Cannon descartou ${r.physicsDroppedMs} ms além do clamp nesta pré-condição`);
    assert.ok(r.simulationCoverage > 0.49 && r.simulationCoverage < 0.51,
      `clamp de 50/100 ms ficou invisível na cobertura: ${r.simulationCoverage}`);
  });

  it('dadas quatro cascatas, então só a próxima é automática e as distantes rodam uma por frame', async () => {
    const r = await play(() => {
      const QA = window.QA, G = QA.G;
      QA.reset();
      QA.tick(120); // estabiliza FOV e elimina uma invalidação pendente
      const masks = [];
      for (let i = 0; i < 4; i++) {
        G.tick(1 / 60);
        masks.push(G.csmDebug.scheduledUpdateMask);
      }
      window.dispatchEvent(new Event('resize'));
      G.tick(1 / 60);
      const resizeMask = G.csmDebug.scheduledUpdateMask;

      G.mouse.aiming = true;
      G.tick(1 / 60);
      const frustumMask = G.csmDebug.scheduledUpdateMask;
      G.mouse.aiming = false;

      const shadowSelect = document.getElementById('setShadow');
      shadowSelect.value = '0';
      shadowSelect.dispatchEvent(new Event('change'));
      shadowSelect.value = '1';
      shadowSelect.dispatchEvent(new Event('change'));
      G.tick(1 / 60);
      const reenabledMask = G.csmDebug.scheduledUpdateMask;

      // O rodízio é seguro em movimento contínuo, mas um teleporte/giro brusco
      // precisa renovar mapa + matriz das quatro cascatas no mesmo render.
      const cinematic = G.state.cinematic;
      G.state.cinematic = true;
      G.camera.position.x += 200;
      G.tick(1 / 60);
      const teleportMask = G.csmDebug.scheduledUpdateMask;
      G.tick(1 / 60);
      const afterTeleportMask = G.csmDebug.scheduledUpdateMask;
      G.camera.rotateY(Math.PI);
      G.tick(1 / 60);
      const turnMask = G.csmDebug.scheduledUpdateMask;
      G.tick(1 / 60);
      const afterTurnMask = G.csmDebug.scheduledUpdateMask;
      G.state.cinematic = cinematic;
      return {
        autoUpdateMask: G.csmDebug.autoUpdateMask,
        masks,
        resizeMask,
        frustumMask,
        reenabledMask,
        teleportMask,
        afterTeleportMask,
        turnMask,
        afterTurnMask,
      };
    });
    assert.equal(r.autoUpdateMask, 0b0001, 'somente a cascata próxima deve atualizar automaticamente');
    for (const mask of r.masks)
      assert.ok([0b0010, 0b0100, 0b1000].includes(mask),
        `frame normal deveria atualizar uma cascata distante, recebeu ${mask.toString(2)}`);
    assert.equal(new Set(r.masks.slice(0, 3)).size, 3, `rodízio não percorreu as três distantes: ${r.masks}`);
    assert.equal(r.masks[3], r.masks[0], `rodízio não reiniciou: ${r.masks}`);
    assert.equal(r.resizeMask, 0b1111, 'resize deve invalidar todas as cascatas');
    assert.equal(r.frustumMask, 0b1111, 'mudança de frustum deve invalidar todas as cascatas');
    assert.equal(r.reenabledMask, 0b1111, 'reativar sombras deve invalidar todas as cascatas');
    assert.equal(r.teleportMask, 0b1111, 'teleporte deve invalidar todas as cascatas');
    assert.ok([0b0010, 0b0100, 0b1000].includes(r.afterTeleportMask),
      `após teleporte, rodízio deveria voltar ao normal: ${r.afterTeleportMask.toString(2)}`);
    assert.equal(r.turnMask, 0b1111, 'giro brusco deve invalidar todas as cascatas');
    assert.ok([0b0010, 0b0100, 0b1000].includes(r.afterTurnMask),
      `após giro, rodízio deveria voltar ao normal: ${r.afterTurnMask.toString(2)}`);
  });

  it('dada a partida iniciada via socket (sem clique), quando o mouse é capturado e o ESC solta, então o jogo PAUSA de verdade', async t => {
    // bug de playtest: partida BR inicia com lockFailed=true e o ESC deixava
    // o jogador num limbo — mouse solto, jogo correndo, sem menu de pausa
    const r = await play(() => {
      const QA = window.QA, MP = QA.MP;
      const mockLock = el => {
        Object.defineProperty(document, 'pointerLockElement',
          { get: () => el, configurable: true });
        document.dispatchEvent(new Event('pointerlockchange'));
      };
      /* MONTAGEM DO CENÁRIO PELO CAMINHO DO JOGO. Este teste escrevia
         `MP.state.paused` cru, e escrita crua é justamente o que o contrato
         do menu proibiu: troca o valor sem tocar no #overlay nem no
         Touch.setPlaying (no celular isso deixa o jogador sem saída, porque
         lá o botão de pausa some junto com `html.playing`). O fallback existe
         só pra este arquivo continuar rodando contra commits anteriores a
         MP.setPaused — a asserção não mudou. */
      const pausar = v => (typeof MP.setPaused === 'function'
        ? MP.setPaused(v) : (MP.state.paused = v));
      // a tela de morte que o caso da morte letal deixou (600 ms de relógio) é o SEGUNDO
      // cenário, posto de propósito: aqui o jogador está vivo e sem ela
      const morte = document.getElementById('deathScreen');
      morte.classList.remove('show');
      pausar(false);
      mockLock(document.body);   // jogador clicou: lock OK (controls usam body)
      const lockou = MP.state.pointerLocked === true;
      mockLock(null);            // apertou ESC: lock caiu
      const pausou = MP.state.paused === true;
      const overlayPausa = !document.getElementById('overlay').classList.contains('hidden');
      // MORTO ONLINE: clicou na tela (o jogo prende o mouse de novo) e apertou ESC
      pausar(false);
      morte.classList.add('show');
      mockLock(document.body);
      const presoMorto = MP.state.pointerLocked === true && morte.classList.contains('show');
      mockLock(null);
      const morto = { preso: presoMorto, pausou: MP.state.paused === true, naTela: morte.classList.contains('show') };
      // limpa: despausa pro resto da suite
      morte.classList.remove('show');
      pausar(false);
      document.getElementById('overlay').classList.add('hidden');
      return { lockou, pausou, overlayPausa, morto };
    });
    assert.ok(r.lockou, 'evento de lock não registrou');
    assert.ok(r.pausou, 'ESC não pausou a partida iniciada via socket');
    assert.ok(r.morto.preso, 'cenário: morto com o mouse preso');
    assert.deepEqual([r.morto.pausou, r.morto.naTela], [true, false], 'morto online, o ESC não abriu o menu');
    assert.ok(r.overlayPausa, 'menu de pausa não apareceu no ESC');
  });

  it('dada uma tecla apertada com a pausa aberta, então ela não vale quando o jogo volta', async t => {
    const r = await play(() => {
      const QA = window.QA, { MP, G } = QA, P = MP.player, I = G.inventory;
      const bate = code => { for (const tipo of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(tipo, { code, bubbles: true })); };
      const conta = () => [I.nades, I.medkits];
      QA.reset(); P.health = 40; I.nades = 3; I.medkits = 2;
      MP.setPaused(true); bate('KeyG'); bate('KeyQ'); MP.setPaused(false); QA.tick(3); const pausa = conta();
      bate('KeyG'); bate('KeyQ'); QA.tick(3); const jogo = conta();
      document.getElementById('overlay').classList.add('hidden'); P.healPool = 0; return { pausa, jogo };
    });
    assert.deepEqual(r.pausa, [3, 2], 'o que se apertou na pausa gastou granada ou kit na volta');
    assert.deepEqual(r.jogo, [2, 1], 'cenário: fora da pausa as teclas valem');
  });

  it('dado o início da partida, então o menu some IMEDIATAMENTE (sem esperar transição de opacity)', async t => {
    // bug de playtest: hitch da geração da partida segurava a transição de
    // 0,6s e o menu NOVO JOGO ficava na tela por cima do jogo
    const r = await play(() => {
      const MP = window.QA.MP;
      const ov = document.getElementById('overlay');
      // estado de menu montado pelo caminho do jogo (ver o teste do ESC acima:
      // escrita crua em state.paused dessincroniza overlay e controles)
      const pausar = v => (typeof MP.setPaused === 'function'
        ? MP.setPaused(v) : (MP.state.paused = v));
      pausar(true);
      ov.classList.remove('hidden');
      ov.style.display = '';
      window.__game.forceStart(); // já started: forceStart não repete
      // caminho real: despausar (matchStart -> setPaused(false))
      window.__BR_debug ? null : null;
      // usa o mesmo caminho do jogo: lock mockado dispara setPaused(false)
      Object.defineProperty(document, 'pointerLockElement',
        { get: () => document.body, configurable: true });
      document.dispatchEvent(new Event('pointerlockchange'));
      const escondidoJa = getComputedStyle(ov).display === 'none';
      Object.defineProperty(document, 'pointerLockElement',
        { get: () => null, configurable: true });
      document.dispatchEvent(new Event('pointerlockchange'));
      const voltouNaPausa = getComputedStyle(ov).display !== 'none';
      pausar(false);
      ov.classList.add('hidden');
      return { escondidoJa, voltouNaPausa };
    });
    assert.ok(r.escondidoJa, 'menu ainda ocupa a tela após despausar (esperando transição)');
    assert.ok(r.voltouNaPausa, 'menu de pausa não volta a aparecer');
  });

  it('dada uma partida em andamento, então NOVO JOGO fica desabilitado (clique não reinicia por cima dela)', async t => {
    /* bug de playtest: clicar em NOVO JOGO antes do lobby BR aparecer
       iniciava jogo solo com pointer lock — jogador preso, só ESC salvava.

       O QUE TRAVA O BOTÃO MUDOU: era "existe multiplayer"; hoje é "existe
       PARTIDA em andamento" — o SOLO passou a valer sempre no menu, porque em
       produção o servidor está sempre no ar e travá-lo por isso deixava um
       botão morto (ver test/solo-com-sala). A proteção que este teste guarda é
       a mesma: com o jogo rodando, o clique não pode começar nada. */
    const r = await play(() => {
      const btn = document.getElementById('btnNew');
      const soloAntes = !!window.__MP_soloOnly;
      btn.click(); // .click() ignora pointer-events: mede o HANDLER, não o CSS
      return {
        temSocket: !!window.__MP.socket,
        emPartida: window.__game.state.started,
        desabilitado: btn.classList.contains('disabled'),
        semClique: getComputedStyle(btn).pointerEvents === 'none',
        soloAntes, soloDepois: !!window.__MP_soloOnly,
        conectado: !!(window.__MP.socket && window.__MP.socket.connected),
      };
    });
    assert.ok(r.temSocket, 'harness sem multiplayer — teste inválido');
    assert.ok(r.emPartida, 'cenário inválido: não havia partida em andamento');
    assert.ok(r.desabilitado, 'NOVO JOGO continua clicável com a partida rodando');
    assert.ok(r.semClique, 'botão desabilitado ainda recebe cliques');
    assert.equal(r.soloDepois, r.soloAntes,
      'o clique em NOVO JOGO trocou a partida em andamento por jogo solo');
    assert.ok(r.conectado,
      'o clique em NOVO JOGO desconectou o jogador no meio da partida');
  });

  it('dado o lobby aparecendo com o mouse capturado, então o pointer lock é solto (dá pra editar sem ESC)', async t => {
    const r = await play(() => {
      const dbg = window.__BR_debug;
      if (!dbg || !dbg.LOBBY) return { semLobby: true };
      window.__e2e_exit = false;
      const orig = document.exitPointerLock;
      document.exitPointerLock = () => { window.__e2e_exit = true; };
      Object.defineProperty(document, 'pointerLockElement',
        { get: () => document.body, configurable: true });
      dbg.LOBBY.show('');
      const soltou = window.__e2e_exit === true;
      dbg.LOBBY.hide();
      document.exitPointerLock = orig;
      Object.defineProperty(document, 'pointerLockElement',
        { get: () => null, configurable: true });
      return { soltou };
    });
    assert.ok(!r.semLobby, 'LOBBY não exposto no __BR_debug');
    assert.ok(r.soltou, 'lobby apareceu sem soltar o pointer lock (jogador preso)');
  });

  it('dada a cidade (asfalto), então a grama não brota lá dentro — e segue normal do lado de fora', async t => {
    const r = await play(() => {
      const G = window.QA.G, MP = window.QA.MP, THREE = MP.THREE;
      const CITY = { x: -340, z: 130 };
      // teleporta pra cidade: o streaming preenche os chunks locais de grama
      // na BORDA da cidade: a grade de grama (raio ~70m) cobre os dois lados
      // da fronteira urbana — dá pra medir dentro E fora no mesmo streaming
      window.QA.reset(CITY.x + 90, CITY.z);
      // streaming reconstrói poucos chunks por frame: esgota a fila
      for (let i = 0; i < 150; i++) G.Grass.update(MP.player.pos, MP.player.pos, 1);
      const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(),
        q = new THREE.Quaternion(), sc = new THREE.Vector3();
      // contrato do citylayout: NÚCLEO (d<GRASS_FADE0) e superfícies urbanas
      // (rua/calçada/praça/footprint) = zero; anel de fade (56..82) volta
      // GRADUALMENTE (parcial é design, não bug); canteiros 'green' têm grama.
      let nucleoAltas = 0, urbanoAltas = 0, dentroTotal = 0, foraAltas = 0, foraTotal = 0;
      MP.scene.traverse(o => {
        if (!o.isInstancedMesh || !o.geometry.attributes.aPhase) return; // só chunks de grama
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m4);
          m4.decompose(pos, q, sc);
          const wx = o.position.x + pos.x, wz = o.position.z + pos.z;
          const d = Math.hypot(wx - CITY.x, wz - CITY.z);
          if (d < 95) {
            dentroTotal++;
            if (sc.y > 0.1) {
              const s = G.surfaceAt(wx, wz);
              if (s.surfaceType === 'street' || s.surfaceType === 'building') urbanoAltas++;
              // núcleo (d<GRASS_FADE0) sem grama — EXCETO canteiros 'green'
              // (vegetationFactor alto = canteiro por design)
              else if (d < 56 && s.vegetationFactor < 0.5) nucleoAltas++;
            }
          } else if (d > 95 && d < 130) { foraTotal++; if (sc.y > 0.1) foraAltas++; }
        }
      });
      return { nucleoAltas, urbanoAltas, dentroTotal, foraAltas, foraTotal };
    });
    assert.ok(r.dentroTotal > 50, `amostra pequena na cidade (${r.dentroTotal})`);
    assert.equal(r.urbanoAltas, 0, `${r.urbanoAltas} lâminas em rua/calçada/praça/prédio`);
    assert.equal(r.nucleoAltas, 0, `${r.nucleoAltas} lâminas no núcleo urbano fora de canteiro`);
    assert.ok(r.foraAltas > 5, `grama de fora sumiu junto (${r.foraAltas}/${r.foraTotal})`);
  });

  it('rede de segurança: nenhum erro de runtime acumulado durante toda a suite', async t => {
    const errs = await play(() => window.__game.errors.map(e => String(e && e.message || e)));
    assert.deepEqual(errs, [], `erros: ${errs.join(' | ')}`);
  });
});
