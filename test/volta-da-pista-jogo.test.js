/* ================================================================
   O BAÚ DO SOLO E A PISTA, no jogo de verdade (solo, no navegador): a fiação
   de js/interact.js e js/voltadapista.js. As contas estão em
   test/volta-da-pista.test.js. Porta 28205.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('Solo: o baú entrega e a pista tem o que fazer', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 28205, online: false });
    await h.play(async () => {
      const G = window.QA.G; if (G.Car.ready) await G.Car.ready;
      for (const l of [G.Enemies.list, G.Skeletons.list, G.Night.list]) for (const e of l) { e.alive = false; if (e.group) e.group.visible = false; e.respawnT = 1e9; }
      window.TEM = () => ({ municao: G.arsenal[G.gunIndex].reserve + G.arsenal[G.gunIndex].mag, kits: G.inventory.medkits, granadas: G.inventory.nades, colete: window.QA.MP.player.armor });
      window.E = () => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyE', key: 'e', bubbles: true })); };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('o baú do posto: a primeira abertura dá dois itens, o aviso some da tela, e JOGAR DE NOVO o enche', async () => {
    const r = await h.play(() => {
      const G = window.QA.G, Q = window.QA, P = Q.MP.player, posto = G.Estrada.paradas.find(p => p.tipo === 'posto');
      const s = G.Structures.chestSpots.slice().sort((a, b) => Math.hypot(a.x - posto.x, a.z - posto.z) - Math.hypot(b.x - posto.x, b.z - posto.z))[0];
      Q.reset(s.x + 1.1, s.z + 0.1);      // atrás do balcão, ao lado do baú: um passo adiante é dentro do balcão
      P.pos.y = G.groundAt(P.pos.x, P.pos.z, G.heightAt(s.x, s.z) + 0.5); P.vel.set(0, 0, 0); Q.tick(5);   // o reset põe em cima da cobertura
      const alto = +(P.pos.y - G.heightAt(s.x, s.z)).toFixed(2); G.inventory.medkits = 0; G.inventory.nades = 0; G.arsenal[G.gunIndex].reserve = 0; P.armor = 0;
      const texto = () => { Q.tick(2); const p = document.getElementById('prompt'); return p.style.opacity === '1' ? p.textContent : ''; };
      const out = { alto, longe: Math.hypot(s.x - posto.x, s.z - posto.z), antes: window.TEM(), t1: texto() };
      const tampa = () => [+s.arte.lid.rotation.x.toFixed(2), s.arte.loot.visible]; out.fechado = tampa();
      window.E(); Q.tick(90); out.aberto = tampa(); out.depois = window.TEM(); out.t2 = texto();
      s.encheEm = 0; Q.tick(2); out.encheu = s.cheio; s.cheio = false; s.encheEm = Infinity;
      G.Interact.recomecar(); out.deNovo = s.cheio; out.fechou = tampa();
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.longe < 35, 'cenário: não é o baú do posto'); assert.ok(r.alto < 0.8, `cenário: o jogador está a ${r.alto} m do chão do baú`);
    /* usado, ele sai da tela: pedido do dono, 26/12. Guardar é para quem volta de bolsa cheia (test/bau-solo.test.js) */
    assert.match(r.t1, /ABRIR BAÚ/); assert.equal(r.t2, '');
    const mudou = Object.keys(r.antes).filter(k => r.depois[k] > r.antes[k]), menos = Object.keys(r.antes).filter(k => r.depois[k] < r.antes[k]);
    assert.ok(mudou.length >= 1, 'abriu e não ganhou nada'); assert.deepEqual(menos, [], 'saiu com menos do que entrou');
    assert.ok(r.encheu && r.deNovo);
    assert.deepEqual([r.fechado, r.aberto, r.fechou], [[0, true], [-1.15, false], [0, true]], 'a tampa não mostra se ele está cheio');
  });

  it('dirigindo 1,3 km de pista: itens pegos, parada contada e a volta valendo', async () => {
    const r = await h.play(async () => {
      const G = window.QA.G, Q = window.QA, E = G.Estrada, b0 = document.getElementById('banner');
      const bug = G.Car.vehicles.find(v => v.cfg.name === 'BUGGY'), b = bug.chassisBody, falas = [];
      const posto = E.paradas.find(p => p.tipo === 'posto');
      let s = posto.s - 700;
      const por = v => { const q = E.pontoEm(s), x = q.x - q.tz * 1.9, z = q.z + q.tx * 1.9; b.position.set(x, q.y + 1.0, z); b.velocity.set(q.tx * v, 0, q.tz * v); b.angularVelocity.set(0, 0, 0); b.quaternion.setFromAxisAngle(new b.position.constructor(0, 1, 0), Math.atan2(-q.tz, q.tx)); b.wakeUp(); };
      Q.reset(30, 30); G.VoltaDaPista.recomecar(); por(0); Q.tick(2);
      const p = E.pontoEm(s); Q.MP.player.pos.set(p.x - p.tz * 4, p.y, p.z + p.tx * 4);
      G.tryToggleCar(); const dirigindo = G.state.driving;
      G.inventory.medkits = 0; G.inventory.nades = 0; G.arsenal[G.gunIndex].reserve = 0; Q.MP.player.armor = 0;
      const antes = window.TEM(); let ganhos = 0, ultimo = JSON.stringify(antes);
      /* no laço do próprio jogo, em tempo de relógio: é ele que diz se a tela está
         ocupada, e com QA.tick por cima 54 s de pista cabiam dentro do banner de boas-vindas */
      const quadro = () => new Promise(f => requestAnimationFrame(f)), s0 = s, V = 30;
      for (let t = performance.now(); s - s0 < 1300;) {
        const a0 = performance.now(), dt = Math.min(0.05, (a0 - t) / 1000); t = a0;
        s += V * dt; por(V); await quadro();
        const a = JSON.stringify(window.TEM()); if (a !== ultimo) { ganhos++; ultimo = a; }
        const m = b0.textContent; if (m && falas[falas.length - 1] !== m) falas.push(m);
      }
      G.tryToggleCar();
      return { dirigindo, ganhos, falas, antes, depois: window.TEM(), paradas: G.VoltaDaPista.paradas };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.dirigindo, 'cenário: não entrou no buggy');
    assert.ok(r.ganhos >= 2, `só ${r.ganhos} itens em 1,3 km`);
    assert.ok(r.paradas >= 1 && r.falas.some(f => /PARADA 1 DE 7/.test(f)), 'a parada não foi dita');
    assert.ok(r.falas.some(f => /VOLTA VALENDO/.test(f)));
  });

  it('nenhum erro de página', () => { assert.deepEqual(h.pageErrors, []); });
});
