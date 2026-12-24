/* ================================================================
   QA — A NOITE SE VÊ, e continua noite (js/luar.js, js/env.js).

   O defeito: de noite o chão media de 1 a 3 em 255 e a arma sumia na mão. A
   régua é o PIXEL do quadro desenhado pelo jogo, no monitor (com o pós) e no
   headset emulado (sem ele), no mesmo lugar e na mesma hora.

   O que se cobra: o chão ao luar tem brilho para andar, longe do brilho do
   dia; gente a 30 m se destaca do fundo; quem está agachado no mato NÃO se
   destaca mais que de dia (a noite não pode virar delação); e anoitecer não
   muda a contagem de luzes nem compila shader.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

const FLAGS = { golem: false, ciclo: 'dia', cidade: false, animais: false, alien: false };
const ENV = { COUNTDOWN_S: '1', NEXT_IN_S: '900', GAS_DEFAULT: 'off' };

describe('luar: a troca do sol pela lua', () => {
  it('a direção só muda com a luz apagada, e a lua acende sem degrau', async () => {
    const { luaK, DIR_LUA } = await import('../js/luar.js');
    const { phases } = await import('../js/climate.js');
    assert.ok(Math.abs(Math.hypot(...DIR_LUA) - 1) < 1e-9 && DIR_LUA[1] > 0.4, 'a lua está alta no céu');
    let antes = 0;
    for (let e = 10; e > -58; e -= 0.1) {
      const k = luaK(e);
      assert.ok(k === 0 || phasesEm(phases, e) === 0, `sol e lua acesos juntos a ${e.toFixed(1)}°`);
      assert.ok(Math.abs(k - antes) < 0.03, `degrau a ${e.toFixed(1)}°`);
      antes = k;
    }
    assert.equal(antes, 1);
  });
});
// dayK na elevação `e` (a curva do js/climate.js, lida pelo horário)
function phasesEm(phases, e) { return phases(0.25 + Math.asin(e / 58) / (Math.PI * 2)).dayK; }

/* na página: uma sala de mentira no campo aberto, e a leitura do quadro */
function instalar(vr) {
  const G = window.__game, MP = window.__MP, D = window.__BR_debug, T = MP.THREE, R = MP.renderer, gl = R.getContext();
  if (!vr) delete MP.composer.render;
  G.player.invulnUntil = 1e12;
  for (const e of G.Enemies.list) { e.alive = false; if (e.group) e.group.visible = false; }
  const espera = ms => new Promise(f => setTimeout(f, ms));
  let pedido = null;
  const dono = vr ? R : MP.composer, orig = dono.render.bind(dono);
  dono.render = (...a) => {
    orig(...a);
    if (!pedido || (vr && a[0] !== MP.scene)) return;
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
    const f = pedido; pedido = null; f({ w, h, b });
  };
  const quadro = () => new Promise(f => { pedido = f; });
  const lum = (q, i) => q.b[i] * 0.2126 + q.b[i + 1] * 0.7152 + q.b[i + 2] * 0.0722;
  const N = window.__noite = { G, MP, D, T, R, vr, espera, quadro, lum, lista: [],
    /* reta de `d` m sem obstáculo e quase plana, com grama ou sem (deserto) */
    achar(mato) {
      for (let r = 40; r < 420; r += 20) for (let a = 0; a < 360; a += 15) {
        const x = r * Math.sin(a * Math.PI / 180), z = r * Math.cos(a * Math.PI / 180), s = G.surfaceAt(x, z);
        if (mato ? s.desertK > 0 || s.forestK > 0.3 : s.desertK < 0.95) continue;
        for (let y = 0; y < 360; y += 30) {
          const yaw = y * Math.PI / 180, h0 = G.heightAt(x, z); let ok = h0 > MP.WATER_LEVEL + 1;
          for (let d = 2; d <= 34 && ok; d += 2) for (const l of [-5, 0, 5]) {
            const px = x - Math.sin(yaw) * d + Math.cos(yaw) * l, pz = z - Math.cos(yaw) * d - Math.sin(yaw) * l, q = G.surfaceAt(px, pz);
            if (Math.abs(G.heightAt(px, pz) - h0) > 1.2 || (mato ? q.desertK > 0.05 : q.desertK < 0.9)) ok = false;
          }
          if (ok) {
            const o = new T.Vector3(x, h0 + 1.6, z), dir = new T.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
            if (MP.rayBlockedAt(o, dir, 34) >= 33.9) return { x, z, yaw };
          }
        }
      }
      return null;
    },
    // todos virados para a câmera: o visor aceso entra na conta
    manda() { for (const [i, x, z, crouch] of N.lista) for (const f of MP.socket.listeners('playerUpdate'))
      f({ id: 'falso' + i, nick: 'B' + i, colors: N.cores[i], pos: [x, G.heightAt(x, z), z], rotY: N.lugar.yaw + Math.PI + (i - 1.5) * 0.3, heldWeapon: 'FUZIL', crouch, bot: true, t: performance.now() }); },
    cores: [['#4da6ff', '#2b3a4d', '#8a5a2b', '#ffd76a'], ['#5da65d', '#6a6040', '#3a4030', '#2a2a2a'], ['#b03a2b', '#3b3b3b', '#4a4a4a', '#7ef9ff'], ['#8a8a80', '#44402f', '#2a2a22', '#ffd76a']],
    vai() {
      const { x, z, yaw } = N.lugar, P = MP.player, e = new T.Euler(0, yaw, 0, 'YXZ');
      P.pos.set(x, G.groundAt(x, z, 999), z); P.vel.set(0, 0, 0);
      if (!vr) return MP.camera.quaternion.setFromEuler(e);
      const q = new T.Quaternion().setFromEuler(e), d = window.__xrEmulado, c = d.controllers.right;
      d.quaternion.set(q.x, q.y, q.z, q.w);
      const f = new T.Vector3(0.17, -0.33, -0.4).applyQuaternion(q);
      c.position.set(d.position.x + f.x, d.position.y + f.y, d.position.z + f.z); c.quaternion.set(q.x, q.y, q.z, q.w);
    },
    async ir(lugar, dist, crouch) {
      N.lugar = lugar;
      N.lista = [0, 1, 2, 3].map(i => [i, lugar.x - Math.sin(lugar.yaw) * dist + Math.cos(lugar.yaw) * (i * 3 - 4.5), lugar.z - Math.cos(lugar.yaw) * dist - Math.sin(lugar.yaw) * (i * 3 - 4.5), crouch]);
      for (let k = 0; k < 22; k++) { N.vai(); N.manda(); await espera(80); }
    },
    async hora(ciclo) { D.S.flags.ciclo = ciclo; G.Env.weather = 'limpo'; await espera(500); },
    /* média de brilho da faixa de chão à frente (sem a arma, à direita) */
    async chao() {
      N.vai(); const q = await quadro(); let t = 0, n = 0;
      for (let y = Math.floor(q.h * 0.12); y < q.h * 0.42; y += 3) for (let x = Math.floor(q.w * 0.08); x < q.w * 0.4; x += 3) { t += lum(q, (y * q.w + x) * 4); n++; }
      return t / n;
    },
    /* o quanto os bonecos mudam o quadro: quantos pixels, a diferença média e o
       pico (o visor aceso). O mundo para, e o MESMO quadro é lido de dia e de
       noite, com e sem os bonecos: o vento não troca a lâmina que os cobre */
    async destaque() {
      N.vai(); N.manda();
      const nomes = [...D.remotes.values()].map(r => r.nome).filter(Boolean), tira = v => { for (const s of nomes) s.scale.setScalar(v ? 1e-4 : 1); };
      for (const r of D.remotes.values()) if (!/^falso/.test(r.id)) r.group.visible = false;
      MP.setTimeScale(0); tira(true);
      const saida = {};
      for (const ciclo of ['dia', 'noite']) {
        D.S.flags.ciclo = ciclo; await espera(250);
        const com = await quadro(); D.Bonecos.raiz.visible = false; const sem = await quadro(); D.Bonecos.raiz.visible = true;
        const difs = []; let f = 0;
        for (let i = 0; i < com.b.length; i += 4) {
          const d = Math.abs(com.b[i] - sem.b[i]) + Math.abs(com.b[i + 1] - sem.b[i + 1]) + Math.abs(com.b[i + 2] - sem.b[i + 2]);
          if (d >= 4) { difs.push(d / 3); f += lum(sem, i); }
        }
        difs.sort((p, q) => p - q); const n = difs.length || 1;
        saida[ciclo] = { px: difs.length, dif: +(difs.reduce((p, q) => p + q, 0) / n).toFixed(1), pico: +(difs[Math.floor(n * 0.99)] || 0).toFixed(1), fundo: +(f / n).toFixed(1) };
      }
      MP.setTimeScale(1); tira(false);
      return saida;
    } };
  return true;
}

