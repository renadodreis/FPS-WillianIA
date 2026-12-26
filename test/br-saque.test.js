/* ================================================================
   BAÚ, ESPÓLIO E GOLEM NA PARTIDA ONLINE, no jogo de verdade: o que está no chão se
   vê, a tecla E abre, e a bolsa e o HUD mudam do que o cartão diz. Porta 29061.

   RÉGUAS: a tecla é a do teclado (CDP); a bolsa é lida antes e depois e comparada
   com os cartões que a página mostrou; os números do HUD saem do DOM; o chão é a
   malha desenhada (helpers/quinas-do-bau.js); o corpo do golem é o boneco dele no
   instante em que cai. A regra do servidor é de test/bau-servidor.test.js.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('socket.io-client');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');
const { quinasDosBaus, pior, vistosNaRuina, ouroAVista } = require('./helpers/quinas-do-bau');
const { instalarLevar } = require('./helpers/levar');

const dorme = ms => new Promise(r => setTimeout(r, ms));
const instalar = () => {
  const G = window.__game, MP = window.__MP, $ = id => document.getElementById(id), C = window.__cartoes = [];
  new MutationObserver(l => { for (const m of l) { for (const n of m.addedNodes) C.push({ n, txt: n.textContent, de: performance.now(), ate: null }); for (const n of m.removedNodes) { const c = C.find(o => o.n === n); if (c) c.ate = performance.now(); } } }).observe($('brToast'), { childList: true });
  window.__bolsa = () => ({ kits: G.inventory.medkits, granadas: G.inventory.nades, colete: Math.round(MP.player.armor), balas: G.arsenal.reduce((n, a) => n + a.reserve, 0),
    armas: G.arsenal.flatMap((a, i) => (a.locked ? [] : [i])), cartoes: C.length,
    tela: [+$('medCount').textContent, +$('nadeCount').textContent, Math.round((parseFloat($('armorFill').style.width) || 0) / 100 * MP.player.armorMax), $('weaponName').textContent, +($('ammoReserve').textContent.replace(/\D/g, '') || 0)],
    jogo: [G.inventory.medkits, G.inventory.nades, Math.round(MP.player.armor), G.gun.name, G.gun.melee ? 0 : G.gun.reserve] });
  /* o item solto a menos de 3,4 m voa para a mão em ~0,5 s: sem pegá-lo ANTES, a granada da ruína entrava na conta do baú */
  window.__limpaBolsa = () => { const P = MP.player.pos;
    for (const p of G.Pickups.actives()) if (Math.hypot(p.root.position.x - P.x, p.root.position.z - P.z) < 6) G.Pickups.recolher(p, true);
    G.inventory.medkits = G.inventory.nades = 0; MP.player.armor = 0; MP.player.health = MP.player.maxHealth; };
  /* quantos fachos nascem em (x, z), no desenho que vai para a placa */
  window.__fachoEm = (x, z) => { const f = MP.scene.getObjectByName('fachos-de-loot'), m = f.instanceMatrix.array; let n = 0; for (let i = 0; i < (f.visible ? f.count : 0); i++) if (Math.hypot(m[i * 16 + 12] - x, m[i * 16 + 14] - z) < 0.1) n++; return n; };
  window.__quadro = () => new Promise(r => requestAnimationFrame(r));
  /* a rede ruim, no socket de verdade: o que chega do servidor atrasa `ms`, ou fica preso e chega de uma vez, sempre na ordem */
  const ws = MP.socket.io.engine.transport.ws, chega = ws.onmessage, diz = MP.centerMsg, V = window.__rede = { ms: 0, presas: null, pedidos: {}, ditos: [] };
  ws.onmessage = e => { if (V.presas) V.presas.push(e); else if (V.ms) setTimeout(() => chega.call(ws, e), V.ms); else chega.call(ws, e); };
  V.soltar = () => { const l = V.presas; V.presas = null; for (const e of l) chega.call(ws, e); };
  MP.socket.onAnyOutgoing(ev => { V.pedidos[ev] = (V.pedidos[ev] || 0) + 1; if (V.aoPedir) V.aoPedir(ev); });
  MP.centerMsg = function (txt) { V.ditos.push(txt); return diz.apply(this, arguments); };
};
/* o que a bolsa ganhou, e o que os cartões disseram que ela ganhou */
const ganhou = (a, d) => ({ kits: d.kits - a.kits, granadas: d.granadas - a.granadas, colete: d.colete - a.colete, armas: d.armas.filter(i => !a.armas.includes(i)).length });
function dito(cartoes) {
  const r = { kits: 0, granadas: 0, colete: 0, armas: 0 };
  for (const t of cartoes) {
    if (/^🔫/.test(t)) r.armas += Math.max(1, t.split(' · ').length - (/(comum|raro|épico|lendário)$/.test(t) ? 1 : 0));
    const n = /(\d+)/.exec(t); if (/cheia|cheios/.test(t)) continue;
    if (/kits? médico/.test(t)) r.kits += n ? +n[1] : 1; if (/granada/.test(t)) r.granadas += n ? +n[1] : 1; if (/armadura/.test(t)) r.colete += +n[1];
  }
  return r;
}

