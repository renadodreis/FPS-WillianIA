/* A página de test/racha.test.js e test/racha-corrida.test.js: o jogador ao volante do esportivo do posto, guiado pelas teclas,
   sem inimigo, sem evento e com o laço parado. Deixa `window.D`. */
'use strict';
/* global D */
const assert = require('node:assert/strict');

async function prepararRacha(h) {
  await h.play(async () => {
    const { G, MP } = window.QA, E = G.Estrada, P = MP.player, Ra = G.Racha, Tr = G.Transito, M = await import('/js/transito.js'); await G.Car.ready;
    MP.renderer.setAnimationLoop(null); P.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null;
    for (const e of G.Enemies.list) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
    /* o tempo muda sozinho durante o arquivo, e na chuva o pneu segura menos: cada caso diz o dele */
    for (const [k, f] of [['weather', () => D.tempo], ['weatherK', () => 1]]) Object.defineProperty(G.Env, k, { configurable: true, get: f, set() {} });
    const v = G.Car.vehicles[6], b = v.chassisBody, q = { s: 0, lado: 0, d: 0 }, cmd = {};
    window.D = {
      tempo: 'limpo', G, MP, E, Ra, Tr, v, b, q, dir: 1, lado: 1.9, menor: 99, batidas: 0,
      /* ao volante do esportivo do posto, na faixa, virado para o lado `dir` */
      por(s, dir) {
        D.solta(); Ra.recomecar(); Tr.ligado = false; Tr.ligado = true; D.dir = dir; D.lado = 1.9; D.menor = 99; D.batidas = 0; q.s = s; delete q.faixa;
        const a = E.pontoEm(s), x = a.x - a.tz * dir * 1.9, z = a.z + a.tx * dir * 1.9, ang = Math.atan2(-a.tz * dir, a.tx * dir);
        if (G.state.driving) G.tryToggleCar();
        b.position.set(x, MP.heightAt(x, z) + 1, z); b.quaternion.set(0, Math.sin(ang / 2), 0, Math.cos(ang / 2)); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
        b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.previousQuaternion.copy(b.quaternion); b.interpolatedQuaternion.copy(b.quaternion);
        G.Car.wake(v); window.QA.tick(20); P.pos.set(b.position.x + 1.6 * a.tz * dir, b.position.y, b.position.z - 1.6 * a.tx * dir); G.tryToggleCar();
        return G.state.driving && G.Car.atual === v;
      },
      solta() { for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space']) G.keys[k] = false; },
      /* um quadro guiando pela pista a `kmh` */
      guia(kmh, curva = 5) {
        M.projetar(E, q.s, b.position.x, b.position.z, q);
        const f = new MP.THREE.Vector3(1, 0, 0).applyQuaternion(b.quaternion), n = Math.hypot(f.x, f.z);
        M.guiar(E, q, D.dir, b.position.x, b.position.z, f.x / n, f.z / n, Math.hypot(b.velocity.x, b.velocity.z), kmh / 3.6, Infinity, cmd, curva, 6, 99);
        G.keys.KeyW = cmd.gas > 0.05; G.keys.KeyS = cmd.gas < -0.3; G.keys.KeyA = cmd.esterco > 0.08; G.keys.KeyD = cmd.esterco < -0.08;
        window.QA.tick(1);
        const c = Ra.rival; if (c) { D.menor = Math.min(D.menor, D.dist(c)); if (G.Car.atual.eventos.batida > 1) D.batidas++; }
      },
      dist: c => Math.hypot(c.v.chassisBody.position.x - b.position.x, c.v.chassisBody.position.z - b.position.z),
      ate(fase, s, kmh, curva) { for (let i = 0; i < s * 60; i++) { D.guia(kmh, curva); if (Ra.fase === fase) return i / 60 + 0.01; } return 0; },
      /* ele só nasce onde ninguém vê, e tenta de 3 em 3 s: em 1 de cada 5 largadas passa de 15 s */
      chama() { Ra.chamar(); return D.ate('chega', 60, 75) && D.ate('convida', 76, 75); },
      buzina() { G.mouse.clicked = true; D.guia(75); G.mouse.clicked = false; D.guia(75); return Ra.fase === 'corre'; },
      pontos: () => Number(document.getElementById('scoreVal').textContent),
      bolsa: () => [G.arsenal.reduce((a, g) => a + (g.reserve || 0), 0) + G.inventory.medkits, D.pontos()],
      /* metros em linha reta até a parada da chegada, para os dois */
      naChegada() { const p = E.paradas.find(p => p.tipo === D.para), m = o => Math.hypot(o.x - p.x, o.z - p.z); return [m(b.position), m(D.dele.v.chassisBody.position)]; },
    };
  });
}
/* o aviso espera a vez dele em tempo de relógio; com o laço parado, o jogo espera junto */
const naTelaDe = h => re => h.page.waitForFunction(f => new RegExp(f).test(document.getElementById('banner').textContent), { timeout: 20000 }, re.source)
  .catch(async () => assert.fail(`a tela não disse ${re}: ${await h.page.evaluate(() => document.getElementById('banner').textContent)}`));

module.exports = { prepararRacha, naTelaDe };
