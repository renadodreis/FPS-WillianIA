/* ================================================================
   O AVIÃO DO SUPRIMENTO CAI COM UM FOGUETE, E A CARGA CAI ONDE ELE CAIR
   (js/eventos.js, frente ARMAS). Solo de verdade, laço do jogo.

   ÂNCORAS, nenhuma da conta testada: a malha DESENHADA do avião (o
   Raycaster do three na malha das peças do evento, com os ossos postos), o
   foguete de verdade disparado pela arma (mirando adiante do avião, como o
   jogador mira), e onde a caixa e o avião acabaram no chão.
   Antes: bala e foguete atravessavam o avião, e ele não caía.
   Porta 4231.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('o avião do suprimento abatido', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 4231, online: false });
    await h.page.waitForFunction('window.__game.EventosVista && window.__game.Eventos', { timeout: 60000 });
  });
  after(async () => { if (h) await h.close(); });

  /* começa um suprimento com o jogador em (0, 40) e leva o avião até `u` (metros do ponto de soltura) */
  const comecar = u => h.play(u => {
    const G = window.__game, QA = window.QA, E = G.Eventos;
    if (E.atual) E.recomecar();
    QA.reset(0, 40); QA.MP.player.invulnUntil = 1e9;
    const ev = E.comecar('suprimento');
    if (!ev) return null;
    while (ev.u < u) QA.tick(1);
    return { x: ev.x, z: ev.z, y: ev.y, dx: ev.dx, dz: ev.dz, alto: ev.alto, fase: ev.fase };
  }, u);

  it('bala e foguete param na forma do avião, e ela fica por DENTRO do desenho (nunca para no ar antes dele)', async t => {
    const ev = await comecar(-200);
    assert.ok(ev, 'o suprimento não começou');
    const r = await h.play(() => {
      const G = window.__game, MP = window.QA.MP, T = MP.THREE, E = G.Eventos, A = E.cena.aviao, V = G.EventosVista;
      V.update(0, 0); V.raiz.updateWorldMatrix(true, true);
      const malha = V.malhas[0]; malha.skeleton.update(); malha.computeBoundingSphere && malha.computeBoundingSphere();
      const ray = new T.Raycaster(), o = new T.Vector3(), d = new T.Vector3(), alvo = new T.Vector3();
      let n = 0, antes = 0, pior = 0, centrais = 0, centraisLonge = 0;
      // de baixo, de lado e de frente: retas para pontos do casco e da asa no espaço do avião
      const pontos = [[0, 0, 0], [0, 0.5, 3], [0, 0, -2], [4, 2.0, 1], [-4, 2.0, 1], [9, 2.2, 0.8], [-9, 2.2, 0.8], [0, 0.4, -6]];
      for (const [px, py, pz] of pontos) for (let k = 0; k < 12; k++) {
        alvo.set(px, py, pz).applyQuaternion(A.q).add(new T.Vector3(A.x, A.y, A.z));
        const a = k / 12 * Math.PI * 2;
        o.set(alvo.x + Math.cos(a) * 40, alvo.y - 25 + (k % 3) * 20, alvo.z + Math.sin(a) * 40);
        d.copy(alvo).sub(o).normalize();
        ray.set(o, d); ray.far = 200;
        const hit = ray.intersectObject(malha, false)[0], tD = hit ? hit.distance : Infinity, tS = E.raio(o, d, 200);
        if (tD === Infinity) continue;
        // a hélice gira (osso próprio): a bala passa entre as pás, e o caso não a conta
        if (malha.geometry.attributes.skinIndex.getX(malha.geometry.index.getX(hit.faceIndex * 3)) !== 0) continue;
        n++;
        if (tS < tD - 0.02) { antes++; pior = Math.max(pior, tD - tS); }
        if (px === 0 && Math.abs(pz) <= 3) { centrais++; if (!(tS < tD + 0.3)) centraisLonge++; }
      }
      return { n, antes, pior: +pior.toFixed(3), centrais, centraisLonge };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.n > 60, `só ${r.n} retas bateram no desenho do avião`);
    assert.equal(r.antes, 0, `${r.antes} retas pararam ANTES do desenho (até ${r.pior} m no ar)`);
    assert.equal(r.centraisLonge, 0, `${r.centraisLonge} de ${r.centrais} retas no meio do casco passaram do desenho`);
  });

  it('um foguete mirado adiante dele: o avião cai, estoura no chão, e a caixa que estava a bordo assenta onde ele caiu', async t => {
    const ev = await comecar(-260);
    assert.ok(ev && ev.fase === 'aviao', 'cenário: o avião não estava no ar com a carga');
    const r = await h.play(() => {
      const G = window.__game, QA = window.QA, MP = QA.MP, T = MP.THREE, E = G.Eventos, A = E.cena.aviao, ev = E.atual;
      const gun = G.arsenal[3]; gun.locked = false; G.switchWeapon(3); QA.tick(70);
      gun.mag = 1; gun.reserve = 5; gun.reloading = false; gun.lastShot = -99;
      /* o ponto de encontro: onde o avião estará quando o foguete (60 m/s) chegar lá — mais perto,
         para o voo ser curto (u = -260 e o jogador abaixo da rota) */
      const olho = new T.Vector3(); MP.camera.getWorldPosition(olho);
      const v = new T.Vector3(ev.dx * 52, 0, ev.dz * 52), p0 = new T.Vector3(A.x, A.y, A.z), enc = new T.Vector3();
      let tt = 0;
      for (let k = 0; k < 40; k++) { enc.copy(p0).addScaledVector(v, tt + 2 / 60); tt = enc.distanceTo(olho) / G.Rockets.speed; }
      // o foguete cai 2,5 m/s² (js/rockets.js): mira acima, como o jogador aprende a mirar
      QA.aimAt(enc.x, enc.y + 0.6 + 0.5 * 2.5 * tt * tt, enc.z);
      const vivos = () => G.arsenal[3].mag;
      G.mouse.clicked = true; G.mouse.shooting = true; QA.tick(1); G.mouse.clicked = false; G.mouse.shooting = false;
      const saiu = vivos() === 0;
      let abatidoEm = -1, caiuEm = -1, onde = null;
      for (let q = 0; q < 60 * 14; q++) {
        QA.tick(1);
        if (abatidoEm < 0 && ev.abatido) abatidoEm = q;
        if (abatidoEm >= 0 && ev.caiu) { caiuEm = q; onde = { x: A.x, z: A.z }; break; }
      }
      QA.tick(5);
      const C = E.cena.caixas[0];
      return { saiu, abatidoEm, caiuEm, onde, soltura: { x: ev.x0 ?? null }, caixa: C.on ? { x: C.x, z: C.z, y: C.y, chao: G.heightAt(C.x, C.z) } : null,
        fase: ev.fase, fim: ev.fim, aviaoNoAr: A.on, foguetes: G.arsenal[3].mag + G.arsenal[3].reserve };
    });
    t.diagnostic(JSON.stringify(r));
    assert.ok(r.saiu, 'o foguete não saiu');
    assert.ok(r.abatidoEm >= 0, 'o foguete não derrubou o avião');
    assert.ok(r.caiuEm > r.abatidoEm, 'o avião não chegou ao chão');
    assert.equal(r.aviaoNoAr, false, 'o avião seguiu desenhado depois de cair');
    if (r.fim === 'perdido') return;   // caiu onde nenhuma caixa assenta (água, morro): a carga se perde, e o aviso diz
    assert.ok(r.caixa, 'a carga não apareceu no chão');
    assert.ok(Math.hypot(r.caixa.x - r.onde.x, r.caixa.z - r.onde.z) <= 25, `a caixa caiu a ${Math.hypot(r.caixa.x - r.onde.x, r.caixa.z - r.onde.z).toFixed(1)} m do avião`);
    assert.ok(Math.abs(r.caixa.y - r.caixa.chao) < 0.3, 'a caixa não assentou no chão');
    assert.equal(r.fase, 'chao');
  });

  it('sem foguete ele não cai: o mesmo cenário com bala de fuzil no casco deixa o avião voando', async () => {
    const ev = await comecar(-200);
    const r = await h.play(() => {
      const G = window.__game, QA = window.QA, E = G.Eventos, A = E.cena.aviao, ev = E.atual;
      const gun = G.arsenal[0]; gun.locked = false; G.switchWeapon(0); QA.tick(60);
      gun.mag = gun.magSize; QA.aimAt(A.x, A.y, A.z);
      G.mouse.shooting = true; QA.tick(30); G.mouse.shooting = false; QA.tick(30);
      return { abatido: !!ev.abatido || !!ev.caiu, noAr: A.on };
    });
    assert.ok(ev);
    assert.deepEqual(r, { abatido: false, noAr: true });
  });

  it('rede de segurança: nenhum pageerror', () => {
    assert.deepEqual(h.pageErrors, [], h.pageErrors.join(' | '));
  });
});
