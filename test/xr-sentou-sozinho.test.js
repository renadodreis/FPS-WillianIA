/* SENTOU SEM RECUAR A CABEÇA, no jogo de verdade (runtime emulado). O dono, 24/12:
   "boneco aparece sempre agachando"; ele joga sentado E em pé. Dois casos:
   1. entrou em pé e a cabeça desceu reta: ficava agachado até apertar PULAR;
   2. EM PÉ guardado e a pessoa sentada: o jogo pergunta uma vez, no visor, e só
      troca se ela SEGURAR o botão.
   Mede o olho sobre o chão, a velocidade e o maior pulo da vista entre dois quadros
   DESENHADOS. A regra em si está em test/xr-altura-core.test.js. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { bootGame, CHROME } = require('./helpers/harness');
const { bootEmVR } = require('./helpers/iwer');

function instalar() {
  const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, d = window.__xrEmulado, P = MP.player;
  P.invulnUntil = 1e12; if (G.Passos) G.Passos.pular(); if (G.Animals) G.Animals.setEnabled(false);
  const S = window.__S = {
    alt: 1.65, olha: 0, tronco: 0.012, q: [],
    pose() {
      /* no relógio do JOGO, que é o de quem mede: na máquina cheia ele anda devagar, e o corpo balançava depressa demais para ele */
      const t = G.state.gameTime, g = S.olha * Math.sin(t * 1.3), b = S.tronco;
      /* o tronco balança `tronco` m; virar a cabeça leva o aparelho em volta do pescoço */
      d.position.set(b * Math.sin(t * 0.8) - 0.1 * Math.sin(g), S.alt + 0.006 * Math.sin(t * 1.7), b * Math.sin(t * 1.1) - 0.1 * (Math.cos(g) - 1));
      d.quaternion.set(0, Math.sin(g / 2), 0, Math.cos(g / 2));
      d.controllers.left.position.set(-0.17, S.alt - 0.40, -0.34); d.controllers.right.position.set(0.17, S.alt - 0.36, -0.38);
    },
    async esp(ms) { const t = performance.now(); while (performance.now() - t < ms) { S.pose(); await A.espera(15); } },
    async ir(alt, ms = 700) { const a = S.alt, t = performance.now(); for (let k = 0; k < 1;) { k = Math.min(1, (performance.now() - t) / ms); S.alt = a + (alt - a) * k; S.pose(); await A.espera(15); } },
    volta() { P.pos.set(120, G.groundAt(120, 60, 999), 60); P.vel.set(0, 0, 0); },
    olho: () => +(new T.Vector3().setFromMatrixPosition(MP.camera.matrixWorld).y - P.pos.y).toFixed(3),
    /* anda no analógico até `ok()` ou `s` segundos DO JOGO (a máquina carregada roda devagar) */
    async anda(s, ok = () => false) {
      const t0 = G.state.gameTime; S.volta(); A.stick('left', 0, -0.85);
      let perto = performance.now(); const fim = perto + s * 6000;
      while (G.state.gameTime - t0 < s && !ok() && performance.now() < fim) { await S.esp(60); if (performance.now() - perto > 4000) { S.volta(); perto = performance.now(); } }
      A.stick('left', 0, 0); const levou = +(G.state.gameTime - t0).toFixed(1); await S.esp(400); return levou;
    },
    async corre() {
      S.volta(); A.stick('left', 0, -1); await S.esp(800);
      const x = P.pos.x, z = P.pos.z, t = G.state.gameTime; await S.esp(1000);
      const v = Math.hypot(P.pos.x - x, P.pos.z - z) / (G.state.gameTime - t); A.stick('left', 0, 0); await S.esp(400); return +v.toFixed(2);
    },
    maiorPulo() { let m = 0; for (let i = 1; i < S.q.length; i++) m = Math.max(m, Math.abs(S.q[i].d - S.q[i - 1].d) / Math.max(S.q[i].t - S.q[i - 1].t, 1 / 72)); return +m.toFixed(2); },
  };
  /* velocidade (m/s) com que a ORIGEM sobe, por quadro desenhado: é o que enjoa */
  const r = MP.renderer, orig = r.render;
  r.render = function (...a) { const s = orig.apply(this, a); if (a[1] === MP.camera) S.q.push({ t: G.state.gameTime, d: G.XR.altura.desloc }); return s; };
  S.pose();
}

