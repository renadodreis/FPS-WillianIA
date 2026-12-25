/* ================================================================
   QA — baús do BR: modelo novo (tampa/fechadura) e placement fora de
   parede (não nascem DENTRO de estrutura). Porta própria 3262.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');

describe('Baús do BR — modelo e placement', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, host;
  const PORT = 3262;

  before(async () => {
    h = await bootGame({ port: PORT, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300' } });
    host = await startBRMatch(h, { serverPort: h.port });
  });
  after(async () => { if (host) host.close(); if (h) await h.close(); });

  it('todo baú tem o modelo novo (tampa com dobradiça, fechadura que brilha, tesouro dentro)', async () => {
    const r = await h.play(() => {
      const crates = window.__BR_debug.crates;
      let semLid = 0, semGlow = 0, semLoot = 0;
      for (const c of crates) {
        if (!c.lid || typeof c.lid.rotation !== 'object') semLid++;
        if (!c.glow || typeof c.glow.emissiveIntensity !== 'number') semGlow++;
        if (!c.loot || (!c.opened && !c.loot.visible)) semLoot++;
      }
      return { total: crates.length, semLid, semGlow, semLoot };
    });
    assert.ok(r.total >= 34, `poucos baús (${r.total})`);
    assert.equal(r.semLid, 0, `${r.semLid} baús sem tampa articulada`);
    assert.equal(r.semGlow, 0, `${r.semGlow} baús sem fechadura/brilho`);
    assert.equal(r.semLoot, 0, `${r.semLoot} baús sem pilha de tesouro visível`);
  });

  it('culling por distância é reaplicável sem mudar o estado do baú', async () => {
    const r = await h.play(() => {
      const dbg = window.__BR_debug, P = window.QA.MP.player.pos;
      if (typeof dbg.cullCrates !== 'function') return { api: false };
      const c = dbg.crates.find(item => !item.opened);
      const saved = P.clone();
      const state = { opened: c.opened, lidX: c.lid.rotation.x, loot: c.loot.visible };
      P.set(c.x + 261, c.g.position.y, c.z);
      dbg.cullCrates();
      const hiddenFar = !c.g.visible;
      P.set(c.x, c.g.position.y, c.z);
      dbg.cullCrates();
      const visibleNear = c.g.visible, sombras = [];
      c.g.traverse(o => { if (o.isMesh) sombras.push(o); });
      const perto = sombras.filter(o => o.castShadow).length;
      P.set(c.x + 120, c.g.position.y, c.z);
      dbg.cullCrates();
      const longe = c.g.visible ? sombras.filter(o => o.castShadow).length : -1;
      const unchanged = c.opened === state.opened &&
        c.lid.rotation.x === state.lidX && c.loot.visible === state.loot;
      P.copy(saved);
      dbg.cullCrates();
      return { api: true, hiddenFar, visibleNear, unchanged, perto, longe };
    });
    assert.equal(r.api, true, 'API interna de culling dos baús ausente');
    assert.equal(r.hiddenFar, true, 'baú a 261 m continuou no pipeline');
    assert.equal(r.visibleNear, true, 'baú próximo ficou oculto');
    assert.equal(r.unchanged, true, 'culling alterou abertura/loot do baú');
    /* 2026-12: a 120 m ele se vê, mas a sombra tem 4 px e custava 2 comandos por cascata */
    assert.deepEqual([r.perto, r.longe], [2, 0], `sombras a 0 e a 120 m: ${r.perto} e ${r.longe}`);
  });

  it('baú aberto mostra o INTERIOR saqueado: tampa gira, tesouro some, brilho apaga', async () => {
    /* abre um baú pelo protocolo REAL (host → servidor → broadcast chestOpened).
       2026-12: baú se abre de perto, então o anfitrião vai até ele antes (o servidor
       leva ~1 s para aceitar o salto); e o ouro fica à vista 0,9 s antes de sumir */
    const { key, pos } = await h.play(() => {
      const c = window.__BR_debug.crates.find(c => c.key.startsWith('c') && !c.opened);
      return { key: c.key, pos: [c.x + 1, c.g.position.y, c.z] };
    });
    for (let i = 0; i < 16; i++) { host.emit('state', { pos, rotY: 0 }); await new Promise(r => setTimeout(r, 100)); }
    await new Promise((res, rej) => host.timeout(5000).emit('openChest', { key },
      (e, d) => (e || !d || !d.ok) ? rej(new Error('openChest falhou: ' + (e || JSON.stringify(d)))) : res()));
    const abrindo = await h.play(async k => {
      const c = window.__BR_debug.crates.find(c => c.key === k), t0 = performance.now();
      while (!(c.opened && c.lid.rotation.x < -0.8) && performance.now() - t0 < 4000) await new Promise(r => requestAnimationFrame(r));
      const ouro = c.loot.visible;
      while (c.loot.visible && performance.now() - t0 < 8000) await new Promise(r => requestAnimationFrame(r));
      return ouro;
    }, key);
    assert.equal(abrindo, true, 'a tampa abriu e o ouro já tinha sumido: ninguém vê o que havia dentro');
    const r = await h.play(k => {
      const c = window.__BR_debug.crates.find(c => c.key === k);
      return { opened: c.opened, lidX: c.lid.rotation.x, lootVisible: c.loot.visible, glow: c.glow.emissiveIntensity };
    }, key);
    assert.equal(r.opened, true, 'cliente não marcou o baú como aberto');
    assert.ok(r.lidX < -0.8, `tampa não girou (rotation.x=${r.lidX})`);
    assert.equal(r.lootVisible, false, 'pilha de tesouro continuou visível depois de saqueado');
    assert.ok(r.glow < 0.3, `brilho não apagou (${r.glow})`);
  });

  it('nenhum baú nasce DENTRO de parede (placement empurrado pra fora)', async () => {
    const r = await h.play(() => {
      const { G } = window.QA;
      let worst = 0, worstKey = null, checked = 0;
      for (const c of window.__BR_debug.crates) {
        checked++;
        /* na altura do PRÓPRIO baú (era a do relevo): o do castelo fica no piso do pátio,
           metros acima da terra, e o do heliponto na laje. Todos entram na conta */
        const p = { x: c.x, y: c.g.position.y + 0.3, z: c.z };
        G.Structures.collide(p, 0.45, 0.6);           // oráculo: empurra pra fora de parede
        const push = Math.hypot(p.x - c.x, p.z - c.z);
        if (push > worst) { worst = push; worstKey = c.key; }
      }
      return { worst: +worst.toFixed(2), worstKey, checked };
    });
    assert.ok(r.checked >= 34, `só ${r.checked} baús checados`);
    assert.ok(r.worst < 0.4, `baú "${r.worstKey}" ainda dentro de parede (empurra ${r.worst} m)`);
  });

  it('o baú do heliponto (torre) segue no telhado (y>20) e fechado', async () => {
    const crate = await h.play(() => {
      const c = window.__BR_debug.crates.find(c => c.key === 'torre');
      return c ? { y: c.g.position.y, opened: c.opened } : null;
    });
    assert.ok(crate, 'baú da torre sumiu');
    assert.ok(crate.y > 20, `baú da torre no chão (y=${crate.y})`);
    assert.equal(crate.opened, false);
  });
});
