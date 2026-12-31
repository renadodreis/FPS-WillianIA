/* A BORDA DO MAPA SEGURA O CARRO (js/borda.js, `segurarNaBorda`). A pé e no helicóptero o limite de 539 m já existia;
   dirigindo, o carro saía pela beira do relevo e caía até 319 m por baixo do mapa, com o jogador dentro.
     - nos quatro lados, com o acelerador no fundo, ele para antes do limite, por cima do chão, e o jogo diz por quê;
     - parar ali não é batida: o carro não perde vida;
     - de lá se volta: a borda só segura a velocidade para FORA.
   ÂNCORA: a posição do corpo da física e a altura do relevo. REINJEÇÃO: sem o `postStep` do game.js, ele passa de 590 m.
   Porta 29911. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');

describe('a borda do mapa segura o carro', { skip: !CHROME && 'Chrome não encontrado', timeout: 200000 }, () => {
  let h; before(async () => { h = await bootGame({ port: 29911, online: false }); }); after(async () => { if (h) await h.close(); });

  it('acelerando para fora, nos quatro lados, para por cima do chão, sem batida, e de lá se volta', async t => {
    const r = await h.play(async () => {
      const { G, MP } = window.QA, out = []; await G.Car.ready; MP.renderer.setAnimationLoop(null); MP.player.invulnUntil = 1e12;
      const msg = document.getElementById('centerMsg');
      for (const [i, eixo, s, giro] of [[0, 'x', 1, 0], [1, 'z', 1, -Math.PI / 2], [3, 'x', -1, Math.PI], [2, 'z', -1, Math.PI / 2]]) {
        /* o trecho mais suave da beira, fora d'água: é a borda que se mede, não a subida */
        let m = null;
        for (let u = -480; u <= 480; u += 12) {
          const H = q => (eixo === 'x' ? MP.heightAt(s * q, u) : MP.heightAt(u, s * q)); let pior = 0;
          for (let d = 470; d < 545; d += 3) pior = Math.max(pior, Math.abs(H(d + 3) - H(d)) / 3, H(d) < 1 ? 9 : 0);
          if (!m || pior < m.pior) m = { pior, u };
        }
        const x = eixo === 'x' ? s * 470 : m.u, z = eixo === 'x' ? m.u : s * 470, v = G.Car.vehicles[i], b = v.chassisBody;
        if (G.state.driving) G.tryToggleCar(true);
        for (const k of Object.keys(G.keys)) G.keys[k] = false;
        window.QA.reset(x + 2, z + 2);
        b.position.set(x, MP.heightAt(x, z) + 1.3, z); b.quaternion.set(0, Math.sin(giro / 2), 0, Math.cos(giro / 2)); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
        b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position);
        G.Car.wake(v); G.Car.setCur(v); G.state.driving = true; window.QA.tick(40);
        const o = { lado: (s > 0 ? '+' : '-') + eixo, carro: v.cfg.name, longe: 0, chao: 99, batida: 0, aviso: false };
        msg.textContent = ''; G.keys.KeyW = true;
        for (let k = 0; k < 60 * 13; k++) {
          window.QA.tick(1); const p = b.position;
          o.longe = Math.max(o.longe, Math.abs(p.x), Math.abs(p.z)); o.chao = Math.min(o.chao, p.y - MP.heightAt(p.x, p.z));
          o.batida = Math.max(o.batida, v.eventos.batida); if (/LIMITE DO MAPA/.test(msg.textContent)) o.aviso = true;
        }
        /* a fila de avisos anda no relógio de verdade, e o jogo aqui anda mais rápido que ele */
        for (let k = 0; k < 40 && !o.aviso; k++) { await new Promise(ok => setTimeout(ok, 200)); window.QA.tick(2); if (/LIMITE DO MAPA/.test(msg.textContent)) o.aviso = true; }
        /* a volta, como quem dirige: ré virando até a frente apontar para dentro, e em frente */
        const la = Math.abs(b.position[eixo]), dentro = Math.atan2(eixo === 'z' ? -s : 0, eixo === 'x' ? -s : 0);
        for (let k = 0; k < 60 * 20 && la - Math.abs(b.position[eixo]) < 15; k++) {
          const q = b.quaternion, frente = Math.atan2(2 * (q.x * q.z - q.w * q.y), 1 - 2 * (q.y * q.y + q.z * q.z)), e = Math.atan2(Math.sin(dentro - frente), Math.cos(dentro - frente)), re = Math.abs(e) > 1.2;
          G.keys.KeyW = !re; G.keys.KeyS = re; G.keys.KeyA = re === (e > 0) && Math.abs(e) > 0.1; G.keys.KeyD = re !== (e > 0) && Math.abs(e) > 0.1;
          window.QA.tick(1);
        }
        o.chegou = +la.toFixed(1); o.voltou = +(la - Math.abs(b.position[eixo])).toFixed(1);
        for (const q of ['longe', 'chao', 'batida']) o[q] = +o[q].toFixed(2);
        out.push(o);
      }
      return out;
    });
    for (const o of r) t.diagnostic(JSON.stringify(o));
    for (const o of r) {
      const diz = JSON.stringify(o);
      assert.ok(o.chegou > 525, 'não chegou à borda, o caso não mede nada: ' + diz);
      assert.ok(o.longe <= 539, 'passou do limite do jogador: ' + diz);
      assert.ok(o.chao > 0, 'entrou no chão: ' + diz);
      assert.ok(o.batida <= 3, 'parar na borda contou batida: ' + diz);
      assert.ok(o.aviso, 'parou sem dizer por quê: ' + diz);
      assert.ok(o.voltou > 14, 'ficou preso na borda: ' + diz);
    }
  });

  it('boot limpo: sem erro de página', () => { assert.deepEqual(h.pageErrors, []); });
});
