/* ================================================================
   O DONO DO MORRO NO HEADSET (VR emulado, solo, com o laço de verdade).

   Dentro do headset não há página: nem banner, nem barra de vida. O que o jogador sabe é o
   que está no painel e no mundo. Aqui ele lê de quem é a casa, vê a barra em cima da cabeça
   do chefe, é avisado da granada (a segunda também), e o fuzil de ouro chega à mão dele.
   O que o chefe decide está em test/chefe-luta.test.js; a tela, em test/chefe-jogo.test.js.
   Porta 29053.
   ================================================================ */
'use strict';
/* global V */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

describe('O dono do morro no VR', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(o => bootGame({ ...o, online: false }), { port: 29053, emJogo: false });
    await h.play(() => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, P = MP.player, C = G.Chefe, e = C.e, dev = window.__xrEmulado, q = new T.Quaternion(), casa = G.Structures.favela.montada.chefe;
      G.forceStart(); G.Passos.pular(); P.invulnUntil = 1e9; document.getElementById('bossWrap').style.display = 'none';
      const longe = g => Math.hypot(g.guarda.x - casa.x, g.guarda.z - casa.z);      // três guardas longe dali: o morro não cai, e ninguém se mete
      [...G.Morro.tropa].sort((a, b) => longe(b) - longe(a)).slice(3).forEach(g => { g.alive = false; g.health = 0; g.deadT = 99; g.respawnT = Infinity; g.group.visible = false; });
      window.V = { G, P, C, e, casa, espera: ms => new Promise(f => setTimeout(f, ms)),
        painel: () => { const a = G.XRHud.estado(G.olhoMundo.position).aviso, m = G.XRHud.aviso; return a && m && m.visible && m.parent ? a.texto : ''; },
        por(x, y, z, p = e.group.position) { P.pos.set(x, y + 0.02, z); P.vel.set(0, 0, 0); dev.position.set(0, 1.62, 0); q.setFromEuler(new T.Euler(0, Math.atan2(x - p.x, z - p.z), 0, 'YXZ')); dev.quaternion.set(q.x, q.y, q.z, q.w); },
        ate: async (s, f) => { const t0 = performance.now(); while (performance.now() - t0 < s * 1000) { if (f()) return (performance.now() - t0) / 1000; await V.espera(25); } return null; },
        /* a barra no mundo: as duas caixas de cima da cabeça dele, e que parte do fundo está cheia */
        barra() { const m = C.malhas[0], M = new T.Matrix4(), p = new T.Vector3(), s = new T.Vector3(), L = []; if (!m.visible || !m.parent) return null; for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); M.decompose(p, q, s); if (Math.abs(p.y - e.group.position.y - 2.3) < 0.02 && Math.hypot(p.x - e.group.position.x, p.z - e.group.position.z) < 0.6) L.push(s.x); } return L.length === 2 ? L[1] / (L[0] - 0.04) : null; },
        ferir(n) { e.damage(n, e.group.position.clone().add(new T.Vector3(0, 1.3, 0)), new T.Vector3(0, 0, 1), false); } };
    });
    await new Promise(f => setTimeout(f, 6500));               // a missão da abertura sai do painel
  });
  after(async () => { if (h) await h.close(); });

  it('o painel diz de quem é a casa e quem acordou, a barra vai em cima da cabeça dele, e cada granada é avisada', async t => {
    const r = await h.play(async () => {
      const { C, G, casa } = V, out = {}; V.por(540.5, G.groundAt(540.5, 24, 57), 24, casa); out.casa = await V.ate(12, () => /MANSÃO DO CHEFE/.test(V.painel())); out.dorme = [C.fase, V.barra()];
      V.por(527.4, 56.48, 22.6); out.acorda = await V.ate(12, () => /ERROU DE CASA/.test(V.painel())); await V.ate(2, () => V.barra() !== null); out.cheia = V.barra();
      V.ferir(170); await V.espera(300); out.ferido = V.barra();
      C.estado.granadaEm = 0; C.estado.parado.em = -99; out.granada = await V.ate(25, () => C.granada.viva || /GRANADA/.test(V.painel())); out.avisou = await V.ate(3, () => /GRANADA/.test(V.painel()));
      await V.ate(12, () => !C.granada.viva && !C.estado.gesto && !/GRANADA/.test(V.painel())); C.estado.granadaEm = 0; out.segunda = await V.ate(25, () => C.estado.gesto || C.granada.viva); out.avisou2 = await V.ate(3, () => /GRANADA/.test(V.painel())); out.erros = G.errors.length;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.casa !== null, 'chegou à mansão e o painel não disse de quem é'); assert.deepEqual(r.dorme, [0, null], 'barra com ele dormindo');
    assert.ok(r.acorda !== null, 'ele acordou e o painel não disse'); assert.ok(Math.abs(r.cheia - 1) < 0.01, `barra a ${r.cheia}`); assert.ok(Math.abs(r.ferido - 0.9) < 0.01, `perdeu 170 de 1 700 e a barra diz ${r.ferido}`);
    assert.ok(r.granada !== null && r.segunda !== null, 'cenário: não jogou'); assert.ok(r.avisou !== null, 'granada sem aviso no painel'); assert.ok(r.avisou2 !== null, 'a segunda granada veio calada'); assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors, []);
  });

  it('quem morre para ele lê no painel de morte como não morrer assim', async t => {
    const r = await h.play(async () => {
      const { C, G, P } = V, out = {}, painel = () => { const s = G.XRUI.estado(); return s.aberto && s.modo === 'morte' && s.resumo ? s.resumo.linhas.join(' | ') : null; };
      /* o que é escrito no canvas do painel, e o que só coube espremido (o `maxWidth` do canvas achata a letra) */
      const X = CanvasRenderingContext2D.prototype, escreve = X.fillText, escrito = [], espremido = []; X.fillText = function (t, x, y, m) { if (this.canvas.width === 1024 && this.canvas.height === 768) { escrito.push(t); if (m && this.measureText(t).width > m + 1) espremido.push([t, +(m / this.measureText(t).width).toFixed(2)]); } return escreve.call(this, t, x, y, m); };
      V.por(527.4, 56.48, 22.6); C.estado.granadaEm = 1e9; P.invulnUntil = 0; P.armor = 0; const vida = setInterval(() => { if (!P.dead) P.health = 4; }, 20); out.morreu = await V.ate(25, () => P.dead); clearInterval(vida);
      out.painel = await V.ate(6, () => painel() !== null); out.diz = painel(); await V.espera(400); X.fillText = escreve; out.escrito = escrito.join(' | '); out.espremido = espremido; G.XRUI.fechar(); G.restartMatch(); P.invulnUntil = 1e9;      // o JOGAR DE NOVO do painel faz estes dois (js/xr/xrui.js)
      out.fechou = await V.ate(6, () => painel() === null); out.fase = C.fase;
      const casa = V.casa, longe = g => Math.hypot(g.guarda.x - casa.x, g.guarda.z - casa.z); [...G.Morro.tropa].sort((a, b) => longe(b) - longe(a)).slice(3).forEach(g => { g.alive = false; g.health = 0; g.deadT = 99; g.respawnT = Infinity; g.group.visible = false; });
      V.por(527.4, 56.48, 22.6); await V.ate(6, () => C.fase > 0); out.erros = G.errors.length; return out;
    });
    t.diagnostic(JSON.stringify(r));
    /* vale a lição do golpe que matou: a granada do caso anterior ainda pode estar no ar */
    assert.ok(r.morreu !== null, 'cenário: não morreu'); assert.ok(r.painel !== null, 'o painel de morte não abriu'); assert.match(r.diz, /DONO DO MORRO · .*(saia da reta vermelha|saia do círculo)/); assert.match(r.escrito, /Faltavam 4 no morro/); assert.match(r.escrito, /só as armas ficam/); assert.deepEqual(r.espremido, [], 'linha achatada para caber no painel');
    assert.ok(r.fechou !== null); assert.equal(r.fase, 0); assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors, []);
  });

  it('caiu: o painel diz, a barra some, e o fuzil de ouro chega à mão', async t => {
    const r = await h.play(async () => {
      const { C, G, e, P } = V, out = {}; for (let i = 0; i < 40 && e.alive; i++) { C.estado.indo = null; C.estado.mudou = true; C.estado.desde = -99; V.ferir(200); await V.espera(30); }
      out.caiu = await V.ate(8, () => /O CHEFE CAIU/.test(V.painel())); out.barra = V.barra(); const f = C.trofeu.noChao; if (f) V.por(f.x, P.pos.y, f.z); out.pegou = await V.ate(10, () => C.trofeu.tem); out.arma = [G.arsenal[0].name, G.arsenal[0].dmg]; out.erros = G.errors.length;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.caiu !== null, 'caiu e o painel não disse'); assert.equal(r.barra, null, 'a barra ficou no ar'); assert.ok(r.pegou !== null); assert.deepEqual(r.arma, ['FUZIL DE OURO', 31]); assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors, []);
  });
});
