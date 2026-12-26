/* ================================================================
   TODO INIMIGO ENTREGA, E ENTREGA O QUE FALTA (js/recompensa.js, js/pickups.js).
   O dono: "morrem e não entregam nada, ou às vezes entregam". Medido antes: em
   260 mortes, 198 sem nada. Aqui morre gente de verdade nos módulos de verdade.
   ================================================================ */
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { importar } = require('./helpers/pve-mundo');
const { criarSolo, lcg } = require('./helpers/solo-node');

async function bolsa({ gun = {}, heightAt = () => 0, sites = [], baseSites = [], castle = null, ...resto } = {}) {
  const THREE = await import('three');
  const { createPickups } = await importar('pickups.js');
  const player = { pos: new THREE.Vector3(500, 0, 500), health: 100, maxHealth: 100, armor: 0, armorMax: 50, healPool: 0, dead: false };
  const inventory = { nades: 0, nadesMax: 5, medkits: 0, medkitsMax: 3, meat: 0, meatMax: 6 };
  const arma = { magSize: 30, mag: 30, reserve: 60, ...gun }, falas = [];
  const P = createPickups({ heightAt, SFX: { pickup() {} }, scene: new THREE.Scene(), Structures: { sites, baseSites, castle }, showBanner: m => falas.push(m),
    centerMsg: m => falas.push(m), getGun: () => arma, updateAmmoHUD() {}, updateInvHUD() {}, updateArmorHUD() {}, player, inventory, ...resto });
  let t = 0;
  return { P, player, inventory, arma, falas, passar(s) { for (let i = 0; i < s * 60; i++) P.update(1 / 60, t += 1 / 60); } };
}

describe('Todo inimigo entrega', () => {
  it('40 mortes, de todos os tipos: 40 itens', async () => {
    const W = await criarSolo({ noite: 1 });
    W.passo(1 / 30);
    let mortes = 0; const dir = { x: 0, y: 0, z: 1, clone() { return this; } };
    for (const e of [...W.Enemies.list.slice(0, 26), ...W.Skeletons.list, ...W.Night.list.slice(0, 3), ...W.Night.list.filter(c => c.ghost).slice(0, 4)]) {
      if (mortes === 40) break;
      e.alive = true; if (e.hp !== undefined) e.hp = 1;
      const antes = W.caidos.length;
      assert.equal(e.damage(9999, e.group.position, dir), true, 'não morreu');
      assert.equal(W.caidos.length, antes + 1, `${e.name || (e.ghost === undefined ? 'esqueleto' : e.ghost ? 'fantasma' : 'zumbi')} morreu e não entregou nada`);
      mortes++;
    }
    assert.equal(mortes, 40);
  });
});

