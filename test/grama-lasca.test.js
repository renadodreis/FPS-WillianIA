/* ================================================================
   A LASCA VERDE — olhando o piso de dentro de casa, a grama não pinta nada.

   A lâmina "zerada" (térreo, rua, clareira) ia para a tela com 0,1 mm de
   altura e 10 cm de largura: o vento a deitava e o piso ganhava lascas verdes
   (3 577 pixels num térreo da cidade). Agora as vivas vêm primeiro em cada
   pedaço e só elas entram no comando (js/grass.js); no tapete do VR, que anda
   de fatia em fatia, a zerada que sobra na última fatia não pinta.

   ÂNCORA: o pixel. O mesmo quadro, com o mundo parado, com a grama e sem ela.
   O campo aberto entra na conta para dizer que a sonda enxerga.

   Portas 4214 (PC) e 4215 (VR).
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

/* cada sala oca da cidade, duas cabanas, uma ruína e a base — e o campo, sem nada em cima */
function lugares() {
  const G = window.__game, S = G.Structures.sites, c = S.find(s => s.type === 'cidade');
  const de = (tipo, n) => S.filter(s => s.type === tipo).slice(0, n).map(s => [tipo, s.x, s.z]);
  return [...[[-16, -34], [38, -26], [-38, 44], [42, 42]].map(([ox, oz]) => ['térreo', c.x + ox, c.z + oz]),
    ...de('cabana', 2), ...de('ruína', 1), ...de('base', 1), ['campo', 0, 12]];
}

describe('a lasca verde (PC)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 4214 }); });
  after(async () => { if (h) await h.close(); });

  it('nenhum pixel do piso é da grama, com ventania; e o comando só leva lâmina viva', async t => {
    const r = await h.play(lista => {
      const { G, MP } = window.QA, T = MP.THREE, R = MP.renderer, Grama = G.Grass, W = 480, H = 270, out = [];
      R.setAnimationLoop(null);
      const alvo = new T.WebGLRenderTarget(W, H), cam = new T.PerspectiveCamera(60, W / H, 0.08, 400), u = Grama.material.uniforms;
      const foto = () => { const b = new Uint8Array(W * H * 4); R.setRenderTarget(alvo); R.clear(); R.render(MP.scene, cam); R.readRenderTargetPixels(alvo, 0, 0, W, H, b); R.setRenderTarget(null); return b; };
      const difere = (p, q) => { let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 4) n++; return n; };
      const pedacos = []; MP.scene.traverse(o => { if (o.isInstancedMesh && o.geometry.attributes.aTint) pedacos.push(o); });
      for (const [nome, x, z] of lista) {
        G.player.pos.set(x, MP.heightAt(x, z) + 0.3, z);
        for (let i = 0; i < 80 && (i < 3 || Grama.pendentes); i++) window.QA.tick(1);
        const y = MP.groundAt(x, z, MP.heightAt(x, z) + 0.6), c = { nome, pinta: 0, nulo: 0, mortas: 0, faltam: 0, desenhadas: 0 };
        u.uWind.value = 1.05; MP.scene.updateMatrixWorld(true);   // o vento mais forte que o clima manda (js/env.js)
        /* o que cada comando de grama leva, lido no instante do desenho */
        const direto = R.renderBufferDirect;
        R.renderBufferDirect = function (k, s, g, m, o) {
          if (g.attributes.aTint) {
            const A = o.instanceMatrix.array, viva = i => Math.hypot(A[i * 16 + 4], A[i * 16 + 5], A[i * 16 + 6]) >= 0.05;
            if (o.count) for (let i = 0; i < A.length / 16; i++) if (i < o.count) { c.desenhadas++; if (!viva(i)) c.mortas++; } else if (viva(i)) c.faltam++;
          }
          return direto.apply(this, arguments);
        };
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2 + 0.4;                   // quase a prumo: o mato visto pela porta não conta
          cam.position.set(x, y + 1.7, z); cam.lookAt(x + Math.sin(a) * 0.45, y, z + Math.cos(a) * 0.45); cam.updateMatrixWorld(true);
          const com = foto(); c.nulo += difere(com, foto());
          Grama.material.visible = false; c.pinta += difere(com, foto()); Grama.material.visible = true;
        }
        R.renderBufferDirect = direto;
        c.contagem = pedacos.every(o => o.count === o.instanceMatrix.count);   // fora do desenho a contagem é a de sempre
        out.push(c);
      }
      return out;
    }, await h.play(lugares));
    t.diagnostic(JSON.stringify(r));
    for (const c of r) {
      assert.equal(c.nulo, 0, `${c.nome}: o mundo não parou, o A/B não vale`);
      assert.deepEqual({ mortas: c.mortas, faltam: c.faltam, contagem: c.contagem }, { mortas: 0, faltam: 0, contagem: true }, `${c.nome}: comando com lâmina zerada ou sem lâmina viva`);
      if (c.nome === 'campo') assert.ok(c.pinta > 20000 && c.desenhadas > 50000, `a sonda não vê a grama do campo: ${JSON.stringify(c)}`);
      else assert.equal(c.pinta, 0, `${c.nome}: ${c.pinta} pixels de grama no piso`);
    }
  });
});

