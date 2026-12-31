/* ================================================================
   O AVISO DE ENTRAR NÃO COBRE O ANALÓGICO (celular deitado, tela pequena).

   O DEFEITO (medido, 2026-12-31). Ao lado de um carro, o aviso "USAR ENTRAR —
   ESPORTIVO GT" acende e passa a receber o dedo (O AVISO É O BOTÃO,
   js/touchcontrols.js). Deitado, ele cresce para a ESQUERDA a partir do cluster
   de botões (style.css), sem limite: de 568 a 667 px de largura ele entrava no
   alto do anel do analógico — 105 × 24 px em 568 × 320, 36 × 5 em 640 × 360 — e
   o nome do caminhão saía 14 px pela borda esquerda da tela. O polegar que pousa
   no alto do anel caía no aviso: arrastando 45 px para a frente por 0,9 s o
   jogador andava 0,00 m (no centro do anel, 2,23 m); soltando sem arrastar,
   entrava no carro.

   ÂNCORA: o anel DESENHADO (#tcMove) e o que o JOGO fez com o dedo (quanto o
   jogador andou), com o toque de verdade (`Input.dispatchTouchEvent`). O ponto
   tocado é o alto do anel (12 px abaixo da borda), não "onde os dois se
   cobrem": com o conserto não há interseção, e o teste mediria o vazio.
   E o aviso continua sendo botão: tocado no centro, entra no carro.

   Porta 4271.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { criarDedos } = require('./helpers/toque.js');

const PORT = 4271;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const celular = (width, height) => ({ width, height, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
/* as telas em que o defeito apareceu, e a do dono (780 × 360), que já estava certa */
const TELAS = [[568, 320], [640, 320], [640, 360], [667, 375], [780, 360]];

/* põe o jogador ao lado do veículo `nome` e devolve o aviso e o anel, lidos da tela */
function aoLado(nome) {
  return (async () => {
    const G = window.__game, MP = window.__MP;
    const v = G.Car.vehicles.find(c => c.cfg.name === nome), q = v.group.position;
    window.QA.reset(q.x + 3.4, q.z + 0.5);
    MP.camera.rotation.set(0, -Math.PI / 2, 0);   // de costas para o carro: andar para a frente não bate nele
    const p = document.getElementById('prompt');
    for (let i = 0; i < 40 && !p.classList.contains('tocavel'); i++) await new Promise(r => setTimeout(r, 50));
    await new Promise(r => setTimeout(r, 200));
    const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const a = R(p), s = R(document.getElementById('tcMove'));
    const P = MP.player.pos;
    return { txt: p.textContent.replace(/\s+/g, ' ').trim(), tocavel: p.classList.contains('tocavel'), a, s, W: innerWidth, pos: [P.x, P.z] };
  })();
}

describe('o aviso de entrar não cobre o analógico', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h, dedos;
  before(async () => {
    h = await bootGame({ port: PORT, online: false, query: '?mobile=1', viewport: celular(568, 320) });
    dedos = criarDedos(await h.page.target().createCDPSession());
    await h.play(async () => { const G = window.__game; await G.Car.ready; G.player.invulnUntil = 1e12; });
  });
  after(async () => { if (dedos) await dedos.soltarTudo().catch(() => {}); if (h) await h.close(); });

  it('deitado, de 568 a 780 px: o aviso aceso fica fora do anel e dentro da tela, com o nome mais comprido', async () => {
    const ruins = [];
    for (const [w, ht] of TELAS) {
      await h.page.setViewport(celular(w, ht));
      await sleep(300);
      for (const nome of ['ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
        const r = await h.play(aoLado, nome);
        assert.ok(r.tocavel && new RegExp(nome).test(r.txt), `cenário: ${w}x${ht} ao lado do ${nome} o aviso não acendeu (${r.txt})`);
        const sobra = [Math.min(r.a.r, r.s.r) - Math.max(r.a.l, r.s.l), Math.min(r.a.b, r.s.b) - Math.max(r.a.t, r.s.t)];
        const cobre = sobra[0] > 0 && sobra[1] > 0 ? Math.round(sobra[0]) * Math.round(sobra[1]) : 0;
        console.log(`  ${w}x${ht} ${nome}: aviso x ${r.a.l.toFixed(0)}–${r.a.r.toFixed(0)}, anel até ${r.s.r.toFixed(0)}; cobre ${cobre} px²`);
        if (cobre > 0) ruins.push(`${w}x${ht} ${nome}: cobre ${Math.round(sobra[0])}x${Math.round(sobra[1])} px do anel`);
        if (r.a.l < 0 || r.a.r > r.W) ruins.push(`${w}x${ht} ${nome}: sai da tela (${r.a.l.toFixed(0)}..${r.a.r.toFixed(0)})`);
      }
    }
    assert.deepEqual(ruins, []);
  });

  it('em 568 × 320: o polegar no alto do anel anda, e o aviso tocado no centro entra no carro', async () => {
    await h.page.setViewport(celular(568, 320));
    await sleep(300);
    const r = await h.play(aoLado, 'ESPORTIVO GT');
    assert.ok(r.tocavel, 'cenário: o aviso não acendeu');
    const x = (r.s.l + r.s.r) / 2, y = r.s.t + 12;
    await dedos.down(1, x, y);
    await dedos.puxar(1, 0, -45, 6, 20);
    await sleep(900);
    const meio = await h.play(() => { const P = window.__MP.player.pos; return [P.x, P.z]; });
    await dedos.up(1);
    await sleep(400);
    const andou = Math.hypot(meio[0] - r.pos[0], meio[1] - r.pos[1]);
    const dirigiu = await h.play(() => window.__game.state.driving);
    console.log(`  polegar em (${x.toFixed(0)}, ${y.toFixed(0)}), alto do anel: andou ${andou.toFixed(2)} m; dirigindo=${dirigiu}`);
    assert.ok(andou > 1, `o polegar no alto do anel não andou (${andou.toFixed(2)} m em 0,9 s)`);
    assert.equal(dirigiu, false, 'o polegar no analógico entrou no carro');

    const r2 = await h.play(aoLado, 'ESPORTIVO GT');
    await dedos.tap(2, (r2.a.l + r2.a.r) / 2, (r2.a.t + r2.a.b) / 2);
    let entrou = false;
    for (let i = 0; i < 20 && !entrou; i++) { await sleep(100); entrou = await h.play(() => window.__game.state.driving); }
    assert.equal(entrou, true, 'tocar o aviso não entrou no carro');
    await h.play(() => window.__game.tryToggleCar(true));
    assert.deepEqual(h.pageErrors, []);
  });
});
