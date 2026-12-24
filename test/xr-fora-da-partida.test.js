/* ================================================================
   QA — O QUE O HEADSET MOSTRA QUANDO NÃO SE ESTÁ JOGANDO (IWER): a nave, a
   morte e a pausa. Laudo do revisor, itens 9 e 12.

     · na nave o pulso dizia "0 VIVOS" e a contagem do salto ficava parada no
       primeiro número;
     · quem morria com a cabeça virada 130° assistia de costas para o assistido;
     · na pausa do solo não havia como sair do VR sem largar a partida.

   Âncoras: o DOM do monitor (a contagem), o `roster` do servidor (os vivos) e
   o ângulo entre a cabeça e o boneco assistido, em mundo. `FOTO=<prefixo>`
   grava o que o headset vê.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const PORT = 27983;
const foto = async (h, nome) => { if (process.env.FOTO) await h.page.screenshot({ path: `${process.env.FOTO}-${nome}.png` }); };
/* guarda o último texto que cada canvas pintou, letra por letra como saiu */
const escuta = () => {
  const f = CanvasRenderingContext2D.prototype.fillText;
  window.__txt = [];
  CanvasRenderingContext2D.prototype.fillText = function (t, ...r) { window.__txt.push(String(t)); if (window.__txt.length > 3000) window.__txt.splice(0, 1500); return f.call(this, t, ...r); };
};

describe('na nave', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, bot, roster;
  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT, emJogo: false, initScripts: [escuta], extraEnv: { COUNTDOWN_S: '1', FLY_TIME: '60' } });
    await h.page.waitForFunction('window.__MP.socket&&window.__MP.socket.connected&&window.__BR_debug', { timeout: 20000 });
    bot = io('http://localhost:' + h.port, { transports: ['websocket'] });
    bot.on('roster', d => { roster = d; });
    await new Promise(r => bot.once('init', r)); bot.emit('hello', { nick: 'Zeca' });
    await new Promise((r, j) => bot.timeout(4000).emit('claimHost', { code: 'QUEDALIVRE' }, (e, d) => (e || !d.ok ? j(new Error('host')) : r())));
    bot.emit('requestStart');
    await h.page.waitForFunction('window.__BR_debug.S.phase==="SHIP"', { timeout: 30000 });
    await h.play(() => window.__A.espera(1500));
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('a contagem do salto anda na vista, junto com a do monitor', async t => {
    const r = await h.play(async () => {
      const out = [];
      for (let i = 0; i < 4; i++) {
        const a = window.__game.XRHud.estado().aviso;
        out.push([a && a.visivel ? a.texto : '', document.getElementById('brHint').textContent]);
        await window.__A.espera(1500);
      }
      return out;
    });
    await foto(h, 'nave');
    t.diagnostic(JSON.stringify(r));
    const n = s => +(/auto em (\d+)s/.exec(s) || [0, NaN])[1];
    for (const [vr, dom] of r) assert.ok(Math.abs(n(vr) - n(dom)) <= 1, `no headset "${vr}", no monitor "${dom}"`);
    assert.ok(n(r[0][0]) - n(r[3][0]) >= 3, `a contagem ficou parada: ${r.map(x => x[0]).join(' / ')}`);
    assert.match(r[0][0], /A pra pular/);
  });

  it('o pulso diz quantos estão vivos de verdade', async () => {
    const txt = await h.play(async () => {
      const T = window.__MP.THREE, d = window.__xrEmulado, q = new T.Quaternion().setFromEuler(new T.Euler(-0.5, 0, 0));
      d.quaternion.set(q.x, q.y, q.z, q.w); window.__txt.length = 0;
      d.controllers.left.position.set(d.position.x - 0.05, d.position.y - 0.25, d.position.z - 0.35);
      await window.__A.espera(1200);
      return window.__txt.filter(s => /VIVOS/.test(s));
    });
    await foto(h, 'nave-pulso');
    const vivos = roster.players.filter(p => p.alive).length;
    assert.ok(vivos >= 2, `cenário: ${vivos} vivos no servidor`);
    assert.equal(txt.at(-1), `${vivos} VIVOS`, `pintou ${[...new Set(txt)]}`);
  });
});

