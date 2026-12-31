/* ================================================================
   A PARTIDA ANDA NO QUADRO DO HEADSET, NÃO NO DA JANELA.

   Com sessão imersiva aberta o navegador pode parar de chamar o
   `window.requestAnimationFrame` (MDN: sem garantia de que funcione). O laço do
   BR morava nele: nave, queda, balas, gás e os outros jogadores.

   O emulador chama os dois na mesma cadência, por isso o teste CORTA o rAF do
   laço do BR (pelo nome da função, o de antes e o de agora) e deixa o do
   emulador vivo — é o que o aparelho faz.

   E a dica de saltar tem de existir DENTRO do headset, com o botão do Touch.
   Porta 27442.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatchInShip } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

describe('BR dentro do headset sem o rAF da janela', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, bot;
  before(async () => {
    h = await bootEmVR(o => bootGame({ ...o, extraEnv: { COUNTDOWN_S: '1', FLY_TIME: '600' } }), { port: 27442, emJogo: false });
    await h.play(() => {
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = cb => (/^br(Tick|Laco)$/.test(cb.name) ? 0 : raf(cb));
      /* o que foi PINTADO na tela do aviso (896 px de largura), venha de aviso
         passageiro ou de legenda fixa: a dica da nave virou legenda em 9fde514,
         para a contagem andar, e quem espiava a função do aviso via nada */
      const pinta = CanvasRenderingContext2D.prototype.fillText;
      window.__avisos = [];
      CanvasRenderingContext2D.prototype.fillText = function (t) {
        if (this.canvas.width === 896) window.__avisos.push(String(t));
        return pinta.apply(this, arguments);
      };
    });
    bot = await startBRMatchInShip(h);
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  /* em quantos dos quadros DESENHADOS a posição do jogador andou */
  const anda = () => h.play(async () => {
    const MP = window.__MP, r = MP.renderer, o = r.render, l = [];
    r.render = function (s, c) { if (s === MP.scene) l.push(MP.player.pos.toArray()); return o.apply(this, arguments); };
    await new Promise(f => setTimeout(f, 1500));
    r.render = o;
    let mudou = 0, pior = 0;
    for (let i = 1; i < l.length; i++) {
      const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1], l[i][2] - l[i - 1][2]);
      if (d > 1e-6) mudou++;
      pior = Math.max(pior, d);
    }
    return { quadros: l.length - 1, mudou, pior, fase: window.__BR_debug.S.phase };
  });

  it('na nave, o jogador anda com ela em todo quadro', async () => {
    const r = await anda();
    assert.ok(r.quadros > 5, `só ${r.quadros} quadros`);
    assert.ok(r.mudou >= r.quadros * 0.95, `a nave andou em ${r.mudou} de ${r.quadros} quadros`);
  });
  it('a dica de saltar aparece no mundo, com o botão A e sem falar de mouse', async () => {
    const r = await h.play(async () => {
      await window.__A.espera(2500);
      const o = window.__MP.scene.getObjectByName('xrHudAviso');
      let naCena = !!o && o.visible;
      for (let p = o && o.parent; p; p = p.parent) naCena = naCena && p.visible;
      return { a: window.__avisos, naCena };
    });
    const a = [...new Set(r.a)], tudo = a.join(' ');
    assert.ok(r.naCena, 'a legenda foi pintada, mas não está na cena');
    assert.ok(/NAVE/.test(tudo) && /\bA\b/.test(tudo), `avisos no headset: ${JSON.stringify(a)}`);
    assert.ok(!/mouse|ESPAÇO|WASD/i.test(tudo), `tecla que o Touch não tem: ${JSON.stringify(a)}`);
    // parada no primeiro número ela mentia sobre quanto falta para o salto automático
    const seg = new Set([...tudo.matchAll(/auto em (\d+)s/g)].map(m => m[1]));
    assert.ok(seg.size >= 2, `a contagem não andou: ${[...seg]}`);
  });
  it('em queda livre a vista desce em todo quadro, e a periferia fecha', async () => {
    await h.play(async () => {
      window.__A.botao('right', 'a-button', 1); await window.__A.espera(150); window.__A.solta();
      await window.__A.espera(900);
    });
    const r = await anda();
    assert.equal(r.fase, 'FALL');
    assert.ok(r.mudou >= r.quadros * 0.95, `caiu em ${r.mudou} de ${r.quadros} quadros (pior passo ${r.pior.toFixed(1)} m)`);
    const tunel = await h.play(() => window.__game.XR.conforto.tunel);
    assert.ok(tunel > 0.4, `a 46 m/s de queda a periferia está aberta (túnel ${tunel.toFixed(2)})`);
  });
});
