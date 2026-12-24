/* ================================================================
   MORREU ONLINE E APERTOU ASSISTIR: RESPONDE NA HORA (laudo do revisor 2,
   defeito 8).

   No headset o aperto só fechava o painel: a pessoa ficava parada no lugar da
   morte até o resumo (3,6 s) e a espera dele (4,2 s) acabarem. No monitor e no
   celular nem botão havia ("reiniciando..."). O tempo é o do relógio da página,
   do evento de verdade (mouse e dedo do DevTools, tecla, gatilho do Touch
   emulado) até o olho estar em volta do assistido, sem arma na frente.

   A outra ponta: quem não aperta vê o tombo, o resumo e só então assiste; e o
   servidor recebe UMA morte, no instante dela, nos dois casos.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const PORT = 28100;
const ESTADOS = { PC: 0, SEM_APERTAR: 1, TECLA: 2, CELULAR: 3, VR: 4, PLACAR: 5 };
const NA_HORA_MS = 2000;           // o defeito dá de 6 a 7 s; com a máquina cheia o aperto leva até 0,6 s
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* só leitura, a cada quadro: quando apertou e quando passou a assistir */
function sonda() {
  const MP = window.__MP, T = MP.THREE, D = window.__BR_debug, R = window.__R = { quadros: 0 };
  const visivel = e => !!e && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().height > 0;
  const olho = new T.Vector3();
  R.ler = () => {
    olho.setFromMatrixPosition(MP.camera.matrixWorld);
    const a = window.__MP_remotePlayers.find(p => p.alive && !p.isBoss);
    const titulo = [...document.querySelectorAll('.brTitle')].filter(visivel).map(e => e.textContent).join('|');
    return { t: performance.now(), fase: D.S.phase, dead: MP.player.dead, arma: MP.weaponRoot.visible,
      dist: a ? olho.distanceTo(a.group.position) : -1, longe: a ? MP.player.pos.distanceTo(a.group.position) : -1,
      inclina: MP.camera.rotation.z, morte: visivel(document.getElementById('deathScreen')),
      botao: visivel(document.getElementById('btnAssistir')), pausado: window.__game.state.paused, titulo };
  };
  const apertou = e => { if (e.isTrusted && R.armada && !R.aperto) R.aperto = performance.now(); };
  for (const n of ['pointerdown', 'keydown']) window.addEventListener(n, apertou, true);
  const q = () => {
    const s = R.ler(); R.quadros++;
    if (R.morreu) {
      if (/ELIMINADO/.test(s.titulo) && !R.resumo) R.resumo = s.t;
      if (/FIM DE PARTIDA/.test(s.titulo) && !R.placar) R.placar = s.t;
      if (s.fase === 'SPECT' && !s.dead && !s.arma && s.dist > 0 && s.dist < 9 && !s.morte && !R.assiste) R.assiste = s.t;
    }
    requestAnimationFrame(q);
  };
  requestAnimationFrame(q);
}
async function montar(porta, { vr = false, sozinho = false, ...opts } = {}) {
  const extraEnv = { COUNTDOWN_S: '1', NEXT_IN_S: '300', FLY_TIME: '30' };
  const h = vr ? await bootEmVR(bootGame, { port: porta, extraEnv }) : await bootGame({ port: porta, extraEnv, ...opts });
  let outro = null, dono = null;
  const fim = async () => { if (outro) outro.close(); if (dono) dono.close(); await h.close(); };
  try {
    if (!sozinho) {              // um terceiro vivo: a morte não encerra a partida
      outro = io('http://localhost:' + h.port, { transports: ['websocket'] });
      await new Promise(r => outro.once('init', r)); outro.emit('hello', { nick: 'Terceiro' });
    }
    dono = await startBRMatch(h, { serverPort: h.port, flags: { cidade: false } });
    dono.emit('state', { pos: [60, await h.play(() => window.__MP.heightAt(60, 60)), 60], rotY: 0 });
    const mortes = [], id = await h.play(() => window.__MP_init.id);
    dono.on('playerKilled', d => { if (d.victimId === id) mortes.push(Date.now()); });
    await h.play(sonda);
    /* os ganchos REAIS da morte (o harness os neutraliza) */
    const matar = async () => {
      const em = Date.now();
      await h.play(() => {
        const P = window.__MP.player;
        window.__MP_died = window.__QA_originalDied; window.__MP_respawn = window.__QA_originalRespawn;
        P.invulnUntil = 0; window.__MP.playerDamage(9999, null, { type: 'gas' });
        window.__R.morreu = performance.now(); window.__R.armada = true;
      });
      return em;
    };
    return { h, matar, mortes, fim };
  } catch (e) { await fim(); throw e; }
}
const ler = h => h.play(() => ({ ...window.__R, ...window.__R.ler() }));
const centro = h => h.play(() => { const r = document.getElementById('btnAssistir').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height }; });
const chega = (h, campo, ms) => h.page.waitForFunction(c => !!window.__R[c], { timeout: ms, polling: 50 }, campo).catch(() => {});