describe('sentou sem recuar: o jogo percebe', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, r;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 28015, initScripts: [
      'addEventListener(\'DOMContentLoaded\', () => { if (window.__xrEmulado) window.__xrEmulado.position.set(0, 1.65, 0); });'] });
    await h.play(instalar);
    r = await h.play(async () => {
      const S = window.__S, G = window.__game, A = window.__A, alt = G.XR.altura, o = {};
      const avisos = []; const msg = G.XRHud.estado;
      const le = () => { const e = msg.call(G.XRHud), t = e.aviso && e.aviso.texto; if (t && t !== avisos[avisos.length - 1]) avisos.push(t); return t || ''; };
      await S.esp(1500); o.emPe = S.olho();
      /* agachado de verdade, o corpo balança sobre os pés */
      S.olha = 0.6; S.tronco = 0.04; await S.ir(1.21); await S.anda(20); o.agachado = S.olho();
      S.tronco = 0.012; await S.ir(1.65); await S.esp(1500);
      /* sentou reto */
      S.q.length = 0; await S.ir(1.21); o.sentou = S.olho();
      o.levou = await S.anda(40, () => !alt.agachado); await S.esp(1500);
      o.sentado = S.olho(); o.corre = await S.corre(); o.pulo = S.maiorPulo();
      /* EM PÉ guardado */
      alt.preferir({ modo: 'empe' }); await S.esp(1500); o.emPeSentado = S.olho();
      let viu = 0, antes = false;
      const olha = () => { const v = /SEGURE A/.test(le()); if (v && !antes) viu++; antes = v; return v; };
      o.perguntou = await S.anda(60, olha); o.semResposta = [alt.modo, S.olho()];
      S.q.length = 0; A.botao('right', 'a-button', 1); const t0 = G.state.gameTime, lim = performance.now() + 15000;
      while (alt.modo === 'empe' && performance.now() < lim) { await S.esp(50); olha(); }
      o.segurou = +(G.state.gameTime - t0).toFixed(2); A.botao('right', 'a-button', 0); await S.esp(300); le(); await S.esp(2500);
      o.trocou = [alt.modo, S.olho()]; o.pulo2 = S.maiorPulo(); o.viu = viu; o.avisos = avisos;
      o.guardado = JSON.parse(localStorage.getItem('callofai_vr')).altura;
      return o;
    });
    console.log('[sentou-sozinho]', JSON.stringify(r));
  }, { timeout: 400000 });
  after(async () => { if (h) await h.close(); });

  it('agachado de verdade, 20 s andando: a vista não sobe', () => assert.ok(r.agachado < 1.27, `olho a ${r.agachado} m`));
  it('desceu reto a 1,21 m e jogou: fica de pé sozinho, corre como quem está de pé', () => {
    assert.ok(r.sentou < 1.27, `a régua: logo ao sentar o olho estava a ${r.sentou} m`);
    assert.ok(r.levou < 16, `levou ${r.levou} s de jogo andando`);
    assert.ok(Math.abs(r.sentado - 1.62) < 0.05, `olho a ${r.sentado} m`);
    assert.ok(r.corre > 3.6, `corre a ${r.corre} m/s`);
  });
  it('a vista sobe deslizando: a origem nunca passa de 1 m/s', () => assert.ok(r.pulo > 0.2 && r.pulo < 1 && r.pulo2 < 1, `${r.pulo} e ${r.pulo2} m/s`));
  it('EM PÉ guardado: pergunta uma vez, e sem resposta nada muda', () => {
    assert.ok(r.emPeSentado < 1.27); assert.equal(r.viu, 1, JSON.stringify(r.avisos));
    assert.equal(r.semResposta[0], 'empe'); assert.ok(r.semResposta[1] < 1.27, `subiu sem resposta: ${r.semResposta[1]} m`);
  });
  it('segurou o botão: AUTOMÁTICA, guardada, olho a 1,62 m', () => {
    assert.equal(r.trocou[0], 'auto'); assert.equal(r.guardado, 'auto');
    assert.ok(Math.abs(r.trocou[1] - 1.62) < 0.05, `olho a ${r.trocou[1]} m`);
    assert.ok(r.segurou >= 0.7, `trocou em ${r.segurou} s: um toque de pulo bastou`);
  });
});
