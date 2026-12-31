/* ================================================================
   O BAÚ DO SOLO NÃO ABRE PELA PAREDE (js/interact.js; o do BR já não abria: js/baus.js `veOBau`).
     Medido antes do conserto: o baú das paradas fica dentro da loja, da lanchonete, da oficina, do
     celeiro e da casa, a menos de 2,4 m da parede. Do lado de FORA, em pé onde o corpo cabe, a tela
     oferecia "ABRIR BAÚ" — e o aperto abria, com o ouro caindo do lado de dentro. No posto, 30 de 46
     lugares de pé a até 2,35 m do baú não o viam por reta nenhuma.
     - de onde nenhuma reta do corpo chega ao baú, ele não convida (e o aperto não abre);
     - de onde se vê o baú de frente, ele convida, como sempre.
   ÂNCORA: as retas do teste são uma grade MAIS densa que a do produto (do joelho ao alto da cabeça,
   meio metro para cada lado), contra as paredes do mundo, que são o que se desenha.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('O baú do solo e a parede', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 29910, online: false }); });
  after(async () => { if (h) await h.close(); });
  it('do outro lado da parede não convida nem abre; de frente, convida', async () => {
    const r = await h.play(async () => {
      const G = window.__game, MP = window.__MP, Q = window.QA, S = G.Structures; await G.Car.ready;
      G.player.invulnUntil = 1e12;
      const texto = () => { const p = document.getElementById('prompt'); return p.style.opacity === '1' || p.style.opacity === '0.95' ? p.textContent.replace(/\s+/g, ' ').trim() : ''; };
      /* nenhuma reta da grade (corpo: 5 de lado × 5 de altura; baú: 5 × 3) passa */
      const cego = (pe, b) => {
        const L = Math.hypot(b.x - pe.x, b.z - pe.z) || 1, ux = -(b.z - pe.z) / L, uz = (b.x - pe.x) / L;
        for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) for (const ha of [0.4, 0.8, 1.2, 1.62, 1.8])
          for (const c of [-0.4, -0.2, 0, 0.2, 0.4]) for (const hb of [0.2, 0.45, 0.7])
            if (!S.segBlocked({ x: pe.x + ux * a, y: pe.y + ha, z: pe.z + uz * a }, { x: b.x + ux * c, y: b.y + hb, z: b.z + uz * c })) return false;
        return true;
      };
      const out = { atras: 0, convidouAtras: [], abriuAtras: 0, deFrente: 0, convidouDeFrente: 0, semConvite: [] };
      for (const s of S.chestSpots) {
        if (s.trancado && s.trancado()) continue;
        const y = s.y ?? G.heightAt(s.x, s.z), bau = { x: s.x, y, z: s.z };
        for (let a = 0; a < 32; a++) for (const R of [1.3, 1.7, 2.1, 2.3]) {
          const x = s.x + Math.cos(a / 16 * Math.PI) * R, z = s.z + Math.sin(a / 16 * Math.PI) * R, gy = MP.groundAt(x, z, y + 1.5);
          if (Math.abs(gy - y) > 0.3) continue;                               // o mesmo piso do baú
          const p = { x, y: gy + 0.3, z }; S.collide(p, 0.42, 1.7);
          if (Math.hypot(p.x - x, p.z - z) > 1e-3) continue;                   // o corpo não cabe ali
          const pe = { x, y: gy, z }, atras = cego(pe, bau);
          const livre = !S.segBlocked({ x, y: gy + 1.62, z }, { x: s.x, y: y + 0.45, z: s.z }) && !S.segBlocked({ x, y: gy + 0.8, z }, { x: s.x, y: y + 0.45, z: s.z });
          if (!atras && !livre) continue;
          Q.clearInput(); MP.player.pos.set(x, gy, z); MP.player.vel.set(0, 0, 0); MP.player.onGround = true;
          Q.aimAt(s.x, y + 0.4, s.z); Q.tick(3);
          const t = texto(), conv = /BAÚ|GUARDEI/.test(t);
          if (atras) {
            out.atras++;
            if (conv) out.convidouAtras.push([+x.toFixed(1), +z.toFixed(1), t]);
            const cheio = s.cheio; G.keys.KeyE = true; MP.justPressed.add('KeyE'); Q.tick(1); G.keys.KeyE = false; Q.tick(1);
            if (cheio && !s.cheio) { out.abriuAtras++; G.Interact.recomecar(); Q.tick(1); }
          } else if (R <= 2.1) {
            out.deFrente++;
            if (conv) out.convidouDeFrente++; else if (out.semConvite.length < 5) out.semConvite.push([+x.toFixed(1), +z.toFixed(1), t]);
          }
        }
      }
      return out;
    });
    console.log('      ' + JSON.stringify({ ...r, convidouAtras: r.convidouAtras.slice(0, 6), nConvidouAtras: r.convidouAtras.length }));
    assert.ok(r.atras >= 20, `só ${r.atras} lugares atrás da parede: o cenário não exercita nada`);
    assert.deepEqual(r.convidouAtras, [], 'convidou do outro lado da parede');
    assert.equal(r.abriuAtras, 0, 'abriu do outro lado da parede');
    assert.ok(r.deFrente >= 50, `só ${r.deFrente} lugares de frente`);
    assert.ok(r.convidouDeFrente >= r.deFrente * 0.9, `de frente convidou ${r.convidouDeFrente} de ${r.deFrente}: ${JSON.stringify(r.semConvite)}`);
    assert.deepEqual(h.pageErrors, []);
  });
});