describe('Entrega o que falta', () => {
  const R = importar('recompensa.js');
  const cheio = () => ({ player: { health: 100, maxHealth: 100, armor: 150 }, inventory: { nades: 5, nadesMax: 5, medkits: 3, medkitsMax: 3 }, gun: { magSize: 30, mag: 30, reserve: 200 } });
  const conta = async (quem, muda, n = 400) => {
    const { escolher } = await R, s = lcg(5), c = cheio(), saiu = {}; muda(c);
    for (let i = 0; i < n; i++) { const r = escolher(quem, c, s); saiu[r.tipo] = (saiu[r.tipo] || 0) + 1; }
    return { saiu, de: t => (saiu[t] || 0) / n };
  };
  for (const [falta, tipo, muda] of [
    ['munição', 'ammo', c => { c.gun.reserve = 0; c.gun.mag = 3; }],
    ['vida', 'med', c => { c.player.health = 20; c.inventory.medkits = 0; }],
    ['granada', 'nade', c => { c.inventory.nades = 0; }],
  ]) it(`sem ${falta}, o soldado entrega ${falta}`, async () => {
    const r = await conta('soldado', muda);
    assert.ok(r.de(tipo) > 0.9, JSON.stringify(r.saiu));
  });
  it('sem colete e com o resto cheio, o Executivo entrega colete', async () => {
    const r = await conta('executivo', c => { c.player.armor = 0; });
    assert.ok(r.de('colete2') + r.de('colete3') > 0.9, JSON.stringify(r.saiu));
  });
  /* de bolsa cheia, o baú deixava no chão a granada que não cabia ("GRANADAS CHEIAS 5/5"), em 3 de 4 baús. A régua é
     o que o jogador pega: cada item escolhido vai ao chão de verdade e ele passa por cima */
  it('o que cai cabe na bolsa: com tudo cheio, com lugar para um só, e com os iguais que já esperam no chão', async () => {
    const { CARREGA } = await R;
    for (const [nome, muda] of [['tudo cheio', () => {}], ['falta 1 granada', B => { B.inventory.nades = 4; }], ['falta 1 kit', B => { B.inventory.medkits = 2; }], ['sem colete', B => { B.player.armor = 0; }]])
      for (const quem of Object.keys(CARREGA)) for (let volta = 0; volta < 12; volta++) {
        const B = await bolsa({ gun: { reserve: 400 } }); Object.assign(B.inventory, { nades: 5, medkits: 3 }); B.player.armor = B.player.armorMax = 150; muda(B);
        for (let i = 0; i < 2; i++) B.P.drop({ x: i * 0.8, y: 0, z: 0 }, false, quem);
        const caiu = B.P.actives().map(p => p.type); B.player.pos.set(0.4, 0, 0); B.passar(3);
        assert.equal(caiu.length, 2); assert.deepEqual(B.P.actives().map(p => p.type), [], `${nome}, ${quem} deixou ${caiu}: ficou no chão`);
      }
  });
  it('raro é a qualidade: 6 % rara, 22 % boa, e nunca "nada"', async () => {
    const { escolher } = await R, s = lcg(9), q = [0, 0, 0];
    for (let i = 0; i < 5000; i++) q[escolher('zumbi', cheio(), s).q]++;
    assert.ok(q[2] / 5000 > 0.04 && q[2] / 5000 < 0.08, `rara ${q[2] / 50} %`);
    assert.ok(q[1] / 5000 > 0.18 && q[1] / 5000 < 0.26, `boa ${q[1] / 50} %`);
  });
});

