/* ================================================================
   OS TRÊS CAMINHOS DO TIRO USAM A MESMA TABELA (frente ARMAS, aceite 6).

   `fire()` sai por três lugares: o hitscan (no BR, as escopetas), o projétil
   do BR (`window.__BR_ballistics`: fuzil, DMR, plasma, AGULHA) e o ramo do
   foguete. Tudo aqui é o disparo de VERDADE, numa partida do BR: o jogador
   mira com a câmera e o clique sai pelo `fire()`; o alvo é um `extraTargets`
   (a interface do contrato) que só ANOTA o dano que chegou.

   ÂNCORA: a tabela das armas (js/weapons.js) lida por `danoNaDistancia`
   (js/hitfeel-core.js) e a curva dos explosivos (js/explosivo.js) — nunca o
   número que o próprio caminho calculou. O caso que pode falhar: um caminho
   esquecer a queda (o projétil do BR é o que nasce longe da conta do
   hitscan), ou o foguete com outra curva.
   Porta 4233.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame, startBRMatch } = require('./helpers/harness');

describe('os três caminhos do tiro, a mesma tabela', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h, host;
  before(async () => {
    h = await bootGame({ port: 4233, extraEnv: { COUNTDOWN_S: '1', NEXT_IN_S: '300' } });
    host = await startBRMatch(h, { serverPort: h.port, flags: { cidade: false } });
    await h.play(() => {
      const { G, MP } = window.QA, T = MP.THREE;
      for (const sk of G.Skeletons.list) { sk.alive = false; sk.group.visible = false; }
      for (const a of G.Animals.list) a.alive = false;
      MP.player.invulnUntil = 1e12;
      /* o alvo: uma pessoa de esferas, parada onde o teste mandar; o dano que chega fica anotado */
      const pe = new T.Vector3(), esf = [{ c: new T.Vector3(), r: 0.42, part: 'body' }];
      const alvo = { alive: false, enabled: true, golpes: [], pos: () => pe, hitSpheres: () => esf,
        damage(dano, onde, dir, cabeca, causa) { this.golpes.push({ dano, causa: causa || null }); return false; } };
      G.extraTargets.push(alvo);
      window.__alvo = { alvo, pe, esf };
      window.__ArmasT = { X: G.Grenades.Explosivo };
    });
  });
  after(async () => { if (host) host.close(); if (h) await h.close(); });

  /* põe o alvo a `d` m na frente, num rumo de chão limpo, e dispara a arma `i` nele */
  const disparar = (i, d, esperaS) => h.play(async (i, d, esperaS) => {
    const { G, MP } = window.QA, QA = window.QA, T = MP.THREE, A = window.__alvo, gun = G.arsenal[i];
    const olho = new T.Vector3();
    gun.locked = false; G.switchWeapon(i); QA.tick(70);
    gun.mag = gun.magSize; gun.reloading = false; gun.lastShot = -99;
    gun.spreadHip = 0; gun.spreadAds = 0;
    MP.camera.getWorldPosition(olho);
    let rumo = null;
    for (let a = 0; a < Math.PI * 2 && !rumo; a += 0.2) {
      const r = new T.Vector3(Math.sin(a), 0, -Math.cos(a));
      const alvoP = olho.clone().addScaledVector(r, d);
      const dir = alvoP.clone().sub(olho).normalize();
      if (MP.rayBlockedAt(olho, dir, d + 1) >= d + 0.9) rumo = r;
    }
    if (!rumo) return { semRumo: true };
    A.pe.copy(olho).addScaledVector(rumo, d); A.pe.y -= 1.0;
    A.esf[0].c.copy(A.pe); A.esf[0].c.y += 1.0;
    A.alvo.alive = true; A.alvo.golpes.length = 0;
    // a bala do BR cai (projDrop): o jogador mira acima, a conta da parábola na tabela da arma
    const tVoo = gun.projSpeed ? d / gun.projSpeed : 0, sobe = gun.projSpeed ? 0.5 * (gun.projDrop || 6) * tVoo * tVoo : 0;
    QA.aimAt(A.esf[0].c.x, A.esf[0].c.y + sobe, A.esf[0].c.z);
    QA.tick(1);
    G.mouse.clicked = true; G.mouse.shooting = true; QA.tick(1); G.mouse.clicked = false; G.mouse.shooting = false;
    const ate = performance.now() + esperaS * 1000;
    while (performance.now() < ate && !A.alvo.golpes.length) await new Promise(r => setTimeout(r, 30));
    await new Promise(r => setTimeout(r, 120));
    A.alvo.alive = false;
    return { golpes: A.alvo.golpes.slice(), arma: gun.name, dmg: gun.dmg, pellets: gun.pellets, projSpeed: gun.projSpeed || 0,
      // onde a reta entra na esfera (a face da frente, 0,42 m antes do centro): é aí que a distância conta
      tabela: window.__ArmasHit(gun, d - A.esf[0].r) };
  }, i, d, esperaS);

  before(async () => {
    // a tabela, lida do módulo da tabela (não do caminho do tiro)
    await h.play(async () => {
      const H = await import('/js/hitfeel-core.js');
      window.__ArmasHit = (gun, d) => H.danoNaDistancia(gun, d);
    });
  });

  for (const [i, nome, d] of [[0, 'fuzil (projétil do BR)', 20], [0, 'fuzil (projétil do BR)', 70], [2, 'DMR (projétil do BR)', 120], [4, 'plasma (projétil do BR)', 80]]) {
    it(`${nome} a ${d} m: o dano que chega é o da tabela na distância`, async t => {
      const r = await disparar(i, d, 3);
      t.diagnostic(JSON.stringify(r));
      assert.ok(!r.semRumo, 'cenário: nenhum rumo de chão limpo');
      assert.ok(r.projSpeed > 0, 'cenário: a arma não foi pelo projétil do BR');
      assert.equal(r.golpes.length, 1, 'o projétil não chegou no alvo (ou chegou duas vezes)');
      assert.ok(Math.abs(r.golpes[0].dano - r.tabela) < 0.02 * r.tabela + 0.01, `chegou ${r.golpes[0].dano}, a tabela dá ${r.tabela}`);
    });
  }

  for (const [i, nome, d] of [[1, 'TROVÃO (hitscan)', 6], [1, 'TROVÃO (hitscan)', 20], [7, 'RAJADA (hitscan)', 14]]) {
    it(`${nome} a ${d} m: cada chumbo dá o da tabela na distância`, async t => {
      const r = await disparar(i, d, 1);
      t.diagnostic(JSON.stringify({ ...r, golpes: r.golpes.length, primeiro: r.golpes[0] }));
      assert.ok(!r.semRumo, 'cenário: nenhum rumo de chão limpo');
      assert.equal(r.projSpeed, 0, 'cenário: a escopeta foi por projétil');
      assert.ok(r.golpes.length >= 1, 'nenhum chumbo chegou');
      const soma = r.golpes.reduce((s, g) => s + g.dano, 0);
      assert.ok(Math.abs(soma - r.tabela * r.pellets) < 0.02 * r.tabela * r.pellets + 0.01, `chegou ${soma} em ${r.golpes.length} golpes, a tabela dá ${r.pellets} × ${r.tabela}`);
    });
  }

  it('foguete (o ramo próprio) a 25 m: acerto direto, com o dano da curva dos explosivos', async t => {
    const r = await disparar(3, 25, 3);
    const curva = await h.play(() => window.__ArmasT.X.danoDaExplosao({ kind: 'BAZUCA', d: 0, alvo: 'bicho', direto: true }));
    t.diagnostic(JSON.stringify({ ...r, curva }));
    assert.ok(!r.semRumo, 'cenário: nenhum rumo de chão limpo');
    const explosao = r.golpes.filter(g => g.causa === 'explosao');
    assert.equal(explosao.length, 1, `o foguete não estourou no alvo (${JSON.stringify(r.golpes)})`);
    assert.equal(explosao[0].dano, curva);
  });

  it('rede de segurança: nenhum pageerror', () => {
    assert.deepEqual(h.pageErrors, [], h.pageErrors.join(' | '));
  });
});