describe('a lasca verde (VR, tapete num comando só)', { skip: !CHROME && 'Chrome não encontrado', timeout: 300000 }, () => {
  let h;
  before(async () => { h = await bootEmVR(bootGame, { port: 4215 }); });
  after(async () => { if (h) await h.close(); });

  it('nenhum pixel do piso é do tapete', async t => {
    const r = await h.play(async lista => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, R = MP.renderer, S = MP.scene, gl = R.getContext(), out = [];
      const espera = ms => new Promise(f => setTimeout(f, ms));
      G.player.invulnUntil = Infinity;
      let pedido = null; const orig = R.render.bind(R);
      R.render = (s, c) => {
        orig(s, c);
        if (!pedido || s !== S) return;
        const b = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, b);
        const f = pedido; pedido = null; f(b);
      };
      const quadro = async () => { await espera(250); return new Promise(f => { pedido = f; }); };
      const difere = (p, q) => { let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 8) n++; return n; };
      for (const [nome, x, z] of lista) {
        MP.setTimeScale(1);
        G.player.pos.set(x, MP.heightAt(x, z) + 0.4, z); G.player.vel.set(0, 0, 0);
        const q = new T.Quaternion().setFromEuler(new T.Euler(-1.05, 0.4, 0, 'YXZ'));
        window.__xrEmulado.quaternion.set(q.x, q.y, q.z, q.w);
        await espera(900);
        for (let i = 0; i < 200 && G.Grass.pendentes; i++) await espera(50);
        MP.setTimeScale(0);
        G.XR.rig.traverse(o => { if (/^xrHud/.test(o.name)) o.layers.mask = 1 << 25; });   // o aviso muda sozinho
        const mat = S.getObjectByName('tapeteDeGrama').children[0].material;
        const com = await quadro(), nulo = difere(com, await quadro());
        mat.visible = false; const pinta = difere(com, await quadro()); mat.visible = true;
        const ligado = G.Grass.tapete;
        out.push({ nome, nulo, pinta, ligado: ligado.ligado, pedacos: ligado.niveis.reduce((a, b) => a + b, 0) });
      }
      MP.setTimeScale(1);
      return out;
    }, (await h.play(lugares)));
    t.diagnostic(JSON.stringify(r));
    for (const c of r) {
      assert.ok(c.ligado && c.nulo < 40, `${c.nome}: tapete desligado ou o mundo não parou: ${JSON.stringify(c)}`);
      if (c.nome === 'campo') assert.ok(c.pinta > 20000 && c.pedacos > 20, `a sonda não vê a grama do campo: ${JSON.stringify(c)}`);
      else assert.ok(c.pinta <= c.nulo, `${c.nome}: ${c.pinta} pixels de grama no piso (ruído ${c.nulo})`);
    }
  });
});
