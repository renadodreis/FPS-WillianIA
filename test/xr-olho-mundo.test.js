/* ================================================================
   EM VR O MUNDO ACONTECE ONDE O JOGADOR ESTÁ, NÃO NA ORIGEM DO MAPA.

   `camera.position` em XR é a cabeça DENTRO do quarto (~(0; 1,6; 0)). Som,
   chuva, neve, estrelas, granada e a sonda de oclusão liam isso como mundo.
   Medido antes do conserto, jogador em (120; 60): tiro a 3 m soava a 136,8 m.

   ÂNCORA: a `matrixWorld` da câmera depois do render, que é o que foi
   desenhado — não o objeto sob teste.  Porta 27441.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

describe('em VR o mundo acontece em volta do jogador', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 27441 });
    await h.play(async () => {
      const G = window.__game, P = window.__MP.player, dev = window.__xrEmulado;
      P.invulnUntil = 1e9;
      P.pos.set(120, G.groundAt(120, 60, 999), 60); P.vel.set(0, 0, 0);
      // giro artificial e cabeça virada: os dois têm de entrar na conta
      G.XR.giro.yaw = 1.1;
      dev.quaternion.set(0, Math.sin(0.35), 0, Math.cos(0.35));
      window.__MP.SFX.init();
      await new Promise(r => setTimeout(r, 600));
      window.__cab = () => new window.__MP.THREE.Vector3().setFromMatrixPosition(window.__MP.camera.matrixWorld);
    });
  });
  after(async () => { if (h) await h.close(); });

  it('o tiro a 3 m soa a 3 m, e o de trás soa abafado', async () => {
    const r = await h.play(() => {
      const c = window.__cab(), S = window.__MP.SFX, T = window.__MP.THREE;
      const f = new T.Vector3(); window.__MP.camera.getWorldDirection(f); f.y = 0; f.normalize();
      const em = k => { S.shot('rifle', { x: c.x + f.x * k, y: c.y, z: c.z + f.z * k }); return S.debugAudio().lastClaim; };
      return { frente: { ...em(3) }, tras: { ...em(-3) } };
    });
    assert.ok(Math.abs(r.frente.dist - 3) < 0.1, `tiro a 3 m soou a ${r.frente.dist.toFixed(1)} m`);
    assert.ok(Math.abs(r.tras.dist - 3) < 0.1, `tiro atrás a 3 m soou a ${r.tras.dist.toFixed(1)} m`);
    assert.ok(r.tras.lp < r.frente.lp * 0.8,
      `frente e trás soam iguais: ${r.frente.lp.toFixed(0)} Hz contra ${r.tras.lp.toFixed(0)} Hz`);
  });

  it('a chuva cai em volta da cabeça', async () => {
    const d = await h.play(async () => {
      const G = window.__game, T = window.__MP.THREE, m = new T.Matrix4();
      G.Env.weather = 'chuva';
      await new Promise(r => setTimeout(r, 3000));
      const c = window.__cab();
      let melhor = Infinity;
      // a malha de chuva é a instanciada visível cujas gotas cercam alguém: mede o centro de cada uma
      window.__MP.scene.traverse(o => {
        if (!o.isInstancedMesh || !o.visible || o.count < 60 || o.count > 450 || o.parent !== window.__MP.scene
          || !(o.material.transparent && Math.abs(o.material.opacity - 0.42) < 1e-6)) return;
        let x = 0, z = 0;
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); x += m.elements[12]; z += m.elements[14]; }
        melhor = Math.min(melhor, Math.hypot(x / o.count - c.x, z / o.count - c.z));
      });
      G.Env.weather = 'limpo';
      return melhor;
    });
    assert.ok(d < 6, `o centro da chuva está a ${d === Infinity ? '— (malha não achada)' : d.toFixed(1)} m da cabeça`);
  });

  it('a granada sai da frente do rosto', async () => {
    const d = await h.play(async () => {
      const G = window.__game;
      G.inventory.nades = 2;
      const antes = new Set(window.__MP.scene.children.filter(o => o.visible));
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', bubbles: true }));
      await new Promise(r => setTimeout(r, 60));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG', bubbles: true }));
      const g = window.__MP.scene.children.find(o => o.isGroup && o.visible && !antes.has(o));
      return g ? g.position.distanceTo(window.__cab()) : null;
    });
    assert.ok(d !== null, 'nenhuma granada apareceu');
    assert.ok(d < 3, `a granada nasceu a ${d.toFixed(1)} m da cabeça`);
  });

  it('dirigindo, o olho continua onde a tela o desenha', async () => {
    const d = await h.play(async () => {
      const G = window.__game, C = G.Car.vehicles[0].group.position, P = window.__MP.player;
      P.pos.set(C.x + 3.4, G.groundAt(C.x + 3.4, C.z, 999), C.z);
      await new Promise(r => setTimeout(r, 300));
      G.tryToggleCar();
      if (!G.state.driving) return null;
      await new Promise(r => setTimeout(r, 1500));   // a mistura da perseguição já fechou
      // no meio do tick, depois da câmera do carro: é o olho que som e chuva leem
      let pior = 0, n = 0;
      /* o olho DESENHADO é congelado depois do render: dentro do tick a
         matrixWorld já foi refeita com a pose sob teste, e mediria a si mesma */
      const MP = window.__MP, desenha = MP.renderer.render; let visto = null;
      MP.renderer.render = function (s, c) { const r = desenha.apply(this, arguments); if (s === MP.scene && c === MP.camera) visto = window.__cab(); return r; };
      const o = G.XRHud.update;
      G.XRHud.update = function (a) { if (visto) { n++; pior = Math.max(pior, G.olhoMundo.position.distanceTo(visto)); } return o.call(this, a); };
      await new Promise(r => setTimeout(r, 500));
      G.XRHud.update = o; MP.renderer.render = desenha; G.tryToggleCar();
      return { pior, n, blend: G.state.driving };
    });
    assert.ok(d !== null, 'não entrou no carro');
    assert.ok(d.n > 5, `só ${d.n} quadros medidos`);
    assert.ok(d.pior < 0.5, `dirigindo, o som ouve de um ponto a ${d.pior.toFixed(1)} m do olho desenhado`);
  });
});