describe('Dá para ver e pegar', () => {
  it('cai no piso em que o inimigo morreu, não no térreo', async () => {
    const B = await bolsa({ heightAt: () => 4 });
    B.P.drop({ x: 0, y: 12.2, z: 0 });
    B.passar(0.1);
    const [p] = B.P.actives();
    assert.ok(p.root.position.y > 12.2 && p.root.position.y < 13.2, `item a ${p.root.position.y.toFixed(1)} m, morte a 12,2 m`);
  });
  it('voa para quem chega a 3 m, some da mão e diz o que deu', async () => {
    const B = await bolsa();
    B.P.spawn({ x: 0, z: 0 }, 'ammo');
    B.player.pos.set(3, 0, 0); B.passar(2);
    assert.equal(B.P.actives().length, 0, 'continua no chão');
    assert.equal(B.arma.reserve, 60 + 45);
    assert.ok(B.falas.some(f => /munição/.test(f)), JSON.stringify(B.falas));
  });
  it('fica 80 s no chão, com o facho; depois de 90 some', async () => {
    const B = await bolsa();
    B.P.spawn({ x: 0, z: 0 }, 'med'); B.player.pos.set(20, 0, 0);
    B.passar(80); assert.equal(B.P.actives().length, 1, 'sumiu antes de 80 s');
    B.passar(12); assert.equal(B.P.actives().length, 0);
  });
  it('o que espera na cabana não some (sumia em 40 s, antes de alguém chegar)', async () => {
    const B = await bolsa({ sites: [{ type: 'cabana', x: 0, z: 0 }, { type: 'forte', x: 100, z: 0 }], baseSites: [{ x: 200, z: 0 }] });
    const tipos = B.P.actives().map(p => p.type).sort();
    assert.deepEqual(tipos, ['colete2', 'colete3', 'med']);
    B.passar(300);
    assert.equal(B.P.actives().length, 3);
  });
  /* quem parava em cima de uma granada, com a bolsa em 5/5, tinha a haste verde na frente da mira.
     A régua: o ponto mais alto DESENHADO da haste contra o olho de quem está de pé, 1,62 m */
  it('o facho não corta a mira de quem está perto, e o item que não cabe não sobe até o olho a distância nenhuma', async t => {
    const THREE = await import('three'), scene = new THREE.Scene(), B = await bolsa({ scene, groundAt: () => 0 }), m = new THREE.Matrix4(), v = new THREE.Vector3(), OLHO = 1.62;
    const topo = d => {
      B.player.pos.set(d, 0, 0); B.passar(1 / 60);
      const f = scene.getObjectByName('fachos-de-loot'), p = f.geometry.getAttribute('position'), anel = f.geometry.getAttribute('aAnel'); let y = 0;
      for (let n = 0; n < f.count; n++) { f.getMatrixAt(n, m); for (let i = 0; i < p.count; i++) if (!anel.getX(i)) y = Math.max(y, v.fromBufferAttribute(p, i).applyMatrix4(m).y); }
      return +y.toFixed(2);
    };
    B.P.spawn({ x: 0, z: 0 }, 'nade', 2); const cabe = [12, 8, 5].map(topo);
    B.inventory.nades = B.inventory.nadesMax; const naoCabe = [12, 8, 5, 3, 2.2, 1.2, 0.5].map(topo);
    B.P.recomecar(); B.inventory.nades = 0; B.P.entregar({ x: 0, y: 0, z: 0, itens: [['nade', 1]] }); const p = B.P.actives()[0].root.position; p.set(0, p.y, 0); const colado = topo(2);
    t.diagnostic(JSON.stringify({ cabe, naoCabe, colado }));
    assert.ok(cabe.every(y => y > OLHO + 0.5), `controle: de longe a haste se vê: ${cabe}`);
    assert.ok(naoCabe.every(y => y < OLHO - 0.1), `a granada que não cabe sobe a ${naoCabe} m`); assert.deepEqual(naoCabe.slice(-3), [0.04, 0.04, 0.04], 'a 2,2 m ainda há haste'); assert.ok(colado < 0.1, `o prêmio, a 2 m, sobe a ${colado} m`);
  });
  it('de faca na mão a munição espera, em vez de virar nada', async () => {
    const B = await bolsa({ gun: { melee: true, magSize: 1, reserve: 0 } });
    B.P.spawn({ x: 0, z: 0 }, 'ammo'); B.player.pos.set(1, 0, 0); B.passar(3);
    assert.equal(B.P.actives().length, 1); assert.equal(B.arma.reserve, 0);
  });
});