describe('Saque na partida online', { skip: !CHROME && 'Chrome não encontrado', timeout: 400000 }, () => {
  let h, bot, vitima, pulso;
  before(async () => {
    h = await bootGame({ port: 29061, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300' } });
    vitima = io(`http://localhost:${h.port}`, { transports: ['websocket'] });
    await new Promise(r => vitima.once('init', r)); vitima.emit('hello', { nick: 'Vitima' });
    bot = await startBRMatch(h, { flags: { cidade: false, gas: 'off' } });
    await h.play(instalarLevar); await h.play(instalar);
    pulso = setInterval(() => vitima.emit('state', { pos: vitima.onde || [60, 3, 60], rotY: 0 }), 1000);
  });
  after(async () => { clearInterval(pulso); if (vitima) vitima.close(); if (bot) bot.close(); if (h) await h.close(); });

  it('todos assentam no chão desenhado, e só inclina quem está em ladeira', async () => {
    const r = (await h.play(quinasDosBaus, 'br')).sort((a, b) => pior(b) - pior(a)), forte = r.find(b => b.key === 's0');
    console.log(`      ${r.length} baús; pior quina a ${pior(r[0])} m do chão; o do castelo inclina ${forte.torto}°`);
    assert.ok(r.length >= 60); assert.ok(pior(r[0]) <= 0.1, JSON.stringify(r.slice(0, 3))); assert.ok(forte.torto < 1, 'o do castelo está na escada');
  });

  it('aberto, o ouro se vê de metade ou mais dos lugares de pé em volta', async () => {
    const r = await h.play(ouroAVista, 'br'), parte = b => b.veem / (b.lugares || 1), costas = r.filter(b => b.lugares < 5 || parte(b) < 0.5);
    console.log(`      ${r.length} baús; o pior é visto de ${JSON.stringify(r.sort((a, b) => parte(a) - parte(b))[0])}`);
    assert.deepEqual(costas, []);
  });

  it('a tecla E abre: ouro à vista, a bolsa e o HUD ganham o que os cartões dizem', async () => {
    const alvos = await h.play(() => { const P = window.__MP.player.pos; return window.__BR_debug.crates.filter(c => !c.opened && c.key !== 'torre').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)).slice(0, 6).map(c => c.key); });
    const R = [], falhou = [];
    for (const key of alvos) {
      const a = await h.play(async k => {
        const c = window.__BR_debug.crates.find(o => o.key === k), s = Math.sin(c.dado.ry), z = Math.cos(c.dado.ry), y = d => window.__game.groundAt(c.x + s * d, c.z + z * d, c.g.position.y + 0.6);
        await window.__levar(c.x + s * 12, y(12), c.z + z * 12); await window.__quadro(); const facho = window.__fachoEm(c.x, c.z);
        await window.__levar(c.x + s * 1.3, y(1.3), c.z + z * 1.3); window.__limpaBolsa(); await new Promise(r => setTimeout(r, 200));
        return { facho, aviso: document.getElementById('brHint').textContent, ...window.__bolsa() };
      }, key);
      await h.page.keyboard.press('e');
      const d = await h.play(async k => {
        const c = window.__BR_debug.crates.find(o => o.key === k), t0 = performance.now(); let ouro = 0, antes = t0;
        while (performance.now() - t0 < 2500) { await window.__quadro(); const t = performance.now(); if (c.opened && c.lid.rotation.x < -0.8 && c.loot.visible) ouro += t - antes; antes = t; }
        return { ouro, aberto: c.opened, cheio: c.loot.visible, ...window.__bolsa(), novos: window.__cartoes.map(o => o.txt) };
      }, key);
      const cartoes = d.novos.slice(a.cartoes), g = ganhou(a, d), diz = dito(cartoes);
      R.push({ key, aberto: d.aberto, ouro: Math.round(d.ouro), g, balas: d.balas - a.balas, cartoes });
      if (!d.aberto || a.facho !== 1 || d.cheio || !/ABRIR BAÚ/.test(a.aviso) || !cartoes.length) falhou.push(['não abriu, ou não se vê', key, a.facho, a.aviso]);
      if (JSON.stringify(g) !== JSON.stringify(diz)) falhou.push(['cartão e bolsa divergem', key, g, diz, cartoes]);
      if (JSON.stringify(d.tela) !== JSON.stringify(d.jogo)) falhou.push(['HUD e jogo divergem', key, d.tela, d.jogo]);
    }
    for (const r of R) console.log(`      ${r.key}: ouro ${r.ouro} ms; ${JSON.stringify(r.g)}, ${r.balas} balas; ${r.cartoes.join(' | ')}`);
    assert.equal(R.length, 6); assert.deepEqual(falhou, []);
    assert.ok(R.every(r => r.ouro >= 300), 'o ouro some antes de ser visto'); assert.ok(R.some(r => r.g.armas) && R.some(r => r.balas > 0));
    const lidos = await h.play(() => window.__cartoes.filter(c => c.ate).map(c => c.ate - c.de));
    console.log(`      cartão na tela por ${(Math.min(...lidos) / 1000).toFixed(1)} s ou mais`); assert.ok(Math.min(...lidos) >= 2000);
  });

  /* antes: com dois toques, o segundo pedido voltava "já aberto" e a tela dizia BAÚ JÁ SAQUEADO a quem acabara de abri-lo;
     com a resposta a mais de 3 s, o cliente desistia, pedia de novo, ouvia o mesmo e os itens se perdiam */
  it('com a rede ruim quem abriu leva o que é dele, uma vez só, e não lê que o baú já foi saqueado', async () => {
    const R = [], noBau = () => h.play(async () => {
      const MP = window.__MP, P = MP.player.pos, c = window.__BR_debug.crates.filter(o => !o.opened && o.key !== 'torre').sort((p, q) => Math.hypot(p.x - P.x, p.z - P.z) - Math.hypot(q.x - P.x, q.z - P.z))[0], s = Math.sin(c.dado.ry), z = Math.cos(c.dado.ry);
      await window.__levar(c.x + s * 1.3, window.__game.groundAt(c.x + s * 1.3, c.z + z * 1.3, c.g.position.y + 0.6), c.z + z * 1.3); window.__limpaBolsa(); await new Promise(r => setTimeout(r, 200));
      window.__rede.pedidos = {}; window.__rede.ditos = []; return { key: c.key, ...window.__bolsa() };
    });
    const conta = async (nome, a) => {
      const d = await h.play(k => ({ aberto: window.__BR_debug.crates.find(o => o.key === k).opened, ...window.__bolsa(), novos: window.__cartoes.map(o => o.txt), pedidos: window.__rede.pedidos.openChest, ditos: window.__rede.ditos }), a.key), cartoes = d.novos.slice(a.cartoes);
      R.push({ nome, aberto: d.aberto, pedidos: d.pedidos, ganhou: ganhou(a, d), disse: dito(cartoes), cartoes, saqueado: d.ditos.filter(t => /SAQUEADO/.test(t)).length });
    };
    let a = await noBau(); await h.play(() => { window.__rede.ms = 900; });
    for (let i = 0; i < 2; i++) { await h.page.keyboard.press('e'); await dorme(450); }
    await dorme(2000); await h.play(() => { window.__rede.ms = 0; }); await dorme(1000); await conta('dois toques, com 0,9 s de atraso', a);
    a = await noBau(); await h.play(() => { window.__rede.presas = []; });
    await h.page.keyboard.press('e'); await dorme(3400); await h.play(() => window.__rede.soltar()); await dorme(1500); await conta('a resposta chega 3,4 s depois', a);
    for (const r of R) console.log(`      ${r.nome}: ${r.pedidos} ${r.pedidos > 1 ? 'pedidos' : 'pedido'}; ${r.aberto ? 'abriu' : 'não abriu'}; ${r.cartoes.join(' | ') || 'nada na bolsa'}`);
    for (const r of R) { assert.equal(r.saqueado, 0, `${r.nome}: leu que o baú já foi saqueado`); assert.ok(r.aberto && r.cartoes.length, r.nome); assert.deepEqual(r.ganhou, r.disse, r.nome); }
    assert.deepEqual(R.map(r => r.pedidos), [1, 2]);
  });

  /* quem vem andando vê o baú um passo antes de o servidor saber: o pedido chegava com a posição do passo de trás, era
     recusado, e o baú só abria na segunda tentativa, 0,7 s depois do aperto. Aqui: 1,8 s onde NÃO se vê (o rastro do servidor
     vence), um passo de 0,3 m ou menos para onde se vê, e o E no mesmo instante */
  it('quem chega andando e aperta E no primeiro passo em que vê o baú o abre na hora', async () => {
    const casos = await h.play(() => {
      const G = window.__game, D = window.__BR_debug, P = window.__MP.player.pos, out = [], v = P.clone();
      const pisa = (c, a, r) => { const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, y = G.groundAt(x, z, c.g.position.y + 0.6); v.set(x, y, z); G.Structures.collide(v, 0.42, 1.7); return Math.abs(y - c.g.position.y) < 0.7 && Math.hypot(v.x - x, v.z - z) < 0.01 ? [x, y, z] : null; };
      for (const c of [...D.crates].filter(o => !o.opened).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))) {
        let achou = null;
        for (let r = 0.9; r < 2.3 && !achou; r += 0.2) for (let k = 0; k < 96 && !achou; k++) {
          const a = k * Math.PI / 48, p = pisa(c, a, r), q = pisa(c, a + Math.PI / 48, r); if (!p || !q || Math.hypot(p[0] - q[0], p[2] - q[2]) > 0.3) continue;
          const ve = o => D.Baus.perto({ x: o[0], y: o[1], z: o[2] }) === c, vp = ve(p), vq = ve(q);
          // atrás do que tapa, e não na quina: mais dois passos para o mesmo lado e ele segue sem se ver
          if (vp !== vq) { const s = vp ? 1 : -1, fundo = pisa(c, a + (vp ? 1 : 0) * Math.PI / 48 + s * Math.PI / 24, r); if (fundo && !ve(fundo)) achou = { key: c.key, cego: vp ? q : p, visto: vp ? p : q }; }
        }
        if (achou) out.push(achou); if (out.length === 9) break;
      }
      return out;
    });
    const R = [], fora = [];
    for (const c of casos) { if (R.length === 3) break; const r = await h.play(async ({ key, cego, visto }) => {
      const b = window.__BR_debug.crates.find(o => o.key === key), P = window.__MP.player; await window.__levar(...cego);
      for (const t0 = performance.now(); performance.now() - t0 < 1800;) { P.pos.set(...cego); P.vel.set(0, 0, 0); await window.__quadro(); }
      // pedra e tronco empurram o corpo: só vale onde ele fica mesmo, e fica sem ver
      if (Math.hypot(P.pos.x - cego[0], P.pos.z - cego[2]) > 0.02 || window.__BR_debug.Baus.perto(P.pos) === b) return null;
      window.__rede.pedidos = {}; P.pos.set(...visto); P.vel.set(0, 0, 0);
      const t0 = performance.now(); document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e', bubbles: true }));
      while (!b.opened && performance.now() - t0 < 2500) { P.pos.set(...visto); await window.__quadro(); }
      return { key, passo: +Math.hypot(cego[0] - visto[0], cego[2] - visto[2]).toFixed(2), ms: b.opened ? Math.round(performance.now() - t0) : null, pedidos: window.__rede.pedidos.openChest };
    }, c); if (r) R.push(r); else fora.push(c.key); }
    console.log('      ' + R.map(r => `${r.key}: passo de ${r.passo} m, ${r.pedidos} pedido(s), abriu em ${r.ms} ms`).join('; ') + (fora.length ? `; sem cenário: ${fora}` : ''));
    assert.equal(R.length, 3, 'cenário: três baús com algo que os tape'); assert.deepEqual(R.filter(r => r.pedidos !== 1 || r.ms === null || r.ms > 500), []);
  });

  it('o facho do baú vai até 60 m, some ao lado dele, e apaga quando alguém o abre', async () => {
    const r = await h.play(() => {
      const P = window.__MP.player.pos, G = window.__game, volta = P.clone(), L = [...window.__BR_debug.crates].sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
      const de = c => Object.fromEntries([2, 5, 30, 58, 63].map(d => { P.set(c.x + d, G.groundAt(c.x + d, c.z, 999), c.z); G.Pickups.update(0, 1); return [d, window.__fachoEm(c.x, c.z)]; }));
      const out = { fechado: de(L.find(c => !c.opened)), aberto: de(L.find(c => c.opened)) }; P.copy(volta); return out;
    });
    console.log('      ' + JSON.stringify(r)); assert.deepEqual(r, { fechado: { 2: 0, 5: 1, 30: 1, 58: 1, 63: 0 }, aberto: { 2: 0, 5: 0, 30: 0, 58: 0, 63: 0 } });
  });

  /* a resposta do segundo pedido, o aceito, fica presa por 2,4 s: antes o cliente desistia aos 2 s, o espólio sumia do chão e nada entrava na bolsa */
  it('espólio: recusado, continua no chão; aceito, entram a sniper e a rajada, uma vez só, mesmo com a resposta perdida', async () => {
    const onde = await h.play(() => { const P = window.__MP.player.pos, G = window.__game, x = P.x + 40, z = P.z; return [x, G.groundAt(x, z, 999), z]; });
    vitima.onde = onde; for (let i = 0; i < 14; i++) { vitima.emit('state', { pos: onde, rotY: 0 }); await dorme(100); }
    vitima.emit('deathDrop', { pos: onde, items: [{ type: 'weapon', weapon: 6, ammo: 40, rarity: 'raro' }, { type: 'weapon', weapon: 7, ammo: 27, rarity: 'incomum' }, { type: 'med' }] });
    vitima.emit('died', { cause: { type: 'environment' } });
    await h.page.waitForFunction('window.__BR_debug.drops.size === 1', { timeout: 8000 });
    const r = await h.play(async p => {
      const G = window.__game, D = window.__BR_debug, P = window.__MP.player; for (const i of [6, 7]) { G.arsenal[i].locked = true; G.arsenal[i].reserve = 0; } window.__limpaBolsa();
      const a = window.__bolsa(), dr = [...D.drops.values()][0];
      P.pos.set(p[0] + 0.6, p[1], p[2]); P.vel.set(0, 0, 0);          // um salto: o servidor recusa por 1 s
      const t0 = performance.now(), V = window.__rede; let pedidos = 0, noChao = 0; V.aoPedir = ev => { if (ev === 'takeDrop' && ++pedidos === 2) { V.presas = []; setTimeout(V.soltar, 2400); } };
      while (performance.now() - t0 < 6000 && D.drops.size) { await new Promise(r => setTimeout(r, 50)); if (D.drops.size && dr.g.parent) noChao = Math.round(performance.now() - t0); }
      await new Promise(r => setTimeout(r, 300)); V.aoPedir = null; return { a, d: window.__bolsa(), pedidos, noChao, cartoes: window.__cartoes.slice(a.cartoes).map(c => c.txt) };
    }, onde);
    console.log(`      ${r.pedidos} pedidos, no chão por ${r.noChao} ms; ${JSON.stringify(ganhou(r.a, r.d))}, ${r.d.balas - r.a.balas} balas; ${r.cartoes.join(' | ')}`);
    assert.equal(r.pedidos, 3, 'recusado, perdido e repetido'); assert.deepEqual([6, 7].map(i => r.d.armas.includes(i)), [true, true], 'as armas 7 e 8 do espólio não abriram');
    assert.deepEqual(ganhou(r.a, r.d), { kits: 1, granadas: 0, colete: 0, armas: 2 }); assert.equal(r.d.balas - r.a.balas, 67); assert.deepEqual(r.d.tela, r.d.jogo);
  });

  it('o golem cai: aviso, facho e losango no mapa; o baú está fora do corpo e dá o que diz', async () => {
    await h.play(() => {
      const D = window.__BR_debug, b = document.getElementById('banner'); window.__golem = { banner: 0 };
      window.__MP.socket.once('bossDead', () => { const p = D.boss.group.position; window.__golem.corpo = [p.x, p.y, p.z]; });
      let t = performance.now(); setInterval(() => { const n = performance.now(); if (b.classList.contains('show') && /GOLEM ELIMINADO/.test(b.textContent)) window.__golem.banner += n - t; t = n; }, 50);
    });
    for (let i = 0; i < 60 && !await h.play(() => !!window.__golem.corpo); i++) { bot.emit('bossHit', { dmg: 150 }); await dorme(125); }
    await h.page.waitForFunction('window.__BR_debug.crates.some(c => c.key === "boss")', { timeout: 8000 });
    const v = await h.play(async quinas => {
      const D = window.__BR_debug, G = window.__game, c = D.crates.find(o => o.key === 'boss'), [x, , z] = window.__golem.corpo; await new Promise(r => setTimeout(r, 700));
      const P = window.__MP.player.pos, facho = window.__fachoEm(c.x, c.z), longe = Math.hypot(P.x - c.x, P.z - c.z), corpo = Math.hypot(c.x - x, c.z - z);
      const T = document.getElementById('brZoneMap') || [...document.querySelectorAll('canvas')].find(o => o.id && /zone/i.test(o.id)), L = window.__MP.CFG.WORLD_SIZE / 2, W = u => Math.round((u + L) / (2 * L) * T.width);
      const cor = [...T.getContext('2d').getImageData(W(c.x), W(c.z), 1, 1).data];
      // na frente dele: 1,4 m a leste, como era, dá na muralha em 7 de cada 100 lugares em que ele cai
      const s = Math.sin(c.dado.ry) * 1.3, k = Math.cos(c.dado.ry) * 1.3; await window.__levar(c.x + s, G.groundAt(c.x + s, c.z + k, c.g.position.y + 0.6), c.z + k); window.__limpaBolsa(); G.arsenal[4].locked = true; G.arsenal[4].reserve = 0; await new Promise(r => setTimeout(r, 200));
      return { facho, longe, corpo, cor, q: eval('(' + quinas + ')')('br').find(o => o.key === 'boss'), ...window.__bolsa() };
    }, quinasDosBaus.toString());
    await h.page.keyboard.press('e'); await dorme(1800);
    const d = await h.play(() => ({ ...window.__bolsa(), aberto: window.__BR_debug.crates.find(o => o.key === 'boss').opened, marca: window.__BR_debug.Baus.doGolem(), banner: window.__golem.banner, txt: window.__cartoes.map(c => c.txt) }));
    const cartoes = d.txt.slice(v.cartoes);
    console.log(`      baú a ${v.corpo.toFixed(1)} m do corpo, visto de ${v.longe.toFixed(0)} m; quinas ${v.q.quinas}; aviso por ${(d.banner / 1000).toFixed(1)} s; ${cartoes.join(' | ')}`);
    assert.ok(v.corpo >= 3.5, 'o baú está debaixo do corpo'); assert.equal(v.facho, 1, 'sem facho'); assert.ok(v.longe > 60, 'cenário: perto demais para provar o facho'); assert.ok(pior(v.q) <= 0.12, `quina a ${pior(v.q)} m`);
    assert.ok(v.cor[0] > 200 && v.cor[1] > 160 && v.cor[2] < 90, `sem losango dourado no mapa: ${v.cor}`); assert.ok(d.banner >= 2000);
    assert.ok(d.aberto && !d.marca, 'aberto, e a marca ficou'); assert.deepEqual(ganhou(v, d), { kits: 2, granadas: 0, colete: 50, armas: 1 }); assert.deepEqual(dito(cartoes), ganhou(v, d)); assert.deepEqual(d.tela, d.jogo);
  });

  it('o radar e o chão da partida não têm colete que ninguém pega', async () => {
    const r = await h.play(() => ({ noMapa: window.__game.Pickups.actives().filter(p => /colete|armor/.test(p.type)).length, aVista: window.__game.Pickups.actives().length }));
    console.log('      ' + JSON.stringify(r)); assert.equal(r.noMapa, 0);
  });

  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});

