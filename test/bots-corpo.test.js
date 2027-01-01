'use strict';

/* ================================================================
   Os bots andam com CORPO (online-2). Somavam 45 cm por tique em linha reta sobre
   o relevo: no morro passavam 40 % do tempo dentro de parede, na cidade 3 %, e
   laje, casa e escada não existiam para eles.

   Tudo no laço real (`tickBots`), com um servidor de mentira que abre baú e conta
   acerto. ÂNCORA independente do código sob teste: a LISTA de caixas da semente
   (ponto dentro de caixa, e reta por marcha de 5 cm), e não a consulta de paredes,
   nem o mapa, nem a colisão que os bots usam. O castelo e a torre têm baú que só
   gente alcança (pátio e heliponto): ficam de fora.

   Reinjeções, uma de cada vez, com o caso que fica vermelho: a queda reta de antes
   (20,85 % dentro de parede no morro); sem o empurrão das paredes (3,77 % no castelo);
   sempre em linha reta (15 de 900 presos nos cantos); sem o grafo do morro (nenhum baú
   de lá, 473 de 1 280 no par de baús); sem a procura da saída (118 de 900); sem pular
   (5); sem passos curtos (2); a casa do mapa do outro lado do muro (3); a saída do
   morro em reta (3); sem replanejar quem empaca (3); sem as portas estreitas (s31, s32
   e s34 fechados); trocando de baú a cada tique (39 de 1 280); por cima do vão
   entre dois móveis (1 de 1 280); a descida da beirada conferida só no meio (4 presos entre a caixa d'água e a parede); a rota alisada sem o carro (o caminhão atravessado); o
   caminho refeito a cada parada (nunca chega à laje); dois andares da escada como um só
   (18 a 23 s no poço da torre, contra 11); baú aberto através da parede; faca medida só
   em planta (golpe de 4,1 m abaixo); a beira da cratera num tique (38 m/s); e a cidade
   que nunca cai (passa a 5,7 m do meio do lote vazio).
   ================================================================ */

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const Bots = require(path.join(__dirname, '..', 'scripts', 'bots.js'));
const { mulberry32 } = require(path.join(__dirname, '..', 'server.js'));

const SEMENTE = 4163524149, TQ = 0.1;
const perto = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/* as caixas que seguram corpo (ou bala), em casas de 4 m */
function grade(caixas) {
  const m = new Map();
  for (const c of caixas) for (let i = Math.floor(c.x0 / 4); i <= Math.floor(c.x1 / 4); i++) for (let j = Math.floor(c.z0 / 4); j <= Math.floor(c.z1 / 4); j++) {
    const k = i * 100003 + j; if (!m.has(k)) m.set(k, []); m.get(k).push(c);
  }
  return (x, y, z) => (m.get(Math.floor(x / 4) * 100003 + Math.floor(z / 4)) || []).find(c => x > c.x0 + 1e-3 && x < c.x1 - 1e-3 && y > c.y0 && y < c.y1 && z > c.z0 + 1e-3 && z < c.z1 - 1e-3);
}

