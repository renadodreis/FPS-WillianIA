/* ================================================================
   QA — O PRIMEIRO EVENTO ESPERA OS PRIMEIROS PASSOS (headset, PC e celular).

   O dono: "o onboarding do jogo é muito confuso". O aviso do primeiro evento
   saía entre 28 e 42 s de partida, no meio dos passos de quem ainda aprendia a
   andar, e o passo sumia da tela. Aqui o jogador não toca em nada: até os 43 s
   de jogo nenhum evento nasce e só o tutorial (e a abertura) fala. Pulados os
   passos, o evento fica marcado para 28 a 42 s depois. O ritmo inteiro, com o
   teto de quem ignora o tutorial: test/eventos-diretor.test.js.

   PORTAS 28514, 28515 e 28516.
   ================================================================ */
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

const APARELHOS = {
  headset: () => bootEmVR(o => bootGame({ ...o, online: false }), { port: 28514, emJogo: false }),
  PC: () => bootGame({ port: 28515, online: false, autoStart: false }),
  celular: () => bootGame({ port: 28516, online: false, autoStart: false, query: '?mobile=1',
    viewport: { width: 780, height: 360, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } }),
};

describe('o primeiro evento espera os primeiros passos', { skip: !CHROME && 'Chrome não encontrado', timeout: 560000 }, () => {
  let h;
  after(async () => { if (h) await h.close(); });
  for (const [nome, abrir] of Object.entries(APARELHOS)) it(nome, async t => {
    if (h) await h.close();
    h = await abrir();
    await h.play(() => {
      const G = window.__game, D = G.Eventos.diretor, r = window.__r = { evento: null, dicas: 0, avisos: [], fim: null };
      G.player.invulnUntil = 1e9; G.forceStart();
      const olha = () => {
        const a = (G.XRHud.estado() || {}).aviso, b = document.getElementById('banner');
        const txt = a && a.visivel && !a.dica ? a.texto : b && b.classList.contains('show') ? b.textContent : '';
        if (txt && !r.avisos.includes(txt)) r.avisos.push(txt);
        if (G.Passos.naTela) r.dicas++;
        if (G.Eventos.atual && !r.evento) r.evento = { tipo: G.Eventos.atual.tipo, t: +D.relogio.toFixed(1), dica: G.Passos.naTela };
        if (D.relogio < 43 && !r.evento) return setTimeout(olha, 100);
        const falta = window.__falta();
        const t0 = D.relogio; G.Passos.pular();
        const solta = n => (D.esperou && n ? setTimeout(solta, 50, n - 1) : (r.fim = { t: +t0.toFixed(1), falta, depois: window.__falta(), esperou: D.esperou, marcado: +(D.proximo - t0).toFixed(1) }));
        setTimeout(solta, 200, 60);
      };
      window.__falta = () => G.Passos.falta(G.XR.presenting ? 'quest' : document.documentElement.classList.contains('mobile') ? 'toque' : 'pc', 'solo');
      olha();
    });
    let r;
    for (const fim = Date.now() + 170000; Date.now() < fim; await new Promise(f => setTimeout(f, 1000))) { r = await h.play(() => window.__r); if (r.fim) break; }
    t.diagnostic(JSON.stringify(r));
    assert.equal(r.evento, null, `evento aos ${r.evento && r.evento.t} s, com passo por mostrar`);
    assert.ok(r.fim, 'a partida não chegou aos 43 s: nada foi medido');
    assert.ok(r.dicas > 20 && r.fim.falta, 'os passos não estavam na tela: nada foi medido');
    assert.deepEqual([r.fim.depois, r.fim.esperou], [false, false]);
    assert.ok(r.fim.marcado >= 27.5 && r.fim.marcado <= 44, `pulou os passos e o evento ficou para ${r.fim.marcado} s depois`);
  });
});