/* A RÉGUA é assentar TODOS de novo, em grupos soltos, na malha que está à vista: só os da cidade se mexem no jogo,
   e o resultado tem de ser este, na queda e na volta */
async function comoSeFossemTodos(caiu) {
  const [{ assentarBaus }, { ondeFica }] = await Promise.all([import('/js/chestmodel.js'), import('/js/baus.js')]), G = window.__game, MP = window.__MP, { Baus } = window.__BR_debug, agora = () => performance.now(), antes = Baus.lista.map(b => b.g.position.y);
  G.Structures.city.setState(caiu ? 'destroyed' : 'intact'); const t1 = agora(); Baus.cidade(caiu); const jogo = agora() - t1;
  const todos = Baus.lista.map(b => { const l = ondeFica(b.dado, caiu), group = new MP.THREE.Group(); group.rotation.y = b.dado.ry; group.position.set(l.x, l.y, l.z); return { ...l, group }; });
  const t2 = agora(); assentarBaus(MP.scene, todos, G.groundAt); const regua = agora() - t2, n = g => [...g.position.toArray(), g.rotation.x, g.rotation.y, g.rotation.z];
  return { n: todos.length, jogo, regua, mexeram: antes.filter((y, i) => y !== Baus.lista[i].g.position.y).length,
    diferentes: Baus.lista.filter((b, i) => n(b.g).some((v, k) => v !== n(todos[i].group)[k])).map(b => b.key) };
}

