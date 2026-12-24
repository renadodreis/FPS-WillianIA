/* ================================================================
   QA — C4 do critério AAA: o soldado comum tem escala de humano.

   docs/vr/criterio-aaa.md exige ≈1,75 m (tolerância 5%) pra referência de
   humano. Medido na Rodada 30 via `hitSpheres()` (a MESMA fonte que a régua
   usa, pra não medir um dublê): 2,10 m no soldado/executivo, scale=1 sem
   justificativa de design escrita — diferente do `heavy`, que é grande de
   propósito ("Brutamontes").

   `hitSpheres()` (js/enemies.js) multiplica posição e raio de TODAS as
   esferas por `group.scale.y` — malha e hitbox escalam juntas. Este teste
   mede o PRODUTO ao vivo (inimigo real, `Enemies.list`), não uma cópia
   isolada: `enemy-drawcalls.test.js` já cobre a FORMA fundida sozinha
   (com scale forçado a 1 de propósito, pra separar "a malha mudou" de
   "o scale de produção mudou") — não duplica esta medição.
   ================================================================ */
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { CHROME, bootGame } = require('./helpers/harness');

const ALVO = 1.75, TOL = 0.05; // 5% — mesma tolerância que C4 declara

describe('Inimigos — escala de humano (C4)', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => { h = await bootGame({ port: 3872, blockRequests: ['Guardiao'] }); });
  after(async () => { if (h) await h.close(); });

  it('soldado comum: topo da cabeça (hitSpheres) fica dentro de 5% de 1,75 m', async () => {
    const altura = await h.play(() => {
      const G = window.QA.G;
      const e = G.Enemies.list.find(x => !x.suit && !x.heavy);
      const sph = e.hitSpheres()[0]; // 'head'
      return sph.c.y - e.group.position.y + sph.r;
    });
    console.log(`      soldado comum: ${altura.toFixed(4)} m (alvo ${ALVO} ±${(TOL * 100)}%)`);
    assert.ok(Math.abs(altura - ALVO) <= ALVO * TOL,
      `soldado com ${altura.toFixed(4)} m — fora de ${(ALVO * (1 - TOL)).toFixed(4)}-${(ALVO * (1 + TOL)).toFixed(4)} m`);
  });

  it('executivo (suit): mesma malha-base, mesma correção de escala', async () => {
    const altura = await h.play(() => {
      const G = window.QA.G;
      const e = G.Enemies.list.find(x => x.suit && !x.heavy);
      const sph = e.hitSpheres()[0];
      return sph.c.y - e.group.position.y + sph.r;
    });
    console.log(`      executivo: ${altura.toFixed(4)} m (alvo ${ALVO} ±${(TOL * 100)}%)`);
    assert.ok(Math.abs(altura - ALVO) <= ALVO * TOL,
      `executivo com ${altura.toFixed(4)} m — fora de ${(ALVO * (1 - TOL)).toFixed(4)}-${(ALVO * (1 + TOL)).toFixed(4)} m`);
  });

  it('heavy (Brutamontes) NÃO muda — é grande por design, não por bug', async () => {
    const altura = await h.play(() => {
      const G = window.QA.G;
      const e = G.Enemies.list.find(x => x.heavy);
      const sph = e.hitSpheres()[0];
      return sph.c.y - e.group.position.y + sph.r;
    });
    console.log(`      heavy: ${altura.toFixed(4)} m (esperado ~2,436 m, 1,16× de 2,10)`);
    assert.ok(Math.abs(altura - 2.436) < 0.01,
      `heavy mudou de altura (${altura.toFixed(4)} m) — a correção de C4 não deveria tocar o Brutamontes`);
  });
});

/* ================================================================
   O MODELO QUE O JOGADOR VÊ. O bloco de cima bloqueia o Guardiao.glb e mede só
   as esferas, e por isso ficou verde com o soldado de fuzil desenhado a 1,55 m
   (curvado, a grama o cobria até o peito) debaixo de uma esfera de cabeça que ia
   até 1,75 m. Aqui a âncora é o VÉRTICE skinado, na passada inteira.
   ================================================================ */
