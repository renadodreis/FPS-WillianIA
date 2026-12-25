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
const { instalarCorpo } = require('./helpers/corpo-pagina');

describe('corpo desenhado como alvo', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h, r;
  before(async () => {
    h = await bootGame({ port: 28422, online: false, autoStart: true });
    await new Promise(k => setTimeout(k, 4000));
    await h.play(instalarCorpo);
    r = await h.play(() => {
      const G = window.__game, MP = window.__MP, T = MP.THREE, out = {};
      MP.player.invulnUntil = 1e12;
      const E = G.Enemies.list, alvos = {
        esqueleto: G.Skeletons.list[0], zumbi: G.Night.list.find(c => !c.ghost),
        soldado: E.find(e => e.plan && e.plan.army) || E.find(e => !e.heavy), robo: E.find(e => !e.suit && !e.heavy), brutamontes: E.find(e => e.heavy),
        executivo: E.find(e => e.suit), 'guarda do morro': G.Morro.tropa.find(e => !e.heavy), 'chefe, colete': G.Chefe.e, 'chefe, sem': G.Chefe.e,
      };
      // o dono do morro está nesta lista só para o losango do radar (`semCorpo`): o corpo dele, o que leva o tiro, é o de cima
      for (const b of G.Bosses) if (!b.semCorpo) alvos[b.name] = b;
      const ray = new T.Raycaster(), chefe = a => G.Bosses.includes(a);
      for (const [nome, a] of Object.entries(alvos)) {
        if (!a) continue;
        const g = a.group; a.alive = true; g.visible = true;
        if (nome === 'chefe, sem') { a.damage(a.colete, g.position.clone(), new T.Vector3(1, 0, 0), false); a.corpo.viver(); }      // quebrado, o colete sai do corpo; o tranco do golpe não entra na medida
        if (!chefe(a)) g.position.set(30, G.groundAt(30, 30, 999), 30);
        g.updateMatrixWorld(true);
        const ms = [];
        if (!a.corpo) g.traverse(o => {
          let v = true; for (let q = o; q; q = q.parent) if (!q.visible) v = false;
          if (v && o.isMesh && !o.material.transparent) ms.push(o);
          if (v && o.isSkinnedMesh) { o.skeleton.update(); o.boundingBox = null; o.boundingSphere = null; o.computeBoundingSphere(); }
        });
        const daEspada = i => !!i.object.userData.espada;      // a mão da arma do esqueleto
        const passo = chefe(a) ? 0.14 : 0.06, H = chefe(a) ? 7 : 2.7, W = chefe(a) ? 3 : 1.2, res = {};
        /* pose do INSTANTE fazia o número andar de 20 a 23 % no mesmo código: o
           inimigo é medido em quatro poses fixas, somadas */
        const POSES = a.corpo ? [[0, 0, 0], [1.2, 0.8, 0], [1.2, 3.9, 0], [0, 0, 1]] : [null];
        for (const [lado, ang] of [['frente', 0], ['lado', Math.PI / 2]]) {
          const yaw = (a.yaw || g.rotation.y) + ang, d = new T.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), u = new T.Vector3(d.z, 0, -d.x);
          const bate = (l, o) => l.some(s => { const v = s.c.clone().sub(o), q = v.dot(d); return v.lengthSq() - q * q < s.r * s.r; });
          let n = 0, espada = 0, velho = 0, novo = 0, ar = 0, arVelho = 0, esf = 0;
          for (const P of POSES) {
          if (P) {
            Object.assign(a.corpo, { vel: P[0], amp: P[0] ? 1 : 0, fase: P[1], mira: P[2], dx: 0, dz: 1, t: 1, posadoEm: -1 });
            Object.assign(a.corpo.pose, { alto: 0, cabeca: 0, golpe: -1, impacto: 0, aviso: 0, fogo: false });
            ms.length = 0; ms.push(...window.__malhasDoCorpo(a));
          }
          for (let y = 0.02; y < H; y += passo) for (let x = -W; x <= W; x += passo) {
            const o = new T.Vector3(g.position.x, g.position.y + y, g.position.z).addScaledVector(u, x).addScaledVector(d, -10);
            ray.set(o, d); ray.far = 20;
            const toques = ray.intersectObjects(ms, false), des = toques.length > 0;
            if (des && toques.every(daEspada)) { espada++; continue; }
            const v = bate(a.hitSpheres(), o), l = G.Corpo.naReta(a, o, d, 240), q = bate(l, o);
            esf = Math.max(esf, l.length);
            if (des) { n++; if (v) velho++; if (q) novo++; } else { if (q) ar++; if (v) arVelho++; }
          }
          }
          res[lado] = { n, velho: velho / n, novo: novo / n, ar: ar / n, arVelho: arVelho / n, esf, espada, instanciado: !!a.corpo };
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
      // o corpo novo não soma às esferas antigas, troca: o teto dele é absoluto (o esqueleto antigo dava 40,5 %)
      if (m.instanciado && m.ar > 0.4) ruins.push(`${nome}/${lado}: ${p(m.ar)} da área é tiro no ar que acerta (máximo 40 %)`);
      if (m.ar - m.arVelho > 0.22) ruins.push(`${nome}/${lado}: +${p(m.ar - m.arVelho)} de tiros no ar viraram acerto (máximo +22 %)`);
    }
    assert.ok(r.esqueleto.lado.espada > 0, 'a cimitarra não foi achada: o osso da mão mudou de nome?');
    assert.ok(r.esqueleto && r.zumbi && r.executivo && r.brutamontes && (r.soldado || r.robo), 'faltou bicho para medir: ' + Object.keys(r));
    assert.ok(r['guarda do morro'] && r['chefe, colete'].frente.esf > r['chefe, sem'].frente.esf, 'o chefe sem o colete foi medido com ele');
    assert.deepEqual(ruins, []);
  });
  it('nenhum erro de página', () => assert.deepEqual(h.pageErrors, []));
});