describe('Os baús quando a cidade cai no meio da partida', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h, bot;
  before(async () => {
    h = await bootGame({ port: 29062, worldSeed: 242, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300', CITY_DESTRUCTION_DELAY_MS: '15000', CITY_DESTRUCTION_IMPACT_DELAY_MS: '8500' } });
    bot = await startBRMatch(h, { flags: { gas: 'off', golem: false } }); await h.play(instalarLevar); await h.play(instalar);
  });
  after(async () => { if (bot) bot.close(); if (h) await h.close(); });

  it('o do heliponto desce com a torre, os da cidade pousam no que sobrou, e ele abre lá embaixo', async () => {
    const antes = await h.play(() => { const c = window.__BR_debug.crates.find(o => o.key === 'torre'); return { y: c.g.position.y, estado: window.__game.Structures.city.getState() }; });
    assert.notEqual(antes.estado, 'destroyed', 'cenário: a cidade já caiu');
    await h.page.waitForFunction('window.__game.Structures.city.getState() === "destroyed" && !window.__game.state.cinematic', { timeout: 90000 }); await dorme(2500);
    const C = await h.play(() => { const c = window.__game.Structures.city.center; return { x: c.x, z: c.z }; }), r = (await h.play(quinasDosBaus, 'br')).filter(b => Math.hypot(b.x - C.x, b.z - C.z) < 95).sort((a, b) => pior(b) - pior(a));
    const t = await h.play(() => { const c = window.__BR_debug.crates.find(o => o.key === 'torre'); return { y: c.g.position.y, solo: window.__MP.heightAt(c.x, c.z) }; });
    assert.ok(antes.y > 20 && Math.abs(t.y - t.solo) < 0.4, `o do heliponto ficou no ar, a ${(t.y - t.solo).toFixed(1)} m do chão`);
    const vistos = (await h.play(vistosNaRuina, 'br')).sort((a, b) => a.vistos - b.vistos);
    console.log(`      entre as ruínas desenhadas: ${vistos.map(b => `${b.key} ${b.vistos}/24`).join(', ')}`);
    assert.ok(vistos.length >= 2 && vistos[0].vistos >= 12, `escondido no entulho: ${JSON.stringify(vistos[0])}`);
    t.aviso = await h.play(async () => {
      const c = window.__BR_debug.crates.find(o => o.key === 'torre'); await window.__levar(c.x + 1.3, window.__game.groundAt(c.x + 1.3, c.z, c.g.position.y + 0.6), c.z); window.__game.arsenal[3].locked = true;
      return document.getElementById('brHint').textContent;
    });
    await h.page.keyboard.press('e'); await dorme(1200);
    const d = await h.play(() => ({ aberto: window.__BR_debug.crates.find(o => o.key === 'torre').opened, bazuca: !window.__game.arsenal[3].locked }));
    console.log(`      heliponto a ${antes.y.toFixed(1)} m -> ${t.y.toFixed(1)} m (relevo ${t.solo.toFixed(1)}); ${r.length} baús na cidade caída, pior quina a ${pior(r[0])} m; ${JSON.stringify(d)}`);
    assert.ok(pior(r[0]) <= 0.15, JSON.stringify(r.slice(0, 3))); assert.match(t.aviso, /ABRIR BAÚ/); assert.deepEqual(d, { aberto: true, bazuca: true });
  });

  it('só os da cidade são assentados de novo, e o resultado é o de assentar todos, na volta e na queda', async () => {
    const r = [];
    for (const caiu of [false, true, false, true]) r.push(await h.play(comoSeFossemTodos, caiu));
    assert.deepEqual(r.flatMap((x, i) => x.diferentes.map(k => `${k} com a cidade ${i % 2 ? 'no chão' : 'de pé'}`)), [], 'baú fora do lugar');
    const tempos = r.map(x => x.jogo / x.regua);
    console.log(`      ${r[0].n} baús, ${r.map(x => x.mexeram).join('/')} se mexem; tempo do jogo sobre o de assentar todos: ${tempos.map(t => t.toFixed(2)).join(' ')}`);
    assert.ok(r.every(x => x.n >= 40 && x.mexeram >= 2), 'cenário: ninguém na cidade'); assert.ok(Math.min(...tempos) < 0.6, 'assentou o mapa inteiro no quadro do ataque');
  });
});