/* mede depois do aperto, e espera o relógio do resumo antigo passar */
async function conferir(t, m, em) {
  await chega(m.h, 'assiste', 12000);
  const r = await ler(m.h);
  t.diagnostic(`apertou ${(r.aperto - r.morreu).toFixed(0)} ms depois da morte; assistindo ${(r.assiste - r.aperto).toFixed(0)} ms depois do aperto; ${r.quadros} quadros`);
  assert.ok(r.aperto, 'cenário: o aperto não chegou à página');
  assert.ok(r.assiste - r.aperto < NA_HORA_MS, `só passou a assistir ${(r.assiste - r.aperto).toFixed(0)} ms depois do aperto`);
  await sleep(Math.max(0, em + 9000 - Date.now()));
  const d = await ler(m.h);
  assert.equal(d.resumo, undefined, 'o resumo da morte apareceu por cima de quem já assistia');
  assert.deepEqual([d.fase, d.dead, d.arma, d.pausado, d.morte], ['SPECT', false, false, false, false]);
  assert.equal(m.mortes.length, 1, `o servidor contou ${m.mortes.length} mortes`);
  assert.ok(m.mortes[0] - em < 1500, `o servidor soube ${m.mortes[0] - em} ms depois`);
}
const caso = (nome, porta, opts, fn) => describe(nome, { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let m;
  before(async () => { m = await montar(PORT + porta, opts); });
  after(async () => { if (m) await m.fim(); });
  it('responde na hora', t => fn(t, m));
});

caso('monitor: clique no ASSISTIR, com o mouse preso no jogo', ESTADOS.PC, {}, async (t, m) => {
  const preso = () => m.h.play(() => !!document.pointerLockElement);
  await m.h.page.mouse.click(400, 300);
  await sleep(500);
  assert.equal(await preso(), true, 'cenário: o clique na partida não prendeu o mouse');
  const em = await m.matar();
  await m.h.page.waitForSelector('#btnAssistir', { visible: true, timeout: 5000 });
  await sleep(200);
  const morto = await ler(m.h);
  assert.deepEqual([await preso(), morto.pausado, morto.botao], [false, false, true], 'preso, o mouse não alcança o botão');
  if (process.env.FOTO) await m.h.page.screenshot({ path: `${process.env.FOTO}-pc.png` });
  const p = await centro(m.h);
  assert.ok((await ler(m.h)).longe > 15, 'cenário: morreu ao lado do assistido');
  await m.h.page.mouse.click(p.x, p.y);
  await conferir(t, m, em);
  assert.equal(await preso(), true, 'assistindo sem o mouse: não dá para olhar em volta');
});

caso('monitor: tecla de pular', ESTADOS.TECLA, {}, async (t, m) => {
  const em = await m.matar();
  await m.h.page.waitForSelector('#btnAssistir', { visible: true, timeout: 5000 });
  await m.h.page.keyboard.press('Space');
  await conferir(t, m, em);
});

