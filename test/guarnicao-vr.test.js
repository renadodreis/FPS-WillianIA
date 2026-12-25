/* ================================================================
   A GUARNIÇÃO DO MORRO NO HEADSET (VR emulado, solo, com o laço de verdade).

   Dentro do headset não há página: contador e banner não existem, e o que o jogador sabe
   é o que está no painel. Aqui o morro inteiro roda sem o contador na página, o foguete
   sobe para quem chega, a bala fere, e o painel diz o que vale AGORA. O que cada soldado
   decide está em test/guarnicao.test.js; a fiação da tela, em test/guarnicao-jogo.test.js.
   Com o dono do morro no jogo (js/chefe.js), ele cai antes de se contar a guarnição.
   Porta 29044.
   ================================================================ */
'use strict';
/* global V */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

describe('Guarnição do morro no VR', { skip: !CHROME && 'Chrome não encontrado', timeout: 170000 }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(o => bootGame({ ...o, online: false }), { port: 29044, emJogo: false });
    await h.play(() => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, P = MP.player, dev = window.__xrEmulado, q = new T.Quaternion();
      G.forceStart(); G.Passos.pular(); P.invulnUntil = 1e9; document.getElementById('morroInfo')?.remove();
      window.V = { G, P, M: G.Morro, foguete: MP.scene.getObjectByName('rojao'), espera: ms => new Promise(f => setTimeout(f, ms)),
        painel: () => { const a = G.XRHud.estado(G.olhoMundo.position).aviso, m = G.XRHud.aviso; return a && m && m.visible && m.parent ? a.texto : ''; },
        olhar(x, z, ax, az) { P.pos.set(x, G.groundAt(x, z, 999), z); P.vel.set(0, 0, 0); dev.position.set(0, 1.62, 0); q.setFromEuler(new T.Euler(0, Math.atan2(x - ax, z - az), 0, 'YXZ')); dev.quaternion.set(q.x, q.y, q.z, q.w); },
        /* quanto levou até `f`, em segundos de relógio */
        ate: async (s, f) => { const t0 = performance.now(); while (performance.now() - t0 < s * 1000) { if (f()) return (performance.now() - t0) / 1000; await V.espera(30); } return null; },
        async semChefe() { const C = G.Chefe; for (let i = 0; C && C.e.alive && i < 60; i++) { Object.assign(C.estado, { indo: null, mudou: true, desde: -99 }); C.e.damage(200, C.e.group.position.clone(), new T.Vector3(1, 0, 0), false); await V.espera(110); } },
        /* tudo o que passou pelo painel, na ordem, sem repetir o que ficou parado nele */
        dito: [], ouvir() { let antes = ''; setInterval(() => { const x = V.painel(); if (x !== antes) { antes = x; if (x) V.dito.push(x); } }, 30); }, missoes: () => V.dito.filter(x => /^MISSÃO/.test(x)),
        matar(n) { for (const e of V.M.tropa) if (n && e.alive) { n--; e.damage(1e4, e.group.position.clone(), new T.Vector3(1, 0, 0), false); } } };
    });
    await new Promise(f => setTimeout(f, 6500));               // a missão da abertura sai do painel
    await h.play(() => V.ouvir());
  });
  after(async () => { if (h) await h.close(); });

  it('chegou, o foguete sobe e o painel conta; e a bala fere quem está de headset', async t => {
    const r = await h.play(async () => {
      const { P, G } = V, out = {}; V.olhar(440, 22.5, 500, 25);
      out.foguete = await V.ate(40, () => V.foguete.visible); out.aviso = await V.ate(5, () => /FOGUETE NO AR/.test(V.painel()));
      out.missao = await V.ate(20, () => V.missoes().length > 0); out.missoes = V.missoes();
      V.olhar(485, 27.6, 500, 27); P.health = 100; P.invulnUntil = 0; out.feriu = await V.ate(40, () => P.health < 100); P.invulnUntil = 1e9; out.erros = G.errors.length;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.foguete !== null, 'em 40 s na estrada ninguém soltou o foguete'); assert.ok(r.aviso !== null, 'o foguete subiu e o painel não disse');
    assert.deepEqual(r.missoes, ['MISSÃO: Suba até a mansão e derrube o chefe'], 'chegou ao morro e o headset não diz o que fazer nele');
    assert.ok(r.feriu !== null, 'quarenta segundos na praça e ninguém acertou'); assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors, []);
  });

  it('com o último, o painel diz que o morro é seu, sem esperar a vez atrás de quanto faltava', async t => {
    const r = await h.play(async () => {
      const { M, P, G } = V, out = {}; P.invulnUntil = 1e9; await V.semChefe(); await V.ate(20, () => !V.painel()); for (let i = 0; i < 3; i++) { V.matar(1); await V.espera(2600); }
      V.matar(M.tropa.length - 6); out.tres = await V.ate(4, () => /FALTAM 3/.test(V.painel()));
      V.matar(2); out.um = await V.ate(4, () => /FALTA UM/.test(V.painel()));
      out.antes = V.missoes().length; V.matar(1); out.seu = await V.ate(8, () => /MORRO DOMINADO/.test(V.painel())); out.dominado = M.dominado;
      out.bau = await V.ate(20, () => /^MISSÃO: Abra o baú/.test(V.painel())); out.missoes = V.missoes(); out.erros = G.errors.length;
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.tres !== null, 'faltam 3 e o painel não disse'); assert.ok(r.dominado);
    /* a missão de caçar é dita uma vez, e não a cada um que cai: quem conta é o "FALTAM" */
    assert.ok(r.missoes.filter(x => /^MISSÃO: Cace/.test(x)).length === 1, r.missoes.join(' | ')); assert.ok(r.bau !== null, `tomou o morro e o headset não manda ao baú: ${r.missoes.join(' | ')}`);
    assert.ok(r.um !== null && r.um < 1.2, `"FALTA UM" levou ${r.um} s`); assert.ok(r.seu !== null && r.seu < 1.2, `"MORRO DOMINADO" levou ${r.seu} s para chegar ao painel`);
    assert.equal(r.erros, 0); assert.deepEqual(h.pageErrors, []);
  });
});
