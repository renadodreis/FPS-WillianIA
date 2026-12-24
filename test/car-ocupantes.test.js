/* QUEM ESTÁ DE FORA VÊ QUEM DIRIGE. O carro ocupado (por outro jogador, ou por
   mim no monitor) mostra o corpo sentado e troca a chapa do vidro por fumê; vago,
   volta a ser o de sempre. Âncora: a tela. O motorista é achado por raio na malha
   desenhada, do lado de fora, contra tudo o que o carro desenha de opaco.
   De noite: o clarão da arma vira farol, sem mudar o número de luzes. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('motorista visto de fora', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 28490, flags: { cidade: false } });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE;
      await G.Car.ready; MP.player.invulnUntil = 1e9;
      /* fração dos raios, de fora, que batem no motorista antes de qualquer peça opaca */
      window.__ve = nome => {
        const v = G.Car.vehicles.find(x => x.cfg.name === nome), g = v.group, R = new T.Raycaster(), ms = [];
        g.updateWorldMatrix(true, true);
        const visivel = m => { for (let n = m; n && n !== g.parent; n = n.parent) if (!n.visible) return false; return true; };
        g.traverse(m => { if (m.isMesh && visivel(m) && !m.material.transparent) ms.push(m); });
        const o = G.VistaVeiculo.motoristas.de(v), alvo = new T.Vector3(), de = new T.Vector3(); let bate = 0, n = 0;
        const olho = { 'BUGGY': [0.15, 0.36, -0.33], 'ESPORTIVO GT': [-0.32, 0.36, -0.33], 'CAMINHÃO MILITAR': [0.55, 1.32, -0.2] }[nome];
        for (const [x, z] of [[0.6, -4], [2, -3.6], [4, -1.6], [4.5, -0.4]]) for (let a = -0.12; a <= 0.121; a += 0.06) for (let b = -0.3; b <= 0.05; b += 0.05) {
          de.set(x, olho[1] + 0.35, z).applyMatrix4(g.matrixWorld); alvo.set(olho[0] + a, olho[1] + b, olho[2]).applyMatrix4(g.matrixWorld);
          R.set(de, alvo.sub(de).normalize());
          const k = R.intersectObjects(ms, false)[0]; n++;
          for (let p = k && k.object; p; p = p.parent) if (o && p === o.raiz) { bate++; break; }
        }
        return bate / n;
      };
      window.__estado = nome => {
        const v = G.Car.vehicles.find(x => x.cfg.name === nome), l = [];
        v.group.traverse(m => { if (m.isMesh) { let s = true; for (let n = m; n !== v.group; n = n.parent) s = s && n.visible; if (s) l.push(m.uuid); } });
        return l.sort().join();
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('outro jogador no carro: aparece sentado, com as mãos girando; saiu, o carro volta ao que era', async () => {
    const r = await h.play(() => {
      const G = window.__game, QA = window.QA, o = {};
      window.__BR_takenCars = window.__BR_takenCars || new Set();
      for (const nome of ['BUGGY', 'ESPORTIVO GT', 'CAMINHÃO MILITAR']) {
        const v = G.Car.vehicles.find(x => x.cfg.name === nome), i = G.Car.vehicles.indexOf(v);
        QA.tick(5); const vago = window.__estado(nome), vazio = window.__ve(nome);
        window.__BR_takenCars.add(i); QA.tick(10);
        const cheio = window.__ve(nome), c = G.VistaVeiculo.motoristas.de(v), y0 = c && c.lados[1].mao.position.y;
        for (let k = 0; k < 40; k++) { v.remoteHint = { speed: 8, steer: 0.3, ttl: 0.35 }; QA.tick(1); }
        const sobe = c && c.lados[1].mao.position.y - y0, luva = c && c.cabeca.visible;
        window.__BR_takenCars.delete(i); QA.tick(5);
        o[nome] = { vazio, cheio, sobe, luva, volta: window.__estado(nome) === vago };
      }
      return o;
    });
    console.log('      ' + JSON.stringify(r));
    for (const n in r) {
      assert.equal(r[n].vazio, 0, `${n} vago já tinha gente`);
      assert.ok(r[n].cheio > 0.25, `${n}: o motorista aparece em ${(r[n].cheio * 100).toFixed(0)} % dos raios`);
      assert.ok(r[n].luva, `${n}: motorista sem cabeça`);
      assert.ok(r[n].sobe > 0.03, `${n}: virando à esquerda a mão direita subiu ${(r[n].sobe * 100).toFixed(1)} cm`);
      assert.ok(r[n].volta, `${n}: vago de novo, o carro não voltou ao que era`);
    }
  });

  it('eu no monitor: apareço dirigindo, a luz de freio acende e de noite o farol não cria luz', async () => {
    const r = await h.play(() => {
      const G = window.__game, MP = window.__MP, QA = window.QA, o = {};
      const luzes = () => { let n = 0; MP.scene.traverse(l => { if (l.isLight && l.visible) n++; }); return n; };
      const v = G.Car.vehicles.find(x => x.cfg.name === 'BUGGY'), p = v.group.position;
      MP.player.pos.set(p.x + 2.5, G.groundAt(p.x + 2.5, p.z, 999), p.z); QA.tick(5);
      const antes = luzes();
      G.tryToggleCar(); QA.tick(70);
      o.vejo = window.__ve('BUGGY');
      G.keys.KeyW = true; QA.tick(90); G.keys.KeyW = false;
      o.semFreio = v.lentes && v.lentes.tras && v.lentes.tras.visible;
      G.keys.KeyS = true; QA.tick(3); o.freio = v.lentes && v.lentes.tras && v.lentes.tras.visible; G.keys.KeyS = false;
      const luz = []; MP.scene.traverse(l => { if (l.isPointLight) luz.push(l); });
      const forte = () => { G.Car.farol(luz.find(l => l.color.getHex() === 0xffc274), 1); return luz.find(l => l.color.getHex() === 0xffc274); };
      const f = forte(), alvo = v.group.worldToLocal(f.position.clone());
      o.farol = { forca: f.intensity, x: alvo.x, lente: v.lentes && v.lentes.frente && v.lentes.frente.visible };
      o.luzes = luzes() - antes;
      G.tryToggleCar(); QA.tick(30);
      o.depois = { alcance: f.distance, sentado: G.VistaVeiculo.motoristas.de(v).raiz.visible, luzes: luzes() - antes };
      return o;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.vejo > 0.25, `me vejo em ${(r.vejo * 100).toFixed(0)} % dos raios`);
    assert.equal(r.semFreio, false); assert.equal(r.freio, true, 'freou sem luz de freio');
    assert.ok(r.farol.forca > 10 && r.farol.x > 3 && r.farol.lente, `farol: ${JSON.stringify(r.farol)}`);
    assert.equal(r.luzes, 0, 'nasceu luz'); assert.equal(r.depois.luzes, 0);
    assert.equal(r.depois.alcance, 11, 'o clarão da arma não voltou ao alcance dele');
    assert.equal(r.depois.sentado, false);
  });
  it('sem erro de página', () => assert.deepEqual(h.pageErrors, []));
});
