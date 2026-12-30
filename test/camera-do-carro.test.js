/* A CÂMERA DE QUEM DIRIGE não atravessa parede (game.js, carCameraUpdate). Ela anda 7,4 m atrás e 3,1 m
   acima do carro: de ré na loja, ou dentro da oficina, ia parar do outro lado do muro e a tela era só parede.
   A âncora é a reta entre o teto do carro e a câmera desenhada, contra as paredes do mundo.
   E poste fino não a puxa: senão a vista daria um tranco a cada poste da rua. */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('Câmera de quem dirige', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 29881, online: false });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, Y = new MP.THREE.Vector3(0, 1, 0);
      await G.Car.ready; MP.player.invulnUntil = 1e12;
      const { paradasDe } = await import('/js/paradas.js');
      window.C = {
        vagas: paradasDe(G.Estrada, G.heightAt).vagas,
        /* o esportivo em (x, z) olhando para `ry`, com o motorista dentro, e a câmera assentada */
        por(x, z, ry, segura = 150) {
          const v = G.Car.vehicles.find(c => c.cfg.name === 'ESPORTIVO GT'), b = v.chassisBody, y = MP.groundAt(x, z, 30) + 0.75;
          const p = () => { b.position.set(x, y, z); b.velocity.setZero(); b.angularVelocity.setZero(); b.quaternion.setFromAxisAngle(Y, ry); b.wakeUp(); };
          p(); window.QA.tick(2);
          if (!G.state.driving) { MP.player.pos.set(x + Math.sin(ry) * 2, y, z + Math.cos(ry) * 2); G.tryToggleCar(); }
          for (let i = 0; i < segura; i++) { p(); window.QA.tick(1); }
          const c = MP.camera.position, a = v.group.position.clone(); a.y += 1.7;
          const d = c.clone().sub(a), l = d.length(); d.normalize();
          return { dirige: G.state.driving && G.Car.atual === v, longe: l, parede: Math.min(1e9, G.Structures.rayHit(a, d, l, G.Veiculos.itens.find(i => i.ref === v))),   // Infinity não atravessa o JSON
            chao: c.y - G.heightAt(c.x, c.z) };
        },
      };
    });
  });
  after(async () => { if (h) await h.close(); });
  const ve = (r, onde) => {
    assert.ok(r.dirige, `${onde}: não entrou no carro`);
    assert.ok(!(r.parede < r.longe), `${onde}: há parede a ${r.parede && r.parede.toFixed(2)} m do carro e a câmera está a ${r.longe.toFixed(2)} m`);
    assert.ok(r.chao > 0.5, `${onde}: câmera a ${r.chao.toFixed(2)} m do chão`);
  };

  it('de ré na loja do posto e dentro da oficina, a câmera fica do lado do carro', async () => {
    const r = await h.play(() => {
      const [posto, , oficina] = window.C.vagas, anda = (v, m) => [v.x + Math.cos(v.ry) * m, v.z - Math.sin(v.ry) * m];
      return { loja: window.C.por(...anda(posto, 2), posto.ry + Math.PI), oficina: window.C.por(...anda(oficina, -10.2), oficina.ry), ruaLivre: window.C.por(...anda(oficina, 1), oficina.ry + Math.PI / 2) };
    });
    ve(r.loja, 'loja'); ve(r.oficina, 'oficina');
    assert.ok(r.loja.longe < 6.5, 'cenário: a loja não estava no caminho da câmera');
    assert.ok(r.ruaLivre.longe > 7, `no pátio livre a câmera ficou a ${r.ruaLivre.longe.toFixed(2)} m`);
  });
  it('poste fino entre o carro e a câmera não a puxa', async () => {
    const r = await h.play(() => {
      const G = window.__game, v = window.C.vagas[2], x = v.x + Math.cos(v.ry), z = v.z - Math.sin(v.ry), ry = v.ry + Math.PI / 2;
      const px = x - Math.cos(ry) * 4, pz = z + Math.sin(ry) * 4, y = G.heightAt(px, pz);
      const antes = G.Structures.rayHit, T = 0.15;
      // um poste de 30 cm no meio do caminho, por fora do mundo: só a consulta o vê
      G.Structures.rayHit = (o, d, max, ig) => {
        let a = 0, b = max; for (const [p, w, c] of [[o.x, d.x, px], [o.z, d.z, pz]]) { const t0 = (c - T - p) / w, t1 = (c + T - p) / w; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); }
        return Math.min(antes(o, d, max, ig), a < b && o.y + d.y * a < y + 6 ? a : Infinity);
      };
      try { const q = window.C.por(x, z, ry); return q; } finally { G.Structures.rayHit = antes; }
    });
    assert.ok(r.parede < r.longe, 'cenário: o poste não estava na reta');
    assert.ok(r.longe > 7, `o poste puxou a câmera para ${r.longe.toFixed(2)} m`);
  });
});
