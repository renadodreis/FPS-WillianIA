/* ================================================================
   IA POR DISTÂNCIA (js/enemies.js, js/passo.js).

   A favela põe mais de trinta soldados num lugar só. Pensar todo quadro só importa
   perto; e o corte antigo (além de 160 m, a cada 0,1 s) contava o mesmo tempo para
   todos, então a lista inteira pensava no MESMO quadro: 65 de 65, com picos de 3 ms.

   Aqui cada um pensa no seu quadro, o corpo desliza de um pensamento ao outro (quem
   está na tela não dá pulo) e o guarda de um lugar distante dorme.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { praca, resumo } = require('./helpers/tiroteio-node');

const DT = 1 / 60;
/* quantos pensaram neste quadro: o relógio do passo de cada um só anda pensando */
function contador(P) {
  const era = P.E.list.map(e => e.passo.relogio), vezes = P.E.list.map(() => 0); let maior = 0;
  return { vezes, get maior() { return maior; }, olhar() { let n = 0; P.E.list.forEach((e, i) => { if (e.passo.relogio !== era[i]) { era[i] = e.passo.relogio; vezes[i]++; n++; } }); maior = Math.max(maior, n); } };
}

describe('IA por distância', () => {
  for (const [nome, raio, porSegundo, teto] of [['até 60 m, todo quadro', [20, 48], 60, 64], ['de 60 a 120 m, 15 por segundo', [72, 108], 15, 30], ['além de 120 m, 5 por segundo', [150, 200], 5, 14]])
    it(nome, async t => {
      const P = await praca(64, { semente: 3, raio, sabem: false }); P.player.dead = true;      // ninguém reage: só ronda
      P.passo(1); const c = contador(P); P.passo(10, () => c.olhar());
      const v = resumo(c.vezes); t.diagnostic(JSON.stringify({ porSegundo: v.med / 10, menor: v.min / 10, juntos: c.maior }));
      assert.ok(Math.abs(v.med / 10 - porSegundo) <= porSegundo * 0.08 && v.min / 10 >= porSegundo * 0.85, `${v.med / 10} por segundo (o que menos pensou: ${v.min / 10})`);
      assert.ok(c.maior <= teto, `${c.maior} de 64 pensaram no mesmo quadro`);
    });

  it('chegando perto deles, ninguém pula, estala nem muda de velocidade', async t => {
    let passo = 0, giro = 0; const anda = { longe: [], meio: [], perto: [] };
    for (let s = 0; s < 3; s++) {
      const P = await praca(24, { semente: s, raio: [4, 45], sabem: false }); P.player.dead = true; P.player.pos.x = 190;
      P.E.list.forEach(e => { e.corpo.visto = true; }); P.passo(0.5);         // na tela, como js/corpos.js marcaria
      let antes = P.E.list.map(e => [e.group.position.x, e.group.position.z, e.group.rotation.y, 0, 0]);
      P.passo(40, () => {
        P.player.pos.x -= 4.5 * DT;
        P.E.list.forEach((e, i) => {
          const q = e.group.position, a = antes[i], d = Math.hypot(q.x - a[0], q.z - a[1]), w = Math.abs(Math.atan2(Math.sin(e.group.rotation.y - a[2]), Math.cos(e.group.rotation.y - a[2])));
          passo = Math.max(passo, d); giro = Math.max(giro, w / DT);
          // meio segundo de marcha firme: soma de quadros, e só quem não parou nem virou
          a[3] += d; a[4]++; if (d < 0.01 || w / DT > 0.6) { a[3] = 0; a[4] = 0; }
          if (a[4] === 30) { const longe = P.player.pos.distanceTo(q); if (!e.heavy) anda[longe > 125 ? 'longe' : longe > 65 && longe < 115 ? 'meio' : longe < 55 ? 'perto' : 'fora']?.push(a[3] / 0.5); a[3] = 0; a[4] = 0; }
          a[0] = q.x; a[1] = q.z; a[2] = e.group.rotation.y;
        });
      });
    }
    const v = Object.fromEntries(Object.entries(anda).map(([k, x]) => [k, resumo(x)]));
    t.diagnostic(JSON.stringify({ passo, giro, v, n: Object.values(anda).map(x => x.length) }));
    assert.ok(passo <= 2.6 * DT * 1.6 + 0.01, `andou ${(passo * 100).toFixed(1)} cm num quadro`);
    assert.ok(giro <= 8, `girou a ${giro.toFixed(1)} rad/s`);
    for (const k of ['longe', 'meio', 'perto']) {
      assert.ok(anda[k].length >= 20, `pré-condição: ${anda[k].length} marchas ${k}`);
      assert.ok(Math.abs(v[k].med - 1.9) <= 0.12, `${k}, a ronda anda a ${v[k].med.toFixed(2)} m/s (é 1,90)`);
    }
  });

  it('o guarda de um lugar distante dorme: não pensa, não olha o chão, não anda. E acorda', async () => {
    let chao = 0; const planos = Array.from({ length: 20 }, (_, i) => ({ x: i * 3, z: 0, dorme: 220 }));
    const P = await praca(20, { planos, sabem: false, deps: { heightAt: () => { chao++; return 0; }, groundAt: () => { chao++; return 0; } } });
    P.player.dead = true; P.passo(2);                         // de pé e andando
    P.player.pos.x = 330; P.passo(1); const onde = P.E.list.map(e => e.group.position.clone()), c = contador(P); chao = 0;
    P.passo(20, () => c.olhar());
    assert.equal(c.maior, 0, 'pensou dormindo'); assert.equal(chao, 0, `${chao} consultas ao chão`);
    assert.ok(P.E.list.every((e, i) => e.group.position.distanceTo(onde[i]) === 0), 'andou dormindo');
    P.player.pos.x = 180; P.passo(12, () => c.olhar());
    const andou = P.E.list.filter((e, i) => e.group.position.distanceTo(onde[i]) > 1).length;
    assert.ok(andou >= 15, `só ${andou} de 20 acordaram`);
  });

  it('beco sem saída com a tropa inteira dentro: uma busca de rota por quadro, e todos saem', async t => {
    const P = await praca(16, { semente: 1, raio: [0.5, 5], sabem: false }); P.player.dead = true;
    // parede em U, aberta para o lado oposto ao destino
    const m = (x0, x1, z0, z1) => ({ x0, x1, y0: 0, y1: 3, z0, z1 }), W = P.S.walls; W.push(m(-7, 7, 6, 6.4), m(-7.4, -7, -2, 6.4), m(7, 7.4, -2, 6.4));
    P.S.collide = (p, r) => { for (let i = 0; i < W.length; i++) { const b = W[i], nx = Math.max(b.x0, Math.min(b.x1, p.x)), nz = Math.max(b.z0, Math.min(b.z1, p.z)), dx = p.x - nx, dz = p.z - nz, d = Math.hypot(dx, dz); if (d < r && d > 1e-6) { p.x = nx + dx / d * r; p.z = nz + dz / d * r; } } };
    let buscas = 0; const it0 = W[Symbol.iterator]; W[Symbol.iterator] = function () { buscas++; return it0.call(this); };   // só a busca percorre a lista com for...of
    P.E.list.forEach(e => { const p = e.group.position; p.z = Math.max(0, Math.min(5, p.z)); e.home = { x: 0, z: 16 }; e.waypoints = [{ x: (e.id % 4) * 3 - 4.5, z: 14 + (e.id >> 2) * 3 }]; e.wpIdx = 0; });
    let maior = 0, total = 0;
    P.passo(75, () => { maior = Math.max(maior, buscas); total += buscas; buscas = 0; });
    const fora = P.E.list.filter(e => e.group.position.z > 7).length; t.diagnostic(JSON.stringify({ maior, total, fora }));
    assert.ok(total >= 16, `pré-condição: ${total} buscas`);
    assert.equal(maior, 1, `${maior} buscas no mesmo quadro`);
    assert.ok(fora >= 15, `${fora} de 16 deram a volta na parede`);
  });
});
