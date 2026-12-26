/* ================================================================
   O APERTO QUE CHEGA ANTES DA HORA (js/hitfeel-core.js criarGatilho, ligado
   no shootUpdate do game.js), nos TRÊS dedos do jogo: mouse, toque e o
   gatilho do controle do headset. Relógio de parede, laço real do jogo.

   Antes: a semiautomática lia só o clique DAQUELE quadro. O aperto dado
   0,1 s antes de a DMR (0,40 s entre tiros) ficar pronta era jogado fora —
   o jogador apertava e não saía nada.
   Agora: guardado por até 0,15 s, sai assim que a arma fica pronta; o que
   chega antes disso some (não vira rajada), e a troca de arma o descarta.

   ÂNCORA: o pente da arma (um tiro = uma bala a menos) e o relógio da página;
   nada do que o gatilho calculou. Portas 4235, 4237 e 4239.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');
const { celular, criarDedos, sleep } = require('./helpers/toque');
const { bootEmVR } = require('./helpers/iwer');
const { instalarMaos } = require('./helpers/maosxr');

const DMR = 2;

/* na página: anota a hora (performance.now) de cada bala que sai da arma equipada, e o maior quadro */
function instalarRelogio() {
  const G = window.__game;
  const R = window.__R = { tiros: [], quadroMax: 0, ultimo: 0, mag: null, arma: null };
  const olha = () => {
    const now = performance.now(), g = G.arsenal[G.gunIndex];
    if (R.ultimo) R.quadroMax = Math.max(R.quadroMax, now - R.ultimo);
    R.ultimo = now;
    if (g !== R.arma) { R.arma = g; R.mag = g.mag; } else if (g.mag < R.mag) R.tiros.push({ t: now, arma: g.name });
    R.mag = g.mag;
    requestAnimationFrame(olha);
  };
  requestAnimationFrame(olha);
  return true;
}

async function prepararDMR(h) {
  await h.play(async i => {
    const G = window.__game, g = G.arsenal[i];
    g.locked = false; G.switchWeapon(i);
    for (let k = 0; k < 100 && G.gunIndex !== i; k++) await new Promise(r => setTimeout(r, 20));
    g.mag = g.magSize; g.reserve = 60; g.reloading = false;
    if (window.__MP && window.__MP.player) window.__MP.player.invulnUntil = 1e12;
    await new Promise(r => setTimeout(r, 900));
    window.__R.tiros.length = 0; window.__R.quadroMax = 0;
  }, DMR);
}

/* o roteiro, igual nos três dedos: um tiro; o segundo aperto `cedo` s antes de a arma ficar pronta */
async function roteiro(h, dedo, cedo, { trocar = false } = {}) {
  await prepararDMR(h);
  const I = await h.play(i => 60 / window.__game.arsenal[i].rpm, DMR);
  await dedo.aperta();
  await h.page.waitForFunction('window.__R.tiros.length >= 1', { timeout: 5000 });
  await sleep(40); await dedo.solta();
  const [t1, agora] = await h.play(() => [window.__R.tiros[0].t, performance.now()]);
  await sleep(Math.max(0, (I - cedo) * 1000 - (agora - t1)));
  const apertou = await h.play(() => performance.now());
  await dedo.aperta();
  if (trocar) await h.play(() => window.__game.switchWeapon(0));
  await sleep(40); await dedo.solta();
  await sleep(900);
  return h.play((t1, apertou, I) => ({ I, t1, apertou: apertou - t1, tiros: window.__R.tiros.map(x => ({ t: +(x.t - t1).toFixed(1), arma: x.arma })), quadroMax: +window.__R.quadroMax.toFixed(1) }), t1, apertou, I);
}

function conferir(t, nome, r) {
  t.diagnostic(`${nome}: ${JSON.stringify(r)}`);
}

function casos(rotulo, montar) {
  describe(`aperto cedo · ${rotulo}`, { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
    let h, dedo;
    before(async () => { ({ h, dedo } = await montar()); await h.play(instalarRelogio); });
    after(async () => { if (h) await h.close(); });

    it('0,1 s antes da hora: o aperto sai no primeiro quadro em que a DMR fica pronta, uma vez só', async t => {
      const r = await roteiro(h, dedo, 0.10);
      conferir(t, rotulo, r);
      assert.ok(r.apertou < r.I * 1000 - 50, `cenário: o aperto chegou a ${r.apertou.toFixed(0)} ms, sem folga antes da hora (${(r.I * 1000).toFixed(0)})`);
      assert.equal(r.tiros.length, 2, 'o aperto guardado não virou tiro (ou virou dois)');
      const folga = r.quadroMax + 5;
      assert.ok(r.tiros[1].t >= r.I * 1000 - folga, `o segundo tiro saiu a ${r.tiros[1].t} ms, antes da cadência (${(r.I * 1000).toFixed(0)})`);
      assert.ok(r.tiros[1].t <= r.I * 1000 + 2 * folga, `o segundo tiro demorou ${r.tiros[1].t} ms (pronta aos ${(r.I * 1000).toFixed(0)}, quadro de até ${r.quadroMax} ms)`);
    });

    it('0,3 s antes da hora: passou da janela e some — o dedo apressado não vira rajada', async t => {
      const r = await roteiro(h, dedo, 0.30);
      conferir(t, rotulo, r);
      assert.equal(r.tiros.length, 1, `saíram ${r.tiros.length} tiros`);
    });

    it('apertou cedo e trocou de arma: o aperto morre com a troca', async t => {
      const r = await roteiro(h, dedo, 0.10, { trocar: true });
      conferir(t, rotulo, r);
      assert.equal(r.tiros.length, 1, `saíram ${r.tiros.length} tiros (${JSON.stringify(r.tiros)})`);
    });

    it('rede de segurança: nenhum pageerror', () => {
      assert.deepEqual(h.pageErrors, [], h.pageErrors.join(' | '));
    });
  });
}

casos('mouse (PC)', async () => {
  const h = await bootGame({ port: 4235, online: false });
  const box = await h.page.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await h.page.mouse.move(box[0], box[1]);
  return { h, dedo: { aperta: () => h.page.mouse.down({ button: 'left' }), solta: () => h.page.mouse.up({ button: 'left' }) } };
});

casos('toque (celular)', async () => {
  const h = await bootGame({ port: 4237, online: false, query: '?mobile=1', viewport: celular({ width: 844, height: 390 }) });
  const cdp = await h.page.target().createCDPSession(), dedos = criarDedos(cdp);
  const [x, y] = await h.page.evaluate(() => { const r = document.querySelector('.tcBtn[data-act="fire"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  return { h, dedo: { aperta: () => dedos.down(7, x, y), solta: () => dedos.up(7) } };
});

casos('gatilho do controle (VR)', async () => {
  const h = await bootEmVR(bootGame, { port: 4239, online: false });
  await h.play(instalarMaos);
  await new Promise(r => setTimeout(r, 1500));
  await h.play(async () => { await window.__V.descanso(); window.__A.botao('right', 'squeeze', 1); await window.__V.esp(600); });
  return { h, dedo: { aperta: () => h.play(() => window.__A.botao('right', 'trigger', 1)), solta: () => h.play(() => window.__A.botao('right', 'trigger', 0)) } };
});
