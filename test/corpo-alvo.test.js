/* ================================================================
   QA — O CORPO QUE A TELA DESENHA É O CORPO QUE A BALA ACERTA.

   O DEFEITO (relato do dono: "quando mira a bala não acerta os adversários").
   As esferas de acerto cobriam 53,6 % da silhueta do esqueleto de frente, com
   zero acima de 2,1 m (o crânio vai a 2,27 m) e zero abaixo de 0,6 m; 70,6 %
   do zumbi; 72 % do soldado.

   A MEDIDA: uma grade de retas paralelas contra a MALHA desenhada (raycast do
   three, com a pose do quadro) — a âncora — e, para cada reta que bate no
   desenho, se o tiro a contaria. O outro lado também: esfera grande demais é
   bala que acerta o ar.

   A CIMITARRA NÃO É CORPO. Ela entrava na conta e, de lado, era 44 % do que
   "faltava": conforme a pose do instante, o esqueleto media de 91,8 a 93,3 %,
   em volta do piso de 93. Reta que só encontra a mão da arma fica fora da
   conta, dos dois lados. O piso não mudou; só o corpo, em grade de 1,2 cm,
   3 poses e 8 rumos, dá de 96,2 a 98,1 %.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

describe('corpo desenhado como alvo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: 28422, online: false, autoStart: true });
    await new Promise(k => setTimeout(k, 4000));
    r = await h.play(() => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, out = {};
      MP.player.invulnUntil = 1e12;
      const E = G.Enemies.list, alvos = {
        esqueleto: G.Skeletons.list[0], zumbi: G.Night.list.find(c => !c.ghost),
        soldado: E.find(e => e.plan && e.plan.army) || E.find(e => !e.heavy), robo: E.find(e => !e.suit && !e.heavy), brutamontes: E.find(e => e.heavy),
      };
      for (const b of G.Bosses) alvos[b.name] = b;
      const ray = new T.Raycaster(), chefe = a => G.Bosses.includes(a);
      for (const [nome, a] of Object.entries(alvos)) {
        if (!a) continue;
        const g = a.group; a.alive = true; g.visible = true;
        if (!chefe(a)) g.position.set(30, G.groundAt(30, 30, 999), 30);
        g.updateMatrixWorld(true);
        const ms = [];
        g.traverse(o => {
          let v = true; for (let q = o; q; q = q.parent) if (!q.visible) v = false;
          if (v && o.isMesh && !o.material.transparent) ms.push(o);
          if (v && o.isSkinnedMesh) { o.skeleton.update(); o.boundingBox = null; o.boundingSphere = null; o.computeBoundingSphere(); }
        });
        // o osso dono do triângulo é a mão da arma do esqueleto?
        const daEspada = i => {
          const m = i.object, w = m.geometry.attributes.skinWeight, q = m.geometry.attributes.skinIndex;
          if (nome !== 'esqueleto' || !m.isSkinnedMesh) return false;
          let k = 0; for (let j = 1; j < 4; j++) if (w.getComponent(i.face.a, j) > w.getComponent(i.face.a, k)) k = j;
          return /^Hand\.?R/i.test(m.skeleton.bones[q.getComponent(i.face.a, k)].name);
        };
        const passo = chefe(a) ? 0.14 : 0.06, H = chefe(a) ? 7 : 2.7, W = chefe(a) ? 3 : 1.2, res = {};
        for (const [lado, ang] of [['frente', 0], ['lado', Math.PI / 2]]) {
          const yaw = (a.yaw || g.rotation.y) + ang, d = new T.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), u = new T.Vector3(d.z, 0, -d.x);
          const bate = (l, o) => l.some(s => { const v = s.c.clone().sub(o), q = v.dot(d); return v.lengthSq() - q * q < s.r * s.r; });
          let n = 0, espada = 0, velho = 0, novo = 0, ar = 0, arVelho = 0, esf = 0;
          for (let y = 0.02; y < H; y += passo) for (let x = -W; x <= W; x += passo) {
            const o = new T.Vector3(g.position.x, g.position.y + y, g.position.z).addScaledVector(u, x).addScaledVector(d, -10);
            ray.set(o, d); ray.far = 20;
            const toques = ray.intersectObjects(ms, false), des = toques.length > 0;
            if (des && toques.every(daEspada)) { espada++; continue; }
            const v = bate(a.hitSpheres(), o), l = G.Corpo.naReta(a, o, d, 240), q = bate(l, o);
            esf = Math.max(esf, l.length);
            if (des) { n++; if (v) velho++; if (q) novo++; } else { if (q) ar++; if (v) arVelho++; }
          }
          res[lado] = { n, velho: velho / n, novo: novo / n, ar: ar / n, arVelho: arVelho / n, esf, espada };
        }
        out[nome] = res;
      }
      return out;
    });
  });
  after(async () => { if (h) await h.close(); });

  it('quase todo tiro que passa pelo desenho é acerto, de frente e de lado', () => {
    const p = v => (v * 100).toFixed(1).padStart(5) + ' %', ruins = [];
    for (const [nome, l] of Object.entries(r)) for (const [lado, m] of Object.entries(l)) {
      console.log(`      ${nome.padEnd(12)} ${lado.padEnd(7)} desenho coberto ${p(m.velho)} → ${p(m.novo)} · acerta o ar ${p(m.arVelho)} → ${p(m.ar)} · ${m.esf} esferas`);
      assert.ok(m.n > 60, `${nome}/${lado}: só ${m.n} retas bateram no desenho — nada foi medido`);
      if (m.novo < 0.93) ruins.push(`${nome}/${lado}: ${p(m.novo)} do desenho é acerto (mínimo 93 %)`);
      if (m.ar - m.arVelho > 0.22) ruins.push(`${nome}/${lado}: +${p(m.ar - m.arVelho)} de tiros no ar viraram acerto (máximo +22 %)`);
    }
    assert.ok(r.esqueleto.lado.espada > 0, 'a cimitarra não foi achada: o osso da mão mudou de nome?');
    assert.ok(r.esqueleto && r.zumbi && (r.soldado || r.robo), 'faltou bicho para medir: ' + Object.keys(r));
    assert.deepEqual(ruins, []);
  });
  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