describe('Bots com corpo', () => {
  let geo, T, dentro, escombro, barra, lugares;
  before(async () => {
    geo = await Bots.createBotWorldGeometry(SEMENTE); T = geo.terrain;
    const paredes = geo.solids.intact.walls, C = T.CITY, F = geo.solids.mundo.plano.forte;
    dentro = grade(paredes.filter(w => !w.noCollide)); escombro = grade(geo.solids.destroyed.walls.filter(w => !w.noCollide)); barra = grade(paredes.filter(w => !w.noBullet));
    lugares = { morro: [452, 537, -36, 86], cidade: [C.x - 60, C.x + 60, C.z - 60, C.z + 60], castelo: [F.x - 45, F.x + 45, F.z - 45, F.z + 45] };
  });
  const tapado = (a, b) => { const n = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / 0.05); for (let i = 1; i < n; i++) if (barra(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, a.z + (b.z - a.z) * i / n)) return true; return false; };

  /* um mundo com `n` bots; `abre(bot, baú)` diz o que o servidor responde, e `evento` ouve o resto */
  function mundo(n, rng, { baus = [], abre = () => true, evento = () => {} } = {}) {
    const w = Object.assign(Bots.createBotWorld(), { terrain: T, solids: geo.solids, obstacles: geo.obstacles, plan: { zone: [] } });
    for (const c of baus) w.chests.set(c.key, c);
    for (let i = 0; i < n; i++) {
      const s = { emit: (ev, d) => evento(b, ev, d), volatile: { emit() {} }, timeout: () => ({ emit(ev, { key }, cb) {
        const c = w.chests.get(key); if (ev !== 'openChest' || !c || !abre(b, c)) return cb(null, { ok: false });
        w.chests.delete(key); cb(null, { ok: true, items: [{ type: 'weapon', weapon: 0, ammo: 60 }] });
      } }) };
      const b = Bots.resetBotForMatch(Bots.createBotState(i, s, rng)); w.bots.push(Object.assign(b, { id: 'b' + i, phase: 'FALL', y: 140 }));
    }
    return w;
  }
  const naoAbre = c => c.key === 's0' || c.key === 'torre';

  for (const lugar of ['morro', 'cidade', 'castelo']) it(`${lugar}: ninguém entra em parede, ninguém fica preso, e nenhum passo que o servidor recuse`, () => {
    const [x0, x1, z0, z1] = lugares[lugar]; let amostras = 0, ruins = 0, presos = 0, veloz = 0; const onde = [];
    for (const partida of [1, 2, 3]) {
      const rng = mulberry32(partida * 7919), w = mundo(8, rng, { baus: geo.baus.filter(c => !naoAbre(c)), evento(b, ev, d) {
        if (ev === 'shotHit') { const a = w.bots.find(o => o.id === d.targetId); if (a) Bots.onBotHit(w, a, { ...d, dmg: 0.01, shooterId: b.id }, w.lastT); }
        else if (ev === 'shotFired') for (const o of w.bots) if (o !== b) Bots.onPlayerFired(w, o, { ...d, shooterId: b.id }, w.lastT);
      } });
      w.plan = { zone: [{ x0: (x0 + x1) / 2, z0: (z0 + z1) / 2, nx: (x0 + x1) / 2, nz: (z0 + z1) / 2, r0: 75, r1: 75, t0: 0, t1: 1e9 }] };
      for (const b of w.bots) { b.x = x0 + rng() * (x1 - x0); b.z = z0 + rng() * (z1 - z0); }
      const de = w.bots.map(() => null);
      for (let k = 0; k < 900; k++) {
        const antes = w.bots.map(b => ({ x: b.x, y: b.y, z: b.z, fase: b.phase })); Bots.tickBots(w, k * TQ, rng);
        w.bots.forEach((b, i) => {
          const a = antes[i]; veloz = Math.max(veloz, perto(a, b) / TQ / 55, Math.abs(b.y - a.y) / TQ / 120);
          if (b.phase !== 'PLAY') return;
          amostras++; const c = [0.4, 1, 1.5].map(h => dentro(b.x, b.y + h, b.z)).find(Boolean);
          if (c) { ruins++; if (onde.length < 3) onde.push([b.x, b.y, b.z].map(v => v.toFixed(2)).join(' ')); }
          /* parado sem motivo: 8 s no mesmo metro e pouco, sem alvo e sem estar caindo */
          if (!de[i] || perto(de[i], b) > 1.2 || b.targetId != null) de[i] = { x: b.x, z: b.z, k }; else if (k - de[i].k === 80) { presos++; onde.push('preso em ' + [b.x, b.y, b.z].map(v => v.toFixed(1)).join(' ')); }
        });
      }
    }
    assert.ok(amostras > 15000, `só ${amostras} amostras`);
    assert.ok(ruins / amostras <= 0.005, `${lugar}: ${(100 * ruins / amostras).toFixed(2)} % do tempo dentro de parede (${onde.join('; ')})`);
    assert.equal(presos, 0, onde.join('; '));
    assert.ok(veloz < 1, `passo de ${(veloz * 100).toFixed(0)} % do que o servidor recusa`);
  });

  /* caía reto até o relevo, por dentro do prédio */
  it('quem salta em cima da cidade, do morro ou do castelo pousa no telhado, e não dentro da casa', () => {
    const rng = mulberry32(17); let telhado = 0, n = 0; const ruins = [];
    for (const [x0, x1, z0, z1] of Object.values(lugares)) for (let i = 0; i < 250; i++, n++) {
      const w = mundo(1, rng), [b] = w.bots; b.x = x0 + rng() * (x1 - x0); b.z = z0 + rng() * (z1 - z0);
      for (let k = 0; b.phase === 'FALL' && k < 200; k++) { Bots.tickBots(w, k * TQ, rng); if ([0.4, 1, 1.5].some(h => dentro(b.x, b.y + h, b.z))) { ruins.push([b.x, b.y, b.z].map(v => v.toFixed(1)).join(' ')); break; } }
      if (b.y > T.heightAt(b.x, b.z) + 2) telhado++;
    }
    assert.deepEqual(ruins, []);
    assert.ok(telhado > n / 8, `só ${telhado} de ${n} pousaram em telhado, laje ou muralha`);
  });

  it('andando sozinho, chega a cada baú que diz alcançar e abre no mesmo andar, sem parede no meio', () => {
    const meus = Bots.bausDoBot(geo.baus, T), rng = mulberry32(99), falhas = [];
    assert.deepEqual(geo.baus.filter(c => !meus.includes(c)).map(c => c.key), ['s0', 'torre']);
    for (const c of meus) {
      let aberto = null;
      const w = mundo(1, rng, { baus: [c], abre: b => (aberto = { x: b.x, y: b.y, z: b.z }) }), [b] = w.bots, a = rng() * 6.283, r = 25 + rng() * 35;
      b.x = Math.max(-538, Math.min(538, c.x + Math.cos(a) * r)); b.z = Math.max(-538, Math.min(538, c.z + Math.sin(a) * r)); b.y = c.y + 60;
      for (let k = 0; k < 1500 && !aberto; k++) Bots.tickBots(w, k * TQ, rng);
      if (!aberto) falhas.push(`${c.key} não aberto, parou em ${[b.x, b.y, b.z].map(v => v.toFixed(1)).join(' ')}`);
      else if (perto(aberto, c) > 2.3 || Math.abs(aberto.y - c.y) > 1.6) falhas.push(`${c.key} aberto de longe`);
      else if (tapado({ x: aberto.x, y: aberto.y + 1.5, z: aberto.z }, { x: c.x, y: c.y + 0.5, z: c.z })) falhas.push(`${c.key} aberto através da parede`);
    }
    assert.deepEqual(falhas, []);
  });

  /* encostado do lado de fora da casa, ou debaixo da laje, a menos de 2,2 m em planta: abria dali mesmo */
  it('não abre o baú do outro lado da parede nem o do andar de cima: dá a volta', () => {
    const rng = mulberry32(31), falhas = []; let casos = 0;
    for (const c of Bots.bausDoBot(geo.baus, T)) for (let k = 0; k < 36; k++) {
      const a = k * 0.1745, r = 1.5 + rng() * 0.6, b0 = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
      b0.y = T.heightAt(b0.x, b0.z);
      if (Math.max(Math.abs(b0.x), Math.abs(b0.z)) > 538 || !T.caminhos.corpo.cabe(b0.x, b0.y, b0.z) || !(Math.abs(b0.y - c.y) > 1.6 || tapado({ ...b0, y: b0.y + 1.5 }, { x: c.x, y: c.y + 0.5, z: c.z }))) continue;
      let aberto = null; const w = mundo(1, rng, { baus: [c], abre: b => (aberto = { x: b.x, y: b.y, z: b.z }) }), [b] = w.bots; Object.assign(b, b0, { phase: 'PLAY' }); casos++;
      for (let i = 0; i < 900 && !aberto; i++) Bots.tickBots(w, i * TQ, rng);
      if (!aberto) falhas.push(`${c.key}: em 90 s não abriu, saindo de ${[b0.x, b0.y, b0.z].map(v => v.toFixed(1)).join(' ')}`);
      else if (Math.abs(aberto.y - c.y) > 1.6 || tapado({ ...aberto, y: aberto.y + 1.5 }, { x: c.x, y: c.y + 0.5, z: c.z })) falhas.push(`${c.key}: aberto de ${[aberto.x, aberto.y, aberto.z].map(v => v.toFixed(1)).join(' ')}`);
    }
    assert.ok(casos > 60, `só ${casos} lugares medidos`);
    assert.deepEqual(falhas, []);
  });

  /* de um lado, um baú; do outro, outro: dando a volta na casa, o segundo ficava mais perto a cada passo */
  it('de qualquer ponto de qualquer laje do morro ele sai andando', async t => {
    const m = (await import('../js/favela.js')).montadaDe(T.heightAt), alvos = [geo.baus.find(c => c.key === 'm1'), { x: 440, z: 22 }], presos = []; let pontos = 0;
    for (const c of m.casas) for (let x = c.x0 + 0.1; x < c.x1; x += 0.6) for (let z = c.z0 + 0.1; z < c.z1; z += 0.6) {
      const y = T.groundAt(x, z, 1e3); if (y - T.heightAt(x, z) < 1.5 || !cabeEm(x, y, z)) continue;
      const b = { x, y, z, vy: 0, ida: null, espera: 0 }, a = alvos[pontos++ % 2]; let foi = false;
      for (let k = 0; k < 450 && !foi; k++) { T.caminhos.tique([]); foi = T.caminhos.andar(b, a, k * TQ).como === 'chegou' || Math.hypot(b.x - x, b.z - z) > 6 || Math.abs(b.y - y) > 3; }
      if (!foi) presos.push(`${c.id} em ${[b.x, b.y, b.z].map(v => v.toFixed(1)).join(' ')}`);
    }
    t.diagnostic(`${pontos} pontos de pé em ${m.casas.length} casas`); assert.ok(pontos > 5000, 'cenário');
    assert.deepEqual(presos.slice(0, 3), [], `${presos.length} de ${pontos}: 45 s sem sair do lugar`);
  });

  it('entre dois baús, escolhe um e vai', () => {
    const rng = mulberry32(3), noMorro = Bots.bausDoBot(geo.baus, T).filter(c => T.heightAt.favela.dentro(c.x, c.z, 2)); let casos = 0; const falhas = [];
    for (const a of noMorro) for (const b of noMorro) for (let i = 0; i < 40 && a.key < b.key && perto(a, b) < 60; i++, casos++) {
      const w = mundo(1, rng, { baus: [a, b] }), [q] = w.bots, g = rng() * 6.283, r = rng() * 30;
      Object.assign(q, { x: Math.min(538, (a.x + b.x) / 2 + Math.cos(g) * r), z: (a.z + b.z) / 2 + Math.sin(g) * r, y: Math.max(a.y, b.y) + 30 });
      for (let k = 0; k < 700 && w.chests.size > 1; k++) Bots.tickBots(w, k * TQ, rng);
      if (w.chests.size > 1) falhas.push(`${a.key} e ${b.key}, parado em ${[q.x, q.y, q.z].map(v => v.toFixed(1)).join(' ')}`);
    }
    assert.ok(casos > 500, `só ${casos} casos medidos`);
    assert.equal(falhas.length, 0, `${falhas.length} de ${casos} vezes, 70 s sem abrir nenhum dos dois: ${falhas.slice(0, 3).join('; ')}`);
  });

  /* a caça a um humano parado em `h`, com o bot de faca; devolve de onde saiu o primeiro golpe */
  function caca(b0, h, rng) {
    let golpe = null; const w = mundo(1, rng, { evento(b, ev) { if (ev === 'shotHit') golpe ||= { x: b.x, y: b.y, z: b.z }; } }), [b] = w.bots;
    Object.assign(b, b0, { phase: 'PLAY' });
    for (let k = 0; k < 900 && !golpe; k++) {
      Bots.observePlayerUpdate(w.observedPlayers, { id: 'h', pos: [h.x, h.y, h.z], ship: false, chute: false }, k * TQ);
      if (k % 30 === 5) Bots.onPlayerFired(w, b, { shooterId: 'h', weapon: 'FUZIL', fromPos: [h.x, h.y + 1.5, h.z] }, k * TQ);
      Bots.tickBots(w, k * TQ, rng);
    }
    return { golpe, b };
  }
  const longe = (g, h) => Math.hypot(perto(g, h), g.y - h.y) > 2.81;
  const cabeEm = (x, y, z) => T.caminhos.corpo.cabe(x, y, z);

  it('persegue quem está em cima: sobe a escada, e só dá a facada no mesmo andar', () => {
    const rng = mulberry32(5), falhas = []; let subiu = 0;
    for (const c of geo.baus.filter(b => T.heightAt.favela.dentro(b.x, b.z, 2) && b.y > T.heightAt(b.x, b.z) + 2)) {
      /* na rua, a 15–35 m: ao alcance do ouvido */
      let x, z; do { x = 452 + rng() * 85; z = -36 + rng() * 122; } while (Math.abs(perto({ x, z }, c) - 25) > 10 || !T.heightAt.favela.dentro(x, z) || !cabeEm(x, T.heightAt(x, z), z));
      const { golpe, b } = caca({ x, z, y: T.heightAt(x, z) }, c, rng);
      if (!golpe) falhas.push(`${c.key}: em 90 s ficou em ${[b.x, b.y, b.z].map(v => v.toFixed(1)).join(' ')}`);
      else if (longe(golpe, c)) falhas.push(`${c.key}: facada de ${(c.y - golpe.y).toFixed(1)} m abaixo`);
      else subiu++;
    }
    assert.deepEqual(falhas, []);
    assert.ok(subiu >= 5, `só ${subiu} lugares altos medidos`);
  });

  /* a distância da faca era só em planta: de baixo, ele parava e esfaqueava quem estava na beira da laje, com a reta livre e 3 m entre os dois */
  it('embaixo da beira de uma laje, ponte ou muralha: não esfaqueia quem está em cima; se há por onde, sobe', () => {
    const rng = mulberry32(8), falhas = []; let casos = 0, subiu = 0;
    for (const { x0, x1, z0, z1, y, ramp, superficie } of T.platforms.slice()) {
      if (ramp || superficie || Math.min(x1 - x0, z1 - z0) < 1.2) continue;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      for (const [hx, hz, bx, bz] of [[x0 + 0.45, mz, x0 - 1.6, mz], [x1 - 0.45, mz, x1 + 1.6, mz], [mx, z0 + 0.45, mx, z0 - 1.6], [mx, z1 - 0.45, mx, z1 + 1.6]]) {
        const de = T.heightAt(bx, bz), h = { x: hx, y: T.groundAt(hx, hz, y + 0.2), z: hz }, b0 = { x: bx, y: de, z: bz };
        if (h.y !== y || y - de < 2.2 || y - de > 6 || Math.abs(T.groundAt(bx, bz, de) - de) > 0.05 || !cabeEm(hx, y, hz) || !cabeEm(bx, de, bz) || [1, 1.6].some(a => tapado({ ...b0, y: de + 1.5 }, { ...h, y: y + a }))) continue;
        const sobe = T.caminhos.alcanca(h); if (!sobe && casos >= 40) continue;
        casos++; const { golpe, b } = caca(b0, h, rng), onde = `de ${[bx, de, bz].map(v => v.toFixed(1)).join(' ')} para ${(y - de).toFixed(1)} m acima`;
        if (golpe && longe(golpe, h)) falhas.push(`${onde}: facada de ${(y - golpe.y).toFixed(1)} m abaixo`);
        else if (sobe && !golpe) falhas.push(`${onde}: em 90 s ficou em ${[b.x, b.y, b.z].map(v => v.toFixed(1)).join(' ')}`);
        else if (sobe) subiu++;
      }
    }
    assert.ok(casos >= 30 && subiu >= 2, `só ${casos} beiras medidas, ${subiu} com subida`);
    assert.deepEqual(falhas, []);
  });

  /* o beco de 1,5 m entre a cerca e a casa caía entre os meios de duas casas do mapa: 1,4 % dos cantos prendiam o bot para sempre */
  it('posto de pé em qualquer canto rente a uma parede, ele sai dali', () => {
    const rng = mulberry32(5), paredes = geo.solids.intact.walls.filter(w => !w.noCollide && w.y1 - w.y0 > 0.5), { cx, cz } = geo.solids.mundo.cidade, falhas = []; let casos = 0;
    while (casos < 900) {
      const p = paredes[Math.floor(rng() * paredes.length)], x = p.x0 - 1.2 + rng() * (p.x1 - p.x0 + 2.4), z = p.z0 - 1.2 + rng() * (p.z1 - p.z0 + 2.4), y = T.groundAt(x, z, p.y0 + rng() * 1.5 + 0.2);
      if (Math.max(Math.abs(x), Math.abs(z)) > 537 || y < T.heightAt(x, z) - 0.05 || y > T.heightAt(x, z) + 14 || !cabeEm(x, y, z)) continue;
      if (Math.abs(x - cx + 7) < 2.5 && Math.abs(z - cz + 7) < 2 && y < T.heightAt(x, z) + 2) continue;      // o vão fechado debaixo da escada da torre: não se entra nele
      const w = mundo(1, rng), [b] = w.bots, g = rng() * 6.283, para = [Math.max(-530, Math.min(530, x + Math.cos(g) * 60)), Math.max(-530, Math.min(530, z + Math.sin(g) * 60))];
      Object.assign(b, { phase: 'PLAY', x, y, z }); casos++; let saiu = false;
      for (let k = 0; k < 400 && !saiu; k++) { b.wp = para; Bots.tickBots(w, k * TQ, rng); saiu = Math.hypot(b.x - x, b.z - z) > 12 || Math.hypot(b.x - para[0], b.z - para[1]) < 3.2; }
      if (!saiu) falhas.push(`${[x, y, z].map(v => v.toFixed(1)).join(' ')}: em 40 s ficou em ${[b.x, b.y, b.z].map(v => v.toFixed(1)).join(' ')}`);
    }
    assert.ok(falhas.length <= casos * 0.002, `${falhas.length} de ${casos} presos: ${falhas.slice(0, 6).join('; ')}`);
  });

  /* rente a um muro a casa dele é tapada, e o caminho nasce na vizinha: sem passar por ela ele raspava na barraca, a 1 m do muro, para sempre */
  it('no beco entre a barraca e o muro do acampamento, e entre os pneus e a loja do posto: sai para qualquer lado', () => {
    const rng = mulberry32(5), presos = []; let casos = 0;
    for (const [x0, x1, px, z0, z1] of [[-12.9, -12.75, 0.05, 334.6, 337.6], [155.2, 157.6, 0.3, 451.2, 455]]) for (let x = x0; x < x1; x += px) for (let z = z0; z < z1; z += 0.6) {      // no beco ele só cabe em 20 cm
      const y = T.groundAt(x, z, T.heightAt(x, z) + 1); if (!cabeEm(x, y, z)) continue;
      for (const g of [0.7, 3.9]) {
        const w = mundo(1, rng), [b] = w.bots, para = [x + Math.cos(g) * 60, z + Math.sin(g) * 60]; Object.assign(b, { phase: 'PLAY', x, y, z }); casos++; let saiu = false;
        for (let k = 0; k < 400 && !saiu; k++) { b.wp = para; Bots.tickBots(w, k * TQ, rng); saiu = Math.hypot(b.x - x, b.z - z) > 12; }
        if (!saiu) presos.push([x, z, g].map(v => v.toFixed(1)).join(' '));
      }
    }
    assert.ok(casos > 30, `só ${casos}`); assert.deepEqual(presos, [], `de ${casos}`);
  });

  it('carro atravessado no caminho: dá a volta, sem passar por dentro da lataria', () => {
    const rng = mulberry32(13), planta = { buggy: [1.73, 0.73], esportivo: [1.82, 0.74], caminhao: [2.54, 1.03] }, falhas = [], C = T.CITY; let casos = 0;
    for (let i = 0; i < 400 && casos < 30; i++) {
      const tipo = Object.keys(planta)[i % 3], x = C.x + (rng() * 2 - 1) * 70, z = C.z + (rng() * 2 - 1) * 70, g = rng() * 6.283, ux = Math.cos(g), uz = Math.sin(g);
      if (![-9, -6, -3, 0, 3, 6, 9].every(k => [-3, 0, 3].every(l => { const px = x + ux * k - uz * l, pz = z + uz * k + ux * l; return cabeEm(px, T.heightAt(px, pz), pz); }))) continue;
      casos++;
      const w = mundo(1, rng), [b] = w.bots, yaw = Math.atan2(-uz, ux) + Math.PI / 2, para = [x + ux * 9, z + uz * 9]; let dentroDele = 0, k = 0;      // atravessado: o comprido do carro de través no caminho
      Object.assign(b, { phase: 'PLAY', x: x - ux * 9, z: z - uz * 9 }); b.y = T.heightAt(b.x, b.z);
      Bots.applyVehicleFleet(w, [{ v: 0, tipo, pos: [x, T.heightAt(x, z) + 0.55, z], ry: yaw }]);
      for (; k < 300 && Math.hypot(b.x - para[0], b.z - para[1]) > 3.2; k++) {
        b.wp = para; Bots.tickBots(w, k * TQ, rng);
        const dx = b.x - x, dz = b.z - z, c = Math.cos(yaw), n = Math.sin(yaw); if (Math.abs(dx * c - dz * n) < planta[tipo][0] && Math.abs(dx * n + dz * c) < planta[tipo][1]) dentroDele++;
      }
      if (dentroDele || k === 300) falhas.push(`${tipo} em ${x.toFixed(1)} ${z.toFixed(1)}: ${dentroDele} tiques dentro${k === 300 ? ', não chegou em 30 s' : ''}`);
    }
    assert.ok(casos >= 20, `só ${casos} casos`);
    assert.deepEqual(falhas, []);
  });

  /* o parapeito tem 1,1 m e o degrau vai a 0,65 m: sem o pulo, quem descia de paraquedas no alto da torre ficava lá até o gás */
  it('do alto da torre e dos telhados com parapeito, ele sai: pula a mureta e desce', () => {
    const rng = mulberry32(19), { cx, cz, lotes } = geo.solids.mundo.cidade, falhas = [];
    /* o segundo é o poço da escada da torre: quem cai nele pousa entre dois andares, e a volta da escada passa duas vezes na mesma planta */
    for (const [x, z, h, r = 3, s = 90, n = 4] of [[cx, cz, 60], [cx - 6.7, cz - 6.3, 60, 1.5, 15, 30], ...lotes.map(l => [l.volume.x, l.volume.z, l.volume.h])]) for (let i = 0; i < n; i++) {
      const w = mundo(1, rng), [b] = w.bots; Object.assign(b, { x: x + (rng() * 2 - 1) * r, z: z + (rng() * 2 - 1) * r, y: 130 });
      let k = 0; for (; b.phase !== 'PLAY'; k++) Bots.tickBots(w, k * TQ, rng);
      const y0 = b.y, fim = k + s * 10, alto = () => b.y - T.heightAt(b.x, b.z); if (alto() < 2) continue;
      for (; k < fim && alto() > 1.2; k++) { b.wp = [cx + 60, cz + 60]; Bots.tickBots(w, k * TQ, rng); }
      if (k === fim) falhas.push(`${[x, z].map(v => v.toFixed(0)).join(' ')} (telhado a ${h.toFixed(0)} m): pousou em ${y0.toFixed(1)} e ${s} s depois está em ${[b.x, b.y, b.z].map(v => v.toFixed(1)).join(' ')}`);
    }
    assert.deepEqual(falhas, []);
  });

  /* a beira da cratera é um degrau de até 32 m: vencê-la num tique dava 324 m/s, e o servidor recusa acima de 120 */
  it('sai da cratera do vulcão escalando, na velocidade de gente', () => {
    const rng = mulberry32(23), { lavaX, lavaZ } = T.VOLCANO, falhas = [];
    for (const [dx, dz] of [[0, 0], [5, 3], [-6, 2], [2, -7], [-4, -5]]) {
      const w = mundo(1, rng), [b] = w.bots; Object.assign(b, { x: lavaX + dx, z: lavaZ + dz, y: 140 }); let veloz = 0, k = 0;
      for (; k < 1500 && (b.phase !== 'PLAY' || perto(b, { x: lavaX, z: lavaZ }) < 60); k++) { const y = b.y, caindo = b.phase === 'FALL'; b.wp = [lavaX + 90, lavaZ]; Bots.tickBots(w, k * TQ, rng); if (!caindo) veloz = Math.max(veloz, (b.y - y) / TQ); }
      if (k === 1500 || veloz > 25) falhas.push(`${dx} ${dz}: ${veloz.toFixed(0)} m/s para cima${k === 1500 ? ', não saiu' : ''}`);
    }
    assert.deepEqual(falhas, []);
  });

  /* nada no caminho: o passo é o de sempre, 45 cm em linha reta, com a cota do chão. A pedra BAIXA
     (`seixo`, js/obstaculos.js) não empurra ninguém, mas se pisa nela: nos 70 m de qualquer campo da
     semente há uma (não sobra lugar sem), e o chão ali é o topo DESENHADO dela (a malha). */
  /* o topo da malha pela conta de cada triângulo (baricêntrica em planta), não pela função do jogo */
  const topo = (ml, x, z) => { let y = -Infinity;
    for (let i = 0; i < ml.length; i += 9) {
      const ax = ml[i], az = ml[i + 2], bx = ml[i + 3], bz = ml[i + 5], cx = ml[i + 6], cz = ml[i + 8];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (l1 >= 0 && l2 >= 0 && l1 + l2 <= 1) y = Math.max(y, l1 * ml[i + 1] + l2 * ml[i + 4] + (1 - l1 - l2) * ml[i + 7]);
    }
    return y; };
  it('em campo aberto anda exatamente como andava', t => {
    const cota = (x, z) => { let y = T.heightAt(x, z); for (const o of T.obstaclesNear(x, z)) if (o.seixo) y = Math.max(y, topo(o.malha, x, z)); return y; };
    const rng = mulberry32(11), livre = (x, z) => { for (let a = 0; a < 6.3; a += 0.1) for (let r = 0; r < 70; r += 3) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if ([0.4, 1.5].some(h => dentro(px, T.heightAt(px, pz) + h, pz)) || T.obstaclesNear(px, pz).some(o => !o.seixo && Math.hypot(o.x - px, o.z - pz) < o.r + 4)) return false; } return true; };
    let x, z; do { x = (rng() * 2 - 1) * 440; z = (rng() * 2 - 1) * 440; } while (perto({ x, z }, T.VOLCANO) < 190 || !livre(x, z));
    const w = mundo(1, rng), [b] = w.bots; Object.assign(b, { phase: 'PLAY', x, z, y: T.heightAt(x, z) });
    let medidos = 0, erro = 0, naPedra = 0;
    for (let k = 0; k < 600; k++) {
      const a = { x: b.x, z: b.z }; Bots.tickBots(w, k * TQ, rng);
      if (Math.hypot(b.x - x, b.z - z) > 60) { b.x = x; b.z = z; b.y = T.heightAt(x, z); b.wp = null; continue; }
      const dx = b.wp[0] - a.x, dz = b.wp[1] - a.z, d = Math.hypot(dx, dz), m = Math.min(0.45, d);
      erro = Math.max(erro, Math.hypot(a.x + dx / d * m - b.x, a.z + dz / d * m - b.z), Math.abs(b.y - cota(b.x, b.z))); medidos++;
      if (cota(b.x, b.z) > T.heightAt(b.x, b.z) + 0.02) naPedra++;
    }
    t.diagnostic(`${medidos} passos, ${naPedra} em cima de pedra baixa; erro ${erro} m`);
    assert.ok(medidos > 500, `só ${medidos} passos`);
    assert.ok(erro < 1e-9, `${erro} m fora do passo de sempre`);
  });

  /* a pedra BAIXA (js/obstaculos.js `seixo`) não empurra, mas se pisa: sem os pisos dela a sola
     andava até 0,52 m dentro da pedra desenhada */
  it('cruzando uma pedra baixa, a sola fica em cima da pedra desenhada', t => {
    const pedras = geo.obstacles.solidos.filter(o => o.seixo && o.y1 - T.heightAt(o.x, o.z) > 0.3 && T.slopeAt(o.x, o.z) < 0.25).slice(0, 20), ruins = [];
    let sobre = 0;
    for (const o of pedras) {
      const rng = mulberry32(3), w = mundo(1, rng), [b] = w.bots;
      Object.assign(b, { phase: 'PLAY', x: o.x - 6, z: o.z, y: T.heightAt(o.x - 6, o.z) });
      let fundo = 0, n = 0;
      for (let k = 0; k < 60; k++) {
        b.wp = [o.x + 20, o.z]; Bots.tickBots(w, k * TQ, rng);
        const y = topo(o.malha, b.x, b.z); if (y > -Infinity) { n++; fundo = Math.max(fundo, y - b.y); }
      }
      if (n >= 3) sobre++;
      if (fundo > 0.03 || b.x < o.x + 2) ruins.push(`(${o.x.toFixed(1)}, ${o.z.toFixed(1)}): sola ${fundo.toFixed(3)} m dentro, ${b.x < o.x + 2 ? 'não cruzou' : 'cruzou'}`);
    }
    t.diagnostic(`${pedras.length} pedras baixas acima de 0,3 m; o bot passou por cima de ${sobre}`);
    assert.ok(pedras.length >= 10 && sobre >= 10, `cenário: ${pedras.length} pedras, ${sobre} com o bot em cima`);
    assert.deepEqual(ruins, []);
  });

  it('cidade caída: quem estava no telhado desce com ele, e se passa por onde era prédio', () => {
    const lote = geo.solids.mundo.cidade.lotes.map(l => l.volume).find(v => v.h > 8 && !escombro(v.x, T.heightAt(v.x, v.z) + 1, v.z)), rng = mulberry32(21), w = mundo(1, rng), [b] = w.bots, alto = () => b.y - T.heightAt(b.x, b.z);
    Object.assign(b, { x: lote.x, z: lote.z, y: 120 });
    let k = 0; for (; b.phase !== 'PLAY'; k++) Bots.tickBots(w, k * TQ, rng);
    assert.ok(alto() > 8, `pousou a ${alto().toFixed(1)} m do chão, e não no telhado`);
    w.cityDestroyed = true;
    for (let i = 0; i < 40; i++, k++) { b.wp = [lote.x + 4, lote.z]; Bots.tickBots(w, k * TQ, rng); }
    assert.ok(alto() < 1.2, `ficou no ar, a ${alto().toFixed(1)} m do chão`);
    const atravessa = () => {
      let menor = Infinity; Object.assign(b, { x: lote.x - 14, z: lote.z, y: T.heightAt(lote.x - 14, lote.z), ida: null });
      for (let i = 0; i < 120; i++, k++) { b.wp = [lote.x + 14, lote.z]; Bots.tickBots(w, k * TQ, rng); menor = Math.min(menor, perto(b, lote)); }
      return menor;
    };
    const caida = atravessa(); w.cityDestroyed = false; const dePe = atravessa();
    assert.ok(caida < 2, `passou a ${caida.toFixed(1)} m do meio do lote vazio: deu a volta no prédio que não existe mais`);
    assert.ok(dePe > Math.min(lote.w, lote.d) / 2, `partida seguinte: passou a ${dePe.toFixed(1)} m do meio do prédio de pé`);
  });
});