for (const vr of [false, true]) describe(`a noite no ${vr ? 'headset' : 'monitor'}`, { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h, host, r;
  before(async () => {
    const op = { port: vr ? 28011 : 28010, extraEnv: ENV };
    h = vr ? await bootEmVR(bootGame, op) : await bootGame(op);
    host = await startBRMatch(h, { flags: FLAGS });
    await h.play(instalar, vr);
    r = await h.play(async () => {
      const N = window.__noite, areia = N.achar(false), mato = N.achar(true), s = { areia, mato };
      if (!areia || !mato) return s;
      const luzes = () => { let n = 0; N.MP.scene.traverseVisible(o => { if (o.isLight) n++; }); return n; };
      s.dia = {}; s.noite = {};
      const anota = (nome, m) => { s.dia[nome] = m.dia; s.noite[nome] = m.noite; };
      for (const [onde, lugar, crouch] of [['areia', areia, 0], ['relva', mato, 1]]) {
        await N.ir(lugar, 30, crouch);
        for (const ciclo of ['dia', 'noite']) { await N.hora(ciclo); s[ciclo][onde] = await N.chao(); s[ciclo].luzes = luzes(); }
        anota(onde === 'areia' ? 'gente' : 'escondido', await N.destaque());
      }
      // as duas horas de novo: tudo já foi desenhado, o que nascer agora é da hora
      const p0 = N.R.info.programs.length;
      for (const c of ['dia', 'noite', 'dia', 'noite']) await N.hora(c);
      s.programasNovos = N.R.info.programs.length - p0;
      return s;
    });
    console.log(`  [${vr ? 'VR' : 'PC'}]`, JSON.stringify(r));
  });
  after(async () => { if (host) host.close(); if (h) await h.close(); });

  it('achou areia aberta e mato aberto para medir', () => assert.ok(r.areia && r.mato, JSON.stringify(r)));
  it('o chão ao luar se vê, e não vira dia', () => {
    for (const k of ['areia', 'relva']) {
      assert.ok(r.noite[k] >= 14, `${k}: brilho ${r.noite[k].toFixed(1)} em 255 (antes: 1 a 3)`);
      assert.ok(r.noite[k] <= r.dia[k] * 0.45, `${k}: noite ${r.noite[k].toFixed(1)} contra ${r.dia[k].toFixed(1)} do dia`);
    }
  });
  it('gente a 30 m se destaca do fundo', () => {
    assert.ok(r.noite.gente.px > r.dia.gente.px * 0.4, `só ${r.noite.gente.px} pixels de gente contra ${r.dia.gente.px} de dia`);
    assert.ok(r.noite.gente.dif > 7, `diferença de ${r.noite.gente.dif.toFixed(1)} em 255`);
  });
  it('agachado no mato, ninguém aparece mais que de dia', () => {
    assert.ok(r.dia.escondido.px > 30, 'cenário: de dia não há o que comparar');
    assert.ok(r.noite.escondido.px <= r.dia.escondido.px * 1.05 && r.noite.escondido.dif <= r.dia.escondido.dif * 0.6
      && r.noite.escondido.pico <= r.dia.escondido.pico * 0.8,
      `noite ${JSON.stringify(r.noite.escondido)} · dia ${JSON.stringify(r.dia.escondido)}`);
  });
  it('anoitecer não muda a contagem de luzes nem compila shader', () => {
    assert.equal(r.noite.luzes, r.dia.luzes);
    assert.equal(r.programasNovos, 0);
  });
});
