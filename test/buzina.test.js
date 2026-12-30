/* ================================================================
   A BUZINA (js/buzina.js). Ao volante o aperto do tiro buzina.

   O clique é o do mouse DO NAVEGADOR (page.mouse), e no celular o toque é o do
   dedo (Input.dispatchTouchEvent). ÂNCORAS: o som que sai (a corneta
   desenhada pelo motor de áudio do navegador: força e notas), a distância que cada civil
   andou para o lado, e o `playerUpdate` que o outro jogador recebe.
   REINJEÇÕES: sem a chamada no quadro, tudo cai; sem `noCaminho`, quem está
   atrás do carro também corre; sem a posse no servidor, quem está a pé buzina.
   Portas 29885 a 29888.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));

describe('A regra da buzina', () => {
  let B; before(async () => { B = await import('../js/buzina.js'); });
  const carro = { cfg: { engine: 'truck' }, group: { position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } } };
  function toca(passos) {
    const som = [], aviso = { t: -99, pos: {}, dx: 0, dz: 0 }, avisos = new Set();
    const b = B.criarBuzina({ aviso, SFX: { carro: () => ({ buzina: (on, p) => som.push([on, p]) }) } });
    let soou = 0;
    for (let i = 0; i < 180; i++) { const t = i / 60; b.quadro(t, passos(t), carro); if (b.tocando) soou += 1 / 60; if (aviso.t > 0 || (aviso.t === 0 && i === 0)) avisos.add(aviso.t); }
    return { som, soou, avisos: avisos.size };
  }
  it('um toque de um quadro dura o bastante para se ouvir, e segurar toca até soltar', () => {
    const curto = toca(t => t > 0.5 && t < 0.51 + 1 / 120), longo = toca(t => t > 0.5 && t < 2.5);
    assert.ok(curto.soou > 0.28 && curto.soou < 0.36, `o toque curto soou ${curto.soou.toFixed(2)} s`);
    assert.deepEqual(curto.som.map(s => s[0]), [true, false], 'liga e desliga uma vez só');
    assert.equal(curto.som[0][1], 'truck');
    assert.ok(longo.soou > 1.95 && longo.soou < 2.1, `segurando 2 s soou ${longo.soou.toFixed(2)} s`);
    assert.equal(curto.avisos, 1); assert.equal(longo.avisos, 2, 'segurando, avisa de novo a cada segundo');
  });
  it('o caminho é o da frente do carro: nem atrás, nem na outra calçada', () => {
    const b = { pos: { x: 10, z: 5 }, dx: 0, dz: -1 };   // virado para -z
    assert.ok(B.noCaminho(b, 10, -5) && B.noCaminho(b, 13, -8));
    assert.ok(!B.noCaminho(b, 10, 12) && !B.noCaminho(b, 18, -5) && !B.noCaminho(b, 10, -30));
  });
});

describe('Buzina no jogo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h; after(async () => { if (h) await h.close(); });
  it('o clique toca a corneta, quem está na frente sai de lado, quem está atrás fica; a pé o clique não buzina', async () => {
    h = await bootGame({ port: 29885, online: false });
    await h.play(() => window.__game.Car.ready);
    const pronto = await h.play(() => {
      const { G, MP } = window.QA, C = G.Civis, P = MP.player, Car = G.Car;
      MP.renderer.setAnimationLoop(null);
      for (const e of G.Enemies.list) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
      P.invulnUntil = 1e12;
      /* um campo plano e vazio, longe do asfalto: o carro no meio, um civil 11 m à frente e um 11 m atrás */
      const livre = (x, z) => { for (let i = -20; i <= 20; i += 2) for (let l = -8; l <= 8; l += 2) { const a = x + i, b = z + l; if (Math.abs(MP.heightAt(a, b) - MP.heightAt(x, z)) > 0.9 || MP.heightAt(a, b) < G.WATER_LEVEL + 1 || G.obstaclesNear(a, b).some(o => Math.hypot(o.x - a, o.z - b) < (o.r || 1) + 1.5) || G.Structures.walls.some(w => Math.hypot(w.x - a, w.z - b) < (Math.max(w.hx || w.w || 0, w.hz || w.d || 0)) + 3)) return false; } return true; };
      let onde = null;
      for (let r = 60; r < 420 && !onde; r += 12) for (let k = 0; k < 24 && !onde; k++) { const x = Math.cos(k * Math.PI / 12) * r, z = Math.sin(k * Math.PI / 12) * r; if (livre(x, z)) onde = [x, z]; }
      if (!onde) return { nada: 'sem campo' };
      const [x, z] = onde, v = Car.vehicles.find(v => v.cfg.name === 'BUGGY' && !v.destruido), b = v.chassisBody;
      Car.wake(v); b.position.set(x, MP.heightAt(x, z) + 1, z); b.quaternion.set(0, 0, 0, 1); b.velocity.setZero(); b.angularVelocity.setZero();
      window.QA.reset(x, z + 2.6); window.QA.tick(40); G.tryToggleCar(); window.QA.tick(40);
      const vivos = C.list.filter(c => c.alive).slice(0, 2);
      window.B = { v, x: b.position.x, z: b.position.z, vivos, analisa: null };
      window.B.por = () => vivos.forEach((c, i) => { const cx = window.B.x + (i ? -11 : 11), cz = window.B.z + 0.5; c.group.position.set(cx, MP.heightAt(cx, cz), cz); c.estado = 'PARADO'; c.ate = 1e9; c.sentado = 0; });
      return { dirige: G.state.driving, vivos: vivos.length };
    });
    assert.ok(!pronto.nada && pronto.dirige && pronto.vivos === 2, `cenário: ${JSON.stringify(pronto)}`);
    const mede = () => h.play(() => {
      const { G, MP } = window.QA, B = window.B; B.por();
      const de = B.vivos.map(c => c.group.position.clone()); let soou = 0;
      for (let i = 0; i < 90; i++) { window.QA.tick(1); if (G.Buzina.tocando) soou++; }
      void MP;
      return { soou, frente: B.vivos[0].group.position.distanceTo(de[0]), lado: Math.abs(B.vivos[0].group.position.z - de[0].z), tras: B.vivos[1].group.position.distanceTo(de[1]) };
    });
    const calado = await mede();
    assert.ok(calado.soou === 0 && calado.frente < 0.3, `sem buzinar ninguém corre: ${JSON.stringify(calado)}`);
    await h.page.mouse.move(400, 300); await h.page.mouse.down();
    const r = await mede(); await h.page.mouse.up();
    assert.ok(r.soou >= 80, `segurando o clique soou ${r.soou} de 90 quadros`);
    assert.ok(r.lado > 2, `quem estava na frente saiu só ${r.lado.toFixed(2)} m de lado`);
    assert.ok(r.tras < 0.5, `quem estava atrás correu ${r.tras.toFixed(2)} m`);
    /* a corneta de cada carro, desenhada pelo motor de áudio do navegador: força e nota */
    const som = await h.play(async () => {
      const { criarSomCarro, CORNETAS } = await import('/js/somcarro.js'), r = {};
      for (const nome of Object.keys(CORNETAS)) {
        const ctx = new OfflineAudioContext(1, 44100, 44100), c = criarSomCarro({ ctx, saida: ctx.destination, ruido: ctx.createBuffer(1, 100, 44100) });
        c.buzina(true, nome); const d = (await ctx.startRendering()).getChannelData(0).subarray(22050);
        const nota = f => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { a += d[i] * Math.cos(2 * Math.PI * f * i / 44100); b += d[i] * Math.sin(2 * Math.PI * f * i / 44100); } return Math.hypot(a, b) / d.length * 2; };
        r[nome] = { rms: Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length), pico: d.reduce((m, v) => Math.max(m, Math.abs(v)), 0), notas: CORNETAS[nome].map(nota), fora: nota(CORNETAS[nome][0] * 1.12) };
      }
      return r;
    });
    for (const [nome, s] of Object.entries(som)) {
      assert.ok(s.rms > 0.03 && s.pico < 0.5, `${nome}: força ${s.rms.toFixed(3)}, pico ${s.pico.toFixed(3)}`);
      assert.ok(s.notas.every(n => n > 0.02 && n > s.fora * 5), `${nome}: ${JSON.stringify(s)}`);
    }
    /* a pé, o mesmo clique é tiro */
    await h.play(() => { window.QA.tick(40); window.__game.tryToggleCar(); window.QA.tick(30); });
    await h.page.mouse.down(); const ape = await mede(); await h.page.mouse.up();
    assert.equal(ape.soou, 0, 'buzinou a pé');
    await h.close(); h = null;
  });

  it('no celular o botão vira BUZINA ao volante, e o dedo nele toca', async () => {
    h = await bootGame({ port: 29886, online: false, query: '?mobile=1', viewport: { width: 915, height: 412, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true } });
    await h.play(() => window.__game.Car.ready);
    const ver = () => h.play(() => { const b = document.querySelector('.tcBtn[data-act="fire"]'), r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, area: r.width * r.height, ve: getComputedStyle(b).visibility, txt: getComputedStyle(b, '::after').content, nome: b.getAttribute('aria-label') }; });
    const ape = await ver(); assert.ok(!/BUZINA/.test(ape.txt) && ape.nome === 'Atirar', JSON.stringify(ape));
    await h.play(() => { const { G } = window.QA; G.teleportToCar(); window.QA.tick(4); G.tryToggleCar(); window.QA.tick(60); });
    await sleep(300);
    const v = await ver(); assert.ok(v.ve === 'visible' && /BUZINA/.test(v.txt) && v.nome === 'Buzinar' && v.area > 900, JSON.stringify(v));
    const cdp = await h.page.createCDPSession();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: v.x, y: v.y, id: 1 }] });
    const on = await h.play(() => { window.QA.tick(3); return window.__game.Buzina.tocando; });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const off = await h.play(() => { window.QA.tick(40); return window.__game.Buzina.tocando; });
    assert.deepEqual([on, off], [true, false]);
    await h.close(); h = null;
  });

  it('no headset o botão de recarregar buzina, e o gatilho direito, que acelera, não', async () => {
    const { bootEmVR } = require('./helpers/iwer');
    h = await bootEmVR(bootGame, { port: 29888, online: false });
    await h.play(() => window.__game.Car.ready);
    await h.play(() => { const { G } = window.QA; G.teleportToCar(); G.tryToggleCar(); });
    await sleep(1500);
    const conta = (mao, botao) => h.play(async (mao, botao) => {
      const G = window.__game, esperar = ms => new Promise(r => setTimeout(r, ms)), le = async ms => { let n = 0, s = 0; for (const f = performance.now() + ms; performance.now() < f;) { n++; if (G.Buzina.tocando) s++; await esperar(20); } return s / n; };
      window.__A.botao(mao, botao, 1); await esperar(150); const segura = await le(1200);
      window.__A.solta(); await esperar(600); return { segura, solto: await le(300), dirige: G.state.driving, vr: window.__MP.renderer.xr.isPresenting };
    }, mao, botao);
    const y = await conta('left', 'y-button'), gat = await conta('right', 'trigger');
    assert.ok(y.vr && y.dirige && gat.dirige, `cenário: ${JSON.stringify([y, gat])}`);
    assert.ok(y.segura > 0.95 && y.solto === 0, `segurando o botão soou ${(y.segura * 100).toFixed(0)} % do tempo, e solto ${(y.solto * 100).toFixed(0)} %`);
    assert.equal(gat.segura, 0, 'o acelerador buzinou');
    await h.close(); h = null;
  });

  it('online, os outros ouvem quem dirige; de quem está a pé o servidor não repassa', async () => {
    h = await bootGame({ port: 29887, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300', FLY_TIME: '40' } });
    const host = await startBRMatch(h, { serverPort: h.port });
    try {
      await h.play(() => window.__game.Car.ready);
      const eu = await h.play(() => window.__MP.socket.id), vistos = [];
      host.on('playerUpdate', d => { if (d.id === eu) vistos.push(d); });
      /* a pé, mentindo no pacote */
      await h.play(() => { const s = window.__MP.socket, P = window.__MP.player.pos; for (let i = 0; i < 5; i++) s.emit('state', { pos: [P.x, P.y, P.z], rotY: 0, car: 0, heli: false, buz: 1, heldWeapon: 'FUZIL' }); });
      await sleep(400);
      assert.ok(vistos.length > 0 && vistos.every(d => !d.buz), 'repassou a buzina de quem está a pé');
      /* e o outro lado: quem chega dirigindo e buzinando toca aqui, no lugar do carro */
      const tocou = await h.play(id => {
        const M = window.__MP, G = window.__game, v = G.Car.vehicles[1], p = v.group.position, ouvi = [], velho = M.SFX.buzinaRemota;
        M.SFX.buzinaRemota = (quem, pos, perfil) => { ouvi.push([quem, Math.hypot(pos.x - p.x, pos.z - p.z), perfil]); };
        const pac = buz => ({ id, pos: [p.x, p.y, p.z], rotY: 0, car: 1, heli: false, ship: false, fall: false, heldWeapon: 'FUZIL', crouch: 0, buz });
        const recebe = d => M.socket.listeners('playerUpdate').forEach(f => f(d));
        return new Promise(ok => { recebe(pac(undefined)); setTimeout(() => { const antes = ouvi.length; recebe(pac(1)); setTimeout(() => { M.SFX.buzinaRemota = velho; ok({ antes, ouvi: ouvi.length, ex: ouvi[0], perfil: v.cfg.engine }); }, 200); }, 200); });
      }, host.id);
      assert.ok(tocou.antes === 0 && tocou.ouvi > 0, JSON.stringify(tocou));
      assert.equal(tocou.ex[2], tocou.perfil); assert.ok(tocou.ex[1] < 6, `tocou a ${tocou.ex[1]} m do carro`);
    } finally { host.close(); }
  });
});