caso('celular: dedo no ASSISTIR', ESTADOS.CELULAR, { query: '?mobile=1',
  viewport: { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } }, async (t, m) => {
  const cdp = await m.h.page.target().createCDPSession();
  const em = await m.matar();
  await m.h.page.waitForSelector('#btnAssistir', { visible: true, timeout: 5000 });
  const p = await centro(m.h);
  if (process.env.FOTO) await m.h.page.screenshot({ path: `${process.env.FOTO}-cel.png` });
  assert.ok(p.h >= 48, `alvo de ${p.h.toFixed(0)} px`);
  const pt = [{ x: Math.round(p.x), y: Math.round(p.y), id: 1, radiusX: 5, radiusY: 5, force: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
  await sleep(80);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await conferir(t, m, em);
});

caso('headset: gatilho no ASSISTIR A PARTIDA', ESTADOS.VR, { vr: true }, async (t, m) => {
  const em = await m.matar();
  await m.h.page.waitForFunction('window.__game.XRUI.aberto && window.__game.XRUI.modo === "morte"', { timeout: 5000, polling: 50 });
  await m.h.play(async () => {
    const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, c = window.__xrEmulado.controllers.right;
    await A.espera(400);
    const l = G.XRUI.estado().linhas.find(x => x.id === 'assistir'), rig = G.XR.rig;
    rig.updateWorldMatrix(true, false);
    const p = new T.Vector3().setFromMatrixPosition(MP.camera.matrixWorld).add(new T.Vector3(0.2, -0.35, 0));
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, -1), new T.Vector3(...l.centro).sub(p).normalize())
      .premultiply(rig.getWorldQuaternion(new T.Quaternion()).invert());
    rig.worldToLocal(p); c.position.set(p.x, p.y, p.z); c.quaternion.set(q.x, q.y, q.z, q.w);
    await A.espera(300);
    window.__R.aperto = performance.now();
    A.botao('right', 'trigger', 1); await A.espera(120); A.botao('right', 'trigger', 0);
  });
  await conferir(t, m, em);
});

caso('quem não aperta: tombo, resumo e só então assiste', ESTADOS.SEM_APERTAR, {}, async (t, m) => {
  const em = await m.matar();
  await sleep(Math.max(0, em + 2500 - Date.now()));
  const caido = await ler(m.h);
  assert.deepEqual([caido.dead, caido.morte, caido.fase], [true, true, 'PLAY'], 'o tombo foi cortado');
  assert.ok(Math.abs(caido.inclina) > 0.2, `a vista não tombou (${caido.inclina.toFixed(2)} rad)`);
  await chega(m.h, 'assiste', 14000);
  const r = await ler(m.h), resumo = r.resumo - r.morreu, assiste = r.assiste - r.morreu;
  t.diagnostic(`resumo ${resumo.toFixed(0)} ms, assistindo ${assiste.toFixed(0)} ms depois da morte`);
  assert.ok(resumo > 3400 && resumo < 5000, `resumo ${resumo.toFixed(0)} ms depois da morte`);
  assert.ok(assiste - resumo > 4000 && assiste - resumo < 5500, `assistiu ${(assiste - resumo).toFixed(0)} ms depois do resumo`);
  assert.equal(m.mortes.length, 1);
  assert.ok(m.mortes[0] - em < 1500, `o servidor soube ${m.mortes[0] - em} ms depois`);
});

caso('a morte que encerra a partida: o aperto traz o placar', ESTADOS.PLACAR, { sozinho: true }, async (t, m) => {
  await m.matar();
  await m.h.page.waitForSelector('#btnAssistir', { visible: true, timeout: 5000 });
  await m.h.page.waitForFunction('window.__BR_debug.S.phase === "ENDED"', { timeout: 3000, polling: 30 });
  const p = await centro(m.h);
  await m.h.page.mouse.click(p.x, p.y);
  await chega(m.h, 'placar', 6000);
  const r = await ler(m.h);
  t.diagnostic(`placar ${(r.placar - r.aperto).toFixed(0)} ms depois do aperto`);
  assert.ok(r.placar - r.aperto < NA_HORA_MS, `o placar demorou ${(r.placar - r.aperto).toFixed(0)} ms`);
});