describe('Soldado de fuzil — o que se vê é o que se acerta', { skip: !CHROME && 'Chrome não encontrado' }, () => {
  let h;
  before(async () => {
    h = await bootGame({ port: 3873 });
    await h.page.waitForFunction('window.__game.Enemies.list.some(e => e.hasModel)', { timeout: 60000, polling: 200 });
  });
  after(async () => { if (h) await h.close(); });

  it('de pé tem altura de gente, e a cabeça desenhada está dentro da esfera da cabeça', async () => {
    const r = await h.play(() => {
      const T = window.__MP.THREE, e = window.__game.Enemies.list.find(x => x.hasModel && !x.heavy), g = e.group, W = e.actions.Walk;
      const v = new T.Vector3(), topos = [], pes = []; let cabeca = 0, dentro = 0, corpo = 0, cobre = 0, naCabeca = 0, sobra = 0;
      const esf = e.hitSpheres()[0];
      g.rotation.set(0, e.yaw, 0);
      for (let k = 0; k < 12; k++) {
        W.setEffectiveWeight(1); W.time = W.getClip().duration * k / 12; e.mixer.update(0); g.parent.updateMatrixWorld(true);
        let topo = -9, pe = 9;
        // o que o tiro consulta de verdade (js/corpo.js): sai da malha, tem de crescer com ela
        const alvo = window.__game.Corpo.esferas(e).map(q => ({ c: q.c.clone(), r: q.r, part: q.part }));
        g.traverseVisible(o => {
          if (!o.isSkinnedMesh) return;
          const { position: p, skinIndex: si, skinWeight: sw } = o.geometry.attributes;
          for (let i = 0; i < p.count; i++) {
            o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld);
            topo = Math.max(topo, v.y - g.position.y); pe = Math.min(pe, v.y - g.position.y);
            const quem = alvo.filter(q => v.distanceTo(q.c) <= q.r + 0.02);
            corpo++; if (quem.length) cobre++;
            let m = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, m)) m = j;
            if (!/Head/.test(o.skeleton.bones[si.getComponent(i, m)].name)) continue;
            cabeca++; if (v.distanceTo(esf.c) <= esf.r) dentro++; if (quem.some(q => q.part === 'head')) naCabeca++;
          }
        });
        topos.push(topo); pes.push(pe); sobra = Math.max(sobra, ...alvo.map(q => q.c.y + q.r - g.position.y - topo));
      }
      return { topo: topos.reduce((a, b) => a + b) / 12, min: Math.min(...topos), max: Math.max(...topos), pe: Math.min(...pes), cabeca, naEsfera: dentro / cabeca, cobre: cobre / corpo, naCabeca: naCabeca / cabeca, sobra, esfera: esf.c.y + esf.r - g.position.y };
    });
    console.log(`      desenhado: ${r.min.toFixed(3)}–${r.max.toFixed(3)} m (média ${r.topo.toFixed(3)}), topo da esfera ${r.esfera.toFixed(3)} m, cabeça na esfera ${(r.naEsfera * 100).toFixed(0)} %, pé ${r.pe.toFixed(3)}; no tiro: corpo ${(r.cobre * 100).toFixed(0)} %, cabeça como cabeça ${(r.naCabeca * 100).toFixed(0)} %, sobra ${(r.sobra * 100).toFixed(0)} cm`);
    assert.ok(r.cabeca > 500, 'pré-condição: achou os vértices da cabeça');
    assert.ok(Math.abs(r.topo - ALVO) <= ALVO * TOL, `soldado desenhado com ${r.topo.toFixed(3)} m de média`);
    assert.ok(r.esfera - r.topo < 0.08, `${((r.esfera - r.topo) * 100).toFixed(0)} cm de ar acima da cabeça valem tiro na cabeça`);
    // o capacete é quadrado e o raio é o de sempre: crescer a esfera seria dar tiro na cabeça de graça. Recuada no eixo do corpo ela pegava 54 %
    assert.ok(r.naEsfera > 0.75, `só ${(r.naEsfera * 100).toFixed(0)} % da cabeça desenhada está na esfera dela`);
    assert.ok(r.cobre > 0.95, `${((1 - r.cobre) * 100).toFixed(0)} % do corpo desenhado não é acerto`);
    assert.ok(r.naCabeca > 0.9, `só ${(r.naCabeca * 100).toFixed(0)} % da cabeça desenhada conta como tiro na cabeça`);
    assert.ok(r.sobra < 0.3, `alvo ${(r.sobra * 100).toFixed(0)} cm acima da cabeça desenhada`);
  });

  it('andando, o pé de apoio fica onde pisou; parado, não marcha', async () => {
    const r = await h.play(() => {
      const G = window.__game, T = window.__MP.THREE, E = G.Enemies, P = window.QA.MP.player;
      window.QA.reset(30, 30);
      const e = E.list.find(x => x.hasModel && !x.heavy && !x.plan), g = e.group, pes = [];
      g.traverse(o => { if (o.isBone && /^Foot/.test(o.name)) pes.push(o); });
      for (const o of E.list) if (o !== e) o.alive = false;
      P.dead = true;   // ninguém o provoca; e perto, que de longe ele é atualizado em saltos
      e.alive = true; g.position.x = P.pos.x; g.position.z = P.pos.z + 25; g.position.y = G.heightAt(g.position.x, g.position.z);
      e.home = { x: g.position.x, z: g.position.z };
      e.waypoints = [0, 1, 2, 3].map(i => ({ x: g.position.x + (i % 2 ? 9 : -9), z: g.position.z }));
      const v = new T.Vector3(), antes = pes.map(() => new T.Vector3());
      const passo = (t) => { E.update(1 / 60, t); if (e.animLeve) { e.mixer.update(e.animT); e.animT = 0; } g.parent.updateMatrixWorld(true); };
      let t = 500, chao = 0, escorrega = 0, quadros = 0, parado = 0, nParado = 0;
      for (let i = 0; i < 60 * 100; i++) {
        const x0 = g.position.x, z0 = g.position.z, y0 = e.yaw; passo(t += 1 / 60);
        const anda = Math.hypot(g.position.x - x0, g.position.z - z0), alt = [];
        const des = pes.map((o, k) => { o.getWorldPosition(v); alt.push(v.y - g.position.y); const d = Math.hypot(v.x - antes[k].x, v.z - antes[k].z); antes[k].copy(v); return d; });
        if (i < 60) continue;
        if (e.passo.vel > 1.5 && anda > 0.015 && anda < 0.09 && Math.abs(e.yaw - y0) < 0.002) { chao += anda; escorrega += Math.min(...des); quadros++; }   // o pé de apoio é o que menos anda
        if (anda < 1e-4 && e.passo.vel < 0.02 && Math.abs(e.yaw - y0) < 1e-4) { parado += Math.max(...des); nParado++; }
      }
      P.dead = false;
      return { quadros, chao, razao: escorrega / chao, nParado, parado: parado / Math.max(1, nParado / 60), fsm: e.fsm };
    });
    console.log(`      ${r.quadros} quadros, ${r.chao.toFixed(1)} m: o pé de apoio escorrega ${(r.razao * 100).toFixed(0)} % do chão; parado (${r.nParado} quadros) mexe ${(r.parado * 100).toFixed(1)} cm/s [${r.fsm}]`);
    assert.ok(r.quadros > 200 && r.nParado > 60, `pré-condição: andou ${r.quadros} e ficou parado ${r.nParado} quadros`);
    assert.ok(r.razao < 0.25, `o pé de apoio patina ${(r.razao * 100).toFixed(0)} % do que o corpo anda`);
    assert.ok(r.parado < 0.05, `parado, os pés andam ${(r.parado * 100).toFixed(1)} cm por segundo`);
  });
});
