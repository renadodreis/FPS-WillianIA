/* ================================================================
   O LETREIRO DO HEADSET DIZ O QUE A TELA DIZ (js/interact.js `dicaNaTela`, `veBau`; js/xr/xrinteract.js).

   Medido antes: a 9 m do esportivo do posto a tela dizia "DÁ PARA DIRIGIR", diante da sucata, "NÃO ANDA", e no headset não
   havia nada. E o baú de dentro da loja saía marcado, com "(aproxime-se)", para quem estava do lado de fora da parede.

   ÂNCORAS: o carro e a sucata DESENHADOS (js/paradas.js, MONTAR.posto); o texto que vai para o canvas do letreiro; a parede é a do
   mundo, por uma reta do olho ao baú. REINJEÇÕES: `dicaDoUsar` que devolve null; sem o `veBau` no letreiro. Porta 29913.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness.js');
const { bootEmVR } = require('./helpers/iwer.js');

/* o que se escreve em canvas, com a hora: o letreiro só repinta quando o texto muda */
const escritos = "(() => { const w = window.__escritos = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { if (this.canvas.width === 512 && this.canvas.height === 128) w.push(String(t)); return f.call(this, t, ...a); }; })();";

describe('O letreiro do headset longe do carro e do baú', { skip: !CHROME && 'Chrome não encontrado', timeout: 240000 }, () => {
  let h;
  before(async () => {
    h = await bootEmVR(bootGame, { port: 29913, online: false, initScripts: [escritos] });
    await h.play(async () => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, A = window.__A, dev = window.__xrEmulado; await G.Car.ready;
      MP.player.invulnUntil = 1e12; G.Eventos.diretor.passo = () => null;
      for (const e of G.Enemies.list) { e.alive = false; e.deadT = 99; e.respawnT = Infinity; if (e.group) e.group.visible = false; }
      const D = await import('/js/paradas.js'), posto = D.paradasDe(G.Estrada, G.heightAt).lugares.find(l => l.tipo === 'posto');
      const [c, s] = { S: [1, 0], L: [0, 1], N: [-1, 0], O: [0, -1] }[posto.frente];
      const mundo = (lx, lz) => ({ x: posto.x + lx * c + lz * s, z: posto.z - lx * s + lz * c });
      const vaga = mundo(9.8, 0.9), longe = v => Math.hypot(v.group.position.x - vaga.x, v.group.position.z - vaga.z);
      const carro = G.Car.vehicles.reduce((m, v) => (longe(v) < longe(m) ? v : m)), suc = { ...mundo(-13.2, -11.4), y: posto.y + 0.8 };
      const letreiro = () => { const m = MP.scene.getObjectByName('xrInteracaoMarcador'); return m && m.visible && m.parent ? window.__escritos.filter(t => t !== 'X').at(-1) : ''; };
      const olha = async alvo => {   // o pescoço de quem está no headset, até a câmera do mundo apontar para lá
        dev.position.set(0, 1.6, 0); let giro = 0;
        for (let i = 0; i < 4; i++) {
          dev.quaternion.set(0, Math.sin(giro / 2), 0, Math.cos(giro / 2)); await A.espera(120);
          const d = MP.camera.getWorldDirection(new T.Vector3()), o = new T.Vector3().setFromMatrixPosition(MP.camera.matrixWorld);
          giro += Math.atan2(-(alvo.x - o.x), -(alvo.z - o.z)) - Math.atan2(-d.x, -d.z);
        }
      };
      window.D = { G, MP, carro, suc, posto, mundo, letreiro,
        async ver(p, alvo, y = 999) {
          A.solta(); MP.player.pos.set(p.x, G.groundAt(p.x, p.z, y), p.z); MP.player.vel.set(0, 0, 0); await A.espera(500);
          await olha(alvo); await A.espera(700);
          return letreiro();
        } };
    });
  });
  after(async () => { if (h) await h.close(); });

  it('olhando, o carro diz que se dirige e a sucata que não anda; de costas, nada', async () => {
    const r = await h.play(async () => {
      const p = window.D.mundo(9.3, 9.9), q = window.D.mundo(-13.2, -6.4), c = window.D.carro.group.position, s = window.D.suc;
      const chao = window.D.posto.y + 1, dist = Math.hypot(c.x - p.x, c.z - p.z);
      return { dist, carro: await window.D.ver(p, c, chao), costas: await window.D.ver(p, { x: 2 * p.x - c.x, z: 2 * p.z - c.z }, chao), sucata: await window.D.ver(q, s, chao) };
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.dist > 8 && r.dist < 15, `cenário: ${r.dist} m do carro`);
    assert.equal(r.carro, 'DÁ PARA DIRIGIR'); assert.equal(r.sucata, 'SUCATA · NÃO ANDA');
    assert.doesNotMatch(r.costas, /DIRIGIR|SUCATA/);
  });

  it('o baú de dentro não é marcado para quem está do lado de fora da parede; de frente para ele, é', async () => {
    const r = await h.play(async () => {
      const { G, MP } = window.D, S = G.Structures, out = { fora: [], dentro: [] };
      for (const s of S.chestSpots) {
        if (out.fora.length >= 3 && out.dentro.length >= 3) break;
        if (s.trancado && s.trancado()) continue;
        const y = s.y ?? G.heightAt(s.x, s.z), b = { x: s.x, y: y + 0.45, z: s.z }; let fora = null, dentro = null;
        for (let a = 0; a < 24; a++) for (const R of [1.7, 2.1, 3, 5]) {
          const x = s.x + Math.cos(a / 12 * Math.PI) * R, z = s.z + Math.sin(a / 12 * Math.PI) * R, gy = MP.groundAt(x, z, y + 1.5), p = { x, y: gy + 0.3, z };
          if (Math.abs(gy - y) > 0.3) continue;
          S.collide(p, 0.42, 1.7); if (Math.hypot(p.x - x, p.z - z) > 1e-3) continue;
          /* a grade do corpo inteiro, como em test/bau-solo-parede */
          let ve = 0; const ux = -(z - s.z) / R, uz = (x - s.x) / R; for (const l of [-0.5, 0, 0.5]) for (const al of [0.4, 0.8, 1.2, 1.62, 1.8]) for (const c of [-0.4, 0, 0.4]) for (const hb of [0.2, 0.45, 0.7]) if (!S.segBlocked({ x: x - ux * l, y: gy + al, z: z - uz * l }, { x: b.x + ux * c, y: y + hb, z: b.z + uz * c })) ve++;
          if (!ve) fora ||= { x, z }; else if (ve > 100 && R < 2.2) dentro ||= { x, z };
        }
        if (fora && out.fora.length < 3) out.fora.push(await window.D.ver(fora, b, y + 1.5));
        if (dentro && out.dentro.length < 3) out.dentro.push(await window.D.ver(dentro, b, y + 1.5));
      }
      return out;
    });
    console.log('      ' + JSON.stringify(r));
    assert.ok(r.fora.length >= 2 && r.dentro.length >= 2, `cenário: ${JSON.stringify(r)}`);
    for (const t of r.fora) assert.doesNotMatch(t, /BAÚ/, 'marcou pela parede');
    for (const t of r.dentro) assert.match(t, /BAÚ/);
    assert.deepEqual(h.pageErrors, []);
  });
});