describe('assistir depois de morrer', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, dono;
  before(async () => {
    h = await bootEmVR(bootGame, { port: PORT + 1, extraEnv: { FLY_TIME: '30' } });
    dono = await startBRMatch(h, { serverPort: h.port, flags: { cidade: false } });
    /* em pé no chão, para a foto mostrar o boneco */
    dono.emit('state', { pos: [60, await h.play(() => window.__MP.heightAt(60, 60)), 60], rotY: 0 });
    await h.play(() => {
      const T = window.__MP.THREE, d = window.__xrEmulado, MP = window.__MP;
      window.__V = {
        async cabeca(graus) { const q = new T.Quaternion().setFromEuler(new T.Euler(0, graus * Math.PI / 180, 0)); d.quaternion.set(q.x, q.y, q.z, q.w); await window.__A.espera(500); },
        /* ângulo no plano entre a frente da cabeça e o assistido, e onde está o olho */
        ver() {
          const olho = new T.Vector3().setFromMatrixPosition(MP.camera.matrixWorld);
          const f = new T.Vector3(0, 0, -1).transformDirection(MP.camera.matrixWorld);
          const a = window.__MP_remotePlayers.find(p => p.alive && !p.isBoss), v = a.group.position.clone().sub(olho);
          f.y = v.y = 0;
          return { graus: f.angleTo(v) * 180 / Math.PI, dist: v.length(), olho: olho.toArray(), fase: window.__BR_debug.S.phase };
        },
      };
    });
  });
  after(async () => { if (dono) dono.close(); if (h) await h.close(); });

  it('quem morreu virado para trás assiste de frente; girar a cabeça depois não move o mundo', async t => {
    const r = await h.play(async () => {
      const V = window.__V, o = {};
      await V.cabeca(130); window.__BR_debug.spect(); await window.__A.espera(900);
      o.entrou = V.ver();
      await V.cabeca(60); o.olhouLado = V.ver();
      await V.cabeca(130); o.voltou = V.ver();
      return o;
    });
    await foto(h, 'assistir');
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.entrou.fase, 'SPECT');
    assert.ok(r.entrou.graus < 10, `o assistido ficou a ${r.entrou.graus.toFixed(0)}° da frente de quem assiste`);
    assert.ok(Math.abs(r.entrou.dist - 5.5) < 0.8, `a ${r.entrou.dist.toFixed(1)} m`);
    const moveu = Math.hypot(...r.olhouLado.olho.map((v, i) => v - r.entrou.olho[i]));
    assert.ok(Math.abs(r.olhouLado.graus - 70) < 12, `cenário: a cabeça não girou (${r.olhouLado.graus.toFixed(0)}°)`);
    assert.ok(moveu < 0.15, `girar a cabeça 70° arrastou a vista ${moveu.toFixed(2)} m`);
  });

  it('o botão de trocar traz o assistido para a frente da cabeça, mesmo sendo o único', async () => {
    const r = await h.play(async () => {
      const V = window.__V, A = window.__A;
      await V.cabeca(-40);
      A.botao('right', 'a-button', 1); await A.espera(120); A.botao('right', 'a-button', 0); await A.espera(600);
      return V.ver();
    });
    assert.ok(r.graus < 10, `depois da troca o assistido ficou a ${r.graus.toFixed(0)}° da frente`);
  });
});

describe('pausa do solo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  it('SAIR DO VR deixa a partida pausada na página; voltar ao VR abre a pausa, e RETOMAR solta o jogo', async () => {
    const h = await bootEmVR(bootGame, { port: PORT + 2 });
    try {
      const r = await h.play(async () => {
        const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, d = window.__xrEmulado;
        const tocar = async (q, id) => { A.botao(q, id, 1); await A.espera(150); A.botao(q, id, 0); await A.espera(300); };
        await A.espera(900); await tocar('right', 'thumbstick'); await A.espera(500);
        const ids = G.XRUI.estado().linhas.map(l => l.id), l = G.XRUI.estado().linhas.find(x => x.id === 'sairVR');
        if (!l) return { ids };
        const rig = G.XR.rig, c = d.controllers.right; rig.updateWorldMatrix(true, false);
        const p = new T.Vector3().setFromMatrixPosition(MP.camera.matrixWorld).add(new T.Vector3(0.2, -0.35, 0));
        const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, -1), new T.Vector3(...l.centro).sub(p).normalize()).premultiply(rig.getWorldQuaternion(new T.Quaternion()).invert());
        rig.worldToLocal(p); c.position.set(p.x, p.y, p.z); c.quaternion.set(q.x, q.y, q.z, q.w);
        await A.espera(300);
        return { ids };
      });
      await foto(h, 'pausa-solo');
      assert.ok(r.ids.includes('sairVR'), `linhas da pausa: ${r.ids}`);
      const s = await h.play(async () => {
        window.__A.botao('right', 'trigger', 1); await window.__A.espera(150); window.__A.botao('right', 'trigger', 0);
        for (let i = 0; i < 60 && window.__game.XR.presenting; i++) await new Promise(res => setTimeout(res, 50));
        await new Promise(res => setTimeout(res, 500));
        const G = window.__game, o = document.getElementById('overlay');
        return { vr: G.XR.presenting, comecou: G.state.started, pausado: G.state.paused, menu: getComputedStyle(o).display };
      });
      assert.deepEqual(s, { vr: false, comecou: true, pausado: true, menu: 'flex' });
      // a volta: antes, mundo congelado sem painel (0 m andados, 0 tiros)
      await h.page.click('#btnVR');
      await h.page.waitForFunction('window.__game.XR.presenting === true', { timeout: 60000, polling: 100 });
      const v = await h.play(async () => {
        const G = window.__game, MP = window.__MP, A = window.__A, tocar = async (q, id) => { A.botao(q, id, 1); await A.espera(150); A.botao(q, id, 0); await A.espera(400); };
        await A.espera(1500);
        const o = { aberto: G.XRUI.aberto, modo: G.XRUI.modo };
        await tocar('right', 'thumbstick');
        o.fechou = !G.XRUI.aberto; o.pausado = G.state.paused;
        const de = MP.player.pos.clone();
        A.stick('left', 0, -1); await A.espera(1500); A.solta();
        o.andou = Math.hypot(MP.player.pos.x - de.x, MP.player.pos.z - de.z);
        return o;
      });
      assert.ok(v.aberto && v.modo === 'pausa', `voltou ao VR pausado e sem painel: ${JSON.stringify(v)}`);
      assert.ok(v.fechou && !v.pausado, `retomar não soltou o jogo: ${JSON.stringify(v)}`);
      assert.ok(v.andou > 0.8, `andou ${v.andou.toFixed(2)} m depois de retomar`);
    } finally { await h.close(); }
  });
});