describe('Colete', () => {
  it('três níveis: 50, 100 e 150; o pior não troca o melhor', async () => {
    const B = await bolsa();
    for (const [tipo, max] of [['colete1', 50], ['colete2', 100], ['colete3', 150]]) {
      B.P.spawn({ x: 0, z: 0 }, tipo); B.player.pos.set(0.5, 0, 0); B.passar(2);
      assert.equal(B.player.armor, max); assert.equal(B.player.armorMax, max);
      B.player.pos.set(500, 0, 0); B.passar(0.1);
    }
    B.P.spawn({ x: 0, z: 0 }, 'colete1'); B.player.pos.set(0.5, 0, 0); B.passar(2);
    assert.equal(B.player.armor, 150, 'o colete leve tirou o pesado');
    assert.equal(B.P.actives().length, 1, 'o colete pior foi consumido à toa');
  });
  it('segura mais tiro: quantos de 12 até cair, com cada nível', async () => {
    const { armorAbsorb } = await importar('hitfeel-core.js');
    const tiros = a => { let v = 100, n = 0; while (v > 0) { const r = armorAbsorb(a, 12); a = r.armor; v -= r.dmg; n++; } return n; };
    const n = [0, 50, 100, 150].map(tiros);
    assert.deepEqual(n, [9, 13, 17, 21], `tiros até cair: ${n}`);
  });
  it('o colete do forte fica em cima do pátio, na chegada e no JOGAR DE NOVO', async () => {
    const B = await bolsa({ sites: [{ type: 'forte', x: 0, z: 0 }], castle: { floorY: 2.7 } });
    const y0 = () => B.P.actives().find(p => p.type === 'colete3'), y = () => y0().root.position.y;
    B.passar(0.1);
    assert.ok(y() > 2.7 && y() < 4, `colete a ${y().toFixed(2)} m, com o piso a 2,70: enterrado`);
    B.player.pos.set(2, 2.7, 2); B.passar(1); assert.ok(!y0(), 'pré-condição: pego');
    B.player.pos.set(500, 0, 0); B.P.recomecar();    // é assim que o reinício repõe (game.js)
    assert.ok(y() > 2.7, `reposto a ${y().toFixed(2)} m`);
  });
  it('na partida online nada disso existe: escudo de 50, e nenhum colete no chão', async () => {
    const B = await bolsa({ sites: [{ type: 'forte', x: 0, z: 0 }] });
    B.player.pos.set(2, 0, 2); B.passar(1);
    assert.equal(B.player.armor, 150, 'controle: no solo ele veste o do forte');
    global.window = { __BR_active: true };
    try {
      B.passar(0.1);
      assert.deepEqual([B.player.armor, B.player.armorMax], [50, 50]);
      B.player.armor = 0; B.P.spawn({ x: 2, z: 2 }, 'colete3'); B.passar(3);
      assert.equal(B.player.armor, 0, 'vestiu colete do solo na partida');
      const antes = B.P.actives().length;
      for (let i = 0; i < 20; i++) B.P.drop({ x: 90 + i, y: 0, z: 90 }, false, 'executivo');
      assert.ok(B.P.actives().length > antes, 'pré-condição: largou alguma coisa');
      assert.equal(B.P.actives().filter(p => /colete|armor/.test(p.type) && p.root.position.x > 80).length, 0);
    } finally { delete global.window; }
  });
  it('o prêmio da partida não fala em pontos, que lá ninguém vê: o que não cabe vira bala', async () => {
    const cenario = async partida => {
      let pts = 0; const B = await bolsa({ addScore: n => { pts += n; } });
      Object.assign(B.inventory, { nades: 5, medkits: 3 }); B.player.pos.set(1, 0, 0);
      if (partida) { global.window = { __BR_active: true }; B.passar(0.1); }
      try { B.P.entregar({ x: 0, y: 0, z: 0, pts: 2000, itens: [['med', 2], ['nade', 1]], titulo: 'VISITANTE ELIMINADO' }); B.passar(16); } finally { delete global.window; }
      assert.equal(B.P.entregas.length, 0, 'cenário: o prêmio não chegou');
      return { pts, bala: B.arma.reserve - 60, falas: B.falas.join(' | ') };
    };
    const solo = await cenario(false), sala = await cenario(true);
    assert.ok(solo.pts >= 2000 && /\+2000 pts/.test(solo.falas), `controle, no solo: ${JSON.stringify(solo)}`);
    assert.ok(!/pts/.test(sala.falas), `a partida prometeu pontos: ${sala.falas}`); assert.equal(sala.pts, 0);
    assert.ok(sala.bala > 0 && /munição/.test(sala.falas), `o que não coube sumiu: ${JSON.stringify(sala)}`);
  });
  it('quebrou: avisa por escrito, uma vez', async () => {
    const B = await bolsa();
    B.player.armor = 20; B.passar(0.2); B.player.armor = 0; B.passar(1);
    assert.equal(B.falas.filter(f => /COLETE QUEBROU/.test(f)).length, 1);
  });
});
