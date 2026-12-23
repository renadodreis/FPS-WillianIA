/* ================================================================
   EM VR O COMBATE RESPONDE: de onde veio o tiro, acertei, quanto.

   As três respostas eram DOM, e a sessão imersiva não desenha DOM: o jogador
   apanhava e acertava sem ver nada (0 pixels no headset).

   ÂNCORA: a `matrixWorld` da câmera depois do render e a projeção dela — o que
   está desenhado. O ângulo do arco sai do VÉRTICE do topo da malha projetado na
   tela, nunca da conta do módulo.  Porta 27443.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

describe('retorno do combate dentro do headset', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 27443 });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, P = MP.player;
      P.pos.set(120, G.groundAt(120, 60, 999), 60); P.vel.set(0, 0, 0);
      G.XR.giro.yaw = 0.9;   // giro artificial: quem lê a câmera crua erra por isto
      await window.__A.espera(500);
      const cam = MP.camera, T = MP.THREE;
      window.__q = {
        cab: () => new T.Vector3().setFromMatrixPosition(cam.matrixWorld),
        // ponto a `d` m, `a` graus à direita de para onde a cabeça desenhada olha
        em(a, d) {
          const f = new T.Vector3(); cam.getWorldDirection(f); f.y = 0; f.normalize();
          f.applyAxisAngle(new T.Vector3(0, 1, 0), -a * Math.PI / 180);
          return this.cab().addScaledVector(f, d);
        },
        // desenhado: visível e ligado à cena
        naCena(o) { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === MP.scene) return true; } return false; },
      };
    });
  });
  after(async () => { if (h) await h.close(); });

  for (const graus of [0, 90, -90, 150]) {
    it(`apanhar de ${graus}°: o arco aponta para lá`, async () => {
      const r = await h.play(async graus => {
        const MP = window.__MP, G = window.__game, T = MP.THREE, P = MP.player;
        await window.__A.espera(1400);
        P.health = P.maxHealth; P.invulnUntil = 0; P.armor = 0;
        MP.playerDamage(12, window.__q.em(graus, 20), { type: 'environment' });
        const golpe = G.XR.conforto.golpeAtual;   // no instante: some em 0,42 s, e com a máquina cheia a espera passa disso
        await window.__A.espera(120);
        const a = G.XRGolpe.arcos.filter(m => window.__q.naCena(m));
        if (a.length !== 1) return { n: a.length };
        const topo = a[0].localToWorld(new T.Vector3(0, 0.3, 0)).applyMatrix4(MP.camera.matrixWorldInverse);
        const meio = new T.Vector3().setFromMatrixPosition(a[0].matrixWorld).applyMatrix4(MP.camera.matrixWorldInverse);
        return { n: 1, ang: Math.atan2(topo.x - meio.x, topo.y - meio.y) * 180 / Math.PI, golpe };
      }, graus);
      assert.equal(r.n, 1, `${r.n} arcos na cena`);
      const erro = Math.abs(((r.ang - graus + 540) % 360) - 180);
      assert.ok(erro < 3, `o arco aponta ${r.ang.toFixed(1)}° para um golpe de ${graus}°`);
      assert.ok(r.golpe > 0.5, 'a periferia não avermelhou');
    });
  }

  it('apanhar não move a vista, e a periferia limpa em menos de 1 s', async () => {
    const r = await h.play(async () => {
      const MP = window.__MP, T = MP.THREE, P = MP.player, o = MP.renderer.render, l = [];
      P.health = P.maxHealth;
      MP.renderer.render = function (s, c) {
        const x = o.apply(this, arguments);
        if (s === MP.scene && c === MP.camera) l.push([...new T.Vector3().setFromMatrixPosition(c.matrixWorld).toArray(), ...new T.Quaternion().setFromRotationMatrix(c.matrixWorld).toArray()]);
        return x;
      };
      MP.playerDamage(30, window.__q.em(60, 10), { type: 'environment' });
      await window.__A.espera(900);
      MP.renderer.render = o;
      let pior = 0; for (const v of l) for (let i = 0; i < 7; i++) pior = Math.max(pior, Math.abs(v[i] - l[0][i]));
      return { n: l.length, pior, golpe: window.__game.XR.conforto.golpeAtual };
    });
    assert.ok(r.n > 5);
    assert.ok(r.pior < 1e-3, `a vista mexeu ${r.pior.toFixed(4)}`);
    assert.equal(r.golpe, 0, 'o vermelho não saiu');
  });

  for (const d of [6, 60]) {
    it(`acertar a ${d} m: a marca nasce no alvo, com tamanho legível`, async () => {
      const r = await h.play(async d => {
        const MP = window.__MP, G = window.__game, T = MP.THREE;
        const alvo = window.__q.em(12, d); alvo.y += 0.2;
        // a mesma dupla que o disparo chama ao confirmar o acerto
        MP.DmgNums.spawn(alvo, 34, false); MP.HitFeel.hitmarker('hit');
        await window.__A.espera(90);
        const m = G.XRGolpe.marca, n = G.XRGolpe.numeros.filter(x => window.__q.naCena(x));
        const p = new T.Vector3().setFromMatrixPosition(m.matrixWorld);
        return { marca: window.__q.naCena(m), erro: p.distanceTo(alvo), numeros: n.length,
          graus: 2 * Math.atan(m.scale.x / 2 / p.distanceTo(window.__q.cab())) * 180 / Math.PI };
      }, d);
      assert.ok(r.marca, 'a marca não está desenhada');
      assert.ok(r.erro < 0.01, `a marca nasceu a ${r.erro.toFixed(2)} m do ponto atingido`);
      assert.ok(r.graus > 1.4 && r.graus < 2.4, `a marca tem ${r.graus.toFixed(2)}°`);
      assert.ok(r.numeros >= 1, 'o número do dano não aparece');
    });
  }
});
