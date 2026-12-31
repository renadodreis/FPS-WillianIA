/* ================================================================
   A FACA E A TECLA DE USAR, na partida.

   Medido antes: a faca acertava quem estava atrás de uma parede de 26 cm (os
   2,6 m de alcance não perguntavam pelo sólido), no monitor e no headset; e o
   botão de usar, com um baú e um carro ao alcance, abria o baú E entrava no carro.

   ÂNCORAS: o dano que o alvo levou; o pedido `openChest` que saiu pelo socket e
   `driving`. A parede é uma caixa na mesma lista que segura o tiro.  Porta 28205.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');
const { instalarMaos } = require('./helpers/maosxr.js');

const FACA = 5;

describe('faca e botão de usar na partida (sessão imersiva)', { skip: !CHROME && 'Chrome não encontrado', timeout: 400000 }, () => {
  let h, bot;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 28205, extraEnv: { COUNTDOWN_S: '1' } });
    bot = await startBRMatch(h, { flags: { cidade: false } });
    await h.play(instalarMaos);
    await h.play(async FACA => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, V = window.__V, W = G.Structures.walls;
      await G.Car.ready;
      const alvo = V.alvo = { alive: true, enabled: true, combate: true, levou: 0, golpes: 0, c: new T.Vector3(), group: { position: new T.Vector3() },
        hitSpheres() { return [{ c: this.c, r: 0.35, part: 'body' }]; }, pos() { return this.c; },
        damage(d) { this.levou += d; this.golpes++; return false; } };
      G.extraTargets.push(alvo);
      let minha = null;
      V.parede = (z0, z1, y1 = 2) => {
        if (minha) W.splice(W.indexOf(minha), 1);
        const c = V.cabeca(); minha = z0 === null ? null : { x0: c.x - 3, x1: c.x + 3, y0: c.y - 2, y1: c.y + y1, z0: c.z - z1, z1: c.z - z0 };
        if (minha) W.push(minha); G.Structures.invalidateWallCache();
      };
      /* o alvo a `d` m do punho, na direção da lâmina desenhada */
      V.porAlvo = d => { alvo.c.copy(V.mundo('right')).addScaledVector(new T.Vector3(...G.direcaoDoCano()), d); alvo.group.position.copy(alvo.c); alvo.levou = alvo.golpes = 0; };
      V.sumir = () => { alvo.c.set(0, -500, 0); alvo.group.position.copy(alvo.c); };
      const P = MP.player; P.pos.set(40, G.groundAt(40, 34, 999), 34); P.vel.set(0, 0, 0);
      await V.descanso(); await V.arma(FACA);
      V.pedidos = [];
      const emit = MP.socket.emit;
      const olha = function (ev) { if (ev === 'openChest') V.pedidos.push(arguments[1]); return emit.apply(this, arguments); };
      MP.socket.emit = olha;
      /* aperta o X e diz se, em ALGUM quadro, o jogador esteve no volante: o
         servidor devolve quem entra num carro que o teste mudou de lugar */
      V.usar = async () => {
        let entrou = false; const ver = setInterval(() => { entrou = entrou || G.state.driving; }, 4);
        window.__A.botao('left', 'x-button', 1); await V.esp(160); window.__A.botao('left', 'x-button', 0); await V.esp(700);
        clearInterval(ver); return entrou;
      };
    }, FACA);
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('a faca não acerta quem está atrás da parede; sem parede, e por cima de mureta baixa, acerta', async () => {
    const r = await h.play(async () => {
      const V = window.__V, out = {};
      const corta = async () => { window.__A.botao('right', 'trigger', 1); await V.esp(140); window.__A.botao('right', 'trigger', 0); await V.esp(560); return V.alvo.golpes; };
      V.parede(null); V.porAlvo(1.2); out.livre = await corta();
      V.parede(0.75, 1.01); V.porAlvo(1.2); out.parede = await corta();
      V.parede(0.75, 1.01, -0.75); V.porAlvo(1.2); out.mureta = await corta();
      /* a regra crua, como o monitor a chama: do olho, para a frente */
      const G = window.__game, T = window.__MP.THREE, o = V.cabeca(), d = new T.Vector3(0, 0, -1);
      const crua = () => { V.alvo.c.copy(o).addScaledVector(d, 1.6); V.alvo.group.position.copy(V.alvo.c); V.alvo.golpes = 0; window.__BR_melee(o.clone(), d.clone(), 34); return V.alvo.golpes; };
      V.parede(0.75, 1.01); out.monitorParede = crua(); V.parede(null); out.monitorLivre = crua();
      /* o braço inteiro do outro lado */
      V.parede(0.18, 0.3); V.porAlvo(0.8); out.bracoDentro = await corta(); V.parede(null); void G;
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.livre === 1 && r.monitorLivre === 1, 'sem parede a faca não acertou: nada exercitado');
    assert.equal(r.parede, 0, 'a faca do headset acertou através da parede');
    assert.equal(r.monitorParede, 0, 'a faca do monitor acertou através da parede');
    assert.equal(r.bracoDentro, 0, 'com a mão enfiada na parede a faca acertou do outro lado');
    assert.equal(r.mureta, 1, 'a mureta abaixo da lâmina parou o golpe');
  });

  it('a faca corta com o BRAÇO: gesto rápido golpeia uma vez; devagar, ou correndo com a mão parada, não', async () => {
    const r = await h.play(async () => {
      const V = window.__V, A = window.__A, out = {};
      const varre = async (n, ms) => { await V.levar('right', [0.5, -0.3, -0.35], 20, 30); await V.esp(700); V.porAlvo(1.2); V.alvo.c.x -= 0.42; V.alvo.group.position.copy(V.alvo.c);
        await V.levar('right', [0.02, -0.3, -0.35], n, ms); await V.esp(500); return V.alvo.golpes; };
      out.rapido = await varre(4, 32);
      out.deNovo = await varre(4, 32);
      out.devagar = await varre(30, 40);
      let golpes = 0; const g = window.__MP.SFX.melee; window.__MP.SFX.melee = (...a) => { golpes++; return g(...a); };
      V.sumir(); A.stick('left', 0, -1); A.botao('left', 'thumbstick', 1); await V.esp(150); A.botao('left', 'thumbstick', 0); await V.esp(1200);
      A.stick('right', 1, 0); await V.esp(500); A.solta(); await V.esp(200);
      out.correndo = golpes; window.__MP.SFX.melee = g;
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.equal(r.rapido, 1, `gesto rápido: ${r.rapido} golpes`);
    assert.equal(r.deNovo, 1, 'o segundo gesto não golpeou (não rearmou)');
    assert.equal(r.devagar, 0, 'mover a mão devagar golpeou');
    assert.equal(r.correndo, 0, 'correr e girar golpearam sozinhos');
  });

  it('botão de usar com baú E carro ao alcance: abre o baú; o aperto seguinte entra; dirigindo, só sai', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, MP = window.__MP, P = MP.player, out = {};
      await V.descanso(); V.sumir();
      const perto = window.__BR_debug.crates.filter(c => !c.opened).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z));
      const carro = G.Car.vehicles.find(v => v.cfg.name === 'BUGGY'), casa = carro.group.position.clone();
      const porCarro = (x, z) => { const b = carro.chassisBody; b.position.set(x, G.groundAt(x, z, 999) + 1.3, z); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.quaternion.set(0, 0, 0, 1); b.wakeUp(); };
      const junto = async c => {
        P.pos.set(c.x + 1.3, G.groundAt(c.x + 1.3, c.z, 999), c.z); P.vel.set(0, 0, 0);
        porCarro(c.x + 3.9, c.z);
        await V.esp(1100);
      };
      const e = entrou => ({ pedidos: V.pedidos.length, entrou, dirigindo: G.state.driving, abriu: perto[0].opened });
      await junto(perto[0]); out.dCarro = +G.Car.nearest(P.pos).d.toFixed(2); out.bau = window.__BR_bauPerto;
      out.b = e(await V.usar()); out.c = e(await V.usar());
      /* dirigindo, com outro baú fechado ao alcance: o aperto é só de sair */
      if (G.state.driving) { G.tryToggleCar(); await V.esp(300); }
      porCarro(casa.x, casa.z); P.pos.set(casa.x, G.groundAt(casa.x, casa.z + 2, 999), casa.z + 2); P.vel.set(0, 0, 0); await V.esp(1500);
      G.tryToggleCar(); await V.esp(200); out.volante = G.state.driving;
      const c2 = perto[1], n = V.pedidos.length; porCarro(c2.x + 1.6, c2.z); await V.esp(200);
      out.dBau2 = +Math.hypot(P.pos.x - c2.x, P.pos.z - c2.z).toFixed(2); out.aindaDirige = G.state.driving; await V.usar(); out.d = { dirigindo: G.state.driving, pedidos: V.pedidos.length - n };
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.dCarro < 4.5 && r.bau, `cenário: carro a ${r.dCarro} m, baú ao alcance: ${r.bau}`);
    assert.equal(r.b.pedidos, 1, 'o aperto não abriu o baú');
    assert.equal(r.b.entrou, false, 'o mesmo aperto abriu o baú E entrou no carro');
    assert.equal(r.c.entrou, true, 'com o baú aberto, o aperto seguinte tinha de entrar no carro');
    assert.ok(r.aindaDirige && r.dBau2 < 2.4, `cenário: dirigindo ${r.aindaDirige}, baú a ${r.dBau2} m`);
    assert.deepEqual([r.d.dirigindo, r.d.pedidos], [false, 0], 'sair do carro também abriu o baú');
  });

  it('agachado, com o quadril encostado no baú: o kit cura e o baú fica fechado', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, MP = window.__MP, T = MP.THREE, P = MP.player, dev = window.__xrEmulado;
      if (G.state.driving) { G.tryToggleCar(); await V.esp(300); }
      await V.descanso(); const mod = await import('/js/xr/xrweapon.js');
      const c = window.__BR_debug.crates.filter(x => !x.opened).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z))[0];
      /* o buggy do caso anterior ficou a 1,6 m deste baú: o corpo nascia dentro dele e
         era cuspido para o outro lado, com a mão a 0,9 m da tampa */
      for (const v of G.Car.vehicles) { const b = v.chassisBody; if (Math.hypot(b.position.x - c.x, b.position.z - c.z) < 8) { b.position.x += 30; b.position.y = G.groundAt(b.position.x, b.position.z, 999) + 1.3; b.velocity.set(0, 0, 0); b.wakeUp(); } }
      await V.esp(200);
      G.XR.giro.yaw = 0; P.pos.set(c.x + 0.72, G.groundAt(c.x + 0.72, c.z, 999), c.z); P.vel.set(0, 0, 0); dev.position.set(0, 0.98, 0); await V.esp(500);
      G.inventory.medkits = 2; P.health = 40; P.healPool = 0; P.lastDamageT = G.state.gameTime;
      const alvo = () => new T.Vector3().fromArray(mod.QUADRIL_OFF).applyAxisAngle(new T.Vector3(0, 1, 0), G.yawDaVista()).add(V.cabeca());
      /* a mão fica no quadril; quem se acerta é o corpo, até ela encostar na tampa
         (o baú assenta no terreno: a altura muda de um para outro) */
      for (let i = 0; i < 14; i++) {
        V.por('left', alvo()); await V.esp(60);
        const f = c.g.position.clone().sub(V.mundo('left')), plano = Math.hypot(f.x, f.z), k = Math.max(0, plano - 0.3) / (plano || 1);
        dev.position.y = Math.min(1.4, Math.max(0.75, dev.position.y + f.y + 0.2)); P.pos.x += f.x * k; P.pos.z += f.z * k;
      }
      V.por('left', alvo()); await V.esp(60);
      const casca = V.mundo('left').distanceTo(c.g.position), n = V.pedidos.length;
      V.grip(1); await V.esp(600); V.grip(0); await V.esp(200);
      return { casca: +casca.toFixed(2), kits: G.inventory.medkits, abriu: V.pedidos.length - n };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.casca < 0.525, `a mão ficou a ${r.casca} m do baú: nada exercitado`);
    assert.deepEqual([r.kits, r.abriu], [1, 0], 'o aperto no quadril usou o kit e abriu o baú');
  });

  /* o servidor só entrega o baú a quem o vê (test/bau-ve): do outro lado da parede o letreiro aceso chamava para um
     aperto que não fazia nada. Régua: atrás da parede é onde NENHUMA de 315 retas, do corpo inteiro ao baú inteiro, passa */
  it('pela parede o letreiro do baú não acende; do lado de onde se vê, acende e o aperto pede', async () => {
    const r = await h.play(async () => {
      const V = window.__V, G = window.__game, P = window.__MP.player, S = G.Structures; if (G.state.driving) { G.tryToggleCar(); await V.esp(300); }
      await V.descanso(); G.XR.giro.yaw = 0; window.__xrEmulado.position.set(0, 1.62, 0);
      const passam = (x, y, z, c) => { const L = Math.hypot(c.x - x, c.z - z), ux = -(c.z - z) / L, uz = (c.x - x) / L; let n = 0;
        for (const s of [-0.4, -0.27, -0.13, 0, 0.13, 0.27, 0.4]) for (const a of [0.3, 0.8, 1.3, 1.55, 1.7]) for (const w of [-0.45, 0, 0.45]) for (const q of [0.2, 0.45, 0.7])
          if (!S.segBlocked({ x: x + ux * s, y: y + a, z: z + uz * s }, { x: c.x + ux * w, y: c.g.position.y + q, z: c.z + uz * w })) n++;
        return n; };
      const achar = visto => { for (const c of window.__BR_debug.crates) if (!c.opened) for (let i = 0; i < 24; i++) for (const d of [1.7, 2, 2.2]) {
        const a = i / 24 * 2 * Math.PI, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, y = G.groundAt(x, z, c.g.position.y + 0.5);
        if (Math.abs(y - c.g.position.y) < 0.6 && (visto ? passam(x, y, z, c) > 250 : passam(x, y, z, c) === 0) && !S.walls.some(w => !w.noCollide && x > w.x0 - 0.45 && x < w.x1 + 0.45 && z > w.z0 - 0.45 && z < w.z1 + 0.45 && y + 1.7 > w.y0 && y + 0.3 < w.y1)) return { c, x, y, z };
      } return null; };
      const out = {};
      for (const [nome, visto] of [['parede', false], ['vista', true]]) {
        const q = achar(visto); if (!q) { out[nome] = null; continue; }
        for (let i = 0; i < 8; i++) { P.pos.set(q.x, q.y, q.z); P.vel.set(0, 0, 0); V.por('right', new (window.__MP.THREE.Vector3)(q.c.x, q.c.g.position.y + 0.3, q.c.z)); await V.esp(60); }
        const e = G.XRInterage.estado(), n = V.pedidos.length; await V.usar();
        out[nome] = { baus: q.c.key, d: +Math.hypot(P.pos.x - q.c.x, P.pos.z - q.c.z).toFixed(2), alvo: e.alvo && [e.alvo.id, e.alvo.acionavel], pediu: V.pedidos.length - n };
      }
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.parede && r.vista && r.parede.d < 2.4 && r.vista.d < 2.4, 'cenário: sem baú dos dois lados de uma parede');
    assert.deepEqual(r.vista.alvo, ['bauBR', true]); assert.ok(r.vista.pediu >= 1, 'de onde se vê, o aperto não pediu o baú');
    assert.ok(!r.parede.alvo || r.parede.alvo[0] !== 'bauBR' || !r.parede.alvo[1], 'o letreiro acendeu do outro lado da parede');
    assert.equal(r.parede.pediu, 0);
  });

  /* cada baú são dois comandos por olho (js/bausdapartida.js); com os 260 m do monitor, os do meio do caminho seguiam no desenho */
  it('no headset, baú a mais de 120 m não entra no desenho', async () => {
    const r = await h.play(async () => { await window.__V.esp(1200); const P = window.__MP.player.pos; return window.__BR_debug.crates.map(c => [Math.round(Math.hypot(c.x - P.x, c.z - P.z)), c.g.visible]); });
    const meio = r.filter(([d]) => d > 125 && d < 255), perto = r.filter(([d]) => d < 115); console.log(`      ${meio.length} baús entre 125 e 255 m, ${meio.filter(q => q[1]).length} desenhados; ${perto.length} mais perto`);
    assert.ok(meio.length > 3 && perto.length, 'cenário: nenhum baú a meia distância'); assert.deepEqual(meio.filter(q => q[1]), []); assert.ok(perto.every(q => q[1]), 'baú perto fora do desenho');
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
